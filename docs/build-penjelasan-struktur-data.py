# Generator dokumen "Penjelasan Kode Struktur Data BumiKarya" (.docx).
# Cara pakai:  python3 docs/build-penjelasan-struktur-data.py
# Keluaran:   ~/workspace/your_files/Penjelasan_Kode_Struktur_Data_BumiKarya.docx
# Kode disalin persis (verbatim) dari file aslinya — tidak ada yang diubah.
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

HOME = os.path.expanduser('~')
PROYEK = os.path.join(HOME, 'workspace', 'bumikarya')
KELUARAN = os.path.join(HOME, 'workspace', 'your_files',
                        'Penjelasan_Kode_Struktur_Data_BumiKarya.docx')

doc = Document()
doc.core_properties.title = 'Penjelasan Kode Struktur Data BumiKarya'

# ---- Pengaturan halaman: A4, margin 2 cm -----------------------------------
for section in doc.sections:
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(2.0)
    section.left_margin = Cm(2.0)
    section.right_margin = Cm(2.0)

# ---- Pembantu ----------------------------------------------------------------
def atur_gaya_dasar():
    normal = doc.styles['Normal']
    normal.font.name = 'Calibri'
    normal.font.size = Pt(11)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.15
    for nama, ukuran in (('Heading 1', 16), ('Heading 2', 13), ('Heading 3', 11.5)):
        gaya = doc.styles[nama]
        gaya.font.name = 'Calibri'
        gaya.font.size = Pt(ukuran)
        gaya.font.color.rgb = RGBColor(0x1F, 0x4D, 0x2A)
        gaya.paragraph_format.space_before = Pt(14)
        gaya.paragraph_format.space_after = Pt(6)
        gaya.paragraph_format.keep_with_next = True


def paragraf(teks, gaya=None, tebal=False, miring=False, ukuran=None):
    p = doc.add_paragraph(style=gaya)
    r = p.add_run(teks)
    r.bold = tebal
    r.italic = miring
    if ukuran:
        r.font.size = Pt(ukuran)
    return p


def beri_naungan(paragraph, warna_hex):
    pPr = paragraph._p.get_or_add_pPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), warna_hex)
    pPr.append(shd)


def tambah_kode(path_relativ):
    """Sisipkan isi file kode apa adanya, baris demi baris, huruf Consolas."""
    path = os.path.join(PROYEK, path_relativ)
    with open(path, 'r', encoding='utf-8') as f:
        baris = f.read().split('\n')
    # Hapus baris kosong di akhir file agar tidak ada halaman kosong berlebih.
    while baris and baris[-1] == '':
        baris.pop()
    for isi in baris:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.line_spacing = 1.0
        p.paragraph_format.left_indent = Cm(0.3)
        beri_naungan(p, 'F2F2F2')
        r = p.add_run(isi if isi else ' ')
        r.font.name = 'Consolas'
        r.font.size = Pt(8.5)


def tambah_tabel_operasional(baris_data, header=('Operasi', 'Yang dilakukan', 'Contoh')):
    """baris_data: list (kolom1, kolom2, kolom3)."""
    tabel = doc.add_table(rows=1, cols=3)
    tabel.style = 'Table Grid'
    tabel.alignment = WD_TABLE_ALIGNMENT.CENTER
    header_cells = tabel.rows[0].cells
    for i, teks in enumerate(header):
        header_cells[i].text = ''
        p = header_cells[i].paragraphs[0]
        r = p.add_run(teks)
        r.bold = True
        r.font.size = Pt(10)
    for operasi, penjelasan, contoh in baris_data:
        sel = tabel.add_row().cells
        for i, teks in enumerate((operasi, penjelasan, contoh)):
            sel[i].text = ''
            p = sel[i].paragraphs[0]
            r = p.add_run(teks)
            r.font.size = Pt(10)
            if i == 0:
                r.bold = True
    doc.add_paragraph()


def tambah_daftar_butir(butir):
    for teks in butir:
        doc.add_paragraph(teks, style='List Bullet')


def tambah_daftar_nomor(butir):
    for teks in butir:
        doc.add_paragraph(teks, style='List Number')


atur_gaya_dasar()

# ---- Sampul / judul -----------------------------------------------------------
judul = doc.add_paragraph()
judul.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = judul.add_run('Penjelasan Kode Struktur Data\nBumiKarya')
r.bold = True
r.font.size = Pt(24)
r.font.color.rgb = RGBColor(0x1F, 0x4D, 0x2A)

sub = doc.add_paragraph()
sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = sub.add_run('Kode lengkap 7 konsep yang dipakai di aplikasi, penjelasan tiap operasi,\n'
                'alasan pemilihan, dan cara mengujinya')
r.italic = True
r.font.size = Pt(12)

paragraf('Dokumen ini berisi kode lengkap dari 7 konsep struktur data yang dipakai di aplikasi '
         'BumiKarya — aplikasi bank sampah digital untuk tugas akhir mata kuliah Struktur Data. '
         'Kode di sini disalin persis dari file aslinya, tidak ada yang diubah atau diringkas, '
         'supaya bisa dipakai untuk belajar dan menjelaskan saat presentasi atau sidang.')
