// Service klaim poin harian (revisi 2 butir 10).
// Siklus 7 hari: hari ke-1 = 5 poin, tiap hari bertambah 5
// (5, 10, 15, 20, 25, 30, 35); setelah hari ke-7 kembali ke hari ke-1.
// Klaim terakhir kemarin -> lanjut ke hari berikutnya; terlewat sehari
// atau lebih -> kembali ke hari ke-1; sudah klaim hari ini -> tidak bisa.
//
// Jenis poin di poin_ledger: 'klaim_harian' (ditambahkan ke ENUM lewat
// migrasi 003 — jenis ini belum ada sebelumnya).
const { tambahPoin } = require('./poin');

// Ubah nilai tanggal (Date dari mysql2 atau string 'YYYY-MM-DD') jadi string.
function keTanggalStr(nilai) {
  if (nilai instanceof Date) {
    return [
      nilai.getFullYear(),
      String(nilai.getMonth() + 1).padStart(2, '0'),
      String(nilai.getDate()).padStart(2, '0'),
    ].join('-');
  }
  return String(nilai).slice(0, 10);
}

function tanggalHariIni() {
  return keTanggalStr(new Date());
}

// Selisih hari dari tanggalAwal ke tanggalAkhir ('YYYY-MM-DD').
function selisihHari(tanggalAwal, tanggalAkhir) {
  const a = new Date(`${tanggalAwal}T00:00:00Z`).getTime();
  const b = new Date(`${tanggalAkhir}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

// Status klaim hari ini. `sumber` boleh pool atau koneksi transaksi.
// Bila sudah klaim hari ini, hariKe/poin yang dikembalikan adalah hari
// BERIKUTNYA (yang bisa diklaim besok).
async function statusKlaim(sumber, userId) {
  const [baris] = await sumber.execute(
    `SELECT tanggal, hari_ke, poin FROM klaim_harian
      WHERE user_id = ?
      ORDER BY tanggal DESC, id DESC LIMIT 1`,
    [userId]
  );
  const hariIni = tanggalHariIni();
  if (baris.length === 0) {
    return { bisaKlaim: true, hariKe: 1, poin: 5, klaimTerakhir: null, sudahKlaimHariIni: false };
  }
  const terakhir = baris[0];
  const tanggalTerakhir = keTanggalStr(terakhir.tanggal);
  const hariKeTerakhir = Number(terakhir.hari_ke);
  if (tanggalTerakhir === hariIni) {
    const hariBerikutnya = (hariKeTerakhir % 7) + 1;
    return {
      bisaKlaim: false,
      hariKe: hariBerikutnya,
      poin: hariBerikutnya * 5,
      klaimTerakhir: tanggalTerakhir,
      sudahKlaimHariIni: true,
    };
  }
  const selisih = selisihHari(tanggalTerakhir, hariIni);
  // Klaim terakhir kemarin -> lanjut; terlewat >= 2 hari -> ulang dari 1.
  const hariKe = selisih === 1 ? (hariKeTerakhir % 7) + 1 : 1;
  return {
    bisaKlaim: true,
    hariKe,
    poin: hariKe * 5,
    klaimTerakhir: tanggalTerakhir,
    sudahKlaimHariIni: false,
  };
}

// Klaim poin harian. Dalam transaksi: hitung hariKe dari status terakhir,
// insert klaim_harian (UNIQUE user+tanggal mencegah klaim ganda), tambah
// poin lewat tambahPoin. Lempar Error bila sudah klaim hari ini.
async function klaimHarian(pool, userId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const status = await statusKlaim(conn, userId);
    if (!status.bisaKlaim) {
      throw new Error('Poin harian sudah diklaim hari ini, kembali besok.');
    }
    const hariIni = tanggalHariIni();
    try {
      await conn.execute(
        'INSERT INTO klaim_harian (user_id, tanggal, hari_ke, poin) VALUES (?, ?, ?, ?)',
        [userId, hariIni, status.hariKe, status.poin]
      );
    } catch (err) {
      if (err && (err.code === 'ER_DUP_ENTRY' || err.code === '23505' || err.errno === 1062)) {
        throw new Error('Poin harian sudah diklaim hari ini, kembali besok.');
      }
      throw err;
    }
    await tambahPoin(
      conn, userId, 'klaim_harian', status.poin, {},
      `Klaim poin harian hari ke-${status.hariKe}`
    );
    await conn.commit();
    return { hariKe: status.hariKe, poin: status.poin };
  } catch (err) {
    try { await conn.rollback(); } catch (e) { /* abaikan */ }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { statusKlaim, klaimHarian, keTanggalStr, tanggalHariIni, selisihHari };
