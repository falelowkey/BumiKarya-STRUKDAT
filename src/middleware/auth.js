// Middleware autentikasi dan otorisasi berbasis sesi.
const { pool } = require('../db');
const { hitungBelumDibaca } = require('../services/notifikasi');
const { hitungPesanBelumDibaca } = require('../services/pesan');

// Simpan pesan singkat (flash) ke sesi; ditampilkan sekali di halaman berikut.
function aturPesan(req, teks, tipe = 'sukses') {
  req.session.pesan = { teks, tipe };
}

// Wajib login: bila belum login, arahkan ke halaman login.
function wajibLogin(req, res, next) {
  if (req.session && req.session.user) return next();
  aturPesan(req, 'Silakan masuk dulu untuk membuka halaman ini.', 'galat');
  return res.redirect('/login');
}

// Wajib role tertentu: contoh wajibRole('admin') atau wajibRole('warga', 'pengepul').
// Dipakai setelah wajibLogin; warga tidak bisa membuka halaman pengepul/admin.
function wajibRole(...roles) {
  return (req, res, next) => {
    const user = req.session && req.session.user;
    if (!user) {
      aturPesan(req, 'Silakan masuk dulu untuk membuka halaman ini.', 'galat');
      return res.redirect('/login');
    }
    if (!roles.includes(user.role)) {
      return res.status(403).render('error', {
        judul: 'Akses Ditolak',
        status: 403,
        kode: 403,
        pesan: 'Anda tidak punya akses ke halaman ini.',
      });
    }
    return next();
  };
}

// Isi data pengguna dan pesan flash ke locals agar semua view EJS bisa memakai
// `user`, `pesan`, dan `judul` tanpa harus dikirim satu per satu dari route.
// Pesan disimpan sebagai objek {teks, tipe}; ke view dikirim sebagai string
// (header.ejs menampilkan `pesan` apa adanya), dan pesan galat juga tersedia
// sebagai `error`.
// Revisi 2: isi juga `notifBelumDibaca` (jumlah notifikasi belum dibaca)
// untuk badge lonceng di header — dibungkus try/catch supaya header tetap
// jalan bila tabel notifikasi belum ada (database belum dimigrasi).
async function isiUserKeLocals(req, res, next) {
  res.locals.user = (req.session && req.session.user) || null;
  const pesanObj = (req.session && req.session.pesan) || null;
  res.locals.pesan = pesanObj ? pesanObj.teks : null;
  res.locals.error = pesanObj && pesanObj.tipe === 'galat' ? pesanObj.teks : null;
  if (req.session) delete req.session.pesan;
  if (!res.locals.judul) res.locals.judul = 'BumiKarya';
  res.locals.notifBelumDibaca = 0;
  // Revisi 3 butir 4: badge pesan belum dibaca di header (seperti lonceng
  // notifikasi) — dibungkus try/catch supaya header tetap jalan bila tabel
  // pesan belum ada (database belum dimigrasi).
  res.locals.pesanBelumDibaca = 0;
  if (res.locals.user) {
    try {
      res.locals.notifBelumDibaca = await hitungBelumDibaca(pool, res.locals.user.id);
    } catch (err) {
      res.locals.notifBelumDibaca = 0;
    }
    try {
      res.locals.pesanBelumDibaca = await hitungPesanBelumDibaca(pool, res.locals.user.id);
    } catch (err) {
      res.locals.pesanBelumDibaca = 0;
    }
  }
  return next();
}

module.exports = { wajibLogin, wajibRole, isiUserKeLocals, aturPesan };
