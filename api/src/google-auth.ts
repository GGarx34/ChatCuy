import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { query, withUserTransaction, withTenantTransaction } from "./db.js";
import { BILLING_NOTICES, notifyBilling } from "./billing-notify.js";

type GoogleLoginBody = { credential: string };

type OnboardingBody = {
  full_name: string;
  phone: string;
  business_name: string;
  plan_code: string;
};

type GoogleTokenInfo = {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  error_description?: string;
};

const TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";
const TIMEOUT_MS = 25000;

const PLAN_CODES = [
  "starter_monthly", "starter_yearly", "growth_monthly",
  "growth_yearly", "pro_monthly", "pro_yearly"
];

function userIdOf(request: any): string | null {
  return request.user?.sub ?? null;
}

async function authenticate(request: any, reply: any) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.code(401).send({ status: "error", message: "Token tidak valid atau sudah kedaluwarsa" });
  }
}

/**
 * Verifikasi Google ID token (flow GIS) lewat endpoint resmi tokeninfo.
 * Tidak butuh dependency tambahan. `aud` wajib sama dengan GOOGLE_CLIENT_ID.
 */
async function verifyGoogleCredential(
  credential: string,
  log?: { warn: (obj: unknown, msg: string) => void }
): Promise<GoogleTokenInfo | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    log?.warn({}, "google-auth: GOOGLE_CLIENT_ID tidak terisi di environment API");
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(
      `${TOKENINFO_URL}?id_token=${encodeURIComponent(credential)}`,
      { signal: controller.signal }
    ).finally(() => clearTimeout(timer));

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      log?.warn({ status: response.status, errText: errText.slice(0, 200) }, "google-auth: tokeninfo gagal");
      return null;
    }

    const payload = (await response.json()) as GoogleTokenInfo;

    if (payload.aud !== clientId) {
      log?.warn({ audMatch: false }, "google-auth: aud token tidak cocok dengan GOOGLE_CLIENT_ID");
      return null;
    }
    if (!payload.sub || !payload.email) {
      log?.warn({}, "google-auth: payload sub/email kosong");
      return null;
    }

    const verified = payload.email_verified === true || payload.email_verified === "true";
    if (!verified) {
      log?.warn({}, "google-auth: email Google belum terverifikasi");
      return null;
    }

    return payload;
  } catch (err) {
    log?.warn({ err: err instanceof Error ? err.message : String(err) }, "google-auth: error saat verifikasi tokeninfo");
    return null;
  }
}

