"use server";

import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";

export type ActionState = { error: string | null; notice: string | null };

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

/*
 * Aksi tulis dashboard. Semua lewat API supaya guard langganan, peran,
 * dan isolasi tenant tetap di satu tempat (bukan di Next.js).
 */

export async function createProductAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const sku = text(data, "sku");
  const name = text(data, "name");
  const price = number_(data, "price");
  const stock = number_(data, "stock");
  const description = text(data, "description");

  if (!sku) return fail("SKU wajib diisi");
  if (!name) return fail("Nama produk wajib diisi");
  if (price === null || price < 0) return fail("Harga wajib berupa angka 0 atau lebih");

  const result = await api({
    path: `/businesses/${businessId}/products`,
    method: "POST",
    body: {
      sku,
      name,
      price,
      stock: stock === null ? 0 : Math.max(0, Math.trunc(stock)),
      description: description || null
    }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/produk`);
  return ok(`${name} ditambahkan`);
}

export async function updateProductAction(
  businessId: string,
  productId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const name = text(data, "name");
  const price = number_(data, "price");
  const isActive = data.get("is_active") === "on";

  if (!name) return fail("Nama produk wajib diisi");
  if (price === null || price < 0) return fail("Harga wajib berupa angka 0 atau lebih");

  const result = await api({
    path: `/businesses/${businessId}/products/${productId}`,
    method: "PATCH",
    body: { name, price, is_active: isActive, description: text(data, "description") || null }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/produk`);
  return ok("Perubahan produk disimpan");
}

