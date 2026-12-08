"use client";

import { useActionState, useState } from "react";
import { onboardingAction, type OnboardingState } from "@/app/onboarding-actions";
import { FormButton } from "@/components/form-button";
import { rupiah } from "@/lib/format";
import type { Plan } from "@/lib/types";

const initial: OnboardingState = { error: null };

export function OnboardingForm({ plans, email }: { plans: Plan[]; email: string | null }) {
  const [state, action] = useActionState(onboardingAction, initial);
  const [plan, setPlan] = useState(plans[0]?.code ?? "");
  const [phone, setPhone] = useState("+62");

  const monthly = plans.filter(item => item.billing_interval === "month");

  return (
    <form action={action} className="stack" style={{ gap: "var(--space-xl)" }} noValidate>
      {state.error ? (
        <p className="notice" data-tone="danger" role="alert">
          {state.error}
        </p>
      ) : null}

      <fieldset
        className="stack"
        style={{ gap: "var(--space-lg)", border: 0, padding: 0, margin: 0 }}
      >
        <legend className="stack" style={{ gap: "var(--space-xs)" }}>
          <span style={{ fontSize: "var(--text-title)", fontWeight: 600 }}>Pemilik bisnis</span>
          <span className="label">Data ini dipakai untuk tagihan dan pemberitahuan.</span>
        </legend>

        <div className="field">
          <label htmlFor="full_name">Nama lengkap</label>
          <input
            className="input"
            id="full_name"
            name="full_name"
            autoComplete="name"
            minLength={2}
            maxLength={160}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="phone">Nomor WhatsApp pemilik</label>
          <input
            className="input fig"
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={event => setPhone(event.target.value.replace(/[^+0-9]/g, ""))}
            pattern="^\+[1-9][0-9]{7,14}$"
            placeholder="+6281234567890"
            required
            aria-describedby="phone-hint"
          />
          <p className="hint" id="phone-hint">
            Format internasional dimulai dengan +62, tanpa spasi atau tanda hubung.
          </p>
        </div>

        <div className="field">
          <label htmlFor="email-tampil">Email akun</label>
          <input
            className="input"
            id="email-tampil"
            value={email ?? ""}
            readOnly
            disabled
            aria-describedby="email-hint"
          />
          <p className="hint" id="email-hint">
            Email tidak dapat diubah di sini.
          </p>
        </div>
      </fieldset>

      <hr className="hairline" />

      <fieldset
        className="stack"
        style={{ gap: "var(--space-lg)", border: 0, padding: 0, margin: 0 }}
      >
        <legend className="stack" style={{ gap: "var(--space-xs)" }}>
          <span style={{ fontSize: "var(--text-title)", fontWeight: 600 }}>Bisnis</span>
          <span className="label">Bisnis pertama kamu dibuat saat onboarding selesai.</span>
        </legend>

        <div className="field">
          <label htmlFor="business_name">Nama bisnis</label>
          <input
            className="input"
            id="business_name"
            name="business_name"
            autoComplete="organization"
            minLength={2}
            maxLength={120}
            required
          />
        </div>
      </fieldset>

      <hr className="hairline" />

      <fieldset
        className="stack"
        style={{ gap: "var(--space-md)", border: 0, padding: 0, margin: 0 }}
      >
        <legend className="stack" style={{ gap: "var(--space-xs)" }}>
          <span style={{ fontSize: "var(--text-title)", fontWeight: 600 }}>Paket setelah trial</span>
          <span className="label">Trial 14 hari dimulai sekarang. Belum ada tagihan hari ini.</span>
        </legend>

        <input type="hidden" name="plan_code" value={plan} />

        <div className="stack" style={{ gap: "var(--space-sm)" }}>
          {monthly.map(item => {
            const checked = plan === item.code;
            return (
              <label
                key={item.code}
                className="plastic plan-row"
                style={{
                  ["--t" as string]: checked ? "var(--color-accent-soft)" : "var(--t-staff)",
                  padding: "var(--space-md) var(--space-lg)",
                  cursor: "pointer"
                }}
              >
                <input
                  type="radio"
                  name="plan_choice"
                  value={item.code}
                  checked={checked}
                  onChange={() => setPlan(item.code)}
                />
                <span className="stack" style={{ gap: 2 }}>
                  <strong>{item.name}</strong>
                  <span className="label">
                    {item.product_limit} produk, {item.staff_limit} staf, {item.whatsapp_account_limit} nomor WA
                  </span>
                </span>
                <span className="plan-price fig">{rupiah(item.price_idr)}/bulan</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <hr className="hairline" />

      <label className="row" style={{ alignItems: "flex-start", gap: "var(--space-sm)" }}>
        <input type="checkbox" name="terms" value="on" required style={{ marginTop: 4 }} />
        <span style={{ fontSize: "var(--text-sm)", maxWidth: "62ch" }}>
          Saya menyetujui{" "}
          <a href="/syarat" target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
            Syarat layanan
          </a>{" "}
          dan{" "}
          <a href="/privasi" target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
            Kebijakan privasi
          </a>
          .
        </span>
      </label>

      <div className="row">
        <FormButton>Mulai trial dan buka dashboard</FormButton>
        <a className="btn" data-variant="quiet" href="/masuk">
          Batal
        </a>
      </div>
    </form>
  );
}
