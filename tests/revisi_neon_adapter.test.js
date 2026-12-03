// ============================================================================
// Unit test adapter Postgres (Neon) BumiKarya: src/db.js
// Menguji fungsi terjemahan SQL MySQL -> Postgres TANPA database: fungsi
// terjemahkanSql / normalisasiParam diuji langsung, sedangkan pool.execute
// dan pool.getConnection diuji dengan stub poolPg.query / poolPg.connect.
// Query yang dipakai di sini disalin dari pemakaian nyata di src/ (route
// warga checkout, services/keranjang, services/payment, services/voucher,
// routes admin/pengepul/publik) supaya tes mengikuti kode yang berjalan.
// Jalankan: npx jest tests/revisi_neon_adapter.test.js
// ============================================================================

const db = require('../src/db');
const { terjemahkanSql, normalisasiParam, pool, poolPg } = db;

// Stub poolPg (objek Pool pg yang sama dipakai internal oleh pool.execute
// dan pool.getConnection) supaya tidak ada koneksi database sungguhan.
const queryAsli = poolPg.query;
const connectAsli = poolPg.connect;

afterEach(() => {
  poolPg.query = queryAsli;
  poolPg.connect = connectAsli;
  jest.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// 1. Query checkout (POST /checkout + muatKeranjang)
// ---------------------------------------------------------------------------
describe('checkout: terjemahan query', () => {
  test('muatKeranjang: JOIN keranjang_item+produk, ? -> $1, backtick hilang', () => {
    const sql = `SELECT ki.produk_id, ki.jumlah, ki.urutan,
            p.nama, p.harga, p.stok, p.foto, p.penjual_id, p.kategori_id
       FROM keranjang_item ki JOIN produk p ON p.id = ki.produk_id
      WHERE ki.user_id = ? ORDER BY ki.urutan ASC`;
    const hasil = terjemahkanSql(sql);
    expect(hasil).toContain('FROM keranjang_item ki JOIN produk p ON p.id = ki.produk_id');
    expect(hasil).toContain('WHERE ki.user_id = $1');
    expect(hasil).toContain('ORDER BY ki.urutan ASC');
    expect(hasil).not.toContain('?');
    expect(hasil).not.toContain('`');
  });

  test('kunci saldo poin: SELECT saldo_poin ... FOR UPDATE dipertahankan', () => {
    const hasil = terjemahkanSql('SELECT saldo_poin FROM users WHERE id = ? FOR UPDATE');
    expect(hasil).toBe('SELECT saldo_poin FROM users WHERE id = $1 FOR UPDATE');
  });

  test('kunci stok produk: SELECT stok, status_review ... FOR UPDATE dipertahankan', () => {
    const hasil = terjemahkanSql(
      'SELECT stok, status_review FROM produk WHERE id = ? FOR UPDATE'
    );
    expect(hasil).toBe('SELECT stok, status_review FROM produk WHERE id = $1 FOR UPDATE');
  });

  test('INSERT pembayaran mendapat RETURNING id (insertId checkout)', () => {
    const sql = `INSERT INTO pembayaran
       (kode_bayar, pembeli_id, total_tagihan, potongan_poin_rupiah, batas_bayar)
     VALUES (?, ?, ?, ?, ?)`;
    const hasil = terjemahkanSql(sql);
    expect(hasil).toContain('VALUES ($1, $2, $3, $4, $5)');
    expect(hasil.trimEnd()).toMatch(/RETURNING id$/);
    expect(hasil).not.toContain('?');
  });

  test('INSERT pesanan (checkout) mendapat RETURNING id', () => {
    const sql = `INSERT INTO pesanan
           (pembeli_id, penjual_id, subtotal, poin_dipakai, potongan_rupiah,
            total_bayar, poin_didapat, nomor_antrean, alamat_kirim,
            pembayaran_id, jumlah_item, komisi_admin, dana_penjual)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const hasil = terjemahkanSql(sql);
    expect(hasil).toContain('VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)');
    expect(hasil.trimEnd()).toMatch(/RETURNING id$/);
  });

  test('UPDATE voucher (catat pembayaran_id) diterjemahkan tanpa RETURNING', () => {
    const hasil = terjemahkanSql(
      'UPDATE voucher SET pembayaran_id = ? WHERE kode = ? AND user_id = ?'
    );
    expect(hasil).toBe(
      'UPDATE voucher SET pembayaran_id = $1 WHERE kode = $2 AND user_id = $3'
    );
    expect(hasil).not.toContain('RETURNING');
  });

  test('UPDATE voucher pakaiVoucher (status dipakai) diterjemahkan', () => {
    const hasil = terjemahkanSql(
      "UPDATE voucher SET status = 'dipakai', dipakai_at = NOW() WHERE id = ? AND status = 'aktif'"
    );
    expect(hasil).toBe(
      "UPDATE voucher SET status = 'dipakai', dipakai_at = NOW() WHERE id = $1 AND status = 'aktif'"
    );
  });

  test('perbaikan agen C (1/2): kunci baris pesanan penjual tanpa agregat', () => {
    const hasil = terjemahkanSql(
      'SELECT id FROM pesanan WHERE penjual_id = ? ORDER BY id FOR UPDATE'
    );
    expect(hasil).toBe(
      'SELECT id FROM pesanan WHERE penjual_id = $1 ORDER BY id FOR UPDATE'
    );
    expect(hasil).not.toMatch(/MAX|COUNT|GROUP BY/i);
  });

  test('perbaikan agen C (2/2): hitung MAX nomor_antrean TANPA FOR UPDATE', () => {
    const hasil = terjemahkanSql(
      'SELECT COALESCE(MAX(nomor_antrean), 0) AS maks FROM pesanan WHERE penjual_id = ?'
    );
    expect(hasil).toBe(
      'SELECT COALESCE(MAX(nomor_antrean), 0) AS maks FROM pesanan WHERE penjual_id = $1'
    );
    expect(hasil).not.toContain('FOR UPDATE');
  });

  test('bentuk lama yang rusak (MAX ... FOR UPDATE) tidak ada lagi di src/routes/warga.js', () => {
    // Postgres menolak "FOR UPDATE is not allowed with aggregate functions";
    // perbaikan agen C memecahnya jadi dua query di atas. Tes ini menjaga
    // agar bentuk lama tidak kembali masuk ke route checkout.
    const fs = require('fs');
    const isi = fs.readFileSync(
      require('path').join(__dirname, '../src/routes/warga.js'),
      'utf8'
    );
    expect(isi).not.toMatch(/MAX\s*\([^)]*\)[^;]*FOR UPDATE/i);
  });

  test('pool.execute meneruskan SQL checkout yang sudah diterjemahkan ke pg (stub)', async () => {
    poolPg.query = jest.fn(async () => ({
      rows: [{ produk_id: 1, jumlah: 2 }],
      rowCount: 1,
    }));
    const [baris] = await pool.execute(
      `SELECT ki.produk_id, ki.jumlah FROM keranjang_item ki
         JOIN produk p ON p.id = ki.produk_id WHERE ki.user_id = ?`,
      [7]
    );
    expect(baris).toEqual([{ produk_id: 1, jumlah: 2 }]);
    expect(poolPg.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE ki.user_id = $1'),
      [7]
    );
    expect(poolPg.query.mock.calls[0][0]).not.toContain('?');
  });
});

// ---------------------------------------------------------------------------
// 2. ON DUPLICATE KEY UPDATE -> ON CONFLICT (ke-5 tabel yang dipetakan)
// ---------------------------------------------------------------------------
describe('ON DUPLICATE KEY UPDATE -> ON CONFLICT', () => {
  test('keranjang_item (undo hapus, services/keranjang.js) -> (user_id, produk_id)', () => {
    const hasil = terjemahkanSql(
      `INSERT INTO keranjang_item (user_id, produk_id, jumlah, urutan)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE jumlah = VALUES(jumlah)`
    );
    expect(hasil).toContain(
      'INSERT INTO keranjang_item (user_id, produk_id, jumlah, urutan) ' +
        'VALUES ($1, $2, $3, $4) ' +
        'ON CONFLICT (user_id, produk_id) DO UPDATE SET jumlah = EXCLUDED.jumlah'
    );
    expect(hasil.trimEnd()).toMatch(/RETURNING id$/);
  });

  test('harga_bekas (routes/pengepul.js) -> (pengepul_id, kategori_id)', () => {
    const hasil = terjemahkanSql(
      `INSERT INTO harga_bekas (pengepul_id, kategori_id, harga_per_kg)
         VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE harga_per_kg = VALUES(harga_per_kg)`
    );
    expect(hasil).toContain(
      'ON CONFLICT (pengepul_id, kategori_id) DO UPDATE SET harga_per_kg = EXCLUDED.harga_per_kg'
    );
    expect(hasil).toContain('VALUES ($1, $2, $3)');
  });

  test('rekening_penjual (routes/warga.js) -> (user_id), semua kolom jadi EXCLUDED', () => {
    const hasil = terjemahkanSql(
      `INSERT INTO rekening_penjual (user_id, nama_bank, no_rekening, atas_nama)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           nama_bank = VALUES(nama_bank),
           no_rekening = VALUES(no_rekening),
           atas_nama = VALUES(atas_nama)`
    );
    expect(hasil).toContain('ON CONFLICT (user_id) DO UPDATE SET');
    expect(hasil).toContain('nama_bank = EXCLUDED.nama_bank');
    expect(hasil).toContain('no_rekening = EXCLUDED.no_rekening');
    expect(hasil).toContain('atas_nama = EXCLUDED.atas_nama');
    expect(hasil).not.toContain('VALUES(nama_bank)');
  });

  test('pengaturan_sistem (services/pengaturan.js) -> (kunci), TANPA RETURNING id', () => {
    const hasil = terjemahkanSql(
      `INSERT INTO pengaturan_sistem (kunci, nilai) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`
    );
    expect(hasil).toContain('ON CONFLICT (kunci) DO UPDATE SET nilai = EXCLUDED.nilai');
    expect(hasil).not.toContain('RETURNING');
  });

  test('pengaturan_poin (routes/admin.js) -> (kunci), TANPA RETURNING id', () => {
    const hasil = terjemahkanSql(
      `INSERT INTO pengaturan_poin (kunci, nilai) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`
    );
    expect(hasil).toContain('ON CONFLICT (kunci) DO UPDATE SET nilai = EXCLUDED.nilai');
    expect(hasil).not.toContain('RETURNING');
  });

  test('tabel tak dikenal melempar Error yang menyebut nama tabel', () => {
    expect(() =>
      terjemahkanSql(
        `INSERT INTO tabel_asing (a, b) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE b = VALUES(b)`
      )
    ).toThrow(/tidak ada peta target ON CONFLICT untuk tabel "tabel_asing"/);
  });

  test('tabel tak dikenal melempar Error juga bila namanya ber-backtick', () => {
    expect(() =>
      terjemahkanSql(
        'INSERT INTO `produk` (id, stok) VALUES (?, ?) ON DUPLICATE KEY UPDATE stok = VALUES(stok)'
      )
    ).toThrow(/"produk"/);
  });
});

// ---------------------------------------------------------------------------
// 3. INSERT IGNORE -> ON CONFLICT DO NOTHING
// ---------------------------------------------------------------------------
describe('INSERT IGNORE -> ON CONFLICT DO NOTHING', () => {
  test('INSERT IGNORE sederhana mendapat ON CONFLICT DO NOTHING + RETURNING id', () => {
    const hasil = terjemahkanSql('INSERT IGNORE INTO notifikasi (user_id, isi) VALUES (?, ?)');
    expect(hasil).toBe(
      'INSERT INTO notifikasi (user_id, isi) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id'
    );
  });

  test('INSERT IGNORE dengan titik koma di akhir tetap valid', () => {
    const hasil = terjemahkanSql('INSERT IGNORE INTO notifikasi (user_id) VALUES (?);');
    expect(hasil).toBe(
      'INSERT INTO notifikasi (user_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id'
    );
  });

  test('INSERT biasa (tanpa IGNORE) tidak mendapat DO NOTHING', () => {
    const hasil = terjemahkanSql('INSERT INTO notifikasi (user_id) VALUES (?)');
    expect(hasil).not.toContain('DO NOTHING');
    expect(hasil).toBe('INSERT INTO notifikasi (user_id) VALUES ($1) RETURNING id');
  });
});

// ---------------------------------------------------------------------------
// 4. LIKE -> ILIKE, literal string, backtick, JSON, AS UNSIGNED
// ---------------------------------------------------------------------------
describe('LIKE, literal string, backtick, JSON, CAST', () => {
  test('LIKE operator -> ILIKE, placeholder tetap $n', () => {
    const hasil = terjemahkanSql('SELECT * FROM produk WHERE nama LIKE ?');
    expect(hasil).toBe('SELECT * FROM produk WHERE nama ILIKE $1');
  });

  test('LIKE huruf kecil / campuran juga -> ILIKE', () => {
    expect(terjemahkanSql('select * from produk where nama like ?')).toBe(
      'select * from produk where nama ILIKE $1'
    );
  });

  test('kata yang mengandung LIKE (mis. LIKELY) tidak diubah', () => {
    const hasil = terjemahkanSql('SELECT likely FROM produk WHERE id = ?');
    expect(hasil).toBe('SELECT likely FROM produk WHERE id = $1');
  });

  test("LIKE di dalam literal string tidak diubah; '?' di string tidak diganti", () => {
    const hasil = terjemahkanSql(
      "SELECT * FROM produk WHERE nama LIKE '%LIKE%' AND keterangan = 'apa?' AND id = ?"
    );
    expect(hasil).toBe(
      "SELECT * FROM produk WHERE nama ILIKE '%LIKE%' AND keterangan = 'apa?' AND id = $1"
    );
  });

  test("tanda '?' di dalam literal string (termasuk '' escape) tidak diganti", () => {
    const hasil = terjemahkanSql("SELECT 'tanya? ''lagi?'' ' AS t, id FROM users WHERE id = ?");
    expect(hasil).toBe("SELECT 'tanya? ''lagi?'' ' AS t, id FROM users WHERE id = $1");
  });

  test("'?' di komentar baris dan blok tidak diganti", () => {
    const hasil = terjemahkanSql('SELECT id FROM users -- cari ? user\nWHERE id = ? /* apa? */');
    expect(hasil).toBe('SELECT id FROM users -- cari ? user\nWHERE id = $1 /* apa? */');
  });

  test('semua backtick dihapus (kolom, tabel, alias)', () => {
    const hasil = terjemahkanSql(
      'SELECT `id`, `nama` FROM `produk` WHERE `id` = ? ORDER BY `nama` ASC'
    );
    expect(hasil).toBe('SELECT id, nama FROM produk WHERE id = $1 ORDER BY nama ASC');
  });

  test('JSON_UNQUOTE(JSON_EXTRACT(...)) -> ->> (query nyata services/payment.js)', () => {
    const hasil = terjemahkanSql(
      "CAST(JSON_UNQUOTE(JSON_EXTRACT(a.payload, '$.pesananId')) AS UNSIGNED) AS pesanan_id"
    );
    expect(hasil).toBe("CAST((a.payload ->> 'pesananId') AS BIGINT) AS pesanan_id");
  });

  test('JSON_UNQUOTE(JSON_EXTRACT(...)) tanpa CAST -> (kolom ->> kunci)', () => {
    const hasil = terjemahkanSql(
      "SELECT JSON_UNQUOTE(JSON_EXTRACT(a.payload, '$.alasan')) AS alasan FROM aktivitas_log a"
    );
    expect(hasil).toBe(
      "SELECT (a.payload ->> 'alasan') AS alasan FROM aktivitas_log a"
    );
  });

  test("jalur JSON bersarang '$.a.b' -> -> 'a' ->> 'b'", () => {
    const hasil = terjemahkanSql(
      "SELECT JSON_UNQUOTE(JSON_EXTRACT(data, '$.pengguna.nama')) AS nama FROM t"
    );
    expect(hasil).toBe("SELECT (data -> 'pengguna' ->> 'nama') AS nama FROM t");
  });

  test('AS UNSIGNED -> AS BIGINT di luar JSON juga', () => {
    const hasil = terjemahkanSql('SELECT CAST(jumlah AS UNSIGNED) AS jml FROM t WHERE id = ?');
    expect(hasil).toBe('SELECT CAST(jumlah AS BIGINT) AS jml FROM t WHERE id = $1');
  });
});

// ---------------------------------------------------------------------------
// 5. SHOW COLUMNS -> information_schema
// ---------------------------------------------------------------------------
describe('SHOW COLUMNS -> information_schema', () => {
  test("SHOW COLUMNS produk LIKE 'disetujui_at' (routes/publik.js)", () => {
    const hasil = terjemahkanSql("SHOW COLUMNS FROM produk LIKE 'disetujui_at'");
    expect(hasil).toBe(
      'SELECT column_name AS "Field" FROM information_schema.columns ' +
        "WHERE table_schema = current_schema() AND table_name = 'produk' " +
        "AND column_name = 'disetujui_at'"
    );
  });

  test("SHOW COLUMNS voucher LIKE 'pembayaran_id' (routes/warga.js checkout)", () => {
    const hasil = terjemahkanSql("SHOW COLUMNS FROM voucher LIKE 'pembayaran_id'");
    expect(hasil).toContain("table_name = 'voucher'");
    expect(hasil).toContain("column_name = 'pembayaran_id'");
    expect(hasil).toContain('information_schema.columns');
  });

  test('pola dengan % memakai LIKE (diterjemahkan lanjut jadi ILIKE, bukan =)', () => {
    const hasil = terjemahkanSql("SHOW COLUMNS FROM produk LIKE 'disetujui%'");
    // terjemahkanShowColumns memakai LIKE untuk pola %, lalu pemindai
    // mengubah LIKE -> ILIKE; yang penting bukan perbandingan persis (=).
    expect(hasil).toContain("column_name ILIKE 'disetujui%'");
    expect(hasil).not.toContain("column_name = 'disetujui%'");
  });

  test('SHOW COLUMNS tanpa LIKE dibiarkan apa adanya (bukan pola yang didukung)', () => {
    const hasil = terjemahkanSql('SHOW COLUMNS FROM produk');
    expect(hasil).toBe('SHOW COLUMNS FROM produk');
  });
});

// ---------------------------------------------------------------------------
// 6. RETURNING id pada INSERT
// ---------------------------------------------------------------------------
describe('RETURNING id pada INSERT', () => {
  test('INSERT biasa mendapat RETURNING id dan insertId terisi (via pool stub)', async () => {
    expect(terjemahkanSql('INSERT INTO produk (nama, harga) VALUES (?, ?)')).toBe(
      'INSERT INTO produk (nama, harga) VALUES ($1, $2) RETURNING id'
    );
    poolPg.query = jest.fn(async () => ({ rows: [{ id: 42 }], rowCount: 1 }));
    const [hasil] = await pool.execute('INSERT INTO produk (nama, harga) VALUES (?, ?)', ['Tas', 50000]);
    expect(hasil).toEqual({ affectedRows: 1, insertId: 42 });
    expect(poolPg.query.mock.calls[0][0]).toMatch(/RETURNING id$/);
  });

  test('INSERT yang sudah punya RETURNING tidak digandakan', () => {
    const hasil = terjemahkanSql('INSERT INTO produk (nama) VALUES (?) RETURNING id');
    expect(hasil).toBe('INSERT INTO produk (nama) VALUES ($1) RETURNING id');
    expect(hasil.match(/RETURNING/g)).toHaveLength(1);
  });

  test('INSERT ke pengaturan_sistem TIDAK dapat RETURNING id', () => {
    const hasil = terjemahkanSql('INSERT INTO pengaturan_sistem (kunci, nilai) VALUES (?, ?)');
    expect(hasil).toBe('INSERT INTO pengaturan_sistem (kunci, nilai) VALUES ($1, $2)');
  });

  test('INSERT ke pengaturan_poin TIDAK dapat RETURNING id', () => {
    const hasil = terjemahkanSql('INSERT INTO pengaturan_poin (kunci, nilai) VALUES (?, ?)');
    expect(hasil).toBe('INSERT INTO pengaturan_poin (kunci, nilai) VALUES ($1, $2)');
  });

  test('SELECT / UPDATE / DELETE tidak mendapat RETURNING', () => {
    expect(terjemahkanSql('SELECT id FROM users WHERE id = ?')).not.toContain('RETURNING');
    expect(terjemahkanSql('UPDATE produk SET stok = ? WHERE id = ?')).not.toContain('RETURNING');
    expect(terjemahkanSql('DELETE FROM keranjang_item WHERE user_id = ?')).not.toContain('RETURNING');
  });

  test('INSERT tanpa RETURNING (tabel tanpa id) menghasilkan insertId null', async () => {
    poolPg.query = jest.fn(async () => ({ rows: [], rowCount: 1 }));
    const [hasil] = await pool.execute(
      'INSERT INTO pengaturan_sistem (kunci, nilai) VALUES (?, ?)',
      ['komisi_per_item', '1000']
    );
    expect(hasil).toEqual({ affectedRows: 1, insertId: null });
  });
});

// ---------------------------------------------------------------------------
// 7. Normalisasi parameter
// ---------------------------------------------------------------------------
describe('normalisasi parameter', () => {
  test('undefined -> null, true/false -> 1/0, nilai lain tidak berubah', () => {
    expect(normalisasiParam([undefined, true, false, 0, 1, '', 'x', null, 50000])).toEqual([
      null, 1, 0, 0, 1, '', 'x', null, 50000,
    ]);
  });

  test('parameter tunggal (bukan array) dibungkus jadi array', () => {
    expect(normalisasiParam(undefined)).toEqual([null]);
    expect(normalisasiParam(true)).toEqual([1]);
    expect(normalisasiParam(7)).toEqual([7]);
  });

  test('pool.execute mengirim parameter yang sudah dinormalisasi ke pg (stub)', async () => {
    poolPg.query = jest.fn(async () => ({ rows: [], rowCount: 1 }));
    await pool.execute('UPDATE produk SET aktif = ? WHERE id = ? AND nama = ?', [
      true,
      5,
      undefined,
    ]);
    expect(poolPg.query).toHaveBeenCalledWith(
      'UPDATE produk SET aktif = $1 WHERE id = $2 AND nama = $3',
      [1, 5, null]
    );
  });

  test('query / querySatu mengembalikan baris gaya mysql2 (stub)', async () => {
    poolPg.query = jest.fn(async () => ({ rows: [{ id: 3, nama: 'A' }], rowCount: 1 }));
    expect(await db.query('SELECT * FROM users WHERE id = ?', [3])).toEqual([
      { id: 3, nama: 'A' },
    ]);
    expect(await db.querySatu('SELECT * FROM users WHERE id = ?', [3])).toEqual({
      id: 3,
      nama: 'A',
    });
    poolPg.query = jest.fn(async () => ({ rows: [], rowCount: 0 }));
    expect(await db.querySatu('SELECT * FROM users WHERE id = ?', [99])).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 8. Transaksi: getConnection (pool/client stub)
// ---------------------------------------------------------------------------
describe('transaksi getConnection (stub client pg)', () => {
  function buatClientPalsu() {
    return {
      query: jest.fn(async (sql) => {
        if (/RETURNING id/i.test(sql)) return { rows: [{ id: 9 }], rowCount: 1 };
        if (/^\s*SELECT/i.test(sql)) return { rows: [{ saldo_poin: 120 }], rowCount: 1 };
        return { rows: [], rowCount: 1 };
      }),
      release: jest.fn(),
    };
  }

  test('menyediakan beginTransaction/commit/rollback/release + execute terjemahan', async () => {
    const client = buatClientPalsu();
    poolPg.connect = jest.fn(async () => client);
    const conn = await pool.getConnection();
    for (const m of ['beginTransaction', 'commit', 'rollback', 'release', 'execute']) {
      expect(typeof conn[m]).toBe('function');
    }
    await conn.beginTransaction();
    expect(client.query).toHaveBeenCalledWith('BEGIN');

    const [saldo] = await conn.execute(
      'SELECT saldo_poin FROM users WHERE id = ? FOR UPDATE',
      [4]
    );
    expect(saldo).toEqual([{ saldo_poin: 120 }]);
    expect(client.query).toHaveBeenCalledWith(
      'SELECT saldo_poin FROM users WHERE id = $1 FOR UPDATE',
      [4]
    );

    const [hasil] = await conn.execute(
      'INSERT INTO pesanan (pembeli_id, total_bayar) VALUES (?, ?)',
      [4, 50000]
    );
    expect(hasil).toEqual({ affectedRows: 1, insertId: 9 });
    expect(client.query.mock.calls[2][0]).toMatch(/RETURNING id$/);

    await conn.commit();
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    conn.release();
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  test('rollback memanggil ROLLBACK dan release tetap jalan', async () => {
    const client = buatClientPalsu();
    poolPg.connect = jest.fn(async () => client);
    const conn = await pool.getConnection();
    await conn.beginTransaction();
    await conn.rollback();
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    conn.release();
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  test('release idempotent: release dua kali hanya melepas client sekali', async () => {
    const client = buatClientPalsu();
    poolPg.connect = jest.fn(async () => client);
    const conn = await pool.getConnection();
    conn.release();
    conn.release();
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  test('parameter undefined/boolean di dalam transaksi ikut dinormalisasi', async () => {
    const client = buatClientPalsu();
    poolPg.connect = jest.fn(async () => client);
    const conn = await pool.getConnection();
    await conn.execute('UPDATE produk SET aktif = ?, nama = ? WHERE id = ?', [false, undefined, 2]);
    expect(client.query).toHaveBeenCalledWith(
      'UPDATE produk SET aktif = $1, nama = $2 WHERE id = $3',
      [0, null, 2]
    );
    conn.release();
  });
});
