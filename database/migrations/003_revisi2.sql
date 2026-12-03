-- ============================================================================
-- BumiKarya — Migrasi 003: Revisi 2 (notifikasi, chat, voucher, klaim harian,
-- toko, pengaturan ukuran gambar, disetujui_at).
-- Lihat SPESIFIKASI_REVISI_2.md (pengguna butir 4, 10, 12, 16, 17, 18; admin
-- butir 5, 6, 7).
--
-- Cara pakai (selalu pakai --default-character-set=utf8mb4):
--   mysql --default-character-set=utf8mb4 -h 127.0.0.1 -u <user> -p <namadb> \
--     < database/migrations/003_revisi2.sql
--
-- CATATAN PENTING: file ini SENGAJA tidak berisi `USE bumikarya;` supaya
-- database target dari baris perintah yang dipakai (bumikarya ATAU
-- bumikarya_test). File schema.sql / seed.sql / migrasi 002 masih berisi
-- `USE bumikarya;`, jadi untuk membangun bumikarya_test dari file-file itu
-- ganti dulu baris USE-nya (mis. sed 's/^USE bumikarya;/USE bumikarya_test;/').
--
-- Migrasi ini IDEMPOTEN (aman dijalankan dua kali): semua CREATE TABLE
-- memakai IF NOT EXISTS, ALTER memakai IF NOT EXISTS / MODIFY dengan
-- definisi yang sama, INSERT memakai INSERT IGNORE, dan migrasi data hanya
-- menyentuh baris yang masih kosong.
-- ============================================================================

