import Link from "next/link";
import { rupiah } from "@/lib/format";
import { api } from "@/lib/api";
import type { Plan } from "@/lib/types";
import { Brand } from "@/components/brand";
import { MarketingNav } from "@/components/marketing-nav";
import { WhatsAppShowcase } from "@/components/whatsapp-showcase";
import { PricingSection } from "@/components/pricing-section";
import { ArrowRight, Check } from "@/components/icons";

export const metadata = {
  title: "ChatCuy — Inbox, Katalog, dan Pesanan WhatsApp untuk Toko",
  description:
    "Terima pesanan langsung di ruang chat WhatsApp, kunci stok dari katalog, dan bagi antrean pesan ke beberapa admin dalam satu layar."
};

async function plans(): Promise<Plan[]> {
  const result = await api<{ plans: Plan[] }>({ path: "/billing/plans", forwardSession: false });
  return result.ok ? result.data.plans : [];
}

const COMPARISON = [
  {
    need: "Balas chat di luar jam jaga",
    manual: "Menunggu admin memegang ponsel toko esok pagi",
    chatcuy: "Dijawab otomatis dalam hitungan detik sesuai jam buka dan stok aktif"
  },
  {
    need: "Harga, varian, dan sisa stok",
    manual: "Cek rak manual, rawan salah sebut barang kosong",
    chatcuy: "Ditarik langsung dari database produk; stok terpotong saat dipesan"
  },
  {
    need: "Checkout & pembayaran pelanggan",
    manual: "Ketik ulang nomor rekening dan hitung total secara manual",
    chatcuy: "Tagihan #CC, gambar QRIS, dan unggah bukti selesai di ruang chat WA"
  },
  {
    need: "Kerja tim lebih dari satu admin",
    manual: "Oper-operan ponsel atau chat pelanggan tertimpa",
    chatcuy: "Satu nomor dibuka bersama dengan peran Pemilik, Admin, dan Staf"
  },
  {
    need: "Rekap bukti transfer",
    manual: "Tercampur di galeri foto ponsel toko",
    chatcuy: "Menempel rapi di halaman detail masing-masing nomor pesanan"
  }
];

const FAQS = [
  {
    q: "Apakah pelanggan harus membuka link web lain untuk belanja?",
    a: "Tidak. Pelanggan cukup mengetik katalog, memesan kode barang, menerima gambar QRIS, dan mengirim foto bukti bayar langsung di dalam chat WhatsApp mereka."
  },
  {
    q: "Apakah nomor WhatsApp toko saya aman dipakai bersama asisten otomatis?",
    a: "Sistem mengirim tanda sedang mengetik dan jeda wajar seperti manusia, serta hanya membalas pesan pelanggan yang masuk—bukan mengirim pesan promosi massal."
  },
  {
    q: "Apakah asisten AI bisa salah menyebut harga produk?",
    a: "Tidak. Angka harga, varian, jam buka, dan ketersediaan stok diambil langsung dari tabel katalog toko Anda. Jika produk tidak ada, asisten menyampaikan apa adanya."
  },
  {
    q: "Bagaimana jika admin ingin mengambil alih percakapan?",
    a: "Buka menu Pesan di dashboard lalu balas langsung. Begitu staf mengirim balasan manual, asisten otomatis menahan diri pada pelanggan tersebut."
  },
  {
    q: "Apakah perlu kartu kredit untuk mencoba 14 hari?",
    a: "Tidak perlu. Buat akun, hubungkan nomor toko lewat pindai kode QR, isi produk pertama, dan langsung uji pesanan dari WhatsApp."
  }
];

