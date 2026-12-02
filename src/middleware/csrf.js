// Proteksi CSRF kustom (tanpa pustaka tambahan).
// Setiap sesi mendapat satu token acak; semua form wajib mengirim token itu
// lewat kolom tersembunyi `_csrf`, dan setiap POST/PUT/DELETE diperiksa
// tokennya sebelum diproses.
const crypto = require('crypto');

// Buat token acak baru untuk satu sesi.
function buatToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Bandingkan dua token dengan aman terhadap serangan timing (bila memungkinkan).
function tokenCocok(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Ambil token yang dikirim pengguna: dari body, query, atau header.
function ambilTokenDariRequest(req) {
  if (req.body && typeof req.body._csrf === 'string') return req.body._csrf;
  if (req.query && typeof req.query._csrf === 'string') return req.query._csrf;
  return req.get('x-csrf-token') || req.get('csrf-token') || null;
}

// Cek token request terhadap token sesi (dipakai juga setelah upload multer,
// karena form multipart tidak bisa diperiksa sebelum body diurai).
function cekTokenCsrf(req) {
  if (!req.session) return false;
  return tokenCocok(ambilTokenDariRequest(req), req.session.csrfToken);
}

// Middleware utama: siapkan token untuk GET, periksa token untuk POST/PUT/DELETE.
// Form multipart (upload foto) dilewati di sini karena isinya baru tersedia
// setelah multer; route upload memeriksa token sendiri lewat cekTokenCsrf.
function csrf(req, res, next) {
  if (!req.session) return next();
  if (!req.session.csrfToken) req.session.csrfToken = buatToken();
  // Token selalu tersedia untuk view lewat `csrfToken`.
  res.locals.csrfToken = req.session.csrfToken;

  const metode = req.method.toUpperCase();
  if (metode === 'GET' || metode === 'HEAD' || metode === 'OPTIONS') return next();
  if (req.is('multipart/form-data')) return next();

  if (!cekTokenCsrf(req)) {
    return res.status(403).render('error', {
      judul: 'Akses Ditolak',
      status: 403,
      kode: 403,
      pesan: 'Formulir sudah kedaluwarsa atau tidak valid. Silakan muat ulang halaman lalu coba lagi.',
    });
  }
  return next();
}

module.exports = { csrf, buatToken, cekTokenCsrf, tokenCocok };
