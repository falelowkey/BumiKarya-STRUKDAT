# ERD BumiKarya — Bank Sampah Digital

> Diagram hubungan antar tabel di `database/schema.sql`. Panah dibaca
> "satu (1) ke banyak (N)": misal satu `users` bisa punya banyak `produk`.

```mermaid
erDiagram
    users ||--o{ pengepul : "memiliki akun (opsional)"
    users ||--o{ setoran : "membuat"
    users ||--o{ produk : "menjual (penjual_id)"
    users ||--o{ keranjang_item : "memiliki"
    users ||--o{ pesanan : "membeli (pembeli_id)"
    users ||--o{ pesanan : "menjual (penjual_id)"
    users ||--o{ poin_ledger : "mencatat poin"
    users ||--o{ aktivitas_log : "melakukan"
    users ||--o{ produk_review : "memutuskan (admin_id)"
    users ||--o{ rekening_penjual : "memiliki"
    users ||--o{ pembayaran : "membayar (pembeli_id)"
    users ||--o{ pembayaran : "memverifikasi (diverifikasi_oleh)"
    users ||--o{ pencairan : "menerima (penjual_id)"
    users ||--o{ pencairan : "mencairkan (admin_id)"
    users ||--o{ toko : "membuka (user_id UNIQUE)"
    users ||--o{ notifikasi : "menerima"
    users ||--o{ pesan_room : "peserta_a"
    users ||--o{ pesan_room : "peserta_b"
    users ||--o{ pesan : "mengirim (pengirim_id)"
    users ||--o{ voucher : "menukar"
    users ||--o{ penukaran_voucher : "menukar"
    users ||--o{ klaim_harian : "mengklaim"

    pesan_room ||--o{ pesan : "berisi"
    voucher ||--o{ penukaran_voucher : "dicatat"
    produk ||--o{ toko : "dijual lewat (penjual_id -> toko.user_id)"

    wilayah ||--o{ wilayah : "induk > anak (parent_id)"
    wilayah ||--o{ pengepul : "menampung"

    kategori ||--o{ kategori : "induk > anak (parent_id)"
    kategori ||--o{ harga_bekas : "dihargai"
    kategori ||--o{ setoran_item : "dijeniskan"
    kategori ||--o{ produk : "dikategorikan"

    pengepul ||--o{ harga_bekas : "menetapkan harga"
    pengepul ||--o{ setoran : "menerima"
    pengepul ||--o{ lokasi_node : "diwakili node"

    lokasi_node ||--o{ lokasi_edge : "dari (dari_node)"
    lokasi_node ||--o{ lokasi_edge : "ke (ke_node)"

    setoran ||--o{ setoran_item : "berisi"
    setoran ||--o{ poin_ledger : "menghasilkan poin"

    produk ||--o{ keranjang_item : "dimasukkan"
    produk ||--o{ pesanan_item : "dibeli"
    produk ||--o{ produk_review : "direview"

    pembayaran ||--o{ pesanan : "menaungi"
    pembayaran ||--o{ ledger_platform : "dicatat"

    pesanan ||--o{ pesanan_item : "berisi"
    pesanan ||--o{ poin_ledger : "menghasilkan / memakai poin"
    pesanan ||--o{ pencairan : "dicairkan"
    pesanan ||--o{ ledger_platform : "dicatat"

    users {
        int id PK
        string nama
        string email UK
        string password_hash
        string no_wa
        text alamat
        decimal lat
        decimal lng
        enum role "warga | pengepul | admin"
        int saldo_poin
        timestamp created_at
    }

    wilayah {
        int id PK
        int parent_id FK "ke wilayah.id (NULL = akar)"
        string nama
        enum tingkat "kota | kecamatan | kelurahan"
    }

    kategori {
        int id PK
        int parent_id FK "ke kategori.id (NULL = akar)"
        string nama
        enum tipe "bekas | kerajinan"
    }

    pengepul {
        int id PK
        int user_id FK "ke users.id, NULL bila tanpa akun"
        int wilayah_id FK "ke wilayah.id (Ketintang)"
        string nama_usaha
        text alamat
        decimal lat
        decimal lng
        string no_wa
        string jam_buka
        boolean bisa_jemput
        boolean terverifikasi
    }

    harga_bekas {
        int id PK
        int pengepul_id FK
        int kategori_id FK
        int harga_per_kg
    }

    lokasi_node {
        int id PK
        string nama
        decimal lat
        decimal lng
        int pengepul_id FK "NULL bila persimpangan"
    }

    lokasi_edge {
        int id PK
        int dari_node FK
        int ke_node FK
        int jarak_meter
    }

    setoran {
        int id PK
        int user_id FK
        int pengepul_id FK
        enum metode "antar_sendiri | dijemput"
        text alamat_jemput
        int nomor_antrean "FIFO per pengepul"
        enum status "menunggu | diterima | ditolak | selesai | dibatalkan"
        text catatan
        decimal total_berat_kg
        int total_rupiah
        int poin_didapat
        timestamp created_at
    }

    setoran_item {
        int id PK
        int setoran_id FK
        int kategori_id FK
        int urutan "posisi node dalam list"
        decimal perkiraan_kg
        decimal berat_aktual_kg
        int harga_per_kg
    }

    produk {
        int id PK
        int penjual_id FK
        int kategori_id FK
        string nama
        text deskripsi
        string bahan_bekas
        int harga
        int stok
        string foto
        boolean aktif
        enum status_review "draft | menunggu_review | disetujui | ditolak | ditangguhkan"
        timestamp diajukan_at
        string alasan_penolakan
        datetime disetujui_at "revisi 2: acuan urutan katalog"
        timestamp created_at
    }

    produk_review {
        int id PK
        int produk_id FK
        int admin_id FK "ke users.id"
        enum keputusan "disetujui | ditolak | ditangguhkan | dibatalkan"
        string alasan
        timestamp created_at
    }

    rekening_penjual {
        int id PK
        int user_id FK "UNIQUE, ke users.id"
        string nama_bank
        string no_rekening
        string atas_nama
    }

    pembayaran {
        int id PK
        string kode_bayar UK
        int pembeli_id FK
        int total_tagihan "yang dibayar ke admin"
        int potongan_poin_rupiah
        string bukti_bayar
        enum status "menunggu_bayar | menunggu_verifikasi | dana_ditahan | ditolak_bukti | kedaluwarsa | refund"
        datetime batas_bayar
        int diverifikasi_oleh FK "ke users.id, NULL"
        timestamp diverifikasi_at
        string alasan_penolakan
        timestamp created_at
    }

    pencairan {
        int id PK
        int pesanan_id FK "UNIQUE: satu pesanan sekali cair"
        int penjual_id FK
        int admin_id FK
        int jumlah
        string bukti_transfer
        timestamp created_at
    }

    ledger_platform {
        int id PK
        enum jenis "uang_masuk | komisi | pencairan | refund | subsidi_poin"
        int jumlah "+ masuk, - keluar"
        int pembayaran_id FK "NULL bila bukan dari pembayaran"
        int pesanan_id FK "NULL bila bukan dari pesanan"
        string keterangan
        timestamp created_at
    }

    pengaturan_sistem {
        string kunci PK "komisi_per_item | batas_bayar_jam | auto_selesai_hari | harga_minimum_tambahan | potongan_poin_ditanggung | rekening_admin_bank | rekening_admin_no | rekening_admin_nama | ukuran_gambar_maks_kb | dimensi_gambar_maks_px"
        string nilai
    }

    toko {
        int id PK
        int user_id FK "UNIQUE, ke users.id"
        string nama_toko
        text alamat
        string no_hp
        string nama_bank
        string no_rekening
        string atas_nama
        enum status "menunggu | disetujui | ditolak"
        string alasan_penolakan
        timestamp created_at
        timestamp updated_at
    }

    notifikasi {
        int id PK
        int user_id FK
        string jenis
        string judul
        text isi
        string tautan "NULL bila tanpa tautan"
        boolean dibaca
        timestamp created_at
    }

    pesan_room {
        int id PK
        int peserta_a FK "ke users.id, selalu < peserta_b"
        int peserta_b FK "ke users.id"
        string konteks "admin | pengepul | umum"
        timestamp created_at
        timestamp updated_at
    }

    pesan {
        int id PK
        int room_id FK
        int pengirim_id FK "ke users.id"
        text isi
        boolean dibaca
        timestamp created_at
    }

    voucher {
        int id PK
        int user_id FK
        string kode UK "BKM-XXXXXX"
        int nilai "bawaan 1000 (Rp1.000)"
        enum status "aktif | dipakai | kedaluwarsa"
        timestamp created_at
        datetime dipakai_at
        int pembayaran_id FK "NULL sampai dipakai saat checkout"
    }

    penukaran_voucher {
        int id PK
        int user_id FK
        int voucher_id FK
        int poin_dipakai "bawaan 1000"
        timestamp created_at
    }

    klaim_harian {
        int id PK
        int user_id FK
        date tanggal
        int hari_ke "1-7"
        int poin "hari_ke x 5"
        timestamp created_at
    }

    keranjang_item {
        int id PK
        int user_id FK
        int produk_id FK
        int jumlah
        int urutan "posisi node dalam list"
    }

    pesanan {
        int id PK
        int pembeli_id FK
        int penjual_id FK
        int pembayaran_id FK "NULL untuk pesanan lama"
        int subtotal
        int poin_dipakai
        int potongan_rupiah
        int total_bayar
        int poin_didapat
        int jumlah_item "total unit produk"
        int komisi_admin "Rp1.000 x jumlah_item (bawaan)"
        int dana_penjual "subtotal - komisi (- potongan bila ditanggung penjual)"
        enum status "menunggu | diproses | dikirim | selesai | dibatalkan"
        enum status_pencairan "belum | siap_cair | sudah_cair | refund"
        int nomor_antrean "FIFO per penjual"
        text alamat_kirim
        timestamp dikirim_at "acuan auto-selesai"
        timestamp created_at
    }

    pesanan_item {
        int id PK
        int pesanan_id FK
        int produk_id FK
        int jumlah
        int harga_satuan
    }

    pengaturan_poin {
        string kunci PK "poin_per_kg | rupiah_per_poin_beli | nilai_poin_rupiah | maks_potongan_persen"
        int nilai
    }

    poin_ledger {
        int id PK
        int user_id FK
        enum jenis "setor_bekas | beli_kerajinan | tukar_potongan | koreksi_admin | klaim_harian | tukar_voucher"
        int jumlah "+ tambah, - kurang"
        int saldo_setelah
        int setoran_id FK "NULL bila bukan dari setoran"
        int pesanan_id FK "NULL bila bukan dari pesanan"
        string keterangan
        timestamp created_at
    }

    aktivitas_log {
        int id PK
        int user_id FK
        string jenis "tambah_keranjang | hapus_keranjang | edit_produk | lihat_produk"
        json payload "data untuk membalikkan aksi (undo)"
        boolean sudah_dibatalkan
        timestamp created_at
    }
```

