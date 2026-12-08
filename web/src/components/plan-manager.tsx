"use client";

import { useState } from "react";
import { rupiah, angka } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { updatePlatformPlanAction } from "@/app/platform-actions";
import { Sparkles, Bot, Check } from "@/components/icons";

export type ManageablePlan = {
  code: string;
  name: string;
  billing_interval: "month" | "year" | string;
  price_idr: number;
  product_limit: number;
  staff_limit: number;
  whatsapp_account_limit: number;
  ai_max_tokens?: number;
  ai_custom_prompt_allowed?: boolean;
};

export function PlanManager({ plans }: { plans: ManageablePlan[] }) {
  const [selectedCode, setSelectedCode] = useState<string>(plans[0]?.code ?? "");
  const selectedPlan = plans.find(p => p.code === selectedCode) ?? plans[0];

  if (!selectedPlan) return null;

  return (
    <div className="card card--flat stack" style={{ gap: "var(--space-lg)" }}>
      <div className="card__head">
        <div className="stack" style={{ gap: 2 }}>
          <h2 style={{ fontSize: "var(--text-title)" }}>Konfigurasi Batas Paket & Asisten AI</h2>
          <span className="label">
            Atur kuota token output AI, izin custom prompt, dan batas entitas per tier.
          </span>
        </div>
      </div>

      <div className="card__body stack" style={{ gap: "var(--space-lg)" }}>
        <div className="row" style={{ gap: "var(--space-xs)", flexWrap: "wrap" }}>
          {plans.map(p => {
            const active = p.code === selectedCode;
            return (
              <button
                key={p.code}
                type="button"
                onClick={() => setSelectedCode(p.code)}
                className="btn"
                data-variant={active ? "primary" : "outline"}
                data-size="sm"
              >
                {p.name} ({p.billing_interval === "year" ? "Thn" : "Bln"})
              </button>
            );
          })}
        </div>

        <ActionForm
          key={selectedPlan.code}
          action={updatePlatformPlanAction.bind(null, selectedPlan.code)}
          submitLabel={`Simpan Pengaturan Paket ${selectedPlan.name}`}
          variant="primary"
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))",
              gap: "var(--space-md)"
            }}
          >
            <label className="stack" style={{ gap: "var(--space-xs)" }}>
              <span className="label" style={{ fontWeight: 600 }}>Nama Tampilan Paket</span>
              <input
                name="name"
                type="text"
                className="input"
                defaultValue={selectedPlan.name}
                required
              />
            </label>

            <label className="stack" style={{ gap: "var(--space-xs)" }}>
              <span className="label" style={{ fontWeight: 600 }}>Harga (IDR)</span>
              <input
                name="price_idr"
                type="number"
                className="input"
                defaultValue={selectedPlan.price_idr}
                required
                min={0}
              />
            </label>

            <label className="stack" style={{ gap: "var(--space-xs)" }}>
              <span className="label" style={{ fontWeight: 600 }}>Batas Produk</span>
              <input
                name="product_limit"
                type="number"
                className="input"
                defaultValue={selectedPlan.product_limit}
                required
                min={1}
              />
            </label>

            <label className="stack" style={{ gap: "var(--space-xs)" }}>
              <span className="label" style={{ fontWeight: 600 }}>Batas Staf</span>
              <input
                name="staff_limit"
                type="number"
                className="input"
                defaultValue={selectedPlan.staff_limit}
                required
                min={0}
              />
            </label>

            <label className="stack" style={{ gap: "var(--space-xs)" }}>
              <span className="label" style={{ fontWeight: 600 }}>Batas Nomor WhatsApp</span>
              <input
                name="whatsapp_account_limit"
                type="number"
                className="input"
                defaultValue={selectedPlan.whatsapp_account_limit}
                required
                min={1}
              />
            </label>

            <label className="stack" style={{ gap: "var(--space-xs)" }}>
              <span className="label" style={{ fontWeight: 600 }}>Batas Token Output AI</span>
              <input
                name="ai_max_tokens"
                type="number"
                className="input"
                defaultValue={selectedPlan.ai_max_tokens ?? 120}
                required
                min={50}
                max={1000}
              />
              <span className="label" style={{ fontSize: "var(--text-xs)" }}>
                Rekomendasi: 120 token (~25-35 kata) untuk Starter, 250-500 untuk Growth.
              </span>
            </label>
          </div>

          <div
            className="card card--flat"
            style={{
              padding: "var(--space-md)",
              background: "var(--color-rail)",
              borderRadius: "var(--radius-input)",
              marginTop: "var(--space-sm)"
            }}
          >
            <label className="row" style={{ gap: "var(--space-sm)", cursor: "pointer", alignItems: "flex-start" }}>
              <input
                type="checkbox"
                name="ai_custom_prompt_allowed"
                value="true"
                defaultChecked={Boolean(selectedPlan.ai_custom_prompt_allowed)}
                style={{ marginTop: 3 }}
              />
              <div className="stack" style={{ gap: 2 }}>
                <span style={{ fontWeight: 600, fontSize: "var(--text-sm)" }}>
                  Izinkan Custom Prompt AI (Instruksi Toko Khusus)
                </span>
                <span className="label" style={{ fontSize: "var(--text-xs)" }}>
                  Jika dicentang, pengguna paket ini dapat mengisi prompt khusus hingga 250 kata di dashboard profil toko. Jika tidak dicentang, bot memakai instruksi baku hemat sistem.
                </span>
              </div>
            </label>
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
