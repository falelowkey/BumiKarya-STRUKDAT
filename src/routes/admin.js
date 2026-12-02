// Route admin: statistik, kelola kategori (pohon), verifikasi pengepul,
// kelola node & sisi peta, pengaturan poin, dan statistik.
const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { wajibLogin, wajibRole, aturPesan } = require('../middleware/auth');
const { wajibIsi, panjangMaks, kumpulkanGalat } = require('../middleware/validasi');
const { muatPohonKategori } = require('../services/pohon');
const { bacaPengaturan, BAWAAN } = require('../services/poin');
const { muatUlangGraph } = require('../services/peta');
const { uploadBuktiBayar, resetCacheBatasUkuran } = require('../config/multer');
const { cekTokenCsrf } = require('../middleware/csrf');
const { catatAktivitas } = require('../services/riwayat');

// Service escrow/moderasi (kontrak subagent paralel: pengaturan, payment,
// moderasi). Dimuat secara defensif agar aplikasi tetap jalan bila file-nya
// belum ada; route yang membutuhkannya menampilkan pesan galat yang jelas.
function muatService(nama) {
  try {
    return require(`../services/${nama}`);
  } catch (err) {
    console.error(`Service ${nama} belum tersedia: ${err.message}`);
    return null;
  }
}
const layananPengaturan = muatService('pengaturan');
const layananPembayaran = muatService('payment');
const layananModerasi = muatService('moderasi');
// Notifikasi (kontrak subagent A): kirimNotifikasi(pool, userId, {...}),
// hitungBelumDibaca(pool, userId). Bila service belum ada, pengiriman
// dilewati diam-diam (aksi admin tetap jalan) dan dicatat ke console.
const layananNotifikasi = muatService('notifikasi');
const { sapaan } = require('../utils/sapaan');
const { muatRiwayatTransaksi } = require('../services/riwayatTransaksi');

// Kirim notifikasi secara aman: tidak pernah menggagalkan aksi admin.
// Dipanggil SETELAH commit transaksi, dibungkus try/catch.
async function kirimNotifikasiAman(userId, data) {
  if (!layananNotifikasi || typeof layananNotifikasi.kirimNotifikasi !== 'function') {
    return false;
  }
  try {
    await layananNotifikasi.kirimNotifikasi(pool, userId, data);
    return true;
  } catch (err) {
    console.error('Gagal mengirim notifikasi:', err.message);
    return false;
  }
}

// Label status pembayaran & pencairan untuk tampilan admin.
function labelStatusPembayaran(status) {
  const peta = {
    menunggu_bayar: 'Menunggu pembayaran',
    menunggu_verifikasi: 'Menunggu verifikasi',
    dana_ditahan: 'Dana ditahan',
    ditolak_bukti: 'Bukti ditolak',
    kedaluwarsa: 'Kedaluwarsa',
    refund: 'Refund',
  };
  return peta[status] || status;
}
function labelStatusPencairan(status) {
  const peta = {
    belum: 'Belum dicairkan',
    siap_cair: 'Siap dicairkan',
    sudah_cair: 'Sudah dicairkan',
    refund: 'Refund',
  };
  return peta[status] || status;
}

// Modul fungsi rekursif (milik subagent struktur data); dipakai bila tersedia.
let recursion = {};
try {
  recursion = require('../utils/recursion');
} catch (err) {
  recursion = {};
}

// Render menu kategori bertingkat (HTML) dari pohon; memakai fungsi rekursif
// renderMenuKategori dari utils/recursion.js. Karena fungsi itu menerima
// simpul polos { nama, children } (bukan instance Tree yang simpulnya hanya
// menyimpan nama), pohon dibangun dulu dari baris mentah tree._baris.
// Bila fungsi belum ada, pakai cadangan lokal.
function renderMenuKategori(tree) {
  const baris = (tree && tree._baris) || [];
  if (baris.length === 0) return '';
  const nodePerId = new Map();
  for (const b of baris) nodePerId.set(b.id, { id: b.id, nama: b.nama, children: [] });
  const akar = [];
  for (const b of baris) {
    const node = nodePerId.get(b.id);
    if (b.parent_id === null || b.parent_id === undefined) akar.push(node);
    else {
      const induk = nodePerId.get(b.parent_id);
      if (induk) induk.children.push(node);
      else akar.push(node);
    }
  }
  if (typeof recursion.renderMenuKategori === 'function') {
    try {
      return `<ul>\n${akar.map((n) => recursion.renderMenuKategori(n)).join('')}</ul>`;
    } catch (err) { /* lanjut ke cadangan */ }
  }
  const escapeHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const bangun = (nodes) => {
    if (nodes.length === 0) return '';
    let html = '<ul>';
    for (const n of nodes) {
      html += `<li>${escapeHtml(n.nama)}${bangun(n.children)}</li>`;
    }
    return `${html}</ul>`;
  };
  return bangun(akar);
}

router.use(wajibLogin, wajibRole('admin'));

// Locals untuk semua halaman admin: nama tampil (dari sesi login),
// badge notifikasi belum dibaca, dan badge toko menunggu persetujuan.
// Semuanya defensif: bila service/tabel belum ada, nilainya 0/kosong.
router.use(async (req, res, next) => {
  res.locals.namaTampil = req.session.namaTampil
    || (req.session.user && req.session.user.nama) || '';
  let belumDibaca = 0;
  if (layananNotifikasi && typeof layananNotifikasi.hitungBelumDibaca === 'function'
      && req.session.user) {
    try {
      belumDibaca = await layananNotifikasi.hitungBelumDibaca(pool, req.session.user.id);
    } catch (err) { /* layanan/tabel belum siap */ }
  }
  res.locals.notifBelumDibaca = Number(belumDibaca) || 0;
  let tokoMenunggu = 0;
  try {
    const [r] = await pool.execute("SELECT COUNT(*) AS total FROM toko WHERE status = 'menunggu'");
    tokoMenunggu = Number(r[0].total);
  } catch (err) { /* tabel toko belum ada (migrasi 003) */ }
  res.locals.tokoMenunggu = tokoMenunggu;
  return next();
});

// Alias: header menautkan /admin/dasbor.
router.get('/dasbor', (req, res) => res.redirect('/admin'));

