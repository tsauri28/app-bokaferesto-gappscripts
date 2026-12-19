# Kafe Back Office — Jurnal · Stok · HPP · PB1 · Laba Rugi

Aplikasi web untuk back office **kafe / restoran / kantin**: mencatat **omzet harian**, **jurnal umum**,
**stok bahan baku & stok opname**, menghitung **HPP**, **pajak daerah (PB1)**, serta **laporan laba rugi
bulanan dan tahunan** yang bisa diunduh. Berjalan di **Google Apps Script**, datanya disimpan di
**Google Spreadsheet** milik Anda sendiri. Tidak perlu server atau hosting, dan tidak ada biaya.

---

## 1. Gambaran aplikasi

| Menu | Fungsi |
|---|---|
| **Beranda** | Omzet hari ini/bulan ini, laba bulan ini, PB1 terutang, stok menipis + nilai persediaan, grafik omzet 30 hari, bahan di bawah minimum, dan jurnal terbaru. Tombol cepat **Catat Omzet**. |
| **Omzet Harian** | Isi **satu angka per hari** → otomatis menjadi jurnal *Debet Kas/Bank ↔ Kredit Pendapatan*. Ubah bila omzet dikoreksi (tidak pernah dobel). |
| **Jurnal Umum** | Entri multi-baris (akun · debet · kredit) dengan indikator **seimbang ✓**; filter tanggal/sumber/pencarian; modal detail; ubah & batalkan (admin). Jurnal omzet ditandai khusus. |
| **Stok & Opname** | Tab **Stok Opname**: daftar bahan + kolom *Hitung fisik* → selisih otomatis jadi mutasi penyesuaian. Tab **Mutasi Stok**: pembelian & pemakaian (tanggal, jumlah, harga, sumber). Tombol **Tambah Bahan** untuk CRUD bahan. |
| **Laporan** | Periode (ada tombol *Bulan ini* / *Tahun ini*): **Laba rugi** (Pendapatan − HPP − Biaya − PB1), **rekap bulanan**, dan **perhitungan HPP** (persediaan awal + pembelian − akhir) → **CSV** (4 blok) & **Cetak**. |

**Menu akun** (klik avatar inisial di pojok kanan atas):

| Item | Fungsi |
|---|---|
| **Profil saya / Ganti kata sandi / Mode gelap** | Pengaturan akun pribadi. |
| **Bagan Akun** | Daftar akun: kode, nama, jenis (Aset · Kewajiban · Modal · Pendapatan · Biaya). Pendapatan & biaya dipakai laba rugi. |
| **Bahan Baku** | CRUD bahan: satuan, harga beli, stok awal, stok minimum, penyedia. |
| **Pengguna** *(admin)* | Akun admin dan petugas. |
| **Pengaturan** *(admin)* | **Umum**, **Tampilan**, **Data & Backup**, **Log aktivitas**, dan **Sawer** (amplop donasi QRIS untuk pengembang). |
| **Keluar** | Mengakhiri sesi di perangkat ini. |

**Di HP**: menu atas menjadi tombol **☰**, tabel tampil sebagai kartu per baris, baris jurnal menyesuaikan layar.

### Cara kerja yang penting

- **Omzet → jurnal otomatis**: satu angka per hari menghasilkan jurnal seimbang; satu tanggal = satu jurnal omzet.
- **Jurnal wajib seimbang**: server menolak jika total debet ≠ total kredit, atau satu baris terisi debet & kredit sekaligus.
- **Stok bahan dihitung**: stok = stok awal + pembelian − pemakaian (kolom stok tidak pernah diisi manual).
- **Stok opname**: isi *Hitung fisik* → selisih (lebih/kurang) otomatis dicatat sebagai mutasi `opname` dan stok menyesuaikan.
- **HPP** = *Persediaan Awal + Pembelian − Persediaan Akhir*, semua dinilai dengan **harga beli terkini** per bahan.
  Nilainya sama dengan total pemakaian bahan pada periode (konsisten karena memakai harga yang sama).
- **PB1** = persen (default 10%) × pendapatan periode. Atur di Pengaturan › Umum apakah ikut mengurangi laba
  (mis. bila dibayar sendiri) atau hanya ditampilkan sebagai keterangan (mis. dipungut dari pelanggan).
- **Laba rugi** = Pendapatan − HPP − Biaya operasional (−PB1 bila diatur). Sumbernya jurnal, jadi semua
  transaksi yang tidak di-journal tidak masuk laba rugi.

### Tabel di spreadsheet (dibuat otomatis)

