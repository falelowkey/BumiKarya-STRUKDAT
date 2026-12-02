const { Store } = require('express-session');

class PgSessionStore extends Store {
  constructor(poolPg) {
    super();
    this.poolPg = poolPg;
    this.ready = this.poolPg.query(`CREATE TABLE IF NOT EXISTS bumikarya_sessions (
      sid TEXT PRIMARY KEY,
      sess JSONB NOT NULL,
      expire TIMESTAMPTZ NOT NULL
    )`).catch((err) => {
      console.warn('Session table belum bisa dibuat:', err.message);
    });
  }

  async get(sid, callback) {
    try {
      await this.ready;
      const res = await this.poolPg.query('SELECT sess FROM bumikarya_sessions WHERE sid = $1 AND expire > NOW()', [sid]);
      callback(null, res.rows[0] ? res.rows[0].sess : null);
    } catch (err) { callback(err); }
  }

  async set(sid, sess, callback) {
    try {
      await this.ready;
      const maxAge = sess.cookie && sess.cookie.maxAge ? sess.cookie.maxAge : 24 * 60 * 60 * 1000;
      const expire = new Date(Date.now() + maxAge);
      await this.poolPg.query(
        `INSERT INTO bumikarya_sessions (sid, sess, expire) VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire`,
        [sid, JSON.stringify(sess), expire]
      );
      callback(null);
    } catch (err) { callback(err); }
  }

  async destroy(sid, callback) {
    try {
      await this.ready;
      await this.poolPg.query('DELETE FROM bumikarya_sessions WHERE sid = $1', [sid]);
      callback(null);
    } catch (err) { callback(err); }
  }

  async touch(sid, sess, callback) {
    try {
      await this.ready;
      const maxAge = sess.cookie && sess.cookie.maxAge ? sess.cookie.maxAge : 24 * 60 * 60 * 1000;
      await this.poolPg.query('UPDATE bumikarya_sessions SET expire = $2 WHERE sid = $1', [sid, new Date(Date.now() + maxAge)]);
      callback(null);
    } catch (err) { callback(err); }
  }
}

module.exports = { PgSessionStore };
