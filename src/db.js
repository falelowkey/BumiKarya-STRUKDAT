// Koneksi database Postgres (Neon) untuk BumiKarya.
// Interface SAMA dengan src/db.js versi MySQL (pool.execute, pool.getConnection,
// query, querySatu), supaya semua route/service bisa dipakai tanpa diubah.
// SQL gaya MySQL diterjemahkan ke Postgres SEBELUM dieksekusi (lihat
// terjemahkanSql): placeholder `?` -> $1, $2, ...; backtick dihapus;
// LIKE -> ILIKE; ON DUPLICATE KEY UPDATE -> ON CONFLICT ... DO UPDATE SET;
// INSERT IGNORE -> ON CONFLICT DO NOTHING; JSON_UNQUOTE(JSON_EXTRACT(...))
// -> (kolom ->> 'kunci'); AS UNSIGNED -> AS BIGINT; SHOW COLUMNS -> query
// information_schema.columns; INSERT mendapat RETURNING id supaya
// hasil.insertId tetap terisi.
require('dotenv').config();
const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL || '';

// Pool Postgres: di Neon wajib SSL; di host lain ikut bawaan pg.
const poolPg = new Pool({
  connectionString: connectionString || undefined,
  ssl: connectionString.includes('neon.tech') ? { rejectUnauthorized: false } : undefined,
  max: 10,
});

// Peta target ON CONFLICT: tabel -> kolom kunci uniknya.
// Diambil dari UNIQUE/PRIMARY KEY di database/schema.sql, HANYA untuk tabel
// yang benar-benar memakai ON DUPLICATE KEY UPDATE di src/ (hasil grep):
//   keranjang_item      -> UNIQUE (user_id, produk_id)
//   pengaturan_sistem   -> PRIMARY KEY (kunci)
//   pengaturan_poin     -> PRIMARY KEY (kunci)
//   harga_bekas         -> UNIQUE (pengepul_id, kategori_id)
//   rekening_penjual    -> UNIQUE (user_id)
const TARGET_KONFLIK = {
  keranjang_item: ['user_id', 'produk_id'],
  pengaturan_sistem: ['kunci'],
  pengaturan_poin: ['kunci'],
  harga_bekas: ['pengepul_id', 'kategori_id'],
  rekening_penjual: ['user_id'],
};

// Tabel tanpa kolom id (PK-nya `kunci`); INSERT ke tabel lain selalu
// mendapat RETURNING id. Semua tabel lain yang di-INSERT di src/ punya
// kolom id (INT AUTO_INCREMENT PRIMARY KEY di schema/migrasi).
const TABEL_TANPA_ID = new Set(['pengaturan_sistem', 'pengaturan_poin']);

// ---------------------------------------------------------------------------
// Terjemahan SQL MySQL -> Postgres
// ---------------------------------------------------------------------------

// Terjemahkan ON DUPLICATE KEY UPDATE menjadi ON CONFLICT (target)
// DO UPDATE SET ... . VALUES(kolom) di bagian penetapan -> EXCLUDED.kolom.
// Bila tabel tidak ada di TARGET_KONFLIK, lempar Error yang jelas supaya
// tidak diam-diam jadi perilaku salah.
function terjemahkanOnDuplicate(sql) {
  const pola = /INSERT\s+INTO\s+`?(\w+)`?\s*(\([^)]*\))?\s*VALUES\s*([\s\S]*?)\s+ON\s+DUPLICATE\s+KEY\s+UPDATE\s+([\s\S]*)$/i;
  const cocok = sql.match(pola);
  if (!cocok) return sql;
  const [, tabel, daftarKolom, bagianValues, penetapan] = cocok;
  const target = TARGET_KONFLIK[tabel];
  if (!target) {
    throw new Error(
      `Adapter Postgres: tidak ada peta target ON CONFLICT untuk tabel "${tabel}". ` +
        'Tambahkan entri ke TARGET_KONFLIK di src/db.js dengan kolom kunci unik tabel itu.'
    );
  }
  const penetapanBaru = penetapan.replace(
    /VALUES\s*\(\s*`?(\w+)`?\s*\)/gi,
    'EXCLUDED.$1'
  );
  return (
    `INSERT INTO ${tabel} ${daftarKolom || ''} VALUES ${bagianValues} ` +
    `ON CONFLICT (${target.join(', ')}) DO UPDATE SET ${penetapanBaru}`
  );
}

// INSERT IGNORE -> INSERT ... ON CONFLICT DO NOTHING (abaikan duplikat).
function terjemahkanInsertIgnore(sql) {
  if (!/^\s*INSERT\s+IGNORE\b/i.test(sql)) return sql;
  const tanpaIgnore = sql.replace(/INSERT\s+IGNORE\s+INTO/i, 'INSERT INTO');
  return tanpaIgnore.replace(/;?\s*$/, ' ON CONFLICT DO NOTHING');
}