export default async function BerandaPage() {
  const available = await plans();
  const monthly = available.filter(plan => plan.billing_interval === "month");
  const startingPrice = monthly[0] ? rupiah(monthly[0].price_idr) : null;

  return (
    <div>
      <MarketingNav />

      <main id="konten">
        {/* 1. HERO (split + real live product UI) */}
        <section className="hero" data-enter="">
          <div className="shell hero__grid">
            <div className="hero__copy">
              <span className="eyebrow">Inbox &amp; kasir WhatsApp multi-admin</span>

              <h1 className="hero__title">
                Terima pesanan dan bukti bayar langsung di ruang chat WhatsApp.
              </h1>

              <p className="hero__lede">
                Hubungkan satu nomor toko untuk seluruh staf. Pelanggan cek katalog, pesan barang,
                terima QRIS, dan kirim bukti transfer tanpa keluar dari WhatsApp—semua stok dan
                pesanan tercatat rapi di dashboard.
              </p>

              <div className="action-row">
                <Link className="btn" data-variant="primary" data-size="lg" href="/daftar">
                  Coba gratis 14 hari
                  <ArrowRight size={16} />
                </Link>
                <Link className="btn" data-variant="outline" data-size="lg" href="#cara-kerja">
                  Lihat alur pesanan
                </Link>
              </div>

              <ul className="hero__facts">
                <li>
                  <Check size={15} />
                  <span>Tanpa kartu kredit</span>
                </li>
                <li>
                  <Check size={15} />
                  <span>Checkout murni di chat WA</span>
                </li>
                <li>
                  <Check size={15} />
                  <span>{startingPrice ? `Mulai ${startingPrice}/bulan` : "Siap dipakai tim"}</span>
                </li>
              </ul>
            </div>

            <div className="hero__media">
              <WhatsAppShowcase />
            </div>
          </div>
        </section>

        {/* 2. FITUR UTAMA (Lit-panel cards dengan fragmen UI nyata) */}
        <section id="fitur" className="section section--tint">
          <div className="shell">
            <div className="section__head">
              <span className="eyebrow">Operasional harian</span>
              <h2>Satu sistem untuk chat, stok produk, dan verifikasi mutasi.</h2>
              <p>
                Setiap bagian saling terhubung: saat pesanan dibuat lewat chat, stok gudang otomatis
                berkurang dan antrean verifikasi admin langsung bertambah.
              </p>
            </div>

            <div className="feature-grid">
              <article className="lit-card">
                <div className="lit-card__panel" aria-hidden="true">
                  <div className="frag-row">
                    <span><strong>KOPI-500</strong> · Kopi Susu 500ml</span>
                    <span className="badge" data-tone="live">Stok 14</span>
                  </div>
                  <div className="frag-row">
                    <span className="label">Perintah WA: <code className="fig">pesan KOPI-500 2</code></span>
                    <strong className="fig">Rp 64.000</strong>
                  </div>
                </div>
                <div className="lit-card__body">
                  <h3>Katalog &amp; stok terkunci</h3>
                  <p>
                    Asisten membaca harga, varian, dan sisa stok langsung dari database toko. Setiap
                    perubahan stok menyimpan riwayat dan penanggung jawab.
                  </p>
                </div>
              </article>

              <article className="lit-card">
                <div className="lit-card__panel" aria-hidden="true">
                  <div className="frag-row">
                    <span className="fig"><strong>#CC-20261201-4821</strong></span>
                    <span className="badge" data-tone="notice">Bukti dikirim</span>
                  </div>
                  <div className="frag-row">
                    <span className="label">QRIS toko + foto resi transfer</span>
                    <span className="badge" data-tone="live">Terima 1-klik</span>
                  </div>
                </div>
                <div className="lit-card__body">
                  <h3>Verifikasi pembayaran cepat</h3>
                  <p>
                    Gambar QRIS dikirim otomatis ke pelanggan. Foto bukti transfer muncul di halaman
                    pesanan untuk diterima atau ditolak sekali klik.
                  </p>
                </div>
              </article>

              <article className="lit-card">
                <div className="lit-card__panel" aria-hidden="true">
                  <div className="frag-row">
                    <span>Andi (Pemilik)</span>
                    <span className="badge">Akses penuh</span>
                  </div>
                  <div className="frag-row">
                    <span>Maya &amp; Riko (Staf shift)</span>
                    <span className="badge" data-tone="live">Balas &amp; pesanan</span>
                  </div>
                </div>
                <div className="lit-card__body">
                  <h3>Satu nomor, banyak admin</h3>
                  <p>
                    Bagi giliran jaga tanpa oper ponsel. Tetapkan batas izin antara pemilik, admin
                    operasional, dan staf balas pesan.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 3. CARA KERJA (Split teks + Diagram alur SVG bertoken tunggal) */}
        <section id="cara-kerja" className="section">
          <div className="shell flow-split">
            <div className="stack" style={{ gap: "var(--space-lg)" }}>
              <div className="stack" style={{ gap: "var(--space-xs)" }}>
                <span className="eyebrow">Alur transaksi</span>
                <h2 style={{ fontSize: "clamp(26px, 3vw, 36px)", lineHeight: 1.12 }}>
                  Dari chat pertama sampai barang dikirim tanpa pindah aplikasi.
                </h2>
              </div>
              <p style={{ color: "var(--color-ink-2)" }}>
                Pelanggan bertransaksi memakai format chat sederhana atau bahasa sehari-hari. Toko
                memantau pesanan dan mutasi dari web maupun ponsel.
              </p>

              <ol className="stack" style={{ gap: "var(--space-md)", margin: 0, paddingLeft: "var(--space-xl)", color: "var(--color-ink-2)", fontSize: "var(--text-sm)" }}>
                <li>
                  <strong style={{ color: "var(--color-ink)" }}>Pindai QR nomor toko.</strong> Hubungkan WhatsApp aktif dan unggah gambar QRIS pembayaran.
                </li>
                <li>
                  <strong style={{ color: "var(--color-ink)" }}>Pelanggan pesan di ruang chat.</strong> Sistem membuat kode pesanan <code className="fig">#CC-...</code>, memotong stok, dan mengirim QRIS.
                </li>
                <li>
                  <strong style={{ color: "var(--color-ink)" }}>Cek mutasi &amp; kirim kabar.</strong> Saat status pesanan diubah di dashboard, notifikasi lunas dan pengiriman terkirim otomatis ke WhatsApp pelanggan.
                </li>
              </ol>
            </div>

            <figure className="flow-diagram" style={{ margin: 0 }} aria-label="Diagram alur pesanan WhatsApp ke Dashboard Toko">
              <svg viewBox="0 0 560 270" role="img" aria-labelledby="flow-title">
                <title id="flow-title">Alur pesan pelanggan WhatsApp diproses otomatis ke katalog, pesanan, dan dashboard admin</title>
                {/* Garis penghubung dasar */}
                <path
                  d="M 155 75 L 250 135 M 155 195 L 250 135 M 370 135 L 430 75 M 370 135 L 430 195"
                  fill="none"
                  stroke="var(--color-rule-strong)"
                  strokeWidth="1.5"
                />
                {/* Garis pulsa aksen */}
                <path
                  className="flow-pulse"
                  d="M 155 75 L 250 135 M 370 135 L 430 75 M 370 135 L 430 195"
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2"
                />

                {/* Node kiri atas: Pelanggan */}
                <rect x="16" y="44" width="140" height="62" rx="10" fill="var(--color-paper-2)" stroke="var(--color-rule-strong)" />
                <text x="30" y="70" fill="var(--color-ink)" fontSize="12" fontWeight="700">Chat Pelanggan</text>
                <text x="30" y="90" fill="var(--color-muted)" fontSize="11">Tanya stok &amp; pesan</text>

                {/* Node kiri bawah: Bukti Transfer */}
                <rect x="16" y="164" width="140" height="62" rx="10" fill="var(--color-paper-2)" stroke="var(--color-rule-strong)" />
                <text x="30" y="190" fill="var(--color-ink)" fontSize="12" fontWeight="700">Foto Bukti Bayar</text>
                <text x="30" y="210" fill="var(--color-muted)" fontSize="11">Dikirim di ruang WA</text>

                {/* Hub tengah: Mesin ChatCuy */}
                <rect x="234" y="96" width="144" height="78" rx="12" fill="var(--color-accent-soft)" stroke="var(--color-accent)" strokeWidth="1.5" />
                <text x="252" y="128" fill="var(--color-accent-deep)" fontSize="13" fontWeight="700">Inti ChatCuy</text>
                <text x="252" y="147" fill="var(--color-ink-2)" fontSize="11">Katalog · AI · Stok</text>
                <text x="252" y="162" fill="var(--color-muted)" fontSize="10">Jeda ketik alami</text>

                {/* Node kanan atas: Balasan Otomatis */}
                <rect x="424" y="44" width="122" height="62" rx="10" fill="var(--color-paper-2)" stroke="var(--color-rule-strong)" />
                <text x="438" y="70" fill="var(--color-ink)" fontSize="12" fontWeight="700">Tagihan &amp; QRIS</text>
                <text x="438" y="90" fill="var(--color-muted)" fontSize="11">Balas ke WA</text>

                {/* Node kanan bawah: Dashboard Staf */}
                <rect x="424" y="164" width="122" height="62" rx="10" fill="var(--color-paper-2)" stroke="var(--color-rule-strong)" />
                <text x="438" y="190" fill="var(--color-ink)" fontSize="12" fontWeight="700">Inbox &amp; Pesanan</text>
                <text x="438" y="210" fill="var(--color-muted)" fontSize="11">Verifikasi 1-klik</text>
              </svg>
            </figure>
          </div>
        </section>

        {/* 4. PERBANDINGAN OPERASIONAL (Tabel bersih bertoken sistem) */}
        <section className="section section--tint">
          <div className="shell">
            <div className="section__head">
              <span className="eyebrow">Perbandingan kerja</span>
              <h2>Bedanya balas manual di ponsel dengan antrean terpusat.</h2>
            </div>

            <div className="card card--flat table-wrap">
              <table className="table table--stack">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "28%" }}>Kebutuhan toko</th>
                    <th scope="col" style={{ width: "36%" }}>Ponsel manual</th>
                    <th scope="col" style={{ width: "36%" }}>Dengan ChatCuy</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map(row => (
                    <tr key={row.need}>
                      <td data-label="Kebutuhan">
                        <strong>{row.need}</strong>
                      </td>
                      <td data-label="Manual" style={{ color: "var(--color-muted)" }}>
                        {row.manual}
                      </td>
                      <td data-label="ChatCuy">
                        <span className="row" style={{ gap: 8, alignItems: "flex-start" }}>
                          <span style={{ color: "var(--color-accent)", marginTop: 3, flexShrink: 0 }}>
                            <Check size={15} />
                          </span>
                          <span>{row.chatcuy}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 5. HARGA PAKET */}
        <section id="harga" className="section">
          <div className="shell">
            <div className="section__head">
              <span className="eyebrow">Harga transparan</span>
              <h2>Pilih paket sesuai jumlah produk dan staf toko.</h2>
              <p>
                Semua paket sudah mencakup inbox bersama, checkout WhatsApp dengan QRIS, pencatatan
                stok, dan masa uji coba gratis 14 hari.
              </p>
            </div>

            <PricingSection plans={available} />
          </div>
        </section>

        {/* 6. TANYA JAWAB (Open list tanpa kotak berulang) */}
        <section id="faq" className="section">
          <div className="shell">
            <div className="section__head">
              <span className="eyebrow">Tanya jawab</span>
              <h2>Pertanyaan sebelum menghubungkan nomor toko.</h2>
            </div>

            <dl className="faq-list">
              {FAQS.map(item => (
                <div key={item.q} className="faq-item">
                  <dt>{item.q}</dt>
                  <dd>{item.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      {/* 7. CLOSING FOOTER (CTA menyatu di permukaan penutup, bukan pita terpisah) */}
      <footer className="footer">
        <div className="shell">
          <div className="footer__cta">
            <div className="stack" style={{ gap: "var(--space-xs)", maxWidth: "54ch" }}>
              <h2 style={{ fontSize: "clamp(24px, 2.8vw, 32px)", lineHeight: 1.15 }}>
                Siap merapikan chat dan pesanan toko hari ini?
              </h2>
              <p style={{ color: "var(--color-ink-2)", fontSize: "var(--text-md)" }}>
                Daftar dalam dua menit, pindai kode QR WhatsApp toko, dan coba seluruh fitur gratis
                selama 14 hari.
              </p>
            </div>
            <div className="action-row">
              <Link className="btn" data-variant="primary" data-size="lg" href="/daftar">
                Buat akun toko
                <ArrowRight size={16} />
              </Link>
              <Link className="btn" data-variant="outline" data-size="lg" href="/masuk">
                Masuk
              </Link>
            </div>
          </div>

          <div className="footer__grid">
            <div className="stack" style={{ gap: "var(--space-sm)" }}>
              <Brand href="/" variant="landscape" size={34} />
              <p className="label" style={{ maxWidth: "42ch" }}>
                Aplikasi inbox bersama, katalog stok, dan pencatatan pesanan WhatsApp untuk toko di
                Indonesia.
              </p>
              <span className="label">© {new Date().getFullYear()} ChatCuy.</span>
            </div>

            <div className="stack" style={{ gap: "var(--space-sm)" }}>
              <strong style={{ fontSize: "var(--text-sm)" }}>Produk</strong>
              <ul className="footer__list">
                <li><Link href="/#fitur">Fitur operasional</Link></li>
                <li><Link href="/#cara-kerja">Alur pesanan</Link></li>
                <li><Link href="/#harga">Harga paket</Link></li>
                <li><Link href="/#faq">Tanya jawab</Link></li>
              </ul>
            </div>

            <div className="stack" style={{ gap: "var(--space-sm)" }}>
              <strong style={{ fontSize: "var(--text-sm)" }}>Akun &amp; Ketentuan</strong>
              <ul className="footer__list">
                <li><Link href="/daftar">Daftar uji coba 14 hari</Link></li>
                <li><Link href="/masuk">Masuk ke dashboard</Link></li>
                <li><Link href="/syarat">Syarat layanan</Link></li>
                <li><Link href="/privasi">Kebijakan privasi</Link></li>
              </ul>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
