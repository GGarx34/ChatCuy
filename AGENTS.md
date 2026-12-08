# AGENTS.md — ChatCuy

SaaS WhatsApp multi-tenant (inbox, katalog, pesanan, verifikasi bayar). Dua paket: `api/` (Fastify + PostgreSQL RLS) dan `web/` (Next.js 15 App Router). Tidak ada test suite — verifikasi = build + typecheck.

## Perintah

```bash
# API (Fastify, TypeScript ESM)
cd api && npm run build        # tsc, fail = error TypeScript
cd api && npm run dev          # tsx watch

# Web (Next.js 15)
cd web && npm run build        # next build
cd web && npm run typecheck    # tsc --noEmit
cd web && npx next start -p 4080 -H 127.0.0.1   # produksi lokal
```

- Web dev port adalah **4080**, bukan 3000/4000. Rentang `3975–4074` direservasi Hyper-V WinNAT di Windows (`EACCES` jika dipaksa).
- Jangan hardcode port di kode. Sumber port: `WEB_PORT`, `API_PORT`, `WEB_APP_URL` dari env.

## Infrastruktur (Docker Compose)

| Service | Host port | Catatan |
|---|---|---|
| postgres | 5432 | Postgres 17 + RLS, container `chatcuy-postgres-1` |
| waha | 3010 | WhatsApp engine (internal `http://waha:3000`) |
| 9router | 20229 | LLM gateway OpenAI-compatible (internal `http://9router:20128`). Host port `ROUTER_PORT`, hindari 20128 (desktop lokal) |
| n8n | 5680 | Webhook automation |

- Migrasi DB dijalankan manual (tidak ada runner):
  ```bash
  docker cp migrations/0XX_xxx.sql chatcuy-postgres-1:/tmp/m.sql
  docker exec -e PGPASSWORD=<pw> chatcuy-postgres-1 psql -U chatcuy_admin -d chatcuy -f /tmp/m.sql
  ```
- Migrasi terakhir: `039`. Migrasi baru harus berurut nomor dan idempoten.

## Tailwind CSS v4 — jangan pakai sintaks v3

- `web/src/app/globals.css` harus memakai `@import "tailwindcss";`. Directive `@tailwind base/components/utilities` (v3) membuat seluruh pipeline CSS gagal diam-diam → halaman tampil seperti HTML tanpa styling (pernah terjadi; perbaiki dengan import v4 + `@custom-variant`).
- Dark mode proyek berbasis atribut `data-theme="dark"` pada `<html>`, bukan class `.dark`. Untuk variant Tailwind `dark:` sudah dideklarasikan:
  `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));`
- Semua warna/font via token CSS variables di `globals.css` (`--color-paper`, `--color-accent`, dst.). Komponen lama pakai class kustom (`.btn`, `.input`, `.card`); halaman marketing pakai utility Tailwind. Jangan campur acak — ikuti gaya file sekitar.

## Next.js quirks

- `web/next.config.ts`: `webpackBuildWorker: false` wajib (OOM heap Windows), `serverActions.bodySizeLimit: "10mb"` (upload bukti transfer/QRIS). Jangan dihapus.
- Server actions mutasi ada di `web/src/app/dashboard-actions.ts` dan `platform-actions.ts`; fetch ke API via `web/src/lib/api.ts` yang meneruskan cookie session.

## Keamanan & konvensi konten

- **Dilarang menulis nama tools pihak ketiga (WAHA, 9router, n8n, dsb.) di teks UI/marketing.** Gunakan istilah netral: "AI", "Asisten AI", "Mesin WhatsApp". Nama internal container hanya boleh di env/kode backend.
- Nomor pelanggan bisa berupa WhatsApp LID 15-digit (awalan `17`/`43`, mis. `173499767349435`). Jangan pernah tampilkan raw LID di UI — gunakan helper `web/src/lib/format.ts`: `isWhatsAppLid()`, `formatCustomerName()`, `formatCustomerPhone()`.
- Semua teks UI berbahasa Indonesia. Format rupiah via `rupiah()` di `format.ts` (tanpa Intl, agar SSR/client identik).
- `api/src/llm.ts` punya firewall anti-prompt-injection (regex heuristik + sanitasi + sandwich defense). Pertanyaan pelanggan baru yang tidak cocok intent baku masuk `askLlmWithContext()`; jangan bypass sanitasinya.
- Webhook secret WAHA diverifikasi dengan `crypto.timingSafeEqual` — pertahankan.
- Query DB selalu parameterized (`$1, $2`); tenant context via `withTenantTransaction()` (RLS GUC `app.current_business_id`). Jangan pakai `pool.query` langsung untuk query tenant.

## gotcha lingkungan Windows

- `node -e "..."` dengan quote ganda sering gagal di cmd (quote di-strip). Untuk verifikasi cepat, tulis file `.cjs` sementara lalu jalankan `node file.cjs`.
- `findstr` gagal senyap pada file minified satu-baris-panjang; pakai script Node untuk grep file hasil build.
