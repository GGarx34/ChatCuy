import type { FastifyInstance } from "fastify";
import { checkDatabaseConnection, platformQuery, query } from "./db.js";

type JwtPayload = { sub?: string; is_platform_admin?: boolean };

export type AiGlobalConfig = {
  model: string;
  starter_daily_cap: number;
  growth_daily_cap: number;
  lowest_output_tokens: number;
};

const DEFAULT_AI_GLOBAL_CONFIG: AiGlobalConfig = {
  model: process.env.ROUTER_MODEL ?? "gemini/gemini-3.5-flash-lite",
  starter_daily_cap: 80,
  growth_daily_cap: 300,
  lowest_output_tokens: 65
};

let cachedAiConfig: { value: AiGlobalConfig; expiresAt: number } | null = null;

/** Baca konfigurasi AI global dari DB (cache 30 detik agar hemat query). */
export async function getAiGlobalConfig(): Promise<AiGlobalConfig> {
  const now = Date.now();
  if (cachedAiConfig && cachedAiConfig.expiresAt > now) {
    return cachedAiConfig.value;
  }
  try {
    const res = await query(
      `SELECT value FROM public.platform_settings WHERE key = 'ai_global_config'`
    );
    const raw = (res.rows[0]?.value ?? {}) as Partial<AiGlobalConfig>;
    const value: AiGlobalConfig = {
      model: typeof raw.model === "string" && raw.model.trim() ? raw.model.trim() : DEFAULT_AI_GLOBAL_CONFIG.model,
      starter_daily_cap: Number.isFinite(Number(raw.starter_daily_cap))
        ? Math.max(10, Math.min(Number(raw.starter_daily_cap), 10000))
        : DEFAULT_AI_GLOBAL_CONFIG.starter_daily_cap,
      growth_daily_cap: Number.isFinite(Number(raw.growth_daily_cap))
        ? Math.max(20, Math.min(Number(raw.growth_daily_cap), 50000))
        : DEFAULT_AI_GLOBAL_CONFIG.growth_daily_cap,
      lowest_output_tokens: Number.isFinite(Number(raw.lowest_output_tokens))
        ? Math.max(40, Math.min(Number(raw.lowest_output_tokens), 120))
        : DEFAULT_AI_GLOBAL_CONFIG.lowest_output_tokens
    };
    cachedAiConfig = { value, expiresAt: now + 30_000 };
    return value;
  } catch {
    return DEFAULT_AI_GLOBAL_CONFIG;
  }
}

export function invalidateAiGlobalConfigCache(): void {
  cachedAiConfig = null;
}

async function requirePlatformAdmin(request: any, reply: any): Promise<{ userId: string } | null> {
  try {
    await request.jwtVerify();
  } catch {
    reply.code(401).send({ status: "error", message: "Token tidak valid atau sudah kedaluwarsa" });
    return null;
  }

  const user = request.user as JwtPayload | undefined;
  if (!user?.sub || !user.is_platform_admin) {
    reply.code(403).send({ status: "error", message: "Hanya superadmin platform yang dapat mengakses fitur ini." });
    return null;
  }
  return { userId: user.sub };
}

