import type { FastifyInstance } from "fastify";
import { query, withTenantTransaction } from "./db.js";
import { BILLING_NOTICES, notifyBilling } from "./billing-notify.js";

type BusinessParams = { businessId: string };
type StartTrialBody = {
  plan_code: "starter_monthly" | "starter_yearly" | "growth_monthly" | "growth_yearly" | "pro_monthly" | "pro_yearly";
  owner_phone: string;
};

type NotificationParams = BusinessParams & { notificationId: string };

const PLAN_CODES = [
  "starter_monthly", "starter_yearly", "growth_monthly",
  "growth_yearly", "pro_monthly", "pro_yearly"
] as const;

async function authenticate(request: any, reply: any) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.code(401).send({ status: "error", message: "Token tidak valid atau sudah kedaluwarsa" });
  }
}

function userIdOf(request: any): string | null {
  return request.user?.sub ?? null;
}

async function assertBusinessOwner(client: any, businessId: string, userId: string) {
  const result = await client.query(
    `SELECT role FROM public.business_users
     WHERE business_id = $1 AND user_id = $2`,
    [businessId, userId]
  );
  if (result.rows[0]?.role !== "owner") throw new Error("FORBIDDEN_ROLE");
}

function sendError(app: FastifyInstance, reply: any, error: unknown, fallback: string) {
  const dbError = error as { code?: string; message?: string };
  if (dbError.message === "NOT_A_MEMBER") {
    return reply.code(403).send({ status: "error", message: "Anda bukan anggota bisnis ini" });
  }
  if (dbError.code === "42501" || dbError.message === "FORBIDDEN_ROLE") {
    return reply.code(403).send({ status: "error", message: "Hanya owner bisnis yang dapat mengelola langganan" });
  }
  if (dbError.code === "23505") {
    return reply.code(409).send({ status: "error", message: "Langganan bisnis sudah ada" });
  }
  app.log.error({ err: error }, fallback);
  return reply.code(500).send({ status: "error", message: fallback });
}

