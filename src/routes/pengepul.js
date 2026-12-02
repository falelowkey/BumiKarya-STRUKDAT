// Route pengepul: dasbor antrean setoran masuk, terima/tolak/selesaikan setoran,
// dan kelola harga barang bekas per kategori.
const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { wajibLogin, wajibRole, aturPesan } = require('../middleware/auth');
const { angkaPositif, kumpulkanGalat } = require('../middleware/validasi');
const { muatAntreanSetoran } = require('../services/antrean');
const { bacaPengaturan, tambahPoin } = require('../services/poin');
const { muatPohonKategori, kategoriKeDropdown } = require('../services/pohon');

// ---------- Daftar sebagai pengepul (Pengguna 3, revisi 2) ----------
// Didefinisikan SEBELUM router.use(wajibRole('pengepul')) di bawah, supaya
// pengguna role apa pun yang sudah login (mis. warga) bisa mendaftar.
// KEPUTUSAN ROLE: pendaftar yang ber-role 'warga' TIDAK diubah role-nya,
// supaya ia tetap bisa berjualan di Toko Saya. Baris pengepul yang dibuat
// berstatus menunggu verifikasi (terverifikasi = 0); setelah admin
// memverifikasi (POST /admin/pengepul/:id/verifikasi), pengepul muncul di
// peta. Dasbor pengepul tetap mensyaratkan role 'pengepul' seperti semula.
async function cariWilayahKetintang() {
  const [baris] = await pool.execute(
    "SELECT id FROM wilayah WHERE nama = 'Ketintang' ORDER BY id LIMIT 1"
  );
  if (baris.length > 0) return baris[0].id;
  const [pertama] = await pool.execute('SELECT id FROM wilayah ORDER BY id LIMIT 1');
  return pertama.length > 0 ? pertama[0].id : null;
}

// GET /pengepul/daftar — form pendaftaran pengepul.
router.get('/daftar', wajibLogin, async (req, res, next) => {
  try {
    const sudah = await cariPengepulSaya(req);
    return res.render('pengepul/daftar', {
      judul: 'Daftar sebagai Pengepul — BumiKarya',
      pengepulSaya: sudah,
      galat: null,
      nilai: {},
    });
  } catch (err) {
    return next(err);
  }
});

