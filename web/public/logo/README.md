# Logo ChatCuy

Dua varian asli dari desainer. Nama berkas jangan diubah — kode membaca path ini.

| Berkas | Varian | Ukuran | Dipakai di |
| --- | --- | --- | --- |
| `logo.png` | landscape | 2172 x 724 | Header web, footer, halaman auth |
| `logo-square.png` | square | 850 x 850 | Ikon aplikasi, avatar, nav sempit |
| `logo-square-192.png` | square | 192 x 192 | Apple touch icon, PWA |
| `logo-square-512.png` | square | 512 x 512 | PWA, splash |

## Kalau desainnya berubah

Ganti berkasnya langsung, nama tetap. Untuk membuat ulang turunan ukuran dari
logo landscape, jalankan:

    powershell -NoProfile -ExecutionPolicy Bypass -File web/scripts/make-logo.mjs.ps1

Skrip itu menyalin `api/src/assets/chatcuy-logo.png` menjadi `logo.png` dan
memotong bagian mark jadi `logo-square.png` beserta turunan 192 dan 512.

## Aturan pakai

- Mark selalu 1:1, wordmark selalu rasio aslinya. Jangan regangkan.
- Beri ruang kosong minimal seperempat tinggi mark di semua sisi.
- Latar transparan. Jangan tambah bayangan, gradien, atau miringkan.
- Warna mengikuti `--color-accent` di `web/src/app/globals.css`.

## Nama peran warna

`#F4551C` oranye utama, `#20242A` charcoal untuk teks.
