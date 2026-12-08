/* ======================================================================
   Backup - ekspor cadangan seluruh data lokal browser menjadi satu JSON.

   Dipakai tombol "Ekspor Cadangan (JSON)" khusus Superadmin (PB Trisula &
   Ekstrakurikuler). Isi berkas:
   - seluruh localStorage (prefix pbts_* dan ekskul_*)
   - seluruh isi IndexedDB pbts_files (berkas: KK, akte, ijazah, sertifikat,
     lisensi, bukti bayar, foto jurnal) dan pbts_foto (foto landing cadangan)
   Tidak ada data yang dihapus atau diubah oleh modul ini.
   ====================================================================== */
var Backup = (function () {

  var DB_LIST = [
    { nama: 'pbts_files', store: 'files', bidang: 'blob', label: 'berkas' },
    { nama: 'pbts_foto', store: 'foto', bidang: 'blob', label: 'foto landing' }
  ];

  function bacaLocalStorage() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        var mentah = localStorage.getItem(k);
        try {
          out[k] = JSON.parse(mentah);
        } catch (e) {
          out[k] = mentah;
        }
      }
    } catch (e) {}
    return out;
  }

  // Baca satu object store IndexedDB -> array record (blob/base64 -> data URL).
  function bacaStore(namaDb, namaStore, bidangIsi) {
    return new Promise(function (resolve) {
      if (typeof indexedDB === 'undefined') { resolve([]); return; }
      var req;
      try {
        req = indexedDB.open(namaDb);
      } catch (e) {
        resolve([]);
        return;
      }
      req.onerror = function () { resolve([]); };
      req.onupgradeneeded = function () { /* jangan mengubah skema saat backup */ };
      req.onsuccess = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames || !db.objectStoreNames.contains(namaStore)) {
          try { db.close(); } catch (e2) {}
          resolve([]);
          return;
        }
        var tx;
        try {
          tx = db.transaction(namaStore, 'readonly');
        } catch (e2) {
          resolve([]);
          return;
        }
        var all = tx.objectStore(namaStore).getAll();
        all.onsuccess = function () {
          try { db.close(); } catch (e3) {}
          var items = all.result || [];
          var hasil = [];
          var sisa = items.length;
          if (!sisa) { resolve(hasil); return; }
          items.forEach(function (it) {
            var rec = {};
            for (var kk in it) {
              if (Object.prototype.hasOwnProperty.call(it, kk) && kk !== bidangIsi) rec[kk] = it[kk];
            }
            var isi = it[bidangIsi] || it.data || it.blob;
            if (!isi) {
              rec.data = '';
              hasil.push(rec);
              if (--sisa === 0) resolve(hasil);
              return;
            }
            if (typeof isi === 'string') {
              rec.data = isi;
              hasil.push(rec);
              if (--sisa === 0) resolve(hasil);
              return;
            }
            if (typeof FileReader === 'undefined') {
              rec.data = '';
              hasil.push(rec);
              if (--sisa === 0) resolve(hasil);
              return;
            }
            var fr = new FileReader();
            fr.onload = function () {
              rec.data = fr.result;
              hasil.push(rec);
              if (--sisa === 0) resolve(hasil);
            };
            fr.onerror = function () {
              rec.data = '';
              hasil.push(rec);
              if (--sisa === 0) resolve(hasil);
            };
            try {
              fr.readAsDataURL(isi);
            } catch (e4) {
              rec.data = '';
              hasil.push(rec);
              if (--sisa === 0) resolve(hasil);
            }
          });
        };
        all.onerror = function () {
          try { db.close(); } catch (e4) {}
          resolve([]);
        };
      };
    });
  }

  function bacaIndexedDb() {
    return DB_LIST.reduce(function (janji, d) {
      return janji.then(function (out) {
        return bacaStore(d.nama, d.store, d.bidangIsi).then(function (rows) {
          out[d.nama] = rows;
          return out;
        });
      });
    }, Promise.resolve({}));
  }

  // Hitung ringkasan per jenis data (untuk ditampilkan sebelum unduh).
  function ringkasan(data) {
    var ls = (data && data.localStorage) || {};
    var idb = (data && data.indexeddb) || {};
    var baris = [];
    Object.keys(ls).sort().forEach(function (k) {
      var v = ls[k];
      var n = Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).length : 1);
      baris.push({ nama: k, jumlah: n, sumber: 'localStorage' });
    });
    Object.keys(idb).sort().forEach(function (k) {
      baris.push({ nama: k, jumlah: (idb[k] || []).length, sumber: 'IndexedDB' });
    });
    return baris;
  }

  function unduh(obj, nama) {
    var blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 1500);
    return blob.size;
  }

  // Ekspor seluruh data lokal browser -> satu file JSON (diunduh).
  // opts: { denganBerkas: bool } - default true (menyertakan isi IndexedDB).
  function eksporLokal(opts) {
    opts = opts || {};
    var denganBerkas = opts.denganBerkas !== false;
    var data = {
      jenis: 'cadangan-lokal-pb-trisula',
      versi: 1,
      dibuat_pada: new Date().toISOString(),
      sumber: (typeof location !== 'undefined' ? location.origin : ''),
      localStorage: bacaLocalStorage(),
      indexeddb: {}
    };
    var janji = denganBerkas ? bacaIndexedDb() : Promise.resolve({});
    return janji.then(function (idb) {
      data.indexeddb = idb;
      if (!denganBerkas) data.catatan = 'Isi IndexedDB (foto/dokumen) tidak disertakan.';
      var tgl = new Date().toISOString().slice(0, 10);
      var ukuran = unduh(data, 'cadangan-lokal-' + tgl + '.json');
      return {
        data: data,
        ukuran: ukuran,
        ringkasan: ringkasan(data),
        nama: 'cadangan-lokal-' + tgl + '.json'
      };
    });
  }

  // Susun data ekspor tanpa mengunduh (dipakai alat impor Tahap 2 & uji).
  function susun() {
    return bacaIndexedDb().then(function (idb) {
      return {
        jenis: 'cadangan-lokal-pb-trisula',
        versi: 1,
        dibuat_pada: new Date().toISOString(),
        sumber: (typeof location !== 'undefined' ? location.origin : ''),
        localStorage: bacaLocalStorage(),
        indexeddb: idb
      };
    });
  }

  return {
    eksporLokal: eksporLokal,
    susun: susun,
    ringkasan: ringkasan,
    bacaLocalStorage: bacaLocalStorage
  };
})();
