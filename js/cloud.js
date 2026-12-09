/* ======================================================================
   Cloud - penyimpanan foto terpusat + sinkronisasi data antar perangkat

   Backend: Supabase (Postgres + Storage) via REST, tanpa SDK tambahan.

   Model penyimpanan mengikuti pola lama (kompatibel):
   - Tabel "dokumen" (koleksi, id, data jsonb) menggantikan koleksi
     Tabel "dokumen": users, athletes, matches, logbook_entries, jadwal_sesi,
     lokasi_latihan, landing, foto_landing.
   - Foto/berkas diunggah ke Supabase Storage (bucket publik) -> URL publik.
   - Sinkronisasi: pull saat mulai, push setiap perubahan lokal (debounce),
     push awal bila koleksi cloud masih kosong, dan push ditahan sampai
     pull selesai sehingga data cloud tidak pernah terhapus secara keliru.

   Bila Supabase tidak dikonfigurasi / tidak terjangkau, aplikasi tetap
   berjalan seperti semula (data lokal) supaya tidak memutus fitur.
   ====================================================================== */
var Cloud = (function () {

  // Konfigurasi: diprioritaskan dari js/env.js (diisi saat build dari
  // variabel lingkungan Vercel), lalu memakai nilai bawaan di bawah.
  // Keduanya kunci PUBLIK - service_role key tidak pernah ada di klien.
  var KONFIG = {
    url: 'https://ezhdjhusesuwnngurouj.supabase.co', // Project URL Supabase
    anonKey: 'sb_publishable_y4stesbeGz8o-npBQG5epA_EgYYMcod', // publishable key (aman untuk browser)
    bucket: 'foto'        // bucket Storage publik untuk foto/berkas
  };
  try {
    if (typeof window !== 'undefined' && window.SUPABASE_CONFIG) {
      var cfgLuar = window.SUPABASE_CONFIG;
      // Mode uji/lokal: set window.SUPABASE_CONFIG = { nonaktif: true }
      // SEBELUM cloud.js dimuat supaya aplikasi tidak pernah menyentuh
      // Supabase produksi dari harness pengujian.
      if (cfgLuar.nonaktif === true) {
        KONFIG.url = '';
        KONFIG.anonKey = '';
      } else {
        if (cfgLuar.url) KONFIG.url = cfgLuar.url;
        if (cfgLuar.anonKey) KONFIG.anonKey = cfgLuar.anonKey;
      }
    }
  } catch (e) {}

  var MAKS_FOTO = 2 * 1024 * 1024;
  var MAKS_LISENSI = 2 * 1024 * 1024;
  var MAKS_DATA_URL = 8 * 1024 * 1024;
  var status = 'idle';      // idle | memuat | siap | gagal
  var janjiSiap = null;
  var sudahSinkron = false;
  var sudahMigrasi = false;
  var galatMuat = '';       // penyebab koneksi/init gagal (asli)

  // Error dengan pesan jelas + kode/status asli (untuk ditampilkan & di-log).
  function galat(kode, pesan, detail) {
    var e = new Error(pesan);
    e.kode = kode || 'unknown';
    e.detail = detail || '';
    try {
      console.error('[Cloud]', e.kode, pesan, detail || '');
    } catch (e2) {}
    return e;
  }

  function validasiKONFIG() {
    var kurang = [];
    ['url', 'anonKey'].forEach(function (k) {
      if (!KONFIG[k] || !String(KONFIG[k]).trim()) kurang.push(k);
    });
    return kurang;
  }

  function dasar() {
    return String(KONFIG.url || '').replace(/\/+$/, '');
  }

  function header(auth) {
    // Bila pengguna sudah login lewat Supabase Auth, sertakan JWT-nya agar
    // Row Level Security dapat membedakan peran. Bila belum, tetap memakai
    // anon key seperti biasa (halaman publik & sebelum migrasi auth).
    var jwt = '';
    try {
      if (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && typeof SupabaseAuth.token === 'function') {
        jwt = SupabaseAuth.token() || '';
      }
    } catch (e) {}
    var h = {
      'apikey': KONFIG.anonKey || '',
      'Content-Type': 'application/json'
    };
    if (auth !== false) h['Authorization'] = 'Bearer ' + (jwt || KONFIG.anonKey || '');
    return h;
  }

  // Siapkan koneksi (uji ringan ke REST). Aman dipanggil berulang.
  function muatSdk() {
    if (status === 'siap') return Promise.resolve(true);
    if (janjiSiap) return janjiSiap;
    status = 'memuat';
    var kurang = validasiKONFIG();
    if (kurang.length) {
      status = 'gagal';
      galatMuat = 'Konfigurasi Supabase belum diisi (' + kurang.join(', ') + ') di js/cloud.js.';
      return Promise.resolve(false);
    }
    janjiSiap = fetch(dasar() + '/rest/v1/dokumen?select=koleksi&limit=1', {
      method: 'GET',
      headers: header()
    }).then(function (res) {
      if (!res.ok) {
        throw new Error('HTTP ' + res.status + ' ' + (res.statusText || ''));
      }
      status = 'siap';
      return true;
    }).catch(function (e) {
      status = 'gagal';
      galatMuat = 'Koneksi ke Supabase gagal: ' + ((e && e.message) || e);
      return false;
    });
    return janjiSiap;
  }

  function init() {
    // Perbarui token Supabase Auth bila pengguna sudah login, lalu sinkron.
    var siapkan = (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && SupabaseAuth.segarkan)
      ? Promise.resolve(SupabaseAuth.segarkan()).catch(function () { return null; })
      : Promise.resolve(null);
    return siapkan.then(function () {
      return muatSdk();
    }).then(function (ok) {
      if (ok && !sudahSinkron) {
        sudahSinkron = true;
        mulaiSinkron();
        mulaiPolling(30);
      }
      return ok;
    });
  }

  // Untuk halaman PUBLIK (landing page): hanya memuat dokumen "landing"
  // (konfigurasi, ringkasan angka, daftar atlet publik). TIDAK menarik
  // koleksi users/athletes dan TIDAK memasang langganan push, sehingga data
  // pribadi - termasuk hash kata sandi - tidak pernah turun ke peramban
  // pengunjung. Ini juga yang membuat angka & daftar atlet selalu sumbernya
  // data PB Trisula (mode club), bukan Ekstrakurikuler.
  function initRingan() {
    return muatSdk().then(function (ok) {
      if (ok) muatLanding();
      return ok;
    });
  }

  function diagnosa() {
    return {
      status: status,
      sdkTersedia: status === 'siap',
      konfigKurang: validasiKONFIG(),
      proyek: dasar(),
      bucket: KONFIG.bucket || '',
      galatMuat: galatMuat,
      galatAuth: ''
    };
  }

  function terjemahkanGalatHttp(res, konteks) {
    var kode = String((res && res.status) || 'unknown');
    var pesan;
    if (kode === '401' || kode === '403') {
      pesan = 'Tidak punya izin akses Supabase (periksa anon key / RLS).';
    } else if (kode === '404') {
      pesan = 'Tabel/bucket tidak ditemukan di Supabase — jalankan tools/supabase-schema.sql.';
    } else if (kode === '413' || kode === '400') {
      pesan = 'Data/berkas ditolak Supabase (ukuran/format).';
    } else {
      pesan = 'Koneksi ke Supabase gagal (jaringan/server' + (konteks ? ': ' + konteks : '') + ').';
    }
    return galat('supabase/' + kode, pesan + ' [kode: ' + kode + ']', (res && res.statusText) || '');
  }

  /* ---------- baris tabel dokumen (tanpa hapus) ---------- */

  function barisSimpan(koleksi, rows) {
    return muatSdk().then(function (ok) {
      if (!ok) throw galat('sdk', 'Layanan cloud tidak tersedia: ' + (galatMuat || 'konfigurasi belum diisi.'));
      var h = header();
      h['Prefer'] = 'resolution=merge-duplicates,return=minimal';
      return fetch(dasar() + '/rest/v1/dokumen', {
        method: 'POST',
        headers: h,
        body: JSON.stringify(rows.map(function (r) {
          return {
            koleksi: koleksi,
            id: String(r.id || 'config'),
            data: r.data !== undefined ? r.data : r,
            diperbarui_pada: new Date().toISOString()
          };
        }))
      }).then(function (res) {
        if (!res.ok) throw terjemahkanGalatHttp(res, koleksi);
        return true;
      });
    });
  }

  function barisHapus(koleksi, id) {
    if (!id) return Promise.resolve(false);
    return muatSdk().then(function (ok) {
      if (!ok) return false;
      return fetch(dasar() + '/rest/v1/dokumen?koleksi=eq.' + encodeURIComponent(koleksi) +
        '&id=eq.' + encodeURIComponent(String(id)), {
        method: 'DELETE',
        headers: header()
      }).then(function (res) {
        return res.ok;
      }, function () {
        return false;
      });
    });
  }

  function barisBaca(koleksi, id) {
    return muatSdk().then(function (ok) {
      if (!ok) return null;
      return fetch(dasar() + '/rest/v1/dokumen?select=data&koleksi=eq.' + encodeURIComponent(koleksi) +
        '&id=eq.' + encodeURIComponent(String(id)), {
        method: 'GET',
        headers: header()
      }).then(function (res) {
        if (!res.ok) return null;
        return res.json();
      }).then(function (rows) {
        if (!rows || !rows.length) return null;
        return rows[0].data || null;
      }).catch(function () {
        return null;
      });
    });
  }

  /* ---------- unggah foto / berkas ke Supabase Storage ---------- */

  function unggah(file, folder, validasi) {
    var pesan = validasi ? validasi(file) : '';
    if (pesan) return Promise.reject(galat('validasi', pesan, file && file.name));
    return muatSdk().then(function (ok) {
      if (!ok) {
        throw galat('sdk', 'Layanan cloud tidak tersedia: ' + (galatMuat || 'konfigurasi Supabase belum diisi.'), JSON.stringify(diagnosa()));
      }
      var aman = String(file.name || 'berkas').replace(/[^\w.\-]+/g, '-').slice(-60);
      var namaFile = Date.now().toString(36) + '-' + aman;
      var path = String(folder || 'foto').replace(/^\/+|\/+$/g, '') + '/' + namaFile;
      var h = {
        'apikey': KONFIG.anonKey || '',
        'Authorization': 'Bearer ' + (KONFIG.anonKey || ''),
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'true'
      };
      return fetch(dasar() + '/storage/v1/object/' + encodeURIComponent(KONFIG.bucket) + '/' + path, {
        method: 'POST',
        headers: h,
        body: file
      }).then(function (res) {
        if (!res.ok) {
          throw galat('storage/' + res.status,
            res.status === 404
              ? 'Bucket "' + KONFIG.bucket + '" belum ada di Supabase Storage — buat bucket publik tersebut (lihat panduan aktivasi).'
              : 'Gagal unggah ke Supabase Storage (HTTP ' + res.status + ').',
            res.statusText || '');
        }
        return {
          url: dasar() + '/storage/v1/object/public/' + encodeURIComponent(KONFIG.bucket) + '/' + path,
          nama: file.name || namaFile,
          tipe: file.type || '',
          ukuran: file.size || 0
        };
      });
    });
  }

  // Unggah foto ke Storage dan kembalikan URL publiknya (bisa dibuka tanpa
  // login). Melempar Error dengan pesan jelas + kode asli bila gagal.
  function unggahPublik(sumber, folder, nama) {
    var janjiBerkas;
    if (typeof sumber === 'string' && sumber.indexOf('data:') === 0) {
      janjiBerkas = Promise.resolve().then(function () {
        return dataUrlKeBerkas(sumber, nama);
      });
    } else {
      janjiBerkas = Promise.resolve(sumber);
    }
    return janjiBerkas.then(function (berkas) {
      return unggah(berkas, folder, null).then(function (hasil) {
        return hasil.url;
      });
    });
  }

  function dataUrlKeBerkas(dataUrl, nama) {
    var blob = dataUrlKeBlob(dataUrl);
    try {
      return new File([blob], nama || 'foto.jpg', { type: blob.type || 'image/jpeg' });
    } catch (e) {
      return blob;
    }
  }

  function dataUrlKeBlob(dataUrl) {
    var potongan = String(dataUrl).split(',');
    var meta = potongan[0] || '';
    var isi = potongan[1] || '';
    var tipe = /data:([^;]+)/.exec(meta);
    var biner = atob(isi);
    var arr = new Uint8Array(biner.length);
    for (var i = 0; i < biner.length; i++) arr[i] = biner.charCodeAt(i);
    return new Blob([arr], { type: (tipe && tipe[1]) || 'image/jpeg' });
  }

  /* ---------- penyimpanan foto lewat tabel dokumen ----------
     Dipakai landing page (foto publik). ID dokumen dibuat aplikasi,
     disimpan sebagai { id, data: <data URL>, dibuat_pada }. */

  var KOLEKSI_FOTO = 'foto_landing';

  // Simpan data URL foto -> ID dokumen di cloud.
  function fotoDbSimpan(dataUrl) {
    if (!dataUrl || String(dataUrl).indexOf('data:') !== 0 || String(dataUrl).length > MAKS_DATA_URL) {
      return Promise.reject(galat('foto/ukuran',
        'Ukuran foto terlalu besar (maksimal ' + Math.round(MAKS_DATA_URL / 1024 / 1024) + ' MB).',
        String(dataUrl || '').length + ' karakter'));
    }
    var id = 'fp_' + Date.now().toString(36) + Math.floor(Math.random() * 10000);
    return barisSimpan(KOLEKSI_FOTO, [{
      id: id,
      data: {
        id: id,
        data: String(dataUrl),
        dibuat_pada: new Date().toISOString()
      }
    }]).then(function () {
      return id;
    }).catch(function (e) {
      throw e && e.kode ? e : galat('foto/gagal', 'Gagal menyimpan foto ke cloud.', String(e && e.message || e));
    });
  }

  // Muat semua foto publik dari cloud -> [{ id, data }].
  function fotoDbSemua() {
    return koleksiMuat(KOLEKSI_FOTO).then(function (rows) {
      var out = [];
      (rows || []).forEach(function (r) {
        if (r && r.data) out.push({ id: r.id, data: r.data });
      });
      return out;
    }, function () {
      return [];
    });
  }

  function fotoDbHapus(id) {
    return barisHapus(KOLEKSI_FOTO, id);
  }

  /* ---------- ringkasan publik: jumlah atlet & asisten ----------
     Dokumen "landing/ringkasan" hanya berisi ANGKA (tanpa data pribadi),
     bisa dibaca pengunjung tanpa login, diperbarui oleh dashboard. */

  function ringkasanTulis(data) {
    var isi = {
      id: 'ringkasan',
      jumlahAtlet: Number(data && data.jumlahAtlet) || 0,
      jumlahAsisten: Number(data && data.jumlahAsisten) || 0,
      pertandinganTerakhir: (data && data.pertandinganTerakhir) || null,
      diperbarui: new Date().toISOString()
    };
    return barisSimpan('landing', [{ id: 'ringkasan', data: isi }]).then(function () {
      return true;
    }).catch(function (e) {
      throw e && e.kode ? e : galat('ringkasan/gagal', 'Gagal menyimpan ringkasan ke cloud.', String(e && e.message || e));
    });
  }

  function ringkasanBaca() {
    return barisBaca('landing', 'ringkasan').then(function (d) {
      if (!d) return null;
      return {
        jumlahAtlet: Number(d.jumlahAtlet) || 0,
        jumlahAsisten: Number(d.jumlahAsisten) || 0,
        pertandinganTerakhir: d.pertandinganTerakhir || null,
        diperbarui: d.diperbarui || ''
      };
    });
  }

  /* ---------- daftar atlet publik (landing page) ----------
     Dokumen "landing/daftar_atlet" hanya berisi field yang AMAN untuk
     publik (id, nama, sekolah, jk, foto) dari atlet CLUB yang berstatus
     aktif. Tidak ada no HP, alamat, orang tua, akun, atau hash sandi.
     Data Ekstrakurikuler TIDAK pernah masuk ke sini. */

  function daftarAtletTulis(daftar) {
    var isi = {
      id: 'daftar_atlet',
      daftar: (Array.isArray(daftar) ? daftar : []).map(function (a) {
        return {
          id: a && a.id ? String(a.id) : '',
          nama: a && a.nama ? String(a.nama) : '',
          sekolah: a && a.sekolah ? String(a.sekolah) : '',
          jk: a && a.jk ? String(a.jk) : '',
          foto: (a && a.foto && String(a.foto).indexOf('data:') !== 0) ? String(a.foto) : ''
        };
      }),
      diperbarui: new Date().toISOString()
    };
    return barisSimpan('landing', [{ id: 'daftar_atlet', data: isi }]).then(function () {
      return true;
    }).catch(function (e) {
      throw e && e.kode ? e : galat('daftar-atlet/gagal', 'Gagal menyimpan daftar atlet publik.', String(e && e.message || e));
    });
  }

  function daftarAtletBaca() {
    return barisBaca('landing', 'daftar_atlet').then(function (d) {
      if (!d) return null;
      return Array.isArray(d.daftar) ? d.daftar : [];
    });
  }

  function validasiGambar(file, maks) {
    if (!file) return 'Pilih file terlebih dahulu.';
    var tipe = String(file.type || '');
    var nama = String(file.name || '');
    if (!/^image\//.test(tipe) && !/\.(jpe?g|png|webp)$/i.test(nama)) {
      return 'Format file harus berupa gambar JPG, PNG, atau WEBP.';
    }
    if (file.size > (maks || MAKS_FOTO)) {
      return 'Ukuran file maksimal ' + Math.round((maks || MAKS_FOTO) / 1024 / 1024) + ' MB.';
    }
    return '';
  }

  function validasiBerkas(file, maks) {
    if (!file) return 'Pilih file terlebih dahulu.';
    var tipe = String(file.type || '');
    var nama = String(file.name || '');
    if (!/^image\//.test(tipe) && !/pdf/i.test(tipe) && !/\.(pdf|jpe?g|png|webp)$/i.test(nama)) {
      return 'Format file harus PDF, JPG, PNG, atau WEBP.';
    }
    if (file.size > (maks || MAKS_LISENSI)) {
      return 'Ukuran file maksimal ' + Math.round((maks || MAKS_LISENSI) / 1024 / 1024) + ' MB.';
    }
    return '';
  }

  function unggahFoto(file, folder) {
    return unggah(file, folder || 'foto', function (f) {
      return validasiGambar(f, MAKS_FOTO);
    });
  }

  function unggahBerkas(file, folder) {
    return unggah(file, folder || 'berkas', function (f) {
      return validasiBerkas(f, MAKS_LISENSI);
    });
  }

  // Unggah data URL ke cloud. Bila gagal, MELEMPAR error dengan pesan jelas
  // (pemanggil yang menentukan fallback).
  function unggahAtauLokal(dataUrl, folder, nama) {
    return unggahPublik(dataUrl, folder, nama || 'foto.jpg');
  }

  function unggahDataUrl(dataUrl, folder, nama) {
    try {
      return unggahPublik(dataUrl, folder, nama).then(function (url) {
        return url;
      }, function () {
        return null;
      });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  function hapusFile(url) {
    if (!url || typeof url !== 'string') return Promise.resolve(false);
    // Hanya hapus objek milik project ini (URL Storage Supabase).
    if (url.indexOf('/storage/v1/object/') === -1 || (dasar() && url.indexOf(dasar()) !== 0)) {
      return Promise.resolve(false);
    }
    // URL publik: /storage/v1/object/public/{bucket}/{path} -> hapus {bucket}/{path}
    var m = /\/storage\/v1\/object\/(?:public\/)?[^/]+\/(.+)$/.exec(url);
    if (!m) return Promise.resolve(false);
    return muatSdk().then(function (ok) {
      if (!ok) return false;
      return fetch(dasar() + '/storage/v1/object/' + encodeURIComponent(KONFIG.bucket) + '/' + m[1], {
        method: 'DELETE',
        headers: header()
      }).then(function (res) {
        return res.ok;
      }, function () {
        return false;
      });
    });
  }

  /* ---------- tabel dokumen: muat / tulis koleksi ---------- */

  function bersih(obj) {
    if (obj === null || obj === undefined) return null;
    if (Array.isArray(obj)) return obj.map(bersih);
    if (typeof obj !== 'object') return obj;
    var out = {};
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (v === undefined) return;
      if (typeof v === 'string' && v.length > 400000) return; // hindari payload ekstrem
      out[k] = bersih(v);
    });
    return out;
  }

  // Muat satu koleksi -> [record] atau null bila gagal muat.
  function koleksiMuat(nama) {
    return muatSdk().then(function (ok) {
      if (!ok) return null;
      return fetch(dasar() + '/rest/v1/dokumen?select=data&koleksi=eq.' + encodeURIComponent(nama), {
        method: 'GET',
        headers: header()
      }).then(function (res) {
        if (!res.ok) throw terjemahkanGalatHttp(res, nama);
        return res.json();
      }).then(function (rows) {
        return (rows || []).map(function (r) {
          return r.data || {};
        });
      }).catch(function (e) {
        try {
          console.warn('[Cloud] gagal memuat koleksi ' + nama + ':', (e && e.message) || e);
        } catch (e2) {}
        // Gagal muat (jaringan/dsb): jangan dianggap koleksi kosong,
        // karena bisa memicu unggah yang menghapus data cloud.
        return null;
      });
    });
  }

  // Tulis koleksi ke cloud: UPSERT saja. TIDAK PERNAH menghapus baris cloud
  // yang tidak ada di daftar lokal.
  //
  // Catatan penting: versi sebelumnya menghapus baris cloud yang tidak ada
  // secara lokal ("agar penghapusan ikut tersinkron"). Perilaku itu sudah
  // terbukti MENGHAPUS DATA PRODUKSI ketika satu perangkat memiliki cache
  // lokal yang belum lengkap (misalnya setelah sinkronisasi gagal di tengah
  // jalan, atau saat harness uji berjalan dengan data kosong). Karena itu
  // penghapusan dimatikan: data yang sudah tersimpan tidak akan hilang hanya
  // karena tidak ada di satu perangkat.
  function koleksiTulis(nama, items) {
    if (!items) return Promise.resolve(false);
    return muatSdk().then(function (ok) {
      if (!ok) return false;
      var daftar = (Array.isArray(items) ? items : [items]).filter(Boolean);
      if (!daftar.length) return true;
      return barisSimpan(nama, daftar.map(function (it) {
        var id = String(it.id || 'config');
        var salin = {};
        for (var k in it) {
          if (Object.prototype.hasOwnProperty.call(it, k)) salin[k] = it[k];
        }
        salin.id = id;
        return { id: id, data: bersih(salin) };
      })).then(function () {
        return true;
      }, function () {
        return false;
      });
    });
  }

  /* ---------- sinkronisasi koleksi antar perangkat ---------- */
  // SEMUA koleksi data bisnis ikut tersinkron (PB Trisula + Ekstrakurikuler)
  // lewat satu lapisan akses data (js/data-api.js). Daftar dihitung saat
  // pertama dipakai supaya modul bisa dimuat dalam urutan apa pun.
  var _daftarKoleksi = null;
  function koleksiSemua() {
    if (_daftarKoleksi) return _daftarKoleksi;
    if (typeof DataAPI !== 'undefined' && DataAPI && DataAPI.daftarCloud) {
      _daftarKoleksi = DataAPI.daftarCloud();
    } else {
      _daftarKoleksi = ['users', 'athletes', 'matches', 'logbook_entries', 'jadwal_sesi', 'lokasi_latihan'];
    }
    return _daftarKoleksi;
  }

  // Baca satu koleksi dari penyimpanan lokal lewat lapisan akses data.
  function bacaKoleksi(nama) {
    if (typeof DataAPI !== 'undefined' && DataAPI && DataAPI.baca) {
      return DataAPI.baca(nama);
    }
    return (typeof Store !== 'undefined' && Store) ? Store.all(nama) : [];
  }
  // Push ditahan sampai pull awal selesai agar penggabungan data cloud+lokal
  // tidak pernah menghapus dokumen cloud yang belum sempat dimuat.
  var pullSelesai = false;
  var pushTertunda = {};

  function muatSatuKoleksi(nama) {
    return koleksiMuat(nama).then(function (rows) {
      if (rows === null) {
        selesaiSatu();
        return;
      }
      if (!rows.length) {
        // Koleksi cloud masih kosong: unggah data lokal sekali agar sinkron
        // lintas perangkat langsung berfungsi (bukan menunggu perubahan).
        try {
          var lokalAwal = bacaKoleksi(nama);
          if (lokalAwal.length) koleksiTulis(nama, lokalAwal);
        } catch (e) {}
        selesaiSatu();
        return;
      }
      // Tulis lewat lapisan akses data agar pendengar (tabel dashboard,
      // modul ekskul, dst.) ikut diperbarui - bukan localStorage polos.
      try {
        if (typeof DataAPI !== 'undefined' && DataAPI && DataAPI.tulisLokal) {
          DataAPI.tulisLokal(nama, rows);
        } else if (typeof Store !== 'undefined' && Store && typeof Store.muatDariLuar === 'function') {
          Store.muatDariLuar(nama, rows);
        } else {
          localStorage.setItem(CONFIG.PREFIX + nama, JSON.stringify(rows));
        }
      } catch (e) {}
      // Data cloud bisa saja masih memuat akun lama atau sisa data contoh;
      // jalankan lagi migrasi & pembersihan agar hasilnya tersimpan lokal
      // dan tersinkron kembali ke cloud.
      if (nama === 'users' && typeof Auth !== 'undefined' && Auth) {
        try {
          var janji = Promise.resolve();
          if (typeof Auth.migrasiAkunAdmin === 'function') janji = janji.then(function () { return Auth.migrasiAkunAdmin(); });
          if (typeof Auth.hapusDataContoh === 'function') janji = janji.then(function () { return Auth.hapusDataContoh(); });
          janji.then(function () {
            if (typeof App !== 'undefined' && App && typeof App.render === 'function') App.render();
            selesaiSatu();
          }, function () {
            selesaiSatu();
          });
          return;
        } catch (e) {}
      }
      if (typeof App !== 'undefined' && App && typeof App.render === 'function') App.render();
      selesaiSatu();
    });
  }

  function selesaiSatu() {
    sisaPull--;
    if (sisaPull > 0) return;
    // Gabungkan duplikat akun/atlet hasil merge antar-perangkat, lalu
    // perbarui cloud agar duplikat ikut hilang di semua perangkat.
    if (typeof Auth !== 'undefined' && Auth && typeof Auth.dedupAkun === 'function') {
      try {
        var d = Auth.dedupAkun();
        if (d && d.users) pushTertunda.users = true;
        if (d && d.athletes) pushTertunda.athletes = true;
      } catch (e) {}
    }
    pullSelesai = true;
    if (typeof DataAPI !== 'undefined' && DataAPI && DataAPI.setStatus) {
      DataAPI.setStatus(status === 'siap' ? 'online' : 'gagal', galatMuat || '');
    }
    Object.keys(pushTertunda).forEach(function (n) {
      delete pushTertunda[n];
      try { pushDenganStatus(n); } catch (e) {}
    });
  }

  function muatLanding() {
    koleksiMuat('landing').then(function (rows) {
      if (!rows || !rows.length) return;
      try {
        // Koleksi "landing" memuat beberapa dokumen:
        //   config       -> isi landing page
        //   ringkasan    -> jumlah atlet & asisten (angka publik)
        //   daftar_atlet -> daftar atlet CLUB untuk galeri landing page
        var cfgRow = null;
        rows.forEach(function (r) {
          if (!r) return;
          if (r.id === 'ringkasan') {
            if (typeof LandingStore !== 'undefined' && LandingStore && LandingStore.terimaRingkasanDariCloud) {
              try { LandingStore.terimaRingkasanDariCloud(r); } catch (e) {}
            }
            return;
          }
          if (r.id === 'daftar_atlet') {
            if (typeof LandingStore !== 'undefined' && LandingStore && LandingStore.terimaDaftarPublikDariCloud) {
              try { LandingStore.terimaDaftarPublikDariCloud(r.daftar || []); } catch (e) {}
            }
            return;
          }
          if (!cfgRow && r.isi) cfgRow = r;
        });
        if (!cfgRow) {
          rows.forEach(function (r) {
            if (!cfgRow && r && r.id === 'config') cfgRow = r;
          });
        }
        var isi = cfgRow ? (cfgRow.isi || cfgRow) : null;
        if (isi) {
          if (typeof LandingStore !== 'undefined' && LandingStore && LandingStore.simpanDariCloud) {
            LandingStore.simpanDariCloud(isi);
          } else {
            localStorage.setItem(CONFIG.PREFIX + 'landing', JSON.stringify(isi));
          }
        }
      } catch (e) {}
      if (typeof PagesPublic !== 'undefined' && PagesPublic && typeof PagesPublic.selesaiMuatCloud === 'function') {
        try { PagesPublic.selesaiMuatCloud(); } catch (e) {}
      } else if (typeof PagesPublic !== 'undefined' && PagesPublic && typeof PagesPublic.init === 'function') {
        try { PagesPublic.init(); } catch (e) {}
      }
    });
  }

  var sisaPull = 0;

  function muatDariCloud() {
    sisaPull = koleksiSemua().length;
    koleksiSemua().forEach(function (nama) {
      muatSatuKoleksi(nama);
    });
    muatLanding();
  }

  /* ---------- status sinkronisasi ------------------------------------
     Dipakai agar tidak ada "berhasil" palsu: setiap pengiriman ke Supabase
     dicatat statusnya, dan kegagalan ditampilkan jelas ke pengguna. */
  var sinkron = { antre: 0, terkirim: 0, gagal: 0, galat: '', terakhir: 0 };
  var pendengarSinkron = [];

  function statusSinkron() {
    return {
      antre: sinkron.antre,
      terkirim: sinkron.terkirim,
      gagal: sinkron.gagal,
      galat: sinkron.galat,
      terakhir: sinkron.terakhir,
      online: (typeof navigator !== 'undefined' && navigator.onLine !== false),
      siap: status === 'siap'
    };
  }

  function onStatusSinkron(fn) {
    if (typeof fn === 'function') pendengarSinkron.push(fn);
  }

  function kabarSinkron() {
    for (var i = 0; i < pendengarSinkron.length; i++) {
      try { pendengarSinkron[i](statusSinkron()); } catch (e) {}
    }
  }

  // Kirim satu koleksi dan catat hasilnya (berhasil / gagal).
  function pushDenganStatus(nama) {
    sinkron.antre++;
    sinkron.galat = '';
    kabarSinkron();
    return Promise.resolve(koleksiTulis(nama, bacaKoleksi(nama))).then(function (ok) {
      sinkron.antre = Math.max(0, sinkron.antre - 1);
      sinkron.terakhir = Date.now();
      if (ok) {
        sinkron.terkirim++;
      } else {
        sinkron.gagal++;
        sinkron.galat = 'Perubahan "' + nama + '" belum terkirim ke server.';
      }
      kabarSinkron();
      return ok;
    }, function (e) {
      sinkron.antre = Math.max(0, sinkron.antre - 1);
      sinkron.gagal++;
      sinkron.galat = (e && e.message) || 'Koneksi ke server gagal.';
      sinkron.terakhir = Date.now();
      kabarSinkron();
      return false;
    });
  }

  // Kirim ulang semua koleksi yang tersedia (dipakai tombol "Coba lagi").
  function kirimUlang() {
    sinkron.gagal = 0;
    sinkron.galat = '';
    kabarSinkron();
    var daftar = koleksiSemua();
    return daftar.reduce(function (janji, n) {
      return janji.then(function () { return pushDenganStatus(n); });
    }, Promise.resolve()).then(function () {
      if (typeof LandingStore !== 'undefined' && LandingStore && LandingStore.hitungRingkasanDariPengguna) {
        try { LandingStore.hitungRingkasanDariPengguna(); } catch (e) {}
      }
      return statusSinkron();
    });
  }

  function mulaiSinkron() {
    muatDariCloud();
    koleksiSemua().forEach(function (nama) {
      var e = (typeof DataAPI !== 'undefined' && DataAPI && DataAPI.entitas) ? DataAPI.entitas(nama) : null;
      var toko = (e && e.sumber === 'eks' && typeof EkskulStore !== 'undefined' && EkskulStore)
        ? EkskulStore
        : (typeof Store !== 'undefined' ? Store : null);
      if (!toko || !toko.subscribe) return;
      toko.subscribe(e ? e.nama : nama, debounce(function () {
        if (!pullSelesai) {
          // Tahan push sampai pull awal selesai (anti-hapus data cloud).
          pushTertunda[nama] = true;
          return;
        }
        pushDenganStatus(nama);
      }, 250));
    });
    if (typeof LandingStore !== 'undefined' && LandingStore && LandingStore.subscribe) {
      LandingStore.subscribe(debounce(function () {
        barisSimpan('landing', [{ id: 'config', data: { id: 'config', isi: LandingStore.get() } }]);
      }, 250));
    }
  }

  /* ---------- pembaruan otomatis (polling + saat tab aktif) ---------- */
  var timerPolling = null;

  function muatUlangSekarang() {
    if (!pullSelesai) return;
    try { muatDariCloud(); } catch (e) {}
    kabarSinkron();
  }

  // Ambil data terbaru setiap `detik` detik dan setiap kali tab kembali
  // aktif, supaya perubahan dari perangkat lain cepat terlihat.
  function mulaiPolling(detik) {
    var t = Math.max(10, Number(detik) || 30);
    if (timerPolling) clearInterval(timerPolling);
    timerPolling = setInterval(function () {
      if (typeof document !== 'undefined' && document.hidden) return;
      muatUlangSekarang();
    }, t * 1000);
    if (typeof document !== 'undefined' && !document.__pollingTerpasang) {
      document.__pollingTerpasang = true;
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) muatUlangSekarang();
      });
    }
    if (typeof window !== 'undefined' && !window.__pollingFokusTerpasang) {
      window.__pollingFokusTerpasang = true;
      window.addEventListener('focus', function () { muatUlangSekarang(); });
      window.addEventListener('online', function () {
        sinkron.gagal = 0;
        sinkron.galat = '';
        muatUlangSekarang();
        kirimUlang();
      });
    }
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments;
      var ctx = this;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(ctx, args);
      }, ms);
    };
  }

  /* ---------- migrasi foto lama (data URL) ke Storage ---------- */
  // Mengubah foto lama yang masih berupa data URL menjadi URL cloud.
  // Aman diulang (yang sudah URL tidak disentuh) dan hanya berjalan sekali
  // per sesi agar tidak memboroskan kuota upload.
  function migrasiFotoLama(paksa) {
    if (sudahMigrasi && !paksa) return Promise.resolve({ total: 0, pesan: 'Sudah dimigrasi.' });
    sudahMigrasi = true;
    return muatSdk().then(function (ok) {
      if (!ok) return { total: 0, pesan: 'Layanan cloud tidak tersedia.' };
      var total = 0;
      var janji = Promise.resolve();

      function proses(value, simpan, folder) {
        if (!value || typeof value !== 'string' || value.indexOf('data:') !== 0) return;
        janji = janji.then(function () {
          return unggahDataUrl(value, folder, 'foto-lama.jpg').then(function (url) {
            if (url) {
              simpan(url);
              total++;
            }
          }, function () {});
        });
      }

      Store.all('users').forEach(function (u) {
        proses(u.foto, function (url) {
          Store.update('users', u.id, { foto: url });
        }, 'foto/profil');
      });
      Store.all('athletes').forEach(function (a) {
        proses(a.foto, function (url) {
          Store.update('athletes', a.id, { foto: url });
        }, 'foto/atlet');
      });

      (LandingStore.get().galeri || []).forEach(function (g, i) {
        proses(g.src || g.file, function (url) {
          var list = LandingStore.get();
          if (list.galeri && list.galeri[i]) {
            list.galeri[i].src = url;
            LandingStore.saveBagian('galeri', list.galeri);
          }
        }, 'foto/galeri');
      });

      return janji.then(function () {
        return { total: total, pesan: total ? total + ' foto berhasil dipindahkan ke cloud.' : 'Tidak ada foto lama yang perlu dimigrasi.' };
      });
    });
  }

  /* ---------- gabung koleksi (untuk impor) ----------------------------
     Sama dengan koleksiTulis tetapi TIDAK PERNAH menghapus baris cloud
     yang tidak ada di daftar. Dipakai alat impor Tahap 2 supaya data
     yang sudah ada di Supabase tidak hilang. */
  function koleksiGabung(nama, items) {
    if (!items) return Promise.resolve(false);
    return muatSdk().then(function (ok) {
      if (!ok) return false;
      var daftar = (Array.isArray(items) ? items : [items]).filter(Boolean);
      if (!daftar.length) return true;
      return barisSimpan(nama, daftar.map(function (it) {
        var id = String(it.id || 'config');
        var salin = {};
        for (var k in it) {
          if (Object.prototype.hasOwnProperty.call(it, k)) salin[k] = it[k];
        }
        salin.id = id;
        return { id: id, data: bersih(salin) };
      })).then(function () {
        return true;
      }, function () {
        return false;
      });
    });
  }

  /* ---------- berkas privat (dokumen pribadi) ---------------------------
     KK, akte, ijazah, sertifikat, lisensi, foto profil, bukti bayar, foto
     jurnal -> bucket PRIVAT 'dokumen-privat'. Tidak ada URL publik; yang
     dikembalikan adalah path objek, dan untuk menampilkannya dipanggil
     signedUrl() yang berlaku beberapa menit saja. */
  var BUCKET_PRIVAT = 'dokumen-privat';

  function unggahPrivat(file, meta, folder) {
    if (!file) return Promise.reject(galat('validasi', 'Tidak ada berkas yang dikirim.'));
    return muatSdk().then(function (ok) {
      if (!ok) {
        throw galat('sdk', 'Layanan cloud tidak tersedia: ' + (galatMuat || 'konfigurasi Supabase belum diisi.'), JSON.stringify(diagnosa()));
      }
      var aman = String((meta && meta.nama) || file.name || 'berkas').replace(/[^\w.\-]+/g, '-').slice(-60);
      var namaFile = Date.now().toString(36) + '-' + aman;
      var path = String(folder || 'berkas').replace(/^\/+|\/+$/g, '') + '/' + namaFile;
      return fetch(dasar() + '/storage/v1/object/' + encodeURIComponent(BUCKET_PRIVAT) + '/' + path, {
        method: 'POST',
        headers: {
          'apikey': KONFIG.anonKey || '',
          'Authorization': 'Bearer ' + (KONFIG.anonKey || ''),
          'Content-Type': file.type || (meta && meta.tipe) || 'application/octet-stream',
          'x-upsert': 'true'
        },
        body: file
      }).then(function (res) {
        if (!res.ok) {
          throw galat('storage/' + res.status,
            res.status === 404
              ? 'Bucket "' + BUCKET_PRIVAT + '" belum ada di Supabase Storage - jalankan berkas migrasi SQL terlebih dahulu.'
              : 'Gagal unggah dokumen (HTTP ' + res.status + ').',
            res.statusText || '');
        }
        return {
          path: path,
          bucket: BUCKET_PRIVAT,
          nama: (meta && meta.nama) || file.name || namaFile,
          tipe: (meta && meta.tipe) || file.type || '',
          ukuran: (meta && meta.ukuran) || file.size || 0
        };
      });
    });
  }

  // Signed URL berlaku singkat untuk membuka berkas privat.
  function signedUrl(path, detik) {
    if (!path) return Promise.resolve('');
    return muatSdk().then(function (ok) {
      if (!ok) return '';
      return fetch(dasar() + '/storage/v1/object/sign/' + encodeURIComponent(BUCKET_PRIVAT) +
        '/' + String(path).replace(/^\/+/, ''), {
        method: 'POST',
        headers: {
          'apikey': KONFIG.anonKey || '',
          'Authorization': 'Bearer ' + (KONFIG.anonKey || ''),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ expiresIn: Math.max(60, Math.min(3600, detik || 300)) })
      }).then(function (res) {
        if (!res.ok) return '';
        return res.json().then(function (j) {
          var u = j && (j.signedURL || j.signedUrl || j.url);
          return u ? (dasar() + '/storage/v1' + (String(u).indexOf('/') === 0 ? u : '/' + u)) : '';
        });
      }).catch(function () { return ''; });
    });
  }

  // Muat ulang seluruh data dari Supabase (dipakai tombol "Coba lagi").
  function muatUlang() {
    pullSelesai = false;
    sisaPull = 0;
    return new Promise(function (resolve) {
      try {
        muatDariCloud();
      } catch (e) {}
      // Beri waktu pull selesai; sederhana namun cukup untuk tombol coba lagi.
      var cek = 0;
      var timer = setInterval(function () {
        cek++;
        if (pullSelesai || cek > 40) {
          clearInterval(timer);
          resolve(status === 'siap');
        }
      }, 250);
    });
  }

  return {
    KONFIG: KONFIG,
    init: init,
    initRingan: initRingan,
    siap: function () { return status === 'siap'; },
    status: function () { return status; },
    diagnosa: diagnosa,
    unggahPublik: unggahPublik,
    unggahPrivat: unggahPrivat,
    signedUrl: signedUrl,
    muatUlang: muatUlang,
    fotoDbSimpan: fotoDbSimpan,
    fotoDbSemua: fotoDbSemua,
    fotoDbHapus: fotoDbHapus,
    ringkasanTulis: ringkasanTulis,
    ringkasanBaca: ringkasanBaca,
    daftarAtletTulis: daftarAtletTulis,
    daftarAtletBaca: daftarAtletBaca,
    validasiGambar: validasiGambar,
    validasiBerkas: validasiBerkas,
    unggahFoto: unggahFoto,
    unggahBerkas: unggahBerkas,
    unggahDataUrl: unggahDataUrl,
    unggahAtauLokal: unggahAtauLokal,
    hapusFile: hapusFile,
    koleksiMuat: koleksiMuat,
    koleksiTulis: koleksiTulis,
    koleksiGabung: koleksiGabung,
    statusSinkron: statusSinkron,
    onStatusSinkron: onStatusSinkron,
    kirimUlang: kirimUlang,
    mulaiPolling: mulaiPolling,
    muatUlangSekarang: muatUlangSekarang,
    mulaiSinkron: mulaiSinkron,
    migrasiFotoLama: migrasiFotoLama
  };
})();
