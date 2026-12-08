/**
 * Data demo untuk mengisi dashboard platform.
 *
 * Cara pakai (dari root repo):
 *   docker cp api/scripts/seed-demo.cjs chatcuy-api-1:/app/seed-demo.cjs
 *   docker exec -e PGPASSWORD=<POSTGRES_PASSWORD> chatcuy-api-1 node /app/seed-demo.cjs
 *   docker exec -e PGPASSWORD=<POSTGRES_PASSWORD> chatcuy-api-1 node /app/seed-demo.cjs --purge
 *
 * Semua baris ditandai slug berawalan "demo-" dan email "@chatcuy.test",
 * jadi penghapusan tidak pernah menyentuh data asli.
 *
 * Akun yang bisa login:
 *   demo-owner@chatcuy.test / DemoChatcuy2026!
 *   bunga-melati@chatcuy.test / DemoChatcuy2026!
 *   kopi-senja@chatcuy.test / DemoChatcuy2026!
 *   laundry-kilat@chatcuy.test / DemoChatcuy2026!
 */

const { Client } = require("/app/node_modules/pg");
const argon2 = require("/app/node_modules/argon2");

const PASSWORD = "DemoChatcuy2026!";
const DEMO_BUSINESSES = `
  SELECT id FROM public.businesses WHERE slug LIKE 'demo-%'
`;
const DEMO_USERS = `SELECT id FROM public.app_users WHERE email LIKE '%@chatcuy.test'`;

async function purge(admin) {
  const steps = [
    `DELETE FROM public.messages WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.order_items WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.orders WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.conversations WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.customers WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.inventory_movements WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.products WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.whatsapp_accounts WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.business_payment_methods WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.business_notifications WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.subscription_invoices WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.business_subscriptions WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.business_users WHERE business_id IN (${DEMO_BUSINESSES})`,
    `DELETE FROM public.businesses WHERE slug LIKE 'demo-%'`,
    `DELETE FROM public.email_verification_tokens WHERE user_id IN (${DEMO_USERS})`,
    `DELETE FROM public.app_users WHERE email LIKE '%@chatcuy.test'`
  ];
  for (const sql of steps) await admin.query(sql);
}

const OWNERS = [
  {
    email: "demo-owner@chatcuy.test",
    name: "Demo Owner",
    phone: "+6281100000001",
    business: { name: "Toko Bunga Melati", slug: "demo-bunga-melati", status: "active" },
    plan: "pro_yearly",
    subscription: { status: "active", ends: "365 days" },
    staff: 2,
    products: [
      ["MEL-001", "Buket Mawar Merah", 150000, 12, "12 tangkai mawar segar"],
      ["MEL-002", "Buket Mawar Putih", 175000, 8, "12 tangkai mawar putih"],
      ["MEL-003", "Rangkaian Meja", 95000, 6, "Rangkaian bunga meja ukuran kecil"],
      ["MEL-004", "Papan Ucapan Duka", 350000, 3, "Bunga duka lengkap dengan papan ucapan"],
      ["MEL-005", "Buket Bunga Kering", 120000, 15, "Tahan hingga 1 tahun"]
    ]
  },
  {
    email: "kopi-senja@chatcuy.test",
    name: "Rani Kopi",
    phone: "+6281100000003",
    business: { name: "Kopi Senja", slug: "demo-kopi-senja", status: "active" },
    plan: "growth_monthly",
    subscription: { status: "grace", ends: "1 day" },
    staff: 1,
    products: [
      ["KOPI-01", "Es Kopi Susu", 22000, 40, "Gula aren, tanpa gula tambahan"],
      ["KOPI-02", "Americano Dingin", 20000, 35, null],
      ["KOPI-03", "Biji Arabika 250g", 85000, 20, "Roasted 2 hari lalu"],
      ["KOPI-04", "Croissant Butter", 28000, 12, null]
    ]
  },
  {
    email: "laundry-kilat@chatcuy.test",
    name: "Bayu Laundry",
    phone: "+6281100000004",
    business: { name: "Laundry Kilat", slug: "demo-laundry-kilat", status: "active" },
    plan: "starter_monthly",
    subscription: { status: "active", ends: "30 days" },
    staff: 0,
    products: [
      ["LDY-01", "Cuci Kering 1 kg", 9000, 0, null],
      ["LDY-02", "Cuci Setrika 1 kg", 12000, 0, null],
      ["LDY-03", "Setrika Saja 1 kg", 7000, 0, null]
    ]
  },
  {
    email: "sembako@chatcuy.test",
    name: "Wati Sembako",
    phone: "+6281100000005",
    business: { name: "Warung Sembako Bu Wati", slug: "demo-sembako-wati", status: "suspended" },
    plan: "starter_yearly",
    subscription: { status: "suspended", ends: "-10 days" },
    staff: 0,
    products: [
      ["SMB-01", "Beras 5 kg", 68000, 25, null],
      ["SMB-02", "Minyak Goreng 2L", 36000, 30, null],
      ["SMB-03", "Telur 1 kg", 29000, 18, null]
    ]
  }
];

