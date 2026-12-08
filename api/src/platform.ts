import type { FastifyInstance } from "fastify";
import { platformQuery } from "./db.js";

type PlatformUser = {
  id: string;
  email: string;
  status: string;
  email_verified_at: string | null;
  is_platform_admin: boolean;
  onboarding_completed_at: string | null;
  owned_businesses: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
  }>;
};

type PlatformBusiness = {
  id: string;
  name: string;
  slug: string;
  status: string;
  timezone: string;
  automation_enabled: boolean;
  created_at: string;
  updated_at: string;
  owner: {
    user_id: string;
    email: string;
    full_name: string | null;
    phone: string | null;
  } | null;
  subscription: {
    status: string | null;
    plan_code: string | null;
    plan_name: string | null;
    price_idr: number | null;
    billing_interval: string | null;
    trial_ends_at: string | null;
    current_period_ends_at: string | null;
    grace_ends_at: string | null;
    suspended_at: string | null;
  } | null;
  stats: {
    products: number;
    orders: number;
    members: number;
  };
};

type JwtPayload = { sub?: string; is_platform_admin?: boolean };

/** Verifikasi JWT + cek platform admin. Harus dipanggil di awal setiap handler platform. */
async function requirePlatformAdmin(request: any, reply: any): Promise<boolean> {
  try {
    await request.jwtVerify();
  } catch {
    return reply.code(401).send({
      status: "error",
      message: "Token tidak valid atau sudah kedaluwarsa"
    });
  }

  const user = request.user as JwtPayload | undefined;
  if (!user || !user.is_platform_admin) {
    return reply.code(403).send({
      status: "error",
      message: "Hanya admin platform yang dapat mengakses halaman ini."
    });
  }
  return true;
}

async function getPlatformUser(userId: string): Promise<PlatformUser | null> {
  const result = await platformQuery(
    `SELECT u.id, u.email, u.status, u.email_verified_at,
            u.is_platform_admin, u.onboarding_completed_at
     FROM public.app_users u
     WHERE u.id = $1`,
    [userId]
  );
  if (!result.rows[0]) return null;

  const bizResult = await platformQuery(
    `SELECT b.id, b.name, b.slug, b.status
     FROM public.businesses b
     JOIN public.business_users bu ON bu.business_id = b.id
     WHERE bu.user_id = $1
     ORDER BY bu.created_at ASC`,
    [userId]
  );

  return {
    id: result.rows[0].id,
    email: result.rows[0].email,
    status: result.rows[0].status,
    email_verified_at: result.rows[0].email_verified_at,
    is_platform_admin: result.rows[0].is_platform_admin === true,
    onboarding_completed_at: result.rows[0].onboarding_completed_at,
    owned_businesses: bizResult.rows.map(row => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: row.status
    }))
  };
}