// GET /admin — statistik ringkas.
router.get('/', async (req, res, next) => {
  try {
    const [pengguna] = await pool.execute('SELECT COUNT(*) AS total FROM users');
    const [produk] = await pool.execute('SELECT COUNT(*) AS total FROM produk WHERE aktif = 1');
    const [pesanan] = await pool.execute('SELECT COUNT(*) AS total FROM pesanan');
    const [setoranAktif] = await pool.execute("SELECT COUNT(*) AS total FROM setoran WHERE status IN ('menunggu','diterima')");
    const [poin] = await pool.execute('SELECT COALESCE(SUM(saldo_poin), 0) AS total FROM users');
    // Kartu antrean escrow/moderasi (0 bila migrasi belum diterapkan).
    let menungguReview = 0;
    let menungguVerifikasi = 0;
    let siapCair = 0;
    try {
      const [r] = await pool.execute("SELECT COUNT(*) AS total FROM produk WHERE status_review = 'menunggu_review'");
      menungguReview = Number(r[0].total);
    } catch (err) { /* migrasi belum diterapkan */ }
    try {
      const [r] = await pool.execute("SELECT COUNT(*) AS total FROM pembayaran WHERE status = 'menunggu_verifikasi'");
      menungguVerifikasi = Number(r[0].total);
    } catch (err) { /* migrasi belum diterapkan */ }
    try {
      const [r] = await pool.execute("SELECT COUNT(*) AS total FROM pesanan WHERE status = 'selesai' AND status_pencairan = 'siap_cair'");
      siapCair = Number(r[0].total);
    } catch (err) { /* migrasi belum diterapkan */ }
    // Kartu penjual (revisi 2 Admin 2): jumlah toko yang SUDAH disetujui
    // sebagai angka utama, dan total toko terdaftar sebagai konteks.
    // Bila tabel toko belum ada (migrasi 003), fallback: pengguna yang
    // pernah mengunggah produk.
    let totalPenjual = 0;
    let totalToko = 0;
    try {
      const [t] = await pool.execute(
        "SELECT COUNT(*) AS total, COALESCE(SUM(status = 'disetujui'), 0) AS disetujui FROM toko"
      );
      totalToko = Number(t[0].total);
      totalPenjual = Number(t[0].disetujui);
    } catch (err) {
      try {
        const [p] = await pool.execute('SELECT COUNT(DISTINCT penjual_id) AS total FROM produk');
        totalPenjual = Number(p[0].total);
        totalToko = totalPenjual;
      } catch (err2) { /* tetap 0 */ }
    }
    // Produk Terbaru (revisi 2 Pengguna 19): semua produk yang disetujui,
    // diurutkan dari persetujuan admin terbaru (produk.disetujui_at, diisi
    // moderasi.js saat admin menyetujui; fallback created_at bila kolom
    // belum ada / nilainya kosong — pola yang sama dengan publik.js).
    let produkTerbaru = [];
    try {
      const [terbaru] = await pool.execute(
        `SELECT p.id, p.nama, p.harga, p.stok, p.foto, p.created_at, p.disetujui_at,
                u.nama AS nama_penjual, k.nama AS nama_kategori
           FROM produk p
           JOIN users u ON u.id = p.penjual_id
           JOIN kategori k ON k.id = p.kategori_id
          WHERE p.aktif = 1 AND p.status_review = 'disetujui'
          ORDER BY COALESCE(p.disetujui_at, p.created_at) DESC, p.created_at DESC, p.id DESC
          LIMIT 8`
      );
      produkTerbaru = terbaru;
    } catch (err) {
      // Kolom disetujui_at belum ada (migrasi 003 belum jalan): urutkan
      // dari created_at saja.
      try {
        const [terbaru] = await pool.execute(
          `SELECT p.id, p.nama, p.harga, p.stok, p.foto, p.created_at,
                  NULL AS disetujui_at,
                  u.nama AS nama_penjual, k.nama AS nama_kategori
             FROM produk p
             JOIN users u ON u.id = p.penjual_id
             JOIN kategori k ON k.id = p.kategori_id
            WHERE p.aktif = 1 AND p.status_review = 'disetujui'
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT 8`
        );
        produkTerbaru = terbaru;
      } catch (err2) { /* tetap kosong */ }
    }
    const namaTampil = req.session.namaTampil || req.session.user.nama;
    return res.render('admin/dasbor', {
      judul: 'Dasbor Admin — BumiKarya',
      totalPengguna: Number(pengguna[0].total),
      totalProduk: Number(produk[0].total),
      totalPesanan: Number(pesanan[0].total),
      totalTransaksi: Number(pesanan[0].total),
      totalPoin: Number(poin[0].total),
      setoranAktif: Number(setoranAktif[0].total),
      menungguReview,
      menungguVerifikasi,
      siapCair,
      totalPenjual,
      totalToko,
      produkTerbaru,
      namaTampil,
      sapaanAdmin: sapaan(namaTampil),
    });
  } catch (err) {
    return next(err);
  }
});

// ---------- Data penjual (revisi 2 Admin 2) ----------
// GET /admin/penjual — tabel informasi penjual (target klik kartu penjual
// di dasbor). Hanya admin (router sudah wajibRole('admin')), jadi rekening
// boleh tampil di sini.
router.get('/penjual', async (req, res, next) => {
  try {
    let penjual = [];
    let tokoTersedia = true;
    try {
      const [baris] = await pool.execute(
        `SELECT t.*, u.nama AS nama_pemilik, u.email,
                (SELECT COUNT(*) FROM produk p WHERE p.penjual_id = t.user_id) AS jumlah_produk,
                (SELECT COALESCE(SUM(ps.total_bayar), 0) FROM pesanan ps
                  WHERE ps.penjual_id = t.user_id AND ps.status = 'selesai') AS total_penjualan
           FROM toko t
           JOIN users u ON u.id = t.user_id
          ORDER BY t.created_at DESC, t.id DESC`
      );
      penjual = baris;
    } catch (err) {
      // Tabel toko belum ada (migrasi 003): tampilkan pengguna yang pernah
      // mengunggah produk sebagai data penjual darurat.
      tokoTersedia = false;
      const [baris] = await pool.execute(
        `SELECT u.id AS user_id, u.nama AS nama_pemilik, u.email,
                NULL AS nama_toko, NULL AS alamat, NULL AS no_hp,
                NULL AS nama_bank, NULL AS no_rekening, NULL AS atas_nama,
                NULL AS status, NULL AS created_at,
                (SELECT COUNT(*) FROM produk p WHERE p.penjual_id = u.id) AS jumlah_produk,
                (SELECT COALESCE(SUM(ps.total_bayar), 0) FROM pesanan ps
                  WHERE ps.penjual_id = u.id AND ps.status = 'selesai') AS total_penjualan
           FROM users u
          WHERE EXISTS (SELECT 1 FROM produk p WHERE p.penjual_id = u.id)
          ORDER BY jumlah_produk DESC`
      );
      penjual = baris;
    }
    return res.render('admin/penjual', {
      judul: 'Data Penjual — BumiKarya',
      penjual,
      tokoTersedia,
    });
  } catch (err) {
    return next(err);
  }
});

