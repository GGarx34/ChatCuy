import Link from "next/link";
import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowLeft } from "@/components/icons";

export const metadata: Metadata = { title: "Kebijakan privasi" };

const SECTIONS = [
  {
    head: "Data yang kami simpan",
    body: "Nama dan email akun, nomor WhatsApp pemilik bisnis, nama dan alamat bisnis, katalog produk, data pelanggan yang kamu masukkan, isi percakapan WhatsApp, pesanan, dan riwayat pembayaran."
  },
  {
    head: "Untuk apa",
    body: "Menjalankan layanan: menerima dan membalas pesan, mencatat pesanan, memverifikasi pembayaran, dan mengirim pemberitahuan tagihan ke pemilik bisnis."
  },
  {
    head: "Siapa yang bisa melihat",
    body: "Anggota bisnis yang kamu undang, sesuai peran mereka. Staf hanya melihat data operasional. Data tiap bisnis terpisah dan tidak dapat dibaca bisnis lain."
  },
  {
    head: "Pihak ketiga",
    body: "Kami memakai layanan pengiriman email, penyedia pembayaran, dan penyimpanan basis data. Mereka hanya menerima data yang diperlukan untuk fungsinya."
  },
  {
    head: "Retensi dan hak kamu",
    body: "Setelah akun nonaktif 30 hari, data ditandai untuk penghapusan dan disimpan 30 hari lagi sebelum dihapus. Kamu dapat meminta ekspor atau penghapusan data dengan menghubungi admin ChatCuy."
  }
];

export default function PrivasiPage() {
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
              Kebijakan privasi ChatCuy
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
            <Link className="btn" data-variant="primary" href="/syarat">
              Baca syarat layanan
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
