/* ======================================================================
   Impor - menyelamatkan data yang sudah terlanjur tersimpan di browser.

   Dua sumber:
     1. Data lokal browser ini (localStorage + IndexedDB)
     2. Berkas JSON hasil "Ekspor Cadangan (JSON)" dari perangkat lain

   Prinsip:
   - Idempoten: kunci = ID asli. Data yang sudah ada di Supabase dan lebih
     baru TIDAK ditimpa (dilewati).
   - Bentrok ID (dua perangkat sama-sama membuat TRS004 untuk orang berbeda)
     diberi ID baru berurutan + pemetaan idLama -> idBaru ditulis ke laporan.
   - Tidak pernah menghapus data cloud (memakai Cloud.koleksiGabung).
   - Tidak pernah menghapus data lokal; hanya MENANDAI sudah diimpor dan
     menyediakan tombol "Bersihkan data lokal" yang minta konfirmasi.
   ====================================================================== */
var Impor = (function () {

  var TANDA_SUDAH = 'pbts_impor_sudah';

  // ---- Pemetaan entitas lokal -> nama koleksi cloud -------------------
  function daftarSumber() {
    if (typeof DataAPI !== 'undefined' && DataAPI && DataAPI.ENTITAS) {
      return DataAPI.ENTITAS;
    }
    return [];
  }

  // ---- Pemindaian ------------------------------------------------------
  function bacaLocalStorageMentah() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        var mentah = localStorage.getItem(k);
        try { out[k] = JSON.parse(mentah); } catch (e) { out[k] = mentah; }
      }
    } catch (e) {}
    return out;
  }

  function bacaIndexedDb() {
    var DB_LIST = [
      { nama: 'pbts_files', store: 'files', label: 'berkas (KK/akte/ijazah/sertifikat/bukti/foto jurnal)' },
      { nama: 'pbts_foto', store: 'foto', label: 'foto landing' }
    ];
    return DB_LIST.reduce(function (janji, d) {
      return janji.then(function (out) {
        return new Promise(function (resolve) {
          if (typeof indexedDB === 'undefined') { out[d.label] = []; resolve(out); return; }
          var req;
          try { req = indexedDB.open(d.nama); } catch (e) { out[d.label] = []; resolve(out); return; }
          req.onerror = function () { out[d.label] = []; resolve(out); };
          req.onsuccess = function (e) {
            var db = e.target.result;
            if (!db.objectStoreNames || !db.objectStoreNames.contains(d.store)) {
              try { db.close(); } catch (e2) {}
              out[d.label] = [];
              resolve(out);
              return;
            }
            var all;
            try {
              all = db.transaction(d.store, 'readonly').objectStore(d.store).getAll();
            } catch (e2) {
              out[d.label] = [];
              resolve(out);
              return;
            }
            all.onsuccess = function () {
              try { db.close(); } catch (e3) {}
              out[d.label] = all.result || [];
              resolve(out);
            };
            all.onerror = function () {
              try { db.close(); } catch (e4) {}
              out[d.label] = [];
              resolve(out);
            };
          };
        });
      });
    }, Promise.resolve({}));
  }

  // Ringkasan jumlah per jenis data untuk ditampilkan sebelum impor.
  function pindai(sumber) {
    var janji = sumber ? Promise.resolve(sumber) : Promise.resolve().then(function () {
      return { localStorage: bacaLocalStorageMentah() };
    }).then(function (o) {
      return bacaIndexedDb().then(function (idb) {
        o.indexeddb = idb;
        return o;
      });
    });

    return janji.then(function (data) {
      var ls = data.localStorage || {};
      var baris = [];
      daftarSumber().forEach(function (e) {
        var kunci = (e.sumber === 'eks' ? 'ekskul_' : 'pbts_') + e.nama;
        var v = ls[kunci];
        if (Array.isArray(v) && v.length) {
          baris.push({ jenis: e.cloud, label: e.cloud, jumlah: v.length, sumber: 'localStorage' });
        }
      });
      var idb = data.indexeddb || {};
      Object.keys(idb).forEach(function (k) {
        if ((idb[k] || []).length) {
          baris.push({ jenis: 'berkas', label: k, jumlah: idb[k].length, sumber: 'IndexedDB' });
        }
      });
      return {
        baris: baris,
        total: baris.reduce(function (n, r) { return n + r.jumlah; }, 0),
        data: data
      };
    });
  }

  // ---- Alat bantu ID ---------------------------------------------------
  function waktuRekam(r) {
    if (!r || typeof r !== 'object') return 0;
    var v = r.diperbarui_pada || r.diperbaruiPada || r.dibuat_pada || r.dibuatPada || r.waktu || r.tanggal;
    var t = v ? Date.parse(v) : 0;
    return isNaN(t) ? 0 : t;
  }

  function samaIsi(a, b) {
    return JSON.stringify(a || null) === JSON.stringify(b || null);
  }

  function nomorBaru(daftar, pola) {
    // pola: { prefix: 'TRS', pad: 3, ekstrak: /TRS(\d+)/ }
    var max = 0;
    daftar.forEach(function (r) {
      var m = pola.ekstrak.exec(String((r && (r.id_atlet || r.idAtlet || r.id_siswa || r.idSiswa || r.id)) || ''));
      if (m) max = Math.max(max, Number(m[1]));
    });
    return pola.prefix + String(max + 1).padStart(pola.pad, '0');
  }

  var POLA_ID = {
    athletes: { bidang: 'id_atlet', prefix: 'TRS', pad: 3, ekstrak: /TRS(\d+)/ },
    students: { bidang: 'id_siswa', prefix: 'EKS-', pad: 3, ekstrak: /EKS-(\d+)/ },
    eks_siswa: { bidang: 'id_siswa', prefix: 'EKS-', pad: 3, ekstrak: /EKS-(\d+)/ }
  };

  // ---- Impor satu koleksi ---------------------------------------------
  function imporKoleksi(cloud, lokal, onKemajuan) {
    if (!lokal || !lokal.length) {
      return Promise.resolve({ jenis: cloud, berhasil: 0, dilewati: 0, bentrok: 0, galat: 0, pemetaan: [] });
    }
    return Cloud.koleksiMuat(cloud).then(function (cloudRows) {
      if (cloudRows === null) {
        throw new Error('Tidak bisa membaca tabel "' + cloud + '" dari Supabase. ' +
          'Pastikan koneksi dan berkas migrasi SQL sudah dijalankan.');
      }
      var byId = {};
      cloudRows.forEach(function (r) { if (r && r.id) byId[String(r.id)] = r; });

      var hasil = { jenis: cloud, berhasil: 0, dilewati: 0, bentrok: 0, galat: 0, pemetaan: [] };
      var akanTulis = [];
      var semua = cloudRows.slice();
      var pola = POLA_ID[cloud] || null;

      lokal.forEach(function (r) {
        if (!r || typeof r !== 'object') { hasil.galat++; return; }
        var idLama = String(r.id || '');
        if (!idLama) { hasil.galat++; return; }

        var ada = byId[idLama];
        if (!ada) {
          akanTulis.push(r);
          semua.push(r);
          byId[idLama] = r;
          hasil.berhasil++;
          return;
        }
        if (samaIsi(ada, r)) {
          hasil.dilewati++;
          return;
        }
        var tLokal = waktuRekam(r);
        var tCloud = waktuRekam(ada);
        if (tLokal && tCloud && tLokal > tCloud) {
          // Data lokal lebih baru: timpa (dengan ID yang sama).
          akanTulis.push(r);
          byId[idLama] = r;
          hasil.berhasil++;
          return;
        }
        if (tLokal && tCloud && tLokal < tCloud) {
          // Data cloud lebih baru: jangan ditimpa.
          hasil.dilewati++;
          return;
        }
        // Bentrok: ID sama, isi beda, waktu tidak bisa memutuskan.
        if (pola) {
          var idBaru = nomorBaru(semua, pola);
          var salinan = JSON.parse(JSON.stringify(r));
          salinan.id = idBaru;
          salinan[pola.bidang] = idBaru;
          salinan.id_asli_impor = idLama;
          akanTulis.push(salinan);
          semua.push(salinan);
          byId[idBaru] = salinan;
          hasil.bentrok++;
          hasil.pemetaan.push({ idLama: idLama, idBaru: idBaru, jenis: cloud });
        } else {
          hasil.dilewati++;
        }
      });

      if (!akanTulis.length) return hasil;
      return Cloud.koleksiGabung(cloud, akanTulis).then(function (ok) {
        if (!ok) {
          hasil.berhasil = 0;
          hasil.bentrok = 0;
          hasil.galat += akanTulis.length;
        }
        if (onKemajuan) onKemajuan(cloud, hasil);
        return hasil;
      });
    });
  }

  // ---- Impor berkas (IndexedDB -> Supabase Storage privat) -------------
  function imporBerkas(idb, onKemajuan) {
    var total = 0, berhasil = 0, galat = 0;
    var janji = Promise.resolve();
    Object.keys(idb || {}).forEach(function (label) {
      (idb[label] || []).forEach(function (rec) {
        janji = janji.then(function () {
          if (typeof Cloud === 'undefined' || !Cloud || !Cloud.unggahPrivat) { galat++; return; }
          var blob = rec && (rec.blob || rec.data);
          if (!blob) { galat++; return; }
          if (typeof blob === 'string' && blob.indexOf('data:') === 0 && Cloud.unggahDataUrl) {
            return Cloud.unggahDataUrl(blob, 'impor', (rec.nama || 'berkas')).then(function () {
              total++; berhasil++;
            }, function () { total++; galat++; });
          }
          return Cloud.unggahPrivat(blob, { nama: rec.nama, tipe: rec.tipe, ukuran: rec.ukuran }, 'impor').then(function () {
            total++; berhasil++;
          }, function () { total++; galat++; });
        });
      });
    });
    return janji.then(function () {
      var hasil = { jenis: 'berkas', label: 'IndexedDB -> Supabase Storage', berhasil: berhasil, dilewati: 0, bentrok: 0, galat: galat, pemetaan: [] };
      if (onKemajuan) onKemajuan('berkas', hasil);
      return hasil;
    });
  }

  // ---- Jalankan impor --------------------------------------------------
  // sumber: 'lokal' | objek hasil ekspor { localStorage, indexeddb }
  function jalankan(sumber, onKemajuan) {
    var janjiData = (sumber && sumber !== 'lokal' && sumber.localStorage)
      ? Promise.resolve(sumber)
      : pindai().then(function (h) { return h.data; });

    return janjiData.then(function (data) {
      var ls = data.localStorage || {};
      var rincian = [];
      var janji = Promise.resolve();

      daftarSumber().forEach(function (e) {
        var kunci = (e.sumber === 'eks' ? 'ekskul_' : 'pbts_') + e.nama;
        var lokal = ls[kunci];
        janji = janji.then(function () {
          return imporKoleksi(e.cloud, Array.isArray(lokal) ? lokal : [], onKemajuan).then(function (h) {
            rincian.push(h);
          }, function (err) {
            rincian.push({
              jenis: e.cloud, berhasil: 0, dilewati: 0, bentrok: 0, galat: 1,
              pemetaan: [], pesan: err && err.message ? err.message : String(err)
            });
          });
        });
      });

      return janji.then(function () {
        return imporBerkas(data.indexeddb || {}, onKemajuan).then(function (h) {
          rincian.push(h);
        });
      }).then(function () {
        var total = rincian.reduce(function (a, r) {
          a.berhasil += r.berhasil; a.dilewati += r.dilewati;
          a.bentrok += r.bentrok; a.galat += r.galat;
          return a;
        }, { berhasil: 0, dilewati: 0, bentrok: 0, galat: 0 });
        var pemetaan = [];
        rincian.forEach(function (r) {
          (r.pemetaan || []).forEach(function (p) { pemetaan.push(p); });
        });
        return {
          waktu: new Date().toISOString(),
          total: total,
          pemetaan: pemetaan,
          rincian: rincian
        };
      });
    });
  }

  // ---- Impor dari berkas JSON hasil ekspor -----------------------------
  function dariBerkas(file, onKemajuan) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('Tidak ada berkas yang dipilih.')); return; }
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error('Berkas tidak bisa dibaca.')); };
      fr.onload = function () {
        var obj;
        try {
          obj = JSON.parse(String(fr.result));
        } catch (e) {
          reject(new Error('Berkas bukan JSON yang valid.'));
          return;
        }
        if (!obj || typeof obj !== 'object' || !obj.localStorage) {
          reject(new Error('Berkas bukan hasil "Ekspor Cadangan" yang sah.'));
          return;
        }
        jalankan(obj, onKemajuan).then(resolve, reject);
      };
      fr.readAsText(file);
    });
  }

  // ---- Penandaan & pembersihan ----------------------------------------
  function tandaiSudahDiimpor() {
    try {
      localStorage.setItem(TANDA_SUDAH, new Date().toISOString());
    } catch (e) {}
  }

  function sudahDiimpor() {
    try { return localStorage.getItem(TANDA_SUDAH) || ''; } catch (e) { return ''; }
  }

  // Hapus data bisnis lokal. HANYA dipanggil setelah konfirmasi eksplisit.
  // Sesi login dan preferensi UI kecil tidak ikut dihapus.
  function bersihkanLokal() {
    var dijaga = ['pbts_session', 'ekskul_session', 'pbts_menu_config_v5',
      'pbts_bersih_v1', 'pbts_jadwal_seeded_v1', 'pbts_jadwal_dedup_v2',
      'pbts_lokasi_alamat_v3', 'pbts_lokasi_migrasi_v2', 'ekskul_akun_pelatih_v1', TANDA_SUDAH];
    var dihapus = [];
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (!k) continue;
        if (dijaga.indexOf(k) !== -1) continue;
        if (k.indexOf('pbts_') === 0 || k.indexOf('ekskul_') === 0) {
          localStorage.removeItem(k);
          dihapus.push(k);
        }
      }
    } catch (e) {}
    return { dihapus: dihapus, jumlah: dihapus.length };
  }

  function laporanTeks(l) {
    var baris = [];
    baris.push('IMPOR SELESAI - ' + (l.waktu || ''));
    baris.push('Berhasil: ' + l.total.berhasil + '  Dilewati: ' + l.total.dilewati +
      '  Bentrok: ' + l.total.bentrok + '  Galat: ' + l.total.galat);
    baris.push('');
    baris.push('Per jenis data:');
    (l.rincian || []).forEach(function (r) {
      if (!r.berhasil && !r.dilewati && !r.bentrok && !r.galat) return;
      baris.push('  ' + r.jenis + ': berhasil ' + r.berhasil + ', dilewati ' + r.dilewati +
        ', bentrok ' + r.bentrok + ', galat ' + r.galat + (r.pesan ? ' (' + r.pesan + ')' : ''));
    });
    if ((l.pemetaan || []).length) {
      baris.push('');
      baris.push('Pemetaan ID bentrok (ID lama -> ID baru):');
      l.pemetaan.forEach(function (p) {
        baris.push('  ' + p.jenis + ': ' + p.idLama + ' -> ' + p.idBaru);
      });
    }
    return baris.join('\n');
  }

  return {
    pindai: pindai,
    jalankan: jalankan,
    dariBerkas: dariBerkas,
    tandaiSudahDiimpor: tandaiSudahDiimpor,
    sudahDiimpor: sudahDiimpor,
    bersihkanLokal: bersihkanLokal,
    laporanTeks: laporanTeks
  };
})();