paragraf('Penting: istilah-istilah teknis (Stack, Queue, Linked List, Tree, Graph, Rekursif) '
         'hanya ada di kode dan di dokumen ini. Di dalam website BumiKarya sendiri istilah itu '
         'tidak pernah ditampilkan — website tampil murni sebagai website bank sampah biasa.',
         miring=True)

doc.add_heading('Di mana letak kodenya', level=1)
paragraf('Semua file kode ada di dalam zip BumiKarya, di folder proyek. Buka dengan VS Code, '
         'Notepad, atau editor teks apa saja:')
tambah_tabel_operasional([
    ('Stack', 'src/datastructures/Stack.js', '45 baris'),
    ('Queue', 'src/datastructures/Queue.js', '46 baris'),
    ('Linked List', 'src/datastructures/LinkedList.js', '142 baris'),
    ('Tree', 'src/datastructures/Tree.js', '163 baris'),
    ('Graph', 'src/datastructures/Graph.js', '146 baris'),
    ('Rekursif', 'src/utils/recursion.js', '84 baris'),
    ('Koneksi database', 'src/db.js', '32 baris'),
], header=('Konsep', 'File', 'Jumlah baris'))
paragraf('Cara menjalankan tesnya: buka terminal (cmd) di dalam folder BumiKarya, pastikan MySQL '
         'di XAMPP sudah Start, lalu jalankan perintah berikut. Semua tes memakai database '
         'khusus pengujian (bumikarya_test), jadi data demo tidak rusak:')
tambah_kode_dari_teks = None
for perintah in ('npx jest tests/datastructures.test.js   (tes Stack, Queue, Linked List, Tree, Graph)',
                 'npx jest tests/recursion.test.js        (tes fungsi rekursif)',
                 'npx jest                                (semua tes: 143 tes)'):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.left_indent = Cm(0.3)
    beri_naungan(p, 'F2F2F2')
    r = p.add_run(perintah)
    r.font.name = 'Consolas'
    r.font.size = Pt(9.5)

doc.add_heading('Daftar isi', level=1)
for nomor, nama in enumerate((
        'Stack — riwayat aktivitas dan tombol "Batalkan"',
        'Queue — antrean setoran dan antrean review produk',
        'Linked List — keranjang belanja',
        'Rekursif — menelusuri data bertingkat',
        'Tree — kategori dan wilayah hierarkis',
        'Graph — peta rute pengepul',
        'Koneksi database — banyak pengguna sekaligus',
        'Bagaimana ketujuhnya bekerja sama',
        'Pertanyaan yang mungkin ditanyakan saat presentasi'), start=1):
    doc.add_paragraph(f'{nomor}. {nama}')

# =============================================================================
# BAB 1 — STACK
# =============================================================================
doc.add_heading('1. Stack — riwayat aktivitas dan tombol "Batalkan"', level=1)
paragraf('Apa itu. Stack adalah tumpukan data yang bekerja dengan prinsip LIFO '
         '(Last In, First Out): data yang terakhir masuk adalah yang pertama keluar. '
         'Bayangkan tumpukan piring — piring yang paling atas ditaruh terakhir, dan '
         'piring itu juga yang pertama diambil. Di dalam class ini data disimpan di '
         'array privat (#items) yang tidak bisa diubah dari luar class, supaya aturan '
         'tumpukan tidak bisa dirusak oleh kode lain.')
paragraf('Dipakai di mana di BumiKarya.')
tambah_daftar_butir([
    'Riwayat aktivitas (src/services/riwayat.js): setiap aktivitas pengguna dicatat '
    'ke tabel aktivitas_log, lalu dimuat kembali menjadi Stack. Elemen teratas (yang '
    'diambil pertama dengan pop/peek) adalah aktivitas terbaru.',
    'Tombol "Batalkan" di keranjang (src/services/keranjang.js): membatalkan aksi '
    'tambah/hapus item keranjang yang terakhir dilakukan.',
    'Tombol "Batalkan keputusan terakhir" di review produk admin (src/services/moderasi.js): '
    'mengambil keputusan review terakhir dari Stack dan membatalkannya.',
])
paragraf('Kenapa Stack yang dipilih. Tombol "batalkan" harus membatalkan hal yang TERAKHIR '
         'dilakukan dulu — persis aturan LIFO. Kalau memakai array biasa tanpa pembungkus, '
         'siapa pun bisa menambah atau mengambil dari ujung mana saja dan merusak urutan. '
         'Class Stack memberi operasi yang namanya jelas (push/pop) dan menyembunyikan array '
         'internalnya, sehingga hanya operasi tumpukan yang bisa dilakukan.')
