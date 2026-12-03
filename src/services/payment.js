// Service pembayaran lewat perantara admin (escrow) — Mode Simulasi.
// Pembeli membayar ke rekening admin (transfer manual + unggah bukti foto),
// admin memverifikasi, dana ditahan, lalu dicairkan ke penjual setelah
// pesanan selesai, dikurangi komisi Rp1.000 per item.
//
// ANTARMUKA PaymentService: semua fungsi di file ini adalah antarmuka
// pembayaran yang nanti mudah diganti gateway asli (mis. Midtrans/Xendit)
// tanpa mengubah route: ganti isi fungsi (buatPembayaran, verifikasi,
// pencairan) dengan panggilan gateway, sementara route tetap memanggil
// fungsi yang sama. JANGAN integrasi gateway sungguhan di proyek kuliah ini.
//
// ATURAN KEAMANAN (SPESIFIKASI_ADMIN §4):
// - Semua fungsi uang memakai koneksi transaksi `conn` yang dibuka pemanggil
//   (bukan pool langsung), memakai SELECT ... FOR UPDATE, dan pemanggil wajib
//   commit/rollback. Fungsi di sini TIDAK membuka/menutup transaksi sendiri.
// - Idempotent: cek status saat ini dulu; kembalikan { berhasil: false, pesan }
//   bila status tidak sesuai (klik ganda), JANGAN melempar untuk kasus itu.
// - Setiap perubahan uang dicatat di ledger_platform.
// - Semua angka uang integer rupiah; semua hitung di server.
const { tambahPoin } = require('./poin');
const { bacaPengaturanSistem } = require('./pengaturan');
const { catatAktivitas } = require('./riwayat');
const { kirimNotifikasi } = require('./notifikasi');

// Buat kode bayar unik: 'BMK-' + yyyymmdd + '-' + 4 karakter acak huruf/angka.
// Dipakai sebagai referensi transfer yang ditulis pembeli di berita transfer.
function buatKodeBayar() {
  const sekarang = new Date();
  const yyyymmdd = [
    sekarang.getFullYear(),
    String(sekarang.getMonth() + 1).padStart(2, '0'),
    String(sekarang.getDate()).padStart(2, '0'),
  ].join('');
  const karakter = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa I, O, 0, 1 (mudah tertukar)
  let acak = '';
  for (let i = 0; i < 4; i += 1) {
    acak += karakter[Math.floor(Math.random() * karakter.length)];
  }
  return `BMK-${yyyymmdd}-${acak}`;
}

// Buat satu pembayaran yang menaungi beberapa pesanan (multi-penjual).
// `batasBayar` = Date atau string DATETIME batas waktu bayar.
// Return { id, kode_bayar }.
async function buatPembayaran(conn, { pembeliId, totalTagihan, potonganPoinRupiah = 0, batasBayar }) {
  const kodeBayar = buatKodeBayar();
  const [hasil] = await conn.execute(
    `INSERT INTO pembayaran
       (kode_bayar, pembeli_id, total_tagihan, potongan_poin_rupiah, batas_bayar)
     VALUES (?, ?, ?, ?, ?)`,
    [kodeBayar, pembeliId, totalTagihan, potonganPoinRupiah, batasBayar]
  );
  return { id: hasil.insertId, kode_bayar: kodeBayar };
}

// Catat satu baris ke buku besar keuangan platform (audit).
async function catatLedger(conn, { jenis, jumlah, pembayaranId = null, pesananId = null, keterangan = null }) {
  const [hasil] = await conn.execute(
    `INSERT INTO ledger_platform (jenis, jumlah, pembayaran_id, pesanan_id, keterangan)
     VALUES (?, ?, ?, ?, ?)`,
    [jenis, jumlah, pembayaranId, pesananId, keterangan]
  );
  return hasil.insertId;
}

