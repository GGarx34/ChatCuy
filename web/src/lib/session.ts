import { headers } from "next/headers";
import { api, SESSION_COOKIE, sessionToken } from "./api";
import type {
  Billing,
  Business,
  Invoice,
  MemberRole,
  Notification,
  Plan,
  SubscriptionStatus
} from "./types";

export type Session = {
  authenticated: boolean;
  email: string | null;
  is_platform_admin: boolean;
};

export async function getSession(): Promise<Session> {
  const token = await sessionToken();
  if (!token) return { authenticated: false, email: null, is_platform_admin: false };

  const result = await api<{ user: { id: string; email: string; is_platform_admin: boolean } }>({
    path: "/auth/me",
    token
  });
  if (!result.ok) return { authenticated: false, email: null, is_platform_admin: false };
  return {
    authenticated: true,
    email: result.data.user.email,
    is_platform_admin: result.data.user.is_platform_admin === true
  };
}

export async function listBusinesses(): Promise<Business[]> {
  const result = await api<{ businesses: Business[] }>({ path: "/businesses" });
  return result.ok ? result.data.businesses : [];
}

export async function getBilling(businessId: string): Promise<Billing | null> {
  const result = await api<{ billing: Billing | null }>({
    path: `/businesses/${businessId}/billing`
  });
  return result.ok ? result.data.billing : null;
}

export async function listNotifications(businessId: string): Promise<Notification[]> {
  const result = await api<{ notifications: Notification[] }>({
    path: `/businesses/${businessId}/notifications`
  });
  return result.ok ? result.data.notifications : [];
}

export async function listInvoices(businessId: string): Promise<Invoice[]> {
  const result = await api<{ invoices: Invoice[] }>({
    path: `/businesses/${businessId}/billing/invoices`
  });
  return result.ok ? result.data.invoices : [];
}

export async function listPlans(): Promise<Plan[]> {
  const result = await api<{ plans: Plan[] }>({ path: "/billing/plans", forwardSession: false });
  return result.ok ? result.data.plans : [];
}

export type Member = {
  user_id: string;
  email: string;
  full_name: string | null;
  role: MemberRole;
  joined_at: string;
};

export async function listMembers(businessId: string): Promise<Member[]> {
  const result = await api<{ members: Member[] }>({
    path: `/businesses/${businessId}/members`
  });
  return result.ok ? result.data.members : [];
}

/* ------------------------------------------------------------------
   Inbox WhatsApp
   ------------------------------------------------------------------ */

export type Conversation = {
  id: string;
  business_id: string;
  status: string;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  account_phone: string | null;
  message_count: string | number;
  inbound_count: string | number;
  last_message_at: string | null;
  last_direction: string | null;
  last_content: string | null;
};

export type ChatMessage = {
  id: string;
  direction: "inbound" | "outbound" | string;
  message_type: string | null;
  content: string | null;
  media_url: string | null;
  created_at: string;
};

export type ConversationDetail = {
  conversation: Pick<
    Conversation,
    | "id"
    | "status"
    | "assigned_to"
    | "created_at"
    | "updated_at"
    | "customer_id"
    | "customer_name"
    | "customer_phone"
    | "account_phone"
  >;
  messages: ChatMessage[];
};

export type WhatsAppAccount = {
  id: string;
  provider: string;
  session_name: string;
  phone_number: string;
  status: string;
  created_at: string;
  conversations: string | number;
  last_message_at: string | null;
};

export async function listConversations(
  businessId: string,
  params: { status?: string; search?: string } = {}
): Promise<Conversation[]> {
  const search = new URLSearchParams();
  if (params.status) search.set("status", params.status);
  if (params.search) search.set("search", params.search);
  const suffix = search.size > 0 ? `?${search.toString()}` : "";
  const result = await api<{ conversations: Conversation[] }>({
    path: `/businesses/${businessId}/conversations${suffix}`
  });
  return result.ok ? result.data.conversations : [];
}

export async function getConversation(
  businessId: string,
  conversationId: string
): Promise<ConversationDetail | null> {
  const result = await api<ConversationDetail>({
    path: `/businesses/${businessId}/conversations/${conversationId}`
  });
  return result.ok ? result.data : null;
}

export async function sendChatMessage(
  businessId: string,
  conversationId: string,
  content: string
): Promise<{ ok: boolean; message?: string }> {
  const result = await api<{ message: unknown; whatsapp_sent: boolean }>({
    path: `/businesses/${businessId}/conversations/${encodeURIComponent(conversationId)}/messages`,
    method: "POST",
    body: { content }
  });
  return { ok: result.ok, message: result.ok ? undefined : result.message };
}

