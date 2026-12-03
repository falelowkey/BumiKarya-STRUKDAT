# BumiKarya — Bank Sampah Digital

> "Dari barang bekas, jadi karya dan poin."

BumiKarya adalah aplikasi web bank sampah digital untuk proyek akhir mata kuliah
**Struktur Data** (S1 Pendidikan Teknologi Informasi). Warga bisa menjual barang
bekas ke pengepul di Ketintang, Surabaya, sekaligus menjual dan membeli kerajinan
dari barang bekas di marketplace — dan mendapat poin reward dari kedua aktivitas
itu. Satu akun bisa menjadi penjual dan pembeli sekaligus.

## Masalah dan SDG

Sampah rumah tangga menumpuk dan konsumsi tidak berkelanjutan. BumiKarya menjawab
dengan tiga cara: barang bekas disalurkan ke pengepul (tidak berakhir di TPA),
barang bekas diolah jadi kerajinan yang bisa dijual kembali, dan perilaku itu
diberi insentif poin.

- **SDG 12** — Konsumsi dan Produksi Bertanggung Jawab (utama).
- **SDG 11** — Kota dan Permukiman yang Berkelanjutan (pendukung).

## Fitur utama

1. **Marketplace kerajinan** — tambah/edit/hapus produk, katalog, cari dan filter
   kategori, detail produk, keranjang, checkout (bisa pakai poin sebagai
   potongan), riwayat pesanan, dan dasbor penjual untuk memproses pesanan masuk.
   Setiap produk baru **harus di-ACC admin dulu** sebelum tampil di katalog
   dan bisa dibeli (lihat "Alur marketplace: moderasi → escrow" di bawah).
   Pembayaran tidak langsung ke penjual: pembeli membayar ke **rekening
   admin**, dana ditahan, lalu dicairkan ke penjual setelah pesanan selesai,
   dikurangi komisi Rp1.000 per item.
2. **Jual barang bekas ke pengepul** — peta interaktif Leaflet + OpenStreetMap
   berisi marker pengepul di Ketintang (nama, alamat, jam buka, kontak WhatsApp,
   harga per kg), permintaan setor dengan metode antar sendiri atau dijemput,
   antrean per pengepul, tombol "Cari pengepul terdekat" dan "Tampilkan rute".
3. **Poin reward** — setor barang bekas: 10 poin/kg; beli kerajinan: 1 poin per
   Rp10.000; tukar poin: 1 poin = Rp100 potongan, maksimal 50% dari total
   belanja. Poin hanya bertambah setelah transaksi berstatus `selesai` dan semua
   perubahan dicatat di `poin_ledger`. Saldo tidak boleh negatif.
   **Baru (revisi 2):** 1000 poin bisa ditukar 1 voucher Rp1.000 yang dipakai
   saat checkout (kode unik, tidak bisa dipakai dua kali; total potongan poin
   + voucher tetap maksimal 50% dari subtotal), dan **klaim poin harian**:
   hari ke-1 = 5 poin, bertambah 5 poin tiap hari sampai hari ke-7 (35 poin),
   lalu kembali ke hari ke-1; terlewat sehari mengulang dari hari ke-1.
4. **Peta Ketintang (revisi 2)** — peta kini berpusat di Ketintang (bukan
   seluruh Surabaya) dan dibatasi ke Surabaya Selatan (`maxBounds`, tidak
   bisa digeser keluar); ada **pilihan daerah** (Ketintang, Gayungan,
   Wonocolo, Jemursari, Pagesangan, Bendul Merisi, Margorejo) yang menggeser
   + zoom peta ke daerah itu. Marker **lokasi saya (biru)** dibedakan dari
   **marker pengepul (hijau)** dengan legenda. Klik marker pengepul →
   popup info + tombol **"Kirim Pesan"** (chat dengan pengepul) dan
   **"Setorkan"** (ke form setoran ke pengepul itu). Pengepul bisa
   **mendaftar sendiri** (`/pengepul/daftar`: nama usaha, nomor HP, alamat
   dengan isi otomatis Nominatim + pratinjau peta kecil) — status menunggu
   verifikasi admin, setelah diverifikasi muncul di peta.
