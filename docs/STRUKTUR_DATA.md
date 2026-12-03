# Dokumentasi Struktur Data BumiKarya

Tujuh konsep wajib proyek akhir Struktur Data: enam struktur data yang
semuanya diimplementasikan sendiri sebagai class (bukan sekadar
`Array.push/pop/shift` atau library) dan benar-benar dipakai fitur nyata,
ditambah koneksi database multi-user (bagian 10). Di tampilan web **tidak
ada** istilah teknis seperti "Stack" atau "Graph" — pengguna hanya melihat
fitur biasa (tombol "Batalkan", "Antrean Anda", "Rute"). Penjelasan teknis
hanya ada di kode, README, dan dokumen ini.

Tabel ringkas (detail tiap konsep di bawah):

| Konsep | Class / file | Dipakai untuk (nama fitur di UI) |
|---|---|---|
| Stack | `Stack` — `src/datastructures/Stack.js` | Riwayat aktivitas, tombol "Batalkan", "Terakhir Dilihat"; "Batalkan keputusan terakhir" admin di Review Produk |
| Queue | `Queue` — `src/datastructures/Queue.js` | Antrean setoran per pengepul ("Anda antrean ke-3"), antrean pesanan penjual; antrean review produk ("Menunggu review (N)") |
| Linked List | `LinkedList` — `src/datastructures/LinkedList.js` | Keranjang belanja |
| Tree | `Tree` / `TreeNode` — `src/datastructures/Tree.js` | Kategori hierarkis, hierarki wilayah |
| Graph | `Graph` — `src/datastructures/Graph.js` | Peta rute pengepul: pengepul terdekat, rute |
| Rekursif | fungsi di `src/utils/recursion.js` | Hitung produk per kategori, menu bertingkat (dipakai route); breadcrumb dan total berat (hanya unit test) |
| Database multi-user | pool `mysql2/promise` — `src/db.js` (+ `database/schema.sql`, migrasi `002`, `003`) | Semua fitur dipakai bersama oleh admin, warga, dan pengepul — akun, peran, dan data tiap pengguna dipisah lewat tabel dan sesi login |

Sinkronisasi database: Stack, Queue, dan Linked List **tidak** hidup di
memori per sesi — ketiganya dibangun ulang dari database setiap kali
dipakai (per permintaan): Stack dari `aktivitas_log`
(`src/services/riwayat.js` — `muatStackAktivitas`), Queue dari baris
`setoran`/`pesanan` terurut `nomor_antrean`
(`src/services/antrean.js`) dan dari baris `produk` berstatus
`menunggu_review` terurut `diajukan_at`
(`src/services/moderasi.js` — `muatAntreanReview`, lihat bagian 7),
Linked List dari `keranjang_item` terurut kolom `urutan`
(`src/services/keranjang.js` — `muatKeranjang`).
Persistensi di database-lah yang membuat state tidak hilang saat
refresh dan aman untuk multi user. Graph dimuat dari tabel
`lokasi_node`/`lokasi_edge` saat server start (`muatDataAwal` di
`src/app.js`) lalu di-cache di memori (`graphCache` di
`src/services/peta.js`) dan dimuat ulang (`muatUlangGraph`) setelah
admin mengubah node/sisi peta. Tree dimuat ulang dari tabel
`kategori`/`wilayah` setiap kali dibutuhkan
(`src/services/pohon.js` — `muatPohonKategori`/`muatPohonWilayah` per
permintaan).

---

## 1. Stack — riwayat aktivitas dan "Batalkan"

- **File:** `src/datastructures/Stack.js` — class `Stack`, array internal privat
  (`#items`).
- **Dipakai di:** `src/services/riwayat.js` (riwayat aktivitas pengguna,
  persist ke tabel `aktivitas_log` dengan `payload` JSON untuk membalikkan
  aksi), dipakai route keranjang (`POST /keranjang/undo` di
  `src/routes/warga.js` → `undoTerakhir` di `src/services/keranjang.js`)
  dan perubahan produk di dasbor penjual (`catatAktivitas` jenis
  `edit_produk`); juga "Terakhir Dilihat" pada produk
  (`GET /produk/:id` di `src/routes/publik.js` memakai
  `muatStackAktivitas` dan mengambil entri `lihat_produk` terbaru
  sebelum produk yang sedang dibuka).
- **Batas undo:** yang bisa dibatalkan hanya `tambah_keranjang`,
  `hapus_keranjang`, dan `edit_produk`. Aktivitas `lihat_produk` dicatat
  ke tumpukan yang sama tetapi tidak bisa dibatalkan
  (`undoTerakhir` mengembalikan gagal untuk jenis itu).
- **Operasi:** `push(data)`, `pop()` (null bila kosong), `peek()`,
  `isEmpty()`, `size()`, `toArray()` (salinan bawah → puncak, tanpa mengubah
  stack).
