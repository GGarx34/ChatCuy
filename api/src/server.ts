import Fastify from "fastify";
import {
  checkDatabaseConnection,
  closeDatabaseConnection
} from "./db.js";

const app = Fastify({
  logger: true,
  trustProxy: false
});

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

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}