export async function listWhatsAppAccounts(businessId: string): Promise<WhatsAppAccount[]> {
  const result = await api<{ accounts: WhatsAppAccount[] }>({
    path: `/businesses/${businessId}/whatsapp-accounts`
  });
  return result.ok ? result.data.accounts : [];
}

/** Satu darurat langganan per bisnis, dipakai header dan spinner. */
export function billingAlert(billing: Billing | null): {
  tone: "notice" | "danger";
  title: string;
  body: string;
} | null {
  if (!billing) return null;

  const status: SubscriptionStatus = billing.status;

  if (status === "suspended" || status === "scheduled_for_deletion") {
    return {
      tone: "danger",
      title: "Layanan dinonaktifkan",
      body:
        status === "scheduled_for_deletion"
          ? "Langganan tidak dibayar. Data ditandai untuk penghapusan. Bayar sekarang untuk memulihkan sepenuhnya."
          : "Langganan tidak dibayar. Baca dan ekspor tetap bisa; bot, kirim WhatsApp, dan perubahan produk diblokir. Bayar untuk mengaktifkan lagi."
    };
  }

  if (status === "grace") {
    return {
      tone: "notice",
      title: "Pembayaran diperlukan",
      body: "Masa aktif berakhir. Layanan berjalan sampai batas grace 24 jam, lalu dinonaktifkan. Segera selesaikan pembayaran."
    };
  }

  if (status === "trialing") {
    return {
      tone: "notice",
      title: "Masa trial",
      body: "Trial 14 hari sedang berjalan. Pilih paket sebelum trial berakhir agar layanan tetap aktif."
    };
  }

  return null;
}

export function canWrite(billing: Billing | null): boolean {
  if (!billing) return true; // bisnis lama tanpa baris langganan tetap boleh menulis
  return billing.status !== "suspended" && billing.status !== "scheduled_for_deletion";
}

/** Nama host saat ini, aman untuk dipakai di redirect server action. */
export async function currentOrigin(): Promise<string> {
  const headerList = await headers();
  const host =
    headerList.get("host") ??
    `localhost:${process.env.WEB_PORT ?? process.env.PORT ?? "4080"}`;
  const protocol = headerList.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}

export { SESSION_COOKIE };

// ============================================================
// API platform (super admin) — tidak butuh konteks tenant
// ============================================================

export type PlatformStats = {
  total_users: number;
  total_businesses: number;
  total_products: number;
  total_orders: number;
  businesses_by_status: Array<{ status: string; total: string }>;
  subscriptions_by_status: Array<{ status: string; total: string }>;
};

export type PlatformBusiness = {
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

export type PlatformUser = {
  id: string;
  email: string;
  status: string;
  email_verified_at: string | null;
  is_platform_admin: boolean;
  onboarding_completed_at: string | null;
  created_at: string;
  owned_businesses: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
  }>;
};

export async function getPlatformStats(): Promise<PlatformStats | null> {
  const result = await api<{ stats: PlatformStats }>({ path: "/platform/stats" });
  return result.ok ? result.data.stats : null;
}

export async function getPlatformBusinesses({
  status,
  search
}: { status?: string; search?: string }): Promise<PlatformBusiness[]> {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (search) params.set("search", search);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const result = await api<{ businesses: PlatformBusiness[] }>({
    path: `/platform/businesses${qs}`
  });
  return result.ok ? result.data.businesses : [];
}

export async function getPlatformBusiness(businessId: string): Promise<PlatformBusiness | null> {
  const result = await api<{ business: PlatformBusiness }>({
    path: `/platform/businesses/${businessId}`
  });
  return result.ok ? result.data.business : null;
}

export async function updatePlatformBusinessStatus(
  businessId: string,
  status: "active" | "suspended" | "closed"
): Promise<{ status: string; name: string } | null> {
  const result = await api<{ business: { id: string; name: string; status: string } }>({
    path: `/platform/businesses/${businessId}`,
    method: "PATCH",
    body: { status }
  });
  return result.ok
    ? { status: result.data.business.status, name: result.data.business.name }
    : null;
}

export async function getPlatformUsers({
  status,
  search
}: { status?: string; search?: string }): Promise<PlatformUser[]> {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (search) params.set("search", search);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const result = await api<{ users: PlatformUser[] }>({
    path: `/platform/users${qs}`
  });
  return result.ok ? result.data.users : [];
}

export async function updatePlatformUserStatus(
  userId: string,
  status: "active" | "suspended"
): Promise<{ status: string; email: string } | null> {
  const result = await api<{ user: { id: string; email: string; status: string } }>({
    path: `/platform/users/${userId}`,
    method: "PATCH",
    body: { status }
  });
  return result.ok ? { status: result.data.user.status, email: result.data.user.email } : null;
}