5. **Chat di dalam web (revisi 2)** — sistem pesan seperti Gojek:
   warga ↔ pengepul dan warga ↔ admin ("Hubungi Admin"); pesan tersimpan di
   database, halaman room dimuat ulang tiap 15 detik. Admin punya halaman
   "Pesan" berisi semua room dan bisa membalas.
6. **Notifikasi (revisi 2)** — ikon lonceng di nav dengan badge jumlah belum
   dibaca + halaman daftar notifikasi; klik menandai dibaca dan membuka
   tautannya. Penjual diberi tahu saat ada yang membeli produknya, admin
   saat ada pesanan + pembayaran masuk, penjual saat admin menyalurkan dana
   (pencairan), admin saat produk/toko menunggu persetujuan.
7. **Profil + sapaan (revisi 2)** — halaman "Profil Saya" (nama, email,
   nomor HP, alamat, total poin, riwayat pesanan/setoran) yang bisa diedit;
   dasbor warga dan admin menyapa sesuai jam ("Selamat pagi/siang/sore/
   malam, [nama]").
8. **Buka Toko Saya (revisi 2)** — sebelum menjual, pengguna menekan "Buka
   Toko Saya" dan mengisi data diri, alamat, nomor HP, dan rekening yang
   aktif (sekaligus mengisi/memperbarui rekening pencairan). Status toko
   "menunggu persetujuan"; admin menyetujui/menolak di halaman baru
   "Persetujuan Toko". Hanya toko yang disetujui yang bisa menambah produk.
   "Toko Saya" menampilkan status persetujuan tiap produk (menunggu/
   disetujui/ditolak + alasan penolakan).
9. **Katalog dan beranda (revisi 2)** — kategori di katalog kini terisi
   (filter kategori di sebelah kolom cari, berupa dropdown + chip dengan
   jumlah produk) dan kartu produk tidak lagi menampilkan label kategori di
   bawah judul; tampilan awal diurutkan dari **waktu persetujuan admin
   terbaru** (`produk.disetujui_at`). Beranda (warga dan admin) menampilkan
   bagian **"Produk Terbaru"** berisi semua produk terbaru, bukan
   dikelompokkan per kategori.

Peran pengguna: **warga**, **pengepul** (mitra Ketintang), dan **admin**
(kelola kategori, verifikasi pengepul, kelola node/sisi peta, pengaturan poin,
statistik; **plus moderator produk dan perantara pembayaran** — review produk,
verifikasi bukti bayar, pencairan dana, sengketa/refund, laporan keuangan, dan
pengaturan sistem).

**Perubahan admin (revisi 2):** form login kini ada kolom **"Nama admin"**
(opsional; dipakai pada sapaan dasbor dan disimpan ke profil bila berbeda);
kartu dasbor "barang bekas terkumpul" diganti **"Penjual Terdaftar"** (klik →
halaman "Data Penjual": nama, toko, alamat, nomor HP, rekening, status toko,
jumlah produk, total penjualan); kartu "kerajinan daur ulang tersedia di
katalog" diganti **"Produk Menunggu Review"** (klik → halaman Review Produk,
jumlah sinkron); **Laporan Keuangan** tidak lagi menampilkan buku besar —
diganti **"Riwayat Transaksi"** (tanggal, kode bayar/pesanan, pembeli,
penjual, jenis, jumlah, status; `ledger_platform` tetap ada di database
sebagai audit); **Pengaturan Sistem** kini mengatur **ukuran gambar produk**
yang diunggah (batas ukuran file dalam KB, diterapkan di multer — file yang
melebihi ditolak dengan pesan jelas — dan dimensi maks sebagai info);
halaman peta admin menampilkan **daftar pengepul terdaftar di BumiKarya**
(nama usaha, alamat, status verifikasi, nomor HP); pencairan dana kini
menyertakan tombol yang sekaligus **mengirim notifikasi otomatis ke
penjual** bahwa dana sudah disalurkan (pencairan tetap tidak bisa ganda).