// ---------- Persetujuan toko (revisi 2 Pengguna 16, sisi admin) ----------
router.get('/toko', async (req, res, next) => {
  try {
    let menunggu = [];
    let riwayatToko = [];
    let tokoTersedia = true;
    try {
      const [m] = await pool.execute(
        `SELECT t.*, u.nama AS nama_pemilik, u.email FROM toko t
          JOIN users u ON u.id = t.user_id
         WHERE t.status = 'menunggu'
         ORDER BY t.created_at ASC, t.id ASC`
      );
      menunggu = m;
      const [r] = await pool.execute(
        `SELECT t.*, u.nama AS nama_pemilik, u.email FROM toko t
          JOIN users u ON u.id = t.user_id
         WHERE t.status IN ('disetujui', 'ditolak')
         ORDER BY t.updated_at DESC, t.id DESC LIMIT 50`
      );
      riwayatToko = r;
    } catch (err) {
      tokoTersedia = false;
    }
    return res.render('admin/toko', {
      judul: 'Persetujuan Toko — BumiKarya',
      menunggu,
      riwayat: riwayatToko,
      tokoTersedia,
    });
  } catch (err) {
    return next(err);
  }
});

// Bantuan: ambil satu toko (dikunci) untuk keputusan setuju/tolak.
async function muatTokoTerkunci(conn, tokoId) {
  const [baris] = await conn.execute('SELECT * FROM toko WHERE id = ? FOR UPDATE', [tokoId]);
  return baris.length > 0 ? baris[0] : null;
}

