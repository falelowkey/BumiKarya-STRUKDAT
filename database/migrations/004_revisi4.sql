-- Migrasi 004 — Revisi 4 (2026-12-03).
-- Idempotent: boleh dijalankan berulang kali pada database yang sama.
--
-- 1. Foto produk (Pengguna 6 & Admin 3): 10 produk contoh kini memakai
--    foto asli di public/images/produk/ (bukan hotlink). UPDATE bersifat
--    idempotent; produk yang dibuat penjual tetap memakai foto unggahannya.
-- 2. Akun Bot BumiKarya (Pengguna 9): pengirim balasan otomatis di room
--    Hubungi Admin. Akun ini tidak bisa dipakai masuk (kata sandi acak)
--    dan tidak dihitung sebagai pengguna di beranda/dasbor admin.
--    INSERT ... WHERE NOT EXISTS supaya aman dijalankan dua kali.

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

INSERT INTO users (nama, email, password_hash, role, saldo_poin)
SELECT 'Bot BumiKarya', 'bot@bumikarya.id',
       '$2b$10$ia1/1GDNwDu3Q1zHI99fr.Byj67hl9eRg31h5b9Vdm328vJQTG62u',
       'warga', 0
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'bot@bumikarya.id');
