// Test revisi 2 — sisi ADMIN BumiKarya (SPESIFIKASI_REVISI_2 Admin 1-8 +
// Pengguna 13, 16, 18, 19).
// Menguji lewat HTTP (server Express asli di port acak) + fungsi murni.
//
// Bila database `bumikarya_test` belum tersedia atau belum dimigrasi
// (migrasi 003), test yang butuh database DILEWATI dengan pesan jelas dan
// TIDAK dianggap gagal. Test fungsi murni (tanpa database) selalu jalan.
//
// Menjalankan:
//   DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=bumikarya_dev \
//   DB_NAME_TEST=bumikarya_test npx jest tests/revisi2_admin.test.js
// Menyiapkan database test: buat bumikarya_test, impor database/schema.sql
// (ganti `USE bumikarya;` jadi `USE bumikarya_test;`) + migrasi 003.
process.env.DB_NAME = process.env.DB_NAME_TEST || 'bumikarya_test';

const fs = require('fs');
const { Readable } = require('stream');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { sapaan } = require('../src/utils/sapaan');
const { formatBatasUkuran, uploadFotoProduk, resetCacheBatasUkuran } = require('../src/config/multer');
const { muatRiwayatTransaksi } = require('../src/services/riwayatTransaksi');

let poolTest = null;
let dbTersedia = false;
let server = null;
let base = '';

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
    await poolTest.execute('SELECT 1 FROM pesanan LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pembayaran LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pencairan LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pengaturan_sistem LIMIT 1');
    await poolTest.execute('SELECT 1 FROM toko LIMIT 1');
    await poolTest.execute('SELECT 1 FROM notifikasi LIMIT 1');
    dbTersedia = true;
  } catch (err) {
    dbTersedia = false;
    console.warn(
      'SKIP test database: database bumikarya_test tidak tersedia atau belum '
      + `dimigrasi (migrasi 003): ${err.message}`
    );
  }
  if (dbTersedia) {
    const app = require('../src/app');
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.on('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  }
}, 30000);

afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (poolTest) await poolTest.end();
  try {
    const { pool } = require('../src/db');
    await pool.end();
  } catch (err) { /* aplikasi tidak pernah dimuat */ }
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

const t = { users: [], produk: [], kategori: [], pesanan: [], pembayaran: [], toko: [] };

async function buatUserTest(email, role = 'warga', nama = 'Pengguna Test') {
  const hash = await bcrypt.hash('password123', 10);
  const [hasil] = await poolTest.execute(
    'INSERT INTO users (nama, email, password_hash, role, saldo_poin) VALUES (?, ?, ?, ?, 0)',
    [nama, email, hash, role]
  );
  t.users.push(hasil.insertId);
  return hasil.insertId;
}

async function buatKategoriTest() {
  const [hasil] = await poolTest.execute(
    "INSERT INTO kategori (nama, tipe) VALUES ('Kategori Test Revisi2', 'kerajinan')"
  );
  t.kategori.push(hasil.insertId);
  return hasil.insertId;
}

async function buatProdukTest(penjualId, kategoriId, opsi = {}) {
  // disetujui_at diisi NOW() (jam server database), bukan new Date() dari
  // Node: mysql2 menulis Date memakai jam lokal proses Node (UTC di VM ini)
  // sementara sesi MariaDB +07:00, sehingga stempelnya 7 jam lebih lambat
  // dan produk ini kalah urut dari produk seed di dasbor (LIMIT 8).
  const [hasil] = await poolTest.execute(
    'INSERT INTO produk (penjual_id, kategori_id, nama, harga, stok, status_review, disetujui_at) VALUES (?, ?, ?, ?, ?, ?, '
      + (opsi.status === 'disetujui' ? 'NOW()' : 'NULL') + ')',
    [
      penjualId,
      kategoriId,
      opsi.nama || 'Produk Test Revisi2',
      opsi.harga ?? 50000,
      opsi.stok ?? 10,
      opsi.status || 'disetujui',
    ]
  );
  t.produk.push(hasil.insertId);
  return hasil.insertId;
}

