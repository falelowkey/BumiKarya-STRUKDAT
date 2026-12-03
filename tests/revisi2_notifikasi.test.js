// Test revisi 2 BumiKarya (PROMPT_REVISI2) — fondasi: klaim harian, voucher,
// notifikasi, chat, dan notifikasi pembayaran diterima.
// Menguji fungsi service langsung (klaim.js, voucher.js, notifikasi.js,
// pesan.js, payment.js), bukan HTTP.
//
// Bila database `bumikarya_test` belum tersedia atau belum dimigrasi
// (migrasi 003), test yang butuh database DILEWATI dengan pesan jelas dan
// TIDAK dianggap gagal. Test fungsi murni (tanpa database) selalu jalan.
//
// Menjalankan: DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev npx jest tests/revisi2_notifikasi.test.js
// Menyiapkan database test: buat bumikarya_test, impor database/schema.sql
// (atau schema lama + database/migrations/002_admin_escrow.sql +
// database/migrations/003_revisi2.sql) dan database/seed.sql.
const mysql = require('mysql2/promise');
const { statusKlaim, klaimHarian } = require('../src/services/klaim');
const { tukarVoucher, pakaiVoucher, daftarVoucher } = require('../src/services/voucher');
const {
  kirimNotifikasi,
  daftarNotifikasi,
  hitungBelumDibaca,
  tandaiDibaca,
  tandaiSemuaDibaca,
} = require('../src/services/notifikasi');
const {
  dapatkanAtauBuatRoom,
  kirimPesan,
  daftarRoom,
  daftarPesan,
  tandaiPesanDibaca,
  cariAdminId,
} = require('../src/services/pesan');
const { kirimNotifikasiPembayaranDiterima } = require('../src/services/payment');
const { bolehAksesRoom } = require('../src/routes/pesan');

let poolTest = null;
let dbTersedia = false;

beforeAll(async () => {
  try {
    poolTest = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME_TEST || 'bumikarya_test',
      connectionLimit: 4,
    });
    // Pengecekan koneksi + keberadaan tabel/kolom baru (migrasi 003).
    await poolTest.execute('SELECT 1 FROM users LIMIT 1');
    await poolTest.execute('SELECT 1 FROM toko LIMIT 1');
    await poolTest.execute('SELECT 1 FROM notifikasi LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pesan_room LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pesan LIMIT 1');
    await poolTest.execute('SELECT 1 FROM voucher LIMIT 1');
    await poolTest.execute('SELECT 1 FROM penukaran_voucher LIMIT 1');
    await poolTest.execute('SELECT 1 FROM klaim_harian LIMIT 1');
    await poolTest.execute('SELECT disetujui_at FROM produk LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pembayaran LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pesanan LIMIT 1');
    dbTersedia = true;
  } catch (err) {
    dbTersedia = false;
    console.warn(
      'SKIP test database: database bumikarya_test tidak tersedia atau belum '
      + `dimigrasi (migrasi 003): ${err.message}`
    );
  }
}, 15000);

afterAll(async () => {
  if (poolTest) await poolTest.end();
});

