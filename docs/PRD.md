# PRD — Product Requirements Document (ChatCuy)

> Status: aktif · Diperbarui: 2026-12-08

## 1. Objective & Ringkasan Produk

**Objective:** Menghadirkan platform SaaS WhatsApp multi-tenant yang memungkinkan toko UMKM hingga bisnis berkembang melayani chat pelanggan bersama-sama, menyelesaikan transaksi QRIS sepenuhnya di ruang chat WhatsApp dengan stok real-time, menggunakan Asisten AI yang terkendali biaya tokennya, serta memberi pemilik platform kendali operasional penuh lewat `/platform`.

Pelanggan menyelesaikan belanja tanpa membuka situs eksternal: ketik `katalog` → `pesan <SKU> <qty>` → terima tagihan `#CC-YYYYMMDD-XXXX` & gambar QRIS → kirim foto bukti bayar → admin verifikasi 1-klik → notifikasi lunas otomatis.

## 2. Masalah yang Diselesaikan

- Pesan toko tersebar di ponsel pribadi dan sulit dibagi antar staf shift.
- Harga/stok sering dijawab keliru karena katalog tidak terhubung ke chat.
- Bukti transfer tenggelam di galeri ponsel dan tidak terikat ke nomor pesanan.
- Pesanan manual tidak memiliki nomor, status, atau audit trail.
- Pelanggan bertanya di luar jam jaga, sementara prompt AI bebas berisiko boros token, halusinasi harga, dan mengulang sapaan nama secara kaku.
- Identitas WhatsApp modern memakai LID (14–16 digit); menampilkan LID mentah merusak privasi dan UX.
- Pemilik platform SaaS butuh kendali margin AI, override paket manual, pemantauan kesehatan layanan, dan audit log tanpa akses terminal.

## 3. Sasaran Produk (Product Objectives)

1. **Inbox 3-Kolom Multi-Admin**: Satu nomor toko dikelola banyak staf sesuai 4 role (`Platform Admin`, `Owner`, `Admin`, `Staff`).
2. **Checkout Deterministik di WhatsApp**: Sumber harga & stok tunggal dari PostgreSQL, tetap berjalan penuh meski AI sedang gangguan.
3. **Asisten AI Terkurasi & Hemat Token**: Pemilik bisnis memilih dari template dropdown terkurasi platform (Starter 3 opsi hemat ≤80 token; Growth+ 7 opsi), anti-sapa berulang, dan auto-throttle `65` token saat trafik padat.
4. **Isolasi Multi-Tenant 3 Lapisan**: Web Guard → API Guard → PostgreSQL 17 Row-Level Security (RLS).
5. **Platform Admin Control Plane**: 7 fitur kendali operasional di `/platform` untuk menjaga profitabilitas, SLA layanan, dan dukungan pelanggan.
6. **UI/UX Editorial SaaS v2**: Tampilan responsif Light/Dark setara, full-bleed collapsible sidebar, modal konfirmasi modern + toast, grafik tren, dan nol slider horizontal untuk tombol aksi.

## 4. Pengguna & Pekerjaan Utama

| Pengguna | Role | Pekerjaan Utama |
|---|---|---|
| Pengunjung | Publik | Memahami produk, membandingkan paket bulanan/tahunan, lalu daftar atau masuk. |
| Owner Bisnis | `owner` | Onboarding toko, hubungkan/lepas nomor WA, atur QRIS, jam buka, gaya AI, tim, dan langganan. |
| Admin Bisnis | `admin` | Kelola katalog, varian, stok, metode bayar/QRIS, gaya AI, pesanan, bukti bayar, dan inbox. |
| Staf | `staff` | Balas inbox 3-kolom, kelola pesanan, dan verifikasi pembayaran sesuai izin. |
| Superadmin Platform | `is_platform_admin` | Pantau trafik, kontrol model & kuota AI, override paket (`platform_lifetime`), cek kesehatan & restart sesi WA, kirim banner pengumuman, tinjau audit log, mode bantuan read-only, dan kelola kupon. |
| Pelanggan WhatsApp | Eksternal | Tanya katalog/produk, pesan, terima QRIS, kirim bukti bayar, cek status, batal. |

## 5. Scope Rilis

### P0 — Fitur Inti (Implementasi Kode Selesai)
- Autentikasi email/password, verifikasi email, onboarding, dan **Google Identity Services (GIS)** via Route Handler `POST /api/auth/google`.
- Inbox WhatsApp 3-kolom (Daftar · Ruang Chat · Panel Info Pelanggan & Pesanan) dengan lampiran media & balasan manual.
- Katalog produk, varian, mutasi stok atomik, status aktif/nonaktif.
- Checkout deterministik di WhatsApp (`katalog`, `pesan`, `#CC-...`, QRIS, bukti bayar `reported`, `status`, `batal`) + verifikasi 1-klik.
- Asisten AI terkurasi platform (7 dropdown Growth+, 3 dropdown hemat Starter, anti-sapa berulang, auto-throttle `65` token, firewall anti-prompt-injection).
- Platform Admin Suite lengkap (7 fitur di `/platform/ai`, `/platform/system`, `/platform/subscriptions`, `/platform/businesses/[id]`, dan `/platform/businesses/[id]/support`).
- Editorial SaaS v2 (Dual-Anchor Oranye + Emerald, Full-Bleed AppShell, Modal Konfirmasi + Toast, MiniBarChart, Tabel→Kartu mobile, Toggle Bulanan/Tahunan di landing page).
- RLS tenant, RBAC 4 role, normalisasi LID, dan privasi landing page.

### P1 — Sebelum Go-Live Komersial
- Uji E2E checkout WhatsApp skenario `S-03` dengan nomor uji nyata.
- Uji Google GIS pada domain production HTTPS.
- Setup domain production, reverse proxy HTTPS, backup otomatis volume persisten, dan uji restore staging.
- Peninjauan legal atas `/syarat` dan `/privasi`.

### Di Luar Scope Saat Ini
- Broadcast/promosi massal (menghindari risiko banned nomor WhatsApp).
- Integrasi marketplace eksternal, cek ongkir kurir otomatis, dan rekonsiliasi mutasi bank otomatis.
- Aplikasi mobile native (iOS/Android).

## 6. Prinsip Privasi & Pengalaman
- **Dashboard & Mode Bantuan**: Nama + nomor pelanggan asli (non-LID) tetap ditampilkan untuk pekerjaan operasional staf; **WhatsApp LID mentah tidak pernah ditampilkan**.
- **Landing Page Home Root (`/`)**: Dilarang menampilkan nomor telepon format nyata.
- **Konteks LLM**: Nomor telepon pelanggan mentah tidak pernah dikirim ke Gateway AI.
- **Bahasa & Mata Uang**: Seluruh UI berbahasa Indonesia, format rupiah via `rupiah()`, dan tanpa menyebut nama tool pihak ketiga di teks publik/UI.

## 7. Metrik Sukses

| Metrik | Target |
|---|---|
| Checkout WA deterministik selesai (skenario S-03) | 100% tanpa stok negatif |
| Kebocoran LID mentah di UI & nomor nyata di `/` | 0 temuan |
| Balasan duplikat per pesan inbound WhatsApp | 0 |
| Penghematan token prompt AI (setelah optimasi preset) | ~55–65% lebih hemat vs prompt bebas |
| Build gate (`api build`, `web typecheck`, `web build`) | Lulus tiap perubahan |
| Kebocoran secret/credential di Git | 0 temuan |