async function buatTokoTest(userId, opsi = {}) {
  const [hasil] = await poolTest.execute(
    `INSERT INTO toko (user_id, nama_toko, alamat, no_hp, nama_bank, no_rekening, atas_nama, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      opsi.namaToko || 'Toko Test Revisi2',
      opsi.alamat || 'Jl. Test No. 1',
      opsi.noHp || '081234567890',
      opsi.bank || 'BCA',
      opsi.noRek || '1234567890',
      opsi.atasNama || 'Pemilik Test',
      opsi.status || 'menunggu',
    ]
  );
  t.toko.push(hasil.insertId);
  return hasil.insertId;
}

// Hapus semua data test (urutan aman terhadap FK).
async function bersihkan() {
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
  if (t.toko.length) {
    await hapus(`DELETE FROM toko WHERE id IN (${daftar(t.toko)})`, t.toko);
  }
  if (t.users.length) {
    await hapus(`DELETE FROM notifikasi WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM aktivitas_log WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM poin_ledger WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM keranjang_item WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM rekening_penjual WHERE user_id IN (${daftar(t.users)})`, t.users);
    await hapus(`DELETE FROM users WHERE id IN (${daftar(t.users)})`, t.users);
  }
  if (t.kategori.length) {
    await hapus(`DELETE FROM kategori WHERE id IN (${daftar(t.kategori)})`, t.kategori);
  }
  t.users = []; t.produk = []; t.kategori = [];
  t.pesanan = []; t.pembayaran = []; t.toko = [];
}

// --- Bantuan HTTP (fetch + cookie manual) ---
function ambilTokenCsrf(html) {
  const cocok = html.match(/name="_csrf" value="([^"]+)"/);
  return cocok ? cocok[1] : '';
}

async function ambilCookieDanToken() {
  const res = await fetch(`${base}/login`);
  const html = await res.text();
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return {
    cookie: setCookie.map((c) => c.split(';')[0]).join('; '),
    token: ambilTokenCsrf(html),
  };
}

async function login(email, password, namaAdmin) {
  const { cookie, token } = await ambilCookieDanToken();
  const badan = new URLSearchParams({ email, password, _csrf: token });
  if (namaAdmin) badan.set('nama_admin', namaAdmin);
  const res = await fetch(`${base}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie },
    body: badan,
    redirect: 'manual',
  });
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const cookieBaru = setCookie.length > 0
    ? setCookie.map((c) => c.split(';')[0]).join('; ')
    : cookie;
  return { res, cookie: cookieBaru, token };
}

async function getHtml(path, cookie) {
  const res = await fetch(`${base}${path}`, { headers: cookie ? { Cookie: cookie } : {} });
  return { status: res.status, html: await res.text() };
}

async function postForm(path, cookie, token, field = {}) {
  const badan = new URLSearchParams({ _csrf: token, ...field });
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie },
    body: badan,
    redirect: 'manual',
  });
  return res;
}

async function postMultipart(path, cookie, token, field = {}) {
  const fd = new FormData();
  fd.set('_csrf', token);
  for (const [k, v] of Object.entries(field)) fd.set(k, v);
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: fd,
    redirect: 'manual',
  });
  return res;
}

// Angka pada kartu dasbor: label diikuti <p ...>angka</p>.
function angkaKartu(html, label) {
  const pola = new RegExp(`${label}<\\/p>\\s*<p[^>]*>([\\d.]+)`);
  const cocok = html.match(pola);
  return cocok ? Number(cocok[1].replace(/\./g, '')) : null;
}

// ---------------------------------------------------------------------------
// Test murni (tanpa database): selalu jalan.
// ---------------------------------------------------------------------------
describe('sapaan sesuai jam (fungsi murni)', () => {
  // (Revisi 4, Pengguna 3) sapaan selalu memakai WIB: helper membangun
  // jam WIB (h:00 WIB = h-7 UTC) supaya test tidak bergantung pada
  // timezone mesin yang menjalankan test.
  const jam = (h, m = 0) => new Date(Date.UTC(2026, 11, 1, h - 7, m));
  test('05.00–10.59 pagi', () => {
    expect(sapaan('Budi', jam(5, 0))).toBe('Selamat pagi, Budi');
    expect(sapaan('Budi', jam(7, 30))).toBe('Selamat pagi, Budi');
    expect(sapaan('Budi', jam(10, 59))).toBe('Selamat pagi, Budi');
  });
  test('11.00–14.59 siang', () => {
    expect(sapaan('Budi', jam(11, 0))).toBe('Selamat siang, Budi');
    expect(sapaan('Budi', jam(14, 59))).toBe('Selamat siang, Budi');
  });
  test('15.00–17.59 sore', () => {
    expect(sapaan('Budi', jam(15, 0))).toBe('Selamat sore, Budi');
    expect(sapaan('Budi', jam(17, 59))).toBe('Selamat sore, Budi');
  });
  test('18.00–04.59 malam', () => {
    expect(sapaan('Budi', jam(18, 0))).toBe('Selamat malam, Budi');
    expect(sapaan('Budi', jam(23, 15))).toBe('Selamat malam, Budi');
    expect(sapaan('Budi', jam(2, 0))).toBe('Selamat malam, Budi');
    expect(sapaan('Budi', jam(4, 59))).toBe('Selamat malam, Budi');
  });
});

