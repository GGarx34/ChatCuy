import type { FastifyInstance } from "fastify";
import { createHash, randomUUID } from "node:crypto";
import { query, withTenantTransaction } from "./db.js";
import { BILLING_NOTICES, notifyBilling } from "./billing-notify.js";
import { formatJakarta } from "./subscription.js";

type BusinessParams = { businessId: string };
type CreateInvoiceBody = { plan_code: string };

const TIMEOUT_MS = 15000;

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

function midtransConfig() {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) return null;

  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
  const baseUrl = isProduction
    ? "https://app.midtrans.com"
    : "https://app.sandbox.midtrans.com";

  return { serverKey, isProduction, baseUrl };
}

/** Signature webhook Midtrans: sha512(order_id + status_code + gross_amount + server_key). */
export function midtransSignature(
  serverKey: string,
  orderId: string,
  statusCode: string,
  grossAmount: string
): string {
  return createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function registerPaymentRoutes(app: FastifyInstance): Promise<void> {
  // Buat invoice QRIS (Midtrans Snap) untuk business.
  app.post<{ Params: BusinessParams; Body: CreateInvoiceBody }>(
    "/businesses/:businessId/billing/invoice",
    {
      preHandler: authenticate,
      config: { subscriptionExempt: true },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["plan_code"],
          properties: {
            plan_code: { type: "string", minLength: 3, maxLength: 40 }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });

      const config = midtransConfig();
      if (!config) {
        return reply.code(503).send({
          status: "error",
          message: "Payment provider belum dikonfigurasi"
        });
      }

      const businessId = request.params.businessId;

      try {
        const prepared = await withTenantTransaction(
          { userId, businessId },
          async client => {
            const role = await client.query(
              `SELECT role FROM public.business_users
               WHERE business_id = $1 AND user_id = $2`,
              [businessId, userId]
            );
            if (role.rows[0]?.role !== "owner") throw new Error("FORBIDDEN_ROLE");

            const plan = await client.query(
              `SELECT code, name, billing_interval, price_idr
               FROM public.subscription_plans
               WHERE code = $1 AND is_active = true`,
              [request.body.plan_code]
            );
            if (!plan.rows[0]) throw new Error("PLAN_NOT_FOUND");

            const subscription = await client.query(
              `SELECT id, owner_phone FROM public.business_subscriptions
               WHERE business_id = $1`,
              [businessId]
            );
            if (!subscription.rows[0]) throw new Error("SUBSCRIPTION_NOT_FOUND");

            const business = await client.query(
              `SELECT name FROM public.businesses WHERE id = $1`,
              [businessId]
            );

            return {
              plan: plan.rows[0],
              subscription: subscription.rows[0],
              businessName: business.rows[0]?.name ?? "Bisnis"
            };
          }
        );

        const orderId = `CC-${businessId.slice(0, 8)}-${randomUUID().slice(0, 12)}`;
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

        const providerResponse = await fetch(`${config.baseUrl}/snap/v1/transactions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
            authorization: `Basic ${Buffer.from(`${config.serverKey}:`).toString("base64")}`
          },
          body: JSON.stringify({
            transaction_details: {
              order_id: orderId,
              gross_amount: prepared.plan.price_idr
            },
            customer_details: {
              first_name: prepared.businessName.slice(0, 60),
              phone: prepared.subscription.owner_phone
            },
            expiry: {
              unit: "day",
              duration: 1
            },
            enabled_payments: ["other_qris"]
          }),
          signal: controller.signal
        }).finally(() => clearTimeout(timer));

        const providerBody = await providerResponse.json().catch(() => ({}));

        if (!providerResponse.ok) {
          app.log.error(
            { status: providerResponse.status, body: providerBody },
            "Midtrans invoice creation failed"
          );
          return reply.code(502).send({
            status: "error",
            message: "Gagal membuat invoice pembayaran"
          });
        }

        const token = providerBody.token as string | undefined;
        const qrString = providerBody.qr_string as string | undefined;
        const redirectUrl = providerBody.redirect_url as string | undefined;

        const invoice = await withTenantTransaction(
          { userId, businessId },
          async client => {
            const result = await client.query(
              `INSERT INTO public.subscription_invoices
                 (business_id, subscription_id, plan_code, provider, provider_invoice_id,
                  status, amount_idr, currency, payment_url, expires_at, provider_payload)
               VALUES ($1, $2, $3, 'midtrans', $4, 'pending', $5, 'IDR', $6, $7, $8)
               RETURNING id, provider_invoice_id AS order_id, status, amount_idr, payment_url, expires_at, created_at`,
              [
                businessId,
                prepared.subscription.id,
                prepared.plan.code,
                orderId,
                prepared.plan.price_idr,
                redirectUrl ?? null,
                expiresAt,
                JSON.stringify({
                  token: token ?? null,
                  qr_string: qrString ?? null,
                  redirect_url: redirectUrl ?? null
                })
              ]
            );
            return result.rows[0];
          }
        );

        await notifyBilling(
          BILLING_NOTICES.invoiceCreated(
            businessId,
            orderId,
            prepared.plan.price_idr,
            formatJakarta(expiresAt)
          )
        );

        return reply.code(201).send({
          status: "ok",
          invoice: {
            ...invoice,
            qr_string: qrString ?? null,
            token: token ?? null,
            redirect_url: redirectUrl ?? null,
            expires_at: expiresAt.toISOString()
          }
        });
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === "FORBIDDEN_ROLE") {
            return reply.code(403).send({ status: "error", message: "Hanya owner bisnis yang dapat membuat invoice" });
          }
          if (error.message === "PLAN_NOT_FOUND") {
            return reply.code(400).send({ status: "error", message: "Paket tidak valid" });
          }
          if (error.message === "SUBSCRIPTION_NOT_FOUND") {
            return reply.code(400).send({ status: "error", message: "Langganan belum dimulai" });
          }
        }
        app.log.error({ err: error }, "Create invoice failed");
        return reply.code(500).send({ status: "error", message: "Gagal membuat invoice pembayaran" });
      }
    }
  );

  // Webhook Midtrans. Publik, tetapi diverifikasi lewat signature_key.
  app.post<{
    Body: {
      order_id?: string;
      transaction_status?: string;
      fraud_status?: string;
      gross_amount?: string;
      status_code?: string;
      signature_key?: string;
      payment_type?: string;
      transaction_id?: string;
    };
  }>(
    "/webhooks/midtrans",
    {
      config: { subscriptionExempt: true },
      schema: {
        body: {
          type: "object",
          additionalProperties: true,
          required: ["order_id", "transaction_status", "gross_amount", "signature_key"]
        }
      }
    },
    async (request, reply) => {
      const config = midtransConfig();
      if (!config) {
        return reply.code(503).send({ status: "error", message: "Payment provider belum dikonfigurasi" });
      }

      const body = request.body;
      const orderId = body.order_id ?? "";
      const statusCode = body.status_code ?? "";
      const grossAmount = body.gross_amount ?? "";
      const transactionStatus = body.transaction_status ?? "";

      const expected = midtransSignature(config.serverKey, orderId, statusCode, grossAmount);
      if (!safeEqual(expected, body.signature_key ?? "")) {
        app.log.warn({ order_id: orderId }, "Midtrans webhook signature mismatch");
        return reply.code(401).send({ status: "error", message: "Signature tidak valid" });
      }

      const settled = ["capture", "settlement"].includes(transactionStatus);
      const outcome = settled
        ? "paid"
        : transactionStatus === "expire"
          ? "expired"
          : ["deny", "cancel", "failure"].includes(transactionStatus)
            ? "failed"
            : "pending";

      try {
        const result = await query(
          "SELECT * FROM public.settle_subscription_invoice($1, $2, $3::jsonb)",
          [orderId, outcome, JSON.stringify(body)]
        );

        const row = result.rows[0] as
          | { result: string; business_id: string | null; plan_code: string | null }
          | undefined;

        const state = row?.result ?? "not_found";

        if (state === "not_found") {
          return reply.code(404).send({ status: "error", message: "Invoice tidak ditemukan" });
        }

        if (state === "duplicate") {
          return reply.send({ status: "ok", duplicate: true });
        }

        if (state === "paid" && row?.business_id) {
          await notifyBilling(BILLING_NOTICES.paymentSucceeded(row.business_id));
        }

        return reply.send({ status: "ok", outcome: state });
      } catch (error) {
        app.log.error({ err: error }, "Midtrans webhook processing failed");
        return reply.code(500).send({ status: "error", message: "Gagal memproses webhook pembayaran" });
      }
    }
  );
}
