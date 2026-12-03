# DEPLOY — BumiKarya Revisi 4, versi Neon/Postgres + Vercel

Versi ini adalah BumiKarya Revisi 4 yang sama (logo, foto produk asli, bot,
navbar hamburger, semua perbaikan Revisi 4), tetapi databasenya PostgreSQL
(Neon) dan di-deploy di Vercel — bukan MySQL/XAMPP di laptop.

**Target yang sudah diputuskan user (2026-12-03 21:25 WIB):**
- Repo GitHub: **falelowkey/bumikarya-neon**, branch **main** (Vercel sudah
  tersambung ke repo ini dan redeploy otomatis setiap push ke main).
- Database: **Neon teman yang sudah ada** (bukan buat baru).
- Jangan buat repo baru. Jangan ubah proyek MySQL (folder BumiKarya biasa).

**Jangan tulis kredensial apa pun di file ini.** Isi DATABASE_URL dan
SESSION_SECRET langsung di dashboard Vercel (langkah 3).

---

## Langkah 0 — Yang perlu disiapkan

- Akun GitHub **falelowkey** (teman) — yang melakukan push, atau yang memberi
  akses push ke repo di atas.
- Akses ke dashboard **Neon** teman (untuk menjalankan 1 file SQL) dan
  dashboard **Vercel** proyek `bumikarya-neon`.
- File di proyek ini: `database/migrations/004_revisi4.postgres.sql`.

---

## Langkah 1 — Lengkapi database Neon teman (WAJIB, 5 menit)

Database Neon teman saat ini adalah hasil konversi Revisi 3 — belum punya
foto produk dan akun Bot dari Revisi 4. Jalankan migrasi 004 di sana:

1. Buka dashboard Neon → pilih project teman → **SQL Editor**.
2. Pilih database yang dipakai website (yang sama dengan `DATABASE_URL` di Vercel).
3. Salin SELURUH isi file `database/migrations/004_revisi4.postgres.sql`
   dari proyek ini, tempel ke SQL Editor, tekan **Run**.
4. Pastikan tidak ada error. File ini idempotent — aman dijalankan dua kali.
5. Cek cepat (opsional, di SQL Editor yang sama):
   `SELECT count(*) FROM produk WHERE foto IS NOT NULL;` → harus **10**,
   `SELECT count(*) FROM users WHERE email='bot@bumikarya.id';` → harus **1**.

**JANGAN** menjalankan `database/schema.postgres.sql` atau
`database/seed.postgres.sql` di database ini — keduanya untuk database
KOSONG dan akan menimpa data yang sudah ada.

---

## Langkah 2 — Push proyek ini ke GitHub (repo teman, branch main)

Cara yang aman (riwayat repo tetap terjaga, tanpa force-push):

1. Di laptop, clone repo teman ke folder baru:
   `git clone https://github.com/falelowkey/bumikarya-neon.git`
2. Salin SELURUH isi proyek ini (folder `bumikarya-neon`) ke dalam folder
   hasil clone, timpa file yang namanya sama. **Jangan hapus folder `.git`**
   di dalam folder clone. Jangan salin `node_modules` dan jangan salin `.env`
   (tidak ada di proyek ini).
3. Di dalam folder clone, jalankan:
   ```
   git add -A
   git commit -m "BumiKarya Revisi 4 — Neon/Postgres"
   git push origin main
   ```
4. Vercel **redeploy otomatis** dari branch main (tunggu sampai status
   deployment "Ready" di dashboard Vercel).

Alternatif tanpa terminal: upload file-file yang berubah lewat website GitHub
(repo → Add file → Upload files), lalu commit ke main. Vercel tetap
redeploy otomatis.

---

## Langkah 3 — Environment variable di Vercel (cek sekali saja)

1. Buka dashboard Vercel → proyek `bumikarya-neon` → **Settings** →
   **Environment Variables**.
2. Pastikan ada DUA variabel ini (bila belum ada, tambahkan; bila sudah ada,
   jangan diubah sembarangan):
   - `DATABASE_URL` = connection string Neon teman
     (bentuknya `postgresql://user:password@host.neon.tech/bumikarya?sslmode=require`)
   - `SESSION_SECRET` = string acak panjang (apa saja, yang penting rahasia
     dan tidak dibagikan)
3. Bila ada variabel yang baru ditambahkan/diubah, tekan **Redeploy** pada
   deployment terbaru (tab Deployments → titik tiga → Redeploy).

---

## Langkah 4 — Verifikasi website sudah jalan

1. Buka `https://bumikarya-neon.vercel.app/` — beranda harus tampil dengan
   10 produk berfoto.
2. Login sebagai warga: `warga1@bumikarya.id` / `password123` → Dasbor.
3. Masukkan 1 produk ke keranjang → buka **Checkout** — halaman checkout
   harus tampil (bukan error 500). Ini sudah diperbaiki di versi ini
   (lihat "Yang diperbaiki" di bawah).
4. Coba Hubungi Admin — bot harus membalas otomatis.
5. Login sebagai admin: `admin@bumikarya.id` / `password123` → Dasbor Admin.

Bila checkout masih error 500 setelah langkah 1–3, periksa Vercel →
Deployments → Functions → log error-nya, lalu kirim log itu untuk diperiksa.

---

## Catatan penting

- **Upload tidak persisten di Vercel.** Foto produk/bukti bayar yang diunggah
  lewat website disimpan di `/tmp` dan hilang saat server Vercel restart.
  Foto 10 produk contoh aman karena sudah menjadi file di proyek ini
  (`public/images/produk/`).
- **Sesi login disimpan di Postgres** (tabel `bumikarya_sessions`, dibuat
  otomatis saat aplikasi pertama jalan — tidak perlu dibuat manual).
- **Database baru (bila suatu saat perlu):** buat database kosong di Neon,
  jalankan `database/schema.postgres.sql` lalu
  `database/seed.postgres.sql` di SQL Editor (urutan itu), lalu isi
  `DATABASE_URL` di Vercel. Tidak perlu menjalankan migrasi 004 untuk
  database baru (isinya sudah ada di seed).
- Versi MySQL (XAMPP/laptop) tetap ada sebagai proyek terpisah dan tidak
  berubah.

## Yang diperbaiki di versi ini (dibanding konversi Revisi 3 teman)

- **Penyebab error 500 `/checkout` di Vercel ketemu dan diperbaiki:**
  `POST /checkout` memakai `SELECT COALESCE(MAX(...), 0) ... FOR UPDATE` —
  Postgres menolak `FOR UPDATE` bersama fungsi agregat. Diperbaiki dengan
  mengunci baris dulu, lalu menghitung `MAX` tanpa `FOR UPDATE`.
- `SUM(boolean)` di dasbor admin/beranda diperbaiki (Postgres tidak punya
  `SUM(boolean)`).
- Pengecekan kode error MySQL (`ER_NO_SUCH_TABLE`, `ER_BAD_FIELD_ERROR`,
  errno 1062) ditambah padanan SQLSTATE Postgres (`42P01`, `42703`, `23505`).
- Skema Postgres lengkap 30 tabel (29 tabel aplikasi + `bumikarya_sessions`),
  termasuk foto 10 produk dan akun Bot.
