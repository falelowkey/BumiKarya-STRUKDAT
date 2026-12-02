// ============================================================================
// Graph (adjacency list berbobot) — dipakai untuk peta rute pengepul di
// Ketintang: simpul = titik lokasi (pengepul dan persimpangan jalan),
// sisi = jalan dengan bobot jarak (meter).
// Dipakai untuk "pengepul terdekat" (Dijkstra), "rute ke pengepul"
// (shortestPath, ditampilkan sebagai polyline di peta Leaflet), dan
// "pengepul dalam jangkauan N langkah" (BFS).
// Data dimuat dari tabel lokasi_node & lokasi_edge saat server start.
// ============================================================================

class Graph {
  constructor() {
    // Adjacency list: id simpul -> Map(id tetangga -> jarak).
    this.adjacency = new Map();
    // Data tambahan per simpul (nama, lat, lng, pengepul_id, ...).
    this.dataSimpul = new Map();
  }

  // Menambah simpul baru beserta datanya. Bila id sudah ada, datanya diperbarui.
  addNode(id, data = null) {
    if (!this.adjacency.has(id)) {
      this.adjacency.set(id, new Map());
    }
    this.dataSimpul.set(id, data);
  }

  // Menambah sisi berbobot dari `dari` ke `ke` (jarak dalam meter).
  // Bila duaArah true (default), sisi baliknya ikut dibuat.
  // Simpul yang belum ada dibuat otomatis. Mengembalikan false bila jarak
  // tidak valid (bukan angka / negatif).
  addEdge(dari, ke, jarak, duaArah = true) {
    if (typeof jarak !== 'number' || jarak < 0) return false;
    if (!this.adjacency.has(dari)) this.addNode(dari);
    if (!this.adjacency.has(ke)) this.addNode(ke);
    this.adjacency.get(dari).set(ke, jarak);
    if (duaArah) this.adjacency.get(ke).set(dari, jarak);
    return true;
  }

  // Menghapus sisi dari `dari` ke `ke` (dan sisi baliknya bila dua arah).
  // Mengembalikan true bila ada sisi yang dihapus; false bila tidak ada.
  removeEdge(dari, ke) {
    let terhapus = false;
    if (this.adjacency.has(dari) && this.adjacency.get(dari).delete(ke)) {
      terhapus = true;
    }
    if (this.adjacency.has(ke) && this.adjacency.get(ke).delete(dari)) {
      terhapus = true;
    }
    return terhapus;
  }

  // Daftar tetangga sebuah simpul: [{ id, jarak }, ...].
  // Simpul tidak ada -> array kosong.
  neighbors(id) {
    if (!this.adjacency.has(id)) return [];
    const hasil = [];
    for (const [tetangga, jarak] of this.adjacency.get(id)) {
      hasil.push({ id: tetangga, jarak });
    }
    return hasil;
  }

  // Menelusuri graph secara BFS (Breadth-First Search) dari simpul `mulai`.
  // Mengembalikan array id simpul yang terjangkau, urut sesuai kunjungan BFS.
  // Simpul mulai tidak ada -> array kosong.
  bfs(mulai) {
    if (!this.adjacency.has(mulai)) return [];
    const dikunjungi = new Set([mulai]);
    const antrean = [mulai];
    const urutan = [];
    while (antrean.length > 0) {
      const saatIni = antrean.shift();
      urutan.push(saatIni);
      for (const tetangga of this.adjacency.get(saatIni).keys()) {
        if (!dikunjungi.has(tetangga)) {
          dikunjungi.add(tetangga);
          antrean.push(tetangga);
        }
      }
    }
    return urutan;
  }

  // Algoritma Dijkstra dari simpul `mulai`: jarak terpendek ke semua simpul.
  // Mengembalikan { jarak: Map(id -> jarak terpendek, Infinity bila tak
  // terjangkau), sebelumnya: Map(id -> id simpul sebelumnya di jalur terpendek) }.
  // Simpul mulai tidak ada -> kedua Map kosong.
  dijkstra(mulai) {
    const jarak = new Map();
    const sebelumnya = new Map();
    if (!this.adjacency.has(mulai)) return { jarak, sebelumnya };

    const belumDikunjungi = new Set(this.adjacency.keys());
    for (const id of belumDikunjungi) {
      jarak.set(id, Infinity);
      sebelumnya.set(id, null);
    }
    jarak.set(mulai, 0);

    while (belumDikunjungi.size > 0) {
      // Pilih simpul belum dikunjungi dengan jarak terkecil.
      let terdekat = null;
      let jarakTerkecil = Infinity;
      for (const id of belumDikunjungi) {
        if (jarak.get(id) < jarakTerkecil) {
          jarakTerkecil = jarak.get(id);
          terdekat = id;
        }
      }
      // Sisa simpul tidak terjangkau dari `mulai`.
      if (terdekat === null) break;
      belumDikunjungi.delete(terdekat);

      // Relaksasi: perbarui jarak tetangga bila lewat simpul ini lebih dekat.
      for (const [tetangga, bobot] of this.adjacency.get(terdekat)) {
        const jarakBaru = jarak.get(terdekat) + bobot;
        if (jarakBaru < jarak.get(tetangga)) {
          jarak.set(tetangga, jarakBaru);
          sebelumnya.set(tetangga, terdekat);
        }
      }
    }
    return { jarak, sebelumnya };
  }

  // Jalur terpendek dari `dari` ke `ke` (Dijkstra).
  // Mengembalikan { jalur: [id, ...], jarakTotal } atau null bila salah satu
  // simpul tidak ada atau keduanya tidak terhubung.
  shortestPath(dari, ke) {
    if (!this.adjacency.has(dari) || !this.adjacency.has(ke)) return null;
    const { jarak, sebelumnya } = this.dijkstra(dari);
    if (jarak.get(ke) === Infinity) return null; // tidak terhubung

    // Susun jalur mundur dari `ke` ke `dari` lewat peta `sebelumnya`.
    const jalur = [];
    let saatIni = ke;
    while (saatIni !== null) {
      jalur.unshift(saatIni);
      saatIni = sebelumnya.get(saatIni);
    }
    return { jalur, jarakTotal: jarak.get(ke) };
  }
}

module.exports = Graph;
