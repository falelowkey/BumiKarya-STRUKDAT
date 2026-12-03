// Test revisi 2 — peta Ketintang + daftar pengepul (PROMPT_REVISI2:
// Pengguna 1, 2, 3, 5, 6, 11 dan Admin 9).
//
// Bagian murni (baca file sebagai teks) selalu jalan. Bagian HTTP butuh
// database `bumikarya_test` (schema saja — baris wilayah seed yang
// dibutuhkan pendaftaran pengepul dipastikan oleh test sendiri lewat
// INSERT IGNORE) dan dilewati dengan pesan jelas bila belum tersedia —
// mengikuti pola tests/admin_escrow.test.js.
//
// HTTP memakai fetch bawaan Node (tanpa supertest — supertest tidak ada di
// package.json dan package.json tidak boleh diubah) ke aplikasi Express yang
// dijalankan di port acak dengan DB_NAME=bumikarya_test.
//
// Menjalankan:
//   DB_HOST=127.0.0.1 DB_USER=bumikarya DB_PASSWORD=<redacted> npx jest tests/revisi2_peta.test.js
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcryptjs = require('bcryptjs');
// Muat .env proyek supaya DB_PASSWORD tersedia tanpa harus diekspor manual
// (dotenv tidak menimpa variabel lingkungan yang sudah diset).
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const ROOT = path.join(__dirname, '..');

function bacaFile(relatif) {
  return fs.readFileSync(path.join(ROOT, relatif), 'utf8');
}

// ---------------------------------------------------------------------------
// Test murni (tanpa database): konfigurasi peta di public/js/peta.js.
// ---------------------------------------------------------------------------
describe('konfigurasi peta Ketintang (public/js/peta.js)', () => {
  const js = bacaFile('public/js/peta.js');

  test('pusat peta di Ketintang (-7.3135, 112.7265), zoom 15', () => {
    expect(js).toContain('-7.3135');
    expect(js).toContain('112.7265');
    expect(js).toMatch(/setView\(pusat,\s*15\)/);
  });

  test('peta dibatasi ke kotak Surabaya Selatan (maxBounds + viscosity)', () => {
    expect(js).toContain('maxBounds');
    expect(js).toContain('-7.36');
    expect(js).toContain('-7.28');
    expect(js).toContain('112.68');
    expect(js).toContain('112.77');
    expect(js).toMatch(/maxBoundsViscosity\s*:\s*1\.0/);
    expect(js).toMatch(/minZoom\s*:\s*13/);
    expect(js).toMatch(/maxZoom\s*:\s*18/);
  });

  test('daftar 7 daerah Surabaya Selatan dengan nama + koordinat', () => {
    const daerah = [
      ['Ketintang', '-7.3135', '112.7265'],
      ['Gayungan', '-7.3220', '112.7250'],
      ['Wonocolo', '-7.3080', '112.7400'],
      ['Jemursari', '-7.3227', '112.7387'],
      ['Pagesangan', '-7.3341', '112.7106'],
      ['Bendul Merisi', '-7.3088', '112.7422'],
      ['Margorejo', '-7.3126', '112.7359'],
    ];
    for (const [nama, lat, lng] of daerah) {
      expect(js).toContain(nama);
      expect(js).toContain(lat);
      expect(js).toContain(lng);
    }
    // Memilih daerah menggeser peta (zoom 15).
    expect(js).toMatch(/pilih-daerah/);
    expect(js).toMatch(/setView\(\[d\.lat, d\.lng\], 15\)/);
  });

  test('marker dibedakan: lokasi saya biru, pengepul hijau', () => {
    expect(js).toMatch(/penanda-biru|ikonSaya/);
    expect(js).toMatch(/penanda-hijau|ikonPengepul/);
    expect(js).toContain('divIcon');
  });

  test('geolocation gagal tetap menampilkan peta + pesan lokasi tidak diketahui', () => {
    expect(js).toContain('Lokasi tidak diketahui');
  });

  test('popup pengepul berisi tombol Kirim Pesan (POST /pesan/pengepul/:id) dan Setorkan', () => {
    expect(js).toContain('Kirim Pesan');
    expect(js).toContain('/pesan/pengepul/');
    expect(js).toContain('Setorkan');
    expect(js).toContain('/warga/setoran/baru?pengepul_id=');
  });

  test('tetap memakai Leaflet + OpenStreetMap', () => {
    expect(js).toContain('L.map');
    expect(js).toContain('tile.openstreetmap.org');
  });
});

