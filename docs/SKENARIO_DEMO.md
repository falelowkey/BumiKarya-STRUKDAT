# Skenario Demo BumiKarya (video 5–7 menit)

Urutan langkah demo yang menunjukkan semua struktur data bekerja dari sisi
pengguna. **Jangan sebut istilah teknis** (Stack, Queue, Graph, dsb.) saat
berbicara di video — sebut nama fiturnya saja. Penjelasan teknis cukup di
kode dan `docs/STRUKTUR_DATA.md`.

Ada dua skenario di bawah: **Demo Lama** (alur dasar: katalog, keranjang,
poin, peta, setoran) dan **Demo Baru Escrow** (alur moderasi → pembayaran
lewat admin → pencairan, 5–7 menit). Untuk presentasi revisi admin, pakai
**Demo Baru Escrow**; Demo Lama tetap relevan untuk menunjukkan fitur dasar
tetap jalan.

**Persiapan sebelum rekam (5 menit):** MySQL XAMPP jalan; database `bumikarya`
sudah diimpor (`schema.sql` + `seed.sql`); `.env` terisi; `npm start`;
buka http://localhost:3000. **Isi dulu rekening admin** di Pengaturan Sistem
(masih `'TODO'` di `pengaturan_sistem` — kalau tidak diisi, halaman
pembayaran menampilkan rekening `TODO`). Login sebagai warga
`warga1@bumikarya.id` / `password123` (saldo awal 120 poin). Pastikan data
pengepul sudah diganti dengan data asli (bukan placeholder `Pengepul
Contoh`). Registrasi akun baru (daftar → masuk → dasbor) sudah terverifikasi
end-to-end, tetapi untuk menghemat waktu demo memakai akun demo warga1 —
tidak perlu menunjukkannya lagi di video.

## Demo Lama — alur dasar (katalog, keranjang, poin, peta, setoran)

| Menit | Yang ditunjukkan | Langkah | Yang terlihat / dikatakan |
|---|---|---|---|
| 0:00–0:40 | Beranda + masalah | Buka beranda; tunjukkan tagline "Dari barang bekas, jadi karya dan poin", dampak lingkungan, dan produk unggulan. | "Sampah rumah tangga menumpuk; BumiKarya mengubahnya jadi karya dan poin." (SDG 12, pendukung SDG 11.) |
| 0:40–1:20 | Katalog + kategori bertingkat | Buka Katalog; buka kategori Plastik → Botol → Botol PET; perhatikan jumlah produk kategori induk sudah termasuk turunannya. | Menu kategori bertingkat dan hitungan produk yang benar. (Di balik layar: Tree + fungsi rekursif.) |
| 1:20–2:10 | Keranjang + "Batalkan" | Buka detail produk, tambah 2 item ke keranjang; hapus satu item, lalu tekan "Batalkan" — item kembali. | Item kembali persis seperti sebelum dihapus. (Di balik layar: riwayat aktivitas yang bisa dibatalkan.) |
| 2:10–3:00 | Checkout pakai poin | Buka keranjang → Checkout; isi jumlah poin yang dipakai pada kolom "Jumlah poin yang dipakai" (bukan centang — form memakai isian angka), isi alamat kirim, lalu tekan "Bayar / Buat Pesanan". Tunjukkan potongan Rp100 per poin dan batas maksimal 50% dari total yang sudah dihitung di halaman. | Total bayar berkurang; poin berkurang sesuai potongan; pesanan masuk riwayat pesanan. Poin beli dari pesanan ini belum masuk — poin beli baru masuk setelah pesanan ditandai selesai (lihat menit 5:40). |
| 3:00–4:00 | Peta pengepul + rute | Buka Peta; klik marker pengepul (nama, alamat, jam buka, WA, harga/kg); tekan "Cari pengepul terdekat" (izinkan lokasi), lalu "Tampilkan rute". | Marker dan info pengepul; pengepul terdekat terpilih; garis rute tergambar di peta. (Di balik layar: rute terpendek di peta jalan Ketintang.) |
| 4:00–5:00 | Setoran + antrean | Buat setoran baru ke pengepul itu (pilih "Dijemput", isi alamat penjemputan — wajib bila memilih Dijemput — lalu isi jenis barang + perkiraan berat); tunjukkan status "Anda antrean ke-3" (atau nomor yang tampil). | Permintaan setor tercatat dengan nomor antrean. |
| 5:00–5:40 | Pengepul menyelesaikan + poin masuk | (Ganti akun / tab) Login sebagai `pengepul1@bumikarya.id`; terima setoran, isi berat aktual hasil timbangan dan harga per kg tiap jenis barang, lalu tekan "Selesaikan Setoran". Kembali ke akun warga, buka "Poin Saya". | Poin bertambah 10 poin/kg dari berat aktual; riwayat perolehan tercatat di buku besar poin. |
| 5:40–6:30 | Pesanan selesai + dasbor penjual + admin (penutup) | Masih sebagai warga: buka "Pesanan Saya", tandai pesanan dari menit 2:10 sebagai selesai — poin beli masuk ke saldo (cek di "Poin Saya"). Lalu buka "Toko Saya" (produk dan pesanan masuk), lalu login admin dan tunjukkan statistik (total kg terkumpul, jumlah transaksi, pengguna) dan kelola kategori. | Poin beli masuk setelah pesanan selesai; penutup: "Satu akun bisa jadi penjual dan pembeli; admin memantau semuanya dari satu dasbor." |
| 6:30–7:00 | Penutup | Kembali ke beranda; sebutkan apa yang bisa dikembangkan (data pengepul asli, pembayaran, dsb.). | Selesai dalam 7 menit. |

