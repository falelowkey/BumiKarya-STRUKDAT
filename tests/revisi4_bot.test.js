// Test Revisi 4, Pengguna 9 (bot Hubungi Admin) & Admin 8 (label peran).
// Test murni (tanpa database): selalu jalan.
// Pola mengikuti tests/admin_escrow.test.js: test database DILEWATI
// dengan pesan jelas bila database `bumikarya_test` belum tersedia.
process.env.DB_NAME = process.env.DB_NAME_TEST || 'bumikarya_test';

const mysql = require('mysql2/promise');
const { balasanBot, labelPeran, cariBotId, EMAIL_BOT } = require('../src/services/bot');
const { kirimPesan, dapatkanAtauBuatRoom, daftarPesan } = require('../src/services/pesan');

let poolTest = null;
let dbTersedia = false;

beforeAll(async () => {
  try {
    poolTest = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      user: process.env.DB_USER || 'bumikarya',
      password: process.env.DB_PASSWORD || 'bumikarya_dev',
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 2,
    });
    await poolTest.query('SELECT 1');
    const [t] = await poolTest.query("SHOW TABLES LIKE 'pesan'");
    const [u] = await poolTest.query("SHOW TABLES LIKE 'users'");
    dbTersedia = t.length > 0 && u.length > 0;
  } catch (err) {
    dbTersedia = false;
  }
});

afterAll(async () => {
  if (poolTest) await poolTest.end();
});

describe('balasanBot (fungsi murni)', () => {
  test('salam dibalas sapaan + tawaran bantuan', () => {
    const j = balasanBot('Halo');
    expect(j).toMatch(/Halo! Saya Bot BumiKarya/);
    expect(j).toMatch(/cara setor/);
  });
  test('jam buka dijawab dengan arahan ke peta pengepul', () => {
    expect(balasanBot('Jam buka pengepul jam berapa?')).toMatch(/Peta Pengepul/);
  });
  test('cara setor dijawab langkah-langkahnya', () => {
    const j = balasanBot('Bagaimana cara setor barang bekas?');
    expect(j).toMatch(/Peta Pengepul/);
    expect(j).toMatch(/10 poin/);
  });
  test('cara beli dijawab langkah-langkahnya', () => {
    const j = balasanBot('Cara beli bagaimana?');
    expect(j).toMatch(/Katalog/);
    expect(j).toMatch(/Keranjang/);
  });
  test('cara jual / buka toko dijawab', () => {
    const j = balasanBot('Saya mau buka toko, bagaimana caranya?');
    expect(j).toMatch(/Toko Saya/);
    expect(j).toMatch(/persetujuan admin/);
  });
  test('status pesanan dijawab dengan arahan ke Pesanan Saya', () => {
    const j = balasanBot('Status pesanan saya bagaimana?');
    expect(j).toMatch(/Pesanan Saya/);
  });
  test('pembayaran dijawab dengan rekening admin + bukti', () => {
    const j = balasanBot('Bagaimana cara bayar?');
    expect(j).toMatch(/rekening admin/);
    expect(j).toMatch(/bukti/);
  });
  test('poin / kupon dijawab dengan aturan poin', () => {
    const j = balasanBot('Poin saya bisa dipakai untuk apa?');
    expect(j).toMatch(/10 poin/);
    expect(j).toMatch(/Rp100/);
  });
  test('terima kasih dibalas sama-sama', () => {
    expect(balasanBot('Terima kasih banyak!')).toMatch(/Sama-sama/);
  });
  test('pesan tanpa kata kunci memakai jawaban fallback (teruskan ke admin)', () => {
    const j = balasanBot('Apakah ada promo khusus minggu ini?');
    expect(j).toMatch(/diteruskan ke admin/);
  });
  test('pesan kosong tidak dibalas (null)', () => {
    expect(balasanBot('   ')).toBeNull();
    expect(balasanBot('')).toBeNull();
  });
  test('jawaban bot tidak memakai istilah teknis', () => {
    const contoh = [
      'Halo', 'Jam buka?', 'Cara setor?', 'Cara beli?', 'Buka toko?',
      'Status pesanan?', 'Cara bayar?', 'Poin?', 'Terima kasih', 'xyz',
    ];
    const istilahTerlarang = ['database', 'server', 'API', 'endpoint', 'SQL', 'MySQL', 'backend', 'frontend'];
    for (const c of contoh) {
      const j = balasanBot(c) || '';
      for (const kata of istilahTerlarang) {
        expect(j.toLowerCase()).not.toContain(kata.toLowerCase());
      }
    }
  });
});

