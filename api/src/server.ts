import Fastify from "fastify";
import cors from "@fastify/cors";
import {
  checkDatabaseConnection,
  closeDatabaseConnection
} from "./db.js";
import jwt from "@fastify/jwt";
import { registerAuthRoutes } from "./auth.js";
import { registerBusinessRoutes } from "./businesses.js";
import { registerProductRoutes } from "./products.js";
import { registerInventoryRoutes } from "./inventory.js";
import { registerOrderRoutes } from "./orders.js";
import { registerQrisImageRoutes } from "./qris-images.js";
import { registerMemberRoutes } from "./members.js";
import { registerChatRoutes } from "./chat.js";
import { registerWahaWebhookRoutes } from "./waha-webhook.js";
import { registerPlatformRoutes } from "./platform.js";
import { registerPlatformSuiteRoutes } from "./platform-suite.js";
import { registerBillingRoutes } from "./billing.js";
import { registerPaymentRoutes } from "./payments.js";
import { registerGoogleAuthRoutes } from "./google-auth.js";
import { registerSubscriptionGuard } from "./subscription.js";
import { startSubscriptionScheduler } from "./scheduler.js";
import rateLimit from "@fastify/rate-limit";

const app = Fastify({
  logger: true,
  trustProxy: false
});

// CORS: hanya izinkan domain Softr ChatCuy
const allowedOrigins = new Set(
  (
    process.env.CORS_ORIGINS ??
    "https://chatcuy.softr.app,https://chatcuy.preview.softr.app"
  )
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean)
);

await app.register(cors, {
  origin: (origin, callback) => {
    // Permintaan server-to-server dan health check tanpa Origin
    if (!origin) {
      return callback(null, true);
    }

    callback(null, allowedOrigins.has(origin));
  },
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Authorization", "Content-Type"],
  maxAge: 600
});

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET wajib tersedia dan minimal 32 karakter"
  );
}

await app.register(jwt, {
  secret: jwtSecret,
  sign: {
    expiresIn: "1h"
  }
});

await app.register(rateLimit, {
  global: true,
  max: 120,
  timeWindow: "1 minute",
  allowList: ["127.0.0.1", "::1"],
  errorResponseBuilder: (_request, context) => ({
    status: "error",
    statusCode: 429,
    message: `Terlalu banyak permintaan. Silakan coba lagi dalam ${Math.ceil(context.ttl / 1000)} detik.`
  })
});

// Security headers pelindung API
app.addHook("onSend", async (_request, reply) => {
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("X-Frame-Options", "DENY");
  reply.header("X-XSS-Protection", "1; mode=block");
  reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
});

await registerSubscriptionGuard(app);
await registerAuthRoutes(app);
await registerGoogleAuthRoutes(app);
await registerBusinessRoutes(app);
await registerProductRoutes(app);
await registerInventoryRoutes(app);
await registerOrderRoutes(app);
await registerQrisImageRoutes(app);
await registerMemberRoutes(app);
await registerChatRoutes(app);
await registerWahaWebhookRoutes(app);
await registerPlatformRoutes(app);
await registerPlatformSuiteRoutes(app);
await registerBillingRoutes(app);
await registerPaymentRoutes(app);
await startSubscriptionScheduler(app);

app.get("/health", async (_request, reply) => {
  return reply.send({
    status: "ok",
    service: "chatcuy-api",
    timestamp: new Date().toISOString()
  });
});

app.get("/health/db", async (_request, reply) => {
  try {
    await checkDatabaseConnection();

    return reply.send({
      status: "ok",
      database: "connected"
    });
  } catch (error) {
    app.log.error(error, "Database health check failed");

    return reply.code(503).send({
      status: "error",
      database: "unavailable"
    });
  }
});

app.addHook("onClose", async () => {
  await closeDatabaseConnection();
});

// LISTEN_HOST untuk di dalam kontainer (0.0.0.0); API_BIND_HOST hanya dipakai
// pemetaan port docker-compose di host. Di luar docker default ke 127.0.0.1.
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}