describe('template halaman peta (views/peta.ejs)', () => {
  const ejs = bacaFile('views/peta.ejs');

  test('dropdown Pilih daerah dengan Semua daerah terpilih sebagai default', () => {
    expect(ejs).toContain('Pilih daerah');
    expect(ejs).toContain('id="pilih-daerah"');
    expect(ejs).toMatch(/value="semua" selected/);
    expect(ejs).toContain('Semua daerah');
    for (const nama of ['Ketintang', 'Gayungan', 'Wonocolo', 'Jemursari', 'Pagesangan', 'Bendul Merisi', 'Margorejo']) {
      expect(ejs).toContain(nama);
    }
  });

  test('legenda: Lokasi saya (biru) dan Pengepul (hijau)', () => {
    expect(ejs).toContain('Legenda');
    expect(ejs).toContain('Lokasi saya');
    expect(ejs).toContain('Pengepul');
  });

  test('tautan Daftar sebagai Pengepul dihapus dari halaman peta (route daftar tetap ada)', () => {
    expect(ejs).not.toContain('Daftar sebagai Pengepul');
    expect(ejs).not.toContain('/pengepul/daftar');
    // Form pendaftaran pengepul sendiri tetap ada.
    expect(bacaFile('views/pengepul/daftar.ejs')).toContain('nama_usaha');
  });
});

describe('form daftar pengepul (views/pengepul/daftar.ejs + public/js/daftar-pengepul.js)', () => {
  test('form berisi nama usaha, nomor HP, alamat autocomplete, lat/lng tersembunyi', () => {
    const ejs = bacaFile('views/pengepul/daftar.ejs');
    expect(ejs).toContain('nama_usaha');
    expect(ejs).toContain('no_wa');
    expect(ejs).toContain('Nomor HP');
    expect(ejs).toContain('id="alamat"');
    expect(ejs).toContain('id="saran-alamat"');
    expect(ejs).toContain('id="peta-mini"');
    expect(ejs).toContain('name="lat"');
    expect(ejs).toContain('name="lng"');
    expect(ejs).toContain('/pengepul/daftar');
  });

  test('autocomplete alamat memakai Nominatim + pratinjau peta Leaflet', () => {
    const js = bacaFile('public/js/daftar-pengepul.js');
    expect(js).toContain('nominatim.openstreetmap.org/search');
    expect(js).toContain('peta-mini');
    expect(js).toContain('saran-alamat');
  });
});

describe('peta admin (views/admin/peta.ejs)', () => {
  test('bagian daftar pengepul terdaftar memakai variabel daftarPengepul', () => {
    const ejs = bacaFile('views/admin/peta.ejs');
    expect(ejs).toContain('Daftar Pengepul Terdaftar');
    expect(ejs).toContain('daftarPengepul');
    expect(ejs).toContain('Menunggu verifikasi');
    expect(ejs).toContain('Terverifikasi');
    expect(ejs).toContain('Nomor HP');
  });
});

// ---------------------------------------------------------------------------
// Test HTTP + database (butuh bumikarya_test).
// ---------------------------------------------------------------------------
let poolTest = null;
let dbTersedia = false;
let app = null;
let server = null;
let baseUrl = '';

beforeAll(async () => {
  try {
    poolTest = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME_TEST || 'bumikarya_test',
      connectionLimit: 4,
    });
    await poolTest.execute('SELECT 1 FROM users LIMIT 1');
    await poolTest.execute('SELECT 1 FROM pengepul LIMIT 1');
    await poolTest.execute('SELECT 1 FROM wilayah LIMIT 1');
    dbTersedia = true;
  } catch (err) {
    dbTersedia = false;
    console.warn(
      'SKIP test HTTP/database: database bumikarya_test tidak tersedia: ' + err.message
    );
  }
  if (!dbTersedia) return;
  // Arahkan aplikasi ke database test SEBELUM require (dotenv tidak menimpa
  // variabel lingkungan yang sudah diset).
  process.env.DB_NAME = process.env.DB_NAME_TEST || 'bumikarya_test';
  process.env.DB_HOST = process.env.DB_HOST || 'localhost';
  process.env.DB_USER = process.env.DB_USER || 'root';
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
  if (poolTest) await poolTest.end();
  // Tutup pool aplikasi juga supaya Jest bisa keluar (bukan menggantung).
  if (app) {
    try {
      const { pool } = require('../src/db');
      await pool.end();
    } catch (err) { /* abaikan */ }
  }
});

