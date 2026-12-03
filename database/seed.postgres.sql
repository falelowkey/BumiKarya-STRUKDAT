-- ============================================================================
-- BumiKarya — Seed data minimal, PostgreSQL
-- (konversi dari database/seed.sql MySQL, Revisi 4).
--
-- Prasyarat: jalankan database/schema.postgres.sql terlebih dahulu.
-- Semua akun demo memakai password: password123
-- (hash bcrypt di bawah adalah hash valid dari "password123", dibuat dengan
--  bcryptjs; verifikasi: bcrypt.compareSync('password123', hash) === true)
-- Data pengepul di bawah ini adalah PLACEHOLDER — ganti dengan data asli
-- hasil cek Google Maps / survei lapangan (lihat database/pengepul_seed.json).
-- Cara pakai: psql "$DATABASE_URL" -f database/seed.postgres.sql
--
-- ATURAN KONVERSI YANG DIPAKAI:
--   - Nilai boolean TRUE/FALSE MySQL -> 1/0 (kolom SMALLINT; adapter
--     mengubah boolean JS menjadi 1/0).
--   - INSERT IGNORE -> INSERT ... ON CONFLICT (kolom unik) DO NOTHING.
--   - Nilai foto 10 produk SUDAH nilai Revisi 4 (migrasi 004) dan akun Bot
--     (id 7, bot@bumikarya.id) SUDAH ada di seed basis — keduanya disalin
--     apa adanya, bukan tambahan dari migrasi.
--   - Setelah semua INSERT, sequence identity tiap tabel ber-id di-reset
--     ke MAX(id) supaya INSERT berikutnya tidak bentrok dengan id seed.
-- ============================================================================

-- ===== PENGGUNA: 1 admin, 3 warga, 2 pengepul, 1 bot =====
-- Password semua akun demo: password123. Akun Bot (id 7) memakai kata sandi
-- acak (tidak bisa dipakai masuk); pengirim balasan otomatis Hubungi Admin.
INSERT INTO users (id, nama, email, password_hash, no_wa, alamat, role, saldo_poin) VALUES
(1, 'Admin BumiKarya', 'admin@bumikarya.id', '$2b$10$DYJ05trurPmm62ZlE1qx0uP5BYRVJd0J3AiiVLgFtZRj3LrdX8EAG', '081200000001', 'Ketintang, Wonocolo, Surabaya', 'admin', 0),
(2, 'Warga Satu', 'warga1@bumikarya.id', '$2b$10$DYJ05trurPmm62ZlE1qx0uP5BYRVJd0J3AiiVLgFtZRj3LrdX8EAG', '081200000002', 'Jl. Ketintang No. 10, Ketintang, Wonocolo, Surabaya', 'warga', 120),
(3, 'Warga Dua', 'warga2@bumikarya.id', '$2b$10$DYJ05trurPmm62ZlE1qx0uP5BYRVJd0J3AiiVLgFtZRj3LrdX8EAG', '081200000003', 'Jl. Ketintang No. 20, Ketintang, Wonocolo, Surabaya', 'warga', 50),
(4, 'Warga Tiga', 'warga3@bumikarya.id', '$2b$10$DYJ05trurPmm62ZlE1qx0uP5BYRVJd0J3AiiVLgFtZRj3LrdX8EAG', '081200000004', 'Jl. Ketintang No. 30, Ketintang, Wonocolo, Surabaya', 'warga', 0),
(5, 'Mitra Pengepul Satu', 'pengepul1@bumikarya.id', '$2b$10$DYJ05trurPmm62ZlE1qx0uP5BYRVJd0J3AiiVLgFtZRj3LrdX8EAG', '081200000005', 'Jl. Ketintang No. 1, Ketintang, Wonocolo, Surabaya', 'pengepul', 0),
(6, 'Mitra Pengepul Dua', 'pengepul2@bumikarya.id', '$2b$10$DYJ05trurPmm62ZlE1qx0uP5BYRVJd0J3AiiVLgFtZRj3LrdX8EAG', '081200000006', 'Jl. Ketintang No. 2, Ketintang, Wonocolo, Surabaya', 'pengepul', 0),
(7, 'Bot BumiKarya', 'bot@bumikarya.id', '$2b$10$ia1/1GDNwDu3Q1zHI99fr.Byj67hl9eRg31h5b9Vdm328vJQTG62u', NULL, NULL, 'warga', 0);

