# SPESIFIKASI TAMBAHAN: Admin sebagai Perantara Pembayaran dan Moderator Produk (BumiKarya)

> Salinan isi file `promt_strukdat_admin.pdf` (judul asli: `prompt_bumikarya_admin.md`, 7 halaman) yang diunggah Saburo pada 2026-11-30. Ini adalah PERUBAHAN pada proyek BumiKarya yang sudah berjalan, BUKAN proyek baru. Baca dulu kode, skema, dan dokumen yang sudah ada, lalu tambahkan fitur ini tanpa merusak fitur lama.

## KONTEKS

BumiKarya adalah platform bank sampah digital (SDG 12) dengan marketplace kerajinan dari barang bekas, peta pengepul Ketintang, dan poin reward. Role yang ada: `warga`, `pengepul`, `admin`. Struktur data wajib (Stack, Queue, Linked List, Rekursif, Tree, Graph) dan database multi-user sudah ada dan **tidak boleh dihapus atau dilemahkan**.

## TUJUAN PERUBAHAN

Role `admin` diperluas menjadi **pengatur sistem pembayaran dan moderator produk**:

1. **Moderasi produk:** setiap kerajinan yang diunggah penjual harus **di-ACC admin** sebelum tampil dan bisa dijual.
2. **Pembayaran lewat perantara admin (escrow):** pembeli tidak membayar langsung ke penjual. Uang masuk ke admin, ditahan, lalu diteruskan ke penjual setelah pesanan selesai, dikurangi **komisi Rp1.000 per item yang terjual**.

Ruang lingkup: hanya **marketplace kerajinan (Fitur 1)**. Transaksi barang bekas ke pengepul tidak berubah.

## 1. ALUR MODERASI PRODUK

Status produk: `draft` → `menunggu_review` → `disetujui` | `ditolak` (+ `ditangguhkan` bila admin mencabut produk yang sudah tayang).

- Penjual membuat produk, lalu menekan **"Ajukan untuk Dijual"**. Status menjadi `menunggu_review`.
- Hanya produk `disetujui` yang tampil di katalog, bisa masuk keranjang, dan bisa dibeli. Produk lain hanya terlihat oleh pemiliknya dan admin.
- Admin membuka halaman **"Review Produk"**: daftar antrean produk menunggu review (urut waktu pengajuan, yang paling lama di atas), lengkap dengan foto, deskripsi, harga, bahan bekas, dan profil penjual.
- Admin memilih **Setujui** atau **Tolak**. Alasan wajib diisi saat menolak dan ditampilkan ke penjual. Penjual bisa memperbaiki lalu mengajukan ulang.
- Jika penjual mengedit produk yang sudah `disetujui` pada field penting (nama, harga, foto, bahan bekas, deskripsi), status kembali ke `menunggu_review`.
- Semua keputusan dicatat di tabel `produk_review` (siapa, kapan, keputusan, alasan).
- Panduan kelayakan yang ditampilkan ke admin: produk memang olahan barang bekas, tidak menjual barang berbahaya atau ilegal, foto dan deskripsi jelas. Tampilkan sebagai checklist bantu, bukan otomatis.

**Penerapan struktur data (tanpa istilah teknis di UI):**
- **Queue** dipakai untuk antrean review produk (FIFO, memakai class `Queue` yang sudah ada). Di UI tampil biasa sebagai "Menunggu review (12)".
- **Stack** dipakai untuk tombol **"Batalkan keputusan terakhir"** milik admin (undo setuju/tolak, selama belum ada pesanan atas produk itu). Persist ke `aktivitas_log`.

## 2. ALUR PEMBAYARAN LEWAT ADMIN (ESCROW)

Status pembayaran: `menunggu_bayar` → `menunggu_verifikasi` → `dana_ditahan` → `dilepas_ke_penjual` (alur sukses); cabang: `ditolak_bukti`, `kedaluwarsa`, `refund`.

