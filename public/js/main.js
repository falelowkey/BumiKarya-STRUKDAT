/* main.js — JavaScript kecil bersama BumiKarya:
   - konfirmasi sebelum hapus/batal (atribut data-konfirmasi),
   - tambah baris item setoran di form setoran baru,
   - tampilkan alamat jemput hanya bila metode "dijemput",
   - format angka dengan pemisah ribuan id-ID. */

(function () {
  'use strict';

  /* Konfirmasi hapus / batal. */
  document.querySelectorAll('[data-konfirmasi]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      if (!window.confirm(el.getAttribute('data-konfirmasi'))) e.preventDefault();
    });
  });

  /* --- Form setoran baru: alamat jemput --- */
  var radiosMetode = document.querySelectorAll('input[name="metode"]');
  var wrapJemput = document.getElementById('wrap-alamat-jemput');
  function aturJemput() {
    if (!wrapJemput) return;
    var dipilih = document.querySelector('input[name="metode"]:checked');
    wrapJemput.classList.toggle('hidden', !dipilih || dipilih.value !== 'dijemput');
  }
  radiosMetode.forEach(function (r) { r.addEventListener('change', aturJemput); });
  aturJemput();

  /* --- Form setoran baru: tambah baris item --- */
  var daftarItem = document.getElementById('daftar-item-setoran');
  var btnTambah = document.getElementById('btn-tambah-item');
  if (daftarItem && btnTambah) {
    btnTambah.addEventListener('click', function () {
      var baris = daftarItem.querySelector('.item-setoran');
      if (!baris) return;
      var indeks = daftarItem.querySelectorAll('.item-setoran').length;
      var salinan = baris.cloneNode(true);
      /* Perbarui nama field ke indeks baru dan kosongkan isinya. */
      salinan.querySelectorAll('select, input').forEach(function (input) {
        input.name = input.name.replace(/items\[\d+\]/, 'items[' + indeks + ']');
        input.value = '';
      });
      /* Tombol hapus baris (tidak ada di baris pertama). */
      var btnHapus = document.createElement('button');
      btnHapus.type = 'button';
      btnHapus.textContent = 'Hapus baris';
      btnHapus.className = 'text-sm text-red-700 font-semibold hover:underline self-center';
      btnHapus.addEventListener('click', function () { salinan.remove(); });
      salinan.appendChild(btnHapus);
      daftarItem.appendChild(salinan);
    });
  }

  /* Format angka: elemen dengan data-format-angka="id-ID" dan data-nilai. */
  document.querySelectorAll('[data-format-angka]').forEach(function (el) {
    var nilai = Number(el.getAttribute('data-nilai') || el.textContent.replace(/[^0-9.-]/g, ''));
    if (!isNaN(nilai)) el.textContent = nilai.toLocaleString('id-ID');
  });
})();
