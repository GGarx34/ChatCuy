import { query } from "./db.js";
import { sendBillingEmail } from "./email.js";
import { sendWhatsAppText } from "./whatsapp.js";
import { emitBillingEvent, emitBillingEventN8n, type BillingEvent } from "./n8n.js";

export type BillingNotice = {
  event: string;
  business_id: string;
  title: string;
  body: string;
  email_subject?: string;
};

type OwnerContact = {
  email: string | null;
  owner_phone: string | null;
  business_name: string | null;
};

async function ownerContact(businessId: string): Promise<OwnerContact | null> {
  try {
    const result = await query(
      "SELECT email, owner_phone, business_name FROM public.get_business_owner_contact($1)",
      [businessId]
    );
    return (result.rows[0] as OwnerContact | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * Satu pintu notifikasi billing: event n8n, email owner, WhatsApp owner.
 * Semua kanal best-effort; kegagalan tidak menggagalkan transaksi.
 */
export async function notifyBilling(notice: BillingNotice): Promise<void> {
  const event: BillingEvent = {
    event: notice.event,
    business_id: notice.business_id,
    title: notice.title,
    body: notice.body
  };

  await emitBillingEvent(event);

  const contact = await ownerContact(notice.business_id);
  if (!contact) return;

  // Kirim juga ke workflow n8n billing-events (best-effort)
  if (contact.owner_phone) {
    const ownerChatId = `${contact.owner_phone.replace(/^\+/, "")}@c.us`;
    void emitBillingEventN8n({
      ...event,
      business_name: contact.business_name ?? undefined,
      owner_phone: contact.owner_phone,
      owner_chatId: ownerChatId,
      session: "chatcuy",
      dashboard_url: process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:4080"
    });
  }

  if (contact.email) {
    try {
      await sendBillingEmail(
        contact.email,
        notice.email_subject ?? `ChatCuy - ${notice.title}`,
        notice.body
      );
    } catch (error) {
      console.error("billing email failed:", (error as Error).message);
    }
  }

  if (contact.owner_phone) {
    await sendWhatsAppText(
      contact.owner_phone,
      `*ChatCuy - ${notice.title}*\n\n${notice.body}`
    );
  }
}

export const BILLING_NOTICES = {
  trialStarted: (businessId: string, trialEndsAt: string | null) => ({
    event: "trial.started",
    business_id: businessId,
    title: "Trial 14 hari aktif",
    body:
      "Trial ChatCuy kamu sudah berjalan selama 14 hari. " +
      "Pilih paket sebelum trial berakhir agar layanan tetap aktif." +
      (trialEndsAt ? ` Trial berakhir: ${trialEndsAt}.` : ""),
    email_subject: "Trial ChatCuy kamu sudah aktif"
  }),

  invoiceCreated: (
    businessId: string,
    orderId: string,
    amountIdr: number,
    expiresAt: string
  ) => ({
    event: "invoice.created",
    business_id: businessId,
    title: "Invoice pembayaran dibuat",
    body:
      `Invoice ${orderId} sebesar Rp${amountIdr.toLocaleString("id-ID")} sudah dibuat. ` +
      `Selesaikan pembayaran QRIS sebelum ${expiresAt}. Buka halaman langganan di dashboard ChatCuy.`,
    email_subject: "Invoice ChatCuy kamu menunggu pembayaran"
  }),

  paymentSucceeded: (businessId: string) => ({
    event: "subscription.activated",
    business_id: businessId,
    title: "Pembayaran berhasil",
    body: "Langganan ChatCuy sudah aktif kembali. Terima kasih.",
    email_subject: "Pembayaran ChatCuy berhasil"
  }),

  graceStarted: (businessId: string, graceEndsAt: string) => ({
    event: "subscription.grace",
    business_id: businessId,
    title: "Pembayaran diperlukan",
    body:
      `Masa aktif langganan berakhir. Layanan masih dapat digunakan sampai ${graceEndsAt}. ` +
      "Segera selesaikan pembayaran agar tidak dinonaktifkan.",
    email_subject: "Masa tenggang ChatCuy 24 jam"
  }),

  suspended: (businessId: string) => ({
    event: "subscription.suspended",
    business_id: businessId,
    title: "Layanan dinonaktifkan",
    body:
      "Langganan tidak dibayar sehingga layanan dinonaktifkan. " +
      "Data tetap tersimpan dan bisa diaktifkan kembali setelah pembayaran. " +
      "Data akan ditandai untuk penghapusan setelah 30 hari.",
    email_subject: "Layanan ChatCuy dinonaktifkan sementara"
  }),

  scheduledForDeletion: (businessId: string, scheduledAt: string) => ({
    event: "subscription.scheduled_for_deletion",
    business_id: businessId,
    title: "Data dijadwalkan untuk penghapusan",
    body:
      `Data bisnis ditandai untuk penghapusan manual admin setelah ${scheduledAt}. ` +
      "Hubungi admin ChatCuy bila ingin memulihkan layanan.",
    email_subject: "Data ChatCuy kamu dijadwalkan untuk penghapusan"
  })
};
