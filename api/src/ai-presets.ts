/**
 * Preset kustomisasi Asisten AI yang dikurasi & dioptimasi hemat token oleh platform.
 *
 * - Tier Starter (non-custom): default paling irit + hanya 3 opsi dropdown hemat token
 *   (gaya dasar, panggilan, sapaan nama), sedangkan panjang/emoji/penjualan/fallback dikunci irit.
 * - Tier Growth+: semua 7 opsi dropdown aktif dengan kompilasi prompt ultra-padat.
 * - Auto-Economy: bila volume pesan AI bisnis mendekati/melewati batas harian,
 *   otomatis turun ke batas token paling rendah (LOWEST_OUTPUT_TOKENS).
 */

export const LOWEST_OUTPUT_TOKENS = 65;
export const STARTER_MAX_OUTPUT_TOKENS = 80;

export const AI_TONE_OPTIONS = [
  "ramah",
  "santai",
  "profesional",
  "ekspresif",
  "to_the_point",
  "elegan",
  "gaul_sopan"
] as const;

export const STARTER_TONE_OPTIONS = [
  "ramah",
  "santai",
  "profesional",
  "to_the_point"
] as const;

export const AI_CALLSIGN_OPTIONS = [
  "kak",
  "kakak",
  "bapak_ibu",
  "gan_sis",
  "sobat",
  "tanpa"
] as const;

export const STARTER_CALLSIGN_OPTIONS = [
  "kak",
  "bapak_ibu",
  "tanpa"
] as const;

export const AI_NAME_USAGE_OPTIONS = [
  "momen_tertentu",
  "awal_saja",
  "hindari"
] as const;

export const STARTER_NAME_USAGE_OPTIONS = [
  "awal_saja",
  "hindari"
] as const;

export const AI_LENGTH_OPTIONS = [
  "singkat",
  "ringkas",
  "terstruktur"
] as const;

export const AI_EMOJI_OPTIONS = [
  "tanpa",
  "sedikit",
  "ekspresif"
] as const;

export const AI_SALES_OPTIONS = [
  "informatif",
  "rekomendasi",
  "closing"
] as const;

export const AI_FALLBACK_OPTIONS = [
  "arahkan_admin",
  "tawarkan_katalog"
] as const;

export type AiTone = (typeof AI_TONE_OPTIONS)[number];
export type AiCallsign = (typeof AI_CALLSIGN_OPTIONS)[number];
export type AiNameUsage = (typeof AI_NAME_USAGE_OPTIONS)[number];
export type AiLength = (typeof AI_LENGTH_OPTIONS)[number];
export type AiEmoji = (typeof AI_EMOJI_OPTIONS)[number];
export type AiSalesStyle = (typeof AI_SALES_OPTIONS)[number];
export type AiFallbackStyle = (typeof AI_FALLBACK_OPTIONS)[number];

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

/** Default untuk tier Growth ke atas (seimbang & tetap irit). */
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

/** Default paling irit untuk tier Starter (non-custom) dan mode auto-hemat. */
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

function isOneOf<T extends readonly string[]>(arr: T, val: unknown): val is T[number] {
  return typeof val === "string" && (arr as readonly string[]).includes(val);
}

/** Validasi ketat JSON preset penuh (Growth ke atas). */
export function parseStrictAiPreset(raw: string): AiPresetConfig | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

    if (
      !isOneOf(AI_TONE_OPTIONS, parsed.tone) ||
      !isOneOf(AI_CALLSIGN_OPTIONS, parsed.callsign) ||
      !isOneOf(AI_NAME_USAGE_OPTIONS, parsed.name_usage) ||
      !isOneOf(AI_LENGTH_OPTIONS, parsed.length) ||
      !isOneOf(AI_EMOJI_OPTIONS, parsed.emoji) ||
      !isOneOf(AI_SALES_OPTIONS, parsed.sales) ||
      !isOneOf(AI_FALLBACK_OPTIONS, parsed.fallback)
    ) {
      return null;
    }

    return {
      v: 1,
      tone: parsed.tone,
      callsign: parsed.callsign,
      name_usage: parsed.name_usage,
      length: parsed.length,
      emoji: parsed.emoji,
      sales: parsed.sales,
      fallback: parsed.fallback
    };
  } catch {
    return null;
  }
}

/**
 * Validasi ketat JSON preset terbatas untuk tier Starter (non-custom).
 * Hanya menerima opsi hemat; field panjang/emoji/penjualan/fallback otomatis dikunci paling irit.
 */
export function parseStrictStarterAiPreset(raw: string): AiPresetConfig | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

    if (
      !isOneOf(STARTER_TONE_OPTIONS, parsed.tone) ||
      !isOneOf(STARTER_CALLSIGN_OPTIONS, parsed.callsign) ||
      !isOneOf(STARTER_NAME_USAGE_OPTIONS, parsed.name_usage)
    ) {
      return null;
    }

    return {
      v: 1,
      tone: parsed.tone,
      callsign: parsed.callsign,
      name_usage: parsed.name_usage,
      length: "singkat",
      emoji: "tanpa",
      sales: "informatif",
      fallback: "arahkan_admin"
    };
  } catch {
    return null;
  }
}

