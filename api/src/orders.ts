import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { withTenantTransaction } from "./db.js";
import { emitOrderEvent } from "./n8n.js";
import { sendText } from "./whatsapp-gateway.js";

type BusinessParams = { businessId: string };
type OrderParams = BusinessParams & { orderId: string };
type MethodParams = BusinessParams & { methodId: string };

type OrderItemInput = { product_id: string; quantity: number };
type CreateOrderBody = {
  customer_phone: string;
  customer_name?: string | null;
  conversation_id?: string | null;
  payment_method_id?: string | null;
  notes?: string | null;
  items: OrderItemInput[];
};
type UpdateOrderBody = {
  status?: "draft" | "pending" | "confirmed" | "processing" | "completed" | "cancelled";
  payment_status?: "unpaid" | "reported" | "verified" | "rejected" | "not_required";
  payment_method_id?: string | null;
  payment_reference?: string | null;
  payment_note?: string | null;
  notes?: string | null;
};
type PaymentMethodBody = {
  method_type: "bank_transfer" | "qris" | "cod" | "cash" | "other";
  label: string;
  instructions: string;
};

const ORDER_STATUSES = ["draft", "pending", "confirmed", "processing", "completed", "cancelled"];
const PAYMENT_STATUSES = ["unpaid", "reported", "verified", "rejected", "not_required"];

async function authenticate(request: any, reply: any) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.code(401).send({
      status: "error",
      message: "Token tidak valid atau sudah kedaluwarsa"
    });
  }
}

function userIdOf(request: any): string | null {
  return request.user?.sub ?? null;
}

async function assertBusinessManager(client: any, businessId: string, userId: string) {
  const result = await client.query(
    `SELECT role FROM public.business_users
     WHERE business_id = $1 AND user_id = $2`,
    [businessId, userId]
  );
  const role = result.rows[0]?.role;
  if (role !== "owner" && role !== "admin") {
    throw new Error("FORBIDDEN_ROLE");
  }
}

async function orderDetail(client: any, businessId: string, orderId: string) {
  const result = await client.query(
    `SELECT
       o.id, o.business_id, o.customer_id, o.conversation_id,
       o.order_number, o.status, o.total_amount, o.notes,
       o.payment_method_id, o.payment_status, o.payment_reference,
       o.payment_note, o.payment_verified_at, o.payment_verified_by,
       o.created_at, o.updated_at, o.paid_at,
       c.name AS customer_name, c.phone_number AS customer_phone,
       pm.label AS payment_method_label,
       pm.method_type AS payment_method_type,
       pm.instructions AS payment_instructions,
       COALESCE(
         json_agg(
           json_build_object(
             'id', oi.id,
             'product_id', oi.product_id,
             'product_name', oi.product_name,
              'variant_label', oi.variant_label,
             'quantity', oi.quantity,
             'unit_price', oi.unit_price,
             'subtotal', oi.subtotal
           ) ORDER BY oi.id
         ) FILTER (WHERE oi.id IS NOT NULL),
         '[]'::json
       ) AS items
     FROM public.orders o
     JOIN public.customers c
       ON c.business_id = o.business_id AND c.id = o.customer_id
     LEFT JOIN public.business_payment_methods pm
       ON pm.business_id = o.business_id AND pm.id = o.payment_method_id
     LEFT JOIN public.order_items oi
       ON oi.business_id = o.business_id AND oi.order_id = o.id
     WHERE o.business_id = $1 AND o.id = $2
     GROUP BY o.id, c.id, pm.id`,
    [businessId, orderId]
  );
  return result.rows[0] ?? null;
}

// numeric dari PostgreSQL kembali sebagai string; UI butuh angka.
function normalizeOrder(row: any) {
  if (!row) return row;
  return {
    ...row,
    total_amount: row.total_amount === null ? null : Number(row.total_amount),
    items: Array.isArray(row.items)
      ? row.items.map((item: any) => ({
          ...item,
          unit_price: Number(item.unit_price),
          subtotal: Number(item.subtotal)
        }))
      : row.items
  };
}