describe('labelPeran (fungsi murni)', () => {
  test('pengguna = Pengguna, admin = Admin, pengepul = Pengepul, bot = Bot', () => {
    expect(labelPeran({ peran_pengirim: 'warga' })).toBe('Pengguna');
    expect(labelPeran({ peran_pengirim: 'admin' })).toBe('Admin');
    expect(labelPeran({ peran_pengirim: 'pengepul' })).toBe('Pengepul');
    expect(labelPeran({ peran_pengirim: 'warga', email: EMAIL_BOT })).toBe('Bot');
    expect(labelPeran(null)).toBe('Pengguna');
  });
});

describe('bot di database (butuh bumikarya_test + migrasi 004)', () => {
  test('akun bot ada dan pesannya berlabel Bot', async () => {
    if (!dbTersedia || !poolTest) {
      console.warn('DILEWATI: butuh database bumikarya_test + migrasi 004.');
      return;
    }
    const botId = await cariBotId(poolTest);
    expect(botId).not.toBeNull();
    // Buat room uji admin (warga1 id 2 <-> admin id 1) bila belum ada.
    const room = await dapatkanAtauBuatRoom(poolTest, 2, 1, 'admin-test-revisi4');
    // Simulasikan pesan pengguna + balasan bot seperti route lakukan.
    const isiPengguna = 'Halo, bagaimana cara setor?';
    await kirimPesan(poolTest, room.id, 2, isiPengguna);
    const balasan = balasanBot(isiPengguna);
    expect(balasan).toBeTruthy();
    await kirimPesan(poolTest, room.id, botId, balasan);
    const daftar = await daftarPesan(poolTest, room.id, 10);
    const pesanBot = daftar.find((p) => Number(p.pengirim_id) === Number(botId));
    expect(pesanBot).toBeDefined();
    expect(labelPeran(pesanBot)).toBe('Bot');
    expect(pesanBot.email_pengirim).toBe(EMAIL_BOT);
    // Bersihkan room uji.
    await poolTest.execute('DELETE FROM pesan WHERE room_id = ?', [room.id]);
    await poolTest.execute('DELETE FROM pesan_room WHERE id = ?', [room.id]);
  });
});

// Menu hamburger (Revisi 4, tambahan): navigasi memakai drawer garis tiga.
const fs = require('fs');
const path = require('path');
function bacaTemplate(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

describe('menu hamburger (template header)', () => {
  const header = bacaTemplate('views/partials/header.ejs');
  test('tombol hamburger + drawer tersembunyi sebagai default', () => {
    expect(header).toContain('id="tombol-menu"');
    expect(header).toContain('id="menu-navigasi"');
    expect(header).toContain('-translate-x-full');
    expect(header).toContain('aria-expanded="false"');
    expect(header).toContain('id="latar-menu"');
  });
  test('semua tautan navigasi ada di dalam drawer, per peran', () => {
    const drawer = (header.match(/<aside id="menu-navigasi"[\s\S]*?<\/aside>/) || [''])[0];
    expect(drawer).toContain('href="/katalog"');
    expect(drawer).toContain('href="/peta"');
    expect(drawer).toContain('href="/warga/dasbor"');
    expect(drawer).toContain('href="/keranjang"');
    expect(drawer).toContain('href="/warga/poin"');
    expect(drawer).toContain('href="/warga/toko"');
    expect(drawer).toContain('href="/warga/setoran"');
    expect(drawer).toContain('href="/pengepul/dasbor"');
    expect(drawer).toContain('href="/pengepul/harga"');
    expect(drawer).toContain('href="/admin/dasbor"');
  });
  test('logo, lonceng, dan avatar tetap di header (di luar drawer)', () => {
    const sebelumDrawer = header.split('<aside id="menu-navigasi"')[0];
    expect(sebelumDrawer).toContain('/images/logo-bumikarya.png');
    expect(sebelumDrawer).toContain('aria-label="Notifikasi"');
    expect(sebelumDrawer).toContain('href="/profil"');
  });
});
