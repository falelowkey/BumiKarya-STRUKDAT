// Session store Postgres untuk express-session (versi Neon).
// Sesi login disimpan di tabel bumikarya_sessions supaya tetap hidup
// antar invocasi serverless Vercel (MemoryStore bawaan akan hilang
// tiap cold start dan tidak cocok untuk produksi).
// SQL di sini sudah gaya Postgres asli ($1, $2, ...), jadi memakai
// poolPg langsung, bukan adapter pool di db.js.
const { Store } = require('express-session');
const { poolPg } = require('./db');

class PgSessionStore extends Store {
  constructor(pool = poolPg) {
    super();
    this.pool = pool;
    // Buat tabel sesi bila belum ada. Dijalankan tanpa await supaya
    // boot server tidak tertahan; kegagalan hanya dicatat, karena
    // tabel bisa dibuat manual/dari migrasi dan sesi tetap dicoba
    // saat request pertama masuk.
    this.pool
      .query(
        `CREATE TABLE IF NOT EXISTS bumikarya_sessions (
          sid TEXT PRIMARY KEY,
          sess JSONB NOT NULL,
          expire TIMESTAMPTZ NOT NULL
        )`
      )
      .catch((err) => {
        console.warn(
          'Peringatan: tabel bumikarya_sessions belum bisa dibuat:',
          err.message
        );
      });
  }

  // Batas kedaluwarsa sesi: dari cookie.expires, atau 1 hari dari sekarang.
  _expire(sess) {
    if (sess && sess.cookie && sess.cookie.expires) {
      return new Date(sess.cookie.expires);
    }
    return new Date(Date.now() + 24 * 60 * 60 * 1000);
  }

  // Panggil callback gaya Node (err, hasil); bila tanpa callback,
  // kembalikan promise-nya supaya tetap bisa dipakai dengan await.
  _selesai(promise, cb) {
    if (typeof cb !== 'function') return promise;
    promise.then((hasil) => cb(null, hasil)).catch((err) => cb(err));
    return undefined;
  }

  // Ambil sesi berdasarkan sid (hanya yang belum kedaluwarsa).
  get(sid, cb) {
    const janji = this.pool
      .query(
        'SELECT sess FROM bumikarya_sessions WHERE sid = $1 AND expire > NOW()',
        [sid]
      )
      .then((hasil) => (hasil.rows.length > 0 ? hasil.rows[0].sess : null));
    return this._selesai(janji, cb);
  }

  // Simpan/buat sesi (upsert berdasarkan sid).
  set(sid, sess, cb) {
    const janji = this.pool.query(
      `INSERT INTO bumikarya_sessions (sid, sess, expire) VALUES ($1, $2, $3)
       ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire`,
      [sid, JSON.stringify(sess), this._expire(sess)]
    );
    return this._selesai(janji, cb);
  }

  // Hapus sesi (logout).
  destroy(sid, cb) {
    const janji = this.pool.query(
      'DELETE FROM bumikarya_sessions WHERE sid = $1',
      [sid]
    );
    return this._selesai(janji, cb);
  }

  // Perbarui batas kedaluwarsa tanpa menulis ulang isi sesi.
  touch(sid, sess, cb) {
    const janji = this.pool.query(
      'UPDATE bumikarya_sessions SET expire = $2 WHERE sid = $1',
      [sid, this._expire(sess)]
    );
    return this._selesai(janji, cb);
  }
}

module.exports = PgSessionStore;