-- ===== TOKO (pendaftaran penjual, revisi 2 butir 16) =====
-- Satu pengguna punya paling banyak satu toko (user_id UNIQUE).
-- status 'menunggu' = menunggu persetujuan admin; 'disetujui' = boleh jualan.
CREATE TABLE IF NOT EXISTS toko (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  nama_toko VARCHAR(120) NOT NULL,
  alamat TEXT NULL,
  no_hp VARCHAR(20) NULL,
  nama_bank VARCHAR(50) NULL,
  no_rekening VARCHAR(30) NULL,
  atas_nama VARCHAR(100) NULL,
  status ENUM('menunggu','disetujui','ditolak') NOT NULL DEFAULT 'menunggu',
  alasan_penolakan VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- ===== NOTIFIKASI (revisi 2 butir 12, 18; admin butir 5) =====
CREATE TABLE IF NOT EXISTS notifikasi (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  jenis VARCHAR(50) NOT NULL,
  judul VARCHAR(150) NOT NULL,
  isi TEXT NOT NULL,
  tautan VARCHAR(255) NULL,
  dibaca TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_notifikasi_user_baca (user_id, dibaca)
);

-- ===== CHAT ala Gojek (revisi 2 butir 4, 17; admin butir 7) =====
-- Satu room untuk satu pasangan pengguna (+ konteks). Aturan di kode
-- (src/services/pesan.js): peserta_a < peserta_b SELALU, dan konteks
-- tidak pernah NULL di kode (dinormalisasi jadi 'umum') supaya UNIQUE
-- di bawah benar-benar mencegah room ganda — di MySQL, NULL pada UNIQUE
-- dianggap berbeda-beda sehingga tidak bisa diandalkan.
CREATE TABLE IF NOT EXISTS pesan_room (
  id INT AUTO_INCREMENT PRIMARY KEY,
  peserta_a INT NOT NULL,
  peserta_b INT NOT NULL,
  konteks VARCHAR(50) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (peserta_a) REFERENCES users(id),
  FOREIGN KEY (peserta_b) REFERENCES users(id),
  UNIQUE KEY uk_pesan_room (peserta_a, peserta_b, konteks)
);

CREATE TABLE IF NOT EXISTS pesan (
  id INT AUTO_INCREMENT PRIMARY KEY,
  room_id INT NOT NULL,
  pengirim_id INT NOT NULL,
  isi TEXT NOT NULL,
  dibaca TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (room_id) REFERENCES pesan_room(id),
  FOREIGN KEY (pengirim_id) REFERENCES users(id),
  INDEX idx_pesan_room_waktu (room_id, created_at)
);

-- ===== VOUCHER (revisi 2 butir 10: 1000 poin = voucher Rp1.000) =====
CREATE TABLE IF NOT EXISTS voucher (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  kode VARCHAR(20) NOT NULL UNIQUE,
  nilai INT NOT NULL DEFAULT 1000,
  status ENUM('aktif','dipakai','kedaluwarsa') NOT NULL DEFAULT 'aktif',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  dipakai_at DATETIME NULL,
  pembayaran_id INT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS penukaran_voucher (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  voucher_id INT NOT NULL,
  poin_dipakai INT NOT NULL DEFAULT 1000,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (voucher_id) REFERENCES voucher(id)
);

-- ===== KLAIM POIN HARIAN (revisi 2 butir 10) =====
-- Siklus 7 hari: hari ke-1 = 5 poin, tiap hari +5 (5,10,15,20,25,30,35),
-- setelah hari ke-7 kembali ke hari ke-1. UNIQUE(user_id, tanggal) menjamin
-- satu klaim per hari per pengguna.
CREATE TABLE IF NOT EXISTS klaim_harian (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  tanggal DATE NOT NULL,
  hari_ke TINYINT NOT NULL,
  poin INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  UNIQUE KEY uk_klaim_harian (user_id, tanggal)
);

-- ===== PRODUK: kapan terakhir disetujui admin (revisi 2 butir 14, 15) =====
-- Dipakai katalog untuk urutan "terbaru dari persetujuan admin".
ALTER TABLE produk ADD COLUMN IF NOT EXISTS disetujui_at DATETIME NULL;

-- ===== POIN_LEDGER: jenis baru untuk klaim harian & tukar voucher =====
-- ENUM lama hanya berisi setor_bekas, beli_kerajinan, tukar_potongan,
-- koreksi_admin — tanpa dua nilai ini, tambahPoin('klaim_harian') dan
-- tambahPoin('tukar_voucher') akan gagal. MODIFY dengan definisi lengkap
-- ini idempoten (dijalankan ulang hasilnya sama).
ALTER TABLE poin_ledger
  MODIFY COLUMN jenis
    ENUM('setor_bekas','beli_kerajinan','tukar_potongan','koreksi_admin',
         'klaim_harian','tukar_voucher') NOT NULL;

-- ===== PENGATURAN SISTEM: batas ukuran gambar produk (admin butir 6) =====
INSERT IGNORE INTO pengaturan_sistem (kunci, nilai) VALUES
  ('ukuran_gambar_maks_kb', '2048'),
  ('dimensi_gambar_maks_px', '2000');

-- ===== MIGRASI DATA =====
-- 1) Toko untuk penjual yang sudah punya produk: langsung 'disetujui'
--    supaya katalog yang sudah tayang tidak tiba-tiba kehilangan penjual.
--    nama_toko memakai nama pengguna; alamat/no_hp dari users; rekening
--    dari rekening_penjual bila sudah diisi. INSERT IGNORE: bila toko
--    pengguna itu sudah ada (mis. dibuat lewat pendaftaran), dilewati.
INSERT IGNORE INTO toko (user_id, nama_toko, alamat, no_hp, nama_bank, no_rekening, atas_nama, status)
SELECT DISTINCT
  p.penjual_id,
  u.nama,
  u.alamat,
  u.no_wa,
  r.nama_bank,
  r.no_rekening,
  r.atas_nama,
  'disetujui'
FROM produk p
JOIN users u ON u.id = p.penjual_id
LEFT JOIN rekening_penjual r ON r.user_id = p.penjual_id;

-- 2) Isi produk.disetujui_at untuk produk yang sudah disetujui:
--    dari produk_review terbaru dengan keputusan 'disetujui' bila ada,
--    bila tidak ada dari produk.created_at. Hanya baris yang masih NULL.
UPDATE produk p
SET p.disetujui_at = COALESCE(
  (SELECT MAX(pr.created_at)
     FROM produk_review pr
    WHERE pr.produk_id = p.id AND pr.keputusan = 'disetujui'),
  p.created_at)
WHERE p.status_review = 'disetujui' AND p.disetujui_at IS NULL;