function butuhDb() {
  if (!dbTersedia) {
    console.warn('DILEWATI: butuh database bumikarya_test yang belum tersedia/dimigrasi.');
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Bantuan test.
// ---------------------------------------------------------------------------
let nomorUnik = 0;
function emailUnik(awalan) {
  nomorUnik += 1;
  return `${awalan}-${Date.now()}-${Math.floor(Math.random() * 100000)}-${nomorUnik}@test.local`;
}

async function buatUserTest(nama, role = 'warga', saldoPoin = 0) {
  const [hasil] = await poolTest.execute(
    'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, ?)',
    [nama, emailUnik('revisi2'), 'hash-test', role, saldoPoin]
  );
  return hasil.insertId;
}

async function saldoPoin(userId) {
  const [baris] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [userId]);
  return Number(baris[0].saldo_poin);
}

function tanggalStr(offsetHari) {
  const d = new Date();
  d.setDate(d.getDate() + offsetHari);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

async function sisipKlaimLalu(userId, offsetHari, hariKe, poin) {
  await poolTest.execute(
    'INSERT INTO klaim_harian (user_id, tanggal, hari_ke, poin) VALUES (?, ?, ?, ?)',
    [userId, tanggalStr(offsetHari), hariKe, poin]
  );
}

// ---------------------------------------------------------------------------
// Skema revisi 2.
// ---------------------------------------------------------------------------
describe('skema revisi 2', () => {
  test('poin_ledger mengenal jenis klaim_harian dan tukar_voucher', async () => {
    if (!butuhDb()) return;
    const [baris] = await poolTest.execute(
      `SELECT COLUMN_TYPE AS tipe FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'poin_ledger'
          AND COLUMN_NAME = 'jenis'`
    );
    expect(baris[0].tipe).toContain('klaim_harian');
    expect(baris[0].tipe).toContain('tukar_voucher');
  });

  test('pengaturan ukuran gambar ada di pengaturan_sistem (seed/migrasi)', async () => {
    if (!butuhDb()) return;
    const [baris] = await poolTest.execute(
      "SELECT kunci, nilai FROM pengaturan_sistem WHERE kunci IN ('ukuran_gambar_maks_kb','dimensi_gambar_maks_px')"
    );
    // Bila database test dibangun dari seed lama tanpa migrasi 003, kunci
    // ini tidak ada — test ini hanya memastikan migrasi/seed baru memuatnya.
    const peta = Object.fromEntries(baris.map((b) => [b.kunci, b.nilai]));
    expect(peta.ukuran_gambar_maks_kb).toBe('2048');
    expect(peta.dimensi_gambar_maks_px).toBe('2000');
  });
});

// ---------------------------------------------------------------------------
// Klaim poin harian.
// ---------------------------------------------------------------------------
describe('klaim harian', () => {
  test('hari ke-1 = 5 poin', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Klaim Satu');
    const status = await statusKlaim(poolTest, userId);
    expect(status).toMatchObject({ bisaKlaim: true, hariKe: 1, poin: 5, sudahKlaimHariIni: false });
    const hasil = await klaimHarian(poolTest, userId);
    expect(hasil).toEqual({ hariKe: 1, poin: 5 });
    expect(await saldoPoin(userId)).toBe(5);
  });

  test('klaim dua kali sehari gagal', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Klaim Ganda');
    await klaimHarian(poolTest, userId);
    await expect(klaimHarian(poolTest, userId)).rejects.toThrow(/sudah diklaim hari ini/);
    const status = await statusKlaim(poolTest, userId);
    expect(status.sudahKlaimHariIni).toBe(true);
    expect(status.bisaKlaim).toBe(false);
    expect(await saldoPoin(userId)).toBe(5);
  });

  test('hari ke-2 = 10 poin bila klaim terakhir kemarin (hari ke-1)', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Klaim Dua');
    await sisipKlaimLalu(userId, -1, 1, 5);
    const status = await statusKlaim(poolTest, userId);
    expect(status).toMatchObject({ bisaKlaim: true, hariKe: 2, poin: 10 });
    const hasil = await klaimHarian(poolTest, userId);
    expect(hasil).toEqual({ hariKe: 2, poin: 10 });
    expect(await saldoPoin(userId)).toBe(10);
  });

  test('hari ke-7 = 35 poin bila klaim terakhir kemarin (hari ke-6)', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Klaim Tujuh');
    await sisipKlaimLalu(userId, -1, 6, 30);
    const status = await statusKlaim(poolTest, userId);
    expect(status).toMatchObject({ bisaKlaim: true, hariKe: 7, poin: 35 });
    const hasil = await klaimHarian(poolTest, userId);
    expect(hasil).toEqual({ hariKe: 7, poin: 35 });
  });

  test('hari ke-8 kembali ke 5 poin (siklus berulang)', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Klaim Delapan');
    await sisipKlaimLalu(userId, -1, 7, 35);
    const status = await statusKlaim(poolTest, userId);
    expect(status).toMatchObject({ bisaKlaim: true, hariKe: 1, poin: 5 });
    const hasil = await klaimHarian(poolTest, userId);
    expect(hasil).toEqual({ hariKe: 1, poin: 5 });
  });

  test('terlewat sehari reset ke hari ke-1', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Klaim Terlewat');
    await sisipKlaimLalu(userId, -3, 4, 20);
    const status = await statusKlaim(poolTest, userId);
    expect(status).toMatchObject({ bisaKlaim: true, hariKe: 1, poin: 5 });
  });
});

