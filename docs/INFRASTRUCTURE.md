# Infrastruktur & Arsitektur Deployment — ChatCuy

> Status: aktif · Diperbarui: 2026-12-08 · Migrasi tertinggi: `047_platform_admin_suite.sql`

Dokumen ini merinci seluruh lapisan infrastruktur lokal, staging, dan production ChatCuy, termasuk layanan Docker Compose, jaringan, volume persisten, peran keamanan PostgreSQL, dan strategi deployment.

---

## 1. Topologi Container & Port Standar

```mermaid
flowchart TB
  subgraph Host["Host / Reverse Proxy (HTTPS)"]
    Web["Next.js 15 Web\nHost :4080"]
  end

  subgraph DockerNet["Docker Bridge Network (MTU 1360)"]
    API["chatcuy-api-1\nFastify ESM (:3000)"]
    PG[("chatcuy-postgres-1\nPostgreSQL 17 + RLS (:5432)")]
    WA["chatcuy-waha-1\nMesin WhatsApp (:3000 -> Host :3010)"]
    N8N["chatcuy-n8n-1\nRelay Otomasi (:5678 -> Host :5680)"]
    AI["chatcuy-9router-1\nGateway AI (:20128 -> Host :20229)"]
  end

  Web -->|API_INTERNAL_URL| API
  API --> PG
  API --> WA
  API --> AI
  WA -->|webhook inbound| N8N
  N8N -->|POST /waha/webhook| API
  N8N --> PG
```

### Tabel Service & Port

| Service | Image / Build | Port Host | Alamat Internal Docker | Volume Persisten | Keterangan |
|---|---|---:|---|---|---|
| `web` | Next.js 15 (`web/`) | `4080` | — | — | Hindari `3975–4074` (WinNAT Windows). |
| `api` | `./api/Dockerfile` (Node 22 Alpine) | `3000` (`127.0.0.1`) | `http://api:3000` | `uploads_data:/app/uploads` | REST API, webhook, scheduler, Platform Suite. |
| `postgres` | `postgres:17-alpine` | `5432` (internal) | `postgres:5432` | `postgres_data:/var/lib/postgresql/data` | Healthcheck `pg_isready` tiap 10 detik. |
| `waha` | `devlikeapro/waha:latest` | `3010` (`127.0.0.1`) | `http://waha:3000` | `waha_sessions:/app/.sessions` | Engine `NOWEB`, `shm_size: 512m`, koneksi langsung (proxy opsional). |
| `n8n` | `docker.n8n.io/n8nio/n8n:latest` | `5680` (`127.0.0.1`) | `http://n8n:5678` | `n8n_data:/home/node/.n8n` | Relay inbound & notifikasi owner; TZ `Asia/Jakarta`. |
| `9router` | `decolua/9router:latest` | `20229` (`127.0.0.1`) | `http://9router:20128` | `9router_data:/app/data` | Gateway OpenAI-compatible; hindari host port `20128`. |

---

## 2. Prinsip Dev/Prod Parity & Jaringan

- **Identik antara Development dan Production**: `docker-compose.yml` tidak menyalakan proxy host secara default (`WHATSAPP_PROXY_SERVER: ${WHATSAPP_PROXY_SERVER:-}`). Koneksi WhatsApp berjalan langsung di lingkungan lokal maupun VPS production tanpa mengubah berkas komposisi.
- **Network MTU `1360`**: Bridge network default disetel `com.docker.network.driver.mtu: "1360"` agar paket TLS/HTTP tidak terpotong pada jaringan dengan MTU terbatas.
- **Binding Lokal Aman**: Seluruh port service backend di-bind ke `127.0.0.1` sehingga tidak terekspos langsung ke internet publik tanpa reverse proxy (Nginx / Caddy / Cloudflare Tunnel).

---

## 3. Arsitektur Role & Keamanan PostgreSQL 17

