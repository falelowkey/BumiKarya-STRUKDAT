// Koneksi database Neon/Postgres dengan adapter kompatibel mysql2/promise.
// Route/service lama tetap memakai pool.execute(sql, params) dengan placeholder '?'.
require('dotenv').config();
const { Pool } = require('pg');

const poolPg = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('neon.tech')
    ? { rejectUnauthorized: false }
    : undefined,
  max: 10,
});

const conflictTargets = {
  pengaturan_poin: 'kunci',
  pengaturan_sistem: 'kunci',
  harga_bekas: 'pengepul_id, kategori_id',
  rekening_penjual: 'user_id',
  keranjang_item: 'user_id, produk_id',
};
const tablesWithId = new Set([
  'users','wilayah','kategori','pengepul','harga_bekas','lokasi_node','lokasi_edge','setoran','setoran_item','produk','produk_review','rekening_penjual','keranjang_item','pembayaran','pesanan','pencairan','ledger_platform','pesanan_item','poin_ledger','aktivitas_log','toko','notifikasi','pesan_room','pesan','voucher','penukaran_voucher','klaim_harian'
]);

function normalizeParams(params = []) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

function translate(sql, params = []) {
  let s = String(sql).trim();
  const show = s.match(/^SHOW COLUMNS FROM ([A-Za-z0-9_]+) LIKE '([^']+)'/i);
  if (show) {
    return {
      sql: 'SELECT column_name AS "Field" FROM information_schema.columns WHERE table_schema = \'public\' AND table_name = $1 AND column_name = $2',
      params: [show[1], show[2]],
      kind: 'select',
    };
  }
  s = s.replace(/`/g, '');
  s = s.replace(/JSON_UNQUOTE\(JSON_EXTRACT\(([^,]+),\s*'\$\.([^']+)'\)\)/gi, "($1 ->> '$2')");
  s = s.replace(/AS UNSIGNED/gi, 'AS BIGINT');
  s = s.replace(/\bLIKE\b/g, 'ILIKE');

  const insertTableMatch = s.match(/^INSERT\s+(?:IGNORE\s+)?INTO\s+([A-Za-z0-9_]+)/i);
  const insertTable = insertTableMatch ? insertTableMatch[1] : null;
  if (/^INSERT\s+IGNORE\b/i.test(s)) {
    s = s.replace(/^INSERT\s+IGNORE\b/i, 'INSERT');
    if (!/ON CONFLICT/i.test(s)) s += ' ON CONFLICT DO NOTHING';
  }
  if (/ON DUPLICATE KEY UPDATE/i.test(s)) {
    const target = conflictTargets[insertTable];
    if (!target) throw new Error(`Target ON CONFLICT belum dipetakan untuk tabel ${insertTable}`);
    s = s.replace(/ON DUPLICATE KEY UPDATE/i, `ON CONFLICT (${target}) DO UPDATE SET`);
    s = s.replace(/VALUES\(([A-Za-z0-9_]+)\)/gi, 'EXCLUDED.$1');
  }

  let idx = 0;
  s = s.replace(/\?/g, () => `$${++idx}`);
  const kind = (s.match(/^([A-Za-z]+)/) || [])[1]?.toLowerCase() || 'select';
  if (kind === 'insert' && insertTable && tablesWithId.has(insertTable) && !/RETURNING/i.test(s)) {
    s += ' RETURNING id';
  }
  return { sql: s, params: normalizeParams(params), kind };
}

async function runExecute(client, sql, params = []) {
  const t = translate(sql, params);
  const res = await client.query(t.sql, t.params);
  if (t.kind === 'select' || t.kind === 'with') return [res.rows];
  const result = {
    affectedRows: res.rowCount || 0,
    insertId: res.rows && res.rows[0] ? Number(res.rows[0].id) : undefined,
  };
  return [result];
}

const pool = {
  async execute(sql, params = []) {
    return runExecute(poolPg, sql, params);
  },
  async getConnection() {
    const client = await poolPg.connect();
    return {
      async execute(sql, params = []) { return runExecute(client, sql, params); },
      async beginTransaction() { await client.query('BEGIN'); },
      async commit() { await client.query('COMMIT'); },
      async rollback() { await client.query('ROLLBACK'); },
      release() { client.release(); },
    };
  },
};

async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}
async function querySatu(sql, params = []) {
  const rows = await query(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

module.exports = { pool, poolPg, query, querySatu, translate };
