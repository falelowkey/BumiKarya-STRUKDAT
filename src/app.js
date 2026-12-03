// Titik masuk aplikasi BumiKarya (Express + EJS + Postgres/Neon).
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');

const { pool, poolPg } = require('./db');
const PgSessionStore = require('./session-store');
const { csrf } = require('./middleware/csrf');
const { isiUserKeLocals } = require('./middleware/auth');
const { muatGraph } = require('./services/peta');
const { muatPohonKategori, muatPohonWilayah } = require('./services/pohon');

const authRoutes = require('./routes/auth');
const publikRoutes = require('./routes/publik');
const wargaRoutes = require('./routes/warga');
const pengepulRoutes = require('./routes/pengepul');
const adminRoutes = require('./routes/admin');
const notifikasiRoutes = require('./routes/notifikasi');
const pesanRoutes = require('./routes/pesan');
const profilRoutes = require('./routes/profil');

const app = express();

// View engine EJS; folder views/ diisi subagent frontend.
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

// Di balik proxy Vercel, req.ip/secure harus membaca X-Forwarded-*.
app.set('trust proxy', 1);

// File statis (css, js, gambar, hasil upload) di public/.
app.use(express.static(path.join(__dirname, '..', 'public')));
// Hasil upload: di Vercel disimpan di /tmp (public/ hanya-baca saat runtime),
// di lokal tetap di public/uploads. Mount /uploads di sini supaya foto/bukti
// yang baru diunggah tetap bisa dibuka lewat /uploads/<nama-file>.
const direktoriUpload = process.env.VERCEL
  ? '/tmp/bumikarya-uploads'
  : path.join(__dirname, '..', 'public', 'uploads');
app.use('/uploads', express.static(direktoriUpload));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Sesi aman: secret dari .env, cookie httpOnly, berlaku 1 hari.
// Bila DATABASE_URL ada, sesi disimpan di Postgres (PgSessionStore) supaya
// tetap hidup antar invocasi serverless; bila tidak ada (lokal tanpa Neon),
// pakai MemoryStore bawaan. Cookie secure hanya di Vercel (HTTPS).
app.use(session({
  secret: process.env.SESSION_SECRET || 'bumikarya-dev-secret-ganti-di-produksi',
  store: process.env.DATABASE_URL ? new PgSessionStore(poolPg) : undefined,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: Boolean(process.env.VERCEL),
    maxAge: 24 * 60 * 60 * 1000, // 1 hari
    sameSite: 'lax',
  },
}));

// Proteksi CSRF kustom + isi user/pesan ke locals untuk semua view.
app.use(csrf);
app.use(isiUserKeLocals);

// Mount semua router.
app.use('/', authRoutes); // /login, /register, /logout
app.use('/', publikRoutes); // /, /katalog, /produk/:id, /peta
// Route warga tersedia di jalur pendek (/dasbor, /keranjang, ...) maupun
// berawalan /warga (/warga/dasbor, /warga/toko, ...) sesuai tautan di view.
app.use('/', wargaRoutes);
app.use('/warga', wargaRoutes); // /warga/dasbor, /warga/pesanan, /warga/toko, /warga/setoran, /warga/poin
app.use('/pengepul', pengepulRoutes); // /pengepul/dasbor, /pengepul/harga, ...
app.use('/admin', adminRoutes); // /admin, /admin/kategori, /admin/peta, ...
app.use('/notifikasi', notifikasiRoutes); // /notifikasi (revisi 2)
app.use('/pesan', pesanRoutes); // /pesan, /pesan/room/:id (revisi 2)
app.use('/profil', profilRoutes); // /profil (revisi 2)

// Halaman tidak ditemukan (404).
app.use((req, res) => {
  res.status(404).render('error', {
    judul: 'Halaman Tidak Ditemukan',
    status: 404,
    kode: 404,
    pesan: 'Halaman yang Anda cari tidak ada.',
  });
});

// Penanganan galat server (500).
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', {
    judul: 'Terjadi Kesalahan',
    status: 500,
    kode: 500,
    pesan: 'Maaf, terjadi kesalahan di server. Silakan coba lagi sebentar lagi.',
  });
});

const PORT = Number(process.env.PORT || 3000);

// Muat graph peta & pohon kategori/wilayah dari database saat server start.
// Bila database belum jalan, server tetap hidup dan mencatat peringatan;
// graph/pohon dimuat ulang saat pertama kali dipakai.
async function muatDataAwal() {
  try {
    await muatGraph(pool);
    await muatPohonKategori(pool);
    await muatPohonWilayah(pool);
    console.log('Graph peta dan pohon kategori/wilayah berhasil dimuat dari database.');
  } catch (err) {
    console.warn('Peringatan: graph/pohon belum bisa dimuat (database mungkin belum jalan):', err.message);
  }
}

if (require.main === module) {
  muatDataAwal().finally(() => {
    app.listen(PORT, () => {
      console.log(`BumiKarya berjalan di http://localhost:${PORT}`);
    });
  });
}

module.exports = app;
