/* ======================================================================
   ExcelAtlet - Unduh Template, Import, dan Ekspor Daftar Atlet PB Trisula.

   Format wajib (sama persis untuk template, ekspor, dan impor):
     sheet  : "Daftar Atlet"
     baris 1: judul "DAFTAR ATLET PB TRISULA SURABAYA" (merge A1:K1, bold, tengah)
     baris 2: kosong
     baris 3: header kolom
     baris 4+: data
     kolom  : A No | B Tanggal Bergabung | C Nama Atlet | D L/P | E Tempat Lahir |
              F Tanggal Lahir | G Usia | H Agama | I Asal Sekolah | J Alamat |
              K Nama Orang Tua

   Memakai library yang sudah ada di proyek (xlsx-js-style via Ekspor.muatXlsx).
   Tidak menambah library baru.
   ====================================================================== */
var ExcelAtlet = (function () {

  var JUDUL = 'DAFTAR ATLET PB TRISULA SURABAYA';
  var NAMA_SHEET = 'Daftar Atlet';
  var MAKS_BERKAS = 5 * 1024 * 1024;

  // Urutan, label, dan lebar kolom mengikuti spesifikasi (A..K).
  var KOLOM = [
    { key: 'no', label: 'No', wch: 6 },
    { key: 'tgl_bergabung', label: 'Tanggal Bergabung', wch: 18, tipe: 'tanggal' },
    { key: 'nama', label: 'Nama Atlet', wch: 31 },
    { key: 'jk', label: 'L/P', wch: 6 },
    { key: 'tempat_lahir', label: 'Tempat Lahir', wch: 17 },
    { key: 'tgl_lahir', label: 'Tanggal Lahir', wch: 14, tipe: 'tanggal' },
    { key: 'usia', label: 'Usia', wch: 7 },
    { key: 'agama', label: 'Agama', wch: 13 },
    { key: 'sekolah', label: 'Asal Sekolah', wch: 23 },
    { key: 'alamat', label: 'Alamat', wch: 31 },
    { key: 'orang_tua', label: 'Nama Orang Tua', wch: 25 }
  ];

  var LABEL = {};
  KOLOM.forEach(function (k, i) { LABEL[k.key] = k.label; });

  var AGAMA = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];
  var JK_NORM = {
    'l': 'Laki-laki', 'p': 'Perempuan',
    'laki-laki': 'Laki-laki', 'laki laki': 'Laki-laki', 'lk': 'Laki-laki', 'laki': 'Laki-laki',
    'perempuan': 'Perempuan', 'wanita': 'Perempuan', 'pr': 'Perempuan', 'cewek': 'Perempuan'
  };

  /* ---------- alat bantu tanggal ------------------------------------ */
  function keIso(y, m, d) {
    var t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  function isoKeTgl(iso) {
    var p = String(iso || '').slice(0, 10).split('-');
    return new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
  }

  function fmtTglIndo(iso) {
    if (!iso) return '';
    var t = String(iso).slice(0, 10).split('-');
    return t[2] + '/' + t[1] + '/' + t[0];
  }

  // Serial Excel -> ISO. Epoch 1900 dengan kompensasi bug tahun kabisat 1900.
  function serialKeIso(n) {
    if (!isFinite(n) || n < 1 || n > 2958465) return null;
    var ms = Math.round((n - 25569) * 86400000);
    var d = new Date(ms);
    if (isNaN(d.getTime())) return null;
    return keIso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  // Terima DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, Date, dan serial Excel.
  // Hasil: { iso } atau { error }.
  function parseTanggal(v) {
    if (v === undefined || v === null) return { iso: '' };
    if (typeof v === 'number') {
      var s0 = serialKeIso(v);
      return s0 ? { iso: s0 } : { error: 'Tanggal tidak valid' };
    }
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return { error: 'Tanggal tidak valid' };
      return { iso: keIso(v.getFullYear(), v.getMonth() + 1, v.getDate()) || '' };
    }
    var s = String(v).trim();
    if (!s) return { iso: '' };
    // 31/12/2020 atau 31-12-2020 atau 31.12.2020
    var m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(s);
    if (m) {
      var iso = keIso(Number(m[3]), Number(m[2]), Number(m[1]));
      return iso ? { iso: iso } : { error: 'Tanggal tidak valid' };
    }
    // 2020-12-31 (juga terima dengan waktu di belakangnya)
    var m2 = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/.exec(s);
    if (m2) {
      var iso2 = keIso(Number(m2[1]), Number(m2[2]), Number(m2[3]));
      return iso2 ? { iso: iso2 } : { error: 'Tanggal tidak valid' };
    }
    // Angka serial yang tersimpan sebagai teks
    if (/^\d+(\.\d+)?$/.test(s)) {
      var iso3 = serialKeIso(Number(s));
      return iso3 ? { iso: iso3 } : { error: 'Tanggal tidak valid' };
    }
    return { error: 'Tanggal tidak valid' };
  }

  function usiaDari(iso) {
    if (!iso) return '';
    var t = isoKeTgl(iso);
    var kini = new Date();
    var u = kini.getUTCFullYear() - t.getUTCFullYear();
    var b = kini.getUTCMonth() - t.getUTCMonth();
    if (b < 0 || (b === 0 && kini.getUTCDate() < t.getUTCDate())) u--;
    return u >= 0 ? u : '';
  }

  function normJk(v) {
    var s = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
    if (!s) return { error: 'L/P harus diisi L atau P' };
    if (JK_NORM[s]) return { nilai: JK_NORM[s] };
    return { error: 'L/P harus diisi L atau P' };
  }

  /* ---------- penyusunan sheet -------------------------------------- */
  function gayaJudul() {
    return {
      font: { bold: true, sz: 14, name: 'Calibri' },
      alignment: { horizontal: 'center', vertical: 'center' }
    };
  }
  function gayaHeader() {
    return {
      font: { bold: true, color: { rgb: 'FFFFFFFF' } },
      fill: { fgColor: { rgb: 'FF0B3D91' } },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border: {
        top: { style: 'thin', color: { rgb: 'FF94A3B8' } },
        bottom: { style: 'thin', color: { rgb: 'FF94A3B8' } },
        left: { style: 'thin', color: { rgb: 'FF94A3B8' } },
        right: { style: 'thin', color: { rgb: 'FF94A3B8' } }
      }
    };
  }
  function gayaIsi() {
    return {
      alignment: { vertical: 'top', wrapText: true },
      border: {
        top: { style: 'hair', color: { rgb: 'FFE2E8F0' } },
        bottom: { style: 'hair', color: { rgb: 'FFE2E8F0' } },
        left: { style: 'hair', color: { rgb: 'FFE2E8F0' } },
        right: { style: 'hair', color: { rgb: 'FFE2E8F0' } }
      }
    };
  }

  function selTeks(v) {
    return { t: 's', v: String(v === undefined || v === null ? '' : v), s: gayaIsi() };
  }
  function selTanggal(iso) {
    if (!iso) return { t: 's', v: '', s: gayaIsi() };
    return { t: 'd', v: isoKeTgl(iso), z: 'DD/MM/YYYY', s: gayaIsi() };
  }
  function selAngka(n) {
    return { t: 'n', v: Number(n), s: gayaIsi() };
  }

  // Susun worksheet dari array baris data (bisa kosong untuk template).
  function susunSheet(XLSX, dataRows) {
    var ws = {};
    var jml = KOLOM.length;
    var lebar = KOLOM.map(function (k) { return { wch: k.wch }; });

    // Baris 1: judul (merge A1:K1)
    ws['A1'] = { t: 's', v: JUDUL, s: gayaJudul() };
    ws['!ref'] = XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(2, 2 + (dataRows ? dataRows.length : 0)), c: jml - 1 }
    });
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: jml - 1 } }];
    ws['!cols'] = lebar;

    // Baris 2: kosong (sengaja dibiarkan)
    // Baris 3: header
    KOLOM.forEach(function (k, i) {
      ws[XLSX.utils.encode_cell({ r: 2, c: i })] = { t: 's', v: k.label, s: gayaHeader() };
    });

    // Baris 4+: data
    (dataRows || []).forEach(function (r, idx) {
      var baris = 3 + idx;
      KOLOM.forEach(function (k, i) {
        var v = r[k.key];
        var sel;
        if (k.key === 'no') sel = selAngka(idx + 1);
        else if (k.key === 'usia') sel = selAngka(r.usia || usiaDari(r.tgl_lahir) || 0);
        else if (k.tipe === 'tanggal') sel = selTanggal(v);
        else sel = selTeks(v);
        ws[XLSX.utils.encode_cell({ r: baris, c: i })] = sel;
      });
    });

    // Dropdown (best-effort; tidak semua build SheetJS menulis dataValidation)
    try {
      ws['!dataValidation'] = [
        { sqref: 'D4:D2000', type: 'list', formula1: '"L,P"', allowBlank: true, showErrorMessage: true, errorTitle: 'Nilai tidak valid', error: 'Isi L atau P.' },
        { sqref: 'H4:H2000', type: 'list', formula1: '"' + AGAMA.join(',') + '"', allowBlank: true, showErrorMessage: true, errorTitle: 'Nilai tidak valid', error: 'Pilih salah satu agama yang tersedia.' }
      ];
    } catch (e) {}

    return ws;
  }

  function tulisWorkbook(XLSX, ws, namaFile) {
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, NAMA_SHEET);
    var out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    Ekspor.simpanBlob(
      new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      namaFile
    );
  }

  // Baris data dari record atlet aplikasi.
  function barisDariAtlet(a, no) {
    return {
      no: no,
      tgl_bergabung: a.tgl_bergabung || '',
      nama: a.nama || '',
      jk: a.jk === 'Laki-laki' ? 'L' : (a.jk === 'Perempuan' ? 'P' : ''),
      tempat_lahir: a.tempat_lahir || '',
      tgl_lahir: a.tgl_lahir || '',
      usia: a.tgl_lahir ? usiaDari(a.tgl_lahir) : '',
      agama: a.agama || '',
      sekolah: a.sekolah || '',
      alamat: a.alamat || '',
      orang_tua: a.orang_tua || ''
    };
  }

  /* ---------- FITUR 1: unduh template ------------------------------- */
  function unduhTemplate() {
    return Ekspor.muatXlsx().then(function (XLSX) {
      var ws = susunSheet(XLSX, []);
      // Rumus usia otomatis untuk 200 baris pertama.
      for (var i = 0; i < 200; i++) {
        var alamat = XLSX.utils.encode_cell({ r: 3 + i, c: 6 });
        ws[alamat] = {
          t: 'n',
          f: 'IF(F' + (4 + i) + '="","",DATEDIF(F' + (4 + i) + ',TODAY(),"Y"))',
          s: gayaIsi()
        };
      }
      tulisWorkbook(XLSX, ws, 'Template_Daftar-Atlet_PB-Trisula.xlsx');
      return true;
    });
  }

  /* ---------- FITUR 3: ekspor (format = template) ------------------- */
  function ekspor(rows, namaFile) {
    return Ekspor.muatXlsx().then(function (XLSX) {
      var data = (rows || []).map(function (a, i) { return barisDariAtlet(a, i + 1); });
      var ws = susunSheet(XLSX, data);
      tulisWorkbook(XLSX, ws, namaFile || ('Daftar-Atlet_PB-Trisula_' + Utils.todayISO() + '.xlsx'));
      return true;
    });
  }

  /* ---------- FITUR 2: import -------------------------------------- */

  // Cari header "Nama Atlet" secara otomatis supaya file tetap terbaca
  // walau baris judul/kosong bergeser. Hasil: { baris, peta } atau null.
  function cariHeader(XLSX, ws) {
    var rentang = XLSX.utils.decode_range(ws['!ref'] || 'A1:A1');
    var maksBaris = Math.min(rentang.e.r, rentang.s.r + 30);
    for (var r = rentang.s.r; r <= maksBaris; r++) {
      var peta = {};
      var adaNama = false;
      for (var c = rentang.s.c; c <= Math.min(rentang.e.c, rentang.s.c + 30); c++) {
        var sel = ws[XLSX.utils.encode_cell({ r: r, c: c })];
        var t = sel && sel.v !== undefined && sel.v !== null ? String(sel.v).trim().toLowerCase() : '';
        if (!t) continue;
        KOLOM.forEach(function (k) {
          if (t === k.label.toLowerCase()) {
            peta[k.key] = c;
            if (k.key === 'nama') adaNama = true;
          }
        });
        // Toleransi ejaan umum.
        if (!adaNama && (t.indexOf('nama atlet') !== -1 || t === 'nama')) {
          peta.nama = c; adaNama = true;
        }
        if (t === 'no' && peta.no === undefined) peta.no = c;
        if ((t === 'tanggal bergabung' || t === 'tgl bergabung' || t === 'bergabung') && peta.tgl_bergabung === undefined) peta.tgl_bergabung = c;
        if ((t === 'l/p' || t === 'jk' || t === 'jenis kelamin') && peta.jk === undefined) peta.jk = c;
        if ((t === 'tempat lahir' || t === 'lahir') && peta.tempat_lahir === undefined) peta.tempat_lahir = c;
        if ((t === 'tanggal lahir' || t === 'tgl lahir') && peta.tgl_lahir === undefined) peta.tgl_lahir = c;
        if (t === 'usia' && peta.usia === undefined) peta.usia = c;
        if (t === 'agama' && peta.agama === undefined) peta.agama = c;
        if ((t === 'asal sekolah' || t === 'sekolah' || t === 'asal_sekolah') && peta.sekolah === undefined) peta.sekolah = c;
        if (t === 'alamat' && peta.alamat === undefined) peta.alamat = c;
        if ((t === 'nama orang tua' || t === 'orang tua' || t === 'wali') && peta.orang_tua === undefined) peta.orang_tua = c;
      }
      if (adaNama) return { baris: r, peta: peta };
    }
    return null;
  }

  function nilai(ws, r, c) {
    if (c === undefined || c === null) return '';
    var sel = ws[XLSX.utils.encode_cell({ r: r, c: c })];
    if (!sel || sel.v === undefined || sel.v === null) return '';
    return sel.v;
  }

  // Validasi satu baris -> { status, pesan[], data }
  // status: 'valid' | 'peringatan' | 'error' | 'duplikat'
  function validasiBaris(kasar, indeks, ctx) {
    var pesan = [];
    var peringatan = [];
    var d = {};

    // Nama Atlet wajib.
    var nama = String(kasar.nama === undefined || kasar.nama === null ? '' : kasar.nama).trim();
    if (!nama) {
      pesan.push('Nama Atlet wajib diisi.');
    }
    d.nama = nama;

    // L/P - normalisasi.
    if (kasar.jk !== undefined && kasar.jk !== null && String(kasar.jk).trim() !== '') {
      var j = normJk(kasar.jk);
      if (j.error) pesan.push(j.error);
      else d.jk = j.nilai;
    } else {
      pesan.push('L/P harus diisi L atau P.');
    }

    // Tanggal Bergabung.
    var tb = parseTanggal(kasar.tgl_bergabung);
    if (tb.error) pesan.push('Tanggal Bergabung: ' + tb.error);
    else if (tb.iso && tb.iso > ctx.hariIni) pesan.push('Tanggal Bergabung tidak boleh di masa depan.');
    else d.tgl_bergabung = tb.iso;

    // Tanggal Lahir.
    var tl = parseTanggal(kasar.tgl_lahir);
    if (tl.error) pesan.push('Tanggal Lahir: ' + tl.error);
    else if (tl.iso && tl.iso > ctx.hariIni) pesan.push('Tanggal Lahir tidak boleh di masa depan.');
    else if (tl.iso && tl.iso < '1900-01-01') pesan.push('Tanggal Lahir tidak wajar.');
    else d.tgl_lahir = tl.iso;

    // Usia TIDAK diambil dari Excel - dihitung ulang dari Tanggal Lahir.
    d.usia = d.tgl_lahir ? usiaDari(d.tgl_lahir) : '';

    // Kolom lain (opsional).
    d.tempat_lahir = String(kasar.tempat_lahir || '').trim();
    d.alamat = String(kasar.alamat || '').trim();
    d.orang_tua = String(kasar.orang_tua || '').trim();
    d.sekolah = String(kasar.sekolah || '').trim();
    var agama = String(kasar.agama || '').trim();
    if (agama) {
      var cocok = AGAMA.filter(function (x) { return x.toLowerCase() === agama.toLowerCase(); })[0];
      if (cocok) d.agama = cocok;
      else peringatan.push('Agama "' + agama + '" tidak dikenal, dikosongkan.');
    }
    d.agama = d.agama || '';

    // Peringatan: data belum lengkap (tetap boleh disimpan).
    if (!d.tgl_bergabung) peringatan.push('Tanggal Bergabung kosong.');
    if (!d.tempat_lahir) peringatan.push('Tempat Lahir kosong.');
    if (!d.agama) peringatan.push('Agama kosong.');
    if (!d.sekolah) peringatan.push('Asal Sekolah kosong.');
    if (!d.alamat) peringatan.push('Alamat kosong.');
    if (!d.orang_tua) peringatan.push('Nama Orang Tua kosong.');

    // Duplikat: Nama Atlet + Tanggal Lahir sama (case-insensitive, trim).
    var kunci = (nama || '').toLowerCase() + '|' + (d.tgl_lahir || '');
    var kembar = false;
    if (nama && d.tgl_lahir && ctx.kunci[kunci]) kembar = true;

    var status = pesan.length ? 'error' : (kembar ? 'duplikat' : (peringatan.length ? 'peringatan' : 'valid'));

    return {
      no: indeks + 1,
      barisExcel: ctx.barisHeader + 2 + indeks,
      status: status,
      pesan: pesan.concat(peringatan),
      pesanError: pesan,
      data: d,
      kunci: kunci
    };
  }

  // Baca berkas Excel -> daftar baris hasil validasi.
  function baca(file, dataSudahAda) {
    return Ekspor.muatXlsx().then(function (XLSX) {
      if (!file) return Promise.reject(new Error('Tidak ada berkas yang dipilih.'));
      var nama = String(file.name || '').toLowerCase();
      if (nama.slice(-5) !== '.xlsx' && nama.slice(-4) !== '.xls') {
        return Promise.reject(new Error('Berkas harus berformat .xlsx atau .xls.'));
      }
      if (file.size > MAKS_BERKAS) {
        return Promise.reject(new Error('Ukuran berkas maksimal 5 MB.'));
      }
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onerror = function () { reject(new Error('Berkas tidak bisa dibaca.')); };
        fr.onload = function () {
          var wb;
          try {
            wb = XLSX.read(new Uint8Array(fr.result), { type: 'array', cellDates: true });
          } catch (e) {
            reject(new Error('Berkas Excel tidak bisa dibuka: ' + (e && e.message ? e.message : 'format tidak dikenal.')));
            return;
          }
          var ws = wb.Sheets[NAMA_SHEET] || wb.Sheets[wb.SheetNames[0]];
          if (!ws || !ws['!ref']) {
            reject(new Error('Berkas Excel kosong atau tidak memiliki lembar data.'));
            return;
          }
          var header = cariHeader(XLSX, ws);
          if (!header) {
            reject(new Error('Header "Nama Atlet" tidak ditemukan. Pastikan berkas memakai format template.'));
            return;
          }
          var rentang = XLSX.utils.decode_range(ws['!ref']);
          var hasil = [];
          var kunci = {};
          // Kunci dari data yang sudah ada di database.
          (dataSudahAda || []).forEach(function (a) {
            if (a && a.nama && a.tgl_lahir) {
              kunci[String(a.nama).trim().toLowerCase() + '|' + String(a.tgl_lahir).slice(0, 10)] = true;
            }
          });
          var ctx = { barisHeader: header.baris, hariIni: Utils.todayISO(), kunci: kunci };

          for (var r = header.baris + 1; r <= rentang.e.r; r++) {
            var kasar = {};
            KOLOM.forEach(function (k) {
              kasar[k.key] = nilai(ws, r, header.peta[k.key]);
            });
            // Baris sepenuhnya kosong -> lewati tanpa dihitung.
            var kosong = KOLOM.every(function (k) {
              var v = kasar[k.key];
              return v === '' || v === undefined || v === null;
            });
            if (kosong) continue;

            var hasilBaris = validasiBaris(kasar, hasil.length, ctx);
            // Tandai duplikat juga untuk baris sebelumnya di file yang sama.
            if (hasilBaris.status !== 'error' && hasilBaris.data.nama && hasilBaris.data.tgl_lahir) {
              if (kunci[hasilBaris.kunci]) {
                if (hasilBaris.status !== 'error') hasilBaris.status = 'duplikat';
                hasilBaris.pesan.push('Duplikat: nama dan tanggal lahir sama dengan data lain.');
              } else {
                kunci[hasilBaris.kunci] = true;
              }
            }
            hasil.push(hasilBaris);
          }
          resolve({ baris: hasil, header: header, namaSheet: ws === wb.Sheets[NAMA_SHEET] ? NAMA_SHEET : wb.SheetNames[0] });
        };
        fr.readAsArrayBuffer(file);
      });
    });
  }

  /* ---------- laporan error ----------------------------------------- */
  function unduhLaporanError(barisi) {
    return Ekspor.muatXlsx().then(function (XLSX) {
      var gagal = (barisi || []).filter(function (b) {
        return b.status === 'error' || b.status === 'duplikat';
      });
      var header = ['Baris Excel', 'Nama Atlet', 'Tanggal Lahir', 'Status', 'Alasan'];
      var rows = gagal.map(function (b) {
        return [
          b.barisExcel,
          b.data ? (b.data.nama || '') : '',
          b.data && b.data.tgl_lahir ? fmtTglIndo(b.data.tgl_lahir) : '',
          b.status === 'duplikat' ? 'Duplikat' : 'Error',
          (b.pesan || []).join('; ')
        ];
      });
      var ws = XLSX.utils.aoa_to_sheet([header].concat(rows.length ? rows : [['-', '-', '-', '-', 'Tidak ada baris gagal.']]));
      ws['!cols'] = [{ wch: 12 }, { wch: 31 }, { wch: 14 }, { wch: 12 }, { wch: 70 }];
      try {
        var gayaH = gayaHeader();
        for (var c = 0; c < header.length; c++) {
          var al = XLSX.utils.encode_cell({ r: 0, c: c });
          if (ws[al]) ws[al].s = gayaH;
        }
      } catch (e) {}
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Laporan Error');
      var out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      Ekspor.simpanBlob(
        new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        'Laporan-Error_Impor-Daftar-Atlet_' + Utils.todayISO() + '.xlsx'
      );
      return true;
    });
  }

  // Nomor atlet TRS### dibuat otomatis BERURUTAN melanjutkan ID tertinggi
  // yang sudah ada (bukan dari Excel). Sinkronkan dulu penghitung lokal agar
  // tidak bentrok dengan data hasil gabungan antar-perangkat.
  function sinkronkanPenghitung() {
    var max = 0;
    try {
      Store.all('athletes').forEach(function (a) {
        var m = /^TRS(\d+)$/.exec(String((a && a.id_atlet) || ''));
        if (m) max = Math.max(max, Number(m[1]));
      });
      if (typeof Store.resetSeq === 'function') Store.resetSeq('atlet', max);
    } catch (e) {}
    return max;
  }

  /* ---------- penyimpanan (batch insert) ---------------------------- */
  // Simpan baris valid ke Store (lapisan data aplikasi) per BATCH baris,
  // dengan kemajuan. Opsi duplikat: 'lewati' | 'perbarui'.
  function simpan(barisi, opsi, onKemajuan) {
    opsi = opsi || {};
    var modeDuplikat = opsi.duplikat === 'perbarui' ? 'perbarui' : 'lewati';
    var BATCH = 100;

    sinkronkanPenghitung();

    var layak = (barisi || []).filter(function (b) {
      return b.status === 'valid' || b.status === 'peringatan' ||
        (b.status === 'duplikat' && modeDuplikat === 'perbarui');
    });

    var hasil = { berhasil: 0, dilewati: 0, gagal: 0, diperbarui: 0, rincian: [] };

    function satu(b) {
      try {
        var d = b.data;
        if (b.status === 'duplikat') {
          var lama = Store.findOne('athletes', function (a) {
            return a && a.nama && a.tgl_lahir &&
              String(a.nama).trim().toLowerCase() + '|' + String(a.tgl_lahir).slice(0, 10) === b.kunci;
          });
          if (!lama) {
            hasil.gagal++;
            hasil.rincian.push({ baris: b.barisExcel, nama: d.nama, alasan: 'Duplikat tidak ditemukan untuk diperbarui.' });
            return;
          }
          Store.update('athletes', lama.id, {
            tgl_bergabung: d.tgl_bergabung || lama.tgl_bergabung || '',
            jk: d.jk || lama.jk || '',
            tempat_lahir: d.tempat_lahir || lama.tempat_lahir || '',
            tgl_lahir: d.tgl_lahir || lama.tgl_lahir || '',
            agama: d.agama || lama.agama || '',
            sekolah: d.sekolah || lama.sekolah || '',
            alamat: d.alamat || lama.alamat || '',
            orang_tua: d.orang_tua || lama.orang_tua || ''
          });
          hasil.diperbarui++;
          return;
        }

        var idAtlet = Store.nextAthleteId();
        var payload = {
          id_atlet: idAtlet,
          nama: d.nama,
          tgl_bergabung: d.tgl_bergabung || new Date().toISOString().slice(0, 10),
          jenis_latihan: 'club',
          tgl_lahir: d.tgl_lahir || '',
          tempat_lahir: d.tempat_lahir || '',
          orang_tua: d.orang_tua || '',
          agama: d.agama || '',
          alamat: d.alamat || '',
          jk: d.jk || '',
          tinggi: 0,
          berat: 0,
          bmi: null,
          kategori_bmi: '',
          sekolah: d.sekolah || '',
          asal_pb: '',
          no_hp: '',
          foto: '',
          dokumen: {},
          status: 'aktif',
          diinput_oleh: 'impor-excel'
        };
        Store.insert('athletes', payload);
        hasil.berhasil++;
      } catch (e) {
        hasil.gagal++;
        hasil.rincian.push({
          baris: b.barisExcel,
          nama: b.data ? b.data.nama : '',
          alasan: e && e.message ? e.message : 'Gagal menyimpan.'
        });
      }
    }

    return new Promise(function (resolve) {
      var i = 0;
      function langkah() {
        var akhir = Math.min(i + BATCH, layak.length);
        for (; i < akhir; i++) satu(layak[i]);
        if (onKemajuan) onKemajuan(i, layak.length);
        if (i < layak.length) {
          setTimeout(langkah, 0);
        } else {
          (barisi || []).forEach(function (b) {
            if (b.status === 'duplikat' && modeDuplikat !== 'perbarui') hasil.dilewati++;
            if (b.status === 'error') hasil.gagal++;
          });
          resolve(hasil);
        }
      }
      if (!layak.length) {
        (barisi || []).forEach(function (b) {
          if (b.status === 'duplikat') hasil.dilewati++;
          if (b.status === 'error') hasil.gagal++;
        });
        resolve(hasil);
        return;
      }
      langkah();
    });
  }

  return {
    JUDUL: JUDUL,
    NAMA_SHEET: NAMA_SHEET,
    KOLOM: KOLOM,
    AGAMA: AGAMA,
    MAKS_BERKAS: MAKS_BERKAS,
    unduhTemplate: unduhTemplate,
    ekspor: ekspor,
    baca: baca,
    simpan: simpan,
    unduhLaporanError: unduhLaporanError,
    barisDariAtlet: barisDariAtlet,
    usiaDari: usiaDari,
    fmtTglIndo: fmtTglIndo
  };
})();
