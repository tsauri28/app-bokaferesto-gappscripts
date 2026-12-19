/**
 * ============================================================
 *  KONFIGURASI APLIKASI — KAFE / RESTORAN / KANTIN (BACK OFFICE)
 *  jurnal umum · stok opname bahan baku · HPP · pajak daerah/PB1 · laba rugi
 *
 *  ATURAN PENTING (Apps Script memuat file satu per satu):
 *  - Isi file ini HANYA literal (objek/array/string/angka).
 *  - Jangan memanggil fungsi dari file lain di tingkat atas file.
 * ============================================================
 */

var APP = {
  kode: 'kafeback',            // huruf kecil + angka saja. Penanda database & backup di Drive.
  nama: 'Kafe Back Office',    // nama bawaan (bisa diganti di wizard / Pengaturan)
  tagline: 'Jurnal · Stok · HPP · PB1 · Laba Rugi',
  versi: '1.0.0',
  ikon: 'cup',                 // ikon bawaan bila logo belum diunggah (lihat ICON di JsInti)
  tema: { primer: '#6f4e37', latar: '#e6dccf', mode: 'terang' },
  hero: {
    judul: 'Omzet rapi, laba jelas',
    lead: 'Catat omzet harian, jurnal umum, stok bahan baku, HPP, dan pajak daerah (PB1) — laporan laba rugi bulanan dan tahunan siap diunduh kapan saja.'
  },
  // Kartu ringkasan di langkah pertama wizard
  fitur: [
    ['Omzet harian 1 klik', 'Isi satu angka per hari — langsung menjadi jurnal (Kas ↔ Pendapatan).'],
    ['Jurnal umum', 'Entri multi-baris dengan pengecekan debet = kredit otomatis.'],
    ['Stok & HPP', 'Pembelian, pemakaian, stok opname, dan HPP periode otomatis.'],
    ['PB1 & laba rugi', 'Pajak daerah dihitung dari omzet; laba rugi bulanan & tahunan.']
  ],
  contoh: 'Isi dengan data contoh (12 akun, 10 bahan, 20 omzet, jurnal, mutasi & opname)'
};

/**
 * MODUL = tabel master yang otomatis punya halaman daftar + formulir (CRUD).
 * Tipe field: teks, paragraf, angka, uang, tanggal, pilihan, ref, gambar, email, telepon, ya_tidak
 * Opsi field: wajib, unik, maks, min, max, awal, opsi, ref, kunci (hanya diisi saat tambah),
 *             baca (tidak pernah diisi dari formulir), ket (petunjuk), penuh (lebar penuh)
 */
var MODUL = {
  akun: {
    label: 'Bagan Akun', tunggal: 'Akun',
    idKolom: 'id_akun', idPrefix: 'AKN', idPad: 3,
    judul: 'nama', tampilan: 'tabel',
    field: [
      { k: 'kode', l: 'Kode akun', t: 'teks', wajib: 1, unik: 1, maks: 12, ket: 'mis. 1001, 4001.' },
      { k: 'nama', l: 'Nama akun', t: 'teks', wajib: 1, maks: 80 },
      { k: 'jenis', l: 'Jenis', t: 'pilihan', opsi: [['aset', 'Aset'], ['kewajiban', 'Kewajiban'], ['modal', 'Modal'], ['pendapatan', 'Pendapatan'], ['biaya', 'Biaya']], awal: 'aset', ket: 'Pendapatan & biaya dipakai menghitung laba rugi.' },
      { k: 'status', l: 'Status', t: 'pilihan', opsi: [['aktif', 'Aktif'], ['nonaktif', 'Nonaktif']], awal: 'aktif' },
      { k: 'catatan', l: 'Catatan', t: 'paragraf', penuh: 1 }
    ],
    kolomDaftar: ['kode', 'nama', 'jenis', 'status'],
    cari: ['kode', 'nama'],
    filter: ['jenis', 'status'],
    dipakai: [{ tabel: 'jurnal_line', kolom: 'id_akun', pesan: 'Akun ini sudah dipakai di jurnal, jadi tidak bisa dihapus — riwayat jurnalnya harus tetap utuh. Ubah statusnya menjadi Nonaktif saja.' }]
  },

  bahan: {
    label: 'Bahan Baku', tunggal: 'Bahan Baku',
    idKolom: 'id_bahan', idPrefix: 'BHN', idPad: 3,
    judul: 'nama', tampilan: 'tabel',
    field: [
      { k: 'nama', l: 'Nama bahan', t: 'teks', wajib: 1, unik: 1, maks: 80, ket: 'mis. Kopi arabika, Gula pasir, Cup 16oz.' },
      { k: 'satuan', l: 'Satuan', t: 'pilihan', opsi: [['kg', 'kg'], ['pcs', 'pcs'], ['liter', 'liter'], ['bungkus', 'bungkus'], ['dus', 'dus'], ['butir', 'butir'], ['ikat', 'ikat']], awal: 'pcs' },
      { k: 'harga_beli', l: 'Harga beli per satuan', t: 'uang', wajib: 1, min: 0, ket: 'Dipakai menilai persediaan & HPP (harga terkini).' },
      { k: 'stok_awal', l: 'Stok awal', t: 'angka', kunci: 1, awal: 0, min: 0, ket: 'Hanya diisi saat menambah. Stok selanjutnya dihitung dari pembelian/pemakaian/opname.' },
      { k: 'stok', l: 'Stok sekarang', t: 'angka', baca: 1, ket: 'Dihitung otomatis dari mutasi bahan.' },
      { k: 'stok_minimum', l: 'Stok minimum', t: 'angka', min: 0, awal: 0, ket: 'Beranda memberi peringatan bila stok di bawah angka ini.' },
      { k: 'penyedia', l: 'Penyedia / supplier', t: 'teks', maks: 80 },
      { k: 'status', l: 'Status', t: 'pilihan', opsi: [['aktif', 'Aktif'], ['nonaktif', 'Nonaktif']], awal: 'aktif' }
    ],
    kolomDaftar: ['nama', 'satuan', 'harga_beli', 'stok', 'stok_minimum', 'penyedia'],
    cari: ['nama', 'penyedia'],
    filter: ['satuan', 'status'],
    dipakai: [{ tabel: 'mutasi_bahan', kolom: 'id_bahan', pesan: 'Bahan ini sudah punya riwayat mutasi, jadi tidak bisa dihapus — kartu stoknya harus tetap utuh. Ubah statusnya menjadi Nonaktif saja.' }]
  }
};