Langkah:
1. **Checkout:** pembeli memilih alamat, opsi pakai poin, lalu sistem membuat pesanan dan instruksi pembayaran ke **rekening/QRIS milik admin** (nilai disimpan di `pengaturan_sistem`, bukan hardcode). Tampilkan nominal pasti dan batas waktu bayar (default 24 jam, bisa diatur).
2. **Bukti bayar:** pembeli mengunggah foto bukti transfer (validasi tipe dan ukuran file).
3. **Verifikasi admin:** admin memeriksa bukti di halaman **"Verifikasi Pembayaran"**, lalu **Terima** atau **Tolak** (alasan wajib). Jika diterima, status menjadi `dana_ditahan` dan penjual baru diberi tahu untuk memproses pesanan. **Penjual tidak boleh memproses pesanan sebelum dana ditahan.**
4. **Pemenuhan pesanan:** penjual memproses dan mengirim. Pembeli menekan **"Pesanan Diterima"**. Jika pembeli tidak konfirmasi dalam N hari setelah status `dikirim` (default 3 hari, bisa diatur), sistem otomatis menganggap selesai.
5. **Pencairan ke penjual:** setelah pesanan `selesai`, admin membuka halaman **"Pencairan Dana"**, mentransfer manual ke rekening penjual, mengunggah bukti transfer, lalu menandai `dilepas_ke_penjual`. Hanya saat itu dana tercatat sebagai milik penjual.
6. **Sengketa/refund:** pembeli dapat mengajukan keluhan sebelum konfirmasi. Admin bisa memutuskan `refund` ke pembeli atau tetap mencairkan ke penjual, dengan catatan alasan.
7. **Pembatalan:** pesanan `menunggu_bayar` yang melewati batas waktu otomatis `kedaluwarsa`, stok dikembalikan.

**Simulasi:** karena ini proyek kuliah, jangan integrasi payment gateway sungguhan. Transfer dilakukan manual dan dibuktikan dengan unggah foto. Beri label jelas **"Mode Simulasi"** di halaman pembayaran dan README, dan siapkan antarmuka `PaymentService` agar nanti mudah diganti gateway asli.

## 3. RUMUS KOMISI DAN POIN

- **Komisi admin = Rp1.000 × jumlah item (unit) terjual**, bukan per pesanan atau per jenis produk. Contoh: 1 pesanan berisi 3 tas + 2 dompet = 5 item → komisi Rp5.000. Nilai `komisi_per_item` disimpan di `pengaturan_sistem` (default 1000).
- **Dana penjual = subtotal produk milik penjual itu − komisi.**
- Jika satu keranjang berisi produk dari beberapa penjual, pecah menjadi **satu pesanan per penjual** (sudah ada di skema `pesanan`), tetapi pembeli cukup sekali bayar dan sekali upload bukti. Tambahkan tabel `pembayaran` yang menaungi beberapa `pesanan`.
- **Validasi:** komisi tidak boleh membuat dana penjual negatif. Jika harga satuan < komisi per item, tolak pada saat penjual membuat produk (harga minimal = `komisi_per_item` + Rp1.000, bisa diatur).
- **Potongan poin:** gunakan asumsi bahwa potongan dari poin **ditanggung platform (admin)**, sehingga penjual tetap menerima `subtotal − komisi`. Pembeli membayar `subtotal − potongan poin` ke admin. Catat selisihnya di laporan sebagai **"subsidi poin"**. Buat ini bisa diubah lewat `pengaturan_sistem.potongan_poin_ditanggung` (`platform` atau `penjual`). **Tulis asumsi ini di README dan beri tahu saya jika ada konflik logika.**
- Poin pembelian ditambahkan ke pembeli hanya setelah pesanan `selesai` (aturan lama tetap).
- Semua angka uang memakai integer rupiah. Perhitungan dilakukan di server, bukan di frontend.

## 4. PERUBAHAN DATABASE

Buat file migrasi `database/migrations/002_admin_escrow.sql` (jangan menimpa `schema.sql` lama) dan perbarui `schema.sql`, `seed.sql`, serta `ERD.md`.

```sql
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
```

**Migrasi data:** produk yang sudah ada di-set `disetujui` agar katalog tidak kosong. Pesanan lama biarkan `pembayaran_id` NULL.

**Aturan database:** semua langkah yang mengubah uang, stok, atau poin (verifikasi bayar, pelepasan dana, refund, auto-selesai) **wajib dalam transaksi** dengan `SELECT ... FOR UPDATE`. Setiap perubahan status pembayaran tidak boleh terjadi dua kali (idempotent): cek status saat ini sebelum mengubah, supaya klik ganda tidak mencairkan dua kali. Setiap perubahan uang dicatat di `ledger_platform`.

## 5. HALAMAN DAN FITUR BARU

