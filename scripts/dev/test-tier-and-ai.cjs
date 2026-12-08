const http = require("http");
const fs = require("fs");
const path = require("path");
const { createSigner } = require("../../api/node_modules/fast-jwt");

const envContent = fs.readFileSync(path.resolve(__dirname, "../../.env"), "utf8");
function getEnv(key) {
  const match = envContent.match(new RegExp(`^${key}=(.*)$`, "m"));
  return match ? match[1].trim() : "";
}

const JWT_SECRET = getEnv("JWT_SECRET");

function requestApi({ path, method = "GET", body, token, headers = {} }) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: 3000,
        path,
        method,
        headers: {
          ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...headers
        }
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, data });
          }
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

(async () => {
  console.log("=== START VERIFICATION: AI CONTEXT & TIER LIMITS ===");

  const sign = createSigner({ key: JWT_SECRET, expiresIn: 3600000 });
  const adminToken = sign({ sub: "93e257ff-1b8f-41e1-8dcd-ea87bf4bf7b8", is_platform_admin: true });
  const userToken = sign({ sub: "bc7f5409-401d-40aa-b4a8-1e4831ec8e11", is_platform_admin: false }); // Laundry Kilat (Starter)
  const growthToken = sign({ sub: "c88990ce-c442-445f-882c-b85ddc2f1eda", is_platform_admin: false }); // Kopi Senja (Growth)

  // 1. Super admin: GET /platform/plans
  const plansRes = await requestApi({ path: "/platform/plans", token: adminToken });
  console.log("1. GET /platform/plans status:", plansRes.status);
  const starter = plansRes.data.plans?.find(p => p.code === "starter_monthly");
  const growth = plansRes.data.plans?.find(p => p.code === "growth_monthly");
  console.log("   Starter tokens:", starter?.ai_max_tokens, "custom allowed:", starter?.ai_custom_prompt_allowed);
  console.log("   Growth tokens:", growth?.ai_max_tokens, "custom allowed:", growth?.ai_custom_prompt_allowed);

  // 2. Super admin: PATCH /platform/plans/:code
  const patchPlanRes = await requestApi({
    path: "/platform/plans/growth_monthly",
    method: "PATCH",
    token: adminToken,
    body: { ai_max_tokens: 280 }
  });
  console.log("2. PATCH /platform/plans/growth_monthly status:", patchPlanRes.status, "updated tokens:", patchPlanRes.data.plan?.ai_max_tokens);

  // 3. Starter business: Laundry Kilat (8a5f606f-d68e-433c-ac9d-8d7b76e77fac) tries custom prompt
  const starterPatch = await requestApi({
    path: "/businesses/8a5f606f-d68e-433c-ac9d-8d7b76e77fac",
    method: "PATCH",
    token: userToken,
    body: { ai_custom_instructions: "Harap selalu ramah dan tawarkan paket cuci kilat." }
  });
  console.log("3. Starter tier custom prompt attempt status (harus 403):", starterPatch.status, starterPatch.data);

  // 4. Growth business: Kopi Senja (2c69ee6b-af61-4659-b42b-bd6ef959e1cc) sets custom prompt
  // 4a. Exceed 250 words
  const longPrompt = new Array(260).fill("kata").join(" ");
  const tooLongPatch = await requestApi({
    path: "/businesses/2c69ee6b-af61-4659-b42b-bd6ef959e1cc",
    method: "PATCH",
    token: growthToken,
    body: { ai_custom_instructions: longPrompt }
  });
  console.log("4a. Growth tier >250 words prompt attempt status (harus 400):", tooLongPatch.status, tooLongPatch.data);

  // 4b. Valid custom prompt <= 250 words
  const validPrompt = "Selalu panggil pelanggan dengan 'Kakak'. Utamakan tawarkan menu kopi Robusta Lampung jika stok tersedia.";
  const validPatch = await requestApi({
    path: "/businesses/2c69ee6b-af61-4659-b42b-bd6ef959e1cc",
    method: "PATCH",
    token: growthToken,
    body: { ai_custom_instructions: validPrompt }
  });
  console.log("4b. Growth tier valid custom prompt status (harus 200):", validPatch.status, "saved:", Boolean(validPatch.data.business?.ai_custom_instructions));

  // 5. Test WAHA Webhook Bot with context & custom instructions
  const webhookSecret = getEnv("WAHA_WEBHOOK_SECRET");
  const botRes = await requestApi({
    path: "/waha/webhook",
    method: "POST",
    headers: { "x-webhook-secret": webhookSecret },
    body: {
      event: "message",
      session: "cc-demo-kopi-senja",
      payload: {
        from: "628991234567@c.us",
        fromMe: false,
        body: "Halo, kopi apa yang paling enak buat begadang ya?",
        _data: { notifyName: "Budi Santoso" }
      }
    }
  });
  console.log("5. WAHA Bot Webhook Reply:", botRes.status, botRes.data);

  // 6. Check Web UI HTTP status
  const webRes = await new Promise((resolve) => {
    http.get("http://127.0.0.1:4080", (r) => resolve(r.statusCode)).on("error", () => resolve(null));
  });
  console.log("6. Web Dashboard (Port 4080) Status:", webRes);

  console.log("=== ALL VERIFICATION CHECKS COMPLETED ===");
})();
