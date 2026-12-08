# Progress & Status Proyek — ChatCuy

> Diperbarui: 2026-12-08

## 1. Status Ringkas

| Area | Status | Catatan |
|---|---|---|
| API TypeScript (`tsc`) | Lulus | Nol error kompilasi |
| Web TypeScript (`tsc --noEmit`) | Lulus | Nol error di seluruh 29 halaman |
| Google GIS (Login & Daftar) | Selesai | Route Handler `POST /api/auth/google` (nol `Error in input stream`) + migrasi `046` |
| Privasi Nomor & LID | Selesai | Landing page (`/`) bebas nomor telepon; dashboard tampilkan nama + nomor asli (non-LID) |
| Asisten AI & Optimasi Token | Selesai & diuji live | 7 dropdown Growth+ / 3 opsi hemat Starter (≤80t), anti-sapa berulang, auto-throttle `65`t |
| Platform Admin Suite (7 Pilar) | Selesai | AI & Token, Override Paket (`platform_lifetime`), Health & Restart WA, Pengumuman Global, Audit Log, Mode Bantuan Read-Only, Kupon (migrasi `047`) |
| UI Redesign v2 (Editorial SaaS) | Selesai | Dual-Anchor Oranye + Emerald, Full-Bleed AppShell, Inbox 3-Kolom, Modal+Toast, Grafik SVG, Tabel→Kartu mobile, Toggle Harga |
| Koneksi WAHA Dev = Prod | Selesai | Koneksi langsung tanpa proxy host (`WHATSAPP_PROXY_SERVER` opsional default kosong) |
| Pembersihan DB & Backup | Selesai | 4 bisnis dummy `@chatcuy.test` dibersihkan (setelah backup); `scripts/ops/` tersedia |
| GitHub Readiness & Docs | Selesai | Hardcoded key dibersihkan; `README.md`, `SECURITY.md`, `docs/INFRASTRUCTURE.md`, & seluruh `docs/*.md` mutakhir |
| E2E Checkout WA (`S-03`) | Pending uji nomor nyata | Kode selesai; menunggu uji kirim pesan dari nomor pelanggan nyata |
| Deployment Production | Menunggu domain | Template `.env.example`, `web/.env.production.example`, & runbook siap |

---

## 2. Pencapaian Utama Terbaru

- **Database & Migrasi (`044–047`)**:
  - `044`: Paket `platform_lifetime` aktif untuk superadmin pemilik platform.
  - `045`: Lepas nomor WhatsApp menjaga riwayat percakapan (`ON DELETE SET NULL`) + fallback nomor aktif di `api/src/chat.ts`.
  - `046`: Perbaikan grant `chatcuy_auth_owner` pada `app_users` & `link_google_user` mengembalikan `is_platform_admin`.
  - `047`: Fondasi lengkap 7 pilar *Platform Admin Suite*.
- **AI & Penghematan Biaya**:
  - Penggantian prompt teks bebas dengan template dropdown terkurasi platform (~55–65% lebih irit token).
  - Deteksi balasan lanjutan agar AI tidak mengulang sapaan nama terus-menerus.
  - Auto-throttle ke batas token terendah (`65` token) saat volume harian bisnis padat + kontrol model & jeda AI live dari `/platform/ai`.
- **Frontend Editorial SaaS v2 (29 Halaman)**:
  - Dual-Anchor Oranye ChatCuy + Hijau Emerald WhatsApp (Light & Dark mode setara).
  - Full-Bleed collapsible sidebar + mobile slide-over drawer.
  - Inbox 3-kolom ala WhatsApp Web, modal konfirmasi modern + toast (0 `window.confirm()`), grafik tren SVG, tabel→kartu mobile tanpa slider, dan toggle harga Bulanan/Tahunan di landing page.
- **Keamanan & GitHub Hygiene**:
  - Penghapusan fallback key `sk-...` dari `api/src/llm.ts` dan `docker-compose.yml`.
  - Penyusunan dokumen lengkap (`README.md`, `SECURITY.md`, `docs/INFRASTRUCTURE.md`, `PRD.md`, `SDD.md`, `BLUEPRINT.md`, `OPERATIONS.md`, `PROGRESS.md`).

---

## 3. Langkah Berikutnya (P1 Go-Live)

1. **Jalankan Uji E2E Checkout WhatsApp (`S-03`)** dengan nomor uji nyata dan catat bukti verifikasi.
2. **Siapkan Domain & Server Production**: isi domain HTTPS di `.env` & `web/.env.production.example`, daftarkan origin HTTPS di Google Cloud Console, dan aktifkan backup otomatis volume persisten.
3. **Rotasi Secret Production**: gunakan key & password baru khusus environment production sebelum membuka trafik publik.

---

## 4. Bukti Verifikasi Terakhir

```text
api: npm run build       PASS
web: npm run typecheck   PASS
health-check.ps1         API 200 | Web 200 | PostgreSQL ready
secret scan (tracked)    0 hardcoded keys
```