// JSON_UNQUOTE(JSON_EXTRACT(kolom, '$.kunci')) -> (kolom ->> 'kunci').
// Jalur bersarang ('$.a.b') menjadi (kolom -> 'a' ->> 'b').
function terjemahkanJsonExtract(sql) {
  return sql.replace(
    /JSON_UNQUOTE\s*\(\s*JSON_EXTRACT\s*\(\s*([A-Za-z_][\w.]*)\s*,\s*'(\$[^']*)'\s*\)\s*\)/gi,
    (cocok, kolom, jalur) => {
      const kunci = jalur.slice(1).split('.').filter(Boolean);
      if (kunci.length === 0) return cocok;
      const terakhir = kunci.pop();
      const awal = kunci.map((k) => ` -> '${k.replace(/'/g, "''")}'`).join('');
      return `(${kolom}${awal} ->> '${terakhir.replace(/'/g, "''")}')`;
    }
  );
}

// SHOW COLUMNS FROM tabel LIKE 'kolom' -> query information_schema.columns
// yang mengembalikan kolom "Field" seperti hasil SHOW COLUMNS MySQL.
// Pola tanpa wildcard % dibandingkan persis (=) — pemakaian di src/
// ('disetujui_at', 'pembayaran_id') adalah nama kolom persis, dan '_'
// di dalamnya harus dibaca harfiah, bukan sebagai wildcard LIKE.
// Bila ada %, dipakai LIKE (perilaku sama seperti MySQL).
function terjemahkanShowColumns(sql) {
  const pola = /^\s*SHOW\s+COLUMNS\s+FROM\s+`?(\w+)`?\s+LIKE\s+'([^']*)'\s*;?\s*$/i;
  const cocok = sql.match(pola);
  if (!cocok) return sql;
  const [, tabel, polaKolom] = cocok;
  const namaTabel = tabel.replace(/'/g, "''");
  const syaratKolom = /%/.test(polaKolom)
    ? `column_name LIKE '${polaKolom.replace(/'/g, "''")}'`
    : `column_name = '${polaKolom.replace(/'/g, "''")}'`;
  return (
    'SELECT column_name AS "Field" FROM information_schema.columns ' +
    `WHERE table_schema = current_schema() AND table_name = '${namaTabel}' AND ${syaratKolom}`
  );
}

// Pemindai sekali jalan untuk placeholder, backtick, dan LIKE.
// '?' di dalam literal string (quote tunggal/ganda), komentar baris (--),
// dan komentar blok (/* */) TIDAK diganti; '?' di luar string menjadi
// $1, $2, ... berurutan. Semua backtick dihapus. Kata LIKE sebagai operator
// (bukan di dalam string, bukan bagian dari kata lain) menjadi ILIKE.
function terjemahkanPlaceholderBacktickLike(sql) {
  let hasil = '';
  let nomor = 0;
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    // Literal string '...' ('' dan \' adalah escape di dalamnya).
    if (ch === "'") {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === '\\') { j += 2; continue; }
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") { j += 2; continue; }
          break;
        }
        j += 1;
      }
      hasil += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    // Literal string "..." ("" adalah escape di dalamnya).
    if (ch === '"') {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === '"') {
          if (sql[j + 1] === '"') { j += 2; continue; }
          break;
        }
        j += 1;
      }
      hasil += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    // Komentar baris -- ... (sampai akhir baris).
    if (ch === '-' && sql[i + 1] === '-') {
      let j = i;
      while (j < n && sql[j] !== '\n') j += 1;
      hasil += sql.slice(i, j);
      i = j;
      continue;
    }
    // Komentar blok /* ... */.
    if (ch === '/' && sql[i + 1] === '*') {
      const akhir = sql.indexOf('*/', i + 2);
      const j = akhir === -1 ? n : akhir + 2;
      hasil += sql.slice(i, j);
      i = j;
      continue;
    }
    // Backtick MySQL dihapus.
    if (ch === '`') { i += 1; continue; }
    // Placeholder ? -> $n.
    if (ch === '?') {
      nomor += 1;
      hasil += `$${nomor}`;
      i += 1;
      continue;
    }
    // Kata (huruf/angka/_/$): LIKE sebagai kata utuh -> ILIKE.
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$]/.test(sql[j])) j += 1;
      const kata = sql.slice(i, j);
      hasil += /^LIKE$/i.test(kata) ? 'ILIKE' : kata;
      i = j;
      continue;
    }
    hasil += ch;
    i += 1;
  }
  return hasil;
}

