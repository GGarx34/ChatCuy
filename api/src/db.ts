import pg from "pg";

const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST ?? "postgres",
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 5,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 10000,
  application_name: "chatcuy-api"
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});

export async function checkDatabaseConnection(): Promise<boolean> {
  const result = await pool.query("SELECT 1 AS connected");
  return result.rows[0]?.connected === 1;
}

export async function closeDatabaseConnection(): Promise<void> {
  await pool.end();
}

export async function query(
  text: string,
  values: unknown[] = [],
  tenantContext?: TenantContext
) {
  if (tenantContext) {
    return withTenantTransaction(tenantContext, async client => {
      return await client.query(text, values);
    });
  }
  return pool.query(text, values);
}

/**
 * Kueri konteks platform (super admin). Menandai sesi DB dengan
 * app.is_platform_admin=true supaya policy RLS platform terbuka.
 * Hanya boleh dipanggil dari handler yang sudah melewati
 * requirePlatformAdmin.
 */
export async function platformQuery(text: string, values: unknown[] = []) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.is_platform_admin', 'true', true)");
    const result = await client.query(text, values);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Kueri konteks sistem (tanpa user tenant): dipakai webhook WAHA
 * untuk menyimpan pesan masuk. Policy RLS "webhook_system_*"
 * membuka akses hanya ketika GUC ini di-set.
 */
export async function systemQuery(text: string, values: unknown[] = []) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.system', 'true', true)");
    const result = await client.query(text, values);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}


export interface TenantContext {
  userId: string;
  businessId: string;
}

export async function withTenantTransaction<T>(
  context: TenantContext,
  callback: (client: import("pg").PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query("SET LOCAL ROLE chatcuy_app");

    await client.query(
      `SELECT
        set_config('app.user_id', $1, true),
        set_config('app.business_id', $2, true)`,
      [context.userId, context.businessId]
    );

    const result = await callback(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function withUserTransaction<T>(
  userId: string,
  callback: (client: import("pg").PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query("SET LOCAL ROLE chatcuy_app");

    await client.query(
      "SELECT set_config('app.user_id', $1, true)",
      [userId]
    );

    const result = await callback(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
