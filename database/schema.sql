-- ============================================================================
-- BumiKarya — Bank Sampah Digital (Proyek Akhir Struktur Data)
-- File ini dibuat untuk BumiKarya.
-- Berisi skema database MySQL: users, wilayah & kategori (Tree),
-- pengepul, lokasi_node & lokasi_edge (Graph), setoran (Queue),
-- produk & keranjang (Linked List), poin (Fitur 3), dan aktivitas_log (Stack),
-- ditambah moderasi produk + escrow pembayaran admin (produk_review,
-- rekening_penjual, pembayaran, pencairan, ledger_platform, pengaturan_sistem),
-- ditambah revisi 2 (toko, notifikasi, pesan_room, pesan, voucher,
-- penukaran_voucher, klaim_harian, produk.disetujui_at).
-- Cara pakai (database harus sudah dibuat dulu, mis. di XAMPP/phpMyAdmin
-- atau: mysql -u <user> -p -e "CREATE DATABASE bumikarya CHARACTER SET utf8mb4;"):
--   mysql -u <user> -p bumikarya < database/schema.sql
--   mysql -u <user> -p bumikarya_test < database/schema.sql   (database test)
--
-- File ini SENGAJA tidak berisi `USE bumikarya;` supaya bisa dipakai untuk
-- database apa pun yang disebut di baris perintah (dev `bumikarya` maupun
-- test `bumikarya_test`). Versi lama file ini berisi `USE bumikarya;` yang
-- membuat perintah untuk bumikarya_test diam-diam mengisi bumikarya.
--
-- CATATAN: skema ini sudah lengkap dengan semua tabel/kolom escrow dan
-- revisi 2, jadi bila instalasi memakai schema.sql ini, migrasi
-- database/migrations/002_admin_escrow.sql dan
-- database/migrations/003_revisi2.sql TIDAK perlu dijalankan lagi.
-- Migrasi 002/003 hanya untuk database lama yang dibuat dari schema.sql
-- sebelum revisi tersebut.
-- ============================================================================

-- ===== PENGGUNA (multi user) =====
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  no_wa VARCHAR(20),
  alamat TEXT,
  lat DECIMAL(10,7) NULL,
  lng DECIMAL(10,7) NULL,
  role ENUM('warga','pengepul','admin') NOT NULL DEFAULT 'warga',
  saldo_poin INT NOT NULL DEFAULT 0 CHECK (saldo_poin >= 0),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ===== TREE: wilayah =====
CREATE TABLE wilayah (
  id INT AUTO_INCREMENT PRIMARY KEY,
  parent_id INT NULL,
  nama VARCHAR(100) NOT NULL,
  tingkat ENUM('kota','kecamatan','kelurahan') NOT NULL,
  FOREIGN KEY (parent_id) REFERENCES wilayah(id)
);

-- ===== TREE: kategori (barang bekas & kerajinan) =====
CREATE TABLE kategori (
  id INT AUTO_INCREMENT PRIMARY KEY,
  parent_id INT NULL,
  nama VARCHAR(100) NOT NULL,
  tipe ENUM('bekas','kerajinan') NOT NULL,
  FOREIGN KEY (parent_id) REFERENCES kategori(id)
);

-- ===== PENGEPUL =====
CREATE TABLE pengepul (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,            -- akun pengepul (jika ada)
  wilayah_id INT NOT NULL,     -- harus Ketintang
  nama_usaha VARCHAR(120) NOT NULL,
  alamat TEXT NOT NULL,
  lat DECIMAL(10,7) NOT NULL,
  lng DECIMAL(10,7) NOT NULL,
  no_wa VARCHAR(20),
  jam_buka VARCHAR(100),
  bisa_jemput BOOLEAN DEFAULT TRUE,
  terverifikasi BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (wilayah_id) REFERENCES wilayah(id)
);

CREATE TABLE harga_bekas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pengepul_id INT NOT NULL,
  kategori_id INT NOT NULL,
  harga_per_kg INT NOT NULL,
  UNIQUE (pengepul_id, kategori_id),
  FOREIGN KEY (pengepul_id) REFERENCES pengepul(id),
  FOREIGN KEY (kategori_id) REFERENCES kategori(id)
);

-- ===== GRAPH: simpul & sisi peta Ketintang =====
CREATE TABLE lokasi_node (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,   -- "Pengepul X" atau "Pertigaan Jl. Ketintang"
  lat DECIMAL(10,7) NOT NULL,
  lng DECIMAL(10,7) NOT NULL,
  pengepul_id INT NULL,         -- terisi jika node = pengepul
  FOREIGN KEY (pengepul_id) REFERENCES pengepul(id)
);