## Alur marketplace: moderasi → escrow

Hanya marketplace kerajinan yang memakai alur ini; transaksi barang bekas ke
pengepul tidak berubah.

1. **Penjual membuat produk** (status `draft`), lalu menekan "Ajukan untuk
   Dijual" → status `menunggu_review`.
2. **Admin me-review** di halaman "Review Produk" (antrean urut waktu
   pengajuan, yang paling lama di atas): **Setujui** atau **Tolak** (alasan
   wajib bila menolak, ditampilkan ke penjual). Penjual bisa memperbaiki lalu
   mengajukan ulang. Admin juga bisa **menangguhkan** produk yang sudah
   tayang, dan **membatalkan keputusan terakhir** selama produk itu belum
   punya pesanan. Hanya produk `disetujui` yang tampil di katalog, bisa masuk
   keranjang, dan bisa dibeli. Bila penjual mengedit field penting (nama,
   harga, foto, bahan bekas, deskripsi) pada produk yang sudah tayang, status
   kembali ke `menunggu_review`.
3. **Checkout:** pembeli memilih alamat dan opsi pakai poin. Keranjang berisi
   produk dari beberapa penjual dipecah menjadi **satu pesanan per penjual**,
   tetapi pembeli cukup **sekali bayar dan sekali unggah bukti** — satu
   pembayaran (`pembayaran`, kode bayar mis. `BMK-20261130-79NS`) menaungi
   beberapa pesanan. Saat checkout, kolom `jumlah_item`, `komisi_admin`, dan
   `dana_penjual` di tiap pesanan langsung diisi (dulu default 0).
4. **Bayar:** pembeli mentransfer ke rekening/QRIS admin yang tampil di
   halaman pembayaran (nilai dari `pengaturan_sistem`, bukan hardcode) dalam
   batas waktu bayar (bawaan 24 jam), lalu **mengunggah foto bukti transfer**.
5. **Verifikasi admin:** admin memeriksa bukti di halaman "Verifikasi
   Pembayaran" lalu **Terima** atau **Tolak** (alasan wajib). Bila diterima,
   status menjadi `dana_ditahan` dan penjual baru diberi tahu untuk memproses
   pesanan. **Penjual tidak boleh memproses pesanan sebelum dana ditahan.**
   Bila ditolak atau pembayaran melewati batas waktu (`kedaluwarsa`), stok
   dan poin yang sempat dipakai dikembalikan dan pesanan dibatalkan.
6. **Proses dan kirim:** penjual memproses lalu mengirim pesanan (saat
   dikirim, `pesanan.dikirim_at` dicatat — kolom ini diperlukan untuk
   auto-selesai).
7. **Konfirmasi / auto-selesai:** pembeli menekan "Pesanan Diterima" →
   pesanan `selesai` dan poin beli masuk ke pembeli. Bila pembeli tidak
   konfirmasi dalam N hari setelah dikirim (bawaan 3 hari, bisa diatur di
   `pengaturan_sistem.auto_selesai_hari`), pesanan otomatis dianggap selesai.
8. **Pencairan:** setelah pesanan `selesai`, admin membuka halaman
   "Pencairan Dana", mentransfer manual ke rekening penjual, mengunggah bukti
   transfer, lalu menandai `dilepas_ke_penjual`. Pencairan **tidak bisa
   dilakukan dua kali** (dicek statusnya dulu; klik ganda dan dua request
   paralel hanya satu yang berhasil).
9. **Sengketa/refund:** pembeli dapat mengajukan keluhan **sebelum**
   konfirmasi. Admin memutuskan `refund` ke pembeli atau tetap mencairkan ke
   penjual, dengan catatan alasan. Refund **ditolak bila pesanan sudah
   `selesai`**. Keluhan disimpan di `aktivitas_log` (jenis
   `keluhan_pesanan`), bukan tabel baru.

Status pembayaran: `menunggu_bayar` → `menunggu_verifikasi` →
`dana_ditahan` → `dilepas_ke_penjual`; cabang: `ditolak_bukti`,
`kedaluwarsa`, `refund`.

