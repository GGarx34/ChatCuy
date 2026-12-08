import type { FastifyInstance } from "fastify";
import { withTenantTransaction } from "./db.js";

// =====================================================
// TYPES
// =====================================================

type BusinessParams = { businessId: string };
type ProductParams = BusinessParams & { productId: string };
type VariantParams = ProductParams & { variantId: string };

type ProductBody = {
  sku: string;
  name: string;
  description?: string | null;
  price: number | string;
  stock?: number;
  image_url?: string | null;
};

type UpdateProductBody = {
  sku?: string;
  name?: string;
  description?: string | null;
  price?: number | string;
  image_url?: string | null;
  is_active?: boolean;
};

type VariantBody = {
  label: string;
  price: number | string;
  stock?: number;
  sort_order?: number;
};

// =====================================================
// AUTHENTICATION HELPER
// =====================================================

async function authenticate(request: any, reply: any) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.code(401).send({ status: "error", message: "Unauthorized" });
  }
}

function getUserId(request: any): string | null {
  return request.user?.sub ?? null;
}

// =====================================================
// PRODUCT ROUTES
// =====================================================

export async function registerProductRoutes(app: FastifyInstance) {

  // ===================================================
  // CREATE PRODUCT
  // POST /businesses/:businessId/products
  // ===================================================

  app.post<{ Params: BusinessParams; Body: ProductBody }>(
    "/businesses/:businessId/products",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object", required: ["businessId"],
          properties: { businessId: { type: "string", format: "uuid" } }
        },
        body: {
          type: "object", additionalProperties: false, required: ["sku", "name", "price"],
          properties: {
            sku: { type: "string", minLength: 1, maxLength: 100 },
            name: { type: "string", minLength: 1, maxLength: 200 },
            description: { type: ["string", "null"] },
            price: { anyOf: [{ type: "number", minimum: 0 }, { type: "string", pattern: "^\\d+(\\.\\d{1,2})?$" }] },
            stock: { type: "integer", minimum: 0 },
            image_url: { type: ["string", "null"] }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = getUserId(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId } = request.params;
      const body = request.body;
      const sku = body.sku.trim();
      const name = body.name.trim();
      if (!sku || !name) return reply.code(400).send({ status: "error", message: "SKU dan nama produk wajib diisi" });

      try {
        const product = await withTenantTransaction({ userId, businessId }, async (client) => {
          const result = await client.query(
            `INSERT INTO public.products (business_id, sku, name, description, price, stock, image_url)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id, business_id, sku, name, description, price, stock, image_url, is_active, created_at, updated_at`,
            [businessId, sku, name, body.description ?? null, String(body.price), body.stock ?? 0, body.image_url ?? null]
          );
          const product = result.rows[0];
          const initialStock = body.stock ?? 0;
          if (initialStock > 0) {
            await client.query(
              `INSERT INTO public.inventory_movements (business_id, product_id, quantity_change, previous_stock, new_stock, reason, created_by)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [businessId, product.id, initialStock, 0, initialStock, "Stok awal saat produk dibuat", userId]
            );
          }
          return product;
        });
        return reply.code(201).send({ status: "ok", product });
      } catch (error) {
        const dbError = error as { code?: string; message?: string };
        if (dbError.code === "42501") return reply.code(403).send({ status: "error", message: "Tidak memiliki akses ke bisnis ini" });
        if (dbError.code === "23505") return reply.code(409).send({ status: "error", message: "SKU sudah digunakan pada bisnis ini" });
        if (dbError.code === "23514" && dbError.message?.includes("PRODUCT_LIMIT")) {
          return reply.code(409).send({ status: "error", code: "PRODUCT_LIMIT_REACHED", message: "Jumlah produk sudah mencapai batas paket. Nonaktifkan produk lama atau naikkan paket." });
        }
        app.log.error(error, "Create product failed");
        return reply.code(500).send({ status: "error", message: "Gagal menambahkan produk" });
      }
    }
  );

  // ===================================================
  // GET PRODUCTS
  // GET /businesses/:businessId/products
  // ===================================================

  app.get<{ Params: BusinessParams }>(
    "/businesses/:businessId/products",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object", required: ["businessId"],
          properties: { businessId: { type: "string", format: "uuid" } }
        }
      }
    },
    async (request, reply) => {
      const userId = getUserId(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Invalid user token" });
      const { businessId } = request.params;

      try {
        const products = await withTenantTransaction({ userId, businessId }, async (client) => {
          const result = await client.query(
            `SELECT id, business_id, sku, name, description, price, stock, image_url, is_active, created_at, updated_at
             FROM public.products WHERE business_id = $1 ORDER BY created_at DESC`,
            [businessId]
          );
          return result.rows;
        });

        const items = products.map((p: any) => ({
          ...p,
          price: p.price === null || p.price === undefined ? null : Number(p.price)
        }));

        return reply.send({ status: "ok", total: items.length, products: items });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send({ status: "error", message: "Tidak memiliki akses ke bisnis ini" });
        app.log.error(error, "Get products failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengambil daftar produk" });
      }
    }
  );

  // ===================================================
  // UPDATE PRODUCT
  // PATCH /businesses/:businessId/products/:productId
  // ===================================================

  app.patch<{ Params: ProductParams; Body: UpdateProductBody }>(
    "/businesses/:businessId/products/:productId",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object", required: ["businessId", "productId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            productId: { type: "string", format: "uuid" }
          }
        },
        body: {
          type: "object", additionalProperties: false, minProperties: 1,
          properties: {
            sku: { type: "string", minLength: 1, maxLength: 100 },
            name: { type: "string", minLength: 1, maxLength: 200 },
            description: { type: ["string", "null"] },
            price: { anyOf: [{ type: "number", minimum: 0 }, { type: "string", pattern: "^\\d+(\\.\\d{1,2})?$" }] },
            image_url: { type: ["string", "null"] },
            is_active: { type: "boolean" }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = getUserId(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Invalid user token" });

      const { businessId, productId } = request.params;
      const body = request.body;
      const fields: Record<string, unknown> = {
        sku: body.sku?.trim(),
        name: body.name?.trim(),
        description: body.description,
        price: body.price === undefined ? undefined : String(body.price),
        image_url: body.image_url,
        is_active: body.is_active
      };

      if (fields.sku === "" || fields.name === "") {
        return reply.code(400).send({ status: "error", message: "SKU dan nama produk tidak boleh kosong" });
      }

      const updates: string[] = [];
      const values: unknown[] = [businessId, productId];
      for (const [column, value] of Object.entries(fields)) {
        if (value !== undefined) {
          values.push(value);
          updates.push(`${column} = $${values.length}`);
        }
      }
      updates.push("updated_at = NOW()");

      try {
        const product = await withTenantTransaction({ userId, businessId }, async (client) => {
          const result = await client.query(
            `UPDATE public.products SET ${updates.join(", ")}
             WHERE business_id = $1 AND id = $2
             RETURNING id, business_id, sku, name, description, price, stock, image_url, is_active, created_at, updated_at`,
            values
          );
          return result.rows[0] ?? null;
        });

        if (!product) return reply.code(404).send({ status: "error", message: "Produk tidak ditemukan" });
        return reply.send({ status: "ok", product });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send({ status: "error", message: "Tidak memiliki akses ke bisnis ini" });
        if (dbError.code === "23505") return reply.code(409).send({ status: "error", message: "SKU sudah digunakan pada bisnis ini" });
        app.log.error(error, "Update product failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengubah produk" });
      }
    }
  );

  // ===================================================
  // DELETE PRODUCT (SOFT DELETE)
  // DELETE /businesses/:businessId/products/:productId
  // ===================================================

  app.delete<{ Params: ProductParams }>(
    "/businesses/:businessId/products/:productId",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object", required: ["businessId", "productId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            productId: { type: "string", format: "uuid" }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = getUserId(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Invalid user token" });
      const { businessId, productId } = request.params;

      try {
        const product = await withTenantTransaction({ userId, businessId }, async (client) => {
          const result = await client.query(
            `UPDATE public.products SET is_active = false, updated_at = NOW()
             WHERE business_id = $1 AND id = $2 RETURNING id, sku, name, is_active`,
            [businessId, productId]
          );
          return result.rows[0] ?? null;
        });

        if (!product) return reply.code(404).send({ status: "error", message: "Produk tidak ditemukan" });
        return reply.send({ status: "ok", message: "Produk berhasil dinonaktifkan", product });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send({ status: "error", message: "Tidak memiliki akses ke bisnis ini" });
        app.log.error(error, "Deactivate product failed");
        return reply.code(500).send({ status: "error", message: "Gagal menonaktifkan produk" });
      }
    }
  );

  // ===================================================
  // GET VARIANTS
  // GET /businesses/:businessId/products/:productId/variants
  // ===================================================

  app.get<{ Params: ProductParams }>(
    "/businesses/:businessId/products/:productId/variants",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object", required: ["businessId", "productId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            productId: { type: "string", format: "uuid" }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = getUserId(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Invalid user token" });
      const { businessId, productId } = request.params;

      try {
        const variants = await withTenantTransaction({ userId, businessId }, async (client) => {
          const result = await client.query(
            `SELECT id, product_id, label, price, stock, is_active, sort_order, created_at, updated_at
             FROM public.product_variants
             WHERE business_id = $1 AND product_id = $2
             ORDER BY sort_order ASC, created_at ASC`,
            [businessId, productId]
          );
          return result.rows;
        });
        const items = variants.map((v: any) => ({ ...v, price: Number(v.price) }));
        return reply.send({ status: "ok", variants: items });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send({ status: "error", message: "Tidak memiliki akses ke bisnis ini" });
        app.log.error(error, "Get variants failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengambil varian" });
      }
    }
  );

  // ===================================================
  // CREATE VARIANT
  // POST /businesses/:businessId/products/:productId/variants
  // ===================================================

  app.post<{ Params: ProductParams; Body: VariantBody }>(
    "/businesses/:businessId/products/:productId/variants",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object", required: ["businessId", "productId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            productId: { type: "string", format: "uuid" }
          }
        },
        body: {
          type: "object", additionalProperties: false, required: ["label", "price"],
          properties: {
            label: { type: "string", minLength: 1, maxLength: 100 },
            price: { anyOf: [{ type: "number", minimum: 0 }, { type: "string", pattern: "^\\d+(\\.\\d{1,2})?$" }] },
            stock: { type: "integer", minimum: 0 },
            sort_order: { type: "integer" }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = getUserId(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Invalid user token" });
      const { businessId, productId } = request.params;
      const body = request.body;

      try {
        const variant = await withTenantTransaction({ userId, businessId }, async (client) => {
          const result = await client.query(
            `INSERT INTO public.product_variants (product_id, business_id, label, price, stock, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, product_id, label, price, stock, is_active, sort_order, created_at, updated_at`,
            [productId, businessId, body.label.trim(), String(body.price), body.stock ?? 0, body.sort_order ?? 0]
          );
          return result.rows[0];
        });
        return reply.code(201).send({ status: "ok", variant: { ...variant, price: Number(variant.price) } });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send({ status: "error", message: "Tidak memiliki akses ke bisnis ini" });
        if (dbError.code === "23505") return reply.code(409).send({ status: "error", message: "Label varian sudah ada untuk produk ini" });
        app.log.error(error, "Create variant failed");
        return reply.code(500).send({ status: "error", message: "Gagal menambah varian" });
      }
    }
  );

  // ===================================================
  // UPDATE VARIANT
  // PATCH /businesses/:businessId/products/:productId/variants/:variantId
  // ===================================================

  app.patch<{ Params: VariantParams; Body: Partial<VariantBody & { is_active: boolean }> }>(
    "/businesses/:businessId/products/:productId/variants/:variantId",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object", required: ["businessId", "productId", "variantId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            productId: { type: "string", format: "uuid" },
            variantId: { type: "string", format: "uuid" }
          }
        },
        body: {
          type: "object", additionalProperties: false, minProperties: 1,
          properties: {
            label: { type: "string", minLength: 1, maxLength: 100 },
            price: { anyOf: [{ type: "number", minimum: 0 }, { type: "string", pattern: "^\\d+(\\.\\d{1,2})?$" }] },
            stock: { type: "integer", minimum: 0 },
            sort_order: { type: "integer" },
            is_active: { type: "boolean" }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = getUserId(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Invalid user token" });
      const { businessId, productId, variantId } = request.params;
      const body = request.body;

      const fields: Record<string, unknown> = {
        label: body.label?.trim(),
        price: body.price === undefined ? undefined : String(body.price),
        stock: body.stock,
        sort_order: body.sort_order,
        is_active: body.is_active
      };

      const updates: string[] = [];
      const values: unknown[] = [businessId, productId, variantId];
      for (const [col, val] of Object.entries(fields)) {
        if (val !== undefined) {
          values.push(val);
          updates.push(`${col} = $${values.length}`);
        }
      }
      updates.push("updated_at = NOW()");

      try {
        const variant = await withTenantTransaction({ userId, businessId }, async (client) => {
          const result = await client.query(
            `UPDATE public.product_variants SET ${updates.join(", ")}
             WHERE business_id = $1 AND product_id = $2 AND id = $3
             RETURNING id, product_id, label, price, stock, is_active, sort_order, updated_at`,
            values
          );
          return result.rows[0] ?? null;
        });
        if (!variant) return reply.code(404).send({ status: "error", message: "Varian tidak ditemukan" });
        return reply.send({ status: "ok", variant: { ...variant, price: Number(variant.price) } });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send({ status: "error", message: "Tidak memiliki akses ke bisnis ini" });
        if (dbError.code === "23505") return reply.code(409).send({ status: "error", message: "Label varian sudah digunakan" });
        app.log.error(error, "Update variant failed");
        return reply.code(500).send({ status: "error", message: "Gagal mengubah varian" });
      }
    }
  );

  // ===================================================
  // DELETE VARIANT
  // DELETE /businesses/:businessId/products/:productId/variants/:variantId
  // ===================================================

  app.delete<{ Params: VariantParams }>(
    "/businesses/:businessId/products/:productId/variants/:variantId",
    {
      preHandler: authenticate,
      schema: {
        params: {
          type: "object", required: ["businessId", "productId", "variantId"],
          properties: {
            businessId: { type: "string", format: "uuid" },
            productId: { type: "string", format: "uuid" },
            variantId: { type: "string", format: "uuid" }
          }
        }
      }
    },
    async (request, reply) => {
      const userId = getUserId(request);
      if (!userId) return reply.code(401).send({ status: "error", message: "Invalid user token" });
      const { businessId, productId, variantId } = request.params;

      try {
        await withTenantTransaction({ userId, businessId }, async (client) => {
          await client.query(
            `DELETE FROM public.product_variants WHERE business_id = $1 AND product_id = $2 AND id = $3`,
            [businessId, productId, variantId]
          );
        });
        return reply.send({ status: "ok", message: "Varian dihapus" });
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code === "42501") return reply.code(403).send({ status: "error", message: "Tidak memiliki akses ke bisnis ini" });
        app.log.error(error, "Delete variant failed");
        return reply.code(500).send({ status: "error", message: "Gagal menghapus varian" });
      }
    }
  );
}
