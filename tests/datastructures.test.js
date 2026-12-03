// ============================================================================
// Unit test struktur data BumiKarya: Stack, Queue, LinkedList, Tree, Graph.
// Termasuk kasus tepi: kosong, satu elemen, elemen tidak ditemukan,
// graph tidak terhubung, pohon satu node.
// Jalankan: npx jest tests/datastructures.test.js
// ============================================================================

const Stack = require('../src/datastructures/Stack');
const Queue = require('../src/datastructures/Queue');
const { LinkedList } = require('../src/datastructures/LinkedList');
const { Tree } = require('../src/datastructures/Tree');
const Graph = require('../src/datastructures/Graph');

// ---------------------------------------------------------------- Stack ----
describe('Stack', () => {
  test('stack kosong: isEmpty true, size 0, pop/peek null', () => {
    const s = new Stack();
    expect(s.isEmpty()).toBe(true);
    expect(s.size()).toBe(0);
    expect(s.pop()).toBeNull();
    expect(s.peek()).toBeNull();
    expect(s.toArray()).toEqual([]);
  });

  test('push lalu pop mengikuti LIFO', () => {
    const s = new Stack();
    s.push('a');
    s.push('b');
    s.push('c');
    expect(s.size()).toBe(3);
    expect(s.peek()).toBe('c');
    expect(s.pop()).toBe('c');
    expect(s.pop()).toBe('b');
    expect(s.peek()).toBe('a');
    expect(s.isEmpty()).toBe(false);
    expect(s.pop()).toBe('a');
    expect(s.isEmpty()).toBe(true);
  });

  test('satu elemen: peek tidak menghapus, pop mengosongkan', () => {
    const s = new Stack();
    s.push(42);
    expect(s.peek()).toBe(42);
    expect(s.size()).toBe(1);
    expect(s.pop()).toBe(42);
    expect(s.pop()).toBeNull();
  });

  test('toArray mengembalikan salinan bawah -> puncak tanpa mengubah stack', () => {
    const s = new Stack();
    s.push(1);
    s.push(2);
    const salinan = s.toArray();
    expect(salinan).toEqual([1, 2]);
    salinan.push(99);
    expect(s.size()).toBe(2);
    expect(s.peek()).toBe(2);
  });
});

// ---------------------------------------------------------------- Queue ----
describe('Queue', () => {
  test('queue kosong: isEmpty true, size 0, dequeue/front null', () => {
    const q = new Queue();
    expect(q.isEmpty()).toBe(true);
    expect(q.size()).toBe(0);
    expect(q.dequeue()).toBeNull();
    expect(q.front()).toBeNull();
    expect(q.toArray()).toEqual([]);
  });

  test('enqueue lalu dequeue mengikuti FIFO', () => {
    const q = new Queue();
    q.enqueue('setoran-1');
    q.enqueue('setoran-2');
    q.enqueue('setoran-3');
    expect(q.size()).toBe(3);
    expect(q.front()).toBe('setoran-1');
    expect(q.dequeue()).toBe('setoran-1');
    expect(q.dequeue()).toBe('setoran-2');
    expect(q.front()).toBe('setoran-3');
    expect(q.isEmpty()).toBe(false);
    expect(q.dequeue()).toBe('setoran-3');
    expect(q.isEmpty()).toBe(true);
  });

  test('satu elemen: front tidak menghapus, dequeue mengosongkan', () => {
    const q = new Queue();
    q.enqueue('satu');
    expect(q.front()).toBe('satu');
    expect(q.size()).toBe(1);
    expect(q.dequeue()).toBe('satu');
    expect(q.dequeue()).toBeNull();
  });

  test('toArray mengembalikan salinan depan -> belakang tanpa mengubah queue', () => {
    const q = new Queue();
    q.enqueue(1);
    q.enqueue(2);
    const salinan = q.toArray();
    expect(salinan).toEqual([1, 2]);
    salinan.shift();
    expect(q.size()).toBe(2);
    expect(q.front()).toBe(1);
  });
});

