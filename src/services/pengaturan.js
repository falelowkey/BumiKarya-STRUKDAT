// Service pengaturan sistem (escrow + moderasi).
// Tabel pengaturan_sistem menyimpan komisi, batas bayar, auto-selesai,
// harga minimum, siapa yang menanggung potongan poin, dan rekening admin.
// Semua angka uang memakai integer rupiah; semua hitung di server.
const { query } = require('../db');

// Nilai bawaan bila tabel pengaturan_sistem kosong atau belum ada
// (misal database lama yang belum menjalankan migrasi 002).
const BAWAAN_SISTEM = {
  komisi_per_item: 1000, // komisi admin per item (unit) terjual
  batas_bayar_jam: 24, // batas waktu bayar setelah checkout (jam)
  auto_selesai_hari: 3, // pesanan dianggap selesai N hari setelah dikirim
  harga_minimum_tambahan: 1000, // harga minimal = komisi_per_item + nilai ini
  potongan_poin_ditanggung: 'platform', // 'platform' atau 'penjual'
  rekening_admin_bank: 'TODO', // TODO: isi rekening/QRIS admin yang sebenarnya
  rekening_admin_no: 'TODO',
  rekening_admin_nama: 'TODO',
};

// Kunci yang nilainya angka (disimpan sebagai string di tabel, diparse ke int).
const KUNCI_ANGKA = [
  'komisi_per_item',
  'batas_bayar_jam',
  'auto_selesai_hari',
  'harga_minimum_tambahan',
];

// Baca semua pengaturan sistem dari tabel pengaturan_sistem.
// `sumber` boleh pool atau koneksi transaksi (keduanya punya .execute),
// mengikuti pola bacaPengaturan di poin.js.
async function bacaPengaturanSistem(sumber) {
  const jalankan = sumber && typeof sumber.execute === 'function'
    ? (sql, params) => sumber.execute(sql, params)
    : (sql, params) => query(sql, params);
  try {
    const [baris] = await jalankan('SELECT kunci, nilai FROM pengaturan_sistem', []);
    const pengaturan = { ...BAWAAN_SISTEM };
    for (const b of baris) {
      if (!Object.prototype.hasOwnProperty.call(pengaturan, b.kunci)) continue;
      if (KUNCI_ANGKA.includes(b.kunci)) {
        const angka = parseInt(b.nilai, 10);
        if (!Number.isNaN(angka)) pengaturan[b.kunci] = angka;
      } else {
        pengaturan[b.kunci] = b.nilai;
      }
    }
    return pengaturan;
  } catch (err) {
    // Bila tabel belum ada (database belum dimigrasi), pakai nilai bawaan.
    return { ...BAWAAN_SISTEM };
  }
}

// Validasi satu nilai pengaturan; melempar Error bila tidak valid.
function validasiPengaturan(kunci, nilai) {
  switch (kunci) {
    case 'komisi_per_item':
    case 'harga_minimum_tambahan':
      if (!Number.isInteger(nilai) || nilai < 0) {
        throw new Error(`${kunci} harus bilangan bulat >= 0.`);
      }
      break;
    case 'batas_bayar_jam':
      if (!Number.isInteger(nilai) || nilai < 1) {
        throw new Error('batas_bayar_jam harus bilangan bulat >= 1.');
      }
      break;
    case 'auto_selesai_hari':
      if (!Number.isInteger(nilai) || nilai < 0) {
        throw new Error('auto_selesai_hari harus bilangan bulat >= 0.');
      }
      break;
    case 'potongan_poin_ditanggung':
      if (nilai !== 'platform' && nilai !== 'penjual') {
        throw new Error("potongan_poin_ditanggung harus 'platform' atau 'penjual'.");
      }
      break;
    default:
      // rekening_admin_* dan kunci lain: string bebas (boleh 'TODO').
      if (typeof nilai !== 'string') {
        throw new Error(`${kunci} harus berupa teks.`);
      }
  }
}

// Simpan pengaturan sistem (upsert tiap kunci yang diberikan).
// `pengaturan` = objek sebagian atau lengkap, mis. { komisi_per_item: 1500 }.
// Melempar Error bila ada nilai yang tidak valid; tidak menyimpan apa pun
// untuk kunci yang tidak dikenal.
async function simpanPengaturanSistem(pool, pengaturan) {
  if (!pengaturan || typeof pengaturan !== 'object') {
    throw new Error('Pengaturan harus berupa objek.');
  }
  const entri = Object.entries(pengaturan).filter(
    ([kunci]) => Object.prototype.hasOwnProperty.call(BAWAAN_SISTEM, kunci)
  );
  if (entri.length === 0) throw new Error('Tidak ada pengaturan yang dikenal untuk disimpan.');
  for (const [kunci, nilai] of entri) validasiPengaturan(kunci, nilai);
  for (const [kunci, nilai] of entri) {
    await pool.execute(
      `INSERT INTO pengaturan_sistem (kunci, nilai) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`,
      [kunci, String(nilai)]
    );
  }
  return bacaPengaturanSistem(pool);
}

module.exports = { bacaPengaturanSistem, simpanPengaturanSistem, BAWAAN_SISTEM };
