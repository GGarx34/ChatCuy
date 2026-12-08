/**
 * Proxy CONNECT ringan untuk dijalankan di HOST Windows.
 *
 * Latar belakang: pada jaringan tertentu (kampus/korporat), egress TCP dari
 * container Docker/WSL ke internet gagal (TCP handshake OK, tapi paket data
 * terbuang), sementara dari host normal. Chromium WhatsApp (WAHA) perlu
 * akses internet, jadi lalu lintasnya diarahkan ke proxy ini yang berjalan
 * di host.
 *
 * Jalankan:  node scripts/dev/host-proxy.cjs
 * Env opsional:
 *   HOST_PROXY_PORT  (default 8888)
 *   HOST_PROXY_USER  (default chatcuy)
 *   HOST_PROXY_PASS  (default: di-generate acak & ditampilkan sekali)
 *
 * Protokol: HTTP CONNECT (TLS ujung-ke-ujung diteruskan apa adanya,
 * proxy tidak membaca isi koneksi).
 */
const net = require("net");
const crypto = require("crypto");

const PORT = Number(process.env.HOST_PROXY_PORT || 8888);
const USER = process.env.HOST_PROXY_USER || "chatcuy";
const PASS = process.env.HOST_PROXY_PASS || crypto.randomBytes(8).toString("hex");
const AUTH = Buffer.from(`${USER}:${PASS}`).toString("base64");

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

const server = net.createServer(client => {
  client.once("data", buf => {
    const firstLine = buf.toString("latin1").split("\r\n")[0];
    const [method, target] = firstLine.split(" ");
    if (method !== "CONNECT" || !target) {
      client.write("HTTP/1.1 405 Method Not Allowed\r\n\r\n");
      client.destroy();
      return;
    }

    // Header auth
    const authLine = buf.toString("latin1")
      .split("\r\n")
      .find(l => l.toLowerCase().startsWith("proxy-authorization:"));
    const token = authLine ? authLine.split(" ").pop() : "";
    if (token !== AUTH) {
      client.write("HTTP/1.1 407 Proxy Authentication Required\r\n\r\n");
      client.destroy();
      return;
    }

    const [host, portStr] = target.split(":");
    const port = Number(portStr || 443);
    const upstream = net.connect(port, host);
    upstream.setNoDelay(true);

    const fail = err => {
      log("GAGAL", target, err.message);
      try { client.write("HTTP/1.1 502 Bad Gateway\r\n\r\n"); } catch {}
      client.destroy();
      upstream.destroy();
    };

    upstream.on("error", fail);
    client.on("error", err => { log("client err", err.message); upstream.destroy(); });

    upstream.on("connect", () => {
      log("CONNECT", target, "OK");
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      client.pipe(upstream);
      upstream.pipe(client);
    });
  });
});

// Listen dual-stack (IPv4 + IPv6): beberapa container me-resolve
// host.docker.internal ke alamat IPv6 Docker Desktop.
server.listen(PORT, () => {
  log(`Proxy CONNECT aktif di [::]:${PORT} (dual-stack)`);
  log(`Auth -> user: ${USER}  password: ****`);
});