describe('format batas ukuran gambar (fungsi murni)', () => {
  test('2048 KB -> 2 MB; 512 KB tetap KB; 1536 KB -> 1,5 MB', () => {
    expect(formatBatasUkuran(2048)).toBe('2 MB');
    expect(formatBatasUkuran(512)).toBe('512 KB');
    expect(formatBatasUkuran(1536)).toBe('1,5 MB');
    expect(formatBatasUkuran(1024)).toBe('1 MB');
  });
});

// ---------------------------------------------------------------------------
// Test HTTP + database (butuh bumikarya_test + migrasi 003).
// ---------------------------------------------------------------------------
describe('login admin dengan nama (Admin 1)', () => {
  test('nama di form login tersimpan ke sesi + sapaan dasbor memakai nama itu', async () => {
    if (!butuhDb()) return;
    const email = emailUnik('admin-nama');
    const adminId = await buatUserTest(email, 'admin', 'Admin Awal');
    try {
      const { res, cookie } = await login(email, 'password123', 'Budi Admin');
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe('/admin');
      const { status, html } = await getHtml('/admin', cookie);
      expect(status).toBe(200);
      expect(html).toMatch(/Selamat (pagi|siang|sore|malam), Budi Admin/);
      // Profil ikut diperbarui karena nama berbeda.
      const [baris] = await poolTest.execute('SELECT nama FROM users WHERE id = ?', [adminId]);
      expect(baris[0].nama).toBe('Budi Admin');
    } finally {
      await bersihkan();
    }
  });

  test('login gagal tidak menyimpan nama', async () => {
    if (!butuhDb()) return;
    const email = emailUnik('admin-gagal');
    await buatUserTest(email, 'admin', 'Admin Asli');
    try {
      // Kata sandi salah + nama diisi -> tetap di /login.
      const gagal = await login(email, 'salah123', 'Nama Palsu');
      expect(gagal.res.status).toBe(302);
      expect(gagal.res.headers.get('location')).toBe('/login');
      // Login benar tanpa nama -> dasbor menyapa nama profil, bukan 'Nama Palsu'.
      const { cookie } = await login(email, 'password123');
      const { html } = await getHtml('/admin', cookie);
      expect(html).toMatch(/Selamat (pagi|siang|sore|malam), Admin Asli/);
      expect(html).not.toContain('Nama Palsu');
    } finally {
      await bersihkan();
    }
  });
});

describe('dasbor admin: kartu penjual, kartu review (Produk Terbaru pindah ke beranda)', () => {
  test('kartu penjual + kartu persetujuan produk; Produk Terbaru hanya di beranda', async () => {
    if (!butuhDb()) return;
    const emailAdmin = emailUnik('admin-dasbor');
    const emailPenjual = emailUnik('penjual-dasbor');
    await buatUserTest(emailAdmin, 'admin', 'Admin Dasbor');
    const penjualId = await buatUserTest(emailPenjual, 'warga', 'Penjual Dasbor');
    const kategoriId = await buatKategoriTest();
    const tokoDisetujui = await buatTokoTest(penjualId, { status: 'disetujui' });
    const produkTunggu = await buatProdukTest(penjualId, kategoriId, { nama: 'Produk Menunggu ACC', status: 'menunggu_review' });
    const produkSetuju = await buatProdukTest(penjualId, kategoriId, { nama: 'Produk Terbaru ACC', status: 'disetujui' });
    try {
      const { cookie } = await login(emailAdmin, 'password123');
      const { status, html } = await getHtml('/admin', cookie);
      expect(status).toBe(200);
      // Kartu penjual: angka = jumlah toko disetujui di DB.
      const [hitung] = await poolTest.execute("SELECT COUNT(*) AS n FROM toko WHERE status = 'disetujui'");
      expect(angkaKartu(html, 'Penjual Terdaftar di BumiKarya')).toBe(Number(hitung[0].n));
      expect(html).toContain('dari');
      expect(html).toContain('href="/admin/penjual"');
      // Kartu persetujuan produk: angka sinkron dengan antrean review.
      const [hitungReview] = await poolTest.execute("SELECT COUNT(*) AS n FROM produk WHERE status_review = 'menunggu_review'");
      expect(angkaKartu(html, 'Produk Menunggu Review')).toBe(Number(hitungReview[0].n));
      expect(html).toContain('href="/admin/review"');
      // (Revisi 4, Admin 6) Produk Terbaru pindah ke beranda: dasbor admin
      // tidak lagi menampilkan produk terbaru; beranda menampilkannya.
      expect(html).not.toContain('Produk Terbaru');
      expect(html).not.toContain('Produk Terbaru ACC');
      const beranda = await getHtml('/', cookie);
      expect(beranda.status).toBe(200);
      expect(beranda.html).toContain('Produk Terbaru');
      expect(beranda.html).toContain('Produk Terbaru ACC');
      expect(beranda.html).not.toContain('Produk Menunggu ACC');
      // Sapaan sesuai jam memakai nama admin.
      expect(html).toMatch(/Selamat (pagi|siang|sore|malam), Admin Dasbor/);
      // Halaman review menampilkan jumlah antrean yang sama.
      const review = await getHtml('/admin/review', cookie);
      expect(review.status).toBe(200);
      expect(review.html).toContain(`Menunggu review (<strong>${Number(hitungReview[0].n)}</strong>)`);
      expect(review.html).toContain('Produk Menunggu ACC');
      void tokoDisetujui; void produkTunggu; void produkSetuju;
    } finally {
      await bersihkan();
    }
  });
});