function butuhDb() {
  if (!dbTersedia) {
    console.warn('DILEWATI: butuh database bumikarya_test yang belum tersedia.');
    return false;
  }
  return true;
}

// Wadah cookie sederhana untuk fetch (sesi + CSRF).
class Jar {
  constructor() { this.cookies = {}; }
  simpan(res) {
    const mentah = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const c of mentah) {
      const [pasangan] = c.split(';');
      const i = pasangan.indexOf('=');
      if (i > 0) this.cookies[pasangan.slice(0, i).trim()] = pasangan.slice(i + 1).trim();
    }
  }
  header() {
    return Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

async function ambil(jar, url, opsi = {}) {
  const res = await fetch(baseUrl + url, {
    redirect: 'manual',
    ...opsi,
    headers: { Cookie: jar.header(), ...(opsi.headers || {}) },
  });
  jar.simpan(res);
  return res;
}

function ambilTokenCsrf(html) {
  const m = html.match(/name="_csrf"\s+value="([^"]+)"/);
  return m ? m[1] : null;
}

async function buatUserTest(email, role) {
  const hash = await bcryptjs.hash('password123', 10);
  const [hasil] = await poolTest.execute(
    'INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [`Pengguna Test ${role}`, email, hash, role]
  );
  return hasil.insertId;
}

async function hapusUserTest(id) {
  await poolTest.execute('DELETE FROM pengepul WHERE user_id = ?', [id]);
  await poolTest.execute('DELETE FROM users WHERE id = ?', [id]);
}

async function login(jar, email, password = 'password123') {
  const halaman = await ambil(jar, '/login');
  const token = ambilTokenCsrf(await halaman.text());
  expect(token).toBeTruthy();
  const res = await ambil(jar, '/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password, _csrf: token }),
  });
  expect(res.status).toBe(302);
  return res;
}

describe('halaman /peta (HTTP)', () => {
  test('GET /peta 200 + mengandung dropdown daerah, legenda, dan filter daerah', async () => {
    if (!butuhDb()) return;
    const jar = new Jar();
    const res = await ambil(jar, '/peta');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Pilih daerah');
    expect(html).toContain('Ketintang');
    expect(html).toContain('Legenda');
    expect(html).toContain('Lokasi saya');
    // (Revisi 4, Pengguna 5 & Admin 4) Filter daerah + tautan daftar dihapus.
    expect(html).toContain('Semua daerah');
    expect(html).toContain('data-wilayah="ketintang"');
    expect(html).toContain('id="pesan-kosong-daerah"');
    expect(html).not.toContain('Daftar sebagai Pengepul');
  }, 30000);
});

