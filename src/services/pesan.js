// Service chat ala Gojek (revisi 2 butir 4, 17; admin butir 7).
// Semua fungsi menerima `sumber` yang boleh berupa pool ATAU koneksi
// transaksi (keduanya punya .execute).
//
// Aturan room: peserta_a < peserta_b SELALU (diurutkan di sini), dan
// konteks tidak pernah NULL di kode (dinormalisasi jadi 'umum') supaya
// UNIQUE(peserta_a, peserta_b, konteks) di database benar-benar mencegah
// room ganda — di MySQL, NULL pada UNIQUE dianggap berbeda-beda.
function urutkanPeserta(userA, userB) {
  const a = Number(userA);
  const b = Number(userB);
  if (a === b) throw new Error('Tidak bisa membuat room chat dengan diri sendiri.');
  return a < b ? [a, b] : [b, a];
}

// Ambil room yang sudah ada, atau buat baru bila belum ada.
async function dapatkanAtauBuatRoom(sumber, userA, userB, konteks = null) {
  const [pesertaA, pesertaB] = urutkanPeserta(userA, userB);
  const konteksRoom = (konteks || 'umum').toString().slice(0, 50);
  const [ada] = await sumber.execute(
    `SELECT * FROM pesan_room
      WHERE peserta_a = ? AND peserta_b = ? AND konteks = ?`,
    [pesertaA, pesertaB, konteksRoom]
  );
  if (ada.length > 0) return ada[0];
  try {
    const [hasil] = await sumber.execute(
      'INSERT INTO pesan_room (peserta_a, peserta_b, konteks) VALUES (?, ?, ?)',
      [pesertaA, pesertaB, konteksRoom]
    );
    const [baru] = await sumber.execute('SELECT * FROM pesan_room WHERE id = ?', [hasil.insertId]);
    return baru[0];
  } catch (err) {
    // Balapan dua request bersamaan: room sudah dibuat request lain.
    if (err && (err.code === 'ER_DUP_ENTRY' || err.code === '23505' || err.errno === 1062)) {
      const [ulang] = await sumber.execute(
        `SELECT * FROM pesan_room
          WHERE peserta_a = ? AND peserta_b = ? AND konteks = ?`,
        [pesertaA, pesertaB, konteksRoom]
      );
      if (ulang.length > 0) return ulang[0];
    }
    throw err;
  }
}

// Kirim satu pesan ke room; updated_at room ikut diperbarui supaya daftar
// room terurut dari percakapan terbaru.
async function kirimPesan(sumber, roomId, pengirimId, isi) {
  const teks = (isi || '').trim();
  if (!teks) throw new Error('Isi pesan tidak boleh kosong.');
  if (teks.length > 1000) throw new Error('Pesan maksimal 1000 karakter.');
  const [hasil] = await sumber.execute(
    'INSERT INTO pesan (room_id, pengirim_id, isi) VALUES (?, ?, ?)',
    [roomId, pengirimId, teks]
  );
  await sumber.execute(
    'UPDATE pesan_room SET updated_at = NOW() WHERE id = ?',
    [roomId]
  );
  return hasil.insertId;
}

// Daftar room milik pengguna, lengkap dengan nama lawan, pesan terakhir,
// dan jumlah pesan dari lawan yang belum dibaca. Terbaru dulu.
async function daftarRoom(sumber, userId) {
  const [baris] = await sumber.execute(
    `SELECT r.id, r.peserta_a, r.peserta_b, r.konteks, r.updated_at,
            CASE WHEN r.peserta_a = ? THEN ub.nama ELSE ua.nama END AS nama_lawan,
            CASE WHEN r.peserta_a = ? THEN ub.id ELSE ua.id END AS lawan_id,
            CASE WHEN r.peserta_a = ? THEN ub.role ELSE ua.role END AS role_lawan,
            (SELECT p.isi FROM pesan p
              WHERE p.room_id = r.id
              ORDER BY p.created_at DESC, p.id DESC LIMIT 1) AS pesan_terakhir,
            (SELECT p.created_at FROM pesan p
              WHERE p.room_id = r.id
              ORDER BY p.created_at DESC, p.id DESC LIMIT 1) AS pesan_terakhir_at,
            (SELECT COUNT(*) FROM pesan p
              WHERE p.room_id = r.id AND p.pengirim_id <> ? AND p.dibaca = 0) AS belum_dibaca
       FROM pesan_room r
       JOIN users ua ON ua.id = r.peserta_a
       JOIN users ub ON ub.id = r.peserta_b
      WHERE r.peserta_a = ? OR r.peserta_b = ?
      ORDER BY r.updated_at DESC, r.id DESC`,
    [userId, userId, userId, userId, userId, userId]
  );
  return baris.map((b) => ({
    ...b,
    belum_dibaca: Number(b.belum_dibaca),
  }));
}

// Isi percakapan satu room, urut dari yang terlama (seperti chat biasa).
// (Revisi 4, Admin 8) Sertakan peran + email pengirim supaya tampilan
// chat bisa memberi label yang benar: Pengguna / Admin / Pengepul / Bot.
async function daftarPesan(sumber, roomId, limit = 50) {
  const [baris] = await sumber.execute(
    `SELECT p.id, p.room_id, p.pengirim_id, p.isi, p.dibaca, p.created_at,
            u.nama AS nama_pengirim, u.role AS peran_pengirim,
            u.email AS email_pengirim
       FROM pesan p
       JOIN users u ON u.id = p.pengirim_id
      WHERE p.room_id = ?
      ORDER BY p.created_at ASC, p.id ASC
      LIMIT ?`,
    [roomId, Number(limit)]
  );
  return baris;
}

// Tandai pesan dari LAWAN di room ini sebagai dibaca (pesan sendiri tidak
// ikut ditandai).
async function tandaiPesanDibaca(sumber, roomId, userId) {
  const [hasil] = await sumber.execute(
    'UPDATE pesan SET dibaca = 1 WHERE room_id = ? AND pengirim_id <> ? AND dibaca = 0',
    [roomId, userId]
  );
  return hasil.affectedRows;
}

// Jumlah semua pesan dari lawan yang belum dibaca di seluruh room milik
// pengguna (untuk badge "💬 Pesan" di header — revisi 3 butir 4).
async function hitungPesanBelumDibaca(sumber, userId) {
  const [baris] = await sumber.execute(
    `SELECT COUNT(*) AS jumlah
       FROM pesan p
       JOIN pesan_room r ON r.id = p.room_id
      WHERE (r.peserta_a = ? OR r.peserta_b = ?)
        AND p.pengirim_id <> ? AND p.dibaca = 0`,
    [userId, userId, userId]
  );
  return Number(baris[0].jumlah);
}

// Id user admin pertama (untuk room "Hubungi Admin"). null bila belum ada admin.
async function cariAdminId(sumber) {
  const [baris] = await sumber.execute(
    "SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1"
  );
  return baris.length > 0 ? Number(baris[0].id) : null;
}

// Ambil satu room beserta nama lawannya (untuk halaman room).
async function muatRoom(sumber, roomId) {
  const [baris] = await sumber.execute(
    'SELECT * FROM pesan_room WHERE id = ?',
    [roomId]
  );
  return baris.length > 0 ? baris[0] : null;
}

module.exports = {
  dapatkanAtauBuatRoom,
  kirimPesan,
  daftarRoom,
  daftarPesan,
  tandaiPesanDibaca,
  hitungPesanBelumDibaca,
  cariAdminId,
  muatRoom,
};
