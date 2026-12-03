# CREDITS

Pustaka, layanan, dan sumber pihak ketiga yang dipakai BumiKarya.

## Pustaka dan framework

Versi sesuai `package.json` (tanda `^` = versi minimum yang terpasang
boleh lebih baru dalam rentang yang kompatibel).

- **Express** (`express` ^4.21.2) — framework web Node.js. Lisensi MIT.
- **EJS** (`ejs` ^3.1.10) — template engine server-side. Lisensi Apache-2.0.
- **mysql2** (`mysql2` ^3.11.3) — driver MySQL dengan prepared statement. Lisensi MIT.
- **bcrypt / bcryptjs** (`bcrypt` ^5.1.1, `bcryptjs` ^3.0.3) — hashing
  password. Lisensi MIT. Kode (`src/routes/auth.js`) memakai `bcrypt`
  bila terpasang, dan memakai `bcryptjs` (API yang sama) sebagai
  cadangan bila `bcrypt` tidak tersedia.
- **express-session** (`express-session` ^1.18.1) — manajemen sesi. Lisensi MIT.
- **multer** (`multer` ^1.4.5-lts.1) — upload foto produk. Lisensi MIT.
- **dotenv** (`dotenv` ^16.4.5) — memuat konfigurasi `.env`. Lisensi BSD-2-Clause.
- **Jest** (`jest` ^30.5.2, devDependency) — unit test. Lisensi MIT.
- **Tailwind CSS** (Play CDN, `cdn.tailwindcss.com`) — utility CSS untuk
  tampilan. Dipakai lewat CDN sesuai prompt; konfigurasi warna
  (`daun`, `tanah`, `krem`) ada di `views/partials/head.ejs`.
- **Leaflet 1.9.4** (`unpkg.com/leaflet@1.9.4`) — peta interaktif. Lisensi
  BSD-2-Clause.

## Data peta

- **OpenStreetMap** — tile peta di halaman `/peta`, © kontributor
  OpenStreetMap, lisensi ODbL. Tidak memakai API key.

## Foto produk (Revisi 4)

Sepuluh foto produk contoh di `public/images/produk/` (disimpan lokal,
bukan hotlink). Sumber per file ada di
`public/images/produk/MANIFEST.md`. Foto-foto ini berasal dari berbagai
situs (toko online, blog kerajinan, Pinterest, Etsy) dan lisensinya tidak
selalu dinyatakan secara eksplisit — dipakai untuk keperluan demo/proyek
kuliah. Untuk penggunaan komersial/produksi, ganti dengan foto produk asli
BumiKarya atau foto berlisensi bebas (Unsplash/Pexels/Wikimedia).

## Data contoh

- Semua nama pengepul, alamat, nomor WhatsApp, dan harga di seed adalah
  **data contoh (placeholder)** bertanda `TODO_VERIFIKASI` dan harus diganti
  dengan data asli hasil cek Google Maps / survei lapangan sebelum dipakai
  atau didemokan (lihat `database/pengepul_seed.json`).
- Akun demo di `database/seed.sql` memakai data dummy yang aman (bukan data
  pribadi nyata); password demo: `password123`.
