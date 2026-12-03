# SPESIFIKASI: Membangun Website BumiKarya

> Salinan isi file `promt_strukdat.pdf` (judul asli: `prompt_bumikarya.md`, 11 halaman) yang diunggah Saburo pada 2026-11-30. File ini adalah acuan tunggal untuk membangun aplikasi. Salin seluruh isi di bawah garis ini ke AI coding (Claude Code, Cursor, dll.).

## PERAN

Kamu adalah senior full-stack developer sekaligus dosen Struktur Data. Bangun aplikasi web lengkap dan siap dijalankan untuk proyek akhir mata kuliah **Struktur Data** (S1 Pendidikan Teknologi Informasi). Kode harus rapi, berkomentar bahasa Indonesia, dan mudah dijelaskan saat presentasi.

## 1. KONSEP

- **Nama:** BumiKarya
- **Tagline:** "Dari barang bekas, jadi karya dan poin."
- **Masalah global:** sampah rumah tangga menumpuk dan konsumsi tidak berkelanjutan.
- **SDG:** SDG 12 (Konsumsi dan Produksi Bertanggung Jawab). Pendukung: SDG 11 (Kota Berkelanjutan).
- **Pengguna:**
  - **Warga/Pengguna:** menjual barang bekas ke pengepul, menjual dan membeli kerajinan.
  - **Pengepul/Mitra:** mitra di area Ketintang, Surabaya, mengelola harga dan pesanan barang bekas.
  - **Admin:** mengelola kategori, memverifikasi pengepul, memantau transaksi.
- Platform ini adalah bank sampah digital dengan poin reward. Satu akun dapat menjadi penjual dan pembeli sekaligus.

## 2. FITUR UTAMA

### Fitur 1: Marketplace Kerajinan dari Barang Bekas

- Pengguna bisa **menjual kerajinan**: tambah, edit, hapus produk (nama, foto, deskripsi, harga, stok, kategori, bahan bekas yang dipakai).
- Pengguna bisa **membeli kerajinan** dari penjual lain: katalog, cari, filter kategori, detail produk, keranjang, checkout, riwayat pesanan.
- Saat checkout, pembeli bisa **memakai poin sebagai potongan harga** (lihat Fitur 3).
- Penjual melihat dan memproses pesanan masuk.

### Fitur 2: Jual Beli Barang Bekas dengan Pengepul (fokus Ketintang, Surabaya)

- Halaman **peta interaktif** (gunakan Leaflet + OpenStreetMap, gratis tanpa API key) berisi marker lokasi pengepul di Ketintang. Klik marker untuk melihat nama, alamat, jam buka, kontak (WhatsApp), dan daftar harga per kg.
- Pengguna bisa menghubungi pengepul (tombol WhatsApp) dan membuat **permintaan setor barang bekas**. Pilih salah satu metode:
  1. **Antar sendiri** ke lokasi pengepul, atau
  2. **Dijemput** oleh pengepul ke alamat pengguna.
- Pengguna mengisi jenis barang bekas, perkiraan berat, dan catatan. Pengepul menerima, menolak, atau menyelesaikan permintaan dan memasukkan berat aktual.
- Tombol **"Cari pengepul terdekat"** dan **"Tampilkan rute"** dari lokasi pengguna (lihat Graph di bagian 3).
- **Data lokasi harus nyata.** Siapkan file seed `pengepul_seed.json` berisi 5 sampai 8 pengepul di Ketintang dengan kolom `TODO_VERIFIKASI`. Beri komentar jelas bahwa nama, alamat, dan koordinat harus saya ganti dengan data asli hasil cek Google Maps / survei. Koordinat pusat Ketintang kira-kira `-7.3135, 112.7265`. Jangan mengarang data seolah-olah asli.

### Fitur 3: Poin Reward

- Poin didapat dari dua aktivitas: (a) menyelesaikan setor barang bekas ke pengepul, (b) membeli kerajinan.
- Aturan awal (simpan di tabel `pengaturan_poin` agar bisa diubah admin):
  - Setor barang bekas: **10 poin per kg**.
  - Beli kerajinan: **1 poin per Rp10.000**.
  - Tukar poin: **1 poin = Rp100** potongan, maksimal **50%** dari total belanja.
