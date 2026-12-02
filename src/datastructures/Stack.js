// ============================================================================
// Stack — dipakai untuk riwayat aktivitas & tombol "Batalkan" (undo tambah/
// hapus item keranjang, undo perubahan produk) serta "Terakhir Dilihat".
// State dipersist ke tabel aktivitas_log agar tidak hilang saat refresh.
// Prinsip LIFO: yang terakhir masuk, pertama keluar.
// ============================================================================

class Stack {
  // Array internal dibuat privat (#items) agar tidak bisa diubah dari luar.
  #items = [];

  // Menaruh satu data di puncak tumpukan.
  push(data) {
    this.#items.push(data);
  }

  // Mengambil data dari puncak tumpukan; null bila tumpukan kosong.
  pop() {
    if (this.isEmpty()) return null;
    return this.#items.pop();
  }

  // Mengintip data di puncak tanpa mengambilnya; null bila kosong.
  peek() {
    if (this.isEmpty()) return null;
    return this.#items[this.#items.length - 1];
  }

  // True bila tumpukan kosong.
  isEmpty() {
    return this.#items.length === 0;
  }

  // Jumlah data dalam tumpukan.
  size() {
    return this.#items.length;
  }

  // Salinan isi tumpukan sebagai array (bawah -> puncak), tanpa mengubahnya.
  toArray() {
    return [...this.#items];
  }
}

module.exports = Stack;