// ----------------------------------------------------------- LinkedList ----
describe('LinkedList', () => {
  test('list kosong: size 0, toArray [], find null, remove false', () => {
    const list = new LinkedList();
    expect(list.size).toBe(0);
    expect(list.toArray()).toEqual([]);
    expect(list.find(() => true)).toBeNull();
    expect(list.remove('apa pun')).toBe(false);
    expect(list.update(() => true, 'baru')).toBe(false);
  });

  test('addFirst dan addLast menjaga urutan', () => {
    const list = new LinkedList();
    list.addLast('b');
    list.addFirst('a');
    list.addLast('c');
    expect(list.toArray()).toEqual(['a', 'b', 'c']);
    expect(list.size).toBe(3);
  });

  test('satu elemen: addLast lalu remove mengosongkan list', () => {
    const list = new LinkedList();
    list.addLast('satu');
    expect(list.size).toBe(1);
    expect(list.remove('satu')).toBe(true);
    expect(list.size).toBe(0);
    expect(list.toArray()).toEqual([]);
  });

  test('insertAt di awal, tengah, akhir, dan di luar jangkauan', () => {
    const list = new LinkedList();
    list.addLast('a');
    list.addLast('c');
    expect(list.insertAt(1, 'b')).toBe(true);
    expect(list.insertAt(0, 'awal')).toBe(true);
    expect(list.insertAt(4, 'akhir')).toBe(true);
    expect(list.toArray()).toEqual(['awal', 'a', 'b', 'c', 'akhir']);
    expect(list.insertAt(99, 'gagal')).toBe(false);
    expect(list.insertAt(-1, 'gagal')).toBe(false);
    expect(list.size).toBe(5);
  });

  test('remove dengan nilai dan dengan predikat; elemen tidak ada -> false', () => {
    const list = new LinkedList();
    list.addLast({ id: 1, nama: 'Tas' });
    list.addLast({ id: 2, nama: 'Vas' });
    list.addLast({ id: 3, nama: 'Lampu' });
    expect(list.remove({ id: 2, nama: 'Vas' })).toBe(false); // objek berbeda
    expect(list.remove((d) => d.id === 2)).toBe(true);
    expect(list.toArray().map((d) => d.id)).toEqual([1, 3]);
    expect(list.remove((d) => d.id === 99)).toBe(false);
    expect(list.remove((d) => d.id === 1)).toBe(true); // hapus head
    expect(list.remove((d) => d.id === 3)).toBe(true); // hapus ekor
    expect(list.size).toBe(0);
  });

  test('find mengembalikan data pertama yang cocok, null bila tidak ada', () => {
    const list = new LinkedList();
    list.addLast(10);
    list.addLast(20);
    list.addLast(30);
    expect(list.find((d) => d > 15)).toBe(20);
    expect(list.find((d) => d > 100)).toBeNull();
  });

  test('update mengganti data yang cocok; tidak ada -> false', () => {
    const list = new LinkedList();
    list.addLast({ produk: 'Tas', jumlah: 1 });
    list.addLast({ produk: 'Vas', jumlah: 1 });
    expect(list.update((d) => d.produk === 'Vas', { produk: 'Vas', jumlah: 3 })).toBe(true);
    expect(list.find((d) => d.produk === 'Vas').jumlah).toBe(3);
    expect(list.update((d) => d.produk === 'Tidak Ada', {})).toBe(false);
  });

  test('traverse mengunjungi semua data berurutan dengan index', () => {
    const list = new LinkedList();
    list.addLast('x');
    list.addLast('y');
    list.addLast('z');
    const dikunjungi = [];
    list.traverse((data, index) => dikunjungi.push([index, data]));
    expect(dikunjungi).toEqual([[0, 'x'], [1, 'y'], [2, 'z']]);
  });
});