**Admin (area `/admin`, hanya role admin):**
- **Review Produk:** antrean produk, detail, setujui/tolak dengan alasan, riwayat keputusan, tombol batalkan keputusan terakhir, tombol tangguhkan produk yang sudah tayang.
- **Verifikasi Pembayaran:** daftar pembayaran `menunggu_verifikasi`, pratinjau bukti bayar, nominal dibandingkan tagihan, terima/tolak.
- **Pencairan Dana:** daftar pesanan `siap_cair` (selesai dan dana ditahan), rekening penjual, rincian (subtotal, jumlah item, komisi, dana penjual), unggah bukti transfer, tandai selesai.
- **Sengketa/Refund:** keputusan refund atau cairkan.
- **Laporan Keuangan:** total uang ditahan, total komisi (Rp1.000 × item), total sudah dicairkan, subsidi poin, filter tanggal, ekspor CSV.
- **Pengaturan Sistem:** edit komisi per item, batas waktu, rekening admin.

**Penjual:** status review tiap produk (badge + alasan penolakan), tombol ajukan/ajukan ulang, form rekening pencairan, daftar pesanan dengan status dana ("Menunggu dana ditahan", "Siap dikirim", "Dana dicairkan"), rincian pendapatan per pesanan (kotor, komisi, bersih).

**Pembeli:** halaman instruksi bayar dan unggah bukti, status pembayaran, tombol "Pesanan Diterima", tombol "Ajukan Keluhan".

Tampilan tetap tanpa istilah struktur data. Gunakan konsistensi desain yang sudah ada.

## 6. KEAMANAN

- Middleware role pada semua rute `/admin`; penjual hanya bisa melihat produk dan pesanannya sendiri; pembeli hanya pembayarannya sendiri (cegah IDOR).
- Harga, komisi, dan total **dihitung ulang di server** dari database, jangan percaya nilai dari form.
- Validasi unggahan bukti (jpg/png, maks 2 MB, nama file di-random, simpan di luar folder yang bisa dieksekusi).
- Setiap aksi admin dicatat (siapa, kapan, apa) di `aktivitas_log` atau tabel audit.
- Nomor rekening hanya terlihat oleh admin dan pemiliknya.

## 7. PENGUJIAN (tambahkan ke Jest dan `docs/PENGUJIAN.md`)

1. Produk `draft` / `ditolak` / `menunggu_review` tidak muncul di katalog dan tidak bisa ditambahkan ke keranjang lewat request langsung.
2. Hanya admin yang bisa menyetujui; warga mendapat 403.
3. Menolak tanpa alasan gagal.
4. Edit field penting pada produk tayang mengembalikan status ke `menunggu_review`.
5. Komisi: 5 item (3 + 2) → komisi Rp5.000; dana penjual = subtotal − 5.000.
6. Keranjang multi-penjual menghasilkan 1 pembayaran dan beberapa pesanan dengan komisi masing-masing benar.
7. Penjual tidak bisa memproses pesanan sebelum `dana_ditahan`.
8. Pencairan tidak bisa dilakukan dua kali (klik ganda / dua request paralel).
9. Pembayaran kedaluwarsa mengembalikan stok dan poin yang sempat dipakai.
10. Refund tidak menambahkan poin pembelian dan tidak membuat saldo poin negatif.
11. Total `ledger_platform` konsisten dengan jumlah di laporan keuangan.
12. Pesanan yang tidak dikonfirmasi N hari otomatis `selesai` (uji dengan mengubah waktu).

## 8. DOKUMENTASI

Perbarui `README.md` (alur baru dan asumsi, termasuk **mode simulasi** dan siapa yang menanggung potongan poin), `ERD.md`, `docs/PENGUJIAN.md`, dan `docs/SKENARIO_DEMO.md` (tambahkan urutan demo: penjual ajukan produk → admin ACC → pembeli bayar → admin verifikasi → penjual kirim → pembeli konfirmasi → admin cairkan, tampilkan komisi). Tambahkan di `docs/STRUKTUR_DATA.md` pemakaian Queue (antrean review) dan Stack (undo keputusan admin).

## 9. CARA KERJA

1. Baca dulu struktur proyek yang ada, lalu beri rencana singkat perubahan (file yang disentuh) dan langsung kerjakan.
2. Urutan: migrasi database → service komisi/pembayaran + test → moderasi produk → alur pembayaran → pencairan → laporan → UI → dokumentasi.
3. Jalankan seluruh test lama dan baru; pastikan fitur lama (peta, setoran, poin, keranjang) tetap berjalan.
4. Di akhir, beri ringkasan file yang berubah dan bagian bertanda `TODO` (rekening admin, dsb.).

**Kriteria selesai:** produk baru tidak bisa dijual sebelum di-ACC admin; semua pembayaran lewat admin; komisi tepat Rp1.000 per item; dana penjual hanya cair setelah pesanan selesai dan tidak bisa cair ganda; seluruh test lulus; dokumentasi diperbarui.
