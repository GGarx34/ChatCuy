# SDD — Specification Driven Development & Definition of Done

> Status: aktif · Diperbarui: 2026-12-08

Dokumen ini adalah kontrak spesifikasi perubahan. Sebelum mengubah fitur: pilih requirement ID, ubah kode minimum yang diperlukan, jalankan acceptance check & build gate, lalu perbarui status di `PROGRESS.md`.

---

## 1. Objective Teknis & Konvensi Requirement

- **ID Domain**: `AUTH-*`, `PRIV-*`, `WA-*`, `AI-*`, `ORDER-*`, `BILL-*`, `PLAT-*`, `RBAC-*`, `SEC-*`, `UX-*`, `REL-*`, `OPS-*`.
- **Prioritas**: `P0` wajib rilis, `P1` sebelum go-live komersial, `P2` peningkatan lanjutan.
- **Status Selesai**: Implementasi kode + build/typecheck lulus + bukti uji manual untuk alur eksternal.

---

## 2. Matriks Requirement Fungsional

| ID | Pri | Requirement | Acceptance Criteria | Status |
|---|---:|---|---|---|
| AUTH-01 | P0 | Email/password dapat daftar, verifikasi, masuk, dan onboarding. | API/UI menolak input invalid; user terautentikasi masuk `/dashboard` atau `/onboarding`. | Selesai |
| AUTH-02 | P0 | Login & daftar Google memakai GIS ID-token via Route Handler `POST /api/auth/google`. | Tombol muncul hanya jika `GOOGLE_CLIENT_ID` terisi; nol `Error in input stream`; `link_google_user` mengembalikan `is_platform_admin` dan auto-link aman akun terverifikasi (migrasi `046`). | Selesai |
| AUTH-03 | P1 | Google GIS bekerja di origin lokal (`http://localhost:4080`) dan domain HTTPS production. | Tidak ada `origin_mismatch`; `aud === GOOGLE_CLIENT_ID`. | Lokal siap; prod menunggu domain |
| PRIV-01 | P0 | UI tidak pernah menampilkan WhatsApp LID mentah. | Nilai 14–16 digit (`17...`/`43...`) atau `@lid` tidak tampil di chat, pesanan, trafik, maupun Mode Bantuan. | Selesai |
| PRIV-02 | P0 | Landing page (`/`) bebas nomor telepon; dashboard tetap tampilkan nama + nomor asli (non-LID). | Tidak ada nomor telepon di `page.tsx`/`whatsapp-showcase.tsx`; dashboard memakai `formatCustomerName()` & `formatCustomerPhone()`. | Selesai |
| WA-01 | P0 | Inbound WhatsApp tersimpan dan hanya dibalas sekali; koneksi langsung dev = prod. | Mesin WA → Relay → `POST /waha/webhook` → API balas langsung; `WHATSAPP_PROXY_SERVER` default kosong; webhook `session.status` bebas error 500. | Selesai |
| WA-02 | P0 | Pelanggan checkout penuh di chat WhatsApp; lepas nomor menjaga riwayat percakapan. | `katalog` → `pesan` → `#CC` → QRIS → bukti → `reported` → verifikasi → notifikasi lunas; lepas nomor set `whatsapp_account_id = NULL` (migrasi `045`) + fallback nomor aktif di `chat.ts`. | Kode selesai; E2E S-03 pending |
| AI-01 | P0 | Kustomisasi AI berbasis dropdown terkurasi platform (bukan prompt teks bebas). | API menolak teks bebas; Growth+ dapat 7 opsi dropdown, Starter dapat 3 opsi hemat (≤80 token) + pratinjau langsung. | Selesai & diuji live |
| AI-02 | P0 | Anti-sapa nama berulang & auto-throttle batas token terendah (`65` token). | `llm.ts` cek `recentMessages` agar tidak mengulang "Halo"/nama pada balasan lanjutan; bila volume 24j menyentuh batas harian otomatis turun ke `65` token & konteks ringkas. | Selesai & diuji live |
| AI-03 | P0 | Firewall anti-prompt-injection & tanpa kebocoran data sensitif ke LLM. | Sanitasi input + *sandwich defense* (`<customer_message>`) aktif; nomor telepon mentah tidak pernah dikirim ke LLM. | Selesai |
| ORDER-01 | P0 | Stok tidak negatif akibat pesanan bersamaan. | Transaksi server mengecek dan memotong stok secara atomik. | Selesai kode; perlu uji concurrency |
| BILL-01 | P0 | Paket langganan, notifikasi `read-all`, dan paket `platform_lifetime` owner. | `POST /notifications/read-all` bekerja; migrasi `044` memberi `platform_lifetime` aktif untuk superadmin pemilik platform. | Selesai |
| PLAT-01 | P0 | Platform Admin Suite (7 pilar) berfungsi di `/platform/*` dan tercatat di audit log. | `/platform/ai`, `/platform/system`, `/platform/subscriptions` (kupon), `/platform/businesses/[id]` (override), `/platform/businesses/[id]/support` (read-only), dan banner pengumuman tenant aktif (migrasi `047`). | Selesai |
| RBAC-01 | P0 | Otorisasi 3 lapisan untuk 4 role (`platform_admin`, `owner`, `admin`, `staff`). | Web Guard, API Guard, dan PostgreSQL RLS menolak role tidak berhak. | Selesai |

