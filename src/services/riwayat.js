// Service riwayat aktivitas (class Stack).
// Setiap aktivitas pengguna yang bisa dibatalkan dicatat di tabel aktivitas_log;
// tumpukan (LIFO) dipakai untuk tombol "Batalkan" dan "Terakhir Dilihat".
const StackMod = require('../datastructures/Stack');
const Stack = StackMod.Stack || StackMod;

function buatStack() {
  return new Stack();
}

// Catat satu aktivitas. `sumber` boleh pool atau koneksi transaksi.
// `payload` berisi data yang dibutuhkan untuk membalikkan aksi (undo).
async function catatAktivitas(sumber, userId, jenis, payload = {}) {
  const jalankan = sumber && typeof sumber.execute === 'function'
    ? (sql, params) => sumber.execute(sql, params)
    : null;
  if (!jalankan) throw new Error('Sumber database untuk catatAktivitas tidak valid.');
  const [hasil] = await jalankan(
    'INSERT INTO aktivitas_log (user_id, jenis, payload) VALUES (?, ?, ?)',
    [userId, jenis, JSON.stringify(payload)]
  );
  return hasil.insertId;
}

// Muat tumpukan aktivitas pengguna yang belum dibatalkan.
// Elemen teratas (pop/peek pertama) adalah aktivitas terbaru.
async function muatStackAktivitas(pool, userId) {
  const [baris] = await pool.execute(
    `SELECT id, user_id, jenis, payload, created_at FROM aktivitas_log
      WHERE user_id = ? AND sudah_dibatalkan = 0
      ORDER BY created_at ASC, id ASC`,
    [userId]
  );
  const stack = buatStack();
  for (const b of baris) {
    let payload = {};
    try {
      payload = typeof b.payload === 'string' ? JSON.parse(b.payload) : (b.payload || {});
    } catch (err) {
      payload = {};
    }
    stack.push({ id: b.id, user_id: b.user_id, jenis: b.jenis, payload, created_at: b.created_at });
  }
  return stack;
}

module.exports = { catatAktivitas, muatStackAktivitas };