| Sheet | Isi |
|---|---|
| `akun` | Bagan akun (kode, nama, jenis) |
| `bahan` | Bahan baku + harga beli + stok awal (stok dihitung) |
| `jurnal` | Kepala jurnal: tanggal, nomor, keterangan, sumber, status |
| `jurnal_line` | Baris jurnal: akun, debet, keterangan |
| `mutasi_bahan` | Pembelian / pemakaian / hasil stok opname |
| `pengguna` | Akun. Sandi disimpan sebagai hash + salt. |
| `pengaturan` | Nama aplikasi, PB1, tema, id logo, **SAWER (QRIS donasi)** |
| `media` | Gambar (logo, sampul) base64, dipotong per 45.000 karakter |
| `log` | Catatan aktivitas pengguna |

> Kelola data **lewat aplikasi**, jangan mengedit spreadsheet langsung. Jangan mengganti nama sheet
> atau judul kolom. Membuka spreadsheet hanya untuk melihat data tetap aman.

### Sawer / amplop donasi pengembang

Aplikasi ini menyertakan **kotak sawer QRIS (TSAURI DIGITAL)** di dua tempat: **langkah terakhir
wizard pemasangan** (layar "Siap dipasang") dan **tab Sawer** pada menu Pengaturan.

- **Klik gambar QR** untuk memperbesarnya di modal — lebih mudah discan (bisa pinch/Ctrl+scroll).
- Ingin mematikannya? Ubah `aktif: false` pada objek `App.sawer` di file `JsHalaman.html`
  (bagian *SAWER / AMPLOP DONASI*).

---

## 2. Instalasi di Google Apps Script (±5 menit)

### Langkah 1: Buat proyek
1. Buka **https://script.google.com** lalu klik **Proyek baru**.
2. Klik judul "Proyek tanpa judul" dan beri nama, misalnya `Kafe Back Office`.

### Langkah 2: Salin file kode
Di panel **File** sebelah kiri, buat file-file berikut lalu tempel isinya (hapus dulu isi bawaannya):

| File di folder ini | Cara membuat di editor | Nama di editor |
|---|---|---|
| `Konfigurasi.gs` | Ganti nama `Code.gs` bawaan, atau klik **＋ › Skrip** | `Konfigurasi` |
| `Inti.gs` | **＋ › Skrip** | `Inti` |
| `Domain.gs` | **＋ › Skrip** | `Domain` |
| `Index.html` | **＋ › HTML** | `Index` |
| `Style.html` | **＋ › HTML** | `Style` |
| `JsInti.html` | **＋ › HTML** | `JsInti` |
| `JsHalaman.html` | **＋ › HTML** | `JsHalaman` |

> Saat membuat file, ketik namanya **tanpa ekstensi**. Editor menambahkan `.gs` / `.html` sendiri.
> Huruf besar-kecil harus sama persis.

### Langkah 3: Manifes (izin akses)
1. Klik ⚙️ **Setelan proyek**, lalu centang **"Tampilkan file manifes 'appsscript.json' di editor"**.
2. Kembali ke **Editor**, buka `appsscript.json`, lalu ganti seluruh isinya dengan file `appsscript.json` dari folder ini.
3. Klik 💾 **Simpan** (Ctrl+S).

Izin yang diminta aplikasi:
- **Spreadsheet**: membuat dan membaca database.
- **Drive**: backup (menyalin spreadsheet), mencari, dan mengganti database.
- **Pemicu skrip**: backup otomatis terjadwal.

### Langkah 4: Deploy sebagai aplikasi web
1. Klik **Terapkan › Deployment baru**.
2. Di ikon ⚙️ pilih jenis **Aplikasi web**.
3. Isi kolomnya:
   - **Jalankan sebagai:** *Saya (email Anda)*
   - **Yang memiliki akses:** *Siapa saja* (pengguna tetap harus login dengan akun aplikasi), atau *Siapa saja yang memiliki Akun Google*.
4. Klik **Terapkan**, lalu **Izinkan akses** dan pilih akun Google Anda.
   - Jika muncul *"Google belum memverifikasi aplikasi ini"*, klik **Lanjutan › Buka Kafe Back Office (tidak aman)**. Ini normal untuk skrip buatan sendiri.
5. Salin **URL aplikasi web** (berakhiran `/exec`).