export async function registerPlatformRoutes(app: FastifyInstance): Promise<void> {
  // ===================================================
  // Statistik platform
  // ===================================================
  app.get<{ Querystring?: {} }>(
    "/platform/stats",
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const users = await platformQuery("SELECT count(*) AS total FROM public.app_users");
      const businesses = await platformQuery(
        "SELECT count(*) AS total FROM public.businesses"
      );
      const byStatus = await platformQuery(
        `SELECT status, count(*) AS total
         FROM public.businesses
         GROUP BY status
         ORDER BY status`
      );
      const subscriptions = await platformQuery(
        `SELECT s.status, count(*) AS total
         FROM public.business_subscriptions s
         GROUP BY s.status
         ORDER BY s.status`
      );
      const products = await platformQuery(
        "SELECT count(*) AS total FROM public.products"
      );
      const orders = await platformQuery(
        "SELECT count(*) AS total FROM public.orders"
      );

      return reply.send({
        status: "ok",
        stats: {
          total_users: Number(users.rows[0]?.total ?? 0),
          total_businesses: Number(businesses.rows[0]?.total ?? 0),
          total_products: Number(products.rows[0]?.total ?? 0),
          total_orders: Number(orders.rows[0]?.total ?? 0),
          businesses_by_status: byStatus.rows,
          subscriptions_by_status: subscriptions.rows
        }
      });
    }
  );

  // ===================================================
  // Daftar semua bisnis (platform view)
  // ===================================================
  app.get<{ Querystring?: { status?: string; search?: string } }>(
    "/platform/businesses",
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const { status, search } = request.query as {
        status?: string;
        search?: string;
      };

      let sql = `
        SELECT b.id, b.name, b.slug, b.status, b.timezone, b.automation_enabled,
               b.created_at, b.updated_at,
               bu.user_id AS owner_user_id, u.email AS owner_email, u.full_name AS owner_name,
               s.status AS subscription_status, p.name AS plan_name,
               s.trial_ends_at, s.current_period_ends_at, s.grace_ends_at, s.suspended_at
        FROM public.businesses b
        JOIN public.business_users bu ON bu.business_id = b.id AND bu.role = 'owner'
        JOIN public.app_users u ON u.id = bu.user_id
        LEFT JOIN public.business_subscriptions s ON s.business_id = b.id
        LEFT JOIN public.subscription_plans p ON p.code = s.plan_code
        WHERE 1 = 1
      `;
      const values: unknown[] = [];

      if (status) {
        values.push(status);
        sql += ` AND b.status = $${values.length}`;
      }
      if (search) {
        values.push(`%${search}%`);
        sql += ` AND (b.name ILIKE $${values.length} OR b.slug ILIKE $${values.length})`;
      }

      sql += ` ORDER BY b.created_at DESC`;

      const result = await platformQuery(sql, values);

      const businesses: PlatformBusiness[] = [];
      for (const row of result.rows) {
        const stats = await platformQuery(
          `SELECT
             (SELECT count(*) FROM public.products WHERE business_id = $1) AS products,
             (SELECT count(*) FROM public.orders WHERE business_id = $1) AS orders,
             (SELECT count(*) FROM public.business_users WHERE business_id = $1) AS members`,
          [row.id]
        );
        businesses.push({
          id: row.id,
          name: row.name,
          slug: row.slug,
          status: row.status,
          timezone: row.timezone,
          automation_enabled: row.automation_enabled === true,
          created_at: row.created_at,
          updated_at: row.updated_at,
          owner: row.owner_user_id
            ? {
                user_id: row.owner_user_id,
                email: row.owner_email,
                full_name: row.owner_name,
                phone: null
              }
            : null,
          subscription: row.subscription_status
            ? {
                status: row.subscription_status,
                plan_code: null,
                plan_name: row.plan_name,
                price_idr: null,
                billing_interval: null,
                trial_ends_at: row.trial_ends_at,
                current_period_ends_at: row.current_period_ends_at,
                grace_ends_at: row.grace_ends_at,
                suspended_at: row.suspended_at
              }
            : null,
          stats: {
            products: Number(stats.rows[0]?.products ?? 0),
            orders: Number(stats.rows[0]?.orders ?? 0),
            members: Number(stats.rows[0]?.members ?? 0)
          }
        });
      }

      return reply.send({ status: "ok", total: businesses.length, businesses });
    }
  );

  // ===================================================
  // Detail satu bisnis (platform view)
  // ===================================================
  app.get<{ Params: { businessId: string } }>(
    "/platform/businesses/:businessId",
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const { businessId } = request.params;

      const biz = await platformQuery(
        `SELECT b.id, b.name, b.slug, b.status, b.timezone, b.automation_enabled, b.created_at, b.updated_at
         FROM public.businesses b
         WHERE b.id = $1`,
        [businessId]
      );
      if (!biz.rows[0]) return reply.code(404).send({ status: "error", message: "Bisnis tidak ditemukan" });

      const owner = await platformQuery(
        `SELECT bu.user_id, u.email, u.full_name, u.phone, bu.created_at
         FROM public.business_users bu
         JOIN public.app_users u ON u.id = bu.user_id
         WHERE bu.business_id = $1 AND bu.role = 'owner'`,
        [businessId]
      );

      const subscription = await platformQuery(
        `SELECT s.status, s.plan_code, s.trial_ends_at, s.current_period_ends_at,
                s.grace_ends_at, s.suspended_at, s.scheduled_deletion_at,
                p.name AS plan_name, p.price_idr, p.billing_interval
         FROM public.business_subscriptions s
         LEFT JOIN public.subscription_plans p ON p.code = s.plan_code
         WHERE s.business_id = $1`,
        [businessId]
      );

      const members = await platformQuery(
        `SELECT bu.user_id, u.email, u.full_name, bu.role, bu.created_at
         FROM public.business_users bu
         JOIN public.app_users u ON u.id = bu.user_id
         WHERE bu.business_id = $1
         ORDER BY CASE bu.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, bu.created_at ASC`,
        [businessId]
      );

      const stats = await platformQuery(
        `SELECT
           (SELECT count(*) FROM public.products WHERE business_id = $1) AS products,
           (SELECT count(*) FROM public.orders WHERE business_id = $1) AS orders,
           (SELECT count(*) FROM public.business_users WHERE business_id = $1) AS members`,
        [businessId]
      );

      return reply.send({
        status: "ok",
        business: {
          id: biz.rows[0].id,
          name: biz.rows[0].name,
          slug: biz.rows[0].slug,
          status: biz.rows[0].status,
          timezone: biz.rows[0].timezone,
          automation_enabled: biz.rows[0].automation_enabled === true,
          created_at: biz.rows[0].created_at,
          updated_at: biz.rows[0].updated_at,
          owner: owner.rows[0]
            ? {
                user_id: owner.rows[0].user_id,
                email: owner.rows[0].email,
                full_name: owner.rows[0].full_name,
                phone: owner.rows[0].phone
              }
            : null,
          subscription: subscription.rows[0] ?? null,
          members: members.rows,
          stats: {
            products: Number(stats.rows[0]?.products ?? 0),
            orders: Number(stats.rows[0]?.orders ?? 0),
            members: Number(stats.rows[0]?.members ?? 0)
          }
        }
      });
    }
  );

  // ===================================================
  // Ubah status bisnis (suspend / aktifkan / tutup)
  // ===================================================
  app.patch<{ Params: { businessId: string }; Body: { status: string } }>(
    "/platform/businesses/:businessId",
    {
      // Route platform dikecualikan dari guard langganan tenant.
      config: { subscriptionExempt: true },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["status"],
          properties: {
            status: { type: "string", enum: ["active", "suspended", "closed"] }
          }
        }
      }
    },
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const { businessId } = request.params;
      const { status } = request.body;

      const result = await platformQuery(
        `UPDATE public.businesses
         SET status = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, name, status`,
        [status, businessId]
      );

      if (!result.rows[0]) return reply.code(404).send({ status: "error", message: "Bisnis tidak ditemukan" });

      return reply.send({ status: "ok", business: result.rows[0] });
    }
  );

  // ===================================================
  // Automasi per bisnis: on/off balasan bot (workflow n8n tunggal).
  // ===================================================
  app.patch<{ Params: { businessId: string }; Body: { automation_enabled: boolean } }>(
    "/platform/businesses/:businessId/automation",
    {
      // Route platform dikecualikan dari guard langganan tenant.
      config: { subscriptionExempt: true },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["automation_enabled"],
          properties: {
            automation_enabled: { type: "boolean" }
          }
        }
      }
    },
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const { businessId } = request.params;
      const { automation_enabled } = request.body;

      const result = await platformQuery(
        `UPDATE public.businesses
         SET automation_enabled = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, name, automation_enabled`,
        [automation_enabled, businessId]
      );

      if (!result.rows[0]) return reply.code(404).send({ status: "error", message: "Bisnis tidak ditemukan" });

      return reply.send({ status: "ok", business: result.rows[0] });
    }
  );

  // ===================================================
  // Ringkasan automasi: status infrastruktur + toggle per bisnis.
  // ===================================================
  app.get("/platform/automation", async (request, reply) => {
    if (!(await requirePlatformAdmin(request, reply))) return;

    const rows = await platformQuery(
      `SELECT b.id, b.name, b.slug, b.status, b.automation_enabled,
              (SELECT count(*) FROM public.whatsapp_accounts w
               WHERE w.business_id = b.id AND w.status = 'connected') AS wa_connected
       FROM public.businesses b
       ORDER BY b.name ASC`
    );

    return reply.send({
      status: "ok",
      automation: {
        // Infrastruktur dibaca dari env yang dipakai API, bukan di hardcode.
        webhook_configured: Boolean(process.env.WAHA_HOOK_URL),
        n8n_configured: Boolean(process.env.N8N_BASE_URL || process.env.N8N_WEBHOOK_URL),
        items: rows.rows.map(row => ({
          id: row.id,
          name: row.name,
          slug: row.slug,
          status: row.status,
          automation_enabled: row.automation_enabled === true,
          wa_connected: Number(row.wa_connected ?? 0)
        }))
      }
    });
  });

  // ===================================================
  // Daftar semua user (platform view)
  // ===================================================
  app.get<{ Querystring?: { status?: string; search?: string } }>(
    "/platform/users",
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const { status, search } = request.query as {
        status?: string;
        search?: string;
      };

      let sql = `
        SELECT u.id, u.email, u.status, u.email_verified_at,
               u.is_platform_admin, u.onboarding_completed_at, u.created_at
        FROM public.app_users u
        WHERE 1 = 1
      `;
      const values: unknown[] = [];

      if (status) {
        values.push(status);
        sql += ` AND u.status = $${values.length}`;
      }
      if (search) {
        values.push(`%${search}%`);
        sql += ` AND (u.email ILIKE $${values.length})`;
      }

      sql += ` ORDER BY u.created_at DESC`;

      const result = await platformQuery(sql, values);
      const users: PlatformUser[] = [];

      for (const row of result.rows) {
        const bizResult = await platformQuery(
          `SELECT b.id, b.name, b.slug, b.status
           FROM public.businesses b
           JOIN public.business_users bu ON bu.business_id = b.id
           WHERE bu.user_id = $1
           ORDER BY bu.created_at ASC`,
          [row.id]
        );
        users.push({
          id: row.id,
          email: row.email,
          status: row.status,
          email_verified_at: row.email_verified_at,
          is_platform_admin: row.is_platform_admin === true,
          onboarding_completed_at: row.onboarding_completed_at,
          owned_businesses: bizResult.rows.map(b => ({
            id: b.id,
            name: b.name,
            slug: b.slug,
            status: b.status
          }))
        });
      }

      return reply.send({ status: "ok", total: users.length, users });
    }
  );

  // ===================================================
  // Ubah status user (aktif / suspended)
  // ===================================================
  app.patch<{ Params: { userId: string }; Body: { status: string } }>(
    "/platform/users/:userId",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["status"],
          properties: {
            status: { type: "string", enum: ["active", "suspended"] }
          }
        }
      }
    },
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const { userId } = request.params;
      const { status } = request.body;

      const caller = request.user as { sub?: string } | undefined;
      if (caller?.sub === userId) {
        return reply.code(400).send({
          status: "error",
          message: "Tidak dapat menonaktifkan akun platform admin sendiri."
        });
      }

      const result = await platformQuery(
        `UPDATE public.app_users
         SET status = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, email, status`,
        [status, userId]
      );

      if (!result.rows[0]) return reply.code(404).send({ status: "error", message: "User tidak ditemukan" });

      return reply.send({ status: "ok", user: result.rows[0] });
    }
  );

  // ===================================================
  // Trafik & chat masuk
  // ===================================================
  app.get<{ Querystring?: { days?: string; businessId?: string } }>(
    "/platform/traffic",
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const requested = Number((request.query as { days?: string })?.days ?? 14);
      const days = Number.isFinite(requested) ? Math.min(90, Math.max(1, Math.floor(requested))) : 14;
      const rawBiz = (request.query as { businessId?: string })?.businessId ?? null;
      const businessId = rawBiz && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawBiz) ? rawBiz : null;
      // days = $1, businessId = $2 (hanya ada saat difilter).
      // totals tidak memakai $1 (days), jadi scope-nya sendiri: $1 = businessId.
      const scope = businessId ? " AND business_id = $1" : "";
      const messagesScope = businessId ? " AND m.business_id = $2" : "";
      const args: unknown[] = businessId ? [days, businessId] : [days];
      const totalsArgs: unknown[] = businessId ? [businessId] : [];

      const totals = await platformQuery(
        `SELECT
           (SELECT count(*) FROM public.conversations WHERE true${scope}) AS conversations,
           (SELECT count(*) FROM public.messages m WHERE true${scope}) AS messages,
           (SELECT count(*) FROM public.messages m
             WHERE m.direction = 'inbound'${scope}) AS inbound,
           (SELECT count(*) FROM public.messages m
             WHERE m.direction = 'outbound'${scope}) AS outbound,
           (SELECT count(*) FROM public.messages m
             WHERE m.created_at >= NOW() - INTERVAL '24 hours'${scope}) AS messages_24h,
           (SELECT count(DISTINCT m.conversation_id) FROM public.messages m
             WHERE m.created_at >= NOW() - INTERVAL '24 hours'${scope}) AS active_conversations_24h,
           (SELECT count(*) FROM public.customers WHERE true${scope}) AS customers,
           (SELECT count(*) FROM public.whatsapp_accounts
             WHERE status = 'connected'${scope}) AS connected_accounts`,
        totalsArgs
      );

      const perDay = await platformQuery(
        `SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
                COALESCE(count(m.id), 0) AS total,
                COALESCE(count(m.id) FILTER (WHERE m.direction = 'inbound'), 0) AS inbound,
                COALESCE(count(m.id) FILTER (WHERE m.direction = 'outbound'), 0) AS outbound
         FROM generate_series(
                (CURRENT_DATE - ($1::int - 1)),
                CURRENT_DATE,
                INTERVAL '1 day'
              ) AS d(day)
         LEFT JOIN public.messages m
           ON m.created_at >= d.day AND m.created_at < d.day + INTERVAL '1 day'${messagesScope}
         GROUP BY d.day
         ORDER BY d.day`,
        args
      );

      const topBusinesses = await platformQuery(
        `SELECT b.id, b.name, b.slug, b.status,
                COALESCE(cx.conversations, 0) AS conversations,
                COALESCE(mx.messages, 0) AS messages,
                COALESCE(mx.inbound, 0) AS inbound,
                COALESCE(mx.messages_24h, 0) AS messages_24h,
                mx.last_message_at
         FROM public.businesses b
         LEFT JOIN (
           SELECT business_id, count(*) AS conversations
           FROM public.conversations GROUP BY business_id
         ) cx ON cx.business_id = b.id
         LEFT JOIN (
           SELECT business_id,
                  count(*) AS messages,
                  count(*) FILTER (WHERE direction = 'inbound') AS inbound,
                  count(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours') AS messages_24h,
                  max(created_at) AS last_message_at
           FROM public.messages GROUP BY business_id
         ) mx ON mx.business_id = b.id
         WHERE ($1::uuid IS NULL OR b.id = $1::uuid)
         ORDER BY COALESCE(mx.messages_24h, 0) DESC, COALESCE(mx.messages, 0) DESC, b.name ASC
         LIMIT 50`,
        [businessId]
      );

      const recentMessages = await platformQuery(
        `SELECT m.id, m.business_id, b.name AS business_name,
                m.conversation_id, m.direction, m.message_type,
                left(coalesce(m.content, ''), 280) AS content,
                (m.media_url IS NOT NULL) AS has_media,
                m.created_at,
                c.name AS customer_name, c.phone_number AS customer_phone,
                wa.phone_number AS account_phone
         FROM public.messages m
         JOIN public.businesses b ON b.id = m.business_id
         LEFT JOIN public.conversations cv ON cv.id = m.conversation_id
         LEFT JOIN public.customers c ON c.id = cv.customer_id
         LEFT JOIN public.whatsapp_accounts wa ON wa.id = cv.whatsapp_account_id
         WHERE ($1::uuid IS NULL OR m.business_id = $1::uuid)
         ORDER BY m.created_at DESC
         LIMIT 60`,
        [businessId]
      );

      const byType = await platformQuery(
        `SELECT m.message_type, count(*) AS total
         FROM public.messages m
         WHERE m.created_at >= NOW() - ($1::int * INTERVAL '1 day')${messagesScope}
         GROUP BY m.message_type
         ORDER BY total DESC`,
        args
      );

      return reply.send({
        status: "ok",
        window_days: days,
        business_id: businessId,
        totals: totals.rows[0],
        per_day: perDay.rows,
        businesses: topBusinesses.rows,
        recent_messages: recentMessages.rows,
        by_type: byType.rows
      });
    }
  );

  // Daftar percakapan, opsional difilter per bisnis.
  app.get<{ Querystring?: { businessId?: string; limit?: string } }>(
    "/platform/conversations",
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const rawLimit = Number((request.query as { limit?: string })?.limit ?? 50);
      const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.floor(rawLimit))) : 50;
      const businessId = (request.query as { businessId?: string })?.businessId ?? null;

      const result = await platformQuery(
        `SELECT cv.id, cv.business_id, b.name AS business_name, cv.status,
                cv.assigned_to, cv.created_at, cv.updated_at,
                c.name AS customer_name, c.phone_number AS customer_phone,
                wa.phone_number AS account_phone,
                COALESCE(msg.total, 0) AS message_count,
                COALESCE(msg.inbound, 0) AS inbound_count,
                msg.last_message_at,
                left(msg.last_content, 160) AS last_content
         FROM public.conversations cv
         JOIN public.businesses b ON b.id = cv.business_id
         LEFT JOIN public.customers c ON c.id = cv.customer_id
         LEFT JOIN public.whatsapp_accounts wa ON wa.id = cv.whatsapp_account_id
         LEFT JOIN (
           SELECT conversation_id,
                  count(*) AS total,
                  count(*) FILTER (WHERE direction = 'inbound') AS inbound,
                  max(created_at) AS last_message_at,
                  (array_agg(content ORDER BY created_at DESC))[1] AS last_content
           FROM public.messages GROUP BY conversation_id
         ) msg ON msg.conversation_id = cv.id
         WHERE ($1::uuid IS NULL OR cv.business_id = $1::uuid)
         ORDER BY COALESCE(msg.last_message_at, cv.updated_at) DESC
         LIMIT $2`,
        [businessId, limit]
      );

      return reply.send({ status: "ok", conversations: result.rows });
    }
  );

  // ===================================================
  // Langganan & pendapatan platform
  // ===================================================
  app.get<{ Querystring?: {} }>("/platform/subscriptions", async (request, reply) => {
    if (!(await requirePlatformAdmin(request, reply))) return;

    const summary = await platformQuery(
      `SELECT
         count(*) AS total,
         count(*) FILTER (WHERE s.status = 'active') AS active,
         count(*) FILTER (WHERE s.status = 'trialing') AS trialing,
         count(*) FILTER (WHERE s.status = 'grace') AS grace,
         count(*) FILTER (WHERE s.status = 'suspended') AS suspended,
         count(*) FILTER (WHERE s.status = 'scheduled_for_deletion') AS scheduled_for_deletion
       FROM public.business_subscriptions s`
    );

    // Pendapatan = jumlah harga paket untuk langganan aktif, dinormalkan
    // ke nilai bulanan (tahunan dibagi 12) supaya bisa dijumlahkan.
    const revenue = await platformQuery(
      `SELECT
         COALESCE(sum(
           CASE WHEN p.billing_interval = 'year' THEN p.price_idr / 12.0 ELSE p.price_idr END
         ) FILTER (WHERE s.status IN ('active', 'trialing')), 0) AS mrr,
         COALESCE(sum(p.price_idr) FILTER (WHERE s.status IN ('active', 'trialing')), 0) AS contracted
       FROM public.business_subscriptions s
       JOIN public.subscription_plans p ON p.code = s.plan_code`
    );

    const plans = await platformQuery(
      `SELECT p.code, p.name, p.price_idr, p.billing_interval,
              p.product_limit, p.staff_limit, p.whatsapp_account_limit,
              p.ai_max_tokens, p.ai_custom_prompt_allowed,
              count(s.business_id) AS subscribers,
              COALESCE(sum(
                CASE WHEN p.billing_interval = 'year' THEN p.price_idr / 12.0 ELSE p.price_idr END
              ) FILTER (WHERE s.status IN ('active', 'trialing')), 0) AS mrr
       FROM public.subscription_plans p
       LEFT JOIN public.business_subscriptions s ON s.plan_code = p.code
       GROUP BY p.code, p.name, p.price_idr, p.billing_interval,
                p.product_limit, p.staff_limit, p.whatsapp_account_limit,
                p.ai_max_tokens, p.ai_custom_prompt_allowed
       ORDER BY p.price_idr ASC`
    );

    const invoices = await platformQuery(
      `SELECT i.status, count(*) AS total,
              COALESCE(sum(i.amount_idr), 0) AS amount
       FROM public.subscription_invoices i
       GROUP BY i.status
       ORDER BY i.status`
    );

    const expiringSoon = await platformQuery(
      `SELECT b.id AS business_id, b.name AS business_name,
              s.status, s.plan_code, s.current_period_ends_at, s.grace_ends_at
       FROM public.business_subscriptions s
       JOIN public.businesses b ON b.id = s.business_id
       WHERE s.status IN ('active', 'trialing', 'grace')
         AND s.current_period_ends_at IS NOT NULL
         AND s.current_period_ends_at <= NOW() + INTERVAL '7 days'
       ORDER BY s.current_period_ends_at ASC
       LIMIT 50`
    );

    return reply.send({
      status: "ok",
      summary: summary.rows[0],
      revenue: revenue.rows[0],
      plans: plans.rows,
      invoices: invoices.rows,
      expiring_soon: expiringSoon.rows
    });
  });

  // ===================================================
  // Status nomor WhatsApp lintas bisnis (armada gateway)
  // ===================================================
  app.get<{ Querystring?: { status?: string } }>("/platform/whatsapp", async (request, reply) => {
    if (!(await requirePlatformAdmin(request, reply))) return;

    const status = (request.query as { status?: string })?.status ?? null;

    const summary = await platformQuery(
      `SELECT status, count(*) AS total
       FROM public.whatsapp_accounts
       GROUP BY status
       ORDER BY status`
    );

    const accounts = await platformQuery(
      `SELECT wa.id, wa.business_id, b.name AS business_name, b.status AS business_status,
              wa.phone_number, wa.status, wa.session_name, wa.created_at,
              COALESCE(cv.total, 0) AS conversations,
              msg.last_message_at
       FROM public.whatsapp_accounts wa
       JOIN public.businesses b ON b.id = wa.business_id
       LEFT JOIN (
         SELECT whatsapp_account_id, count(*) AS total
         FROM public.conversations GROUP BY whatsapp_account_id
       ) cv ON cv.whatsapp_account_id = wa.id
       LEFT JOIN (
         SELECT cv2.whatsapp_account_id, max(m.created_at) AS last_message_at
         FROM public.conversations cv2
         JOIN public.messages m ON m.conversation_id = cv2.id
         GROUP BY cv2.whatsapp_account_id
       ) msg ON msg.whatsapp_account_id = wa.id
       WHERE ($1::text IS NULL OR wa.status = $1::text)
       ORDER BY wa.created_at DESC
       LIMIT 200`,
      [status]
    );

    return reply.send({ status: "ok", summary: summary.rows, accounts: accounts.rows });
  });

  // ===================================================
  // Manajemen Paket Langganan & Limit Fitur Platform
  // ===================================================
  app.get("/platform/plans", async (request, reply) => {
    if (!(await requirePlatformAdmin(request, reply))) return;

    const plans = await platformQuery(
      `SELECT p.code, p.name, p.billing_interval, p.price_idr,
              p.product_limit, p.staff_limit, p.whatsapp_account_limit,
              p.ai_max_tokens, p.ai_custom_prompt_allowed, p.is_active,
              p.created_at, p.updated_at
       FROM public.subscription_plans p
       ORDER BY p.price_idr ASC`
    );

    return reply.send({ status: "ok", plans: plans.rows });
  });

  app.patch<{
    Params: { code: string };
    Body: {
      ai_max_tokens?: number;
      ai_custom_prompt_allowed?: boolean;
      price_idr?: number;
      product_limit?: number;
      staff_limit?: number;
      whatsapp_account_limit?: number;
      is_active?: boolean;
    };
  }>(
    "/platform/plans/:code",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            ai_max_tokens: { type: "integer", minimum: 30, maximum: 4000 },
            ai_custom_prompt_allowed: { type: "boolean" },
            price_idr: { type: "integer", minimum: 0 },
            product_limit: { type: "integer", minimum: 1 },
            staff_limit: { type: "integer", minimum: 1 },
            whatsapp_account_limit: { type: "integer", minimum: 1 },
            is_active: { type: "boolean" }
          }
        }
      }
    },
    async (request, reply) => {
      if (!(await requirePlatformAdmin(request, reply))) return;

      const { code } = request.params;
      const {
        ai_max_tokens,
        ai_custom_prompt_allowed,
        price_idr,
        product_limit,
        staff_limit,
        whatsapp_account_limit,
        is_active
      } = request.body;

      const sets: string[] = ["updated_at = NOW()"];
      const values: unknown[] = [code];

      if (ai_max_tokens !== undefined) {
        values.push(ai_max_tokens);
        sets.push(`ai_max_tokens = $${values.length}`);
      }
      if (ai_custom_prompt_allowed !== undefined) {
        values.push(ai_custom_prompt_allowed);
        sets.push(`ai_custom_prompt_allowed = $${values.length}`);
      }
      if (price_idr !== undefined) {
        values.push(price_idr);
        sets.push(`price_idr = $${values.length}`);
      }
      if (product_limit !== undefined) {
        values.push(product_limit);
        sets.push(`product_limit = $${values.length}`);
      }
      if (staff_limit !== undefined) {
        values.push(staff_limit);
        sets.push(`staff_limit = $${values.length}`);
      }
      if (whatsapp_account_limit !== undefined) {
        values.push(whatsapp_account_limit);
        sets.push(`whatsapp_account_limit = $${values.length}`);
      }
      if (is_active !== undefined) {
        values.push(is_active);
        sets.push(`is_active = $${values.length}`);
      }

      if (sets.length === 1) {
        return reply.code(400).send({ status: "error", message: "Tidak ada field yang diubah" });
      }

      const result = await platformQuery(
        `UPDATE public.subscription_plans
         SET ${sets.join(", ")}
         WHERE code = $1
         RETURNING code, name, billing_interval, price_idr,
                   product_limit, staff_limit, whatsapp_account_limit,
                   ai_max_tokens, ai_custom_prompt_allowed, is_active, updated_at`,
        values
      );

      if (!result.rows[0]) {
        return reply.code(404).send({ status: "error", message: "Paket langganan tidak ditemukan" });
      }

      return reply.send({ status: "ok", plan: result.rows[0] });
    }
  );
}