/**
 * Membaca preset efektif untuk runtime LLM.
 * - Jika `economyTier` (Starter), hanya ambil opsi Starter + kunci mode hemat.
 * - Jika `forceUltraEconomy` (batas harian tersentuh), paksa panjang=singkat & tanpa emoji.
 */
export function resolveEffectiveAiPreset(
  raw: string | null | undefined,
  opts: { economyTier?: boolean; forceUltraEconomy?: boolean } = {}
): AiPresetConfig {
  const base = opts.economyTier
    ? (raw ? parseStrictStarterAiPreset(raw.trim()) : null) ?? STARTER_DEFAULT_PRESET
    : (raw ? parseStrictAiPreset(raw.trim()) : null) ?? DEFAULT_AI_PRESET;

  if (opts.forceUltraEconomy) {
    return {
      ...base,
      name_usage: "hindari",
      length: "singkat",
      emoji: "tanpa",
      sales: "informatif"
    };
  }

  return base;
}

/** Hitung batas output max_tokens paling efisien sesuai panjang jawaban & mode hemat. */
export function resolveEffectiveMaxTokens(
  planMaxTokens: number | null | undefined,
  preset: AiPresetConfig,
  opts: { economyTier?: boolean; forceUltraEconomy?: boolean } = {}
): number {
  const planCap = Math.max(LOWEST_OUTPUT_TOKENS, Math.min(planMaxTokens ?? STARTER_MAX_OUTPUT_TOKENS, 500));

  if (opts.forceUltraEconomy) {
    return Math.min(planCap, LOWEST_OUTPUT_TOKENS);
  }

  if (opts.economyTier) {
    return Math.min(planCap, STARTER_MAX_OUTPUT_TOKENS);
  }

  const lengthCap =
    preset.length === "singkat" ? 80 :
    preset.length === "ringkas" ? 110 : 140;

  return Math.min(planCap, lengthCap);
}

// Tabel kompilasi ultra-padat (hemat ~60% input token dibanding kalimat panjang)
const TONE_COMPACT: Record<AiTone, string> = {
  ramah: "ramah",
  santai: "santai akrab sopan",
  profesional: "profesional formal",
  ekspresif: "ceria antusias",
  to_the_point: "padat langsung inti",
  elegan: "halus elegan",
  gaul_sopan: "kasual modern sopan"
};

const CALLSIGN_COMPACT: Record<AiCallsign, string> = {
  kak: "panggil Kak",
  kakak: "panggil Kakak",
  bapak_ibu: "panggil Bapak/Ibu",
  gan_sis: "panggil Gan/Sis",
  sobat: "panggil Sobat",
  tanpa: "tanpa panggilan"
};

const NAME_COMPACT: Record<AiNameUsage, string> = {
  momen_tertentu: "nama hanya saat awal/konfirmasi/penutup",
  awal_saja: "nama maks 1x di awal",
  hindari: "jangan sebut nama"
};

const LENGTH_COMPACT: Record<AiLength, string> = {
  singkat: "1-2 kalimat",
  ringkas: "2-3 kalimat",
  terstruktur: "poin maks 3 baris"
};

const EMOJI_COMPACT: Record<AiEmoji, string> = {
  tanpa: "tanpa emoji",
  sedikit: "maks 1 emoji",
  ekspresif: "maks 2 emoji"
};

const SALES_COMPACT: Record<AiSalesStyle, string> = {
  informatif: "jawab lugas",
  rekomendasi: "saran alternatif jika habis",
  closing: "tutup dgn ajakan 'pesan <SKU> <jml>' ringan"
};

const FALLBACK_COMPACT: Record<AiFallbackStyle, string> = {
  arahkan_admin: "luar katalog->alihkan ke admin",
  tawarkan_katalog: "luar katalog->ke admin & sarankan ketik 'katalog'"
};

/** Kompilasi gaya bicara super-padat (~22-35 token). */
export function compileAiPresetPrompt(
  preset: AiPresetConfig,
  isOngoingConversation: boolean
): string {
  const segments = [
    `ID`,
    TONE_COMPACT[preset.tone],
    CALLSIGN_COMPACT[preset.callsign],
    NAME_COMPACT[preset.name_usage],
    LENGTH_COMPACT[preset.length],
    EMOJI_COMPACT[preset.emoji],
    SALES_COMPACT[preset.sales],
    FALLBACK_COMPACT[preset.fallback]
  ];

  if (isOngoingConversation) {
    segments.push("LANJUTAN: dilarang ulang Halo/nama, langsung jawab inti");
  }

  return segments.join(" | ");
}
