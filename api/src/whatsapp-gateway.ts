/**
 * Jembatan ke gateway WhatsApp (WAHA).
 *
 * Semua akses ke gateway lewat berkas ini supaya kredensial tidak tersebar
 * dan kegagalan gateway tidak pernah membuat request bisnis ikut gagal.
 *
 * Status gateway dipetakan ke kolom whatsapp_accounts.status:
 *   STOPPED             -> disconnected
 *   STARTING            -> connecting
 *   SCAN_QR_CODE        -> connecting
 *   WORKING             -> connected
 *   FAILED              -> error
 */

const TIMEOUT_MS = 10000;
// QR dipolling berulang oleh dashboard; jangan menahan request 10 detik.
const QR_TIMEOUT_MS = 4000;

type WahaSession = {
  name: string;
  status?: string;
  me?: { id?: string; pushName?: string } | null;
};

function baseUrl(): string | null {
  const value = process.env.WAHA_BASE_URL;
  return value ? value.replace(/\/+$/, "") : null;
}

function apiKey(): string | null {
  return process.env.WAHA_API_KEY || null;
}

export function gatewayConfigured(): boolean {
  return Boolean(baseUrl() && apiKey());
}

async function call(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<Response | null> {
  const url = baseUrl();
  const key = apiKey();
  if (!url || !key) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    return await fetch(`${url}${path}`, {
      method: init.method ?? "GET",
      headers: {
        accept: "application/json",
        "x-api-key": key,
        ...(init.body === undefined ? {} : { "content-type": "application/json" })
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
  } catch {
    return null;
  }
}

/** Padanan status gateway -> status kolom kita. */
export function mapStatus(gatewayStatus: string | undefined): string | null {
  switch ((gatewayStatus ?? "").toUpperCase()) {
    case "WORKING":
      return "connected";
    case "SCAN_QR_CODE":
    case "STARTING":
      return "connecting";
    case "STOPPED":
      return "disconnected";
    case "FAILED":
      return "error";
    default:
      return null;
  }
}

/** Ambil satu sesi dari gateway; null bila gateway tidak dikonfigurasi/mati. */
export async function getSession(name: string): Promise<WahaSession | null> {
  const response = await call(`/api/sessions/${encodeURIComponent(name)}`);
  if (!response || !response.ok) return null;
  try {
    return (await response.json()) as WahaSession;
  } catch {
    return null;
  }
}

/**
 * Pastikan sesi ada dan berjalan. Gateway mengembalikan QR lewat
 * `SCAN_QR_CODE`; sesi yang sudah ada tidak dibuat ulang.
 */
export async function ensureSession(name: string): Promise<WahaSession | null> {
  const existing = await getSession(name);
  if (existing) {
    if ((existing.status ?? "").toUpperCase() === "WORKING") return existing;
    const upper = (existing.status ?? "").toUpperCase();
    if (upper === "STOPPED") {
      await call(`/api/sessions/${encodeURIComponent(name)}/start`, { method: "POST" });
      return getSession(name);
    }
    if (upper === "FAILED") {
      // Sesi macet (mis. proxy sempat mati): mulai ulang agar QR keluar lagi.
      await call(`/api/sessions/${encodeURIComponent(name)}/restart`, { method: "POST" });
      return getSession(name);
    }
    return existing;
  }

  const created = await call("/api/sessions", {
    method: "POST",
    body: {
      name,
      config: {
        client: { deviceName: "ChatCuy" },
        metadata: { app: "chatcuy" }
      }
    }
  });

  if (!created || !created.ok) {
    // 422 biasanya berarti sesi sudah ada; coba baca ulang.
    const retry = await getSession(name);
    if (retry) return retry;
    return null;
  }

  return getSession(name);
}

/** Ambil QR terbaru sebagai data URL PNG. Null bila belum ada QR. */
export async function getQrImageDataUrl(name: string): Promise<string | null> {
  const url = baseUrl();
  const key = apiKey();
  if (!url || !key) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), QR_TIMEOUT_MS);

  try {
    // Gateway mengembalikan JSON { mimetype, data } berisi base64.
    // Path-nya /api/{session}/auth/qr (tanpa "sessions").
    const response = await fetch(
      `${url}/api/${encodeURIComponent(name)}/auth/qr`,
      {
        headers: { accept: "application/json", "x-api-key": key },
        signal: controller.signal
      }
    ).finally(() => clearTimeout(timer));

    if (!response.ok) return null;

    const body = (await response.json()) as { mimetype?: string; data?: string };
    if (!body?.data) return null;

    const mime = body.mimetype?.startsWith("image/") ? body.mimetype : "image/png";
    const base64 = body.data.replace(/^data:[^;]+;base64,/, "").trim();
    if (!base64) return null;

    return `data:${mime};base64,${base64}`;
  } catch {
    return null;
  }
}

/** Lepas tautan perangkat (logout) lalu hapus sesi di gateway. */
export async function removeSession(name: string): Promise<void> {
  await call(`/api/sessions/${encodeURIComponent(name)}`, { method: "DELETE" });
}

/**
 * Format nomor telepon / identitas tujuan menjadi JID WhatsApp yang tepat.
 * - Jika sudah memiliki domain (@c.us, @lid, @g.us), gunakan langsung.
 * - Format LID WhatsApp (15 digit berawalan 17 atau 43) dialihkan ke @lid.
 * - Nomor telepon umum dialihkan ke @c.us.
 */
export function toChatId(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.includes("@")) return trimmed;
  const clean = trimmed.replace(/^\+/, "");
  if (/^(17|43)\d{13}$/.test(clean)) {
    return `${clean}@lid`;
  }
  return `${clean}@c.us`;
}

