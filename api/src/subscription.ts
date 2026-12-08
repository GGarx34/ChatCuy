import type { FastifyInstance } from "fastify";
import { query, withTenantTransaction } from "./db.js";
import { BILLING_NOTICES, notifyBilling } from "./billing-notify.js";

const SUSPENDED_STATUSES = new Set(["suspended", "scheduled_for_deletion"]);

export const SUBSCRIPTION_BLOCKED_MESSAGE =
  "Langganan bisnis tidak aktif. Buka halaman langganan untuk mengaktifkan kembali.";

export type SubscriptionState = {
  status: string;
  trial_ends_at: Date | null;
  current_period_ends_at: Date | null;
  grace_ends_at: Date | null;
  suspended_at: Date | null;
  scheduled_deletion_at: Date | null;
};

export async function getSubscriptionState(
  userId: string,
  businessId: string
): Promise<SubscriptionState | null> {
  return withTenantTransaction(
    { userId, businessId },
    async client => {
      const result = await client.query(
        `SELECT status, trial_ends_at, current_period_ends_at, grace_ends_at,
                suspended_at, scheduled_deletion_at
         FROM public.business_subscriptions
         WHERE business_id = $1`,
        [businessId]
      );
      return result.rows[0] ?? null;
    }
  );
}

export async function isBusinessWritable(
  userId: string,
  businessId: string
): Promise<{ writable: boolean; state: SubscriptionState | null; member: boolean }> {
  // Bukan anggota bisnis: tolak sebagai 403, jangan lolos sebagai "tanpa langganan".
  const state = await withTenantTransaction(
    { userId, businessId },
    async client => {
      const membership = await client.query(
        `SELECT 1 FROM public.business_users
         WHERE business_id = $1 AND user_id = $2`,
        [businessId, userId]
      );
      if (!membership.rows[0]) return { member: false as const, state: null };

      const result = await client.query(
        `SELECT status, trial_ends_at, current_period_ends_at, grace_ends_at,
                suspended_at, scheduled_deletion_at
         FROM public.business_subscriptions
         WHERE business_id = $1`,
        [businessId]
      );
      return {
        member: true as const,
        state: (result.rows[0] as SubscriptionState | undefined) ?? null
      };
    }
  );

  if (!state.member) return { writable: false, state: null, member: false };
  // Bisnis lama tanpa baris langganan dibiarkan berjalan.
  if (!state.state) return { writable: true, state: null, member: true };
  return {
    writable: !SUSPENDED_STATUSES.has(state.state.status),
    state: state.state,
    member: true
  };
}

/**
 * Guard global: blokir operasi tulis pada bisnis yang suspended.
 * Route billing/notifikasi menandai dirinya `subscriptionExempt`.
 */
export async function registerSubscriptionGuard(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", async (request, reply) => {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;

    const config = (request.routeOptions?.config ?? {}) as {
      subscriptionExempt?: boolean;
    };
    if (config.subscriptionExempt) return;

    const params = request.params as { businessId?: string } | undefined;
    const businessId = params?.businessId;
    if (!businessId) return;

    // Hook global berjalan sebelum preHandler rute, jadi token belum diverifikasi.
    // Verifikasi di sini agar guard tahu siapa pemanggilnya.
    if (!request.user) {
      try {
        await request.jwtVerify();
      } catch {
        return; // biarkan handler auth yang mengembalikan 401
      }
    }

    const payload = request.user as { sub?: string } | undefined;
    if (!payload?.sub) return; // biarkan handler auth yang menolak

    const { writable, state, member } = await isBusinessWritable(payload.sub, businessId);

    if (!member) {
      return reply.code(403).send({
        status: "error",
        code: "NOT_A_MEMBER",
        message: "Anda bukan anggota bisnis ini"
      });
    }

    if (writable) return;

    return reply.code(402).send({
      status: "error",
      code: "SUBSCRIPTION_INACTIVE",
      message: SUBSCRIPTION_BLOCKED_MESSAGE,
      subscription: {
        status: state?.status,
        scheduled_deletion_at: state?.scheduled_deletion_at
      }
    });
  });
}

/** Jalankan transisi lifecycle. Idempotent dan aman dipanggil berulang. */
export async function runLifecycle(): Promise<{
  moved_to_grace: number;
  moved_to_suspended: number;
  moved_to_deletion: number;
}> {
  const result = await query("SELECT * FROM public.run_subscription_lifecycle()");
  const row = result.rows[0] ?? {};
  const grace: string[] = row.grace_business_ids ?? [];
  const suspended: string[] = row.suspended_business_ids ?? [];
  const deletion: string[] = row.deletion_business_ids ?? [];

  for (const businessId of grace) {
    const state = await getSubscriptionStateByBusiness(businessId);
    await notifyBilling(
      BILLING_NOTICES.graceStarted(
        businessId,
        formatJakarta(state?.grace_ends_at ?? null)
      )
    );
  }

  for (const businessId of suspended) {
    await notifyBilling(BILLING_NOTICES.suspended(businessId));
  }

  for (const businessId of deletion) {
    const state = await getSubscriptionStateByBusiness(businessId);
    await notifyBilling(
      BILLING_NOTICES.scheduledForDeletion(
        businessId,
        formatJakarta(state?.scheduled_deletion_at ?? null)
      )
    );
  }

  return {
    moved_to_grace: grace.length,
    moved_to_suspended: suspended.length,
    moved_to_deletion: deletion.length
  };
}

/** Baca status langganan tanpa konteks tenant (dipakai scheduler). */
export async function getSubscriptionStateByBusiness(
  businessId: string
): Promise<SubscriptionState | null> {
  const result = await query(
    `SELECT status, trial_ends_at, current_period_ends_at, grace_ends_at,
            suspended_at, scheduled_deletion_at
     FROM public.business_subscriptions
     WHERE business_id = $1`,
    [businessId]
  );
  return (result.rows[0] as SubscriptionState | undefined) ?? null;
}

/** Format waktu ke WIB agar isi notifikasi konsisten. */
export function formatJakarta(value: Date | string | null): string {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta"
  }).format(date)} WIB`;
}

/** Notifikasi keluar (n8n + email + WhatsApp) untuk perubahan status tertentu. */
export async function notifySubscriptionState(
  businessId: string,
  status: string
): Promise<void> {
  if (status === "grace") {
    const state = await getSubscriptionStateByBusiness(businessId);
    await notifyBilling(
      BILLING_NOTICES.graceStarted(
        businessId,
        formatJakarta(state?.grace_ends_at ?? null)
      )
    );
  }

  if (status === "suspended") {
    await notifyBilling(BILLING_NOTICES.suspended(businessId));
  }
}
