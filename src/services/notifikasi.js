// Service notifikasi (revisi 2 butir 12, 18; admin butir 5).
// Semua fungsi menerima `sumber` yang boleh berupa pool ATAU koneksi
// transaksi (keduanya punya .execute), supaya notifikasi bisa dikirim
// dari dalam transaksi maupun sesudah commit.
async function kirimNotifikasi(sumber, userId, { jenis, judul, isi, tautan = null }) {
  const [hasil] = await sumber.execute(
    `INSERT INTO notifikasi (user_id, jenis, judul, isi, tautan)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, jenis, judul, isi, tautan]
  );
  return hasil.insertId;
}

// Daftar notifikasi terbaru dulu.
async function daftarNotifikasi(sumber, userId, limit = 20) {
  const [baris] = await sumber.execute(
    `SELECT id, user_id, jenis, judul, isi, tautan, dibaca, created_at
       FROM notifikasi
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ?`,
    [userId, Number(limit)]
  );
  return baris;
}

// Jumlah notifikasi yang belum dibaca (untuk badge lonceng di header).
async function hitungBelumDibaca(sumber, userId) {
  const [baris] = await sumber.execute(
    'SELECT COUNT(*) AS jumlah FROM notifikasi WHERE user_id = ? AND dibaca = 0',
    [userId]
  );
  return Number(baris[0].jumlah);
}

// Tandai satu notifikasi sebagai dibaca — hanya bila notifikasi itu milik
// pengguna tersebut (cek user_id). Kembalikan true bila berhasil.
async function tandaiDibaca(sumber, id, userId) {
  const [hasil] = await sumber.execute(
    'UPDATE notifikasi SET dibaca = 1 WHERE id = ? AND user_id = ?',
    [id, userId]
  );
  return hasil.affectedRows > 0;
}

// Tandai semua notifikasi pengguna sebagai dibaca.
async function tandaiSemuaDibaca(sumber, userId) {
  const [hasil] = await sumber.execute(
    'UPDATE notifikasi SET dibaca = 1 WHERE user_id = ? AND dibaca = 0',
    [userId]
  );
  return hasil.affectedRows;
}

module.exports = {
  kirimNotifikasi,
  daftarNotifikasi,
  hitungBelumDibaca,
  tandaiDibaca,
  tandaiSemuaDibaca,
};
