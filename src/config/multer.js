// Konfigurasi upload foto produk (multer).
// Foto disimpan di public/uploads dengan nama unik; hanya gambar jpg/jpeg/png/webp
// yang diterima. Batas ukuran file dibaca dari pengaturan sistem
// (`ukuran_gambar_maks_kb`, bawaan 2048 KB = 2 MB) dan diterapkan di sini,
// jadi admin bisa mengubahnya dari halaman Pengaturan Sistem tanpa
// mengubah kode. Nilai dibaca ulang paling cepat tiap 60 detik (cache).
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

// Direktori tujuan upload: /tmp/bumikarya-uploads di Vercel (filesystem
// deployment hanya-baca, jadi public/uploads tidak bisa ditulis saat
// runtime), public/uploads saat jalan lokal. Berlaku untuk semua storage
// di file ini (foto produk dan bukti bayar).
function direktoriUpload() {
  if (process.env.VERCEL) {
    const dir = '/tmp/bumikarya-uploads';
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
  return path.join(__dirname, '..', '..', 'public', 'uploads');
}

const BAWAN_KB = 2048; // 2 MB
const TTL_CACHE_MS = 60 * 1000;

// Cache batas terakhir + kapan dibaca, supaya tiap upload tidak selalu
// menanyakan database.
const cacheBatas = { kb: BAWAN_KB, dimuatAt: 0 };

// Baca batas ukuran gambar produk (KB) dari pengaturan sistem.
// Bila tabel/kunci belum ada atau nilainya tidak valid, pakai nilai
// terakhir yang berhasil dibaca (atau bawaan 2048 KB).
async function bacaBatasUkuranKb() {
  const sekarang = Date.now();
  if (sekarang - cacheBatas.dimuatAt < TTL_CACHE_MS) return cacheBatas.kb;
  try {
    const [baris] = await pool.execute(
      "SELECT nilai FROM pengaturan_sistem WHERE kunci = 'ukuran_gambar_maks_kb'"
    );
    const kb = baris.length > 0 ? parseInt(baris[0].nilai, 10) : NaN;
    if (Number.isInteger(kb) && kb > 0) cacheBatas.kb = kb;
  } catch (err) {
    // Database/tabel belum siap: tetap pakai nilai terakhir/bawaan.
  }
  cacheBatas.dimuatAt = sekarang;
  return cacheBatas.kb;
}

// Reset cache batas (dipakai test setelah mengubah pengaturan).
function resetCacheBatasUkuran() {
  cacheBatas.dimuatAt = 0;
}

// Format batas ukuran untuk pesan galat, mis. 2048 -> '2 MB',
// 1536 -> '1,5 MB', 512 -> '512 KB'.
function formatBatasUkuran(kb) {
  const angka = Number(kb) || BAWAN_KB;
  if (angka >= 1024 && angka % 1024 === 0) return `${angka / 1024} MB`;
  if (angka >= 1024) return `${(angka / 1024).toFixed(1).replace('.', ',')} MB`;
  return `${angka} KB`;
}

const penyimpanan = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, direktoriUpload());
  },
  filename(req, file, cb) {
    const ekstensi = path.extname(file.originalname).toLowerCase();
    const unik = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `produk-${unik}${ekstensi}`);
  },
});

const TIPE_DITERIMA = new Set(['image/jpeg', 'image/png', 'image/webp']);

function filterFile(req, file, cb) {
  const ekstensi = path.extname(file.originalname).toLowerCase();
  const ekstensiDiterima = ['.jpg', '.jpeg', '.png', '.webp'].includes(ekstensi);
  if (TIPE_DITERIMA.has(file.mimetype) && ekstensiDiterima) return cb(null, true);
  return cb(new Error('Foto harus berupa gambar JPG, PNG, atau WebP.'));
}

// Instance multer per batas ukuran (dibuat sekali per nilai KB).
const uploadPerBatas = new Map();
function buatUploadFoto(kb) {
  if (!uploadPerBatas.has(kb)) {
    uploadPerBatas.set(
      kb,
      multer({
        storage: penyimpanan,
        fileFilter: filterFile,
        limits: { fileSize: kb * 1024 },
      }).single('foto')
    );
  }
  return uploadPerBatas.get(kb);
}

// Middleware upload satu foto dari kolom form bernama `foto`.
// Batas ukuran diambil dari pengaturan sistem; file yang melebihi batas
// ditolak dengan pesan yang menyebut batasnya, mis.
// "Ukuran gambar maksimal 2 MB." Route pemanggil menampilkan
// err.message sebagai pesan galat ke penjual.
function uploadFotoProduk(req, res, next) {
  bacaBatasUkuranKb()
    .then((kb) => {
      buatUploadFoto(kb)(req, res, (err) => {
        if (err && err.code === 'LIMIT_FILE_SIZE') {
          return next(new Error(`Ukuran gambar maksimal ${formatBatasUkuran(kb)}.`));
        }
        return next(err);
      });
    })
    .catch((err) => next(err));
}

// Upload bukti bayar / bukti transfer (dipakai halaman pembayaran & pencairan).
// Hanya gambar jpg/jpeg/png, maksimal 2 MB, nama file diacak, simpan di public/uploads.
const penyimpananBukti = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, direktoriUpload());
  },
  filename(req, file, cb) {
    const ekstensi = path.extname(file.originalname).toLowerCase();
    const unik = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `bukti-${unik}${ekstensi}`);
  },
});

const TIPE_BUKTI_DITERIMA = new Set(['image/jpeg', 'image/png']);

function filterBukti(req, file, cb) {
  const ekstensi = path.extname(file.originalname).toLowerCase();
  const ekstensiDiterima = ['.jpg', '.jpeg', '.png'].includes(ekstensi);
  if (TIPE_BUKTI_DITERIMA.has(file.mimetype) && ekstensiDiterima) return cb(null, true);
  return cb(new Error('Bukti bayar harus berupa gambar JPG atau PNG.'));
}

const uploadBukti = multer({
  storage: penyimpananBukti,
  fileFilter: filterBukti,
  limits: { fileSize: 2 * 1024 * 1024 }, // maksimal 2 MB
});

// Middleware upload satu bukti dari kolom form bernama `bukti`.
const uploadBuktiBayar = uploadBukti.single('bukti');

const upload = multer({
  storage: penyimpanan,
  fileFilter: filterFile,
  limits: { fileSize: BAWAN_KB * 1024 }, // maksimal 2 MB (bawaan)
});

module.exports = {
  upload,
  uploadFotoProduk,
  uploadBuktiBayar,
  bacaBatasUkuranKb,
  formatBatasUkuran,
  resetCacheBatasUkuran,
  BAWAN_KB,
};
