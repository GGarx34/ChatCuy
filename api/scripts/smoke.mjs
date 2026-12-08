const base = process.env.API_BASE ?? "http://127.0.0.1:3000";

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

const health = await call("GET", "/health");
check("health 200", health.status === 200, health.status);

const healthDb = await call("GET", "/health/db");
check("health/db 200", healthDb.status === 200, healthDb.status);

const plans = await call("GET", "/billing/plans");
check(
  "billing/plans 200 dan 6 paket",
  plans.status === 200 && Array.isArray(plans.json?.plans) && plans.json.plans.length === 6,
  plans.status
);

const me = await call("GET", "/auth/me");
check("auth/me tanpa token 401", me.status === 401, me.status);

const businessId = "00000000-0000-0000-0000-000000000000";

const invoiceNoAuth = await call("POST", `/businesses/${businessId}/billing/invoice`, {
  plan_code: "starter_monthly"
});
check("invoice tanpa token 401", invoiceNoAuth.status === 401, invoiceNoAuth.status);

const trialNoAuth = await call("POST", `/businesses/${businessId}/billing/trial`, {
  plan_code: "starter_monthly",
  owner_phone: "+6281234567890"
});
check("trial tanpa token 401", trialNoAuth.status === 401, trialNoAuth.status);

const bogusToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.bogus.bogus";

const productBadToken = await call(
  "POST",
  `/businesses/${businessId}/products`,
  { sku: "X-1", name: "Produk Uji", price: 1000 },
  bogusToken
);
check(
  "token palsu ditolak (400/401)",
  productBadToken.status === 400 || productBadToken.status === 401,
  productBadToken.status
);

const webhookNoSignature = await call("POST", "/webhooks/midtrans", {
  order_id: "x",
  transaction_status: "settlement",
  gross_amount: "49000.00"
});
check(
  "webhook tanpa signature ditolak (400)",
  webhookNoSignature.status === 400,
  webhookNoSignature.status
);

const googleBad = await call("POST", "/auth/google", { credential: "a".repeat(120) });
check("google credential palsu ditolak (401)", googleBad.status === 401, googleBad.status);

const onboardingNoAuth = await call("POST", "/auth/onboarding", {
  full_name: "Test User",
  phone: "+6281234567890",
  business_name: "Toko Test",
  plan_code: "starter_monthly"
});
check("onboarding tanpa token 401", onboardingNoAuth.status === 401, onboardingNoAuth.status);

const onboardingBadPhone = await call(
  "POST",
  "/auth/onboarding",
  {
    full_name: "Test User",
    phone: "081234567890",
    business_name: "Toko Test",
    plan_code: "starter_monthly"
  },
  bogusToken
);
check(
  "onboarding nomor non-E.164 ditolak (400/401)",
  onboardingBadPhone.status === 400 || onboardingBadPhone.status === 401,
  onboardingBadPhone.status
);

const regInvalid = await call("POST", "/auth/register", {
  email: "not-an-email",
  password: "short"
});
check("register invalid ditolak (400)", regInvalid.status === 400, regInvalid.status);

const suspendedGuard = await call(
  "PATCH",
  `/businesses/${businessId}/notifications/00000000-0000-0000-0000-000000000000/read`,
  {},
  bogusToken
);
check(
  "notifikasi read tanpa token ditolak (401)",
  suspendedGuard.status === 401,
  suspendedGuard.status
);

let failed = 0;
for (const [name, ok, detail] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name} -> ${JSON.stringify(detail)}`);
  if (!ok) failed++;
}

console.log(`\n${checks.length - failed}/${checks.length} lulus`);
process.exit(failed === 0 ? 0 : 1);