/** Build dan kirim OrderEvent ke pelanggan via WhatsApp & webhook n8n (best-effort, tidak throw). */
async function fireOrderEvent(
  client: any,
  businessId: string,
  orderId: string,
  event: "order.created" | "order.confirmed" | "order.completed" | "order.cancelled" | "payment.verified"
): Promise<void> {
  try {
    const r = await client.query(
      `SELECT
         o.order_number, o.total_amount, o.conversation_id,
         c.name AS customer_name, c.phone_number AS customer_phone,
         b.name AS business_name,
         wa.session_name AS session, wa.phone_number AS wa_phone
       FROM public.orders o
       JOIN public.customers c ON c.id = o.customer_id AND c.business_id = o.business_id
       JOIN public.businesses b ON b.id = o.business_id
       LEFT JOIN public.whatsapp_accounts wa ON wa.business_id = o.business_id AND wa.status = 'connected'
       WHERE o.business_id = $1 AND o.id = $2
       LIMIT 1`,
      [businessId, orderId]
    );
    const o = r.rows[0];
    if (!o || !o.session || !o.customer_phone) return;

    const itemsR = await client.query(
      `SELECT product_name, variant_label, quantity FROM public.order_items WHERE business_id=$1 AND order_id=$2`,
      [businessId, orderId]
    );
    const summary = (itemsR.rows as Array<{ product_name: string; variant_label?: string | null; quantity: number }>)
      .map(i => `${i.product_name}${i.variant_label ? ` (${i.variant_label})` : ""} x${i.quantity}`)
      .join(", ");

    const totalStr = `Rp ${Math.round(Number(o.total_amount ?? 0)).toLocaleString("id-ID")}`;
    const custName = o.customer_name ? `kak ${o.customer_name}` : "kak";

    // Kirim notifikasi WhatsApp langsung ke pelanggan
    let waMessage: string | null = null;
    if (event === "payment.verified") {
      waMessage =
        `Halo ${custName}! 👋\n\n` +
        `Pembayaran untuk pesanan *#${o.order_number}* sebesar *${totalStr}* telah *Diverifikasi Lunas* oleh admin ✅\n\n` +
        `Pesanan kakak segera kami proses dan siapkan. Terima kasih telah berbelanja di *${o.business_name}*! 🙏`;
    } else if (event === "order.confirmed") {
      waMessage =
        `Halo ${custName}! 👋\n\n` +
        `Pesanan *#${o.order_number}* telah *Dikonfirmasi* oleh *${o.business_name}* 📦\n` +
        (summary ? `Item: ${summary}\n` : "") +
        `Tim kami sedang mempersiapkan pesanan kakak. Terima kasih! 🙏`;
    } else if (event === "order.completed") {
      waMessage =
        `Halo ${custName}! 👋\n\n` +
        `Pesanan *#${o.order_number}* telah *Selesai* diproses. 🎉\n\n` +
        `Terima kasih banyak telah berbelanja di *${o.business_name}*! Semoga cocok dan berkah ya kak. Ditunggu pesanan berikutnya! 🙏✨`;
    } else if (event === "order.cancelled") {
      waMessage =
        `Halo ${custName}! 👋\n\n` +
        `Pesanan *#${o.order_number}* telah *Dibatalkan*.\n` +
        `Jika ada pertanyaan atau ingin memesan kembali, silakan hubungi admin kami ya. Terima kasih! 🙏`;
    }

    if (waMessage) {
      await sendText(o.session, o.customer_phone, waMessage);
      if (o.conversation_id) {
        await client.query(
          `INSERT INTO public.messages (business_id, conversation_id, direction, message_type, content)
           VALUES ($1, $2, 'outbound', 'text', $3)`,
          [businessId, o.conversation_id, waMessage]
        );
      }
    }

    const customerChatId = `${o.customer_phone.replace(/^\+/, "")}@c.us`;
    const ownerChatId = o.wa_phone ? `${o.wa_phone.replace(/^\+/, "")}@c.us` : customerChatId;

    await emitOrderEvent({
      event,
      business_name: o.business_name,
      order_id: orderId,
      order_code: o.order_number,
      customer_phone: o.customer_phone,
      customer_name: o.customer_name ?? "Pelanggan",
      total_amount: Number(o.total_amount ?? 0),
      items_summary: summary,
      session: o.session,
      chatId: customerChatId,
      owner_session: o.session,
      owner_chatId: ownerChatId
    });
  } catch (err) {
    console.error("fireOrderEvent failed:", (err as Error).message);
  }
}

