// Test revisi 2 — sisi PENGGUNA (subagent C): toko, katalog, beranda,
// profil (view), klaim harian, voucher, sapaan, notifikasi checkout.
// Pola mengikuti tests/admin_escrow.test.js: test murni selalu jalan;
// test database DILEWATI dengan pesan jelas bila database
// `bumikarya_test` belum tersedia / belum dimigrasi (migrasi 002 + 003).
//
// Menjalankan: DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev npx jest tests/revisi2_toko_katalog.test.js
// Menyiapkan database test: buat bumikarya_test, impor database/schema.sql
// + database/migrations/002_admin_escrow.sql + migrasi 003 (revisi 2).
process.env.DB_NAME = process.env.DB_NAME_TEST || 'bumikarya_test';

const mysql = require('mysql2/promise');
const { sapaan, jamWIB } = require('../src/utils/sapaan');
const { hitungPotonganGabungan, pakaiPoinUntukPotongan } = require('../src/services/poin');
const { kategoriKeDropdown } = require('../src/services/pohon');
const TreeMod = require('../src/datastructures/Tree');
const Tree = TreeMod.Tree || TreeMod;

let poolTest = null;
let dbTersedia = false;
let adaTabelToko = false;
let adaKolomDisetujuiAt = false;
let adaTabelVoucher = false;
let adaTabelKlaim = false;
let adaTabelNotifikasi = false;
let layananKlaim = null;
let layananVoucher = null;
let layananNotifikasi = null;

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
    await poolTest.execute('SELECT 1 FROM users LIMIT 1');
    await poolTest.execute('SELECT 1 FROM produk LIMIT 1');
    await poolTest.execute('SELECT 1 FROM kategori LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pembayaran LIMIT 1');
    await poolTest.execute('SELECT 1 FROM produk_review LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pengaturan_sistem LIMIT 1');
    dbTersedia = true;
  } catch (err) {
    dbTersedia = false;
    console.warn(
      'SKIP test database: database bumikarya_test tidak tersedia atau belum '
      + `dimigrasi: ${err.message}`
    );
  }
  if (!dbTersedia) return;
  // Tabel/kolom revisi 2 (migrasi 003 + service A) — opsional per kelompok test.
  const adaTabel = async (nama) => {
    try {
      await poolTest.execute(`SELECT 1 FROM ${nama} LIMIT 1`);
      return true;
    } catch (err) { return false; }
  };
  adaTabelToko = await adaTabel('toko');
  adaTabelVoucher = await adaTabel('voucher');
  adaTabelKlaim = await adaTabel('klaim_harian');
  adaTabelNotifikasi = await adaTabel('notifikasi');
  try {
    const [kolom] = await poolTest.execute("SHOW COLUMNS FROM produk LIKE 'disetujui_at'");
    adaKolomDisetujuiAt = kolom.length > 0;
  } catch (err) { adaKolomDisetujuiAt = false; }
  try { layananKlaim = require('../src/services/klaim'); } catch (err) { layananKlaim = null; }
  try { layananVoucher = require('../src/services/voucher'); } catch (err) { layananVoucher = null; }
  try { layananNotifikasi = require('../src/services/notifikasi'); } catch (err) { layananNotifikasi = null; }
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
function butuhToko() {
  if (!butuhDb()) return false;
  if (!adaTabelToko) {
    console.warn('DILEWATI: tabel toko belum ada (migrasi 003 belum jalan).');
    return false;
  }
  return true;
}
function butuhVoucherKlaim() {
  if (!butuhDb()) return false;
  if (!layananVoucher || !layananKlaim || !adaTabelVoucher || !adaTabelKlaim) {
    console.warn('DILEWATI: service/tabel voucher/klaim belum ada (subagent A belum selesai).');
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

async function buatUserTest(email, role = 'warga', saldoPoin = 0) {
  const [hasil] = await poolTest.execute(
    'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, ?)',
    ['Pengguna Test', email, 'hash-test', role, saldoPoin]
  );
  return hasil.insertId;
}

async function buatKategoriTest(nama, parentId = null) {
  const [hasil] = await poolTest.execute(
    'INSERT INTO kategori (parent_id, nama, tipe) VALUES (?, ?, ?)',
    [parentId, nama, 'kerajinan']
  );
  return hasil.insertId;
}

async function buatProdukTest(penjualId, kategoriId, opsi = {}) {
  const kolomTambahan = adaKolomDisetujuiAt && opsi.disetujuiAt !== undefined
    ? ', disetujui_at'
    : '';
  const nilaiTambahan = adaKolomDisetujuiAt && opsi.disetujuiAt !== undefined
    ? ', ?'
    : '';
  const params = [
    penjualId, kategoriId,
    opsi.nama || 'Produk Test Revisi2',
    opsi.harga ?? 50000, opsi.stok ?? 10,
    opsi.status || 'disetujui',
  ];
  if (adaKolomDisetujuiAt && opsi.disetujuiAt !== undefined) params.push(opsi.disetujuiAt);
  const [hasil] = await poolTest.execute(
    `INSERT INTO produk (penjual_id, kategori_id, nama, harga, stok, status_review${kolomTambahan})
     VALUES (?, ?, ?, ?, ?, ?${nilaiTambahan})`,
    params
  );
  return hasil.insertId;
}

async function denganTransaksi(fn) {
  const conn = await poolTest.getConnection();
  try {
    await conn.beginTransaction();
    const hasil = await fn(conn);
    await conn.commit();
    return hasil;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function bersihkan(t) {
  const daftar = (arr) => arr.map(() => '?').join(',');
  const hapus = async (sql, params) => {
    try { await poolTest.execute(sql, params); } catch (err) { /* sudah terhapus */ }
  };
  if (t.pesanan.length) {
    await hapus(`DELETE FROM pencairan WHERE pesanan_id IN (${daftar(t.pesanan)})`, t.pesanan);
    await hapus(`DELETE FROM ledger_platform WHERE pesanan_id IN (${daftar(t.pesanan)})`, t.pesanan);
    await hapus(`DELETE FROM poin_ledger WHERE pesanan_id IN (${daftar(t.pesanan)})`, t.pesanan);
    await hapus(`DELETE FROM pesanan_item WHERE pesanan_id IN (${daftar(t.pesanan)})`, t.pesanan);
    await hapus(`DELETE FROM pesanan WHERE id IN (${daftar(t.pesanan)})`, t.pesanan);
  }
  if (t.pembayaran.length) {
    await hapus(`DELETE FROM ledger_platform WHERE pembayaran_id IN (${daftar(t.pembayaran)})`, t.pembayaran);
    await hapus(`DELETE FROM pembayaran WHERE id IN (${daftar(t.pembayaran)})`, t.pembayaran);
  }
  if (t.produk.length) {
    await hapus(`DELETE FROM produk_review WHERE produk_id IN (${daftar(t.produk)})`, t.produk);
    await hapus(`DELETE FROM keranjang_item WHERE produk_id IN (${daftar(t.produk)})`, t.produk);
    await hapus(`DELETE FROM produk WHERE id IN (${daftar(t.produk)})`, t.produk);
  }
  if (t.voucher.length && adaTabelVoucher) {
    await hapus(`DELETE FROM voucher WHERE id IN (${daftar(t.voucher)})`, t.voucher);
  }
  if (t.users.length) {
    await hapus(`DELETE FROM poin_ledger WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM aktivitas_log WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM keranjang_item WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM rekening_penjual WHERE user_id IN (${daftar(t.users)})`, t.users);
    if (adaTabelKlaim) await hapus(`DELETE FROM klaim_harian WHERE user_id IN (${daftar(t.users)})`, t.users);
    if (adaTabelNotifikasi) await hapus(`DELETE FROM notifikasi WHERE user_id IN (${daftar(t.users)})`, t.users);
    if (adaTabelToko) await hapus(`DELETE FROM toko WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM users WHERE id IN (${daftar(t.users)})`, t.users);
  }
  if (t.kategori.length) {
    await hapus(`DELETE FROM kategori WHERE id IN (${daftar(t.kategori)})`, t.kategori);
  }
}

function konteksBaru() {
  return { users: [], produk: [], kategori: [], pesanan: [], pembayaran: [], voucher: [] };
}

// ---------------------------------------------------------------------------
// Test murni (tanpa database): selalu jalan.
// ---------------------------------------------------------------------------
describe('sapaan sesuai jam (fungsi murni)', () => {
  // Helper membangun jam WIB (h:00 WIB = h-7 UTC), supaya test tidak
  // bergantung pada timezone mesin yang menjalankan test.
  const jam = (h, m = 0) => new Date(Date.UTC(2026, 11, 1, h - 7, m));
  test('05:00–11:00 pagi, 11:00–15:00 siang, 15:00–18:00 sore, selain itu malam', () => {
    expect(sapaan('Sari', jam(7))).toBe('Selamat pagi, Sari');
    expect(sapaan('Sari', jam(5))).toBe('Selamat pagi, Sari');
    expect(sapaan('Sari', jam(10, 59))).toBe('Selamat pagi, Sari');
    expect(sapaan('Sari', jam(11))).toBe('Selamat siang, Sari');
    expect(sapaan('Sari', jam(14, 59))).toBe('Selamat siang, Sari');
    expect(sapaan('Sari', jam(15))).toBe('Selamat sore, Sari');
    expect(sapaan('Sari', jam(17, 59))).toBe('Selamat sore, Sari');
    expect(sapaan('Sari', jam(18))).toBe('Selamat malam, Sari');
    expect(sapaan('Sari', jam(4, 59))).toBe('Selamat malam, Sari');
    expect(sapaan('Sari', jam(23))).toBe('Selamat malam, Sari');
    expect(sapaan('Sari', jam(0, 30))).toBe('Selamat malam, Sari');
  });
  test('nama kosong memakai nama pengganti', () => {
    expect(sapaan('', jam(8))).toBe('Selamat pagi, Warga BumiKarya');
  });
});

// Revisi 4, Pengguna 3: sapaan SELALU memakai WIB (Asia/Jakarta),
// apa pun timezone server. Server di UTC harus menyapa sama dengan
// server di WIB untuk saat yang sama.
describe('sapaan selalu memakai WIB (fungsi murni)', () => {
  test('jam UTC diubah ke WIB sebelum menentukan sapaan', () => {
    // 03:00 UTC = 10:00 WIB -> pagi; 04:00 UTC = 11:00 WIB -> siang.
    expect(sapaan('Sari', new Date(Date.UTC(2026, 11, 1, 3, 0)))).toBe('Selamat pagi, Sari');
    expect(sapaan('Sari', new Date(Date.UTC(2026, 11, 1, 4, 0)))).toBe('Selamat siang, Sari');
    // 08:00 UTC = 15:00 WIB -> sore; 11:00 UTC = 18:00 WIB -> malam.
    expect(sapaan('Sari', new Date(Date.UTC(2026, 11, 1, 8, 0)))).toBe('Selamat sore, Sari');
    expect(sapaan('Sari', new Date(Date.UTC(2026, 11, 1, 11, 0)))).toBe('Selamat malam, Sari');
    // 22:00 UTC hari sebelumnya = 05:00 WIB -> pagi.
    expect(sapaan('Sari', new Date(Date.UTC(2026, 10, 30, 22, 0)))).toBe('Selamat pagi, Sari');
  });
  test('jamWIB mengembalikan jam dalam WIB', () => {
    expect(jamWIB(new Date(Date.UTC(2026, 11, 1, 3, 30)))).toBeCloseTo(10.5);
    expect(jamWIB(new Date(Date.UTC(2026, 11, 1, 11, 0)))).toBeCloseTo(18);
    expect(jamWIB(new Date(Date.UTC(2026, 10, 30, 22, 0)))).toBeCloseTo(5);
  });
});

describe('potongan gabungan poin + voucher (fungsi murni)', () => {
  test('tanpa voucher sama dengan aturan poin lama (maks 50%)', () => {
    const a = hitungPotonganGabungan(100000, 1000, 1000, {}, 0);
    const b = pakaiPoinUntukPotongan(100000, 1000, 1000, {});
    expect(a.poinDipakai).toBe(b.poinDipakai);
    expect(a.potonganPoin).toBe(b.potongan);
    expect(a.totalPotongan).toBe(b.potongan);
    // Subtotal 100.000 -> maks potongan 50.000 -> 500 poin.
    expect(a.poinDipakai).toBe(500);
  });
  test('voucher Rp1.000 mengurangi ruang potongan poin (total tetap maks 50%)', () => {
    // Subtotal 100.000: maks 50.000; voucher 1.000 -> poin maks 490.
    const hasil = hitungPotonganGabungan(100000, 1000, 1000, {}, 1000);
    expect(hasil.potonganVoucher).toBe(1000);
    expect(hasil.poinDipakai).toBe(490);
    expect(hasil.totalPotongan).toBe(50000);
  });
  test('subtotal kecil: voucher dibatasi batas 50% (tidak melebihi subtotal/2)', () => {
    // Subtotal 1.500: maks potongan 750 -> voucher efektif 750, poin 0.
    const hasil = hitungPotonganGabungan(1500, 100, 100, {}, 1000);
    expect(hasil.potonganVoucher).toBe(750);
    expect(hasil.poinDipakai).toBe(0);
    expect(hasil.totalPotongan).toBe(750);
  });
  test('saldo poin membatasi poin, voucher tetap penuh', () => {
    const hasil = hitungPotonganGabungan(100000, 1000, 100, {}, 1000);
    expect(hasil.poinDipakai).toBe(100);
    expect(hasil.totalPotongan).toBe(11000);
  });
});

describe('kategoriKeDropdown mengembalikan nama (akar masalah kategori kosong)', () => {
  test('setiap entri punya id, nama, dan namaBerjenjang', () => {
    const tree = new Tree();
    tree._baris = [
      { id: 1, parent_id: null, nama: 'Kerajinan Plastik' },
      { id: 2, parent_id: 1, nama: 'Tas' },
      { id: 3, parent_id: 2, nama: 'Tas Botol PET' },
    ];
    const daftar = kategoriKeDropdown(tree);
    expect(daftar).toHaveLength(3);
    expect(daftar[0]).toEqual({ id: 1, nama: 'Kerajinan Plastik', namaBerjenjang: 'Kerajinan Plastik' });
    expect(daftar[2].nama).toBe('Tas Botol PET');
    expect(daftar[2].namaBerjenjang).toBe('- - Tas Botol PET');
  });
});

// ---------------------------------------------------------------------------
// Test database: katalog, beranda, urutan persetujuan, moderasi->katalog.
// ---------------------------------------------------------------------------
describe('katalog dan beranda (butuh database)', () => {
  test('kategori katalog tidak kosong: semua kategori tampil dengan hitungannya, termasuk 0', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const penjualId = await buatUserTest(emailUnik('penjual-kat'), 'warga', 0);
      t.users.push(penjualId);
      const katKosong = await buatKategoriTest('Kategori Kosong Uji Revisi2');
      const katIsi = await buatKategoriTest('Kategori Isi Uji Revisi2');
      t.kategori.push(katKosong, katIsi);
      const produkId = await buatProdukTest(penjualId, katIsi, { nama: 'Produk Kategori Isi Uji' });
      t.produk.push(produkId);

      // Hitungan langsung + gulung ke induk (seperti route /katalog).
      const [hitungan] = await poolTest.execute(
        'SELECT kategori_id, COUNT(*) AS jumlah FROM produk WHERE aktif = 1 AND status_review = ? GROUP BY kategori_id',
        ['disetujui']
      );
      const peta = {};
      for (const h of hitungan) peta[h.kategori_id] = Number(h.jumlah);
      expect(peta[katIsi]).toBe(1);
      expect(peta[katKosong] || 0).toBe(0);

      // Query katalog menampilkan produk yang disetujui.
      const [katalog] = await poolTest.execute(
        'SELECT id FROM produk WHERE aktif = 1 AND status_review = ? AND kategori_id = ?',
        ['disetujui', katIsi]
      );
      expect(katalog.map((b) => Number(b.id))).toContain(produkId);
    } finally {
      await bersihkan(t);
    }
  });

  test('produk disetujui masuk katalog dan beranda; urutan persetujuan terbaru di atas', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const penjualId = await buatUserTest(emailUnik('penjual-urut'), 'warga', 0);
      const kategoriId = await buatKategoriTest('Kategori Urut Uji Revisi2');
      t.users.push(penjualId);
      t.kategori.push(kategoriId);
      // Produk lama disetujui lebih dulu, produk baru disetujui belakangan.
      const lamaId = await buatProdukTest(penjualId, kategoriId, {
        nama: 'Produk Lama Disetujui Uji',
        status: 'disetujui',
        disetujuiAt: adaKolomDisetujuiAt ? new Date('2026-11-01 10:00:00') : undefined,
      });
      const baruId = await buatProdukTest(penjualId, kategoriId, {
        nama: 'Produk Baru Disetujui Uji',
        status: 'disetujui',
        disetujuiAt: adaKolomDisetujuiAt ? new Date('2026-12-01 10:00:00') : undefined,
      });
      t.produk.push(lamaId, baruId);

      const urutan = adaKolomDisetujuiAt
        ? 'ORDER BY COALESCE(p.disetujui_at, p.created_at) DESC, p.created_at DESC'
        : 'ORDER BY p.created_at DESC';
      const [katalog] = await poolTest.execute(
        `SELECT p.id, p.nama FROM produk p WHERE p.aktif = 1 AND p.status_review = 'disetujui'
          AND p.kategori_id = ? ${urutan}`,
        [kategoriId]
      );
      const nama = katalog.map((b) => b.nama);
      expect(nama).toContain('Produk Baru Disetujui Uji');
      expect(nama.indexOf('Produk Baru Disetujui Uji')).toBeLessThan(nama.indexOf('Produk Lama Disetujui Uji'));

      // Beranda: 8 produk terbaru, produk baru di atas produk lama.
      const [beranda] = await poolTest.execute(
        `SELECT p.id, p.nama FROM produk p WHERE p.aktif = 1 AND p.status_review = 'disetujui'
          AND p.kategori_id = ? ${urutan} LIMIT 8`,
        [kategoriId]
      );
      expect(beranda.map((b) => b.nama)[0]).toBe('Produk Baru Disetujui Uji');
    } finally {
      await bersihkan(t);
    }
  });

  test('filter kategori katalog mencakup turunan (induk menampilkan produk anak)', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const penjualId = await buatUserTest(emailUnik('penjual-turun'), 'warga', 0);
      t.users.push(penjualId);
      const indukId = await buatKategoriTest('Induk Turun Uji Revisi2');
      const anakId = await buatKategoriTest('Anak Turun Uji Revisi2', indukId);
      t.kategori.push(indukId, anakId);
      const produkId = await buatProdukTest(penjualId, anakId, { nama: 'Produk Anak Turun Uji' });
      t.produk.push(produkId);
      // Filter induk (id induk + turunannya) harus menampilkan produk anak.
      const [hasil] = await poolTest.execute(
        'SELECT id FROM produk WHERE aktif = 1 AND status_review = ? AND kategori_id IN (?, ?)',
        ['disetujui', indukId, anakId]
      );
      expect(hasil.map((b) => Number(b.id))).toContain(produkId);
    } finally {
      await bersihkan(t);
    }
  });

  test('persetujuan admin mengisi disetujui_at (bila kolom migrasi 003 ada)', async () => {
    if (!butuhDb()) return;
    if (!adaKolomDisetujuiAt) {
      console.warn('DILEWATI: kolom produk.disetujui_at belum ada (migrasi 003 belum jalan).');
      return;
    }
    const t = konteksBaru();
    try {
      const { putuskanReview } = require('../src/services/moderasi');
      const adminId = await buatUserTest(emailUnik('admin-setuju'), 'admin', 0);
      const penjualId = await buatUserTest(emailUnik('penjual-setuju'), 'warga', 0);
      const kategoriId = await buatKategoriTest('Kategori Setuju Uji Revisi2');
      t.users.push(adminId, penjualId);
      t.kategori.push(kategoriId);
      const produkId = await buatProdukTest(penjualId, kategoriId, { status: 'menunggu_review' });
      t.produk.push(produkId);
      const hasil = await denganTransaksi((conn) => putuskanReview(conn, produkId, adminId, 'disetujui', ''));
      expect(hasil.berhasil).toBe(true);
      const [produk] = await poolTest.execute(
        'SELECT status_review, disetujui_at FROM produk WHERE id = ?',
        [produkId]
      );
      expect(produk[0].status_review).toBe('disetujui');
      expect(produk[0].disetujui_at).not.toBeNull();
    } finally {
      await bersihkan(t);
    }
  });
});