- Poin hanya bertambah setelah transaksi berstatus `selesai`. Semua perubahan poin dicatat di buku besar poin (`poin_ledger`) agar bisa diaudit. Saldo tidak boleh negatif.
- Halaman "Poin Saya": saldo, riwayat perolehan dan penukaran.

## 3. STRUKTUR DATA WAJIB (ATURAN PALING PENTING)

### Aturan implementasi

- Setiap struktur data harus **diimplementasikan sendiri sebagai class** (jangan hanya memakai `Array.push/pop/shift` atau library). Taruh di folder `src/datastructures/`, satu file per struktur.
- Setiap struktur harus **benar-benar dipakai oleh fitur nyata** dan hasilnya terlihat dari sisi pengguna.
- Di tampilan web **JANGAN menyebut istilah teknis** seperti "Stack", "Queue", "Linked List", "Graph", dsb. Pengguna hanya melihat fitur biasa (contoh: tombol "Batalkan", "Antrean Anda", "Rute"). Penjelasan teknis hanya ada di kode, README, dan dokumentasi.
- Semua struktur punya **unit test** (lihat bagian 6).

### Tabel struktur data

| Struktur | Class | Dipakai untuk (nama fitur di UI) | Operasi wajib |
|---|---|---|---|
| Stack | `Stack` | Riwayat aktivitas dan tombol "Batalkan": undo tambah/hapus item keranjang, undo perubahan produk di dasbor penjual. Juga "Terakhir Dilihat" pada produk. | `push`, `pop`, `peek`, `isEmpty`, `size`, `toArray` |
| Queue | `Queue` | Antrean permintaan setor barang bekas per pengepul (FIFO, nomor antrean tampil ke pengguna: "Anda antrean ke-3"). Juga antrean pesanan kerajinan yang diproses penjual. | `enqueue`, `dequeue`, `front`, `isEmpty`, `size`, `toArray` |
| Linked List | `LinkedList` (singly atau doubly) | Keranjang belanja dan daftar item setoran (jenis barang yang dibuat pengguna dalam satu setoran). Data dinamis, bisa ditambah, dihapus, diubah, diulang (looping) untuk menghitung total. Bisa juga untuk wishlist. | `addFirst`, `addLast`, `insertAt`, `remove`, `find`, `update`, `traverse`, `toArray`, `size` |
| Rekursif | fungsi rekursif di `src/utils/recursion.js` | (1) Menelusuri pohon kategori untuk **menghitung jumlah produk di tiap kategori beserta turunannya**, (2) membuat **breadcrumb** kategori/wilayah, (3) merender menu kategori bertingkat, (4) menghitung total berat barang bekas per kategori induk. | minimal 3 fungsi rekursif dengan base case jelas |
| Tree | `Tree` / `TreeNode` | Kategori hierarkis, misal: Plastik → Botol → Botol PET; Kertas → Kardus; Logam → Kaleng; Kain → Perca. Juga hierarki **wilayah**: Surabaya → Wonocolo → Ketintang. Data dimuat dari tabel `kategori` / `wilayah` (kolom `parent_id`) menjadi pohon di memori. | `insert`, `remove`, `search`, `traverse` (preorder, inorder/level-order), `getPath`, `getDepth` |
| Graph | `Graph` (adjacency list, berbobot) | Peta rute pengepul: simpul = titik lokasi (pengepul dan persimpangan jalan Ketintang), sisi = jalan dengan bobot jarak (meter). Dipakai untuk "Pengepul terdekat" (Dijkstra) dan "Rute ke pengepul" (jalur ditampilkan sebagai polyline di peta). Tambahkan BFS untuk "pengepul dalam jangkauan N langkah". | `addNode`, `addEdge`, `removeEdge`, `neighbors`, `bfs`, `dijkstra`, `shortestPath` |
| Koneksi database | MySQL | Multi user: registrasi, login, role (`warga`, `pengepul`, `admin`), sesi aman. Banyak pengguna bisa memakai aplikasi bersamaan. | CRUD, transaksi (BEGIN/COMMIT) |