export async function adjustStockAction(
  businessId: string,
  productId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const change = number_(data, "quantity_change");
  const reason = text(data, "reason");

  if (change === null || change === 0) return fail("Jumlah perubahan wajib, tidak boleh 0");
  if (!Number.isInteger(change)) return fail("Jumlah perubahan harus bilangan bulat");
  if (reason.length < 2) return fail("Alasan perubahan wajib diisi");

  const result = await api({
    path: `/businesses/${businessId}/products/${productId}/stock`,
    method: "POST",
    body: { quantity_change: change, reason }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/stok`);
  revalidatePath(`/dashboard/${businessId}/produk`);
  return ok("Stok diperbarui");
}

export async function createOrderAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const phone = text(data, "customer_phone");
  const name = text(data, "customer_name");
  const notes = text(data, "notes");
  const methodId = text(data, "payment_method_id");

  const productIds = data.getAll("product_id").map(String);
  const quantities = data.getAll("quantity").map(String);
  const variantIds = data.getAll("variant_id").map(String);

  const items = productIds
    .map((productId, index) => ({
      product_id: productId,
      quantity: Number(quantities[index] ?? 0),
      variant_id: variantIds[index] || undefined
    }))
    .filter(item => item.product_id && Number.isFinite(item.quantity) && item.quantity > 0);

  if (!phone || phone.length < 5) return fail("Nomor pelanggan wajib diisi");
  if (items.length === 0) return fail("Tambahkan minimal satu produk");

  const result = await api({
    path: `/businesses/${businessId}/orders`,
    method: "POST",
    body: {
      customer_phone: phone,
      customer_name: name || null,
      notes: notes || null,
      payment_method_id: methodId || null,
      items
    }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/pesanan`);
  const orderNumber = (result.data as any)?.order?.order_number ?? "";
  return ok(orderNumber ? `Pesanan berhasil dibuat — Kode: ${orderNumber}` : "Pesanan dibuat");
}

export async function updateOrderAction(
  businessId: string,
  orderId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const status = text(data, "status");
  const paymentStatus = text(data, "payment_status");
  const reference = text(data, "payment_reference");
  const note = text(data, "payment_note");

  const body: Record<string, unknown> = {};
  if (status) body.status = status;
  if (paymentStatus) body.payment_status = paymentStatus;
  if (reference) body.payment_reference = reference;
  if (note) body.payment_note = note;

  if (Object.keys(body).length === 0) return fail("Tidak ada perubahan");

  const result = await api({
    path: `/businesses/${businessId}/orders/${orderId}`,
    method: "PATCH",
    body
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/pesanan`);
  revalidatePath(`/dashboard/${businessId}/pesanan/${orderId}`);
  return ok("Pesanan diperbarui");
}

export async function savePaymentMethodAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const methodType = text(data, "method_type");
  const label = text(data, "label");
  const instructions = text(data, "instructions");

  if (!methodType) return fail("Pilih jenis metode");
  if (label.length < 2) return fail("Label minimal 2 karakter");
  if (instructions.length < 2) return fail("Instruksi pembayaran wajib diisi");

  const result = await api({
    path: `/businesses/${businessId}/payment-methods`,
    method: "POST",
    body: { method_type: methodType, label, instructions }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/pembayaran`);
  return ok("Metode pembayaran ditambahkan");
}

export async function togglePaymentMethodAction(
  businessId: string,
  methodId: string,
  isActive: boolean
): Promise<void> {
  await api({
    path: `/businesses/${businessId}/payment-methods/${methodId}`,
    method: "PATCH",
    body: { is_active: isActive }
  });
  revalidatePath(`/dashboard/${businessId}/pembayaran`);
}

export async function createVariantAction(
  businessId: string,
  productId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const label = text(data, "label");
  const price = number_(data, "price");
  const stock = number_(data, "stock");

  if (!label) return fail("Label varian wajib diisi");
  if (price === null || price < 0) return fail("Harga wajib berupa angka 0 atau lebih");

  const result = await api({
    path: `/businesses/${businessId}/products/${productId}/variants`,
    method: "POST",
    body: { label, price, stock: stock === null ? 0 : Math.max(0, Math.trunc(stock)) }
  });
  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/produk/${productId}`);
  revalidatePath(`/dashboard/${businessId}/produk`);
  return ok(`Varian "${label}" ditambahkan`);
}

export async function deleteVariantAction(
  businessId: string,
  productId: string,
  variantId: string
): Promise<void> {
  await api({
    path: `/businesses/${businessId}/products/${productId}/variants/${variantId}`,
    method: "DELETE"
  });
  revalidatePath(`/dashboard/${businessId}/produk/${productId}`);
}

export async function toggleVariantAction(
  businessId: string,
  productId: string,
  variantId: string,
  isActive: boolean
): Promise<void> {
  await api({
    path: `/businesses/${businessId}/products/${productId}/variants/${variantId}`,
    method: "PATCH",
    body: { is_active: isActive }
  });
  revalidatePath(`/dashboard/${businessId}/produk/${productId}`);
}

export async function markNotificationReadAction(
  businessId: string,
  notificationId: string
): Promise<void> {
  await api({
    path: `/businesses/${businessId}/notifications/${notificationId}/read`,
    method: "PATCH"
  });
  revalidatePath(`/dashboard/${businessId}/notifikasi`);
}

export async function markAllNotificationsReadAction(
  businessId: string
): Promise<void> {
  await api({
    path: `/businesses/${businessId}/notifications/read-all`,
    method: "POST"
  });
  revalidatePath(`/dashboard/${businessId}/notifikasi`);
}

export async function createInvoiceAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const planCode = text(data, "plan_code");
  if (!planCode) return fail("Pilih paket");

  const result = await api<{ invoice: { order_id: string } }>({
    path: `/businesses/${businessId}/billing/invoice`,
    method: "POST",
    body: { plan_code: planCode }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/langganan`);
  return ok(`Invoice ${result.data.invoice.order_id} dibuat`);
}

export async function startTrialAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const planCode = text(data, "plan_code");
  const ownerPhone = text(data, "owner_phone");

  if (!planCode) return fail("Pilih paket");
  if (!/^\+[1-9][0-9]{7,14}$/.test(ownerPhone)) {
    return fail("Nomor WhatsApp harus format internasional, contoh +6281234567890");
  }

  const result = await api({
    path: `/businesses/${businessId}/billing/trial`,
    method: "POST",
    body: { plan_code: planCode, owner_phone: ownerPhone }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/langganan`);
  return ok("Trial dimulai");
}

export async function addMemberAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const email = text(data, "email");
  const role = text(data, "role");

  if (!email) return fail("Email wajib diisi");
  if (role !== "admin" && role !== "staff") return fail("Peran harus admin atau staf");

  const result = await api({
    path: `/businesses/${businessId}/members`,
    method: "POST",
    body: { email, role }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/staf`);
  return ok(`${email} ditambahkan sebagai ${role === "admin" ? "admin" : "staf"}`);
}

export async function changeMemberRoleAction(
  businessId: string,
  userId: string,
  role: "admin" | "staff"
): Promise<void> {
  await api({
    path: `/businesses/${businessId}/members/${encodeURIComponent(userId)}`,
    method: "PATCH",
    body: { role }
  });
  revalidatePath(`/dashboard/${businessId}/staf`);
}

export async function removeMemberAction(businessId: string, userId: string): Promise<void> {
  await api({
    path: `/businesses/${businessId}/members/${encodeURIComponent(userId)}`,
    method: "DELETE"
  });
  revalidatePath(`/dashboard/${businessId}/staf`);
}

/* ------------------------------------------------------------------
   Nomor WhatsApp
   ------------------------------------------------------------------ */

export async function connectWhatsAppAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const phone = text(data, "phone_number");

  if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) {
    return fail("Nomor harus format internasional, contoh +6281234567890");
  }

  const result = await api({
    path: `/businesses/${businessId}/whatsapp-accounts`,
    method: "POST",
    body: { phone_number: phone }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/whatsapp`);
  return ok("Nomor ditambahkan. Pindai kode di bawah untuk mengaktifkan.");
}

export async function disconnectWhatsAppAction(
  businessId: string,
  accountId: string,
  _prev: ActionState,
  _data: FormData
): Promise<ActionState> {
  const result = await api({
    path: `/businesses/${businessId}/whatsapp-accounts/${encodeURIComponent(accountId)}`,
    method: "DELETE"
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}/whatsapp`);
  return ok("Nomor WhatsApp dilepas.");
}