doc.add_heading('Operasi-operasi', level=2)
tambah_tabel_operasional([
    ('push(data)', 'Menaruh satu data di puncak tumpukan.', 'push("tambah tas") → tumpukan: ["tambah tas"]'),
    ('pop()', 'Mengambil data dari puncak; null bila kosong.', 'pop() → "tambah tas", tumpukan kembali kosong'),
    ('peek()', 'Mengintip data di puncak TANPA mengambilnya; null bila kosong.', 'peek() → "tambah tas", data tetap ada'),
    ('isEmpty()', 'True bila tumpukan kosong.', 'isEmpty() → true pada tumpukan baru'),
    ('size()', 'Jumlah data dalam tumpukan.', 'size() → 2 setelah dua kali push'),
    ('toArray()', 'Salinan isi tumpukan sebagai array (bawah → puncak), tanpa mengubahnya.', 'toArray() → ["aksi 1", "aksi 2"]'),
])
doc.add_heading('Kodenya — src/datastructures/Stack.js', level=2)
tambah_kode('src/datastructures/Stack.js')
doc.add_heading('Cara menguji / mendemonstrasikan', level=2)
tambah_daftar_nomor([
    'Di aplikasi: masuk sebagai warga1@bumikarya.id, tambah sebuah produk ke keranjang, '
    'lalu tekan tombol "Batalkan" — item yang baru ditambahkan kembali seperti semula.',
    'Di aplikasi (admin): di halaman Review Produk, setujui atau tolak satu produk, lalu '
    'tekan "Batalkan keputusan terakhir" — keputusan itu dibatalkan.',
    'Lewat tes otomatis: npx jest tests/datastructures.test.js -t "Stack" '
    '(tes: tumpukan kosong, push lalu pop mengikuti LIFO, peek tidak menghapus).',
])

# =============================================================================
# BAB 2 — QUEUE
# =============================================================================
doc.add_heading('2. Queue — antrean setoran dan antrean review produk', level=1)
paragraf('Apa itu. Queue adalah antrean data yang bekerja dengan prinsip FIFO '
         '(First In, First Out): data yang pertama masuk adalah yang pertama keluar. '
         'Bayangkan antrean di kasir — orang yang datang paling dulu dilayani paling dulu. '
         'Sama seperti Stack, data disimpan di array privat (#items) dan hanya bisa '
         'diakses lewat operasi antrean.')
paragraf('Dipakai di mana di BumiKarya.')
tambah_daftar_butir([
    'Antrean setoran barang bekas (src/services/antrean.js): setiap setoran ke satu '
    'pengepul mendapat nomor antrean ("Anda antrean ke-3"). Nomor ini disimpan di kolom '
    'nomor_antrean pada tabel setoran, sehingga urutannya tidak hilang saat server restart.',
    'Antrean review produk (src/services/moderasi.js): produk yang diajukan penjual '
    'masuk antrean review; produk yang diajukan duluan direview duluan oleh admin.',
    'Antrean pesanan kerajinan yang diproses penjual.',
])
paragraf('Kenapa Queue yang dipilih. Antrean butuh keadilan urutan: yang datang dulu '
         'dilayani dulu, tidak boleh ada yang menyalip. FIFO menjamin hal itu. Class Queue '
         'menyembunyikan array internalnya, sehingga tidak ada kode yang bisa mengambil '
         'data dari tengah antrean dan merusak keadilan urutan.')
doc.add_heading('Operasi-operasi', level=2)
tambah_tabel_operasional([
    ('enqueue(data)', 'Menaruh satu data di ujung BELAKANG antrean.', 'enqueue("setoran A") → antrean: ["setoran A"]'),
    ('dequeue()', 'Mengambil data dari ujung DEPAN antrean; null bila kosong.', 'dequeue() → "setoran A"'),
    ('front()', 'Mengintip data paling depan TANPA mengambilnya; null bila kosong.', 'front() → "setoran A", antrean tetap'),
    ('isEmpty()', 'True bila antrean kosong.', 'isEmpty() → true pada antrean baru'),
    ('size()', 'Jumlah data dalam antrean.', 'size() → 3 setelah tiga kali enqueue'),
    ('toArray()', 'Salinan isi antrean sebagai array (depan → belakang), tanpa mengubahnya.', 'toArray() → ["A", "B", "C"]'),
])
doc.add_heading('Kodenya — src/datastructures/Queue.js', level=2)
tambah_kode('src/datastructures/Queue.js')
doc.add_heading('Cara menguji / mendemonstrasikan', level=2)
tambah_daftar_nomor([
    'Di aplikasi: masuk sebagai warga1@bumikarya.id, buat dua setoran ke pengepul yang '
    'sama — nomor antreannya berurutan (mis. antrean ke-1 lalu ke-2).',
    'Di aplikasi (admin): ajukan dua produk dari toko, buka halaman Review Produk — '
    'produk yang diajukan duluan tampil paling atas untuk direview.',
    'Lewat tes otomatis: npx jest tests/datastructures.test.js -t "Queue" '
    '(tes: antrean kosong, enqueue lalu dequeue mengikuti FIFO, front tidak menghapus).',
])

# =============================================================================
# BAB 3 — LINKED LIST
# =============================================================================
doc.add_heading('3. Linked List — keranjang belanja', level=1)
paragraf('Apa itu. Linked List adalah rantai simpul (Node). Setiap simpul menyimpan satu '
         'data dan satu penunjuk (next) ke simpul berikutnya. Tidak seperti array yang '
         'datanya bersebelahan di memori, simpul linked list bisa tersebar — yang penting '
         'rantainya tersambung dari simpul pertama (head) sampai simpul terakhir (next-nya null). '
         'Karena itu menambah atau menghapus data di tengah list tidak perlu menggeser '
         'semua elemen lain seperti pada array.')
