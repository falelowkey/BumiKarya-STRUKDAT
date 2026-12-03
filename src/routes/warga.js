// Route warga: dasbor, keranjang & checkout, pesanan, toko saya,
// setoran barang bekas, dan poin saya. Semua route di sini wajib login
// dan hanya untuk role warga.
const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { wajibLogin, wajibRole, aturPesan } = require('../middleware/auth');
const { cekTokenCsrf } = require('../middleware/csrf');
const { wajibIsi, angkaPositif, bilanganBulatNolAtauLebih, panjangMaks, kumpulkanGalat } = require('../middleware/validasi');
const { uploadFotoProduk, uploadBuktiBayar } = require('../config/multer');
const {
  muatKeranjang,
  hitungTotalKeranjang,
  tambahKeKeranjang,
  hapusDariKeranjang,
  undoTerakhir,
  listKeArray,
} = require('../services/keranjang');
const { bacaPengaturan, tambahPoin, hitungPotonganGabungan, hitungPoinBeli } = require('../services/poin');
const { sapaan } = require('../utils/sapaan');
const { muatPohonKategori, kategoriKeDropdown } = require('../services/pohon');
const { muatAntreanSetoran, nomorAntreanBerikutnya, muatAntreanPesanan } = require('../services/antrean');
const { catatAktivitas } = require('../services/riwayat');

// Service escrow/moderasi (kontrak subagent paralel: pengaturan, komisi,
// payment, moderasi). Dimuat secara defensif agar aplikasi tetap jalan bila
// file-nya belum ada; route yang membutuhkannya menampilkan pesan galat
// yang jelas, bukan membuat server gagal start.
function muatService(nama) {
  try {
    return require(`../services/${nama}`);
  } catch (err) {
    console.error(`Service ${nama} belum tersedia: ${err.message}`);
    return null;
  }
}
const layananPengaturan = muatService('pengaturan');
const layananKomisi = muatService('komisi');
const layananPembayaran = muatService('payment');
const layananModerasi = muatService('moderasi');
// Service revisi 2 dari subagent A (kontrak: klaim.js, voucher.js,
// notifikasi.js). Bila belum ada, route yang membutuhkannya menampilkan
// pesan yang jelas, bukan membuat server gagal start.
const layananKlaim = muatService('klaim');
const layananVoucher = muatService('voucher');
const layananNotifikasi = muatService('notifikasi');

// Bantuan: service escrow/moderasi sudah tersedia atau belum.
function layananEscrowSiap() {
  return Boolean(layananPengaturan && layananKomisi && layananPembayaran && layananModerasi);
}

// Label status dana sebuah pesanan (dipakai halaman pesanan pembeli & toko).
function labelStatusDana(p) {
  if (!p.pembayaran_id) return 'Dibayar langsung (pesanan lama)';
  switch (p.status_pembayaran) {
    case 'menunggu_bayar': return 'Menunggu pembayaran';
    case 'menunggu_verifikasi': return 'Menunggu verifikasi admin';
    case 'ditolak_bukti': return 'Bukti bayar ditolak — silakan unggah ulang';
    case 'kedaluwarsa': return 'Pembayaran kedaluwarsa';
    case 'refund': return 'Dana dikembalikan ke pembeli';
    case 'dana_ditahan':
      if (p.status_pencairan === 'sudah_cair') return 'Dana dicairkan';
      if (p.status_pencairan === 'siap_cair') return 'Siap dicairkan ke penjual';
      if (p.status === 'selesai') return 'Selesai — menunggu pencairan';
      if (p.status === 'dikirim') return 'Dana ditahan — pesanan dikirim';
      if (p.status === 'diproses') return 'Dana ditahan — pesanan diproses';
      return 'Dana ditahan — siap diproses penjual';
    default: return 'Menunggu dana ditahan';
  }
}

// (Revisi 4, Pengguna 7) Rekening admin untuk instruksi bayar. Bila admin
// belum mengisi rekening asli (masih 'TODO'/kosong — bawaan seed), halaman
// bayar tidak boleh buntu menampilkan "TODO": pakai rekening simulasi yang
// diberi label jelas. Rekening asli yang sudah diisi selalu menang.
function rekeningBayar(pengaturanSistem) {
  const ps = pengaturanSistem || {};
  const belumDiisi = (v) => !v || String(v).trim() === '' || String(v).trim().toUpperCase() === 'TODO';
  if (belumDiisi(ps.rekening_admin_bank) || belumDiisi(ps.rekening_admin_no) || belumDiisi(ps.rekening_admin_nama)) {
    return {
      simulasi: true,
      rekening: { bank: 'Bank Simulasi', no: '1234567890', nama: 'BumiKarya Demo' },
    };
  }
  return {
    simulasi: false,
    rekening: { bank: ps.rekening_admin_bank, no: ps.rekening_admin_no, nama: ps.rekening_admin_nama },
  };
}

// Pemicu oportunistik: jalankan kedaluwarsa pembayaran + auto-selesai pesanan
// saat halaman dibuka (tidak menggagalkan halaman bila error). Penjadwalan
// resmi ada di scripts/auto-selesai.js (cron), ini hanya pemicu tambahan.
async function jalankanTugasOportunistik() {
  if (!layananPembayaran || !layananPengaturan) return;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    try {
      const pengaturan = await layananPengaturan.bacaPengaturanSistem(conn);
      await layananPembayaran.prosesKedaluarsa(conn);
      await layananPembayaran.prosesAutoSelesai(conn, pengaturan.auto_selesai_hari || 3);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
  } catch (err) {
    console.error('Tugas oportunistik gagal (diabaikan):', err.message);
  } finally {
    conn.release();
  }
}

// Harga minimum produk dari pengaturan sistem (komisi per item + tambahan).
// Mengembalikan null bila service pengaturan/komisi belum tersedia.
async function hitungHargaMinimum(sumber) {
  if (!layananPengaturan || !layananKomisi) return null;
  try {
    const ps = await layananPengaturan.bacaPengaturanSistem(sumber);
    return layananKomisi.hargaMinimum(
      Number(ps.komisi_per_item) || 0,
      Number(ps.harga_minimum_tambahan) || 0
    );
  } catch (err) {
    return null;
  }
}

// Semua route di sini wajib login dan hanya untuk role warga.
// Router ini dipasang di '/' (jalur pendek) dan '/warga', jadi lewati jalur
// yang bukan milik warga (mis. /pengepul/*, /admin/*, dan router bersama
// revisi 2: /notifikasi, /pesan, /profil) agar tidak memblokir router
// yang dipasang sesudahnya.
router.use((req, res, next) => {
  // Periksa batas segmen path (bukan awalan mentah): '/pesanan' milik warga
  // dan TIDAK boleh dilewati sebagai '/pesan' (dulu startsWith('/pesan')
  // membuat GET /pesanan dan POST /pesanan/:id/selesai 404).
  const diLuarWarga = ['/pengepul', '/admin', '/notifikasi', '/pesan', '/profil']
    .some((awalan) => req.path === awalan || req.path.startsWith(`${awalan}/`));
  if (diLuarWarga) return next('router');
  return wajibLogin(req, res, () => wajibRole('warga')(req, res, next));
});

// Bantuan: ambil id pengguna dari sesi.
const userId = (req) => req.session.user.id;

// ---------- Dasbor warga ----------
router.get('/dasbor', async (req, res, next) => {
  try {
    const id = userId(req);
    const [saldo] = await pool.execute('SELECT saldo_poin, nama FROM users WHERE id = ?', [id]);
    const [pesanan] = await pool.execute(
      `SELECT p.*, u.nama AS nama_penjual FROM pesanan p
        JOIN users u ON u.id = p.penjual_id
       WHERE p.pembeli_id = ? ORDER BY p.created_at DESC LIMIT 5`,
      [id]
    );
    const [setoran] = await pool.execute(
      `SELECT s.*, pg.nama_usaha FROM setoran s
        JOIN pengepul pg ON pg.id = s.pengepul_id
       WHERE s.user_id = ? ORDER BY s.created_at DESC LIMIT 5`,
      [id]
    );
    const [produkSaya] = await pool.execute(
      'SELECT COUNT(*) AS total FROM produk WHERE penjual_id = ? AND aktif = 1',
      [id]
    );
    const [jumlahPesanan] = await pool.execute(
      'SELECT COUNT(*) AS total FROM pesanan WHERE pembeli_id = ?',
      [id]
    );
    const [jumlahSetoran] = await pool.execute(
      'SELECT COUNT(*) AS total FROM setoran WHERE user_id = ?',
      [id]
    );
    const setoranAktif = setoran.find((s) => ['menunggu', 'diterima'].includes(s.status)) || null;
    const namaPengguna = saldo[0] ? saldo[0].nama : '';
    return res.render('warga/dasbor', {
      judul: 'Dasbor — BumiKarya',
      nama: namaPengguna,
      // (Revisi 2, Pengguna 13) Sapaan mengikuti jam saat halaman dibuka.
      sapaan: sapaan(namaPengguna),
      saldoPoin: saldo[0] ? Number(saldo[0].saldo_poin) : 0,
      pesananTerbaru: pesanan,
      setoranTerbaru: setoran,
      jumlahProdukSaya: Number(produkSaya[0].total),
      jumlahPesanan: Number(jumlahPesanan[0].total),
      jumlahSetoran: Number(jumlahSetoran[0].total),
      setoranAktif,
    });
  } catch (err) {
    return next(err);
  }
});