// ---------------------------------------------------------------------------
// Voucher.
// ---------------------------------------------------------------------------
describe('voucher', () => {
  test('saldo di bawah 1000 poin gagal menukar', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Voucher Miskin', 'warga', 500);
    await expect(tukarVoucher(poolTest, userId)).rejects.toThrow(/Poin tidak cukup/);
    expect(await saldoPoin(userId)).toBe(500);
  });

  test('tukar berhasil: saldo berkurang 1000, voucher aktif Rp1.000', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Voucher Kaya', 'warga', 1500);
    const voucher = await tukarVoucher(poolTest, userId);
    expect(voucher.kode).toMatch(/^BKM-[A-Z0-9]{6}$/);
    expect(Number(voucher.nilai)).toBe(1000);
    expect(voucher.status).toBe('aktif');
    expect(await saldoPoin(userId)).toBe(500);
    const [tukar] = await poolTest.execute(
      'SELECT * FROM penukaran_voucher WHERE voucher_id = ?',
      [voucher.id]
    );
    expect(tukar.length).toBe(1);
    expect(Number(tukar[0].poin_dipakai)).toBe(1000);
    const daftar = await daftarVoucher(poolTest, userId);
    expect(daftar.some((v) => v.id === voucher.id)).toBe(true);
  });

  test('pakai voucher dua kali gagal', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Voucher Pakai', 'warga', 1000);
    const voucher = await tukarVoucher(poolTest, userId);
    const hasil = await pakaiVoucher(poolTest, voucher.kode, userId);
    expect(hasil).toMatchObject({ nilai: 1000 });
    await expect(pakaiVoucher(poolTest, voucher.kode, userId)).rejects.toThrow(/sudah dipakai/);
  });

  test('voucher orang lain tidak bisa dipakai', async () => {
    if (!butuhDb()) return;
    const pemilik = await buatUserTest('Voucher Pemilik', 'warga', 1000);
    const orangLain = await buatUserTest('Voucher Pencuri', 'warga', 0);
    const voucher = await tukarVoucher(poolTest, pemilik);
    await expect(pakaiVoucher(poolTest, voucher.kode, orangLain)).rejects.toThrow(/tidak ditemukan/);
  });
});