export async function registerGoogleAuthRoutes(app: FastifyInstance): Promise<void> {
  // Login/daftar lewat Google. User baru wajib menyelesaikan onboarding.
  app.post<{ Body: GoogleLoginBody }>(
    "/auth/google",
    {
      config: { subscriptionExempt: true },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["credential"],
          properties: {
            credential: { type: "string", minLength: 100, maxLength: 8000 }
          }
        }
      }
    },
    async (request, reply) => {
      const google = await verifyGoogleCredential(request.body.credential, request.log);

      if (!google?.sub || !google.email) {
        return reply.code(401).send({
          status: "error",
          message: "Kredensial Google tidak valid"
        });
      }

      try {
        const result = await query(
          "SELECT * FROM public.link_google_user($1, $2, $3, $4)",
          [
            randomUUID(),
            google.email,
            google.sub,
            google.name?.slice(0, 160) ?? null
          ]
        );

        const user = result.rows[0] as
          | {
              id: string;
              email: string;
              status: string;
              is_platform_admin?: boolean;
              onboarding_completed_at: Date | null;
            }
          | undefined;

        if (!user) {
          return reply.code(500).send({ status: "error", message: "Gagal memproses akun Google" });
        }

        if (user.status !== "active") {
          return reply.code(403).send({ status: "error", message: "Akun tidak aktif" });
        }

        const token = app.jwt.sign({
          sub: user.id,
          is_platform_admin: user.is_platform_admin === true
        });

        return reply.send({
          status: "ok",
          token,
          expiresIn: 3600,
          user: {
            id: user.id,
            email: user.email
          },
          onboarding_required: !user.onboarding_completed_at
        });
      } catch (error) {
        const dbError = error as { code?: string; message?: string };

        if (dbError.message === "GOOGLE_ACCOUNT_MISMATCH") {
          return reply.code(409).send({
            status: "error",
            message: "Email ini sudah terhubung ke akun Google lain"
          });
        }

        if (dbError.message === "ACCOUNT_LINK_REQUIRED") {
          return reply.code(409).send({
            status: "error",
            code: "ACCOUNT_LINK_REQUIRED",
            message:
              "Email ini sudah punya akun password. Masuk dengan email dan password, lalu hubungkan Google dari pengaturan akun."
          });
        }

        request.log.error({ err: error }, "Google login failed");
        return reply.code(500).send({ status: "error", message: "Login Google gagal" });
      }
    }
  );

  // Onboarding: lengkapi profil + buat bisnis pertama + mulai trial 14 hari.
  app.post<{ Body: OnboardingBody }>(
    "/auth/onboarding",
    {
      onRequest: [authenticate],
      config: { subscriptionExempt: true },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["full_name", "phone", "business_name", "plan_code"],
          properties: {
            full_name: { type: "string", minLength: 2, maxLength: 160 },
            phone: { type: "string", pattern: "^\\+[1-9][0-9]{7,14}$" },
            business_name: { type: "string", minLength: 2, maxLength: 120 },
            plan_code: { type: "string", enum: PLAN_CODES }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });

      const { full_name, phone, business_name, plan_code } = request.body;

      try {
        // 1. Simpan profil.
        await withUserTransaction(userId, async client => {
          await client.query(
            `UPDATE public.app_users
             SET full_name = $1, phone = $2, onboarding_completed_at = NOW()
             WHERE id = $3`,
            [full_name.trim(), phone, userId]
          );
        });

        // 2. Buat bisnis pertama.
        const slugBase = business_name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 50) || "bisnis";
        const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;

        const business = await withUserTransaction(userId, async client => {
          const created = await client.query(
            "SELECT public.create_business_for_current_user($1, $2) AS id",
            [business_name.trim(), slug]
          );
          const businessId = created.rows[0].id as string;

          const detail = await client.query(
            `SELECT id, name, slug, status, timezone, created_at
             FROM public.businesses WHERE id = $1`,
            [businessId]
          );
          return detail.rows[0];
        });

        // 3. Mulai trial 14 hari.
        const billing = await withTenantTransaction(
          { userId, businessId: business.id },
          async client => {
            const inserted = await client.query(
              `INSERT INTO public.business_subscriptions
                 (business_id, plan_code, status, trial_ends_at, owner_phone)
               VALUES ($1, $2, 'trialing', NOW() + INTERVAL '14 days', $3)
               RETURNING business_id, plan_code, status, trial_ends_at`,
              [business.id, plan_code, phone]
            );

            await client.query(
              `INSERT INTO public.business_notifications (business_id, type, title, body)
               VALUES ($1, 'trial_started', 'Trial ChatCuy aktif',
                       'Trial 14 hari telah dimulai. Pilih paket sebelum trial berakhir agar layanan tetap aktif.')`,
              [business.id]
            );

            return inserted.rows[0];
          }
        );

        await notifyBilling(
          BILLING_NOTICES.trialStarted(
            business.id,
            billing.trial_ends_at ? String(billing.trial_ends_at) : null
          )
        );

        return reply.code(201).send({
          status: "ok",
          business,
          billing,
          onboarding_required: false
        });
      } catch (error) {
        request.log.error({ err: error }, "Onboarding failed");
        return reply.code(500).send({
          status: "error",
          message: "Gagal menyelesaikan onboarding"
        });
      }
    }
  );
}

/** Ekspos untuk test/unit: verifikasi Google credential. */
export { verifyGoogleCredential };
