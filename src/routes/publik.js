// Route publik: beranda, katalog, detail produk, dan peta pengepul.
const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { muatPohonKategori, kategoriKeDropdown } = require('../services/pohon');
const { muatGraph, pengepulTerdekat, ruteKePengepul } = require('../services/peta');
const { catatAktivitas, muatStackAktivitas } = require('../services/riwayat');

// Modul fungsi rekursif (milik subagent struktur data). Dipakai bila tersedia;
// bila belum ada, route memakai cadangan lokal yang setara.
let recursion = {};
try {
  recursion = require('../utils/recursion');
} catch (err) {
  recursion = {};
}

// Bangun pohon polos { id, nama, children } dari baris database.
// Bentuk ini yang dipakai fungsi rekursif di utils/recursion.js
// (hitungProdukPerKategori, renderMenuKategori, ...), karena simpul Tree
// hanya menyimpan nama sehingga id tidak tersedia dari pohon itu sendiri.
function bangunNodeDariBaris(baris) {
  const nodePerId = new Map();
  for (const b of baris) nodePerId.set(b.id, { id: b.id, nama: b.nama, children: [] });
  const akar = [];
  for (const b of baris) {
    const node = nodePerId.get(b.id);
    if (b.parent_id === null || b.parent_id === undefined) {
      akar.push(node);
    } else {
      const induk = nodePerId.get(b.parent_id);
      if (induk) induk.children.push(node);
      else akar.push(node); // induk tidak ditemukan: perlakukan sebagai akar
    }
  }
  return { akar, nodePerId };
}

// Hitung jumlah produk di tiap kategori beserta turunannya.
// Memakai fungsi rekursif hitungProdukPerKategori dari utils/recursion.js
// (satu panggilan per simpul, hasilnya dikumpulkan per id kategori);
// bila fungsi itu belum ada, pakai penjumlahan rekursif lokal.
function hitungProdukPerKategori(tree, hitungLangsung) {
  const baris = (tree && tree._baris) || [];
  const hasil = {};
  if (baris.length === 0) return hasil;
  const { nodePerId } = bangunNodeDariBaris(baris);
  if (typeof recursion.hitungProdukPerKategori === 'function') {
    for (const [id, node] of nodePerId) {
      hasil[id] = recursion.hitungProdukPerKategori(node, hitungLangsung);
    }
    return hasil;
  }
  // Cadangan: jumlahkan hitungan anak ke induk secara rekursif.
  const anakDari = new Map();
  for (const b of baris) {
    const kunci = b.parent_id === null ? null : b.parent_id;
    if (!anakDari.has(kunci)) anakDari.set(kunci, []);
    anakDari.get(kunci).push(b.id);
  }
  const hitung = (id) => {
    let total = hitungLangsung[id] || 0;
    for (const anak of anakDari.get(id) || []) total += hitung(anak);
    hasil[id] = total;
    return total;
  };
  for (const b of baris) if (b.parent_id === null) hitung(b.id);
  return hasil;
}

// Kumpulkan id kategori beserta semua turunannya (untuk filter katalog).
function idKategoriDanTurunan(tree, kategoriId) {
  const baris = (tree && tree._baris) || [];
  const anakDari = new Map();
  for (const b of baris) {
    const kunci = b.parent_id === null ? null : b.parent_id;
    if (!anakDari.has(kunci)) anakDari.set(kunci, []);
    anakDari.get(kunci).push(b.id);
  }
  const hasil = [Number(kategoriId)];
  const telusuri = (id) => {
    for (const anak of anakDari.get(id) || []) {
      hasil.push(anak);
      telusuri(anak);
    }
  };
  telusuri(Number(kategoriId));
  return hasil;
}

// (Revisi 2, Pengguna 15/19) Apakah kolom produk.disetujui_at sudah ada?
// Kolom dibuat di migrasi 003; bila belum ada, urutan memakai created_at.
async function adaKolomDisetujui(sumber) {
  try {
    const [baris] = await sumber.execute("SHOW COLUMNS FROM produk LIKE 'disetujui_at'");
    return baris.length > 0;
  } catch (err) {
    return false;
  }
}