paragraf('Dipakai di mana di BumiKarya.')
tambah_daftar_butir([
    'Keranjang belanja (src/services/keranjang.js): keranjang pengguna dimuat dari database '
    'menjadi LinkedList, terurut berdasarkan kolom urutan pada tabel keranjang_item. '
    'Tambah produk, hapus produk, dan ubah jumlah semuanya dikerjakan lewat operasi list, '
    'lalu hasilnya ditulis kembali ke database.',
    'Daftar item setoran: jenis-jenis barang dalam satu setoran juga dikelola sebagai list.',
])
paragraf('Kenapa Linked List yang dipilih. Isi keranjang berubah-ubah: produk ditambah, '
         'dihapus dari tengah, jumlahnya diubah, urutannya disisipkan. Linked list cocok '
         'untuk data yang dinamis seperti ini — hapus satu simpul cukup dengan memutus '
         'sambungan next-nya, tanpa menggeser elemen lain. Operasi traverse dipakai untuk '
         'menelusuri semua item dan menghitung total harga keranjang.')
doc.add_heading('Operasi-operasi', level=2)
tambah_tabel_operasional([
    ('addFirst(data)', 'Menambah data di AWAL list.', 'addFirst("tas") → head = "tas"'),
    ('addLast(data)', 'Menambah data di AKHIR list.', 'addLast("pot") → ..."tas" → "pot"'),
    ('insertAt(index, data)', 'Menyisipkan data pada posisi index (0 = paling awal). False bila index di luar jangkauan.', 'insertAt(1, "vas") → ..."tas" → "vas" → "pot"'),
    ('remove(nilai/predikat)', 'Menghapus simpul pertama yang cocok (dibandingkan dengan === atau fungsi). True bila ada yang dihapus.', 'remove("pot") → "pot" hilang dari rantai'),
    ('find(predikat)', 'Mencari data pertama yang cocok; null bila tidak ada.', 'find(d => d.nama === "tas") → data tas'),
    ('update(predikat, dataBaru)', 'Mengganti data pertama yang cocok; false bila tidak ditemukan.', 'update(..., jumlah 3) → jumlah berubah'),
    ('traverse(callback)', 'Menjalankan callback untuk SETIAP data, dari awal sampai akhir list.', 'traverse(d => total += d.harga * d.jumlah)'),
    ('size', 'Jumlah simpul (properti, dibaca seperti list.size).', 'list.size → 3'),
    ('toArray()', 'Isi list sebagai array (awal → akhir), tanpa mengubah list.', 'toArray() → ["tas", "vas", "pot"]'),
])
doc.add_heading('Kodenya — src/datastructures/LinkedList.js', level=2)
tambah_kode('src/datastructures/LinkedList.js')
doc.add_heading('Cara menguji / mendemonstrasikan', level=2)
tambah_daftar_nomor([
    'Di aplikasi: masuk sebagai warga1@bumikarya.id, tambah 3 produk ke keranjang, hapus '
    'satu produk dari tengah, ubah jumlah produk lain — total harga di keranjang berubah '
    'dengan benar dan urutan produk tetap terjaga.',
    'Lewat tes otomatis: npx jest tests/datastructures.test.js -t "LinkedList" '
    '(tes: addFirst/addLast menjaga urutan, insertAt di awal/tengah/akhir, remove, find, '
    'update, traverse mengunjungi semua data berurutan).',
])

# =============================================================================
# BAB 4 — REKURSIF
# =============================================================================
doc.add_heading('4. Rekursif — menelusuri data bertingkat', level=1)
paragraf('Apa itu. Rekursif adalah cara menulis fungsi yang memanggil dirinya sendiri '
         'untuk menyelesaikan masalah yang lebih kecil. Setiap fungsi rekursif punya dua '
         'bagian: base case (kondisi berhenti — masalah sudah sekecil mungkin) dan langkah '
         'rekursif (memanggil diri sendiri dengan masalah yang lebih kecil). Tanpa base '
         'case, fungsi akan memanggil dirinya selamanya.')
paragraf('Dipakai di mana di BumiKarya (file src/utils/recursion.js).')
tambah_daftar_butir([
    'hitungProdukPerKategori — menghitung jumlah produk di sebuah kategori BESERTA semua '
    'kategori turunannya. Dipakai di halaman katalog (src/routes/publik.js).',
    'renderMenuKategori — membuat menu kategori bertingkat sebagai HTML <ul>/<li>. '
    'Dipakai di halaman admin (src/routes/admin.js).',
    'buatBreadcrumb — membuat jalur nama dari akar sampai ke satu kategori, contohnya '
    '["Plastik", "Botol", "Botol PET"].',
    'totalBeratPerKategoriInduk — menghitung total berat barang bekas (kg) per kategori '
    'induk beserta turunannya.',
])
paragraf('Kenapa rekursif yang dipilih. Data kategori dan wilayah bertingkat seperti pohon '
         'dan kedalamannya tidak tetap — bisa 2 tingkat, bisa 4 tingkat. Perulangan biasa '
         '(for/while) sulit menulisnya karena tidak tahu berapa tingkat yang harus diulang. '
         'Rekursi mengikuti bentuk pohon secara alami: kerjakan simpul ini, lalu panggil '
         'diri sendiri untuk setiap anaknya.')
