BEGIN;

-- Buat role aplikasi tanpa hak login administratif.
CREATE ROLE chatcuy_app
    NOLOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOINHERIT
    NOREPLICATION
    NOBYPASSRLS;

-- Berikan akses koneksi ke database ChatCuy.
GRANT CONNECT ON DATABASE chatcuy TO chatcuy_app;

-- Izinkan penggunaan schema public.
GRANT USAGE ON SCHEMA public TO chatcuy_app;

-- Berikan hak baca dan perubahan data.
-- Pembatasan antar-bisnis akan ditambahkan melalui RLS.
GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA public
TO chatcuy_app;

-- Izinkan penggunaan sequence jika nantinya diperlukan.
GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA public
TO chatcuy_app;

COMMIT;