### Komisi dan harga minimum

- **Komisi admin = Rp1.000 × jumlah item (unit) terjual**, bukan per pesanan
  atau per jenis produk. Contoh: 1 pesanan berisi 3 tas + 2 dompet = 5 item
  → komisi Rp5.000. Nilai `komisi_per_item` disimpan di
  `pengaturan_sistem` (bawaan 1000) dan bisa diubah admin.
- **Dana penjual = subtotal produk milik penjual itu − komisi.**
- **Harga minimum produk = `komisi_per_item` + Rp1.000** (tambahan bisa
  diatur lewat `pengaturan_sistem.harga_minimum_tambahan`). Harga satuan di
  bawah itu ditolak saat penjual membuat produk, supaya komisi tidak membuat
  dana penjual negatif.
- **Pertahanan berlapis bila dana negatif:** fungsi `hitungDanaPenjual`
  (`src/services/komisi.js`) bisa mengembalikan negatif bila harga minimum
  tidak ditegakkan (produk lama) atau komisi dinaikkan setelah produk dibuat;
  karena itu **checkout menolak pesanan bila `dana_penjual` < 0**. Dengan
  harga minimum yang ditegakkan dan potongan poin maksimal 50%, dana tidak
  bisa negatif (kasus terburuk 0).

### Asumsi subsidi poin — dibaca dulu

Potongan harga dari poin **ditanggung platform (admin)**. Artinya:

- Pembeli membayar `subtotal − potongan poin` ke admin.
- Penjual tetap menerima `subtotal − komisi` (penuh, tidak dipotong potongan
  poin pembeli).
- Selisihnya (potongan poin) dicatat sebagai **`subsidi_poin`** di
  `ledger_platform` dan di laporan keuangan admin.

Asumsi ini bisa diubah lewat `pengaturan_sistem.potongan_poin_ditanggung`
(`platform` | `penjual`). Bila diisi `penjual`, dana penjual menjadi
`subtotal − komisi − potongan poin`. Asumsi ini **tidak berkonflik** dengan
logika lama: logika lama sudah menghitung `total_bayar = subtotal − potongan`
dan poin beli dari jumlah yang benar-benar dibayar — konsisten dengan asumsi
baru. Satu-satunya perubahan perilaku: kolom `jumlah_item` /
`komisi_admin` / `dana_penjual` kini diisi saat checkout (dulu default 0).

Perilaku refund di buku besar: baris `refund` / `komisi` / `subsidi_poin`
(pembalikan) **hanya dicatat bila jejaknya pernah tercatat** — mis. refund
atas pembayaran yang belum pernah diverifikasi tidak mencatat pembalikan
uang yang tidak pernah masuk.

### Mode Simulasi (bukan payment gateway sungguhan)

Aplikasi ini **tidak memakai payment gateway sungguhan**. Pembayaran
dilakukan dengan transfer manual ke rekening admin dan dibuktikan dengan
unggah foto bukti (jpg/png, maks 2 MB). Halaman pembayaran menampilkan label
jelas **"Mode Simulasi"**. Antarmuka `PaymentService`
(`src/services/payment.js`) disiapkan agar nanti mudah diganti gateway asli
(mis. Midtrans/Xendit) tanpa mengubah route — ganti isi fungsinya dengan
panggilan gateway. Jangan integrasi gateway sungguhan di proyek kuliah ini.

### Rekening admin — WAJIB diisi sebelum demo

Rekening/QRIS admin masih berisi **`'TODO'`** di `pengaturan_sistem`
(`rekening_admin_bank`, `rekening_admin_no`, `rekening_admin_nama`). Isi
dengan rekening admin yang sebenarnya lewat halaman Pengaturan Sistem admin
sebelum demo — kalau tidak, halaman pembayaran menampilkan rekening
`TODO` dan pembeli tidak tahu harus transfer ke mana.

### Menjalankan auto-selesai dan kedaluwarsa

