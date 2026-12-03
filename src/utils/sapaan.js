// Helper sapaan sesuai jam (Revisi 2, Pengguna 13; diperbaiki Revisi 4,
// Pengguna 3: jam SELALU dihitung dalam WIB).
// Jam diambil dari zona Asia/Jakarta (UTC+07:00) secara eksplisit lewat
// Intl, apa pun timezone server — server di luar negeri (mis. Render)
// tetap menyapa sesuai WIB. Dipakai dasbor pengguna (dan dasbor admin):
//   05:00–11:00 WIB "Selamat pagi, {nama}"
//   11:00–15:00 WIB "Selamat siang, {nama}"
//   15:00–18:00 WIB "Selamat sore, {nama}"
//   selain itu       "Selamat malam, {nama}"
// Batas bawah inklusif, batas atas eksklusif (mis. tepat 11:00 = siang).
function jamWIB(tanggal = new Date()) {
  const bagian = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(tanggal);
  const jam = Number(bagian.find((b) => b.type === 'hour').value);
  const menit = Number(bagian.find((b) => b.type === 'minute').value);
  return jam + menit / 60;
}

function sapaan(nama, tanggal = new Date()) {
  const jam = jamWIB(tanggal);
  const namaBersih = (nama || '').trim() || 'Warga BumiKarya';
  if (jam >= 5 && jam < 11) return `Selamat pagi, ${namaBersih}`;
  if (jam >= 11 && jam < 15) return `Selamat siang, ${namaBersih}`;
  if (jam >= 15 && jam < 18) return `Selamat sore, ${namaBersih}`;
  return `Selamat malam, ${namaBersih}`;
}

module.exports = { sapaan, jamWIB };