describe('data penjual (Admin 2)', () => {
  test('/admin/penjual 200 sebagai admin, 403 sebagai warga, berisi data penjual', async () => {
    if (!butuhDb()) return;
    const emailAdmin = emailUnik('admin-penjual');
    const emailPenjual = emailUnik('penjual-penjual');
    const emailWarga = emailUnik('warga-penjual');
    await buatUserTest(emailAdmin, 'admin', 'Admin Penjual');
    const penjualId = await buatUserTest(emailPenjual, 'warga', 'Penjual Satu');
    await buatUserTest(emailWarga, 'warga', 'Warga Biasa');
    await buatTokoTest(penjualId, { namaToko: 'Toko Satu', bank: 'BCA', noRek: '7778889990', atasNama: 'Penjual Satu', status: 'disetujui' });
    try {
      const admin = await login(emailAdmin, 'password123');
      const { status, html } = await getHtml('/admin/penjual', admin.cookie);
      expect(status).toBe(200);
      expect(html).toContain('Toko Satu');
      expect(html).toContain('Penjual Satu');
      expect(html).toContain('BCA');
      expect(html).toContain('7778889990');
      expect(html).toContain('Disetujui');
      const warga = await login(emailWarga, 'password123');
      const sebagaiWarga = await getHtml('/admin/penjual', warga.cookie);
      expect(sebagaiWarga.status).toBe(403);
    } finally {
      await bersihkan();
    }
  });
});

describe('persetujuan toko (Pengguna 16, sisi admin)', () => {
  test('toko menunggu bisa disetujui (status + notifikasi) dan ditolak (wajib alasan)', async () => {
    if (!butuhDb()) return;
    const emailAdmin = emailUnik('admin-toko');
    const emailPemilik1 = emailUnik('pemilik1-toko');
    const emailPemilik2 = emailUnik('pemilik2-toko');
    await buatUserTest(emailAdmin, 'admin', 'Admin Toko');
    const pemilik1 = await buatUserTest(emailPemilik1, 'warga', 'Pemilik Satu');
    const pemilik2 = await buatUserTest(emailPemilik2, 'warga', 'Pemilik Dua');
    const toko1 = await buatTokoTest(pemilik1, { namaToko: 'Toko Setuju', status: 'menunggu' });
    const toko2 = await buatTokoTest(pemilik2, { namaToko: 'Toko Tolak', status: 'menunggu' });
    try {
      const { cookie, token } = await login(emailAdmin, 'password123');
      const daftar = await getHtml('/admin/toko', cookie);
      expect(daftar.status).toBe(200);
      expect(daftar.html).toContain('Toko Setuju');
      expect(daftar.html).toContain('Toko Tolak');

      // Setujui toko 1 -> status berubah + notifikasi ke pemilik.
      const setuju = await postForm(`/admin/toko/${toko1}/setuju`, cookie, token);
      expect(setuju.status).toBe(302);
      const [t1] = await poolTest.execute('SELECT status FROM toko WHERE id = ?', [toko1]);
      expect(t1[0].status).toBe('disetujui');
      const [n1] = await poolTest.execute(
        "SELECT judul FROM notifikasi WHERE user_id = ? AND jenis = 'toko_disetujui'",
        [pemilik1]
      );
      expect(n1.length).toBe(1);
      expect(n1[0].judul).toMatch(/disetujui/i);

      // Tolak toko 2 tanpa alasan -> tetap menunggu.
      const tolakKosong = await postForm(`/admin/toko/${toko2}/tolak`, cookie, token, { alasan: '' });
      expect(tolakKosong.status).toBe(302);
      const [t2a] = await poolTest.execute('SELECT status FROM toko WHERE id = ?', [toko2]);
      expect(t2a[0].status).toBe('menunggu');

      // Tolak dengan alasan -> ditolak + alasan tersimpan + notifikasi.
      const tolak = await postForm(`/admin/toko/${toko2}/tolak`, cookie, token, { alasan: 'Alamat tidak jelas.' });
      expect(tolak.status).toBe(302);
      const [t2b] = await poolTest.execute('SELECT status, alasan_penolakan FROM toko WHERE id = ?', [toko2]);
      expect(t2b[0].status).toBe('ditolak');
      expect(t2b[0].alasan_penolakan).toBe('Alamat tidak jelas.');
      const [n2] = await poolTest.execute(
        "SELECT judul, isi FROM notifikasi WHERE user_id = ? AND jenis = 'toko_ditolak'",
        [pemilik2]
      );
      expect(n2.length).toBe(1);
      expect(n2[0].isi).toContain('Alamat tidak jelas.');
    } finally {
      await bersihkan();
    }
  });
});