router.post('/toko/:id/setuju', async (req, res, next) => {
  const conn = await pool.getConnection();
  let toko = null;
  try {
    const tokoId = Number(req.params.id);
    await conn.beginTransaction();
    try {
      toko = await muatTokoTerkunci(conn, tokoId);
      if (!toko) {
        await conn.rollback();
        aturPesan(req, 'Toko tidak ditemukan.', 'galat');
        return res.redirect('/admin/toko');
      }
      if (toko.status !== 'menunggu') {
        await conn.rollback();
        aturPesan(req, `Toko ini sudah ${toko.status}.`, 'galat');
        return res.redirect('/admin/toko');
      }
      await conn.execute("UPDATE toko SET status = 'disetujui' WHERE id = ?", [tokoId]);
      await catatAktivitas(conn, req.session.user.id, 'persetujuan_toko', {
        tokoId,
        userId: Number(toko.user_id),
        keputusan: 'disetujui',
      });
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    await kirimNotifikasiAman(Number(toko.user_id), {
      jenis: 'toko_disetujui',
      judul: 'Toko Anda disetujui',
      isi: `Toko "${toko.nama_toko}" sudah disetujui admin. Anda sudah bisa menjual produk di BumiKarya.`,
      tautan: '/warga/toko',
    });
    aturPesan(req, `Toko "${toko.nama_toko}" disetujui.`, 'sukses');
    return res.redirect('/admin/toko');
  } catch (err) {
    if (err && err.code === 'ER_NO_SUCH_TABLE') {
      aturPesan(req, 'Fitur persetujuan toko belum tersedia (migrasi toko belum dijalankan).', 'galat');
      return res.redirect('/admin/toko');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

router.post('/toko/:id/tolak', async (req, res, next) => {
  const conn = await pool.getConnection();
  let toko = null;
  try {
    const tokoId = Number(req.params.id);
    const alasan = (req.body.alasan || '').trim();
    if (!alasan) {
      aturPesan(req, 'Alasan wajib diisi saat menolak toko.', 'galat');
      return res.redirect('/admin/toko');
    }
    await conn.beginTransaction();
    try {
      toko = await muatTokoTerkunci(conn, tokoId);
      if (!toko) {
        await conn.rollback();
        aturPesan(req, 'Toko tidak ditemukan.', 'galat');
        return res.redirect('/admin/toko');
      }
      if (toko.status !== 'menunggu') {
        await conn.rollback();
        aturPesan(req, `Toko ini sudah ${toko.status}.`, 'galat');
        return res.redirect('/admin/toko');
      }
      await conn.execute(
        "UPDATE toko SET status = 'ditolak', alasan_penolakan = ? WHERE id = ?",
        [alasan, tokoId]
      );
      await catatAktivitas(conn, req.session.user.id, 'persetujuan_toko', {
        tokoId,
        userId: Number(toko.user_id),
        keputusan: 'ditolak',
        alasan,
      });
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    await kirimNotifikasiAman(Number(toko.user_id), {
      jenis: 'toko_ditolak',
      judul: 'Toko Anda ditolak',
      isi: `Toko "${toko.nama_toko}" ditolak admin. Alasan: ${alasan}`,
      tautan: '/warga/toko',
    });
    aturPesan(req, `Toko "${toko.nama_toko}" ditolak.`, 'sukses');
    return res.redirect('/admin/toko');
  } catch (err) {
    if (err && err.code === 'ER_NO_SUCH_TABLE') {
      aturPesan(req, 'Fitur persetujuan toko belum tersedia (migrasi toko belum dijalankan).', 'galat');
      return res.redirect('/admin/toko');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

// ---------- Kategori (pohon) ----------
router.get('/kategori', async (req, res, next) => {
  try {
    const tree = await muatPohonKategori(pool);
    const [semua] = await pool.execute(
      'SELECT id, parent_id, nama, tipe FROM kategori ORDER BY tipe, nama'
    );
    return res.render('admin/kategori', {
      judul: 'Kelola Kategori — BumiKarya',
      menuKategori: renderMenuKategori(tree),
      kategori: semua,
      daftarKategori: semua,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/kategori', async (req, res, next) => {
  try {
    const nama = (req.body.nama || '').trim();
    const tipe = req.body.tipe === 'kerajinan' ? 'kerajinan' : 'bekas';
    const parentId = req.body.parent_id ? Number(req.body.parent_id) : null;
    const galat = kumpulkanGalat([
      [wajibIsi(nama), 'Nama kategori wajib diisi.'],
      [panjangMaks(nama, 100), 'Nama kategori maksimal 100 karakter.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/admin/kategori');
    }
    await pool.execute(
      'INSERT INTO kategori (parent_id, nama, tipe) VALUES (?, ?, ?)',
      [parentId, nama, tipe]
    );
    aturPesan(req, 'Kategori berhasil ditambahkan.', 'sukses');
    return res.redirect('/admin/kategori');
  } catch (err) {
    return next(err);
  }
});

router.post('/kategori/hapus/:id', async (req, res, next) => {
  try {
    await pool.execute('DELETE FROM kategori WHERE id = ?', [Number(req.params.id)]);
    aturPesan(req, 'Kategori dihapus.', 'sukses');
    return res.redirect('/admin/kategori');
  } catch (err) {
    // Gagal bila kategori masih dipakai produk/harga atau masih punya anak.
    aturPesan(req, 'Kategori tidak bisa dihapus karena masih dipakai atau masih punya subkategori.', 'galat');
    return res.redirect('/admin/kategori');
  }
});

// ---------- Verifikasi pengepul ----------
router.get('/pengepul', async (req, res, next) => {
  try {
    const [pengepul] = await pool.execute(
      `SELECT pg.*, w.nama AS wilayah_nama, u.nama AS nama_akun, u.email
         FROM pengepul pg
         JOIN wilayah w ON w.id = pg.wilayah_id
         LEFT JOIN users u ON u.id = pg.user_id
        ORDER BY pg.terverifikasi ASC, pg.nama_usaha`
    );
    return res.render('admin/pengepul', { judul: 'Verifikasi Pengepul — BumiKarya', pengepul });
  } catch (err) {
    return next(err);
  }
});

router.post('/pengepul/:id/verifikasi', async (req, res, next) => {
  try {
    const terverifikasi = req.body.terverifikasi === '1' ? 1 : 0;
    await pool.execute('UPDATE pengepul SET terverifikasi = ? WHERE id = ?', [terverifikasi, Number(req.params.id)]);
    aturPesan(req, terverifikasi ? 'Pengepul sudah diverifikasi.' : 'Verifikasi pengepul dicabut.', 'sukses');
    return res.redirect('/admin/pengepul');
  } catch (err) {
    return next(err);
  }
});

// ---------- Peta (node & sisi) ----------
router.get('/peta', async (req, res, next) => {
  try {
    const [nodes] = await pool.execute('SELECT * FROM lokasi_node ORDER BY id');
    const [edges] = await pool.execute(
      `SELECT e.*, n1.nama AS nama_dari, n2.nama AS nama_ke
         FROM lokasi_edge e
         JOIN lokasi_node n1 ON n1.id = e.dari_node
         JOIN lokasi_node n2 ON n2.id = e.ke_node ORDER BY e.id`
    );
    const [pengepul] = await pool.execute('SELECT id, nama_usaha FROM pengepul ORDER BY nama_usaha');
    // Daftar lengkap pengepul terdaftar untuk bagian "Daftar Pengepul Terdaftar" (revisi 2).
    const [daftarPengepul] = await pool.execute(
      `SELECT pg.id, pg.nama_usaha, pg.alamat, pg.no_wa, pg.terverifikasi, w.nama AS wilayah_nama
         FROM pengepul pg JOIN wilayah w ON w.id = pg.wilayah_id ORDER BY pg.nama_usaha`
    );
    return res.render('admin/peta', {
      judul: 'Kelola Peta — BumiKarya',
      nodes,
      edges,
      pengepul,
      daftarPengepul,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/peta/node', async (req, res, next) => {
  try {
    const nama = (req.body.nama || '').trim();
    const lat = Number(req.body.lat);
    const lng = Number(req.body.lng);
    const pengepulId = req.body.pengepul_id ? Number(req.body.pengepul_id) : null;
    const galat = kumpulkanGalat([
      [wajibIsi(nama), 'Nama titik wajib diisi.'],
      [Number.isFinite(lat) && lat >= -90 && lat <= 90, 'Lintang (latitude) tidak valid.'],
      [Number.isFinite(lng) && lng >= -180 && lng <= 180, 'Bujur (longitude) tidak valid.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/admin/peta');
    }
    await pool.execute(
      'INSERT INTO lokasi_node (nama, lat, lng, pengepul_id) VALUES (?, ?, ?, ?)',
      [nama, lat, lng, pengepulId]
    );
    await muatUlangGraph(pool);
    aturPesan(req, 'Titik lokasi berhasil ditambahkan.', 'sukses');
    return res.redirect('/admin/peta');
  } catch (err) {
    return next(err);
  }
});

router.post('/peta/edge', async (req, res, next) => {
  try {
    const dari = Number(req.body.dari_node);
    const ke = Number(req.body.ke_node);
    const jarak = Number(req.body.jarak_meter);
    const galat = kumpulkanGalat([
      [Number.isInteger(dari) && dari > 0, 'Titik awal wajib dipilih.'],
      [Number.isInteger(ke) && ke > 0 && ke !== dari, 'Titik akhir wajib dipilih dan berbeda dari titik awal.'],
      [Number.isFinite(jarak) && jarak > 0, 'Jarak jalan harus lebih dari 0 meter.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/admin/peta');
    }
    await pool.execute(
      'INSERT INTO lokasi_edge (dari_node, ke_node, jarak_meter) VALUES (?, ?, ?)',
      [dari, ke, jarak]
    );
    await muatUlangGraph(pool);
    aturPesan(req, 'Jalan berhasil ditambahkan.', 'sukses');
    return res.redirect('/admin/peta');
  } catch (err) {
    return next(err);
  }
});

router.post('/peta/edge/hapus/:id', async (req, res, next) => {
  try {
    await pool.execute('DELETE FROM lokasi_edge WHERE id = ?', [Number(req.params.id)]);
    await muatUlangGraph(pool);
    aturPesan(req, 'Jalan dihapus.', 'sukses');
    return res.redirect('/admin/peta');
  } catch (err) {
    return next(err);
  }
});

// ---------- Pengaturan poin ----------
router.get('/poin', async (req, res, next) => {
  try {
    const pengaturan = await bacaPengaturan(pool);
    return res.render('admin/poin', {
      judul: 'Pengaturan Poin — BumiKarya',
      pengaturan,
      bawaan: BAWAAN,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/poin', async (req, res, next) => {
  try {
    const nilaiBaru = {
      poin_per_kg: Number(req.body.poin_per_kg),
      rupiah_per_poin_beli: Number(req.body.rupiah_per_poin_beli),
      nilai_poin_rupiah: Number(req.body.nilai_poin_rupiah),
      maks_potongan_persen: Number(req.body.maks_potongan_persen),
    };
    const galat = kumpulkanGalat([
      [Number.isInteger(nilaiBaru.poin_per_kg) && nilaiBaru.poin_per_kg >= 0, 'Poin per kg harus angka nol atau lebih.'],
      [Number.isInteger(nilaiBaru.rupiah_per_poin_beli) && nilaiBaru.rupiah_per_poin_beli > 0, 'Rupiah per poin beli harus lebih dari 0.'],
      [Number.isInteger(nilaiBaru.nilai_poin_rupiah) && nilaiBaru.nilai_poin_rupiah > 0, 'Nilai 1 poin (rupiah) harus lebih dari 0.'],
      [Number.isInteger(nilaiBaru.maks_potongan_persen) && nilaiBaru.maks_potongan_persen >= 0 && nilaiBaru.maks_potongan_persen <= 100, 'Maksimal potongan harus 0–100%.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/admin/poin');
    }
    for (const [kunci, nilai] of Object.entries(nilaiBaru)) {
      await pool.execute(
        `INSERT INTO pengaturan_poin (kunci, nilai) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`,
        [kunci, nilai]
      );
    }
    aturPesan(req, 'Pengaturan poin berhasil disimpan.', 'sukses');
    return res.redirect('/admin/poin');
  } catch (err) {
    return next(err);
  }
});

// ---------- Statistik ----------
router.get('/statistik', async (req, res, next) => {
  try {
    const [kg] = await pool.execute(
      "SELECT COALESCE(SUM(total_berat_kg), 0) AS total_kg, COALESCE(SUM(total_rupiah), 0) AS total_rupiah, COUNT(*) AS jumlah FROM setoran WHERE status = 'selesai'"
    );
    const [pesanan] = await pool.execute(
      "SELECT COUNT(*) AS jumlah, COALESCE(SUM(total_bayar), 0) AS total FROM pesanan WHERE status <> 'dibatalkan'"
    );
    const [pengguna] = await pool.execute(
      "SELECT role, COUNT(*) AS jumlah FROM users GROUP BY role"
    );
    const [poin] = await pool.execute(
      "SELECT jenis, COUNT(*) AS jumlah, COALESCE(SUM(jumlah), 0) AS total FROM poin_ledger GROUP BY jenis"
    );
    const [setoranPerKategori] = await pool.execute(
      `SELECT k.nama AS kategori, COALESCE(SUM(si.berat_aktual_kg), 0) AS total_kg
         FROM setoran_item si
         JOIN kategori k ON k.id = si.kategori_id
         JOIN setoran s ON s.id = si.setoran_id
        WHERE s.status = 'selesai' GROUP BY k.nama ORDER BY total_kg DESC`
    );
    return res.render('admin/statistik', {
      judul: 'Statistik — BumiKarya',
      totalKg: Number(kg[0].total_kg),
      totalRupiahSetoran: Number(kg[0].total_rupiah),
      jumlahSetoranSelesai: Number(kg[0].jumlah),
      jumlahPesanan: Number(pesanan[0].jumlah),
      totalPesanan: Number(pesanan[0].total),
      penggunaPerRole: pengguna,
      poinPerJenis: poin,
      setoranPerKategori,
    });
  } catch (err) {
    return next(err);
  }
});

// ---------- Review produk (moderasi) ----------
router.get('/review', async (req, res, next) => {
  try {
    if (!layananModerasi) {
      aturPesan(req, 'Fitur review produk belum tersedia.', 'galat');
      return res.redirect('/admin');
    }
    const antrean = await layananModerasi.muatAntreanReview(pool);
    const daftar = typeof antrean.toArray === 'function' ? antrean.toArray() : [];
    const jumlahMenunggu = typeof antrean.size === 'function' ? antrean.size() : daftar.length;
    // Riwayat keputusan tiap produk dalam antrean (dari produk_review).
    let riwayat = [];
    if (daftar.length > 0) {
      const ids = daftar.map((p) => Number(p.id));
      [riwayat] = await pool.execute(
        `SELECT pr.*, u.nama AS nama_admin FROM produk_review pr
          JOIN users u ON u.id = pr.admin_id
         WHERE pr.produk_id IN (${ids.map(() => '?').join(',')})
         ORDER BY pr.created_at DESC, pr.id DESC`,
        ids
      );
    }
    return res.render('admin/review', {
      judul: 'Review Produk — BumiKarya',
      antrean: daftar,
      jumlahMenunggu,
      riwayat,
    });
  } catch (err) {
    return next(err);
  }
});

// Bantuan: jalankan satu keputusan review dalam transaksi, lalu beri tahu
// penjual pemilik produk (notifikasi, setelah commit).
async function jalankanKeputusanReview(req, res, produkId, keputusan, alasan) {
  const conn = await pool.getConnection();
  let produkInfo = null;
  let sukses = false;
  try {
    try {
      const [info] = await pool.execute(
        'SELECT penjual_id, nama FROM produk WHERE id = ?',
        [produkId]
      );
      if (info.length > 0) produkInfo = info[0];
    } catch (err) { /* produk tidak ditemukan: keputusan di bawah yang menangani */ }
    await conn.beginTransaction();
    try {
      await layananModerasi.putuskanReview(conn, produkId, req.session.user.id, keputusan, alasan || null);
      await conn.commit();
      sukses = true;
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    const label = { disetujui: 'disetujui', ditolak: 'ditolak', ditangguhkan: 'ditangguhkan' }[keputusan] || keputusan;
    aturPesan(req, `Produk ${label}.`, 'sukses');
  } catch (err) {
    aturPesan(req, err.message || 'Keputusan gagal disimpan.', 'galat');
  } finally {
    conn.release();
  }
  if (sukses && produkInfo) {
    const namaProduk = produkInfo.nama || `#${produkId}`;
    const isi = {
      disetujui: `Produk Anda "${namaProduk}" sudah disetujui admin dan tampil di katalog.`,
      ditolak: `Produk Anda "${namaProduk}" ditolak admin.${alasan ? ` Alasan: ${alasan}` : ''}`,
      ditangguhkan: `Produk Anda "${namaProduk}" ditangguhkan sementara oleh admin.${alasan ? ` Alasan: ${alasan}` : ''}`,
    }[keputusan] || `Produk Anda "${namaProduk}": ${keputusan}.`;
    const judul = {
      disetujui: 'Produk disetujui',
      ditolak: 'Produk ditolak',
      ditangguhkan: 'Produk ditangguhkan',
    }[keputusan] || 'Keputusan review produk';
    await kirimNotifikasiAman(Number(produkInfo.penjual_id), {
      jenis: 'review_produk',
      judul,
      isi,
      tautan: '/warga/toko',
    });
  }
  return res.redirect('/admin/review');
}

router.post('/review/:id/setuju', async (req, res, next) => {
  try {
    if (!layananModerasi) {
      aturPesan(req, 'Fitur review produk belum tersedia.', 'galat');
      return res.redirect('/admin/review');
    }
    return await jalankanKeputusanReview(req, res, Number(req.params.id), 'disetujui', null);
  } catch (err) {
    return next(err);
  }
});

router.post('/review/:id/tolak', async (req, res, next) => {
  try {
    if (!layananModerasi) {
      aturPesan(req, 'Fitur review produk belum tersedia.', 'galat');
      return res.redirect('/admin/review');
    }
    const alasan = (req.body.alasan || '').trim();
    if (!alasan) {
      aturPesan(req, 'Alasan wajib diisi saat menolak produk.', 'galat');
      return res.redirect('/admin/review');
    }
    return await jalankanKeputusanReview(req, res, Number(req.params.id), 'ditolak', alasan);
  } catch (err) {
    return next(err);
  }
});

router.post('/review/:id/tangguhkan', async (req, res, next) => {
  try {
    if (!layananModerasi) {
      aturPesan(req, 'Fitur review produk belum tersedia.', 'galat');
      return res.redirect('/admin/review');
    }
    const alasan = (req.body.alasan || '').trim();
    return await jalankanKeputusanReview(req, res, Number(req.params.id), 'ditangguhkan', alasan || null);
  } catch (err) {
    return next(err);
  }
});

router.post('/review/batalkan', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    if (!layananModerasi) {
      aturPesan(req, 'Fitur review produk belum tersedia.', 'galat');
      return res.redirect('/admin/review');
    }
    await conn.beginTransaction();
    let hasil = null;
    try {
      hasil = await layananModerasi.batalkanKeputusanTerakhir(conn, req.session.user.id);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    if (hasil && hasil.berhasil === false) {
      aturPesan(req, hasil.pesan || 'Tidak ada keputusan yang bisa dibatalkan.', 'galat');
    } else {
      aturPesan(req, (hasil && hasil.pesan) || 'Keputusan terakhir berhasil dibatalkan.', 'sukses');
    }
    return res.redirect('/admin/review');
  } catch (err) {
    if (err.message) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('/admin/review');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

// ---------- Verifikasi pembayaran ----------
router.get('/pembayaran', async (req, res, next) => {
  try {
    const [menunggu] = await pool.execute(
      `SELECT pb.*, u.nama AS nama_pembeli FROM pembayaran pb
        JOIN users u ON u.id = pb.pembeli_id
       WHERE pb.status = 'menunggu_verifikasi' ORDER BY pb.created_at ASC`
    );
    for (const pb of menunggu) {
      const [ps] = await pool.execute(
        `SELECT p.*, u.nama AS nama_penjual FROM pesanan p
          JOIN users u ON u.id = p.penjual_id WHERE p.pembayaran_id = ?`,
        [pb.id]
      );
      pb.pesanan = ps;
    }
    const [riwayat] = await pool.execute(
      `SELECT pb.*, u.nama AS nama_pembeli FROM pembayaran pb
        JOIN users u ON u.id = pb.pembeli_id
       WHERE pb.status IN ('menunggu_bayar','ditolak_bukti','dana_ditahan')
       ORDER BY pb.created_at DESC LIMIT 20`
    );
    return res.render('admin/verifikasi', {
      judul: 'Verifikasi Pembayaran — BumiKarya',
      menunggu,
      riwayat,
      labelStatusPembayaran,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/pembayaran/:id/verifikasi', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur verifikasi pembayaran belum tersedia.', 'galat');
      return res.redirect('/admin/pembayaran');
    }
    const keputusan = req.body.keputusan;
    const alasan = (req.body.alasan || '').trim();
    if (!['terima', 'tolak'].includes(keputusan)) {
      aturPesan(req, 'Keputusan harus terima atau tolak.', 'galat');
      return res.redirect('/admin/pembayaran');
    }
    if (keputusan === 'tolak' && !alasan) {
      aturPesan(req, 'Alasan wajib diisi saat menolak bukti bayar.', 'galat');
      return res.redirect('/admin/pembayaran');
    }
    await conn.beginTransaction();
    let hasil = null;
    try {
      hasil = await layananPembayaran.verifikasiPembayaran(
        conn, Number(req.params.id), req.session.user.id, keputusan === 'terima', alasan || null
      );
      // Service verifikasi tidak mencatat aktivitas_log; catat di sini
      // (satu catatan per aksi, di dalam transaksi yang sama).
      if (hasil && hasil.berhasil !== false) {
        await catatAktivitas(conn, req.session.user.id, 'verifikasi_pembayaran', {
          pembayaranId: Number(req.params.id),
          diterima: keputusan === 'terima',
          alasan: alasan || null,
        });
      }
      await conn.commit();
      // Notifikasi ke penjual bila pembayaran diterima (revisi 2): dana ditahan,
      // penjual boleh memproses pesanan. Dikirim setelah commit agar kegagalan
      // notifikasi tidak menggagalkan transaksi utama.
      if (keputusan === 'terima' && hasil && hasil.berhasil !== false
          && layananPembayaran && typeof layananPembayaran.kirimNotifikasiPembayaranDiterima === 'function') {
        layananPembayaran.kirimNotifikasiPembayaranDiterima(pool, Number(req.params.id)).catch(() => {});
      }
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    if (hasil && hasil.berhasil === false) {
      aturPesan(req, hasil.pesan || 'Verifikasi gagal.', 'galat');
    } else {
      aturPesan(req, (hasil && hasil.pesan) || (keputusan === 'terima' ? 'Pembayaran diterima, dana ditahan.' : 'Bukti bayar ditolak.'), 'sukses');
    }
    return res.redirect('/admin/pembayaran');
  } catch (err) {
    if (err.message) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('/admin/pembayaran');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

// ---------- Pencairan dana ke penjual ----------
router.get('/pencairan', async (req, res, next) => {
  try {
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur pencairan dana belum tersedia.', 'galat');
      return res.redirect('/admin');
    }
    const siap = await layananPembayaran.pesananSiapCair(pool);
    const daftar = Array.isArray(siap) ? siap : [];
    // Service sudah mengembalikan rekening penjual (kolom datar) — susun
    // menjadi objek rekening untuk view; lengkapi nama pembeli.
    if (daftar.length > 0) {
      const ids = daftar.map((p) => Number(p.id));
      const [pembeli] = await pool.execute(
        `SELECT p.id AS pesanan_id, u.nama AS nama_pembeli
           FROM pesanan p JOIN users u ON u.id = p.pembeli_id
          WHERE p.id IN (${ids.map(() => '?').join(',')})`,
        ids
      );
      const namaPembeli = new Map(pembeli.map((b) => [Number(b.pesanan_id), b.nama_pembeli]));
      for (const p of daftar) {
        p.nama_pembeli = namaPembeli.get(Number(p.id)) || null;
        if (p.nama_bank || p.no_rekening || p.atas_nama) {
          p.rekening = { nama_bank: p.nama_bank, no_rekening: p.no_rekening, atas_nama: p.atas_nama };
        } else {
          p.rekening = null;
        }
      }
    }
    // Pesanan yang sudah dicairkan (untuk tombol "Kirim notifikasi ke
    // penjual" — notifikasi ulang bila penjual belum sempat membaca).
    let sudahCair = [];
    try {
      const [cair] = await pool.execute(
        `SELECT p.id, p.penjual_id, p.pembeli_id, p.dana_penjual, p.komisi_admin,
                p.subtotal, p.jumlah_item, p.status_pencairan,
                u.nama AS nama_penjual,
                pc.jumlah AS jumlah_cair, pc.created_at AS dicairkan_at
           FROM pesanan p
           JOIN users u ON u.id = p.penjual_id
           JOIN pencairan pc ON pc.pesanan_id = p.id
          WHERE p.status_pencairan = 'sudah_cair'
          ORDER BY pc.created_at DESC, pc.id DESC
          LIMIT 20`
      );
      sudahCair = cair;
    } catch (err) { /* tabel pencairan belum ada */ }
    return res.render('admin/pencairan', {
      judul: 'Pencairan Dana — BumiKarya',
      siapCair: daftar,
      sudahCair,
      labelStatusPencairan,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/pencairan/:id/selesai', (req, res, next) => {
  uploadBuktiBayar(req, res, async (errUpload) => {
    const conn = await pool.getConnection();
    try {
      const pesananId = Number(req.params.id);
      if (errUpload) {
        aturPesan(req, errUpload.message || 'Bukti gagal diunggah.', 'galat');
        return res.redirect('/admin/pencairan');
      }
      // Form multipart dilewati CSRF global; periksa token di sini.
      if (!cekTokenCsrf(req)) {
        aturPesan(req, 'Formulir sudah kedaluwarsa. Silakan coba lagi.', 'galat');
        return res.redirect('/admin/pencairan');
      }
      if (!layananPembayaran) {
        aturPesan(req, 'Fitur pencairan dana belum tersedia.', 'galat');
        return res.redirect('/admin/pencairan');
      }
      const bukti = req.file ? `/uploads/${req.file.filename}` : null;
      const [pBaris] = await conn.execute(
        'SELECT penjual_id, dana_penjual FROM pesanan WHERE id = ?',
        [pesananId]
      );
      const danaCair = pBaris.length > 0 ? Number(pBaris[0].dana_penjual) : null;
      const penjualId = pBaris.length > 0 ? Number(pBaris[0].penjual_id) : null;
      await conn.beginTransaction();
      let hasil = null;
      try {
        hasil = await layananPembayaran.cairkanPesanan(conn, pesananId, req.session.user.id, bukti);
        // Service pencairan tidak mencatat aktivitas_log; catat di sini
        // (satu catatan per aksi, di dalam transaksi yang sama).
        if (hasil && hasil.berhasil !== false) {
          await catatAktivitas(conn, req.session.user.id, 'pencairan_dana', {
            pesananId,
            jumlah: danaCair,
            buktiTransfer: bukti,
          });
        }
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      }
      if (hasil && hasil.berhasil === false) {
        aturPesan(req, hasil.pesan || 'Pencairan gagal.', 'galat');
      } else {
        aturPesan(req, (hasil && hasil.pesan) || 'Dana berhasil dicairkan ke penjual.', 'sukses');
        // Otomatis beri tahu penjual (setelah commit; idempotent pencairan
        // tetap dijaga service — pencairan kedua ditolak di sana).
        if (penjualId) {
          await kirimNotifikasiAman(penjualId, {
            jenis: 'pencairan',
            judul: 'Dana sudah disalurkan',
            isi: `Dana sudah disalurkan — Rp${Number(danaCair || 0).toLocaleString('id-ID')} untuk pesanan #${pesananId}.`,
            tautan: '/warga/pesanan',
          });
        }
      }
      return res.redirect('/admin/pencairan');
    } catch (err) {
      if (err.message) {
        aturPesan(req, err.message, 'galat');
        return res.redirect('/admin/pencairan');
      }
      return next(err);
    } finally {
      conn.release();
    }
  });
});

// POST /admin/pencairan/:id/notifikasi — kirim ulang notifikasi pencairan
// ke penjual. Hanya untuk pesanan yang SUDAH dicairkan; bila belum cair,
// tombolnya tidak tampil di view dan route ini menolak.
router.post('/pencairan/:id/notifikasi', async (req, res, next) => {
  try {
    const pesananId = Number(req.params.id);
    const [baris] = await pool.execute(
      `SELECT pc.*, p.penjual_id, p.dana_penjual FROM pencairan pc
        JOIN pesanan p ON p.id = pc.pesanan_id
       WHERE pc.pesanan_id = ?`,
      [pesananId]
    );
    if (baris.length === 0) {
      aturPesan(req, 'Pesanan ini belum dicairkan, jadi belum ada notifikasi pencairan yang bisa dikirim.', 'galat');
      return res.redirect('/admin/pencairan');
    }
    const pc = baris[0];
    const terkirim = await kirimNotifikasiAman(Number(pc.penjual_id), {
      jenis: 'pencairan',
      judul: 'Dana sudah disalurkan',
      isi: `Dana sudah disalurkan — Rp${Number(pc.jumlah || pc.dana_penjual || 0).toLocaleString('id-ID')} untuk pesanan #${pesananId}.`,
      tautan: '/warga/pesanan',
    });
    if (terkirim) {
      await catatAktivitas(pool, req.session.user.id, 'notifikasi_pencairan', {
        pesananId,
        penjualId: Number(pc.penjual_id),
        jumlah: Number(pc.jumlah),
      });
      aturPesan(req, 'Notifikasi pencairan dikirim ke penjual.', 'sukses');
    } else {
      aturPesan(req, 'Notifikasi belum bisa dikirim (layanan notifikasi belum tersedia).', 'galat');
    }
    return res.redirect('/admin/pencairan');
  } catch (err) {
    return next(err);
  }
});

// ---------- Sengketa / refund ----------
router.get('/sengketa', async (req, res, next) => {
  try {
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur sengketa belum tersedia.', 'galat');
      return res.redirect('/admin');
    }
    const keluhan = await layananPembayaran.daftarKeluhan(pool);
    return res.render('admin/sengketa', {
      judul: 'Sengketa & Refund — BumiKarya',
      keluhan: Array.isArray(keluhan) ? keluhan : [],
      labelStatusPembayaran,
      labelStatusPencairan,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/sengketa/:id/putuskan', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur sengketa belum tersedia.', 'galat');
      return res.redirect('/admin/sengketa');
    }
    const keputusan = req.body.keputusan;
    const alasan = (req.body.alasan || '').trim();
    if (!['refund', 'cairkan'].includes(keputusan)) {
      aturPesan(req, 'Keputusan harus refund atau cairkan.', 'galat');
      return res.redirect('/admin/sengketa');
    }
    if (!alasan) {
      aturPesan(req, 'Alasan wajib diisi saat memutuskan sengketa.', 'galat');
      return res.redirect('/admin/sengketa');
    }
    await conn.beginTransaction();
    let hasil = null;
    try {
      hasil = await layananPembayaran.putuskanSengketa(
        conn, Number(req.params.id), req.session.user.id, keputusan, alasan
      );
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    if (hasil && hasil.berhasil === false) {
      aturPesan(req, hasil.pesan || 'Keputusan sengketa gagal.', 'galat');
    } else {
      aturPesan(req, (hasil && hasil.pesan) || (keputusan === 'refund' ? 'Sengketa diputuskan: dana dikembalikan ke pembeli.' : 'Sengketa diputuskan: dana dicairkan ke penjual.'), 'sukses');
    }
    return res.redirect('/admin/sengketa');
  } catch (err) {
    if (err.message) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('/admin/sengketa');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

// ---------- Laporan keuangan ----------
function tanggalLaporan(req) {
  const hariIni = new Date().toISOString().slice(0, 10);
  const tigaPuluhHariLalu = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dari = /^\d{4}-\d{2}-\d{2}$/.test(req.query.dari || '') ? req.query.dari : tigaPuluhHariLalu;
  const sampai = /^\d{4}-\d{2}-\d{2}$/.test(req.query.sampai || '') ? req.query.sampai : hariIni;
  return { dari, sampai };
}

router.get('/laporan', async (req, res, next) => {
  try {
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur laporan keuangan belum tersedia.', 'galat');
      return res.redirect('/admin');
    }
    const { dari, sampai } = tanggalLaporan(req);
    const ringkasan = await layananPembayaran.ringkasanKeuangan(pool, dari, sampai);
    // Revisi 2 Admin 4: tampilkan Riwayat Transaksi (dari pembayaran +
    // pesanan + pencairan), bukan buku besar. Tabel ledger_platform tetap
    // ada sebagai audit dan tetap dipakai ringkasan di atas.
    const riwayat = await muatRiwayatTransaksi(pool, dari, sampai);
    return res.render('admin/laporan', {
      judul: 'Laporan Keuangan — BumiKarya',
      dari,
      sampai,
      ringkasan: ringkasan || {},
      riwayat,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/laporan.csv', async (req, res, next) => {
  try {
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur laporan keuangan belum tersedia.', 'galat');
      return res.redirect('/admin');
    }
    const { dari, sampai } = tanggalLaporan(req);
    const riwayat = await muatRiwayatTransaksi(pool, dari, sampai);
    const baris = Array.isArray(riwayat) ? riwayat : [];
    const lepas = (nilai) => {
      const teks = nilai === null || nilai === undefined ? '' : String(nilai);
      return `"${teks.replace(/"/g, '""')}"`;
    };
    const isi = ['tanggal,kode,pembeli,penjual,jenis,jumlah,status'];
    for (const l of baris) {
      isi.push([
        lepas(l.tanggal ? new Date(l.tanggal).toISOString().slice(0, 19).replace('T', ' ') : ''),
        lepas(l.kode),
        lepas(l.pembeli),
        lepas(l.penjual),
        lepas(l.jenis),
        Number(l.jumlah) || 0,
        lepas(l.status),
      ].join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="laporan-keuangan-${dari}-${sampai}.csv"`);
    return res.send(isi.join('\n'));
  } catch (err) {
    return next(err);
  }
});

// ---------- Pengaturan sistem ----------
router.get('/pengaturan-sistem', async (req, res, next) => {
  try {
    if (!layananPengaturan) {
      aturPesan(req, 'Fitur pengaturan sistem belum tersedia.', 'galat');
      return res.redirect('/admin');
    }
    const pengaturan = await layananPengaturan.bacaPengaturanSistem(pool);
    // Dua kunci gambar produk (revisi 2 Admin 6) tidak dikenal service
    // pengaturan (hanya kunci escrow lama) — baca langsung dari tabel.
    try {
      const [tambahan] = await pool.execute(
        "SELECT kunci, nilai FROM pengaturan_sistem WHERE kunci IN ('ukuran_gambar_maks_kb', 'dimensi_gambar_maks_px')"
      );
      for (const b of tambahan) {
        const angka = parseInt(b.nilai, 10);
        if (Number.isInteger(angka)) pengaturan[b.kunci] = angka;
      }
    } catch (err) { /* tabel belum ada */ }
    if (!Number.isInteger(pengaturan.ukuran_gambar_maks_kb)) pengaturan.ukuran_gambar_maks_kb = 2048;
    if (!Number.isInteger(pengaturan.dimensi_gambar_maks_px)) pengaturan.dimensi_gambar_maks_px = 2000;
    return res.render('admin/pengaturan-sistem', {
      judul: 'Pengaturan Sistem — BumiKarya',
      pengaturan,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/pengaturan-sistem', async (req, res, next) => {
  try {
    if (!layananPengaturan) {
      aturPesan(req, 'Fitur pengaturan sistem belum tersedia.', 'galat');
      return res.redirect('/admin');
    }
    const nilaiBaru = {
      komisi_per_item: Number(req.body.komisi_per_item),
      batas_bayar_jam: Number(req.body.batas_bayar_jam),
      auto_selesai_hari: Number(req.body.auto_selesai_hari),
      harga_minimum_tambahan: Number(req.body.harga_minimum_tambahan),
      potongan_poin_ditanggung: req.body.potongan_poin_ditanggung === 'penjual' ? 'penjual' : 'platform',
      rekening_admin_bank: (req.body.rekening_admin_bank || '').trim(),
      rekening_admin_no: (req.body.rekening_admin_no || '').trim(),
      rekening_admin_nama: (req.body.rekening_admin_nama || '').trim(),
    };
    // Ukuran gambar produk (revisi 2 Admin 6): batas file maks (KB) dan
    // dimensi maks (px, saat ini hanya dicatat — pemeriksaan dimensi belum
    // diterapkan, yang diterapkan adalah batas ukuran file di multer).
    const ukuranGambarMaksKb = Number(req.body.ukuran_gambar_maks_kb);
    const dimensiGambarMaksPx = Number(req.body.dimensi_gambar_maks_px);
    const galat = kumpulkanGalat([
      [Number.isInteger(nilaiBaru.komisi_per_item) && nilaiBaru.komisi_per_item >= 0, 'Komisi per item harus angka nol atau lebih.'],
      [Number.isInteger(nilaiBaru.batas_bayar_jam) && nilaiBaru.batas_bayar_jam >= 1, 'Batas waktu bayar harus minimal 1 jam.'],
      [Number.isInteger(nilaiBaru.auto_selesai_hari) && nilaiBaru.auto_selesai_hari >= 1, 'Auto-selesai harus minimal 1 hari.'],
      [Number.isInteger(nilaiBaru.harga_minimum_tambahan) && nilaiBaru.harga_minimum_tambahan >= 0, 'Harga minimum tambahan harus angka nol atau lebih.'],
      [Number.isInteger(ukuranGambarMaksKb) && ukuranGambarMaksKb >= 100 && ukuranGambarMaksKb <= 10240, 'Ukuran maksimal gambar produk harus 100–10240 KB.'],
      [Number.isInteger(dimensiGambarMaksPx) && dimensiGambarMaksPx >= 200 && dimensiGambarMaksPx <= 10000, 'Dimensi maksimal gambar produk harus 200–10000 px.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/admin/pengaturan-sistem');
    }
    await layananPengaturan.simpanPengaturanSistem(pool, nilaiBaru);
    // Simpan dua kunci gambar langsung (service hanya mengenal kunci lama).
    for (const [kunci, nilai] of [
      ['ukuran_gambar_maks_kb', ukuranGambarMaksKb],
      ['dimensi_gambar_maks_px', dimensiGambarMaksPx],
    ]) {
      await pool.execute(
        `INSERT INTO pengaturan_sistem (kunci, nilai) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`,
        [kunci, String(nilai)]
      );
    }
    // Reset cache batas ukuran gambar di multer supaya perubahan langsung
    // berlaku pada upload berikutnya (tanpa menunggu cache 60 detik).
    if (typeof resetCacheBatasUkuran === 'function') resetCacheBatasUkuran();
    aturPesan(req, 'Pengaturan sistem berhasil disimpan.', 'sukses');
    return res.redirect('/admin/pengaturan-sistem');
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
