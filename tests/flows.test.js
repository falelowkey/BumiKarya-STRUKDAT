// Test alur utama BumiKarya (Jest).
// Menguji fungsi service langsung (poin.js, keranjang.js), bukan HTTP.
//
// Bila database `bumikarya_test` belum tersedia (MySQL belum jalan atau
// schema belum diimpor), test yang butuh database DILEWATI dengan pesan jelas
// dan TIDAK dianggap gagal. Test fungsi murni (tanpa database) selalu jalan.
//
// Menjalankan: npm test
// Menyiapkan database test: mysql -u root -p -e "CREATE DATABASE bumikarya_test;"
//   lalu impor database/schema.sql ke bumikarya_test.
const mysql = require('mysql2/promise');
const {
  bacaPengaturan,
  tambahPoin,
  pakaiPoinUntukPotongan,
  hitungPoinBeli,
} = require('../src/services/poin');
const {
  tambahKeKeranjang,
  hapusDariKeranjang,
  undoTerakhir,
  muatKeranjang,
  listKeArray,
} = require('../src/services/keranjang');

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
      connectionLimit: 2,
    });
    // Pengecekan koneksi + keberadaan tabel inti.
    await poolTest.execute('SELECT 1 FROM users LIMIT 1');
    await poolTest.execute('SELECT 1 FROM produk LIMIT 1');
    await poolTest.execute('SELECT 1 FROM poin_ledger LIMIT 1');
    await poolTest.execute('SELECT 1 FROM keranjang_item LIMIT 1');
    await poolTest.execute('SELECT 1 FROM aktivitas_log LIMIT 1');
    dbTersedia = true;
  } catch (err) {
    dbTersedia = false;
    console.warn(
      'SKIP test database: database bumikarya_test tidak tersedia '
      + `(MySQL belum jalan atau schema belum diimpor): ${err.message}`
    );
  }
}, 15000);

afterAll(async () => {
  if (poolTest) await poolTest.end();
});

// Bantuan: lewati test bila database tidak tersedia (dengan pesan jelas).
function butuhDb() {
  if (!dbTersedia) {
    console.warn('DILEWATI: butuh database bumikarya_test yang belum tersedia.');
    return false;
  }
  return true;
}

// Bantuan: buat pengguna test, kembalikan id-nya.
async function buatUserTest(email) {
  const [hasil] = await poolTest.execute(
    "INSERT INTO users (nama, email, password_hash, role) VALUES ('Pengguna Test', ?, 'hash-test', 'warga')",
    [email]
  );
  return hasil.insertId;
}

async function hapusUserTest(id) {
  await poolTest.execute('DELETE FROM poin_ledger WHERE user_id = ?', [id]);
  await poolTest.execute('DELETE FROM keranjang_item WHERE user_id = ?', [id]);
  await poolTest.execute('DELETE FROM aktivitas_log WHERE user_id = ?', [id]);
  await poolTest.execute('DELETE FROM users WHERE id = ?', [id]);
}

