-- ============================================================================
-- BumiKarya — Migrasi 004 Revisi 4, PostgreSQL
-- (konversi dari database/migrations/004_revisi4.sql MySQL.)
--
-- Untuk database Neon LAMA (hasil konversi Revisi 3 teman) yang belum punya
-- perubahan Revisi 4. Jalankan SETELAH skema/seed Revisi 3:
--   psql "$DATABASE_URL" -f database/migrations/004_revisi4.postgres.sql
--
-- IDEMPOTEN (aman dijalankan dua kali):
--   - UPDATE foto memakai WHERE id = N (nilai sama bila dijalankan ulang).
--   - INSERT Bot memakai ON CONFLICT (email) DO NOTHING (email UNIQUE).
--   - setval users di akhir aman diulang (menghitung ulang dari MAX(id)).
--
-- CATATAN: migrasi 004 basis TIDAK berisi perubahan skema sama sekali —
-- hanya data: (1) foto 10 produk contoh, (2) akun Bot. Jadi file ini
-- hanya berisi kedua hal itu; tidak ada ALTER TABLE / CREATE TABLE.
-- ============================================================================

-- 1. Foto produk (Pengguna 6 & Admin 3): 10 produk contoh kini memakai
--    foto asli di public/images/produk/ (bukan hotlink). UPDATE bersifat
--    idempotent; produk yang dibuat penjual tetap memakai foto unggahannya.
UPDATE produk SET foto = '/images/produk/produk-01-tas-belanja-pet.jpg' WHERE id = 1;
UPDATE produk SET foto = '/images/produk/produk-02-tas-selempang-pet.jpg' WHERE id = 2;
UPDATE produk SET foto = '/images/produk/produk-03-hiasan-dinding-kardus.jpg' WHERE id = 3;
UPDATE produk SET foto = '/images/produk/produk-04-bingkai-foto-kardus.jpg' WHERE id = 4;
UPDATE produk SET foto = '/images/produk/produk-05-lampu-gantung-kaleng.jpg' WHERE id = 5;
UPDATE produk SET foto = '/images/produk/produk-06-lampu-meja-kaleng.jpg' WHERE id = 6;
UPDATE produk SET foto = '/images/produk/produk-07-boneka-perca-kelinci.jpg' WHERE id = 7;
UPDATE produk SET foto = '/images/produk/produk-08-boneka-perca-beruang.jpg' WHERE id = 8;
UPDATE produk SET foto = '/images/produk/produk-09-dompet-koin-pet.jpg' WHERE id = 9;
UPDATE produk SET foto = '/images/produk/produk-10-vas-bunga-kardus.jpg' WHERE id = 10;

-- 2. Akun Bot BumiKarya (Pengguna 9): pengirim balasan otomatis di room
--    Hubungi Admin. Akun ini tidak bisa dipakai masuk (kata sandi acak)
--    dan tidak dihitung sebagai pengguna di beranda/dasbor admin.
--    ON CONFLICT (email) DO NOTHING supaya aman dijalankan dua kali.
--    (Basis MySQL memakai INSERT ... SELECT ... WHERE NOT EXISTS;
--    di Postgres ON CONFLICT lebih langsung karena email UNIQUE.)
INSERT INTO users (nama, email, password_hash, role, saldo_poin)
VALUES ('Bot BumiKarya', 'bot@bumikarya.id',
        '$2b$10$ia1/1GDNwDu3Q1zHI99fr.Byj67hl9eRg31h5b9Vdm328vJQTG62u',
        'warga', 0)
ON CONFLICT (email) DO NOTHING;

-- Bila Bot baru saja disisipkan tanpa id eksplisit, sequence users sudah
-- maju sendiri; bila Bot sudah ada (DO NOTHING), tidak ada yang berubah.
-- Tetap sinkronkan sequence supaya INSERT users berikutnya tidak bentrok
-- dengan id Bot yang mungkin disisipkan migrasi ini.
SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE((SELECT MAX(id) FROM users), 0), true);