**Sinkronisasi dengan database:** Stack, Queue, dan Linked List hidup di memori per sesi, namun state-nya harus dipersist ke database (tabel `aktivitas_log`, `antrean_setor`, `keranjang_item`) supaya tidak hilang saat refresh dan aman untuk multi user. Tree dan Graph dibangun ulang dari tabel database saat server start atau saat data berubah.

## 4. TECH STACK

- **Backend:** Node.js + Express
- **Database:** MySQL (gunakan `mysql2` dengan prepared statement)
- **Frontend:** EJS (server-side render) + Tailwind CSS (CDN) + JavaScript biasa, tampilan responsif (mobile-first)
- **Peta:** Leaflet + OpenStreetMap
- **Auth:** `bcrypt` untuk hash password, `express-session` untuk sesi
- **Upload foto:** `multer` (batasi tipe dan ukuran file)
- **Test:** Jest
- Jika ada alternatif lebih mudah bagi saya (misalnya PHP Laravel), tanyakan dulu sebelum mulai.

## 5. DATABASE (WAJIB)

Buat file `database/schema.sql` dan `database/seed.sql`. Gunakan skema di bawah sebagai dasar (boleh disempurnakan, tetapi jangan mengurangi tabel):

```sql
CREATE DATABASE IF NOT EXISTS bumikarya CHARACTER SET utf8mb4;
USE bumikarya;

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
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (penjual_id) REFERENCES users(id),
  FOREIGN KEY (kategori_id) REFERENCES kategori(id)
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

CREATE TABLE pesanan (          -- dasar QUEUE pesanan penjual
  id INT AUTO_INCREMENT PRIMARY KEY,
  pembeli_id INT NOT NULL,
  penjual_id INT NOT NULL,
  subtotal INT NOT NULL,
  poin_dipakai INT NOT NULL DEFAULT 0,
  potongan_rupiah INT NOT NULL DEFAULT 0,
  total_bayar INT NOT NULL,
  poin_didapat INT NOT NULL DEFAULT 0,
  status ENUM('menunggu','diproses','dikirim','selesai','dibatalkan') DEFAULT 'menunggu',
  nomor_antrean INT NOT NULL,
  alamat_kirim TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pembeli_id) REFERENCES users(id),
  FOREIGN KEY (penjual_id) REFERENCES users(id)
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
  jenis ENUM('setor_bekas','beli_kerajinan','tukar_potongan','koreksi_admin') NOT NULL,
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
```

**Seed data minimal:** 1 admin, 3 akun warga, 2 akun pengepul, pohon wilayah (Surabaya → Wonocolo → Ketintang), pohon kategori minimal 3 tingkat untuk `bekas` dan `kerajinan`, 5 sampai 8 pengepul Ketintang (placeholder, lihat catatan data nyata), node dan sisi graph yang menghubungkan pengepul tersebut, 10 produk kerajinan contoh, dan nilai awal `pengaturan_poin`. Sertakan juga `database/ERD.md` (diagram Mermaid) yang menjelaskan relasi tabel.

**Aturan database:** semua query memakai prepared statement. Proses yang mengubah banyak tabel sekaligus (checkout, penyelesaian setoran, penukaran poin) wajib memakai transaksi dan `SELECT ... FOR UPDATE` pada saldo poin dan stok untuk mencegah race condition antar-user.

## 6. HALAMAN YANG DIBUAT

- **Publik:** beranda (dampak lingkungan, produk unggulan), katalog kerajinan, detail produk, peta pengepul, login, registrasi.
- **Warga:** dasbor, keranjang dan checkout, pesanan saya, toko saya (kelola produk), buat setoran ke pengepul, status setoran dan antrean, poin saya.
- **Pengepul:** dasbor antrean setoran masuk, input berat aktual dan selesai, kelola harga per kategori.
- **Admin:** kelola kategori (tampilan pohon), verifikasi pengepul, kelola node dan sisi peta, pengaturan poin, statistik (total kg terkumpul, jumlah transaksi, pengguna).
- **Desain:** nuansa hijau-tanah yang segar, bersih, mobile-first, aksesibel (kontras cukup, label form jelas), bahasa Indonesia. Tampilkan juga "estimasi dampak" sederhana (misalnya total kg sampah yang tidak berakhir di TPA).