### Langkah 5: Wizard pemasangan
Buka URL `/exec` tadi. Wizard akan memandu Anda:
1. **Mulai**: ringkasan fitur + **kotak sawer QRIS** (opsional, untuk mendukung pengembang).
2. **Identitas**: nama aplikasi/usaha, lalu pilih *buat spreadsheet baru* (disarankan) atau *pakai spreadsheet kosong*.
3. **Tampilan**: pilih warna tema dan unggah logo (opsional).
4. **Akun admin**: nama, username, dan kata sandi (minimal 8 karakter).
5. **Aturan**: persen PB1, nama pajak, apakah PB1 mengurangi laba, awalan mata uang.
6. **Pasang**: centang *data contoh* bila ingin mencoba dulu (12 akun, 10 bahan, 20 omzet, jurnal, mutasi & opname).

> ⚠️ **Selesaikan wizard segera setelah deploy** agar tidak didahului orang lain. Setelah selesai,
> wizard terkunci otomatis.

---

## 3. Penggunaan sehari-hari

- **Sekali set-up**: menu di avatar › **Bagan Akun** (akun Kas, Bank, Pendapatan, Biaya) dan
  **Bahan Baku** (nama, satuan, harga beli, stok awal, stok minimum).
- **Setiap tutup kasir**: menu **Omzet Harian** › *Catat Omzet* › isi tanggal + jumlah › Simpan.
  Jurnal (Kas ↔ Pendapatan) terbentuk otomatis dan seimbang.
- **Transaksi lain** (sewa, gaji, listrik, ATK): menu **Jurnal Umum** › *Jurnal Baru* ›
  isi baris debet & kredit → indikator **Seimbang ✓** → Simpan. Untuk pembatalan, buka *Detail* (admin).
- **Belanja bahan**: Stok & Opname › tab *Mutasi Stok* › *Catat Pembelian / Pemakaian*.
- **Hitung fisik**: Stok & Opname › tab *Stok Opname* › isi kolom *Hitung fisik* › *Simpan Opname*
  → selisih otomatis jadi penyesuaian dan stok menyesuaikan.
- **Laporan**: menu **Laporan** › pilih periode (atau tombol *Bulan ini* / *Tahun ini*) › *Tampilkan* ›
  **CSV** (laba rugi, rekap bulanan, rincian HPP) atau **Cetak**.
- **PB1**: atur persennya di **Pengaturan › Umum**; hasilnya tampil di Laporan.

## 4. Tampilan: warna, mode gelap, logo

Buka **Pengaturan › Tampilan**:
- Pilih salah satu dari 8 tema siap pakai (Kopi, Laut, Hutan, Senja, Anggur, Grafit, Mawar, Emas), atau atur **warna utama** dan **warna latar** sendiri.
- **Mode tampilan**: Terang, Gelap, atau Ikuti perangkat.
- **Logo**: PNG/SVG transparan paling bagus. Tampil di menu atas dan halaman login.
- **Gambar sampul beranda**: menggantikan ilustrasi bawaan. **Judul** dan **teks sampul** juga bisa diganti.
  Cara cepat: buka **Beranda** sebagai admin, lalu klik **Ubah sampul** di pojok gambar.

## 5. Backup & ganti spreadsheet

Buka **Pengaturan › Data & Backup**:

| Fitur | Penjelasan |
|---|---|
| **Backup sekarang** | Menyalin utuh spreadsheet database ke folder **"<Nama> — Backup"** di Google Drive Anda. |
| **Backup otomatis** | Harian (±01.00) atau setiap Senin. Backup lama melewati batas *simpan N terakhir* dipindah ke Sampah. |
| **Ganti / pulihkan database** | Daftar database & backup di Drive; cari nama atau tempel tautan. Struktur dicek, kolom kurang dilengkapi otomatis. |
| **Buat database baru** | Untuk cabang/periode lain — akun & tampilan ikut disalin, data lama tetap aman. |

Catatan:
- Spreadsheet lama **tidak pernah dihapus** saat Anda mengganti database.
- Setelah database diganti, **semua pengguna lain diminta masuk ulang**.
- Untuk memulihkan: pilih file backup › *Gunakan*, idealnya setelah men-centang *Backup database aktif terlebih dahulu*.

### Darurat: spreadsheet database terhapus
1. Buka editor Apps Script, lalu file `Inti`.
2. Cari baris `var DARURAT_URL = '';` dan isi dengan URL spreadsheet backup.
3. Pilih fungsi **`daruratGantiDatabase`** di toolbar, lalu klik **Jalankan**.
4. Kosongkan lagi `DARURAT_URL`, lalu simpan.

## 6. Memperbarui kode tanpa kehilangan data

1. Tempel kode baru di editor, lalu simpan.
2. Klik **Terapkan › Kelola deployment › ✏️ Edit › Versi: Versi baru › Terapkan**.
3. URL tetap sama dan data aman. Kolom baru ditambahkan otomatis saat aplikasi dipakai pertama kali.
4. Sebelum update besar, buat **Backup sekarang** dulu.

