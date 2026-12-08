/**
 * Kirim pesan WhatsApp lewat gateway WAHA.
 * Belum dipakai untuk produksi; hanya aktif bila env diisi.
 * Kegagalan kirim tidak boleh menggagalkan request bisnis.
 */

const TIMEOUT_MS = 8000;

export function whatsappConfigured(): boolean {
  return Boolean(process.env.WAHA_BASE_URL && process.env.WAHA_API_KEY);
}

export async function sendWhatsAppText(
  phone: string,
  text: string
): Promise<boolean> {
  const baseUrl = process.env.WAHA_BASE_URL;
  const apiKey = process.env.WAHA_API_KEY;
  const session = process.env.WAHA_SESSION ?? "default";

  if (!baseUrl || !apiKey) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/sendText`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey
      },
      body: JSON.stringify({
        session,
        chatId: `${phone.replace(/^\+/, "")}@c.us`,
        text
      }),
      signal: controller.signal
    }).finally(() => clearTimeout(timer));

    return response.ok;
  } catch {
    return false;
  }
}
