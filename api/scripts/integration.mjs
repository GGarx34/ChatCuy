const base = process.env.API_BASE ?? "http://127.0.0.1:3000";
const jwtSecret = process.env.TEST_JWT_SECRET ?? process.env.JWT_SECRET;

const BIZ_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BIZ_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

function base64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function signJwt(payload) {
  const { createHmac } = await import("node:crypto");
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64url(JSON.stringify(payload));
  const data = `${header}.${body}`;
  const signature = createHmac("sha256", jwtSecret)
    .update(data)
    .digest("base64")
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${data}.${signature}`;
}

async function call(method, path, body, token) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: response.status, json };
}

const checks = [];
function check(name, ok, detail) {
  checks.push([name, ok, detail]);
}

if (!jwtSecret || jwtSecret.length < 32) {
  console.error("JWT_SECRET tidak tersedia di lingkungan uji");
  process.exit(2);
}

const tokenA = await signJwt({ sub: USER_A, exp: Math.floor(Date.now() / 1000) + 3600 });
const tokenB = await signJwt({ sub: USER_B, exp: Math.floor(Date.now() / 1000) + 3600 });

// --- Isolasi tenant -------------------------------------------------------
const readA = await call("GET", `/businesses/${BIZ_A}/billing`, undefined, tokenA);
check("owner A baca billing bisnis A -> 200", readA.status === 200, readA.status);

const crossRead = await call("GET", `/businesses/${BIZ_A}/billing`, undefined, tokenB);
check(
  "owner B baca billing bisnis A -> tidak 200",
  crossRead.status !== 200,
  crossRead.status
);

const crossProducts = await call("GET", `/businesses/${BIZ_A}/products`, undefined, tokenB);
check(
  "owner B lihat produk bisnis A -> kosong / ditolak",
  crossProducts.status !== 200 ||
    (Array.isArray(crossProducts.json?.products) &&
      crossProducts.json.products.length === 0),
  `${crossProducts.status} total=${crossProducts.json?.total ?? "?"}`
);

const ownProducts = await call("GET", `/businesses/${BIZ_B}/products`, undefined, tokenB);
check("owner B lihat produk bisnis B -> 200", ownProducts.status === 200, ownProducts.status);

// --- Guard langganan ------------------------------------------------------
const writeSuspended = await call(
  "POST",
  `/businesses/${BIZ_A}/products`,
  { sku: "SKU-UJI-1", name: "Produk Uji", price: 5000 },
  tokenA
);
check(
  "tulis produk saat suspended -> 402 SUBSCRIPTION_INACTIVE",
  writeSuspended.status === 402 &&
    writeSuspended.json?.code === "SUBSCRIPTION_INACTIVE",
  `${writeSuspended.status} ${writeSuspended.json?.code ?? ""}`
);

const writeHealthy = await call(
  "POST",
  `/businesses/${BIZ_B}/products`,
  { sku: "SKU-UJI-2", name: "Produk Uji B", price: 7000 },
  tokenB
);
check(
  "tulis produk bisnis B (suspended 5 hari, belum 30) -> 402 juga",
  writeHealthy.status === 402,
  writeHealthy.status
);

const readSuspended = await call("GET", `/businesses/${BIZ_A}/products`, undefined, tokenA);
check("baca produk saat suspended -> 200 (read-only)", readSuspended.status === 200, readSuspended.status);

const notifSuspended = await call("GET", `/businesses/${BIZ_A}/notifications`, undefined, tokenA);
check("notifikasi tetap terbaca saat suspended -> 200", notifSuspended.status === 200, notifSuspended.status);

// --- Provider belum dikonfigurasi ----------------------------------------
const invoiceNoProvider = await call(
  "POST",
  `/businesses/${BIZ_A}/billing/invoice`,
  { plan_code: "starter_monthly" },
  tokenA
);
check(
  "invoice tanpa MIDTRANS_SERVER_KEY -> 503",
  invoiceNoProvider.status === 503,
  invoiceNoProvider.status
);

// --- Webhook --------------------------------------------------------------
const webhookFake = await call("POST", "/webhooks/midtrans", {
  order_id: "CC-TIDAK-ADA",
  transaction_status: "settlement",
  gross_amount: "49000.00",
  status_code: "200",
  signature_key: "0".repeat(128)
});
check(
  "webhook signature salah -> 401 atau 503",
  webhookFake.status === 401 || webhookFake.status === 503,
  webhookFake.status
);

// --- Lifecycle (lewat fungsi DB, bukan HTTP) ------------------------------
const { Client } = await import("pg");

async function withAdminDb(fn) {
  const client = new Client({
    host: process.env.DB_HOST ?? "postgres",
    port: Number(process.env.DB_PORT ?? 5432),
    database: process.env.DB_NAME,
    user: process.env.DB_ADMIN_USER,
    password: process.env.DB_ADMIN_PASSWORD
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

const lifecycle = await withAdminDb(async client => {
  const result = await client.query("SELECT * FROM public.run_subscription_lifecycle()");
  return result.rows[0];
});

check(
  "lifecycle memindahkan bisnis A (suspended 65 hari) ke scheduled_for_deletion",
  Array.isArray(lifecycle?.deletion_business_ids) &&
    lifecycle.deletion_business_ids.includes(BIZ_A),
  lifecycle?.deletion_business_ids
);

// Belum 30 hari: harus tetap suspended, bukan ditandai hapus.
check(
  "lifecycle tidak menyentuh bisnis B (baru 5 hari suspended)",
  (!Array.isArray(lifecycle?.deletion_business_ids) ||
    !lifecycle.deletion_business_ids.includes(BIZ_B)) &&
    (!Array.isArray(lifecycle?.suspended_business_ids) ||
      !lifecycle.suspended_business_ids.includes(BIZ_B)),
  lifecycle?.deletion_business_ids
);

const purgeList = await withAdminDb(async client => {
  const result = await client.query("SELECT * FROM public.list_purge_ready_businesses()");
  return result.rows;
});

check(
  "list_purge_ready_businesses memuat bisnis A yang lewat retensi",
  purgeList.some(row => row.business_id === BIZ_A && row.days_overdue > 0),
  purgeList.map(row => `${row.business_id.slice(0, 8)}:${row.days_overdue}`)
);

check(
  "bisnis B tidak masuk daftar purge",
  !purgeList.some(row => row.business_id === BIZ_B),
  purgeList.length
);

const lifecycleAgain = await withAdminDb(async client => {
  const result = await client.query("SELECT * FROM public.run_subscription_lifecycle()");
  return result.rows[0];
});

check(
  "lifecycle idempotent: bisnis A tidak dipindah ulang",
  !Array.isArray(lifecycleAgain?.deletion_business_ids) ||
    !lifecycleAgain.deletion_business_ids.includes(BIZ_A),
  lifecycleAgain?.deletion_business_ids
);

// Get contact owner dipakai notifikasi billing.
const contact = await withAdminDb(async client => {
  const result = await client.query(
    "SELECT * FROM public.get_business_owner_contact($1)",
    [BIZ_A]
  );
  return result.rows[0];
});
check(
  "kontak owner bisnis A terambil (email + phone)",
  Boolean(contact?.email) && Boolean(contact?.owner_phone),
  `${contact?.email ?? "-"} ${contact?.owner_phone ?? "-"}`
);

// --- Ringkasan ------------------------------------------------------------
let failed = 0;
for (const [name, ok, detail] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name} -> ${JSON.stringify(detail)}`);
  if (!ok) failed++;
}

console.log(`\n${checks.length - failed}/${checks.length} lulus`);
process.exit(failed === 0 ? 0 : 1);