Pesanan yang tidak dikonfirmasi dan pembayaran yang melewati batas waktu
diproses oleh skrip sekali jalan `scripts/auto-selesai.js`
(mengedaluwarsakan pembayaran lewat batas bayar dan meng-auto-selesaikan
pesanan yang dikirim lebih dari N hari lalu; N dibaca dari
`pengaturan_sistem.auto_selesai_hari`). Sebagai tambahan, aplikasi juga
menjalankan tugas yang sama secara oportunistik saat halaman warga dibuka
(`jalankanTugasOportunistik` di `src/routes/warga.js`) — tetapi penjadwalan
resminya tetap skrip di bawah ini, supaya proses tetap jalan walau tidak ada
yang membuka halaman warga:

```bash
node scripts/auto-selesai.js
```

Untuk menjalankannya otomatis tiap jam:

- **Linux (cron):** tambah baris berikut dengan `crontab -e` (sesuaikan path
  dan user):
  ```
  0 * * * * cd /home/hatch/workspace/bumikarya && /usr/bin/node scripts/auto-selesai.js >> /var/log/bumikarya-auto-selesai.log 2>&1
  ```
- **Windows (Task Scheduler):** buat tugas "BumiKarya Auto Selesai" yang
  menjalankan `node scripts/auto-selesai.js` tiap jam dengan "Start in"
  diisi folder proyek; atau jalankan manual sebelum demo.

## Teknologi

Node.js + Express, MySQL (`mysql2`, prepared statement), EJS + Tailwind CSS
(CDN), Leaflet + OpenStreetMap, `bcrypt` + `express-session`, `multer`,
Jest. Lihat `CREDITS.md` untuk pustaka pihak ketiga.

## Cara instalasi dan menjalankan (di laptop, pakai XAMPP)

1. **Jalankan MySQL dari XAMPP** (XAMPP Control Panel → Start MySQL).
2. **Buat dan isi database:**
   ```bash
   mysql -u root -p -e "CREATE DATABASE bumikarya CHARACTER SET utf8mb4;"
   mysql -u root bumikarya < database/schema.sql
   mysql -u root bumikarya < database/seed.sql
   ```
   (Di phpMyAdmin juga bisa: buat database `bumikarya`, lalu Import
   `database/schema.sql`, kemudian `database/seed.sql`.)
   `database/schema.sql` yang sekarang **sudah lengkap dengan tabel escrow
   dan revisi 2** (moderasi, `pembayaran`, `pencairan`, `ledger_platform`,
   `pengaturan_sistem`, `rekening_penjual`, `toko`, `notifikasi`,
   `pesan_room`, `pesan`, `voucher`, `penukaran_voucher`, `klaim_harian`,
   kolom `produk.disetujui_at`) — instalasi baru **tidak perlu**
   menjalankan migrasi apa pun. File
   `database/migrations/002_admin_escrow.sql` hanya untuk database lama yang
   dibuat dari `schema.sql` versi sebelum escrow, dan
   `database/migrations/003_revisi2.sql` hanya untuk database lama yang
   dibuat sebelum revisi 2 (menambah tabel-tabel revisi 2 dan membuat toko
   berstatus `disetujui` otomatis untuk penjual yang sudah punya produk,
   supaya katalog tidak kosong). Jalankan masing-masing sekali pada
   database lama yang bersangkutan (produk yang sudah ada di-set
   `disetujui` agar katalog tidak kosong; pesanan lama dibiarkan
   `pembayaran_id` NULL).
   Database test terpisah untuk `npm test` penuh (lihat
   `docs/PENGUJIAN.md`):
   ```bash
   mysql -u root -p -e "CREATE DATABASE bumikarya_test;"
   mysql -u root bumikarya_test < database/schema.sql
   ```
   (Isi `bumikarya_test` hanya dengan `schema.sql`, tanpa `seed.sql` —
   test membuat dan menghapus data test-nya sendiri.)
