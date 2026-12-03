-- ============================================================================
-- BumiKarya — Migrasi 002: Admin sebagai perantara pembayaran (escrow)
-- dan moderator produk (lihat SPESIFIKASI_ADMIN.md §4).
--
-- Cara pakai (PENTING: selalu pakai --default-character-set=utf8mb4,
-- impor tanpa charset ini pernah membuat karakter en-dash jadi mojibake):
--   mysql --default-character-set=utf8mb4 -h 127.0.0.1 -u <user> -p bumikarya \
--     < database/migrations/002_admin_escrow.sql
--
-- Bila instalasi memakai database/schema.sql yang BARU (sudah berisi semua
-- tabel/kolom di bawah), migrasi ini TIDAK perlu dijalankan lagi.
-- ============================================================================

USE bumikarya;

-- Moderasi produk
ALTER TABLE produk
  ADD COLUMN status_review
ENUM('draft','menunggu_review','disetujui','ditolak','ditangguhkan')
    NOT NULL DEFAULT 'draft' AFTER aktif,
  ADD COLUMN diajukan_at TIMESTAMP NULL,
  ADD COLUMN alasan_penolakan VARCHAR(255) NULL;

CREATE TABLE produk_review (
  id INT AUTO_INCREMENT PRIMARY KEY,
  produk_id INT NOT NULL,
  admin_id INT NOT NULL,
  keputusan ENUM('disetujui','ditolak','ditangguhkan','dibatalkan') NOT NULL,
  alasan VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (produk_id) REFERENCES produk(id),
  FOREIGN KEY (admin_id) REFERENCES users(id)
);

-- Rekening penjual (untuk pencairan)
CREATE TABLE rekening_penjual (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  nama_bank VARCHAR(50) NOT NULL,
  no_rekening VARCHAR(30) NOT NULL,
  atas_nama VARCHAR(100) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Satu pembayaran bisa menaungi beberapa pesanan (multi-penjual)
CREATE TABLE pembayaran (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kode_bayar VARCHAR(20) NOT NULL UNIQUE,
  pembeli_id INT NOT NULL,
  total_tagihan INT NOT NULL,            -- yang harus dibayar ke admin
  potongan_poin_rupiah INT NOT NULL DEFAULT 0,
  bukti_bayar VARCHAR(255) NULL,
  status ENUM('menunggu_bayar','menunggu_verifikasi','dana_ditahan',
              'ditolak_bukti','kedaluwarsa','refund') NOT NULL DEFAULT 'menunggu_bayar',
  batas_bayar DATETIME NOT NULL,
  diverifikasi_oleh INT NULL,
  diverifikasi_at TIMESTAMP NULL,
  alasan_penolakan VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pembeli_id) REFERENCES users(id),
  FOREIGN KEY (diverifikasi_oleh) REFERENCES users(id)
);

ALTER TABLE pesanan
  ADD COLUMN pembayaran_id INT NULL,
  ADD COLUMN jumlah_item INT NOT NULL DEFAULT 0,
  ADD COLUMN komisi_admin INT NOT NULL DEFAULT 0,
  ADD COLUMN dana_penjual INT NOT NULL DEFAULT 0,
  ADD COLUMN status_pencairan ENUM('belum','siap_cair','sudah_cair','refund')
    NOT NULL DEFAULT 'belum',
  -- TAMBAHAN yang diperlukan tapi tidak ada di SPESIFIKASI_ADMIN §4: waktu pesanan
  -- dikirim. Dipakai fitur auto-selesai (pesanan dianggap selesai N hari
  -- setelah dikirim); tidak ada kolom waktu kirim lain di tabel pesanan.
  ADD COLUMN dikirim_at TIMESTAMP NULL,
  ADD FOREIGN KEY (pembayaran_id) REFERENCES pembayaran(id);

-- Pencairan ke penjual
CREATE TABLE pencairan (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pesanan_id INT NOT NULL UNIQUE,
  penjual_id INT NOT NULL,
  admin_id INT NOT NULL,
  jumlah INT NOT NULL,
  bukti_transfer VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pesanan_id) REFERENCES pesanan(id),
  FOREIGN KEY (penjual_id) REFERENCES users(id),
  FOREIGN KEY (admin_id) REFERENCES users(id)
);

-- Buku besar keuangan platform (audit)
CREATE TABLE ledger_platform (
  id INT AUTO_INCREMENT PRIMARY KEY,
  jenis ENUM('uang_masuk','komisi','pencairan','refund','subsidi_poin') NOT NULL,
  jumlah INT NOT NULL,            -- + masuk, - keluar
  pembayaran_id INT NULL,
  pesanan_id INT NULL,
  keterangan VARCHAR(200),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pembayaran_id) REFERENCES pembayaran(id),
  FOREIGN KEY (pesanan_id) REFERENCES pesanan(id)
);

-- Pengaturan sistem
CREATE TABLE pengaturan_sistem (
  kunci VARCHAR(50) PRIMARY KEY,
  nilai VARCHAR(200) NOT NULL
);
INSERT INTO pengaturan_sistem (kunci, nilai) VALUES
  ('komisi_per_item','1000'),
  ('batas_bayar_jam','24'),
  ('auto_selesai_hari','3'),
  ('harga_minimum_tambahan','1000'),
  ('potongan_poin_ditanggung','platform'),
  ('rekening_admin_bank','TODO'),
  ('rekening_admin_no','TODO'),
  ('rekening_admin_nama','TODO');

CREATE INDEX idx_produk_review ON produk(status_review, diajukan_at);
CREATE INDEX idx_pembayaran_status ON pembayaran(status, created_at);
CREATE INDEX idx_pesanan_pencairan ON pesanan(status_pencairan, status);

-- ===== Migrasi data =====
-- Produk yang sudah ada di-set 'disetujui' agar katalog tidak kosong.
UPDATE produk SET status_review = 'disetujui';
-- Pesanan lama dibiarkan pembayaran_id NULL (dibuat sebelum ada escrow).
