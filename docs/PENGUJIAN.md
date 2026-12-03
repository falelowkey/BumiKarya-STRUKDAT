# Pengujian BumiKarya

## Cara menjalankan test

```bash
npm test
```

Test memakai Jest. Test unit struktur data dan fungsi rekursif tidak butuh
database. Test alur utama yang butuh database memakai database terpisah
`bumikarya_test`.

### Dengan database (pengujian penuh)

Siapkan dulu database test, lalu jalankan test dengan kredensial database
yang benar:

```bash
mysql -u root -p -e "CREATE DATABASE bumikarya_test;"
mysql -u root bumikarya_test < database/schema.sql
DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev npx jest
```

atau cukup `npm test` dengan variabel yang sama (skrip `test` di
`package.json` adalah `jest`).

Variabel `DB_HOST`, `DB_USER`, `DB_PASSWORD` (dan `DB_NAME_TEST` bila
nama database test bukan `bumikarya_test`) dibaca oleh
`tests/flows.test.js`. Tanpa variabel itu, test memakai bawaan
`DB_HOST=localhost`, `DB_USER=root`, `DB_PASSWORD=''` (lihat
`tests/flows.test.js` dan `src/db.js`).

### Tanpa database (pengujian sebagian)

Bila MySQL belum jalan atau `bumikarya_test` belum tersedia, `npm test`
tetap jalan: test yang tidak butuh database dieksekusi dan lolos,
sementara test alur database **dilewati (skip)** dengan pesan
`DILEWATI: butuh database bumikarya_test yang belum tersedia.` dan
**tidak dihitung gagal** oleh Jest. Perhatian: test yang dilewati itu
tetap tercatat "passed" oleh Jest, jadi angka "passed" dalam kondisi
ini bukan bukti test alur itu sudah teruji — jalankan dengan database
(cara di atas) untuk pengujian penuh.

## Hasil verifikasi terakhir

**Hasil Jest dengan database: 8 test suite lolos, 143 test lolos, 0 gagal.**

Perintah yang dijalankan (paralel kadang mengganggu karena semua suite
memakai database test yang sama — jalankan berurutan bila perlu):

```bash
DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev npx jest --runInBand --forceExit
```

Rinciannya: 29 test struktur data (`tests/datastructures.test.js`) +
14 test fungsi rekursif (`tests/recursion.test.js`) + 7 test aturan dan
alur poin (`tests/flows.test.js`) + **19 test moderasi dan escrow**
(`tests/admin_escrow.test.js`) + **74 test revisi 2**
(`tests/revisi2_peta.test.js`, `tests/revisi2_toko_katalog.test.js`,
`tests/revisi2_notifikasi.test.js`, `tests/revisi2_admin.test.js`) =
**143 test**. Keempat test alur database di bawah ini **benar-benar
dieksekusi dan lolos** (bukan dilewati): checkout dengan poin,
penyelesaian setoran menambah poin, poin tidak bisa negatif, dan undo keranjang.

### Test revisi 2 — `tests/revisi2_*.test.js`

| Suite | Yang diuji | Hasil |
|---|---|---|
| `revisi2_peta.test.js` | Konfigurasi peta: pusat Ketintang, `maxBounds` Surabaya Selatan, `minZoom`/`maxZoom`, daftar 7 daerah dengan koordinat, marker lokasi (biru) vs pengepul (hijau) + legenda di HTML | Lolos |
| `revisi2_toko_katalog.test.js` | Buka toko: penjual belum disetujui tidak bisa tambah produk; toko disetujui bisa; produk disetujui masuk katalog dan beranda "Produk Terbaru"; urutan katalog dari `disetujui_at` terbaru; kategori katalog tidak kosong (chip + jumlah); klaim harian siklus 7 hari (5→35 poin, kembali ke 5), klaim ganda hari yang sama ditolak, terlewat sehari kembali ke hari ke-1; tukar voucher 1000 poin (saldo tidak cukup gagal), voucher dipakai sekali saja (pakai kedua gagal), kode voucher unik | Lolos |
| `revisi2_notifikasi.test.js` | Notifikasi terkirim saat checkout (penjual + admin); notifikasi saat produk diajukan (admin), saat pembayaran diverifikasi (penjual), saat pencairan (penjual); lonceng/badge jumlah belum dibaca; klik notifikasi menandai dibaca | Lolos |
| `revisi2_admin.test.js` | Dasbor admin: kartu Penjual Terdaftar + kartu Produk Menunggu Review (jumlah sinkron dengan antrean); laporan Riwayat Transaksi (tanpa buku besar); pengaturan ukuran gambar (baca/simpan/validasi batas); login nama admin (disimpan ke sesi dan profil); peta admin menampilkan daftar pengepul terdaftar | Lolos |

