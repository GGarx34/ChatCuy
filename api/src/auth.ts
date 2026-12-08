import type { FastifyInstance } from "fastify";
import argon2 from "argon2";
import {
  randomUUID,
  randomBytes,
  createHash
} from "node:crypto";

import {
  query,
  withUserTransaction
} from "./db.js";

import {
  sendVerificationEmail
} from "./email.js";

interface RegisterBody {
  email: string;
  password: string;
}

interface LoginBody {
  email: string;
  password: string;
}

interface ResendVerificationBody {
  email: string;
}

interface AppUser {
  id: string;
  email: string;
  status: "active" | "suspended";
  password_hash?: string;
  email_verified_at?: Date | null;
  is_platform_admin?: boolean;
}

const emailSchema = {
  type: "string",
  format: "email",
  maxLength: 254
} as const;

const passwordSchema = {
  type: "string",
  minLength: 12,
  maxLength: 128
} as const;

function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

function generateVerificationToken(userId: string) {
  const secret = randomBytes(32).toString("hex");
  const rawToken = `${userId}.${secret}`;

  return {
    rawToken,
    tokenHash: hashToken(rawToken)
  };
}

function parseVerificationToken(token: string): string | null {
  const match = token.match(
    /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([a-f0-9]{64})$/i
  );

  return match ? match[1] : null;
}

function genericResendResponse(reply: any) {
  return reply.send({
    status: "ok",
    message: "Jika akun membutuhkan verifikasi, email akan dikirim."
  });
}