// POST /pengepul/daftar — simpan pendaftaran (menunggu verifikasi admin).
router.post('/daftar', wajibLogin, async (req, res, next) => {
  try {
    const nilai = {
      nama_usaha: (req.body.nama_usaha || '').trim(),
      no_wa: (req.body.no_wa || req.body.no_hp || '').trim(),
      alamat: (req.body.alamat || '').trim(),
      jam_buka: (req.body.jam_buka || '').trim(),
      lat: req.body.lat,
      lng: req.body.lng,
    };
    const lat = Number(nilai.lat);
    const lng = Number(nilai.lng);
    const galat = kumpulkanGalat([
      [nilai.nama_usaha.length > 0, 'Nama usaha wajib diisi.'],
      [nilai.no_wa.length > 0, 'Nomor HP wajib diisi.'],
      [nilai.alamat.length > 0, 'Alamat wajib diisi.'],
      [Number.isFinite(lat) && lat >= -90 && lat <= 90, 'Pilih alamat dari daftar saran agar lokasi (lintang) terisi dari peta.'],
      [Number.isFinite(lng) && lng >= -180 && lng <= 180, 'Pilih alamat dari daftar saran agar lokasi (bujur) terisi dari peta.'],
    ]);
    const sudah = await cariPengepulSaya(req);
    if (sudah) galat.push('Anda sudah terdaftar sebagai pengepul.');

    if (galat.length > 0) {
      return res.status(400).render('pengepul/daftar', {
        judul: 'Daftar sebagai Pengepul — BumiKarya',
        pengepulSaya: sudah,
        galat: galat.join(' '),
        nilai,
      });
    }

    const wilayahId = await cariWilayahKetintang();
    if (!wilayahId) {
      return res.status(400).render('pengepul/daftar', {
        judul: 'Daftar sebagai Pengepul — BumiKarya',
        pengepulSaya: sudah,
        galat: 'Data wilayah belum tersedia. Hubungi admin.',
        nilai,
      });
    }

    await pool.execute(
      `INSERT INTO pengepul (user_id, wilayah_id, nama_usaha, alamat, lat, lng,
                             no_wa, jam_buka, terverifikasi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [req.session.user.id, wilayahId, nilai.nama_usaha, nilai.alamat,
       lat, lng, nilai.no_wa, nilai.jam_buka || null]
    );
    aturPesan(req, 'Pendaftaran pengepul berhasil dikirim. Menunggu verifikasi admin, setelah itu usahamu muncul di peta.', 'sukses');
    return res.redirect('/peta');
  } catch (err) {
    return next(err);
  }
});

router.use(wajibLogin, wajibRole('pengepul'));

// Cari data pengepul milik pengguna yang sedang login (atau null bila belum ada).
async function cariPengepulSaya(req) {
  const [baris] = await pool.execute(
    'SELECT * FROM pengepul WHERE user_id = ? LIMIT 1',
    [req.session.user.id]
  );
  return baris.length > 0 ? baris[0] : null;
}

// Pastikan setoran memang milik pengepul ini; kembalikan barisnya atau null.
async function cariSetoranMilik(conn, setoranId, pengepulId) {
  const [baris] = await conn.execute(
    'SELECT * FROM setoran WHERE id = ? AND pengepul_id = ?',
    [setoranId, pengepulId]
  );
  return baris.length > 0 ? baris[0] : null;
}

// GET /pengepul/dasbor — antrean setoran masuk (FIFO, nomor antrean tampil).
router.get('/dasbor', async (req, res, next) => {
  try {
    const pengepul = await cariPengepulSaya(req);
    if (!pengepul) {
      aturPesan(req, 'Akun Anda belum terhubung dengan data pengepul. Hubungi admin.', 'galat');
      return res.render('pengepul/dasbor', {
        judul: 'Dasbor Pengepul — BumiKarya',
        pengepul: null,
        antrean: [],
        riwayat: [],
      });
    }
    const antrean = await muatAntreanSetoran(pool, pengepul.id);
    const daftar = typeof antrean.toArray === 'function' ? antrean.toArray() : [];
    // Lengkapi tiap setoran dengan rincian itemnya.
    for (const s of daftar) {
      const [item] = await pool.execute(
        `SELECT si.*, k.nama AS nama_kategori FROM setoran_item si
          JOIN kategori k ON k.id = si.kategori_id WHERE si.setoran_id = ? ORDER BY si.urutan`,
        [s.id]
      );
      s.items = item;
    }
    const [riwayat] = await pool.execute(
      `SELECT s.*, u.nama AS nama_warga FROM setoran s
        JOIN users u ON u.id = s.user_id
       WHERE s.pengepul_id = ? AND s.status IN ('selesai','ditolak','dibatalkan')
       ORDER BY s.created_at DESC LIMIT 20`,
      [pengepul.id]
    );
    return res.render('pengepul/dasbor', {
      judul: 'Dasbor Pengepul — BumiKarya',
      pengepul,
      antrean: daftar,
      antreanSetoran: daftar,
      setoran: daftar,
      riwayat,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /pengepul/setoran/:id/terima — terima setoran (menunggu -> diterima).
router.post('/setoran/:id/terima', async (req, res, next) => {
  try {
    const pengepul = await cariPengepulSaya(req);
    if (!pengepul) return res.redirect('/pengepul/dasbor');
    const [hasil] = await pool.execute(
      "UPDATE setoran SET status = 'diterima' WHERE id = ? AND pengepul_id = ? AND status = 'menunggu'",
      [Number(req.params.id), pengepul.id]
    );
    aturPesan(req,
      hasil.affectedRows > 0 ? 'Setoran diterima.' : 'Setoran tidak bisa diterima.',
      hasil.affectedRows > 0 ? 'sukses' : 'galat');
    return res.redirect('/pengepul/dasbor');
  } catch (err) {
    return next(err);
  }
});

// POST /pengepul/setoran/:id/tolak — tolak setoran (menunggu -> ditolak).
router.post('/setoran/:id/tolak', async (req, res, next) => {
  try {
    const pengepul = await cariPengepulSaya(req);
    if (!pengepul) return res.redirect('/pengepul/dasbor');
    const [hasil] = await pool.execute(
      "UPDATE setoran SET status = 'ditolak' WHERE id = ? AND pengepul_id = ? AND status IN ('menunggu','diterima')",
      [Number(req.params.id), pengepul.id]
    );
    aturPesan(req,
      hasil.affectedRows > 0 ? 'Setoran ditolak.' : 'Setoran tidak bisa ditolak.',
      hasil.affectedRows > 0 ? 'sukses' : 'galat');
    return res.redirect('/pengepul/dasbor');
  } catch (err) {
    return next(err);
  }
});

// POST /pengepul/setoran/:id/selesai — TRANSAKSI: input berat aktual per item
// + harga, hitung total berat & rupiah, poin = 10 poin/kg (sesuai pengaturan),
// tambah poin ke warga, tandai setoran selesai.
router.post('/setoran/:id/selesai', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const pengepul = await cariPengepulSaya(req);
    if (!pengepul) {
      await conn.rollback();
      return res.redirect('/pengepul/dasbor');
    }
    const setoranId = Number(req.params.id);
    const setoran = await cariSetoranMilik(conn, setoranId, pengepul.id);
    if (!setoran || !['menunggu', 'diterima'].includes(setoran.status)) {
      await conn.rollback();
      aturPesan(req, 'Setoran tidak ditemukan atau sudah diproses.', 'galat');
      return res.redirect('/pengepul/dasbor');
    }
    // Berat aktual & harga dikirim per item oleh form dasbor pengepul:
    // bentuk bersarang items[][setoran_item_id, berat_aktual_kg, harga_per_kg];
    // terima juga bentuk datar item_id[] / berat_aktual_kg[] / harga_per_kg[].
    let itemIds = [];
    let beratList = [];
    let hargaList = [];
    if (Array.isArray(req.body.items)) {
      for (const it of req.body.items) {
        itemIds.push(it.setoran_item_id);
        beratList.push(it.berat_aktual_kg);
        hargaList.push(it.harga_per_kg);
      }
    } else if (req.body.items && typeof req.body.items === 'object') {
      for (const it of Object.values(req.body.items)) {
        itemIds.push(it.setoran_item_id);
        beratList.push(it.berat_aktual_kg);
        hargaList.push(it.harga_per_kg);
      }
    } else {
      itemIds = [].concat(req.body.item_id || []);
      beratList = [].concat(req.body.berat_aktual_kg || []);
      hargaList = [].concat(req.body.harga_per_kg || []);
    }
    const [itemDb] = await conn.execute(
      'SELECT id, kategori_id FROM setoran_item WHERE setoran_id = ? FOR UPDATE',
      [setoranId]
    );
    if (itemDb.length === 0 || itemIds.length !== itemDb.length) {
      await conn.rollback();
      aturPesan(req, 'Data berat aktual belum lengkap.', 'galat');
      return res.redirect('/pengepul/dasbor');
    }
    let totalBerat = 0;
    let totalRupiah = 0;
    for (let i = 0; i < itemDb.length; i += 1) {
      const berat = Number(beratList[i]);
      const harga = Number(hargaList[i]);
      const galat = kumpulkanGalat([
        [angkaPositif(berat), 'Berat aktual tiap item harus lebih dari 0.'],
        [Number.isFinite(harga) && harga >= 0, 'Harga per kg tiap item harus angka nol atau lebih.'],
      ]);
      if (galat.length > 0) {
        await conn.rollback();
        aturPesan(req, galat.join(' '), 'galat');
        return res.redirect('/pengepul/dasbor');
      }
      totalBerat += berat;
      totalRupiah += Math.round(berat * harga);
      await conn.execute(
        'UPDATE setoran_item SET berat_aktual_kg = ?, harga_per_kg = ? WHERE id = ?',
        [berat, harga, itemDb[i].id]
      );
    }
    const pengaturan = await bacaPengaturan(conn);
    const poinDidapat = Math.round(totalBerat * pengaturan.poin_per_kg);
    await conn.execute(
      `UPDATE setoran SET status = 'selesai', total_berat_kg = ?, total_rupiah = ?,
                        poin_didapat = ? WHERE id = ?`,
      [totalBerat.toFixed(2), totalRupiah, poinDidapat, setoranId]
    );
    if (poinDidapat > 0) {
      await tambahPoin(conn, setoran.user_id, 'setor_bekas', poinDidapat,
        { setoranId }, `Poin setor ${totalBerat.toFixed(2)} kg ke ${pengepul.nama_usaha}`);
    }
    await conn.commit();
    aturPesan(req, `Setoran selesai. Warga mendapat ${poinDidapat} poin.`, 'sukses');
    return res.redirect('/pengepul/dasbor');
  } catch (err) {
    await conn.rollback();
    return next(err);
  } finally {
    conn.release();
  }
});

// GET /pengepul/harga — kelola harga beli barang bekas per kategori.
router.get('/harga', async (req, res, next) => {
  try {
    const pengepul = await cariPengepulSaya(req);
    if (!pengepul) {
      aturPesan(req, 'Akun Anda belum terhubung dengan data pengepul. Hubungi admin.', 'galat');
      return res.render('pengepul/harga', {
        judul: 'Harga Barang Bekas — BumiKarya',
        pengepul: null,
        harga: [],
        kategoriDropdown: [],
      });
    }
    const [harga] = await pool.execute(
      `SELECT k.id AS kategori_id, k.nama AS nama_kategori,
              COALESCE(h.harga_per_kg, 0) AS harga_per_kg
         FROM kategori k
         LEFT JOIN harga_bekas h
           ON h.kategori_id = k.id AND h.pengepul_id = ?
        WHERE k.tipe = 'bekas'
        ORDER BY k.nama`,
      [pengepul.id]
    );
    const tree = await muatPohonKategori(pool, 'bekas');
    return res.render('pengepul/harga', {
      judul: 'Harga Barang Bekas — BumiKarya',
      pengepul,
      harga,
      kategoriDropdown: kategoriKeDropdown(tree),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /pengepul/harga — simpan/ubah harga per kategori (upsert).
// Form pengepul/harga.ejs mengirim peta harga[kategori_id] untuk SEMUA
// kategori bekas sekaligus; terima juga kiriman satu kategori
// (kategori_id + harga_per_kg) sebagai cadangan.
router.post('/harga', async (req, res, next) => {
  try {
    const pengepul = await cariPengepulSaya(req);
    if (!pengepul) return res.redirect('/pengepul/dasbor');

    const daftarHarga = [];
    if (req.body.harga && typeof req.body.harga === 'object') {
      for (const [katId, nilai] of Object.entries(req.body.harga)) {
        daftarHarga.push({ kategoriId: Number(katId), hargaPerKg: Number(nilai) });
      }
    } else if (req.body.kategori_id) {
      daftarHarga.push({ kategoriId: Number(req.body.kategori_id), hargaPerKg: Number(req.body.harga_per_kg) });
    }
    const galat = [];
    for (const h of daftarHarga) {
      if (!Number.isInteger(h.kategoriId) || h.kategoriId <= 0) galat.push('Kategori tidak valid.');
      if (!Number.isFinite(h.hargaPerKg) || h.hargaPerKg < 0) galat.push('Harga per kg harus angka nol atau lebih.');
    }
    if (daftarHarga.length === 0) galat.push('Tidak ada harga yang dikirim.');
    if (galat.length > 0) {
      aturPesan(req, [...new Set(galat)].join(' '), 'galat');
      return res.redirect('/pengepul/harga');
    }
    for (const h of daftarHarga) {
      await pool.execute(
        `INSERT INTO harga_bekas (pengepul_id, kategori_id, harga_per_kg)
         VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE harga_per_kg = VALUES(harga_per_kg)`,
        [pengepul.id, h.kategoriId, h.hargaPerKg]
      );
    }
    aturPesan(req, 'Harga berhasil disimpan.', 'sukses');
    return res.redirect('/pengepul/harga');
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
