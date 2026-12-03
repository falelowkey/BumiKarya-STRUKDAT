// Service moderasi produk oleh admin.
// Setiap kerajinan yang diunggah penjual harus di-ACC admin sebelum tampil
// di katalog dan bisa dijual. Alur status:
//   draft -> menunggu_review -> disetujui | ditolak
//   (+ 'ditangguhkan' bila admin mencabut produk yang sudah tayang).
//
// Penerapan struktur data (tanpa istilah teknis di UI):
// - Queue (class Queue yang sudah ada) untuk antrean review produk (FIFO,
//   urut waktu pengajuan); di UI tampil biasa sebagai "Menunggu review (N)".
// - Stack (class Stack yang sudah ada, dipersist ke aktivitas_log) untuk
//   tombol "Batalkan keputusan terakhir" milik admin (undo setuju/tolak,
//   selama belum ada pesanan atas produk itu).
const QueueMod = require('../datastructures/Queue');
const Queue = QueueMod.Queue || QueueMod;
const { catatAktivitas, muatStackAktivitas } = require('./riwayat');

// Field produk yang bila diubah pada produk tayang membuat produk wajib
// review ulang (status kembali ke 'menunggu_review').
const FIELD_PENTING = ['nama', 'harga', 'foto', 'bahan_bekas', 'deskripsi'];