## Tabel skenario uji

### Unit test struktur data — `tests/datastructures.test.js`

| Skenario | Langkah | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| Stack kosong | `isEmpty`, `size`, `pop`, `peek` pada stack baru | `isEmpty` true, `size` 0, `pop`/`peek` null | Sesuai | Lolos |
| Stack LIFO | `push` A, B, C lalu `pop` | Keluar C, B, A | Sesuai | Lolos |
| Stack satu elemen | `push` satu, `peek`, lalu `pop` | `peek` tidak menghapus; `pop` mengosongkan | Sesuai | Lolos |
| Stack toArray | `push` lalu `toArray` | Salinan bawah → puncak, stack tidak berubah | Sesuai | Lolos |
| Queue kosong | `isEmpty`, `size`, `dequeue`, `front` pada queue baru | `isEmpty` true, `size` 0, `dequeue`/`front` null | Sesuai | Lolos |
| Queue FIFO | `enqueue` A, B, C lalu `dequeue` | Keluar A, B, C | Sesuai | Lolos |
| Queue satu elemen | `enqueue` satu, `front`, lalu `dequeue` | `front` tidak menghapus; `dequeue` mengosongkan | Sesuai | Lolos |
| Queue toArray | `enqueue` lalu `toArray` | Salinan depan → belakang, queue tidak berubah | Sesuai | Lolos |
| LinkedList kosong | `size`, `toArray`, `find`, `remove` pada list baru | `size` 0, `[]`, `find` null, `remove` false | Sesuai | Lolos |
| LinkedList urutan | `addFirst` + `addLast` | Urutan sesuai yang dimasukkan | Sesuai | Lolos |
| LinkedList satu elemen | `addLast` lalu `remove` | List kosong kembali | Sesuai | Lolos |
| LinkedList insertAt | Sisip di awal, tengah, akhir, dan di luar jangkauan | Posisi benar; di luar jangkauan → false | Sesuai | Lolos |
| LinkedList remove/find/update | Hapus (nilai/predikat), cari, ubah | Elemen tidak ada → false/null | Sesuai | Lolos |
| LinkedList traverse | `traverse` seluruh list | Semua data dikunjungi berurutan dengan index | Sesuai | Lolos |
| Tree kosong | `search`, `getPath`, `getDepth`, traverse pada pohon kosong | `search`/`getPath` null, `getDepth` 0, traverse tidak jalan | Sesuai | Lolos |
| Tree satu node | `insert` akar, `getDepth`, `getPath` | Depth 1, path ke akar | Sesuai | Lolos |
| Tree kategori | `insert`, `search`, `getPath`, `getDepth` pada pohon kategori | Jalur dan kedalaman benar | Sesuai | Lolos |
| Tree traversal | `traversePreorder` vs `traverseLevelOrder` | Urutan berbeda sesuai jenis traversal | Sesuai | Lolos |
| Tree remove | Hapus daun, cabang beserta turunannya, akar, dan yang tidak ada | Sesuai; yang tidak ada tidak mengubah pohon | Sesuai | Lolos |
| Tree fromRows | Bangun pohon dari baris database (`parent_id`) | Pohon kategori/wilayah terbentuk benar | Sesuai | Lolos |
| Graph kosong | `neighbors`, `bfs`, `dijkstra`, `shortestPath` pada graph kosong | `[]`, `[]`, Map kosong, null | Sesuai | Lolos |
| Graph node/edge | `addNode`, `addEdge` dua arah, `neighbors` | Tetangga + jarak benar | Sesuai | Lolos |
| Graph removeEdge | Hapus sisi yang ada dan yang tidak ada | Terhapus dua arah; tidak ada → false | Sesuai | Lolos |
| Graph BFS | `bfs` dari satu simpul | Simpul terjangkau urut BFS; simpul terisolasi tidak ikut | Sesuai | Lolos |
| Graph Dijkstra | `dijkstra` pada graph dengan jalur tidak langsung yang lebih pendek | Jarak terpendek memakai jalur tidak langsung | Sesuai | Lolos |
| Graph shortestPath | `shortestPath` terhubung dan tidak terhubung | Jalur + jarak total; tidak terhubung / simpul tidak ada → null | Sesuai | Lolos |

