// ============================================================================
// Tree — dipakai untuk kategori hierarkis (mis. Plastik → Botol → Botol PET)
// dan hierarki wilayah (Surabaya → Wonocolo → Ketintang).
// Data dimuat dari tabel kategori / wilayah (kolom parent_id) menjadi pohon
// di memori lewat Tree.fromRows() saat server start atau saat data berubah.
// ============================================================================

// Satu simpul pohon: satu nilai dan daftar anak-anaknya.
class TreeNode {
  constructor(value) {
    this.value = value;
    this.children = [];
  }
}

class Tree {
  constructor(rootValue = null) {
    // Akar pohon; null bila pohon kosong.
    this.root = rootValue === null ? null : new TreeNode(rootValue);
  }

  // Mencari simpul berdasarkan nilai; null bila tidak ditemukan.
  // Pencarian dilakukan secara rekursif dari akar (preorder).
  search(value, node = this.root) {
    if (node === null) return null; // base case: pohon/subyek kosong
    if (node.value === value) return node; // base case: ketemu
    for (const anak of node.children) {
      const ketemu = this.search(value, anak);
      if (ketemu !== null) return ketemu;
    }
    return null;
  }

  // Menambah nilai baru sebagai anak dari simpul parentValue.
  // Bila pohon kosong dan parentValue null, nilai menjadi akar.
  // Mengembalikan true bila berhasil; false bila induk tidak ditemukan.
  insert(parentValue, value) {
    if (this.root === null) {
      if (parentValue === null || parentValue === undefined) {
        this.root = new TreeNode(value);
        return true;
      }
      return false;
    }
    const induk = this.search(parentValue);
    if (induk === null) return false;
    induk.children.push(new TreeNode(value));
    return true;
  }

  // Menghapus simpul bernilai value beserta seluruh turunannya.
  // Mengembalikan true bila ada yang dihapus; false bila tidak ditemukan.
  // Menghapus akar akan mengosongkan seluruh pohon.
  remove(value) {
    if (this.root === null) return false;
    if (this.root.value === value) {
      this.root = null;
      return true;
    }
    return this._hapusDari(this.root, value);
  }

  // Pembantu rekursif untuk remove(): mencari dan memotong anak yang cocok.
  _hapusDari(node, value) {
    for (let i = 0; i < node.children.length; i++) {
      if (node.children[i].value === value) {
        node.children.splice(i, 1);
        return true;
      }
      if (this._hapusDari(node.children[i], value)) return true;
    }
    return false;
  }

  // Menelusuri pohon secara preorder (simpul dulu, baru anak-anaknya),
  // menjalankan callback pada tiap nilai.
  traversePreorder(callback, node = this.root) {
    if (node === null) return; // base case: tidak ada simpul
    callback(node.value);
    for (const anak of node.children) {
      this.traversePreorder(callback, anak);
    }
  }

  // Menelusuri pohon secara level-order (baris demi baris, dari akar ke bawah)
  // memakai antrean; menjalankan callback pada tiap nilai.
  traverseLevelOrder(callback) {
    if (this.root === null) return;
    const antrean = [this.root];
    while (antrean.length > 0) {
      const node = antrean.shift();
      callback(node.value);
      for (const anak of node.children) {
        antrean.push(anak);
      }
    }
  }

  // Jalur dari akar sampai simpul bernilai value, sebagai array nilai.
  // Mengembalikan null bila nilai tidak ditemukan.
  getPath(value) {
    const jalur = [];
    if (this._cariJalur(this.root, value, jalur)) return jalur;
    return null;
  }

  // Pembantu rekursif untuk getPath(): menelusuri sambil mencatat jalur.
  _cariJalur(node, value, jalur) {
    if (node === null) return false; // base case: jalan buntu
    jalur.push(node.value);
    if (node.value === value) return true; // base case: sampai tujuan
    for (const anak of node.children) {
      if (this._cariJalur(anak, value, jalur)) return true;
    }
    jalur.pop(); // backtrack: jalur ini tidak menuju target
    return false;
  }

  // Tinggi pohon (jumlah tingkat). Pohon kosong = 0, satu simpul = 1.
  getDepth() {
    return this._tinggi(this.root);
  }

  // Pembantu rekursif untuk getDepth(): 1 + tinggi anak tertinggi.
  _tinggi(node) {
    if (node === null) return 0; // base case: tidak ada simpul
    if (node.children.length === 0) return 1; // base case: daun
    let tertinggi = 0;
    for (const anak of node.children) {
      tertinggi = Math.max(tertinggi, this._tinggi(anak));
    }
    return 1 + tertinggi;
  }

  // Membangun pohon dari baris database {id, parent_id, nama}.
  // Dipakai backend untuk memuat tabel kategori / wilayah menjadi pohon.
  // Baris dengan parent_id null menjadi akar; baris yang induknya tidak
  // ditemukan akan diabaikan. Mengembalikan instance Tree baru.
  static fromRows(rows) {
    const pohon = new Tree();
    const simpulPerId = new Map();

    // Tahap 1: buat semua simpul dulu agar urutan baris tidak berpengaruh.
    for (const baris of rows) {
      simpulPerId.set(baris.id, new TreeNode(baris.nama));
    }

    // Tahap 2: sambungkan tiap simpul ke induknya (atau jadikan akar).
    for (const baris of rows) {
      const simpul = simpulPerId.get(baris.id);
      if (baris.parent_id === null || baris.parent_id === undefined) {
        if (pohon.root === null) pohon.root = simpul;
      } else {
        const induk = simpulPerId.get(baris.parent_id);
        if (induk) induk.children.push(simpul);
        // Bila induk tidak ditemukan, baris diabaikan (data tidak konsisten).
      }
    }
    return pohon;
  }
}

module.exports = { Tree, TreeNode };
