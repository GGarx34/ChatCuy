import Link from "next/link";
import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowLeft } from "@/components/icons";

export const metadata: Metadata = { title: "Syarat layanan" };

/* Ringkasan syarat. Bukan nasihat hukum. Ganti dengan versi final sebelum
   dipakai ke publik, dan catat tanggal berlakunya. */

const SECTIONS = [
  {
    head: "1. Akun",
    body: "Kamu bertanggung jawab menjaga kerahasiaan password dan seluruh aktivitas yang terjadi di akun bisnismu. Satu akun boleh menjadi anggota beberapa bisnis."
  },
  {
    head: "2. Langganan dan pembayaran",
    body: "Trial berjalan 14 hari. Setelah periode berbayar berakhir, layanan masuk masa tenggang 24 jam, lalu dinonaktifkan sementara. Data tidak dihapus selama masa tenggang. Setelah 30 hari nonaktif, data ditandai untuk penghapusan dan disimpan 30 hari lagi sebelum penghapusan manual oleh admin."
  },
  {
    head: "3. Isi dan data pelanggan",
    body: "Data pelanggan yang kamu masukkan tetap milikmu. Kami menyimpannya untuk menjalankan layanan dan tidak menjualnya. Kamu bertanggung jawab memiliki dasar yang sah untuk menghubungi pelanggan lewat WhatsApp."
  },
  {
    head: "4. Penggunaan yang dilarang",
    body: "Dilarang memakai ChatCuy untuk spam, penipuan, penjualan barang ilegal, atau mengirim pesan massal tanpa persetujuan penerima."
  },
  {
    head: "5. Penghentian",
    body: "Kamu boleh berhenti kapan saja dengan membatalkan langganan. Kami boleh menonaktifkan akun yang melanggar syarat ini, dengan pemberitahuan lewat email terdaftar."
  }
];

export default function SyaratPage() {
  return (
    <div className="app-frame">
      <header className="app-topbar">
        <div className="shell" style={{ paddingBlock: "var(--space-md)" }}>
          <div className="spread">
            <Brand href="/" variant="landscape" size={26} />
            <div className="row" style={{ gap: "var(--space-sm)" }}>
              <ThemeToggle />
              <Link className="btn" data-variant="ghost" data-size="sm" href="/">
                Beranda
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main id="konten" className="shell" style={{ paddingBlock: "var(--space-3xl)" }}>
        <div className="stack" style={{ gap: "var(--space-2xl)", maxWidth: 760 }}>
          <div className="stack" style={{ gap: "var(--space-sm)" }}>
            <Link className="btn" data-size="sm" data-variant="ghost" href="/">
              <ArrowLeft size={16} /> Kembali
            </Link>
            <h1 style={{ fontSize: "clamp(30px, 4vw, 44px)", marginTop: "var(--space-sm)" }}>
              Syarat layanan ChatCuy
            </h1>
            <p className="label">
              Berlaku sejak 13 November 2026. Ringkasan ini belum ditinjau penasihat hukum.
            </p>
          </div>

          <article className="card">
            <div className="card__body stack" style={{ gap: "var(--space-xl)" }}>
              {SECTIONS.map(section => (
                <section key={section.head} className="stack" style={{ gap: "var(--space-sm)" }}>
                  <h2 style={{ fontSize: "var(--text-title)" }}>{section.head}</h2>
                  <p style={{ color: "var(--color-ink-2)" }}>{section.body}</p>
                </section>
              ))}
            </div>
          </article>

          <div className="row">
            <Link className="btn" data-variant="primary" href="/privasi">
              Baca kebijakan privasi
            </Link>
            <Link className="btn" data-variant="outline" href="/masuk">
              Masuk
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
