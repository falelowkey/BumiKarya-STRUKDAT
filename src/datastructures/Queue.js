// ============================================================================
// Queue — dipakai untuk antrean permintaan setor barang bekas per pengepul
// (FIFO, nomor antrean tampil ke pengguna: "Anda antrean ke-3") dan antrean
// pesanan kerajinan yang diproses penjual.
// State dipersist ke tabel setoran / pesanan (kolom nomor_antrean).
// Prinsip FIFO: yang pertama masuk, pertama keluar.
// ============================================================================

class Queue {
  // Array internal dibuat privat (#items) agar tidak bisa diubah dari luar.
  #items = [];

  // Menaruh satu data di ujung belakang antrean.
  enqueue(data) {
    this.#items.push(data);
  }

  // Mengambil data dari ujung depan antrean; null bila antrean kosong.
  dequeue() {
    if (this.isEmpty()) return null;
    return this.#items.shift();
  }

  // Mengintip data paling depan tanpa mengambilnya; null bila kosong.
  front() {
    if (this.isEmpty()) return null;
    return this.#items[0];
  }

  // True bila antrean kosong.
  isEmpty() {
    return this.#items.length === 0;
  }

  // Jumlah data dalam antrean.
  size() {
    return this.#items.length;
  }

  // Salinan isi antrean sebagai array (depan -> belakang), tanpa mengubahnya.
  toArray() {
    return [...this.#items];
  }
}

module.exports = Queue;