### Fungsi rekursif — `tests/recursion.test.js`

| Skenario | Langkah | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| hitungProdukPerKategori | Node null; satu node; pohon bertingkat | 0; jumlah sendiri; jumlah kategori + semua turunannya | Sesuai | Lolos |
| buatBreadcrumb | Node null; akar saja; node terdalam | `[]`; `[akar]`; array nama akar → node | Sesuai | Lolos |
| renderMenuKategori | Node null; satu node; pohon bertingkat; nama berisi HTML | String kosong; satu `<li>`; `<ul>` bersarang sesuai kedalaman; nama di-escape (anti-XSS) | Sesuai | Lolos |
| totalBeratPerKategoriInduk | Node null; satu node; pohon bertingkat | 0; berat sendiri; berat induk + semua turunannya | Sesuai | Lolos |

Catatan jujur: keempat fungsi rekursif di atas lolos unit test, tetapi
tidak semuanya dipakai route aplikasi — lihat `docs/STRUKTUR_DATA.md`
bagian 6. Yang dipakai route adalah `hitungProdukPerKategori` (katalog)
dan `renderMenuKategori` (katalog dan kelola kategori admin);
`buatBreadcrumb` dan `totalBeratPerKategoriInduk` saat ini hanya
teruji unit test dan belum dipakai route mana pun (breadcrumb di
halaman detail produk dibuat dengan loop iteratif di
`src/routes/publik.js`).

### Aturan dan alur poin — `tests/flows.test.js`

| Skenario | Langkah | Hasil diharapkan | Hasil aktual (dengan database) | Status |
|---|---|---|---|---|
| Potongan poin maks 50% | Belanja Rp100.000, saldo 1.000 poin | Dipakai 500 poin, potongan Rp50.000 | Sesuai | Lolos (fungsi murni, tanpa DB) |
| Potongan tidak melebihi saldo | Belanja Rp100.000, saldo 100 poin | Dipakai 100 poin, potongan Rp10.000 | Sesuai | Lolos (fungsi murni, tanpa DB) |
| Poin beli | Belanja Rp25.000 / Rp9.999 / Rp100.000 | 2 / 0 / 10 poin | Sesuai | Lolos (fungsi murni, tanpa DB) |
| (1) Checkout dengan poin | Beri 1.000 poin, checkout Rp100.000 | Potongan maks 50%, saldo jadi 500, ledger tercatat 2 baris | Saldo 500; ledger 2 baris (`koreksi_admin` +1.000, `tukar_potongan` −500) | **Lolos (dieksekusi dengan DB)** |
| (2) Setoran menambah poin | Setor 5 kg | Poin +50 (10 poin/kg) | Saldo 50 | **Lolos (dieksekusi dengan DB)** |
| (3) Poin tidak bisa negatif | Saldo 100, pakai 101 poin | Throw, saldo tetap 0 setelah rollback | Throw dengan pesan saldo tidak boleh negatif / tidak mencukupi; setelah rollback saldo 0 | **Lolos (dieksekusi dengan DB)** |
| (4) Undo keranjang | Tambah item lalu "Batalkan" | Item hilang kembali, keranjang kosong | Keranjang kembali kosong | **Lolos (dieksekusi dengan DB)** |

Catatan untuk skenario (3): saldo 100 poin diberikan di dalam transaksi
yang sama dengan percobaan pemakaian 101 poin, sehingga saat transaksi
di-rollback saldo kembali 0 — bukan 100. Yang diuji di sini adalah
lemparan galat dan rollback-nya, bukan saldo 100 yang bertahan.

### Moderasi dan escrow — 12 skenario §7 SPESIFIKASI_ADMIN (`tests/admin_escrow.test.js`)

