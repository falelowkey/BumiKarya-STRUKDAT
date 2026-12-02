// Service peta rute pengepul (class Graph).
// Simpul = titik lokasi (pengepul dan persimpangan jalan Ketintang),
// sisi = jalan dengan bobot jarak (meter). Dipakai untuk "pengepul terdekat"
// (Dijkstra) dan "rute ke pengepul" (jalur polyline di peta Leaflet).
const GraphMod = require('../datastructures/Graph');
const Graph = GraphMod.Graph || GraphMod;
const { pool } = require('../db');

// Cache graph di memori; dibangun ulang saat server start atau saat admin
// mengubah node/sisi peta (lihat muatUlangGraph).
let graphCache = null;
let nodeCache = []; // [{ id, nama, lat, lng, pengepul_id }]
let edgeCache = []; // [{ dari_node, ke_node, jarak_meter }]

// Jarak garis lurus (haversine) antara dua koordinat, dalam meter.
function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const keRad = (d) => (d * Math.PI) / 180;
  const dLat = keRad(lat2 - lat1);
  const dLng = keRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(keRad(lat1)) * Math.cos(keRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Bangun daftar ketetanggaan dari edge (dua arah) untuk cadangan Dijkstra lokal.
function bangunKetetanggaan(edges) {
  const peta = new Map();
  const tambah = (dari, ke, jarak) => {
    if (!peta.has(dari)) peta.set(dari, []);
    peta.get(dari).push({ ke, jarak });
  };
  for (const e of edges) {
    tambah(Number(e.dari_node), Number(e.ke_node), Number(e.jarak_meter));
    tambah(Number(e.ke_node), Number(e.dari_node), Number(e.jarak_meter));
  }
  return peta;
}

// Dijkstra sederhana atas daftar ketetanggaan; mengembalikan { jarak, jalur }.
function dijkstraLokal(ketetanggaan, awal, tujuan) {
  const jarak = new Map([[awal, 0]]);
  const sebelum = new Map();
  const dikunjungi = new Set();
  for (;;) {
    let nodeTerdekat = null;
    let jarakTerdekat = Infinity;
    for (const [node, j] of jarak) {
      if (!dikunjungi.has(node) && j < jarakTerdekat) {
        nodeTerdekat = node;
        jarakTerdekat = j;
      }
    }
    if (nodeTerdekat === null) break;
    if (nodeTerdekat === tujuan) break;
    dikunjungi.add(nodeTerdekat);
    for (const { ke, jarak: bobot } of ketetanggaan.get(nodeTerdekat) || []) {
      const baru = jarakTerdekat + bobot;
      if (baru < (jarak.get(ke) ?? Infinity)) {
        jarak.set(ke, baru);
        sebelum.set(ke, nodeTerdekat);
      }
    }
  }
  if (!jarak.has(tujuan) || jarak.get(tujuan) === Infinity) return null;
  const jalur = [tujuan];
  let sekarang = tujuan;
  while (sebelum.has(sekarang)) {
    sekarang = sebelum.get(sekarang);
    jalur.unshift(sekarang);
  }
  return { jarak: jarak.get(tujuan), jalur };
}

// Muat graph dari database (atau dari cache bila sudah dimuat).
async function muatGraph(poolSumber = pool) {  if (graphCache) return graphCache;
  const [nodes] = await poolSumber.execute(
    'SELECT id, nama, lat, lng, pengepul_id FROM lokasi_node ORDER BY id'
  );
  const [edges] = await poolSumber.execute(
    'SELECT dari_node, ke_node, jarak_meter FROM lokasi_edge ORDER BY id'
  );
  nodeCache = nodes.map((n) => ({
    id: Number(n.id),
    nama: n.nama,
    lat: Number(n.lat),
    lng: Number(n.lng),
    pengepul_id: n.pengepul_id === null ? null : Number(n.pengepul_id),
  }));
  edgeCache = edges.map((e) => ({
    dari_node: Number(e.dari_node),
    ke_node: Number(e.ke_node),
    jarak_meter: Number(e.jarak_meter),
  }));

  const graph = new Graph();
  for (const n of nodeCache) {
    if (typeof graph.addNode === 'function') {
      graph.addNode(n.id, { lat: n.lat, lng: n.lng, nama: n.nama, pengepul_id: n.pengepul_id });
    }
  }
  // Sisi disimpan dua arah: jalan bisa dilewati dari kedua ujungnya.
  for (const e of edgeCache) {
    if (typeof graph.addEdge === 'function') {
      graph.addEdge(e.dari_node, e.ke_node, e.jarak_meter);
      graph.addEdge(e.ke_node, e.dari_node, e.jarak_meter);
    }
  }
  graph._nodes = nodeCache; // cadangan bila Graph tidak menyediakan daftar node
  graph._ketetanggaan = bangunKetetanggaan(edgeCache);
  graphCache = graph;
  return graph;
}

// Hapus cache lalu muat ulang graph dari database (dipanggil setelah admin
// mengubah node/sisi peta).
async function muatUlangGraph(poolSumber = pool) {
  graphCache = null;
  nodeCache = [];
  edgeCache = [];
  return muatGraph(poolSumber);
}

// Simpul terdekat dari posisi pengguna (garis lurus).
function nodeTerdekat(lat, lng) {
  let terbaik = null;
  let jarakTerkecil = Infinity;
  for (const n of nodeCache) {
    const j = haversine(lat, lng, n.lat, n.lng);
    if (j < jarakTerkecil) {
      jarakTerkecil = j;
      terbaik = n;
    }
  }
  return terbaik;
}

// Cari jarak terpendek antar dua simpul: coba API Graph dulu,
// bila tidak tersedia pakai Dijkstra lokal atas edge dari database.
// API Graph: shortestPath(dari, ke) -> { jalur, jarakTotal } | null;
// dijkstra(mulai) -> { jarak: Map, sebelumnya: Map }.
function jarakTerpendek(graph, dariId, keId) {
  if (dariId === keId) return { jarak: 0, jalur: [dariId] };
  if (graph && typeof graph.shortestPath === 'function') {
    try {
      const hasil = graph.shortestPath(dariId, keId);
      if (hasil && Array.isArray(hasil.jalur)) {
        return {
          jarak: hasil.jarakTotal ?? hasil.distance ?? hasil.jarak ?? null,
          jalur: hasil.jalur,
        };
      }
      if (Array.isArray(hasil)) return { jarak: null, jalur: hasil };
    } catch (err) { /* lanjut ke cadangan */ }
  }
  if (graph && typeof graph.dijkstra === 'function') {
    try {
      const hasil = graph.dijkstra(dariId);
      const petaJarak = hasil instanceof Map ? hasil : hasil.jarak;
      const jarak = petaJarak && typeof petaJarak.get === 'function'
        ? petaJarak.get(keId)
        : undefined;
      if (jarak !== undefined && jarak !== Infinity) {
        // Dijkstra Graph tidak mengembalikan jalur; susun jalur secara lokal.
        const lokal = dijkstraLokal(graph._ketetanggaan || bangunKetetanggaan(edgeCache), dariId, keId);
        if (lokal) return lokal;
        return { jarak: Number(jarak), jalur: [dariId, keId] };
      }
      return null;
    } catch (err) { /* lanjut ke cadangan */ }
  }
  return dijkstraLokal(graph._ketetanggaan || bangunKetetanggaan(edgeCache), dariId, keId);
}

// Pengepul terdekat dari posisi pengguna: simpul terdekat -> Dijkstra ->
// pengepul dengan jarak tempuh (lewat jalan) terkecil.
function pengepulTerdekat(graph, lat, lng) {
  const awal = nodeTerdekat(Number(lat), Number(lng));
  if (!awal) return null;
  const pengepulNodes = nodeCache.filter((n) => n.pengepul_id !== null);
  let terbaik = null;
  for (const target of pengepulNodes) {
    const hasil = jarakTerpendek(graph, awal.id, target.id);
    const jarak = hasil ? hasil.jarak : null;
    // Bila graph tidak terhubung, pakai jarak garis lurus sebagai cadangan.
    const jarakPakai = jarak === null || jarak === undefined
      ? haversine(lat, lng, target.lat, target.lng)
      : jarak;
    if (!terbaik || jarakPakai < terbaik.jarakMeter) {
      terbaik = {
        pengepulId: target.pengepul_id,
        nodeId: target.id,
        nama: target.nama,
        lat: target.lat,
        lng: target.lng,
        jarakMeter: Math.round(jarakPakai),
      };
    }
  }
  return terbaik;
}

// Rute dari posisi pengguna ke satu pengepul.
// Mengembalikan { jalurNode: [{lat, lng, nama}], jarakTotalMeter } atau null
// bila pengepul tidak ditemukan / tidak ada jalur.
function ruteKePengepul(graph, lat, lng, pengepulId) {
  const awal = nodeTerdekat(Number(lat), Number(lng));
  if (!awal) return null;
  const target = nodeCache.find((n) => n.pengepul_id === Number(pengepulId));
  if (!target) return null;
  const hasil = jarakTerpendek(graph, awal.id, target.id);
  if (!hasil || !hasil.jalur || hasil.jalur.length === 0) return null;
  const nodeById = new Map(nodeCache.map((n) => [n.id, n]));
  const jalurNode = hasil.jalur
    .map((id) => nodeById.get(Number(id)))
    .filter(Boolean)
    .map((n) => ({ lat: n.lat, lng: n.lng, nama: n.nama }));
  return { jalurNode, jarakTotalMeter: Math.round(hasil.jarak ?? 0) };
}

module.exports = {
  muatGraph,
  muatUlangGraph,
  pengepulTerdekat,
  ruteKePengepul,
  haversine,
};