// Bantuan internal: kembalikan stok + poin yang dipakai untuk satu pesanan.
// Dipakai saat pembayaran ditolak, kedaluwarsa, dan refund.
async function kembalikanStokDanPoin(conn, pesanan) {
  const [item] = await conn.execute(
    'SELECT produk_id, jumlah FROM pesanan_item WHERE pesanan_id = ?',
    [pesanan.id]
  );
  for (const baris of item) {
    await conn.execute(
      'UPDATE produk SET stok = stok + ? WHERE id = ?',
      [Number(baris.jumlah), baris.produk_id]
    );
  }
  const poinDipakai = Number(pesanan.poin_dipakai || 0);
  if (poinDipakai > 0) {
    await tambahPoin(
      conn,
      pesanan.pembeli_id,
      'tukar_potongan',
      poinDipakai, // positif = mengembalikan poin yang sempat dipakai
      { pesananId: pesanan.id },
      'Pengembalian poin: pesanan dibatalkan'
    );
  }
}

// Bantuan internal: ambil semua pesanan dalam satu pembayaran (dikunci).
async function muatPesananPembayaran(conn, pembayaranId) {
  const [baris] = await conn.execute(
    'SELECT * FROM pesanan WHERE pembayaran_id = ? FOR UPDATE',
    [pembayaranId]
  );
  return baris;
}

// Bantuan internal: selesaikan satu pesanan yang sudah dikunci FOR UPDATE
// oleh pemanggil: status -> selesai, siap cair, beri poin beli ke pembeli.
// Poin beli hanya diberikan di sini (saat selesai), sesuai aturan lama.
async function selesaikanPesananTerkunci(conn, pesanan) {
  await conn.execute(
    "UPDATE pesanan SET status = 'selesai', status_pencairan = 'siap_cair' WHERE id = ?",
    [pesanan.id]
  );
  const poinDidapat = Number(pesanan.poin_didapat || 0);
  if (poinDidapat > 0) {
    await tambahPoin(
      conn,
      pesanan.pembeli_id,
      'beli_kerajinan',
      poinDidapat,
      { pesananId: pesanan.id },
      'Poin pembelian kerajinan'
    );
  }
}

