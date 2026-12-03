# Kerangka Artikel BumiKarya

Kerangka artikel ilmiah / artikel pengabdian untuk bahan submit. Isi setiap
bagian dengan data dari hasil pengujian dan demo (lihat `docs/PENGUJIAN.md`
dan `docs/SKENARIO_DEMO.md`); jangan mengarang angka yang belum diukur.

## 1. Judul (contoh)

"BumiKarya: Bank Sampah Digital Berbasis Web dengan Poin Reward untuk
Mendukung Konsumsi dan Produksi Bertanggung Jawab (SDG 12) di Ketintang,
Surabaya"

## 2. Abstrak (150–250 kata)

Ringkasan satu paragraf: masalah, solusi yang dibangun, metode (struktur data
dan teknologi), hasil utama (fitur yang berjalan, hasil pengujian), dan
kesimpulan. Tulis paling akhir, setelah semua bagian terisi.

## 3. Pendahuluan / Latar Belakang

- **Masalah global:** sampah rumah tangga yang menumpuk, konsumsi yang tidak
  berkelanjutan, dan rendahnya nilai ekonomi barang bekas di tingkat rumah
  tangga.
- **Konteks lokal:** Ketintang, Wonocolo, Surabaya — pengepul ada tetapi
  warga sulit menemukan harga, lokasi, dan cara setor yang jelas.
- **SDG 12** (Konsumsi dan Produksi Bertanggung Jawab) sebagai tujuan utama;
  **SDG 11** (Kota Berkelanjutan) sebagai pendukung.
- **Rumusan masalah:** (1) Bagaimana mempertemukan warga dengan pengepul
  secara efisien? (2) Bagaimana memberi nilai tambah ekonomi pada barang
  bekas? (3) Bagaimana memberi insentif agar warga memilah dan menyetor
  sampah?
- **Tujuan:** membangun aplikasi web bank sampah digital dengan marketplace
  kerajinan, peta pengepul, dan sistem poin reward.

## 4. Tinjauan Pustaka / Landasan Teori (singkat)

- Bank sampah dan ekonomi sirkular.
- Struktur data yang dipakai dan mengapa dipilih: riwayat yang bisa
  dibatalkan, antrean FIFO, daftar dinamis, hierarki kategori/wilayah, dan
  rute terpendek pada peta jalan. Rujuk `docs/STRUKTUR_DATA.md` untuk detail
  dan kompleksitas waktunya.
- Teknologi web: Node.js + Express, MySQL, EJS, Leaflet + OpenStreetMap.

## 5. Metode

- **Perancangan sistem:** tiga peran (warga, pengepul, admin); diagram
  use case dan ERD (lihat `database/ERD.md` — 16 tabel).
- **Perancangan struktur data:** tabel pemetaan struktur data → fitur
  (lihat README.md).
- **Perancangan database:** MySQL, prepared statement, transaksi
  (`BEGIN`/`COMMIT`) dan `SELECT ... FOR UPDATE` pada saldo poin dan stok
  untuk mencegah race condition.
- **Perancangan pengujian:** unit test Jest untuk tiap struktur data dan fungsi rekursif,
  plus test alur (checkout dengan poin, setoran menambah poin, poin tidak
  negatif, undo keranjang) dan verifikasi HTTP end-to-end (46 cek).
  Rujuk `docs/PENGUJIAN.md`.

## 6. Hasil dan Pembahasan

- **Hasil implementasi:** deskripsikan tiap fitur dengan tangkapan layar —
  beranda, katalog, keranjang/checkout, peta pengepul, setoran dan antrean,
  poin saya, dasbor pengepul, dasbor admin.
- **Hasil pengujian:** laporkan hasil `npm test` yang sebenarnya —
  50/50 test lolos dalam 3 suite dengan database jalan, termasuk
  keempat test alur database yang dieksekusi (bukan dilewati) — dan
  hasil verifikasi HTTP end-to-end 46/46 cek lolos. Bila test dijalankan
  tanpa database, 4 test alur dilewati (skip) dan itu harus ditulis
  apa adanya; jangan laporkan angka "passed" Jest kondisi tanpa
  database sebagai bukti keempat test itu teruji. Rujuk
  `docs/PENGUJIAN.md`.
- **Pembahasan:** bagaimana tiap struktur data menyelesaikan masalah nyata
  (mis. antrean membuat pemrosesan setoran adil; rute terpendek membantu
  warga menemukan pengepul terdekat), keterbatasan yang ditemukan
  (data pengepul masih placeholder dan wajib diverifikasi; beberapa
  fungsi — `bfs` pada Graph, `buatBreadcrumb` dan
  `totalBeratPerKategoriInduk` pada util rekursif — lolos unit test
  tetapi belum dipakai route aplikasi, jadi jangan klaim sebagai fitur
  yang berjalan; lihat `docs/STRUKTUR_DATA.md` bagian 5 dan 6), dan
  perbandingan singkat dengan bank sampah konvensional.

## 7. Kesimpulan dan Saran

- **Kesimpulan:** jawaban atas rumusan masalah — aplikasi berhasil dibangun
  dan fitur intinya berjalan; sebutkan bukti pengujiannya.
- **Saran:** verifikasi data pengepul asli lewat survei lapangan; uji dengan
  pengguna nyata di Ketintang; kembangkan pembayaran online, notifikasi
  WhatsApp otomatis, dan aplikasi mobile.

## 8. Daftar Pustaka

- Dokumentasi resmi pustaka yang dipakai (lihat `CREDITS.md`).
- Sumber SDG 12 dan SDG 11 (PBB).
- Literatur bank sampah / ekonomi sirkular yang dirujuk saat penulisan.

## 9. Lampiran (bila perlu)

- ERD (`database/ERD.md`).
- Tabel pemetaan struktur data (README.md).
- Skenario demo (`docs/SKENARIO_DEMO.md`).
