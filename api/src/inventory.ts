import type { FastifyInstance } from "fastify";
import { withTenantTransaction } from "./db.js";
import { emitStockAlert } from "./n8n.js";

// =====================================================
// TYPES
// =====================================================

type BusinessParams = {
  businessId: string;
};

type ProductParams = BusinessParams & {
  productId: string;
};

type StockBody = {
  quantity_change: number;
  reason: string;
};

// =====================================================
// AUTHENTICATION
// =====================================================

async function authenticate(request: any, reply: any) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.code(401).send({
      status: "error",
      message: "Unauthorized"
    });
  }
}

function getUserId(request: any): string | null {
  return request.user?.sub ?? null;
}

// =====================================================
// ERROR HANDLER
// =====================================================

function handleError(
  app: FastifyInstance,
  reply: any,
  error: unknown,
  message: string
) {
  const dbError = error as { code?: string };

  if (dbError.code === "42501") {
    return reply.code(403).send({
      status: "error",
      message: "Tidak memiliki akses ke bisnis ini"
    });
  }

  app.log.error(error, message);

  return reply.code(500).send({
    status: "error",
    message
  });
}

// =====================================================
// INVENTORY ROUTES
// =====================================================

export async function registerInventoryRoutes(
  app: FastifyInstance
) {

  // ===================================================
  // ADJUST STOCK
  // POST /businesses/:businessId/products/:productId/stock
  // ===================================================

  app.post<{
    Params: ProductParams;
    Body: StockBody;
  }>(
    "/businesses/:businessId/products/:productId/stock",
    {
      preHandler: authenticate,

      schema: {
        params: {
          type: "object",
          required: ["businessId", "productId"],
          properties: {
            businessId: {
              type: "string",
              format: "uuid"
            },
            productId: {
              type: "string",
              format: "uuid"
            }
          }
        },

        body: {
          type: "object",
          additionalProperties: false,
          required: ["quantity_change", "reason"],
          properties: {
            quantity_change: {
              type: "integer",
              minimum: -2147483647,
              maximum: 2147483647,
              not: {
                const: 0
              }
            },
            reason: {
              type: "string",
              minLength: 2,
              maxLength: 500
            }
          }
        }
      }
    },

    async (request, reply) => {
      const userId = getUserId(request);

      if (!userId) {
        return reply.code(401).send({
          status: "error",
          message: "Invalid user token"
        });
      }

      const { businessId, productId } = request.params;
      const { quantity_change, reason } = request.body;

      try {
        const result = await withTenantTransaction(
          { userId, businessId },

          async (client) => {

            // Lock baris produk untuk mencegah
            // perubahan stok bersamaan yang bentrok.

            const productResult = await client.query(
              `SELECT id, stock
               FROM public.products
               WHERE business_id = $1
                 AND id = $2
                 AND is_active = true
               FOR UPDATE`,
              [businessId, productId]
            );

            const product = productResult.rows[0];

            if (!product) {
              return {
                error: "NOT_FOUND"
              };
            }

            const previousStock = product.stock;
            const newStock =
              previousStock + quantity_change;

            if (newStock < 0) {
              return {
                error: "INSUFFICIENT_STOCK",
                current_stock: previousStock
              };
            }

            // Update stok produk.

            const updateResult = await client.query(
              `UPDATE public.products
               SET stock = $1,
                   updated_at = NOW()
               WHERE business_id = $2
                 AND id = $3
               RETURNING id, sku, name, stock`,
              [
                newStock,
                businessId,
                productId
              ]
            );

            // Catat riwayat perubahan stok.

            await client.query(
              `INSERT INTO public.inventory_movements (
                business_id,
                product_id,
                quantity_change,
                previous_stock,
                new_stock,
                reason,
                created_by
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [
                businessId,
                productId,
                quantity_change,
                previousStock,
                newStock,
                reason.trim(),
                userId
              ]
            );

            return {
              product: updateResult.rows[0],
              previous_stock: previousStock,
              new_stock: newStock,
              quantity_change
            };
          }
        );

        if (result.error === "NOT_FOUND") {
          return reply.code(404).send({
            status: "error",
            message: "Produk tidak ditemukan atau tidak aktif"
          });
        }

        if (result.error === "INSUFFICIENT_STOCK") {
          return reply.code(409).send({
            status: "error",
            message: "Stok tidak mencukupi",
            current_stock: result.current_stock
          });
        }

        return reply.send({
          status: "ok",
          message: "Stok berhasil diperbarui",
          ...result
        });

        // best-effort stock alert ke n8n
        const LOW_STOCK_THRESHOLD = 5;
        if (result.product && !result.error && userId) {
          const newSt = result.new_stock as number;
          const uid = userId as string;
          const isZero = newSt === 0;
          const isLow = newSt <= LOW_STOCK_THRESHOLD;
          if (isZero || isLow) {
            const ev: "stock.empty" | "stock.low" = isZero ? "stock.empty" : "stock.low";
            void withTenantTransaction({ userId: uid, businessId }, async client => {
              const r = await client.query(
                `SELECT b.name AS biz_name, wa.session_name AS session, wa.phone_number AS wa_phone
                 FROM public.businesses b
                 LEFT JOIN public.whatsapp_accounts wa ON wa.business_id = b.id AND wa.status = 'connected'
                 WHERE b.id = $1 LIMIT 1`,
                [businessId]
              );
              const row = r.rows[0];
              if (!row?.session || !row?.wa_phone) return;
              await emitStockAlert({
                event: ev,
                business_name: row.biz_name,
                product_name: result.product.name,
                product_sku: result.product.sku,
                current_stock: newSt,
                low_stock_threshold: LOW_STOCK_THRESHOLD,
                session: row.session,
                owner_chatId: `${(row.wa_phone as string).replace(/^\+/, "")}@c.us`
              });
            });
          }
        }

      } catch (error) {
        return handleError(
          app,
          reply,
          error,
          "Gagal memperbarui stok"
        );
      }
    }
  );


  // ===================================================
  // PRODUCT STOCK HISTORY
  // GET /businesses/:businessId/products/:productId/stock/history
  // ===================================================

  app.get<{
    Params: ProductParams;
  }>(
    "/businesses/:businessId/products/:productId/stock/history",
    {
      preHandler: authenticate,

      schema: {
        params: {
          type: "object",
          required: ["businessId", "productId"],
          properties: {
            businessId: {
              type: "string",
              format: "uuid"
            },
            productId: {
              type: "string",
              format: "uuid"
            }
          }
        }
      }
    },

    async (request, reply) => {
      const userId = getUserId(request);

      if (!userId) {
        return reply.code(401).send({
          status: "error",
          message: "Invalid user token"
        });
      }

      const { businessId, productId } = request.params;

      try {
        const movements = await withTenantTransaction(
          { userId, businessId },

          async (client) => {
            const result = await client.query(
              `SELECT
                 id,
                 product_id,
                 quantity_change,
                 previous_stock,
                 new_stock,
                 reason,
                 created_by,
                 created_at
               FROM public.inventory_movements
               WHERE business_id = $1
                 AND product_id = $2
               ORDER BY created_at DESC
               LIMIT 100`,
              [businessId, productId]
            );

            return result.rows;
          }
        );

        return reply.send({
          status: "ok",
          total: movements.length,
          movements
        });

      } catch (error) {
        return handleError(
          app,
          reply,
          error,
          "Gagal mengambil riwayat stok"
        );
      }
    }
  );


  // ===================================================
  // BUSINESS STOCK MOVEMENTS
  // GET /businesses/:businessId/stock/movements
  // ===================================================

  app.get<{
    Params: BusinessParams;
  }>(
    "/businesses/:businessId/stock/movements",
    {
      preHandler: authenticate,

      schema: {
        params: {
          type: "object",
          required: ["businessId"],
          properties: {
            businessId: {
              type: "string",
              format: "uuid"
            }
          }
        }
      }
    },

    async (request, reply) => {
      const userId = getUserId(request);

      if (!userId) {
        return reply.code(401).send({
          status: "error",
          message: "Invalid user token"
        });
      }

      const { businessId } = request.params;

      try {
        const movements = await withTenantTransaction(
          { userId, businessId },

          async (client) => {
            const result = await client.query(
              `SELECT
                 m.id,
                 m.product_id,
                 p.sku,
                 p.name AS product_name,
                 m.quantity_change,
                 m.previous_stock,
                 m.new_stock,
                 m.reason,
                 m.created_by,
                 m.created_at
               FROM public.inventory_movements m
               JOIN public.products p
                 ON p.id = m.product_id
                AND p.business_id = m.business_id
               WHERE m.business_id = $1
               ORDER BY m.created_at DESC
               LIMIT 100`,
              [businessId]
            );

            return result.rows;
          }
        );

        return reply.send({
          status: "ok",
          total: movements.length,
          movements
        });

      } catch (error) {
        return handleError(
          app,
          reply,
          error,
          "Gagal mengambil riwayat stok bisnis"
        );
      }
    }
  );

}