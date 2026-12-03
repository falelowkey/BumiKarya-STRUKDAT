// Test revisi admin/escrow BumiKarya (SPESIFIKASI_ADMIN §7) — Jest.
// Menguji fungsi service langsung (moderasi.js, komisi.js, payment.js,
// pengaturan.js), bukan HTTP.
//
// Bila database `bumikarya_test` belum tersedia atau belum dimigrasi
// (migrasi 002), test yang butuh database DILEWATI dengan pesan jelas dan
// TIDAK dianggap gagal. Test fungsi murni (tanpa database) selalu jalan.
//
// Menjalankan: DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev npx jest tests/admin_escrow.test.js
// Menyiapkan database test: buat bumikarya_test, impor database/schema.sql
// (atau schema lama + database/migrations/002_admin_escrow.sql).
const mysql = require('mysql2/promise');
const { wajibRole } = require('../src/middleware/auth');
const { tambahPoin } = require('../src/services/poin');
const { bacaPengaturanSistem, simpanPengaturanSistem } = require('../src/services/pengaturan');
const {
  hitungKomisi,
  hitungDanaPenjual,
  hargaMinimum,
  hargaMemenuhiMinimum,
} = require('../src/services/komisi');
const {
  buatKodeBayar,
  buatPembayaran,
  verifikasiPembayaran,
  prosesPesanan,
  kirimPesanan,
  konfirmasiDiterima,
  prosesAutoSelesai,
  prosesKedaluarsa,
  ajukanKeluhan,
  daftarKeluhan,
  putuskanSengketa,
  cairkanPesanan,
  pesananSiapCair,
  ringkasanKeuangan,
  daftarLedger,
} = require('../src/services/payment');
const {
  ajukanProduk,
  muatAntreanReview,
  putuskanReview,
  batalkanKeputusanTerakhir,
  perluReviewUlang,
} = require('../src/services/moderasi');
const { tambahKeKeranjang } = require('../src/services/keranjang');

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
    // Pengecekan koneksi + keberadaan tabel inti dan tabel baru (migrasi 002).
    await poolTest.execute('SELECT 1 FROM users LIMIT 1');
    await poolTest.execute('SELECT 1 FROM produk LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pesanan LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pembayaran LIMIT 1');
    await poolTest.execute('SELECT 1 FROM produk_review LIMIT 1');
    await poolTest.execute('SELECT 1 FROM ledger_platform LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pencairan LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pengaturan_sistem LIMIT 1');
    dbTersedia = true;
  } catch (err) {
    dbTersedia = false;
    console.warn(
      'SKIP test database: database bumikarya_test tidak tersedia atau belum '
      + `dimigrasi (migrasi 002): ${err.message}`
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
  return `${awalan}-${Date.now()}-${nomikUnik()}-${nomorUnik}@test.local`;
  function nomikUnik() { return Math.floor(Math.random() * 100000); }
}

async function buatUserTest(email, role = 'warga', saldoPoin = 0) {
  const [hasil] = await poolTest.execute(
    'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, ?)',
    ['Pengguna Test', email, 'hash-test', role, saldoPoin]
  );
  return hasil.insertId;
}

async function buatKategoriTest() {
  const [hasil] = await poolTest.execute(
    "INSERT INTO kategori (nama, tipe) VALUES ('Kategori Test Escrow', 'kerajinan')"
  );
  return hasil.insertId;
}

async function buatProdukTest(penjualId, kategoriId, opsi = {}) {
  const [hasil] = await poolTest.execute(
    'INSERT INTO produk (penjual_id, kategori_id, nama, harga, stok, status_review) VALUES (?, ?, ?, ?, ?, ?)',
    [
      penjualId,
      kategoriId,
      opsi.nama || 'Produk Test Escrow',
      opsi.harga ?? 50000,
      opsi.stok ?? 10,
      opsi.status || 'disetujui',
    ]
  );
  return hasil.insertId;
}

// Jalankan fungsi di dalam satu transaksi (commit bila sukses).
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

// Hapus semua data test yang dicatat di `t` (urutan aman terhadap FK).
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
  if (t.users.length) {
    await hapus(`DELETE FROM poin_ledger WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM aktivitas_log WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM keranjang_item WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM rekening_penjual WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM users WHERE id IN (${daftar(t.users)})`, t.users);
  }
  if (t.kategori.length) {
    await hapus(`DELETE FROM kategori WHERE id IN (${daftar(t.kategori)})`, t.kategori);
  }
}

function konteksBaru() {
  return { users: [], produk: [], kategori: [], pesanan: [], pembayaran: [] };
}

