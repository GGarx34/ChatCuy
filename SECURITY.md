# Kebijakan Keamanan — ChatCuy

## 1. Manajemen Secret & Repository Hygiene
- File `.env`, `web/.env.local`, `_proxy_run.cjs`, `secrets/`, dan `backups/` wajib masuk `.gitignore` dan **tidak boleh** masuk riwayat commit Git.
- Gunakan `.env.example` dan `web/.env.production.example` hanya sebagai template dengan nilai placeholder.
- Rotasi seluruh API key, password database, `JWT_SECRET`, dan `WAHA_WEBHOOK_SECRET` untuk setiap environment (staging vs production).

## 2. Isolasi Multi-Tenant (3 Lapisan)
1. **Web Guard**: Cookie sesi JWT bersifat `httpOnly`, `SameSite=Lax`, dan `Secure` di production.
2. **API Guard**: Verifikasi JWT, pengecekan role (`platform_admin`, `owner`, `admin`, `staff`), rate limiting global, serta verifikasi webhook secret memakai `crypto.timingSafeEqual`.
3. **PostgreSQL RLS**: Seluruh query tenant wajib melalui `withTenantTransaction()` yang menyetel GUC `app.current_business_id` dan `app.current_user_id` dengan SQL parameterized (`$1, $2`).

## 3. Keamanan Asisten AI
- Pemilik bisnis memilih dari template dropdown terkurasi platform (API menolak teks bebas pada `ai_custom_instructions`).
- Input pelanggan wajib melewati sanitasi, deteksi heuristik anti-prompt-injection, dan *sandwich defense* (`<customer_message>`) di `api/src/llm.ts`.
- Nomor telepon pelanggan mentah tidak pernah dikirim ke Gateway AI.

## 4. Privasi Identitas Pelanggan
- **WhatsApp LID** (14–16 digit awalan `17`/`43` atau `@lid`) tidak pernah ditampilkan di antarmuka pengguna — wajib disaring lewat `formatCustomerName()` dan `formatCustomerPhone()`.
- Landing page publik (`/`) dilarang memuat nomor telepon format nyata.

## 5. Pelaporan Celah Keamanan
Jika menemukan celah keamanan, jangan membuka issue publik yang berisi detail eksploitasi. Hubungi pengelola repositori secara privat dengan langkah reproduksi minimal dan dampak yang teramati.