-- ===== TREE WILAYAH: Surabaya → Wonocolo → Ketintang =====
INSERT INTO wilayah (id, parent_id, nama, tingkat) VALUES
(1, NULL, 'Surabaya', 'kota'),
(2, 1, 'Wonocolo', 'kecamatan'),
(3, 2, 'Ketintang', 'kelurahan');

-- ===== TREE KATEGORI: tipe 'bekas' (minimal 3 tingkat) =====
INSERT INTO kategori (id, parent_id, nama, tipe) VALUES
(1, NULL, 'Plastik', 'bekas'),
(2, 1, 'Botol', 'bekas'),
(3, 2, 'Botol PET', 'bekas'),
(4, NULL, 'Kertas', 'bekas'),
(5, 4, 'Kardus', 'bekas'),
(6, NULL, 'Logam', 'bekas'),
(7, 6, 'Kaleng', 'bekas'),
(8, NULL, 'Kain', 'bekas'),
(9, 8, 'Perca', 'bekas');

-- ===== TREE KATEGORI: tipe 'kerajinan' (minimal 3 tingkat) =====
INSERT INTO kategori (id, parent_id, nama, tipe) VALUES
(10, NULL, 'Kerajinan Plastik', 'kerajinan'),
(11, 10, 'Tas', 'kerajinan'),
(12, 11, 'Tas Botol PET', 'kerajinan'),
(13, NULL, 'Kerajinan Kertas', 'kerajinan'),
(14, 13, 'Hiasan', 'kerajinan'),
(15, NULL, 'Kerajinan Logam', 'kerajinan'),
(16, 15, 'Lampu Kaleng', 'kerajinan'),
(17, NULL, 'Kerajinan Kain', 'kerajinan'),
(18, 17, 'Boneka Perca', 'kerajinan');

-- ===== PENGEPUL KETINTANG (6 pengepul PLACEHOLDER) =====
-- TODO_VERIFIKASI: ganti dengan data asli dari Google Maps/survei
INSERT INTO pengepul (id, user_id, wilayah_id, nama_usaha, alamat, lat, lng, no_wa, jam_buka, bisa_jemput, terverifikasi) VALUES
(1, 5, 3, 'Pengepul Contoh 1', 'Jl. Ketintang No. 1, Ketintang, Wonocolo, Surabaya', -7.3135, 112.7265, '081200000011', '08.00-17.00', 1, 1),
(2, 6, 3, 'Pengepul Contoh 2', 'Jl. Ketintang No. 2, Ketintang, Wonocolo, Surabaya', -7.3128, 112.7278, '081200000012', '08.00-17.00', 1, 1),
(3, NULL, 3, 'Pengepul Contoh 3', 'Jl. Ketintang No. 3, Ketintang, Wonocolo, Surabaya', -7.3142, 112.7252, '081200000013', '07.00-16.00', 1, 0),
(4, NULL, 3, 'Pengepul Contoh 4', 'Jl. Ketintang No. 4, Ketintang, Wonocolo, Surabaya', -7.3119, 112.7249, '081200000014', '08.00-17.00', 0, 0),
(5, NULL, 3, 'Pengepul Contoh 5', 'Jl. Ketintang No. 5, Ketintang, Wonocolo, Surabaya', -7.3151, 112.7281, '081200000015', '09.00-18.00', 1, 0),
(6, NULL, 3, 'Pengepul Contoh 6', 'Jl. Ketintang No. 6, Ketintang, Wonocolo, Surabaya', -7.3125, 112.7290, '081200000016', '08.00-16.00', 1, 0);