3. **Siapkan konfigurasi:**
   ```bash
   cp .env.example .env
   ```
   Isi `DB_PASSWORD` sesuai MySQL di laptopmu (kosongkan bila root tanpa
   password) dan ganti `SESSION_SECRET` dengan string acak yang panjang.
   Lingkungan dev lokal yang sudah terverifikasi memakai MariaDB 10.11.14
   dengan database `bumikarya` + `bumikarya_test` dan user
   `bumikarya` / `bumikarya_dev` — bila memakai itu, isi `.env` dengan
   `DB_HOST=127.0.0.1`, `DB_USER=bumikarya`, `DB_PASSWORD=bumikarya_dev`.
   Kredensial itu hanya untuk dev lokal, bukan untuk produksi.
4. **Instal dependensi dan jalankan:**
   ```bash
   npm install
   npm start
   ```
5. Buka **http://localhost:3000**.

## Akun demo (password semua: `password123`)

| Peran | Email | Catatan |
|---|---|---|
| Admin | `admin@bumikarya.id` | Kelola kategori, verifikasi pengepul, peta, poin, statistik; review produk, verifikasi pembayaran, pencairan dana, laporan keuangan |
| Warga | `warga1@bumikarya.id` | Saldo awal 120 poin |
| Warga | `warga2@bumikarya.id` | Saldo awal 50 poin |
| Warga | `warga3@bumikarya.id` | Saldo awal 0 poin |
| Pengepul | `pengepul1@bumikarya.id` | Pengepul Contoh 1 (terverifikasi) |
| Pengepul | `pengepul2@bumikarya.id` | Pengepul Contoh 2 (terverifikasi) |

Akun-akun ini hanya data contoh dari `database/seed.sql` — bukan data pribadi
nyata. Bisa juga registrasi akun baru dari halaman `/register`.

## Tabel pemetaan struktur data → kode → fitur → cara menguji

| Struktur data | File kode | Fitur di UI (tanpa istilah teknis) | Cara menguji |
|---|---|---|---|
| Stack | `src/datastructures/Stack.js`, dipakai `src/services/riwayat.js` | "Batalkan" (undo tambah/hapus keranjang), "Terakhir Dilihat", "Batalkan keputusan terakhir" (undo setuju/tolak admin di Review Produk) | `npm test` (kasus Stack); di aplikasi: tambah item ke keranjang lalu tekan "Batalkan"; di admin: setujui/tolak produk lalu tekan "Batalkan keputusan terakhir" |
| Queue | `src/datastructures/Queue.js`, dipakai `src/services/antrean.js` dan `src/services/moderasi.js` | "Anda antrean ke-3" pada setoran; antrean pesanan penjual; antrean produk "Menunggu review" di halaman Review Produk admin | `npm test` (kasus Queue); buat dua setoran ke pengepul yang sama, cek nomor antrean berurutan; ajukan dua produk lalu buka Review Produk — yang diajukan lebih dulu ada di atas |
| Linked List | `src/datastructures/LinkedList.js`, dipakai `src/services/keranjang.js` | Keranjang belanja | `npm test` (kasus LinkedList); tambah/hapus/ubah jumlah item di keranjang, cek total berubah |
| Tree | `src/datastructures/Tree.js`, dipakai `src/services/pohon.js` | Kategori bertingkat (mis. Plastik → Botol → Botol PET); wilayah Surabaya → Wonocolo → Ketintang | `npm test` (kasus Tree); buka katalog dan halaman kelola kategori admin |
| Graph | `src/datastructures/Graph.js`, dipakai `src/services/peta.js` | "Cari pengepul terdekat" dan "Tampilkan rute" di peta | `npm test` (kasus Graph); di `/peta`, izinkan lokasi lalu tekan "Cari pengepul terdekat" dan "Tampilkan rute" |
| Rekursif | `src/utils/recursion.js` | Jumlah produk per kategori beserta turunannya; menu kategori bertingkat | `npm test` (kasus rekursif); buka katalog, jumlah produk kategori induk sudah termasuk turunannya |

Penjelasan lengkap tiap struktur ada di `docs/STRUKTUR_DATA.md`. Di tampilan web
**tidak ada** istilah teknis seperti "Stack" atau "Graph" — pengguna hanya
melihat fitur biasa.