describe('laporan keuangan — Riwayat Transaksi (Admin 4)', () => {
  test('halaman mengandung Riwayat Transaksi dan TIDAK mengandung buku besar', async () => {
    if (!butuhDb()) return;
    const emailAdmin = emailUnik('admin-laporan');
    const emailPembeli = emailUnik('pembeli-laporan');
    const emailPenjual = emailUnik('penjual-laporan');
    const adminId = await buatUserTest(emailAdmin, 'admin', 'Admin Laporan');
    const pembeliId = await buatUserTest(emailPembeli, 'warga', 'Pembeli Laporan');
    const penjualId = await buatUserTest(emailPenjual, 'warga', 'Penjual Laporan');
    const kategoriId = await buatKategoriTest();
    const produkId = await buatProdukTest(penjualId, kategoriId, { nama: 'Produk Laporan', status: 'disetujui' });
    // Satu pembayaran dana_ditahan + satu pesanan selesai + pencairan.
    const [bayar] = await poolTest.execute(
      `INSERT INTO pembayaran (kode_bayar, pembeli_id, total_tagihan, potongan_poin_rupiah, batas_bayar, status, diverifikasi_at)
       VALUES (?, ?, ?, 0, NOW() + INTERVAL 1 DAY, 'dana_ditahan', NOW())`,
      [`BMK-TEST-${Date.now() % 100000}`, pembeliId, 100000]
    );
    t.pembayaran.push(bayar.insertId);
    const [pesanan] = await poolTest.execute(
      `INSERT INTO pesanan (pembeli_id, penjual_id, pembayaran_id, subtotal, total_bayar, jumlah_item, komisi_admin, dana_penjual, nomor_antrean, alamat_kirim, status, status_pencairan)
       VALUES (?, ?, ?, 100000, 100000, 2, 2000, 98000, 1, 'Jl. Test', 'selesai', 'sudah_cair')`,
      [pembeliId, penjualId, bayar.insertId]
    );
    t.pesanan.push(pesanan.insertId);
    await poolTest.execute(
      'INSERT INTO pesanan_item (pesanan_id, produk_id, jumlah, harga_satuan) VALUES (?, ?, ?, ?)',
      [pesanan.insertId, produkId, 2, 50000]
    );
    await poolTest.execute(
      'INSERT INTO pencairan (pesanan_id, penjual_id, admin_id, jumlah) VALUES (?, ?, ?, ?)',
      [pesanan.insertId, penjualId, adminId, 98000]
    );
    try {
      const { cookie } = await login(emailAdmin, 'password123');
      const { status, html } = await getHtml('/admin/laporan?dari=2000-01-01&sampai=2100-01-01', cookie);
      expect(status).toBe(200);
      expect(html).toContain('Riwayat Transaksi');
      expect(html).not.toContain('Buku Besar');
      expect(html).not.toContain('ledger');
      expect(html).toContain('Pembayaran masuk');
      expect(html).toContain('Komisi');
      expect(html).toContain('Pencairan ke penjual');
      // Ringkasan angka di atas laporan tetap tampil.
      expect(html).toContain('Total Komisi');
      expect(html).toContain('Total Sudah Dicairkan');
      // CSV mengekspor tabel riwayat yang sama.
      const csv = await getHtml('/admin/laporan.csv?dari=2000-01-01&sampai=2100-01-01', cookie);
      expect(csv.status).toBe(200);
      expect(csv.html).toContain('tanggal,kode,pembeli,penjual,jenis,jumlah,status');
      expect(csv.html).toContain('Pembayaran masuk');
      expect(csv.html).toContain('Pencairan ke penjual');
      expect(csv.html).not.toContain('Buku Besar');
      // Service langsung: jenis baris sesuai definisi.
      const riwayat = await muatRiwayatTransaksi(poolTest, '2000-01-01', '2100-01-01');
      const jenis = riwayat.map((r) => r.jenis);
      expect(jenis).toContain('Pembayaran masuk');
      expect(jenis).toContain('Komisi');
      expect(jenis).toContain('Pencairan ke penjual');
      const masuk = riwayat.find((r) => r.jenis === 'Pembayaran masuk');
      expect(masuk.jumlah).toBe(100000);
      const cair = riwayat.find((r) => r.jenis === 'Pencairan ke penjual');
      expect(cair.jumlah).toBe(-98000);
    } finally {
      await bersihkan();
    }
  });
});