paragraf('Catatan jujur: dari 4 fungsi di atas, yang dipakai langsung oleh halaman website '
         'adalah hitungProdukPerKategori dan renderMenuKategori. Dua fungsi lainnya '
         '(buatBreadcrumb dan totalBeratPerKategoriInduk) sudah dibuat dan diuji lewat tes '
         'otomatis, tetapi belum dipakai oleh halaman mana pun. Jangan mengaku keduanya '
         'sudah tampil di website.')
doc.add_heading('Operasi-operasi', level=2)
tambah_tabel_operasional([
    ('hitungProdukPerKategori(node, petaJumlah)', 'Total produk di subtree yang berakar di node. Base case: node null → 0; node tanpa anak → jumlahnya sendiri.', 'Kategori "Plastik" berisi 5 produk langsung + 3 dari turunan → 8'),
    ('buatBreadcrumb(node, petaParent)', 'Array nama dari akar ke node. Base case: node tanpa induk (akar) → [nama node].', '["Plastik", "Botol", "Botol PET"]'),
    ('renderMenuKategori(node, kedalaman)', 'Menu bertingkat sebagai string HTML <ul>/<li>. Base case: node null → string kosong; node tanpa anak → <li> tanpa <ul>.', '<li>Plastik<ul><li>Botol…</li></ul></li>'),
    ('totalBeratPerKategoriInduk(node, petaBerat)', 'Total kg di subtree yang berakar di node. Base case: node null → 0.', 'Kategori "Kardus" → 12,5 kg termasuk turunannya'),
    ('escapeHtml(teks)', 'Fungsi pembantu (bukan rekursif): mengamankan karakter HTML agar nama kategori tidak merusak tampilan.', '"a & b" → "a &amp; b"'),
])
doc.add_heading('Kodenya — src/utils/recursion.js', level=2)
tambah_kode('src/utils/recursion.js')
doc.add_heading('Cara menguji / mendemonstrasikan', level=2)
tambah_daftar_nomor([
    'Di aplikasi: buka halaman Katalog — angka jumlah produk pada kategori induk sudah '
    'termasuk produk dari kategori turunannya (contoh: kategori "Plastik" menghitung juga '
    'produk di "Botol" dan "Botol PET").',
    'Lewat tes otomatis: npx jest tests/recursion.test.js.',
])

# =============================================================================
# BAB 5 — TREE
# =============================================================================
doc.add_heading('5. Tree — kategori dan wilayah hierarkis', level=1)
paragraf('Apa itu. Tree (pohon) adalah struktur data hierarkis: ada satu akar (root), '
         'setiap simpul (TreeNode) menyimpan satu nilai dan daftar anak-anaknya (children). '
         'Bayangkan silsilah keluarga atau folder di komputer — satu induk bisa punya '
         'banyak anak, dan setiap anak bisa punya anak lagi. Berbeda dengan Linked List '
         'yang lurus satu arah, Tree bercabang.')
paragraf('Dipakai di mana di BumiKarya.')
tambah_daftar_butir([
    'Kategori bertingkat (src/services/pohon.js): contoh Plastik → Botol → Botol PET. '
    'Data kategori dibaca dari tabel kategori (kolom parent_id) lalu dibangun menjadi '
    'pohon di memori lewat Tree.fromRows().',
    'Hierarki wilayah (src/services/pohon.js): Surabaya → Wonocolo → Ketintang, dari '
    'tabel wilayah dengan cara yang sama.',
    'Pohon dipakai juga oleh fungsi rekursif pada Bab 4 dan oleh dropdown kategori di '
    'halaman Katalog.',
])
paragraf('Kenapa Tree yang dipilih. Kategori dan wilayah memang berbentuk hierarki — '
         'hubungan induk-anak adalah inti datanya. Tree menyimpan hubungan itu secara '
         'langsung, sehingga mencari satu kategori, menampilkan semua turunannya, atau '
         'menunjukkan jalur dari akar sampai ke satu kategori menjadi mudah. Array datar '
         'tidak bisa menyimpan hubungan induk-anak ini.')
