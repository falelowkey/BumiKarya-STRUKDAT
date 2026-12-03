// Service komisi admin dan dana penjual (fungsi murni, tanpa database).
// Semua angka uang memakai integer rupiah; semua hitung di server.
//
// Aturan (SPESIFIKASI_ADMIN §3):
// - Komisi admin = Rp1.000 x jumlah item (unit) terjual, bukan per pesanan.
//   Contoh: 1 pesanan berisi 3 tas + 2 dompet = 5 item -> komisi Rp5.000.
// - Dana penjual = subtotal produk milik penjual itu - komisi.
// - Potongan poin ditanggung platform (bawaan): penjual tetap menerima
//   subtotal - komisi. Bila pengaturan potongan_poin_ditanggung = 'penjual',
//   potongan ikut mengurangi dana penjual.
// - Harga minimal produk = komisi_per_item + harga_minimum_tambahan,
//   supaya komisi tidak membuat dana penjual negatif.
//
// KEPUTUSAN EDGE CASE (dana_penjual negatif): fungsi hitungDanaPenjual di
// bawah mengembalikan angka apa adanya (bisa negatif) supaya pemanggil bisa
// memeriksa dan menolak. Checkout WAJIB menolak bila dana_penjual < 0.
// Dengan aturan harga minimum yang ditegakkan (harga >= komisi + 1000 dan
// potongan poin maksimal 50% subtotal), dana penjual tidak bisa negatif:
// worst case = 0,5 x subtotal - komisi >= 0 untuk harga minimum. Dana negatif
// hanya mungkin bila harga minimum tidak ditegakkan (produk lama) atau
// komisi_per_item dinaikkan setelah produk dibuat — karena itu checkout tetap
// harus memeriksa dan menolak, bukan membiarkan dana negatif tersimpan.

// Hitung komisi admin: jumlah item (unit) x komisi per item.
function hitungKomisi(jumlahItem, komisiPerItem) {
  const item = Math.max(0, Math.floor(Number(jumlahItem) || 0));
  const komisi = Math.max(0, Math.floor(Number(komisiPerItem) || 0));
  return item * komisi;
}

// Hitung dana yang diterima penjual untuk satu pesanan.
// `potonganPenjual` = potongan poin yang dialokasikan ke pesanan ini (rupiah).
// `ditanggung` = 'platform' (bawaan) atau 'penjual'.
// Bila hasilnya negatif, pemanggil (checkout) WAJIB menolak pesanan itu.
function hitungDanaPenjual(subtotal, jumlahItem, komisiPerItem, potonganPenjual = 0, ditanggung = 'platform') {
  const sub = Math.max(0, Math.floor(Number(subtotal) || 0));
  const komisi = hitungKomisi(jumlahItem, komisiPerItem);
  const potongan = ditanggung === 'penjual' ? Math.max(0, Math.floor(Number(potonganPenjual) || 0)) : 0;
  return sub - komisi - potongan;
}

// Harga satuan minimal yang boleh dipasang penjual.
function hargaMinimum(komisiPerItem, tambahan) {
  return Math.max(0, Math.floor(Number(komisiPerItem) || 0))
    + Math.max(0, Math.floor(Number(tambahan) || 0));
}

// True bila harga satuan memenuhi harga minimum.
function hargaMemenuhiMinimum(harga, komisiPerItem, tambahan) {
  return Math.floor(Number(harga) || 0) >= hargaMinimum(komisiPerItem, tambahan);
}

module.exports = { hitungKomisi, hitungDanaPenjual, hargaMinimum, hargaMemenuhiMinimum };