- **Alasan pemilihan:** undo adalah operasi LIFO murni — aksi terakhir yang
  dilakukan adalah aksi pertama yang harus dibatalkan. Stack menyatakan maksud
  itu secara langsung di kode, dan `payload` di `aktivitas_log` membuat aksi
  yang dibatalkan bisa dipulihkan persis.
- **Kompleksitas waktu:** `push`, `pop`, `peek`, `isEmpty`, `size` = O(1);
  `toArray` = O(n) karena menyalin n elemen.

## 2. Queue — antrean setoran dan pesanan

- **File:** `src/datastructures/Queue.js` — class `Queue`, array internal
  privat (`#items`).
- **Dipakai di:** `src/services/antrean.js` (`muatAntreanSetoran`,
  `muatAntreanPesanan`); nomor antrean disimpan di kolom
  `nomor_antrean` tabel `setoran` (per pengepul) dan `pesanan` (per penjual),
  lalu ditampilkan ke pengguna sebagai "Anda antrean ke-3". Nomor
  berikutnya dihitung dari database sebagai `MAX(nomor_antrean) + 1`
  (`nomorAntreanBerikutnya`, `nomorAntreanPesananBerikutnya`) —
  Queue di memori hanya menyusun ulang baris yang sudah terurut itu.
- **Operasi:** `enqueue(data)`, `dequeue()` (null bila kosong), `front()`,
  `isEmpty()`, `size()`, `toArray()` (salinan depan → belakang).
- **Alasan pemilihan:** antrean adalah FIFO murni — setoran yang datang lebih
  dulu harus diproses lebih dulu. Queue membuat urutan pemrosesan adil dan
  mudah dijelaskan saat presentasi.
- **Kompleksitas waktu:** `enqueue`, `front`, `isEmpty`, `size` = O(1);
  `dequeue` = O(n) pada implementasi ini karena `Array.shift()` menggeser
  semua elemen; `toArray` = O(n). Untuk skala proyek ini (antrean per
  pengepul) biayanya tidak terasa; bila antrean menjadi sangat panjang,
  implementasi bisa diganti dengan linked list + pointer kepala/ekor.

## 3. Linked List — keranjang belanja

- **File:** `src/datastructures/LinkedList.js` — class `LinkedList` (singly)
  dan `Node` (`data` + `next`); `_size` dirawat di setiap operasi.
- **Dipakai di:** `src/services/keranjang.js` saja (keranjang belanja;
  item dipersist ke `keranjang_item` dengan kolom `urutan`, dimuat
  kembali lewat `muatKeranjang` terurut `urutan`).
- **Yang tidak dipakai class ini:** daftar item dalam satu setoran.
  Item setoran disusun di `src/routes/warga.js`
  (`POST /setoran/baru`) sebagai array JavaScript biasa dengan
  `urutan` = posisi item, lalu disimpan ke `setoran_item` (kolom
  `urutan`). Jadi kolom `urutan` di `setoran_item` menyimpan urutan
  item, tetapi bukan lewat instance `LinkedList` — jangan menulis
  sebaliknya di laporan/artikel.
- **Operasi:** `addFirst`, `addLast`, `insertAt`, `remove` (berdasarkan nilai
  atau predikat), `find`, `update`, `traverse` (callback + index),
  `toArray`, dan properti `size`.
- **Alasan pemilihan:** keranjang berukuran dinamis — item bisa
  ditambah, dihapus, atau diubah di posisi mana pun, dan total dihitung
  dengan menelusuri (traverse) seluruh list. Linked list menyatakan
  urutan item secara eksplisit lewat penunjuk `next`, dan kolom `urutan`
  di database menyimpan urutan itu.
- **Kompleksitas waktu:** `addFirst` = O(1); `addLast`, `insertAt`, `remove`,
  `find`, `update`, `traverse`, `toArray` = O(n) karena harus menelusuri
  simpul satu per satu; `size` = O(1) (nilai `_size` yang dirawat).

## 4. Tree — kategori dan wilayah hierarkis

- **File:** `src/datastructures/Tree.js` — class `Tree` dan `TreeNode`
  (`value` + `children`); `Tree.fromRows` membangun pohon dari baris database
  (kolom `parent_id`).
- **Dipakai di:** `src/services/pohon.js` — pohon kategori dimuat dari tabel
  `kategori` (mis. Plastik → Botol → Botol PET; Kertas → Kardus;
  Logam → Kaleng; Kain → Perca) dan pohon wilayah dari tabel `wilayah`
  (Surabaya → Wonocolo → Ketintang). Dipakai di katalog dan halaman kelola
  kategori admin (`/admin/kategori`).