Catatan jujur: Linked List dipakai class-nya hanya untuk keranjang
belanja; daftar item dalam satu setoran hanya menyimpan urutan lewat
kolom `urutan` di `setoran_item` (bukan instance LinkedList). Dari
fungsi rekursif, yang dipakai route aplikasi adalah
`hitungProdukPerKategori` dan `renderMenuKategori`; `buatBreadcrumb`
dan `totalBeratPerKategoriInduk` saat ini hanya teruji unit test
(breadcrumb di halaman detail produk dibuat dengan loop iteratif di
`src/routes/publik.js`). Detailnya di `docs/STRUKTUR_DATA.md` bagian 3
dan 6.

## Pengujian

```bash
npm test
```

Hasil saat diverifikasi **dengan database jalan**: Jest melaporkan
**143 test lolos dalam 8 suite, 0 gagal** (29 test struktur data + 14 test
fungsi rekursif + 7 test aturan dan alur poin + **19 test moderasi dan
escrow** di `tests/admin_escrow.test.js` + **74 test revisi 2** di
`tests/revisi2_*.test.js`: klaim harian siklus 7 hari + reset saat terlewat,
tukar voucher 1000 poin, buka toko, notifikasi saat checkout, produk
disetujui masuk katalog dan beranda, kategori katalog tidak kosong, peta
dibatasi). Perintah yang dipakai:

```bash
DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev npx jest
```

Jalankan dengan `--runInBand --forceExit` bila menjalankan paralel
menimbulkan gangguan pada database test yang dipakai bersama
(`npx jest --runInBand --forceExit`).

Keempat test alur database — (1) checkout dengan poin, (2) penyelesaian
setoran menambah poin, (3) poin tidak bisa negatif, (4) undo keranjang —
**benar-benar dieksekusi dan lolos** dalam pengujian itu. Ditambah alur
escrow lengkap yang diverifikasi lewat HTTP: penjual ajukan produk → admin
setujui → pembeli checkout multi-penjual → pembayaran `BMK-20261130-79NS`
total Rp170.000 → upload bukti → admin verifikasi terima (dana ditahan) →
penjual proses + kirim → pembeli konfirmasi → admin cairkan; pencairan ganda
ditolak; komisi terverifikasi (pesanan 2 item: komisi Rp2.000, dana
Rp48.000; pesanan 1 item: komisi Rp1.000, dana Rp119.000); ledger:
`uang_masuk` +170.000, `komisi` +3.000, `pencairan` −48.000. Rincian 12
skenario §7 SPESIFIKASI_ADMIN ada di `docs/PENGUJIAN.md`.

Tanpa kredensial database yang benar (atau bila database
`bumikarya_test` belum dibuat/diimpor), test alur yang butuh database
**dilewati (skip)** dengan pesan `DILEWATI: butuh database
bumikarya_test yang belum tersedia.` dan tidak dihitung gagal — test
yang dilewati itu tetap tercatat "passed" oleh Jest, jadi angka
"passed" dalam kondisi itu bukan bukti test alur itu sudah teruji.
Detail dan cara menyiapkan `bumikarya_test` ada di
`docs/PENGUJIAN.md`.

Selain Jest, aplikasi juga diverifikasi ujung-ke-ujung lewat HTTP
(skrip Node dengan `fetch` + cookie jar): **46/46 cek lolos** —
beranda/katalog/peta/login 200, rute Dijkstra JSON `/peta/rute`,
registrasi → login → dasbor, keranjang → undo → checkout pakai poin
(saldo warga1 120 → 70), setoran Botol PET 5 kg → terima → selesai
dengan berat aktual 5 kg + harga Rp2.000/kg → poin masuk, kelola harga,
semua halaman admin 200, serta proteksi peran (warga buka `/admin` →
403) dan CSRF (token salah → 403). Tidak ada lagi HTTP 500 di halaman
publik. **Revisi 2 ditambah 50/50 cek HTTP lolos** (beranda Produk
Terbaru, katalog kategori/filter/urutan, peta Ketintang + maxBounds,
login nama admin, ajukan → ACC → katalog/beranda, checkout → bukti →
verifikasi → notifikasi penjual, klaim harian hari ke-1 = 5 poin +
klaim ganda ditolak, tukar + pakai voucher Rp1.000, profil, notifikasi,
Hubungi Admin, Buka Toko di semua tahap, semua halaman admin baru
termasuk laporan Riwayat Transaksi dan peta admin, pendaftaran pengepul)
**plus 6/6 cek tambahan** (pengepul/admin bisa membuka
`/pesan`, `/notifikasi`, `/profil`; upload 150 KB ditolak saat batas
100 KB lalu batas dikembalikan ke 2048 KB). Rincian lengkapnya di
`docs/PENGUJIAN.md`.

