import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { withTenantTransaction } from "./db.js";
import {
  ensureSession,
  getQrImageDataUrl,
  getSession,
  gatewayConfigured,
  mapStatus,
  removeSession,
  sendText,
  sendImage,
  sendFile
} from "./whatsapp-gateway.js";

/**
 * Inbox WhatsApp dan daftar nomor terhubung.
 *
 * Semua query berjalan di dalam transaksi tenant (`chatcuy_app` + RLS),
 * jadi isolasi antar bisnis tetap dipegang database, bukan kode.
 *
 * Penulisan pesan tidak dibuka dari sini: pesan dibuat oleh gateway WA
 * (n8n/WAHA). Endpoint ini hanya membaca, plus menautkan nomor.
 */

type BusinessParams = { businessId: string };
type ConversationParams = BusinessParams & { conversationId: string };
type AccountParams = BusinessParams & { accountId: string };

async function authenticate(request: any, reply: any) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.code(401).send({ status: "error", message: "Unauthorized" });
  }
}

function userId(request: any): string | null {
  return request.user?.sub ?? null;
}

function forbidden() {
  return { status: "error", message: "Tidak memiliki akses ke bisnis ini" };
}

const BUSINESS_SCHEMA = {
  params: {
    type: "object",
    required: ["businessId"],
    properties: { businessId: { type: "string", format: "uuid" } }
  }
} as const;