export async function registerBillingRoutes(app: FastifyInstance): Promise<void> {
  app.get("/billing/plans", async (_request, reply) => {
    try {
      const result = await query(
        `SELECT code, name, billing_interval, price_idr, product_limit,
                staff_limit, whatsapp_account_limit, ai_max_tokens, ai_custom_prompt_allowed
         FROM public.subscription_plans
         WHERE is_active = true
         ORDER BY price_idr ASC`
      );
      return reply.send({ status: "ok", plans: result.rows });
    } catch (error) {
      app.log.error({ err: error }, "Billing plan list failed");
      return reply.code(503).send({ status: "error", message: "Layanan langganan belum dikonfigurasi" });
    }
  });

  app.get<{ Params: BusinessParams }>(
    "/businesses/:businessId/billing",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const billing = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            // Tolak akses lintas tenant secara eksplisit sebelum membaca data.
            const membership = await client.query(
              `SELECT role FROM public.business_users
               WHERE business_id = $1 AND user_id = $2`,
              [request.params.businessId, userId]
            );
            if (!membership.rows[0]) throw new Error("NOT_A_MEMBER");

            const result = await client.query(
              `SELECT s.status, s.trial_ends_at, s.current_period_starts_at,
                      s.current_period_ends_at, s.grace_ends_at, s.suspended_at,
                      s.scheduled_deletion_at, p.code AS plan_code, p.name AS plan_name,
                      p.billing_interval, p.price_idr, p.product_limit, p.staff_limit,
                      p.whatsapp_account_limit, p.ai_max_tokens, p.ai_custom_prompt_allowed
               FROM public.business_subscriptions s
               JOIN public.subscription_plans p ON p.code = s.plan_code
               WHERE s.business_id = $1`,
              [request.params.businessId]
            );
            return result.rows[0] ?? null;
          }
        );
        return reply.send({ status: "ok", billing });
      } catch (error) {
        return sendError(app, reply, error, "Gagal mengambil status langganan");
      }
    }
  );

  app.post<{ Params: BusinessParams; Body: StartTrialBody }>(
    "/businesses/:businessId/billing/trial",
    {
      preHandler: authenticate,
      config: { subscriptionExempt: true },
      schema: {
        body: {
          type: "object", additionalProperties: false,
          required: ["plan_code", "owner_phone"],
          properties: {
            plan_code: { type: "string", enum: PLAN_CODES },
            owner_phone: { type: "string", pattern: "^\\+[1-9][0-9]{7,14}$" }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const billing = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            await assertBusinessOwner(client, request.params.businessId, userId);
            const result = await client.query(
              `INSERT INTO public.business_subscriptions
                 (business_id, plan_code, status, trial_ends_at, owner_phone)
               VALUES ($1, $2, 'trialing', NOW() + INTERVAL '14 days', $3)
               RETURNING business_id, plan_code, status, trial_ends_at, owner_phone`,
              [request.params.businessId, request.body.plan_code, request.body.owner_phone]
            );
            await client.query(
              `INSERT INTO public.business_notifications (business_id, type, title, body)
               VALUES ($1, 'trial_started', 'Trial ChatCuy aktif',
                       'Trial 14 hari telah dimulai. Pilih paket sebelum trial berakhir agar layanan tetap aktif.')`,
              [request.params.businessId]
            );
            return result.rows[0];
          }
        );
        await notifyBilling(
          BILLING_NOTICES.trialStarted(
            request.params.businessId,
            billing.trial_ends_at ? String(billing.trial_ends_at) : null
          )
        );
        return reply.code(201).send({ status: "ok", billing });
      } catch (error) {
        return sendError(app, reply, error, "Gagal memulai trial");
      }
    }
  );

  // Riwayat invoice langganan. Hanya yang terakhir ditampilkan UI.
  app.get<{ Params: BusinessParams }>(
    "/businesses/:businessId/billing/invoices",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const invoices = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const membership = await client.query(
              `SELECT role FROM public.business_users
               WHERE business_id = $1 AND user_id = $2`,
              [request.params.businessId, userId]
            );
            if (!membership.rows[0]) throw new Error("NOT_A_MEMBER");

            const result = await client.query(
              `SELECT id, plan_code, status, amount_idr, payment_url,
                      expires_at, paid_at, created_at,
                      provider_payload->>'qr_string' AS qr_string,
                      provider_payload->>'redirect_url' AS redirect_url
               FROM public.subscription_invoices
               WHERE business_id = $1
               ORDER BY created_at DESC
               LIMIT 20`,
              [request.params.businessId]
            );
            return result.rows;
          }
        );
        return reply.send({ status: "ok", total: invoices.length, invoices });
      } catch (error) {
        return sendError(app, reply, error, "Gagal mengambil riwayat invoice");
      }
    }
  );

  app.get<{ Params: BusinessParams }>(
    "/businesses/:businessId/notifications",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const notifications = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `SELECT id, type, title, body, read_at, created_at
               FROM public.business_notifications
               WHERE business_id = $1
               ORDER BY created_at DESC
               LIMIT 100`,
              [request.params.businessId]
            );
            return result.rows;
          }
        );
        return reply.send({ status: "ok", total: notifications.length, notifications });
      } catch (error) {
        return sendError(app, reply, error, "Gagal mengambil notifikasi");
      }
    }
  );

  app.patch<{ Params: NotificationParams }>(
    "/businesses/:businessId/notifications/:notificationId/read",
    {
      preHandler: authenticate,
      config: { subscriptionExempt: true },
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const notification = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `UPDATE public.business_notifications
               SET read_at = COALESCE(read_at, NOW())
               WHERE business_id = $1 AND id = $2
               RETURNING id, read_at`,
              [request.params.businessId, request.params.notificationId]
            );
            return result.rows[0] ?? null;
          }
        );
        if (!notification) return reply.code(404).send({ status: "error", message: "Notifikasi tidak ditemukan" });
        return reply.send({ status: "ok", notification });
      } catch (error) {
        return sendError(app, reply, error, "Gagal memperbarui notifikasi");
      }
    }
  );

  app.post<{ Params: BusinessParams }>(
    "/businesses/:businessId/notifications/read-all",
    {
      preHandler: authenticate,
      config: { subscriptionExempt: true },
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const updated = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `UPDATE public.business_notifications
               SET read_at = NOW()
               WHERE business_id = $1 AND read_at IS NULL`,
              [request.params.businessId]
            );
            return result.rowCount ?? 0;
          }
        );
        return reply.send({ status: "ok", updated });
      } catch (error) {
        return sendError(app, reply, error, "Gagal memperbarui notifikasi");
      }
    }
  );
}
