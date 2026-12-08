const assert = require("assert");
const http = require("http");
const fs = require("fs");
const path = require("path");

const envContent = fs.readFileSync(path.resolve(__dirname, "../../.env"), "utf8");
function getEnv(key) {
  const match = envContent.match(new RegExp(`^${key}=(.*)$`, "m"));
  return match ? match[1].trim() : "";
}

const JWT_SECRET = getEnv("JWT_SECRET");
const WAHA_SECRET = getEnv("WAHA_WEBHOOK_SECRET");

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  console.log("--- TEST 1: Check Web UI (Port 4080) ---");
  const webRes = await request({
    hostname: "127.0.0.1",
    port: 4080,
    path: "/",
    method: "GET"
  });
  assert(webRes.status === 200 || webRes.status === 307 || webRes.status === 308, `Web status expected 200/307/308, got ${webRes.status}`);
  console.log("✓ Web OK, status:", webRes.status);

  console.log("\n--- TEST 2: Check API Health & Mint User Token ---");
  // Mint token using fast-jwt and userId from app_users
  const { execSync } = require("child_process");
  const { createSigner } = require("../../api/node_modules/fast-jwt");
  
  const getUidJs = `
    const { Pool } = require("/app/node_modules/pg");
    const pool = new Pool({
      host: "postgres",
      port: 5432,
      user: "chatcuy_admin",
      password: "garxchatcut0123",
      database: "chatcuy"
    });
    pool.query("SELECT id, email, is_platform_admin FROM public.app_users LIMIT 5")
      .then(r => {
        console.log(JSON.stringify(r.rows));
        pool.end();
      }).catch(e => {
        console.error(e);
        pool.end();
      });
  `;
  const b64 = Buffer.from(getUidJs).toString("base64");
  const out = execSync(`docker exec chatcuy-api-1 node -e "eval(Buffer.from('${b64}','base64').toString())"`, { encoding: "utf8" });
  console.log("Users in DB:", out);
  const rows = JSON.parse(out.trim());
  const u = rows[0];
  assert(u?.id, "At least one user must exist");
  const sign = createSigner({ key: JWT_SECRET, expiresIn: 3600000 });
  const token = sign({ sub: u.id, is_platform_admin: u.is_platform_admin === true });
  assert(token, "Token must exist");
  console.log("✓ Token minted successfully for user ID:", u.id);

  console.log("\n--- TEST 3: List Businesses & Test Business Profile Update ---");
  const bizList = await request({
    hostname: "127.0.0.1",
    port: 3000,
    path: "/businesses",
    method: "GET",
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(bizList.status, 200, "Must return 200");
  assert(bizList.data.businesses.length > 0, "Must have at least one business");
  const testBiz = bizList.data.businesses[0];
  console.log("Target business:", testBiz.name, `(${testBiz.id})`);

  const updatedName = testBiz.name; // preserve name
  const updatedDesc = "Toko serba ada modern ChatCuy. Melayani produk pilihan dan pengiriman cepat.";

  const patchRes = await request(
    {
      hostname: "127.0.0.1",
      port: 3000,
      path: `/businesses/${testBiz.id}`,
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      }
    },
    JSON.stringify({ name: updatedName, description: updatedDesc })
  );
  assert.strictEqual(patchRes.status, 200, "PATCH must return 200");
  assert.strictEqual(patchRes.data.business.description, updatedDesc, "Description must match");
  console.log("✓ PATCH /businesses/:id OK:", patchRes.data.business.name, "-", patchRes.data.business.description);

  const getRes = await request({
    hostname: "127.0.0.1",
    port: 3000,
    path: `/businesses/${testBiz.id}`,
    method: "GET",
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(getRes.status, 200, "GET must return 200");
  assert.strictEqual(getRes.data.business.description, updatedDesc, "Fetched description must match");
  console.log("✓ GET /businesses/:id OK, description verified");

  console.log("\n--- TEST 4: Chat Message with Media in Dashboard ---");
  // Find conversation
  const convRes = await request({
    hostname: "127.0.0.1",
    port: 3000,
    path: `/businesses/${testBiz.id}/conversations?limit=1`,
    method: "GET",
    headers: { Authorization: `Bearer ${token}` }
  });

  if (convRes.data?.conversations?.length > 0) {
    const convId = convRes.data.conversations[0].id;
    const mediaPayload = JSON.stringify({
      content: "Tes kirim gambar produk dari dashboard",
      media_url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      message_type: "image"
    });

    const msgRes = await request(
      {
        hostname: "127.0.0.1",
        port: 3000,
        path: `/businesses/${testBiz.id}/conversations/${convId}/messages`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        }
      },
      mediaPayload
    );
    assert.strictEqual(msgRes.status, 201, "Send message must return 201");
    assert.strictEqual(msgRes.data.message.message_type, "image", "Message type must be image");
    console.log("✓ Media message saved:", msgRes.data.message.id, "type:", msgRes.data.message.message_type);
  } else {
    console.log("ℹ No active conversation found to test outbound message (skipped)");
  }

  console.log("\n--- TEST 5: WAHA Webhook Bot (Hybrid DB + LLM) ---");
  // Find a session name for this business
  const waRes = await request({
    hostname: "127.0.0.1",
    port: 3000,
    path: `/businesses/${testBiz.id}/whatsapp-accounts`,
    method: "GET",
    headers: { Authorization: `Bearer ${token}` }
  });

  if (waRes.data?.accounts?.length > 0) {
    const sessionName = waRes.data.accounts[0].session_name;
    console.log("Testing with session:", sessionName);

    // 5a. Katalog intent (DB)
    const catalogPayload = JSON.stringify({
      event: "message",
      session: sessionName,
      payload: {
        from: "628991234567@c.us",
        body: "katalog",
        fromMe: false
      }
    });

    const botRes1 = await request(
      {
        hostname: "127.0.0.1",
        port: 3000,
        path: "/waha/webhook",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": WAHA_SECRET
        }
      },
      catalogPayload
    );
    assert.strictEqual(botRes1.status, 200, "Webhook must return 200");
    console.log("✓ DB Katalog bot reply:", botRes1.data.reply ? botRes1.data.reply.slice(0, 100) + "..." : "none");

    // 5b. Tanya bebas (Hybrid fallback LLM or greeting)
    const askPayload = JSON.stringify({
      event: "message",
      session: sessionName,
      payload: {
        from: "628991234567@c.us",
        body: "Halo kak, apakah ada rekomendasi kopi yang manis?",
        fromMe: false
      }
    });

    const botRes2 = await request(
      {
        hostname: "127.0.0.1",
        port: 3000,
        path: "/waha/webhook",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": WAHA_SECRET
        }
      },
      askPayload
    );
    assert.strictEqual(botRes2.status, 200, "Webhook must return 200");
    console.log("✓ Hybrid/LLM bot reply:", botRes2.data.reply ? botRes2.data.reply.slice(0, 100) + "..." : "none");
  } else {
    console.log("ℹ No whatsapp account configured (skipped bot check)");
  }

  console.log("\n=========================================");
  console.log("ALL TESTS PASSED SUCCESSFULLY! 🚀");
  console.log("=========================================");
})().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