// ---------------------------------------------------------------------------
// Test murni (tanpa database): selalu jalan.
// ---------------------------------------------------------------------------
describe('aturan poin (fungsi murni)', () => {
  test('potongan poin maksimal 50% dari subtotal', () => {
    const hasil = pakaiPoinUntukPotongan(100000, 1000, 1000, {});
    // 50% dari 100.000 = 50.000 -> maksimal 500 poin (1 poin = Rp100).
    expect(hasil.poinDipakai).toBe(500);
    expect(hasil.potongan).toBe(50000);
  });

  test('potongan tidak melebihi saldo poin', () => {
    const hasil = pakaiPoinUntukPotongan(100000, 1000, 100, {});
    expect(hasil.poinDipakai).toBe(100);
    expect(hasil.potongan).toBe(10000);
  });

  test('hitung poin beli: 1 poin per Rp10.000', () => {
    expect(hitungPoinBeli(25000, {})).toBe(2);
    expect(hitungPoinBeli(9999, {})).toBe(0);
    expect(hitungPoinBeli(100000, {})).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// Test alur utama (butuh database bumikarya_test).
// ---------------------------------------------------------------------------
describe('alur utama (butuh database bumikarya_test)', () => {
  test('(1) checkout dengan poin: potongan maks 50%, saldo berkurang, ledger tercatat', async () => {
    if (!butuhDb()) return;
    const email = `checkout-${Date.now()}@test.local`;
    const userId = await buatUserTest(email);
    const conn = await poolTest.getConnection();
    try {
      await conn.beginTransaction();
      // Beri 1.000 poin, lalu pakai untuk potongan belanja Rp100.000.
      await tambahPoin(conn, userId, 'koreksi_admin', 1000, {}, 'Saldo awal test');
      const pengaturan = await bacaPengaturan(conn);
      const { poinDipakai, potongan } = pakaiPoinUntukPotongan(100000, 1000, 1000, pengaturan);
      expect(poinDipakai).toBe(500);
      expect(potongan).toBe(50000);
      await tambahPoin(conn, userId, 'tukar_potongan', -poinDipakai, {}, 'Potongan checkout test');
      const [saldo] = await conn.execute('SELECT saldo_poin FROM users WHERE id = ?', [userId]);
      expect(Number(saldo[0].saldo_poin)).toBe(500);
      const [ledger] = await conn.execute(
        'SELECT jenis, jumlah, saldo_setelah FROM poin_ledger WHERE user_id = ? ORDER BY id',
        [userId]
      );
      expect(ledger).toHaveLength(2);
      expect(Number(ledger[1].jumlah)).toBe(-500);
      expect(Number(ledger[1].saldo_setelah)).toBe(500);
      await conn.commit();
    } finally {
      conn.release();
      await hapusUserTest(userId);
    }
  });

  test('(2) penyelesaian setoran menambah poin (10 poin/kg)', async () => {
    if (!butuhDb()) return;
    const email = `setoran-${Date.now()}@test.local`;
    const userId = await buatUserTest(email);
    const conn = await poolTest.getConnection();
    try {
      await conn.beginTransaction();
      const pengaturan = await bacaPengaturan(conn);
      const beratKg = 5;
      const poin = Math.round(beratKg * pengaturan.poin_per_kg);
      expect(poin).toBe(50);
      await tambahPoin(conn, userId, 'setor_bekas', poin, {}, 'Poin setor 5 kg (test)');
      const [saldo] = await conn.execute('SELECT saldo_poin FROM users WHERE id = ?', [userId]);
      expect(Number(saldo[0].saldo_poin)).toBe(50);
      await conn.commit();
    } finally {
      conn.release();
      await hapusUserTest(userId);
    }
  });

  test('(3) poin tidak bisa negatif (pakai poin melebihi saldo -> throw)', async () => {
    if (!butuhDb()) return;
    const email = `negatif-${Date.now()}@test.local`;
    const userId = await buatUserTest(email);
    const conn = await poolTest.getConnection();
    try {
      await conn.beginTransaction();
      await tambahPoin(conn, userId, 'koreksi_admin', 100, {}, 'Saldo awal test');
      await expect(
        tambahPoin(conn, userId, 'tukar_potongan', -101, {}, 'Pakai poin berlebih')
      ).rejects.toThrow(/tidak boleh negatif|tidak mencukupi/);
      await conn.rollback();
      const [saldo] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [userId]);
      expect(Number(saldo[0].saldo_poin)).toBe(0); // rollback: saldo kembali 0
    } finally {
      conn.release();
      await hapusUserTest(userId);
    }
  });

  test('(4) undo keranjang: tambah lalu batalkan -> item hilang kembali', async () => {
    if (!butuhDb()) return;
    const email = `undo-${Date.now()}@test.local`;
    const userId = await buatUserTest(email);
    let produkId = null;
    let kategoriId = null;
    try {
      // Siapkan kategori + produk test.
      const [kat] = await poolTest.execute(
        "INSERT INTO kategori (nama, tipe) VALUES ('Kategori Test Undo', 'kerajinan')"
      );
      kategoriId = kat.insertId;
      const [prod] = await poolTest.execute(
        "INSERT INTO produk (penjual_id, kategori_id, nama, harga, stok, status_review) VALUES (?, ?, ?, ?, ?, 'disetujui')",
        [userId, kategoriId, 'Produk Test Undo', 10000, 10]
      );
      produkId = prod.insertId;

      await tambahKeKeranjang(poolTest, userId, produkId, 2);
      let list = await muatKeranjang(poolTest, userId);
      expect(listKeArray(list)).toHaveLength(1);

      const hasil = await undoTerakhir(poolTest, userId);
      expect(hasil.berhasil).toBe(true);
      list = await muatKeranjang(poolTest, userId);
      expect(listKeArray(list)).toHaveLength(0);
    } finally {
      if (produkId) {
        await hapusDariKeranjang(poolTest, userId, produkId).catch(() => {});
        await poolTest.execute('DELETE FROM produk WHERE id = ?', [produkId]);
      }
      if (kategoriId) await poolTest.execute('DELETE FROM kategori WHERE id = ?', [kategoriId]);
      await hapusUserTest(userId);
    }
  });
});
