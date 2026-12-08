export type AiTone =
  | "ramah"
  | "santai"
  | "profesional"
  | "ekspresif"
  | "to_the_point"
  | "elegan"
  | "gaul_sopan";

export type AiCallsign = "kak" | "kakak" | "bapak_ibu" | "gan_sis" | "sobat" | "tanpa";
export type AiNameUsage = "momen_tertentu" | "awal_saja" | "hindari";
export type AiLength = "singkat" | "ringkas" | "terstruktur";
export type AiEmoji = "tanpa" | "sedikit" | "ekspresif";
export type AiSalesStyle = "informatif" | "rekomendasi" | "closing";
export type AiFallbackStyle = "arahkan_admin" | "tawarkan_katalog";

export type AiPresetConfig = {
  v: 1;
  tone: AiTone;
  callsign: AiCallsign;
  name_usage: AiNameUsage;
  length: AiLength;
  emoji: AiEmoji;
  sales: AiSalesStyle;
  fallback: AiFallbackStyle;
};

export const DEFAULT_AI_PRESET: AiPresetConfig = {
  v: 1,
  tone: "ramah",
  callsign: "kak",
  name_usage: "momen_tertentu",
  length: "ringkas",
  emoji: "sedikit",
  sales: "rekomendasi",
  fallback: "arahkan_admin"
};

/** Default paling irit untuk tier Starter (non-custom). */
export const STARTER_DEFAULT_PRESET: AiPresetConfig = {
  v: 1,
  tone: "ramah",
  callsign: "kak",
  name_usage: "awal_saja",
  length: "singkat",
  emoji: "tanpa",
  sales: "informatif",
  fallback: "arahkan_admin"
};

export const STARTER_TONE_VALUES: AiTone[] = ["ramah", "santai", "profesional", "to_the_point"];
export const STARTER_CALLSIGN_VALUES: AiCallsign[] = ["kak", "bapak_ibu", "tanpa"];
export const STARTER_NAME_VALUES: AiNameUsage[] = ["awal_saja", "hindari"];

export const TONE_CHOICES: Array<{ value: AiTone; label: string }> = [
  { value: "ramah", label: "Ramah & Hangat (Rekomendasi UMKM)" },
  { value: "santai", label: "Santai & Akrab (Kafe / Kuliner)" },
  { value: "profesional", label: "Profesional & Formal (Jasa / B2B)" },
  { value: "ekspresif", label: "Ceria & Antusias (Fashion / Gift)" },
  { value: "to_the_point", label: "Langsung ke Inti (Minim Basa-basi)" },
  { value: "elegan", label: "Elegan & Eksklusif (Butik / Skincare)" },
  { value: "gaul_sopan", label: "Kasual Modern (Gen-Z Sopan)" }
];

export const CALLSIGN_CHOICES: Array<{ value: AiCallsign; label: string }> = [
  { value: "kak", label: "Kak (Paling umum)" },
  { value: "kakak", label: "Kakak (Lebih hangat)" },
  { value: "bapak_ibu", label: "Bapak/Ibu (Formal)" },
  { value: "gan_sis", label: "Gan/Sis (Toko online kasual)" },
  { value: "sobat", label: "Sobat (Komunitas / Brand)" },
  { value: "tanpa", label: "Tanpa panggilan khusus" }
];

export const NAME_USAGE_CHOICES: Array<{ value: AiNameUsage; label: string }> = [
  { value: "momen_tertentu", label: "Momen tertentu saja (Awal, konfirmasi, penutup)" },
  { value: "awal_saja", label: "Hanya sekali di pesan pertama" },
  { value: "hindari", label: "Jangan sebut nama pelanggan" }
];

export const LENGTH_CHOICES: Array<{ value: AiLength; label: string }> = [
  { value: "singkat", label: "Sangat singkat (1–2 kalimat · hemat token)" },
  { value: "ringkas", label: "Ringkas & jelas (2–3 kalimat)" },
  { value: "terstruktur", label: "Terstruktur (poin singkat mudah dibaca)" }
];

export const EMOJI_CHOICES: Array<{ value: AiEmoji; label: string }> = [
  { value: "tanpa", label: "Tanpa emoji (bersih)" },
  { value: "sedikit", label: "Secukupnya (maks. 1–2 emoji)" },
  { value: "ekspresif", label: "Cukup ekspresif (2–3 emoji)" }
];

export const SALES_CHOICES: Array<{ value: AiSalesStyle; label: string }> = [
  { value: "informatif", label: "Informatif saja (jawab sesuai pertanyaan)" },
  { value: "rekomendasi", label: "Rekomendasi cerdas (tawarkan alternatif jika habis)" },
  { value: "closing", label: "Fokus closing halus (arahkan cara pesan)" }
];

export const FALLBACK_CHOICES: Array<{ value: AiFallbackStyle; label: string }> = [
  { value: "arahkan_admin", label: "Alihkan sopan ke admin toko" },
  { value: "tawarkan_katalog", label: "Alihkan ke admin + tawarkan lihat katalog" }
];

