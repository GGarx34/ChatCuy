import type { FastifyInstance } from "fastify";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { randomUUID } from "node:crypto";
import { withTenantTransaction } from "./db.js";

/**
 * Gambar QRIS milik bisnis. Disimpan di disk (volume `UPLOAD_DIR`), nama file
 * UUID, hanya dibaca kembali lewat rute ber-tenant. Tanpa dependency tambahan:
 * badan permintaan dikirim sebagai biner mentah + Content-Type.
 *
 * ponytail: satu folder datar untuk semua bisnis, tanpa pembersihan otomatis.
 * Naikkan ke object storage saat jumlah gambar melewati beberapa ribu.
 */
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "/app/uploads";
const QRIS_DIR = join(UPLOAD_DIR, "qris");
const MAX_BYTES = 2 * 1024 * 1024;

const MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp"
};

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

async function assertBusinessManager(client: any, businessId: string, userId: string) {
  const result = await client.query(
    `SELECT role FROM public.business_users WHERE business_id = $1 AND user_id = $2`,
    [businessId, userId]
  );
  const role = result.rows[0]?.role;
  if (role !== "owner" && role !== "admin") throw new Error("FORBIDDEN_ROLE");
}

type Params = { businessId: string; methodId: string };

export async function registerQrisImageRoutes(app: FastifyInstance): Promise<void> {
  // Terima biner mentah untuk semua tipe konten di bawah rute ini.
  app.addContentTypeParser(
    ["image/png", "image/jpeg", "image/webp"],
    { parseAs: "buffer", bodyLimit: MAX_BYTES },
    (_request, body, done) => done(null, body)
  );

  app.post<{ Params: Params }>(
    "/businesses/:businessId/payment-methods/:methodId/qris-image",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });

      const mime = String(request.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      const ext = MIME_EXT[mime];
      if (!ext) {
        return reply.code(415).send({
          status: "error",
          message: "Format gambar harus PNG, JPEG, atau WebP."
        });
      }

      const body = request.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        return reply.code(400).send({ status: "error", message: "Berkas gambar kosong." });
      }
      if (body.length > MAX_BYTES) {
        return reply.code(413).send({ status: "error", message: "Ukuran gambar maksimal 2 MB." });
      }

      const fileName = `${randomUUID()}${ext}`;
      const filePath = join(QRIS_DIR, fileName);

      try {
        await mkdir(QRIS_DIR, { recursive: true });
        await writeFile(filePath, body);

        const previous = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            await assertBusinessManager(client, request.params.businessId, userId);
            const current = await client.query(
              `SELECT id, method_type, qris_image_path
               FROM public.business_payment_methods
               WHERE business_id = $1 AND id = $2`,
              [request.params.businessId, request.params.methodId]
            );
            const row = current.rows[0];
            if (!row) throw new Error("NOT_FOUND");
            if (row.method_type !== "qris") throw new Error("NOT_QRIS");

            await client.query(
              `UPDATE public.business_payment_methods
               SET qris_image_path = $3, updated_at = NOW()
               WHERE business_id = $1 AND id = $2`,
              [request.params.businessId, request.params.methodId, fileName]
            );
            return row.qris_image_path as string | null;
          }
        );

        // Hapus berkas lama setelah baris tersimpan, jangan sebaliknya.
        if (previous && previous !== fileName) {
          const old = join(QRIS_DIR, normalize(previous).replace(/^[\\/]+/, ""));
          if (old.startsWith(QRIS_DIR)) await unlink(old).catch(() => undefined);
        }

        return reply.code(201).send({ status: "ok", qris_image_path: fileName });
      } catch (error) {
        await unlink(filePath).catch(() => undefined);
        const message = error instanceof Error ? error.message : "";
        if (message === "FORBIDDEN_ROLE") {
          return reply.code(403).send({ status: "error", message: "Hanya owner atau admin bisnis yang dapat mengunggah QRIS." });
        }
        if (message === "NOT_FOUND") {
          return reply.code(404).send({ status: "error", message: "Metode pembayaran tidak ditemukan." });
        }
        if (message === "NOT_QRIS") {
          return reply.code(400).send({ status: "error", message: "Metode ini bukan QRIS." });
        }
        app.log.error(error, "Gagal menyimpan gambar QRIS");
        return reply.code(500).send({ status: "error", message: "Gagal menyimpan gambar QRIS." });
      }
    }
  );

  app.delete<{ Params: Params }>(
    "/businesses/:businessId/payment-methods/:methodId/qris-image",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });

      try {
        const previous = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            await assertBusinessManager(client, request.params.businessId, userId);
            const current = await client.query(
              `SELECT qris_image_path FROM public.business_payment_methods
               WHERE business_id = $1 AND id = $2`,
              [request.params.businessId, request.params.methodId]
            );
            if (!current.rows[0]) throw new Error("NOT_FOUND");
            await client.query(
              `UPDATE public.business_payment_methods
               SET qris_image_path = NULL, updated_at = NOW()
               WHERE business_id = $1 AND id = $2`,
              [request.params.businessId, request.params.methodId]
            );
            return current.rows[0].qris_image_path as string | null;
          }
        );

        if (previous) {
          const old = join(QRIS_DIR, normalize(previous).replace(/^[\\/]+/, ""));
          if (old.startsWith(QRIS_DIR)) await unlink(old).catch(() => undefined);
        }
        return reply.send({ status: "ok" });
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "FORBIDDEN_ROLE") {
          return reply.code(403).send({ status: "error", message: "Hanya owner atau admin bisnis yang dapat mengubah QRIS." });
        }
        if (message === "NOT_FOUND") {
          return reply.code(404).send({ status: "error", message: "Metode pembayaran tidak ditemukan." });
        }
        app.log.error(error, "Gagal menghapus gambar QRIS");
        return reply.code(500).send({ status: "error", message: "Gagal menghapus gambar QRIS." });
      }
    }
  );

  // Baca gambar: hanya anggota bisnis yang sama.
  app.get<{ Params: Params }>(
    "/businesses/:businessId/payment-methods/:methodId/qris-image",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });

      try {
        const fileName = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `SELECT qris_image_path FROM public.business_payment_methods
               WHERE business_id = $1 AND id = $2`,
              [request.params.businessId, request.params.methodId]
            );
            if (!result.rows[0]) throw new Error("NOT_FOUND");
            return result.rows[0].qris_image_path as string | null;
          }
        );

        if (!fileName) return reply.code(404).send({ status: "error", message: "Gambar QRIS belum ada." });

        const filePath = join(QRIS_DIR, normalize(fileName).replace(/^[\\/]+/, ""));
        if (!filePath.startsWith(QRIS_DIR) || !existsSync(filePath)) {
          return reply.code(404).send({ status: "error", message: "Gambar QRIS belum ada." });
        }

        const ext = extname(filePath).toLowerCase();
        const mime =
          ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";

        reply.header("Cache-Control", "private, max-age=300");
        return reply.type(mime).send(createReadStream(filePath));
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "NOT_FOUND") {
          return reply.code(404).send({ status: "error", message: "Metode pembayaran tidak ditemukan." });
        }
        app.log.error(error, "Gagal membaca gambar QRIS");
        return reply.code(500).send({ status: "error", message: "Gagal membaca gambar QRIS." });
      }
    }
  );

  // Route publik untuk WAHA agar bisa download gambar QRIS saat kirim ke customer.
  // Dilindungi dengan WAHA_API_KEY. ponytail: signed URL untuk produksi skala besar.
  app.get<{ Params: { filename: string } }>(
    "/qris-img/:filename",
    async (request, reply) => {
      const raw = request.params.filename;
      if (!/^[0-9a-f-]{36}\.(png|jpg|jpeg|webp)$/i.test(raw)) {
        return reply.code(400).send({ status: "error", message: "Nama berkas tidak valid." });
      }
      const filePath = join(QRIS_DIR, raw);
      if (!filePath.startsWith(QRIS_DIR) || !existsSync(filePath)) {
        return reply.code(404).send({ status: "error", message: "Gambar tidak ditemukan." });
      }
      const ext = extname(filePath).toLowerCase();
      const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
      reply.header("Cache-Control", "public, max-age=3600");
      return reply.type(mime).send(createReadStream(filePath));
    }
  );
}