export async function registerAuthRoutes(
  app: FastifyInstance
): Promise<void> {

  // REGISTER
  app.post<{ Body: RegisterBody }>(
    "/auth/register",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "1 hour"
        }
      },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["email", "password"],
          properties: {
            email: emailSchema,
            password: passwordSchema
          }
        }
      }
    },
    async (request, reply) => {
      const email = request.body.email.trim().toLowerCase();
      const password = request.body.password;

      const userId = randomUUID();
      const passwordHash = await argon2.hash(password);

      const { rawToken, tokenHash } =
        generateVerificationToken(userId);

      try {
        await query(
          `SELECT public.register_app_user_with_verification(
            $1, $2, $3, $4, $5
          )`,
          [
            userId,
            email,
            passwordHash,
            randomUUID(),
            tokenHash
          ]
        );

      } catch (error) {
        const dbError = error as { code?: string };

        if (dbError.code === "23505") {
          return reply.code(409).send({
            error: "Email sudah terdaftar"
          });
        }

        request.log.error(
          { err: error },
          "Registration database failed"
        );

        return reply.code(500).send({
          error: "Registrasi gagal. Silakan coba lagi."
        });
      }

      try {
        await sendVerificationEmail(email, rawToken);

        return reply.code(201).send({
          status: "ok",
          message: "Registrasi berhasil. Silakan periksa email untuk verifikasi."
        });

      } catch (error) {
        request.log.error(
          { err: error },
          "Verification email delivery failed"
        );

        return reply.code(503).send({
          status: "pending",
          message: "Akun berhasil dibuat, tetapi email verifikasi gagal dikirim. Silakan gunakan fitur kirim ulang verifikasi."
        });
      }
    }
  );

  // VERIFY EMAIL
  app.get<{ Querystring: { token: string } }>(
    "/auth/verify-email",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          required: ["token"],
          properties: {
            token: {
              type: "string",
              minLength: 101,
              maxLength: 101,
              pattern: "^[0-9a-f-]{36}\\.[a-f0-9]{64}$"
            }
          }
        }
      }
    },
    async (request, reply) => {
      const rawToken = request.query.token;
      const userId = parseVerificationToken(rawToken);

      if (!userId) {
        return reply.code(400).send({
          error: "Token tidak valid atau kedaluwarsa"
        });
      }

      const tokenHash = hashToken(rawToken);

      try {
        await withUserTransaction(
          userId,
          async (client) => {
            const tokenResult = await client.query(
              `SELECT id
               FROM public.email_verification_tokens
               WHERE token_hash = $1
                 AND used_at IS NULL
                 AND expires_at > NOW()
               FOR UPDATE`,
              [tokenHash]
            );

            if (tokenResult.rowCount !== 1) {
              throw new Error("INVALID_VERIFICATION_TOKEN");
            }

            const tokenUpdate = await client.query(
              `UPDATE public.email_verification_tokens
               SET used_at = NOW()
               WHERE token_hash = $1
                 AND used_at IS NULL
                 AND expires_at > NOW()`,
              [tokenHash]
            );

            if (tokenUpdate.rowCount !== 1) {
              throw new Error("INVALID_VERIFICATION_TOKEN");
            }

            const userUpdate = await client.query(
              `UPDATE public.app_users
               SET email_verified_at = NOW()
               WHERE id = $1
                 AND email_verified_at IS NULL
                 AND status = 'active'`,
              [userId]
            );

            if (userUpdate.rowCount !== 1) {
              throw new Error("ACCOUNT_NOT_AVAILABLE");
            }
          }
        );

        return reply.send({
          status: "ok",
          message: "Email berhasil diverifikasi. Silakan login."
        });

      } catch (error) {
        const message =
          error instanceof Error ? error.message : "";

        if (
          message === "INVALID_VERIFICATION_TOKEN" ||
          message === "ACCOUNT_NOT_AVAILABLE"
        ) {
          return reply.code(400).send({
            error: "Token tidak valid, sudah digunakan, atau kedaluwarsa"
          });
        }

        request.log.error(
          { err: error },
          "Email verification failed"
        );

        return reply.code(500).send({
          error: "Verifikasi email gagal. Silakan coba lagi."
        });
      }
    }
  );

  // RESEND VERIFICATION EMAIL
  app.post<{ Body: ResendVerificationBody }>(
    "/auth/resend-verification",
    {
      config: {
        rateLimit: {
          max: 3,
          timeWindow: "1 hour"
        }
      },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["email"],
          properties: {
            email: emailSchema
          }
        }
      }
    },
    async (request, reply) => {
      const email = request.body.email.trim().toLowerCase();

      try {
        const result = await query(
          `SELECT *
          FROM public.find_app_user_for_resend($1)`,
          [email]
        );

        const user = result.rows[0] as
          { id: string; email_verified_at: Date | null }
          | undefined;

        if (!user || user.email_verified_at) {
          return genericResendResponse(reply);
        }

        const { rawToken, tokenHash } =
          generateVerificationToken(user.id);

        const shouldSend = await withUserTransaction(
          user.id,
          async (client) => {
            const userCheck = await client.query(
              `SELECT email_verified_at, status
               FROM public.app_users
               WHERE id = $1
               FOR UPDATE`,
              [user.id]
            );

            const currentUser = userCheck.rows[0] as
              { email_verified_at: Date | null; status: string }
              | undefined;

            if (
              !currentUser ||
              currentUser.email_verified_at ||
              currentUser.status !== "active"
            ) {
              return false;
            }

            await client.query(
              `UPDATE public.email_verification_tokens
               SET used_at = NOW()
               WHERE user_id = $1
                 AND used_at IS NULL`,
              [user.id]
            );

            await client.query(
              `INSERT INTO public.email_verification_tokens
                 (id, user_id, token_hash, expires_at)
               VALUES ($1, $2, $3, NOW() + INTERVAL '30 minutes')`,
              [randomUUID(), user.id, tokenHash]
            );
            return true;
          }
        );

        if (!shouldSend) {
          return genericResendResponse(reply);
        }

        await sendVerificationEmail(email, rawToken);

        return genericResendResponse(reply);

      } catch (error) {
        request.log.error(
          { err: error },
          "Resend verification failed"
        );

        return reply.code(500).send({
          error: "Gagal memproses permintaan verifikasi"
        });
      }
    }
  );

  // LOGIN
  app.post<{ Body: LoginBody }>(
    "/auth/login",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "15 minutes"
        }
      },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["email", "password"],
          properties: {
            email: emailSchema,
            password: {
              type: "string",
              minLength: 1,
              maxLength: 128
            }
          }
        }
      }
    },
    async (request, reply) => {
      const email = request.body.email.trim().toLowerCase();

      try {
        const result = await query(
          `SELECT *
          FROM public.find_app_user_for_login($1)`,
          [email]
        );

        const user = result.rows[0] as
          AppUser | undefined;

        if (
          !user ||
          user.status !== "active" ||
          !user.password_hash
        ) {
          return reply.code(401).send({
            error: "Email atau password salah"
          });
        }

        const passwordMatches = await argon2.verify(
          user.password_hash,
          request.body.password
        );

        if (!passwordMatches) {
          return reply.code(401).send({
            error: "Email atau password salah"
          });
        }

        if (!user.email_verified_at) {
          return reply.code(403).send({
            error: "Email belum diverifikasi. Silakan periksa email kamu."
          });
        }

        const token = app.jwt.sign({
          sub: user.id,
          is_platform_admin: user.is_platform_admin === true
        });

        return reply.send({
          status: "ok",
          token,
          expiresIn: 3600,
          user: {
            id: user.id,
            email: user.email
          }
        });

      } catch (error) {
        request.log.error(
          { err: error },
          "Login failed"
        );

        return reply.code(500).send({
          error: "Login gagal"
        });
      }
    }
  );

  // CURRENT USER
  app.get(
    "/auth/me",
    {
      onRequest: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch {
            return reply.code(401).send({
              error: "Token tidak valid atau sudah kedaluwarsa"
            });
          }
        }
      ]
    },
    async (request, reply) => {
      const payload = request.user as { sub?: string };

      if (!payload.sub) {
        return reply.code(401).send({
          error: "Token tidak valid"
        });
      }

      try {
        const user = await withUserTransaction(
          payload.sub,
          async (client) => {
            const result = await client.query(
              `SELECT id, email, status, email_verified_at, is_platform_admin
              FROM public.app_users
              WHERE id = $1
              LIMIT 1`,
              [payload.sub]
            );

            return result.rows[0] as AppUser | undefined;
          }
        );

        if (
          !user ||
          user.status !== "active" ||
          !user.email_verified_at
        ) {
          return reply.code(401).send({
            error: "Akun tidak aktif atau email belum diverifikasi"
          });
        }

        return reply.send({
          status: "ok",
          user: {
            id: user.id,
            email: user.email,
            is_platform_admin: user.is_platform_admin === true
          }
        });

      } catch (error) {
        request.log.error(
          { err: error },
          "Identity lookup failed"
        );

        return reply.code(500).send({
          error: "Gagal memeriksa identitas"
        });
      }
    }
  );
}