describe('pengaturan sistem — ukuran gambar produk (Admin 6)', () => {
  test('halaman memuat pengaturan gambar + komisi + rekening; upload melebihi batas ditolak', async () => {
    if (!butuhDb()) return;
    const emailAdmin = emailUnik('admin-pengaturan');
    await buatUserTest(emailAdmin, 'admin', 'Admin Pengaturan');
    let fileKecil = null;
    try {
      const { cookie, token } = await login(emailAdmin, 'password123');
      const { status, html } = await getHtml('/admin/pengaturan-sistem', cookie);
      expect(status).toBe(200);
      expect(html).toContain('ukuran_gambar_maks_kb');
      expect(html).toContain('dimensi_gambar_maks_px');
      expect(html).toContain('komisi_per_item');
      expect(html).toContain('rekening_admin_bank');

      // Ubah batas jadi 100 KB (minimum yang diizinkan; nilai lama disimpan
      // untuk dikembalikan).
      const [lama] = await poolTest.execute(
        "SELECT nilai FROM pengaturan_sistem WHERE kunci = 'ukuran_gambar_maks_kb'"
      );
      const nilaiLama = lama.length > 0 ? lama[0].nilai : '2048';
      const simpan = await postForm('/admin/pengaturan-sistem', cookie, token, {
        komisi_per_item: '1000',
        batas_bayar_jam: '24',
        auto_selesai_hari: '3',
        harga_minimum_tambahan: '1000',
        potongan_poin_ditanggung: 'platform',
        rekening_admin_bank: 'BCA',
        rekening_admin_no: '111222333',
        rekening_admin_nama: 'Admin BumiKarya',
        ukuran_gambar_maks_kb: '100',
        dimensi_gambar_maks_px: '2000',
      });
      expect(simpan.status).toBe(302);
      const [baru] = await poolTest.execute(
        "SELECT nilai FROM pengaturan_sistem WHERE kunci = 'ukuran_gambar_maks_kb'"
      );
      expect(baru[0].nilai).toBe('100');
      const sesudah = await getHtml('/admin/pengaturan-sistem', cookie);
      expect(sesudah.html).toContain('value="100"');

      // Upload produk melebihi batas (150 KB > 100 KB) ditolak dengan pesan jelas.
      resetCacheBatasUkuran();
      const galat = await unggahLangsung(150 * 1024);
      expect(galat).toMatch(/Ukuran gambar maksimal 100 KB/);

      // Kembalikan batas 2048 KB; file kecil lolos.
      await poolTest.execute(
        "UPDATE pengaturan_sistem SET nilai = ? WHERE kunci = 'ukuran_gambar_maks_kb'",
        [nilaiLama]
      );
      resetCacheBatasUkuran();
      fileKecil = await unggahLangsung(100);
      expect(fileKecil).toBeTruthy();
      expect(fs.existsSync(fileKecil)).toBe(true);
    } finally {
      if (fileKecil) { try { fs.unlinkSync(fileKecil); } catch (err) { /* sudah terhapus */ } }
      try {
        await poolTest.execute(
          "UPDATE pengaturan_sistem SET nilai = '2048' WHERE kunci = 'ukuran_gambar_maks_kb'"
        );
      } catch (err) { /* abaikan */ }
      resetCacheBatasUkuran();
      await bersihkan();
    }
  });
});