/**
 * Tabel tambahan TANPA halaman CRUD otomatis.
 * Tanda '*' = kolom teks (ID, tanggal, nomor) agar tidak diubah format oleh Sheets.
 * Total debet/kredit jurnal DIHITUNG dari jurnal_line — tidak pernah disimpan.
 */
var SKEMA_EXTRA = {
  jurnal: ['id_jurnal*', 'tanggal*', 'no_jurnal*', 'keterangan', 'sumber', 'status', 'oleh', 'dibuat_pada*'],
  jurnal_line: ['id_line*', 'id_jurnal*', 'id_akun*', 'nama_akun', 'debet', 'kredit', 'keterangan'],
  mutasi_bahan: ['id_mutasi*', 'tanggal*', 'id_bahan*', 'nama_bahan', 'jenis', 'jumlah', 'harga', 'nilai', 'sumber', 'keterangan', 'petugas', 'dibuat_pada*']
};

/**
 * Pengaturan khusus aplikasi. Tampil di wizard (langkah "Aturan") dan menu Pengaturan > Umum.
 * Tipe: teks, angka, uang, pilihan, ya_tidak
 */
var PENGATURAN_APP = [
  { k: 'persen_pb1', l: 'Persen pajak daerah (PB1)', t: 'angka', awal: '10', min: 0, max: 100, ket: 'Dihitung dari pendapatan pada periode. Sesuaikan dengan peraturan daerah setempat.' },
  { k: 'nama_pajak', l: 'Nama pajak', t: 'teks', awal: 'PB1', maks: 40, ket: 'mis. PB1, PBJ, Pajak Restoran.' },
  { k: 'pb1_dalam_laba', l: 'Pajak ikut mengurangi laba', t: 'pilihan', awal: 'tidak', opsi: [['tidak', 'Tidak — hanya ditampilkan sebagai keterangan'], ['ya', 'Ya — dihitung sebagai beban dalam laba rugi']], ket: 'Pilih Ya bila pajak itu dibayar sendiri oleh usaha (bukan dipungut dari pelanggan).' },
  { k: 'satuan_uang', l: 'Awalan mata uang', t: 'teks', awal: 'Rp', maks: 6 }
];

/**
 * Menu atas. [kunci, label, ikon, 'admin' (opsional)]
 * kunci = nama MODUL (halaman CRUD otomatis) atau nama halaman kustom di JsHalaman (App.halaman.<kunci>).
 * 'pengguna' dan 'pengaturan' sudah disediakan inti.
 */
var MENU = [
  ['beranda', 'Beranda', 'home'],
  ['omzet', 'Omzet Harian', 'wallet'],
  ['jurnal', 'Jurnal Umum', 'swap'],
  ['stok', 'Stok & Opname', 'box'],
  ['laporan', 'Laporan', 'chart']
];

/**
 * Menu akun: dropdown saat avatar di pojok kanan atas diklik. [kunci, label, ikon, 'admin' (opsional)]
 * Master (bagan akun & bahan baku) ditaruh di sini agar menu atas tetap lega.
 */
var MENU_AKUN = [
  ['profil', 'Profil saya', 'user'],
  ['sandi', 'Ganti kata sandi', 'key'],
  ['mode', 'Mode gelap', 'moon'],
  ['-'],
  ['akun', 'Bagan Akun', 'db'],
  ['bahan', 'Bahan Baku', 'tag'],
  ['pengguna', 'Pengguna', 'users', 'admin'],
  ['pengaturan', 'Pengaturan', 'gear', 'admin'],
  ['-'],
  ['keluar', 'Keluar', 'out']
];