-- ===== HARGA BARANG BEKAS PER KG (kategori daun: Botol PET=3, Kardus=5, Kaleng=7, Perca=9) =====
INSERT INTO harga_bekas (pengepul_id, kategori_id, harga_per_kg) VALUES
(1, 3, 3000), (1, 5, 2000), (1, 7, 5000), (1, 9, 1500),
(2, 3, 3200), (2, 5, 1800), (2, 7, 5200), (2, 9, 1200),
(3, 3, 2800), (3, 5, 2100), (3, 7, 4800), (3, 9, 1500),
(4, 3, 3000), (4, 5, 2000), (4, 7, 5000), (4, 9, 1000),
(5, 3, 3500), (5, 5, 2200), (5, 7, 5500), (5, 9, 1500),
(6, 3, 2900), (6, 5, 1900), (6, 7, 4900), (6, 9, 1300);

-- ===== GRAPH: node lokasi (1-6 = pengepul, 7-9 = persimpangan jalan Ketintang) =====
INSERT INTO lokasi_node (id, nama, lat, lng, pengepul_id) VALUES
(1, 'Pengepul Contoh 1', -7.3135, 112.7265, 1),
(2, 'Pengepul Contoh 2', -7.3128, 112.7278, 2),
(3, 'Pengepul Contoh 3', -7.3142, 112.7252, 3),
(4, 'Pengepul Contoh 4', -7.3119, 112.7249, 4),
(5, 'Pengepul Contoh 5', -7.3151, 112.7281, 5),
(6, 'Pengepul Contoh 6', -7.3125, 112.7290, 6),
(7, 'Pertigaan Jl. Ketintang - Jl. Raya Ketintang', -7.3130, 112.7260, NULL),
(8, 'Perempatan Jl. Ketintang - Jl. Ketintang Baru', -7.3140, 112.7270, NULL),
(9, 'Pertigaan Jl. Ketintang - Jl. Siwalankerto', -7.3120, 112.7280, NULL);

-- ===== GRAPH: sisi jalan (dua arah, jarak dalam meter) =====
-- Rantai pengepul lewat persimpangan: 1-7-2-9-6, 7-3, 8-4, 8-5, 7-8, 8-9
INSERT INTO lokasi_edge (dari_node, ke_node, jarak_meter) VALUES
(1, 7, 120), (7, 1, 120),
(7, 2, 250), (2, 7, 250),
(7, 3, 180), (3, 7, 180),
(7, 8, 200), (8, 7, 200),
(8, 4, 320), (4, 8, 320),
(8, 5, 210), (5, 8, 210),
(8, 9, 260), (9, 8, 260),
(9, 2, 150), (2, 9, 150),
(9, 6, 190), (6, 9, 190),
(3, 4, 400), (4, 3, 400);

-- ===== PRODUK KERAJINAN CONTOH (10 produk) =====
-- Kategori: 12 Tas Botol PET, 14 Hiasan, 16 Lampu Kaleng, 18 Boneka Perca
-- status_review='disetujui' supaya produk contoh langsung tampil di katalog
-- (produk baru yang dibuat penjual mulai dari 'draft' dan wajib di-ACC admin).
-- Nilai foto di bawah SUDAH nilai Revisi 4 (migrasi 004): foto asli di
-- public/images/produk/ (bukan hotlink).
INSERT INTO produk (id, penjual_id, kategori_id, nama, deskripsi, bahan_bekas, harga, stok, foto, aktif, status_review) VALUES
(1, 2, 12, 'Tas Belanja Botol PET', 'Tas belanja anyaman dari botol PET bekas, kuat dan bisa dicuci.', 'botol PET', 75000, 10, '/images/produk/produk-01-tas-belanja-pet.jpg', 1, 'disetujui'),
(2, 2, 12, 'Tas Selempang Botol PET', 'Tas selempang ringan dari anyaman botol PET warna-warni.', 'botol PET', 95000, 8, '/images/produk/produk-02-tas-selempang-pet.jpg', 1, 'disetujui'),
(3, 3, 14, 'Hiasan Dinding Kardus', 'Hiasan dinding motif batik dari kardus bekas yang dilapisi cat.', 'kardus', 45000, 12, '/images/produk/produk-03-hiasan-dinding-kardus.jpg', 1, 'disetujui'),
(4, 3, 14, 'Bingkai Foto Kardus', 'Bingkai foto ukuran 4R dari kardus bekas, finishing rapi.', 'kardus', 30000, 15, '/images/produk/produk-04-bingkai-foto-kardus.jpg', 1, 'disetujui'),
(5, 4, 16, 'Lampu Gantung Kaleng', 'Lampu gantung dari kaleng bekas dengan lubang motif, cahaya hangat.', 'kaleng', 120000, 5, '/images/produk/produk-05-lampu-gantung-kaleng.jpg', 1, 'disetujui'),
(6, 4, 16, 'Lampu Meja Kaleng', 'Lampu meja dari kaleng bekas, cocok untuk meja belajar.', 'kaleng', 85000, 7, '/images/produk/produk-06-lampu-meja-kaleng.jpg', 1, 'disetujui'),
(7, 2, 18, 'Boneka Perca Kelinci', 'Boneka kelinci dari kain perca, isi dakron, aman untuk anak.', 'kain perca', 55000, 9, '/images/produk/produk-07-boneka-perca-kelinci.jpg', 1, 'disetujui'),
(8, 3, 18, 'Boneka Perca Beruang', 'Boneka beruang dari kain perca motif, jahitan kuat.', 'kain perca', 65000, 6, '/images/produk/produk-08-boneka-perca-beruang.jpg', 1, 'disetujui'),
(9, 4, 12, 'Dompet Koin Botol PET', 'Dompet koin kecil dari anyaman botol PET, ritsleting kuat.', 'botol PET', 25000, 20, '/images/produk/produk-09-dompet-koin-pet.jpg', 1, 'disetujui'),
(10, 2, 14, 'Vas Bunga Kardus', 'Vas bunga dari gulungan kardus bekas, dilapisi anti air.', 'kardus', 40000, 11, '/images/produk/produk-10-vas-bunga-kardus.jpg', 1, 'disetujui');