// ---------------------------------------------------------------------------
// Test database: toko (gate Buka Toko Saya) — butuh tabel toko (migrasi 003).
// Gate diuji lewat HTTP di bawah; di sini diuji lewat aturan status toko.
// ---------------------------------------------------------------------------
describe('toko: status dan gate tambah produk (butuh database + tabel toko)', () => {
  test('toko menunggu/ditolak tidak boleh tambah produk; disetujui boleh', async () => {
    if (!butuhToko()) return;
    const t = konteksBaru();
    try {
      const userId = await buatUserTest(emailUnik('toko-gate'), 'warga', 0);
      t.users.push(userId);
      const bolehTambah = async () => {
        const [baris] = await poolTest.execute(
          'SELECT status FROM toko WHERE user_id = ? ORDER BY id DESC LIMIT 1',
          [userId]
        );
        if (baris.length === 0) return false;
        return baris[0].status === 'disetujui';
      };
      expect(await bolehTambah()).toBe(false); // belum punya toko
      const [toko] = await poolTest.execute(
        "INSERT INTO toko (user_id, nama_toko, alamat, no_hp, status) VALUES (?, ?, ?, ?, 'menunggu')",
        [userId, 'Toko Uji Gate', 'Jl. Uji No. 1', '081200000001']
      );
      const tokoId = toko.insertId;
      expect(await bolehTambah()).toBe(false); // menunggu
      await poolTest.execute("UPDATE toko SET status = 'ditolak', alasan_penolakan = ? WHERE id = ?", ['Alamat tidak jelas.', tokoId]);
      expect(await bolehTambah()).toBe(false); // ditolak
      const [cek] = await poolTest.execute('SELECT alasan_penolakan FROM toko WHERE id = ?', [tokoId]);
      expect(cek[0].alasan_penolakan).toBe('Alamat tidak jelas.');
      await poolTest.execute("UPDATE toko SET status = 'disetujui', alasan_penolakan = NULL WHERE id = ?", [tokoId]);
      expect(await bolehTambah()).toBe(true); // disetujui
    } finally {
      await bersihkan(t);
    }
  });
});