describe('daftar sebagai pengepul (HTTP)', () => {
  const emailWarga = `warga-peta-${Date.now()}@test.local`;
  const emailAdmin = `admin-peta-${Date.now()}@test.local`;
  const namaUsaha = `Usaha Test Peta ${Date.now()}`;
  let wargaId = null;
  let adminId = null;
  let pengepulId = null;

  // Pastikan rantai wilayah seed ada: pendaftaran pengepul memakai
  // cariWilayahKetintang() (SELECT id FROM wilayah WHERE nama='Ketintang').
  // Tanpa baris ini, POST data lengkap gagal 400 — test harus mandiri dan
  // tidak bergantung pada seed di bumikarya_test (yang hanya berisi schema).
  beforeAll(async () => {
    if (!dbTersedia) return;
    await poolTest.execute(
      "INSERT IGNORE INTO wilayah (id, parent_id, nama, tingkat) VALUES (1, NULL, 'Surabaya', 'kota'), (2, 1, 'Wonocolo', 'kecamatan'), (3, 2, 'Ketintang', 'kelurahan')"
    );
  });

  afterAll(async () => {
    if (!dbTersedia) return;
    if (pengepulId) await poolTest.execute('DELETE FROM pengepul WHERE id = ?', [pengepulId]).catch(() => {});
    if (wargaId) await hapusUserTest(wargaId).catch(() => {});
    if (adminId) await hapusUserTest(adminId).catch(() => {});
  });

  test('GET /pengepul/daftar tanpa login dialihkan ke /login', async () => {
    if (!butuhDb()) return;
    const jar = new Jar();
    const res = await ambil(jar, '/pengepul/daftar');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toContain('/login');
  }, 30000);

  test('POST /pengepul/daftar tanpa login (dengan token CSRF sesi anonim) dialihkan ke /login', async () => {
    if (!butuhDb()) return;
    const jar = new Jar();
    const halaman = await ambil(jar, '/login');
    const token = ambilTokenCsrf(await halaman.text());
    const res = await ambil(jar, '/pengepul/daftar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ nama_usaha: 'X', _csrf: token }),
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toContain('/login');
  }, 30000);

  test('login warga: GET /pengepul/daftar 200 + form lengkap', async () => {
    if (!butuhDb()) return;
    wargaId = await buatUserTest(emailWarga, 'warga');
    const jar = new Jar();
    await login(jar, emailWarga);
    const res = await ambil(jar, '/pengepul/daftar');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Nama usaha');
    expect(html).toContain('Nomor HP');
    expect(html).toContain('Alamat usaha');
    expect(html).toContain('peta-mini');
  }, 30000);

  test('POST tanpa lat/lng gagal dengan pesan jelas (400)', async () => {
    if (!butuhDb()) return;
    const jar = new Jar();
    await login(jar, emailWarga);
    const halaman = await ambil(jar, '/pengepul/daftar');
    const token = ambilTokenCsrf(await halaman.text());
    expect(token).toBeTruthy();
    const res = await ambil(jar, '/pengepul/daftar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        nama_usaha: namaUsaha,
        no_wa: '081234567890',
        alamat: 'Jl. Ketintang No. 99, Surabaya',
        jam_buka: '08.00-17.00',
        _csrf: token,
      }),
    });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toMatch(/lintang|lokasi/i);
    const [baris] = await poolTest.execute('SELECT id FROM pengepul WHERE nama_usaha = ?', [namaUsaha]);
    expect(baris.length).toBe(0);
  }, 30000);

  test('POST data lengkap: tersimpan terverifikasi=0, wilayah Ketintang, role tetap warga', async () => {
    if (!butuhDb()) return;
    const jar = new Jar();
    await login(jar, emailWarga);
    const halaman = await ambil(jar, '/pengepul/daftar');
    const token = ambilTokenCsrf(await halaman.text());
    const res = await ambil(jar, '/pengepul/daftar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        nama_usaha: namaUsaha,
        no_wa: '081234567890',
        alamat: 'Jl. Ketintang No. 99, Surabaya',
        jam_buka: '08.00-17.00',
        lat: '-7.3135',
        lng: '112.7265',
        _csrf: token,
      }),
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toContain('/peta');
    const [baris] = await poolTest.execute(
      'SELECT p.*, w.nama AS wilayah_nama FROM pengepul p JOIN wilayah w ON w.id = p.wilayah_id WHERE p.nama_usaha = ?',
      [namaUsaha]
    );
    expect(baris.length).toBe(1);
    pengepulId = baris[0].id;
    expect(Number(baris[0].terverifikasi)).toBe(0);
    expect(Number(baris[0].user_id)).toBe(wargaId);
    expect(baris[0].wilayah_nama).toBe('Ketintang');
    const [pengguna] = await poolTest.execute('SELECT role FROM users WHERE id = ?', [wargaId]);
    expect(pengguna[0].role).toBe('warga');
  }, 30000);

  test('pengepul baru BELUM muncul di /peta sebelum diverifikasi admin', async () => {
    if (!butuhDb()) return;
    const jar = new Jar();
    const res = await ambil(jar, '/peta');
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain(namaUsaha);
  }, 30000);

  test('setelah admin memverifikasi, pengepul muncul di /peta', async () => {
    if (!butuhDb()) return;
    adminId = await buatUserTest(emailAdmin, 'admin');
    const jar = new Jar();
    await login(jar, emailAdmin);
    const halaman = await ambil(jar, '/admin/pengepul');
    const token = ambilTokenCsrf(await halaman.text());
    expect(token).toBeTruthy();
    const res = await ambil(jar, `/admin/pengepul/${pengepulId}/verifikasi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ terverifikasi: '1', _csrf: token }),
    });
    expect([200, 302]).toContain(res.status);
    const peta = await ambil(new Jar(), '/peta');
    expect(peta.status).toBe(200);
    expect(await peta.text()).toContain(namaUsaha);
  }, 30000);
});