// Panggil middleware uploadFotoProduk langsung dengan request multipart
// tiruan. Kembalikan pesan galat (string) bila ditolak, atau path file
// yang tersimpan bila diterima.
function unggahLangsung(ukuranByte) {
  return new Promise((resolve, reject) => {
    const boundary = '----testboundary1234';
    const isi = Buffer.alloc(ukuranByte, 0);
    const awal = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="foto"; filename="test.png"\r\n`
      + 'Content-Type: image/png\r\n\r\n'
    );
    const akhir = Buffer.from(`\r\n--${boundary}--\r\n`);
    const body = Buffer.concat([awal, isi, akhir]);
    const req = Readable.from([body]);
    req.headers = {
      'content-type': `multipart/form-data; boundary=${boundary}`,
      'content-length': String(body.length),
    };
    req.method = 'POST';
    uploadFotoProduk(req, {}, (err) => {
      if (err) return resolve(err.message || String(err));
      if (req.file && req.file.path) return resolve(req.file.path);
      return reject(new Error('Upload selesai tanpa file dan tanpa galat.'));
    });
  });
}

describe('pencairan dana — notifikasi otomatis (Admin 8)', () => {
  test('selesai mengirim notifikasi ke penjual; pencairan kedua ditolak; tombol kirim ulang ada', async () => {
    if (!butuhDb()) return;
    const emailAdmin = emailUnik('admin-cair');
    const emailPembeli = emailUnik('pembeli-cair');
    const emailPenjual = emailUnik('penjual-cair');
    const adminId = await buatUserTest(emailAdmin, 'admin', 'Admin Cair');
    const pembeliId = await buatUserTest(emailPembeli, 'warga', 'Pembeli Cair');
    const penjualId = await buatUserTest(emailPenjual, 'warga', 'Penjual Cair');
    const [bayar] = await poolTest.execute(
      `INSERT INTO pembayaran (kode_bayar, pembeli_id, total_tagihan, potongan_poin_rupiah, batas_bayar, status, diverifikasi_at)
       VALUES (?, ?, ?, 0, NOW() + INTERVAL 1 DAY, 'dana_ditahan', NOW())`,
      [`BMK-CAIR-${Date.now() % 100000}`, pembeliId, 50000]
    );
    t.pembayaran.push(bayar.insertId);
    const [pesanan] = await poolTest.execute(
      `INSERT INTO pesanan (pembeli_id, penjual_id, pembayaran_id, subtotal, total_bayar, jumlah_item, komisi_admin, dana_penjual, nomor_antrean, alamat_kirim, status, status_pencairan)
       VALUES (?, ?, ?, 50000, 50000, 1, 1000, 49000, 1, 'Jl. Test', 'selesai', 'siap_cair')`,
      [pembeliId, penjualId, bayar.insertId]
    );
    t.pesanan.push(pesanan.insertId);
    try {
      const { cookie, token } = await login(emailAdmin, 'password123');
      // Tandai selesai (multipart tanpa file bukti).
      const selesai = await postMultipart(`/admin/pencairan/${pesanan.insertId}/selesai`, cookie, token);
      expect(selesai.status).toBe(302);
      const [cair] = await poolTest.execute(
        'SELECT COUNT(*) AS n FROM pencairan WHERE pesanan_id = ?', [pesanan.insertId]
      );
      expect(Number(cair[0].n)).toBe(1);
      // Notifikasi otomatis terkirim ke penjual.
      const [n1] = await poolTest.execute(
        "SELECT judul, isi FROM notifikasi WHERE user_id = ? AND jenis = 'pencairan' ORDER BY id DESC",
        [penjualId]
      );
      expect(n1.length).toBe(1);
      expect(n1[0].judul).toMatch(/disalurkan/i);
      expect(n1[0].isi).toContain('49.000');
      expect(n1[0].isi).toContain(`pesanan #${pesanan.insertId}`);
      // Pencairan kedua ditolak (tetap 1 baris).
      const ulang = await postMultipart(`/admin/pencairan/${pesanan.insertId}/selesai`, cookie, token);
      expect(ulang.status).toBe(302);
      const [cair2] = await poolTest.execute(
        'SELECT COUNT(*) AS n FROM pencairan WHERE pesanan_id = ?', [pesanan.insertId]
      );
      expect(Number(cair2[0].n)).toBe(1);
      // Halaman pencairan menampilkan tombol kirim notifikasi ulang.
      const halaman = await getHtml('/admin/pencairan', cookie);
      expect(halaman.status).toBe(200);
      expect(halaman.html).toContain('Kirim notifikasi ke penjual');
      expect(halaman.html).toContain(`/admin/pencairan/${pesanan.insertId}/notifikasi`);
      // Kirim ulang notifikasi lewat tombol.
      const kirimUlang = await postForm(`/admin/pencairan/${pesanan.insertId}/notifikasi`, cookie, token);
      expect(kirimUlang.status).toBe(302);
      const [n2] = await poolTest.execute(
        "SELECT COUNT(*) AS n FROM notifikasi WHERE user_id = ? AND jenis = 'pencairan'",
        [penjualId]
      );
      expect(Number(n2[0].n)).toBe(2);
      void adminId;
    } finally {
      await bersihkan();
    }
  });
});

