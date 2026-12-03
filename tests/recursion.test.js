// ============================================================================
// Unit test fungsi rekursif BumiKarya (src/utils/recursion.js).
// Termasuk kasus tepi: node null, pohon satu node, kategori tanpa produk,
// nama kategori yang mengandung karakter HTML.
// Jalankan: npx jest tests/recursion.test.js
// ============================================================================

const {
  hitungProdukPerKategori,
  buatBreadcrumb,
  renderMenuKategori,
  totalBeratPerKategoriInduk,
} = require('../src/utils/recursion');

// Pohon kategori contoh (id, nama, children):
// Plastik (1)
//   Botol (2)
//     Botol PET (3)
//   Kantong (4)
// Kertas (5)
//   Kardus (6)
function pohonKategori() {
  return {
    id: 1,
    nama: 'Plastik',
    children: [
      {
        id: 2,
        nama: 'Botol',
        children: [{ id: 3, nama: 'Botol PET', children: [] }],
      },
      { id: 4, nama: 'Kantong', children: [] },
    ],
  };
}

// ------------------------------- hitungProdukPerKategori -------------------
describe('hitungProdukPerKategori', () => {
  test('base case: node null -> 0', () => {
    expect(hitungProdukPerKategori(null, {})).toBe(0);
    expect(hitungProdukPerKategori(undefined, {})).toBe(0);
  });

  test('pohon satu node: hanya jumlahnya sendiri', () => {
    const daun = { id: 3, nama: 'Botol PET', children: [] };
    expect(hitungProdukPerKategori(daun, { 3: 7 })).toBe(7);
    expect(hitungProdukPerKategori(daun, {})).toBe(0); // tanpa produk
  });

  test('menjumlahkan produk kategori beserta semua turunannya', () => {
    const peta = { 1: 1, 2: 2, 3: 5, 4: 3 }; // total 11
    expect(hitungProdukPerKategori(pohonKategori(), peta)).toBe(11);
    // Subtree Botol: 2 + 5 = 7
    expect(hitungProdukPerKategori(pohonKategori().children[0], peta)).toBe(7);
    // Daun Kantong: 3
    expect(hitungProdukPerKategori(pohonKategori().children[1], peta)).toBe(3);
  });

  test('kategori tanpa entri di peta dianggap 0 produk', () => {
    expect(hitungProdukPerKategori(pohonKategori(), { 3: 4 })).toBe(4);
  });
});

// --------------------------------------------------------- buatBreadcrumb --
describe('buatBreadcrumb', () => {
  test('base case: node null -> []', () => {
    expect(buatBreadcrumb(null, {})).toEqual([]);
  });

  test('akar saja -> array berisi nama akar', () => {
    const akar = { id: 1, nama: 'Surabaya' };
    expect(buatBreadcrumb(akar, {})).toEqual(['Surabaya']);
  });

  test('breadcrumb dari akar sampai node terdalam', () => {
    const plastik = { id: 1, nama: 'Plastik' };
    const botol = { id: 2, nama: 'Botol' };
    const botolPet = { id: 3, nama: 'Botol PET' };
    const petaParent = { 2: plastik, 3: botol };
    expect(buatBreadcrumb(botolPet, petaParent)).toEqual(['Plastik', 'Botol', 'Botol PET']);
    expect(buatBreadcrumb(botol, petaParent)).toEqual(['Plastik', 'Botol']);
    expect(buatBreadcrumb(plastik, petaParent)).toEqual(['Plastik']);
  });
});

// ----------------------------------------------------- renderMenuKategori --
describe('renderMenuKategori', () => {
  test('base case: node null -> string kosong', () => {
    expect(renderMenuKategori(null)).toBe('');
    expect(renderMenuKategori(undefined)).toBe('');
  });

  test('pohon satu node: satu <li> tanpa <ul> anak', () => {
    const html = renderMenuKategori({ id: 1, nama: 'Plastik', children: [] });
    expect(html).toContain('<li>Plastik</li>');
    expect(html).not.toContain('<ul>');
  });

  test('menu bertingkat: <ul> bersarang mengikuti kedalaman pohon', () => {
    const html = renderMenuKategori(pohonKategori());
    expect(html).toContain('<li>Plastik');
    expect(html).toContain('<li>Botol');
    expect(html).toContain('<li>Botol PET</li>');
    expect(html).toContain('<li>Kantong</li>');
    // Ada <ul> untuk anak Plastik dan anak Botol: 2 buah.
    expect((html.match(/<ul>/g) || []).length).toBe(2);
    // Jumlah <li> sama dengan jumlah simpul: 4.
    expect((html.match(/<li>/g) || []).length).toBe(4);
  });

  test('nama kategori di-escape agar tidak merusak HTML (XSS)', () => {
    const html = renderMenuKategori({
      id: 1,
      nama: '<script>alert("x")</script> & "Kain"',
      children: [],
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&amp;');
    expect(html).toContain('&quot;Kain&quot;');
  });
});

// --------------------------------------------- totalBeratPerKategoriInduk --
describe('totalBeratPerKategoriInduk', () => {
  test('base case: node null -> 0', () => {
    expect(totalBeratPerKategoriInduk(null, {})).toBe(0);
  });

  test('pohon satu node: hanya beratnya sendiri', () => {
    const daun = { id: 3, nama: 'Botol PET', children: [] };
    expect(totalBeratPerKategoriInduk(daun, { 3: 12.5 })).toBe(12.5);
    expect(totalBeratPerKategoriInduk(daun, {})).toBe(0);
  });

  test('menjumlahkan berat kategori induk beserta semua turunannya', () => {
    const petaBerat = { 1: 2, 2: 3.5, 3: 10, 4: 1.5 }; // total 17 kg
    expect(totalBeratPerKategoriInduk(pohonKategori(), petaBerat)).toBe(17);
    expect(totalBeratPerKategoriInduk(pohonKategori().children[0], petaBerat)).toBe(13.5);
  });
});
