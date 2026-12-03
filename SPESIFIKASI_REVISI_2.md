# SPESIFIKASI REVISI 2 — Perbaikan Pengguna & Admin (BumiKarya)

> Daftar revisi dari Saburo, 2026-12-01, disalin apa adanya dari pesannya.
> Ini REVISI pada aplikasi BumiKarya yang sudah ada (Node.js + Express + MySQL + EJS +
> Tailwind CDN + Leaflet/OSM, font Inter self-hosted, escrow + moderasi produk dari revisi 1).
> Baca dulu `SPESIFIKASI.md`, `SPESIFIKASI_ADMIN.md`, dan kode yang ada sebelum mengubah apa pun.
> Jangan hapus atau melemahkan fitur lama (peta, setoran, poin, keranjang, moderasi, escrow,
> struktur data wajib). Semua yang baru harus tetap tanpa istilah teknis struktur data di UI.

## PERBAIKAN PENGGUNA

1. Pada peta tampilkan satu daerah saja yaitu Ketintang saja, jangan satu Surabaya.
2. Bedakan tanda lokasi kita dengan lokasi pengepul, misal dibedakan warnanya.
3. Tambahkan fitur daftar sebagai pengepul dengan memasukkan alamat, untuk alamatnya dibuat
   isi otomatis dan maps sesuai dengan alamat yang diisi pengepul, nomor HP, nama usaha.
4. Sediakan fitur chat di webnya, jadi kayak model chat di Gojek gitu.
5. Pada peta pengepul sediakan fitur pilihan lingkungan/daerah (misal: pengguna memilih
   daerah Ketintang maka mapsnya akan muncul daerah Ketintang).
6. Batasi lokasi mapsnya cuma daerah Surabaya Selatan.
7. Tambahkan fitur profil di tampilan pengguna.
8. Perbaiki kategori di katalog soalnya masih kosongan.
9. Tulisan kategori di bawah "produk" pindahkan ke fitur kategori di katalog yang sebelah
   cari produk.
10. Untuk poin, buatkan ketentuan jika 1000 poin bisa ditukar voucher senilai Rp1000. Lalu
    tambahkan sistem/fitur klaim poin harian dengan hari pertama itu 5 poin dan hari
    berikutnya akan bertambah 5 poin, jadi poinnya akan bertambah 5 poin setiap harinya.
    Setelah hari ketujuh akan mengulang ke hari pertama (5 poin).
11. Pada tampilan peta pengepul, saat kita klik lokasi pengepul nanti akan muncul informasi
    pengepul dan di bagian bawahnya ada tombol Kirim Pesan dan Setorkan.
12. Tambahkan fitur notifikasi.
13. Di bagian dasbor, tolong sapaannya dibuat sesuai dengan jam, jadi misal jam 7 pagi sampai
    11 akan muncul "selamat pagi, (nama pengguna)", dan seterusnya.
14. Pada bagian Toko Saya, setelah penjual memasukkan barang yang ingin dijual akan diarahkan
    ke admin untuk meminta persetujuan. Nah nanti di tampilan Toko Saya itu akan muncul
    informasi persetujuan admin. Nah setelah produk disetujui nanti produk penjual akan
    langsung masuk ke katalog.
15. Katalog disesuaikan dengan kategori dengan ketentuan tampilan awal sesuaikan dengan waktu
    terbaru dari persetujuan admin.
16. Saat pengguna ingin mendaftarkan sebagai penjual di Toko Saya, jika ingin menjual barang
    itu harus buka dulu "Buka Toko Saya" yang dimana pengguna tersebut mendaftarkan diri
    sebagai penjual dengan mengisikan data diri, alamat, nomor HP, rekening yang aktif.
    Kemudian menunggu persetujuan dari admin.
17. Di pengguna tambahkan fitur Hubungi Admin.
18. Penjual akan menerima notifikasi dari pembeli yang membeli produknya, kemudian admin akan
    menerima notifikasi jika ada pemesanan produk sekaligus pembayaran kemudian admin
    mengirimkan pembayaran ke penjual yang sudah kepotong admin untuk melanjutkan proses
    pengiriman. Dan admin juga memberikan notifikasi ke penjual jika mengirimkan uang.
19. Untuk produk terbaru dan terkini juga masuk ke beranda, tidak sesuai kategori, jadi
    isinya semua produk. Ini berlaku untuk tampilan pengguna dan admin.

## PERBAIKAN ADMIN

1. Saat login tambahkan pengisian nama admin.
2. Pada bagian beranda, "barang bekas terkumpul" diganti jumlah/data penjual yang terdaftar
   di BumiKarya. Kalau kita klik itu nanti akan muncul halaman data informasi penjual.
3. Pada menu admin, pada bagian "kerajinan daur ulang tersedia di katalog" diganti dengan
   informasi persetujuan produk yang perlu di-ACC. Nanti kalau diklik akan muncul tampilan
   produk-produk yang perlu di-ACC.
4. Pada tampilan laporan keuangan di menu admin hapus fitur buku besar dan digantikan dengan
   riwayat transaksi. Dibuat tabel.
5. Tambahkan fitur notifikasi pada admin.
6. Pada tampilan pengaturan sistem, diganti untuk mengatur ukuran gambar produk yang diupload
   penjual dan fitur-fitur yang biasanya di pengaturan sistem.
7. Tambahkan fitur room pesan, apabila ada pengguna yang menghubungi admin dan jika admin
   ingin menghubungi pengguna.
8. Untuk fitur pencairan dana di admin, dibuat untuk menyalurkan dana masuk ke penjual.
   Berikan fitur tombol untuk mengirimkan notifikasi otomatis ke penjual saat sudah
   menyalurkan.
9. Di peta pengepul, pada bagian daftar pengepul tampilkan daftar pengepul yang terdaftar
   di BumiKarya.
