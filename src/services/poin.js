// Service poin reward.
// SEMUA perubahan saldo poin di aplikasi HANYA boleh lewat fungsi di file ini,
// supaya setiap perubahan tercatat di poin_ledger dan saldo tidak pernah negatif.
const { query } = require('../db');

// Nilai bawaan bila tabel pengaturan_poin belum diisi admin.
const BAWAAN = {
  poin_per_kg: 10, // setor barang bekas: 10 poin per kg
  rupiah_per_poin_beli: 10000, // beli kerajinan: 1 poin per Rp10.000
  nilai_poin_rupiah: 100, // tukar poin: 1 poin = Rp100 potongan
  maks_potongan_persen: 50, // potongan poin maksimal 50% dari subtotal
};

// Baca semua pengaturan poin dari tabel pengaturan_poin.
// `sumber` boleh pool atau koneksi transaksi (keduanya punya .execute).
async function bacaPengaturan(sumber) {
  const jalankan = sumber && typeof sumber.execute === 'function'
    ? (sql, params) => sumber.execute(sql, params)
    : (sql, params) => query(sql, params);
  try {
    const [baris] = await jalankan('SELECT kunci, nilai FROM pengaturan_poin', []);
    const pengaturan = { ...BAWAAN };
    for (const b of baris) {
      if (Object.prototype.hasOwnProperty.call(pengaturan, b.kunci)) {
        pengaturan[b.kunci] = Number(b.nilai);
      }
    }
    return pengaturan;
  } catch (err) {
    // Bila tabel belum ada (database belum diimpor), pakai nilai bawaan.
    return { ...BAWAAN };
  }
}

// Tambah/kurangi poin seorang pengguna DI DALAM transaksi yang sudah dibuka.
// `conn` = koneksi mysql2 dari pool.getConnection() (bukan pool langsung),
// supaya pemanggil bisa menggabungkan perubahan poin dengan perubahan lain
// (pesanan, setoran) dalam satu transaksi yang sama.
// `jumlah` positif = tambah, negatif = pakai. `ref` = { setoranId, pesananId }.
// Melempar Error bila saldo hasil akhirnya negatif; pemanggil wajib rollback.
async function tambahPoin(conn, userId, jenis, jumlah, ref = {}, keterangan = '') {
  const [baris] = await conn.execute(
    'SELECT saldo_poin FROM users WHERE id = ? FOR UPDATE',
    [userId]
  );
  if (baris.length === 0) throw new Error('Pengguna tidak ditemukan.');
  const saldoSekarang = Number(baris[0].saldo_poin);
  const saldoBaru = saldoSekarang + Number(jumlah);
  if (saldoBaru < 0) {
    throw new Error('Saldo poin tidak mencukupi (saldo tidak boleh negatif).');
  }
  await conn.execute('UPDATE users SET saldo_poin = ? WHERE id = ?', [saldoBaru, userId]);
  if (Number(jumlah) !== 0) {
    await conn.execute(
      `INSERT INTO poin_ledger
         (user_id, jenis, jumlah, saldo_setelah, setoran_id, pesanan_id, keterangan)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        jenis,
        Number(jumlah),
        saldoBaru,
        ref.setoranId || null,
        ref.pesananId || null,
        keterangan || null,
      ]
    );
  }
  return saldoBaru;
}

// Hitung berapa poin yang bisa dipakai sebagai potongan untuk satu subtotal.
// Aturan: 1 poin = Rp100, potongan maksimal 50% subtotal, tidak melebihi saldo.
// Fungsi murni (tanpa database) supaya mudah diuji.
function pakaiPoinUntukPotongan(subtotal, poinDiminta, saldo, pengaturan = {}) {
  const aturan = { ...BAWAAN, ...pengaturan };
  const sub = Math.max(0, Number(subtotal) || 0);
  const diminta = Math.max(0, Math.floor(Number(poinDiminta) || 0));
  const saldoTersedia = Math.max(0, Math.floor(Number(saldo) || 0));
  const potonganMaks = Math.floor((sub * aturan.maks_potongan_persen) / 100);
  const poinMaksDariSubtotal = Math.floor(potonganMaks / aturan.nilai_poin_rupiah);
  const poinDipakai = Math.min(diminta, saldoTersedia, poinMaksDariSubtotal);
  return { poinDipakai, potongan: poinDipakai * aturan.nilai_poin_rupiah };
}

// Hitung potongan gabungan poin + voucher untuk satu subtotal (Revisi 2,
// Pengguna 10). Aturan yang dipakai:
//   - 1 poin = nilai_poin_rupiah (bawaan Rp100), potongan TOTAL (poin +
//     voucher) maksimal maks_potongan_persen (bawaan 50%) dari subtotal,
//     mengikuti aturan potongan poin yang sudah ada.
//   - Voucher bernilai tetap (Rp1.000) dan dihitung dulu; poin hanya boleh
//     memakai sisa ruang potongan sampai batas 50% itu.
//   - Potongan voucher sendiri dibatasi tidak melebihi batas 50% (mis.
//     subtotal Rp1.500 -> batas Rp750 -> voucher efektif Rp750).
// Fungsi murni (tanpa database) supaya mudah diuji.
// Mengembalikan { poinDipakai, potonganPoin, potonganVoucher, totalPotongan }.
function hitungPotonganGabungan(subtotal, poinDiminta, saldo, pengaturan = {}, potonganVoucher = 0) {
  const aturan = { ...BAWAAN, ...pengaturan };
  const sub = Math.max(0, Number(subtotal) || 0);
  const potonganMaks = Math.floor((sub * aturan.maks_potongan_persen) / 100);
  const voucherEfektif = Math.max(0, Math.min(Math.floor(Number(potonganVoucher) || 0), potonganMaks));
  const sisaUntukPoin = Math.max(0, potonganMaks - voucherEfektif);
  const poinMaksDariSisa = Math.floor(sisaUntukPoin / aturan.nilai_poin_rupiah);
  const poinDipakai = Math.min(
    Math.max(0, Math.floor(Number(poinDiminta) || 0)),
    Math.max(0, Math.floor(Number(saldo) || 0)),
    poinMaksDariSisa
  );
  const potonganPoin = poinDipakai * aturan.nilai_poin_rupiah;
  return {
    poinDipakai,
    potonganPoin,
    potonganVoucher: voucherEfektif,
    totalPotongan: potonganPoin + voucherEfektif,
  };
}

// Hitung poin yang didapat dari pembelian kerajinan: 1 poin per Rp10.000.
// Fungsi murni (tanpa database) supaya mudah diuji.
function hitungPoinBeli(totalBeli, pengaturan = {}) {
  const aturan = { ...BAWAAN, ...pengaturan };
  const total = Math.max(0, Number(totalBeli) || 0);
  return Math.floor(total / aturan.rupiah_per_poin_beli);
}

module.exports = { bacaPengaturan, tambahPoin, pakaiPoinUntukPotongan, hitungPotonganGabungan, hitungPoinBeli, BAWAAN };
