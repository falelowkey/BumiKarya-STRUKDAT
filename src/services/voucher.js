// Service voucher poin (revisi 2 butir 10: 1000 poin = voucher Rp1.000).
// Jenis poin di poin_ledger: 'tukar_voucher' (ditambahkan ke ENUM lewat
// migrasi 003 — jenis ini belum ada sebelumnya; 'tukar_potongan' adalah
// jenis untuk potongan langsung saat checkout, bukan untuk voucher).
const { tambahPoin } = require('./poin');

const NILAI_VOUCHER = 1000; // Rp1.000
const POIN_TUKAR = 1000;
const KARAKTER_KODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa I, O, 0, 1

function buatKodeVoucher() {
  let acak = '';
  for (let i = 0; i < 6; i += 1) {
    acak += KARAKTER_KODE[Math.floor(Math.random() * KARAKTER_KODE.length)];
  }
  return `BKM-${acak}`;
}

// Tukar 1000 poin dengan satu voucher Rp1.000. Dalam satu transaksi:
// saldo dicek + dikunci (FOR UPDATE), poin dikurangi lewat tambahPoin,
// voucher dibuat, penukaran dicatat. Lempar Error bila poin tidak cukup.
async function tukarVoucher(pool, userId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [baris] = await conn.execute(
      'SELECT saldo_poin FROM users WHERE id = ? FOR UPDATE',
      [userId]
    );
    if (baris.length === 0) throw new Error('Pengguna tidak ditemukan.');
    if (Number(baris[0].saldo_poin) < POIN_TUKAR) {
      throw new Error('Poin tidak cukup untuk menukar voucher (butuh 1000 poin).');
    }
    await tambahPoin(
      conn, userId, 'tukar_voucher', -POIN_TUKAR, {},
      'Tukar 1000 poin dengan voucher Rp1.000'
    );
    // Kode harus unik (kolom UNIQUE): coba ulang bila kebetulan bentrok.
    let voucherId = null;
    let kode = null;
    let percobaan = 0;
    while (voucherId === null && percobaan < 5) {
      percobaan += 1;
      kode = buatKodeVoucher();
      try {
        const [hasil] = await conn.execute(
          'INSERT INTO voucher (user_id, kode, nilai, status) VALUES (?, ?, ?, ?)',
          [userId, kode, NILAI_VOUCHER, 'aktif']
        );
        voucherId = hasil.insertId;
      } catch (err) {
        if (err && (err.code === 'ER_DUP_ENTRY' || err.code === '23505' || err.errno === 1062)) continue;
        throw err;
      }
    }
    if (voucherId === null) throw new Error('Gagal membuat kode voucher, silakan coba lagi.');
    await conn.execute(
      'INSERT INTO penukaran_voucher (user_id, voucher_id, poin_dipakai) VALUES (?, ?, ?)',
      [userId, voucherId, POIN_TUKAR]
    );
    await conn.commit();
    const [voucher] = await pool.execute('SELECT * FROM voucher WHERE id = ?', [voucherId]);
    return voucher[0];
  } catch (err) {
    try { await conn.rollback(); } catch (e) { /* abaikan */ }
    throw err;
  } finally {
    conn.release();
  }
}

// Pakai voucher: hanya milik pengguna itu dan masih 'aktif'.
// UPDATE bersyarat status='aktif' + cek affectedRows membuat pemakaian
// ganda (dua klik bersamaan) aman: hanya satu yang berhasil.
// Kembalikan { nilai, id, kode }.
async function pakaiVoucher(pool, kode, userId) {
  const kodeBersih = (kode || '').trim().toUpperCase();
  const [baris] = await pool.execute(
    'SELECT id, nilai FROM voucher WHERE kode = ? AND user_id = ? AND status = ?',
    [kodeBersih, userId, 'aktif']
  );
  if (baris.length === 0) {
    throw new Error('Voucher tidak ditemukan atau sudah dipakai.');
  }
  const voucher = baris[0];
  const [hasil] = await pool.execute(
    "UPDATE voucher SET status = 'dipakai', dipakai_at = NOW() WHERE id = ? AND status = 'aktif'",
    [voucher.id]
  );
  if (hasil.affectedRows === 0) {
    throw new Error('Voucher sudah dipakai.');
  }
  return { id: voucher.id, kode: kodeBersih, nilai: Number(voucher.nilai) };
}

// Daftar voucher milik pengguna, terbaru dulu.
async function daftarVoucher(pool, userId) {
  const [baris] = await pool.execute(
    `SELECT id, user_id, kode, nilai, status, created_at, dipakai_at, pembayaran_id
       FROM voucher
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC`,
    [userId]
  );
  return baris;
}

module.exports = { tukarVoucher, pakaiVoucher, daftarVoucher, NILAI_VOUCHER, POIN_TUKAR };
