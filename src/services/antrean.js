// Service antrean (class Queue).
// Antrean setoran per pengepul dan antrean pesanan per penjual berjalan FIFO
// (yang datang dulu diproses dulu); nomor antrean tampil ke pengguna.
const QueueMod = require('../datastructures/Queue');
const Queue = QueueMod.Queue || QueueMod;

function buatQueue() {
  return new Queue();
}

// Muat antrean setoran aktif (menunggu/diterima) milik satu pengepul,
// terurut nomor antrean menaik (FIFO).
async function muatAntreanSetoran(pool, pengepulId) {
  const [baris] = await pool.execute(
    `SELECT s.*, u.nama AS nama_warga, u.no_wa
       FROM setoran s JOIN users u ON u.id = s.user_id
      WHERE s.pengepul_id = ? AND s.status IN ('menunggu','diterima')
      ORDER BY s.nomor_antrean ASC`,
    [pengepulId]
  );
  const antrean = buatQueue();
  for (const b of baris) antrean.enqueue(b);
  return antrean;
}

// Nomor antrean berikutnya untuk pengepul tersebut (MAX + 1).
async function nomorAntreanBerikutnya(pool, pengepulId) {
  const [baris] = await pool.execute(
    'SELECT COALESCE(MAX(nomor_antrean), 0) AS maks FROM setoran WHERE pengepul_id = ?',
    [pengepulId]
  );
  return Number(baris[0].maks) + 1;
}

// Muat antrean pesanan aktif (menunggu/diproses/dikirim) milik satu penjual,
// terurut nomor antrean menaik (FIFO).
async function muatAntreanPesanan(pool, penjualId) {
  const [baris] = await pool.execute(
    `SELECT p.*, u.nama AS nama_pembeli
       FROM pesanan p JOIN users u ON u.id = p.pembeli_id
      WHERE p.penjual_id = ? AND p.status IN ('menunggu','diproses','dikirim')
      ORDER BY p.nomor_antrean ASC`,
    [penjualId]
  );
  const antrean = buatQueue();
  for (const b of baris) antrean.enqueue(b);
  return antrean;
}

// Nomor antrean pesanan berikutnya untuk penjual tersebut (MAX + 1).
async function nomorAntreanPesananBerikutnya(pool, penjualId) {
  const [baris] = await pool.execute(
    'SELECT COALESCE(MAX(nomor_antrean), 0) AS maks FROM pesanan WHERE penjual_id = ?',
    [penjualId]
  );
  return Number(baris[0].maks) + 1;
}

module.exports = {
  muatAntreanSetoran,
  nomorAntreanBerikutnya,
  muatAntreanPesanan,
  nomorAntreanPesananBerikutnya,
};
