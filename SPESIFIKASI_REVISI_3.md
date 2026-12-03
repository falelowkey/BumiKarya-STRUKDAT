# SPESIFIKASI REVISI 3 — BumiKarya (dikirim Saburo 2026-12-02 18:19 WIB)

Perintah Saburo: kerjakan daftar di bawah ini pada website BumiKarya.
✅ = sudah beres, tidak perlu revisi. ⚠️ = perlu revisi (uraian Saburo dikutip apa adanya).

## PERBAIKAN PENGGUNA

1. pada peta tampilkan satu daerah saja yaitu ketintang aja jangan satu surabaya ✅
2. bedakan tanda lokasi kita dengan lokasi pengepul, misal dibedakan warnanya ✅
3. tambahkan fitur daftar sebagai pengepul dengan memasukkan alamat, untuk alamatnya dibuat isi otomatis dan maps sesuai dengan alamat yang diisi pengepul, nomor hp, nama usaha ✅
4. *sediakan fitur chat di web nya, jadi kayak model chat di gojek gitu (masih kurang)* ⚠️
5. pada peta pengepul sediakan fitur pilihan lingkungan/daerah (misal : pengguna memilih daerah ketintang maka maps nya akan muncul daerah ketintang) ✅
6. batasi lokasi mapsnya cuman daerah surabaya selatan ✅
7. *tambahkan fitur profil di tampilan pengguna (revisi, fitur profil yang ada di Dasbor pengguna itu di pindah ke "Halo, nadia" samping fitur keluar)* ⚠️
8. perbaiki kategori di katalog soalnya masih kosongan ✅
9. *tulisan kategori di bawah "produk" pindahkan ke fitur kategori di katalog yang sebelah cari produk (revisi, seharusnya tidak perlu menampilkan satu persatu detailnya di bawah "Fitur search cari produk", melainkan di fitur kategori samping "search cari produk" saja)* ⚠️
10. *untuk poin, buatkan ketentuan jika 1000 poin bisa ditukar voucher senilai Rp.1000. lalu tambahkan sistem/fitur klaim poin harian dengan hari pertama itu 5 poin dan hari berikutnya akan bertambah 5 poin, jadi poin nya akan bertambah 5 poin setiap hari nya. setelah hari ketujuh akan mengulang ke hari pertama (5 poin) (revisi, Masih error seperti belum tersedia)* ⚠️
11. *pada tampilan peta pengepul, saat kita klik lokasi pengepul nanti akan muncul informasi pengepul dan dibagian bawahnya ada tombol kirim pesan dan setorkan (revisi, bagian fitur kirim pesan itu masih belum bisa)* ⚠️
12. *tambahkan fitur notifikasi (revisi, masih error karna ada tulisan ups ada yang tidak beres)* ⚠️
13. dibagian dasbor, tolong sapaan nya dibuat sesuai dengan jam, jadi misal jam 7 pagi sampe 11 akan muncul "selamat pagi, (nama pengguna)", dan seterusnya ✅
14. *pada bagian toko saya, setelah penjual memasukkan barang yang ingin dijual akan diarahkan ke admin untuk meminta persetujuan. nah nanti di tampilan toko saya itu akan muncul informasi persetujuan admin. nah setelah produk disetujui nanti produk penjual akan langsung masuk ke katalog (Revisi dikit bagian foto produk, karena masih belum ada foto produknya)* ⚠️
15. katalog disesuaikan dengan kategori dengan ketentuan tampilan awal sesuaikan dengan waktu terbaru dari persetujuan admin ✅
16. *saat pengguna ingin mendaftarkan sebagai penjual di toko saya, jika ingin menjual barang itu harus buka dulu "buka toko saya" yang dimana pengguna tersebut mendaftarkam diri sebagai penjual dengan mengisikan data diri, alamat, nomor hp, rekening yang aktif. kemudian menunggu persetujuan dari admin (revisi)* ⚠️
17. dipengguna tambahkan fitur hubungi admin ✅
18. *penjual akan menerima notifikasi dari pembeli yang membeli produknya, kemudian admin akan menerima notifikasi jika ada pemesanan produk sekaligus pembayaran kemudian admin mengirimkan pembayaran ke penjual yang sudah kepotong admin untuk melanjutkan proses pengiriman. dan admin juga memberikan notifikasi ke penjual jika mengirimkan uang (revisi)* ⚠️
19. untuk produk terbaru dan terkini juga masuk ke beranda, tidak sesuai kategori, jadi isinya semua produk. Ini berlaku untuk tampilan pengguna dan admin ✅

## PERBAIKAN ADMIN

1. Saat login tambahkan pengisian nama admin ✅
2. *pada bagian beranda, "barang bekas terkumpul" diganti jumlah/data penjual yang terdaftar di bumi karya. kalo kita klik itu nanti akan muncul halaman data informasi penjual (revisi karena belum ada)* ⚠️
3. pada menu admin, pada bagian "kerajinan daur ulang tersedia di katalog" diganti dengan informasi persetujuan produk yang perlu di acc. nanti kalo di klik akan muncul tampilan produk² yang perlu di acc. ✅
4. pada tampilan laporan keuangan di menu admin hapus fitur buku besar dan digantikan dengan riwayat transaksi. Dibuat tabel ✅
5. *tambahkan fitur notifikasi pada admin (revisi soalnya ada tulisan "maaf terjadi kesalahan server")* ⚠️
6. pada tampilan pengaturan sistem, diganti untuk mengatur ukuran gambar produk yang diupload penjual dan fitur² yang yang biasanya di pengaturan sistem ✅
7. *tambahkan fitur room pesan, apabila ada pengguna yang menghubungi admin dan jika admin ingin menghubungi pengguna (revisi soalnya ada tulisan "maaf terjadi kesalahan server")* ⚠️
8. untuk fitur pencairan dana di admin, dibuat untuk menyalurkan dana masuk ke penjual. berikan fitur tombol untuk mengirimkan notifikasi otomatis ke penjual saat sudah menyalurkan ✅
9. di peta pengepul, pada bagian daftar pengepul tampilkan daftar pengepul yang terdaftar di bumi karya ✅

## MATERI STRUKTUR DATA (wajib dijelaskan lewat codingan + dokumen)

Aplikasi harus menerapkan semua konsep berikut di dalam program. Setiap struktur
data harus benar-benar digunakan dan dapat diuji. Jelaskan fungsi, operasi yang
dibuat (tambah, hapus, cari, tampilkan, push/pop, enqueue/dequeue, traversal),
serta alasan pemilihannya:

1. Stack: untuk riwayat aktivitas atau fitur undo.
2. Queue: untuk antrean layanan, laporan, atau permintaan.
3. Linked List: untuk menyimpan dan mengelola daftar data yang dapat berubah dan repeat.
4. Rekursif: untuk menjalankan proses berulang, misalnya menelusuri data bertingkat.
5. Tree: untuk menyusun data secara hierarkis, seperti kategori atau tingkatan wilayah.
6. Graph: untuk menunjukkan rute/lokasi/objek atau mencari jalur. Contoh: jalur evakuasi atau distribusi.
7. Koneksi database: multiple user.

PENTING: JANGAN sampai ada tulisan materi-materi di atas tampil di website.
Website harus murni website (pure), tanpa kata "Stack", "Queue", "Linked List",
"Tree", "Graph", "Rekursif", atau istilah teknis struktur data lainnya di
tampilan mana pun — supaya pengguna tidak bertanya "ini ngapain ada tulisan
Stack di dalam website". Penjelasan materinya hanya ada di dokumen/kode,
bukan di UI.
