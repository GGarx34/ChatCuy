# Dokumentasi ChatCuy

> Versi dokumen: 2026-12-08. Menjadi referensi tunggal proyek siap repositori GitHub.

ChatCuy adalah SaaS WhatsApp multi-tenant untuk inbox 3-kolom bersama, katalog, stok, pesanan, pembayaran QRIS, Asisten AI hemat token, dan Platform Admin Suite. Checkout pelanggan terjadi seluruhnya di chat WhatsApp.

## Peta Dokumen Aktif

| Dokumen | Isi Utama |
|---|---|
| [../README.md](../README.md) | Ringkasan GitHub, Objective, Quick Start, dan DoD |
| [PRD.md](./PRD.md) | Objective bisnis, masalah, persona, scope P0/P1, prinsip privasi, & metrik sukses |
| [SDD.md](./SDD.md) | Spesifikasi terukur (`AUTH-*`, `PRIV-*`, `WA-*`, `AI-*`, `PLAT-*`, `SEC-*`, `UX-*`, `OPS-*`), Google GIS, skenario uji, & **Definition of Done (DoD)** |
| [BLUEPRINT.md](./BLUEPRINT.md) | Arsitektur komponen, alur data & checkout, RBAC 4 role, peta API, dan sistem desain UI v2 |
| [INFRASTRUCTURE.md](./INFRASTRUCTURE.md) | Topologi Docker Compose, jaringan MTU, volume persisten, role & RLS PostgreSQL, migrasi `001–047`, dan blueprint production |
| [OPERATIONS.md](./OPERATIONS.md) | Setup lokal, template env, Google GIS diagnosis, migrasi DB, backup/restore, health check, & incident runbook |
| [PROGRESS.md](./PROGRESS.md) | Status terkini, daftar pencapaian, risiko aktif, dan bukti verifikasi |
| [../SECURITY.md](../SECURITY.md) | Kebijakan keamanan, perlindungan secret, firewall AI, & privasi LID |

## Sumber Kebenaran

1. Kode dan migrasi adalah sumber perilaku aktual.
2. `.env.example` dan `web/.env.production.example` adalah template environment; `.env` dan `web/.env.local` adalah secret lokal yang **dilarang** masuk Git.
3. `migrations/047_platform_admin_suite.sql` adalah migrasi bernomor tertinggi saat ini. Migrasi baru wajib berurutan dan idempoten.
4. Setiap perubahan fitur wajib memperbarui `SDD.md`, `BLUEPRINT.md`, dan `PROGRESS.md` bila status berubah.

## Aturan Produk Tidak Boleh Dilanggar

- Jangan pernah tampilkan **WhatsApp LID mentah** (`17...`/`43...` 14–16 digit atau `@lid`) di UI — wajib lewat `formatCustomerName()` dan `formatCustomerPhone()`.
- Di dashboard, nama + nomor pelanggan asli (non-LID) boleh tampil; di landing page home root (`/`) dilarang ada nomor telepon format nyata.
- UI/marketing tidak boleh menyebut nama tool internal/pihak ketiga (gunakan istilah netral: *Asisten AI*, *Mesin WhatsApp*, *Relay Otomasi*, *Gateway AI*).
- Semua harga memakai `rupiah()`.
- Semua query tenant lewat `withTenantTransaction()` dan parameter SQL `$1, $2`.
- Pertanyaan bebas pelanggan wajib lewat `askLlmWithContext()` tanpa mem-bypass sanitasi anti-prompt-injection; pemilik bisnis hanya memilih preset dropdown terkurasi platform (bukan prompt teks bebas).

## Verifikasi Wajib (Build Gate)

```bash
cd api && npm run build
cd web && npm run typecheck
cd web && npm run build
```
