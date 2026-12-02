// Route notifikasi (revisi 2 butir 12; admin butir 5).
// Di-mount di /notifikasi. Semua route wajib login (semua role).
const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { wajibLogin, aturPesan } = require('../middleware/auth');
const {
  daftarNotifikasi,
  hitungBelumDibaca,
  tandaiDibaca,
  tandaiSemuaDibaca,
} = require('../services/notifikasi');

// Daftar notifikasi pengguna, terbaru dulu.
router.get('/', wajibLogin, async (req, res, next) => {
  try {
    const daftar = await daftarNotifikasi(pool, req.session.user.id, 50);
    return res.render('notifikasi', { judul: 'Notifikasi', notifikasi: daftar });
  } catch (err) {
    return next(err);
  }
});

// Jumlah belum dibaca (JSON, untuk badge lonceng bila dibutuhkan JS).
router.get('/api/belum-dibaca', wajibLogin, async (req, res, next) => {
  try {
    const jumlah = await hitungBelumDibaca(pool, req.session.user.id);
    return res.json({ jumlah });
  } catch (err) {
    return next(err);
  }
});

// Tandai satu notifikasi dibaca, lalu arahkan ke tautannya bila ada
// (tautan internal saja), atau kembali ke daftar notifikasi.
router.post('/:id/baca', wajibLogin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [baris] = await pool.execute(
      'SELECT tautan FROM notifikasi WHERE id = ? AND user_id = ?',
      [id, req.session.user.id]
    );
    if (baris.length === 0) {
      aturPesan(req, 'Notifikasi tidak ditemukan.', 'galat');
      return res.redirect('/notifikasi');
    }
    await tandaiDibaca(pool, id, req.session.user.id);
    const tautan = baris[0].tautan;
    if (tautan && typeof tautan === 'string' && tautan.startsWith('/')) {
      return res.redirect(tautan);
    }
    return res.redirect('/notifikasi');
  } catch (err) {
    return next(err);
  }
});

// Tandai semua notifikasi sebagai dibaca.
router.post('/baca-semua', wajibLogin, async (req, res, next) => {
  try {
    await tandaiSemuaDibaca(pool, req.session.user.id);
    aturPesan(req, 'Semua notifikasi sudah ditandai dibaca.');
    return res.redirect('/notifikasi');
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