export async function registerChatRoutes(app: FastifyInstance) {
  // ===================================================
  // GET /businesses/:businessId/conversations
  // ===================================================
  app.get<{
    Params: BusinessParams;
    Querystring: { status?: string; search?: string; limit?: string };
  }>(
    "/businesses/:businessId/conversations",
    { preHandler: authenticate, schema: BUSINESS_SCHEMA },
    async (request, reply) => {
      const uid = userId(request);
      if (!uid) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId } = request.params;
      const status = request.query.status?.trim() || null;
      const search = request.query.search?.trim() || null;
      const rawLimit = Number(request.query.limit ?? 60);
      const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.floor(rawLimit))) : 60;

      try {
        const rows = await withTenantTransaction({ userId: uid, businessId }, async client => {
          const result = await client.query(
            `SELECT cv.id, cv.business_id, cv.status, cv.assigned_to,
                    cv.created_at, cv.updated_at,
                    c.id AS customer_id, c.name AS customer_name, c.phone_number AS customer_phone,
                    wa.phone_number AS account_phone,
                    COALESCE(msg.total, 0) AS message_count,
                    COALESCE(msg.inbound, 0) AS inbound_count,
                    msg.last_message_at,
                    msg.last_direction,
                    left(msg.last_content, 160) AS last_content
             FROM public.conversations cv
             LEFT JOIN public.customers c ON c.id = cv.customer_id
             LEFT JOIN public.whatsapp_accounts wa ON wa.id = cv.whatsapp_account_id
             LEFT JOIN (
               SELECT conversation_id,
                      count(*) AS total,
                      count(*) FILTER (WHERE direction = 'inbound') AS inbound,
                      max(created_at) AS last_message_at,
                      (array_agg(direction ORDER BY created_at DESC))[1] AS last_direction,
                      (array_agg(content ORDER BY created_at DESC))[1] AS last_content
               FROM public.messages
               GROUP BY conversation_id
             ) msg ON msg.conversation_id = cv.id
             WHERE cv.business_id = $1
               AND ($2::text IS NULL OR cv.status = $2)
               AND ($3::text IS NULL
                    OR c.name ILIKE '%' || $3 || '%'
                    OR c.phone_number ILIKE '%' || $3 || '%')
             ORDER BY COALESCE(msg.last_message_at, cv.updated_at) DESC
             LIMIT $4`,
            [businessId, status, search, limit]
          );
          return result.rows;
        });

        return reply.send({ status: "ok", total: rows.length, conversations: rows });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send(forbidden());
        app.log.error(error, "List conversations failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengambil percakapan" });
      }
    }
  );

  // ===================================================
  // GET /businesses/:businessId/conversations/:conversationId
  // ===================================================
  app.get<{ Params: ConversationParams }>(
    "/businesses/:businessId/conversations/:conversationId",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object",
          required: ["businessId", "conversationId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            conversationId: { type: "string", format: "uuid" }
          }
        }
      }
    },
    async (request, reply) => {
      const uid = userId(request);
      if (!uid) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId, conversationId } = request.params;

      try {
        const data = await withTenantTransaction({ userId: uid, businessId }, async client => {
          const conversation = await client.query(
            `SELECT cv.id, cv.status, cv.assigned_to, cv.created_at, cv.updated_at,
                    c.id AS customer_id, c.name AS customer_name, c.phone_number AS customer_phone,
                    wa.phone_number AS account_phone
             FROM public.conversations cv
             LEFT JOIN public.customers c ON c.id = cv.customer_id
             LEFT JOIN public.whatsapp_accounts wa ON wa.id = cv.whatsapp_account_id
             WHERE cv.business_id = $1 AND cv.id = $2`,
            [businessId, conversationId]
          );
          if (!conversation.rows[0]) return null;

          const messages = await client.query(
            `SELECT id, direction, message_type, content, media_url, created_at
             FROM public.messages
             WHERE business_id = $1 AND conversation_id = $2
             ORDER BY created_at ASC
             LIMIT 500`,
            [businessId, conversationId]
          );

          return { conversation: conversation.rows[0], messages: messages.rows };
        });

        if (!data) {
          return reply.code(404).send({ status: "error", message: "Percakapan tidak ditemukan" });
        }
        return reply.send({ status: "ok", ...data });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send(forbidden());
        app.log.error(error, "Get conversation failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengambil pesan" });
      }
    }
  );

  // ===================================================
  // POST /businesses/:businessId/conversations/:conversationId/messages
  // Kirim balasan pesan manual dari dashboard oleh owner/admin/staff (teks atau media).
  // ===================================================
  app.post<{
    Params: ConversationParams;
    Body: { content?: string; media_url?: string; message_type?: "text" | "image" | "video" | "file" };
  }>(
    "/businesses/:businessId/conversations/:conversationId/messages",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object",
          required: ["businessId", "conversationId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            conversationId: { type: "string", format: "uuid" }
          }
        },
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            content: { type: "string", maxLength: 4096 },
            media_url: { type: "string", maxLength: 2000000 },
            message_type: { type: "string", enum: ["text", "image", "video", "file"] }
          }
        }
      }
    },
    async (request, reply) => {
      const uid = userId(request);
      if (!uid) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId, conversationId } = request.params;
      const { content, media_url, message_type } = request.body;
      const textContent = content?.trim() || "";
      const effectiveType = message_type || (media_url ? (media_url.startsWith("data:image") ? "image" : "file") : "text");

      if (!textContent && !media_url) {
        return reply.code(400).send({ status: "error", message: "Pesan atau lampiran media tidak boleh kosong" });
      }

      try {
        const result = await withTenantTransaction({ userId: uid, businessId }, async client => {
          const conv = await client.query(
            `SELECT cv.id, cv.whatsapp_account_id, cv.customer_id,
                    c.phone_number AS customer_phone,
                    wa.session_name, wa.status AS account_status
             FROM public.conversations cv
             JOIN public.customers c ON c.id = cv.customer_id
             LEFT JOIN public.whatsapp_accounts wa ON wa.id = cv.whatsapp_account_id
             WHERE cv.business_id = $1 AND cv.id = $2`,
            [businessId, conversationId]
          );

          if (!conv.rows[0]) return null;
          const row = conv.rows[0];

          // Jika nomor lama sudah dilepas (whatsapp_account_id NULL), gunakan nomor aktif bisnis saat ini
          let sessionName: string | null = row.session_name ?? null;
          if (!sessionName) {
            const fallbackWa = await client.query(
              `SELECT id, session_name FROM public.whatsapp_accounts
               WHERE business_id = $1
               ORDER BY (status = 'connected') DESC, created_at DESC
               LIMIT 1`,
              [businessId]
            );
            if (fallbackWa.rows[0]?.session_name) {
              sessionName = fallbackWa.rows[0].session_name;
              await client.query(
                `UPDATE public.conversations SET whatsapp_account_id = $1 WHERE business_id = $2 AND id = $3`,
                [fallbackWa.rows[0].id, businessId, conversationId]
              );
            }
          }

          // Kirim ke WhatsApp jika nomor dan gateway tersedia
          let whatsappSent = false;
          if (sessionName && row.customer_phone) {
            if (media_url) {
              if (effectiveType === "image") {
                whatsappSent = await sendImage(sessionName, row.customer_phone, media_url, textContent);
              } else {
                whatsappSent = await sendFile(sessionName, row.customer_phone, media_url, "lampiran", textContent);
              }
            } else {
              whatsappSent = await sendText(sessionName, row.customer_phone, textContent);
            }
          }

          const msg = await client.query(
            `INSERT INTO public.messages (business_id, conversation_id, direction, message_type, content, media_url)
             VALUES ($1, $2, 'outbound', $3, $4, $5)
             RETURNING id, direction, message_type, content, media_url, created_at`,
            [businessId, conversationId, effectiveType, textContent || null, media_url || null]
          );

          await client.query(
            `UPDATE public.conversations
             SET updated_at = NOW()
             WHERE business_id = $1 AND id = $2`,
            [businessId, conversationId]
          );

          return { message: msg.rows[0], whatsapp_sent: whatsappSent };
        });

        if (!result) {
          return reply.code(404).send({ status: "error", message: "Percakapan tidak ditemukan" });
        }

        return reply.code(201).send({ status: "ok", ...result });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send(forbidden());
        app.log.error(error, "Send conversation message failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengirim pesan" });
      }
    }
  );

  // ===================================================
  // DELETE /businesses/:businessId/conversations/:conversationId
  // ===================================================
  app.delete<{ Params: ConversationParams }>(
    "/businesses/:businessId/conversations/:conversationId",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object",
          required: ["businessId", "conversationId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            conversationId: { type: "string", format: "uuid" }
          }
        }
      }
    },
    async (request, reply) => {
      const uid = userId(request);
      if (!uid) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId, conversationId } = request.params;

      try {
        const removed = await withTenantTransaction({ userId: uid, businessId }, async client => {
          // Pesan lebih dulu: FK messages -> conversations tanpa ON DELETE CASCADE.
          await client.query(
            `DELETE FROM public.messages WHERE business_id = $1 AND conversation_id = $2`,
            [businessId, conversationId]
          );
          const result = await client.query(
            `DELETE FROM public.conversations
             WHERE business_id = $1 AND id = $2
             RETURNING id`,
            [businessId, conversationId]
          );
          return result.rows[0] ?? null;
        });

        if (!removed) {
          return reply.code(404).send({ status: "error", message: "Percakapan tidak ditemukan" });
        }
        return reply.send({ status: "ok", message: "Percakapan dihapus" });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send(forbidden());
        app.log.error(error, "Delete conversation failed");
        return reply.code(500).send({ status: "error", message: "Gagal menghapus percakapan" });
      }
    }
  );

  // ===================================================
  // GET /businesses/:businessId/whatsapp-accounts
  // ===================================================
  app.get<{ Params: BusinessParams }>(
    "/businesses/:businessId/whatsapp-accounts",
    { preHandler: authenticate, schema: BUSINESS_SCHEMA },
    async (request, reply) => {
      const uid = userId(request);
      if (!uid) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId } = request.params;

      try {
        const rows = await withTenantTransaction({ userId: uid, businessId }, async client => {
          const result = await client.query(
            `SELECT wa.id, wa.provider, wa.session_name, wa.phone_number, wa.status,
                    wa.created_at,
                    COALESCE(cv.total, 0) AS conversations,
                    msg.last_message_at
             FROM public.whatsapp_accounts wa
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
             WHERE wa.business_id = $1
             ORDER BY wa.created_at DESC`,
            [businessId]
          );
          return result.rows;
        });

        // Sinkronkan status ke gateway supaya halaman tidak menampilkan status basi.
        if (gatewayConfigured()) {
          const synced = await Promise.all(
            rows.map(async row => {
              const session = await getSession(row.session_name as string);
              const next = mapStatus(session?.status);
              if (!next || next === row.status) return row;

              const phone =
                session?.me?.id ? `+${String(session.me.id).split("@")[0]}` : row.phone_number;

              await withTenantTransaction({ userId: uid, businessId }, async client => {
                await client.query(
                  `UPDATE public.whatsapp_accounts
                   SET status = $1, phone_number = COALESCE($2, phone_number)
                   WHERE business_id = $3 AND id = $4`,
                  [next, phone, businessId, row.id]
                );
              });

              return { ...row, status: next, phone_number: phone ?? row.phone_number };
            })
          );
          return reply.send({ status: "ok", total: synced.length, accounts: synced });
        }

        return reply.send({ status: "ok", total: rows.length, accounts: rows });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send(forbidden());
        app.log.error(error, "List whatsapp accounts failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengambil nomor WhatsApp" });
      }
    }
  );

  // ===================================================
  // POST /businesses/:businessId/whatsapp-accounts
  // ===================================================
  app.post<{
    Params: BusinessParams;
    Body: { phone_number: string };
  }>(
    "/businesses/:businessId/whatsapp-accounts",
    {
      preHandler: authenticate,
      schema: {
        ...BUSINESS_SCHEMA,
        body: {
          type: "object",
          additionalProperties: false,
          required: ["phone_number"],
          properties: {
            phone_number: { type: "string", pattern: "^\\+[1-9][0-9]{7,14}$" }
          }
        }
      }
    },
    async (request, reply) => {
      const uid = userId(request);
      if (!uid) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId } = request.params;
      const body = request.body;

      try {
        // Nama sesi dibuat server: user tidak perlu (dan tidak boleh) mengurus
        // penamaan internal gateway.
        const sessionName = `cc-${randomBytes(8).toString("hex")}`;

        const data = await withTenantTransaction({ userId: uid, businessId }, async client => {
          const row = await client.query(
            `INSERT INTO public.whatsapp_accounts
               (business_id, provider, session_name, phone_number, status)
             VALUES ($1, $2, $3, $4, 'connecting')
             RETURNING id, session_name, phone_number, status, created_at`,
            [businessId, "gateway", sessionName, body.phone_number]
          );
          return row.rows[0];
        });

        // Nyalakan sesi di gateway supaya QR bisa dipindai.
        let qr: string | null = null;
        if (gatewayConfigured()) {
          const session = await ensureSession(data.session_name as string);
          const next = mapStatus(session?.status);
          if (next && next !== data.status) {
            await withTenantTransaction({ userId: uid, businessId }, async client => {
              await client.query(
                `UPDATE public.whatsapp_accounts SET status = $1 WHERE business_id = $2 AND id = $3`,
                [next, businessId, data.id]
              );
            });
            data.status = next;
          }
          if (!next || next !== "connected") {
            qr = await getQrImageDataUrl(data.session_name as string);
          }
        }

        return reply.code(201).send({ status: "ok", account: data, qr });
      } catch (error) {
        const dbError = error as { code?: string; message?: string };
        if (dbError.code === "42501") return reply.code(403).send(forbidden());
        if (dbError.code === "23514" && dbError.message?.includes("WHATSAPP_ACCOUNT_LIMIT")) {
          return reply.code(409).send({
            status: "error",
            code: "WHATSAPP_ACCOUNT_LIMIT_REACHED",
            message: "Jumlah nomor WhatsApp sudah mencapai batas paket."
          });
        }
        if (dbError.code === "23505") {
          return reply.code(409).send({
            status: "error",
            message: "Nomor atau nama sesi ini sudah terdaftar."
          });
        }
        app.log.error(error, "Create whatsapp account failed");
        return reply.code(500).send({ status: "error", message: "Gagal menambahkan nomor WhatsApp" });
      }
    }
  );

  // ===================================================
  // GET /businesses/:businessId/whatsapp-accounts/:accountId/qr
  // Kode pindai terbaru. Dipanggil berulang oleh halaman sampai
  // status berubah menjadi terhubung.
  // ===================================================
  app.get<{ Params: AccountParams }>(
    "/businesses/:businessId/whatsapp-accounts/:accountId/qr",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object",
          required: ["businessId", "accountId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            accountId: { type: "string", format: "uuid" }
          }
        }
      }
    },
    async (request, reply) => {
      const uid = userId(request);
      if (!uid) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId, accountId } = request.params;

      try {
        const account = await withTenantTransaction({ userId: uid, businessId }, async client => {
          const result = await client.query(
            `SELECT id, session_name, status FROM public.whatsapp_accounts
             WHERE business_id = $1 AND id = $2`,
            [businessId, accountId]
          );
          return (result.rows[0] as { id: string; session_name: string; status: string } | undefined) ?? null;
        });

        if (!account) {
          return reply.code(404).send({ status: "error", message: "Nomor tidak ditemukan" });
        }

        if (!gatewayConfigured()) {
          return reply.send({
            status: "ok",
            account_status: account.status,
            gateway: false,
            qr: null,
            message: "Gateway WhatsApp belum aktif."
          });
        }

        const session = await ensureSession(account.session_name);
        const next = mapStatus(session?.status) ?? account.status;

        if (next !== account.status) {
          await withTenantTransaction({ userId: uid, businessId }, async client => {
            await client.query(
              `UPDATE public.whatsapp_accounts SET status = $1 WHERE business_id = $2 AND id = $3`,
              [next, businessId, accountId]
            );
          });
        }

        const qr = next === "connected" ? null : await getQrImageDataUrl(account.session_name);

        return reply.send({ status: "ok", account_status: next, gateway: true, qr });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send(forbidden());
        app.log.error(error, "Get whatsapp qr failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengambil kode pindai" });
      }
    }
  );

  // ===================================================
  // DELETE /businesses/:businessId/whatsapp-accounts/:accountId
  // ===================================================
  app.delete<{ Params: AccountParams }>(
    "/businesses/:businessId/whatsapp-accounts/:accountId",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object",
          required: ["businessId", "accountId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            accountId: { type: "string", format: "uuid" }
          }
        }
      }
    },
    async (request, reply) => {
      const uid = userId(request);
      if (!uid) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId, accountId } = request.params;

      try {
        const removed = await withTenantTransaction({ userId: uid, businessId }, async client => {
          const result = await client.query(
            `DELETE FROM public.whatsapp_accounts
             WHERE business_id = $1 AND id = $2
             RETURNING id, session_name`,
            [businessId, accountId]
          );
          return (result.rows[0] as { id: string; session_name: string } | undefined) ?? null;
        });

        if (!removed) {
          return reply.code(404).send({ status: "error", message: "Nomor tidak ditemukan" });
        }

        // Hapus sesi di gateway supaya perangkat tidak menggantung.
        if (gatewayConfigured()) {
          await removeSession(removed.session_name);
        }

        return reply.send({ status: "ok", message: "Nomor WhatsApp dilepas" });
      } catch (error) {
        const dbError = error as { code?: string; message?: string };
        if (dbError.code === "42501") return reply.code(403).send(forbidden());
        if (dbError.code === "23503") {
          return reply.code(409).send({
            status: "error",
            message: "Nomor ini masih punya percakapan. Arsipkan percakapan lebih dulu."
          });
        }
        app.log.error(error, "Delete whatsapp account failed");
        return reply.code(500).send({ status: "error", message: "Gagal melepas nomor WhatsApp" });
      }
    }
  );
}