## Struktur folder

```
bumikarya/
├── database/            schema.sql, seed.sql, ERD.md, pengepul_seed.json
│   └── migrations/      002_admin_escrow.sql, 003_revisi2.sql (hanya untuk database lama)
├── scripts/             auto-selesai.js (sekali jalan: kedaluwarsa + auto-selesai)
├── src/
│   ├── datastructures/  Stack.js, Queue.js, LinkedList.js, Tree.js, Graph.js
│   ├── utils/           recursion.js
│   ├── routes/          auth.js, publik.js, warga.js, pengepul.js, admin.js,
│   │                    notifikasi.js, pesan.js, profil.js (baru revisi 2)
│   ├── services/        poin.js, keranjang.js, antrean.js, riwayat.js, peta.js, pohon.js,
│   │                    komisi.js, payment.js, moderasi.js, pengaturan.js,
│   │                    notifikasi.js, pesan.js, voucher.js, klaim.js (baru revisi 2)
│   ├── middleware/      auth.js, csrf.js, validasi.js
│   ├── config/          multer.js
│   ├── db.js
│   └── app.js
├── views/               EJS (publik, auth, warga, pengepul, admin, pesan, profil)
├── public/              css, js (termasuk peta Leaflet)
├── tests/               datastructures.test.js, recursion.test.js, flows.test.js,
│                        admin_escrow.test.js, revisi2_peta.test.js,
│                        revisi2_toko_katalog.test.js, revisi2_notifikasi.test.js,
│                        revisi2_admin.test.js
├── docs/                STRUKTUR_DATA.md, PENGUJIAN.md, SKENARIO_DEMO.md, KERANGKA_ARTIKEL.md
├── .env.example  README.md  CREDITS.md  package.json
└── SPESIFIKASI.md            spesifikasi asli proyek ini
    SPESIFIKASI_ADMIN.md      spesifikasi tambahan: admin sebagai perantara pembayaran
                         dan moderator produk
    SPESIFIKASI_REVISI2.md    spesifikasi revisi 2: peta Ketintang, chat, notifikasi,
                         voucher + klaim harian, Buka Toko, profil, perbaikan admin

Catatan: kode memakai `services/` sebagai lapisan logika bisnis (bukan folder
`controllers/`/`models/` terpisah seperti contoh di prompt).

## TODO — yang harus diisi manual

- **Rekening admin (WAJIB sebelum demo):** `pengaturan_sistem` masih berisi
  `'TODO'` untuk `rekening_admin_bank`, `rekening_admin_no`, dan
  `rekening_admin_nama`. Isi dengan rekening/QRIS admin yang sebenarnya lewat
  halaman Pengaturan Sistem admin (lihat "Alur marketplace" di atas).
- **Data pengepul asli (WAJIB sebelum demo):** 6 pengepul di seed adalah
  placeholder (`Pengepul Contoh 1`–`6`) bertanda `TODO_VERIFIKASI` di
  `database/pengepul_seed.json` dan `database/seed.sql`. Ganti nama, alamat,
  koordinat, nomor WhatsApp, jam buka, dan harga per kg dengan data asli hasil
  cek Google Maps / survei lapangan di Ketintang. Pusat Ketintang kira-kira
  `-7.3135, 112.7265`. Jangan mendemokan data contoh seolah-olah asli.
- **Kredensial:** isi `.env` sendiri (jangan commit file `.env`).
- **`SESSION_SECRET`:** ganti dengan string acak yang panjang.
