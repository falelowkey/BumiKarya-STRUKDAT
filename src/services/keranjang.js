// Service keranjang belanja (class LinkedList) dan pembatalan aksi (class Stack).
// Keranjang disimpan di tabel keranjang_item (kolom `urutan` = posisi node),
// sedangkan jejak aksi untuk tombol "Batalkan" disimpan di aktivitas_log.
const LinkedListMod = require('../datastructures/LinkedList');
const LinkedList = LinkedListMod.LinkedList || LinkedListMod;
const { catatAktivitas, muatStackAktivitas } = require('./riwayat');

// Ubah isi LinkedList menjadi array biasa (pakai toArray bila ada, traverse bila tidak).
function listKeArray(list) {
  if (!list) return [];
  if (typeof list.toArray === 'function') return list.toArray();
  if (typeof list.traverse === 'function') {
    const hasil = [];
    list.traverse((node) => hasil.push(node && node.data !== undefined ? node.data : node));
    return hasil;
  }
  return [];
}

// Muat keranjang pengguna menjadi LinkedList, terurut kolom `urutan`.
async function muatKeranjang(pool, userId) {
  const [baris] = await pool.execute(
    `SELECT ki.produk_id, ki.jumlah, ki.urutan,
            p.nama, p.harga, p.stok, p.foto, p.penjual_id, p.kategori_id
       FROM keranjang_item ki JOIN produk p ON p.id = ki.produk_id
      WHERE ki.user_id = ? ORDER BY ki.urutan ASC`,
    [userId]
  );
  const list = new LinkedList();
  for (const b of baris) {
    const item = {
      produkId: b.produk_id,
      jumlah: Number(b.jumlah),
      urutan: Number(b.urutan),
      nama: b.nama,
      harga: Number(b.harga),
      stok: Number(b.stok),
      foto: b.foto,
      penjualId: b.penjual_id,
      kategoriId: b.kategori_id,
    };
    if (typeof list.addLast === 'function') list.addLast(item);
    else if (typeof list.add === 'function') list.add(item);
  }
  return list;
}

// Hitung total harga seluruh item keranjang (harga x jumlah).
function hitungTotalKeranjang(list) {
  let total = 0;
  for (const item of listKeArray(list)) {
    total += Number(item.harga || 0) * Number(item.jumlah || 0);
  }
  return total;
}

// Tambah produk ke keranjang (atau tambah jumlahnya bila sudah ada),
// lalu catat aktivitas agar bisa dibatalkan.
async function tambahKeKeranjang(pool, userId, produkId, jumlah) {
  const jml = Math.max(1, Math.floor(Number(jumlah) || 1));
  const [produk] = await pool.execute(
    'SELECT id, stok, status_review FROM produk WHERE id = ? AND aktif = 1',
    [produkId]
  );
  if (produk.length === 0) throw new Error('Produk tidak ditemukan atau tidak aktif.');
  // Hanya produk yang sudah disetujui admin yang boleh masuk keranjang.
  if (produk[0].status_review !== 'disetujui') {
    throw new Error('Produk belum disetujui admin sehingga belum bisa dibeli.');
  }
  const [lama] = await pool.execute(
    'SELECT jumlah FROM keranjang_item WHERE user_id = ? AND produk_id = ?',
    [userId, produkId]
  );
  const jumlahSebelumnya = lama.length > 0 ? Number(lama[0].jumlah) : 0;
  if (jumlahSebelumnya + jml > Number(produk[0].stok)) {
    throw new Error('Jumlah melebihi stok yang tersedia.');
  }
  if (jumlahSebelumnya > 0) {
    await pool.execute(
      'UPDATE keranjang_item SET jumlah = jumlah + ? WHERE user_id = ? AND produk_id = ?',
      [jml, userId, produkId]
    );
  } else {
    const [maks] = await pool.execute(
      'SELECT COALESCE(MAX(urutan), 0) AS maks FROM keranjang_item WHERE user_id = ?',
      [userId]
    );
    await pool.execute(
      'INSERT INTO keranjang_item (user_id, produk_id, jumlah, urutan) VALUES (?, ?, ?, ?)',
      [userId, produkId, jml, Number(maks[0].maks) + 1]
    );
  }
  await catatAktivitas(pool, userId, 'tambah_keranjang', {
    produkId: Number(produkId),
    jumlah: jml,
    jumlahSebelumnya,
  });
  return { berhasil: true };
}