// ============================================================
// Automasi platform (super admin)
// ============================================================

export type PlatformAutomationItem = {
  id: string;
  name: string;
  slug: string;
  status: string;
  automation_enabled: boolean;
  wa_connected: number;
};

export type PlatformAutomation = {
  webhook_configured: boolean;
  n8n_configured: boolean;
  items: PlatformAutomationItem[];
};

export async function getPlatformAutomation(): Promise<PlatformAutomation | null> {
  const result = await api<{ automation: PlatformAutomation }>({ path: "/platform/automation" });
  return result.ok ? result.data.automation : null;
}

export async function setPlatformAutomation(
  businessId: string,
  enabled: boolean
): Promise<{ automation_enabled: boolean; name: string } | null> {
  const result = await api<{ business: { name: string; automation_enabled: boolean } }>({
    path: `/platform/businesses/${businessId}/automation`,
    method: "PATCH",
    body: { automation_enabled: enabled }
  });
  return result.ok
    ? { automation_enabled: result.data.business.automation_enabled, name: result.data.business.name }
    : null;
}

// ============================================================
// Trafik & chat (platform)
// ============================================================

export type PlatformTrafficTotals = {
  conversations: string;
  messages: string;
  inbound: string;
  outbound: string;
  messages_24h: string;
  active_conversations_24h: string;
  customers: string;
  connected_accounts: string;
};

export type PlatformTrafficDay = {
  day: string;
  total: string;
  inbound: string;
  outbound: string;
};

export type PlatformTrafficBusiness = {
  id: string;
  name: string;
  slug: string;
  status: string;
  conversations: string;
  messages: string;
  inbound: string;
  messages_24h: string;
  last_message_at: string | null;
};

export type PlatformTrafficMessage = {
  id: string;
  business_id: string;
  business_name: string;
  conversation_id: string | null;
  direction: string;
  message_type: string | null;
  content: string;
  has_media: boolean;
  created_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  account_phone: string | null;
};

export type PlatformTraffic = {
  window_days: number;
  business_id: string | null;
  totals: PlatformTrafficTotals;
  per_day: PlatformTrafficDay[];
  businesses: PlatformTrafficBusiness[];
  recent_messages: PlatformTrafficMessage[];
  by_type: Array<{ message_type: string | null; total: string }>;
};

export async function getPlatformTraffic({
  days = 14,
  businessId
}: { days?: number; businessId?: string } = {}): Promise<PlatformTraffic | null> {
  const params = new URLSearchParams({ days: String(days) });
  if (businessId) params.set("businessId", businessId);
  const result = await api<PlatformTraffic>({
    path: `/platform/traffic?${params.toString()}`
  });
  return result.ok ? result.data : null;
}

/** URL gambar QRIS lewat proxy web, bukan API langsung, supaya cookie ikut terkirim. */
export function qrisImageUrl(businessId: string, methodId: string): string {
  return `/api/qris/${businessId}/${methodId}`;
}

// ============================================================
// Langganan & nomor WA (platform)
// ============================================================

export type PlatformSubscriptions = {
  summary: {
    total: string;
    active: string;
    trialing: string;
    grace: string;
    suspended: string;
    scheduled_for_deletion: string;
  };
  revenue: { mrr: string; contracted: string };
  plans: Array<{
    code: string;
    name: string;
    price_idr: number;
    billing_interval: "month" | "year";
    product_limit: number;
    staff_limit: number;
    whatsapp_account_limit: number;
    ai_max_tokens?: number;
    ai_custom_prompt_allowed?: boolean;
    subscribers: string;
    mrr: string;
  }>;
  invoices: Array<{ status: string; total: string; amount: string }>;
  expiring_soon: Array<{
    business_id: string;
    business_name: string;
    status: string;
    plan_code: string;
    current_period_ends_at: string | null;
    grace_ends_at: string | null;
  }>;
};

export async function getPlatformSubscriptions(): Promise<PlatformSubscriptions | null> {
  const result = await api<PlatformSubscriptions>({ path: "/platform/subscriptions" });
  return result.ok ? result.data : null;
}

export type PlatformWhatsAppAccount = {
  id: string;
  business_id: string;
  business_name: string;
  business_status: string;
  phone_number: string;
  status: string;
  session_name: string;
  created_at: string;
  conversations: string;
  last_message_at: string | null;
};

export type PlatformWhatsApp = {
  summary: Array<{ status: string; total: string }>;
  accounts: PlatformWhatsAppAccount[];
};

export async function getPlatformWhatsApp(
  status?: string
): Promise<PlatformWhatsApp | null> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  const result = await api<PlatformWhatsApp>({ path: `/platform/whatsapp${qs}` });
  return result.ok ? result.data : null;
}