doc.add_heading('Operasi-operasi', level=2)
tambah_tabel_operasional([
    ('search(value)', 'Mencari simpul berdasarkan nilai (preorder, rekursif); null bila tidak ditemukan.', 'search("Botol PET") → simpul Botol PET'),
    ('insert(parentValue, value)', 'Menambah nilai baru sebagai anak dari parentValue. False bila induk tidak ditemukan.', 'insert("Botol", "Botol PET")'),
    ('remove(value)', 'Menghapus simpul beserta seluruh turunannya. Menghapus akar mengosongkan pohon.', 'remove("Botol") → "Botol" dan "Botol PET" hilang'),
    ('traversePreorder(callback)', 'Menelusuri simpul dulu, baru anak-anaknya (rekursif).', 'Plastik, Botol, Botol PET, Kardus, …'),
    ('traverseLevelOrder(callback)', 'Menelusuri baris demi baris, dari akar ke bawah (memakai antrean).', 'Plastik, Kardus, Botol, Botol PET, …'),
    ('getPath(value)', 'Jalur dari akar sampai simpul bernilai value, sebagai array. Null bila tidak ditemukan.', 'getPath("Botol PET") → ["Plastik", "Botol", "Botol PET"]'),
    ('getDepth()', 'Tinggi pohon (jumlah tingkat). Pohon kosong = 0, satu simpul = 1.', 'getDepth() → 3 untuk Plastik → Botol → Botol PET'),
    ('Tree.fromRows(rows)', 'Membangun pohon dari baris database {id, parent_id, nama}. Baris parent_id null menjadi akar.', 'fromRows(baris kategori) → pohon kategori'),
])
doc.add_heading('Kodenya — src/datastructures/Tree.js', level=2)
tambah_kode('src/datastructures/Tree.js')
doc.add_heading('Cara menguji / mendemonstrasikan', level=2)
tambah_daftar_nomor([
    'Di aplikasi: buka halaman Katalog — dropdown Kategori menampilkan kategori berjenjang '
    '(kategori anak berada di bawah induknya). Pilih kategori induk, mis. "Plastik" — '
    'produk yang tampil termasuk produk dari kategori turunannya.',
    'Lewat tes otomatis: npx jest tests/datastructures.test.js -t "Tree".',
])

# =============================================================================
# BAB 6 — GRAPH
# =============================================================================
doc.add_heading('6. Graph — peta rute pengepul', level=1)
paragraf('Apa itu. Graph adalah kumpulan simpul (node) yang dihubungkan oleh sisi (edge). '
         'Di BumiKarya graph disimpan sebagai adjacency list: sebuah Map yang memetakan '
         'setiap id simpul ke Map tetangganya beserta jaraknya. Sisi di sini berbobot — '
         'bobotnya adalah jarak jalan dalam meter. Bayangkan peta jalan: persimpangan dan '
         'lokasi adalah simpul, jalan di antaranya adalah sisi, dan panjang jalan adalah '
         'bobotnya.')
paragraf('Dipakai di mana di BumiKarya.')
tambah_daftar_butir([
    'Peta pengepul (src/services/peta.js): simpul adalah titik lokasi (pengepul dan '
    'persimpangan jalan), sisi adalah jalan dengan bobot jarak (meter). Data dimuat dari '
    'tabel lokasi_node dan lokasi_edge saat server start.',
    'Fitur "pengepul terdekat" memakai dijkstra: menghitung jarak terpendek dari lokasi '
    'pengguna ke semua pengepul.',
    'Fitur "rute ke pengepul" memakai shortestPath: jalurnya digambar sebagai garis '
    '(polyline) di peta Leaflet.',
    'Fitur "pengepul dalam jangkauan N langkah" memakai bfs (Breadth-First Search).',
])
paragraf('Kenapa Graph yang dipilih. Jalan dan lokasi membentuk jaringan — bukan garis '
         'lurus dan bukan hierarki. Untuk mencari pengepul terdekat atau rute terpendek, '
         'aplikasi harus bisa menelusuri jaringan jalan dan membandingkan jarak. Graph '
         'dengan algoritma Dijkstra adalah cara yang tepat untuk itu. Adjacency list '
         'dipakai (bukan matriks) karena titik lokasinya sedikit dan tiap titik hanya '
         'terhubung ke sedikit tetangga — hemat memori dan tetangga sebuah simpul langsung '
         'didapat tanpa memindai semua pasangan titik.')
paragraf('Catatan jujur: bfs hanya diuji lewat tes otomatis dan belum dipakai oleh halaman '
         'peta — fitur "pengepul dalam jangkauan N langkah" belum dipasang di tampilan. '
         'Yang dipakai di peta adalah dijkstra dan shortestPath.')
doc.add_heading('Operasi-operasi', level=2)
tambah_tabel_operasional([
    ('addNode(id, data)', 'Menambah simpul baru beserta datanya (nama, lat, lng). Bila id sudah ada, datanya diperbarui.', 'addNode(1, {nama: "Pengepul A", lat: -7.31, lng: 112.72})'),
    ('addEdge(dari, ke, jarak, duaArah=true)', 'Menambah sisi berbobot. Default dua arah (jalan bisa dilalui bolak-balik). False bila jarak tidak valid.', 'addEdge(1, 2, 350) → jalan 350 m antara titik 1 dan 2'),
    ('removeEdge(dari, ke)', 'Menghapus sisi (dan sisi baliknya bila dua arah). True bila ada yang dihapus.', 'removeEdge(1, 2)'),
    ('neighbors(id)', 'Daftar tetangga sebuah simpul: [{id, jarak}, ...]. Simpul tidak ada → array kosong.', 'neighbors(1) → [{id: 2, jarak: 350}]'),
    ('bfs(mulai)', 'Breadth-First Search: simpul yang terjangkau dari "mulai", urut sesuai kunjungan BFS.', 'bfs(1) → [1, 2, 3]'),
    ('dijkstra(mulai)', 'Jarak terpendek dari "mulai" ke semua simpul + simpul sebelumnya di jalur terpendek.', 'dijkstra(lokasiSaya).jarak.get(pengepulA) → 1200 (meter)'),
    ('shortestPath(dari, ke)', 'Jalur terpendek {jalur: [id, ...], jarakTotal} atau null bila tidak terhubung.', 'shortestPath(1, 5) → {jalur: [1, 3, 5], jarakTotal: 900}'),
])
doc.add_heading('Kodenya — src/datastructures/Graph.js', level=2)
tambah_kode('src/datastructures/Graph.js')
doc.add_heading('Cara menguji / mendemonstrasikan', level=2)
tambah_daftar_nomor([
    'Di aplikasi: buka halaman Peta Pengepul, izinkan browser memakai lokasi Anda, lalu '
    'coba fitur "Cari pengepul terdekat" dan "Tampilkan rute" — garis rute tergambar di peta.',
    'Lewat tes otomatis: npx jest tests/datastructures.test.js -t "Graph" '
    '(tes: bfs, dijkstra, shortestPath, termasuk kasus simpul tidak terhubung).',
])

