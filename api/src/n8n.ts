import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Satu webhook keluar untuk n8n. n8n yang meneruskan ke WA/email.
 * Tidak wajib hidup: kegagalan tidak boleh menggagalkan request bisnis.
 */
export type BillingEvent = {
  event: string;
  business_id?: string;
  [key: string]: unknown;
};

export type OrderEvent = {
  event: "order.created" | "order.confirmed" | "order.completed" | "order.cancelled" | "payment.verified";
  business_name: string;
  order_id: string;
  order_code: string;
  customer_phone: string;
  customer_name: string | null;
  total_amount: number;
  items_summary: string;
  session: string;
  chatId: string;
  owner_session: string;
  owner_chatId: string;
};

export type StockAlertEvent = {
  event: "stock.low" | "stock.empty";
  business_name: string;
  product_name: string;
  product_sku: string;
  current_stock: number;
  low_stock_threshold: number;
  session: string;
  owner_chatId: string;
};

const TIMEOUT_MS = 5000;

function sign(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function verifyN8nSignature(
  secret: string,
  body: string,
  signature: string | undefined
): boolean {
  if (!signature) return false;
  const expected = Buffer.from(sign(secret, body), "hex");
  const provided = Buffer.from(signature.replace(/^sha256=/, ""), "hex");
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

export async function emitBillingEvent(payload: BillingEvent): Promise<void> {
  const url = process.env.N8N_BILLING_WEBHOOK_URL;
  const secret = process.env.N8N_BILLING_WEBHOOK_SECRET;
  if (!url || !secret) return;

  const body = JSON.stringify({ ...payload, sent_at: new Date().toISOString() });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-chatcuy-signature": `sha256=${sign(secret, body)}`,
        "x-chatcuy-event": payload.event
      },
      body,
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
  } catch (error) {
    console.error("n8n billing event failed:", (error as Error).message);
  }
}

/** Kirim event pesanan ke workflow n8n `order-events`. */
export async function emitOrderEvent(payload: OrderEvent): Promise<void> {
  const baseUrl = (process.env.N8N_BASE_URL ?? "").replace(/\/+$/, "");
  if (!baseUrl) return;
  const url = `${baseUrl}/webhook/order-events`;
  const body = JSON.stringify({ ...payload, sent_at: new Date().toISOString() });
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: ctrl.signal
    }).finally(() => clearTimeout(t));
  } catch (error) {
    console.error("n8n order event failed:", (error as Error).message);
  }
}

/** Kirim event stok ke workflow n8n `stock-alert`. */
export async function emitStockAlert(payload: StockAlertEvent): Promise<void> {
  const baseUrl = (process.env.N8N_BASE_URL ?? "").replace(/\/+$/, "");
  if (!baseUrl) return;
  const url = `${baseUrl}/webhook/stock-alert`;
  const body = JSON.stringify({ ...payload, sent_at: new Date().toISOString() });
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: ctrl.signal
    }).finally(() => clearTimeout(t));
  } catch (error) {
    console.error("n8n stock alert failed:", (error as Error).message);
  }
}

/** Kirim event billing ke workflow n8n `billing-events`. */
export async function emitBillingEventN8n(payload: BillingEvent & {
  business_name?: string;
  plan_code?: string;
  days_remaining?: number;
  owner_phone?: string;
  session?: string;
  owner_chatId?: string;
  dashboard_url?: string;
}): Promise<void> {
  const baseUrl = (process.env.N8N_BASE_URL ?? "").replace(/\/+$/, "");
  if (!baseUrl) return;
  const url = `${baseUrl}/webhook/billing-events`;
  const body = JSON.stringify({ ...payload, sent_at: new Date().toISOString() });
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: ctrl.signal
    }).finally(() => clearTimeout(t));
  } catch (error) {
    console.error("n8n billing event n8n failed:", (error as Error).message);
  }
}