-- ===== PENGATURAN POIN AWAL (Fitur 3) =====
INSERT INTO pengaturan_poin (kunci, nilai) VALUES
('poin_per_kg', 10),
('rupiah_per_poin_beli', 10000),
('nilai_poin_rupiah', 100),
('maks_potongan_persen', 50);

-- ===== PENGATURAN SISTEM AWAL (escrow + moderasi) =====
-- TODO: ganti rekening_admin_* dengan rekening/QRIS admin yang sebenarnya
-- sebelum demo; nilai 'TODO' berarti instruksi bayar belum bisa ditampilkan.
-- ukuran_gambar_maks_kb / dimensi_gambar_maks_px: revisi 2 (admin butir 6).
INSERT INTO pengaturan_sistem (kunci, nilai) VALUES
('komisi_per_item', '1000'),
('batas_bayar_jam', '24'),
('auto_selesai_hari', '3'),
('harga_minimum_tambahan', '1000'),
('potongan_poin_ditanggung', 'platform'),
('rekening_admin_bank', 'TODO'),
('rekening_admin_no', 'TODO'),
('rekening_admin_nama', 'TODO'),
('ukuran_gambar_maks_kb', '2048'),
('dimensi_gambar_maks_px', '2000');

-- ===== TOKO PENJUAL CONTOH (revisi 2) =====
-- Warga 1-3 sudah punya produk contoh di atas, jadi toko mereka langsung
-- 'disetujui' (sama seperti yang dilakukan migrasi data 003_revisi2.sql).
-- INSERT IGNORE MySQL -> ON CONFLICT (user_id) DO NOTHING.
INSERT INTO toko (user_id, nama_toko, alamat, no_hp, status) VALUES
(2, 'Warga Satu', 'Jl. Ketintang No. 10, Ketintang, Wonocolo, Surabaya', '081200000002', 'disetujui'),
(3, 'Warga Dua', 'Jl. Ketintang No. 20, Ketintang, Wonocolo, Surabaya', '081200000003', 'disetujui'),
(4, 'Warga Tiga', 'Jl. Ketintang No. 30, Ketintang, Wonocolo, Surabaya', '081200000004', 'disetujui')
ON CONFLICT (user_id) DO NOTHING;

