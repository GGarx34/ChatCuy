import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleButton, RegisterForm } from "@/components/register-form";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Daftar" };

export default async function DaftarPage() {
  const session = await getSession();
  if (session.authenticated) redirect("/dashboard");

  const clientId = process.env.GOOGLE_CLIENT_ID ?? null;

  return (
    <div className="stack" style={{ gap: "var(--space-xl)" }}>
      <div className="stack" style={{ gap: "var(--space-xs)" }}>
        <h2 style={{ fontSize: "var(--text-section)" }}>Buat akun ChatCuy</h2>
        <p className="label">Gratis 14 hari. Tanpa kartu kredit.</p>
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

      <RegisterForm />

      <hr className="hairline" />

      <p className="label">
        Sudah punya akun?{" "}
        <Link className="link-underline" href="/masuk">
          Masuk di sini
        </Link>
      </p>
    </div>
  );
}
