import "fastify";

declare module "fastify" {
  interface FastifyContextConfig {
    /** Route tidak terkena guard langganan (billing, notifikasi, pemulihan). */
    subscriptionExempt?: boolean;
  }
}