Test ini menguji fungsi service langsung (`moderasi.js`, `komisi.js`,
`payment.js`, `pengaturan.js`), bukan HTTP. Bila database `bumikarya_test`
belum tersedia atau belum dimigrasi (migrasi 002), test yang butuh database
dilewati dengan pesan jelas dan tidak dianggap gagal; test fungsi murni
selalu jalan. Menjalankan satu suite saja:

```bash
DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev npx jest tests/admin_escrow.test.js
```

| Skenario | Langkah | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| (1) Produk belum di-ACC tidak bisa dijual | Produk `draft` / `ditolak` / `menunggu_review` dicari di katalog dan ditambahkan ke keranjang lewat request langsung | Tidak muncul di katalog; tambah ke keranjang gagal | Sesuai | Lolos |
| (2) Hanya admin bisa menyetujui | Warga memanggil keputusan review; admin menyetujui lewat `putuskanReview` (middleware `wajibRole('admin')` menolak warga) | Warga 403 / gagal; admin berhasil dan `admin_id` tercatat | Sesuai | Lolos |
| (3) Menolak tanpa alasan gagal | Admin menolak produk tanpa alasan | Gagal (throw: alasan wajib diisi) | Sesuai | Lolos |
| (4) Edit field penting → review ulang | Ubah nama / harga / foto / bahan bekas / deskripsi produk tayang (`perluReviewUlang`); ubah stok saja | Field penting → true (status kembali `menunggu_review`); ubah stok saja → false | Sesuai | Lolos |
| (5) Komisi 5 item (3+2) | 3 tas @Rp50.000 + 2 dompet @Rp30.000 (subtotal Rp210.000), komisi Rp1.000/item | Komisi Rp5.000; dana penjual Rp205.000 (per penjual: Rp150.000−Rp3.000 = Rp147.000 dan Rp60.000−Rp2.000 = Rp58.000) | Komisi Rp5.000; dana Rp205.000 | Lolos (fungsi murni, tanpa DB) |
| (6) Keranjang multi-penjual | Checkout keranjang berisi produk dari 2 penjual | 1 pembayaran menaungi 2 pesanan; komisi tiap pesanan benar | Sesuai | Lolos |
| (7) Penjual tidak bisa proses sebelum dana ditahan | Penjual memproses pesanan saat pembayaran masih `menunggu_bayar` / `menunggu_verifikasi` | Gagal: "Dana belum ditahan admin, pesanan belum boleh diproses." | Sesuai | Lolos |
| (8) Pencairan tidak bisa dua kali | Cairkan pesanan yang sama dua kali berurutan (klik ganda), lalu dua koneksi paralel bersamaan | Kedua kalinya gagal; dari dua request paralel hanya satu yang berhasil | Sekuensial kedua gagal; paralel hanya satu berhasil | Lolos |
| (9) Kedaluwarsa kembalikan stok dan poin | Pembayaran `menunggu_bayar` melewati batas bayar → `kedaluwarsakanPembayaran` | Stok dan poin yang sempat dipakai kembali; pesanan dibatalkan | Stok 7 → 10; poin 500 → 1.000 | Lolos |
| (10) Refund tanpa poin beli | Refund pesanan yang belum selesai | Poin beli tidak ditambahkan; saldo poin tidak negatif | Saldo kembali 1.000 (tidak negatif) | Lolos |
| (11) Ledger konsisten dengan laporan | Jumlahkan `ledger_platform` dan bandingkan dengan `ringkasanKeuangan` | Ringkasan = Σ ledger (uang ditahan, komisi, pencairan, subsidi poin) | Komisi 5.000; subsidi −20.000; pencairan −147.000; ringkasan sama dengan Σ ledger | Lolos |
| (12) Auto-selesai | Pesanan `dikirim` 4 hari lalu, batas auto-selesai 3 hari → `prosesAutoSelesai(3)` | Pesanan menjadi `selesai` (poin beli masuk) | Pesanan selesai | Lolos |

Test tambahan di suite yang sama (di luar 12 skenario §7): harga minimum =
komisi per item + tambahan (Rp1.000 + Rp1.000 = Rp2.000; harga Rp1.999
ditolak); edge case dana negatif — 1 item Rp5.000, komisi Rp1.000,
potongan Rp5.000 ditanggung penjual → dana −Rp1.000 (checkout wajib
menolak), bila ditanggung platform dana tetap Rp4.000; antrean review FIFO
+ batalkan keputusan terakhir; batalkan keputusan gagal bila produk sudah
punya pesanan; verifikasi ditolak mengembalikan stok + poin dan membatalkan
pesanan; pengaturan sistem (baca bawaan, simpan, validasi menolak nilai
buruk); format kode bayar `BMK-YYYYMMDD-XXXX`.