const CUSTOMERS = [
  ["Dewi Lestari", "+6281200000011"],
  ["Agus Pratama", "+6281200000012"],
  ["Sari Wulandari", "+6281200000013"],
  ["Rudi Hartono", "+6281200000014"],
  ["Nina Kartika", "+6281200000015"]
];

const CHAT = [
  ["inbound", "Halo kak, buket mawar merah masih ada?"],
  ["outbound", "Halo! Masih ada kak, 12 tangkai Rp150.000. Mau kirim hari ini?"],
  ["inbound", "Iya kak, kirim ke Jalan Melati 12 ya"],
  ["outbound", "Siap kak, pesanan dicatat. Pembayaran bisa lewat transfer atau QRIS."],
  ["inbound", "Sudah transfer kak, bukti saya kirim ya"],
  ["outbound", "Diterima, terima kasih kak. Pesanan segera kami proses."]
];

(async () => {
  const admin = new Client({
    host: process.env.PGHOST || "postgres",
    port: 5432,
    database: process.env.POSTGRES_DB || "chatcuy",
    user: "chatcuy_admin",
    password: process.env.PGPASSWORD
  });
  await admin.connect();

  await purge(admin);
  if (process.argv.includes("--purge")) {
    console.log(JSON.stringify({ purged: true }));
    await admin.end();
    return;
  }

  const hash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
  const plans = await admin.query(
    "SELECT code, price_idr FROM public.subscription_plans"
  );
  const planCodes = new Set(plans.rows.map(r => r.code));

  const out = [];

  for (const owner of OWNERS) {
    const planCode = planCodes.has(owner.plan)
      ? owner.plan
      : plans.rows[0]?.code ?? "starter_monthly";

    const user = await admin.query(
      `INSERT INTO public.app_users
         (id, email, password_hash, status, email_verified_at, full_name, phone, onboarding_completed_at)
       VALUES (gen_random_uuid()::text, $1, $2, 'active', NOW(), $3, $4, NOW())
       RETURNING id`,
      [owner.email, hash, owner.name, owner.phone]
    );
    const userId = user.rows[0].id;

    const biz = await admin.query(
      `INSERT INTO public.businesses (name, slug, timezone, status)
       VALUES ($1, $2, 'Asia/Jakarta', $3) RETURNING id`,
      [owner.business.name, owner.business.slug, owner.business.status]
    );
    const businessId = biz.rows[0].id;

    await admin.query(
      `INSERT INTO public.business_users (business_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [businessId, userId]
    );

    for (let i = 0; i < owner.staff; i++) {
      const staffEmail = `staff${i + 1}-${owner.business.slug.replace("demo-", "")}@chatcuy.test`;
      const staff = await admin.query(
        `INSERT INTO public.app_users
           (id, email, password_hash, status, email_verified_at, full_name, phone, onboarding_completed_at)
         VALUES (gen_random_uuid()::text, $1, $2, 'active', NOW(), $3, $4, NOW())
         RETURNING id`,
        [staffEmail, hash, `Staf ${owner.business.name}`, `+62811000001${i}0`]
      );
      await admin.query(
        `INSERT INTO public.business_users (business_id, user_id, role)
         VALUES ($1, $2, 'staff')`,
        [businessId, staff.rows[0].id]
      );
    }

    await admin.query(
      `INSERT INTO public.business_subscriptions
         (business_id, plan_code, status,
          current_period_starts_at, current_period_ends_at, grace_ends_at, suspended_at, owner_phone)
       VALUES ($1, $2, $3, NOW() - INTERVAL '30 days', NOW() + INTERVAL '${owner.subscription.ends}',
               CASE WHEN $3 = 'grace' THEN NOW() + INTERVAL '1 day' ELSE NULL END,
               CASE WHEN $3 = 'suspended' THEN NOW() - INTERVAL '2 days' ELSE NULL END,
               $4)`,
      [businessId, planCode, owner.subscription.status, owner.phone]
    );

    const productIds = [];
    for (const [sku, name, price, stock, description] of owner.products) {
      const product = await admin.query(
        `INSERT INTO public.products (business_id, sku, name, price, stock, description)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [businessId, sku, name, price, stock, description]
      );
      productIds.push({ id: product.rows[0].id, name, price });
    }

    await admin.query(
      `INSERT INTO public.business_payment_methods (business_id, method_type, label, instructions, is_active)
       VALUES ($1, 'bank_transfer', 'Transfer BCA', 'BCA 1234567890 a.n. ${owner.business.name}', true)`,
      [businessId]
    );

    const account = await admin.query(
      `INSERT INTO public.whatsapp_accounts (business_id, provider, session_name, phone_number, status)
       VALUES ($1, 'gateway', $2, $3, $4) RETURNING id`,
      [
        businessId,
        `cc-demo-${owner.business.slug.replace("demo-", "")}`,
        owner.phone,
        owner.business.status === "suspended" ? "disconnected" : "connected"
      ]
    );

    // Percakapan contoh: hanya untuk bisnis aktif (yang punya pelanggan tetap).
    if (owner.business.status === "active") {
      for (let c = 0; c < 3; c++) {
        const [name, phone] = CUSTOMERS[(c + owner.business.slug.length) % CUSTOMERS.length];
        const customer = await admin.query(
          `INSERT INTO public.customers (business_id, phone_number, name)
           VALUES ($1, $2, $3) RETURNING id`,
          [businessId, phone, name]
        );
        const convo = await admin.query(
          `INSERT INTO public.conversations
             (business_id, customer_id, whatsapp_account_id, status, created_at, updated_at)
           VALUES ($1, $2, $3, $4, NOW() - ($5 || ' hours')::interval, NOW() - ($5 || ' hours')::interval)
           RETURNING id`,
          [
            businessId,
            customer.rows[0].id,
            account.rows[0].id,
            ["open", "waiting_admin", "closed"][c],
            String(2 + c * 6)
          ]
        );

        for (let m = 0; m < CHAT.length; m++) {
          const [direction, content] = CHAT[(m + c) % CHAT.length];
          await admin.query(
            `INSERT INTO public.messages
               (business_id, conversation_id, direction, message_type, content, created_at)
             VALUES ($1, $2, $3, 'text', $4, NOW() - ($5 || ' hours')::interval)`,
            [businessId, convo.rows[0].id, direction, content, String(2 + c * 6 - m * 0.1)]
          );
        }

        const item = productIds[c % productIds.length];
        const qty = 1 + (c % 2);
        const order = await admin.query(
          `INSERT INTO public.orders
             (business_id, customer_id, conversation_id, order_number, status, total_amount,
              payment_status, paid_at, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW() - ($9 || ' hours')::interval,
                   NOW() - ($9 || ' hours')::interval)
           RETURNING id`,
          [
            businessId,
            customer.rows[0].id,
            convo.rows[0].id,
            `INV-${owner.business.slug.slice(-4).toUpperCase()}-${100 + c}`,
            ["confirmed", "processing", "completed"][c],
            item.price * qty,
            ["verified", "unpaid", "verified"][c],
            c === 0 ? new Date() : null,
            String(2 + c * 6)
          ]
        );
        await admin.query(
          `INSERT INTO public.order_items
             (business_id, order_id, product_id, product_name, quantity, unit_price)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [businessId, order.rows[0].id, item.id, item.name, qty, item.price]
        );
      }
    }

    out.push({
      email: owner.email,
      password: PASSWORD,
      business: owner.business.name,
      businessId,
      plan: planCode,
      status: owner.subscription.status
    });
  }

  console.log(JSON.stringify({ seeded: out }, null, 2));
  await admin.end();
})().catch(error => {
  console.error(error);
  process.exit(1);
});