// Tambahkan RETURNING id pada INSERT ke tabel yang punya kolom id,
// supaya hasil.insertId terisi (dipakai services/riwayat, payment,
// notifikasi, pesan, voucher dan route warga). Tidak ditambahkan bila
// sudah ada RETURNING, atau tabelnya tanpa kolom id.
function tambahkanReturningId(sql) {
  const cocok = sql.match(/^\s*INSERT\s+INTO\s+(\w+)/i);
  if (!cocok) return sql;
  if (TABEL_TANPA_ID.has(cocok[1])) return sql;
  if (/\bRETURNING\b/i.test(sql)) return sql;
  return sql.replace(/;?\s*$/, ' RETURNING id');
}

// Rangkaian terjemahan lengkap, sesuai urutan yang aman:
// bentuk struktural dulu (masih sintaks MySQL), lalu pemindai placeholder.
function terjemahkanSql(sql) {
  let hasil = terjemahkanShowColumns(sql);
  hasil = terjemahkanOnDuplicate(hasil);
  hasil = terjemahkanInsertIgnore(hasil);
  hasil = terjemahkanJsonExtract(hasil);
  hasil = hasil.replace(/\bAS\s+UNSIGNED\b/gi, 'AS BIGINT');
  hasil = terjemahkanPlaceholderBacktickLike(hasil);
  hasil = tambahkanReturningId(hasil);
  return hasil;
}

// Normalisasi parameter: undefined -> NULL (pg menolak undefined),
// boolean true/false -> 1/0 (skema Postgres memakai SMALLINT 0/1
// untuk kolom flag, bukan BOOLEAN).
function normalisasiParam(params) {
  const daftar = Array.isArray(params) ? params : [params];
  return daftar.map((p) => {
    if (p === undefined) return null;
    if (p === true) return 1;
    if (p === false) return 0;
    return p;
  });
}

// Ubah hasil pg menjadi bentuk gaya mysql2.
// SELECT/WITH -> [baris]; INSERT/UPDATE/DELETE -> [{ affectedRows, insertId }].
function jalankanHasil(hasilPg, sqlPg) {
  if (/^\s*(SELECT|WITH)\b/i.test(sqlPg)) return [hasilPg.rows];
  const baris = hasilPg.rows && hasilPg.rows[0];
  return [{
    affectedRows: hasilPg.rowCount,
    insertId: baris && baris.id !== undefined ? baris.id : null,
  }];
}

// ---------------------------------------------------------------------------
// Interface publik (sama seperti versi MySQL)
// ---------------------------------------------------------------------------

// Jalankan prepared statement; kembalikan [rows] untuk SELECT,
// [{ affectedRows, insertId }] untuk INSERT/UPDATE/DELETE.
async function jalankan(sql, params = []) {
  const sqlPg = terjemahkanSql(sql);
  const hasil = await poolPg.query(sqlPg, normalisasiParam(params));
  return jalankanHasil(hasil, sqlPg);
}

// Pool tiruan gaya mysql2: hanya execute + getConnection yang dipakai
// pemanggil (routes, services, middleware, config/multer).
const pool = {
  execute: jalankan,
  async getConnection() {
    const client = await poolPg.connect();
    let dilepas = false;
    return {
      // execute di dalam transaksi: terjemahan SQL sama seperti pool.
      async execute(sql, params = []) {
        const sqlPg = terjemahkanSql(sql);
        const hasil = await client.query(sqlPg, normalisasiParam(params));
        return jalankanHasil(hasil, sqlPg);
      },
      async beginTransaction() { await client.query('BEGIN'); },
      async commit() { await client.query('COMMIT'); },
      async rollback() { await client.query('ROLLBACK'); },
      // Kembalikan client ke pool (idempotent, seperti mysql2 release).
      release() {
        if (!dilepas) {
          dilepas = true;
          client.release();
        }
      },
    };
  },
  // Tutup pool (dipakai saat shutdown; tidak dipakai route).
  end: () => poolPg.end(),
};

// Helper query singkat: jalankan prepared statement dan kembalikan barisnya.
async function query(sql, params = []) {
  const [hasil] = await jalankan(sql, params);
  return hasil;
}

// Helper untuk mengambil satu baris saja (atau null bila tidak ada).
async function querySatu(sql, params = []) {
  const baris = await query(sql, params);
  return baris.length > 0 ? baris[0] : null;
}

module.exports = { pool, query, querySatu, poolPg, terjemahkanSql, normalisasiParam };
// terjemahkanSql + normalisasiParam diekspor hanya untuk unit test adapter
// (tests/revisi_neon_adapter.test.js); route/service tetap memakai pool/query.