/** Tampilkan status "sedang mengetik..." di WhatsApp lawan bicara. */
export async function startTyping(session: string, phone: string): Promise<boolean> {
  const chatId = toChatId(phone);
  const response = await call("/api/startTyping", {
    method: "POST",
    body: { session, chatId }
  });
  return Boolean(response?.ok);
}

/** Hentikan status mengetik di WhatsApp. */
export async function stopTyping(session: string, phone: string): Promise<boolean> {
  const chatId = toChatId(phone);
  const response = await call("/api/stopTyping", {
    method: "POST",
    body: { session, chatId }
  });
  return Boolean(response?.ok);
}

/**
 * Simulasi delay mengetik manusia sebelum pesan dikirim.
 * Mengurangi risiko pemblokiran/suspend nomor oleh anti-spam WhatsApp.
 * Durasi dihitung proporsional: panjang pesan dibagi angka pembagi kecepatan (CPS)
 * dengan batasan durasi wajar agar tidak terlalu lama.
 */
export async function simulateHumanTyping(
  session: string,
  phone: string,
  textLength = 25
): Promise<void> {
  const speedDivisor = Number(process.env.WA_TYPING_SPEED_CPS ?? 25); // ~25 karakter per detik
  const minDelay = Number(process.env.WA_TYPING_DELAY_MIN_MS ?? 600);
  const maxDelay = Number(process.env.WA_TYPING_DELAY_MAX_MS ?? 2200);

  // Nyalakan indikator typing di WhatsApp penerima
  await startTyping(session, phone);

  // Hitung durasi: panjang pesan dibagi kecepatan mengetik
  const baseDuration = (Math.max(1, textLength) / speedDivisor) * 1000;
  const jitter = Math.floor(Math.random() * 150) - 50; // variasi alami kecil
  const delayMs = Math.min(maxDelay, Math.max(minDelay, Math.round(baseDuration + jitter)));

  await new Promise(resolve => setTimeout(resolve, delayMs));
  await stopTyping(session, phone);
}

/** Kirim teks. Dipakai untuk balasan dari dashboard atau bot. */
export async function sendText(
  session: string,
  phone: string,
  text: string,
  options: { simulateTyping?: boolean } = {}
): Promise<boolean> {
  const cleanChatId = toChatId(phone);

  if (options.simulateTyping !== false) {
    await simulateHumanTyping(session, cleanChatId, text.length);
  }

  const response = await call("/api/sendText", {
    method: "POST",
    body: {
      session,
      chatId: cleanChatId,
      text
    }
  });
  return Boolean(response?.ok);
}

/** Kirim gambar via WAHA gateway. */
export async function sendImage(
  session: string,
  phone: string,
  fileUrlOrData: string,
  caption?: string,
  options: { simulateTyping?: boolean } = {}
): Promise<boolean> {
  const cleanChatId = toChatId(phone);

  if (options.simulateTyping !== false) {
    await simulateHumanTyping(session, cleanChatId, (caption ?? "").length || 15);
  }

  const response = await call("/api/sendImage", {
    method: "POST",
    body: {
      session,
      chatId: cleanChatId,
      file: {
        url: fileUrlOrData
      },
      caption: caption || undefined
    }
  });
  return Boolean(response?.ok);
}

/** Kirim berkas / video / dokumen via WAHA gateway. */
export async function sendFile(
  session: string,
  phone: string,
  fileUrlOrData: string,
  filename: string,
  caption?: string,
  options: { simulateTyping?: boolean } = {}
): Promise<boolean> {
  const cleanChatId = toChatId(phone);

  if (options.simulateTyping !== false) {
    await simulateHumanTyping(session, cleanChatId, (caption ?? "").length || 20);
  }

  const response = await call("/api/sendFile", {
    method: "POST",
    body: {
      session,
      chatId: cleanChatId,
      file: {
        url: fileUrlOrData,
        filename
      },
      caption: caption || undefined
    }
  });
  return Boolean(response?.ok);
}