- **Catatan implementasi:** `TreeNode` hanya menyimpan `value` (nama),
  sehingga `id` kategori/wilayah tidak tersedia dari hasil penelusuran
  pohon. Karena itu route katalog (`src/routes/publik.js`) membangun
  simpul polos `{ id, nama, children }` dari baris database untuk
  fungsi rekursif, dan `kategoriKeDropdown` di `src/services/pohon.js`
  bekerja dari baris mentah yang disimpan di `tree._baris`, bukan dari
  simpul Tree. `Tree.fromRows` hanya menjadikan baris `parent_id` NULL
  pertama sebagai akar; baris yang induknya tidak ditemukan diabaikan
  tanpa throw.
- **Operasi:** `insert(parentValue, value)`, `remove(value)`,
  `search(value)` (rekursif), `traversePreorder`, `traverseLevelOrder`,
  `getPath(value)`, `getDepth()`.
- **Alasan pemilihan:** kategori dan wilayah memang berbentuk hierarki, dan
  pohon adalah representasi alaminya: satu induk bisa punya banyak anak,
  kedalaman tidak terbatas, dan jalur dari akar ke suatu simpul punya arti
  (mis. breadcrumb). Alternatif tabel datar dengan `parent_id` saja tidak
  memberi operasi traversal dan path secara langsung.
- **Kompleksitas waktu:** `search`, `insert`, `remove`, `getPath`,
  `getDepth`, dan traversal = O(n) pada kasus terburuk (n = jumlah simpul),
  karena pencarian menelusuri simpul secara rekursif; `getDepth`
  menelusuri semua cabang (`_tinggi` mengunjungi tiap simpul), jadi
  tetap O(n) meski pohonnya seimbang.

## 5. Graph — peta rute pengepul

- **File:** `src/datastructures/Graph.js` — class `Graph`, adjacency list
  berbobot (`Map` id simpul → `Map` tetangga → jarak meter).
- **Dipakai di:** `src/services/peta.js` — simpul dimuat dari tabel
  `lokasi_node` (pengepul + persimpangan jalan Ketintang), sisi dari
  `lokasi_edge` (jalan + bobot jarak meter). Dipakai untuk "Cari pengepul
  terdekat" (`pengepulTerdekat`: simpul terdekat dari posisi pengguna
  dicari dengan jarak garis lurus/haversine, lalu jarak tempuh tiap
  pengepul dihitung dengan Dijkstra) dan "Tampilkan rute"
  (`ruteKePengepul` → `shortestPath`, digambar sebagai polyline di peta
  Leaflet; bila API Graph tidak tersedia ada cadangan Dijkstra lokal
  `dijkstraLokal` atas edge dari database). Endpoint-nya
  `GET /peta/rute?lat=&lng=&pengepul_id=` di `src/routes/publik.js`.
- **Yang tidak dipakai route:** `bfs`. Metode `bfs` ada di class Graph
  dan teruji unit test (`tests/datastructures.test.js`), tetapi tidak
  ada route atau service yang memanggilnya — tidak ada fitur
  "pengepul dalam jangkauan N langkah" di aplikasi saat ini. Jangan
  mengklaimnya sebagai fitur yang berjalan.
- **Operasi:** `addNode`, `addEdge` (dua arah secara default),
  `removeEdge`, `neighbors`, `bfs`, `dijkstra`, `shortestPath`.
- **Alasan pemilihan:** jalan di Ketintang adalah jaringan: satu titik bisa
  terhubung ke banyak titik lain dengan jarak berbeda, dan jarak terpendek
  tidak selalu jalur langsung. Graph + Dijkstra menjawab pertanyaan
  "pengepul terdekat dari posisi saya" secara benar, bukan sekadar jarak
  garis lurus.
- **Kompleksitas waktu:** `addNode`, `addEdge`, `removeEdge`, `neighbors`
  = O(1) amortisasi / O(derajat simpul); `bfs` = O(V + E); `dijkstra` =
  O(V²) pada implementasi ini karena simpul terdekat dipilih dengan pemindaian
  linear (tanpa priority queue / heap); `shortestPath` = O(V²) karena
  memanggil Dijkstra.

## 6. Rekursif — hitung, breadcrumb, dan menu kategori

- **File:** `src/utils/recursion.js` — empat fungsi rekursif, masing-masing
  dengan base case jelas (`node` null → nilai netral).