// Hapus produk dari keranjang, lalu catat aktivitas agar bisa dibatalkan.
async function hapusDariKeranjang(pool, userId, produkId) {
  const [lama] = await pool.execute(
    'SELECT jumlah, urutan FROM keranjang_item WHERE user_id = ? AND produk_id = ?',
    [userId, produkId]
  );
  if (lama.length === 0) return { berhasil: false, pesan: 'Item tidak ada di keranjang.' };
  const jumlahLama = Number(lama[0].jumlah);
  const urutanLama = Number(lama[0].urutan);
  await pool.execute(
    'DELETE FROM keranjang_item WHERE user_id = ? AND produk_id = ?',
    [userId, produkId]
  );
  await catatAktivitas(pool, userId, 'hapus_keranjang', {
    produkId: Number(produkId),
    jumlah: jumlahLama,
    urutan: urutanLama,
  });
  return { berhasil: true };
}

// Batalkan aktivitas terakhir pengguna (LIFO):
// - tambah_keranjang -> kurangi jumlah (atau hapus bila kembali ke nol)
// - hapus_keranjang  -> kembalikan item dengan jumlah semula
// - edit_produk      -> kembalikan nilai lama produk
// Aktivitas lain (misalnya lihat_produk) tidak bisa dibatalkan.
async function undoTerakhir(pool, userId) {
  const stack = await muatStackAktivitas(pool, userId);
  const kosong = !stack
    || (typeof stack.isEmpty === 'function' ? stack.isEmpty() : stack.size() === 0);
  if (kosong) {
    return { berhasil: false, pesan: 'Tidak ada aksi yang bisa dibatalkan.' };
  }
  const aktivitas = stack.pop();
  const { jenis, payload } = aktivitas;

  if (jenis === 'tambah_keranjang') {
    const kembali = Math.max(0, Number(payload.jumlahSebelumnya || 0));
    if (kembali === 0) {
      await pool.execute(
        'DELETE FROM keranjang_item WHERE user_id = ? AND produk_id = ?',
        [userId, payload.produkId]
      );
    } else {
      await pool.execute(
        'UPDATE keranjang_item SET jumlah = ? WHERE user_id = ? AND produk_id = ?',
        [kembali, userId, payload.produkId]
      );
    }
  } else if (jenis === 'hapus_keranjang') {
    await pool.execute(
      `INSERT INTO keranjang_item (user_id, produk_id, jumlah, urutan)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE jumlah = VALUES(jumlah)`,
      [userId, payload.produkId, Number(payload.jumlah || 1), Number(payload.urutan || 0)]
    );
  } else if (jenis === 'edit_produk') {
    const lama = payload.nilaiLama || {};
    const kolom = [];
    const nilai = [];
    for (const kunci of ['nama', 'deskripsi', 'bahan_bekas', 'harga', 'stok', 'kategori_id', 'foto', 'aktif']) {
      if (lama[kunci] !== undefined) {
        kolom.push(`${kunci} = ?`);
        nilai.push(lama[kunci]);
      }
    }
    if (kolom.length > 0) {
      nilai.push(payload.produkId);
      await pool.execute(`UPDATE produk SET ${kolom.join(', ')} WHERE id = ?`, nilai);
    }
  } else {
    // Aktivitas ini tidak mengubah data, jadi tidak ada yang perlu dibalikkan.
    await pool.execute('UPDATE aktivitas_log SET sudah_dibatalkan = 1 WHERE id = ?', [aktivitas.id]);
    return { berhasil: false, pesan: 'Aksi terakhir tidak bisa dibatalkan.' };
  }

  await pool.execute('UPDATE aktivitas_log SET sudah_dibatalkan = 1 WHERE id = ?', [aktivitas.id]);
  return { berhasil: true, pesan: 'Aksi terakhir berhasil dibatalkan.' };
}

module.exports = {
  muatKeranjang,
  hitungTotalKeranjang,
  tambahKeKeranjang,
  hapusDariKeranjang,
  undoTerakhir,
  listKeArray,
};