## 7. KEAMANAN DAN PRIVASI (tertulis di ketentuan tugas)

- Password di-hash dengan bcrypt, sesi aman, proteksi CSRF, validasi dan sanitasi semua input, cegah SQL injection dan XSS.
- Pembatasan akses berdasarkan role (middleware). Warga tidak bisa membuka halaman pengepul atau admin.
- Nomor WA dan alamat pengguna hanya ditampilkan ke pihak yang bertransaksi.
- Pakai data dummy yang aman, tidak ada data pribadi nyata di seed.
- Simpan kredensial di `.env` dan sertakan `.env.example`.
- Cantumkan sumber jika memakai template, pustaka, atau kode pihak lain (buat `CREDITS.md`).

## 8. PENGUJIAN DAN DOKUMENTASI (bobot nilai)

1. Unit test Jest untuk setiap struktur data (Stack, Queue, LinkedList, Tree, Graph, fungsi rekursif), termasuk kasus tepi (kosong, satu elemen, elemen tidak ditemukan, graph tidak terhubung).
2. Test alur utama: checkout dengan poin, penyelesaian setoran menambah poin, poin tidak bisa negatif, undo keranjang.
3. `README.md` berisi: deskripsi masalah dan SDG, cara instalasi (`npm install`, import SQL, `.env`, `npm start`), akun demo, struktur folder.
4. `docs/STRUKTUR_DATA.md`: untuk tiap struktur jelaskan fungsi, operasi yang dibuat (tambah, hapus, cari, tampilkan, push/pop, enqueue/dequeue, traversal), letak pemakaian di kode dan fitur, serta alasan pemilihannya, termasuk kompleksitas waktu (Big-O).
5. `docs/PENGUJIAN.md`: tabel skenario uji (langkah, hasil diharapkan, hasil aktual, status) beserta cara menjalankan test.
6. `docs/SKENARIO_DEMO.md`: urutan langkah demo video 5 sampai 7 menit yang menunjukkan semua struktur data bekerja dari sisi pengguna.
7. `docs/KERANGKA_ARTIKEL.md`: kerangka artikel (latar belakang masalah global, SDG 12, solusi, metode, hasil, kesimpulan) untuk bahan artikel dan submit.

## 9. STRUKTUR FOLDER

```
bumikarya/
├── database/ (schema.sql, seed.sql, ERD.md, pengepul_seed.json)
├── src/
│   ├── datastructures/ (Stack.js, Queue.js, LinkedList.js, Tree.js, Graph.js)
│   ├── utils/recursion.js
│   ├── routes/ controllers/ models/ middleware/ services/
│   └── app.js
├── views/ (EJS)
├── public/ (css, js, uploads)
├── tests/
├── docs/
├── .env.example  README.md  CREDITS.md  package.json
```

## 10. CARA KERJA YANG DIMINTA

1. Mulai dengan rencana singkat (arsitektur, urutan pengerjaan), lalu langsung kerjakan tanpa menunggu persetujuan.
2. Kerjakan bertahap: database, struktur data + test, auth, Fitur 2 (peta dan setoran), Fitur 1 (marketplace), Fitur 3 (poin), admin, dokumentasi.
3. Jalankan test dan pastikan aplikasi benar-benar bisa berjalan sebelum menyatakan selesai.
4. Di akhir, berikan **tabel pemetaan**: struktur data → file kode → fitur di UI → cara mengujinya.
5. Tandai bagian yang butuh saya isi manual (data pengepul asli, koordinat, kredensial) dengan `TODO`.
6. **Kriteria selesai:** semua 6 struktur data + database multi-user terpakai nyata dan lolos test; aplikasi bisa dipakai dari registrasi sampai poin ditukar; tidak ada istilah struktur data di tampilan web; dokumentasi lengkap.