/** Catat audit log setiap aksi sensitif superadmin. */
export async function recordPlatformAudit(
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {}
): Promise<void> {
  try {
    const emailRes = await platformQuery(
      `SELECT email FROM public.app_users WHERE id = $1`,
      [actorUserId]
    );
    const actorEmail = (emailRes.rows[0]?.email as string | undefined) ?? null;

    await platformQuery(
      `INSERT INTO public.platform_audit_logs
         (actor_user_id, actor_email, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [actorUserId, actorEmail, action, targetType, targetId, JSON.stringify(details)]
    );
  } catch {
    // Jangan gagal-total request utama hanya karena audit insert error
  }
}

async function probeHttp(url: string, headers: Record<string, string> = {}): Promise<{ ok: boolean; status: number | null; latency_ms: number; detail?: string }> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { headers, signal: controller.signal }).finally(() => clearTimeout(timer));
    return { ok: res.ok || res.status < 500, status: res.status, latency_ms: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      status: null,
      latency_ms: Date.now() - start,
      detail: err instanceof Error ? err.message : "Tidak dapat dijangkau"
    };
  }
}

export async function registerPlatformSuiteRoutes(app: FastifyInstance): Promise<void> {
  // =========================================================================
  // PUBLIK TERAUTENTIKASI (TENANT): Pengumuman aktif untuk banner dashboard
  // =========================================================================
  app.get(
    "/announcements/active",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      try {
        await request.jwtVerify();
      } catch {
        return reply.code(401).send({ status: "error", message: "Tidak terautentikasi" });
      }
      const res = await query(
        `SELECT id, title, body, tone, starts_at, ends_at
         FROM public.platform_announcements
         WHERE is_active = true
           AND starts_at <= NOW()
           AND (ends_at IS NULL OR ends_at >= NOW())
         ORDER BY created_at DESC
         LIMIT 5`
      );
      return reply.send({ status: "ok", announcements: res.rows });
    }
  );

  // =========================================================================
  // FITUR #1: Monitoring & Kontrol Kuota AI / Token per Bisnis + Global
  // =========================================================================
  app.get("/platform/ai-usage", { config: { subscriptionExempt: true } }, async (request, reply) => {
    const actor = await requirePlatformAdmin(request, reply);
    if (!actor) return;

    const config = await getAiGlobalConfig();

    const rowsRes = await platformQuery(
      `SELECT
         b.id,
         b.name,
         b.slug,
         b.status,
         b.ai_paused,
         b.ai_daily_limit_override,
         COALESCE(pl.code, 'none') AS plan_code,
         COALESCE(pl.name, '-') AS plan_name,
         COALESCE(pl.ai_max_tokens, 80) AS plan_max_tokens,
         COALESCE(pl.ai_custom_prompt_allowed, false) AS full_custom_allowed,
         COALESCE(m24.cnt, 0)::int AS replies_24h,
         COALESCE(m30.cnt, 0)::int AS replies_30d
       FROM public.businesses b
       LEFT JOIN public.business_subscriptions sub ON sub.business_id = b.id
       LEFT JOIN public.subscription_plans pl ON pl.code = sub.plan_code
       LEFT JOIN (
         SELECT business_id, COUNT(*)::int AS cnt
         FROM public.messages
         WHERE direction = 'outbound' AND created_at >= NOW() - INTERVAL '24 hours'
         GROUP BY business_id
       ) m24 ON m24.business_id = b.id
       LEFT JOIN (
         SELECT business_id, COUNT(*)::int AS cnt
         FROM public.messages
         WHERE direction = 'outbound' AND created_at >= NOW() - INTERVAL '30 days'
         GROUP BY business_id
       ) m30 ON m30.business_id = b.id
       ORDER BY replies_24h DESC, b.created_at DESC`
    );

    const businesses = rowsRes.rows.map((r: any) => {
      const economyTier = r.full_custom_allowed !== true;
      const effectiveDailyCap =
        r.ai_daily_limit_override != null
          ? Number(r.ai_daily_limit_override)
          : economyTier
            ? config.starter_daily_cap
            : config.growth_daily_cap;
      const inAutoEconomy = Number(r.replies_24h) >= effectiveDailyCap;
      // Estimasi konservatif ~260 total token per balasan AI (input teroptimasi + output)
      const estTokens30d = Number(r.replies_30d) * (economyTier ? 210 : 280);
      return {
        ...r,
        effective_daily_cap: effectiveDailyCap,
        in_auto_economy: inAutoEconomy,
        est_tokens_30d: estTokens30d
      };
    });

    return reply.send({ status: "ok", config, businesses });
  });

  app.patch<{ Body: Partial<AiGlobalConfig> }>(
    "/platform/ai-config",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const current = await getAiGlobalConfig();
      const body = request.body ?? {};
      const next: AiGlobalConfig = {
        model: typeof body.model === "string" && body.model.trim().length >= 3 ? body.model.trim().slice(0, 100) : current.model,
        starter_daily_cap: body.starter_daily_cap != null ? Math.max(10, Math.min(Number(body.starter_daily_cap), 10000)) : current.starter_daily_cap,
        growth_daily_cap: body.growth_daily_cap != null ? Math.max(20, Math.min(Number(body.growth_daily_cap), 50000)) : current.growth_daily_cap,
        lowest_output_tokens: body.lowest_output_tokens != null ? Math.max(40, Math.min(Number(body.lowest_output_tokens), 120)) : current.lowest_output_tokens
      };

      await platformQuery(
        `INSERT INTO public.platform_settings (key, value, updated_at)
         VALUES ('ai_global_config', $1::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [JSON.stringify(next)]
      );
      invalidateAiGlobalConfigCache();
      await recordPlatformAudit(actor.userId, "ai_global_config_updated", "platform_settings", "ai_global_config", next);

      return reply.send({ status: "ok", config: next });
    }
  );

  app.patch<{
    Params: { businessId: string };
    Body: { ai_paused?: boolean; ai_daily_limit_override?: number | null };
  }>(
    "/platform/businesses/:businessId/ai-limits",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const { businessId } = request.params;
      const { ai_paused, ai_daily_limit_override } = request.body ?? {};

      const sets: string[] = ["updated_at = NOW()"];
      const values: unknown[] = [businessId];

      if (typeof ai_paused === "boolean") {
        values.push(ai_paused);
        sets.push(`ai_paused = $${values.length}`);
      }
      if (ai_daily_limit_override !== undefined) {
        const cleanLimit =
          ai_daily_limit_override === null || ai_daily_limit_override === ("" as any)
            ? null
            : Math.max(5, Math.min(Number(ai_daily_limit_override), 50000));
        values.push(cleanLimit);
        sets.push(`ai_daily_limit_override = $${values.length}`);
      }

      const res = await platformQuery(
        `UPDATE public.businesses
         SET ${sets.join(", ")}
         WHERE id = $1
         RETURNING id, name, ai_paused, ai_daily_limit_override`,
        values
      );

      if (!res.rows[0]) {
        return reply.code(404).send({ status: "error", message: "Bisnis tidak ditemukan" });
      }

      await recordPlatformAudit(actor.userId, "business_ai_limits_updated", "business", businessId, {
        ai_paused: res.rows[0].ai_paused,
        ai_daily_limit_override: res.rows[0].ai_daily_limit_override
      });

      return reply.send({ status: "ok", business: res.rows[0] });
    }
  );

  // =========================================================================
  // FITUR #2 & #7b: Override Langganan & Pemberian Paket Manual + Catatan Bayar
  // =========================================================================
  app.post<{
    Params: { businessId: string };
    Body: {
      plan_code: string;
      status: "active" | "trialing" | "grace" | "suspended";
      extend_days?: number;
      lifetime?: boolean;
      note?: string;
    };
  }>(
    "/platform/businesses/:businessId/subscription-override",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const { businessId } = request.params;
      const { plan_code, status, extend_days, lifetime, note } = request.body ?? {};

      if (!plan_code || !["active", "trialing", "grace", "suspended"].includes(status)) {
        return reply.code(400).send({ status: "error", message: "Kode paket atau status tidak valid" });
      }

      const planCheck = await platformQuery(
        `SELECT code, name, billing_interval FROM public.subscription_plans WHERE code = $1`,
        [plan_code]
      );
      if (!planCheck.rows[0]) {
        return reply.code(404).send({ status: "error", message: "Paket tidak ditemukan" });
      }

      const isLifetime = lifetime === true || planCheck.rows[0].billing_interval === "lifetime";
      const days = Math.max(1, Math.min(Number(extend_days ?? 30), 3650));

      const periodEndSql = isLifetime
        ? `'2099-12-31 23:59:59+07'::timestamptz`
        : `GREATEST(COALESCE(current_period_ends_at, NOW()), NOW()) + ($3 || ' days')::interval`;

      const trialEndSql =
        status === "trialing"
          ? `GREATEST(COALESCE(trial_ends_at, NOW()), NOW()) + ($3 || ' days')::interval`
          : `NULL`;

      const updated = await platformQuery(
        `UPDATE public.business_subscriptions
         SET plan_code = $2,
             status = $4,
             current_period_starts_at = COALESCE(current_period_starts_at, NOW()),
             current_period_ends_at = ${periodEndSql},
             trial_ends_at = ${trialEndSql},
             grace_ends_at = CASE WHEN $4 = 'grace' THEN NOW() + INTERVAL '7 days' ELSE NULL END,
             suspended_at = CASE WHEN $4 = 'suspended' THEN NOW() ELSE NULL END,
             scheduled_deletion_at = NULL,
             purge_after = NULL,
             updated_at = NOW()
         WHERE business_id = $1
         RETURNING id, business_id, plan_code, status, current_period_ends_at, trial_ends_at`,
        [businessId, plan_code, String(days), status]
      );

      if (!updated.rows[0]) {
        return reply.code(404).send({ status: "error", message: "Langganan bisnis tidak ditemukan" });
      }

      await recordPlatformAudit(actor.userId, "subscription_manual_override", "business", businessId, {
        plan_code,
        status,
        extend_days: isLifetime ? "lifetime" : days,
        note: note?.trim().slice(0, 300) || null
      });

      return reply.send({ status: "ok", subscription: updated.rows[0] });
    }
  );

  // =========================================================================
  // FITUR #3: Panel Kesehatan Layanan & Recovery Sesi WhatsApp
  // =========================================================================
  app.get("/platform/health", { config: { subscriptionExempt: true } }, async (request, reply) => {
    const actor = await requirePlatformAdmin(request, reply);
    if (!actor) return;

    const dbStart = Date.now();
    let dbOk = true;
    try {
      await checkDatabaseConnection();
    } catch {
      dbOk = false;
    }
    const dbLatency = Date.now() - dbStart;

    const wahaBase = (process.env.WAHA_BASE_URL ?? "http://waha:3000").replace(/\/+$/, "");
    const wahaKey = process.env.WAHA_API_KEY ?? "";
    const n8nBase = (process.env.N8N_BASE_URL ?? "http://n8n:5678").replace(/\/+$/, "");
    const routerBase = (process.env.ROUTER_URL ?? "http://9router:20128/v1/chat/completions").replace(/\/v1\/chat\/completions.*$/, "");
    const routerKey = process.env.ROUTER_API_KEY ?? "";

    const [waProbe, relayProbe, aiProbe, waStatsRes, aiConfig] = await Promise.all([
      probeHttp(`${wahaBase}/api/sessions?all=true`, wahaKey ? { "x-api-key": wahaKey } : {}),
      probeHttp(`${n8nBase}/healthz`),
      probeHttp(`${routerBase}/v1/models`, routerKey ? { Authorization: `Bearer ${routerKey}` } : {}),
      platformQuery(
        `SELECT status, COUNT(*)::int AS cnt FROM public.whatsapp_accounts GROUP BY status`
      ),
      getAiGlobalConfig()
    ]);

    const waCounts: Record<string, number> = {};
    for (const r of waStatsRes.rows) {
      waCounts[r.status] = Number(r.cnt);
    }

    const stuckRes = await platformQuery(
      `SELECT wa.id, wa.session_name, wa.phone_number, wa.status, b.name AS business_name
       FROM public.whatsapp_accounts wa
       JOIN public.businesses b ON b.id = wa.business_id
       ORDER BY (wa.status = 'error') DESC, wa.created_at DESC`
    );

    return reply.send({
      status: "ok",
      checked_at: new Date().toISOString(),
      services: [
        {
          id: "database",
          name: "Database Utama",
          ok: dbOk,
          latency_ms: dbLatency,
          summary: dbOk ? "Terkoneksi & RLS aktif" : "Koneksi terputus"
        },
        {
          id: "whatsapp_engine",
          name: "Mesin WhatsApp",
          ok: waProbe.ok,
          latency_ms: waProbe.latency_ms,
          summary: waProbe.ok
            ? `${waCounts.connected ?? 0} terhubung · ${waCounts.connecting ?? 0} menunggu QR · ${waCounts.error ?? 0} error`
            : waProbe.detail ?? "Tidak merespons"
        },
        {
          id: "automation_relay",
          name: "Relay Otomasi",
          ok: relayProbe.ok,
          latency_ms: relayProbe.latency_ms,
          summary: relayProbe.ok ? "Siap menerima webhook" : relayProbe.detail ?? "Tidak merespons"
        },
        {
          id: "ai_gateway",
          name: "Gateway AI",
          ok: aiProbe.ok,
          latency_ms: aiProbe.latency_ms,
          summary: aiProbe.ok ? `Aktif · model ${aiConfig.model}` : aiProbe.detail ?? "Tidak merespons"
        }
      ],
      whatsapp_accounts: stuckRes.rows
    });
  });

  app.post<{ Params: { accountId: string } }>(
    "/platform/whatsapp/:accountId/restart",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const { accountId } = request.params;
      const accRes = await platformQuery(
        `SELECT id, session_name, business_id FROM public.whatsapp_accounts WHERE id = $1`,
        [accountId]
      );
      const acc = accRes.rows[0];
      if (!acc) {
        return reply.code(404).send({ status: "error", message: "Akun WhatsApp tidak ditemukan" });
      }

      const wahaBase = (process.env.WAHA_BASE_URL ?? "http://waha:3000").replace(/\/+$/, "");
      const wahaKey = process.env.WAHA_API_KEY ?? "";
      const name = encodeURIComponent(acc.session_name);

      try {
        const restartRes = await fetch(`${wahaBase}/api/sessions/${name}/restart`, {
          method: "POST",
          headers: { "x-api-key": wahaKey, accept: "application/json" }
        });
        if (!restartRes.ok) {
          // Fallback: buat/mulai sesi baru jika belum ada di mesin WhatsApp
          await fetch(`${wahaBase}/api/sessions`, {
            method: "POST",
            headers: { "x-api-key": wahaKey, "content-type": "application/json" },
            body: JSON.stringify({ name: acc.session_name, start: true })
          });
        }
      } catch {
        return reply.code(502).send({ status: "error", message: "Gagal menghubungi Mesin WhatsApp" });
      }

      await platformQuery(
        `UPDATE public.whatsapp_accounts SET status = 'connecting' WHERE id = $1`,
        [accountId]
      );

      await recordPlatformAudit(actor.userId, "whatsapp_session_restarted", "whatsapp_account", accountId, {
        session_name: acc.session_name,
        business_id: acc.business_id
      });

      return reply.send({ status: "ok", message: "Sesi WhatsApp dimulai ulang." });
    }
  );

  // =========================================================================
  // FITUR #4: Pengumuman Global / Banner Maintenance
  // =========================================================================
  app.get("/platform/announcements", { config: { subscriptionExempt: true } }, async (request, reply) => {
    const actor = await requirePlatformAdmin(request, reply);
    if (!actor) return;

    const res = await platformQuery(
      `SELECT id, title, body, tone, is_active, starts_at, ends_at, created_at
       FROM public.platform_announcements
       ORDER BY created_at DESC
       LIMIT 50`
    );
    return reply.send({ status: "ok", announcements: res.rows });
  });

  app.post<{
    Body: { title: string; body: string; tone?: string; ends_at?: string | null };
  }>(
    "/platform/announcements",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const title = (request.body?.title ?? "").trim();
      const body = (request.body?.body ?? "").trim();
      const tone = ["info", "warning", "danger", "live"].includes(request.body?.tone ?? "")
        ? request.body!.tone!
        : "info";
      const endsAt = request.body?.ends_at ? new Date(request.body.ends_at).toISOString() : null;

      if (title.length < 3 || body.length < 5) {
        return reply.code(400).send({ status: "error", message: "Judul dan isi pengumuman wajib diisi" });
      }

      const res = await platformQuery(
        `INSERT INTO public.platform_announcements (title, body, tone, ends_at, created_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, title, body, tone, is_active, starts_at, ends_at, created_at`,
        [title.slice(0, 140), body.slice(0, 600), tone, endsAt, actor.userId]
      );

      await recordPlatformAudit(actor.userId, "announcement_created", "announcement", res.rows[0].id, {
        title: res.rows[0].title,
        tone
      });

      return reply.code(201).send({ status: "ok", announcement: res.rows[0] });
    }
  );

  app.patch<{ Params: { id: string }; Body: { is_active: boolean } }>(
    "/platform/announcements/:id",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const res = await platformQuery(
        `UPDATE public.platform_announcements SET is_active = $2 WHERE id = $1 RETURNING id, title, is_active`,
        [request.params.id, Boolean(request.body?.is_active)]
      );
      if (!res.rows[0]) return reply.code(404).send({ status: "error", message: "Pengumuman tidak ditemukan" });

      await recordPlatformAudit(actor.userId, "announcement_toggled", "announcement", request.params.id, {
        is_active: res.rows[0].is_active
      });

      return reply.send({ status: "ok", announcement: res.rows[0] });
    }
  );

  app.delete<{ Params: { id: string } }>(
    "/platform/announcements/:id",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const res = await platformQuery(
        `DELETE FROM public.platform_announcements WHERE id = $1 RETURNING id, title`,
        [request.params.id]
      );
      if (!res.rows[0]) return reply.code(404).send({ status: "error", message: "Pengumuman tidak ditemukan" });

      await recordPlatformAudit(actor.userId, "announcement_deleted", "announcement", request.params.id, {
        title: res.rows[0].title
      });

      return reply.send({ status: "ok" });
    }
  );

  // =========================================================================
  // FITUR #5: Audit Log Aksi Platform
  // =========================================================================
  app.get("/platform/audit-logs", { config: { subscriptionExempt: true } }, async (request, reply) => {
    const actor = await requirePlatformAdmin(request, reply);
    if (!actor) return;

    const res = await platformQuery(
      `SELECT id, actor_user_id, actor_email, action, target_type, target_id, details, created_at
       FROM public.platform_audit_logs
       ORDER BY created_at DESC
       LIMIT 100`
    );
    return reply.send({ status: "ok", logs: res.rows });
  });

  // =========================================================================
  // FITUR #6: Mode Bantuan Pelanggan (Read-Only Support View)
  // =========================================================================
  app.get<{ Params: { businessId: string } }>(
    "/platform/businesses/:businessId/support-view",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const { businessId } = request.params;
      const bizRes = await platformQuery(
        `SELECT b.id, b.name, b.slug, b.description, b.status, b.automation_enabled,
                b.ai_paused, b.ai_daily_limit_override, b.operating_hours, b.operating_days,
                sub.status AS sub_status, sub.plan_code, pl.name AS plan_name,
                sub.current_period_ends_at, sub.trial_ends_at
         FROM public.businesses b
         LEFT JOIN public.business_subscriptions sub ON sub.business_id = b.id
         LEFT JOIN public.subscription_plans pl ON pl.code = sub.plan_code
         WHERE b.id = $1`,
        [businessId]
      );
      if (!bizRes.rows[0]) {
        return reply.code(404).send({ status: "error", message: "Bisnis tidak ditemukan" });
      }

      const [productsRes, ordersRes, convsRes, waRes] = await Promise.all([
        platformQuery(
          `SELECT id, sku, name, price, stock_quantity, is_active
           FROM public.products
           WHERE business_id = $1
           ORDER BY updated_at DESC
           LIMIT 30`,
          [businessId]
        ),
        platformQuery(
          `SELECT o.id, o.order_number, o.status, o.payment_status, o.total_amount, o.created_at,
                  c.name AS customer_name, c.phone_number AS customer_phone
           FROM public.orders o
           LEFT JOIN public.customers c ON c.id = o.customer_id
           WHERE o.business_id = $1
           ORDER BY o.created_at DESC
           LIMIT 20`,
          [businessId]
        ),
        platformQuery(
          `SELECT cv.id, cv.status, cv.updated_at,
                  c.name AS customer_name, c.phone_number AS customer_phone,
                  (SELECT m.content FROM public.messages m WHERE m.conversation_id = cv.id ORDER BY m.created_at DESC LIMIT 1) AS last_message
           FROM public.conversations cv
           LEFT JOIN public.customers c ON c.id = cv.customer_id
           WHERE cv.business_id = $1
           ORDER BY cv.updated_at DESC
           LIMIT 20`,
          [businessId]
        ),
        platformQuery(
          `SELECT id, phone_number, session_name, status, created_at
           FROM public.whatsapp_accounts
           WHERE business_id = $1
           ORDER BY created_at DESC`,
          [businessId]
        )
      ]);

      await recordPlatformAudit(actor.userId, "support_view_opened", "business", businessId, {
        business_name: bizRes.rows[0].name
      });

      return reply.send({
        status: "ok",
        read_only: true,
        business: bizRes.rows[0],
        products: productsRes.rows,
        orders: ordersRes.rows,
        conversations: convsRes.rows,
        whatsapp_accounts: waRes.rows
      });
    }
  );

  // =========================================================================
  // FITUR #7: Kupon & Promo Platform
  // =========================================================================
  app.get("/platform/coupons", { config: { subscriptionExempt: true } }, async (request, reply) => {
    const actor = await requirePlatformAdmin(request, reply);
    if (!actor) return;

    const res = await platformQuery(
      `SELECT id, code, description, discount_type, discount_value, max_uses, used_count, expires_at, is_active, created_at
       FROM public.platform_coupons
       ORDER BY created_at DESC
       LIMIT 100`
    );
    return reply.send({ status: "ok", coupons: res.rows });
  });

  app.post<{
    Body: {
      code: string;
      description?: string;
      discount_type: "percent" | "fixed_idr";
      discount_value: number;
      max_uses?: number | null;
      expires_at?: string | null;
    };
  }>(
    "/platform/coupons",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const code = (request.body?.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      const discountType = request.body?.discount_type;
      const discountValue = Number(request.body?.discount_value ?? 0);
      const maxUses = request.body?.max_uses ? Math.max(1, Number(request.body.max_uses)) : null;
      const expiresAt = request.body?.expires_at ? new Date(request.body.expires_at).toISOString() : null;

      if (code.length < 3 || !["percent", "fixed_idr"].includes(discountType) || discountValue <= 0) {
        return reply.code(400).send({ status: "error", message: "Kode kupon, tipe, atau nominal diskon tidak valid" });
      }
      if (discountType === "percent" && discountValue > 100) {
        return reply.code(400).send({ status: "error", message: "Diskon persen maksimal 100%" });
      }

      try {
        const res = await platformQuery(
          `INSERT INTO public.platform_coupons (code, description, discount_type, discount_value, max_uses, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, code, description, discount_type, discount_value, max_uses, used_count, expires_at, is_active, created_at`,
          [code.slice(0, 32), (request.body?.description ?? "").trim().slice(0, 200) || null, discountType, Math.round(discountValue), maxUses, expiresAt]
        );
        await recordPlatformAudit(actor.userId, "coupon_created", "coupon", res.rows[0].id, {
          code,
          discount_type: discountType,
          discount_value: discountValue
        });
        return reply.code(201).send({ status: "ok", coupon: res.rows[0] });
      } catch (err: any) {
        if (err?.code === "23505") {
          return reply.code(409).send({ status: "error", message: "Kode kupon sudah ada" });
        }
        throw err;
      }
    }
  );

  app.patch<{ Params: { id: string }; Body: { is_active: boolean } }>(
    "/platform/coupons/:id",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const res = await platformQuery(
        `UPDATE public.platform_coupons SET is_active = $2 WHERE id = $1 RETURNING id, code, is_active`,
        [request.params.id, Boolean(request.body?.is_active)]
      );
      if (!res.rows[0]) return reply.code(404).send({ status: "error", message: "Kupon tidak ditemukan" });

      await recordPlatformAudit(actor.userId, "coupon_toggled", "coupon", request.params.id, {
        code: res.rows[0].code,
        is_active: res.rows[0].is_active
      });

      return reply.send({ status: "ok", coupon: res.rows[0] });
    }
  );

  app.delete<{ Params: { id: string } }>(
    "/platform/coupons/:id",
    { config: { subscriptionExempt: true } },
    async (request, reply) => {
      const actor = await requirePlatformAdmin(request, reply);
      if (!actor) return;

      const res = await platformQuery(
        `DELETE FROM public.platform_coupons WHERE id = $1 RETURNING id, code`,
        [request.params.id]
      );
      if (!res.rows[0]) return reply.code(404).send({ status: "error", message: "Kupon tidak ditemukan" });

      await recordPlatformAudit(actor.userId, "coupon_deleted", "coupon", request.params.id, {
        code: res.rows[0].code
      });

      return reply.send({ status: "ok" });
    }
  );
}
