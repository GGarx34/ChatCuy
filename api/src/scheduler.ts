import type { FastifyInstance } from "fastify";
import { runLifecycle } from "./subscription.js";

const LIFECYCLE_INTERVAL_MS = Number(process.env.SUBSCRIPTION_CHECK_INTERVAL_MS ?? 600_000);

/**
 * Menjalankan transisi lifecycle langganan secara berkala.
 * Idempotent: aman dijalankan ulang kapan saja.
 */
export function startSubscriptionScheduler(app: FastifyInstance): void {
  const tick = async () => {
    try {
      const result = await runLifecycle();
      app.log.info(
        {
          moved_to_grace: result.moved_to_grace,
          moved_to_suspended: result.moved_to_suspended,
          moved_to_deletion: result.moved_to_deletion
        },
        "Subscription lifecycle processed"
      );
    } catch (error) {
      app.log.error({ err: error }, "Subscription lifecycle failed");
    }
  };

  const timer = setInterval(tick, LIFECYCLE_INTERVAL_MS);
  timer.unref();

  void tick();
}
