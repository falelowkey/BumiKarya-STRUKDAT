// Balasan otomatis "Bot BumiKarya" untuk room Hubungi Admin
// (Revisi 4, Pengguna 9).
//
// Cara kerja: saat pengguna mengirim pesan ke admin, route chat memanggil
// balasanBot() dan menyimpan jawabannya sebagai pesan dari akun bot.
// Bot berbasis aturan kata kunci saja (tanpa istilah teknis), dan hanya
// membalas SATU kali per pesan pengguna — bot tidak pernah membalas
// pesannya sendiri atau pesan admin, jadi tidak bisa terjadi loop.
//
// Akun bot: users dengan email 'bot@bumikarya.id' (dibuat migrasi 004 /
// seed). Label yang tampil di chat: "Bot BumiKarya · Bot".
const EMAIL_BOT = 'bot@bumikarya.id';
const NAMA_BOT = 'Bot BumiKarya';

// Cari id akun bot. null bila akun bot belum dibuat (migrasi belum jalan).
async function cariBotId(sumber) {
  const [baris] = await sumber.execute(
    'SELECT id FROM users WHERE email = ? LIMIT 1',
    [EMAIL_BOT]
  );
  return baris.length > 0 ? Number(baris[0].id) : null;
}

// Label peran pengirim untuk tampilan chat (Revisi 4, Admin 8):
// pengguna = "Pengguna", admin = "Admin", pengepul = "Pengepul",
// akun bot = "Bot".
function labelPeran(pengirim) {
  if (!pengirim) return 'Pengguna';
  // Terima dua bentuk: objek user (email, role) maupun baris daftarPesan
  // (email_pengirim, peran_pengirim).
  const email = pengirim.email || pengirim.email_pengirim || '';
  const peran = pengirim.peran_pengirim || pengirim.role || '';
  if (email === EMAIL_BOT || peran === 'bot') return 'Bot';
  if (peran === 'admin') return 'Admin';
  if (peran === 'pengepul') return 'Pengepul';
  return 'Pengguna';
}

function normalkan(teks) {
  return (teks || '').toLowerCase();
}

function mengandung(teks, kataKunci) {
  return kataKunci.some((k) => teks.includes(k));
}