// Bantuan: bangun satu skenario pesanan lengkap (pembeli + 1-2 penjual +
// pembayaran + pesanan + item), dengan stok sudah dikurangi dan poin sudah
// dipakai seperti hasil checkout. Kembalikan semua id yang dibuat.
// `statusBayar`: status awal pembayaran ('menunggu_bayar' bawaan).
// `poinDipakai`/`potongan` dibagi rata ke tiap pesanan (disederhanakan).
async function buatSkenarioPesanan(t, opsi = {}) {
  const pembeliId = await buatUserTest(emailUnik('pembeli-escrow'), 'warga', opsi.saldoAwal ?? 1000);
  const penjual1Id = await buatUserTest(emailUnik('penjual1-escrow'), 'warga', 0);
  const penjual2Id = opsi.duaPenjual
    ? await buatUserTest(emailUnik('penjual2-escrow'), 'warga', 0)
    : null;
  const adminId = await buatUserTest(emailUnik('admin-escrow'), 'admin', 0);
  const kategoriId = await buatKategoriTest();
  const produk1Id = await buatProdukTest(penjual1Id, kategoriId, {
    nama: 'Tas Test Escrow', harga: 50000, stok: 10,
  });
  const produk2Id = opsi.duaPenjual
    ? await buatProdukTest(penjual2Id, kategoriId, { nama: 'Dompet Test Escrow', harga: 30000, stok: 10 })
    : null;
  t.users.push(pembeliId, penjual1Id, adminId);
  if (penjual2Id) t.users.push(penjual2Id);
  t.kategori.push(kategoriId);
  t.produk.push(produk1Id);
  if (produk2Id) t.produk.push(produk2Id);

  const jumlah1 = opsi.jumlah1 ?? 3;
  const jumlah2 = opsi.jumlah2 ?? 2;
  const subtotal1 = 50000 * jumlah1;
  const subtotal2 = produk2Id ? 30000 * jumlah2 : 0;
  const poinDipakai = opsi.poinDipakai ?? 0;
  const potongan = opsi.potongan ?? 0;
  const totalBayar1 = subtotal1 - (opsi.duaPenjual ? Math.round(potongan / 2) : potongan);
  const totalBayar2 = subtotal2 - (opsi.duaPenjual ? potongan - Math.round(potongan / 2) : 0);
  const totalTagihan = totalBayar1 + totalBayar2;
  const poinDidapat1 = Math.floor(totalBayar1 / 10000);
  const poinDidapat2 = Math.floor(totalBayar2 / 10000);

  const hasil = await denganTransaksi(async (conn) => {
    const batasBayar = opsi.batasBayarLewat
      ? new Date(Date.now() - 60 * 60 * 1000)
      : new Date(Date.now() + 24 * 60 * 60 * 1000);
    const bayar = await buatPembayaran(conn, {
      pembeliId,
      totalTagihan,
      potonganPoinRupiah: potongan,
      batasBayar,
    });
    const buatPesanan = async (penjualId, subtotal, totalBayar, jumlah, komisi, poinDidapat, poinBagian, potonganBagian) => {
      const dana = hitungDanaPenjual(subtotal, jumlah, 1000, potonganBagian, 'platform');
      const [maks] = await conn.execute(
        'SELECT COALESCE(MAX(nomor_antrean), 0) AS maks FROM pesanan WHERE penjual_id = ?',
        [penjualId]
      );
      const [ins] = await conn.execute(
        `INSERT INTO pesanan
           (pembeli_id, penjual_id, pembayaran_id, subtotal, poin_dipakai,
            potongan_rupiah, total_bayar, poin_didapat, jumlah_item,
            komisi_admin, dana_penjual, nomor_antrean, alamat_kirim)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [pembeliId, penjualId, bayar.id, subtotal, poinBagian, potonganBagian,
         totalBayar, poinDidapat, jumlah, komisi, dana,
         Number(maks[0].maks) + 1, 'Jl. Test No. 1']
      );
      return ins.insertId;
    };
    const pesanan1Id = await buatPesanan(
      penjual1Id, subtotal1, totalBayar1, jumlah1, jumlah1 * 1000, poinDidapat1,
      opsi.duaPenjual ? Math.round(poinDipakai / 2) : poinDipakai,
      opsi.duaPenjual ? Math.round(potongan / 2) : potongan
    );
    await conn.execute(
      'INSERT INTO pesanan_item (pesanan_id, produk_id, jumlah, harga_satuan) VALUES (?, ?, ?, ?)',
      [pesanan1Id, produk1Id, jumlah1, 50000]
    );
    await conn.execute('UPDATE produk SET stok = stok - ? WHERE id = ?', [jumlah1, produk1Id]);
    let pesanan2Id = null;
    if (produk2Id) {
      pesanan2Id = await buatPesanan(
        penjual2Id, subtotal2, totalBayar2, jumlah2, jumlah2 * 1000, poinDidapat2,
        poinDipakai - Math.round(poinDipakai / 2),
        potongan - Math.round(potongan / 2)
      );
      await conn.execute(
        'INSERT INTO pesanan_item (pesanan_id, produk_id, jumlah, harga_satuan) VALUES (?, ?, ?, ?)',
        [pesanan2Id, produk2Id, jumlah2, 30000]
      );
      await conn.execute('UPDATE produk SET stok = stok - ? WHERE id = ?', [jumlah2, produk2Id]);
    }
    if (poinDipakai > 0) {
      await tambahPoin(conn, pembeliId, 'tukar_potongan', -poinDipakai, { pesananId: pesanan1Id }, 'Potongan checkout test');
    }
    if (opsi.statusBayar && opsi.statusBayar !== 'menunggu_bayar') {
      await conn.execute('UPDATE pembayaran SET status = ? WHERE id = ?', [opsi.statusBayar, bayar.id]);
    }
    return { pembayaranId: bayar.id, pesanan1Id, pesanan2Id };
  });
  t.pembayaran.push(hasil.pembayaranId);
  t.pesanan.push(hasil.pesanan1Id);
  if (hasil.pesanan2Id) t.pesanan.push(hasil.pesanan2Id);
  return {
    pembeliId, penjual1Id, penjual2Id, adminId, kategoriId,
    produk1Id, produk2Id, ...hasil,
  };
}

// Bantuan: dorong satu pesanan sampai 'dikirim' (lewat verifikasi dana
// ditahan -> proses -> kirim). Pembayaran harus 'menunggu_verifikasi'.
async function dorongSampaiDikirim(s, pesananId, penjualId) {
  await denganTransaksi(async (conn) => {
    const v = await verifikasiPembayaran(conn, s.pembayaranId, s.adminId, true);
    expect(v.berhasil).toBe(true);
  });
  await denganTransaksi(async (conn) => {
    const p = await prosesPesanan(conn, pesananId, penjualId);
    expect(p.berhasil).toBe(true);
    const k = await kirimPesanan(conn, pesananId, penjualId);
    expect(k.berhasil).toBe(true);
  });
}

// ---------------------------------------------------------------------------
// Test murni (tanpa database): selalu jalan.
// ---------------------------------------------------------------------------
describe('komisi dan harga minimum (fungsi murni)', () => {
  test('(5) komisi 5 item (3+2) -> Rp5.000, dana = subtotal - 5.000', () => {
    expect(hitungKomisi(5, 1000)).toBe(5000);
    expect(hitungKomisi(3, 1000) + hitungKomisi(2, 1000)).toBe(5000);
    // 3 tas @50.000 + 2 dompet @30.000 = 210.000; dana = 210.000 - 5.000.
    const dana = hitungDanaPenjual(210000, 5, 1000);
    expect(dana).toBe(205000);
    // Per penjual: 150.000 - 3.000 = 147.000 dan 60.000 - 2.000 = 58.000.
    expect(hitungDanaPenjual(150000, 3, 1000)).toBe(147000);
    expect(hitungDanaPenjual(60000, 2, 1000)).toBe(58000);
  });

  test('harga minimum = komisi per item + tambahan', () => {
    expect(hargaMinimum(1000, 1000)).toBe(2000);
    expect(hargaMemenuhiMinimum(2000, 1000, 1000)).toBe(true);
    expect(hargaMemenuhiMinimum(1999, 1000, 1000)).toBe(false);
  });

  test('edge case dana penjual negatif: potongan ditanggung penjual bisa minus', () => {
    // 1 item harga 5.000, komisi 1.000, potongan 5.000 ditanggung penjual:
    // 5.000 - 1.000 - 5.000 = -1.000 -> checkout WAJIB menolak pesanan ini
    // (lihat komentar di src/services/komisi.js).
    expect(hitungDanaPenjual(5000, 1, 1000, 5000, 'penjual')).toBe(-1000);
    // Bila ditanggung platform, dana tetap 4.000 (potongan tidak mengurangi).
    expect(hitungDanaPenjual(5000, 1, 1000, 5000, 'platform')).toBe(4000);
  });

  test('(4) edit field penting -> perluReviewUlang true', () => {
    const lama = { nama: 'Tas', harga: 50000, foto: 'a.jpg', bahan_bekas: 'botol PET', deskripsi: 'Bagus', stok: 10 };
    expect(perluReviewUlang(lama, { harga: 60000 })).toBe(true);
    expect(perluReviewUlang(lama, { nama: 'Tas Baru' })).toBe(true);
    expect(perluReviewUlang(lama, { foto: 'b.jpg' })).toBe(true);
    expect(perluReviewUlang(lama, { bahan_bekas: 'kardus' })).toBe(true);
    expect(perluReviewUlang(lama, { deskripsi: 'Lebih bagus' })).toBe(true);
    // Edit stok saja bukan field penting -> tidak perlu review ulang.
    expect(perluReviewUlang(lama, { stok: 5 })).toBe(false);
    expect(perluReviewUlang(lama, { harga: 50000 })).toBe(false);
    expect(perluReviewUlang(lama, {})).toBe(false);
  });

  test('buatKodeBayar berformat BMK-YYYYMMDD-XXXX', () => {
    const kode = buatKodeBayar();
    expect(kode).toMatch(/^BMK-\d{8}-[A-Z2-9]{4}$/);
    expect(buatKodeBayar()).not.toBe(kode);
  });
});

// ---------------------------------------------------------------------------
// Test alur admin/escrow (butuh database bumikarya_test + migrasi 002).
// ---------------------------------------------------------------------------
describe('moderasi produk (butuh database)', () => {
  test('(1) produk draft/ditolak/menunggu_review tidak masuk katalog dan tidak bisa masuk keranjang', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const penjualId = await buatUserTest(emailUnik('penjual-katalog'), 'warga', 0);
      const pembeliId = await buatUserTest(emailUnik('pembeli-katalog'), 'warga', 0);
      const kategoriId = await buatKategoriTest();
      t.users.push(penjualId, pembeliId);
      t.kategori.push(kategoriId);
      const idDraft = await buatProdukTest(penjualId, kategoriId, { nama: 'Draft', status: 'draft' });
      const idTolak = await buatProdukTest(penjualId, kategoriId, { nama: 'Ditolak', status: 'ditolak' });
      const idTunggu = await buatProdukTest(penjualId, kategoriId, { nama: 'Menunggu', status: 'menunggu_review' });
      const idSetuju = await buatProdukTest(penjualId, kategoriId, { nama: 'Disetujui', status: 'disetujui' });
      t.produk.push(idDraft, idTolak, idTunggu, idSetuju);

      // Query katalog (hanya disetujui + aktif) tidak menampilkan ketiganya.
      const [katalog] = await poolTest.execute(
        'SELECT id FROM produk WHERE aktif = 1 AND status_review = ?',
        ['disetujui']
      );
      const idKatalog = katalog.map((b) => Number(b.id));
      expect(idKatalog).toContain(idSetuju);
      expect(idKatalog).not.toContain(idDraft);
      expect(idKatalog).not.toContain(idTolak);
      expect(idKatalog).not.toContain(idTunggu);

      // Tambah ke keranjang lewat request langsung ditolak untuk produk draft.
      await expect(tambahKeKeranjang(poolTest, pembeliId, idDraft, 1))
        .rejects.toThrow(/review|disetujui|tidak bisa/i);
      await expect(tambahKeKeranjang(poolTest, pembeliId, idTunggu, 1))
        .rejects.toThrow(/review|disetujui|tidak bisa/i);
      // Produk yang disetujui tetap bisa masuk keranjang.
      await tambahKeKeranjang(poolTest, pembeliId, idSetuju, 1);
      const [isi] = await poolTest.execute(
        'SELECT COUNT(*) AS n FROM keranjang_item WHERE user_id = ? AND produk_id = ?',
        [pembeliId, idSetuju]
      );
      expect(Number(isi[0].n)).toBe(1);
    } finally {
      await bersihkan(t);
    }
  });

  test('(2) hanya admin bisa menyetujui: putuskanReview mencatat admin_id; middleware wajibRole(admin) menolak warga', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const adminId = await buatUserTest(emailUnik('admin-review'), 'admin', 0);
      const penjualId = await buatUserTest(emailUnik('penjual-review'), 'warga', 0);
      const kategoriId = await buatKategoriTest();
      t.users.push(adminId, penjualId);
      t.kategori.push(kategoriId);
      const produkId = await buatProdukTest(penjualId, kategoriId, { status: 'menunggu_review' });
      t.produk.push(produkId);

      const hasil = await denganTransaksi((conn) => putuskanReview(conn, produkId, adminId, 'disetujui', ''));
      expect(hasil.berhasil).toBe(true);
      const [riwayat] = await poolTest.execute(
        'SELECT admin_id, keputusan FROM produk_review WHERE produk_id = ?',
        [produkId]
      );
      expect(riwayat).toHaveLength(1);
      expect(Number(riwayat[0].admin_id)).toBe(adminId);
      expect(riwayat[0].keputusan).toBe('disetujui');
      const [produk] = await poolTest.execute('SELECT status_review FROM produk WHERE id = ?', [produkId]);
      expect(produk[0].status_review).toBe('disetujui');

      // Middleware: warga mendapat 403, admin lolos.
      const buatRes = () => {
        const res = {
          statusCode: null,
          renderedView: null,
          status(code) { this.statusCode = code; return this; },
          render(view) { this.renderedView = view; return this; },
        };
        return res;
      };
      const nextWarga = jest.fn();
      const resWarga = buatRes();
      wajibRole('admin')({ session: { user: { role: 'warga' } } }, resWarga, nextWarga);
      expect(resWarga.statusCode).toBe(403);
      expect(nextWarga).not.toHaveBeenCalled();
      const nextAdmin = jest.fn();
      wajibRole('admin')({ session: { user: { role: 'admin' } } }, buatRes(), nextAdmin);
      expect(nextAdmin).toHaveBeenCalled();
    } finally {
      await bersihkan(t);
    }
  });

  test('(3) menolak tanpa alasan gagal', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const adminId = await buatUserTest(emailUnik('admin-tolak'), 'admin', 0);
      const penjualId = await buatUserTest(emailUnik('penjual-tolak'), 'warga', 0);
      const kategoriId = await buatKategoriTest();
      t.users.push(adminId, penjualId);
      t.kategori.push(kategoriId);
      const produkId = await buatProdukTest(penjualId, kategoriId, { status: 'menunggu_review' });
      t.produk.push(produkId);

      await expect(
        denganTransaksi((conn) => putuskanReview(conn, produkId, adminId, 'ditolak', ''))
      ).rejects.toThrow(/alasan/i);
      await expect(
        denganTransaksi((conn) => putuskanReview(conn, produkId, adminId, 'ditolak', '   '))
      ).rejects.toThrow(/alasan/i);
      // Status produk tidak berubah setelah penolakan yang gagal.
      const [produk] = await poolTest.execute('SELECT status_review FROM produk WHERE id = ?', [produkId]);
      expect(produk[0].status_review).toBe('menunggu_review');

      // Menolak dengan alasan berhasil dan alasan tampil ke penjual.
      await denganTransaksi((conn) => putuskanReview(conn, produkId, adminId, 'ditolak', 'Foto kurang jelas.'));
      const [produk2] = await poolTest.execute(
        'SELECT status_review, alasan_penolakan FROM produk WHERE id = ?', [produkId]
      );
      expect(produk2[0].status_review).toBe('ditolak');
      expect(produk2[0].alasan_penolakan).toBe('Foto kurang jelas.');
    } finally {
      await bersihkan(t);
    }
  });

  test('ajukan produk + antrean review FIFO + batalkan keputusan terakhir (Stack)', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const adminId = await buatUserTest(emailUnik('admin-undo'), 'admin', 0);
      const penjualId = await buatUserTest(emailUnik('penjual-undo'), 'warga', 0);
      const kategoriId = await buatKategoriTest();
      t.users.push(adminId, penjualId);
      t.kategori.push(kategoriId);
      const produkA = await buatProdukTest(penjualId, kategoriId, { nama: 'Produk A', status: 'draft' });
      const produkB = await buatProdukTest(penjualId, kategoriId, { nama: 'Produk B', status: 'draft' });
      t.produk.push(produkA, produkB);

      // Ajukan A lalu B; antrean FIFO: A di depan.
      await denganTransaksi((conn) => ajukanProduk(conn, produkA, penjualId));
      await denganTransaksi((conn) => ajukanProduk(conn, produkB, penjualId));
      const antrean = await muatAntreanReview(poolTest);
      expect(antrean.size()).toBeGreaterThanOrEqual(2);
      const isiAntrean = antrean.toArray();
      const posisiA = isiAntrean.findIndex((p) => Number(p.id) === produkA);
      const posisiB = isiAntrean.findIndex((p) => Number(p.id) === produkB);
      expect(posisiA).toBeGreaterThanOrEqual(0);
      expect(posisiB).toBeGreaterThanOrEqual(0);
      expect(posisiA).toBeLessThan(posisiB);
      expect(isiAntrean[posisiA].nama_penjual).toBeTruthy();

      // Admin menyetujui A, lalu membatalkan keputusan terakhir -> A kembali draft.
      await denganTransaksi((conn) => putuskanReview(conn, produkA, adminId, 'disetujui', ''));
      let [produk] = await poolTest.execute('SELECT status_review FROM produk WHERE id = ?', [produkA]);
      expect(produk[0].status_review).toBe('disetujui');
      const batal = await denganTransaksi((conn) => batalkanKeputusanTerakhir(conn, adminId));
      expect(batal.berhasil).toBe(true);
      [produk] = await poolTest.execute('SELECT status_review FROM produk WHERE id = ?', [produkA]);
      expect(produk[0].status_review).toBe('menunggu_review');
      // Keputusan 'dibatalkan' tercatat di produk_review.
      const [riwayat] = await poolTest.execute(
        "SELECT keputusan FROM produk_review WHERE produk_id = ? ORDER BY id DESC LIMIT 1",
        [produkA]
      );
      expect(riwayat[0].keputusan).toBe('dibatalkan');
      // Tidak ada lagi keputusan yang bisa dibatalkan (sudah ditandai).
      const batal2 = await denganTransaksi((conn) => batalkanKeputusanTerakhir(conn, adminId));
      expect(batal2.berhasil).toBe(false);
    } finally {
      await bersihkan(t);
    }
  });

  test('batalkan keputusan gagal bila produk sudah punya pesanan', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const s = await buatSkenarioPesanan(t, { statusBayar: 'menunggu_verifikasi' });
      await denganTransaksi((conn) => putuskanReview(conn, s.produk1Id, s.adminId, 'disetujui', ''));
      const batal = await denganTransaksi((conn) => batalkanKeputusanTerakhir(conn, s.adminId));
      expect(batal.berhasil).toBe(false);
      expect(batal.pesan).toMatch(/pesanan/i);
    } finally {
      await bersihkan(t);
    }
  });
});

describe('pembayaran escrow (butuh database)', () => {
  test('(6) keranjang multi-penjual: 1 pembayaran + 2 pesanan, komisi masing-masing benar', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const s = await buatSkenarioPesanan(t, { duaPenjual: true, statusBayar: 'menunggu_verifikasi' });
      // Verifikasi diterima -> dana ditahan, ledger komisi = 3.000 + 2.000.
      const hasil = await denganTransaksi((conn) => verifikasiPembayaran(conn, s.pembayaranId, s.adminId, true));
      expect(hasil.berhasil).toBe(true);
      const [bayar] = await poolTest.execute('SELECT status FROM pembayaran WHERE id = ?', [s.pembayaranId]);
      expect(bayar[0].status).toBe('dana_ditahan');
      const [pesanan] = await poolTest.execute(
        'SELECT id, komisi_admin, dana_penjual FROM pesanan WHERE pembayaran_id = ? ORDER BY id',
        [s.pembayaranId]
      );
      expect(pesanan).toHaveLength(2);
      expect(Number(pesanan[0].komisi_admin)).toBe(3000);
      expect(Number(pesanan[0].dana_penjual)).toBe(147000);
      expect(Number(pesanan[1].komisi_admin)).toBe(2000);
      expect(Number(pesanan[1].dana_penjual)).toBe(58000);
      const [ledger] = await poolTest.execute(
        "SELECT jenis, jumlah FROM ledger_platform WHERE pembayaran_id = ? AND jenis = 'komisi'",
        [s.pembayaranId]
      );
      expect(ledger).toHaveLength(1);
      expect(Number(ledger[0].jumlah)).toBe(5000);
    } finally {
      await bersihkan(t);
    }
  });

  test('(7) penjual tidak bisa memproses pesanan sebelum dana_ditahan', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const s = await buatSkenarioPesanan(t, { statusBayar: 'menunggu_bayar' });
      const gagal = await denganTransaksi((conn) => prosesPesanan(conn, s.pesanan1Id, s.penjual1Id));
      expect(gagal.berhasil).toBe(false);
      expect(gagal.pesan).toMatch(/dana/i);
      // Setelah dana ditahan, proses berhasil; penjual lain ditolak.
      await denganTransaksi(async (conn) => {
        await conn.execute("UPDATE pembayaran SET status = 'menunggu_verifikasi' WHERE id = ?", [s.pembayaranId]);
        const v = await verifikasiPembayaran(conn, s.pembayaranId, s.adminId, true);
        expect(v.berhasil).toBe(true);
      });
      const salahPenjual = await denganTransaksi((conn) => prosesPesanan(conn, s.pesanan1Id, s.pembeliId));
      expect(salahPenjual.berhasil).toBe(false);
      const ok = await denganTransaksi((conn) => prosesPesanan(conn, s.pesanan1Id, s.penjual1Id));
      expect(ok.berhasil).toBe(true);
      // Proses kedua kalinya gagal (idempotent).
      const ulang = await denganTransaksi((conn) => prosesPesanan(conn, s.pesanan1Id, s.penjual1Id));
      expect(ulang.berhasil).toBe(false);
    } finally {
      await bersihkan(t);
    }
  });

  test('(8) pencairan tidak bisa dilakukan dua kali (klik ganda + dua koneksi paralel)', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const s = await buatSkenarioPesanan(t, { duaPenjual: true, statusBayar: 'menunggu_verifikasi' });
      // Dorong kedua pesanan sampai selesai (siap cair).
      await dorongSampaiDikirim(s, s.pesanan1Id, s.penjual1Id);
      await denganTransaksi(async (conn) => {
        const k = await konfirmasiDiterima(conn, s.pesanan1Id, s.pembeliId);
        expect(k.berhasil).toBe(true);
      });
      // Pesanan 2: pembayaran sudah dana_ditahan, dorong manual.
      await denganTransaksi(async (conn) => {
        expect((await prosesPesanan(conn, s.pesanan2Id, s.penjual2Id)).berhasil).toBe(true);
        expect((await kirimPesanan(conn, s.pesanan2Id, s.penjual2Id)).berhasil).toBe(true);
        expect((await konfirmasiDiterima(conn, s.pesanan2Id, s.pembeliId)).berhasil).toBe(true);
      });
      const siap = await pesananSiapCair(poolTest);
      const idSiap = siap.map((p) => Number(p.id));
      expect(idSiap).toContain(s.pesanan1Id);
      expect(idSiap).toContain(s.pesanan2Id);

      // Klik ganda berurutan: pertama berhasil, kedua gagal.
      const cair1 = await denganTransaksi((conn) => cairkanPesanan(conn, s.pesanan1Id, s.adminId, 'bukti-1.jpg'));
      expect(cair1.berhasil).toBe(true);
      const cair2 = await denganTransaksi((conn) => cairkanPesanan(conn, s.pesanan1Id, s.adminId, 'bukti-2.jpg'));
      expect(cair2.berhasil).toBe(false);
      expect(cair2.pesan).toMatch(/sudah dicairkan/i);
      const [jumlahCair] = await poolTest.execute(
        'SELECT COUNT(*) AS n FROM pencairan WHERE pesanan_id = ?', [s.pesanan1Id]
      );
      expect(Number(jumlahCair[0].n)).toBe(1);

      // Dua koneksi paralel pada pesanan 2: hanya satu yang berhasil.
      const conn1 = await poolTest.getConnection();
      const conn2 = await poolTest.getConnection();
      try {
        await conn1.beginTransaction();
        await conn2.beginTransaction();
        const hasil1 = await cairkanPesanan(conn1, s.pesanan2Id, s.adminId, 'bukti-paralel-1.jpg');
        expect(hasil1.berhasil).toBe(true);
        const janji2 = cairkanPesanan(conn2, s.pesanan2Id, s.adminId, 'bukti-paralel-2.jpg');
        // Beri waktu agar conn2 antre di kunci baris, lalu commit conn1.
        await new Promise((r) => setTimeout(r, 300));
        await conn1.commit();
        const hasil2 = await janji2;
        expect(hasil2.berhasil).toBe(false);
        await conn2.rollback();
      } finally {
        conn1.release();
        conn2.release();
      }
      const [jumlahCair2] = await poolTest.execute(
        'SELECT COUNT(*) AS n FROM pencairan WHERE pesanan_id = ?', [s.pesanan2Id]
      );
      expect(Number(jumlahCair2[0].n)).toBe(1);
    } finally {
      await bersihkan(t);
    }
  });

  test('(9) pembayaran kedaluwarsa mengembalikan stok dan poin yang sempat dipakai', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const s = await buatSkenarioPesanan(t, {
        poinDipakai: 500, potongan: 50000, batasBayarLewat: true,
      });
      // Sebelum kedaluwarsa: stok 10 - 3 = 7, saldo 1000 - 500 = 500.
      let [stok] = await poolTest.execute('SELECT stok FROM produk WHERE id = ?', [s.produk1Id]);
      expect(Number(stok[0].stok)).toBe(7);
      let [saldo] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [s.pembeliId]);
      expect(Number(saldo[0].saldo_poin)).toBe(500);

      const jumlah = await denganTransaksi((conn) => prosesKedaluarsa(conn));
      expect(jumlah).toBeGreaterThanOrEqual(1);
      const [bayar] = await poolTest.execute('SELECT status FROM pembayaran WHERE id = ?', [s.pembayaranId]);
      expect(bayar[0].status).toBe('kedaluwarsa');
      const [pesanan] = await poolTest.execute('SELECT status FROM pesanan WHERE id = ?', [s.pesanan1Id]);
      expect(pesanan[0].status).toBe('dibatalkan');
      [stok] = await poolTest.execute('SELECT stok FROM produk WHERE id = ?', [s.produk1Id]);
      expect(Number(stok[0].stok)).toBe(10);
      [saldo] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [s.pembeliId]);
      expect(Number(saldo[0].saldo_poin)).toBe(1000);
      // Proses kedaluwarsa kedua kalinya tidak memproses lagi (idempotent).
      const jumlah2 = await denganTransaksi((conn) => prosesKedaluarsa(conn));
      expect(jumlah2).toBe(0);
    } finally {
      await bersihkan(t);
    }
  });

  test('(10) refund tidak menambah poin beli dan tidak membuat saldo negatif', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const s = await buatSkenarioPesanan(t, {
        poinDipakai: 500, potongan: 50000, statusBayar: 'menunggu_verifikasi',
      });
      // Saldo awal 1000 - 500 dipakai = 500. Poin beli pesanan = 10 (100.000/10.000).
      await dorongSampaiDikirim(s, s.pesanan1Id, s.penjual1Id);
      // Keluhan tercatat dan muncul di daftar keluhan.
      const keluhan = await denganTransaksi((conn) => ajukanKeluhan(conn, s.pesanan1Id, s.pembeliId, 'Barang rusak.'));
      expect(keluhan.berhasil).toBe(true);
      const daftar = await daftarKeluhan(poolTest);
      expect(daftar.some((k) => Number(k.pesananId) === s.pesanan1Id)).toBe(true);

      const putusan = await denganTransaksi((conn) => putuskanSengketa(conn, s.pesanan1Id, s.adminId, 'refund', 'Barang terbukti rusak.'));
      expect(putusan.berhasil).toBe(true);
      const [bayar] = await poolTest.execute('SELECT status FROM pembayaran WHERE id = ?', [s.pembayaranId]);
      expect(bayar[0].status).toBe('refund');
      const [pesanan] = await poolTest.execute(
        "SELECT status, status_pencairan FROM pesanan WHERE id = ?", [s.pesanan1Id]
      );
      expect(pesanan[0].status).toBe('dibatalkan');
      expect(pesanan[0].status_pencairan).toBe('refund');
      // Poin beli TIDAK masuk: tidak ada baris beli_kerajinan untuk pesanan ini.
      const [poinBeli] = await poolTest.execute(
        "SELECT COUNT(*) AS n FROM poin_ledger WHERE pesanan_id = ? AND jenis = 'beli_kerajinan'",
        [s.pesanan1Id]
      );
      expect(Number(poinBeli[0].n)).toBe(0);
      // Saldo kembali 1000 (500 dikembalikan), tidak negatif.
      const [saldo] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [s.pembeliId]);
      expect(Number(saldo[0].saldo_poin)).toBe(1000);
      expect(Number(saldo[0].saldo_poin)).toBeGreaterThanOrEqual(0);
      // Keluhan yang sudah diputuskan tidak muncul lagi di daftar.
      const daftar2 = await daftarKeluhan(poolTest);
      expect(daftar2.some((k) => Number(k.pesananId) === s.pesanan1Id)).toBe(false);
      // Ledger refund tercatat negatif sebesar total tagihan.
      const [refund] = await poolTest.execute(
        "SELECT jumlah FROM ledger_platform WHERE pembayaran_id = ? AND jenis = 'refund'",
        [s.pembayaranId]
      );
      expect(refund.length).toBe(1);
      expect(Number(refund[0].jumlah)).toBeLessThan(0);
    } finally {
      await bersihkan(t);
    }
  });

  test('(11) ringkasanKeuangan konsisten dengan jumlah ledger_platform', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const jumlahJenis = async () => {
        const [b] = await poolTest.execute(
          `SELECT jenis, COALESCE(SUM(jumlah), 0) AS total FROM ledger_platform
            GROUP BY jenis`
        );
        const peta = { uang_masuk: 0, komisi: 0, pencairan: 0, refund: 0, subsidi_poin: 0 };
        for (const baris of b) peta[baris.jenis] = Number(baris.total);
        return peta;
      };
      const sebelum = await jumlahJenis();
      const s = await buatSkenarioPesanan(t, {
        duaPenjual: true, poinDipakai: 200, potongan: 20000, statusBayar: 'menunggu_verifikasi',
      });
      // Verifikasi (uang masuk + komisi + subsidi) lalu cairkan satu pesanan.
      await dorongSampaiDikirim(s, s.pesanan1Id, s.penjual1Id);
      await denganTransaksi(async (conn) => {
        expect((await konfirmasiDiterima(conn, s.pesanan1Id, s.pembeliId)).berhasil).toBe(true);
        expect((await cairkanPesanan(conn, s.pesanan1Id, s.adminId, 'bukti.jpg')).berhasil).toBe(true);
      });
      const sesudah = await jumlahJenis();
      const ringkasan = await ringkasanKeuangan(poolTest, '2000-01-01', '2100-01-01');
      const delta = (jenis) => sesudah[jenis] - sebelum[jenis];
      expect(ringkasan.uangDitahan).toBe(delta('uang_masuk') + delta('refund') + delta('pencairan'));
      expect(ringkasan.totalKomisi).toBe(delta('komisi'));
      expect(ringkasan.totalDicairkan).toBe(-delta('pencairan'));
      expect(ringkasan.subsidiPoin).toBe(-delta('subsidi_poin'));
      // Nilai konkret: tagihan masuk, komisi 5.000, subsidi 20.000, cair 147.000.
      expect(delta('komisi')).toBe(5000);
      expect(delta('subsidi_poin')).toBe(-20000);
      expect(delta('pencairan')).toBe(-147000);
      // daftarLedger menampilkan baris-baris baru.
      const daftar = await daftarLedger(poolTest, '2000-01-01', '2100-01-01');
      expect(daftar.some((b) => Number(b.pembayaran_id) === s.pembayaranId && b.jenis === 'uang_masuk')).toBe(true);
    } finally {
      await bersihkan(t);
    }
  });

  test('(12) pesanan dikirim 4 hari lalu otomatis selesai setelah prosesAutoSelesai(3)', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const s = await buatSkenarioPesanan(t, { statusBayar: 'menunggu_verifikasi' });
      await dorongSampaiDikirim(s, s.pesanan1Id, s.penjual1Id);
      // Mundurkan dikirim_at 4 hari; pesanan lain yang masih baru tidak ikut.
      await poolTest.execute(
        'UPDATE pesanan SET dikirim_at = NOW() - INTERVAL 4 DAY WHERE id = ?',
        [s.pesanan1Id]
      );
      const [sebelum] = await poolTest.execute(
        'SELECT status, poin_didapat FROM pesanan WHERE id = ?', [s.pesanan1Id]
      );
      expect(sebelum[0].status).toBe('dikirim');
      const poinDidapat = Number(sebelum[0].poin_didapat);
      expect(poinDidapat).toBeGreaterThan(0);

      const jumlah = await denganTransaksi((conn) => prosesAutoSelesai(conn, 3));
      expect(jumlah).toBeGreaterThanOrEqual(1);
      const [sesudah] = await poolTest.execute(
        "SELECT status, status_pencairan FROM pesanan WHERE id = ?", [s.pesanan1Id]
      );
      expect(sesudah[0].status).toBe('selesai');
      expect(sesudah[0].status_pencairan).toBe('siap_cair');
      // Poin beli masuk ke pembeli.
      const [saldo] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [s.pembeliId]);
      expect(Number(saldo[0].saldo_poin)).toBe(1000 + poinDidapat);
      // Konfirmasi manual setelah auto-selesai ditolak (idempotent).
      const ulang = await denganTransaksi((conn) => konfirmasiDiterima(conn, s.pesanan1Id, s.pembeliId));
      expect(ulang.berhasil).toBe(false);
    } finally {
      await bersihkan(t);
    }
  });

  test('verifikasi ditolak mengembalikan stok + poin dan membatalkan pesanan', async () => {
    if (!butuhDb()) return;
    const t = konteksBaru();
    try {
      const s = await buatSkenarioPesanan(t, {
        poinDipakai: 500, potongan: 50000, statusBayar: 'menunggu_verifikasi',
      });
      // Tolak tanpa alasan -> throw.
      await expect(
        denganTransaksi((conn) => verifikasiPembayaran(conn, s.pembayaranId, s.adminId, false, ''))
      ).rejects.toThrow(/alasan/i);
      const tolak = await denganTransaksi((conn) => verifikasiPembayaran(conn, s.pembayaranId, s.adminId, false, 'Bukti tidak jelas.'));
      expect(tolak.berhasil).toBe(true);
      const [bayar] = await poolTest.execute(
        "SELECT status, alasan_penolakan FROM pembayaran WHERE id = ?", [s.pembayaranId]
      );
      expect(bayar[0].status).toBe('ditolak_bukti');
      expect(bayar[0].alasan_penolakan).toBe('Bukti tidak jelas.');
      const [stok] = await poolTest.execute('SELECT stok FROM produk WHERE id = ?', [s.produk1Id]);
      expect(Number(stok[0].stok)).toBe(10);
      const [saldo] = await poolTest.execute('SELECT saldo_poin FROM users WHERE id = ?', [s.pembeliId]);
      expect(Number(saldo[0].saldo_poin)).toBe(1000);
      // Verifikasi kedua kalinya gagal (idempotent).
      const ulang = await denganTransaksi((conn) => verifikasiPembayaran(conn, s.pembayaranId, s.adminId, true));
      expect(ulang.berhasil).toBe(false);
    } finally {
      await bersihkan(t);
    }
  });

  test('pengaturan sistem: baca bawaan, simpan, dan validasi menolak nilai buruk', async () => {
    if (!butuhDb()) return;
    const pengaturan = await bacaPengaturanSistem(poolTest);
    expect(pengaturan.komisi_per_item).toBe(1000);
    expect(pengaturan.batas_bayar_jam).toBe(24);
    expect(pengaturan.auto_selesai_hari).toBe(3);
    expect(pengaturan.potongan_poin_ditanggung).toBe('platform');
    await expect(simpanPengaturanSistem(poolTest, { komisi_per_item: -1 }))
      .rejects.toThrow(/komisi_per_item/);
    await expect(simpanPengaturanSistem(poolTest, { batas_bayar_jam: 0 }))
      .rejects.toThrow(/batas_bayar_jam/);
    await expect(simpanPengaturanSistem(poolTest, { potongan_poin_ditanggung: 'admin' }))
      .rejects.toThrow(/potongan_poin_ditanggung/);
    // Simpan lalu kembalikan (test tidak mengubah data permanen).
    await simpanPengaturanSistem(poolTest, { komisi_per_item: 1500 });
    const diubah = await bacaPengaturanSistem(poolTest);
    expect(diubah.komisi_per_item).toBe(1500);
    await simpanPengaturanSistem(poolTest, { komisi_per_item: 1000 });
    const kembali = await bacaPengaturanSistem(poolTest);
    expect(kembali.komisi_per_item).toBe(1000);
  });
});
