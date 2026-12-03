// Skrip sekali jalan: kedaluwarsakan pembayaran yang melewati batas bayar
// dan auto-selesaikan pesanan yang tidak dikonfirmasi N hari setelah dikirim.
// Nilai N (auto_selesai_hari) dibaca dari tabel pengaturan_sistem.
//
// Cara menjalankan manual:
//   node scripts/auto-selesai.js
//
// Cara menjadwalkan otomatis:
// - Linux (cron): jalankan tiap jam, mis. tambah baris berikut dengan
//   `crontab -e` (sesuaikan path dan user):
//     0 * * * * cd /home/hatch/workspace/bumikarya && /usr/bin/node scripts/auto-selesai.js >> /var/log/bumikarya-auto-selesai.log 2>&1
// - Windows (Task Scheduler): buat tugas "BumiKarya Auto Selesai" yang
//   menjalankan `node scripts/auto-selesai.js` tiap jam dengan "Start in"
//   diisi folder proyek; atau jalankan manual sebelum demo.
require('dotenv').config();
const { pool } = require('../src/db');
const { bacaPengaturanSistem } = require('../src/services/pengaturan');
const { prosesKedaluarsa, prosesAutoSelesai } = require('../src/services/payment');

async function utama() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const pengaturan = await bacaPengaturanSistem(conn);
    const kedaluwarsa = await prosesKedaluarsa(conn);
    const autoSelesai = await prosesAutoSelesai(conn, pengaturan.auto_selesai_hari);
    await conn.commit();
    console.log(
      `Selesai: ${kedaluwarsa} pembayaran kedaluwarsa, `
      + `${autoSelesai} pesanan auto-selesai (batas ${pengaturan.auto_selesai_hari} hari).`
    );
  } catch (err) {
    await conn.rollback();
    console.error('Gagal menjalankan auto-selesai:', err.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  utama();
}

module.exports = { utama };