// Penjual mengajukan produk untuk dijual: dari 'draft'/'ditolak' ->
// 'menunggu_review', set diajukan_at = NOW(). Selain itu (atau produk bukan
// milik penjual) return { berhasil: false, pesan }.
async function ajukanProduk(conn, produkId, penjualId) {
  const [baris] = await conn.execute(
    'SELECT * FROM produk WHERE id = ? FOR UPDATE',
    [produkId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Produk tidak ditemukan.' };
  const produk = baris[0];
  if (Number(produk.penjual_id) !== Number(penjualId)) {
    return { berhasil: false, pesan: 'Produk ini bukan milik Anda.' };
  }
  if (produk.status_review !== 'draft' && produk.status_review !== 'ditolak') {
    return { berhasil: false, pesan: `Produk ${produk.status_review}, tidak bisa diajukan.` };
  }
  await conn.execute(
    "UPDATE produk SET status_review = 'menunggu_review', diajukan_at = NOW() WHERE id = ?",
    [produkId]
  );
  return { berhasil: true, pesan: 'Produk diajukan untuk review admin.' };
}

// Muat antrean review produk (Queue FIFO): produk 'menunggu_review' beserta
// nama penjual, urut diajukan_at ASC, id ASC (yang paling lama di atas).
async function muatAntreanReview(pool) {
  const [baris] = await pool.execute(
    `SELECT p.*, u.nama AS nama_penjual, u.email AS email_penjual
       FROM produk p JOIN users u ON u.id = p.penjual_id
      WHERE p.status_review = 'menunggu_review'
      ORDER BY p.diajukan_at ASC, p.id ASC`
  );
  const antrean = new Queue();
  for (const b of baris) antrean.enqueue(b);
  return antrean;
}

// Isi/kosongkan kolom produk.disetujui_at bila kolom itu ada (dibuat di
// migrasi 003 revisi 2). Bila kolom belum ada (migrasi belum jalan), abaikan
// diam-diam agar keputusan review tetap berhasil — urutan katalog/beranda
// lalu memakai created_at sebagai cadangan (lihat src/routes/publik.js).
// Nilai Date TIDAK dikirim sebagai parameter JS: mysql2 menulis Date
// memakai jam lokal proses Node, sedangkan sesi MariaDB berjalan +07:00
// (dan created_at TIMESTAMP dihitung dari jam DB) — di VM ini Node
// berjalan UTC sehingga disetujui_at akan tersimpan 7 jam lebih lambat
// dan produk yang baru disetujui kalah urut dari produk seed. Pakai NOW()
// agar stempel waktu berasal dari server database, konsisten dengan
// created_at. Di laptop (Node + MySQL sama-sama WIB) hasilnya sama.
async function setDisetujuiAt(conn, produkId, nilai) {
  try {
    if (nilai instanceof Date) {
      await conn.execute('UPDATE produk SET disetujui_at = NOW() WHERE id = ?', [produkId]);
      return;
    }
    await conn.execute('UPDATE produk SET disetujui_at = ? WHERE id = ?', [nilai, produkId]);
  } catch (err) {
    if (err && (err.code === 'ER_BAD_FIELD_ERROR' || err.code === '42703' || /Unknown column|does not exist/i.test(err.message || ''))) return;
    throw err;
  }
}

// Keputusan review oleh admin: 'disetujui' | 'ditolak' | 'ditangguhkan'.
// Tolak wajib alasan (throw bila kosong). Mencatat produk_review, mengubah
// status_review produk (+ alasan_penolakan bila tolak, dikosongkan bila
// setuju), dan mencatat aktivitas_log jenis 'keputusan_review' dengan
// payload { produkId, keputusanSebelumnya, keputusan, alasan } — payload ini
// yang dipakai tombol "Batalkan keputusan terakhir".
// CATATAN: service ini menerima adminId apa adanya; pembatasan "hanya admin"
// ditegakkan route lewat middleware wajibRole('admin'), bukan di sini.
async function putuskanReview(conn, produkId, adminId, keputusan, alasan = '') {
  if (!['disetujui', 'ditolak', 'ditangguhkan'].includes(keputusan)) {
    throw new Error("Keputusan review harus 'disetujui', 'ditolak', atau 'ditangguhkan'.");
  }
  if (keputusan === 'ditolak' && !(alasan || '').trim()) {
    throw new Error('Alasan wajib diisi saat menolak produk.');
  }
  const [baris] = await conn.execute(
    'SELECT * FROM produk WHERE id = ? FOR UPDATE',
    [produkId]
  );
  if (baris.length === 0) throw new Error('Produk tidak ditemukan.');
  const keputusanSebelumnya = baris[0].status_review;
  const alasanBersih = (alasan || '').trim() || null;

  await conn.execute(
    'INSERT INTO produk_review (produk_id, admin_id, keputusan, alasan) VALUES (?, ?, ?, ?)',
    [produkId, adminId, keputusan, alasanBersih]
  );
  if (keputusan === 'ditolak') {
    await conn.execute(
      "UPDATE produk SET status_review = 'ditolak', alasan_penolakan = ? WHERE id = ?",
      [alasanBersih, produkId]
    );
    // Produk ditolak: bukan produk yang disetujui, kosongkan waktu persetujuan.
    await setDisetujuiAt(conn, produkId, null);
  } else if (keputusan === 'disetujui') {
    await conn.execute(
      "UPDATE produk SET status_review = 'disetujui', alasan_penolakan = NULL WHERE id = ?",
      [produkId]
    );
    // (Revisi 2, Pengguna 15/19) Catat waktu persetujuan admin: katalog dan
    // beranda diurutkan dari persetujuan terbaru (disetujui_at DESC).
    // Sebelum perbaikan ini kolom disetujui_at tidak pernah diisi siapa pun,
    // sehingga urutan "persetujuan terbaru" selalu jatuh ke created_at.
    await setDisetujuiAt(conn, produkId, new Date());
  } else {
    // Ditangguhkan: produk tayang dicabut sementara; simpan alasan bila ada.
    await conn.execute(
      "UPDATE produk SET status_review = 'ditangguhkan', alasan_penolakan = ? WHERE id = ?",
      [alasanBersih, produkId]
    );
    await setDisetujuiAt(conn, produkId, null);
  }
  await catatAktivitas(conn, adminId, 'keputusan_review', {
    produkId: Number(produkId),
    keputusanSebelumnya,
    keputusan,
    alasan: alasanBersih,
  });
  return { berhasil: true, keputusanSebelumnya, keputusan };
}

// Batalkan keputusan review terakhir milik admin (Stack/undo, LIFO).
// Pop entri 'keputusan_review' terbaru yang belum dibatalkan; bila produk
// itu sudah punya pesanan apa pun -> { berhasil: false, pesan } (keputusan
// tidak bisa dibatalkan lagi). Bila belum: kembalikan status_review ke
// keputusanSebelumnya, insert produk_review keputusan 'dibatalkan', dan
// tandai aktivitas sudah_dibatalkan = 1.
async function batalkanKeputusanTerakhir(conn, adminId) {
  const stack = await muatStackAktivitas(conn, adminId);
  let entri = null;
  while (stack && typeof stack.isEmpty === 'function' && !stack.isEmpty()) {
    const kandidat = stack.pop();
    if (kandidat && kandidat.jenis === 'keputusan_review') {
      entri = kandidat;
      break;
    }
    // Aktivitas lain (bukan keputusan review) dilewati tanpa dibatalkan.
  }
  if (!entri) {
    return { berhasil: false, pesan: 'Tidak ada keputusan review yang bisa dibatalkan.' };
  }
  const produkId = Number(entri.payload.produkId);
  const keputusanSebelumnya = entri.payload.keputusanSebelumnya;
  if (!produkId || !keputusanSebelumnya) {
    return { berhasil: false, pesan: 'Data keputusan terakhir tidak lengkap.' };
  }
  const [pesanan] = await conn.execute(
    'SELECT COUNT(*) AS n FROM pesanan_item WHERE produk_id = ?',
    [produkId]
  );
  if (Number(pesanan[0].n) > 0) {
    return { berhasil: false, pesan: 'Produk sudah punya pesanan, keputusan tidak bisa dibatalkan.' };
  }
  await conn.execute(
    'UPDATE produk SET status_review = ?, alasan_penolakan = NULL WHERE id = ?',
    [keputusanSebelumnya, produkId]
  );
  // Bila keputusan yang dibatalkan adalah persetujuan, waktu persetujuan
  // ikut dikosongkan (produk kembali menunggu review, bukan produk tayang).
  if (entri.payload.keputusan === 'disetujui') {
    await setDisetujuiAt(conn, produkId, null);
  }
  await conn.execute(
    "INSERT INTO produk_review (produk_id, admin_id, keputusan, alasan) VALUES (?, ?, 'dibatalkan', ?)",
    [produkId, adminId, `Batalkan keputusan: ${entri.payload.keputusan}`]
  );
  await conn.execute(
    'UPDATE aktivitas_log SET sudah_dibatalkan = 1 WHERE id = ?',
    [entri.id]
  );
  return { berhasil: true, pesan: 'Keputusan terakhir dibatalkan.', produkId, statusKembali: keputusanSebelumnya };
}

// True bila edit produk mengubah salah satu field penting (nama, harga,
// foto, bahan_bekas, deskripsi) — produk tayang wajib review ulang.
// Fungsi murni (tanpa database) supaya mudah diuji.
function perluReviewUlang(produkLama, nilaiBaru) {
  if (!produkLama || !nilaiBaru) return false;
  for (const field of FIELD_PENTING) {
    if (!(field in nilaiBaru)) continue;
    const lama = produkLama[field];
    const baru = nilaiBaru[field];
    if (field === 'harga') {
      if (Number(lama || 0) !== Number(baru || 0)) return true;
    } else if ((lama ?? '') !== (baru ?? '')) {
      return true;
    }
  }
  return false;
}

module.exports = {
  ajukanProduk,
  muatAntreanReview,
  putuskanReview,
  batalkanKeputusanTerakhir,
  perluReviewUlang,
};
