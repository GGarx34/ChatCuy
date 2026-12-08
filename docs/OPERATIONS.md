# Operasi Lokal, Staging & Production — ChatCuy

> Status: aktif · Diperbarui: 2026-12-08

## 1. Port Standar

| Service | Host Port | Alamat Internal Docker |
|---|---:|---|
| Web Next.js | `4080` | — |
| API Fastify | `3000` | `http://api:3000` |
| PostgreSQL 17 | `5432` | `postgres:5432` |
| Mesin WhatsApp | `3010` | `http://waha:3000` |
| Gateway AI | `20229` | `http://9router:20128` |
| Relay Otomasi | `5680` | `http://n8n:5678` |

*Catatan Windows:* Jangan memakai rentang port web `3975–4074` (direservasi Hyper-V WinNAT → `EACCES`). Selalu gunakan `WEB_PORT=4080`.

---

## 2. Environment Minimum

Template tersedia di [`.env.example`](../.env.example) (root/API) dan [`web/.env.production.example`](../web/.env.production.example) (web).

### Root `.env` (Jangan Commit)
```env
API_PORT=3000
WEB_PORT=4080
WEB_APP_URL=http://localhost:4080
CORS_ORIGINS=http://localhost:4080
GOOGLE_CLIENT_ID=<web-client-id-google>
ROUTER_API_KEY=<api-key-gateway-ai>
ROUTER_MODEL=gemini/gemini-3.5-flash-lite
```

### Web `web/.env.local` (Jangan Commit)
```env
PORT=4080
WEB_PORT=4080
API_INTERNAL_URL=http://127.0.0.1:3000
NEXT_PUBLIC_API_URL=http://localhost:3000
GOOGLE_CLIENT_ID=<web-client-id-google-yang-sama>
```

---

## 3. Menjalankan Lokal

```bash
# 1. Infrastruktur & API (Docker Compose)
docker compose up -d --build

# 2. Web Frontend (Development)
cd web && npm run dev

# 3. Web Frontend (Production Lokal)
cd web && npm run typecheck && npm run build && npx next start -p 4080 -H 127.0.0.1
```

Akses web: `http://localhost:4080`.
*Catatan:* Koneksi WhatsApp berjalan **langsung tanpa proxy host** (`WHATSAPP_PROXY_SERVER` kosong secara default) agar dev dan deploy production identik.

---

## 4. Google Identity Services (GIS) & Troubleshooting

ChatCuy memakai **GIS ID-token flow** melalui Route Handler `POST /api/auth/google` (bukan OAuth authorization-code callback).

1. Di Google Cloud Console → OAuth Client type **Web application**, pastikan `Client ID` sama persis dengan `GOOGLE_CLIENT_ID` di `.env` dan `web/.env.local`.
2. Daftarkan **Authorized JavaScript origins** persis sesuai address bar (tanpa path):
   - Lokal: `http://localhost:4080`
   - Production: `https://app.domainanda.com`
3. Restart `web` setelah mengubah `web/.env.local` dan `docker compose up -d api` setelah mengubah `.env`.
4. **Jika muncul `origin_mismatch`**: Cocokkan skema + host + port di address bar dengan Google Console lalu uji di jendela incognito.
5. **Jika muncul `Login Google gagal`**: Cek log `docker logs chatcuy-api-1 --tail 50` dan pastikan migrasi `046_fix_google_auth_grants.sql` sudah diterapkan.

---

## 5. Migrasi Database & Skrip Operasional

### Migrasi Manual (Berurutan & Idempoten, Terakhir `047`)
```powershell
docker cp migrations/0XX_nama.sql chatcuy-postgres-1:/tmp/m.sql
docker exec chatcuy-postgres-1 psql -v ON_ERROR_STOP=1 -U chatcuy_admin -d chatcuy -f /tmp/m.sql
docker exec chatcuy-postgres-1 rm -f /tmp/m.sql
```

### Skrip PowerShell Siap Pakai (`scripts/ops/`)
- **Health Check**: `powershell -ExecutionPolicy Bypass -File scripts/ops/health-check.ps1`
- **Backup DB**: `powershell -ExecutionPolicy Bypass -File scripts/ops/backup-db.ps1` (tersimpan di `backups/chatcuy-YYYYMMDD-HHmmss.sql`, di-ignore Git)
- **Restore DB**: `powershell -ExecutionPolicy Bypass -File scripts/ops/restore-db.ps1 -BackupFile backups\<file>.sql`

---

## 6. Incident Runbook Ringkas

| Gejala | Cek Awal | Tindakan Aman |
|---|---|---|
| Google `origin_mismatch` | URL browser vs Google Console | Daftarkan origin persis (tanpa path), restart web, uji incognito |
| AI 429 / 503 / lambat | `/platform/system` & `/platform/ai` | Ganti model AI aktif live di `/platform/ai` (mis. `gemini/gemini-3.5-flash-lite`); checkout deterministik tetap aman |
| Sesi WhatsApp `error` / QR macet | `/platform/system` & `docker logs chatcuy-waha-1` | Klik **Restart Sesi** di `/platform/system` lalu pindai ulang QR di dashboard |
| Balasan ganda pelanggan | Log webhook & workflow relay | Pastikan relay hanya meneruskan ke `POST /waha/webhook` dan tidak mengirim balasan langsung |
| Data tenant tidak sesuai | Log API & policy RLS | Hentikan deploy, audit `withTenantTransaction()` & policy PostgreSQL |
| `next build` OOM di Windows | RAM / pagefile Windows | Pastikan `webpackBuildWorker: false` di `web/next.config.ts` dan tutup aplikasi berat saat build |

---

## 7. Pre-Deploy Production Checklist

- [ ] Build gate lulus: `api npm run build`, `web npm run typecheck`, `web npm run build`.
- [ ] Audit secret: 0 API key/password hardcoded di kode & `.env` tidak masuk Git.
- [ ] `WEB_APP_URL`, `CORS_ORIGINS`, `API_INTERNAL_URL`, dan Google origin memakai domain HTTPS production.
- [ ] Secret production baru dan terpisah dari lokal (rotasi `JWT_SECRET`, `WAHA_API_KEY`, `WAHA_WEBHOOK_SECRET`, `ROUTER_API_KEY`, password DB).
- [ ] Migrasi hingga `047` diterapkan dan RLS/grant diverifikasi.
- [ ] Backup PostgreSQL + volume (`waha_sessions`, `uploads_data`, `n8n_data`) aktif dan uji restore berhasil.
- [ ] Skenario `S-01`, `S-02`, dan `S-03` di [SDD.md](./SDD.md) lulus di staging.