// ----------------------------------------------------------------- Tree ----
describe('Tree', () => {
  test('pohon kosong: search null, getPath null, getDepth 0, traverse tidak jalan', () => {
    const t = new Tree();
    expect(t.root).toBeNull();
    expect(t.search('apa pun')).toBeNull();
    expect(t.getPath('apa pun')).toBeNull();
    expect(t.getDepth()).toBe(0);
    const hasil = [];
    t.traversePreorder((v) => hasil.push(v));
    t.traverseLevelOrder((v) => hasil.push(v));
    expect(hasil).toEqual([]);
    expect(t.remove('apa pun')).toBe(false);
    expect(t.insert('induk tidak ada', 'anak')).toBe(false);
  });

  test('pohon satu node: insert akar, depth 1, path ke akar', () => {
    const t = new Tree();
    expect(t.insert(null, 'Surabaya')).toBe(true);
    expect(t.getDepth()).toBe(1);
    expect(t.search('Surabaya').value).toBe('Surabaya');
    expect(t.getPath('Surabaya')).toEqual(['Surabaya']);
    const hasil = [];
    t.traversePreorder((v) => hasil.push(v));
    expect(hasil).toEqual(['Surabaya']);
  });

  test('insert, search, getPath, dan getDepth pada pohon kategori', () => {
    const t = new Tree('Plastik');
    t.insert('Plastik', 'Botol');
    t.insert('Botol', 'Botol PET');
    t.insert('Plastik', 'Kantong');
    expect(t.getDepth()).toBe(3);
    expect(t.search('Botol PET').value).toBe('Botol PET');
    expect(t.search('Tidak Ada')).toBeNull();
    expect(t.getPath('Botol PET')).toEqual(['Plastik', 'Botol', 'Botol PET']);
    expect(t.getPath('Kantong')).toEqual(['Plastik', 'Kantong']);
    expect(t.getPath('Tidak Ada')).toBeNull();
    expect(t.insert('Induk Tidak Ada', 'Anak')).toBe(false);
  });

  test('traversePreorder dan traverseLevelOrder memberi urutan berbeda', () => {
    const t = new Tree('A');
    t.insert('A', 'B');
    t.insert('A', 'C');
    t.insert('B', 'D');
    const preorder = [];
    t.traversePreorder((v) => preorder.push(v));
    expect(preorder).toEqual(['A', 'B', 'D', 'C']);
    const level = [];
    t.traverseLevelOrder((v) => level.push(v));
    expect(level).toEqual(['A', 'B', 'C', 'D']);
  });

  test('remove daun, remove cabang beserta turunannya, remove akar, remove tidak ada', () => {
    const t = new Tree('A');
    t.insert('A', 'B');
    t.insert('A', 'C');
    t.insert('B', 'D');
    expect(t.remove('Tidak Ada')).toBe(false);
    expect(t.remove('D')).toBe(true);
    expect(t.search('D')).toBeNull();
    expect(t.getDepth()).toBe(2);
    expect(t.remove('B')).toBe(true);
    expect(t.getPath('C')).toEqual(['A', 'C']);
    expect(t.remove('A')).toBe(true);
    expect(t.root).toBeNull();
    expect(t.getDepth()).toBe(0);
  });

  test('Tree.fromRows membangun pohon dari baris database (kategori/wilayah)', () => {
    const rows = [
      { id: 1, parent_id: null, nama: 'Surabaya' },
      { id: 2, parent_id: 1, nama: 'Wonocolo' },
      { id: 3, parent_id: 2, nama: 'Ketintang' },
      { id: 4, parent_id: 1, nama: 'Sukolilo' },
    ];
    const t = Tree.fromRows(rows);
    expect(t.getPath('Ketintang')).toEqual(['Surabaya', 'Wonocolo', 'Ketintang']);
    expect(t.getDepth()).toBe(3);
    expect(t.search('Sukolilo').value).toBe('Sukolilo');
    // Baris yang induknya tidak ditemukan diabaikan tanpa throw.
    const t2 = Tree.fromRows([{ id: 9, parent_id: 99, nama: 'Yatim' }]);
    expect(t2.root).toBeNull();
    expect(Tree.fromRows([]).root).toBeNull();
  });
});

