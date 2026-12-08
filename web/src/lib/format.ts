/** Format rupiah tanpa Intl locale supaya hasil build identik di server dan klien. */
export function rupiah(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "-";
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  const digits = Math.abs(rounded).toString();
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ".";
    out += digits[i];
  }
  return `${sign}Rp${out}`;
}

export function angka(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "-";
  const sign = value < 0 ? "-" : "";
  const digits = Math.abs(Math.round(value)).toString();
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ".";
    out += digits[i];
  }
  return `${sign}${out}`;
}

/** Semua waktu ditampilkan dalam WIB apa pun zona server. */
export function waktu(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";

  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const bulan = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
  ][wib.getUTCMonth()];
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${dd} ${bulan} ${wib.getUTCFullYear()} ${hh}:${mm} WIB`;
}

export function tanggal(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const bulan = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
  ][wib.getUTCMonth()];
  return `${dd} ${bulan} ${wib.getUTCFullYear()}`;
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
  draft: "Draf",
  pending: "Menunggu",
  confirmed: "Dikonfirmasi",
  processing: "Diproses",
  completed: "Selesai",
  cancelled: "Dibatalkan"
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  unpaid: "Belum dibayar",
  reported: "Menunggu verifikasi",
  verified: "Lunas",
  rejected: "Ditolak",
  not_required: "Tanpa pembayaran"
};

export const BILLING_LABEL: Record<string, string> = {
  trialing: "Trial",
  active: "Aktif",
  grace: "Masa tenggang",
  suspended: "Nonaktif",
  scheduled_for_deletion: "Dijadwalkan hapus",
  cancelled: "Dibatalkan"
};

export const METHOD_LABEL: Record<string, string> = {
  bank_transfer: "Transfer bank",
  qris: "QRIS",
  cod: "COD",
  cash: "Tunai",
  other: "Lainnya"
};

export const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  staff: "Staf"
};

/** Nomor telepon E.164 untuk tampilan: +6281234567890. */
export function phone(value: string): string {
  return value.startsWith("+") ? value : `+${value}`;
}

/**
 * Deteksi apakah pengidentifikasi merupakan WhatsApp LID (Linked Identity).
 * Berformat 14-16 digit angka (umumnya diawali 17 atau 43) atau berakhiran @lid.
 */
export function isWhatsAppLid(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.endsWith("@lid") || trimmed.includes("@lid")) return true;
  if (/^(17|43)\d{12,16}$/.test(trimmed)) return true;
  return false;
}

/**
 * Memformat nama tampilan pelanggan secara aman.
 * Jika nama profil WhatsApp ada dan bukan LID, gunakan nama tersebut.
 * Jika tidak ada nama tetapi nomor asli ada (bukan LID), gunakan nomor telepon.
 * Jangan pernah menampilkan deretan angka LID ke antarmuka pengguna.
 */
export function formatCustomerName(name: string | null | undefined, phone: string | null | undefined): string {
  const cleanName = name?.trim();
  if (cleanName && !isWhatsAppLid(cleanName)) {
    return cleanName;
  }
  const cleanPhone = phone?.trim();
  if (cleanPhone && !isWhatsAppLid(cleanPhone)) {
    return cleanPhone.startsWith("+") ? cleanPhone : `+${cleanPhone}`;
  }
  return "Pelanggan WhatsApp";
}

/**
 * Format nomor telepon pelanggan untuk tampilan.
 * Jika nomor berupa LID atau tidak valid, kembalikan null agar tidak merusak tampilan.
 */
export function formatCustomerPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const clean = phone.trim();
  if (isWhatsAppLid(clean)) return null;
  return clean.startsWith("+") ? clean : `+${clean}`;
}

/** Ringkasan template bawaan default AI toko sebelum dikustomisasi */
export const DEFAULT_STORE_AI_PROMPT =
  "Gaya ramah & hangat dengan panggilan 'Kak'. Nama pelanggan hanya disebut pada momen tertentu (sapaan awal, konfirmasi pesanan, atau penutup) agar tidak terasa berulang. " +
  "Jawaban ringkas 2–3 kalimat berdasarkan katalog, harga, dan stok resmi toko, dengan rekomendasi alternatif bila stok habis.";

