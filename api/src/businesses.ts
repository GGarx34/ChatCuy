import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { withUserTransaction, withTenantTransaction } from "./db.js";
import { parseStrictAiPreset, parseStrictStarterAiPreset } from "./ai-presets.js";

interface CreateBusinessBody {
  name: string;
}

interface UpdateBusinessBody {
  name?: string;
  description?: string | null;
  ai_custom_instructions?: string | null;
  operating_hours?: { open: string; close: string } | null;
  operating_days?: number[] | null;
}

function createSlug(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");

  const suffix = randomUUID().slice(0, 8);

  return `${base || "bisnis"}-${suffix}`;
}

export async function registerBusinessRoutes(
  app: FastifyInstance
): Promise<void> {

  // Daftar bisnis yang dimiliki atau dapat diakses user.
  app.get(
    "/businesses",
    {
      onRequest: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch {
            return reply.code(401).send({
              error: "Token tidak valid atau sudah kedaluwarsa"
            });
          }
        }
      ]
    },
    async (request, reply) => {
      const payload = request.user as { sub?: string };
      if (!payload.sub) {
        return reply.code(401).send({ error: "Identitas user tidak valid" });
      }

      try {
        const businesses = await withUserTransaction(
          payload.sub,
          async (client) => {
            const result = await client.query(
              `SELECT
                 b.id, b.name, b.slug, b.description, b.ai_custom_instructions, b.status, b.timezone,
                 b.created_at, bu.role
               FROM public.businesses b
               INNER JOIN public.business_users bu
                 ON bu.business_id = b.id
               WHERE bu.user_id = $1
               ORDER BY b.created_at DESC`,
              [payload.sub]
            );
            return result.rows;
          }
        );

        return reply.send({
          status: "ok",
          total: businesses.length,
          businesses
        });
      } catch (error) {
        request.log.error({ err: error }, "Business list failed");
        return reply.code(500).send({
          error: "Gagal mengambil daftar bisnis"
        });
      }
    }
  );
  app.post<{ Body: CreateBusinessBody }>(
    "/businesses",
    {
      onRequest: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch {
            return reply.code(401).send({
              error: "Token tidak valid atau sudah kedaluwarsa"
            });
          }
        }
      ],
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["name"],
          properties: {
            name: {
              type: "string",
              minLength: 2,
              maxLength: 120
            }
          }
        }
      }
    },
    async (request, reply) => {
      const payload = request.user as { sub?: string };

      if (!payload.sub) {
        return reply.code(401).send({
          error: "Identitas user tidak valid"
        });
      }

      const name = request.body.name.trim();

      if (name.length < 2) {
        return reply.code(400).send({
          error: "Nama bisnis minimal 2 karakter"
        });
      }

      const slug = createSlug(name);

      try {
        const business = await withUserTransaction(
          payload.sub,
          async (client) => {
            const result = await client.query(
              `SELECT public.create_business_for_current_user(
                $1,
                $2
              ) AS id`,
              [name, slug]
            );

            const businessId = result.rows[0].id;

            const businessResult = await client.query(
              `SELECT id, name, slug, status, timezone, created_at
               FROM public.businesses
               WHERE id = $1`,
              [businessId]
            );

            return businessResult.rows[0];
          }
        );

        return reply.code(201).send({
          status: "ok",
          business
        });
      } catch (error) {
        request.log.error(
          { err: error },
          "Business creation failed"
        );

        const dbError = error as { code?: string };
        if (dbError.code === "23505") {
            return reply.code(409).send({
                error: "Slug bisnis sudah digunakan. Silakan coba lagi."
            });
        }   

        if (dbError.code === "42501") {
            return reply.code(403).send({
                error: "Akun tidak aktif atau tidak memiliki izin"
            });
        }

        return reply.code(500).send({
          error: "Gagal membuat bisnis"
        });
      }
    }
  );

  // Ambil detail satu bisnis (beserta description)
  app.get<{ Params: { businessId: string } }>(
    "/businesses/:businessId",
    {
      onRequest: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch {
            return reply.code(401).send({ error: "Token tidak valid atau sudah kedaluwarsa" });
          }
        }
      ]
    },
    async (request, reply) => {
      const payload = request.user as { sub?: string };
      if (!payload?.sub) return reply.code(401).send({ error: "Identitas user tidak valid" });
      const { businessId } = request.params;

      try {
        const business = await withTenantTransaction({ userId: payload.sub, businessId }, async client => {
          const res = await client.query(
            `SELECT b.id, b.name, b.slug, b.description, b.ai_custom_instructions, b.status, b.timezone,
                    b.automation_enabled, b.created_at, bu.role,
                    COALESCE(p.ai_custom_prompt_allowed, false) AS ai_custom_prompt_allowed,
                    COALESCE(p.ai_max_tokens, 120) AS ai_max_tokens,
                    p.code AS plan_code, p.name AS plan_name
             FROM public.businesses b
             JOIN public.business_users bu ON bu.business_id = b.id AND bu.user_id = $1
             LEFT JOIN public.business_subscriptions s ON s.business_id = b.id AND s.status IN ('active', 'trialing')
             LEFT JOIN public.subscription_plans p ON p.code = s.plan_code
             WHERE b.id = $2`,
            [payload.sub, businessId]
          );
          return res.rows[0] ?? null;
        });

        if (!business) return reply.code(404).send({ error: "Bisnis tidak ditemukan" });
        return reply.send({ status: "ok", business });
      } catch (error) {
        request.log.error({ err: error }, "Get business detail failed");
        return reply.code(500).send({ error: "Gagal mengambil detail bisnis" });
      }
    }
  );

  // Update profil bisnis (nama, deskripsi, dan prompt AI) oleh owner/admin
  app.patch<{ Params: { businessId: string }; Body: UpdateBusinessBody }>(
    "/businesses/:businessId",
    {
      onRequest: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch {
            return reply.code(401).send({ error: "Token tidak valid atau sudah kedaluwarsa" });
          }
        }
      ],
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            name: { type: "string", minLength: 2, maxLength: 120 },
            description: { type: ["string", "null"], maxLength: 2000 },
            ai_custom_instructions: { type: ["string", "null"], maxLength: 5000 },
            operating_hours: { type: ["object", "null"], properties: { open: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" }, close: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" } }, required: ["open", "close"] },
            operating_days: { type: ["array", "null"], items: { type: "integer", minimum: 1, maximum: 7 }, minItems: 1, maxItems: 7 }
          }
        }
      }
    },
    async (request, reply) => {
      const payload = request.user as { sub?: string };
      if (!payload?.sub) return reply.code(401).send({ error: "Identitas user tidak valid" });
      const { businessId } = request.params;
      const { name, description, ai_custom_instructions, operating_hours, operating_days } = request.body;

      if (name === undefined && description === undefined && ai_custom_instructions === undefined && operating_hours === undefined && operating_days === undefined) {
        return reply.code(400).send({ error: "Tidak ada data yang diubah" });
      }

      try {
        const updated = await withTenantTransaction({ userId: payload.sub, businessId }, async client => {
          const roleRes = await client.query(
            `SELECT role FROM public.business_users WHERE business_id = $1 AND user_id = $2`,
            [businessId, payload.sub]
          );
          const role = roleRes.rows[0]?.role;
          if (role !== "owner" && role !== "admin") throw new Error("FORBIDDEN_ROLE");

          const sets: string[] = ["updated_at = NOW()"];
          const values: unknown[] = [businessId];

          if (name !== undefined) {
            const trimmed = name.trim();
            if (trimmed.length < 2) throw new Error("NAME_TOO_SHORT");
            values.push(trimmed);
            sets.push(`name = $${values.length}`);
          }

          if (description !== undefined) {
            const descVal = description === null ? null : description.trim();
            values.push(descVal);
            sets.push(`description = $${values.length}`);
          }

          if (ai_custom_instructions !== undefined) {
            const instructionsVal = ai_custom_instructions === null ? null : ai_custom_instructions.trim();
            let normalizedPreset: string | null = null;
            if (instructionsVal) {
              // Cek apakah paket langganan bisnis punya kustomisasi penuh (Growth+) atau opsi hemat terbatas (Starter)
              const planRes = await client.query(
                `SELECT COALESCE(p.ai_custom_prompt_allowed, false) AS ai_custom_prompt_allowed
                 FROM public.business_subscriptions s
                 JOIN public.subscription_plans p ON p.code = s.plan_code
                 WHERE s.business_id = $1 AND s.status IN ('active', 'trialing')`,
                [businessId]
              );
              const fullAllowed = planRes.rows[0]?.ai_custom_prompt_allowed === true;

              // Tier penuh: 7 opsi terkurasi. Tier Starter: hanya 3 opsi hemat + 4 field dikunci paling irit.
              const parsed = fullAllowed
                ? parseStrictAiPreset(instructionsVal)
                : parseStrictStarterAiPreset(instructionsVal);
              if (!parsed) throw new Error("INVALID_AI_PRESET");
              normalizedPreset = JSON.stringify(parsed);
            }
            values.push(normalizedPreset);
            sets.push(`ai_custom_instructions = $${values.length}`);
          }

          if (operating_hours !== undefined) {
            const hoursVal = operating_hours === null ? null : JSON.stringify(operating_hours);
            values.push(hoursVal);
            sets.push(`operating_hours = $${values.length}`);
          }

          if (operating_days !== undefined) {
            const daysVal = operating_days === null ? null : JSON.stringify(operating_days);
            values.push(daysVal);
            sets.push(`operating_days = $${values.length}`);
          }

          const res = await client.query(
            `UPDATE public.businesses
             SET ${sets.join(", ")}
             WHERE id = $1
             RETURNING id, name, slug, description, ai_custom_instructions, operating_hours, operating_days, status, timezone, updated_at`,
            values
          );
          return res.rows[0] ?? null;
        });

        if (!updated) return reply.code(404).send({ error: "Bisnis tidak ditemukan" });
        return reply.send({ status: "ok", business: updated });
      } catch (error) {
        const msg = error instanceof Error ? error.message : "";
        if (msg === "FORBIDDEN_ROLE") {
          return reply.code(403).send({ error: "Hanya owner atau admin yang dapat mengubah profil bisnis" });
        }
        if (msg === "NAME_TOO_SHORT") {
          return reply.code(400).send({ error: "Nama bisnis minimal 2 karakter" });
        }
        if (msg === "TIER_NOT_ALLOWED") {
          return reply.code(403).send({
            error: "Kustomisasi prompt AI hanya tersedia untuk paket Growth ke atas. Silakan upgrade paket Anda."
          });
        }
        if (msg === "INVALID_AI_PRESET") {
          return reply.code(400).send({
            error: "Pengaturan gaya AI tidak valid. Pilih dari opsi template yang disediakan platform."
          });
        }
        request.log.error({ err: error }, "Update business profile failed");
        return reply.code(500).send({ error: "Gagal memperbarui profil bisnis" });
      }
    }
  );
}