// Validasi dan sanitasi input sederhana.
// Dipakai di semua route sebelum data disimpan ke database atau ditampilkan.

// Ubah karakter HTML berbahaya menjadi entitas agar tidak bisa disisipkan
// skrip (pencegahan XSS) saat nilai ditampilkan kembali.
function escapeHtml(teks) {
  if (teks === null || teks === undefined) return '';
  return String(teks)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Rapikan teks: ubah ke string dan buang spasi di ujung.
function bersihkanTeks(teks) {
  if (teks === null || teks === undefined) return '';
  return String(teks).trim();
}

// Wajib diisi: tidak boleh kosong setelah dirapikan.
function wajibIsi(nilai) {
  return bersihkanTeks(nilai).length > 0;
}

// Email harus berbentuk umum: ada @ dan titik setelahnya.
function emailValid(email) {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// Angka harus berupa bilangan dan lebih besar dari nol.
function angkaPositif(nilai) {
  const n = Number(nilai);
  return Number.isFinite(n) && n > 0;
}

// Angka bulat nol atau lebih (misalnya stok dan jumlah).
function bilanganBulatNolAtauLebih(nilai) {
  const n = Number(nilai);
  return Number.isInteger(n) && n >= 0;
}

// Panjang teks tidak boleh melebihi batas (setelah dirapikan).
function panjangMaks(teks, maks) {
  return bersihkanTeks(teks).length <= maks;
}

// Kumpulkan galat validasi dari daftar pemeriksaan [kondisi, pesan].
// Mengembalikan array pesan galat (kosong bila semua lolos).
function kumpulkanGalat(pemeriksaan) {
  const galat = [];
  for (const [lolos, pesan] of pemeriksaan) {
    if (!lolos) galat.push(pesan);
  }
  return galat;
}

module.exports = {
  escapeHtml,
  bersihkanTeks,
  wajibIsi,
  emailValid,
  angkaPositif,
  bilanganBulatNolAtauLebih,
  panjangMaks,
  kumpulkanGalat,
};
