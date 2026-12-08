import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { OnboardingForm } from "@/components/onboarding-form";
import { api } from "@/lib/api";
import { getSession, listBusinesses } from "@/lib/session";
import type { Plan } from "@/lib/types";

export const metadata: Metadata = { title: "Siapkan bisnis" };

const STEPS = [
  "Nama lengkap dan nomor WhatsApp pemilik",
  "Nama bisnis yang akan dipakai di dashboard",
  "Paket setelah masa trial 14 hari",
  "Setujui syarat layanan dan kebijakan privasi"
];

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");

  const businesses = await listBusinesses();
  if (businesses.length > 0) redirect("/dashboard");

  const planResult = await api<{ plans: Plan[] }>({ path: "/billing/plans", forwardSession: false });
  const plans = planResult.ok ? planResult.data.plans : [];

  return (
    <div className="app-frame">
      <header className="app-topbar">
        <div className="shell" style={{ paddingBlock: "var(--space-md)" }}>
          <div className="spread">
            <Brand href="/" variant="landscape" size={26} />
            <div className="row" style={{ gap: "var(--space-sm)" }}>
              <span className="label hide-sm">{session.email}</span>
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <main
        id="konten"
        className="shell"
        style={{ paddingBlock: "var(--space-3xl)", maxWidth: 960 }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr)",
            gap: "var(--space-2xl)"
          }}
        >
          <div className="stack" style={{ gap: "var(--space-xs)" }}>
            <span className="eyebrow-pill">Langkah terakhir</span>
            <h1 style={{ fontSize: "clamp(28px, 3.6vw, 40px)", marginTop: "var(--space-sm)" }}>
              Siapkan bisnis kamu
            </h1>
            <p className="lede">Empat isian singkat, lalu dashboard bisa langsung dipakai.</p>
          </div>

          <div
            style={{
              display: "grid",
              gap: "var(--space-2xl)",
              alignItems: "start"
            }}
            className="hero__grid"
          >
            <aside className="card card--flat">
              <div className="card__body stack" style={{ gap: "var(--space-lg)" }}>
                <span className="nav__group" style={{ padding: 0 }}>
                  Yang perlu disiapkan
                </span>
                <ol className="stack" style={{ gap: "var(--space-md)", margin: 0, paddingLeft: 0, listStyle: "none" }}>
                  {STEPS.map((step, index) => (
                    <li key={step} className="row" style={{ alignItems: "flex-start", gap: "var(--space-md)" }}>
                      <span
                        aria-hidden="true"
                        style={{
                          display: "grid",
                          placeItems: "center",
                          width: 26,
                          height: 26,
                          flexShrink: 0,
                          borderRadius: "var(--radius-pill)",
                          background: "var(--color-accent-soft)",
                          color: "var(--color-accent-deep)",
                          fontSize: "var(--text-xs)",
                          fontWeight: 700
                        }}
                      >
                        {index + 1}
                      </span>
                      <span style={{ fontSize: "var(--text-sm)" }}>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </aside>

            <div className="card">
              <div className="card__body">
                {plans.length === 0 ? (
                  <p className="notice" data-tone="danger" role="alert">
                    Paket langganan belum tersedia. Hubungi admin ChatCuy sebelum melanjutkan.
                  </p>
                ) : (
                  <OnboardingForm plans={plans} email={session.email} />
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