// ---------------------------------------------------------------- Graph ----
describe('Graph', () => {
  // Graph kecil: 1-2 (100m), 2-3 (150m), 1-3 (400m), simpul 4 terisolasi.
  function buatGraphContoh() {
    const g = new Graph();
    g.addNode(1, { nama: 'Pengepul 1' });
    g.addNode(2, { nama: 'Pertigaan' });
    g.addNode(3, { nama: 'Pengepul 2' });
    g.addNode(4, { nama: 'Pengepul Terisolasi' });
    g.addEdge(1, 2, 100);
    g.addEdge(2, 3, 150);
    g.addEdge(1, 3, 400);
    return g;
  }

  test('graph kosong: neighbors [], bfs [], dijkstra map kosong, shortestPath null', () => {
    const g = new Graph();
    expect(g.neighbors(1)).toEqual([]);
    expect(g.bfs(1)).toEqual([]);
    const { jarak, sebelumnya } = g.dijkstra(1);
    expect(jarak.size).toBe(0);
    expect(sebelumnya.size).toBe(0);
    expect(g.shortestPath(1, 2)).toBeNull();
  });

  test('addNode dan addEdge dua arah; neighbors mengembalikan jarak', () => {
    const g = buatGraphContoh();
    expect(g.neighbors(1)).toEqual(
      expect.arrayContaining([
        { id: 2, jarak: 100 },
        { id: 3, jarak: 400 },
      ]),
    );
    expect(g.neighbors(2)).toHaveLength(2);
    expect(g.neighbors(99)).toEqual([]);
  });

  test('removeEdge menghapus dua arah; removeEdge yang tidak ada -> false', () => {
    const g = buatGraphContoh();
    expect(g.removeEdge(1, 99)).toBe(false);
    expect(g.removeEdge(1, 3)).toBe(true);
    expect(g.neighbors(1)).toEqual([{ id: 2, jarak: 100 }]);
    expect(g.neighbors(3)).toEqual([{ id: 2, jarak: 150 }]);
    expect(g.removeEdge(1, 3)).toBe(false);
  });

  test('bfs mengunjungi simpul terjangkau urut BFS; simpul terisolasi tidak ikut', () => {
    const g = buatGraphContoh();
    expect(g.bfs(1)).toEqual([1, 2, 3]);
    expect(g.bfs(4)).toEqual([4]); // satu simpul tanpa tetangga
    expect(g.bfs(99)).toEqual([]); // simpul tidak ada
  });

  test('dijkstra: jarak terpendek memakai jalur tidak langsung bila lebih pendek', () => {
    const g = buatGraphContoh();
    const { jarak } = g.dijkstra(1);
    expect(jarak.get(1)).toBe(0);
    expect(jarak.get(2)).toBe(100);
    expect(jarak.get(3)).toBe(250); // 1->2->3 (250) lebih pendek dari 1->3 (400)
    expect(jarak.get(4)).toBe(Infinity); // tidak terhubung
  });

  test('shortestPath mengembalikan jalur dan jarak total', () => {
    const g = buatGraphContoh();
    expect(g.shortestPath(1, 3)).toEqual({ jalur: [1, 2, 3], jarakTotal: 250 });
    expect(g.shortestPath(3, 1)).toEqual({ jalur: [3, 2, 1], jarakTotal: 250 });
    expect(g.shortestPath(1, 1)).toEqual({ jalur: [1], jarakTotal: 0 });
  });

  test('shortestPath null bila tidak terhubung atau simpul tidak ada', () => {
    const g = buatGraphContoh();
    expect(g.shortestPath(1, 4)).toBeNull();
    expect(g.shortestPath(1, 99)).toBeNull();
    expect(g.shortestPath(99, 1)).toBeNull();
  });
});