export function parseAiPresetOrDefault(
  raw: string | null | undefined,
  economyOnly = false
): AiPresetConfig {
  const baseDefault = economyOnly ? STARTER_DEFAULT_PRESET : DEFAULT_AI_PRESET;
  if (!raw) return baseDefault;
  try {
    const p = JSON.parse(raw) as Partial<AiPresetConfig>;
    if (economyOnly) {
      return {
        v: 1,
        tone: STARTER_TONE_VALUES.includes(p.tone as AiTone) ? (p.tone as AiTone) : STARTER_DEFAULT_PRESET.tone,
        callsign: STARTER_CALLSIGN_VALUES.includes(p.callsign as AiCallsign) ? (p.callsign as AiCallsign) : STARTER_DEFAULT_PRESET.callsign,
        name_usage: STARTER_NAME_VALUES.includes(p.name_usage as AiNameUsage) ? (p.name_usage as AiNameUsage) : STARTER_DEFAULT_PRESET.name_usage,
        length: "singkat",
        emoji: "tanpa",
        sales: "informatif",
        fallback: "arahkan_admin"
      };
    }
    return {
      v: 1,
      tone: TONE_CHOICES.some(o => o.value === p.tone) ? (p.tone as AiTone) : DEFAULT_AI_PRESET.tone,
      callsign: CALLSIGN_CHOICES.some(o => o.value === p.callsign) ? (p.callsign as AiCallsign) : DEFAULT_AI_PRESET.callsign,
      name_usage: NAME_USAGE_CHOICES.some(o => o.value === p.name_usage) ? (p.name_usage as AiNameUsage) : DEFAULT_AI_PRESET.name_usage,
      length: LENGTH_CHOICES.some(o => o.value === p.length) ? (p.length as AiLength) : DEFAULT_AI_PRESET.length,
      emoji: EMOJI_CHOICES.some(o => o.value === p.emoji) ? (p.emoji as AiEmoji) : DEFAULT_AI_PRESET.emoji,
      sales: SALES_CHOICES.some(o => o.value === p.sales) ? (p.sales as AiSalesStyle) : DEFAULT_AI_PRESET.sales,
      fallback: FALLBACK_CHOICES.some(o => o.value === p.fallback) ? (p.fallback as AiFallbackStyle) : DEFAULT_AI_PRESET.fallback
    };
  } catch {
    return baseDefault;
  }
}

export function buildPreviewReplies(preset: AiPresetConfig): { first: string; followup: string } {
  const callMap: Record<AiCallsign, string> = {
    kak: "Kak",
    kakak: "Kakak",
    bapak_ibu: "Bapak/Ibu",
    gan_sis: "Gan/Sis",
    sobat: "Sobat",
    tanpa: ""
  };
  const call = callMap[preset.callsign];
  const greetName =
    preset.name_usage === "hindari"
      ? call ? `Halo ${call}` : "Halo"
      : call ? `Halo ${call} Rina` : "Halo Rina";

  const e1 = preset.emoji === "tanpa" ? "" : " 😊";
  const e2 = preset.emoji === "ekspresif" ? " ✨" : "";

  const toneLead: Record<AiTone, string> = {
    ramah: `${greetName}! Kopi Susu 500ml masih tersedia (stok 14) dengan harga Rp 32.000.`,
    santai: `${greetName}! Kopi Susu 500ml ready ya, stok masih 14, harganya Rp 32.000.`,
    profesional: `${greetName}, terima kasih telah menghubungi kami. Kopi Susu 500ml tersedia (14 unit) seharga Rp 32.000.`,
    ekspresif: `${greetName}! Kabar baik, Kopi Susu 500ml masih ready 14 botol lho, cuma Rp 32.000!`,
    to_the_point: `${greetName}. Kopi Susu 500ml tersedia: stok 14, harga Rp 32.000.`,
    elegan: `${greetName}, dengan senang hati kami informasikan Kopi Susu 500ml tersedia (14 unit) senilai Rp 32.000.`,
    gaul_sopan: `${greetName}! Kopi Susu 500ml masih aman nih stoknya (14), harga Rp 32.000.`
  };

  const salesSuffix: Record<AiSalesStyle, string> = {
    informatif: "",
    rekomendasi: " Varian Aren dan Oat juga sedang tersedia bila ingin sekalian dicoba.",
    closing: " Mau langsung dipesan? Cukup balas: pesan KOPI-500 1."
  };

  const first =
    preset.length === "terstruktur"
      ? `${greetName}!${e1}\n• Kopi Susu 500ml: Rp 32.000 (Stok: 14)${preset.sales === "closing" ? "\n• Pesan cepat: ketik pesan KOPI-500 1" : ""}${e2}`
      : preset.length === "singkat"
        ? `${toneLead[preset.tone]}${e1}`
        : `${toneLead[preset.tone]}${salesSuffix[preset.sales]}${e1}${e2}`;

  // Balasan lanjutan: tidak mengulang "Halo" atau nama pelanggan!
  const followupCall = call ? ` ${call}` : "";
  const followup =
    preset.tone === "profesional"
      ? `Pembayaran dapat dilakukan melalui QRIS toko atau transfer bank yang aktif.${e1}`
      : `Bisa bayar lewat QRIS toko atau transfer bank ya${followupCall}. Setelah transfer, tinggal kirim fotonya di chat ini.${e1}`;

  return { first, followup };
}