---

## 3. Requirement Non-Fungsional

| ID | Requirement | Acceptance Criteria |
|---|---|---|
| SEC-01 | Query tenant wajib `withTenantTransaction()` + SQL parameterized. | Tidak ada query tenant memakai `pool.query` langsung. |
| SEC-02 | Nol secret di kode, dokumen publik, maupun Git. | Audit repo 0 hardcoded API key (`sk-...`, dll.); `.env` & `web/.env.local` ter-ignore. |
| SEC-03 | Webhook secret constant-time. | `crypto.timingSafeEqual` tetap digunakan. |
| UX-01 | Editorial SaaS v2 (Dual-Anchor Oranye + Emerald), Light & Dark mode setara, bahasa Indonesia, harga via `rupiah()`. | Full-Bleed AppShell, Inbox 3-kolom, Modal Konfirmasi + Toast (0 `window.confirm`), Grafik SVG, Toggle Bulanan/Tahunan. |
| UX-02 | Nol horizontal slider untuk tombol aksi. | Semua tabel memakai `.table--stack` (otomatis kartu bertumpuk di `<= 860px`, kolom aksi sticky di desktop). |
| UX-03 | Tailwind CSS v4 utuh. | `globals.css` memakai `@import "tailwindcss";` dan `@custom-variant dark`. |
| REL-01 | Perubahan lulus build gate. | `api npm run build`, `web npm run typecheck`, `web npm run build`. |
| OPS-01 | Port konsisten via env & skrip operasional tersedia. | Web `4080`, API `3000`; `scripts/ops/{backup-db,restore-db,health-check}.ps1` tersedia. |

---

## 4. Spesifikasi Google GIS ID-Token Flow

1. Browser merender tombol GIS memakai `GOOGLE_CLIENT_ID` dari `web/.env.local`.
2. Google mengirim ID token ke callback JS `GoogleButton`.
3. `GoogleButton` memanggil Route Handler `POST /api/auth/google` (JSON biasa — menghindari bentrok *RSC Flight stream* `Error in input stream` di Next.js 15).
4. Route Handler meneruskan ke API `POST /auth/google` → verifikasi ke `oauth2.googleapis.com/tokeninfo` (timeout 25 detik, `aud === GOOGLE_CLIENT_ID`) → `public.link_google_user(...)` → menyetel cookie `httpOnly` lalu mengembalikan `{ ok: true, redirectTo }`.
5. Tidak membutuhkan OAuth redirect callback; cukup mendaftarkan **Authorized JavaScript origins** persis (`http://localhost:4080` untuk lokal, `https://domain-prod` untuk production).

---

## 5. Skenario Verifikasi Manual P0

### S-01 Google GIS (Login & Daftar)
1. Pastikan `GOOGLE_CLIENT_ID` sama di `.env` dan `web/.env.local`, dan origin terdaftar di Google Console.
2. Buka `/masuk` atau `/daftar` di `http://localhost:4080`.
3. Login akun lama terverifikasi → masuk `/dashboard` (superadmin tetap punya akses `/platform`).
4. Daftar akun Google baru → masuk `/onboarding` tanpa verifikasi email ulang.

### S-02 Privasi Identitas & Landing Page
1. Periksa `/` → pastikan tidak ada nomor telepon format nyata.
2. Periksa inbox, pesanan, trafik, dan Mode Bantuan untuk data pelanggan LID (`17...`/`43...`) dan E.164 → LID tidak pernah tampak; nama + nomor asli tampil rapi.

### S-03 Checkout WhatsApp & AI Hemat Token
1. Hubungkan nomor uji di `/dashboard/[id]/whatsapp` (pindai QR) dan aktifkan produk + QRIS.
2. Kirim `katalog`, lalu `pesan <SKU> 1` → pastikan nomor `#CC-...` dibuat, stok berkurang 1, dan tidak ada balasan ganda.
3. Kirim 2 pertanyaan bebas beruntun → pastikan balasan kedua **tidak** mengulang sapaan nama/Halo dan tetap ringkas sesuai dropdown AI.
4. Kirim foto bukti bayar → status `reported` → verifikasi 1-klik di dashboard → pelanggan terima notifikasi lunas sekali.

### S-04 Build Gate & Hygiene GitHub
```bash
cd api && npm run build
cd web && npm run typecheck
cd web && npm run build
```

---

## 6. Definition of Done (DoD)

Sebuah task / PR dinyatakan **DONE** jika dan hanya jika seluruh item berikut terpenuhi:
- [ ] Seluruh requirement & acceptance criteria terkait terpenuhi.
- [ ] Tidak ada bypass RLS (`withTenantTransaction`), SQL parameterized, sanitasi AI, helper LID, atau `rupiah()`.
- [ ] Tidak ada teks tool internal/pihak ketiga di UI publik/dashboard.
- [ ] Tidak ada secret/token/password hardcoded di kode, dokumen, atau diff Git.
- [ ] Migrasi DB (bila ada) bernomor urut, idempoten, dan diuji pada PostgreSQL.
- [ ] Build gate lulus (`api build`, `web typecheck`, `web build`).
- [ ] Dokumentasi (`SDD.md`, `BLUEPRINT.md`, `PROGRESS.md`, `INFRASTRUCTURE.md`) diperbarui.