// ---------------------------------------------------------------------------
// Test database: klaim harian + voucher (service subagent A).
// ---------------------------------------------------------------------------
describe('klaim harian dan voucher (butuh database + service A)', () => {
  test('klaim harian: hari ke-1 = 5 poin; klaim kedua di hari yang sama gagal', async () => {
    if (!butuhVoucherKlaim()) return;
    const t = konteksBaru();
    try {
      const userId = await buatUserTest(emailUnik('klaim'), 'warga', 0);
      t.users.push(userId);
      const status = await layananKlaim.statusKlaim(poolTest, userId);
      expect(status.bisaKlaim).toBe(true);
      expect(status.sudahKlaimHariIni).toBe(false);
      expect(status.hariKe).toBe(1);
      expect(status.poin).toBe(5);
      const hasil = await layananKlaim.klaimHarian(poolTest, userId);
      expect(hasil.hariKe).toBe(1);
      expect(hasil.poin).toBe(5);
      const [saldo] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [userId]);
      expect(Number(saldo[0].saldo_poin)).toBe(5);
      await expect(layananKlaim.klaimHarian(poolTest, userId)).rejects.toThrow(/sudah/i);
      const status2 = await layananKlaim.statusKlaim(poolTest, userId);
      expect(status2.sudahKlaimHariIni).toBe(true);
    } finally {
      await bersihkan(t);
    }
  });

  test('tukar voucher: 1000 poin -> 1 voucher Rp1000; saldo tidak cukup gagal; pakai dua kali gagal', async () => {
    if (!butuhVoucherKlaim()) return;
    const t = konteksBaru();
    try {
      const miskinId = await buatUserTest(emailUnik('voucher-miskin'), 'warga', 999);
      t.users.push(miskinId);
      await expect(layananVoucher.tukarVoucher(poolTest, miskinId)).rejects.toThrow(/tidak cukup|saldo/i);

      const kayaId = await buatUserTest(emailUnik('voucher-kaya'), 'warga', 2500);
      t.users.push(kayaId);
      const voucher = await layananVoucher.tukarVoucher(poolTest, kayaId);
      expect(voucher.nilai).toBe(1000);
      expect(typeof voucher.kode).toBe('string');
      expect(voucher.kode.length).toBeGreaterThan(0);
      const [saldo] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [kayaId]);
      expect(Number(saldo[0].saldo_poin)).toBe(1500);
      const [barisVoucher] = await poolTest.execute('SELECT id FROM voucher WHERE kode = ?', [voucher.kode]);
      expect(barisVoucher.length).toBe(1);
      t.voucher.push(Number(barisVoucher[0].id));

      // Pakai sekali berhasil, pakai kedua kali gagal.
      const pakai1 = await layananVoucher.pakaiVoucher(poolTest, voucher.kode, kayaId);
      expect(Number(pakai1.nilai)).toBe(1000);
      await expect(layananVoucher.pakaiVoucher(poolTest, voucher.kode, kayaId))
        .rejects.toThrow(/terpakai|tidak valid|tidak berlaku|sudah dipakai|sudah digunakan/i);
      // Pengguna lain tidak bisa memakai voucher ini.
      const lainId = await buatUserTest(emailUnik('voucher-lain'), 'warga', 0);
      t.users.push(lainId);
      const voucher2 = await layananVoucher.tukarVoucher(poolTest, kayaId);
      const [baris2] = await poolTest.execute('SELECT id FROM voucher WHERE kode = ?', [voucher2.kode]);
      t.voucher.push(Number(baris2[0].id));
      await expect(layananVoucher.pakaiVoucher(poolTest, voucher2.kode, lainId))
        .rejects.toThrow(/tidak ditemukan|sudah dipakai|milik|tidak valid|bukan/i);
    } finally {
      await bersihkan(t);
    }
  });
});

