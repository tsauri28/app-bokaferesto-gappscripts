/**
 * ============================================================
 *  LOGIKA DOMAIN — Kafe / Restoran / Kantin (Back Office)
 *  jurnal umum · omzet harian · stok opname · HPP · PB1 · laba rugi
 *  - HANDLER_DOMAIN : aksi API (dashboard, omzet, jurnal, mutasi, opname, HPP, laporan)
 *  - HOOK           : stok bahan dihitung dari mutasi (tidak disimpan)
 *  - isiContoh()    : data contoh untuk wizard
 *  Semua handler menerima (p, s): p = parameter dari UI, s = sesi {u, n, r}.
 *  Tandai tulis:1 untuk aksi yang mengubah data (dikunci LockService),
 *  admin:1 untuk aksi khusus admin.
 *
 *  PRINSIP:
 *  · Jurnal adalah satu-satunya sumber pendapatan & biaya — setiap baris wajib
 *    seimbang (total debet = total kredit) dan divalidasi di server.
 *  · Stok bahan, HPP, PB1, dan laba rugi DIHITUNG dari data — tidak pernah disimpan.
 *  · Omzet harian = satu angka per hari yang otomatis menjadi jurnal.
 * ============================================================
 */

var HANDLER_DOMAIN = {
  dashboard:      { fn: aksiDashboard_ },
  omzet_simpan:   { fn: aksiOmzetSimpan_, tulis: 1 },
  omzet_list:     { fn: aksiOmzetList_ },
  jurnal_list:    { fn: aksiJurnalList_ },
  jurnal_simpan:  { fn: aksiJurnalSimpan_, tulis: 1 },
  jurnal_batal:   { fn: aksiJurnalBatal_, tulis: 1, admin: 1 },
  mutasi_list:    { fn: aksiMutasiList_ },
  mutasi_simpan:  { fn: aksiMutasiSimpan_, tulis: 1 },
  opname_simpan:  { fn: aksiOpnameSimpan_, tulis: 1 },
  hpp:            { fn: aksiHpp_ },
  laporan:        { fn: aksiLaporan_ }
};

var HOOK = {
  /** Stok bahan = stok awal + pembelian − pemakaian (mutasi batal tidak dihitung). */
  bahan: {
    daftar: function (rows) {
      var stok = {};
      rows.forEach(function (r) { stok[String(r.id_bahan)] = num_(r.stok_awal); });
      all_('mutasi_bahan').forEach(function (m) {
        var id = String(m.id_bahan);
        if (!(id in stok)) return;
        stok[id] += (String(m.jenis) === 'masuk' ? 1 : -1) * num_(m.jumlah);
      });
      rows.forEach(function (r) { r.stok = Math.round(stok[String(r.id_bahan)] * 1000) / 1000; });
      return rows;
    }
  }
};

var JENIS_AKUN = { aset: 'Aset', kewajiban: 'Kewajiban', modal: 'Modal', pendapatan: 'Pendapatan', biaya: 'Biaya' };
var SUMBER_JURNAL = { omzet: 'Omzet harian', manual: 'Entri manual' };
var JENIS_MUTASI = { masuk: 'Masuk', keluar: 'Keluar' };
var SUMBER_MUTASI = { pembelian: 'Pembelian', pemakaian: 'Pemakaian', opname: 'Stok opname', lainnya: 'Lainnya' };

/* ============================================================
 *  Util domain
 * ============================================================ */
function petaAkun_() {
  var o = {};
  all_('akun').forEach(function (r) { o[String(r.id_akun)] = r; });
  return o;
}
function petaBahan_() {
  var o = {};
  all_('bahan').forEach(function (r) { o[String(r.id_bahan)] = r; });
  return o;
}

/**
 * Stok terkini sebuah bahan — DIHITUNG dari stok awal + seluruh mutasi.
 * Penting: kolom `stok` di sheet selalu kosong (diisi HOOK saat data_list),
 * jadi domain tidak boleh membacanya langsung.
 */
function stokBahan_(idBahan) {
  var b = petaBahan_()[String(idBahan)];
  if (!b) return 0;
  var s = num_(b.stok_awal);
  all_('mutasi_bahan').forEach(function (m) {
    if (String(m.id_bahan) !== String(idBahan)) return;
    s += (String(m.jenis) === 'masuk' ? 1 : -1) * num_(m.jumlah);
  });
  return Math.round(s * 1000) / 1000;
}

/**
 * Tulis ulang SATU baris dengan SEMUA kolomnya diisi ulang lalu timpa `ubah`.
 * Penting: update_ inti hanya mengamankan kolom patch; kolom lain yang diawali "=" bisa
 * merusak penulisan (lihat references/qa.md). Dengan menyalin seluruh baris, tiap sel
 * melewati pengaman aman_().
 */
function tulisUlang_(t, idcol, id, row, ubah) {
  var patch = {};
  Object.keys(row).forEach(function (k) { if (k !== idcol) patch[k] = row[k]; });
  Object.keys(ubah || {}).forEach(function (k) { patch[k] = ubah[k]; });
  update_(t, idcol, id, patch);
}

