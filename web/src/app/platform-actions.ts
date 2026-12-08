"use server";

import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import type { ActionState } from "@/app/dashboard-actions";

const ok = (notice: string | null = null): ActionState => ({ error: null, notice });
const fail = (message: string): ActionState => ({ error: message, notice: null });

function text(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function number_(data: FormData, key: string): number | null {
  const raw = text(data, key).replace(/\./g, "").replace(",", ".");
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function updatePlatformPlanAction(
  planCode: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const name = text(data, "name");
  const price_idr = number_(data, "price_idr");
  const product_limit = number_(data, "product_limit");
  const staff_limit = number_(data, "staff_limit");
  const whatsapp_account_limit = number_(data, "whatsapp_account_limit");
  const ai_max_tokens = number_(data, "ai_max_tokens");
  const ai_custom_prompt_allowed = data.get("ai_custom_prompt_allowed") === "true";

  if (!name) return fail("Nama paket wajib diisi");
  if (price_idr === null || price_idr < 0) return fail("Harga wajib diisi angka valid");

  const result = await api({
    path: `/platform/plans/${encodeURIComponent(planCode)}`,
    method: "PATCH",
    body: {
      name,
      price_idr,
      product_limit: product_limit !== null ? Math.max(1, Math.trunc(product_limit)) : undefined,
      staff_limit: staff_limit !== null ? Math.max(0, Math.trunc(staff_limit)) : undefined,
      whatsapp_account_limit:
        whatsapp_account_limit !== null ? Math.max(1, Math.trunc(whatsapp_account_limit)) : undefined,
      ai_max_tokens: ai_max_tokens !== null ? Math.max(50, Math.min(1000, Math.trunc(ai_max_tokens))) : undefined,
      ai_custom_prompt_allowed
    }
  });

  if (!result.ok) {
    return fail(result.message || "Gagal memperbarui paket");
  }

  revalidatePath("/platform/subscriptions");
  revalidatePath("/");
  return ok("Paket dan batas AI berhasil diperbarui");
}

// #1: Konfigurasi AI global
export async function updateAiGlobalConfigAction(
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const model = text(data, "model");
  const starter_daily_cap = number_(data, "starter_daily_cap");
  const growth_daily_cap = number_(data, "growth_daily_cap");
  const lowest_output_tokens = number_(data, "lowest_output_tokens");

  if (!model || model.length < 3) return fail("Nama model AI wajib diisi");

  const result = await api({
    path: "/platform/ai-config",
    method: "PATCH",
    body: {
      model,
      starter_daily_cap: starter_daily_cap ?? undefined,
      growth_daily_cap: growth_daily_cap ?? undefined,
      lowest_output_tokens: lowest_output_tokens ?? undefined
    }
  });

  if (!result.ok) return fail(result.message || "Gagal memperbarui konfigurasi AI");
  revalidatePath("/platform/ai");
  revalidatePath("/platform/system");
  return ok("Konfigurasi AI global diperbarui (aktif otomatis tanpa restart).");
}

// #1: Kontrol AI per bisnis (pause/resume & override batas harian)
export async function updateBusinessAiLimitsAction(
  businessId: string,
  data: FormData
): Promise<void> {
  const aiPausedRaw = data.get("ai_paused");
  const limitRaw = text(data, "ai_daily_limit_override");
  const body: Record<string, unknown> = {};

  if (aiPausedRaw !== null) {
    body.ai_paused = aiPausedRaw === "true";
  }
  if (data.has("ai_daily_limit_override")) {
    body.ai_daily_limit_override = limitRaw === "" ? null : Number(limitRaw);
  }

  await api({
    path: `/platform/businesses/${encodeURIComponent(businessId)}/ai-limits`,
    method: "PATCH",
    body
  });
  revalidatePath("/platform/ai");
  revalidatePath(`/platform/businesses/${businessId}`);
}

// #2: Override langganan manual (ubah paket, lifetime, perpanjang trial/periode, catatan)
export async function overrideBusinessSubscriptionAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const plan_code = text(data, "plan_code");
  const status = text(data, "status");
  const extend_days = number_(data, "extend_days") ?? 30;
  const lifetime = data.get("lifetime") === "true" || plan_code === "platform_lifetime";
  const note = text(data, "note");

  if (!plan_code || !status) return fail("Paket dan status wajib dipilih");

  const result = await api({
    path: `/platform/businesses/${encodeURIComponent(businessId)}/subscription-override`,
    method: "POST",
    body: {
      plan_code,
      status,
      extend_days,
      lifetime,
      note: note || undefined
    }
  });

  if (!result.ok) return fail(result.message || "Gagal mengubah langganan");
  revalidatePath(`/platform/businesses/${businessId}`);
  revalidatePath("/platform/subscriptions");
  revalidatePath("/platform/system");
  return ok("Langganan bisnis berhasil diperbarui dan dicatat ke audit log.");
}

// #3: Restart sesi WhatsApp bermasalah
export async function restartWhatsAppSessionAction(
  accountId: string
): Promise<void> {
  await api({
    path: `/platform/whatsapp/${encodeURIComponent(accountId)}/restart`,
    method: "POST"
  });
  revalidatePath("/platform/system");
  revalidatePath("/platform/whatsapp");
}

// #4: Pengumuman global / banner maintenance
export async function createAnnouncementAction(
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const title = text(data, "title");
  const body = text(data, "body");
  const tone = text(data, "tone") || "info";
  const ends_at = text(data, "ends_at");

  if (title.length < 3 || body.length < 5) {
    return fail("Judul dan isi pengumuman wajib diisi");
  }

  const result = await api({
    path: "/platform/announcements",
    method: "POST",
    body: {
      title,
      body,
      tone,
      ends_at: ends_at ? new Date(ends_at).toISOString() : null
    }
  });

  if (!result.ok) return fail(result.message || "Gagal membuat pengumuman");
  revalidatePath("/platform/system");
  revalidatePath("/dashboard");
  return ok("Pengumuman global aktif di dashboard semua tenant.");
}

export async function toggleAnnouncementAction(
  id: string,
  nextActive: boolean
): Promise<void> {
  await api({
    path: `/platform/announcements/${encodeURIComponent(id)}`,
    method: "PATCH",
    body: { is_active: nextActive }
  });
  revalidatePath("/platform/system");
  revalidatePath("/dashboard");
}

export async function deleteAnnouncementAction(id: string): Promise<void> {
  await api({
    path: `/platform/announcements/${encodeURIComponent(id)}`,
    method: "DELETE"
  });
  revalidatePath("/platform/system");
  revalidatePath("/dashboard");
}

// #7: Kupon & promo
export async function createCouponAction(
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const code = text(data, "code").toUpperCase();
  const description = text(data, "description");
  const discount_type = text(data, "discount_type") || "percent";
  const discount_value = number_(data, "discount_value");
  const max_uses = number_(data, "max_uses");
  const expires_at = text(data, "expires_at");

  if (code.length < 3) return fail("Kode kupon minimal 3 karakter");
  if (!discount_value || discount_value <= 0) return fail("Nilai diskon wajib lebih dari 0");

  const result = await api({
    path: "/platform/coupons",
    method: "POST",
    body: {
      code,
      description: description || undefined,
      discount_type,
      discount_value,
      max_uses: max_uses ?? null,
      expires_at: expires_at ? new Date(expires_at).toISOString() : null
    }
  });

  if (!result.ok) return fail(result.message || "Gagal membuat kupon");
  revalidatePath("/platform/subscriptions");
  return ok(`Kupon ${code} berhasil dibuat.`);
}

export async function toggleCouponAction(
  id: string,
  nextActive: boolean
): Promise<void> {
  await api({
    path: `/platform/coupons/${encodeURIComponent(id)}`,
    method: "PATCH",
    body: { is_active: nextActive }
  });
  revalidatePath("/platform/subscriptions");
}

export async function deleteCouponAction(id: string): Promise<void> {
  await api({
    path: `/platform/coupons/${encodeURIComponent(id)}`,
    method: "DELETE"
  });
  revalidatePath("/platform/subscriptions");
}