// ---------------------------------------------------------------------------
// Test HTTP end-to-end (butuh database + server): gate toko, halaman, dan
// checkout memakai voucher + notifikasi. Dijalankan lewat app Express di
// port acak dengan cookie sesi sungguhan (login + CSRF).
// ---------------------------------------------------------------------------
describe('HTTP: gate toko, halaman revisi 2, checkout voucher (butuh database)', () => {
  let app = null;
  let server = null;
  let baseUrl = '';

  async function ambilCsrfDanCookie(path) {
    const res = await fetch(`${baseUrl}${path}`);
    const html = await res.text();
    const cookie = (res.headers.get('set-cookie') || '').split(';')[0];
    const cocok = html.match(/name="_csrf" value="([^"]+)"/);
    return { csrf: cocok ? cocok[1] : '', cookie };
  }

  async function loginSebagai(email, password) {
    const { csrf, cookie } = await ambilCsrfDanCookie('/login');
    const res = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookie,
      },
      body: new URLSearchParams({ email, password, _csrf: csrf }).toString(),
      redirect: 'manual',
    });
    const cookieBaru = res.headers.get('set-cookie');
    const sesi = cookieBaru ? cookieBaru.split(';')[0] : cookie;
    expect([302, 303]).toContain(res.status);
    return sesi;
  }

  async function getDenganSesi(path, sesi) {
    const headers = sesi ? { Cookie: sesi } : {};
    const res = await fetch(`${baseUrl}${path}`, {
      headers,
      redirect: 'manual',
    });
    return { status: res.status, lokasi: res.headers.get('location'), html: await res.text() };
  }

  async function postDenganSesi(path, sesi, fields) {
    // Token CSRF terikat sesi: ambil dari form keluar di header halaman
    // dasbor (dirender dengan sesi yang sama).
    const halaman = await fetch(`${baseUrl}/dasbor`, { headers: { Cookie: sesi } });
    const htmlHalaman = await halaman.text();
    const cocok = htmlHalaman.match(/name="_csrf" value="([^"]+)"/);
    const token = cocok ? cocok[1] : '';
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: sesi,
      },
      body: new URLSearchParams({ ...fields, _csrf: token }).toString(),
      redirect: 'manual',
    });
    return { status: res.status, lokasi: res.headers.get('location'), html: await res.text() };
  }

  beforeAll(async () => {
    if (!butuhDb()) return;
    // eslint-disable-next-line global-require
    app = require('../src/app');
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  }, 30000);

  afterAll(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  test('GET /katalog 200: kategori tampil hanya nama (tanpa hitungan); GET / 200: Produk Terbaru tampil', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const penjualId = await buatUserTest(emailUnik('penjual-http'), 'warga', 0);
      t.users.push(penjualId);
      const kategoriId = await buatKategoriTest('Kategori HTTP Uji Revisi2');
      t.kategori.push(kategoriId);
      const produkId = await buatProdukTest(penjualId, kategoriId, { nama: 'Produk HTTP Uji Revisi2' });
      t.produk.push(produkId);

      const katalog = await getDenganSesi('/katalog', '');
      expect(katalog.status).toBe(200);
      expect(katalog.html).toContain('Kategori HTTP Uji Revisi2');
      // (Revisi 4, Pengguna 8) Kategori hanya menampilkan nama, tanpa
      // jumlah produk — "(1)" tidak boleh muncul di pilihan kategori.
      expect(katalog.html).not.toContain('Kategori HTTP Uji Revisi2 (1)');
      const opsiKategori = (katalog.html.match(/<select[^>]*name="kategori"[^>]*>([\s\S]*?)<\/select>/) || [])[1] || '';
      expect(opsiKategori).toMatch(/>Kategori HTTP Uji Revisi2</);
      expect(opsiKategori).not.toMatch(/\(\d+\)/);
      expect(katalog.html).toContain('Produk HTTP Uji Revisi2');
      // Label kategori di bawah judul kartu sudah dihapus.
      expect(katalog.html).not.toMatch(/<p class="text-xs text-gray-500 mt-0\.5">Kategori HTTP Uji Revisi2<\/p>/);

      const beranda = await getDenganSesi('/', '');
      expect(beranda.status).toBe(200);
      expect(beranda.html).toContain('Produk Terbaru');
      expect(beranda.html).toContain('Produk HTTP Uji Revisi2');
    } finally {
      await bersihkan(t);
    }
  });

  test('gate toko via HTTP: tanpa toko tidak bisa tambah produk; setelah disetujui bisa', async () => {
    if (!butuhToko()) return;
    const t = konteksBaru();
    try {
      const bcrypt = require('bcryptjs');
      const hash = await bcrypt.hash('password123', 10);
      const email = emailUnik('toko-http');
      const [hasil] = await poolTest.execute(
        'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, ?)',
        ['Penjual HTTP', email, hash, 'warga', 0]
      );
      const userId = hasil.insertId;
      t.users.push(userId);
      const sesi = await loginSebagai(email, 'password123');

      // Belum punya toko -> GET /toko/buka 200, GET /toko/baru dialihkan.
      const buka = await getDenganSesi('/toko/buka', sesi);
      expect(buka.status).toBe(200);
      expect(buka.html).toContain('Buka Toko Saya');
      const baruTanpaToko = await getDenganSesi('/toko/baru', sesi);
      expect(baruTanpaToko.status).toBe(302);
      expect(baruTanpaToko.lokasi).toBe('/toko/buka');
      const postTanpaToko = await postDenganSesi('/toko/baru', sesi, { nama: 'X', kategori_id: '1', harga: '5000', stok: '1' });
      expect(postTanpaToko.status).toBe(302);
      expect(postTanpaToko.lokasi).toBe('/toko/buka');

      // Daftar toko -> status menunggu; tetap tidak bisa tambah produk.
      const daftar = await postDenganSesi('/toko/buka', sesi, {
        nama_toko: 'Toko HTTP Uji', alamat: 'Jl. Uji No. 1', no_hp: '081200000002',
        nama_bank: 'BCA', no_rekening: '1234567890', atas_nama: 'Penjual HTTP',
      });
      expect(daftar.status).toBe(302);
      expect(daftar.lokasi).toBe('/toko');
      const [toko] = await poolTest.execute('SELECT * FROM toko WHERE user_id = ?', [userId]);
      expect(toko.length).toBe(1);
      expect(toko[0].status).toBe('menunggu');
      const [rek] = await poolTest.execute('SELECT * FROM rekening_penjual WHERE user_id = ?', [userId]);
      expect(rek.length).toBe(1);
      expect(rek[0].nama_bank).toBe('BCA');
      const tokoSaya = await getDenganSesi('/toko', sesi);
      expect(tokoSaya.status).toBe(200);
      expect(tokoSaya.html).toContain('Menunggu persetujuan admin');
      const baruMenunggu = await getDenganSesi('/toko/baru', sesi);
      expect(baruMenunggu.status).toBe(302);
      expect(baruMenunggu.lokasi).toBe('/toko');

      // Admin menyetujui -> bisa buka form tambah produk.
      await poolTest.execute("UPDATE toko SET status = 'disetujui' WHERE user_id = ?", [userId]);
      const baruDisetujui = await getDenganSesi('/toko/baru', sesi);
      expect(baruDisetujui.status).toBe(200);
      expect(baruDisetujui.html).toContain('Tambah Produk');
      const tokoDisetujui = await getDenganSesi('/toko', sesi);
      expect(tokoDisetujui.html).toContain('Status toko: Disetujui');
    } finally {
      await bersihkan(t);
    }
  });

  test('GET /poin 200 menampilkan kartu Klaim Harian + voucher; GET /dasbor menyapa sesuai jam', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const bcrypt = require('bcryptjs');
      const hash = await bcrypt.hash('password123', 10);
      const email = emailUnik('poin-http');
      const [hasil] = await poolTest.execute(
        'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, ?)',
        ['Pembeli HTTP', email, hash, 'warga', 1500]
      );
      const userId = hasil.insertId;
      t.users.push(userId);
      const sesi = await loginSebagai(email, 'password123');

      const poin = await getDenganSesi('/poin', sesi);
      expect(poin.status).toBe(200);
      expect(poin.html).toContain('Klaim Harian');
      expect(poin.html).toContain('Tukar 1000 Poin');
      expect(poin.html).toContain('Voucher Saya');

      const dasbor = await getDenganSesi('/dasbor', sesi);
      expect(dasbor.status).toBe(200);
      expect(dasbor.html).toMatch(/Selamat (pagi|siang|sore|malam), Pembeli HTTP/);
    } finally {
      await bersihkan(t);
    }
  });

  test('checkout memakai voucher: potongan Rp1.000, voucher tidak bisa dipakai dua kali, notifikasi terkirim', async () => {
    if (!butuhVoucherKlaim()) return;
    if (!adaTabelNotifikasi || !layananNotifikasi) {
      console.warn('DILEWATI: tabel/service notifikasi belum ada (subagent A belum selesai).');
      return;
    }
    const t = konteksBaru();
    try {
      const bcrypt = require('bcryptjs');
      const hash = await bcrypt.hash('password123', 10);
      // Penjual + toko disetujui + produk disetujui.
      const emailPenjual = emailUnik('jual-voucher');
      const [p1] = await poolTest.execute(
        'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, ?)',
        ['Penjual Voucher', emailPenjual, hash, 'warga', 0]
      );
      const penjualId = p1.insertId;
      t.users.push(penjualId);
      await poolTest.execute(
        "INSERT INTO toko (user_id, nama_toko, alamat, no_hp, status) VALUES (?, ?, ?, ?, 'disetujui')",
        [penjualId, 'Toko Voucher', 'Jl. Voucher No. 1', '081200000003']
      );
      const kategoriId = await buatKategoriTest('Kategori Voucher Uji Revisi2');
      t.kategori.push(kategoriId);
      const produkId = await buatProdukTest(penjualId, kategoriId, { nama: 'Produk Voucher Uji', harga: 50000, stok: 5 });
      t.produk.push(produkId);
      // Admin (penerima notifikasi).
      const emailAdmin = emailUnik('admin-voucher');
      const [pAdmin] = await poolTest.execute(
        'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, ?)',
        ['Admin Voucher', emailAdmin, hash, 'admin', 0]
      );
      const adminId = pAdmin.insertId;
      t.users.push(adminId);
      // Pembeli: saldo 2500 poin -> tukar 1 voucher (sisa 1500).
      const emailPembeli = emailUnik('beli-voucher');
      const [p2] = await poolTest.execute(
        'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, ?)',
        ['Pembeli Voucher', emailPembeli, hash, 'warga', 2500]
      );
      const pembeliId = p2.insertId;
      t.users.push(pembeliId);
      const voucher = await layananVoucher.tukarVoucher(poolTest, pembeliId);
      const [barisVoucher] = await poolTest.execute('SELECT id FROM voucher WHERE kode = ?', [voucher.kode]);
      t.voucher.push(Number(barisVoucher[0].id));

      const sesi = await loginSebagai(emailPembeli, 'password123');
      // Masukkan produk ke keranjang.
      const tambah = await postDenganSesi('/keranjang/tambah', sesi, { produk_id: String(produkId), jumlah: '1' });
      expect([302, 303]).toContain(tambah.status);
      // Checkout dengan voucher + tanpa poin: total tagihan 50.000 - 1.000.
      const checkout = await postDenganSesi('/checkout', sesi, {
        poinDipakai: '0', kode_voucher: voucher.kode, alamat_kirim: 'Jl. Beli No. 9',
      });
      expect([302, 303]).toContain(checkout.status);
      expect(checkout.lokasi).toMatch(/^\/pembayaran\/BMK-/);
      const kodeBayar = checkout.lokasi.split('/pembayaran/')[1];
      const [bayar] = await poolTest.execute('SELECT * FROM pembayaran WHERE kode_bayar = ?', [kodeBayar]);
      expect(bayar.length).toBe(1);
      expect(Number(bayar[0].total_tagihan)).toBe(49000);
      t.pembayaran.push(Number(bayar[0].id));
      const [pesanan] = await poolTest.execute('SELECT id FROM pesanan WHERE pembayaran_id = ?', [bayar[0].id]);
      expect(pesanan.length).toBe(1);
      t.pesanan.push(Number(pesanan[0].id));
      // Voucher tercatat ke pembayaran dan tidak bisa dipakai dua kali.
      const [vAfter] = await poolTest.execute('SELECT pembayaran_id FROM voucher WHERE kode = ?', [voucher.kode]);
      expect(Number(vAfter[0].pembayaran_id)).toBe(Number(bayar[0].id));
      await expect(layananVoucher.pakaiVoucher(poolTest, voucher.kode, pembeliId))
        .rejects.toThrow(/terpakai|tidak valid|tidak berlaku|sudah dipakai|sudah digunakan/i);
      // Notifikasi: penjual + admin pertama di database masing-masing menerima satu.
      // (Route memakai SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1,
      // jadi admin yang dicek adalah admin pertama — di DB seed itu admin demo.)
      const [notifPenjual] = await poolTest.execute(
        'SELECT * FROM notifikasi WHERE user_id = ? ORDER BY id DESC LIMIT 1', [penjualId]
      );
      expect(notifPenjual.length).toBe(1);
      expect(notifPenjual[0].judul).toMatch(/Pesanan baru/);
      expect(notifPenjual[0].isi).toContain('Produk Voucher Uji');
      const [adminPertama] = await poolTest.execute(
        "SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1"
      );
      expect(adminPertama.length).toBe(1);
      const [notifAdmin] = await poolTest.execute(
        'SELECT * FROM notifikasi WHERE user_id = ? ORDER BY id DESC LIMIT 1', [Number(adminPertama[0].id)]
      );
      expect(notifAdmin.length).toBe(1);
      expect(notifAdmin[0].isi).toContain(kodeBayar);
    } finally {
      await bersihkan(t);
    }
  });
});