CREATE TABLE lokasi_edge (
  id INT AUTO_INCREMENT PRIMARY KEY,
  dari_node INT NOT NULL,
  ke_node INT NOT NULL,
  jarak_meter INT NOT NULL,
  FOREIGN KEY (dari_node) REFERENCES lokasi_node(id),
  FOREIGN KEY (ke_node) REFERENCES lokasi_node(id)
);

-- ===== SETORAN BARANG BEKAS (Fitur 2) =====
CREATE TABLE setoran (          -- sekaligus dasar QUEUE
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  pengepul_id INT NOT NULL,
  metode ENUM('antar_sendiri','dijemput') NOT NULL,
  alamat_jemput TEXT NULL,
  nomor_antrean INT NOT NULL,   -- urutan FIFO per pengepul
  status ENUM('menunggu','diterima','ditolak','selesai','dibatalkan') DEFAULT 'menunggu',
  catatan TEXT,
  total_berat_kg DECIMAL(8,2) NULL,
  total_rupiah INT NULL,
  poin_didapat INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (pengepul_id) REFERENCES pengepul(id)
);

CREATE TABLE setoran_item (     -- sekaligus dasar LINKED LIST
  id INT AUTO_INCREMENT PRIMARY KEY,
  setoran_id INT NOT NULL,
  kategori_id INT NOT NULL,
  urutan INT NOT NULL,          -- posisi node dalam list
  perkiraan_kg DECIMAL(8,2) NOT NULL,
  berat_aktual_kg DECIMAL(8,2) NULL,
  harga_per_kg INT NULL,
  FOREIGN KEY (setoran_id) REFERENCES setoran(id) ON DELETE CASCADE,
  FOREIGN KEY (kategori_id) REFERENCES kategori(id)
);

-- ===== KERAJINAN (Fitur 1) =====
CREATE TABLE produk (
  id INT AUTO_INCREMENT PRIMARY KEY,
  penjual_id INT NOT NULL,
  kategori_id INT NOT NULL,
  nama VARCHAR(150) NOT NULL,
  deskripsi TEXT,
  bahan_bekas VARCHAR(200),     -- mis. "botol PET, kardus"
  harga INT NOT NULL CHECK (harga >= 0),
  stok INT NOT NULL DEFAULT 0 CHECK (stok >= 0),
  foto VARCHAR(255),
  aktif BOOLEAN DEFAULT TRUE,
  -- Moderasi produk (admin): hanya produk 'disetujui' yang tampil di katalog
  -- dan bisa dibeli. Produk baru mulai dari 'draft'.
  status_review ENUM('draft','menunggu_review','disetujui','ditolak','ditangguhkan')
    NOT NULL DEFAULT 'draft',
  diajukan_at TIMESTAMP NULL,
  alasan_penolakan VARCHAR(255) NULL,
  disetujui_at DATETIME NULL,   -- revisi 2: waktu terakhir disetujui admin (acuan urutan katalog)
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (penjual_id) REFERENCES users(id),
  FOREIGN KEY (kategori_id) REFERENCES kategori(id)
);

-- Riwayat keputusan moderasi produk (siapa, kapan, keputusan, alasan).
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