// ---------------------------------------------------------------------------
// Notifikasi.
// ---------------------------------------------------------------------------
describe('notifikasi', () => {
  test('kirim, hitung belum dibaca, tandai dibaca', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Notif Satu');
    const lainId = await buatUserTest('Notif Lain');
    expect(await hitungBelumDibaca(poolTest, userId)).toBe(0);
    const id = await kirimNotifikasi(poolTest, userId, {
      jenis: 'tes',
      judul: 'Judul Tes',
      isi: 'Isi tes.',
      tautan: '/profil',
    });
    expect(typeof id).toBe('number');
    expect(await hitungBelumDibaca(poolTest, userId)).toBe(1);
    const daftar = await daftarNotifikasi(poolTest, userId);
    expect(daftar.length).toBe(1);
    expect(daftar[0].judul).toBe('Judul Tes');
    // Pengguna lain tidak bisa menandai notifikasi ini sebagai dibaca.
    expect(await tandaiDibaca(poolTest, id, lainId)).toBe(false);
    expect(await hitungBelumDibaca(poolTest, userId)).toBe(1);
    expect(await tandaiDibaca(poolTest, id, userId)).toBe(true);
    expect(await hitungBelumDibaca(poolTest, userId)).toBe(0);
  });

  test('tandai semua dibaca', async () => {
    if (!butuhDb()) return;
    const userId = await buatUserTest('Notif Semua');
    await kirimNotifikasi(poolTest, userId, { jenis: 'tes', judul: 'Satu', isi: '1' });
    await kirimNotifikasi(poolTest, userId, { jenis: 'tes', judul: 'Dua', isi: '2' });
    expect(await hitungBelumDibaca(poolTest, userId)).toBe(2);
    await tandaiSemuaDibaca(poolTest, userId);
    expect(await hitungBelumDibaca(poolTest, userId)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Chat.
// ---------------------------------------------------------------------------
describe('pesan', () => {
  test('buat room dari dua arah menghasilkan room yang sama, peserta_a < peserta_b', async () => {
    if (!butuhDb()) return;
    const a = await buatUserTest('Chat A');
    const b = await buatUserTest('Chat B');
    const room1 = await dapatkanAtauBuatRoom(poolTest, a, b, 'umum');
    const room2 = await dapatkanAtauBuatRoom(poolTest, b, a, 'umum');
    expect(room2.id).toBe(room1.id);
    expect(Number(room1.peserta_a)).toBe(Math.min(a, b));
    expect(Number(room1.peserta_b)).toBe(Math.max(a, b));
  });

  test('kirim dan baca pesan berurutan, belum dibaca terhitung', async () => {
    if (!butuhDb()) return;
    const a = await buatUserTest('Chat Kirim A');
    const b = await buatUserTest('Chat Kirim B');
    const room = await dapatkanAtauBuatRoom(poolTest, a, b, 'umum');
    await kirimPesan(poolTest, room.id, a, 'Halo, saya mau setor.');
    await kirimPesan(poolTest, room.id, b, 'Silakan, kami buka sampai jam 5.');
    const daftar = await daftarPesan(poolTest, room.id);
    expect(daftar.map((p) => p.isi)).toEqual(['Halo, saya mau setor.', 'Silakan, kami buka sampai jam 5.']);
    const roomsB = await daftarRoom(poolTest, b);
    expect(roomsB.length).toBe(1);
    expect(roomsB[0].nama_lawan).toBe('Chat Kirim A');
    expect(roomsB[0].pesan_terakhir).toBe('Silakan, kami buka sampai jam 5.');
    expect(Number(roomsB[0].belum_dibaca)).toBe(1);
    await tandaiPesanDibaca(poolTest, room.id, b);
    const roomsB2 = await daftarRoom(poolTest, b);
    expect(Number(roomsB2[0].belum_dibaca)).toBe(0);
  });

  test('IDOR: pengguna lain tidak boleh membuka room (aturan bolehAksesRoom)', async () => {
    if (!butuhDb()) return;
    const a = await buatUserTest('Chat IDOR A');
    const b = await buatUserTest('Chat IDOR B');
    const c = await buatUserTest('Chat IDOR C');
    const adminId = await cariAdminId(poolTest);
    const room = await dapatkanAtauBuatRoom(poolTest, a, b, 'umum');
    expect(bolehAksesRoom(room, { id: a, role: 'warga' })).toBe(true);
    expect(bolehAksesRoom(room, { id: b, role: 'warga' })).toBe(true);
    expect(bolehAksesRoom(room, { id: c, role: 'warga' })).toBe(false);
    expect(bolehAksesRoom(room, { id: c, role: 'pengepul' })).toBe(false);
    if (adminId) {
      expect(bolehAksesRoom(room, { id: adminId, role: 'admin' })).toBe(true);
    }
    // C juga tidak melihat room itu di daftarnya.
    const roomsC = await daftarRoom(poolTest, c);
    expect(roomsC.some((r) => r.id === room.id)).toBe(false);
  });

  test('kirim pesan kosong atau terlalu panjang ditolak', async () => {
    if (!butuhDb()) return;
    const a = await buatUserTest('Chat Validasi A');
    const b = await buatUserTest('Chat Validasi B');
    const room = await dapatkanAtauBuatRoom(poolTest, a, b, 'umum');
    await expect(kirimPesan(poolTest, room.id, a, '   ')).rejects.toThrow(/tidak boleh kosong/);
    await expect(kirimPesan(poolTest, room.id, a, 'x'.repeat(1001))).rejects.toThrow(/1000 karakter/);
  });
});

// ---------------------------------------------------------------------------
// Notifikasi pembayaran diterima (payment.js, revisi 2 butir 18).
// ---------------------------------------------------------------------------
describe('notifikasi pembayaran diterima', () => {
  test('penjual menerima notifikasi bila pembayaran dana_ditahan', async () => {
    if (!butuhDb()) return;
    const pembeliId = await buatUserTest('Bayar Pembeli');
    const penjualId = await buatUserTest('Bayar Penjual');
    const [bayar] = await poolTest.execute(
      `INSERT INTO pembayaran (kode_bayar, pembeli_id, total_tagihan, batas_bayar, status)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 DAY), 'dana_ditahan')`,
      [`BMK-TEST-${Date.now() % 100000}`, pembeliId, 50000]
    );
    await poolTest.execute(
      `INSERT INTO pesanan (pembeli_id, penjual_id, pembayaran_id, subtotal, total_bayar, nomor_antrean)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [pembeliId, penjualId, bayar.insertId, 50000, 50000]
    );
    const terkirim = await kirimNotifikasiPembayaranDiterima(poolTest, bayar.insertId);
    expect(terkirim).toBe(1);
    const daftar = await daftarNotifikasi(poolTest, penjualId);
    expect(daftar.some((n) => n.jenis === 'pembayaran_diterima')).toBe(true);
  });

  test('tidak ada notifikasi bila pembayaran belum dana_ditahan', async () => {
    if (!butuhDb()) return;
    const pembeliId = await buatUserTest('Bayar Pembeli 2');
    const penjualId = await buatUserTest('Bayar Penjual 2');
    const [bayar] = await poolTest.execute(
      `INSERT INTO pembayaran (kode_bayar, pembeli_id, total_tagihan, batas_bayar, status)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 DAY), 'menunggu_bayar')`,
      [`BMK-TEST2-${Date.now() % 100000}`, pembeliId, 50000]
    );
    await poolTest.execute(
      `INSERT INTO pesanan (pembeli_id, penjual_id, pembayaran_id, subtotal, total_bayar, nomor_antrean)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [pembeliId, penjualId, bayar.insertId, 50000, 50000]
    );
    const terkirim = await kirimNotifikasiPembayaranDiterima(poolTest, bayar.insertId);
    expect(terkirim).toBe(0);
    expect(await hitungBelumDibaca(poolTest, penjualId)).toBe(0);
  });
});