## Verifikasi HTTP end-to-end (46/46 cek lolos)

Selain Jest, aplikasi diverifikasi ujung-ke-ujung lewat HTTP dengan
skrip Node memakai `fetch` + cookie jar (sesi login dipertahankan antar
permintaan), dengan database jalan. **Hasil: 46/46 cek lolos, 0 gagal,
tidak ada lagi HTTP 500 di halaman publik.**

| Area | Yang dicek | Hasil |
|---|---|---|
| Halaman publik | Beranda `/`, katalog `/katalog`, peta `/peta`, login `/login` | 200 — Lolos |
| Rute peta (JSON) | `GET /peta/rute?lat=-7.3135&lng=112.7265&pengepul_id=1` mengembalikan titik polyline | Lolos |
| Registrasi dan login | Registrasi akun baru → login → dasbor warga | Lolos |
| Keranjang dan checkout | Tambah ke keranjang → undo ("Batalkan") → keranjang kosong → tambah lagi → checkout → pesanan tercatat → pesanan selesai → poin beli masuk | Lolos |
| Checkout pakai poin | Warga1 (`warga1@bumikarya.id`, saldo awal 120 poin) checkout memakai 50 poin: saldo 120 → 70, ledger `tukar_potongan` tercatat | Lolos |
| Setoran | Buat setoran (Botol PET 5 kg) → pengepul terima → pengepul selesaikan dengan berat aktual 5 kg + harga Rp2.000/kg → poin setor `setor_bekas` masuk | Lolos |
| Kelola harga | Pengepul mengubah harga barang bekas per kategori (massal) | Lolos |
| Admin | `/admin`, `/admin/kategori`, `/admin/pengepul`, `/admin/peta`, `/admin/poin`, `/admin/statistik` | Semua 200 — Lolos |
| Proteksi peran | Warga membuka `/admin` dan `/pengepul/dasbor` → 403; belum login membuka `/dasbor` → redirect `/login` | Lolos |
| Proteksi CSRF | Permintaan dengan token CSRF salah → 403 | Lolos |

**Total: 46/46 cek lolos.**

## Verifikasi HTTP end-to-end alur escrow lengkap (lolos)

Selain Jest, alur escrow lengkap diverifikasi ujung-ke-ujung lewat HTTP
(sama seperti 46 cek di atas — skrip Node memakai `fetch` + cookie jar,
dengan database jalan):

| Langkah | Hasil |
|---|---|
| Penjual ajukan produk → admin setujui | Produk tampil di katalog dan bisa dibeli |
| Pembeli checkout multi-penjual | 1 pembayaran menaungi 2 pesanan |
| Pembayaran `BMK-20261130-79NS`, total Rp170.000 | Tagihan tercatat; batas bayar tampil |
| Pembeli upload bukti bayar → admin verifikasi terima | Status `dana_ditahan` |
| Penjual proses + kirim → pembeli konfirmasi | Pesanan `selesai`; poin beli masuk |
| Admin cairkan | Dana dicairkan; pencairan kedua (ganda) ditolak |
| Komisi terverifikasi | Pesanan 2 item: komisi Rp2.000, dana Rp48.000; pesanan 1 item: komisi Rp1.000, dana Rp119.000 |
| Ledger terverifikasi | `uang_masuk` +170.000; `komisi` +3.000; `pencairan` −48.000 |

## Verifikasi HTTP end-to-end revisi 2 (50/50 cek lolos + 6/6 cek tambahan)

Alur-alur baru revisi 2 diverifikasi ujung-ke-ujung lewat HTTP (skrip Node
dengan `fetch` + cookie jar, database jalan). **Hasil: 50/50 cek lolos,
0 gagal.**