# =============================================================================
# BAB 7 — KONEKSI DATABASE (MULTI-USER)
# =============================================================================
doc.add_heading('7. Koneksi database — banyak pengguna sekaligus', level=1)
paragraf('Apa itu. Aplikasi memakai satu pool koneksi MySQL (mysql2/promise) yang dipakai '
         'bersama oleh semua pengguna — warga, pengepul, dan admin — secara bersamaan. '
         'Pool berarti kumpulan koneksi yang sudah dibuka dan siap dipakai: saat ada '
         'request masuk, aplikasi meminjam satu koneksi dari pool, menjalankan query, lalu '
         'mengembalikannya. Tanpa pool, setiap request harus membuka koneksi baru (lambat) '
         'atau berebut satu koneksi (macet saat banyak pengguna).')
paragraf('Dipakai di mana di BumiKarya.')
tambah_daftar_butir([
    'Semua route dan service memakai pool yang sama (file src/db.js di-require oleh '
    'lebih dari 12 file, antara lain semua route warga, admin, pengepul, pesan, '
    'notifikasi, dan semua service poin, peta, keranjang, moderasi).',
    'Semua query memakai prepared statement (placeholder "?") lewat pool.execute — '
    'input pengguna tidak pernah dirangkai langsung ke string SQL, sehingga aman dari '
    'serangan SQL injection.',
    'Operasi uang (checkout, pencairan dana) dibungkus transaksi database supaya tidak '
    'setengah-setengah: pencairan memakai SELECT ... FOR UPDATE agar pencairan ganda '
    'ditolak (sudah dites).',
    'Data struktur data ikut tersimpan di database: riwayat Stack di tabel aktivitas_log, '
    'nomor antrean Queue di kolom nomor_antrean tabel setoran, urutan Linked List di '
    'kolom urutan tabel keranjang_item/setoran_item, pohon kategori di kolom parent_id, '
    'dan graph peta di tabel lokasi_node/lokasi_edge. Karena itu urutan dan riwayat '
    'tidak hilang saat server dimatikan.',
])
paragraf('Kenapa cara ini yang dipilih. Tiga alasan: (1) banyak pengguna bersamaan — pool '
         'dengan 10 koneksi membuat request tidak antre lama; (2) keamanan — prepared '
         'statement memisahkan perintah SQL dari data pengguna; (3) ketahanan data — '
         'charset utf8mb4 menyimpan karakter Indonesia dengan benar, dan transaksi '
         'menjamin uang tidak tercatat setengah-setengah.')
doc.add_heading('Operasi-operasi', level=2)
tambah_tabel_operasional([
    ('mysql.createPool({...})', 'Membuat pool: host, port, user, password, database, charset utf8mb4, connectionLimit 10, queueLimit 0 (request menunggu bila semua koneksi sibuk).', 'Pool dipakai bersama semua route/service'),
    ('query(sql, params)', 'Menjalankan prepared statement dan mengembalikan baris hasilnya.', 'query("SELECT * FROM produk WHERE id = ?", [5])'),
    ('querySatu(sql, params)', 'Seperti query, tetapi mengambil satu baris saja (atau null bila tidak ada).', 'querySatu("SELECT * FROM users WHERE email = ?", [email])'),
])
doc.add_heading('Kodenya — src/db.js', level=2)
tambah_kode('src/db.js')
doc.add_heading('Cara menguji / mendemonstrasikan', level=2)
tambah_daftar_nomor([
    'Di aplikasi: login sebagai 3 peran sekaligus (admin, warga, pengepul) di jendela '
    'browser yang berbeda — ketiganya bisa memakai aplikasi bersamaan tanpa saling menunggu.',
    'Di phpMyAdmin: buka tabel aktivitas_log, setoran, keranjang_item, lokasi_node — '
    'lihat bahwa urutan Stack, nomor antrean Queue, urutan Linked List, dan graph peta '
    'semuanya tersimpan sebagai baris data.',
    'Lewat tes otomatis: npx jest — tes memakai database pengujian bumikarya_test '
    'dengan pool yang sama.',
])

# =============================================================================
# BAB 8 — BAGAIMANA KETUJUHNYA BEKERJA SAMA
# =============================================================================
doc.add_heading('8. Bagaimana ketujuhnya bekerja sama', level=1)
paragraf('Ketujuh konsep ini bukan tujuh potong kode yang terpisah — mereka saling terhubung '
         'di dalam satu alur aplikasi:')
