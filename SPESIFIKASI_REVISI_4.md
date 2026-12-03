# SPESIFIKASI REVISI 4 — 2026-12-03

Permintaan revisi dari Saburo (WhatsApp, 2026-12-03 12:35 WIB), beserta file `BumiKarya__4.zip` yang diunggah bersamaan.
File zip itu = zip Revisi 3 yang sudah dikirim (464.850 byte, identik), jadi basis pengerjaan tetap `~/workspace/bumikarya`.

## PENGGUNA
1. Di menu beranda, tulisan "barang bekas terkumpul dan tidak berakhir di TPA" diganti "pesanan masuk".
2. "Pengguna bergabung menjaga lingkungan" diganti "point yang dikumpulkan pengguna".
3. Perbaiki sapaan, karena masih belum sesuai dengan waktu WIB.
4. Perbaiki menu profil: tulisan "halo, (nama)" di sebelah notifikasi diganti jadi logo profil.
5. Pada peta pengepul, daftar pengepul yang terdaftar sesuaikan dengan daerah yang dipilih oleh pengguna.
6. Tambahkan foto produk, fotonya sesuaikan dengan nama produk, pakai foto asli.
7. Perbaiki simulasi pembayaran.
8. Di bagian kategori tidak perlu mencantumkan berapa produk yang tersedia, jadi cuma nama kategori saja.
9. Pada fitur hubungi admin, berikan pesan otomatis berupa bot untuk menjawab pesan pengguna.

## ADMIN
1. Di menu beranda, tulisan "barang bekas terkumpul dan tidak berakhir di TPA" diganti "jumlah/data penjual yang terdaftar di BumiKarya". Dan kalau kita klik itu nanti akan muncul halaman data informasi penjual.
2. Pada bagian beranda, untuk pilihan produk jika menekan fitur lihat, admin hanya melihat detail produk saja tanpa memasukkan ke keranjang. Jadi, fitur memasukkan keranjang di admin dihapus saja.
3. Tambahkan foto produk, fotonya sesuaikan dengan nama produk, pakai foto asli.
4. Pada peta pengepul, daftar pengepul yang terdaftar sesuaikan dengan daerah yang dipilih di pilih daerah.
5. Di peta pengepul, hapus "daftar sebagai pengepul".
6. Di dasbor admin, tampilan produk terbaru dipindah ke menu beranda.
7. Pada bagian menu admin, di fitur admin saat menekan kelola kategori dan lainnya, hapus menu-menu yang di bawah judul fitur. Contohnya pada fitur data penjual di bawah judul terdapat menu-menu itu hapus saja.
8. Ketika pesan pengguna diterima oleh admin, tolong hapus tulisan admin pada bagian kolom chat, ganti dengan pengguna. Contohnya "NADIA FALISHA AALEYAH Admin" menjadi "NADIA FALISHA AALEYAH Pengguna".

## Tambahan (2026-12-03 12:57 WIB)
- Navbar pengguna MAUPUN admin dibuat model garis tiga (hamburger ☰) di pojok kiri atas. Semua tautan navigasi masuk ke dalam menu hamburger itu (dibuka/ditutup dengan sekali tekan); logo, lonceng notifikasi, dan logo profil tetap terlihat di header.
- Tetap berlaku: JANGAN ADA istilah teknis di UI website (murni website).
- Jangan ubah package.json. Jangan ubah data seed pengepul (masih menunggu jawaban patch harga contoh).
- Setiap ZIP revisi disertai PERUBAHAN.txt berisi daftar file yang berubah.
- Butir Pengguna 7 ("perbaiki simulasi pembayaran") belum jelas kerusakannya — ditanyakan ke Saburo; sementara itu audit alur pembayaran dan perbaiki cacat konkret yang ditemukan.