// Klausa ORDER BY "persetujuan admin terbaru dulu"; bila disetujui_at NULL
// (mis. produk contoh dari seed lama) atau kolom belum ada, pakai created_at.
function urutanPersetujuanTerbaru(punyaKolom) {
  return punyaKolom
    ? 'ORDER BY COALESCE(p.disetujui_at, p.created_at) DESC, p.created_at DESC'
    : 'ORDER BY p.created_at DESC';
}

// GET / — beranda: produk terbaru, angka aktivitas, total pengguna.
// (Revisi 4, Pengguna 1+2 & Admin 1) Kartu statistik: pesanan masuk dan
// poin yang dikumpulkan pengguna; untuk admin, kartu pertama diganti
// jumlah penjual terdaftar yang mengeklik ke Data Penjual.
router.get('/', async (req, res, next) => {
  try {
    const punyaDisetujuiAt = await adaKolomDisetujui(pool);
    const [produk] = await pool.execute(
      `SELECT p.id, p.nama, p.harga, p.foto, p.bahan_bekas, k.nama AS nama_kategori
         FROM produk p JOIN kategori k ON k.id = p.kategori_id
        WHERE p.aktif = 1 AND p.status_review = 'disetujui' ${urutanPersetujuanTerbaru(punyaDisetujuiAt)} LIMIT 8`
    );
    const [kg] = await pool.execute(
      "SELECT COALESCE(SUM(total_berat_kg), 0) AS total FROM setoran WHERE status = 'selesai'"
    );
    const [pengguna] = await pool.execute("SELECT COUNT(*) AS total FROM users WHERE email <> 'bot@bumikarya.id'");
    const [jumlahProduk] = await pool.execute("SELECT COUNT(*) AS total FROM produk WHERE aktif = 1 AND status_review = 'disetujui'");
    const [pesanan] = await pool.execute('SELECT COUNT(*) AS total FROM pesanan');
    const [poin] = await pool.execute("SELECT COALESCE(SUM(saldo_poin), 0) AS total FROM users WHERE email <> 'bot@bumikarya.id'");
    // Jumlah penjual terdaftar = toko yang sudah disetujui (definisi yang
    // sama dengan dasbor admin); bila tabel toko belum ada, fallback ke
    // pengguna yang pernah mengunggah produk.
    let totalPenjual = 0;
    try {
      const [t] = await pool.execute(
        "SELECT COALESCE(SUM(CASE WHEN status = 'disetujui' THEN 1 ELSE 0 END), 0) AS disetujui FROM toko"
      );
      totalPenjual = Number(t[0].disetujui);
    } catch (err) {
      try {
        const [p] = await pool.execute('SELECT COUNT(DISTINCT penjual_id) AS total FROM produk');
        totalPenjual = Number(p[0].total);
      } catch (err2) { /* tetap 0 */ }
    }
    return res.render('index', {
      judul: 'BumiKarya — Dari barang bekas, jadi karya dan poin',
      produkUnggulan: produk,
      totalKg: Number(kg[0].total),
      totalPengguna: Number(pengguna[0].total),
      totalProduk: Number(jumlahProduk[0].total),
      totalPesanan: Number(pesanan[0].total),
      totalPoinPengguna: Number(poin[0].total),
      totalPenjual,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /katalog — cari (q) dan filter kategori; hitung produk per kategori.
router.get('/katalog', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const kategoriId = req.query.kategori ? Number(req.query.kategori) : null;
    const tree = await muatPohonKategori(pool, 'kerajinan');
    const dropdown = kategoriKeDropdown(tree);

    let sql = `SELECT p.id, p.nama, p.harga, p.foto, p.bahan_bekas, p.stok,
                      k.nama AS nama_kategori
                 FROM produk p JOIN kategori k ON k.id = p.kategori_id
                WHERE p.aktif = 1 AND p.status_review = 'disetujui'`;
    const params = [];
    if (q) {
      sql += ' AND (p.nama LIKE ? OR p.deskripsi LIKE ?)';
      params.push(`%${q}%`, `%${q}%`);
    }
    if (kategoriId) {
      const ids = idKategoriDanTurunan(tree, kategoriId);
      sql += ` AND p.kategori_id IN (${ids.map(() => '?').join(',')})`;
      params.push(...ids);
    }
    // (Revisi 2, Pengguna 15) Tampilan awal diurutkan dari waktu persetujuan
    // admin terbaru; filter kategori tetap berfungsi (termasuk turunan).
    sql += ` ${urutanPersetujuanTerbaru(await adaKolomDisetujui(pool))}`;
    const [produk] = await pool.execute(sql, params);

    // Jumlah produk langsung per kategori, lalu digulung ke induk (rekursif).
    const [hitungan] = await pool.execute(
      `SELECT kategori_id, COUNT(*) AS jumlah FROM produk WHERE aktif = 1 AND status_review = 'disetujui' GROUP BY kategori_id`
    );
    const hitungLangsung = {};
    for (const h of hitungan) hitungLangsung[h.kategori_id] = Number(h.jumlah);
    const jumlahPerKategori = hitungProdukPerKategori(tree, hitungLangsung);

    // Menu kategori bertingkat (HTML) untuk ditampilkan di atas katalog.
    let menuKategoriHtml = '';
    if (typeof recursion.renderMenuKategori === 'function') {
      try {
        const { akar } = bangunNodeDariBaris(tree._baris || []);
        menuKategoriHtml = `<ul>${akar.map((n) => recursion.renderMenuKategori(n)).join('')}</ul>`;
      } catch (err) { menuKategoriHtml = ''; }
    }

    return res.render('katalog', {
      judul: 'Katalog Kerajinan — BumiKarya',
      produk,
      q,
      kategoriId,
      kategoriTerpilih: kategoriId,
      daftarKategori: dropdown,
      kategoriDropdown: dropdown,
      kategoriTree: menuKategoriHtml,
      jumlahPerKategori,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /produk/:id — detail produk + "terakhir dilihat" dari riwayat aktivitas.
router.get('/produk/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [baris] = await pool.execute(
      `SELECT p.*, k.nama AS nama_kategori, u.nama AS nama_penjual, u.no_wa
         FROM produk p
         JOIN kategori k ON k.id = p.kategori_id
         JOIN users u ON u.id = p.penjual_id
        WHERE p.id = ? AND p.aktif = 1 AND p.status_review = 'disetujui'`,
      [id]
    );
    if (baris.length === 0) {
      return res.status(404).render('error', {
        judul: 'Produk Tidak Ditemukan',
        status: 404,
        kode: 404,
        pesan: 'Produk yang Anda cari tidak ada atau sudah tidak aktif.',
      });
    }
    const produk = baris[0];

    // Breadcrumb kategori: nama dari kategori akar sampai kategori produk.
    const breadcrumb = [];
    try {
      let katId = produk.kategori_id;
      const rantai = [];
      for (let i = 0; i < 10 && katId; i += 1) {
        const [kat] = await pool.execute('SELECT id, parent_id, nama FROM kategori WHERE id = ?', [katId]);
        if (kat.length === 0) break;
        rantai.unshift(kat[0].nama);
        katId = kat[0].parent_id;
      }
      breadcrumb.push(...rantai);
    } catch (err) { /* breadcrumb boleh kosong */ }

    let terakhirDilihat = null;
    if (req.session.user) {
      await catatAktivitas(pool, req.session.user.id, 'lihat_produk', { produkId: id });
      // Produk terakhir dilihat sebelum yang ini (dari tumpukan aktivitas).
      const stack = await muatStackAktivitas(pool, req.session.user.id);
      const semua = typeof stack.toArray === 'function' ? stack.toArray() : [];
      // toArray mengembalikan dari teratas (terbaru) ke bawah; lewati entri barusan.
      const sebelumnya = semua.find(
        (a) => a.jenis === 'lihat_produk' && Number(a.payload.produkId) !== id
      );
      if (sebelumnya) {
        const [prod] = await pool.execute(
          "SELECT id, nama, harga, foto FROM produk WHERE id = ? AND aktif = 1 AND status_review = 'disetujui'",
          [sebelumnya.payload.produkId]
        );
        if (prod.length > 0) terakhirDilihat = prod[0];
      }
    }

    const [lainnya] = await pool.execute(
      `SELECT id, nama, harga, foto FROM produk
        WHERE aktif = 1 AND status_review = 'disetujui' AND kategori_id = ? AND id <> ? ORDER BY created_at DESC LIMIT 4`,
      [produk.kategori_id, id]
    );
    return res.render('produk-detail', {
      judul: `${produk.nama} — BumiKarya`,
      produk,
      produkLainnya: lainnya,
      terakhirDilihat,
      breadcrumb,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /peta — daftar pengepul terverifikasi + harga + node/edge untuk Leaflet.
// Query ?lat=&lng= menampilkan pengepul terdekat.
router.get('/peta', async (req, res, next) => {
  try {
    const [pengepul] = await pool.execute(
      `SELECT pg.*, w.nama AS wilayah_nama FROM pengepul pg
        JOIN wilayah w ON w.id = pg.wilayah_id
       WHERE pg.terverifikasi = 1 ORDER BY pg.nama_usaha`
    );
    const [harga] = await pool.execute(
      `SELECT h.pengepul_id, h.harga_per_kg, k.nama AS nama_kategori
         FROM harga_bekas h JOIN kategori k ON k.id = h.kategori_id ORDER BY k.nama`
    );
    const [nodes] = await pool.execute('SELECT id, nama, lat, lng, pengepul_id FROM lokasi_node ORDER BY id');
    const [edges] = await pool.execute('SELECT dari_node, ke_node, jarak_meter FROM lokasi_edge ORDER BY id');

    let terdekat = null;
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      try {
        const graph = await muatGraph(pool);
        terdekat = pengepulTerdekat(graph, lat, lng);
      } catch (err) {
        terdekat = null; // peta tetap tampil walau graph belum siap
      }
    }
    // Tempelkan daftar harga ke tiap pengepul agar kartu & popup peta bisa
    // menampilkan harga per kg (view memakai `pg.harga`).
    const hargaPerPengepul = new Map();
    for (const h of harga) {
      if (!hargaPerPengepul.has(h.pengepul_id)) hargaPerPengepul.set(h.pengepul_id, []);
      hargaPerPengepul.get(h.pengepul_id).push({ nama_kategori: h.nama_kategori, harga_per_kg: h.harga_per_kg });
    }
    for (const pg of pengepul) pg.harga = hargaPerPengepul.get(pg.id) || [];
    return res.render('peta', {
      judul: 'Peta Pengepul — BumiKarya',
      pengepul,
      daftarPengepul: pengepul,
      harga,
      nodes,
      edges,
      terdekat,
      rute: null,
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /peta/rute?pengepul_id=&lat=&lng= — jalur polyline ke pengepul (JSON).
// Bentuk jawaban mengikuti yang dipakai public/js/peta.js:
// { berhasil, rute: { titik: [[lat, lng], ...], jarak_meter, nama_pengepul } }.
router.get('/peta/rute', async (req, res, next) => {
  try {
    const pengepulId = Number(req.query.pengepul_id ?? req.query.pengepulId);
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(pengepulId) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ berhasil: false, pesan: 'Parameter pengepul_id, lat, dan lng wajib diisi.' });
    }
    const graph = await muatGraph(pool);
    const hasil = ruteKePengepul(graph, lat, lng, pengepulId);
    if (!hasil) {
      return res.status(404).json({ berhasil: false, pesan: 'Rute ke pengepul tidak ditemukan.' });
    }
    const [nama] = await pool.execute('SELECT nama_usaha FROM pengepul WHERE id = ?', [pengepulId]);
    return res.json({
      berhasil: true,
      rute: {
        titik: hasil.jalurNode.map((n) => [Number(n.lat), Number(n.lng)]),
        jarak_meter: hasil.jarakTotalMeter,
        nama_pengepul: nama.length > 0 ? nama[0].nama_usaha : null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