- **Fungsi dan pemakaian (diperiksa terhadap route nyata):**
  1. `hitungProdukPerKategori(node, petaJumlah)` — menghitung jumlah produk
     di suatu kategori **beserta semua turunannya**; dipakai di
     `src/routes/publik.js` (katalog).
  2. `buatBreadcrumb(node, petaParent)` — array nama dari akar sampai node
     (mis. Plastik → Botol → Botol PET). **Tidak dipakai route mana pun
     saat ini** (hanya unit test). Breadcrumb yang tampil di halaman
     detail produk dibuat dengan loop iteratif di
     `src/routes/publik.js` (`GET /produk/:id` menelusuri `parent_id`
     ke atas, maksimal 10 tingkat), bukan dengan fungsi ini.
  3. `renderMenuKategori(node, kedalaman)` — merender menu kategori bertingkat
     (`<ul>` bersarang, nama di-escape anti-XSS); dipakai di
     `src/routes/publik.js` (katalog) dan `src/routes/admin.js`
     (kelola kategori).
  4. `totalBeratPerKategoriInduk(node, petaBerat)` — menghitung total berat
     barang bekas per kategori induk beserta turunannya. **Tidak dipakai
     route mana pun saat ini** (hanya unit test); total berat setoran
     dihitung langsung di `src/routes/pengepul.js` saat penyelesaian
     setoran, bukan dengan fungsi ini.
- **Alasan pemilihan:** pohon kategori adalah struktur rekursif (kategori
  berisi subkategori berisi subkategori...), sehingga fungsi rekursif adalah
  cara paling langsung dan mudah dibaca untuk menelusurinya — setiap fungsi
  memproses satu simpul lalu memanggil dirinya sendiri untuk anak-anaknya,
  dan berhenti pada base case.
- **Kompleksitas waktu:** keempat fungsi = O(n), n = jumlah simpul yang
  dikunjungi; kedalaman rekursi maksimum = tinggi pohon.

---

## 7. Queue — antrean review produk (moderasi admin)

- **File:** `src/datastructures/Queue.js` — class `Queue` yang sama dengan
  bagian 2 (array internal privat `#items`).
- **Dipakai di:** `src/services/moderasi.js` — `muatAntreanReview(pool)`.
  Fungsi ini mengambil semua produk berstatus `menunggu_review` beserta nama
  dan email penjual, terurut `diajukan_at ASC, id ASC` (yang diajukan paling
  lama di atas), lalu memasukkan tiap baris ke `Queue` dengan `enqueue`.
  Route admin (`GET /admin/review` di `src/routes/admin.js`) menampilkan
  antrean ini di halaman "Review Produk", dengan jumlahnya sebagai
  "Menunggu review (N)" di UI.
- **Operasi:** `enqueue(data)`, `dequeue()` (null bila kosong), `front()`,
  `isEmpty()`, `size()`, `toArray()` (salinan depan → belakang) — sama
  seperti bagian 2; antrean review hanya memakai `enqueue` (saat memuat)
  dan `toArray` (saat menampilkan), karena keputusan setuju/tolak dilakukan
  admin per produk lewat `putuskanReview`, bukan dengan mengeluarkan produk
  dari antrean secara otomatis.
- **Alasan pemilihan:** review produk adalah FIFO murni — produk yang
  diajukan lebih dulu harus direview lebih dulu, supaya tidak ada penjual
  yang antreannya dilewati. Queue menyatakan urutan itu secara langsung di
  kode, dan pengurutan `diajukan_at` di database membuat urutan tetap sama
  untuk semua admin.
- **Kompleksitas waktu:** `enqueue`, `front`, `isEmpty`, `size` = O(1);
  `dequeue` = O(n) pada implementasi ini karena `Array.shift()` menggeser
  semua elemen; `toArray` = O(n). Antrean review per hari hanya berisi
  produk yang menunggu (jumlah kecil), jadi biayanya tidak terasa.

## 8. Stack — batalkan keputusan review terakhir (undo admin)

- **File:** `src/datastructures/Stack.js` — class `Stack` yang sama dengan
  bagian 1 (array internal privat `#items`).
- **Dipakai di:** `src/services/moderasi.js` —
  `batalkanKeputusanTerakhir(conn, adminId)`, dipanggil tombol "Batalkan
  keputusan terakhir" di halaman "Review Produk" admin. Stack dibangun
  ulang dari `aktivitas_log` lewat `muatStackAktivitas` di
  `src/services/riwayat.js` (baris `user_id = admin` yang belum dibatalkan,
  `sudah_dibatalkan = 0`, terurut `created_at ASC` lalu di-`push` satu per
  satu, sehingga entri terbaru menjadi puncak). Fungsi ini melakukan `pop`
  berulang sampai menemukan entri berjenis `keputusan_review` (aktivitas
  lain dilewati tanpa dibatalkan), lalu mengembalikan status produk ke
  `keputusanSebelumnya` yang tersimpan di `payload` JSON entri itu.
  Setiap keputusan review dicatat dulu oleh `putuskanReview` sebagai
  aktivitas jenis `keputusan_review` dengan payload `{ produkId,
  keputusanSebelumnya, keputusan, alasan }`, dan juga sebagai baris di
  tabel `produk_review` (keputusan `dibatalkan` dicatat saat undo).