-- Rekening penjual (untuk pencairan dana oleh admin).
CREATE TABLE rekening_penjual (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  nama_bank VARCHAR(50) NOT NULL,
  no_rekening VARCHAR(30) NOT NULL,
  atas_nama VARCHAR(100) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE keranjang_item (   -- dasar LINKED LIST keranjang
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  produk_id INT NOT NULL,
  jumlah INT NOT NULL DEFAULT 1,
  urutan INT NOT NULL,
  UNIQUE (user_id, produk_id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (produk_id) REFERENCES produk(id)
);

-- Satu pembayaran (ke rekening admin) bisa menaungi beberapa pesanan
-- (satu pesanan per penjual). Status dana_ditahan = uang sudah diverifikasi
-- admin dan ditahan sampai pesanan selesai.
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

CREATE TABLE pesanan (          -- dasar QUEUE pesanan penjual
  id INT AUTO_INCREMENT PRIMARY KEY,
  pembeli_id INT NOT NULL,
  penjual_id INT NOT NULL,
  pembayaran_id INT NULL,      -- NULL untuk pesanan lama (sebelum ada escrow)
  subtotal INT NOT NULL,
  poin_dipakai INT NOT NULL DEFAULT 0,
  potongan_rupiah INT NOT NULL DEFAULT 0,
  total_bayar INT NOT NULL,
  poin_didapat INT NOT NULL DEFAULT 0,
  jumlah_item INT NOT NULL DEFAULT 0,   -- total unit produk dalam pesanan
  komisi_admin INT NOT NULL DEFAULT 0,  -- Rp1.000 x jumlah_item (bawaan)
  dana_penjual INT NOT NULL DEFAULT 0,  -- subtotal - komisi (- potongan bila ditanggung penjual)
  status ENUM('menunggu','diproses','dikirim','selesai','dibatalkan') DEFAULT 'menunggu',
  status_pencairan ENUM('belum','siap_cair','sudah_cair','refund')
    NOT NULL DEFAULT 'belum',
  nomor_antrean INT NOT NULL,
  alamat_kirim TEXT,
  dikirim_at TIMESTAMP NULL,   -- diisi saat penjual mengirim; acuan auto-selesai
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pembeli_id) REFERENCES users(id),
  FOREIGN KEY (penjual_id) REFERENCES users(id),
  FOREIGN KEY (pembayaran_id) REFERENCES pembayaran(id)
);

-- Pencairan dana ke penjual (satu pesanan hanya bisa dicairkan sekali).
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

-- Buku besar keuangan platform (audit): setiap perubahan uang dicatat di sini.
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

-- Pengaturan sistem (komisi, batas bayar, auto-selesai, rekening admin).
-- Nilai bawaan diisi database/seed.sql; bila kosong, service memakai bawaan.
CREATE TABLE pengaturan_sistem (
  kunci VARCHAR(50) PRIMARY KEY,
  nilai VARCHAR(200) NOT NULL
);

CREATE TABLE pesanan_item (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pesanan_id INT NOT NULL,
  produk_id INT NOT NULL,
  jumlah INT NOT NULL,
  harga_satuan INT NOT NULL,
  FOREIGN KEY (pesanan_id) REFERENCES pesanan(id) ON DELETE CASCADE,
  FOREIGN KEY (produk_id) REFERENCES produk(id)
);

-- ===== POIN (Fitur 3) =====
CREATE TABLE pengaturan_poin (
  kunci VARCHAR(50) PRIMARY KEY,  -- 'poin_per_kg','rupiah_per_poin_beli','nilai_poin_rupiah','maks_potongan_persen'
  nilai INT NOT NULL
);

CREATE TABLE poin_ledger (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  jenis ENUM('setor_bekas','beli_kerajinan','tukar_potongan','koreksi_admin',
             'klaim_harian','tukar_voucher') NOT NULL,  -- 2 jenis terakhir dari revisi 2
  jumlah INT NOT NULL,          -- + tambah, - kurang
  saldo_setelah INT NOT NULL,
  setoran_id INT NULL,
  pesanan_id INT NULL,
  keterangan VARCHAR(200),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (setoran_id) REFERENCES setoran(id),
  FOREIGN KEY (pesanan_id) REFERENCES pesanan(id)
);

-- ===== STACK: riwayat aktivitas / undo =====
CREATE TABLE aktivitas_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  jenis VARCHAR(50) NOT NULL,   -- 'tambah_keranjang','hapus_keranjang','edit_produk','lihat_produk'
  payload JSON NOT NULL,        -- data untuk membalikkan aksi
  sudah_dibatalkan BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_setoran_pengepul_status ON setoran(pengepul_id, status, nomor_antrean);
CREATE INDEX idx_pesanan_penjual_status ON pesanan(penjual_id, status, nomor_antrean);
CREATE INDEX idx_aktivitas_user ON aktivitas_log(user_id, created_at);
CREATE INDEX idx_produk_review ON produk(status_review, diajukan_at);
CREATE INDEX idx_pembayaran_status ON pembayaran(status, created_at);
CREATE INDEX idx_pesanan_pencairan ON pesanan(status_pencairan, status);

-- ===== REVISI 2: toko, notifikasi, chat, voucher, klaim harian =====
-- Toko penjual: satu pengguna paling banyak satu toko (user_id UNIQUE).
-- status 'menunggu' = menunggu persetujuan admin.
CREATE TABLE toko (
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

-- Notifikasi pengguna (pesanan, pembayaran, chat).
CREATE TABLE notifikasi (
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

-- Chat ala Gojek: satu room per pasangan pengguna (+ konteks).
-- Aturan di kode: peserta_a < peserta_b selalu; konteks tidak pernah NULL
-- (dinormalisasi jadi 'umum') supaya UNIQUE mencegah room ganda.
CREATE TABLE pesan_room (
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

CREATE TABLE pesan (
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

-- Voucher: 1000 poin = voucher Rp1.000 (nilai bawaan 1000).
CREATE TABLE voucher (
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

CREATE TABLE penukaran_voucher (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  voucher_id INT NOT NULL,
  poin_dipakai INT NOT NULL DEFAULT 1000,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (voucher_id) REFERENCES voucher(id)
);

-- Klaim poin harian: siklus 7 hari (5,10,15,20,25,30,35 poin).
-- UNIQUE(user_id, tanggal) = satu klaim per hari per pengguna.
CREATE TABLE klaim_harian (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  tanggal DATE NOT NULL,
  hari_ke TINYINT NOT NULL,
  poin INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  UNIQUE KEY uk_klaim_harian (user_id, tanggal)
);
