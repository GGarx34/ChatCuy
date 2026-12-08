# Jalankan dari root repo. Butuh container api & postgres hidup.
#
# 1. Smoke test (tanpa data uji, aman kapan saja)
#    docker cp api/scripts/smoke.mjs chatcuy-api-1:/app/smoke.mjs
#    docker exec -e API_BASE=http://127.0.0.1:3000 chatcuy-api-1 node /app/smoke.mjs
#
# 2. Integration test (pakai seed; jalankan cleanup sesudahnya)
#    docker-compose exec -T postgres psql -U chatcuy_admin -d chatcuy \
#        -f /dev/stdin < api/scripts/seed-test.sql
#    docker cp api/scripts/integration.mjs chatcuy-api-1:/app/integration.mjs
#    docker exec -e API_BASE=http://127.0.0.1:3000 \
#        -e DB_ADMIN_USER=chatcuy_admin -e DB_ADMIN_PASSWORD="$CHATCUY_ADMIN_DB_PASSWORD" \
#        chatcuy-api-1 node /app/integration.mjs
#    docker-compose exec -T postgres psql -U chatcuy_admin -d chatcuy \
#        -f /dev/stdin < api/scripts/cleanup-test.sql
#
# Catatan:
# - DB_ADMIN_PASSWORD adalah password role chatcuy_admin (POSTGRES_PASSWORD di .env).
# - Seed memakai ID tetap (lihat seed-test.sql). Jangan jalankan seed di produksi.

describe("placeholder", () => {
  it("skrip pengujian dijalankan lewat docker, bukan node test runner", () => {
    // Dokumentasi saja. Lihat perintah di atas.
  });
});
