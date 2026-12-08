import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Check } from "@/components/icons";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-layout">
      <div className="auth-panel">
        <div style={{ width: "100%", maxWidth: 420, marginInline: "auto" }}>
          <div className="spread" style={{ marginBottom: "var(--space-2xl)" }}>
            <Brand href="/" variant="landscape" size={28} />
            <div className="row" style={{ gap: "var(--space-sm)" }}>
              <ThemeToggle />
              <Link className="btn" data-variant="ghost" data-size="sm" href="/">
                Beranda
              </Link>
            </div>
          </div>

          <main id="konten">{children}</main>
        </div>
      </div>

      <aside className="auth-aside" aria-label="Ringkasan produk">
        <div className="row" style={{ gap: "var(--space-sm)" }}>
          <Brand href={null} variant="square" size={44} />
          <span className="badge" data-tone="live">Checkout murni di WhatsApp</span>
        </div>
        <h2 style={{ fontSize: "clamp(24px, 2.4vw, 32px)", maxWidth: "24ch" }}>
          Satu tempat untuk inbox, katalog, pesanan, dan Asisten AI.
        </h2>
        <p className="lede" style={{ fontSize: "var(--text-md)" }}>
          Dirancang untuk toko yang melayani transaksi harian langsung di ruang chat WhatsApp.
        </p>

        <ul className="price__list" style={{ gap: "var(--space-sm)", fontSize: "var(--text-md)" }}>
          {[
            "Inbox 3-kolom bersama untuk semua admin & staf",
            "Katalog produk, varian, dan stok terkunci otomatis",
            "Tagihan bernomor #CC, gambar QRIS, dan verifikasi 1-klik",
            "Asisten AI hemat token dengan template gaya bahasa"
          ].map(item => (
            <li key={item}>
              <span className="price__check"><Check size={16} /></span>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="auth-quote">
          <p style={{ fontSize: "var(--text-md)", fontWeight: 600 }}>
            Uji coba gratis 14 hari. Tanpa kartu kredit.
          </p>
          <p className="label">
            Bisa daftar instan lewat Google atau email bisnis. Naik paket kapan saja tanpa kehilangan data.
          </p>
        </div>
      </aside>
    </div>
  );
}
