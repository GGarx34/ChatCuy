const http = require("http");
const { createSigner } = require("../../api/node_modules/fast-jwt");

const fs = require("fs");
const path = require("path");

const envContent = fs.readFileSync(path.resolve(__dirname, "../../.env"), "utf8");
function getEnv(key) {
  const match = envContent.match(new RegExp(`^${key}=(.*)$`, "m"));
  return match ? match[1].trim() : "";
}

const SECRET = getEnv("WAHA_WEBHOOK_SECRET");
const JWT_SECRET = getEnv("JWT_SECRET");

function postJson(port, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, raw: data });
          }
        });
      }
    );
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

function getJson(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method: "GET",
        headers,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, raw: data });
          }
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

async function run() {
  console.log("=== 1. TEST WAHA WEBHOOK: KATALOG ===");
  const resCatalog = await postJson(
    3000,
    "/waha/webhook",
    {
      event: "message",
      session: "cc-demo-kopi-senja",
      payload: {
        from: "628991234567@c.us",
        body: "Halo, mau lihat katalog produk dong",
        fromMe: false,
      },
    },
    { "x-webhook-secret": SECRET }
  );
  console.log("Catalog status:", resCatalog.status);
  console.log("Catalog reply:", resCatalog.body?.reply);
  if (!resCatalog.body?.reply?.includes("Katalog Produk — Kopi Senja")) {
    throw new Error("Catalog intent failed!");
  }

  console.log("\n=== 2. TEST WAHA WEBHOOK: CEK STOK & HARGA PRODUK ===");
  const resStock = await postJson(
    3000,
    "/waha/webhook",
    {
      event: "message",
      session: "cc-demo-kopi-senja",
      payload: {
        from: "628991234567@c.us",
        body: "Apakah biji arabika ready stok?",
        fromMe: false,
      },
    },
    { "x-webhook-secret": SECRET }
  );
  console.log("Stock status:", resStock.status);
  console.log("Stock reply:", resStock.body?.reply);
  if (!resStock.body?.reply?.includes("Biji Arabika 250g") || !resStock.body?.reply?.includes("Tersedia")) {
    throw new Error("Stock intent failed!");
  }

  console.log("\n=== 3. TEST WAHA WEBHOOK: CARA BAYAR ===");
  const resPay = await postJson(
    3000,
    "/waha/webhook",
    {
      event: "message",
      session: "cc-demo-kopi-senja",
      payload: {
        from: "628991234567@c.us",
        body: "Bisa bayar transfer ke mana ya?",
        fromMe: false,
      },
    },
    { "x-webhook-secret": SECRET }
  );
  console.log("Pay status:", resPay.status);
  console.log("Pay reply:", resPay.body?.reply);
  if (!resPay.body?.reply?.includes("Transfer BCA")) {
    throw new Error("Payment intent failed!");
  }

  console.log("\n=== 4. TEST INBOX DASHBOARD: AMBIL THREAD & KIRIM PESAN MANUAL ===");
  const sign = createSigner({ key: JWT_SECRET, expiresIn: 3600000 });
  const ownerToken = sign({ sub: "c88990ce-c442-445f-882c-b85ddc2f1eda", is_platform_admin: false });
  const bizId = "2c69ee6b-af61-4659-b42b-bd6ef959e1cc";

  const listRes = await getJson(3000, `/businesses/${bizId}/conversations`, {
    Authorization: `Bearer ${ownerToken}`,
  });
  console.log("List conversations status:", listRes.status, listRes.body || listRes.raw);
  console.log("Conversations found:", listRes.body?.conversations?.length);
  const conv = listRes.body?.conversations?.[0];
  if (!conv) {
    throw new Error("No conversation found in inbox!");
  }
  console.log("Active conversation ID:", conv.id, "Customer:", conv.customer_phone);

  const detailRes = await getJson(3000, `/businesses/${bizId}/conversations/${conv.id}`, {
    Authorization: `Bearer ${ownerToken}`,
  });
  console.log("Total messages in thread:", detailRes.body?.messages?.length);

  const sendRes = await postJson(
    3000,
    `/businesses/${bizId}/conversations/${conv.id}/messages`,
    { content: "Halo kak, kami konfirmasi biji arabika siap dikirim siang ini ya!" },
    { Authorization: `Bearer ${ownerToken}` }
  );
  console.log("Send message status:", sendRes.status, sendRes.body?.status);
  if (sendRes.status !== 201) {
    throw new Error("Send manual message failed: " + JSON.stringify(sendRes.body));
  }

  console.log("\n=== 5. TEST WEB NEXT.JS (PORT 4080) ===");
  const webHome = await getJson(4080, "/");
  console.log("Web home status:", webHome.status);
  const webLogin = await getJson(4080, "/masuk");
  console.log("Web login status:", webLogin.status);

  console.log("\nALL VERIFICATIONS PASSED SUCCESSFULLY!");
}

run().catch((e) => {
  console.error("TEST FAILED:", e);
  process.exit(1);
});
