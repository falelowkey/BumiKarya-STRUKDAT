// ============================================================================
// Fungsi rekursif — dipakai untuk menelusuri pohon kategori / wilayah.
// Semua fungsi menerima struktur pohon generik: objek { nama/id, children: [] }
// (bentuk yang sama dengan TreeNode), sehingga bisa dipakai untuk kategori,
// wilayah, maupun pohon lain di aplikasi.
// ============================================================================

// Mengamankan karakter khusus HTML agar nama kategori tidak merusak markup
// dan mencegah XSS saat nama kategori ditampilkan di menu.
function escapeHtml(teks) {
  return String(teks)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// (a) Menghitung jumlah produk di sebuah kategori BESERTA semua turunannya.
//     petaJumlah: objek { [idKategori]: jumlahProdukLangsung }.
//     Mengembalikan total produk di subtree yang berakar di `node`.
//     Base case: node null -> 0; node tanpa anak -> jumlahnya sendiri.
function hitungProdukPerKategori(node, petaJumlah) {
  if (node === null || node === undefined) return 0; // base case
  let total = petaJumlah[node.id] || 0;
  const anak = node.children || [];
  for (const anakNode of anak) {
    total += hitungProdukPerKategori(anakNode, petaJumlah); // langkah rekursif
  }
  return total;
}

// (b) Membuat breadcrumb kategori/wilayah: array nama dari akar ke `node`.
//     petaParent: objek { [idNode]: nodeInduk } (akar tidak punya induk).
//     Mengembalikan mis. ['Plastik', 'Botol', 'Botol PET'].
//     Base case: node null -> []; node tanpa induk (akar) -> [nama node].
function buatBreadcrumb(node, petaParent) {
  if (node === null || node === undefined) return []; // base case
  const induk = petaParent ? petaParent[node.id] : undefined;
  if (induk === null || induk === undefined) return [node.nama]; // base case: akar
  return [...buatBreadcrumb(induk, petaParent), node.nama]; // langkah rekursif
}

// (c) Merender menu kategori bertingkat sebagai string HTML <ul>/<li>.
//     Dipakai untuk menu kategori di katalog kerajinan.
//     Nama kategori di-escape agar aman dari XSS.
//     Base case: node null -> string kosong; node tanpa anak -> <li> tanpa <ul>.
function renderMenuKategori(node, kedalaman = 0) {
  if (node === null || node === undefined) return ''; // base case
  const indent = '  '.repeat(kedalaman);
  const anak = node.children || [];
  let html = `${indent}<li>${escapeHtml(node.nama)}`;
  if (anak.length > 0) {
    html += `\n${indent}  <ul>\n`;
    for (const anakNode of anak) {
      html += renderMenuKategori(anakNode, kedalaman + 2); // langkah rekursif
    }
    html += `${indent}  </ul>\n${indent}`;
  }
  html += '</li>\n';
  return html;
}

// (d) Menghitung total berat barang bekas (kg) per kategori induk.
//     petaBerat: objek { [idKategori]: beratKgLangsung }.
//     Mengembalikan total kg di subtree yang berakar di `node`.
//     Base case: node null -> 0; node tanpa anak -> beratnya sendiri.
function totalBeratPerKategoriInduk(node, petaBerat) {
  if (node === null || node === undefined) return 0; // base case
  let total = petaBerat[node.id] || 0;
  const anak = node.children || [];
  for (const anakNode of anak) {
    total += totalBeratPerKategoriInduk(anakNode, petaBerat); // langkah rekursif
  }
  return total;
}

module.exports = {
  escapeHtml,
  hitungProdukPerKategori,
  buatBreadcrumb,
  renderMenuKategori,
  totalBeratPerKategoriInduk,
};
