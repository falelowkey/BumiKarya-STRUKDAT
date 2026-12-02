// Route profil pengguna (revisi 2 butir 7).
// Di-mount di /profil. Semua route wajib login (semua role).
// Locals yang dikirim ke views/profil.ejs (disepakati dengan subagent C):
//   { judul, user, totalPoin, pesanan, setoran }
// `user` di sini adalah baris users dari database (nama, email, no_wa,
// alamat, role, saldo_poin) — menimpa `user` sesi di locals.
// Catatan kolom: nomor HP disimpan di kolom users.no_wa; form memakai
// nama field `no_hp` (juga menerima `no_wa` bila view mengirim itu).
const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { wajibLogin, aturPesan } = require('../middleware/auth');

router.get('/', wajibLogin, async (req, res, next) => {
  try {
    const id = req.session.user.id;
    const [userBaris] = await pool.execute(
      `SELECT id, nama, email, no_wa, alamat, role, saldo_poin, created_at
         FROM users WHERE id = ?`,
      [id]
    );
    if (userBaris.length === 0) {
      aturPesan(req, 'Pengguna tidak ditemukan.', 'galat');
      return res.redirect('/');
    }
    const user = userBaris[0];
    // Riwayat pesanan: sebagai pembeli maupun sebagai penjual.
    const [pesanan] = await pool.execute(
      `SELECT p.id, p.pembeli_id, p.penjual_id, p.subtotal, p.total_bayar,
              p.status, p.status_pencairan, p.created_at,
              pb.nama AS nama_pembeli, pj.nama AS nama_penjual,
              byr.status AS status_pembayaran
         FROM pesanan p
         JOIN users pb ON pb.id = p.pembeli_id
         JOIN users pj ON pj.id = p.penjual_id
         LEFT JOIN pembayaran byr ON byr.id = p.pembayaran_id
        WHERE p.pembeli_id = ? OR p.penjual_id = ?
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT 10`,
      [id, id]
    );
    // Riwayat setoran barang bekas.
    const [setoran] = await pool.execute(
      `SELECT s.id, s.pengepul_id, s.metode, s.status, s.total_berat_kg,
              s.total_rupiah, s.poin_didapat, s.created_at,
              pg.nama_usaha AS nama_pengepul
         FROM setoran s
         JOIN pengepul pg ON pg.id = s.pengepul_id
        WHERE s.user_id = ?
        ORDER BY s.created_at DESC, s.id DESC
        LIMIT 10`,
      [id]
    );
    return res.render('profil', {
      judul: 'Profil Saya',
      user,
      totalPoin: Number(user.saldo_poin) || 0,
      pesanan,
      setoran,
    });
  } catch (err) {
    return next(err);
  }
});

// Ubah profil: nama, nomor HP, alamat. Email TIDAK bisa diubah.
router.post('/', wajibLogin, async (req, res, next) => {
  try {
    const id = req.session.user.id;
    const nama = (req.body.nama || '').trim();
    const noHp = (req.body.no_hp || req.body.no_wa || '').trim();
    const alamat = (req.body.alamat || '').trim();
    if (!nama) {
      aturPesan(req, 'Nama tidak boleh kosong.', 'galat');
      return res.redirect('/profil');
    }
    if (nama.length > 100) {
      aturPesan(req, 'Nama maksimal 100 karakter.', 'galat');
      return res.redirect('/profil');
    }
    if (noHp.length > 20) {
      aturPesan(req, 'Nomor HP maksimal 20 karakter.', 'galat');
      return res.redirect('/profil');
    }
    await pool.execute(
      'UPDATE users SET nama = ?, no_wa = ?, alamat = ? WHERE id = ?',
      [nama, noHp || null, alamat || null, id]
    );
    // Samakan nama di sesi supaya sapaan di header langsung berubah.
    if (req.session.user) req.session.user.nama = nama;
    aturPesan(req, 'Profil berhasil diperbarui.');
    return res.redirect('/profil');
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