-- ===== RESET SEQUENCE IDENTITY =====
-- INSERT id eksplisit di atas tidak memajukan sequence identity; tanpa ini
-- INSERT berikutnya (tanpa id) akan bentrok dengan id seed. COALESCE(...,0)
-- menangani tabel yang masih kosong (sequence mulai dari 1).
-- pengaturan_sistem dan pengaturan_poin TIDAK punya kolom id -> tidak ada
-- di daftar ini.
SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE((SELECT MAX(id) FROM users), 1));
SELECT setval(pg_get_serial_sequence('wilayah', 'id'), COALESCE((SELECT MAX(id) FROM wilayah), 1));
SELECT setval(pg_get_serial_sequence('kategori', 'id'), COALESCE((SELECT MAX(id) FROM kategori), 1));
SELECT setval(pg_get_serial_sequence('pengepul', 'id'), COALESCE((SELECT MAX(id) FROM pengepul), 1));
SELECT setval(pg_get_serial_sequence('harga_bekas', 'id'), COALESCE((SELECT MAX(id) FROM harga_bekas), 1));
SELECT setval(pg_get_serial_sequence('lokasi_node', 'id'), COALESCE((SELECT MAX(id) FROM lokasi_node), 1));
SELECT setval(pg_get_serial_sequence('lokasi_edge', 'id'), COALESCE((SELECT MAX(id) FROM lokasi_edge), 1));
SELECT setval(pg_get_serial_sequence('setoran', 'id'), COALESCE((SELECT MAX(id) FROM setoran), 1));
SELECT setval(pg_get_serial_sequence('setoran_item', 'id'), COALESCE((SELECT MAX(id) FROM setoran_item), 1));
SELECT setval(pg_get_serial_sequence('produk', 'id'), COALESCE((SELECT MAX(id) FROM produk), 1));
SELECT setval(pg_get_serial_sequence('produk_review', 'id'), COALESCE((SELECT MAX(id) FROM produk_review), 1));
SELECT setval(pg_get_serial_sequence('rekening_penjual', 'id'), COALESCE((SELECT MAX(id) FROM rekening_penjual), 1));
SELECT setval(pg_get_serial_sequence('keranjang_item', 'id'), COALESCE((SELECT MAX(id) FROM keranjang_item), 1));
SELECT setval(pg_get_serial_sequence('pembayaran', 'id'), COALESCE((SELECT MAX(id) FROM pembayaran), 1));
SELECT setval(pg_get_serial_sequence('pesanan', 'id'), COALESCE((SELECT MAX(id) FROM pesanan), 1));
SELECT setval(pg_get_serial_sequence('pencairan', 'id'), COALESCE((SELECT MAX(id) FROM pencairan), 1));
SELECT setval(pg_get_serial_sequence('ledger_platform', 'id'), COALESCE((SELECT MAX(id) FROM ledger_platform), 1));
SELECT setval(pg_get_serial_sequence('pesanan_item', 'id'), COALESCE((SELECT MAX(id) FROM pesanan_item), 1));
SELECT setval(pg_get_serial_sequence('poin_ledger', 'id'), COALESCE((SELECT MAX(id) FROM poin_ledger), 1));
SELECT setval(pg_get_serial_sequence('aktivitas_log', 'id'), COALESCE((SELECT MAX(id) FROM aktivitas_log), 1));
SELECT setval(pg_get_serial_sequence('toko', 'id'), COALESCE((SELECT MAX(id) FROM toko), 1));
SELECT setval(pg_get_serial_sequence('notifikasi', 'id'), COALESCE((SELECT MAX(id) FROM notifikasi), 1));
SELECT setval(pg_get_serial_sequence('pesan_room', 'id'), COALESCE((SELECT MAX(id) FROM pesan_room), 1));
SELECT setval(pg_get_serial_sequence('pesan', 'id'), COALESCE((SELECT MAX(id) FROM pesan), 1));
SELECT setval(pg_get_serial_sequence('voucher', 'id'), COALESCE((SELECT MAX(id) FROM voucher), 1));
SELECT setval(pg_get_serial_sequence('penukaran_voucher', 'id'), COALESCE((SELECT MAX(id) FROM penukaran_voucher), 1));
SELECT setval(pg_get_serial_sequence('klaim_harian', 'id'), COALESCE((SELECT MAX(id) FROM klaim_harian), 1));
