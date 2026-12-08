import type { Metadata } from "next";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Verifikasi email" };

export default async function VerifikasiPage({
  searchParams
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <div className="stack">
        <h2 style={{ fontSize: "var(--text-section)" }}>Verifikasi email</h2>
        <p className="notice" data-tone="danger" role="alert">
          Tautan tidak lengkap. Buka tautan dari email verifikasi ChatCuy.
        </p>
        <a className="btn" href="/masuk">
          Kembali ke halaman masuk
        </a>
      </div>
    );
  }

  const result = await api<{ status?: string; message?: string }>({
    path: `/auth/verify-email?token=${encodeURIComponent(token)}`,
    forwardSession: false
  });

  if (!result.ok) {
    return (
      <div className="stack">
        <h2 style={{ fontSize: "var(--text-section)" }}>Verifikasi gagal</h2>
        <p className="notice" data-tone="danger" role="alert">
          {result.message}
        </p>
        <p className="label">
          Tautan verifikasi hanya bisa dipakai sekali dan berlaku terbatas. Minta tautan baru di
          halaman masuk.
        </p>
        <a className="btn" data-variant="primary" href="/masuk">
          Ke halaman masuk
        </a>
      </div>
    );
  }

  return (
    <div className="stack">
      <h2 style={{ fontSize: "var(--text-section)" }}>Email terverifikasi</h2>
      <p className="notice" data-tone="notice" role="status">
        Akun kamu sudah aktif. Masuk untuk memulai onboarding bisnis.
      </p>
      <a className="btn" data-variant="primary" href="/masuk">
        Masuk sekarang
      </a>
    </div>
  );
}
