// Route chat ala Gojek (revisi 2 butir 4, 17; admin butir 7).
// Di-mount di /pesan. Semua route wajib login (semua role).
// Cegah IDOR: setiap akses room dicek terhadap req.session.user.id —
// pengguna hanya boleh membuka room yang melibatkannya; role admin boleh
// membuka semua room (untuk membalas pengguna yang menghubunginya).
const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { wajibLogin, aturPesan } = require('../middleware/auth');
const {
  dapatkanAtauBuatRoom,
  kirimPesan,
  daftarRoom,
  daftarPesan,
  tandaiPesanDibaca,
  cariAdminId,
  muatRoom,
} = require('../services/pesan');
const { cariBotId, balasanBot } = require('../services/bot');

// Aturan akses room (diuji di tests/revisi2_notifikasi.test.js):
// pemilik room boleh; admin boleh semua room; selain itu tidak boleh.
function bolehAksesRoom(room, user) {
  if (!room || !user) return false;
  if (user.role === 'admin') return true;
  return Number(room.peserta_a) === Number(user.id)
    || Number(room.peserta_b) === Number(user.id);
}

// Daftar room chat pengguna.
router.get('/', wajibLogin, async (req, res, next) => {
  try {
    const rooms = await daftarRoom(pool, req.session.user.id);
    return res.render('pesan/daftar', { judul: 'Pesan', rooms });
  } catch (err) {
    return next(err);
  }
});

// Daftar pesan room sebagai JSON (revisi 3 butir 4): dipakai polling JS di
// room.ejs supaya pesan baru muncul tanpa reload halaman (draf ketikan
// tidak hilang). Sekalian tandai pesan lawan sebagai dibaca, seperti saat
// membuka room — supaya badge "💬 Pesan" di header ikut berkurang.
router.get('/room/:id/pesan', wajibLogin, async (req, res, next) => {
  try {
    const roomId = Number(req.params.id);
    const room = await muatRoom(pool, roomId);
    if (!room || !bolehAksesRoom(room, req.session.user)) {
      return res.status(404).json({ galat: 'Room chat tidak ditemukan.' });
    }
    await tandaiPesanDibaca(pool, roomId, req.session.user.id);
    const daftar = await daftarPesan(pool, roomId, 50);
    return res.json({ pesan: daftar });
  } catch (err) {
    return next(err);
  }
});

// Satu room chat: tandai pesan lawan sebagai dibaca saat dibuka.
router.get('/room/:id', wajibLogin, async (req, res, next) => {
  try {
    const roomId = Number(req.params.id);
    const room = await muatRoom(pool, roomId);
    if (!room || !bolehAksesRoom(room, req.session.user)) {
      aturPesan(req, 'Room chat tidak ditemukan.', 'galat');
      return res.redirect('/pesan');
    }
    const lawanId = Number(room.peserta_a) === Number(req.session.user.id)
      ? Number(room.peserta_b) : Number(room.peserta_a);
    const [lawanBaris] = await pool.execute(
      'SELECT id, nama, role FROM users WHERE id = ?',
      [lawanId]
    );
    const lawan = lawanBaris.length > 0 ? lawanBaris[0] : { id: lawanId, nama: 'Pengguna', role: '' };
    await tandaiPesanDibaca(pool, roomId, req.session.user.id);
    const daftar = await daftarPesan(pool, roomId, 50);
    return res.render('pesan/room', {
      judul: `Chat dengan ${lawan.nama}`,
      room,
      lawan,
      daftarPesan: daftar,
    });
  } catch (err) {
    return next(err);
  }
});

// Kirim pesan ke room.
router.post('/room/:id/kirim', wajibLogin, async (req, res, next) => {
  try {
    const roomId = Number(req.params.id);
    const room = await muatRoom(pool, roomId);
    if (!room || !bolehAksesRoom(room, req.session.user)) {
      aturPesan(req, 'Room chat tidak ditemukan.', 'galat');
      return res.redirect('/pesan');
    }
    const isi = (req.body.isi || '').trim();
    if (!isi) {
      aturPesan(req, 'Isi pesan tidak boleh kosong.', 'galat');
      return res.redirect(`/pesan/room/${roomId}`);
    }
    if (isi.length > 1000) {
      aturPesan(req, 'Pesan maksimal 1000 karakter.', 'galat');
      return res.redirect(`/pesan/room/${roomId}`);
    }
    await kirimPesan(pool, roomId, req.session.user.id, isi);
    // (Revisi 4, Pengguna 9) Balasan otomatis Bot BumiKarya — HANYA di
    // room Hubungi Admin, HANYA untuk pesan dari pengguna (bukan admin,
    // bukan bot), dan HANYA satu balasan per pesan pengguna. Bot tidak
    // pernah membalas pesannya sendiri, jadi tidak bisa terjadi loop.
    try {
      if (room.konteks === 'admin' && req.session.user.role !== 'admin') {
        const botId = await cariBotId(pool);
        if (botId && Number(req.session.user.id) !== botId) {
          const balasan = balasanBot(isi);
          if (balasan) await kirimPesan(pool, roomId, botId, balasan);
        }
      }
    } catch (err) {
      console.error('Balasan bot gagal (diabaikan):', err.message);
    }
    return res.redirect(`/pesan/room/${roomId}`);
  } catch (err) {
    return next(err);
  }
});

// Hubungi Admin: buat/ambil room dengan admin pertama, lalu buka room itu.
router.post('/admin', wajibLogin, async (req, res, next) => {
  try {
    if (req.session.user.role === 'admin') {
      aturPesan(req, 'Anda sudah masuk sebagai admin.', 'galat');
      return res.redirect('/pesan');
    }
    const adminId = await cariAdminId(pool);
    if (!adminId) {
      aturPesan(req, 'Admin belum tersedia.', 'galat');
      return res.redirect('/pesan');
    }
    const room = await dapatkanAtauBuatRoom(pool, req.session.user.id, adminId, 'admin');
    return res.redirect(`/pesan/room/${room.id}`);
  } catch (err) {
    return next(err);
  }
});

// Chat dengan pengepul: cari akun pengepul dari tabel pengepul,
// lalu buat/ambil room dengan akun itu.
router.post('/pengepul/:pengepulId', wajibLogin, async (req, res, next) => {
  try {
    const pengepulId = Number(req.params.pengepulId);
    const [baris] = await pool.execute(
      'SELECT user_id, nama_usaha FROM pengepul WHERE id = ?',
      [pengepulId]
    );
    if (baris.length === 0 || !baris[0].user_id) {
      aturPesan(req, 'Pengepul ini belum punya akun chat.', 'galat');
      return res.redirect('/peta');
    }
    const room = await dapatkanAtauBuatRoom(
      pool, req.session.user.id, Number(baris[0].user_id), 'pengepul'
    );
    return res.redirect(`/pesan/room/${room.id}`);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.bolehAksesRoom = bolehAksesRoom;
