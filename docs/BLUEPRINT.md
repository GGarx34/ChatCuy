# Blueprint Teknis & Arsitektur — ChatCuy

> Status: aktif · Diperbarui: 2026-12-08

## 1. Arsitektur Komponen

```mermaid
flowchart LR
  B[Browser] --> W[Next.js 15 Web :4080]
  W -->|httpOnly JWT cookie| A[Fastify API :3000]
  A -->|withTenantTransaction + RLS| P[(PostgreSQL 17 :5432)]
  C[Pelanggan WhatsApp] --> E[Mesin WhatsApp :3010]
  E --> N[Relay Otomasi :5680]
  N -->|POST /waha/webhook| A
  A -->|balasan tunggal langsung| E
  A --> L[Gateway AI :20229]
  A --> N2[Notifikasi Owner]
  N2 --> N
```

- **`web/`**: Next.js 15 App Router, Server Components & Actions, Route Handler (`POST /api/auth/google`, proxy QRIS & QR WA), Tailwind CSS v4 (`@import "tailwindcss";`, dark mode `[data-theme="dark"]`).
- **`api/`**: Fastify TypeScript ESM — REST API, auth, Google GIS, webhook WhatsApp, AI preset compiler, billing, scheduler, dan Platform Admin Suite.
- **`postgres`**: PostgreSQL 17 dengan Row-Level Security (RLS), 4 role DB (`chatcuy_admin`, `chatcuy_api_login`, `chatcuy_app`, `chatcuy_auth_owner`), migrasi manual hingga `047`.
- **Mesin WhatsApp**: Koneksi & sesi nomor toko (koneksi langsung tanpa proxy host secara default agar dev = prod).
- **Relay Otomasi**: Menerima webhook inbound dan mengirim event owner; tidak mengirim balasan pelanggan kedua.
- **Gateway AI**: Dipakai hanya untuk pertanyaan bebas di luar intent baku, dengan preset terkurasi platform dan auto-throttle `65` token.

---

## 2. Alur Pesan, Checkout Deterministik & AI Hemat Token

```mermaid
sequenceDiagram
  participant K as Pelanggan
  participant E as Mesin WhatsApp
  participant R as Relay Otomasi
  participant A as API Fastify
  participant D as PostgreSQL
  participant L as Gateway AI
  participant T as Admin Toko

  K->>E: Pesan masuk
  E->>R: Webhook inbound
  R->>A: POST /waha/webhook + secret
  A->>D: Cek intent baku (katalog/pesan/status/batal/bukti)
  alt Intent baku
    A->>D: Mutasi atomik order & stok
    A->>E: Balasan & gambar QRIS langsung
  else Pertanyaan bebas
    A->>D: Cek volume 24j & preset AI bisnis
    A->>L: Prompt teroptimasi + sandwich defense (max 65-140 token)
    L-->>A: Balasan ringkas (tanpa ulang sapaan nama)
    A->>E: Balasan langsung
  end
  T->>A: Verifikasi bukti bayar 1-klik di dashboard
  A->>D: payment=verified
  A->>E: Notifikasi lunas ke pelanggan
```

---

## 3. Keamanan & Otorisasi 3 Lapisan

```mermaid
flowchart TD
  Q[HTTP Request] --> W[Lapisan 1: Web Guard - httpOnly JWT & canWrite]
  W --> A[Lapisan 2: API Guard - JWT, RBAC 4 Role, TimingSafe Webhook, AI Firewall]
  A --> T[withTenantTransaction / platformQuery]
  T --> G[Set GUC app.current_business_id & app.current_user_id]
  G --> S[SQL Parameterized $1, $2]
  S --> R[Lapisan 3: PostgreSQL 17 RLS Policy]
  R --> O[Baris Tenant yang Diizinkan]
```

### Matriks RBAC (4 Role)

| Kemampuan | Superadmin Platform | Owner | Admin | Staff |
|---|---:|---:|---:|---:|
| Control Plane `/platform/*` (7 pilar suite) | Ya | Tidak | Tidak | Tidak |
| Kelola langganan, tim/staf, & nomor WhatsApp | Ya | Ya | Terbatas | Tidak |
| Kelola katalog, varian, stok, QRIS, & template AI | Ya | Ya | Ya | Tidak |
| Buat/ubah pesanan & verifikasi bukti bayar | Ya | Ya | Ya | Ya |
| Balas Inbox 3-kolom | Ya | Ya | Ya | Ya |

*Policy final selalu ditegakkan oleh API Guard dan PostgreSQL RLS.*

---

## 4. Peta Domain API (`api/src/`)

| Domain | Berkas | Tanggung Jawab |
|---|---|---|
| Auth & GIS | `auth.ts`, `google-auth.ts` | Register, verify, login, Google ID-token (`link_google_user`), onboarding |
| Bisnis & Tim | `businesses.ts`, `members.ts` | Profil, jam/hari operasional, preset AI tervalidasi ketat, anggota/role |
| Katalog & Stok | `products.ts`, `inventory.ts` | Produk, varian, stok, riwayat mutasi stok |
| Order & Bayar | `orders.ts`, `payments.ts`, `qris-images.ts` | Metode bayar, order `#CC-...`, gambar QRIS, bukti transfer, verifikasi |
| Inbox & Bot | `chat.ts`, `waha-webhook.ts`, `whatsapp-gateway.ts` | Percakapan (`LEFT JOIN` + fallback nomor aktif), pesan manual, checkout WA, QR |
| Asisten AI | `ai-presets.ts`, `llm.ts` | 7 opsi Growth+ / 3 opsi hemat Starter, anti-sapa berulang, auto-throttle `65` token, firewall injeksi |
| Billing | `billing.ts`, `subscription.ts`, `scheduler.ts` | Paket, trial, invoice, notifikasi `read-all`, `platform_lifetime` |
| Platform Suite | `platform.ts`, `platform-suite.ts` | Statistik, trafik, AI & kuota token, override paket, health & restart WA, pengumuman global, audit log, support mode read-only, kupon |

---

## 5. Sistem Desain Frontend (Editorial SaaS v2)

- **Dual-Anchor Tokens (`web/src/app/globals.css`)**: Oranye ChatCuy (`--color-accent`) sebagai brand/CTA utama + Hijau Emerald (`--color-emerald` / `--color-live`) khusus status WhatsApp aktif & pembayaran terverifikasi, setara di Light & Dark mode (`data-theme="dark"`).
- **Full-Bleed AppShell (`app-shell.tsx`)**: Sidebar kiri penuh dapat diciutkan (`256px ↔ 74px`), topbar sticky `58px`, slide-over drawer mobile, digunakan seragam oleh Dashboard Bisnis dan Platform Admin.
- **Komponen Inti**: Inbox 3-kolom (`inbox-3col`), Tabel responsif otomatis menjadi kartu di `<= 860px` (`table--stack`) + kolom aksi sticky di desktop, `ConfirmDialog` + `ToastProvider` (nol `window.confirm`), `MiniBarChart` SVG bertoken tunggal, dan `PricingSection` dengan toggle Bulanan/Tahunan.

---

## 6. Referensi Lanjutan
- Infrastruktur, port, volume, & migrasi lengkap → [INFRASTRUCTURE.md](./INFRASTRUCTURE.md)
- Runbook, backup/restore, & troubleshooting → [OPERATIONS.md](./OPERATIONS.md)
