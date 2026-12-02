// Route autentikasi: login, registrasi, logout.
const express = require('express');
const router = express.Router();

// bcrypt asli bila terpasang, bila tidak pakai bcryptjs (API-nya sama).
let bcrypt;
try {
  bcrypt = require('bcrypt');
} catch (err) {
  bcrypt = require('bcryptjs');
}
const { pool } = require('../db');
const { aturPesan } = require('../middleware/auth');
const { wajibIsi, emailValid, panjangMaks, kumpulkanGalat } = require('../middleware/validasi');

// Arahkan pengguna ke dasbor sesuai perannya setelah login.
function redirectSesuaiRole(res, role) {
  if (role === 'admin') return res.redirect('/admin');
  if (role === 'pengepul') return res.redirect('/pengepul/dasbor');
  return res.redirect('/dasbor');
}

// GET /login — halaman masuk.
router.get('/login', (req, res) => {
  if (req.session.user) return redirectSesuaiRole(res, req.session.user.role);
  return res.render('auth/login', { judul: 'Masuk — BumiKarya' });
});

// POST /login — periksa email dan kata sandi.
router.post('/login', async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    // Nama admin (opsional, revisi 2 Admin 1): kolom teks bebas di form login.
    // Bila diisi dan login berhasil, disimpan ke sesi sebagai nama tampil;
    // bila yang login adalah admin dan namanya berbeda dari profil, profil
    // ikut diperbarui. Bila login gagal, nama tidak disimpan.
    const namaAdmin = (req.body.nama_admin || '').trim();
    const galat = kumpulkanGalat([
      [emailValid(email), 'Alamat email tidak valid.'],
      [wajibIsi(password), 'Kata sandi wajib diisi.'],
      [panjangMaks(namaAdmin, 100), 'Nama admin maksimal 100 karakter.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/login');
    }
    const [baris] = await pool.execute(
      'SELECT id, nama, email, password_hash, role FROM users WHERE email = ?',
      [email]
    );
    if (baris.length === 0) {
      aturPesan(req, 'Email atau kata sandi salah.', 'galat');
      return res.redirect('/login');
    }
    const cocok = await bcrypt.compare(password, baris[0].password_hash);
    if (!cocok) {
      aturPesan(req, 'Email atau kata sandi salah.', 'galat');
      return res.redirect('/login');
    }
    req.session.user = {
      id: baris[0].id,
      nama: baris[0].nama,
      email: baris[0].email,
      role: baris[0].role,
    };
    if (namaAdmin) {
      req.session.namaTampil = namaAdmin;
      if (baris[0].role === 'admin' && namaAdmin !== baris[0].nama) {
        await pool.execute('UPDATE users SET nama = ? WHERE id = ?', [namaAdmin, baris[0].id]);
        req.session.user.nama = namaAdmin;
      }
    }
    return redirectSesuaiRole(res, baris[0].role);
  } catch (err) {
    return next(err);
  }
});

// GET /register — halaman daftar akun baru.
router.get('/register', (req, res) => {
  if (req.session.user) return redirectSesuaiRole(res, req.session.user.role);
  return res.render('auth/register', { judul: 'Daftar — BumiKarya' });
});

// POST /register — buat akun warga baru (role default: warga).
router.post('/register', async (req, res, next) => {
  try {
    const nama = (req.body.nama || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const noWa = (req.body.no_wa || '').trim();
    const alamat = (req.body.alamat || '').trim();
    const galat = kumpulkanGalat([
      [wajibIsi(nama), 'Nama wajib diisi.'],
      [panjangMaks(nama, 100), 'Nama maksimal 100 karakter.'],
      [emailValid(email), 'Alamat email tidak valid.'],
      [password.length >= 6, 'Kata sandi minimal 6 karakter.'],
      [panjangMaks(alamat, 500), 'Alamat terlalu panjang.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/register');
    }
    const [sudahAda] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (sudahAda.length > 0) {
      aturPesan(req, 'Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.', 'galat');
      return res.redirect('/register');
    }
    const passwordHash = await bcrypt.hash(password, 10);
    await pool.execute(
      'INSERT INTO users (nama, email, password_hash, no_wa, alamat, role) VALUES (?, ?, ?, ?, ?, ?)',
      [nama, email, passwordHash, noWa || null, alamat || null, 'warga']
    );
    aturPesan(req, 'Akun berhasil dibuat. Silakan masuk.', 'sukses');
    return res.redirect('/login');
  } catch (err) {
    return next(err);
  }
});

// POST /logout — hapus sesi lalu kembali ke beranda.
router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