- **Batas undo:** hanya keputusan review terakhir milik admin itu yang bisa
  dibatalkan, dan **hanya bila produk itu belum punya pesanan apa pun**
  (dicek lewat `pesanan_item`). Bila produk sudah punya pesanan, undo gagal
  dengan pesan "Produk sudah punya pesanan, keputusan tidak bisa
  dibatalkan." Bila tidak ada keputusan review yang bisa dibatalkan, undo
  gagal dengan pesan "Tidak ada keputusan review yang bisa dibatalkan."
  Entri yang berhasil dibatalkan ditandai `sudah_dibatalkan = 1` di
  `aktivitas_log`, supaya tidak bisa dibatalkan dua kali.
- **Operasi:** `push(data)`, `pop()` (null bila kosong), `peek()`,
  `isEmpty()`, `size()`, `toArray()` (salinan bawah → puncak, tanpa mengubah
  stack) — sama seperti bagian 1; undo keputusan memakai `pop` dan
  `isEmpty`.
- **Alasan pemilihan:** undo adalah operasi LIFO murni — keputusan terakhir
  yang diambil admin adalah keputusan pertama yang harus bisa dibatalkan.
  Stack menyatakan maksud itu secara langsung di kode, dan `payload` di
  `aktivitas_log` membuat status sebelum keputusan bisa dipulihkan persis.
- **Kompleksitas waktu:** `push`, `pop`, `peek`, `isEmpty`, `size` = O(1);
  `toArray` = O(n) karena menyalin n elemen. Membangun stack dari database
  (`muatStackAktivitas`) = O(n) karena membaca n baris aktivitas admin itu;
  `pop` berulang saat mencari entri `keputusan_review` paling banyak O(n)
  bila tidak ada entri yang cocok.

---

## 9. Revisi 2 — struktur yang dipakai ulang (tanpa struktur baru)

Revisi 2 (peta Ketintang, chat, notifikasi, voucher + klaim harian, Buka
Toko, profil, perbaikan admin) **tidak menambah struktur data baru** —
keenam struktur di atas tetap dipakai seperti semula, dan tidak ada yang
dihapus atau dilemahkan. Yang berubah terkait struktur yang sudah ada:

- **Tree / kategori (bagian 4):** akar masalah kategori katalog yang
  "kosong" ditemukan di `kategoriKeDropdown()` di `src/services/pohon.js` —
  fungsi itu hanya mengembalikan `{ id, namaBerjenjang }` tanpa `nama`,
  sementara view merender `k.nama`, sehingga dropdown/chip kategori tampil
  kosong padahal datanya ada. Perbaikan: kembalikan `{ id, nama,
  namaBerjenjang }`. Katalog kini menampilkan chip kategori dengan jumlah
  produk (termasuk 0, "— belum ada produk") dan filter kategori di sebelah
  kolom cari.
- **Queue review (bagian 7):** urutan katalog dan "Produk Terbaru" di
  beranda kini memakai kolom baru `produk.disetujui_at`, yang diisi oleh
  `putuskanReview` di `src/services/moderasi.js` saat admin menyetujui
  (NULL saat ditolak/ditangguhkan/dibatalkan). Antrean review sendiri tetap
  FIFO berdasarkan `diajukan_at`.
- **Stack / Queue / Linked List / Graph / rekursif:** tidak ada perubahan
  perilaku. Chat dan notifikasi memakai tabel database biasa
  (`pesan_room`, `pesan`, `notifikasi`) dengan query SQL terurut
  `created_at`, bukan class struktur data — jangan mengklaimnya sebagai
  pemakaian Stack/Queue di laporan.

---

## 10. Koneksi database multi-user (konsep ke-7)

- **File:** `src/db.js` — pool koneksi `mysql2/promise`
  (`mysql.createPool`, `host`/`user`/`password`/`database` dari `.env`,
  `charset: 'utf8mb4'`, `connectionLimit: 10`, `waitForConnections: true`).
  Skema: `database/schema.sql` (29 tabel — sudah mencakup isi migrasi
  `002_admin_escrow.sql` dan `003_revisi2.sql`, jadi instalasi bersih
  hanya perlu `schema.sql` + `seed.sql`); migrasi lama tetap disimpan di
  `database/migrations/` sebagai riwayat perubahan. Helper `query(sql,
  params)` dan `querySatu(sql, params)` di `src/db.js` menjalankan
  prepared statement. Semua route dan service memakai pool yang sama
  (`const { pool } = require('../db')`).