## Penjelasan relasi singkat

| Relasi | Penjelasan |
|---|---|
| `wilayah.parent_id → wilayah.id` | **Tree wilayah (self-referencing):** Surabaya → Wonocolo → Ketintang. Baris akar (`parent_id` NULL) adalah kota. |
| `kategori.parent_id → kategori.id` | **Tree kategori (self-referencing):** mis. Plastik → Botol → Botol PET (tipe `bekas`) dan Kerajinan Plastik → Tas → Tas Botol PET (tipe `kerajinan`). |
| `users → pengepul` | Satu akun `role='pengepul'` boleh terhubung ke satu pengepul (`user_id` boleh NULL bila pengepul belum punya akun). |
| `wilayah → pengepul` | Setiap pengepul wajib berada di satu wilayah (dalam seed: Ketintang, `wilayah_id = 3`). |
| `pengepul ↔ kategori` via `harga_bekas` | Harga beli per kg tiap pengepul untuk tiap kategori barang bekas; unik per pasangan (pengepul, kategori). |
| `lokasi_node.pengepul_id → pengepul.id` | **Graph peta:** node bisa berupa lokasi pengepul atau persimpangan jalan (bila persimpangan, `pengepul_id` NULL). |
| `lokasi_edge.dari_node / ke_node → lokasi_node.id` | **Graph peta:** sisi jalan berbobot (`jarak_meter`) antar dua node; disimpan dua arah agar Dijkstra/BFS bisa jalan dua arah. |
| `users → setoran → setoran_item` | Satu setoran (satu antrean ke satu pengepul) berisi banyak item jenis barang bekas; `urutan` menyimpan posisi item dalam Linked List. |
| `setoran_item.kategori_id → kategori.id` | Tiap item setoran adalah satu kategori daun barang bekas (mis. Botol PET). |
| `users → produk` | Pengguna (warga) bisa menjadi penjual kerajinan; tiap produk punya satu kategori kerajinan. |
| `users ↔ produk` via `keranjang_item` | Keranjang belanja: satu pengguna bisa memasukkan banyak produk; `urutan` menyimpan posisi item dalam Linked List. |
| `users → pesanan → pesanan_item` | Satu pesanan punya satu pembeli dan satu penjual, berisi banyak item produk; `nomor_antrean` adalah urutan FIFO pesanan di sisi penjual. |
| `pengaturan_poin` | Tabel kunci-nilai tanpa relasi: `poin_per_kg=10`, `rupiah_per_poin_beli=10000`, `nilai_poin_rupiah=100`, `maks_potongan_persen=50`. |
| `users → poin_ledger` | Buku besar poin: setiap perubahan saldo tercatat (+/−) dengan sumbernya (`setoran_id` atau `pesanan_id`) agar bisa diaudit. |
| `users → aktivitas_log` | Riwayat aktivitas untuk fitur "Batalkan" (Stack/undo): `payload` JSON menyimpan data yang dibutuhkan untuk membalikkan aksi. |
| `produk.status_review` | **Moderasi produk:** hanya produk `disetujui` yang tampil di katalog dan bisa dibeli. Alur: `draft` → `menunggu_review` → `disetujui` / `ditolak` (+ `ditangguhkan` bila admin mencabut produk tayang). Edit field penting (nama, harga, foto, bahan bekas, deskripsi) pada produk tayang mengembalikan status ke `menunggu_review`. |
| `produk → produk_review` | Setiap keputusan admin (setuju/tolak/tangguhkan/batalkan keputusan) dicatat dengan `admin_id`, keputusan, dan alasan. Pembatalan keputusan terakhir (Stack/undo) memakai `aktivitas_log` jenis `keputusan_review` yang menyimpan `keputusanSebelumnya`. |
| `users → rekening_penjual` | Satu penjual punya satu rekening pencairan (`user_id` UNIQUE); hanya terlihat oleh admin dan pemiliknya. |
| `pembayaran → pesanan` | **Escrow multi-penjual:** satu pembayaran (satu kali bayar + satu bukti ke rekening admin) menaungi beberapa pesanan (satu pesanan per penjual). `total_tagihan` = jumlah `total_bayar` semua pesanan. |
| `pesanan → pencairan` | Satu pesanan hanya bisa dicairkan sekali (`pencairan.pesanan_id` UNIQUE); pencairan hanya bila pesanan `selesai` dan `status_pencairan='siap_cair'`. |
| `pembayaran/pesanan → ledger_platform` | Buku besar keuangan platform: `uang_masuk` (+tagihan saat verifikasi diterima), `komisi` (+komisi saat verifikasi), `subsidi_poin` (−potongan bila ditanggung platform), `pencairan` (−dana penjual saat cair), `refund` (−tagihan + pembalikan komisi/subsidi saat refund). |
| `pengaturan_sistem` | Tabel kunci-nilai tanpa relasi: `komisi_per_item=1000`, `batas_bayar_jam=24`, `auto_selesai_hari=3`, `harga_minimum_tambahan=1000`, `potongan_poin_ditanggung=platform`, `rekening_admin_bank/no/nama=TODO`, `ukuran_gambar_maks_kb=2048`, `dimensi_gambar_maks_px=2000` (dua terakhir revisi 2). |
| `users → toko` | **Revisi 2:** satu pengguna paling banyak satu toko (`user_id` UNIQUE). Toko baru berstatus `menunggu` sampai admin menyetujui; penjual yang sudah punya produk dimigrasikan langsung `disetujui` (migrasi 003). |
| `users → notifikasi` | **Revisi 2:** pemberitahuan per pengguna (pesanan, pembayaran diterima, chat). `dibaca=0` dihitung untuk badge lonceng di header. |
| `users ↔ users` via `pesan_room` + `pesan` | **Revisi 2:** chat ala Gojek. Satu room per pasangan (`peserta_a < peserta_b`, `konteks` = `admin`/`pengepul`/`umum`); `pesan` menyimpan isi + status dibaca per pesan. |
| `users → voucher` + `penukaran_voucher` | **Revisi 2:** 1000 poin ditukar satu voucher Rp1.000 (kode `BKM-XXXXXX`); `penukaran_voucher` mencatat poin yang dipakai. Voucher dipakai sekali (`status` → `dipakai`). |
| `users → klaim_harian` | **Revisi 2:** klaim poin harian siklus 7 hari (5, 10, 15, 20, 25, 30, 35 poin); `UNIQUE(user_id, tanggal)` = satu klaim per hari. |
| `produk.disetujui_at` | **Revisi 2:** waktu terakhir produk disetujui admin; katalog diurutkan dari persetujuan terbaru. Diisi migrasi 003 dari `produk_review` terbaru (atau `created_at` bila tidak ada). |

## Indeks

- `idx_setoran_pengepul_status` pada `setoran(pengepul_id, status, nomor_antrean)` — antrean setoran per pengepul.
- `idx_pesanan_penjual_status` pada `pesanan(penjual_id, status, nomor_antrean)` — antrean pesanan per penjual.
- `idx_aktivitas_user` pada `aktivitas_log(user_id, created_at)` — riwayat aktivitas per pengguna.
- `idx_produk_review` pada `produk(status_review, diajukan_at)` — antrean review produk (FIFO).
- `idx_pembayaran_status` pada `pembayaran(status, created_at)` — daftar verifikasi pembayaran.
- `idx_pesanan_pencairan` pada `pesanan(status_pencairan, status)` — daftar pesanan siap cair.