| Role PostgreSQL | Hak & Peran | Dipakai Oleh |
|---|---|---|
| `chatcuy_admin` | Superuser/owner tabel & skema | Migrasi manual, backup/restore |
| `chatcuy_api_login` | Login koneksi pool API (`DB_USER`); tunduk pada RLS & policy `platform_*` / `webhook_system_*` | `api/src/db.ts` (`query`, `platformQuery`, `systemQuery`) |
| `chatcuy_app` | Role tenant dalam `withTenantTransaction()` (dibatasi `current_business_id()` & `is_business_member()`) | Seluruh operasi CRUD bisnis/tenant |
| `chatcuy_auth_owner` | Pemilik fungsi `SECURITY DEFINER` (`Bypass RLS`, `NOLOGIN`, grant eksplisit pada `app_users` & `email_verification_tokens`) | Fungsi login, registrasi, & `public.link_google_user` |

### Registri Migrasi Penting Terbaru
Migrasi dijalankan manual, berurutan, dan wajib idempoten:
- `001–042`: Skema inti multi-tenant, RLS, katalog, varian, stok, pesanan, QRIS, billing, chat, dan platform admin dasar.
- `043_business_hours.sql`: Jam & hari operasional bisnis untuk konteks AI.
- `044_platform_owner_lifetime_plan.sql`: Interval `lifetime` & paket khusus `platform_lifetime` (owner platform).
- `045_whatsapp_account_detach.sql`: `conversations.whatsapp_account_id` nullable (`ON DELETE SET NULL`) agar nomor WA bisa dilepas tanpa menghapus riwayat percakapan.
- `046_fix_google_auth_grants.sql`: Grant `chatcuy_auth_owner` pada `app_users` + `is_platform_admin` pada `link_google_user` + auto-link aman akun terverifikasi.
- `047_platform_admin_suite.sql`: `platform_settings`, `platform_announcements`, `platform_audit_logs`, `platform_coupons`, kontrol AI per bisnis (`ai_paused`, `ai_daily_limit_override`), dan policy update langganan platform admin.

---

## 4. Backup, Restore & Monitoring

- **Backup PostgreSQL**: `scripts/ops/backup-db.ps1` → menghasilkan dump `--clean --if-exists --no-owner --no-privileges` ke `backups/chatcuy-YYYYMMDD-HHmmss.sql`.
- **Restore PostgreSQL**: `scripts/ops/restore-db.ps1 -BackupFile <path>` → meminta konfirmasi eksplisit `YES`, menjalankan `psql -v ON_ERROR_STOP=1`, dan membersihkan file sementara di container.
- **Volume Persisten Lainnya**: Di production, jadwalkan snapshot harian untuk `postgres_data`, `waha_sessions` (agar sesi WhatsApp tidak perlu scan QR ulang), `uploads_data` (gambar QRIS & bukti transfer), dan `n8n_data`.
- **Monitoring Real-Time**:
  - CLI: `scripts/ops/health-check.ps1` (`GET /health`, Web `:4080`, `pg_isready`).
  - UI Superadmin: `/platform/system` (probe latensi Database, Mesin WhatsApp, Relay Otomasi, Gateway AI + tombol *Restart Sesi WhatsApp*).

---

## 5. Blueprint Deployment Production

| Lapisan | Rekomendasi Hosting | Persyaratan Wajib |
|---|---|---|
| `web/` (Next.js 15) | VPS (Node/Docker) atau platform Next.js (Vercel) | HTTPS, `API_INTERNAL_URL` ke API, `GOOGLE_CLIENT_ID` sama dengan API, origin HTTPS terdaftar di Google Cloud Console |
| `api/`, `waha`, `n8n`, `9router` | VPS Linux persisten (Docker Compose) + Reverse Proxy HTTPS (Caddy/Nginx) | Volume persisten, CORS origin eksplisit (`CORS_ORIGINS`), secret terpisah per environment, firewall batasi akses panel internal |
| `postgres` | Managed PostgreSQL 17 atau container dedicated dengan backup otomatis | Dukungan penuh RLS & role kustom, uji restore berkala |