| Area | Yang dicek | Hasil |
|---|---|---|
| Beranda | Bagian "Produk Terbaru" tampil (semua produk, urut persetujuan terbaru) | Lolos |
| Katalog | Kategori terisi (chip + jumlah, termasuk 0), filter kategori berfungsi, urutan dari persetujuan terbaru | Lolos |
| Peta | Pusat Ketintang, `maxBounds` Surabaya Selatan, marker lokasi vs pengepul beda warna, daftar daerah di HTML | Lolos |
| Login admin | Kolom "Nama admin" ada di form login; sapaan dasbor memakai nama yang diisi | Lolos |
| Ajukan → ACC → katalog | Penjual ajukan produk → admin terima notifikasi → admin ACC → produk tampil di katalog dan beranda | Lolos |
| Checkout → verifikasi | Checkout → upload bukti → admin verifikasi terima → penjual terima notifikasi pembayaran | Lolos |
| Klaim harian | Klaim hari ke-1 = 5 poin; klaim kedua di hari yang sama ditolak | Lolos |
| Voucher | Tukar 1000 poin → voucher Rp1.000; dipakai saat checkout (total Rp50.000 → bayar Rp49.000); dipakai kedua kali ditolak | Lolos |
| Profil | Halaman profil tampil (data, poin, riwayat pesanan/setoran) dan bisa diedit | Lolos |
| Notifikasi | Lonceng + badge, daftar notifikasi, klik menandai dibaca | Lolos |
| Hubungi Admin | Room chat dengan admin dibuat; pesan tersimpan; admin bisa membuka room | Lolos |
| Buka Toko | Gate di semua tahap: belum disetujui tidak bisa tambah produk | Lolos |
| Admin | Semua halaman admin baru 200: Data Penjual, Persetujuan Toko, Review Produk, laporan Riwayat Transaksi (tanpa "Buku Besar"), Pengaturan Sistem (batas ukuran gambar), peta admin dengan daftar pengepul terdaftar | Lolos |
| Pendaftaran pengepul | Form `/pengepul/daftar` tampil (nama usaha, nomor HP, alamat + pratinjau peta) | Lolos |

**Cek tambahan: 6/6 lolos** — pengepul dan admin bisa membuka
`/pesan`, `/notifikasi`, dan `/profil` (sebelumnya admin/pengepul
mendapat 403 karena middleware `warga.js` — sudah diperbaiki); upload
gambar 150 KB ditolak saat batas diatur 100 KB ("Ukuran gambar maksimal
100 KB"), lalu batas dikembalikan ke 2048 KB (sebelumnya batas multer
di-cache 60 detik — sudah diperbaiki, perubahan pengaturan langsung
berlaku).

Dua bug yang ditemukan saat verifikasi HTTP dan sudah diperbaiki:
(1) tampilan halaman poin pernah menulis "hari ke-3" untuk besok padahal
klaim terakhir hari ke-1 — view menambah +1 di atas nilai hari berikutnya
yang sudah dihitung `statusKlaim` (`views/warga/poin.ejs`); (2) halaman
room chat pernah menampilkan pil "[object Object]" di atas — route
`/pesan/room/:id` mengoper daftar pesan dengan nama lokal `pesan` yang
menimpa pesan kilat (flash) di header (`src/routes/pesan.js` +
`views/pesan/room.ejs`).

## Yang masih harus diuji (checklist sebelum presentasi)

1. Jalankan ulang `npm test` dengan database setelah ada perubahan kode —
   keempat test alur di atas harus tetap lolos (bukan dilewati). Bila
   muncul pesan `DILEWATI`, berarti kredensial atau database
   `bumikarya_test` belum benar (lihat "Cara menjalankan test" di atas).
   Target: **143/143 test lolos, 8 suite**.
2. Jalankan `npm start`, buka http://localhost:3000, dan lakukan alur
   registrasi → katalog → keranjang → checkout pakai poin → setoran →
   peta/rute sampai selesai (lihat `docs/SKENARIO_DEMO.md`).
3. Ganti dulu data pengepul placeholder (`TODO_VERIFIKASI`) dengan data asli
   sebelum mendemokan peta.
4. Isi rekening admin (`pengaturan_sistem`: `rekening_admin_bank`,
   `rekening_admin_no`, `rekening_admin_nama` — masih `'TODO'`) sebelum
   mendemokan pembayaran, dan jalankan `node scripts/auto-selesai.js`
   (atau jadwalkan tiap jam) agar pembayaran kedaluwarsa dan pesanan
   auto-selesai diproses.
