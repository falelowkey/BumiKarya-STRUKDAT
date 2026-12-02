// ============================================================================
// LinkedList (singly) — dipakai untuk keranjang belanja dan daftar item
// setoran (jenis barang dalam satu setoran). Data dinamis: bisa ditambah,
// dihapus, diubah, dan diulang (traverse) untuk menghitung total.
// Posisi tiap item dipersist ke kolom `urutan` di keranjang_item / setoran_item.
// ============================================================================

// Satu simpul (node) dalam list: menyimpan data dan penunjuk ke simpul berikut.
class Node {
  constructor(data) {
    this.data = data;
    this.next = null;
  }
}

class LinkedList {
  constructor() {
    this.head = null; // simpul pertama; null bila list kosong
    this._size = 0; // jumlah simpul, dirawat setiap operasi tambah/hapus
  }

  // Jumlah simpul dalam list (getter agar dipakai seperti properti: list.size).
  get size() {
    return this._size;
  }

  // Menambah data di awal list.
  addFirst(data) {
    const nodeBaru = new Node(data);
    nodeBaru.next = this.head;
    this.head = nodeBaru;
    this._size++;
  }

  // Menambah data di akhir list.
  addLast(data) {
    const nodeBaru = new Node(data);
    if (this.head === null) {
      this.head = nodeBaru;
    } else {
      let saatIni = this.head;
      while (saatIni.next !== null) {
        saatIni = saatIni.next;
      }
      saatIni.next = nodeBaru;
    }
    this._size++;
  }

  // Menyisipkan data pada posisi index (0 = paling awal).
  // Mengembalikan true bila berhasil; false bila index di luar jangkauan.
  insertAt(index, data) {
    if (index < 0 || index > this._size) return false;
    if (index === 0) {
      this.addFirst(data);
      return true;
    }
    const nodeBaru = new Node(data);
    let sebelum = this.head;
    for (let i = 0; i < index - 1; i++) {
      sebelum = sebelum.next;
    }
    nodeBaru.next = sebelum.next;
    sebelum.next = nodeBaru;
    this._size++;
    return true;
  }

  // Menghapus simpul pertama yang cocok dengan predikat (fungsi) atau nilai.
  // Argumen bisa berupa fungsi (data) => boolean, atau nilai yang dicari
  // (dibandingkan dengan === terhadap data simpul).
  // Mengembalikan true bila ada yang dihapus; false bila tidak ditemukan.
  remove(predikatAtauNilai) {
    const cocok =
      typeof predikatAtauNilai === 'function'
        ? predikatAtauNilai
        : (data) => data === predikatAtauNilai;

    if (this.head === null) return false;

    if (cocok(this.head.data)) {
      this.head = this.head.next;
      this._size--;
      return true;
    }

    let sebelum = this.head;
    while (sebelum.next !== null) {
      if (cocok(sebelum.next.data)) {
        sebelum.next = sebelum.next.next;
        this._size--;
        return true;
      }
      sebelum = sebelum.next;
    }
    return false;
  }

  // Mencari data pertama yang cocok dengan predikat; null bila tidak ada.
  find(predikat) {
    let saatIni = this.head;
    while (saatIni !== null) {
      if (predikat(saatIni.data)) return saatIni.data;
      saatIni = saatIni.next;
    }
    return null;
  }

  // Mengganti data pertama yang cocok dengan predikat menjadi dataBaru.
  // Mengembalikan true bila ada yang diubah; false bila tidak ditemukan.
  update(predikat, dataBaru) {
    let saatIni = this.head;
    while (saatIni !== null) {
      if (predikat(saatIni.data)) {
        saatIni.data = dataBaru;
        return true;
      }
      saatIni = saatIni.next;
    }
    return false;
  }

  // Menjalankan callback untuk setiap data, dari awal sampai akhir list.
  traverse(callback) {
    let saatIni = this.head;
    let index = 0;
    while (saatIni !== null) {
      callback(saatIni.data, index);
      saatIni = saatIni.next;
      index++;
    }
  }

  // Isi list sebagai array (awal -> akhir), tanpa mengubah list.
  toArray() {
    const hasil = [];
    this.traverse((data) => hasil.push(data));
    return hasil;
  }
}

module.exports = { LinkedList, Node };
