import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm, ResendForm } from "@/components/auth-forms";
import { GoogleButton } from "@/components/register-form";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Masuk" };

export default async function MasukPage() {
  const session = await getSession();

  if (session.authenticated) {
    const { listBusinesses } = await import("@/lib/session");
    const businesses = await listBusinesses();
    redirect(businesses.length === 0 ? "/onboarding" : "/dashboard");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID ?? null;

  return (
    <div className="stack" style={{ gap: "var(--space-xl)" }}>
      <div className="stack" style={{ gap: "var(--space-xs)" }}>
        <h2 style={{ fontSize: "var(--text-section)" }}>Masuk ke ChatCuy</h2>
        <p className="label">Pakai email bisnis yang sudah terdaftar.</p>
      </div>

      {clientId ? (
        <>
          <GoogleButton clientId={clientId} />

          <div className="row" style={{ gap: "var(--space-md)" }}>
            <hr className="hairline" style={{ flex: 1 }} />
            <span className="label">atau pakai email</span>
            <hr className="hairline" style={{ flex: 1 }} />
          </div>
        </>
      ) : null}

      <LoginForm />

      <hr className="hairline" />

      <div className="stack" style={{ gap: "var(--space-md)" }}>
        <p className="label">Belum punya akun?</p>
        <Link className="btn" href="/daftar">
          Buat akun baru
        </Link>
      </div>

      <hr className="hairline" />

      <ResendForm />
    </div>
  );
}