## 7. Batasan & tips

- Nilai persediaan & HPP memakai **harga beli terkini** per bahan (bukan harga rata-rata bergerak) —
  sederhana dan cukup untuk usaha kecil; catat perubahan harga besar di harga beli bahan.
- Omzet harian = satu jurnal per tanggal. Untuk kas banyak transaksi, catat omzet sebagai ringkasan
  harian, dan transaksi besar (sewa, gaji, peralatan) sebagai jurnal manual.
- Batas Google: 10 juta sel per spreadsheet, 50.000 karakter per sel, waktu eksekusi 6 menit per permintaan.
- Setiap aksi tulis dikunci (`LockService`) agar dua pengguna tidak saling menimpa.
- Sesi login berlaku 6 jam. Setelah 5 kali gagal login, akun dikunci selama 5 menit.
- Jurnal & mutasi **tidak pernah dihapus** — batalkan/koreksi agar jejak akuntansi tetap utuh.

## 8. Pemecahan masalah

| Gejala | Solusi |
|---|---|
| Halaman putih / "Gagal memuat" | Pastikan semua file HTML ada dan namanya persis `Index`, `Style`, `JsInti`, `JsHalaman`. |
| "Sheet … tidak ditemukan" | Sheet terhapus/berganti nama. Pakai *Ganti database* › *Lengkapi struktur*, atau pulihkan dari backup. |
| "Tidak bisa login setelah ganti database" | Akun yang berlaku adalah akun di spreadsheet baru. Gunakan *Salin akun saya* saat mengganti database. |
| "Jurnal tidak seimbang: total debet ≠ total kredit" | Samakan total kolom debet dan kredit sebelum menyimpan (lihat indikator Seimbang ✓). |
| "Stok … tidak cukup" saat pemakaian | Stok dihitung dari stok awal + mutasi. Periksa mutasi pemakaian/pembelian sebelumnya, atau perbaiki stok lewat *Stok Opname*. |
| PB1 tidak muncul di laporan | Pastikan ada **pendapatan** (omzet/jurnal akun Pendapatan) pada periode; persen diatur di Pengaturan › Umum. |
| Laba rugi terasa tidak cocok | Pastikan semua transaksi pendapatan/biaya tercatat sebagai **jurnal** — omzet harian otomatis, biaya lain lewat Jurnal Baru. |
| Tab Sawer tidak ada di Pengaturan | Objek `App.sawer` tidak ada atau `aktif: false` di `JsHalaman.html`. |
| Backup otomatis tidak jalan | Simpan ulang jadwal di Pengaturan › Data & Backup, lalu cek menu **Pemicu** (⏰) di editor. |
| "Izin ditolak" ketika backup | Deploy ulang dengan manifes terbaru, lalu buka URL dan izinkan akses Drive. |
| **Izin / permission bermasalah** (galat `access_blocked`, `unauthorized_client`, 403, "Google hasn't verified this app", atau aplikasi berhenti meminta izin) | Lihat langkah **Hapus akses & pasang ulang** di bawah tabel ini. |

### Izin / permission bermasalah — hapus & pasang ulang

Gejala: galat `access_blocked`, `unauthorized_client`, kode **403**, "Google hasn't verified this app", backup/ganti database ditolak, atau aplikasi berhenti meminta izin sama sekali. Biasanya terjadi setelah izin dicabut dari halaman Google, akun berganti, atau deployment lama.

1. Buka **https://myaccount.google.com/connections** dan login dengan **akun Google yang sama** saat deploy.
2. Cari aplikasi/skrip ini (nama project Apps Script Anda) di daftar, lalu klik **Hapus akses** (*Remove access*).
3. Buka lagi URL `/exec` aplikasi dan login. Wizard/deploy akan **meminta izin baru dari awal** (Spreadsheet, Drive, Pemicu skrip) — klik **Izinkan akses** dan pilih akun Anda.
4. Bila muncul halaman "Google belum memverifikasi aplikasi ini", klik **Lanjutan › Buka \<nama aplikasi\> (tidak aman)** — ini normal untuk skrip buatan sendiri.
5. Masih gagal? **Terapkan › Kelola deployment › ✏️ Edit › Versi: Versi baru › Terapkan**, lalu ulangi langkah 3.

> Menghapus akses di myaccount.google.com **tidak menghapus data**: database tetap di Google Spreadsheet Anda. Yang hilang hanya izin skrip, dan izinnya dipasang kembali pada langkah 3.