// ---------- Keranjang ----------
router.get('/keranjang', async (req, res, next) => {
  try {
    const list = await muatKeranjang(pool, userId(req));
    const items = listKeArray(list);
    return res.render('warga/keranjang', {
      judul: 'Keranjang — BumiKarya',
      items,
      total: hitungTotalKeranjang(list),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/keranjang/tambah', async (req, res, next) => {
  try {
    const produkId = Number(req.body.produk_id);
    const jumlah = Number(req.body.jumlah) || 1;
    await tambahKeKeranjang(pool, userId(req), produkId, jumlah);
    aturPesan(req, 'Produk masuk ke keranjang.', 'sukses');
    return res.redirect(req.body.kembali || '/keranjang');
  } catch (err) {
    if (err.message.includes('tidak ditemukan') || err.message.includes('stok') || err.message.includes('disetujui')) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('back');
    }
    return next(err);
  }
});

router.post('/keranjang/hapus/:produkId', async (req, res, next) => {
  try {
    await hapusDariKeranjang(pool, userId(req), Number(req.params.produkId));
    aturPesan(req, 'Produk dihapus dari keranjang.', 'sukses');
    return res.redirect('/keranjang');
  } catch (err) {
    return next(err);
  }
});

// Hapus lewat body (form di keranjang.ejs mengirim produk_id tersembunyi).
router.post('/keranjang/hapus', async (req, res, next) => {
  try {
    await hapusDariKeranjang(pool, userId(req), Number(req.body.produk_id));
    aturPesan(req, 'Produk dihapus dari keranjang.', 'sukses');
    return res.redirect('/keranjang');
  } catch (err) {
    return next(err);
  }
});

// Ubah jumlah item keranjang (jumlah 0 = hapus item).
router.post('/keranjang/ubah', async (req, res, next) => {
  try {
    const produkId = Number(req.body.produk_id);
    const jumlah = Number(req.body.jumlah);
    if (!Number.isInteger(produkId) || produkId <= 0 || !Number.isFinite(jumlah)) {
      aturPesan(req, 'Jumlah tidak valid.', 'galat');
      return res.redirect('/keranjang');
    }
    if (jumlah <= 0) {
      await hapusDariKeranjang(pool, userId(req), produkId);
      aturPesan(req, 'Produk dihapus dari keranjang.', 'sukses');
      return res.redirect('/keranjang');
    }
    const [produk] = await pool.execute('SELECT stok FROM produk WHERE id = ?', [produkId]);
    const stok = produk.length > 0 ? Number(produk[0].stok) : 0;
    const jumlahAkhir = Math.min(Math.floor(jumlah), Math.max(stok, 1));
    await pool.execute(
      'UPDATE keranjang_item SET jumlah = ? WHERE user_id = ? AND produk_id = ?',
      [jumlahAkhir, userId(req), produkId]
    );
    aturPesan(req, 'Jumlah produk di keranjang diubah.', 'sukses');
    return res.redirect('/keranjang');
  } catch (err) {
    return next(err);
  }
});

// Batalkan aksi keranjang/produk terakhir.
router.post('/keranjang/undo', async (req, res, next) => {
  try {
    const hasil = await undoTerakhir(pool, userId(req));
    aturPesan(req, hasil.pesan, hasil.berhasil ? 'sukses' : 'galat');
    return res.redirect(req.body.kembali || '/keranjang');
  } catch (err) {
    return next(err);
  }
});

// ---------- Checkout ----------
router.get('/checkout', async (req, res, next) => {
  try {
    const list = await muatKeranjang(pool, userId(req));
    const items = listKeArray(list);
    if (items.length === 0) {
      aturPesan(req, 'Keranjang masih kosong.', 'galat');
      return res.redirect('/keranjang');
    }
    const pengaturan = await bacaPengaturan(pool);
    const [saldo] = await pool.execute('SELECT saldo_poin FROM users WHERE id = ?', [userId(req)]);
    // (Revisi 2, Pengguna 10) Daftar voucher AKTIF milik pengguna untuk dipilih.
    let voucherAktif = [];
    if (layananVoucher) {
      try {
        const semua = await layananVoucher.daftarVoucher(pool, userId(req));
        voucherAktif = (Array.isArray(semua) ? semua : []).filter((v) => v.status === 'aktif');
      } catch (err) {
        console.error('Gagal memuat voucher (diabaikan):', err.message);
        voucherAktif = [];
      }
    }
    return res.render('warga/checkout', {
      judul: 'Checkout — BumiKarya',
      items,
      subtotal: hitungTotalKeranjang(list),
      saldoPoin: Number(saldo[0].saldo_poin),
      pengaturan,
      nilaiPoinRupiah: pengaturan.nilai_poin_rupiah,
      voucherAktif,
      daftarVoucher: voucherAktif,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /checkout — TRANSAKSI ESCROW: kunci saldo poin + stok (FOR UPDATE),
// buat SATU pembayaran ke admin lalu pesanan per penjual dengan komisi dan
// dana penjual, potong poin, kurangi stok, kosongkan keranjang.
// Poin beli dicatat di pesanan tapi BELUM masuk saldo; poin masuk saat
// pesanan dikonfirmasi selesai. Pembeli diarahkan ke halaman pembayaran.
router.post('/checkout', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const id = userId(req);
    const list = await muatKeranjang(conn, id);
    const items = listKeArray(list);
    if (items.length === 0) {
      await conn.rollback();
      aturPesan(req, 'Keranjang masih kosong.', 'galat');
      return res.redirect('/keranjang');
    }
    if (!layananEscrowSiap()) {
      await conn.rollback();
      aturPesan(req, 'Fitur pembayaran belum tersedia. Silakan coba lagi nanti.', 'galat');
      return res.redirect('/keranjang');
    }
    const pengaturan = await bacaPengaturan(conn);
    const pengaturanSistem = await layananPengaturan.bacaPengaturanSistem(conn);
    const subtotal = hitungTotalKeranjang(list);
    // Form checkout mengirim `poinDipakai`; terima juga `poin_dipakai`.
    const poinDiminta = Number(req.body.poinDipakai ?? req.body.poin_dipakai) || 0;
    const alamatKirim = (req.body.alamat_kirim || '').trim();
    // (Revisi 2, Pengguna 10) Kode voucher (opsional). Validasi di DALAM
    // transaksi: voucher yang tidak valid/terpakai/bukan milik pengguna
    // menggagalkan checkout dengan pesan jelas (tidak diam-diam diabaikan).
    const kodeVoucher = String(req.body.kode_voucher ?? req.body.kodeVoucher ?? '').trim();
    let potonganVoucher = 0;
    if (kodeVoucher) {
      if (!layananVoucher) {
        await conn.rollback();
        aturPesan(req, 'Fitur voucher belum tersedia. Silakan coba lagi nanti.', 'galat');
        return res.redirect('/checkout');
      }
      try {
        // Teruskan koneksi transaksi agar pemakaian voucher ikut rollback
        // bila checkout gagal di langkah berikutnya.
        const hasilVoucher = await layananVoucher.pakaiVoucher(conn, kodeVoucher, id);
        potonganVoucher = Number(hasilVoucher && hasilVoucher.nilai) || 0;
        if (potonganVoucher <= 0) throw new Error('Voucher tidak valid.');
      } catch (err) {
        await conn.rollback();
        aturPesan(req, err.message || 'Voucher tidak valid atau sudah terpakai.', 'galat');
        return res.redirect('/checkout');
      }
    }

    // Kunci saldo poin pembeli agar tidak berubah di tengah checkout.
    const [saldoBaris] = await conn.execute(
      'SELECT saldo_poin FROM users WHERE id = ? FOR UPDATE',
      [id]
    );
    const saldo = Number(saldoBaris[0].saldo_poin);
    // Potongan TOTAL (poin + voucher) dibatasi maks 50% subtotal, mengikuti
    // aturan potongan poin yang sudah ada; voucher dihitung dulu, poin hanya
    // memakai sisa ruang potongan (lihat hitungPotonganGabungan).
    const { poinDipakai, potonganPoin: potongan } = hitungPotonganGabungan(
      subtotal, poinDiminta, saldo, pengaturan, potonganVoucher
    );

    // Kelompokkan item per penjual (satu pesanan per penjual).
    const perPenjual = new Map();
    for (const item of items) {
      if (!perPenjual.has(item.penjualId)) perPenjual.set(item.penjualId, []);
      perPenjual.get(item.penjualId).push(item);
    }

    // Hitung komisi + dana penjual per pesanan dulu; tolak bila ada dana negatif.
    const komisiPerItem = Number(pengaturanSistem.komisi_per_item) || 0;
    const ditanggung = pengaturanSistem.potongan_poin_ditanggung || 'platform';
    const rincianPenjual = [];
    for (const [penjualId, itemPenjual] of perPenjual) {
      const subPenjual = itemPenjual.reduce((t, i) => t + i.harga * i.jumlah, 0);
      const jumlahItem = itemPenjual.reduce((t, i) => t + i.jumlah, 0);
      // Bagi potongan poin DAN voucher secara proporsional ke tiap pesanan.
      // potongan_rupiah di pesanan tetap berisi bagian poin saja; bagian
      // voucher hanya mengurangi total bayar (dan dana penjual bila potongan
      // ditanggung penjual, lewat potongan gabungan di hitungDanaPenjual).
      const potonganPenjual = subtotal > 0 ? Math.round((potongan * subPenjual) / subtotal) : 0;
      const voucherPenjual = subtotal > 0 ? Math.round((potonganVoucher * subPenjual) / subtotal) : 0;
      const poinPenjual = potongan > 0 ? Math.round((poinDipakai * subPenjual) / subtotal) : 0;
      const komisiAdmin = layananKomisi.hitungKomisi(jumlahItem, komisiPerItem);
      const danaPenjual = layananKomisi.hitungDanaPenjual(
        subPenjual, jumlahItem, komisiPerItem, potonganPenjual + voucherPenjual, ditanggung
      );
      if (danaPenjual < 0) {
        throw new Error(
          `Dana penjual menjadi negatif setelah dikurangi komisi (Rp ${komisiAdmin.toLocaleString('id-ID')}). Checkout dibatalkan.`
        );
      }
      rincianPenjual.push({
        penjualId, itemPenjual, subPenjual, jumlahItem,
        potonganPenjual, voucherPenjual, poinPenjual, komisiAdmin, danaPenjual,
        totalBayar: subPenjual - potonganPenjual - voucherPenjual,
        poinDidapat: hitungPoinBeli(subPenjual - potonganPenjual - voucherPenjual, pengaturan),
      });
    }

    // Buat SATU pembayaran untuk seluruh pesanan (multi-penjual, sekali bayar).
    const batasBayar = new Date(
      Date.now() + Number(pengaturanSistem.batas_bayar_jam || 24) * 60 * 60 * 1000
    );
    const pembayaran = await layananPembayaran.buatPembayaran(conn, {
      pembeliId: id,
      totalTagihan: subtotal - potongan - potonganVoucher,
      potonganPoinRupiah: potongan,
      batasBayar,
    });
    // Catat voucher yang dipakai ke pembayaran ini (tidak bisa dipakai dua
    // kali; pemakaian statusnya sudah ditandai layananVoucher.pakaiVoucher
    // di atas, di dalam transaksi yang sama). Abaikan bila kolom/tabel
    // voucher belum ada (migrasi 003 belum jalan) — checkout tetap jalan.
    if (kodeVoucher) {
      try {
        const [kolom] = await conn.execute("SHOW COLUMNS FROM voucher LIKE 'pembayaran_id'");
        if (kolom.length > 0) {
          await conn.execute(
            'UPDATE voucher SET pembayaran_id = ? WHERE kode = ? AND user_id = ?',
            [pembayaran.id, kodeVoucher, id]
          );
        }
      } catch (err) {
        console.error('Gagal mencatat pembayaran_id voucher (diabaikan):', err.message);
      }
    }

    const idPesanan = [];
    for (const r of rincianPenjual) {
      // Kunci stok tiap produk sebelum dikurangi.
      for (const item of r.itemPenjual) {
        const [stokBaris] = await conn.execute(
          'SELECT stok, status_review FROM produk WHERE id = ? FOR UPDATE',
          [item.produkId]
        );
        if (stokBaris.length === 0 || Number(stokBaris[0].stok) < item.jumlah) {
          throw new Error(`Stok produk "${item.nama}" tidak mencukupi.`);
        }
        if (stokBaris[0].status_review !== 'disetujui') {
          throw new Error(`Produk "${item.nama}" belum disetujui admin sehingga belum bisa dibeli.`);
        }
      }
      // Postgres MELARANG FOR UPDATE pada agregat (MAX/COUNT/GROUP BY):
      // "FOR UPDATE is not allowed with aggregate functions". Karena itu
      // kunci dulu baris-baris pesanan penjual itu (tanpa agregat), lalu
      // hitung MAX tanpa FOR UPDATE — masih dalam transaksi yang sama,
      // jadi nomor antrean tetap konsisten. Bila penjual belum punya
      // pesanan, tidak ada baris yang terkunci; nomor_antrean tidak
      // UNIQUE (hanya urutan tampil), jadi duplikat sesekali tidak fatal.
      await conn.execute(
        'SELECT id FROM pesanan WHERE penjual_id = ? ORDER BY id FOR UPDATE',
        [r.penjualId]
      );
      const [maks] = await conn.execute(
        'SELECT COALESCE(MAX(nomor_antrean), 0) AS maks FROM pesanan WHERE penjual_id = ?',
        [r.penjualId]
      );
      const [hasil] = await conn.execute(
        `INSERT INTO pesanan
           (pembeli_id, penjual_id, subtotal, poin_dipakai, potongan_rupiah,
            total_bayar, poin_didapat, nomor_antrean, alamat_kirim,
            pembayaran_id, jumlah_item, komisi_admin, dana_penjual)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, r.penjualId, r.subPenjual, r.poinPenjual, r.potonganPenjual, r.totalBayar,
         r.poinDidapat, Number(maks[0].maks) + 1, alamatKirim || null,
         pembayaran.id, r.jumlahItem, r.komisiAdmin, r.danaPenjual]
      );
      const pesananId = hasil.insertId;
      idPesanan.push(pesananId);
      for (const item of r.itemPenjual) {
        await conn.execute(
          'INSERT INTO pesanan_item (pesanan_id, produk_id, jumlah, harga_satuan) VALUES (?, ?, ?, ?)',
          [pesananId, item.produkId, item.jumlah, item.harga]
        );
        await conn.execute('UPDATE produk SET stok = stok - ? WHERE id = ?', [item.jumlah, item.produkId]);
      }
    }

    // Potong poin yang dipakai (saldo berkurang + tercatat di buku besar poin).
    if (poinDipakai > 0) {
      await tambahPoin(conn, id, 'tukar_potongan', -poinDipakai, { pesananId: idPesanan[0] }, 'Potongan harga saat checkout');
    }
    await conn.execute('DELETE FROM keranjang_item WHERE user_id = ?', [id]);
    await conn.commit();

    // (Revisi 2, Pengguna 18a/18b) Notifikasi SETELAH pembayaran + pesanan
    // berhasil dibuat, di luar transaksi. Kegagalan notif tidak menggagalkan
    // checkout (dibungkus try/catch di kirimNotifikasiAman).
    const infoNotifikasi = rincianPenjual.map((r, i) => ({
      penjualId: r.penjualId,
      pesananId: idPesanan[i],
      namaProduk: r.itemPenjual.map((it) => `${it.nama} × ${it.jumlah}`).join(', '),
    }));
    for (const info of infoNotifikasi) {
      await kirimNotifikasiAman(info.penjualId, {
        jenis: 'pesanan_baru',
        judul: 'Pesanan baru',
        isi: `Pesanan baru — ${info.namaProduk} (pesanan #${info.pesananId}). Dana ditahan admin; proses setelah dana ditahan.`,
        tautan: '/toko',
      });
    }
    try {
      const [adminBaris] = await pool.execute(
        "SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1"
      );
      if (adminBaris.length > 0) {
        await kirimNotifikasiAman(Number(adminBaris[0].id), {
          jenis: 'pesanan_baru',
          judul: 'Pesanan baru + pembayaran masuk',
          isi: `Pesanan baru + pembayaran masuk — kode ${pembayaran.kode_bayar}, total Rp ${(subtotal - potongan - potonganVoucher).toLocaleString('id-ID')}. Menunggu verifikasi bukti bayar.`,
          tautan: '/admin/pembayaran',
        });
      }
    } catch (err) {
      console.error('Notifikasi admin gagal dikirim (diabaikan):', err.message);
    }

    aturPesan(req, 'Pesanan berhasil dibuat. Silakan lakukan pembayaran sesuai instruksi.', 'sukses');
    return res.redirect(`/pembayaran/${pembayaran.kode_bayar}`);
  } catch (err) {
    await conn.rollback();
    if (err.message.includes('Stok') || err.message.includes('poin') || err.message.includes('Dana') || err.message.includes('disetujui') || err.message.includes('oucher')) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('/checkout');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

// ---------- Halaman pembayaran pembeli ----------
// GET /pembayaran/:kode — instruksi bayar ke rekening admin + unggah bukti.
// Hanya pembeli pemilik pembayaran yang boleh membuka (cegah IDOR).
router.get('/pembayaran/:kode', async (req, res, next) => {
  try {
    const kode = String(req.params.kode || '').trim();
    const [baris] = await pool.execute(
      `SELECT pb.*, u.nama AS nama_pembeli FROM pembayaran pb
        JOIN users u ON u.id = pb.pembeli_id WHERE pb.kode_bayar = ?`,
      [kode]
    );
    if (baris.length === 0 || Number(baris[0].pembeli_id) !== userId(req)) {
      return res.status(404).render('error', {
        judul: 'Pembayaran Tidak Ditemukan',
        status: 404,
        kode: 404,
        pesan: 'Pembayaran yang Anda cari tidak ada.',
      });
    }
    const pembayaran = baris[0];
    const [pesanan] = await pool.execute(
      `SELECT p.*, u.nama AS nama_penjual FROM pesanan p
        JOIN users u ON u.id = p.penjual_id
       WHERE p.pembayaran_id = ? ORDER BY p.created_at ASC`,
      [pembayaran.id]
    );
    for (const p of pesanan) {
      const [item] = await pool.execute(
        `SELECT pi.*, pr.nama, pr.foto FROM pesanan_item pi
          JOIN produk pr ON pr.id = pi.produk_id WHERE pi.pesanan_id = ?`,
        [p.id]
      );
      p.items = item;
      p.labelDana = labelStatusDana({ ...p, status_pembayaran: pembayaran.status });
    }
    let pengaturanSistem = null;
    if (layananPengaturan) {
      try {
        pengaturanSistem = await layananPengaturan.bacaPengaturanSistem(pool);
      } catch (err) { pengaturanSistem = null; }
    }
    const infoRekening = rekeningBayar(pengaturanSistem);
    return res.render('warga/pembayaran', {
      judul: 'Pembayaran — BumiKarya',
      pembayaran,
      pesanan,
      pengaturanSistem,
      rekening: infoRekening.rekening,
      rekeningSimulasi: infoRekening.simulasi,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /pembayaran/:kode/bukti — unggah bukti transfer (multipart + CSRF manual).
router.post('/pembayaran/:kode/bukti', (req, res, next) => {
  uploadBuktiBayar(req, res, async (errUpload) => {
    try {
      const kode = String(req.params.kode || '').trim();
      if (errUpload) {
        aturPesan(req, errUpload.message || 'Bukti gagal diunggah.', 'galat');
        return res.redirect(`/pembayaran/${kode}`);
      }
      // Form multipart dilewati CSRF global; periksa token di sini.
      if (!cekTokenCsrf(req)) {
        aturPesan(req, 'Formulir sudah kedaluwarsa. Silakan coba lagi.', 'galat');
        return res.redirect(`/pembayaran/${kode}`);
      }
      if (!req.file) {
        aturPesan(req, 'Pilih dulu foto bukti transfer yang akan diunggah.', 'galat');
        return res.redirect(`/pembayaran/${kode}`);
      }
      const [baris] = await pool.execute(
        'SELECT * FROM pembayaran WHERE kode_bayar = ? AND pembeli_id = ?',
        [kode, userId(req)]
      );
      if (baris.length === 0) {
        aturPesan(req, 'Pembayaran tidak ditemukan.', 'galat');
        return res.redirect('/pesanan');
      }
      const pembayaran = baris[0];
      if (!['menunggu_bayar', 'ditolak_bukti'].includes(pembayaran.status)) {
        aturPesan(req, 'Bukti bayar sudah tidak bisa diunggah untuk pembayaran ini.', 'galat');
        return res.redirect(`/pembayaran/${kode}`);
      }
      // Unggah ulang mengembalikan status ke menunggu_verifikasi + hapus alasan penolakan.
      await pool.execute(
        `UPDATE pembayaran
            SET bukti_bayar = ?, status = 'menunggu_verifikasi', alasan_penolakan = NULL
          WHERE id = ?`,
        [`/uploads/${req.file.filename}`, pembayaran.id]
      );
      // (Revisi 3 butir 18) Beri tahu semua admin: ada bukti bayar yang
      // menunggu verifikasi. Kegagalan notifikasi tidak menggagalkan unggahan.
      try {
        const [admins] = await pool.execute("SELECT id FROM users WHERE role = 'admin'");
        for (const a of admins) {
          await kirimNotifikasiAman(Number(a.id), {
            jenis: 'pembayaran_masuk',
            judul: 'Bukti bayar menunggu verifikasi',
            isi: `Bukti bayar ${kode} sudah diunggah dan menunggu verifikasi Anda. Total Rp ${Number(pembayaran.total_tagihan || 0).toLocaleString('id-ID')}.`,
            tautan: '/admin/pembayaran',
          });
        }
      } catch (err) {
        console.error('Notifikasi admin gagal dikirim (diabaikan):', err.message);
      }
      aturPesan(req, 'Bukti bayar berhasil diunggah. Menunggu verifikasi admin.', 'sukses');
      return res.redirect(`/pembayaran/${kode}`);
    } catch (err) {
      return next(err);
    }
  });
});

// ---------- Pesanan saya ----------
router.get('/pesanan', async (req, res, next) => {
  try {
    // Pemicu oportunistik: kedaluwarsa pembayaran + auto-selesai pesanan.
    await jalankanTugasOportunistik();
    let pesanan;
    try {
      // Sertakan info pembayaran tiap pesanan (kode bayar, status, batas bayar).
      [pesanan] = await pool.execute(
        `SELECT p.*, u.nama AS nama_penjual,
                pb.kode_bayar, pb.status AS status_pembayaran, pb.batas_bayar
           FROM pesanan p
           JOIN users u ON u.id = p.penjual_id
           LEFT JOIN pembayaran pb ON pb.id = p.pembayaran_id
          WHERE p.pembeli_id = ? ORDER BY p.created_at DESC`,
        [userId(req)]
      );
    } catch (err) {
      // Cadangan bila tabel pembayaran belum ada (migrasi belum diterapkan).
      [pesanan] = await pool.execute(
        `SELECT p.*, u.nama AS nama_penjual FROM pesanan p
          JOIN users u ON u.id = p.penjual_id
         WHERE p.pembeli_id = ? ORDER BY p.created_at DESC`,
        [userId(req)]
      );
    }
    for (const p of pesanan) {
      const [item] = await pool.execute(
        `SELECT pi.*, pr.nama, pr.foto FROM pesanan_item pi
          JOIN produk pr ON pr.id = pi.produk_id WHERE pi.pesanan_id = ?`,
        [p.id]
      );
      p.items = item;
      p.labelDana = labelStatusDana(p);
    }
    return res.render('warga/pesanan', { judul: 'Pesanan Saya — BumiKarya', pesanan });
  } catch (err) {
    return next(err);
  }
});

// Pembeli konfirmasi pesanan selesai -> poin beli masuk ke saldo.
// Hanya bisa dari status 'dikirim' (dana sudah ditahan, pesanan sudah dikirim).
router.post('/pesanan/:id/selesai', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const pesananId = Number(req.params.id);
    const [baris] = await conn.execute(
      'SELECT * FROM pesanan WHERE id = ? AND pembeli_id = ?',
      [pesananId, userId(req)]
    );
    if (baris.length === 0) {
      aturPesan(req, 'Pesanan tidak ditemukan.', 'galat');
      return res.redirect('/pesanan');
    }
    const pesanan = baris[0];
    if (pesanan.status === 'selesai') {
      aturPesan(req, 'Pesanan ini sudah selesai.', 'galat');
      return res.redirect('/pesanan');
    }
    if (pesanan.status !== 'dikirim') {
      aturPesan(req, 'Pesanan hanya bisa dikonfirmasi setelah statusnya dikirim.', 'galat');
      return res.redirect('/pesanan');
    }
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur konfirmasi pesanan belum tersedia.', 'galat');
      return res.redirect('/pesanan');
    }
    let hasilKonfirmasi = null;
    await conn.beginTransaction();
    try {
      hasilKonfirmasi = await layananPembayaran.konfirmasiDiterima(conn, pesananId, userId(req));
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    if (hasilKonfirmasi && hasilKonfirmasi.berhasil === false) {
      aturPesan(req, hasilKonfirmasi.pesan || 'Pesanan tidak bisa dikonfirmasi.', 'galat');
      return res.redirect('/pesanan');
    }
    aturPesan(req, `Pesanan selesai. Anda mendapat ${pesanan.poin_didapat} poin.`, 'sukses');
    return res.redirect('/pesanan');
  } catch (err) {
    return next(err);
  } finally {
    conn.release();
  }
});

// Pembeli mengajukan keluhan atas pesanan (sebelum konfirmasi selesai).
router.post('/pesanan/:id/keluhan', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const pesananId = Number(req.params.id);
    const alasan = (req.body.alasan || '').trim();
    if (!alasan) {
      aturPesan(req, 'Alasan keluhan wajib diisi.', 'galat');
      return res.redirect('/pesanan');
    }
    const [baris] = await conn.execute(
      'SELECT * FROM pesanan WHERE id = ? AND pembeli_id = ?',
      [pesananId, userId(req)]
    );
    if (baris.length === 0) {
      aturPesan(req, 'Pesanan tidak ditemukan.', 'galat');
      return res.redirect('/pesanan');
    }
    if (!['menunggu', 'diproses', 'dikirim'].includes(baris[0].status)) {
      aturPesan(req, 'Keluhan hanya bisa diajukan sebelum pesanan selesai.', 'galat');
      return res.redirect('/pesanan');
    }
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur keluhan belum tersedia.', 'galat');
      return res.redirect('/pesanan');
    }
    await conn.beginTransaction();
    let hasilKeluhan = null;
    try {
      hasilKeluhan = await layananPembayaran.ajukanKeluhan(conn, pesananId, userId(req), alasan);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    if (hasilKeluhan && hasilKeluhan.berhasil === false) {
      aturPesan(req, hasilKeluhan.pesan || 'Keluhan gagal diajukan.', 'galat');
      return res.redirect('/pesanan');
    }
    aturPesan(req, 'Keluhan berhasil diajukan. Admin akan meninjaunya.', 'sukses');
    return res.redirect('/pesanan');
  } catch (err) {
    if (err.message && err.message.includes('keluhan')) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('/pesanan');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

// ---------- Toko saya ----------
// Muat baris toko milik pengguna (tabel `toko`, migrasi 003 revisi 2).
// Mengembalikan { tabelAda, toko }: bila tabel belum ada, gate toko
// dinonaktifkan supaya fitur lama (tambah produk) tidak ikut rusak;
// route GET /toko dan /toko/buka tetap menampilkan pesan yang jelas.
async function muatToko(sumber, idPengguna) {
  try {
    const [baris] = await sumber.execute(
      'SELECT * FROM toko WHERE user_id = ? ORDER BY id DESC LIMIT 1',
      [idPengguna]
    );
    return { tabelAda: true, toko: baris.length > 0 ? baris[0] : null };
  } catch (err) {
    return { tabelAda: false, toko: null };
  }
}

// Gate "Buka Toko Saya": hanya toko berstatus 'disetujui' yang boleh
// menambah produk. Mengembalikan true bila boleh lanjut; bila tidak,
// sudah redirect + pesan, pemanggil tinggal `return`.
async function cekBolehTambahProduk(req, res) {
  const { tabelAda, toko } = await muatToko(pool, userId(req));
  if (!tabelAda) return true; // migrasi 003 belum jalan: jangan blokir fitur lama
  if (!toko) {
    aturPesan(req, 'Buka Toko Saya dulu sebelum menambah produk.', 'galat');
    res.redirect('/toko/buka');
    return false;
  }
  if (toko.status === 'menunggu') {
    aturPesan(req, 'Toko Anda masih menunggu persetujuan admin. Produk baru bisa ditambahkan setelah toko disetujui.', 'galat');
    res.redirect('/toko');
    return false;
  }
  if (toko.status === 'ditolak') {
    const alasan = toko.alasan_penolakan ? ` Alasan penolakan: ${toko.alasan_penolakan}` : '';
    aturPesan(req, `Pendaftaran toko Anda ditolak admin.${alasan} Silakan daftar ulang lewat Buka Toko Saya.`, 'galat');
    res.redirect('/toko');
    return false;
  }
  return true;
}

// Kirim notifikasi tanpa menggagalkan alur utama (checkout, dsb.).
// Dipakai setelah transaksi utama commit; kegagalan notif hanya dicatat.
async function kirimNotifikasiAman(idPengguna, isiNotifikasi) {
  if (!layananNotifikasi) return false;
  try {
    await layananNotifikasi.kirimNotifikasi(pool, idPengguna, isiNotifikasi);
    return true;
  } catch (err) {
    console.error('Notifikasi gagal dikirim (diabaikan):', err.message);
    return false;
  }
}

// Daftar produk milik pengguna + antrean pesanan masuk (FIFO).
router.get('/toko', async (req, res, next) => {
  try {
    // Pemicu oportunistik: kedaluwarsa pembayaran + auto-selesai pesanan.
    await jalankanTugasOportunistik();
    const { toko } = await muatToko(pool, userId(req));
    const [produk] = await pool.execute(
      `SELECT p.*, k.nama AS nama_kategori FROM produk p
        JOIN kategori k ON k.id = p.kategori_id
       WHERE p.penjual_id = ? ORDER BY p.created_at DESC`,
      [userId(req)]
    );
    const antrean = await muatAntreanPesanan(pool, userId(req));
    const pesananMasuk = typeof antrean.toArray === 'function' ? antrean.toArray() : [];
    // Lengkapi tiap pesanan masuk dengan status pembayaran (untuk label dana).
    try {
      const [bayar] = await pool.execute(
        `SELECT ps.id AS pesanan_id, pb.status AS status_pembayaran
           FROM pesanan ps LEFT JOIN pembayaran pb ON pb.id = ps.pembayaran_id
          WHERE ps.penjual_id = ? AND ps.status IN ('menunggu','diproses','dikirim')`,
        [userId(req)]
      );
      const statusBayar = new Map(bayar.map((b) => [Number(b.pesanan_id), b.status_pembayaran]));
      for (const p of pesananMasuk) {
        p.status_pembayaran = statusBayar.get(Number(p.id)) || null;
        p.labelDana = labelStatusDana(p);
      }
    } catch (err) {
      for (const p of pesananMasuk) p.labelDana = labelStatusDana(p);
    }
    // Rekening pencairan milik penjual (bila tabel sudah ada).
    let rekening = null;
    try {
      const [rek] = await pool.execute(
        'SELECT * FROM rekening_penjual WHERE user_id = ?',
        [userId(req)]
      );
      rekening = rek.length > 0 ? rek[0] : null;
    } catch (err) { rekening = null; }
    return res.render('warga/toko', {
      judul: 'Toko Saya — BumiKarya',
      produk,
      pesananMasuk,
      rekening,
      toko: toko || null,
    });
  } catch (err) {
    return next(err);
  }
});

// ---------- Buka Toko Saya (Revisi 2, Pengguna 16) ----------
// Form pendaftaran toko: data diri (nama toko, alamat, nomor HP) +
// rekening yang aktif (nama bank, nomor rekening, atas nama).
// Bila pengguna sudah punya toko (status apa pun), arahkan ke /toko.
router.get('/toko/buka', async (req, res, next) => {
  try {
    const { tabelAda, toko } = await muatToko(pool, userId(req));
    if (!tabelAda) {
      aturPesan(req, 'Pendaftaran toko belum tersedia (database belum diperbarui). Silakan coba lagi nanti.', 'galat');
      return res.redirect('/toko');
    }
    if (toko && toko.status !== 'ditolak') {
      // Menunggu/disetujui: tidak bisa daftar lagi. Ditolak: boleh daftar
      // ulang lewat form ini (POST /toko/buka memperbarui baris lama).
      aturPesan(req, 'Anda sudah mendaftarkan toko. Lihat statusnya di Toko Saya.', 'galat');
      return res.redirect('/toko');
    }
    let rekening = null;
    try {
      const [rek] = await pool.execute(
        'SELECT * FROM rekening_penjual WHERE user_id = ?',
        [userId(req)]
      );
      rekening = rek.length > 0 ? rek[0] : null;
    } catch (err) { rekening = null; }
    return res.render('warga/toko-buka', {
      judul: 'Buka Toko Saya — BumiKarya',
      rekening,
      toko: toko || null,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/toko/buka', async (req, res, next) => {
  try {
    const { tabelAda, toko } = await muatToko(pool, userId(req));
    if (!tabelAda) {
      aturPesan(req, 'Pendaftaran toko belum tersedia (database belum diperbarui). Silakan coba lagi nanti.', 'galat');
      return res.redirect('/toko');
    }
    // Sudah punya toko yang menunggu/disetujui -> tidak bisa daftar lagi.
    // Hanya toko yang ditolak yang boleh daftar ulang (baris diperbarui).
    if (toko && toko.status !== 'ditolak') {
      aturPesan(req, 'Anda sudah mendaftarkan toko. Lihat statusnya di Toko Saya.', 'galat');
      return res.redirect('/toko');
    }
    const namaToko = (req.body.nama_toko || '').trim();
    const alamat = (req.body.alamat || '').trim();
    const noHp = (req.body.no_hp || '').trim();
    const namaBank = (req.body.nama_bank || '').trim();
    const noRekening = (req.body.no_rekening || '').trim();
    const atasNama = (req.body.atas_nama || '').trim();
    const galat = kumpulkanGalat([
      [wajibIsi(namaToko), 'Nama toko wajib diisi.'],
      [panjangMaks(namaToko, 120), 'Nama toko maksimal 120 karakter.'],
      [wajibIsi(alamat), 'Alamat toko wajib diisi.'],
      [wajibIsi(noHp), 'Nomor HP wajib diisi.'],
      [panjangMaks(noHp, 20), 'Nomor HP maksimal 20 karakter.'],
      [wajibIsi(namaBank), 'Nama bank wajib diisi.'],
      [panjangMaks(namaBank, 50), 'Nama bank maksimal 50 karakter.'],
      [wajibIsi(noRekening), 'Nomor rekening wajib diisi.'],
      [panjangMaks(noRekening, 30), 'Nomor rekening maksimal 30 karakter.'],
      [wajibIsi(atasNama), 'Nama pemilik rekening wajib diisi.'],
      [panjangMaks(atasNama, 100), 'Nama pemilik rekening maksimal 100 karakter.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/toko/buka');
    }
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      if (toko) {
        // Daftar ulang setelah ditolak: perbarui baris, status kembali menunggu.
        await conn.execute(
          `UPDATE toko SET nama_toko = ?, alamat = ?, no_hp = ?,
             nama_bank = ?, no_rekening = ?, atas_nama = ?,
             status = 'menunggu', alasan_penolakan = NULL WHERE id = ?`,
          [namaToko, alamat, noHp, namaBank, noRekening, atasNama, toko.id]
        );
      } else {
        await conn.execute(
          `INSERT INTO toko (user_id, nama_toko, alamat, no_hp,
             nama_bank, no_rekening, atas_nama, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'menunggu')`,
          [userId(req), namaToko, alamat, noHp, namaBank, noRekening, atasNama]
        );
      }
      // Rekening yang sama dipakai sebagai rekening pencairan penjual
      // (TIDAK dibuat tabel rekening kedua).
      await conn.execute(
        `INSERT INTO rekening_penjual (user_id, nama_bank, no_rekening, atas_nama)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           nama_bank = VALUES(nama_bank),
           no_rekening = VALUES(no_rekening),
           atas_nama = VALUES(atas_nama)`,
        [userId(req), namaBank, noRekening, atasNama]
      );
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
    aturPesan(req, 'Pendaftaran toko berhasil dikirim. Menunggu persetujuan admin.', 'sukses');
    return res.redirect('/toko');
  } catch (err) {
    if (err && (err.code === 'ER_BAD_FIELD_ERROR' || err.code === '42P01' || err.code === '42703')) {
      aturPesan(req, 'Pendaftaran toko belum tersedia (database belum diperbarui). Silakan coba lagi nanti.', 'galat');
      return res.redirect('/toko');
    }
    return next(err);
  }
});

// Penjual mengajukan produk untuk ditinjau admin (dari draft/ditolak).
router.post('/toko/:id/ajukan', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const produkId = Number(req.params.id);
    const [baris] = await conn.execute(
      'SELECT id, nama, status_review FROM produk WHERE id = ? AND penjual_id = ?',
      [produkId, userId(req)]
    );
    if (baris.length === 0) {
      aturPesan(req, 'Produk tidak ditemukan.', 'galat');
      return res.redirect('/toko');
    }
    if (!layananModerasi) {
      aturPesan(req, 'Fitur pengajuan produk belum tersedia.', 'galat');
      return res.redirect('/toko');
    }
    await conn.beginTransaction();
    let hasilAjuan = null;
    try {
      hasilAjuan = await layananModerasi.ajukanProduk(conn, produkId, userId(req));
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    if (hasilAjuan && hasilAjuan.berhasil === false) {
      aturPesan(req, hasilAjuan.pesan || 'Produk tidak bisa diajukan.', 'galat');
      return res.redirect('/toko');
    }
    aturPesan(req, 'Produk diajukan untuk ditinjau admin.', 'sukses');
    // Beri tahu semua admin: ada produk menunggu review (revisi 2).
    // Dikirim setelah commit; kegagalan notifikasi tidak menggagalkan pengajuan.
    try {
      const [admins] = await pool.execute("SELECT id FROM users WHERE role = 'admin'");
      for (const a of admins) {
        await kirimNotifikasiAman(Number(a.id), {
          jenis: 'produk_menunggu_review',
          judul: 'Produk menunggu review',
          isi: `${baris[0].nama || 'Produk'} diajukan dan menunggu persetujuan Anda.`,
          tautan: '/admin/review',
        });
      }
    } catch (err) { /* abaikan: pengajuan sudah berhasil */ }
    return res.redirect('/toko');
  } catch (err) {
    if (err.message && (err.message.includes('ajukan') || err.message.includes('review') || err.message.includes('status'))) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('/toko');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

// Form rekening pencairan penjual.
router.get('/toko/rekening', async (req, res, next) => {
  try {
    let rekening = null;
    try {
      const [rek] = await pool.execute(
        'SELECT * FROM rekening_penjual WHERE user_id = ?',
        [userId(req)]
      );
      rekening = rek.length > 0 ? rek[0] : null;
    } catch (err) { rekening = null; }
    return res.render('warga/rekening', {
      judul: 'Rekening Pencairan — BumiKarya',
      rekening,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/toko/rekening', async (req, res, next) => {
  try {
    const namaBank = (req.body.nama_bank || '').trim();
    const noRekening = (req.body.no_rekening || '').trim();
    const atasNama = (req.body.atas_nama || '').trim();
    const galat = kumpulkanGalat([
      [wajibIsi(namaBank), 'Nama bank wajib diisi.'],
      [panjangMaks(namaBank, 50), 'Nama bank maksimal 50 karakter.'],
      [wajibIsi(noRekening), 'Nomor rekening wajib diisi.'],
      [panjangMaks(noRekening, 30), 'Nomor rekening maksimal 30 karakter.'],
      [wajibIsi(atasNama), 'Nama pemilik rekening wajib diisi.'],
      [panjangMaks(atasNama, 100), 'Nama pemilik rekening maksimal 100 karakter.'],
    ]);
    if (galat.length > 0) {
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/toko/rekening');
    }
    await pool.execute(
      `INSERT INTO rekening_penjual (user_id, nama_bank, no_rekening, atas_nama)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         nama_bank = VALUES(nama_bank),
         no_rekening = VALUES(no_rekening),
         atas_nama = VALUES(atas_nama)`,
      [userId(req), namaBank, noRekening, atasNama]
    );
    aturPesan(req, 'Rekening pencairan berhasil disimpan.', 'sukses');
    return res.redirect('/toko');
  } catch (err) {
    return next(err);
  }
});

// Penjual memproses pesanan masuk (hanya bila dana sudah ditahan admin).
router.post('/toko/pesanan/:id/proses', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur pemrosesan pesanan belum tersedia.', 'galat');
      return res.redirect('/toko');
    }
    await conn.beginTransaction();
    let hasilProses = null;
    try {
      hasilProses = await layananPembayaran.prosesPesanan(conn, Number(req.params.id), userId(req));
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    if (hasilProses && hasilProses.berhasil === false) {
      aturPesan(req, hasilProses.pesan || 'Pesanan tidak bisa diproses.', 'galat');
      return res.redirect('/toko');
    }
    aturPesan(req, 'Pesanan diproses.', 'sukses');
    return res.redirect('/toko');
  } catch (err) {
    if (err.message) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('/toko');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

// Penjual mengirim pesanan yang sedang diproses.
router.post('/toko/pesanan/:id/kirim', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    if (!layananPembayaran) {
      aturPesan(req, 'Fitur pengiriman pesanan belum tersedia.', 'galat');
      return res.redirect('/toko');
    }
    await conn.beginTransaction();
    let hasilKirim = null;
    try {
      hasilKirim = await layananPembayaran.kirimPesanan(conn, Number(req.params.id), userId(req));
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
    if (hasilKirim && hasilKirim.berhasil === false) {
      aturPesan(req, hasilKirim.pesan || 'Pesanan tidak bisa dikirim.', 'galat');
      return res.redirect('/toko');
    }
    aturPesan(req, 'Pesanan dikirim.', 'sukses');
    return res.redirect('/toko');
  } catch (err) {
    if (err.message) {
      aturPesan(req, err.message, 'galat');
      return res.redirect('/toko');
    }
    return next(err);
  } finally {
    conn.release();
  }
});

router.get('/toko/baru', async (req, res, next) => {
  try {
    // (Revisi 2, Pengguna 16) Gate: hanya toko yang disetujui boleh tambah produk.
    if (!(await cekBolehTambahProduk(req, res))) return;
    const tree = await muatPohonKategori(pool, 'kerajinan');
    const dropdown = kategoriKeDropdown(tree);
    return res.render('warga/toko-form', {
      judul: 'Tambah Produk — BumiKarya',
      mode: 'tambah',
      produk: null,
      kategoriDropdown: dropdown,
      daftarKategori: dropdown,
      hargaMinimum: await hitungHargaMinimum(pool),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/toko/baru', async (req, res, next) => {
  // Gate dicek SEBELUM multer, supaya pengguna yang belum boleh tambah
  // produk tidak sempat mengunggah foto.
  if (!(await cekBolehTambahProduk(req, res))) return;
  uploadFotoProduk(req, res, async (errUpload) => {
    try {
      if (errUpload) {
        aturPesan(req, errUpload.message || 'Foto gagal diunggah.', 'galat');
        return res.redirect('/toko/baru');
      }
      // Form multipart dilewati CSRF global; periksa token di sini.
      if (!cekTokenCsrf(req)) {
        aturPesan(req, 'Formulir sudah kedaluwarsa. Silakan coba lagi.', 'galat');
        return res.redirect('/toko/baru');
      }
      const nama = (req.body.nama || '').trim();
      const kategoriId = Number(req.body.kategori_id);
      const harga = Number(req.body.harga);
      const stok = Number(req.body.stok) || 0;
      const galat = kumpulkanGalat([
        [wajibIsi(nama), 'Nama produk wajib diisi.'],
        [panjangMaks(nama, 150), 'Nama produk maksimal 150 karakter.'],
        [Number.isInteger(kategoriId) && kategoriId > 0, 'Kategori wajib dipilih.'],
        [bilanganBulatNolAtauLebih(harga), 'Harga harus angka nol atau lebih.'],
        [bilanganBulatNolAtauLebih(stok), 'Stok harus angka nol atau lebih.'],
      ]);
      if (galat.length > 0) {
        aturPesan(req, galat.join(' '), 'galat');
        return res.redirect('/toko/baru');
      }
      // Harga tidak boleh di bawah harga minimum (komisi per item + tambahan).
      const hargaMinBaru = await hitungHargaMinimum(pool);
      if (hargaMinBaru !== null && harga < hargaMinBaru) {
        aturPesan(req, `Harga minimal Rp ${hargaMinBaru.toLocaleString('id-ID')} (komisi admin per item + biaya tambahan).`, 'galat');
        return res.redirect('/toko/baru');
      }
      await pool.execute(
        `INSERT INTO produk
           (penjual_id, kategori_id, nama, deskripsi, bahan_bekas, harga, stok, foto)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId(req), kategoriId, nama,
          (req.body.deskripsi || '').trim() || null,
          (req.body.bahan_bekas || '').trim() || null,
          harga, stok,
          req.file ? `/uploads/${req.file.filename}` : null,
        ]
      );
      aturPesan(req, 'Produk berhasil ditambahkan.', 'sukses');
      return res.redirect('/toko');
    } catch (err) {
      return next(err);
    }
  });
});

router.get('/toko/:id/edit', async (req, res, next) => {
  try {
    const [baris] = await pool.execute(
      'SELECT * FROM produk WHERE id = ? AND penjual_id = ?',
      [Number(req.params.id), userId(req)]
    );
    if (baris.length === 0) {
      aturPesan(req, 'Produk tidak ditemukan.', 'galat');
      return res.redirect('/toko');
    }
    const tree = await muatPohonKategori(pool, 'kerajinan');
    const dropdown = kategoriKeDropdown(tree);
    return res.render('warga/toko-form', {
      judul: 'Ubah Produk — BumiKarya',
      mode: 'edit',
      produk: baris[0],
      kategoriDropdown: dropdown,
      daftarKategori: dropdown,
      hargaMinimum: await hitungHargaMinimum(pool),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/toko/:id/edit', (req, res, next) => {
  uploadFotoProduk(req, res, async (errUpload) => {
    try {
      if (errUpload) {
        aturPesan(req, errUpload.message || 'Foto gagal diunggah.', 'galat');
        return res.redirect(`/toko/${req.params.id}/edit`);
      }
      if (!cekTokenCsrf(req)) {
        aturPesan(req, 'Formulir sudah kedaluwarsa. Silakan coba lagi.', 'galat');
        return res.redirect(`/toko/${req.params.id}/edit`);
      }
      const produkId = Number(req.params.id);
      const [lama] = await pool.execute(
        'SELECT * FROM produk WHERE id = ? AND penjual_id = ?',
        [produkId, userId(req)]
      );
      if (lama.length === 0) {
        aturPesan(req, 'Produk tidak ditemukan.', 'galat');
        return res.redirect('/toko');
      }
      const produkLama = lama[0];
      const nama = (req.body.nama || '').trim();
      const kategoriId = Number(req.body.kategori_id);
      const harga = Number(req.body.harga);
      const stok = Number(req.body.stok) || 0;
      const galat = kumpulkanGalat([
        [wajibIsi(nama), 'Nama produk wajib diisi.'],
        [Number.isInteger(kategoriId) && kategoriId > 0, 'Kategori wajib dipilih.'],
        [bilanganBulatNolAtauLebih(harga), 'Harga harus angka nol atau lebih.'],
        [bilanganBulatNolAtauLebih(stok), 'Stok harus angka nol atau lebih.'],
      ]);
      if (galat.length > 0) {
        aturPesan(req, galat.join(' '), 'galat');
        return res.redirect(`/toko/${produkId}/edit`);
      }
      // Harga tidak boleh di bawah harga minimum (komisi per item + tambahan).
      const hargaMinEdit = await hitungHargaMinimum(pool);
      if (hargaMinEdit !== null && harga < hargaMinEdit) {
        aturPesan(req, `Harga minimal Rp ${hargaMinEdit.toLocaleString('id-ID')} (komisi admin per item + biaya tambahan).`, 'galat');
        return res.redirect(`/toko/${produkId}/edit`);
      }
      const nilaiBaru = {
        kategori_id: kategoriId,
        nama,
        deskripsi: (req.body.deskripsi || '').trim() || null,
        bahan_bekas: (req.body.bahan_bekas || '').trim() || null,
        harga,
        stok,
        foto: req.file ? `/uploads/${req.file.filename}` : produkLama.foto,
      };
      // Bila produk yang sudah disetujui diubah pada field penting, status
      // kembali ke menunggu_review agar admin meninjau ulang.
      let perluReview = false;
      if (layananModerasi && produkLama.status_review === 'disetujui') {
        try {
          perluReview = layananModerasi.perluReviewUlang(produkLama, nilaiBaru);
        } catch (err) { perluReview = false; }
      }
      if (perluReview) {
        await pool.execute(
          `UPDATE produk SET kategori_id = ?, nama = ?, deskripsi = ?, bahan_bekas = ?,
                           harga = ?, stok = ?, foto = ?, status_review = 'menunggu_review',
                           diajukan_at = NOW() WHERE id = ?`,
          [nilaiBaru.kategori_id, nilaiBaru.nama, nilaiBaru.deskripsi, nilaiBaru.bahan_bekas,
           nilaiBaru.harga, nilaiBaru.stok, nilaiBaru.foto, produkId]
        );
      } else {
        await pool.execute(
          `UPDATE produk SET kategori_id = ?, nama = ?, deskripsi = ?, bahan_bekas = ?,
                           harga = ?, stok = ?, foto = ? WHERE id = ?`,
          [nilaiBaru.kategori_id, nilaiBaru.nama, nilaiBaru.deskripsi, nilaiBaru.bahan_bekas,
           nilaiBaru.harga, nilaiBaru.stok, nilaiBaru.foto, produkId]
        );
      }
      // Catat nilai lama agar perubahan bisa dibatalkan.
      await catatAktivitas(pool, userId(req), 'edit_produk', {
        produkId,
        nilaiLama: {
          kategori_id: produkLama.kategori_id,
          nama: produkLama.nama,
          deskripsi: produkLama.deskripsi,
          bahan_bekas: produkLama.bahan_bekas,
          harga: produkLama.harga,
          stok: produkLama.stok,
          foto: produkLama.foto,
        },
        nilaiBaru,
      });
      aturPesan(req, perluReview ? 'Perubahanmu dikirim untuk ditinjau admin.' : 'Produk berhasil diubah.', 'sukses');
      return res.redirect('/toko');
    } catch (err) {
      return next(err);
    }
  });
});

router.post('/toko/:id/hapus', async (req, res, next) => {
  try {
    // Hapus lunak: produk disembunyikan dari katalog, riwayat pesanan tetap utuh.
    await pool.execute(
      'UPDATE produk SET aktif = 0 WHERE id = ? AND penjual_id = ?',
      [Number(req.params.id), userId(req)]
    );
    aturPesan(req, 'Produk sudah dihapus dari toko Anda.', 'sukses');
    return res.redirect('/toko');
  } catch (err) {
    return next(err);
  }
});

// ---------- Setoran barang bekas ----------
router.get('/setoran/baru', async (req, res, next) => {
  try {
    const [pengepul] = await pool.execute(
      `SELECT pg.*, w.nama AS wilayah_nama FROM pengepul pg
        JOIN wilayah w ON w.id = pg.wilayah_id
       WHERE pg.terverifikasi = 1 ORDER BY pg.nama_usaha`
    );
    const tree = await muatPohonKategori(pool, 'bekas');
    const dropdown = kategoriKeDropdown(tree);
    return res.render('warga/setoran-baru', {
      judul: 'Buat Setoran — BumiKarya',
      pengepul,
      daftarPengepul: pengepul,
      kategoriDropdown: dropdown,
      daftarKategori: dropdown,
      pengepulDipilih: req.query.pengepul_id ? Number(req.query.pengepul_id) : (req.query.pengepul ? Number(req.query.pengepul) : null),
      pengepulTerpilih: req.query.pengepul_id ? Number(req.query.pengepul_id) : (req.query.pengepul ? Number(req.query.pengepul) : null),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/setoran/baru', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const pengepulId = Number(req.body.pengepul_id);
    const metode = req.body.metode === 'dijemput' ? 'dijemput' : 'antar_sendiri';
    const alamatJemput = (req.body.alamat_jemput || '').trim();
    const catatan = (req.body.catatan || '').trim();
    // Item setoran dari form: bentuk bersarang items[][kategori_id, perkiraan_kg]
    // (lihat setoran-baru.ejs + public/js/main.js); terima juga bentuk datar
    // kategori_id[] dan perkiraan_kg[] sebagai cadangan.
    let kategoriIds = [];
    let beratList = [];
    if (Array.isArray(req.body.items)) {
      for (const it of req.body.items) {
        kategoriIds.push(it.kategori_id);
        beratList.push(it.perkiraan_kg);
      }
    } else if (req.body.items && typeof req.body.items === 'object') {
      const arr = Object.values(req.body.items);
      for (const it of arr) {
        kategoriIds.push(it.kategori_id);
        beratList.push(it.perkiraan_kg);
      }
    } else {
      kategoriIds = [].concat(req.body.kategori_id || []);
      beratList = [].concat(req.body.perkiraan_kg || []);
    }
    const galat = kumpulkanGalat([
      [Number.isInteger(pengepulId) && pengepulId > 0, 'Pengepul wajib dipilih.'],
      [kategoriIds.length > 0, 'Isi minimal satu jenis barang bekas.'],
      [metode !== 'dijemput' || wajibIsi(alamatJemput), 'Alamat penjemputan wajib diisi bila memilih dijemput.'],
    ]);
    if (galat.length > 0) {
      await conn.rollback();
      aturPesan(req, galat.join(' '), 'galat');
      return res.redirect('/setoran/baru');
    }
    // Susun item sebagai daftar berurutan (urutan = posisi item dalam setoran).
    const items = [];
    for (let i = 0; i < kategoriIds.length; i += 1) {
      const katId = Number(kategoriIds[i]);
      const berat = Number(beratList[i]);
      if (Number.isInteger(katId) && katId > 0 && angkaPositif(berat)) {
        items.push({ kategoriId: katId, perkiraanKg: berat, urutan: items.length + 1 });
      }
    }
    if (items.length === 0) {
      await conn.rollback();
      aturPesan(req, 'Periksa kembali jenis barang dan perkiraan beratnya.', 'galat');
      return res.redirect('/setoran/baru');
    }
    const nomor = await nomorAntreanBerikutnya(conn, pengepulId);
    const [hasil] = await conn.execute(
      `INSERT INTO setoran
         (user_id, pengepul_id, metode, alamat_jemput, nomor_antrean, catatan)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId(req), pengepulId, metode, metode === 'dijemput' ? alamatJemput : null, nomor, catatan || null]
    );
    const setoranId = hasil.insertId;
    for (const item of items) {
      await conn.execute(
        'INSERT INTO setoran_item (setoran_id, kategori_id, urutan, perkiraan_kg) VALUES (?, ?, ?, ?)',
        [setoranId, item.kategoriId, item.urutan, item.perkiraanKg]
      );
    }
    await conn.commit();
    aturPesan(req, `Permintaan setor berhasil dibuat. Nomor antrean Anda: ${nomor}.`, 'sukses');
    return res.redirect('/setoran');
  } catch (err) {
    await conn.rollback();
    return next(err);
  } finally {
    conn.release();
  }
});

// Status setoran + nomor antrean + posisi antrean dari antrean pengepul.
router.get('/setoran', async (req, res, next) => {
  try {
    const [setoran] = await pool.execute(
      `SELECT s.*, pg.nama_usaha, pg.no_wa FROM setoran s
        JOIN pengepul pg ON pg.id = s.pengepul_id
       WHERE s.user_id = ? ORDER BY s.created_at DESC`,
      [userId(req)]
    );
    // Hitung posisi antrean tiap setoran aktif dari antrean pengepulnya.
    const antreanPerPengepul = new Map();
    for (const s of setoran) {
      if (!['menunggu', 'diterima'].includes(s.status)) {
        s.posisiAntrean = null;
        continue;
      }
      if (!antreanPerPengepul.has(s.pengepul_id)) {
        const antrean = await muatAntreanSetoran(pool, s.pengepul_id);
        antreanPerPengepul.set(s.pengepul_id, typeof antrean.toArray === 'function' ? antrean.toArray() : []);
      }
      const daftar = antreanPerPengepul.get(s.pengepul_id);
      const posisi = daftar.findIndex((a) => Number(a.id) === Number(s.id));
      s.posisiAntrean = posisi >= 0 ? posisi + 1 : null;
    }
    return res.render('warga/setoran-saya', { judul: 'Setoran Saya — BumiKarya', setoran });
  } catch (err) {
    return next(err);
  }
});

router.post('/setoran/:id/batal', async (req, res, next) => {
  try {
    const [hasil] = await pool.execute(
      "UPDATE setoran SET status = 'dibatalkan' WHERE id = ? AND user_id = ? AND status = 'menunggu'",
      [Number(req.params.id), userId(req)]
    );
    if (hasil.affectedRows === 0) {
      aturPesan(req, 'Setoran tidak bisa dibatalkan (mungkin sudah diproses).', 'galat');
    } else {
      aturPesan(req, 'Setoran dibatalkan.', 'sukses');
    }
    return res.redirect('/setoran');
  } catch (err) {
    return next(err);
  }
});

// ---------- Poin saya ----------
router.get('/poin', async (req, res, next) => {
  try {
    const [saldo] = await pool.execute('SELECT saldo_poin FROM users WHERE id = ?', [userId(req)]);
    const [riwayat] = await pool.execute(
      `SELECT pl.*, s.nomor_antrean AS nomor_setoran, p.id AS pesanan_no
         FROM poin_ledger pl
         LEFT JOIN setoran s ON s.id = pl.setoran_id
         LEFT JOIN pesanan p ON p.id = pl.pesanan_id
        WHERE pl.user_id = ? ORDER BY pl.created_at DESC, pl.id DESC LIMIT 100`,
      [userId(req)]
    );
    const pengaturan = await bacaPengaturan(pool);
    // (Revisi 2, Pengguna 10) Status klaim harian + daftar voucher aktif +
    // riwayat klaim. (Revisi 3, butir 10) Bila layanan klaim gagal
    // (mis. tabel klaim_harian tidak ada), JANGAN diam-diam menampilkan
    // "belum tersedia": catat ke log server dan beri tahu pengguna bahwa
    // ada gangguan, supaya jelas ini kesalahan, bukan fitur yang belum ada.
    let statusKlaim = null;
    let voucherSaya = [];
    let riwayatKlaim = [];
    let kesalahanKlaim = false;
    if (layananKlaim) {
      try {
        statusKlaim = await layananKlaim.statusKlaim(pool, userId(req));
      } catch (err) {
        console.error('Gagal memuat status klaim harian:', err.message);
        kesalahanKlaim = true;
      }
    } else {
      console.error('Gagal memuat status klaim harian: layanan klaim tidak tersedia.');
      kesalahanKlaim = true;
    }
    if (layananVoucher) {
      try {
        voucherSaya = await layananVoucher.daftarVoucher(pool, userId(req));
      } catch (err) {
        console.error('Gagal memuat voucher (diabaikan):', err.message);
      }
    }
    try {
      const [klaim] = await pool.execute(
        'SELECT * FROM klaim_harian WHERE user_id = ? ORDER BY tanggal DESC, id DESC LIMIT 30',
        [userId(req)]
      );
      riwayatKlaim = klaim;
    } catch (err) {
      console.error('Gagal memuat riwayat klaim harian:', err.message);
      kesalahanKlaim = true;
      riwayatKlaim = []; // tabel klaim_harian belum ada (migrasi 003 belum jalan)
    }
    return res.render('warga/poin', {
      judul: 'Poin Saya — BumiKarya',
      saldoPoin: Number(saldo[0].saldo_poin),
      riwayat,
      poinLedger: riwayat,
      riwayatPoin: riwayat,
      pengaturan,
      statusKlaim,
      klaimHarian: statusKlaim,
      kesalahanKlaim,
      voucherSaya,
      daftarVoucher: voucherSaya,
      riwayatKlaim,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /poin/klaim-harian — klaim poin harian (Revisi 2, Pengguna 10).
// Hari ke-1 = 5 poin, bertambah 5 tiap hari, hari ke-7 kembali ke 5 poin.
router.post('/poin/klaim-harian', async (req, res, next) => {
  try {
    if (!layananKlaim) {
      aturPesan(req, 'Fitur klaim harian belum tersedia. Silakan coba lagi nanti.', 'galat');
      return res.redirect('/poin');
    }
    const hasil = await layananKlaim.klaimHarian(pool, userId(req));
    aturPesan(req, `Klaim harian berhasil! Hari ke-${hasil.hariKe}: kamu mendapat ${hasil.poin} poin.`, 'sukses');
    return res.redirect('/poin');
  } catch (err) {
    aturPesan(req, err.message || 'Klaim harian gagal.', 'galat');
    return res.redirect('/poin');
  }
});

// POST /poin/tukar-voucher — tukar 1000 poin dengan 1 voucher Rp1000.
router.post('/poin/tukar-voucher', async (req, res, next) => {
  try {
    if (!layananVoucher) {
      aturPesan(req, 'Fitur tukar voucher belum tersedia. Silakan coba lagi nanti.', 'galat');
      return res.redirect('/poin');
    }
    const voucher = await layananVoucher.tukarVoucher(pool, userId(req));
    aturPesan(req, `Voucher berhasil ditukar! Kode voucher kamu: ${voucher.kode} (senilai Rp ${Number(voucher.nilai || 1000).toLocaleString('id-ID')}). Tunjukkan kode ini saat checkout.`, 'sukses');
    return res.redirect('/poin');
  } catch (err) {
    aturPesan(req, err.message || 'Saldo poin tidak cukup untuk menukar voucher (butuh 1000 poin).', 'galat');
    return res.redirect('/poin');
  }
});

module.exports = router;