> Catatan: sejak revisi escrow, langkah checkout di menit 2:10 tidak lagi
> langsung membuat pesanan selesai — pembeli harus bayar ke rekening admin
> dan menunggu verifikasi admin sebelum penjual memproses (lihat Demo Baru
> Escrow di bawah). Langkah lain Demo Lama (katalog, keranjang, peta,
> setoran, poin) tidak berubah.

## Demo Baru Escrow — moderasi → bayar lewat admin → cairkan (5–7 menit)

Skenario ini menunjukkan revisi admin: produk baru tidak bisa dijual sebelum
di-ACC admin, semua pembayaran lewat admin, komisi tepat Rp1.000 per item,
dan dana hanya cair setelah pesanan selesai (tidak bisa cair ganda).
**Siapkan tiga tab browser** (penjual, admin, pembeli) agar pergantian peran
tidak memakan waktu login ulang. Pakai produk contoh yang harganya mudah
dihitung di layar, mis. tas Rp50.000 dan dompet Rp30.000.

**Persiapan tambahan:** rekening admin sudah diisi (bukan `TODO`); ada satu
produk `draft` milik penjual (buat dulu lewat "Toko Saya" bila belum ada,
atau pakai produk yang statusnya masih `draft`); penjual sudah mengisi
rekening pencairannya di "Toko Saya" agar admin bisa melihatnya di halaman
Pencairan Dana.

