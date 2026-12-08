"use client";

import { useState } from "react";
import Link from "next/link";
import type { Plan } from "@/lib/types";
import { rupiah } from "@/lib/format";
import { ArrowRight, Check } from "@/components/icons";
import { Alert } from "@/components/alert";

export function PricingSection({ plans }: { plans: Plan[] }) {
  const [interval, setInterval] = useState<"month" | "year">("month");

  const monthly = plans.filter(plan => plan.billing_interval === "month");
  const yearlyMap = new Map(
    plans.filter(plan => plan.billing_interval === "year").map(plan => [plan.name, plan])
  );

  if (monthly.length === 0) {
    return (
      <Alert tone="warning">
        Daftar paket belum dapat dimuat saat ini. Silakan muat ulang halaman.
      </Alert>
    );
  }

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      {/* Toggle Bulanan / Tahunan */}
      <div className="row" style={{ gap: "var(--space-md)", alignItems: "center" }}>
        <div className="ui-window__tabs" role="tablist" aria-label="Pilih periode tagihan">
          <button
            type="button"
            role="tab"
            aria-selected={interval === "month"}
            data-active={interval === "month" || undefined}
            className="ui-window__tab"
            onClick={() => setInterval("month")}
          >
            Tagihan Bulanan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={interval === "year"}
            data-active={interval === "year" || undefined}
            className="ui-window__tab"
            onClick={() => setInterval("year")}
          >
            Tagihan Tahunan
          </button>
        </div>
        <span className="tag" data-tone="live">
          Hemat hingga 17% untuk tahunan
        </span>
      </div>

      <div className="price-grid">
        {monthly.map((mPlan, index) => {
          const yPlan = yearlyMap.get(mPlan.name);
          const activePlan = interval === "year" && yPlan ? yPlan : mPlan;
          const isGrowth =
            mPlan.code.includes("growth") || mPlan.name.toLowerCase().includes("growth");
          const featured = isGrowth || (monthly.length >= 3 ? index === 1 : index === 0);
          const savings = yPlan
            ? Math.round((1 - yPlan.price_idr / (mPlan.price_idr * 12)) * 100)
            : 0;

          return (
            <article
              key={mPlan.code}
              className="price"
              data-featured={featured || undefined}
            >
              <div className="stack" style={{ gap: "var(--space-md)" }}>
                <div className="spread">
                  <div className="stack" style={{ gap: 2 }}>
                    <h3 style={{ fontSize: "var(--text-title)" }}>{mPlan.name}</h3>
                    <span className="label">
                      {interval === "year" && yPlan ? "Ditagih sekali setahun" : "Fleksibel per bulan"}
                    </span>
                  </div>
                  {featured ? (
                    <span className="badge" data-tone="accent">Paling populer</span>
                  ) : null}
                </div>

                <div className="stack" style={{ gap: 4 }}>
                  <div className="row" style={{ gap: 6, alignItems: "baseline" }}>
                    <span className="price__amount">{rupiah(activePlan.price_idr)}</span>
                    <span className="label">
                      / {interval === "year" && yPlan ? "tahun" : "bulan"}
                    </span>
                  </div>
                  {yPlan && savings > 0 ? (
                    <span className="label" style={{ color: "var(--color-live-ink)", fontWeight: 500 }}>
                      {interval === "year"
                        ? `Setara ${rupiah(Math.round(yPlan.price_idr / 12))}/bln · hemat ${savings}%`
                        : `Atau ${rupiah(yPlan.price_idr)}/tahun (hemat ${savings}%)`}
                    </span>
                  ) : null}
                </div>

                <ul className="price__list">
                  <li>
                    <span className="price__check"><Check size={15} /></span>
                    <span>Hingga <strong className="fig">{mPlan.product_limit}</strong> produk aktif</span>
                  </li>
                  <li>
                    <span className="price__check"><Check size={15} /></span>
                    <span>Hingga <strong className="fig">{mPlan.staff_limit}</strong> akun staf</span>
                  </li>
                  <li>
                    <span className="price__check"><Check size={15} /></span>
                    <span><strong className="fig">{mPlan.whatsapp_account_limit}</strong> nomor WhatsApp toko</span>
                  </li>
                  <li>
                    <span className="price__check"><Check size={15} /></span>
                    <span>Kuota balasan AI hingga <strong className="fig">{mPlan.ai_max_tokens ?? 120}</strong> token/pesan</span>
                  </li>
                  <li>
                    <span className="price__check"><Check size={15} /></span>
                    <span>
                      {mPlan.ai_custom_prompt_allowed
                        ? "Kustomisasi template gaya bicara AI (7 opsi)"
                        : "Template gaya bicara AI hemat token (3 opsi dasar)"}
                    </span>
                  </li>
                  <li>
                    <span className="price__check"><Check size={15} /></span>
                    <span>Uji coba gratis 14 hari penuh</span>
                  </li>
                </ul>
              </div>

              <Link
                className="btn"
                data-variant={featured ? "primary" : "outline"}
                href="/daftar"
                style={{ width: "100%" }}
              >
                Mulai gratis 14 hari
                <ArrowRight size={15} />
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}