function validTanggal_(s, pesan) {
  var t = String(s || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new Error((pesan || 'Tanggal') + ' tidak valid.');
  return t;
}

function linesJurnal_(idJurnal) {
  return all_('jurnal_line').filter(function (l) { return String(l.id_jurnal) === String(idJurnal); })
    .map(function (l) {
      return {
        id_line: String(l.id_line || ''), id_akun: String(l.id_akun || ''),
        nama_akun: String(l.nama_akun || ''), debet: num_(l.debet), kredit: num_(l.kredit),
        keterangan: String(l.keterangan || '')
      };
    });
}

/** Gabungkan jurnal + barisnya (total debet/kredit dihitung, bukan disimpan). */
function gabungJurnal_(filter) {
  var A = petaAkun_();
  return all_('jurnal').filter(filter || function () { return true; }).map(function (j) {
    var lines = linesJurnal_(j.id_jurnal);
    var debet = sum_(lines, function (l) { return l.debet; });
    var kredit = sum_(lines, function (l) { return l.kredit; });
    lines.forEach(function (l) { l.jenis_akun = JENIS_AKUN[(A[l.id_akun] || {}).jenis] || '—'; });
    return {
      id_jurnal: String(j.id_jurnal || ''), tanggal: String(j.tanggal || ''),
      no_jurnal: String(j.no_jurnal || ''), keterangan: String(j.keterangan || ''),
      sumber: String(j.sumber || 'manual'), label_sumber: SUMBER_JURNAL[String(j.sumber)] || 'Manual',
      status: String(j.status || 'aktif'), oleh: String(j.oleh || ''),
      debet: debet, kredit: kredit, seimbang: debet === kredit, baris: lines
    };
  });
}

function noJurnalBaru_() {
  var max = 0;
  all_('jurnal').forEach(function (j) {
    var m = String(j.no_jurnal).match(/^JRL-(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  var n = String(max + 1);
  while (n.length < 5) n = '0' + n;
  return 'JRL-' + n;
}

/* ============================================================
 *  OMZET HARIAN → otomatis menjadi jurnal (Kas ↔ Pendapatan)
 * ============================================================ */
function aksiOmzetSimpan_(p, s) {
  var tanggal = validTanggal_(p.tanggal || hariIni_(), 'Tanggal');
  if (tanggal > hariIni_()) throw new Error('Tanggal omzet tidak boleh di masa depan.');
  var jumlah = Math.round(num_(p.jumlah));
  if (!(jumlah > 0)) throw new Error('Jumlah omzet harus lebih dari nol.');

  var A = petaAkun_();
  var akunKas = A[String(p.id_akun_kas || '')];
  var akunPendapatan = A[String(p.id_akun_pendapatan || '')];
  if (!akunKas) throw new Error('Akun kas/bank belum dipilih.');
  if (akunKas.jenis !== 'aset') throw new Error('Akun "' + akunKas.nama + '" bukan jenis Aset.');
  if (!akunPendapatan) throw new Error('Akun pendapatan belum dipilih.');
  if (akunPendapatan.jenis !== 'pendapatan') throw new Error('Akun "' + akunPendapatan.nama + '" bukan jenis Pendapatan.');

  var keterangan = String(p.keterangan || '').trim().slice(0, 150) || ('Penjualan harian ' + tanggal);
  var lines = [
    { id_akun: String(akunKas.id_akun), nama_akun: String(akunKas.nama), debet: jumlah, kredit: 0, keterangan: 'Penerimaan omzet' },
    { id_akun: String(akunPendapatan.id_akun), nama_akun: String(akunPendapatan.nama), debet: 0, kredit: jumlah, keterangan: keterangan }
  ];

  var lama = all_('jurnal').filter(function (j) {
    return String(j.sumber) === 'omzet' && String(j.tanggal) === tanggal && String(j.status) !== 'batal';
  })[0];

  if (lama) {
    tulisUlang_('jurnal', 'id_jurnal', String(lama.id_jurnal), lama, { keterangan: keterangan });
    all_('jurnal_line').filter(function (l) { return String(l.id_jurnal) === String(lama.id_jurnal); })
      .forEach(function (l) { remove_('jurnal_line', 'id_line', String(l.id_line)); });
    var genL = nextId_('jurnal_line', 'id_line', 'JLN', 7);
    insertMany_('jurnal_line', lines.map(function (l, i) {
      l.id_line = genL.make(i + 1); l.id_jurnal = String(lama.id_jurnal); return l;
    }));
    log_(s.u, 'omzet_ubah', tanggal + ' · ' + jumlah);
    return { id_jurnal: String(lama.id_jurnal), no_jurnal: String(lama.no_jurnal), jumlah: jumlah, diubah: true };
  }

  var id = nextId_('jurnal', 'id_jurnal', 'JRN', 6).make(1);
  insert_('jurnal', {
    id_jurnal: id, tanggal: tanggal, no_jurnal: 'OMZ-' + tanggal.replace(/-/g, ''),
    keterangan: keterangan, sumber: 'omzet', status: 'aktif', oleh: s.u, dibuat_pada: sekarang_()
  });
  var gen = nextId_('jurnal_line', 'id_line', 'JLN', 7);
  insertMany_('jurnal_line', lines.map(function (l, i) { l.id_line = gen.make(i + 1); l.id_jurnal = id; return l; }));
  log_(s.u, 'omzet', tanggal + ' · ' + jumlah);
  return { id_jurnal: id, no_jurnal: 'OMZ-' + tanggal.replace(/-/g, ''), jumlah: jumlah, diubah: false };
}

function aksiOmzetList_(p, s) {
  var dari = String(p.dari || ''), sampai = String(p.sampai || '');
  var rows = gabungJurnal_(function (j) {
    if (j.sumber !== 'omzet' || j.status === 'batal') return false;
    if (dari && j.tanggal < dari) return false;
    if (sampai && j.tanggal > sampai) return false;
    return true;
  }).map(function (j) {
    return {
      id_jurnal: j.id_jurnal, tanggal: j.tanggal, no_jurnal: j.no_jurnal, keterangan: j.keterangan,
      jumlah: j.kredit, baris: j.baris
    };
  });
  rows.sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0; });
  var bulan = hariIni_().slice(0, 7);
  return {
    rows: rows,
    total: sum_(rows, function (r) { return r.jumlah; }),
    bulan_ini: sum_(rows.filter(function (r) { return r.tanggal.slice(0, 7) === bulan; }), function (r) { return r.jumlah; })
  };
}

/* ============================================================
 *  JURNAL UMUM (multi-baris, wajib seimbang)
 * ============================================================ */
function aksiJurnalList_(p, s) {
  var dari = String(p.dari || ''), sampai = String(p.sampai || '');
  var q = String(p.q || '').toLowerCase();
  var rows = gabungJurnal_(function (j) {
    if (dari && j.tanggal < dari) return false;
    if (sampai && j.tanggal > sampai) return false;
    if (p.sumber && j.sumber !== p.sumber) return false;
    if (q && [j.no_jurnal, j.keterangan, j.baris.map(function (l) { return l.nama_akun; }).join(' ')].join(' ').toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  rows.sort(function (a, b) {
    if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
    return a.no_jurnal < b.no_jurnal ? 1 : -1;
  });
  return rows.slice(0, 300);
}

function aksiJurnalSimpan_(p, s) {
  var tanggal = validTanggal_(p.tanggal || '', 'Tanggal');
  if (tanggal > hariIni_()) throw new Error('Tanggal jurnal tidak boleh di masa depan.');
  var A = petaAkun_();
  var keterangan = String(p.keterangan || '').trim().slice(0, 200);

  var baris = (p.lines || []).filter(function (l) {
    return l && l.id_akun && (num_(l.debet) > 0 || num_(l.kredit) > 0);
  }).map(function (l) {
    var a = A[String(l.id_akun)];
    if (!a) throw new Error('Akun tidak ditemukan.');
    if (String(a.status) === 'nonaktif') throw new Error('Akun "' + a.nama + '" sedang nonaktif.');
    var d = Math.round(num_(l.debet)), k = Math.round(num_(l.kredit));
    if (d < 0 || k < 0) throw new Error('Nilai debet/kredit tidak valid.');
    if (d > 0 && k > 0) throw new Error('Baris "' + a.nama + '": debet dan kredit tidak boleh terisi dua-duanya.');
    return {
      id_akun: String(a.id_akun), nama_akun: String(a.nama), debet: d, kredit: k,
      keterangan: String(l.keterangan || '').trim().slice(0, 120)
    };
  });
  if (!baris.length) throw new Error('Jurnal minimal memiliki satu baris akun.');
  var totalD = sum_(baris, function (l) { return l.debet; });
  var totalK = sum_(baris, function (l) { return l.kredit; });
  if (!(totalD > 0)) throw new Error('Total debet harus lebih dari nol.');
  if (totalD !== totalK) {
    throw new Error('Jurnal tidak seimbang: total debet ' + totalD + ' ≠ total kredit ' + totalK + '. Samakan dulu nilainya.');
  }

  var id = String(p.id_jurnal || '');
  if (id) {
    var lama = all_('jurnal').filter(function (x) { return String(x.id_jurnal) === id; })[0];
    if (!lama) throw new Error('Jurnal tidak ditemukan.');
    if (String(lama.status) === 'batal') throw new Error('Jurnal yang sudah dibatalkan tidak bisa diubah.');
    if (String(lama.sumber) === 'omzet') throw new Error('Jurnal omzet diubah lewat menu Omzet Harian, bukan di sini.');
    tulisUlang_('jurnal', 'id_jurnal', id, lama, { tanggal: tanggal, keterangan: keterangan });
    all_('jurnal_line').filter(function (l) { return String(l.id_jurnal) === id; })
      .forEach(function (l) { remove_('jurnal_line', 'id_line', String(l.id_line)); });
    var genU = nextId_('jurnal_line', 'id_line', 'JLN', 7);
    insertMany_('jurnal_line', baris.map(function (l, i) { l.id_line = genU.make(i + 1); l.id_jurnal = id; return l; }));
    log_(s.u, 'jurnal_ubah', id + ' · ' + totalD);
    return { id_jurnal: id, debet: totalD, kredit: totalK };
  }

  var baru = nextId_('jurnal', 'id_jurnal', 'JRN', 6).make(1);
  var no = noJurnalBaru_();
  insert_('jurnal', {
    id_jurnal: baru, tanggal: tanggal, no_jurnal: no, keterangan: keterangan,
    sumber: 'manual', status: 'aktif', oleh: s.u, dibuat_pada: sekarang_()
  });
  var gen = nextId_('jurnal_line', 'id_line', 'JLN', 7);
  insertMany_('jurnal_line', baris.map(function (l, i) { l.id_line = gen.make(i + 1); l.id_jurnal = baru; return l; }));
  log_(s.u, 'jurnal_baru', no + ' · ' + totalD);
  return { id_jurnal: baru, no_jurnal: no, debet: totalD, kredit: totalK };
}

function aksiJurnalBatal_(p, s) {
  var j = all_('jurnal').filter(function (x) { return String(x.id_jurnal) === String(p.id_jurnal); })[0];
  if (!j) throw new Error('Jurnal tidak ditemukan.');
  if (String(j.status) === 'batal') throw new Error('Jurnal ini sudah dibatalkan.');
  tulisUlang_('jurnal', 'id_jurnal', String(j.id_jurnal), j, { status: 'batal' });
  log_(s.u, 'jurnal_batal', String(j.no_jurnal));
  return { id_jurnal: String(j.id_jurnal), status: 'batal' };
}

/* ============================================================
 *  STOK BAHAN: pembelian / pemakaian / stok opname
 * ============================================================ */
function aksiMutasiList_(p, s) {
  var dari = String(p.dari || ''), sampai = String(p.sampai || '');
  var rows = all_('mutasi_bahan').filter(function (m) {
    if (dari && String(m.tanggal) < dari) return false;
    if (sampai && String(m.tanggal) > sampai) return false;
    if (p.id_bahan && String(m.id_bahan) !== String(p.id_bahan)) return false;
    if (p.sumber && String(m.sumber) !== p.sumber) return false;
    return true;
  }).map(function (m) {
    return {
      id_mutasi: String(m.id_mutasi || ''), tanggal: String(m.tanggal || ''),
      id_bahan: String(m.id_bahan || ''), nama_bahan: String(m.nama_bahan || ''),
      jenis: String(m.jenis || 'masuk'), jumlah: num_(m.jumlah), harga: num_(m.harga), nilai: num_(m.nilai),
      sumber: String(m.sumber || 'lainnya'), label_sumber: SUMBER_MUTASI[String(m.sumber)] || 'Lainnya',
      keterangan: String(m.keterangan || ''), petugas: String(m.petugas || '')
    };
  });
  rows.sort(function (a, b) {
    if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
    return a.id_mutasi < b.id_mutasi ? 1 : -1;
  });
  return rows.slice(0, 400);
}

function aksiMutasiSimpan_(p, s) {
  var tanggal = validTanggal_(p.tanggal || '', 'Tanggal');
  if (tanggal > hariIni_()) throw new Error('Tanggal mutasi tidak boleh di masa depan.');
  var jenis = String(p.jenis || '');
  if (jenis !== 'masuk' && jenis !== 'keluar') throw new Error('Jenis mutasi tidak valid (masuk/keluar).');
  var sumber = String(p.sumber || 'lainnya');
  if (!(sumber in SUMBER_MUTASI)) throw new Error('Sumber mutasi tidak dikenal.');
  var b = petaBahan_()[String(p.id_bahan || '')];
  if (!b) throw new Error('Bahan baku tidak ditemukan.');
  if (String(b.status) === 'nonaktif') throw new Error('Bahan "' + b.nama + '" sedang nonaktif.');
  var jumlah = Number(p.jumlah);
  if (!isFinite(jumlah) || jumlah <= 0) throw new Error('Jumlah harus lebih dari nol.');
  var stok = stokBahan_(b.id_bahan);
  if (jenis === 'keluar' && jumlah > stok) {
    throw new Error('Stok "' + b.nama + '" tidak cukup (tersedia ' + stok + ' ' + b.satuan + ').');
  }
  var harga = p.harga === undefined || p.harga === '' || p.harga === null ? num_(b.harga_beli) : Math.round(num_(p.harga));
  if (harga < 0) throw new Error('Harga tidak valid.');

  var id = nextId_('mutasi_bahan', 'id_mutasi', 'MTB', 6).make(1);
  insert_('mutasi_bahan', {
    id_mutasi: id, tanggal: tanggal, id_bahan: String(b.id_bahan), nama_bahan: String(b.nama),
    jenis: jenis, jumlah: jumlah, harga: harga, nilai: Math.round(harga * jumlah),
    sumber: sumber, keterangan: String(p.keterangan || '').trim().slice(0, 150),
    petugas: s.u, dibuat_pada: sekarang_()
  });
  var stokBaru = Math.round((stok + (jenis === 'masuk' ? jumlah : -jumlah)) * 1000) / 1000;
  log_(s.u, 'mutasi_' + jenis, String(b.nama) + ' · ' + jumlah + ' · ' + sumber);
  return { id_mutasi: id, stok_baru: stokBaru };
}

/** Stok opname: fisik vs buku → selisih otomatis jadi mutasi penyesuaian. */
function aksiOpnameSimpan_(p, s) {
  var tanggal = validTanggal_(p.tanggal || hariIni_(), 'Tanggal');
  if (tanggal > hariIni_()) throw new Error('Tanggal opname tidak boleh di masa depan.');
  var rows = p.rows || [];
  if (!rows.length) throw new Error('Belum ada hasil hitung fisik yang dikirim.');
  var B = petaBahan_();
  var diperiksa = 0, disesuaikan = 0, naik = 0, turun = 0, gen = nextId_('mutasi_bahan', 'id_mutasi', 'MTB', 6), urut = 0;

  rows.forEach(function (r) {
    var b = B[String(r.id_bahan || '')];
    if (!b) throw new Error('Bahan tidak ditemukan.');
    var fisik = Number(r.stok_fisik);
    if (!isFinite(fisik) || fisik < 0) throw new Error('Stok fisik "' + b.nama + '" tidak valid.');
    diperiksa++;
    var buku = stokBahan_(b.id_bahan);
    var selisih = Math.round((fisik - buku) * 1000) / 1000;
    if (selisih === 0) return;
    var jumlah = Math.abs(selisih);
    insert_('mutasi_bahan', {
      id_mutasi: gen.make(++urut), tanggal: tanggal, id_bahan: String(b.id_bahan), nama_bahan: String(b.nama),
      jenis: selisih > 0 ? 'masuk' : 'keluar', jumlah: jumlah, harga: num_(b.harga_beli),
      nilai: Math.round(num_(b.harga_beli) * jumlah), sumber: 'opname',
      keterangan: 'Opname ' + tanggal + ': buku ' + buku + ' → fisik ' + fisik,
      petugas: s.u, dibuat_pada: sekarang_()
    });
    disesuaikan++;
    if (selisih > 0) naik += jumlah; else turun += jumlah;
  });
  log_(s.u, 'opname', tanggal + ' · ' + diperiksa + ' bahan · ' + disesuaikan + ' disesuaikan');
  return { diperiksa: diperiksa, disesuaikan: disesuaikan, naik: naik, turun: turun };
}

/* ============================================================
 *  HPP (Harga Pokok Penjualan) periode
 *  = Persediaan Awal + Pembelian − Persediaan Akhir
 *  (semua dinilai dengan harga beli terkini — lihat README)
 * ============================================================ */
function hitungHpp_(dari, sampai) {
  var B = petaBahan_();
  var mutasi = all_('mutasi_bahan');
  var hasil = { persediaan_awal: 0, pembelian: 0, persediaan_akhir: 0, hpp: 0, pemakaian: 0, rincian: [] };

  Object.keys(B).forEach(function (id) {
    var b = B[id];
    if (String(b.status) === 'nonaktif') return;
    var harga = num_(b.harga_beli);
    var awal = num_(b.stok_awal), akhir = num_(b.stok_awal);
    var beli = 0, pakai = 0;
    mutasi.forEach(function (m) {
      if (String(m.id_bahan) !== id) return;
      var t = String(m.tanggal), q = num_(m.jumlah) * (String(m.jenis) === 'masuk' ? 1 : -1);
      if (t < dari) { awal += q; akhir += q; return; }
      if (t > sampai) return;
      akhir += q;
      if (q > 0) beli += q; else pakai += -q;
    });
    hasil.persediaan_awal += awal * harga;
    hasil.pembelian += beli * harga;
    hasil.persediaan_akhir += akhir * harga;
    hasil.hpp += pakai * harga;
    hasil.pemakaian += pakai * harga;
    hasil.rincian.push({
      id_bahan: id, nama: String(b.nama || ''), satuan: String(b.satuan || ''), harga: harga,
      qty_awal: Math.round(awal * 1000) / 1000, qty_beli: Math.round(beli * 1000) / 1000,
      qty_akhir: Math.round(akhir * 1000) / 1000, qty_pakai: Math.round(pakai * 1000) / 1000,
      nilai_pakai: Math.round(pakai * harga)
    });
  });
  ['persediaan_awal', 'pembelian', 'persediaan_akhir', 'hpp', 'pemakaian'].forEach(function (k) {
    hasil[k] = Math.round(hasil[k]);
  });
  hasil.rincian.sort(function (a, b) { return b.nilai_pakai - a.nilai_pakai || (a.nama < b.nama ? -1 : 1); });
  return hasil;
}

function aksiHpp_(p, s) {
  var dari = validTanggal_(p.dari || hariIni_().slice(0, 8) + '01', 'Tanggal awal');
  var sampai = validTanggal_(p.sampai || hariIni_(), 'Tanggal akhir');
  if (dari > sampai) throw new Error('Tanggal awal harus sebelum tanggal akhir.');
  var h = hitungHpp_(dari, sampai);
  h.dari = dari; h.sampai = sampai;
  return h;
}

/* ============================================================
 *  LABA RUGI (dari jurnal) + PB1
 * ============================================================ */
function hitungLabaRugi_(dari, sampai) {
  var A = petaAkun_();
  var jurnal = gabungJurnal_(function (j) {
    return j.status !== 'batal' && j.tanggal >= dari && j.tanggal <= sampai;
  });
  var pendapatan = 0, biaya = 0, perBiaya = {};
  jurnal.forEach(function (j) {
    j.baris.forEach(function (l) {
      var jenis = (A[l.id_akun] || {}).jenis;
      if (jenis === 'pendapatan') pendapatan += l.kredit - l.debet;
      else if (jenis === 'biaya') {
        biaya += l.debet - l.kredit;
        var r = perBiaya[l.id_akun] = perBiaya[l.id_akun] || { id_akun: l.id_akun, nama: l.nama_akun, jumlah: 0 };
        r.jumlah += l.debet - l.kredit;
      }
    });
  });
  pendapatan = Math.round(pendapatan);
  biaya = Math.round(biaya);

  var h = hitungHpp_(dari, sampai);
  var cfg = cfg_();
  var dasarPb1 = pendapatan;
  var pb1 = Math.round(dasarPb1 * num_(cfg.persen_pb1) / 100);
  var labaKotor = pendapatan - h.hpp;
  var labaSebelumPajak = labaKotor - biaya;
  var labaBersih = labaSebelumPajak - (cfg.pb1_dalam_laba === 'ya' ? pb1 : 0);

  return {
    pendapatan: pendapatan, hpp: h.hpp, laba_kotor: labaKotor, biaya: biaya,
    rincian_biaya: Object.keys(perBiaya).map(function (k) { return perBiaya[k]; })
      .sort(function (a, b) { return b.jumlah - a.jumlah; }),
    laba_sebelum_pajak: labaSebelumPajak,
    pb1: pb1, dasar_pb1: dasarPb1, nama_pajak: String(cfg.nama_pajak || 'PB1'),
    persen_pb1: num_(cfg.persen_pb1), pb1_dalam_laba: cfg.pb1_dalam_laba === 'ya',
    laba_bersih: labaBersih, jurnal: jurnal.length, hpp_detail: h
  };
}

function aksiLaporan_(p, s) {
  var dari = validTanggal_(p.dari || hariIni_().slice(0, 8) + '01', 'Tanggal awal');
  var sampai = validTanggal_(p.sampai || hariIni_(), 'Tanggal akhir');
  if (dari > sampai) throw new Error('Tanggal awal harus sebelum tanggal akhir.');
  var L = hitungLabaRugi_(dari, sampai);

  // rekap per bulan (untuk tampilan tahunan)
  var perBulan = {};
  for (var b = dari.slice(0, 7); b <= sampai.slice(0, 7); b = bulanSetelah_(b, 1)) perBulan[b] = { bulan: b, pendapatan: 0, biaya: 0, hpp: 0 };
  var A = petaAkun_();
  gabungJurnal_(function (j) { return j.status !== 'batal' && j.tanggal >= dari && j.tanggal <= sampai; })
    .forEach(function (j) {
      var r = perBulan[j.tanggal.slice(0, 7)];
      if (!r) return;
      j.baris.forEach(function (l) {
        var jenis = (A[l.id_akun] || {}).jenis;
        if (jenis === 'pendapatan') r.pendapatan += l.kredit - l.debet;
        else if (jenis === 'biaya') r.biaya += l.debet - l.kredit;
      });
    });
  // HPP per bulan
  var bulanJalan = dari.slice(0, 7);
  while (bulanJalan <= sampai.slice(0, 7)) {
    var awalB = bulanAwal_(bulanJalan), akhirB = bulanAkhir_(bulanJalan);
    var a = awalB < dari ? dari : awalB, k = akhirB > sampai ? sampai : akhirB;
    var r = perBulan[bulanJalan];
    if (r && a <= k) r.hpp = hitungHpp_(a, k).hpp;
    bulanJalan = bulanSetelah_(bulanJalan, 1);
  }
  var bulanan = Object.keys(perBulan).sort().map(function (k) {
    var r = perBulan[k];
    r.pendapatan = Math.round(r.pendapatan); r.biaya = Math.round(r.biaya);
    r.pb1 = Math.round(r.pendapatan * L.persen_pb1 / 100);
    r.laba = r.pendapatan - r.hpp - r.biaya - (L.pb1_dalam_laba ? r.pb1 : 0);
    return r;
  });

  return {
    dari: dari, sampai: sampai, laba: L, bulanan: bulanan,
    stats: {
      jurnal: L.jurnal, bahan: Object.keys(petaBahan_()).length,
      stok_nilai: L.hpp_detail.persediaan_akhir
    }
  };
}

function bulanAwal_(b) { return b + '-01'; }
function bulanAkhir_(b) {
  var y = +b.slice(0, 4), m = +b.slice(5, 7);
  return b + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0');
}
function bulanSetelah_(b, n) {
  var y = +b.slice(0, 4), m = +b.slice(5, 7) - 1 + n;
  var d = new Date(Date.UTC(y, m, 1));
  return d.toISOString().slice(0, 7);
}

/* ============================================================
 *  DASHBOARD
 * ============================================================ */
function aksiDashboard_(p, s) {
  var today = hariIni_(), bulan = today.slice(0, 7);
  var L = hitungLabaRugi_(today.slice(0, 8) + '01', today);

  // omzet harian 30 hari (dari jurnal omzet)
  var tren = [], peta = {};
  for (var i = 29; i >= 0; i--) { var d = tambahHari_(today, -i); peta[d] = { tgl: d, omzet: 0 }; tren.push(peta[d]); }
  gabungJurnal_(function (j) { return j.sumber === 'omzet' && j.status !== 'batal'; }).forEach(function (j) {
    if (peta[j.tanggal]) peta[j.tanggal].omzet = j.kredit;
  });

  // stok bahan menipis
  var B = petaBahan_();
  var menipis = Object.keys(B).map(function (id) {
    var b = B[id];
    return {
      id_bahan: id, nama: String(b.nama || ''), satuan: String(b.satuan || ''),
      stok: stokBahan_(id), minimum: num_(b.stok_minimum), harga: num_(b.harga_beli)
    };
  }).filter(function (b) {
    return String(B[b.id_bahan].status) !== 'nonaktif' && b.minimum > 0 && b.stok <= b.minimum;
  }).sort(function (a, b) { return (a.stok / Math.max(1, a.minimum)) - (b.stok / Math.max(1, b.minimum)); }).slice(0, 6);

  var omzetHari = 0;
  gabungJurnal_(function (j) { return j.sumber === 'omzet' && j.status !== 'batal' && j.tanggal === today; })
    .forEach(function (j) { omzetHari += j.kredit; });

  var jurnalTerbaru = gabungJurnal_(function () { return true; }).sort(function (a, b) {
    if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
    return a.no_jurnal < b.no_jurnal ? 1 : -1;
  }).slice(0, 6);

  var stokNilai = Object.keys(B).reduce(function (n, id) {
    return n + (String(B[id].status) === 'nonaktif' ? 0 : stokBahan_(id) * num_(B[id].harga_beli));
  }, 0);

  return {
    stats: {
      omzet_hari: omzetHari, omzet_bulan: L.pendapatan, laba_bulan: L.laba_bersih,
      pb1_bulan: L.pb1, hpp_bulan: L.hpp, biaya_bulan: L.biaya,
      bahan: Object.keys(B).length, menipis: menipis.length, stok_nilai: Math.round(stokNilai),
      jurnal: L.jurnal
    },
    tren: tren,
    menipis: menipis,
    jurnal_terbaru: jurnalTerbaru
  };
}

/* ============================================================
 *  Data contoh (dipanggil wizard bila dicentang)
 * ============================================================
 *  Semua jurnal contoh dijaga seimbang (debet = kredit).
 */
function isiContoh() {
  var t = sekarang_(), today = hariIni_();
  var s = { u: 'sistem', n: 'Data contoh', r: 'admin' };

  var akun = [
    ['1001', 'Kas', 'aset'], ['1002', 'Bank', 'aset'], ['1003', 'Persediaan Bahan Baku', 'aset'],
    ['2001', 'Utang Dagang', 'kewajiban'], ['3001', 'Modal Usaha', 'modal'],
    ['4001', 'Pendapatan Penjualan', 'pendapatan'], ['4002', 'Pendapatan Jasa Lain', 'pendapatan'],
    ['5001', 'Biaya Gaji Karyawan', 'biaya'], ['5002', 'Biaya Sewa Tempat', 'biaya'],
    ['5003', 'Biaya Listrik & Air', 'biaya'], ['5004', 'Biaya ATK & Perlengkapan', 'biaya'],
    ['5005', 'Biaya Lain-lain', 'biaya']
  ];
  var ga = nextId_('akun', 'id_akun', 'AKN', 3);
  insertMany_('akun', akun.map(function (d, i) {
    return {
      id_akun: ga.make(i + 1), kode: d[0], nama: d[1], jenis: d[2], status: 'aktif',
      catatan: '', dibuat_pada: t, diubah_pada: ''
    };
  }));
  var idAkun = function (kode) {
    var f = akun.findIndex(function (a) { return a[0] === kode; });
    return ga.make(f + 1);
  };

  // bahan baku (stok awal; sebagian besar tanpa mutasi awal agar opname bisa dicontohkan)
  var bahan = [
    ['Kopi arabika', 'kg', 120000, 40, 8, 'CV Kopi Nusantara'],
    ['Gula pasir', 'kg', 17000, 60, 10, 'Toko Kelontong Jaya'],
    ['Susu UHT 1L', 'liter', 18000, 48, 12, 'Distributor Sari Husada'],
    ['Cup 16oz + tutup', 'pcs', 1300, 500, 100, 'Percetakan Cetak Cepat'],
    ['Es batu', 'kg', 4000, 80, 15, 'Pabrik Es Bersih'],
    ['Roti tawar', 'pcs', 15000, 24, 6, 'Toko Roti Pagi'],
    ['Sayur bayam', 'ikat', 5000, 30, 5, 'Pasar Induk'],
    ['Daging ayam', 'kg', 42000, 25, 5, 'Supplier Ayam Segar'],
    ['Minyak goreng', 'liter', 16000, 40, 8, 'Toko Kelontong Jaya'],
    ['Plastik kemasan', 'bungkus', 25000, 20, 5, 'Percetakan Cetak Cepat']
  ];
  var gb = nextId_('bahan', 'id_bahan', 'BHN', 3);
  insertMany_('bahan', bahan.map(function (d, i) {
    return {
      id_bahan: gb.make(i + 1), nama: d[0], satuan: d[1], harga_beli: d[2], stok_awal: d[3],
      stok: '', stok_minimum: d[4], penyedia: d[5], status: 'aktif', dibuat_pada: t, diubah_pada: ''
    };
  }));

  // omzet harian 20 hari → otomatis jurnal
  var idKas = idAkun('1001'), idPendapatan = idAkun('4001');
  for (var h = 19; h >= 0; h--) {
    var tg = tambahHari_(today, -h);
    var nominal = 450000 + ((h * 37) % 12) * 55000;          // 450rb … 1.055rb, deterministik
    aksiOmzetSimpan_({
      tanggal: tg, jumlah: nominal, id_akun_kas: idKas, id_akun_pendapatan: idPendapatan,
      keterangan: 'Penjualan harian ' + tg
    }, s);
  }

  // pembelian bahan (masuk) & pemakaian (keluar) — stok tetap positif
  var mutasi = [
    [-18, 0, 'masuk', 20, 'Pembelian kopi'], [-15, 2, 'masuk', 24, 'Pembelian susu'],
    [-12, 3, 'masuk', 300, 'Pembelian cup'], [-10, 7, 'masuk', 15, 'Pembelian daging'],
    [-8, 8, 'masuk', 20, 'Pembelian minyak'],
    [-14, 0, 'keluar', 6, 'Pemakaian produksi'], [-13, 1, 'keluar', 8, 'Pemakaian produksi'],
    [-11, 2, 'keluar', 10, 'Pemakaian produksi'], [-9, 3, 'keluar', 120, 'Pemakaian produksi'],
    [-7, 4, 'keluar', 12, 'Pemakaian produksi'], [-6, 5, 'keluar', 6, 'Pemakaian produksi'],
    [-4, 6, 'keluar', 8, 'Pemakaian produksi'], [-3, 7, 'keluar', 5, 'Pemakaian produksi'],
    [-2, 8, 'keluar', 6, 'Pemakaian produksi'], [-1, 9, 'keluar', 3, 'Pemakaian produksi']
  ];
  mutasi.forEach(function (d) {
    aksiMutasiSimpan_({
      tanggal: tambahHari_(today, d[0]), id_bahan: gb.make(d[1] + 1), jenis: d[2],
      jumlah: d[3], sumber: d[2] === 'masuk' ? 'pembelian' : 'pemakaian', keterangan: d[4]
    }, s);
  });

  // stok opname: dua bahan dengan selisih fisik → jadi penyesuaian otomatis
  aksiOpnameSimpan_({
    tanggal: tambahHari_(today, -5),
    rows: [{ id_bahan: gb.make(4), stok_fisik: num_(bahan[3][3]) + 12 }, { id_bahan: gb.make(10), stok_fisik: Math.max(0, num_(bahan[9][3]) - 2) }]
  }, s);

  // jurnal manual (selalu seimbang)
  var manual = [
    [-17, 'Sewa tempat bulan berjalan', [['5002', 2500000, 0], ['1002', 0, 2500000]]],
    [-16, 'Gaji karyawan pertengahan bulan', [['5001', 1800000, 0], ['1002', 0, 1800000]]],
    [-12, 'Listrik & air', [['5003', 450000, 0], ['1001', 0, 450000]]],
    [-8, 'ATK & perlengkapan dapur', [['5004', 275000, 0], ['1001', 0, 275000]]],
    [-5, 'Pendapatan jasa katering', [['1002', 1200000, 0], ['4002', 0, 1200000]]],
    [-2, 'Perbaikan peralatan', [['5005', 320000, 0], ['1001', 0, 320000]]]
  ];
  manual.forEach(function (d) {
    aksiJurnalSimpan_({
      tanggal: tambahHari_(today, d[0]), keterangan: d[1],
      lines: d[2].map(function (l) {
        return { id_akun: idAkun(l[0]), debet: l[1], kredit: l[2] };
      })
    }, s);
  });
}