export async function deleteConversationAction(
  businessId: string,
  conversationId: string
): Promise<void> {
  await api({
    path: `/businesses/${businessId}/conversations/${encodeURIComponent(conversationId)}`,
    method: "DELETE"
  });
  revalidatePath(`/dashboard/${businessId}/chat`);
}

export async function sendChatMessageAction(
  businessId: string,
  conversationId: string,
  formData: FormData
): Promise<{ error?: string }> {
  const content = String(formData.get("content") ?? "").trim();
  const mediaUrl = String(formData.get("media_url") ?? "").trim() || undefined;
  const messageType = String(formData.get("message_type") ?? "").trim() || undefined;

  if (!content && !mediaUrl) return { error: "Pesan atau berkas media tidak boleh kosong" };

  const result = await api({
    path: `/businesses/${businessId}/conversations/${encodeURIComponent(conversationId)}/messages`,
    method: "POST",
    body: {
      content: content || undefined,
      media_url: mediaUrl,
      message_type: messageType
    }
  });

  if (!result.ok) {
    return { error: result.message || "Gagal mengirim pesan" };
  }

  revalidatePath(`/dashboard/${businessId}/chat`);
  return {};
}

export async function updateBusinessProfileAction(
  businessId: string,
  _prev: ActionState,
  data: FormData
): Promise<ActionState> {
  const name = text(data, "name");
  const description = text(data, "description");
  const aiCustomInstructions = text(data, "ai_custom_instructions");
  const operatingHoursOpen = text(data, "operating_hours_open");
  const operatingHoursClose = text(data, "operating_hours_close");
  const operatingDays = data.getAll("operating_days").map(v => Number(v)).filter(n => !isNaN(n));

  if (!name || name.length < 2) return fail("Nama bisnis minimal 2 karakter");

  if (aiCustomInstructions) {
    try {
      JSON.parse(aiCustomInstructions);
    } catch {
      return fail("Template pengaturan AI tidak valid. Silakan pilih dari dropdown yang tersedia.");
    }
  }

  const operatingHours = operatingHoursOpen && operatingHoursClose
    ? { open: operatingHoursOpen, close: operatingHoursClose }
    : undefined;

  const result = await api({
    path: `/businesses/${businessId}`,
    method: "PATCH",
    body: {
      name,
      description: description || null,
      ai_custom_instructions: aiCustomInstructions || null,
      operating_hours: operatingHours,
      operating_days: operatingDays.length ? operatingDays : undefined
    }
  });

  if (!result.ok) return fail(result.message);
  revalidatePath(`/dashboard/${businessId}`);
  return ok("Profil bisnis & pengaturan AI berhasil diperbarui");
}