// Jawab pesan pengguna berdasarkan kata kunci. Mengembalikan teks balasan,
// atau null bila tidak ada aturan yang cocok (pemanggil memakai fallback).
function balasanBot(teksAsli) {
  const teks = normalkan(teksAsli);
  if (!teks.trim()) return null;

  // 1. Terima kasih.
  if (mengandung(teks, ['terima kasih', 'makasih', 'thanks', 'thank you', 'trims'])) {
    return 'Sama-sama! Senang bisa membantu. Kalau ada lagi yang mau ditanyakan, silakan tulis di sini.';
  }

  // 2. Salam — HANYA bila pesannya memang sapaan pendek (mis. "Halo",
  // "Selamat pagi"). Pesan panjang yang diawali salam ("Halo, bagaimana
  // cara setor?") TIDAK dijawab sapaan, melainkan mengikuti aturan
  // topik di bawah, supaya pengguna langsung mendapat jawabannya.
  if (mengandung(teks, ['assalamualaikum', 'selamat pagi', 'selamat siang', 'selamat sore', 'selamat malam', 'halo', 'hai', 'hei', 'permisi', 'pagi', 'siang', 'sore', 'malam'])) {
    if (teks.trim().split(/\s+/).length <= 3) {
      return 'Halo! Saya Bot BumiKarya. Ada yang bisa saya bantu? Kamu bisa bertanya soal cara setor barang bekas, cara beli, cara jual, poin, atau pembayaran.';
    }
  }

  // 3. Jam buka / operasional.
  if (mengandung(teks, ['jam buka', 'jam operasional', 'buka jam', 'jam berapa', 'operasional', 'buka sampai', 'tutup jam'])) {
    return 'Jam buka tiap pengepul berbeda-beda dan tercantum di halaman Peta Pengepul, di kartu masing-masing pengepul. Admin biasanya membalas pesan pada jam kerja. Kalau mau langsung setor, buka Peta Pengepul, pilih pengepul, lalu tekan tombol Setor.';
  }

  // 4. Status pesanan.
  if (mengandung(teks, ['status pesanan', 'pesanan saya', 'pesananku', 'lacak', 'sampai mana', 'pesanan ku', 'status order', 'cek pesanan', 'pesanan belum'])) {
    return 'Status pesananmu bisa dilihat di menu Pesanan Saya di dasbor. Di sana tertulis apakah pesananmu menunggu bayar, menunggu verifikasi, diproses, dikirim, atau sudah selesai. Kalau ada yang belum jelas, admin akan membantu mengeceknya.';
  }

  // 5. Cara setor / jual barang bekas ke pengepul.
  if (mengandung(teks, ['setor', 'jual barang', 'jual bekas', 'jual sampah', 'pengepul', 'jemput', 'antar sendiri', 'dijemput'])) {
    return 'Cara setor barang bekas: buka Peta Pengepul, pilih pengepul terdekat, tekan tombol Setor ke sini, isi jenis barang dan beratnya, lalu pilih antar sendiri atau dijemput. Kamu mendapat 10 poin untuk setiap kilogram barang bekas yang disetor.';
  }

  // 6. Cara beli.
  if (mengandung(teks, ['cara beli', 'cara pesan', 'cara order', 'belanja', 'checkout', 'keranjang', 'mau beli', 'mau pesan', 'beli kerajinan', 'order'])) {
    return 'Cara beli: buka Katalog, pilih kerajinan yang kamu suka, tekan Tambah ke Keranjang, lalu checkout. Kamu bisa memakai poin sebagai potongan harga saat checkout.';
  }

  // 7. Cara jual / buka toko.
  if (mengandung(teks, ['buka toko', 'jual kerajinan', 'jadi penjual', 'jualan', 'toko saya', 'daftar jual', 'mau jual', 'cara jual'])) {
    return 'Cara jual: buka menu Toko Saya, tekan Buka Toko, isi data toko dan rekeningmu, lalu tunggu persetujuan admin. Setelah disetujui, kamu bisa menambah produk untuk dijual. Setiap produk baru juga perlu disetujui admin dulu sebelum tampil di katalog.';
  }

  // 8. Pembayaran / rekening.
  if (mengandung(teks, ['bayar', 'pembayaran', 'transfer', 'rekening', 'bukti bayar', 'bukti transfer', 'cara bayar', 'sudah bayar'])) {
    return 'Pembayaran dilakukan ke rekening admin yang tercantum di halaman pembayaran, lalu unggah foto bukti transfer di halaman yang sama. Admin akan memeriksa bukti itu; kalau cocok, dana ditahan dulu dan diteruskan ke penjual setelah pesanan selesai.';
  }

  // 9. Poin / kupon.
  if (mengandung(teks, ['poin', 'voucher', 'kupon', 'klaim', 'tukar poin', 'poin saya'])) {
    return 'Poin didapat dari setor barang bekas (10 poin untuk setiap kilogram) dan dari belanja (1 poin untuk setiap Rp10.000). 1 poin bernilai Rp100 potongan, maksimal separuh dari total belanja. Kamu juga bisa menukar 1.000 poin dengan kupon Rp1.000 dan mengambil poin harian di menu Poin Saya.';
  }

  // 10. Tidak ada kata kunci yang cocok: teruskan ke admin.
  return 'Terima kasih sudah menghubungi BumiKarya. Pesanmu sudah diteruskan ke admin dan akan dibalas secepatnya. Sementara itu, kamu bisa bertanya soal cara setor, cara beli, poin, atau pembayaran.';
}

module.exports = { EMAIL_BOT, NAMA_BOT, cariBotId, labelPeran, balasanBot };
