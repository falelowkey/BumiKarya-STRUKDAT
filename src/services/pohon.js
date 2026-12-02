// Service pohon kategori dan wilayah (class Tree).
// Pohon dibangun ulang dari tabel database (kolom parent_id) setiap kali dimuat.
const TreeMod = require('../datastructures/Tree');
const Tree = TreeMod.Tree || TreeMod;
const TreeNode = TreeMod.TreeNode || null;

// Bangun Tree dari baris database; memakai Tree.fromRows bila tersedia,
// bila tidak, susun simpul secara manual (cerminan Tree.fromRows).
function bangunTree(baris) {
  if (Tree && typeof Tree.fromRows === 'function') return Tree.fromRows(baris);
  const tree = new Tree();
  if (!TreeNode) {
    tree._baris = baris;
    return tree;
  }
  const simpulPerId = new Map();
  for (const b of baris) simpulPerId.set(b.id, new TreeNode(b.nama));
  for (const b of baris) {
    const simpul = simpulPerId.get(b.id);
    if (b.parent_id === null || b.parent_id === undefined) {
      if (tree.root === null) tree.root = simpul;
    } else {
      const induk = simpulPerId.get(b.parent_id);
      if (induk) induk.children.push(simpul);
    }
  }
  tree._baris = baris;
  return tree;
}

// Muat pohon kategori dari tabel kategori (opsional filter tipe 'bekas'/'kerajinan').
async function muatPohonKategori(pool, tipe = null) {
  const sql = tipe
    ? 'SELECT id, parent_id, nama, tipe FROM kategori WHERE tipe = ? ORDER BY nama'
    : 'SELECT id, parent_id, nama, tipe FROM kategori ORDER BY nama';
  const params = tipe ? [tipe] : [];
  const [baris] = await pool.execute(sql, params);
  const tree = bangunTree(baris);
  tree._baris = baris; // simpan baris untuk cadangan penelusuran
  return tree;
}

// Muat pohon wilayah dari tabel wilayah (Surabaya -> Wonocolo -> Ketintang).
async function muatPohonWilayah(pool) {
  const [baris] = await pool.execute(
    'SELECT id, parent_id, nama, tingkat FROM wilayah ORDER BY id'
  );
  const tree = bangunTree(baris);
  tree._baris = baris;
  return tree;
}

// Ubah pohon kategori menjadi daftar dropdown bertingkat:
// [{ id, nama, namaBerjenjang }] dengan nama anak diawali tanda hubung per tingkat.
// Disusun dari baris database mentah (tree._baris), karena simpul Tree hanya
// menyimpan nama (Tree.fromRows memakai TreeNode(nama)) sehingga id tidak
// bisa diambil dari hasil penelusuran pohon.
// CATATAN (Revisi 2, Pengguna 8 — akar masalah "kategori kosongan"):
// versi lama hanya mengembalikan { id, namaBerjenjang } tanpa `nama`,
// padahal katalog.ejs, toko-form.ejs, dan setoran-baru.ejs merender
// `k.nama` — hasilnya option dropdown tampil KOSONG (teks tidak ada)
// walau datanya ada. Field `nama` kini disertakan agar semua view itu tampil.
function kategoriKeDropdown(tree) {
  const hasil = [];
  if (!tree) return hasil;
  const baris = tree._baris || [];
  if (baris.length === 0) return hasil;
  const anakDari = new Map();
  for (const b of baris) {
    const kunci = b.parent_id === null || b.parent_id === undefined ? null : b.parent_id;
    if (!anakDari.has(kunci)) anakDari.set(kunci, []);
    anakDari.get(kunci).push(b);
  }
  const telusuri = (parentId, kedalaman) => {
    for (const b of anakDari.get(parentId) || []) {
      hasil.push({ id: b.id, nama: b.nama, namaBerjenjang: `${'- '.repeat(kedalaman)}${b.nama}` });
      telusuri(b.id, kedalaman + 1);
    }
  };
  telusuri(null, 0);
  return hasil;
}

module.exports = { muatPohonKategori, muatPohonWilayah, kategoriKeDropdown };
