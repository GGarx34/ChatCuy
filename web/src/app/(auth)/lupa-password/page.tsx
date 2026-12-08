import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Lupa password" };

export default function LupaPasswordPage() {
  return (
    <div className="stack" style={{ gap: "var(--space-lg)" }}>
      <h2 style={{ fontSize: "var(--text-section)" }}>Atur ulang password</h2>
      <p className="notice" data-tone="notice">
        Pengaturan ulang password lewat email belum tersedia di versi ini. Hubungi admin ChatCuy
        untuk memulihkan akses akun.
      </p>
      <p className="label">
        Jika kamu lupa password tetapi sudah punya akun Google dengan email yang sama, masuk dengan
        password lama dulu, lalu hubungkan Google dari pengaturan akun.
      </p>
      <Link className="btn" data-variant="primary" href="/masuk">
        Kembali ke halaman masuk
      </Link>
    </div>
  );
}
