"use client";

import Link from "next/link";
import { useState } from "react";
import {
  buildPreviewReplies,
  CALLSIGN_CHOICES,
  EMOJI_CHOICES,
  FALLBACK_CHOICES,
  LENGTH_CHOICES,
  NAME_USAGE_CHOICES,
  parseAiPresetOrDefault,
  SALES_CHOICES,
  STARTER_CALLSIGN_VALUES,
  STARTER_NAME_VALUES,
  STARTER_TONE_VALUES,
  TONE_CHOICES,
  type AiPresetConfig
} from "@/lib/ai-presets";

type Props = {
  businessId: string;
  initialRaw: string | null | undefined;
  disabled?: boolean;
  economyOnly?: boolean;
  maxAiTokens: number;
};

export function AiPresetSelector({
  businessId,
  initialRaw,
  disabled,
  economyOnly = false,
  maxAiTokens
}: Props) {
  const [preset, setPreset] = useState<AiPresetConfig>(() =>
    parseAiPresetOrDefault(initialRaw, economyOnly)
  );
  const preview = buildPreviewReplies(preset);

  const toneOptions = economyOnly
    ? TONE_CHOICES.filter(o => STARTER_TONE_VALUES.includes(o.value))
    : TONE_CHOICES;
  const callsignOptions = economyOnly
    ? CALLSIGN_CHOICES.filter(o => STARTER_CALLSIGN_VALUES.includes(o.value))
    : CALLSIGN_CHOICES;
  const nameOptions = economyOnly
    ? NAME_USAGE_CHOICES.filter(o => STARTER_NAME_VALUES.includes(o.value))
    : NAME_USAGE_CHOICES;

  const effectiveOutputCap = economyOnly
    ? Math.min(maxAiTokens, 80)
    : preset.length === "singkat"
      ? Math.min(maxAiTokens, 80)
      : preset.length === "ringkas"
        ? Math.min(maxAiTokens, 110)
        : Math.min(maxAiTokens, 140);

  function update<K extends keyof AiPresetConfig>(key: K, value: AiPresetConfig[K]) {
    setPreset(prev => ({ ...prev, [key]: value }));
  }

  return (
    <div className="stack" style={{ gap: "var(--space-md)" }}>
      <input
        type="hidden"
        name="ai_custom_instructions"
        value={JSON.stringify(preset)}
      />

      <div className="form-grid">
        <label className="field">
          <span>Gaya Bahasa</span>
          <select
            className="input"
            value={preset.tone}
            onChange={e => update("tone", e.target.value as AiPresetConfig["tone"])}
            disabled={disabled}
          >
            {toneOptions.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Panggilan Pelanggan</span>
          <select
            className="input"
            value={preset.callsign}
            onChange={e => update("callsign", e.target.value as AiPresetConfig["callsign"])}
            disabled={disabled}
          >
            {callsignOptions.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Sapaan Nama Pelanggan</span>
          <select
            className="input"
            value={preset.name_usage}
            onChange={e => update("name_usage", e.target.value as AiPresetConfig["name_usage"])}
            disabled={disabled}
          >
            {nameOptions.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {!economyOnly ? (
          <>
            <label className="field">
              <span>Panjang &amp; Struktur Jawaban</span>
              <select
                className="input"
                value={preset.length}
                onChange={e => update("length", e.target.value as AiPresetConfig["length"])}
                disabled={disabled}
              >
                {LENGTH_CHOICES.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Penggunaan Emoji</span>
              <select
                className="input"
                value={preset.emoji}
                onChange={e => update("emoji", e.target.value as AiPresetConfig["emoji"])}
                disabled={disabled}
              >
                {EMOJI_CHOICES.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Gaya Penawaran &amp; Stok</span>
              <select
                className="input"
                value={preset.sales}
                onChange={e => update("sales", e.target.value as AiPresetConfig["sales"])}
                disabled={disabled}
              >
                {SALES_CHOICES.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Jika Pertanyaan di Luar Katalog</span>
              <select
                className="input"
                value={preset.fallback}
                onChange={e => update("fallback", e.target.value as AiPresetConfig["fallback"])}
                disabled={disabled}
              >
                {FALLBACK_CHOICES.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : null}
      </div>

      {economyOnly ? (
        <div
          className="card card--flat spread"
          style={{
            gap: "var(--space-md)",
            padding: "var(--space-md)",
            background: "var(--color-rail)"
          }}
        >
          <div className="stack" style={{ gap: 2 }}>
            <strong style={{ fontSize: "var(--text-sm)" }}>Mode Hemat Token Aktif (Paket Starter)</strong>
            <span className="label" style={{ fontSize: "var(--text-xs)" }}>
              Panjang jawaban dikunci 1–2 kalimat tanpa emoji (maks. {effectiveOutputCap} token) agar hemat kuota.
              Upgrade ke Growth untuk 7 opsi lengkap termasuk gaya penawaran &amp; rekomendasi stok.
            </span>
          </div>
          <Link className="btn" data-variant="outline" data-size="sm" href={`/dashboard/${businessId}/langganan`}>
            Upgrade paket
          </Link>
        </div>
      ) : null}

      {/* Preview contoh balasan langsung */}
      <div
        className="card card--flat stack"
        style={{
          gap: "var(--space-sm)",
          padding: "var(--space-md)",
          background: "var(--color-paper-2)"
        }}
      >
        <div className="spread">
          <span className="label" style={{ fontWeight: 600 }}>
            Pratinjau Gaya Balasan AI
          </span>
          <span className="label" style={{ fontSize: "var(--text-xs)" }}>
            Efektif maks. ~{effectiveOutputCap} token · auto-hemat 65 token saat trafik padat
          </span>
        </div>

        <div className="stack" style={{ gap: "var(--space-xs)", fontSize: "var(--text-sm)" }}>
          <div
            style={{
              padding: "var(--space-sm) var(--space-md)",
              borderRadius: "var(--radius-input)",
              background: "var(--wa-bubble-out)",
              color: "var(--color-ink)",
              whiteSpace: "pre-line"
            }}
          >
            <span className="label" style={{ display: "block", fontSize: 11, marginBottom: 2 }}>
              Pesan pembuka (momen sapaan):
            </span>
            {preview.first}
          </div>

          <div
            style={{
              padding: "var(--space-sm) var(--space-md)",
              borderRadius: "var(--radius-input)",
              background: "var(--color-card)",
              border: "var(--rule-hair) solid var(--color-rule)",
              color: "var(--color-ink)",
              whiteSpace: "pre-line"
            }}
          >
            <span className="label" style={{ display: "block", fontSize: 11, marginBottom: 2 }}>
              Balasan lanjutan (otomatis tanpa ulang nama):
            </span>
            {preview.followup}
          </div>
        </div>
      </div>
    </div>
  );
}