| Menit | Yang ditunjukkan | Langkah | Yang terlihat / dikatakan |
|---|---|---|---|
| 0:00–0:50 | Penjual ajukan produk | (Tab penjual) Buka "Toko Saya"; tunjukkan produk berstatus `draft`, tekan "Ajukan untuk Dijual". | Status berubah menjadi "Menunggu review". Katakan: "Produk baru tidak langsung tampil di katalog — harus disetujui admin dulu." |
| 0:50–1:40 | Admin ACC produk | (Tab admin) Buka "Review Produk"; antrean menampilkan produk tadi paling atas; buka detail (foto, deskripsi, harga, bahan bekas, profil penjual), tekan "Setujui". | Status produk menjadi "Disetujui". (Bila sempat: tolak satu produk lain dengan alasan, tunjukkan alasan tampil ke penjual — dan tombol "Batalkan keputusan terakhir".) |
| 1:40–2:30 | Pembeli checkout + bayar | (Tab pembeli) Buka katalog — produk tadi sekarang tampil; tambah ke keranjang, checkout (isi alamat, opsi pakai poin bila mau), tekan "Bayar / Buat Pesanan". Tunjukkan halaman instruksi bayar: kode bayar (mis. `BMK-...`), nominal pasti, rekening admin, batas waktu bayar 24 jam, dan label "Mode Simulasi". | Total bayar dan kode bayar terlihat; katakan: "Pembeli tidak bayar langsung ke penjual — uangnya ke admin dulu." Lalu unggah foto bukti transfer (siapkan satu file gambar bukti contoh). |
| 2:30–3:20 | Admin verifikasi (dana ditahan) | (Tab admin) Buka "Verifikasi Pembayaran"; buka pembayaran tadi, bandingkan nominal bukti dengan tagihan, tekan "Terima". | Status pembayaran menjadi "Dana ditahan". Katakan: "Baru setelah admin menerima bukti, penjual boleh memproses pesanan." |
| 3:20–4:10 | Penjual proses + kirim | (Tab penjual) Buka pesanan masuk — status dana "Siap dikirim"; tekan "Proses", lalu "Kirim". | Status pesanan menjadi "Dikirim". Tunjukkan bahwa sebelum dana ditahan tombol proses tidak bisa dipakai. |
| 4:10–5:00 | Pembeli konfirmasi | (Tab pembeli) Buka "Pesanan Saya", tekan "Pesanan Diterima". | Pesanan menjadi "Selesai"; poin beli masuk ke saldo (cek di "Poin Saya"). Katakan: "Kalau pembeli lupa konfirmasi, pesanan otomatis selesai 3 hari setelah dikirim." |
| 5:00–6:30 | Admin cairkan + komisi | (Tab admin) Buka "Pencairan Dana"; buka pesanan tadi — tampilkan rincian di layar: subtotal, jumlah item, **komisi Rp1.000/item**, dan **dana penjual = subtotal − komisi**. Unggah bukti transfer ke penjual, tekan "Tandai selesai". Lalu tekan lagi tombol cairkan pada pesanan yang sama. | Dana penjual tercatat dicairkan; **pencairan kedua ditolak** ("Sudah dicairkan sebelumnya"). Tutup dengan Laporan Keuangan: total uang ditahan, total komisi, total sudah dicairkan, subsidi poin. |
| 6:30–7:00 | Penutup | Kembali ke beranda; rangkum: "Admin jadi perantara yang bisa dipercaya — produk disaring dulu, uang ditahan sampai barang diterima, penjual tetap dapat haknya dikurangi komisi Rp1.000 per item." | Selesai dalam 7 menit. |

### Angka yang ditampilkan di layar (contoh)

Pakai angka yang mudah diikuti penonton, dan tunjukkan rincian komisi di
halaman Pencairan Dana:

- 1 pesanan berisi 3 tas @Rp50.000 + 2 dompet @Rp30.000 = subtotal
  Rp210.000 → komisi 5 × Rp1.000 = **Rp5.000** → dana penjual **Rp205.000**.
- Alur yang sudah terverifikasi end-to-end lewat HTTP: pembayaran
  `BMK-20261130-79NS` total Rp170.000 (2 pesanan multi-penjual) — pesanan
  2 item: komisi Rp2.000, dana Rp48.000; pesanan 1 item: komisi Rp1.000,
  dana Rp119.000; ledger: uang masuk +170.000, komisi +3.000, pencairan
  −48.000.

### Bila waktu mepet (versi singkat 5 menit)

Lewati penolakan produk di menit 0:50 dan lewati Laporan Keuangan di menit
5:00 — langsung dari pencairan ke penutup. Jangan lewati: pengajuan →
ACC → bayar → verifikasi → kirim → konfirmasi → cairkan, karena itu inti
revisi escrow.

## Demo Revisi 2 — peta Ketintang, chat, voucher + klaim harian, Buka Toko (4–6 menit)

Skenario ini menunjukkan revisi 2. Bisa digabung dengan Demo Baru Escrow
atau ditunjukkan terpisah. Siapkan dua tab browser (warga dan admin).

**Persiapan tambahan:** login sebagai warga `warga1@bumikarya.id`
(saldo awal 120 poin — cukup untuk klaim harian, tetapi belum cukup untuk
tukar voucher 1000 poin; bila mau menunjukkan tukar voucher, beri dulu
1000 poin lewat halaman "Pengaturan Poin" admin atau pakai akun yang
saldonya sudah ditambah saat pengujian).