- **Fungsi:** satu database MySQL dipakai bersama oleh tiga peran
  (admin, warga, pengepul) yang login bersamaan. Setiap baris data
  terikat ke pemiliknya lewat foreign key (`users.id` → `pengepul.user_id`,
  `toko.user_id`, `produk.penjual_id`, `pesanan.pembeli_id` /
  `penjual_id`, `keranjang_item.user_id`, `pesan_room.peserta_a` /
  `peserta_b`, `notifikasi.user_id`, `klaim_harian.user_id`), sehingga
  satu pengguna tidak bisa melihat atau mengubah data pengguna lain.
- **Operasi yang dibuat:**
  - **Tambah:** `INSERT` lewat prepared statement di semua route/service
    (mis. daftar akun, tambah produk, buat pesanan, kirim pesan).
  - **Hapus:** `DELETE` dengan syarat pemilik (mis. hapus item keranjang
    `WHERE user_id = ?`, hapus produk sendiri); data penting tidak
    dihapus fisik melainkan diubah statusnya (produk `ditolak` /
    `ditangguhkan`, pesanan `dibatalkan`).
  - **Cari:** `SELECT ... WHERE` per pengguna/peran, mis. keranjang
    `WHERE user_id = ?`, pesanan penjual `WHERE penjual_id = ?`, room
    chat `WHERE peserta_a = ? OR peserta_b = ?`.
  - **Tampilkan:** `SELECT` + `ORDER BY`/`LIMIT` per halaman (katalog,
    "Produk Terbaru", antrean review, riwayat transaksi).
  - **Ubah:** `UPDATE` dalam transaksi (checkout, verifikasi pembayaran,
    pencairan dana, tukar voucher).
- **Alasan pemilihan:** struktur data di memori (bagian 1–6) hilang saat
  server restart dan tidak bisa dipakai dua pengguna sekaligus. Database
  adalah tempat state yang sebenarnya hidup: Stack/Queue/Linked List
  dibangun ulang dari tabel setiap kali dipakai (lihat pengantar di atas),
  dan semua keputusan multi-user (siapa boleh apa, saldo siapa
  berkurang) harus diputus di satu tempat yang sama untuk semua orang.
  MySQL dipilih karena sesuai spesifikasi proyek (XAMPP di laptop) dan
  karena foreign key + transaksi memberi jaminan yang tidak bisa
  diberikan array di memori.
- **Cara data tiap pengguna dipisah (keamanan multi-user):**
  - **Login + sesi:** kata sandi disimpan sebagai hash `bcrypt`
    (`password_hash` di `users`, tidak pernah teks asli); sesi login
    memakai `express-session` (`req.session.user = { id, nama, role }`).
  - **Peran:** middleware `wajibLogin` + pengecekan `role` di tiap
    route — warga yang membuka `/admin/...` mendapat 403; pengepul
    tidak bisa membuka dasbor warga. Room chat dicek kepemilikannya
    (`bolehAksesRoom` di `src/routes/pesan.js`: peserta room atau admin).
  - **Anti-SQL-injection:** semua query memakai placeholder `?`
    (prepared statement); input pengguna tidak pernah dirangkai ke
    string SQL.
  - **Anti-CSRF:** token CSRF di semua form POST (termasuk unggah bukti
    bayar yang memakai CSRF manual karena `multipart`).
  - **Transaksi + kunci baris:** alur uang/poin berjalan dalam satu
    transaksi database (`beginTransaction`/`commit`/`rollback`) —
    checkout, klaim harian, tukar voucher, pencairan dana. Saldo dikunci
    saat dibaca (`SELECT ... FOR UPDATE` di `src/services/poin.js` dan
    `src/services/voucher.js`) supaya dua permintaan bersamaan tidak
    membuat saldo minus. Klaim ganda dicegah `UNIQUE(user_id, tanggal)`
    di `klaim_harian`; pencairan ganda dicegah status
    `status_pencairan` + pengecekan di transaksi; kode voucher unik
    (`UNIQUE(kode)`, coba ulang bila bentrok).
- **Cara menguji:**
  - `npx jest --runInBand` — `tests/flows.test.js` (alur ujung ke ujung
    daftar → login → keranjang → checkout pakai poin, setoran menambah
    poin, poin tidak bisa minus, undo keranjang),
    `tests/admin_escrow.test.js` (alur escrow lengkap + pencairan ganda
    ditolak), `tests/revisi2_notifikasi.test.js` dan
    `tests/revisi2_toko_katalog.test.js` (notifikasi, toko, katalog).
  - Uji HTTP manual: login tiga peran, lalu buka halaman peran lain dan
    pastikan 403; coba buka room chat orang lain dan pastikan 404;
    klaim poin dua kali di hari yang sama (yang kedua ditolak); tukar
    voucher dengan poin kurang dari 1000 (ditolak).
  - Uji instalasi bersih: hapus database, buat ulang, impor
    `database/schema.sql` + `database/seed.sql`, jalankan server, login
    ketiga peran — lihat bagian "Verifikasi akhir" di bawah.
