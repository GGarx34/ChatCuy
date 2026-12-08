/**
 * Simulasi pesan WhatsApp masuk ke ChatCuy API (tanpa perlu WhatsApp asli).
 *
 * Berguna untuk memverifikasi alur chatbot (katalog, pesan, bayar, status,
 * batal, tanya bebas) saat mengembangkan atau setelah deploy.
 *
 * Pemakaian:
 *   node scripts/dev/simulate-wa.cjs "katalog" "pesan 1 1 2" "status"
 *   node scripts/dev/simulate-wa.cjs --from 628123456789 "bayar"
 *
 * Env:
 *   API_BASE_URL         (default http://127.0.0.1:3000)
 *   WAHA_WEBHOOK_SECRET  (dibaca juga dari .env di root repo)
 *   WAHA_SESSION         (default session pertama bisnis ChatCuy saat ini)
 *   WA_SIM_FROM          (default 628999888777@c.us)
 */
const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..", "..");

function readEnvFile() {
  const file = path.join(ROOT, ".env");
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

const fileEnv = readEnvFile();
const BASE = process.env.API_BASE_URL || "http://127.0.0.1:3000";
const SECRET = process.env.WAHA_WEBHOOK_SECRET || fileEnv.WAHA_WEBHOOK_SECRET;
const SESSION = process.env.WAHA_SESSION || "cc-ff493439bee80ad4";

if (!SECRET) {
  console.error("WAHA_WEBHOOK_SECRET belum diisi (env atau .env).");
  process.exit(1);
}

const args = process.argv.slice(2);
let from = process.env.WA_SIM_FROM || "628999888777@c.us";
const messages = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--from") from = args[++i];
  else messages.push(args[i]);
}

if (messages.length === 0) {
  messages.push("katalog");
}

function post(body) {
  const url = new URL("/waha/webhook", BASE);
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: url.hostname,
        port: url.port || 80,
        path: url.pathname,
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(payload),
          "x-webhook-secret": SECRET
        }
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, data }));
      }
    );
    req.on("error", reject);
    req.setTimeout(90000, () => req.destroy(new Error("timeout 90s")));
    req.write(payload);
    req.end();
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  for (const text of messages) {
    const body = {
      event: "message",
      session: SESSION,
      payload: {
        id: "sim-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        from,
        fromMe: false,
        body: text
      }
    };
    const started = Date.now();
    try {
      const res = await post(body);
      let reply = res.data;
      try {
        reply = JSON.parse(res.data).reply ?? res.data;
      } catch {}
      console.log(`\n>>> ${text}`);
      console.log(`<<< (${res.status}, ${Date.now() - started}ms)`);
      console.log(String(reply));
    } catch (err) {
      console.log(`\n>>> ${text}`);
      console.log("ERROR:", err.message);
    }
    await sleep(1200);
  }
})();