| Menit | Yang ditunjukkan | Langkah | Yang terlihat / dikatakan |
|---|---|---|---|
| 0:00–0:50 | Peta Ketintang + daerah | Buka Peta; tunjukkan peta berpusat di Ketintang, pilih daerah "Gayungan" di dropdown — peta bergeser + zoom ke Gayungan. Klik marker pengepul hijau. | Legenda: lokasi saya (biru) vs pengepul (hijau); popup pengepul berisi info + tombol "Kirim Pesan" dan "Setorkan". Katakan: "Peta hanya menampilkan Surabaya Selatan." |
| 0:50–1:40 | Chat + Hubungi Admin | Di popup pengepul tekan "Kirim Pesan", kirim "Halo, saya mau tanya." Lalu buka "Hubungi Admin" dan kirim pesan ke admin. (Tab admin) Buka "Pesan" — room dari warga tampil; balas pesannya. | Pesan tersimpan dan tampil di kedua sisi; room admin berisi daftar room pengguna dan pengepul. |
| 1:40–2:30 | Klaim harian + voucher | Buka "Poin Saya"; tunjukkan kartu "Klaim Harian" (hari ke berapa hari ini dan berapa poinnya) lalu tekan "Klaim". Tunjukkan kartu "Voucher Saya" — tekan "Tukar 1000 Poin" bila saldo cukup; kode voucher tampil. | Poin bertambah sesuai hari; voucher berkode unik tercatat. Katakan: "Hari ke-1 = 5 poin, tiap hari naik 5, setelah hari ke-7 kembali ke 5." |
| 2:30–3:10 | Voucher saat checkout | Tambah produk ke keranjang, checkout, masukkan kode voucher — total berkurang Rp1.000 (total potongan poin + voucher maksimal 50%). | Potongan voucher terlihat di ringkasan checkout. |
| 3:10–4:10 | Buka Toko + Persetujuan Toko | (Tab warga baru / akun tanpa toko) Tekan "Buka Toko Saya", isi data diri, alamat, nomor HP, rekening aktif, kirim. (Tab admin) Buka "Persetujuan Toko" — toko tadi menunggu; tekan "Setujui". Kembali ke tab warga: buka "Toko Saya" — status "Disetujui", tombol "Tambah Produk" aktif. | Katakan: "Tidak bisa jualan sebelum admin menyetujui toko." Tunjukkan juga toko yang belum disetujui tidak bisa tambah produk. |
| 4:10–5:00 | Notifikasi + dasbor admin baru | (Tab admin) Tunjukkan lonceng dengan badge jumlah belum dibaca; buka "Notifikasi" — ada notifikasi pesanan baru, pembayaran masuk, dan toko menunggu persetujuan. Buka "Dasbor Admin" — kartu "Penjual Terdaftar" (klik → Data Penjual) dan "Produk Menunggu Review" (klik → Review Produk); sapaan sesuai jam ("Selamat pagi/siang/sore/malam, [nama]"). | Notifikasi tercatat dan bisa diklik ke tujuannya. |
| 5:00–6:00 | Laporan + pengaturan gambar | (Tab admin) Buka "Laporan Keuangan" — tampil "Riwayat Transaksi" (tanggal, kode bayar/pesanan, pembeli, penjual, jenis, jumlah, status), bukan buku besar. Buka "Pengaturan Sistem" — tunjukkan "Ukuran maksimal gambar produk (KB)" (bawaan 2048); katakan bahwa upload yang melebihi batas ditolak. | Tutup: "Semua alur jual-beli kini memberi notifikasi ke pihak yang berkepentingan." |

### Bila waktu mepet (versi singkat 3 menit)

Lewati voucher saat checkout (menit 2:30) dan laporan/pengaturan
(menit 5:00). Jangan lewati: peta Ketintang + daerah, chat, klaim
harian, dan Buka Toko — karena itu inti revisi 2.

## Catatan pengambilan gambar

- Rekam layar dengan ukuran jendela yang sama dari awal sampai akhir; pakai
  tampilan mobile (ponsel) untuk satu bagian singkat bila sempat — aplikasi
  ini mobile-first.
- Jangan tampilkan data contoh seolah-olah asli: kalau data pengepul belum
  sempat diganti, katakan di video bahwa itu data contoh.
- Siapkan dua tab browser (warga dan pengepul) agar pergantian peran di menit
  5:00 tidak memakan waktu login ulang. Untuk Demo Baru Escrow siapkan
  **tiga tab** (penjual, admin, pembeli) dan satu file gambar bukti transfer
  contoh untuk diunggah di menit 2:30.
- Jangan sebut "Mode Simulasi" seolah-olah pembayaran sungguhan: katakan
  dengan jelas di video bahwa pembayaran ini simulasi (transfer manual +
  unggah bukti), bukan payment gateway.