// Verifikasi bukti bayar oleh admin. Hanya dari status 'menunggu_verifikasi'.
// - diterima=true: status -> 'dana_ditahan', catat ledger uang_masuk
//   (+total_tagihan), komisi (+total komisi semua pesanan), dan subsidi_poin
//   (-potongan, hanya bila potongan ditanggung platform dan potongan > 0).
// - diterima=false: `alasan` wajib (throw bila kosong); status ->
//   'ditolak_bukti', kembalikan stok + poin tiap pesanan, pesanan dibatalkan.
async function verifikasiPembayaran(conn, pembayaranId, adminId, diterima, alasan = '') {
  const [baris] = await conn.execute(
    'SELECT * FROM pembayaran WHERE id = ? FOR UPDATE',
    [pembayaranId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Pembayaran tidak ditemukan.' };
  const pembayaran = baris[0];
  if (pembayaran.status !== 'menunggu_verifikasi') {
    return { berhasil: false, pesan: `Pembayaran sudah ${pembayaran.status}, tidak bisa diverifikasi lagi.` };
  }
  if (!diterima && !(alasan || '').trim()) {
    throw new Error('Alasan wajib diisi saat menolak bukti bayar.');
  }
  const pesananList = await muatPesananPembayaran(conn, pembayaranId);

  if (diterima) {
    await conn.execute(
      `UPDATE pembayaran
          SET status = 'dana_ditahan', diverifikasi_oleh = ?, diverifikasi_at = NOW()
        WHERE id = ?`,
      [adminId, pembayaranId]
    );
    await catatLedger(conn, {
      jenis: 'uang_masuk',
      jumlah: Number(pembayaran.total_tagihan),
      pembayaranId,
      keterangan: `Pembayaran ${pembayaran.kode_bayar} diterima`,
    });
    const totalKomisi = pesananList.reduce((t, p) => t + Number(p.komisi_admin || 0), 0);
    if (totalKomisi > 0) {
      await catatLedger(conn, {
        jenis: 'komisi',
        jumlah: totalKomisi,
        pembayaranId,
        keterangan: `Komisi ${pembayaran.kode_bayar}`,
      });
    }
    const pengaturan = await bacaPengaturanSistem(conn);
    const potongan = Number(pembayaran.potongan_poin_rupiah || 0);
    if (pengaturan.potongan_poin_ditanggung === 'platform' && potongan > 0) {
      await catatLedger(conn, {
        jenis: 'subsidi_poin',
        jumlah: -potongan,
        pembayaranId,
        keterangan: `Subsidi potongan poin ${pembayaran.kode_bayar}`,
      });
    }
    // Penjual yang pesanannya tercakup pembayaran ini — dikembalikan supaya
    // pemanggil (route admin) bisa mengirim notifikasi SETELAH commit lewat
    // kirimNotifikasiPembayaranDiterima() di bawah. Notifikasi sengaja
    // TIDAK dikirim dari dalam transaksi ini: bila transaksi di-rollback,
    // notifikasi tidak boleh sudah terkirim.
    const penjualMap = new Map();
    for (const p of pesananList) {
      if (!penjualMap.has(Number(p.penjual_id))) {
        penjualMap.set(Number(p.penjual_id), Number(p.id));
      }
    }
    const penjual = [...penjualMap.entries()].map(([penjualId, pesananId]) => ({ penjualId, pesananId }));
    return { berhasil: true, pesan: 'Pembayaran diterima, dana ditahan.', penjual };
  }

  // Ditolak: kembalikan stok + poin, batalkan semua pesanan.
  await conn.execute(
    `UPDATE pembayaran
        SET status = 'ditolak_bukti', diverifikasi_oleh = ?, diverifikasi_at = NOW(),
            alasan_penolakan = ?
      WHERE id = ?`,
    [adminId, alasan.trim(), pembayaranId]
  );
  for (const pesanan of pesananList) {
    await kembalikanStokDanPoin(conn, pesanan);
    await conn.execute("UPDATE pesanan SET status = 'dibatalkan' WHERE id = ?", [pesanan.id]);
  }
  return { berhasil: true, pesan: 'Bukti bayar ditolak, pesanan dibatalkan.' };
}

// Penjual memproses pesanan. Hanya bila pembayaran pesanan itu 'dana_ditahan'
// DAN pesanan masih 'menunggu' — penjual tidak boleh memproses sebelum dana
// ditahan. Selain itu return { berhasil: false, pesan }.
async function prosesPesanan(conn, pesananId, penjualId) {
  const [baris] = await conn.execute(
    'SELECT * FROM pesanan WHERE id = ? FOR UPDATE',
    [pesananId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Pesanan tidak ditemukan.' };
  const pesanan = baris[0];
  if (Number(pesanan.penjual_id) !== Number(penjualId)) {
    return { berhasil: false, pesan: 'Pesanan ini bukan milik Anda.' };
  }
  if (pesanan.status !== 'menunggu') {
    return { berhasil: false, pesan: `Pesanan sudah ${pesanan.status}, tidak bisa diproses.` };
  }
  if (!pesanan.pembayaran_id) {
    return { berhasil: false, pesan: 'Pesanan belum punya pembayaran.' };
  }
  const [bayar] = await conn.execute(
    'SELECT status FROM pembayaran WHERE id = ? FOR UPDATE',
    [pesanan.pembayaran_id]
  );
  if (bayar.length === 0 || bayar[0].status !== 'dana_ditahan') {
    return { berhasil: false, pesan: 'Dana belum ditahan admin, pesanan belum boleh diproses.' };
  }
  await conn.execute("UPDATE pesanan SET status = 'diproses' WHERE id = ?", [pesananId]);
  return { berhasil: true, pesan: 'Pesanan mulai diproses.' };
}

// Penjual mengirim pesanan: 'diproses' -> 'dikirim', isi dikirim_at = NOW()
// (acuan auto-selesai N hari setelah dikirim).
async function kirimPesanan(conn, pesananId, penjualId) {
  const [baris] = await conn.execute(
    'SELECT * FROM pesanan WHERE id = ? FOR UPDATE',
    [pesananId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Pesanan tidak ditemukan.' };
  const pesanan = baris[0];
  if (Number(pesanan.penjual_id) !== Number(penjualId)) {
    return { berhasil: false, pesan: 'Pesanan ini bukan milik Anda.' };
  }
  if (pesanan.status !== 'diproses') {
    return { berhasil: false, pesan: `Pesanan ${pesanan.status}, tidak bisa dikirim.` };
  }
  await conn.execute(
    "UPDATE pesanan SET status = 'dikirim', dikirim_at = NOW() WHERE id = ?",
    [pesananId]
  );
  return { berhasil: true, pesan: 'Pesanan dikirim.' };
}

// Pembeli menekan "Pesanan Diterima": 'dikirim' -> 'selesai',
// status_pencairan -> 'siap_cair', beri poin beli. Sudah 'selesai' ->
// { berhasil: false } (idempotent, klik ganda aman).
async function konfirmasiDiterima(conn, pesananId, pembeliId) {
  const [baris] = await conn.execute(
    'SELECT * FROM pesanan WHERE id = ? FOR UPDATE',
    [pesananId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Pesanan tidak ditemukan.' };
  const pesanan = baris[0];
  if (Number(pesanan.pembeli_id) !== Number(pembeliId)) {
    return { berhasil: false, pesan: 'Pesanan ini bukan milik Anda.' };
  }
  if (pesanan.status === 'selesai') {
    return { berhasil: false, pesan: 'Pesanan sudah selesai sebelumnya.' };
  }
  if (pesanan.status !== 'dikirim') {
    return { berhasil: false, pesan: `Pesanan ${pesanan.status}, belum bisa dikonfirmasi.` };
  }
  await selesaikanPesananTerkunci(conn, pesanan);
  return { berhasil: true, pesan: 'Pesanan selesai. Terima kasih!' };
}

// Auto-selesai: pesanan 'dikirim' dengan dikirim_at lebih dari `hari` hari
// lalu dianggap selesai (poin beli masuk). Return jumlah yang diproses.
async function prosesAutoSelesai(conn, hari) {
  const jumlahHari = Math.max(0, Math.floor(Number(hari) || 0));
  const batas = new Date(Date.now() - jumlahHari * 24 * 60 * 60 * 1000);
  const [baris] = await conn.execute(
    `SELECT * FROM pesanan
      WHERE status = 'dikirim' AND dikirim_at IS NOT NULL AND dikirim_at < ?
      ORDER BY dikirim_at ASC`,
    [batas]
  );
  let diproses = 0;
  for (const pesanan of baris) {
    // Kunci ulang tiap baris agar tidak bentrok dengan konfirmasi manual.
    const [terkunci] = await conn.execute(
      'SELECT * FROM pesanan WHERE id = ? FOR UPDATE',
      [pesanan.id]
    );
    if (terkunci.length === 0 || terkunci[0].status !== 'dikirim') continue;
    await selesaikanPesananTerkunci(conn, terkunci[0]);
    diproses += 1;
  }
  return diproses;
}

// Kedaluwarsakan satu pembayaran: hanya dari 'menunggu_bayar' ->
// 'kedaluwarsa'; kembalikan stok + poin yang dipakai; pesanan dibatalkan.
async function kedaluwarsakanPembayaran(conn, pembayaranId) {
  const [baris] = await conn.execute(
    'SELECT * FROM pembayaran WHERE id = ? FOR UPDATE',
    [pembayaranId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Pembayaran tidak ditemukan.' };
  const pembayaran = baris[0];
  if (pembayaran.status !== 'menunggu_bayar') {
    return { berhasil: false, pesan: `Pembayaran sudah ${pembayaran.status}.` };
  }
  await conn.execute(
    "UPDATE pembayaran SET status = 'kedaluwarsa' WHERE id = ?",
    [pembayaranId]
  );
  const pesananList = await muatPesananPembayaran(conn, pembayaranId);
  for (const pesanan of pesananList) {
    await kembalikanStokDanPoin(conn, pesanan);
    await conn.execute("UPDATE pesanan SET status = 'dibatalkan' WHERE id = ?", [pesanan.id]);
  }
  return { berhasil: true, pesan: 'Pembayaran kedaluwarsa, pesanan dibatalkan.' };
}

// Kedaluwarsakan semua pembayaran 'menunggu_bayar' yang melewati batas_bayar.
// Return jumlah pembayaran yang diproses.
async function prosesKedaluarsa(conn) {
  const [baris] = await conn.execute(
    "SELECT id FROM pembayaran WHERE status = 'menunggu_bayar' AND batas_bayar < NOW()"
  );
  let diproses = 0;
  for (const b of baris) {
    const hasil = await kedaluwarsakanPembayaran(conn, b.id);
    if (hasil.berhasil) diproses += 1;
  }
  return diproses;
}

// Pembeli mengajukan keluhan atas pesanan yang belum selesai (status
// 'menunggu'/'diproses'/'dikirim'). TIDAK ada tabel keluhan — sengaja memakai
// aktivitas_log yang sudah ada (jenis 'keluhan_pesanan').
async function ajukanKeluhan(conn, pesananId, pembeliId, alasan) {
  const [baris] = await conn.execute(
    'SELECT * FROM pesanan WHERE id = ? FOR UPDATE',
    [pesananId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Pesanan tidak ditemukan.' };
  const pesanan = baris[0];
  if (Number(pesanan.pembeli_id) !== Number(pembeliId)) {
    return { berhasil: false, pesan: 'Pesanan ini bukan milik Anda.' };
  }
  if (!['menunggu', 'diproses', 'dikirim'].includes(pesanan.status)) {
    return { berhasil: false, pesan: `Pesanan ${pesanan.status} sudah tidak bisa dikeluhkan.` };
  }
  if (!(alasan || '').trim()) {
    return { berhasil: false, pesan: 'Alasan keluhan wajib diisi.' };
  }
  await catatAktivitas(conn, pembeliId, 'keluhan_pesanan', {
    pesananId: Number(pesananId),
    alasan: alasan.trim(),
  });
  return { berhasil: true, pesan: 'Keluhan terkirim, admin akan menindaklanjuti.' };
}

// Daftar keluhan yang belum ada keputusan sengketa untuk pesanan itu
// (keputusan tercatat sebagai aktivitas jenis 'keputusan_sengketa'),
// lengkap dengan info pesanan/pembeli/penjual.
async function daftarKeluhan(pool) {
  const [baris] = await pool.execute(
    `SELECT a.id AS keluhan_id, a.created_at,
            CAST(JSON_UNQUOTE(JSON_EXTRACT(a.payload, '$.pesananId')) AS UNSIGNED) AS pesanan_id,
            JSON_UNQUOTE(JSON_EXTRACT(a.payload, '$.alasan')) AS alasan,
            p.status AS status_pesanan, p.subtotal, p.total_bayar,
            pembeli.id AS pembeli_id, pembeli.nama AS nama_pembeli,
            penjual.id AS penjual_id, penjual.nama AS nama_penjual
       FROM aktivitas_log a
       JOIN pesanan p
         ON p.id = CAST(JSON_UNQUOTE(JSON_EXTRACT(a.payload, '$.pesananId')) AS UNSIGNED)
       JOIN users pembeli ON pembeli.id = p.pembeli_id
       JOIN users penjual ON penjual.id = p.penjual_id
      WHERE a.jenis = 'keluhan_pesanan'
        AND NOT EXISTS (
          SELECT 1 FROM aktivitas_log k
           WHERE k.jenis = 'keputusan_sengketa'
             AND JSON_UNQUOTE(JSON_EXTRACT(k.payload, '$.pesananId'))
               = JSON_UNQUOTE(JSON_EXTRACT(a.payload, '$.pesananId'))
        )
      ORDER BY a.created_at ASC, a.id ASC`
  );
  return baris.map((b) => ({
    keluhanId: b.keluhan_id,
    pesananId: Number(b.pesanan_id),
    alasan: b.alasan,
    statusPesanan: b.status_pesanan,
    subtotal: Number(b.subtotal),
    totalBayar: Number(b.total_bayar),
    pembeliId: b.pembeli_id,
    namaPembeli: b.nama_pembeli,
    penjualId: b.penjual_id,
    namaPenjual: b.nama_penjual,
    createdAt: b.created_at,
  }));
}

// Keputusan sengketa oleh admin: 'refund' atau 'cairkan'.
// - refund: pembayaran -> 'refund', pesanan -> 'dibatalkan', kembalikan stok
//   + poin dipakai, ledger refund (-total_tagihan, hanya bila uang sudah
//   pernah masuk), komisi (-komisi, pembalikan bila pernah dicatat),
//   subsidi_poin (+potongan, pembalikan bila pernah dicatat),
//   status_pencairan -> 'refund'. Poin beli TIDAK diberikan.
// - cairkan: pesanan -> 'selesai' (beri poin beli), status_pencairan ->
//   'siap_cair'; pencairan uangnya tetap lewat halaman Pencairan Dana.
// Kedua keputusan dicatat sebagai aktivitas 'keputusan_sengketa'.
async function putuskanSengketa(conn, pesananId, adminId, keputusan, alasan = '') {
  if (keputusan !== 'refund' && keputusan !== 'cairkan') {
    throw new Error("Keputusan sengketa harus 'refund' atau 'cairkan'.");
  }
  const [baris] = await conn.execute(
    'SELECT * FROM pesanan WHERE id = ? FOR UPDATE',
    [pesananId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Pesanan tidak ditemukan.' };
  const pesanan = baris[0];
  if (pesanan.status === 'dibatalkan') {
    return { berhasil: false, pesan: 'Pesanan sudah dibatalkan.' };
  }

  if (keputusan === 'refund') {
    if (pesanan.status === 'selesai') {
      return { berhasil: false, pesan: 'Pesanan sudah selesai, tidak bisa di-refund dari sini.' };
    }
    let pembayaran = null;
    if (pesanan.pembayaran_id) {
      const [bayar] = await conn.execute(
        'SELECT * FROM pembayaran WHERE id = ? FOR UPDATE',
        [pesanan.pembayaran_id]
      );
      pembayaran = bayar.length > 0 ? bayar[0] : null;
    }
    // Cek jejak uang di ledger: hanya balikkan yang pernah dicatat, supaya
    // laporan tidak mencatat uang keluar yang tidak pernah masuk.
    let adaUangMasuk = false;
    let adaKomisi = false;
    let adaSubsidi = false;
    if (pembayaran) {
      const [jejak] = await conn.execute(
        `SELECT jenis, COUNT(*) AS n FROM ledger_platform
          WHERE pembayaran_id = ? AND jenis IN ('uang_masuk','komisi','subsidi_poin')
          GROUP BY jenis`,
        [pembayaran.id]
      );
      for (const j of jejak) {
        if (j.jenis === 'uang_masuk') adaUangMasuk = true;
        if (j.jenis === 'komisi') adaKomisi = true;
        if (j.jenis === 'subsidi_poin') adaSubsidi = true;
      }
      await conn.execute(
        "UPDATE pembayaran SET status = 'refund' WHERE id = ?",
        [pembayaran.id]
      );
      if (adaUangMasuk) {
        await catatLedger(conn, {
          jenis: 'refund',
          jumlah: -Number(pembayaran.total_tagihan),
          pembayaranId: pembayaran.id,
          pesananId: pesanan.id,
          keterangan: `Refund pesanan #${pesanan.id}`,
        });
      }
      if (adaKomisi && Number(pesanan.komisi_admin || 0) > 0) {
        await catatLedger(conn, {
          jenis: 'komisi',
          jumlah: -Number(pesanan.komisi_admin),
          pembayaranId: pembayaran.id,
          pesananId: pesanan.id,
          keterangan: `Pembalikan komisi pesanan #${pesanan.id}`,
        });
      }
      if (adaSubsidi && Number(pembayaran.potongan_poin_rupiah || 0) > 0) {
        await catatLedger(conn, {
          jenis: 'subsidi_poin',
          jumlah: Number(pembayaran.potongan_poin_rupiah),
          pembayaranId: pembayaran.id,
          pesananId: pesanan.id,
          keterangan: `Pembalikan subsidi poin pesanan #${pesanan.id}`,
        });
      }
    }
    await kembalikanStokDanPoin(conn, pesanan);
    await conn.execute(
      "UPDATE pesanan SET status = 'dibatalkan', status_pencairan = 'refund' WHERE id = ?",
      [pesanan.id]
    );
    await catatAktivitas(conn, adminId, 'keputusan_sengketa', {
      pesananId: Number(pesananId),
      keputusan: 'refund',
      alasan: (alasan || '').trim(),
    });
    return { berhasil: true, pesan: 'Sengketa diputuskan: refund ke pembeli.' };
  }

  // Cairkan: pesanan dianggap selesai (poin beli masuk), siap dicairkan.
  if (pesanan.status === 'selesai') {
    return { berhasil: false, pesan: 'Pesanan sudah selesai sebelumnya.' };
  }
  await selesaikanPesananTerkunci(conn, pesanan);
  await catatAktivitas(conn, adminId, 'keputusan_sengketa', {
    pesananId: Number(pesananId),
    keputusan: 'cairkan',
    alasan: (alasan || '').trim(),
  });
  return { berhasil: true, pesan: 'Sengketa diputuskan: dana dicairkan ke penjual setelah pesanan selesai.' };
}

// Cairkan dana satu pesanan ke penjual (idempotent).
// Syarat: pesanan 'selesai' DAN status_pencairan='siap_cair'.
// INSERT pencairan (pesanan_id UNIQUE — galat duplikat ditangkap sebagai
// { berhasil: false }), UPDATE pesanan -> 'sudah_cair', ledger 'pencairan'
// (-dana_penjual). Klik ganda / dua request paralel aman karena baris pesanan
// dikunci FOR UPDATE: request kedua melihat status sudah 'sudah_cair'.
async function cairkanPesanan(conn, pesananId, adminId, buktiTransfer = null) {
  const [baris] = await conn.execute(
    'SELECT * FROM pesanan WHERE id = ? FOR UPDATE',
    [pesananId]
  );
  if (baris.length === 0) return { berhasil: false, pesan: 'Pesanan tidak ditemukan.' };
  const pesanan = baris[0];
  if (pesanan.status_pencairan === 'sudah_cair') {
    return { berhasil: false, pesan: 'Sudah dicairkan sebelumnya.' };
  }
  if (pesanan.status !== 'selesai' || pesanan.status_pencairan !== 'siap_cair') {
    return { berhasil: false, pesan: 'Pesanan belum siap dicairkan.' };
  }
  try {
    await conn.execute(
      `INSERT INTO pencairan (pesanan_id, penjual_id, admin_id, jumlah, bukti_transfer)
       VALUES (?, ?, ?, ?, ?)`,
      [pesanan.id, pesanan.penjual_id, adminId, Number(pesanan.dana_penjual), buktiTransfer]
    );
  } catch (err) {
    // Duplikat pesanan_id (UNIQUE): sudah pernah dicairkan.
    if (err && (err.code === 'ER_DUP_ENTRY' || err.code === '23505' || err.errno === 1062)) {
      return { berhasil: false, pesan: 'Sudah dicairkan sebelumnya.' };
    }
    throw err;
  }
  await conn.execute(
    "UPDATE pesanan SET status_pencairan = 'sudah_cair' WHERE id = ?",
    [pesanan.id]
  );
  await catatLedger(conn, {
    jenis: 'pencairan',
    jumlah: -Number(pesanan.dana_penjual),
    pesananId: pesanan.id,
    pembayaranId: pesanan.pembayaran_id || null,
    keterangan: `Pencairan pesanan #${pesanan.id} ke penjual`,
  });
  return { berhasil: true, pesan: 'Dana dicairkan ke penjual.' };
}

// Notifikasi ke penjual saat pembayaran diterima admin (revisi 2 butir 18).
// DIPANGGIL SETELAH COMMIT oleh route admin (src/routes/admin.js,
// POST /pembayaran/:id/verifikasi) — bukan dari dalam verifikasiPembayaran,
// supaya notifikasi tidak terkirim bila transaksi di-rollback.
// Aman dipanggil berulang: hanya mengirim bila status pembayaran saat ini
// 'dana_ditahan'. Kegagalan kirim ke satu penjual tidak menggagalkan yang
// lain (try/catch per penjual). Kembalikan jumlah notifikasi terkirim.
async function kirimNotifikasiPembayaranDiterima(pool, pembayaranId) {
  const [baris] = await pool.execute(
    'SELECT id, kode_bayar, status FROM pembayaran WHERE id = ?',
    [pembayaranId]
  );
  if (baris.length === 0 || baris[0].status !== 'dana_ditahan') return 0;
  const pembayaran = baris[0];
  const [pesanan] = await pool.execute(
    'SELECT DISTINCT penjual_id FROM pesanan WHERE pembayaran_id = ?',
    [pembayaranId]
  );
  let terkirim = 0;
  for (const p of pesanan) {
    try {
      await kirimNotifikasi(pool, Number(p.penjual_id), {
        jenis: 'pembayaran_diterima',
        judul: 'Pembayaran diterima — proses pesanan',
        isi: `Pembayaran ${pembayaran.kode_bayar} sudah diterima admin dan dana ditahan. Silakan proses pesanan Anda.`,
        tautan: '/warga/toko',
      });
      terkirim += 1;
    } catch (err) {
      console.error(`Gagal mengirim notifikasi pembayaran ke penjual ${p.penjual_id}:`, err.message);
    }
  }
  return terkirim;
}

// Daftar pesanan 'selesai' + 'siap_cair' beserta nama penjual, rekening
// penjual (LEFT JOIN — penjual mungkin belum mengisi rekening), subtotal,
// jumlah_item, komisi_admin, dan dana_penjual.
async function pesananSiapCair(pool) {
  const [baris] = await pool.execute(
    `SELECT p.id, p.pembeli_id, p.penjual_id, p.subtotal, p.jumlah_item,
            p.komisi_admin, p.dana_penjual, p.status, p.status_pencairan,
            p.created_at, u.nama AS nama_penjual,
            r.nama_bank, r.no_rekening, r.atas_nama
       FROM pesanan p
       JOIN users u ON u.id = p.penjual_id
       LEFT JOIN rekening_penjual r ON r.user_id = p.penjual_id
      WHERE p.status = 'selesai' AND p.status_pencairan = 'siap_cair'
      ORDER BY p.created_at ASC, p.id ASC`
  );
  return baris;
}

// Ringkasan keuangan dari ledger_platform dalam rentang tanggal.
// Rumus (SPESIFIKASI_ADMIN §5): uangDitahan = Σ uang_masuk + Σ refund +
// Σ pencairan (refund & pencairan tersimpan negatif); totalKomisi =
// Σ komisi; totalDicairkan = -Σ pencairan; subsidiPoin = -Σ subsidi_poin.
// `dari`/`sampai` boleh string 'YYYY-MM-DD' atau Date.
async function ringkasanKeuangan(pool, dari, sampai) {
  const [baris] = await pool.execute(
    `SELECT
       COALESCE(SUM(CASE WHEN jenis = 'uang_masuk' THEN jumlah ELSE 0 END), 0) AS masuk,
       COALESCE(SUM(CASE WHEN jenis = 'refund' THEN jumlah ELSE 0 END), 0) AS refund,
       COALESCE(SUM(CASE WHEN jenis = 'pencairan' THEN jumlah ELSE 0 END), 0) AS pencairan,
       COALESCE(SUM(CASE WHEN jenis = 'komisi' THEN jumlah ELSE 0 END), 0) AS komisi,
       COALESCE(SUM(CASE WHEN jenis = 'subsidi_poin' THEN jumlah ELSE 0 END), 0) AS subsidi
       FROM ledger_platform
      WHERE DATE(created_at) BETWEEN DATE(?) AND DATE(?)`,
    [dari, sampai]
  );
  const b = baris[0];
  const masuk = Number(b.masuk);
  const refund = Number(b.refund);
  const pencairan = Number(b.pencairan); // negatif
  return {
    uangDitahan: masuk + refund + pencairan,
    totalKomisi: Number(b.komisi),
    totalDicairkan: -pencairan,
    subsidiPoin: -Number(b.subsidi),
  };
}

// Daftar baris ledger dalam rentang tanggal (untuk tabel laporan).
async function daftarLedger(pool, dari, sampai) {
  const [baris] = await pool.execute(
    `SELECT id, jenis, jumlah, pembayaran_id, pesanan_id, keterangan, created_at
       FROM ledger_platform
      WHERE DATE(created_at) BETWEEN DATE(?) AND DATE(?)
      ORDER BY created_at ASC, id ASC`,
    [dari, sampai]
  );
  return baris;
}

module.exports = {
  buatKodeBayar,
  buatPembayaran,
  catatLedger,
  verifikasiPembayaran,
  prosesPesanan,
  kirimPesanan,
  konfirmasiDiterima,
  prosesAutoSelesai,
  kedaluwarsakanPembayaran,
  prosesKedaluarsa,
  ajukanKeluhan,
  daftarKeluhan,
  putuskanSengketa,
  cairkanPesanan,
  pesananSiapCair,
  ringkasanKeuangan,
  daftarLedger,
  kirimNotifikasiPembayaranDiterima,
};