- **Catatan zona waktu (penting, ditemukan di revisi 3):** stempel waktu
  yang menentukan urutan (`produk.disetujui_at`, DATETIME) harus
  diisi dengan `NOW()` di SQL (`src/services/moderasi.js` —
  `setDisetujuiAt`), bukan `new Date()` dari Node. mysql2 menulis
  `Date` JavaScript memakai jam lokal proses Node, sedangkan sesi
  MariaDB berjalan `+07:00`; di VM ini Node berjalan UTC sehingga
  `disetujui_at` tersimpan 7 jam lebih lambat dari `created_at`
  (TIMESTAMP, dihitung dari jam database) dan produk yang baru
  disetujui kalah urut dari produk seed di dasbor admin (LIMIT 8) —
  satu test `tests/revisi2_admin.test.js` gagal karena ini (142/143)
  dan diperbaiki dengan `NOW()` tanpa mengubah asersi test. Di laptop
  Saburo (Node dan MySQL sama-sama WIB) masalah ini tidak muncul, dan
  `SET GLOBAL time_zone = '+07:00'` sudah disimpan di `50-server.cnf`
  di VM ini.

---

## 11. Revisi 3 — yang berubah (dan yang tidak)

Revisi 3 memperbaiki 12 butir yang ditandai ⚠️ oleh Saburo (daftar lengkap
di `SPESIFIKASI_REVISI_3.md`). **Tidak ada struktur data baru** — keenam
struktur di atas tetap dipakai seperti semula, dan tidak ada yang dihapus
atau dilemahkan. Yang berubah terkait struktur yang sudah ada:

- **Chat ala Gojek (Pengguna 4, Admin 7) — tanpa struktur baru.** Chat
  memakai tabel `pesan_room`/`pesan` + query SQL terurut `created_at`,
  bukan class struktur data. Yang diperbaiki di revisi 3: (a) endpoint
  polling `GET /pesan/room/:id/pesan` (`src/routes/pesan.js`)
  mengembalikan JSON 50 pesan terakhir dan menandai pesan lawan sebagai
  dibaca (supaya badge "💬 Pesan" di header ikut berkurang); (b)
  `views/pesan/room.ejs` memanggil endpoint itu dengan
  `setInterval(muatPesan, 5000)` sehingga pesan baru muncul tanpa reload
  halaman dan draf ketikan tidak hilang (sebelumnya meta-refresh 15
  detik menghapus draf); (c) tautan "💬 Pesan" di header
  (`views/partials/header.ejs`, semua peran yang login) dan tombol
  "💬 Hubungi Admin" / "✉️ Pesan Saya" di dasbor warga, supaya chat bisa
  dicapai dari UI — sebelumnya satu-satunya jalan masuk adalah tombol
  "Kirim Pesan" di popup peta; (d) tombol "Kirim Pesan" di popup peta
  (`POST /pesan/pengepul/:pengepulId`) kini membuat/membuka room dengan
  akun pengepul itu. Badge pesan belum dibaca dihitung per permintaan di
  `src/middleware/auth.js` (`hitungPesanBelumDibaca` → `res.locals.pesanBelumDibaca`).