describe('review produk — notifikasi ke penjual (Pengguna 18)', () => {
  test('setuju mengirim notifikasi "Produk disetujui" ke penjual', async () => {
    if (!butuhDb()) return;
    const emailAdmin = emailUnik('admin-review2');
    const emailPenjual = emailUnik('penjual-review2');
    await buatUserTest(emailAdmin, 'admin', 'Admin Review2');
    const penjualId = await buatUserTest(emailPenjual, 'warga', 'Penjual Review2');
    const kategoriId = await buatKategoriTest();
    const produkId = await buatProdukTest(penjualId, kategoriId, { nama: 'Produk Notif Review', status: 'menunggu_review' });
    try {
      const { cookie, token } = await login(emailAdmin, 'password123');
      const setuju = await postForm(`/admin/review/${produkId}/setuju`, cookie, token);
      expect(setuju.status).toBe(302);
      const [p] = await poolTest.execute('SELECT status_review FROM produk WHERE id = ?', [produkId]);
      expect(p[0].status_review).toBe('disetujui');
      const [n] = await poolTest.execute(
        "SELECT judul, isi FROM notifikasi WHERE user_id = ? AND jenis = 'review_produk'",
        [penjualId]
      );
      expect(n.length).toBe(1);
      expect(n[0].judul).toMatch(/disetujui/i);
      expect(n[0].isi).toContain('Produk Notif Review');
    } finally {
      await bersihkan();
    }
  });
});

describe('nav admin — lonceng notifikasi + Pesan + Persetujuan Toko', () => {
  test('header menampilkan lonceng dengan badge + tautan /notifikasi, /pesan; Persetujuan Toko ada di dasbor admin', async () => {
    if (!butuhDb()) return;
    const emailAdmin = emailUnik('admin-nav');
    const emailPemilik = emailUnik('pemilik-nav');
    const adminId = await buatUserTest(emailAdmin, 'admin', 'Admin Nav');
    const pemilikId = await buatUserTest(emailPemilik, 'warga', 'Pemilik Nav');
    await buatTokoTest(pemilikId, { namaToko: 'Toko Nav', status: 'menunggu' });
    try {
      // Satu notifikasi belum dibaca untuk admin.
      await poolTest.execute(
        "INSERT INTO notifikasi (user_id, jenis, judul, isi) VALUES (?, 'pesanan_baru', 'Pesanan baru', 'Ada pesanan baru.')",
        [adminId]
      );
      const { cookie } = await login(emailAdmin, 'password123');
      const { status, html } = await getHtml('/admin/laporan', cookie);
      expect(status).toBe(200);
      expect(html).toContain('href="/notifikasi"');
      expect(html).toContain('href="/pesan"');
      // Badge lonceng = 1 belum dibaca (SVG lonceng ~330 karakter, jadi
      // jendela harus lebih lebar dari 300).
      expect(html).toMatch(/Notifikasi[\s\S]{0,600}?>1</);
      // (Revisi 4, Admin 7) Menu sekunder di bawah judul sudah dihapus:
      // Persetujuan Toko kini dijangkau dari kartu di dasbor admin, dan
      // halaman /admin/toko menampilkan toko yang menunggu.
      expect(html).not.toContain('Persetujuan Toko');
      const dasbor = await getHtml('/admin', cookie);
      expect(dasbor.status).toBe(200);
      expect(dasbor.html).toContain('Persetujuan Toko');
      expect(dasbor.html).toContain('href="/admin/toko"');
      const toko = await getHtml('/admin/toko', cookie);
      expect(toko.status).toBe(200);
      expect(toko.html).toContain('Toko Nav');
    } finally {
      await bersihkan();
    }
  });
});
