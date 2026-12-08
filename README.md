# ChatCuy

**SaaS WhatsApp Multi-Tenant untuk Inbox Bersama, Katalog, Stok, Checkout QRIS di Chat, Asisten AI Hemat Token, dan Platform Control Plane.**

ChatCuy menyatukan seluruh operasional toko berbasis WhatsApp dalam satu sistem terisolasi hingga lapisan PostgreSQL Row-Level Security (RLS). Pelanggan menyelesaikan seluruh transaksi tanpa keluar dari ruang chat WhatsApp (`katalog` → `pesan` → nomor `#CC-YYYYMMDD-XXXX` → gambar QRIS → foto bukti transfer → verifikasi 1-klik → notifikasi lunas otomatis).

---

## Objective Utama

1. **Multi-Admin 1 Nomor Toko**: Menggantikan oper-operan ponsel pribadi dengan inbox 3-kolom bersama dan pembagian peran tegas (`Platform Admin`, `Owner`, `Admin`, `Staff`).
2. **Checkout Deterministik di WhatsApp**: Sumber harga & stok tunggal dari PostgreSQL dengan pemotongan stok atomik — tetap berjalan 100% akurat meski layanan AI mengalami gangguan.
3. **Asisten AI Terkurasi & Hemat Token**: Pemilik bisnis memilih dari template dropdown terkurasi platform (bukan prompt bebas), dilengkapi deteksi anti-sapa berulang, *smart product pruning*, auto-throttle batas token terendah (`65` token), dan firewall anti-prompt-injection.
4. **Isolasi Tenant 3 Lapisan**: Web Guard (cookie JWT `httpOnly`) → API Guard (JWT, RBAC, validasi ketat) → PostgreSQL 17 Row-Level Security (`withTenantTransaction()`).
5. **Kontrol Penuh Superadmin (`/platform`)**: 7 pilar *Platform Admin Suite* untuk menjaga margin AI, override paket/lifetime, memantau kesehatan layanan, menayangkan pengumuman global, audit log, mode bantuan hanya-baca, dan kupon promo.

---

## Arsitektur Ringkas

```mermaid
flowchart LR
  B[Browser] --> W[Next.js 15 Web :4080]
  W -->|httpOnly JWT cookie| A[Fastify API :3000]
  A -->|withTenantTransaction + RLS| P[(PostgreSQL 17 :5432)]
  C[Pelanggan WhatsApp] --> E[Mesin WhatsApp :3010]
  E --> N[Relay Otomasi :5680]
  N -->|POST /waha/webhook + HMAC/secret| A
  A -->|balasan tunggal langsung| E
  A --> L[Gateway AI :20229]
```

| Paket / Service | Teknologi | Port Host | Catatan |
|---|---|---:|---|
| `web/` | Next.js 15 App Router + Tailwind CSS v4 | `4080` | Editorial SaaS v2 (Light & Dark `data-theme="dark"`). Hindari `3975–4074` (WinNAT Windows). |
| `api/` | Fastify TypeScript ESM | `3000` | REST API, auth, Google GIS, webhook, AI preset compiler, Platform Suite. |
| `postgres` | PostgreSQL 17 + RLS | `5432` | Migrasi manual berurutan hingga `047_platform_admin_suite.sql`. |
| `waha` | Mesin WhatsApp | `3010` | Koneksi langsung tanpa proxy host secara default (dev = prod). |
| `n8n` | Relay Otomasi | `5680` | Hanya meneruskan webhook inbound & notifikasi owner (nol balasan ganda). |
| `9router` | Gateway AI (OpenAI-compatible) | `20229` | Default `gemini/gemini-3.5-flash-lite`, dapat diubah live dari `/platform/ai`. |

---

## Peta Dokumentasi Lengkap

| Dokumen | Fokus Utama |
|---|---|
| **[docs/PRD.md](./docs/PRD.md)** | Objective bisnis, masalah, persona, scope P0/P1, prinsip privasi, dan metrik sukses |
| **[docs/SDD.md](./docs/SDD.md)** | Kontrak spesifikasi (`AUTH-*`, `PRIV-*`, `WA-*`, `AI-*`, `PLAT-*`, `SEC-*`, `UX-*`, `OPS-*`), Google GIS, skenario verifikasi, & **Definition of Done (DoD)** |
| **[docs/BLUEPRINT.md](./docs/BLUEPRINT.md)** | Arsitektur komponen, alur data & checkout, RBAC 4 role, peta domain API, dan desain UI |
| **[docs/INFRASTRUCTURE.md](./docs/INFRASTRUCTURE.md)** | Topologi Docker Compose, jaringan & MTU, volume persisten, role & policy PostgreSQL RLS, registri migrasi (`001–047`), dan arsitektur deployment production |
| **[docs/OPERATIONS.md](./docs/OPERATIONS.md)** | Setup lokal, template environment, Google GIS troubleshooting, migrasi DB, skrip backup/restore/health check, & incident runbook |
| **[docs/PROGRESS.md](./docs/PROGRESS.md)** | Status terkini, daftar fitur selesai, blocker aktif, dan bukti verifikasi |
| **[SECURITY.md](./SECURITY.md)** | Kebijakan keamanan, perlindungan secret, firewall AI, privasi LID, dan pelaporan celah |

---

## Quick Start Lokal

### 1. Siapkan Environment
Salin template environment (jangan pernah commit `.env` atau `web/.env.local`):
```bash
cp .env.example .env
cp web/.env.production.example web/.env.local
```
Sesuaikan nilai lokal di `web/.env.local` (`PORT=4080`, `API_INTERNAL_URL=http://127.0.0.1:3000`, `NEXT_PUBLIC_API_URL=http://localhost:3000`, dan `GOOGLE_CLIENT_ID` yang sama dengan `.env`).

### 2. Jalankan Infrastruktur & Aplikasi
```bash
# Container database, mesin WhatsApp, relay otomasi, gateway AI, dan API
docker compose up -d --build

# Jalankan web frontend (port 4080)
cd web && npm install && npm run dev
```
Buka `http://localhost:4080`.

### 3. Skrip Operasional & Verifikasi (Build Gate)
```bash
# Build & Typecheck wajib sebelum commit/deploy
cd api && npm run build
cd web && npm run typecheck
cd web && npm run build
```
```powershell
# Health check, backup, dan restore PostgreSQL (Windows PowerShell)
powershell -ExecutionPolicy Bypass -File scripts/ops/health-check.ps1
powershell -ExecutionPolicy Bypass -File scripts/ops/backup-db.ps1
powershell -ExecutionPolicy Bypass -File scripts/ops/restore-db.ps1 -BackupFile backups\<file>.sql
```

---

## Definition of Done (DoD) Ringkas

Setiap perubahan fitur/bug dianggap **Selesai** hanya apabila:
- [ ] Memenuhi requirement & acceptance criteria di [docs/SDD.md](./docs/SDD.md).
- [ ] Tidak mem-bypass `withTenantTransaction()` (RLS), SQL parameterized, firewall AI, helper privasi LID, atau `rupiah()`.
- [ ] Tidak ada credential/secret hardcoded atau file `.env` masuk ke diff Git.
- [ ] Migrasi database (jika ada) berurutan, idempoten, dan tercatat di dokumentasi.
- [ ] Lulus build gate: `api npm run build`, `web npm run typecheck`, dan `web npm run build`.
- [ ] Dokumentasi (`SDD.md`, `BLUEPRINT.md`, `PROGRESS.md`) diperbarui sesuai perubahan.
