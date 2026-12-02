/* daftar-pengepul.js — Autocomplete alamat (Nominatim/OSM) + pratinjau peta
   kecil untuk form "Daftar sebagai Pengepul" (/pengepul/daftar).
   Dipakai oleh views/pengepul/daftar.ejs; elemen yang diharapkan:
   - #alamat (input teks), #saran-alamat (wadah daftar saran),
     #lat, #lng (hidden field), #peta-mini (div peta), #info-lokasi. */
(function () {
  'use strict';

  var inputAlamat = document.getElementById('alamat');
  var wadahSaran = document.getElementById('saran-alamat');
  var inputLat = document.getElementById('lat');
  var inputLng = document.getElementById('lng');
  var infoLokasi = document.getElementById('info-lokasi');
  if (!inputAlamat || !wadahSaran || !inputLat || !inputLng) return;

  var map = null;
  var marker = null;

  function setStatus(teks) {
    if (infoLokasi) infoLokasi.textContent = teks;
  }

  /* Pratinjau peta kecil (Leaflet) — ikut bergerak saat alamat dipilih. */
  function siapkanPeta() {
    var el = document.getElementById('peta-mini');
    if (!el || typeof L === 'undefined') return;
    var latAwal = parseFloat(inputLat.value);
    var lngAwal = parseFloat(inputLng.value);
    var pusat = (Number.isFinite(latAwal) && Number.isFinite(lngAwal))
      ? [latAwal, lngAwal] : [-7.3135, 112.7265];
    map = L.map('peta-mini').setView(pusat, 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    if (Number.isFinite(latAwal) && Number.isFinite(lngAwal)) {
      marker = L.marker(pusat).addTo(map);
    }
    /* Klik di peta juga boleh dipakai untuk menandai titik (bila alamat
       tidak ditemukan di pencarian). */
    map.on('click', function (e) {
      tandaiTitik(e.latlng.lat, e.latlng.lng, 'Titik dipilih dari peta.');
    });
  }

  function tandaiTitik(lat, lng, pesan) {
    inputLat.value = Number(lat).toFixed(7);
    inputLng.value = Number(lng).toFixed(7);
    if (map) {
      if (marker) map.removeLayer(marker);
      marker = L.marker([lat, lng]).addTo(map);
      map.setView([lat, lng], 16);
    }
    setStatus(pesan || ('Lokasi ditandai: ' + Number(lat).toFixed(5) + ', ' + Number(lng).toFixed(5) + '.'));
  }

  function tutupSaran() {
    wadahSaran.innerHTML = '';
    wadahSaran.classList.add('hidden');
  }

  var timerCari = null;
  var pencarianTerakhir = 0;

  inputAlamat.addEventListener('input', function () {
    var q = inputAlamat.value.trim();
    /* Alamat diubah manual: lokasi lama tidak lagi berlaku sampai pengguna
       memilih saran (atau menandai titik di peta). */
    inputLat.value = '';
    inputLng.value = '';
    setStatus('');
    if (timerCari) clearTimeout(timerCari);
    if (q.length < 3) { tutupSaran(); return; }
    timerCari = setTimeout(function () {
      var idPencarian = ++pencarianTerakhir;
      var url = 'https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q='
        + encodeURIComponent(q + ', Surabaya, Jawa Timur, Indonesia');
      fetch(url, { headers: { Accept: 'application/json' } })
        .then(function (res) { if (!res.ok) throw new Error('gagal'); return res.json(); })
        .then(function (hasil) {
          if (idPencarian !== pencarianTerakhir) return; // abaikan hasil lama
          if (!hasil || !hasil.length) {
            wadahSaran.innerHTML = '<p class="px-3 py-2 text-sm text-gray-500">Alamat tidak ditemukan. Coba kata kunci lain, atau tandai titik langsung di peta bawah.</p>';
            wadahSaran.classList.remove('hidden');
            return;
          }
          wadahSaran.innerHTML = '';
          hasil.forEach(function (h) {
            var tombol = document.createElement('button');
            tombol.type = 'button';
            tombol.className = 'block w-full text-left px-3 py-2 text-sm hover:bg-daun-50 border-b border-gray-100 last:border-b-0';
            tombol.textContent = h.display_name || '';
            tombol.addEventListener('click', function () {
              inputAlamat.value = h.display_name || '';
              tutupSaran();
              tandaiTitik(Number(h.lat), Number(h.lon), 'Alamat dipilih: ' + (h.display_name || '') + '.');
            });
            wadahSaran.appendChild(tombol);
          });
          wadahSaran.classList.remove('hidden');
        })
        .catch(function () {
          if (idPencarian !== pencarianTerakhir) return;
          wadahSaran.innerHTML = '<p class="px-3 py-2 text-sm text-gray-500">Pencarian alamat gagal dimuat. Periksa koneksi internet, atau tandai titik langsung di peta bawah.</p>';
          wadahSaran.classList.remove('hidden');
        });
    }, 400);
  });

  /* Tutup daftar saran saat klik di luar. */
  document.addEventListener('click', function (e) {
    if (!wadahSaran.contains(e.target) && e.target !== inputAlamat) tutupSaran();
  });

  siapkanPeta();
})();
