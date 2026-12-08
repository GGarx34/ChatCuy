import type { FastifyInstance } from "fastify";
import { withTenantTransaction } from "./db.js";

type BusinessParams = { businessId: string };
type MemberParams = BusinessParams & { userId: string };

function authenticate(request: any, reply: any) {
  return request.jwtVerify().catch(() =>
    reply.code(401).send({ status: "error", message: "Token tidak valid atau sudah kedaluwarsa" })
  );
}

function userIdOf(request: any): string | null {
  return request.user?.sub ?? null;
}

function sendMemberError(app: FastifyInstance, reply: any, error: unknown, fallback: string) {
  const dbError = error as { code?: string; message?: string };
  if (dbError.message === "FORBIDDEN_ROLE") {
    return reply.code(403).send({ status: "error", message: "Hanya owner bisnis yang dapat mengelola staf" });
  }
  if (dbError.message === "NOT_A_MEMBER") {
    return reply.code(403).send({ status: "error", message: "Anda bukan anggota bisnis ini" });
  }
  if (dbError.message === "INVALID_ROLE") {
    return reply.code(400).send({ status: "error", message: "Peran harus admin atau staff" });
  }
  if (dbError.message === "USER_NOT_FOUND") {
    return reply.code(404).send({
      status: "error",
      message: "Pengguna dengan email itu belum terdaftar di ChatCuy. Minta dia mendaftar lebih dulu."
    });
  }
  if (dbError.message === "MEMBER_NOT_FOUND") {
    return reply.code(404).send({ status: "error", message: "Anggota tidak ditemukan" });
  }
  if (dbError.message === "CANNOT_CHANGE_OWNER") {
    return reply.code(400).send({ status: "error", message: "Peran owner tidak dapat diubah" });
  }
  if (dbError.message === "CANNOT_REMOVE_OWNER") {
    return reply.code(400).send({ status: "error", message: "Owner tidak dapat dihapus" });
  }
  if (dbError.code === "23514" && dbError.message?.includes("STAFF_LIMIT")) {
    return reply.code(409).send({
      status: "error",
      code: "STAFF_LIMIT_REACHED",
      message: "Jumlah staf sudah mencapai batas paket. Naikkan paket untuk menambah staf."
    });
  }
  if (dbError.code === "23505") {
    return reply.code(409).send({ status: "error", message: "Pengguna itu sudah menjadi anggota bisnis ini" });
  }
  app.log.error({ err: error }, fallback);
  return reply.code(500).send({ status: "error", message: fallback });
}

export async function registerMemberRoutes(app: FastifyInstance): Promise<void> {
  // Daftar anggota bisnis. Owner dan admin boleh melihat.
  app.get<{ Params: BusinessParams }>(
    "/businesses/:businessId/members",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const members = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `SELECT user_id, email, full_name, role, joined_at
               FROM public.list_business_members($1)`,
              [request.params.businessId]
            );
            return result.rows;
          }
        );
        return reply.send({ status: "ok", total: members.length, members });
      } catch (error) {
        return sendMemberError(app, reply, error, "Gagal mengambil daftar anggota");
      }
    }
  );

  // Tambah staf/admin berdasarkan email akun yang sudah terdaftar.
  app.post<{ Params: BusinessParams; Body: { email: string; role: "admin" | "staff" } }>(
    "/businesses/:businessId/members",
    {
      preHandler: authenticate,
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["email", "role"],
          properties: {
            email: { type: "string", minLength: 3, maxLength: 254 },
            role: { type: "string", enum: ["admin", "staff"] }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const member = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `SELECT user_id, role FROM public.add_business_member($1, $2, $3)`,
              [request.params.businessId, request.body.email, request.body.role]
            );
            return result.rows[0];
          }
        );
        return reply.code(201).send({ status: "ok", member });
      } catch (error) {
        return sendMemberError(app, reply, error, "Gagal menambahkan anggota");
      }
    }
  );

  // Ubah peran anggota.
  app.patch<{ Params: MemberParams; Body: { role: "admin" | "staff" } }>(
    "/businesses/:businessId/members/:userId",
    {
      preHandler: authenticate,
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["role"],
          properties: { role: { type: "string", enum: ["admin", "staff"] } }
        }
      }
    },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const member = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `SELECT user_id, role FROM public.update_business_member_role($1, $2, $3)`,
              [request.params.businessId, request.params.userId, request.body.role]
            );
            return result.rows[0];
          }
        );
        return reply.send({ status: "ok", member });
      } catch (error) {
        return sendMemberError(app, reply, error, "Gagal mengubah peran anggota");
      }
    }
  );

  // Keluarkan anggota.
  app.delete<{ Params: MemberParams }>(
    "/businesses/:businessId/members/:userId",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = userIdOf(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Token user tidak valid" });
      try {
        const removed = await withTenantTransaction(
          { userId, businessId: request.params.businessId },
          async client => {
            const result = await client.query(
              `SELECT public.remove_business_member($1, $2) AS removed`,
              [request.params.businessId, request.params.userId]
            );
            return result.rows[0]?.removed === true;
          }
        );
        if (!removed) return reply.code(404).send({ status: "error", message: "Anggota tidak ditemukan" });
        return reply.send({ status: "ok", removed: true });
      } catch (error) {
        return sendMemberError(app, reply, error, "Gagal mengeluarkan anggota");
      }
    }
  );
}