function sendDbError(app: FastifyInstance, reply: any, error: unknown, fallback: string) {
  const dbError = error as { code?: string; message?: string };
  if (dbError.code === "42501") {
    return reply.code(403).send({
      status: "error",
      message: "Tidak memiliki akses ke bisnis ini"
    });
  }
  if (dbError.code === "23505") {
    return reply.code(409).send({
      status: "error",
      message: "Data duplikat. Periksa nomor pesanan atau metode pembayaran."
    });
  }
  if (dbError.message === "FORBIDDEN_ROLE") {
    return reply.code(403).send({
      status: "error",
      message: "Hanya owner atau admin bisnis yang dapat mengubah metode pembayaran atau memverifikasi pembayaran."
    });
  }
  app.log.error({ err: error }, fallback);
  return reply.code(500).send({ status: "error", message: fallback });
}

export async function registerOrderRoutes(app: FastifyInstance): Promise<void> {
  // Daftar metode pembayaran manual milik bisnis.
  app.get<{ Params: BusinessParams }>(
    "/businesses/:businessId/payment-methods",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const methods = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `SELECT id, business_id, method_type, label, instructions,
                      is_active, qris_image_path, created_at, updated_at
               FROM public.business_payment_methods
               WHERE business_id = $1
               ORDER BY created_at DESC`,
              [request.params.businessId]
            );
            return result.rows;
          }
        );
        return reply.send({ status: "ok", total: methods.length, methods });
      } catch (error) {
        return sendDbError(app, reply, error, "Gagal mengambil metode pembayaran");
      }
    }
  );

  app.post<{ Params: BusinessParams; Body: PaymentMethodBody }>(
    "/businesses/:businessId/payment-methods",
    {
      preHandler: authenticate,
      schema: {
        body: {
          type: "object", additionalProperties: false,
          required: ["method_type", "label", "instructions"],
          properties: {
            method_type: { type: "string", enum: ["bank_transfer", "qris", "cod", "cash", "other"] },
            label: { type: "string", minLength: 2, maxLength: 100 },
            instructions: { type: "string", minLength: 2, maxLength: 2000 }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const method = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            await assertBusinessManager(client, request.params.businessId, userId);
            const result = await client.query(
              `INSERT INTO public.business_payment_methods
                 (business_id, method_type, label, instructions)
               VALUES ($1, $2, $3, $4)
               RETURNING id, business_id, method_type, label, instructions,
                         is_active, qris_image_path, created_at, updated_at`,
              [request.params.businessId, request.body.method_type,
               request.body.label.trim(), request.body.instructions.trim()]
            );
            return result.rows[0];
          }
        );
        return reply.code(201).send({ status: "ok", method });
      } catch (error) {
        return sendDbError(app, reply, error, "Gagal menambahkan metode pembayaran");
      }
    }
  );

  app.patch<{ Params: MethodParams; Body: Partial<PaymentMethodBody> & { is_active?: boolean } }>(
    "/businesses/:businessId/payment-methods/:methodId",
    {
      preHandler: authenticate,
      schema: {
        body: {
          type: "object", additionalProperties: false, minProperties: 1,
          properties: {
            method_type: { type: "string", enum: ["bank_transfer", "qris", "cod", "cash", "other"] },
            label: { type: "string", minLength: 2, maxLength: 100 },
            instructions: { type: "string", minLength: 2, maxLength: 2000 },
            is_active: { type: "boolean" }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      const fields: Record<string, unknown> = {
        method_type: request.body.method_type,
        label: request.body.label?.trim(),
        instructions: request.body.instructions?.trim(),
        is_active: request.body.is_active
      };
      const sets: string[] = [];
      const values: unknown[] = [request.params.businessId, request.params.methodId];
      for (const [column, value] of Object.entries(fields)) {
        if (value !== undefined) {
          values.push(value);
          sets.push(`${column} = $${values.length}`);
        }
      }
      sets.push("updated_at = NOW()");
      try {
        const method = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            await assertBusinessManager(client, request.params.businessId, userId);
            const result = await client.query(
              `UPDATE public.business_payment_methods
               SET ${sets.join(", ")}
               WHERE business_id = $1 AND id = $2
               RETURNING id, business_id, method_type, label, instructions,
                         is_active, qris_image_path, created_at, updated_at`,
              values
            );
            return result.rows[0] ?? null;
          }
        );
        if (!method) return reply.code(404).send({ status: "error", message: "Metode pembayaran tidak ditemukan" });
        return reply.send({ status: "ok", method });
      } catch (error) {
        return sendDbError(app, reply, error, "Gagal mengubah metode pembayaran");
      }
    }
  );

  // Soft-disable metode pembayaran agar riwayat order lama tetap terbaca.
  app.delete<{ Params: MethodParams }>(
    "/businesses/:businessId/payment-methods/:methodId",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const method = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            await assertBusinessManager(client, request.params.businessId, userId);
            const result = await client.query(
              `UPDATE public.business_payment_methods
               SET is_active = false, updated_at = NOW()
               WHERE business_id = $1 AND id = $2
               RETURNING id, label, is_active`,
              [request.params.businessId, request.params.methodId]
            );
            return result.rows[0] ?? null;
          }
        );
        if (!method) return reply.code(404).send({ status: "error", message: "Metode pembayaran tidak ditemukan" });
        return reply.send({ status: "ok", method });
      } catch (error) {
        return sendDbError(app, reply, error, "Gagal menonaktifkan metode pembayaran");
      }
    }
  );

  // Daftar pesanan tenant.
  app.get<{ Params: BusinessParams; Querystring: { status?: string; search?: string } }>(
    "/businesses/:businessId/orders",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      const status = request.query.status;
      if (status && !ORDER_STATUSES.includes(status)) {
        return reply.code(400).send({ status: "error", message: "Filter status tidak valid" });
      }
      const search = (request.query.search ?? "").trim();
      try {
        const orders = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `SELECT
                 o.id, o.order_number, o.status, o.total_amount,
                 o.payment_status, o.created_at, o.updated_at,
                 c.name AS customer_name, c.phone_number AS customer_phone,
                 pm.label AS payment_method_label,
                 COALESCE((
                   SELECT json_agg(json_build_object(
                     'product_name', oi.product_name,
              'variant_label', oi.variant_label,
                     'quantity', oi.quantity,
                     'unit_price', oi.unit_price,
                     'subtotal', oi.subtotal
                   ) ORDER BY oi.id)
                   FROM public.order_items oi
                   WHERE oi.business_id = o.business_id AND oi.order_id = o.id
                 ), '[]'::json) AS items
               FROM public.orders o
               JOIN public.customers c
                 ON c.business_id = o.business_id AND c.id = o.customer_id
               LEFT JOIN public.business_payment_methods pm
                 ON pm.business_id = o.business_id AND pm.id = o.payment_method_id
               WHERE o.business_id = $1
                 AND ($2::text IS NULL OR o.status = $2)
                 AND ($3::text = '' OR
                      o.order_number ILIKE '%' || $3 || '%' OR
                      COALESCE(c.name, '') ILIKE '%' || $3 || '%' OR
                      c.phone_number ILIKE '%' || $3 || '%')
               ORDER BY o.created_at DESC
               LIMIT 200`,
              [request.params.businessId, status ?? null, search]
            );
            return result.rows;
          }
        );
        return reply.send({ status: "ok", total: orders.length, orders: orders.map(normalizeOrder) });
      } catch (error) {
        return sendDbError(app, reply, error, "Gagal mengambil daftar pesanan");
      }
    }
  );

  // Buat pesanan dari Inbox/kanal lain; tidak memproses pembayaran.
  app.post<{ Params: BusinessParams; Body: CreateOrderBody }>(
    "/businesses/:businessId/orders",
    {
      preHandler: authenticate,
      schema: {
        body: {
          type: "object", additionalProperties: false,
          required: ["customer_phone", "items"],
          properties: {
            customer_phone: { type: "string", minLength: 5, maxLength: 40 },
            customer_name: { type: ["string", "null"], maxLength: 160 },
            conversation_id: { type: ["string", "null"], format: "uuid" },
            payment_method_id: { type: ["string", "null"], format: "uuid" },
            notes: { type: ["string", "null"], maxLength: 2000 },
            items: {
              type: "array", minItems: 1, maxItems: 50,
              items: {
                type: "object", additionalProperties: false,
                required: ["product_id", "quantity"],
                properties: {
                  product_id: { type: "string", format: "uuid" },
                  quantity: { type: "integer", minimum: 1, maximum: 100000 }
                }
              }
            }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      const { businessId } = request.params;
      const body = request.body;
      const phone = body.customer_phone.trim();
      if (!phone) return reply.code(400).send({ status: "error", message: "Nomor pelanggan wajib diisi" });

      const seen = new Set<string>();
      for (const item of body.items) {
        if (seen.has(item.product_id)) {
          return reply.code(400).send({ status: "error", message: "Produk yang sama tidak boleh ditulis dua kali; gabungkan jumlahnya." });
        }
        seen.add(item.product_id);
      }

      try {
        const order = await withTenantTransaction(
          { userId, businessId },
          async client => {
            if (body.payment_method_id) {
              const method = await client.query(
                `SELECT id FROM public.business_payment_methods
                 WHERE business_id = $1 AND id = $2 AND is_active = true`,
                [businessId, body.payment_method_id]
              );
              if (!method.rows[0]) throw new Error("PAYMENT_METHOD_NOT_FOUND");
            }

            const customerResult = await client.query(
              `INSERT INTO public.customers (business_id, phone_number, name)
               VALUES ($1, $2, $3)
               ON CONFLICT (business_id, phone_number)
               DO UPDATE SET name = COALESCE(EXCLUDED.name, public.customers.name)
               RETURNING id`,
              [businessId, phone, body.customer_name?.trim() || null]
            );
            const customerId = customerResult.rows[0].id;

            if (body.conversation_id) {
              const conversation = await client.query(
                `SELECT id FROM public.conversations
                 WHERE business_id = $1 AND id = $2 AND customer_id = $3`,
                [businessId, body.conversation_id, customerId]
              );
              if (!conversation.rows[0]) throw new Error("CONVERSATION_NOT_FOUND");
            }

            const productIds = body.items.map((item: any) => item.product_id);
            const productsResult = await client.query(
              `SELECT id, name, price
               FROM public.products
               WHERE business_id = $1 AND id = ANY($2::uuid[]) AND is_active = true
               FOR SHARE`,
              [businessId, productIds]
            );
            if (productsResult.rows.length !== productIds.length) throw new Error("PRODUCT_NOT_FOUND");
            const products = new Map(productsResult.rows.map((p: any) => [p.id, p]));

            // Ambil varian jika ada variant_id
            const variantIds = (body.items as any[]).map((i: any) => i.variant_id).filter(Boolean);
            const variantsMap = new Map<string, { label: string; price: string }>();
            if (variantIds.length > 0) {
              const vr = await client.query(
                `SELECT id, label, price FROM public.product_variants
                 WHERE business_id = $1 AND id = ANY($2::uuid[]) AND is_active = true`,
                [businessId, variantIds]
              );
              vr.rows.forEach((v: any) => variantsMap.set(v.id, { label: v.label, price: String(v.price) }));
            }

            const pricedItems = (body.items as any[]).map((item: any) => {
              const p = products.get(item.product_id) as any;
              const variant = item.variant_id ? variantsMap.get(item.variant_id) : undefined;
              const unit_price = variant ? variant.price : String(p.price);
              const variant_label = variant ? variant.label : null;
              return { product_id: item.product_id, product_name: p.name, variant_label, quantity: item.quantity, unit_price };
            });
            const totalCents = pricedItems.reduce((sum, item) => {
              const [whole, fraction = ""] = String(item.unit_price).split(".");
              const cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
              return sum + cents * BigInt(item.quantity);
            }, 0n);
            const totalAmount = `${totalCents / 100n}.${String(totalCents % 100n).padStart(2, "0")}`;
            const orderNumber = `CC-${new Date().toISOString().slice(0,10).replace(/-/g,"")}-${randomUUID().slice(0,6).toUpperCase()}`;

            const inserted = await client.query(
              `INSERT INTO public.orders
                 (business_id, customer_id, conversation_id, order_number,
                  status, total_amount, notes, payment_method_id, payment_status)
               VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, 'unpaid')
               RETURNING id`,
              [businessId, customerId, body.conversation_id ?? null, orderNumber,
               totalAmount, body.notes?.trim() || null, body.payment_method_id ?? null]
            );
            const orderId = inserted.rows[0].id;
            for (const item of pricedItems) {
              await client.query(
                `INSERT INTO public.order_items
                   (business_id, order_id, product_id, product_name, variant_label, quantity, unit_price)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [businessId, orderId, item.product_id, item.product_name,
                 item.variant_label, item.quantity, item.unit_price]
              );
            }
            return orderDetail(client, businessId, orderId);
          }
        );
        // best-effort notif n8n – setelah transaksi commit
        if (order) {
          void withTenantTransaction({ userId, businessId }, client =>
            fireOrderEvent(client, businessId, order.id, "order.created")
          );
        }
        return reply.code(201).send({ status: "ok", order });
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === "PAYMENT_METHOD_NOT_FOUND") return reply.code(400).send({ status: "error", message: "Metode pembayaran tidak ditemukan atau tidak aktif" });
          if (error.message === "CONVERSATION_NOT_FOUND") return reply.code(400).send({ status: "error", message: "Percakapan tidak ditemukan untuk pelanggan ini" });
          if (error.message === "PRODUCT_NOT_FOUND") return reply.code(400).send({ status: "error", message: "Satu atau lebih produk tidak ditemukan atau nonaktif" });
        }
        return sendDbError(app, reply, error, "Gagal membuat pesanan");
      }
    }
  );

  // Detail pesanan.
  app.get<{ Params: OrderParams }>(
    "/businesses/:businessId/orders/:orderId",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const order = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          client => orderDetail(client, request.params.businessId, request.params.orderId)
        );
        if (!order) return reply.code(404).send({ status: "error", message: "Pesanan tidak ditemukan" });
        return reply.send({ status: "ok", order: normalizeOrder(order) });
      } catch (error) {
        return sendDbError(app, reply, error, "Gagal mengambil detail pesanan");
      }
    }
  );

  // Ubah status order atau status verifikasi pembayaran manual.
  app.patch<{ Params: OrderParams; Body: UpdateOrderBody }>(
    "/businesses/:businessId/orders/:orderId",
    {
      preHandler: authenticate,
      schema: {
        body: {
          type: "object", additionalProperties: false, minProperties: 1,
          properties: {
            status: { type: "string", enum: ORDER_STATUSES },
            payment_status: { type: "string", enum: PAYMENT_STATUSES },
            payment_method_id: { type: ["string", "null"], format: "uuid" },
            payment_reference: { type: ["string", "null"], maxLength: 200 },
            payment_note: { type: ["string", "null"], maxLength: 2000 },
            notes: { type: ["string", "null"], maxLength: 2000 }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      const body = request.body;
      try {
        const order = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            if (body.payment_method_id) {
              const method = await client.query(
                `SELECT id FROM public.business_payment_methods
                 WHERE business_id = $1 AND id = $2 AND is_active = true`,
                [request.params.businessId, body.payment_method_id]
              );
              if (!method.rows[0]) throw new Error("PAYMENT_METHOD_NOT_FOUND");
            }
            const sets: string[] = ["updated_at = NOW()"];
            const values: unknown[] = [request.params.businessId, request.params.orderId];
            const add = (column: string, value: unknown) => {
              values.push(value);
              sets.push(`${column} = $${values.length}`);
            };
            if (body.status !== undefined) add("status", body.status);
            if (body.payment_status !== undefined) {
              add("payment_status", body.payment_status);
              if (body.payment_status === "verified") {
                sets.push("paid_at = NOW()");
                add("payment_verified_by", userId);
                sets.push("payment_verified_at = NOW()");
              } else if (body.payment_status === "unpaid" || body.payment_status === "rejected") {
                sets.push("paid_at = NULL", "payment_verified_at = NULL", "payment_verified_by = NULL");
              }
            }
            if (Object.prototype.hasOwnProperty.call(body, "payment_method_id")) add("payment_method_id", body.payment_method_id);
            if (Object.prototype.hasOwnProperty.call(body, "payment_reference")) add("payment_reference", body.payment_reference?.trim() || null);
            if (Object.prototype.hasOwnProperty.call(body, "payment_note")) add("payment_note", body.payment_note?.trim() || null);
            if (Object.prototype.hasOwnProperty.call(body, "notes")) add("notes", body.notes?.trim() || null);
            const updated = await client.query(
              `UPDATE public.orders SET ${sets.join(", ")}
               WHERE business_id = $1 AND id = $2
               RETURNING id`,
              values
            );
            if (!updated.rows[0]) return null;
            return orderDetail(client, request.params.businessId, request.params.orderId);
          }
        );
        if (!order) return reply.code(404).send({ status: "error", message: "Pesanan tidak ditemukan" });

        // best-effort notif n8n berdasarkan status baru
        {
          const { businessId: biz, orderId: oid } = request.params;
          const eventMap: Record<string, "order.confirmed" | "order.completed" | "order.cancelled" | "payment.verified"> = {
            confirmed: "order.confirmed",
            completed: "order.completed",
            cancelled: "order.cancelled"
          };
          const statusEvent = body.status ? eventMap[body.status] : undefined;
          const payEvent = body.payment_status === "verified" ? "payment.verified" : undefined;
          const n8nEvent = payEvent ?? statusEvent;
          if (n8nEvent) {
            void withTenantTransaction({ userId: userId!, businessId: biz }, client =>
              fireOrderEvent(client, biz, oid, n8nEvent)
            );
          }
        }

        return reply.send({ status: "ok", order: normalizeOrder(order) });
      } catch (error) {
        if (error instanceof Error && error.message === "PAYMENT_METHOD_NOT_FOUND") {
          return reply.code(400).send({ status: "error", message: "Metode pembayaran tidak ditemukan atau tidak aktif" });
        }
        return sendDbError(app, reply, error, "Gagal mengubah pesanan");
      }
    }
  );
}