- **Notifikasi (Pengguna 12, 18; Admin 5, 8) — tanpa struktur baru.**
  Notifikasi adalah baris tabel `notifikasi` (`src/services/notifikasi.js`
  — `kirimNotifikasi`, `hitungBelumDibaca`), dibaca dari yang terbaru
  (`ORDER BY created_at DESC`). Rantai pemicu yang dilengkapi di revisi 3
  (`src/routes/warga.js`, `src/routes/admin.js`,
  `src/services/payment.js`): pembeli checkout → notifikasi ke penjual
  ("Pesanan baru") + ke semua admin ("Pesanan + pembayaran masuk");
  pembeli mengunggah bukti bayar → notifikasi ke semua admin
  ("Bukti bayar menunggu verifikasi"); admin memverifikasi (dana
  ditahan) → notifikasi ke penjual ("Pembayaran diterima — proses
  pesanan", `kirimNotifikasiPembayaranDiterima`); admin mencairkan dana
  → notifikasi ke penjual ("Dana sudah dicairkan"). Semua pengiriman
  dibungkus `kirimNotifikasiAman` (try/catch, setelah commit transaksi)
  sehingga kegagalan notifikasi tidak pernah menggagalkan alur utama.
  Lonceng + badge di header (`views/partials/header.ejs`) dan halaman
  `/notifikasi` kini memakai service yang sama untuk warga dan admin
  (sebelumnya halaman admin error "maaf terjadi kesalahan server").
- **Poin: klaim harian + voucher (Pengguna 10) — tanpa struktur baru.**
  Klaim harian (`src/services/klaim.js` — `statusKlaim`, `klaimHarian`,
  tabel `klaim_harian`): siklus 7 hari, hari ke-1 = 5 poin, tiap hari
  +5 poin (5, 10, 15, 20, 25, 30, 35), setelah hari ke-7 kembali ke
  hari ke-1; terlewat sehari atau lebih → kembali ke hari ke-1; satu
  klaim per hari dijamin `UNIQUE(user_id, tanggal)` + transaksi.
  Voucher (`src/services/voucher.js` — `tukarVoucher`, tabel `voucher` +
  `penukaran_voucher`): 1000 poin → voucher Rp1.000 (kode `BKM-XXXXXX`),
  sekali pakai, saldo dikunci `FOR UPDATE` dalam transaksi. Siklus
  7 hari ini adalah penghitung bersiklus yang dihitung dari baris
  `klaim_harian` terakhir (`(hariKeTerakhir % 7) + 1`), bukan instance
  Stack/Queue/Linked List — jangan mengklaimnya sebagai pemakaian
  struktur data di laporan. Halaman `/warga/poin` yang sebelumnya
  menampilkan "belum tersedia" kini memuat status klaim + daftar
  voucher karena route-nya sudah memakai service ini (perbaikan revisi 3
  adalah menyambungkan route ke service yang sudah ada, bukan membuat
  service baru).
- **Profil (Pengguna 7):** kartu profil dihapus dari dasbor warga;
  profil kini dicapai lewat teks "Halo, \<nama\>" di header
  (`views/partials/header.ejs` → `GET /profil`, `views/profil.ejs`).
- **Katalog (Pengguna 9):** chip kategori di bawah kolom "Cari produk"
  dihapus dari `views/katalog.ejs` (termasuk `aria-label="Daftar
  kategori"`); kategori hanya ada di dropdown di sebelah kolom cari.
  Akar masalah kategori kosong di revisi 2 tetap seperti bagian 9
  (`kategoriKeDropdown` di `src/services/pohon.js`).
- **Toko Saya (Pengguna 14, 16):** status persetujuan toko/produk sudah
  tampil di `views/warga/toko.ejs` (badge Draf / Menunggu review /
  Disetujui / Ditolak / Ditangguhkan); yang diperbaiki di revisi 3 adalah
  foto produk — produk tanpa foto kini menampilkan kotak placeholder
  ♻️ (`views/warga/toko.ejs`, sama seperti katalog dan dasbor admin),
  dan alur "Buka Toko Saya" (`views/warga/toko-buka.ejs` →
  persetujuan admin di `/admin/toko` → produk disetujui masuk katalog)
  diverifikasi ujung ke ujung.
- **Admin (Admin 2):** kartu "Penjual Terdaftar" di dasbor admin
  (`views/admin/dasbor.ejs`) menghitung toko yang sudah disetujui dan
  menaut ke halaman Data Penjual (`GET /admin/penjual` di
  `src/routes/admin.js` — tabel informasi penjual, toko, dan rekening).
- **Stack / Queue / Linked List / Tree / Graph / rekursif:** tidak ada
  perubahan perilaku di revisi 3, kecuali perbaikan zona waktu
  `disetujui_at` di bagian 10 (memengaruhi urutan "Produk Terbaru",
  bukan struktur datanya). Chat, notifikasi, klaim harian, dan voucher
  memakai tabel database + transaksi (bagian 10), bukan class struktur
  data — jangan mengklaimnya sebagai pemakaian Stack/Queue di laporan.

---

## Verifikasi akhir (revisi 3)

- **Unit + alur (Jest):** `npx jest --runInBand --forceExit`
  (env `DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev`,
  database `bumikarya_test`) — **143/143 lolos, 8 suite**.
- **Istilah teknis di UI:** `grep` di `views/**/*.ejs` dan pesan flash
  di `src/routes/` untuk kata Stack, Queue, Linked List, Tree, Graph,
  Rekursif, traversal, enqueue, dequeue, push/pop, Dijkstra, BFS —
  **0 temuan**. Istilah itu hanya ada di kode (`src/datastructures/`,
  `src/services/`, `src/utils/`), komentar, dan dokumen ini.
- **Instalasi bersih:** hapus database `bumikarya`, buat ulang, impor
  `database/schema.sql` + `database/seed.sql`, jalankan server, uji
  login 3 peran, `/peta`, `/pesan` + kirim pesan, `/notifikasi`,
  klaim harian di `/warga/poin`, `/warga/toko/buka`, `/admin/penjual`
  — semua lolos (rincian di laporan penyerahan revisi 3).
- **Seed bersih:** 6 users, 10 produk, 3 toko, 0 pesan/notifikasi tes.
