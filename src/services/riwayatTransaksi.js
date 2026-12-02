// Riwayat transaksi keuangan untuk halaman Laporan admin (revisi 2).
// MENGGANTIKAN tampilan buku besar (ledger_platform) di halaman laporan:
// tabel ledger_platform TETAP ada di database sebagai audit, tetapi tidak
// lagi ditampilkan. Riwayat ini disusun dari pembayaran + pesanan +
// pencairan, jadi tiap baris punya pembeli, penjual, dan kode bayar.
//
// Jenis baris (kolom `jumlah` bertanda: + uang masuk ke platform,
// - uang keluar dari platform):
// - 'Pembayaran masuk' : pembayaran berstatus dana_ditahan, jumlah
//   +total_tagihan, tanggal = diverifikasi_at (saat admin menerima dana).
// - 'Komisi'            : komisi per pesanan (pesanan.komisi_admin) dari
//   pembayaran yang dananya sudah ditahan, jumlah +komisi.
// - 'Pencairan ke penjual': baris tabel pencairan, jumlah -jumlah
//   (dana keluar ke penjual).
// - 'Refund'            : pembayaran berstatus refund, jumlah
//   -total_tagihan (dana kembali ke pembeli).
//
// `dari`/`sampai` boleh string 'YYYY-MM-DD' atau Date.
async function muatRiwayatTransaksi(pool, dari, sampai) {
  const [baris] = await pool.execute(
    `SELECT tanggal, kode, pembeli, penjual, jenis, jumlah, status
       FROM (
         SELECT COALESCE(pb.diverifikasi_at, pb.created_at) AS tanggal,
                pb.kode_bayar AS kode,
                u.nama AS pembeli,
                '—' AS penjual,
                'Pembayaran masuk' AS jenis,
                pb.total_tagihan AS jumlah,
                'Dana ditahan' AS status
           FROM pembayaran pb
           JOIN users u ON u.id = pb.pembeli_id
          WHERE pb.status = 'dana_ditahan'
         UNION ALL
         SELECT COALESCE(pb.diverifikasi_at, pb.created_at) AS tanggal,
                pb.kode_bayar AS kode,
                u.nama AS pembeli,
                '—' AS penjual,
                'Refund' AS jenis,
                -pb.total_tagihan AS jumlah,
                'Refund' AS status
           FROM pembayaran pb
           JOIN users u ON u.id = pb.pembeli_id
          WHERE pb.status = 'refund'
         UNION ALL
         SELECT COALESCE(pb.diverifikasi_at, pb.created_at) AS tanggal,
                COALESCE(pb.kode_bayar, CONCAT('Pesanan #', p.id)) AS kode,
                pembeli.nama AS pembeli,
                penjual.nama AS penjual,
                'Komisi' AS jenis,
                p.komisi_admin AS jumlah,
                'Dipotong' AS status
           FROM pesanan p
           JOIN pembayaran pb ON pb.id = p.pembayaran_id
           JOIN users pembeli ON pembeli.id = p.pembeli_id
           JOIN users penjual ON penjual.id = p.penjual_id
          WHERE pb.status IN ('dana_ditahan', 'refund')
            AND p.komisi_admin > 0
         UNION ALL
         SELECT pc.created_at AS tanggal,
                COALESCE(pb.kode_bayar, CONCAT('Pesanan #', p.id)) AS kode,
                pembeli.nama AS pembeli,
                penjual.nama AS penjual,
                'Pencairan ke penjual' AS jenis,
                -pc.jumlah AS jumlah,
                'Sudah dicairkan' AS status
           FROM pencairan pc
           JOIN pesanan p ON p.id = pc.pesanan_id
           LEFT JOIN pembayaran pb ON pb.id = p.pembayaran_id
           JOIN users pembeli ON pembeli.id = p.pembeli_id
           JOIN users penjual ON penjual.id = p.penjual_id
       ) AS gabung
      WHERE DATE(tanggal) BETWEEN DATE(?) AND DATE(?)
      ORDER BY tanggal DESC, kode ASC`,
    [dari, sampai]
  );
  return baris.map((b) => ({
    tanggal: b.tanggal,
    kode: b.kode,
    pembeli: b.pembeli,
    penjual: b.penjual,
    jenis: b.jenis,
    jumlah: Number(b.jumlah),
    status: b.status,
  }));
}

module.exports = { muatRiwayatTransaksi };