tambah_daftar_nomor([
    'Pengguna membuka Peta (Graph): lokasi dan jalan dimuat dari database (lokasi_node, '
    'lokasi_edge) menjadi Graph; dijkstra mencari pengepul terdekat dan shortestPath '
    'menggambar rute.',
    'Pengguna setor barang ke pengepul (Queue): setorannya masuk antrean dan mendapat '
    'nomor antrean yang disimpan di tabel setoran.',
    'Pengguna belanja (Linked List + Stack): produk dimasukkan ke keranjang (LinkedList); '
    'setiap aksi dicatat ke riwayat (Stack) sehingga bisa dibatalkan.',
    'Penjual mengajukan produk (Queue + Tree): produk masuk antrean review (Queue); '
    'kategorinya dipilih dari pohon kategori (Tree) dan dihitung dengan fungsi rekursif.',
    'Admin mereview (Queue + Stack): produk direview sesuai urutan antrean; keputusan '
    'terakhir bisa dibatalkan (Stack).',
    'Semua langkah di atas membaca dan menulis database yang sama lewat satu pool koneksi '
    '(db.js), sehingga warga, pengepul, dan admin bisa memakai aplikasi bersamaan.',
])

# =============================================================================
# BAB 9 — PERTANYAAN YANG MUNGKIN DITANYAKAN SAAT PRESENTASI
# =============================================================================
doc.add_heading('9. Pertanyaan yang mungkin ditanyakan saat presentasi', level=1)
tambah_daftar_butir([
    '"Kenapa Stack dan Queue tidak ditulis dengan array biasa saja?" — Class membungkus '
    'array supaya aturannya terjaga: Stack hanya boleh push/pop, Queue hanya boleh '
    'enqueue/dequeue. Array internalnya privat (#items), jadi tidak ada kode lain yang '
    'bisa mengambil data dari tengah tumpukan atau antrean dan merusak urutannya.',
    '"Kenapa keranjang memakai Linked List, bukan array?" — Isi keranjang berubah-ubah: '
    'tambah, hapus dari tengah, ubah jumlah, sisip urutan. Di linked list, menghapus '
    'satu simpul cukup memutus sambungan next-nya tanpa menggeser elemen lain. Urutan '
    'disimpan juga di kolom urutan pada tabel keranjang_item.',
    '"Kenapa menghitung produk kategori memakai rekursi, bukan perulangan?" — Kategori '
    'bertingkat dan kedalamannya tidak tetap (bisa 2 tingkat, bisa 4). Rekursi mengikuti '
    'bentuk pohon: kerjakan simpul ini, lalu panggil diri sendiri untuk setiap anaknya. '
    'Base case-nya adalah simpul kosong atau simpul tanpa anak.',
    '"Kenapa Graph memakai adjacency list (Map), bukan matriks?" — Titik lokasinya '
    'sedikit (belasan node) dan tiap titik hanya terhubung ke sedikit tetangga. Adjacency '
    'list hemat memori, dan tetangga sebuah simpul langsung didapat tanpa memindai semua '
    'pasangan titik.',
    '"Apa yang terjadi kalau dua pengguna checkout atau mencairkan dana bersamaan?" — '
    'Operasi uang dibungkus transaksi database. Pencairan memakai SELECT ... FOR UPDATE, '
    'jadi pencairan kedua untuk dana yang sama ditolak. Ini sudah dites (tes pencairan ganda).',
    '"BFS katanya ada, tapi kenapa tidak ada di peta?" — Jujur saja: bfs sudah dibuat dan '
    'diuji lewat tes otomatis, tetapi fitur "pengepul dalam jangkauan N langkah" belum '
    'dipasang di tampilan peta. Yang dipakai di peta adalah dijkstra dan shortestPath.',
    '"Di mana buktinya struktur data ini benar-benar dipakai, bukan sekadar pajangan?" — '
    'Tiap bab di dokumen ini mencantumkan file pemakainya (mis. src/services/keranjang.js '
    'memakai LinkedList, src/services/peta.js memakai Graph). Buktinya bisa ditunjukkan '
    'langsung: jalankan npx jest (143 tes lolos) dan coba fiturnya di aplikasi.',
])

paragraf('Dokumen ini disusun dari kode asli proyek BumiKarya (folder src/datastructures/, '
         'src/utils/recursion.js, src/db.js). Penjelasan lengkap tiap konsep beserta cara '
         'mengujinya juga ada di docs/STRUKTUR_DATA.md di dalam zip.', miring=True)

# ---- Footer: nama dokumen + nomor halaman ------------------------------------
for section in doc.sections:
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run('Penjelasan Kode Struktur Data — BumiKarya  |  Halaman ')
    r.font.size = Pt(9)
    r.font.color.rgb = RGBColor(0x66, 0x66, 0x66)
    fld = OxmlElement('w:fldSimple')
    fld.set(qn('w:instr'), 'PAGE')
    p._p.append(fld)

doc.save(KELUARAN)
print('Tersimpan:', KELUARAN)
