/* peta.js — Logika Leaflet untuk halaman peta pengepul (/peta).
   Data disuntik dari EJS ke window sebelum file ini dimuat:
   - window.DATA_PENGEPUL : daftar pengepul {id, nama_usaha/nama, alamat, jam_buka, no_wa, lat, lng, harga[]}
   - window.DATA_NODES / window.DATA_EDGES : titik & jalan (opsional)
   - window.DATA_RUTE : rute awal dari server, bila ada {titik: [[lat,lng],...], jarak_meter, pengepul}
   - window.PETA_PUSAT : pusat peta Ketintang [-7.3135, 112.7265]
   - window.CSRF_TOKEN : token CSRF untuk form "Kirim Pesan" di popup
   Rute dihitung server lewat GET /peta/rute?lat=..&lng=..&pengepul_id=.. */

(function () {
  'use strict';

  if (typeof L === 'undefined') return;
  var el = document.getElementById('peta');
  if (!el) return;

  /* --- Batas wilayah: peta hanya menampilkan Surabaya Selatan. ---
     Pusat default Ketintang [-7.3135, 112.7265], zoom 15. Peta tidak bisa
     digeser atau dizoom keluar dari kotak ini (maxBounds + viscosity 1.0). */
  var pusat = window.PETA_PUSAT || [-7.3135, 112.7265];
  var map = L.map('peta', {
    maxBounds: L.latLngBounds([[-7.36, 112.68], [-7.28, 112.77]]),
    maxBoundsViscosity: 1.0,
    minZoom: 13,
    maxZoom: 18
  }).setView(pusat, 15);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  /* --- Daftar daerah Surabaya Selatan (pilihan di atas peta). ---
     Tiap daerah punya pusat peta + nama wilayah di database (dipakai
     menyaring daftar pengepul, Revisi 4 Pengguna 5 & Admin 4). Daerah
     yang wilayahnya null belum punya pengepul terdaftar di database. */
  var DAERAH = {
    ketintang:   { nama: 'Ketintang',    lat: -7.3135, lng: 112.7265, wilayah: 'ketintang' },
    gayungan:    { nama: 'Gayungan',     lat: -7.3220, lng: 112.7250, wilayah: null },
    wonocolo:    { nama: 'Wonocolo',     lat: -7.3080, lng: 112.7400, wilayah: 'wonocolo' },
    jemursari:   { nama: 'Jemursari',    lat: -7.3227, lng: 112.7387, wilayah: null },
    pagesangan:  { nama: 'Pagesangan',   lat: -7.3341, lng: 112.7106, wilayah: null },
    bendulmerisi:{ nama: 'Bendul Merisi',lat: -7.3088, lng: 112.7422, wilayah: null },
    margorejo:   { nama: 'Margorejo',    lat: -7.3126, lng: 112.7359, wilayah: null }
  };

  var pilihDaerah = document.getElementById('pilih-daerah');
  if (pilihDaerah) {
    pilihDaerah.addEventListener('change', function () {
      var d = DAERAH[pilihDaerah.value];
      if (d) map.setView([d.lat, d.lng], 15);
      saringDaerah(pilihDaerah.value);
    });
  }

  var pengepul = window.DATA_PENGEPUL || [];
  var markerSaya = null;      // marker lokasi pengguna
  var polylineRute = null;    // garis rute yang sedang tampil
  var posisiSaya = null;      // {lat, lng}
  var pengepulTerpilih = null; // pengepul tujuan rute

  /* --- Penanda dibedakan warnanya: lokasi saya BIRU, pengepul HIJAU. ---
     Gaya lingkaran ada di <style> halaman peta (kelas penanda-bulat). */
  var ikonSaya = L.divIcon({
    className: 'penanda-saya',
    html: '<span class="penanda-bulat penanda-biru" title="Lokasi saya"></span>',
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
  var ikonPengepul = L.divIcon({
    className: 'penanda-pengepul',
    html: '<span class="penanda-bulat penanda-hijau" title="Pengepul"></span>',
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });

  /* --- Penanda pengepul --- */
  function isiPopup(pg) {
    var nama = pg.nama_usaha || pg.nama || 'Pengepul';
    var html = '<b>' + nama + '</b><br>' + (pg.alamat || '');
    if (pg.jam_buka) html += '<br>Jam buka: ' + pg.jam_buka;
    if (pg.harga && pg.harga.length) {
      html += '<br><br>Harga per kg:<ul>';
      pg.harga.forEach(function (h) {
        html += '<li>' + (h.nama_kategori || h.kategori || '') + ': Rp ' +
          Number(h.harga_per_kg || 0).toLocaleString('id-ID') + '/kg</li>';
      });
      html += '</ul>';
    }
    if (pg.no_wa) {
      var wa = String(pg.no_wa).replace(/[^0-9]/g, '');
      html += '<br><a href="https://wa.me/' + wa + '" target="_blank" rel="noopener">Hubungi via WhatsApp</a>';
    }
    /* Tombol di bawah popup: "Kirim Pesan" (form POST ke /pesan/pengepul/:id,
       route chat milik subagent A — membuka ruang chat dengan pengepul,
       pesan diketik di dalam ruang chat) dan "Setorkan" (ke form setoran
       baru dengan pengepul ini sudah terpilih). */
    var token = window.CSRF_TOKEN || '';
    html += '<div style="margin-top:10px; display:flex; flex-direction:column; gap:6px;">';
    html += '<form action="/pesan/pengepul/' + pg.id + '" method="POST" style="display:flex;">'
      + '<input type="hidden" name="_csrf" value="' + token + '">'
      + '<button type="submit" style="flex:1; background:#3f7031; color:#fff; border:none; border-radius:6px; padding:6px 10px; font-size:13px; font-weight:600; cursor:pointer;">Kirim Pesan</button>'
      + '</form>';
    html += '<a href="/warga/setoran/baru?pengepul_id=' + pg.id + '"'
      + ' style="display:block; text-align:center; background:#fff; border:1px solid #3f7031; color:#3f7031; border-radius:6px; padding:5px 10px; font-size:13px; font-weight:600; text-decoration:none;">Setorkan</a>';
    html += '</div>';
    return html;
  }

  /* --- Penanda pengepul (disimpan bersama wilayahnya supaya bisa
       disaring mengikuti daerah yang dipilih). --- */
  var markerPengepul = [];
  function normalisasiWilayah(nama) {
    return String(nama || '').toLowerCase().replace(/[^a-z]/g, '');
  }
  pengepul.forEach(function (pg) {
    if (pg.lat == null || pg.lng == null) return;
    var marker = L.marker([Number(pg.lat), Number(pg.lng)], { icon: ikonPengepul }).addTo(map).bindPopup(isiPopup(pg));
    markerPengepul.push({ marker: marker, wilayah: normalisasiWilayah(pg.wilayah_nama) });
  });

  /* Saring penanda + kartu daftar pengepul mengikuti daerah yang dipilih
     (Revisi 4, Pengguna 5 & Admin 4). "Semua daerah" menampilkan
     semuanya; daerah yang belum punya pengepul menampilkan pesan kosong. */
  function saringDaerah(kunci) {
    var d = DAERAH[kunci];
    var semua = (kunci === 'semua' || !d);
    var wilayah = semua ? null : (d.wilayah || '');
    markerPengepul.forEach(function (item) {
      var cocok = semua || (wilayah !== '' && item.wilayah === wilayah);
      if (cocok) { if (!map.hasLayer(item.marker)) item.marker.addTo(map); }
      else if (map.hasLayer(item.marker)) map.removeLayer(item.marker);
    });
    var jumlahTampil = 0;
    document.querySelectorAll('#daftar-pengepul-grid article[data-pengepul-id]').forEach(function (kartu) {
      var cocok = semua || (wilayah !== '' && normalisasiWilayah(kartu.getAttribute('data-wilayah')) === wilayah);
      kartu.style.display = cocok ? '' : 'none';
      if (cocok) jumlahTampil += 1;
    });
    var pesanKosong = document.getElementById('pesan-kosong-daerah');
    if (pesanKosong) pesanKosong.classList.toggle('hidden', jumlahTampil > 0);
  }

  /* --- Gambar rute (polyline) --- */
  function tampilkanRute(rute) {
    if (!rute) return;
    var titik = rute.titik || rute.koordinat || rute.path || [];
    if (!titik.length) return;
    if (polylineRute) map.removeLayer(polylineRute);
    polylineRute = L.polyline(titik, { color: '#3f7031', weight: 5 }).addTo(map);
    map.fitBounds(polylineRute.getBounds().pad(0.2));
    var info = document.getElementById('info-rute');
    if (info) {
      var teks = 'Rute ditampilkan di peta.';
      if (rute.jarak_meter) teks += ' Jarak sekitar ' + Number(rute.jarak_meter).toLocaleString('id-ID') + ' meter.';
      if (rute.nama_pengepul) teks += ' Tujuan: ' + rute.nama_pengepul + '.';
      info.textContent = teks;
    }
  }

  /* Rute awal dari server, bila ada. */
  if (window.DATA_RUTE) tampilkanRute(window.DATA_RUTE);

  function setStatus(teks) {
    var s = document.getElementById('status-peta');
    if (s) s.textContent = teks;
  }

  /* Lokasi pengguna harus di dalam kotak Surabaya Selatan agar peta tetap
     menampilkan daerah tersebut; bila di luar, peta tetap di Ketintang. */
  function diDalamBatas(lat, lng) {
    return lat >= -7.36 && lat <= -7.28 && lng >= 112.68 && lng <= 112.77;
  }

  function pasangMarkerSaya(lat, lng) {
    posisiSaya = { lat: lat, lng: lng };
    if (markerSaya) map.removeLayer(markerSaya);
    markerSaya = L.marker([lat, lng], { icon: ikonSaya }).addTo(map)
      .bindPopup('<b>Lokasimu</b>');
    if (diDalamBatas(lat, lng)) {
      map.setView([lat, lng], 15);
    } else {
      setStatus('Lokasimu di luar Surabaya Selatan, jadi peta tetap menampilkan daerah Ketintang.');
    }
    return markerSaya;
  }

  /* Ambil lokasi pengguna, lalu minta rute ke server. */
  function mintaRute() {
    if (!posisiSaya) { setStatus('Aktifkan lokasi dulu dengan tombol "Cari pengepul terdekat".'); return; }
    if (!pengepulTerpilih) { setStatus('Pilih dulu pengepul tujuan (klik tombol "Tampilkan rute" pada kartu pengepul).'); return; }
    setStatus('Menghitung rute…');
    var url = '/peta/rute?lat=' + encodeURIComponent(posisiSaya.lat) +
      '&lng=' + encodeURIComponent(posisiSaya.lng) +
      '&pengepul_id=' + encodeURIComponent(pengepulTerpilih.id);
    fetch(url)
      .then(function (res) { if (!res.ok) throw new Error('Gagal memuat rute'); return res.json(); })
      .then(function (data) {
        tampilkanRute(data.rute || data);
        setStatus('');
      })
      .catch(function () { setStatus('Rute tidak bisa dimuat. Coba lagi nanti.'); });
  }

  function cariTerdekat() {
    if (!navigator.geolocation) { setStatus('Perambanmu tidak mendukung pelacakan lokasi, jadi peta menampilkan daerah Ketintang.'); return; }
    setStatus('Mencari lokasimu…');
    navigator.geolocation.getCurrentPosition(function (pos) {
      pasangMarkerSaya(pos.coords.latitude, pos.coords.longitude).openPopup();

      /* Pengepul terdekat (jarak garis lurus, sebagai perkiraan awal). */
      var terdekat = null; var jarakTerdekat = Infinity;
      pengepul.forEach(function (pg) {
        if (pg.lat == null || pg.lng == null) return;
        var j = map.distance([posisiSaya.lat, posisiSaya.lng], [Number(pg.lat), Number(pg.lng)]);
        if (j < jarakTerdekat) { jarakTerdekat = j; terdekat = pg; }
      });
      if (terdekat) {
        pengepulTerpilih = terdekat;
        setStatus('Pengepul terdekat: ' + (terdekat.nama_usaha || terdekat.nama) +
          ' (sekitar ' + Math.round(jarakTerdekat).toLocaleString('id-ID') + ' m). Tekan "Tampilkan rute".');
        document.getElementById('btn-rute').disabled = false;
      } else {
        setStatus('Tidak ada pengepul dengan lokasi di peta.');
      }
    }, function () {
      setStatus('Lokasi tidak diketahui: izinkan akses lokasi di peramban bila ingin melihat posisimu di peta.');
    });
  }

  var btnTerdekat = document.getElementById('btn-terdekat');
  if (btnTerdekat) btnTerdekat.addEventListener('click', cariTerdekat);

  var btnRute = document.getElementById('btn-rute');
  if (btnRute) btnRute.addEventListener('click', mintaRute);

  /* Tombol "Tampilkan rute" di tiap kartu pengepul. */
  document.querySelectorAll('.btn-rute-pengepul').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-pengepul-id');
      pengepulTerpilih = pengepul.find(function (pg) { return String(pg.id) === String(id); }) || null;
      if (!pengepulTerpilih) {
        pengepulTerpilih = { id: id, lat: btn.getAttribute('data-lat'), lng: btn.getAttribute('data-lng') };
      }
      if (!posisiSaya) {
        /* Belum ada lokasi: ambil lokasi dulu, lalu minta rute. */
        if (!navigator.geolocation) { setStatus('Perambanmu tidak mendukung pelacakan lokasi, jadi peta menampilkan daerah Ketintang.'); return; }
        setStatus('Mencari lokasimu…');
        navigator.geolocation.getCurrentPosition(function (pos) {
          pasangMarkerSaya(pos.coords.latitude, pos.coords.longitude);
          mintaRute();
        }, function () {
          setStatus('Lokasi tidak diketahui: izinkan akses lokasi di peramban bila ingin melihat posisimu di peta.');
        });
      } else {
        mintaRute();
      }
      document.getElementById('peta').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
})();
