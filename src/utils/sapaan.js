// Helper sapaan sesuai jam (Revisi 2, Pengguna 13).
// Dipakai dasbor pengguna (dan dasbor admin) supaya sapaan mengikuti waktu:
//   05:00–11:00 "Selamat pagi, {nama}"
//   11:00–15:00 "Selamat siang, {nama}"
//   15:00–18:00 "Selamat sore, {nama}"
//   selain itu  "Selamat malam, {nama}"
// Batas bawah inklusif, batas atas eksklusif (mis. tepat 11:00 = siang).
function sapaan(nama, tanggal = new Date()) {
  const jam = tanggal.getHours() + tanggal.getMinutes() / 60;
  const namaBersih = (nama || '').trim() || 'Warga BumiKarya';
  if (jam >= 5 && jam < 11) return `Selamat pagi, ${namaBersih}`;
  if (jam >= 11 && jam < 15) return `Selamat siang, ${namaBersih}`;
  if (jam >= 15 && jam < 18) return `Selamat sore, ${namaBersih}`;
  return `Selamat malam, ${namaBersih}`;
}

module.exports = { sapaan };
