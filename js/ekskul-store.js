/* ==========================================================================
   EKSTRAKURIKULER — konfigurasi, penyimpanan lokal, dan autentikasi.
   Namespace penyimpanan: ekskul_* (terpisah penuh dari pbts_* milik PB Trisula).
   ========================================================================== */

var EkskulConfig = {
  APP_NAME: 'EKSTRAKURIKULER',
  SUB_NAME: 'Bulutangkis Sekolah',
  PREFIX: 'ekskul_',
  SESSION_HOURS: 168,
  SESSION_KEY: 'ekskul_session',
  // Username yang tidak boleh dipakai sekolah/guru (milik sistem).
  RESERVED_USERNAMES: ['superadmin', 'admin'],
  STATUS_SEKOLAH: ['menunggu', 'aktif', 'ditolak'],
  STATUS_UMUM: ['aktif', 'nonaktif'],
  STATUS_KEHADIRAN: ['Hadir', 'Izin', 'Sakit', 'Tidak Hadir'],
  GENDER: ['Laki-laki', 'Perempuan'],
  HASIL: ['Menang', 'Kalah'],
  KATEGORI_DEFAULT: ['Tunggal Putra', 'Tunggal Putri', 'Ganda Putra', 'Ganda Putri', 'Ganda Campuran'],
  KATEGORI_PARAM: {
    teknik: 'Teknik',
    fisik: 'Fisik',
    kedisiplinan: 'Kedisiplinan'
  },
  // Parameter bawaan. Disimpan dengan ID tetap sehingga perubahan nama
  // tidak memutus data penilaian lama.
  PARAM_DEFAULT: [
    { id: 'prm_tek_lob', nama: 'Lob', kategori: 'teknik', aktif: true },
    { id: 'prm_tek_netting', nama: 'Netting', kategori: 'teknik', aktif: true },
    { id: 'prm_tek_dropshot', nama: 'Dropshot', kategori: 'teknik', aktif: true },
    { id: 'prm_tek_smash', nama: 'Smash', kategori: 'teknik', aktif: true },
    { id: 'prm_tek_backhand', nama: 'Backhand', kategori: 'teknik', aktif: true },
    { id: 'prm_tek_forehand', nama: 'Forehand', kategori: 'teknik', aktif: true },
    { id: 'prm_fis_kelincahan', nama: 'Kelincahan', kategori: 'fisik', aktif: true },
    { id: 'prm_fis_kecepatan', nama: 'Kecepatan', kategori: 'fisik', aktif: true },
    { id: 'prm_fis_kekuatan', nama: 'Kekuatan', kategori: 'fisik', aktif: true },
    { id: 'prm_fis_dayatahan', nama: 'Daya Tahan', kategori: 'fisik', aktif: true }
  ],
  // ID sintetis nilai kedisiplinan (bukan parameter teknik/fisik).
  KEDISIPLINAN_ID: '__kedisiplinan',
  USIA_MIN: 5,
  USIA_MAX: 25,
  // Batas awal grade A-E (bisa diubah Superadmin di Pengaturan Grade).
  // grade ditentukan oleh batas minimum persentase (urut menurun).
  GRADE_DEFAULT: [
    { huruf: 'A', label: 'Sangat Baik', min: 85 },
    { huruf: 'B', label: 'Baik', min: 70 },
    { huruf: 'C', label: 'Cukup', min: 55 },
    { huruf: 'D', label: 'Kurang', min: 40 },
    { huruf: 'E', label: 'Sangat Kurang', min: 0 }
  ],
  // Hak akses tampilan untuk role penonton (Sekolah, Guru, Siswa).
  HAK_AKSES_KEYS: ['penilaian', 'grade', 'rincian', 'tren', 'catatan', 'absensi', 'pertandingan', 'jurnal'],
  HAK_AKSES_LABEL: {
    penilaian: 'Penilaian (persentase)',
    grade: 'Grade',
    rincian: 'Rincian per Parameter',
    tren: 'Tren per Minggu',
    catatan: 'Catatan Pelatih',
    absensi: 'Absensi',
    pertandingan: 'Result Pertandingan',
    jurnal: 'Jurnal Harian'
  },
  // Role yang boleh menulis data (selain proses publik pendaftaran).
  // Pelatih Ekskul = kontrol penuh (setara Superadmin).
  ROLE_PENULIS: {
    superadmin: 'semua',
    pelatih: 'semua'
  },
  // Hak akses pelatih yang dapat dimatikan Superadmin (Pengaturan > Pelatih).
  HAK_PELATIH_KEYS: ['absensi', 'pertandingan', 'pengelola_user', 'kelola_sekolah', 'kelola_guru', 'kelola_siswa'],
  HAK_PELATIH_LABEL: {
    absensi: 'Input Absensi',
    pertandingan: 'Input Pertandingan',
    pengelola_user: 'Pengelola User',
    kelola_sekolah: 'Kelola Sekolah',
    kelola_guru: 'Kelola Guru',
    kelola_siswa: 'Kelola Siswa'
  }
};

/* --------------------------------------------------------------------------
   Hash kata sandi: SHA-256 (Web Crypto) dengan salt, format sama dengan
   PB Trisula (salt + '::' + kata sandi). Kata sandi tidak pernah disimpan
   atau ditampilkan dalam bentuk polos.
   -------------------------------------------------------------------------- */
var EkskulHash = (function () {
  function makeSalt() {
    var bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    var out = '';
    for (var j = 0; j < bytes.length; j++) out += ('0' + bytes[j].toString(16)).slice(-2);
    return out;
  }

  function fallbackHash(text) {
    var h1 = 0x811c9dc5;
    var h2 = 0x01000193;
    for (var round = 0; round < 64; round++) {
      for (var i = 0; i < text.length; i++) {
        var c = text.charCodeAt(i) + round;
        h1 ^= c;
        h1 = (h1 * 0x01000193) >>> 0;
        h2 = (h2 + h1 + i) >>> 0;
        h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
      }
    }
    return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8) +
      ('00000000' + ((h1 ^ h2) >>> 0).toString(16)).slice(-8) + ('00000000' + ((h1 + h2) >>> 0).toString(16)).slice(-8);
  }

  function hash(password, salt) {
    var payload = salt + '::' + password;
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest && window.TextEncoder) {
      return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload)).then(function (buf) {
        var view = new Uint8Array(buf);
        var hex = '';
        for (var i = 0; i < view.length; i++) hex += ('0' + view[i].toString(16)).slice(-2);
        return hex;
      }).catch(function () {
        return fallbackHash(payload);
      });
    }
    return Promise.resolve(fallbackHash(payload));
  }

  return { makeSalt: makeSalt, hash: hash };
})();

/* --------------------------------------------------------------------------
   Penyimpanan lokal modul ekskul (namespace ekskul_*).
   -------------------------------------------------------------------------- */
var EkskulStore = (function () {
  var PREFIX = EkskulConfig.PREFIX;
  var listeners = {};

  function key(collection) {
    return PREFIX + collection;
  }

  function read(collection) {
    try {
      var raw = localStorage.getItem(key(collection));
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function notify(collection) {
    var subs = listeners[collection] || [];
    for (var i = 0; i < subs.length; i++) {
      try {
        subs[i](collection);
      } catch (e) {
        console.error(e);
      }
    }
  }

  // Perubahan dari tab lain langsung menghidupkan ulang tampilan.
  window.addEventListener('storage', function (event) {
    if (!event.key || event.key.indexOf(PREFIX) !== 0) return;
    var collection = event.key.slice(PREFIX.length);
    notify(collection);
    notify('*');
  });

  // Penulisan data: Superadmin (semua), Pelatih Ekskul (hanya penilaian &
  // parameter), dan proses publik saat belum ada sesi ekskul (pendaftaran).
  // Sekolah / Guru Sekolah / Siswa ditolak di tingkat logika.
  function canWrite(collection) {
    if (typeof EkskulAuth === 'undefined' || !EkskulAuth) return true;
    return EkskulAuth.canWrite(collection);
  }

  function assertWrite(collection, item, aksi) {
    if (!canWrite(collection)) {
      throw new Error('Anda tidak memiliki izin untuk mengubah data.');
    }
    // Catatan: Pelatih Ekskul berkontrol penuh (setara Superadmin) sehingga
    // tidak ada batasan sekolah/entri milik sendiri lagi di tingkat logika.
  }

  function write(collection, items) {
    assertWrite(collection);
    try {
      localStorage.setItem(key(collection), JSON.stringify(items));
    } catch (e) {
      if (typeof Utils !== 'undefined' && Utils.toast) {
        Utils.toast('Penyimpanan browser penuh. Hapus sebagian data atau perkecil ukuran file.', 'danger');
      }
      throw e;
    }
    notify(collection);
  }

  // Log otomatis aksi pengelolaan user (sekolah/guru/siswa) dari Superadmin
  // atau proses publik — aksi Pelatih sudah dicatat eksplisit dengan keterangan
  // yang lebih rinci oleh halaman Pengelola User.
  function catatOtomatis(collection, aksi, item, patch) {
    if (collection !== 'schools' && collection !== 'teachers' && collection !== 'students') return;
    var s = (typeof EkskulAuth !== 'undefined' && EkskulAuth && EkskulAuth.getSession)
      ? EkskulAuth.getSession() : null;
    if (s && s.role === 'pelatih') return;
    var label = collection === 'schools' ? 'sekolah' : collection === 'teachers' ? 'guru' : 'siswa';
    var nama = item ? (item.nama || item.id || '') : '';
    var detail = '';
    if (patch && patch.status !== undefined) detail = 'status: ' + patch.status;
    try {
      insert('activity_log', {
        aksi: aksi + ' ' + label,
        target: String(nama),
        detail: detail,
        user_id: s ? (s.userId || '') : '',
        user_nama: s ? (s.nama || '') : 'Proses publik',
        peran: s ? (s.role || '') : 'publik',
        waktu: new Date().toISOString()
      });
    } catch (e) {}
  }

  function all(collection) {
    return read(collection);
  }

  function where(collection, predicate) {
    return read(collection).filter(predicate);
  }

  function find(collection, id) {
    var items = read(collection);
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id) return items[i];
    }
    return null;
  }

  function findOne(collection, predicate) {
    var items = read(collection);
    for (var i = 0; i < items.length; i++) {
      if (predicate(items[i])) return items[i];
    }
    return null;
  }

  function insert(collection, item) {
    assertWrite(collection, item, 'tambah');
    var items = read(collection);
    if (!item.id) item.id = (typeof Utils !== 'undefined' ? Utils.uid(PREFIX + collection) : PREFIX + collection + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
    if (!item.dibuat_pada) item.dibuat_pada = new Date().toISOString();
    items.push(item);
    write(collection, items);
    catatOtomatis(collection, 'Tambah', item);
    return item;
  }

  function update(collection, id, patch) {
    var items = read(collection);
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id) {
        assertWrite(collection, items[i], 'ubah');
        for (var k in patch) {
          if (Object.prototype.hasOwnProperty.call(patch, k)) items[i][k] = patch[k];
        }
        items[i].diperbarui_pada = new Date().toISOString();
        write(collection, items);
        catatOtomatis(collection, 'Edit', items[i], patch);
        return items[i];
      }
    }
    return null;
  }

  function remove(collection, id) {
    var items = read(collection);
    var target = null;
    items.forEach(function (it) {
      if (it && it.id === id) target = it;
    });
    if (target) assertWrite(collection, target, 'hapus');
    var next = items.filter(function (it) {
      return it.id !== id;
    });
    write(collection, next);
    if (next.length !== items.length) catatOtomatis(collection, 'Hapus', target);
    return next.length !== items.length;
  }

  function removeWhere(collection, predicate) {
    var items = read(collection);
    var next = [];
    var terhapus = [];
    items.forEach(function (it) {
      if (predicate(it)) terhapus.push(it);
      else next.push(it);
    });
    terhapus.forEach(function (it) {
      assertWrite(collection, it, 'hapus');
    });
    write(collection, next);
    return terhapus.length;
  }

  function subscribe(collection, handler) {
    if (!listeners[collection]) listeners[collection] = [];
    listeners[collection].push(handler);
    return function () {
      listeners[collection] = (listeners[collection] || []).filter(function (h) {
        return h !== handler;
      });
    };
  }

  function nextSeq(name) {
    var raw = localStorage.getItem(key('seq'));
    var seq = {};
    try {
      seq = raw ? JSON.parse(raw) : {};
    } catch (e) {
      seq = {};
    }
    seq[name] = (seq[name] || 0) + 1;
    localStorage.setItem(key('seq'), JSON.stringify(seq));
    return seq[name];
  }

  function nextSiswaId() {
    var n = nextSeq('siswa');
    return 'EKS-' + String(n).padStart(3, '0');
  }

  // Catatan: init TIDAK memakai assertWrite agar parameter & kategori bawaan
  // bisa dibuat saat pertama kali (sebelum ada sesi siapa pun).
  function rawWrite(collection, items) {
    try {
      localStorage.setItem(key(collection), JSON.stringify(items));
    } catch (e) {
      return false;
    }
    notify(collection);
    return true;
  }

  // Gabungkan data dari cloud dengan data lokal: baris cloud lebih baru,
  // data lokal yang belum ada di cloud TIDAK dibuang (mencegah data hilang
  // saat sinkron). Dipakai mesin sinkronisasi Supabase.
  function muatDariLuar(collection, items) {
    var datang = Array.isArray(items) ? items : [];
    var lokal = read(collection);
    var ada = {};
    datang.forEach(function (it) {
      if (it && it.id) ada[it.id] = true;
    });
    var gabung = datang.slice();
    lokal.forEach(function (it) {
      if (it && it.id && !ada[it.id]) gabung.push(it);
    });
    return rawWrite(collection, gabung);
  }

  // Migrasi aman data lama (idempoten, tidak menghapus apa pun):
  // akun guru/pelatih lama diberi status 'aktif' bila belum punya,
  // dan record pengaturan (grade + hak akses) dibuat bila belum ada.
  // Memakai rawWrite agar tetap jalan saat sesi role penonton aktif.
  function migrasiData() {
    var teachers = read('teachers');
    var ubahGuru = false;
    teachers.forEach(function (t) {
      if (t && t.status === undefined) {
        t.status = 'aktif';
        ubahGuru = true;
      }
    });
    if (ubahGuru) rawWrite('teachers', teachers);

    var coaches = read('coaches');
    var ubahPelatih = false;
    coaches.forEach(function (c) {
      if (!c) return;
      if (!Array.isArray(c.sekolah_ids)) {
        c.sekolah_ids = [];
        ubahPelatih = true;
      }
      if (c.username && c.status === undefined) {
        c.status = 'aktif';
        ubahPelatih = true;
      }
    });
    if (ubahPelatih) rawWrite('coaches', coaches);

    if (!read('settings').length) {
      rawWrite('settings', [{
        id: 'app',
        grade: EkskulConfig.GRADE_DEFAULT.map(function (g) {
          return { huruf: g.huruf, label: g.label, min: g.min };
        }),
        hak_akses: {}
      }]);
    }
  }

  // Migrasi sekali jalan: membuat akun Pelatih Ekskul "galohganteng" bila
  // belum ada. Akun dibuat TANPA kata sandi (tidak ada hash/teks sandi bawaan
  // di kode/repository) sehingga tidak ada kredensial yang bisa dipakai orang
  // lain. Superadmin menyetel kata sandinya lewat menu Pengelola User.
  // Idempoten; bila akun dihapus manual, flag mencegah pembuatan ulang.
  function migrasiAkunPelatih() {
    try {
      if (localStorage.getItem(PREFIX + 'akun_pelatih_v1') === '1') return;
      var sudahAda = read('coaches').some(function (c) {
        return c && String(c.username || '').trim().toLowerCase() === 'galohganteng';
      });
      if (!sudahAda) {
        var coaches = read('coaches');
        coaches.push({
          id: 'coach_galohganteng',
          nama: 'Pelatih Ekskul',
          kontak: '',
          sekolah_ids: [],
          username: 'galohganteng',
          password_hash: '',
          password_salt: '',
          sandi_belum_diatur: true,
          status: 'aktif',
          dibuat_pada: new Date().toISOString()
        });
        rawWrite('coaches', coaches);
      }
      localStorage.setItem(PREFIX + 'akun_pelatih_v1', '1');
    } catch (e) {}
  }

  function init() {
    var params = read('parameters');
    if (!params.length) {
      rawWrite('parameters', EkskulConfig.PARAM_DEFAULT.map(function (p) {
        return { id: p.id, nama: p.nama, kategori: p.kategori, aktif: true, dibuat_pada: new Date().toISOString() };
      }));
    }
    var kats = read('categories');
    if (!kats.length) {
      rawWrite('categories', EkskulConfig.KATEGORI_DEFAULT.map(function (nama, i) {
        return { id: 'kat_' + (i + 1), nama: nama, aktif: true, dibuat_pada: new Date().toISOString() };
      }));
    }
    migrasiData();
    migrasiAkunPelatih();
    return Promise.resolve(true);
  }

  return {
    all: all,
    where: where,
    find: find,
    findOne: findOne,
    insert: insert,
    update: update,
    remove: remove,
    removeWhere: removeWhere,
    subscribe: subscribe,
    muatDariLuar: muatDariLuar,
    nextSiswaId: nextSiswaId,
    init: init,
    canWrite: canWrite
  };
})();

/* --------------------------------------------------------------------------
   Autentikasi modul ekskul (sesi terpisah dari PB Trisula).
   Role: superadmin (akun superadmin PB Trisula yang sudah ada), sekolah, guru.
   -------------------------------------------------------------------------- */
var EkskulAuth = (function () {
  var KEY = EkskulConfig.SESSION_KEY;

  // Bentuk bersih nama pengguna: trim + huruf kecil + tanpa spasi.
  // HARUS sama dengan AkunAuth.normalisasiUsername (js/akun-auth.js) supaya
  // pencocokan login dan pemetaan email internal tidak pernah berbeda.
  function normalizeUsername(value) {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, '');
  }

  function saveSession(session) {
    session.exp = Date.now() + EkskulConfig.SESSION_HOURS * 3600 * 1000;
    localStorage.setItem(KEY, JSON.stringify(session));
    return session;
  }

  function getSession() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var session = JSON.parse(raw);
      if (!session || !session.exp || session.exp < Date.now()) {
        localStorage.removeItem(KEY);
        return null;
      }
      return session;
    } catch (e) {
      return null;
    }
  }

  function current() {
    return getSession();
  }

  function isSuperadmin() {
    var s = getSession();
    // Pelatih Ekskul bertugas sebagai Superadmin (kontrol penuh).
    return !!s && (s.role === 'superadmin' || s.role === 'pelatih');
  }

  function isViewer() {
    var s = getSession();
    return !!s && (s.role === 'sekolah' || s.role === 'guru' || s.role === 'siswa');
  }

  function isSiswa() {
    var s = getSession();
    return !!s && s.role === 'siswa';
  }

  function isPelatih() {
    var s = getSession();
    return !!s && s.role === 'pelatih';
  }

  // Hak akses pelatih yang sedang login. Pelatih Ekskul = kontrol penuh
  // (setara Superadmin) sehingga seluruh fitur selalu terbuka.
  function hakPelatih(kunci) {
    return true;
  }

  // true bila penulisan data diizinkan: belum ada sesi (proses publik:
  // pendaftaran), sesi Superadmin (semua), atau sesi Pelatih Ekskul
  // (khusus penilaian & parameter). Role lain ditolak.
  function canWrite(collection) {
    var s = getSession();
    if (!s) return true;
    var izin = EkskulConfig.ROLE_PENULIS[s.role];
    if (!izin) return false;
    if (izin === 'semua') return true;
    return Array.isArray(izin) && izin.indexOf(collection) !== -1;
  }

  function logout() {
    localStorage.removeItem(KEY);
  }

  function verifyHash(password, salt, expectedHash) {
    return EkskulHash.hash(password, salt).then(function (hash) {
      return hash === expectedHash;
    });
  }

  // Pemetaan koleksi lokal -> (koleksi di tabel dokumen, peran akun).
  var PETA_AKUN = {
    schools: { koleksi: 'eks_sekolah', role: 'sekolah' },
    teachers: { koleksi: 'eks_guru', role: 'guru' },
    coaches: { koleksi: 'eks_pelatih', role: 'pelatih' },
    students: { koleksi: 'eks_siswa', role: 'siswa' }
  };

  // Membuat ATAU memperbarui akun login (Supabase Auth) sekaligus menautkan
  // pemiliknya lewat data.userId - syarat RLS eks_peran_saya() mengenali peran
  // pengguna. Tanpa tautan ini login terlihat berhasil tetapi semua data
  // kosong karena dianggap 'anon'.
  //
  // Kata sandi ditulis ke Supabase Auth (yang benar-benar dipakai login) DAN
  // ke hash lokal, supaya keduanya tidak pernah tidak sinkron. Idempoten:
  // bisa dipakai untuk "Buat Akun" maupun "Reset Kata Sandi".
  // `patch` (opsional) berisi perubahan data lain (nama pengguna, status, dst.)
  // yang digabungkan ke penulisan lokal yang sama sehingga atomik.
  // `opsi.sandiSementara` = true menandai akun "wajib ganti kata sandi saat
  // login pertama" (dipakai kata sandi sementara hasil backfill).
  function terapkanSandi(collection, id, passwordBaru, patch, opsi) {
    opsi = opsi || {};
    var peta = PETA_AKUN[collection];
    if (!peta) return Promise.reject(new Error('Jenis akun tidak dikenal.'));
    var item = EkskulStore.find(collection, id);
    if (!item) return Promise.reject(new Error('Data pengguna tidak ditemukan.'));
    if (!item.username) return Promise.reject(new Error('Nama pengguna belum diisi.'));
    if (String(passwordBaru || '').length < 6) {
      return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    }
    var salt = EkskulHash.makeSalt();
    return EkskulHash.hash(passwordBaru, salt).then(function (hash) {
      return AkunAuth.siapkanAkun({
        username: item.username,
        passwordBaru: passwordBaru,
        passwordSementara: !!opsi.sandiSementara,
        role: peta.role,
        nama: (patch && patch.nama) || item.nama || '',
        sekolahId: (patch && patch.sekolah_id) || item.sekolah_id || '',
        idSiswa: item.id_siswa || '',
        koleksi: peta.koleksi,
        record: EkskulStore.find(collection, id),
        simpanLokal: function (userId) {
          var isi = {
            password_hash: hash,
            password_salt: salt,
            userId: userId,
            akun_login: 'aktif',
            wajib_ganti_sandi: !!opsi.sandiSementara
          };
          Object.keys(patch || {}).forEach(function (k) { isi[k] = patch[k]; });
          return Promise.resolve(EkskulStore.update(collection, id, isi));
        }
      }).then(function () {
        return true;
      });
    });
  }

  // "Buat atau Perbaiki Akun Login" / persetujuan pendaftaran: membuat akun
  // bila belum ada (kata sandi `passwordBaru`, boleh sementara) atau
  // mengaktifkan akun yang sudah ada TANPA mengganti kata sandinya.
  // Mengembalikan { dibuat } - `dibuat: false` berarti tidak ada kata sandi
  // baru yang perlu dibagikan.
  function aktifkanAkun(collection, id, passwordBaru, patch, opsi) {
    opsi = opsi || {};
    var peta = PETA_AKUN[collection];
    if (!peta) return Promise.reject(new Error('Jenis akun tidak dikenal.'));
    var item = EkskulStore.find(collection, id);
    if (!item) return Promise.reject(new Error('Data pengguna tidak ditemukan.'));
    if (!item.username) return Promise.reject(new Error('Nama pengguna belum diisi.'));
    if (typeof AkunAuth === 'undefined' || !AkunAuth || !AkunAuth.aktifkan) {
      return Promise.reject(new Error('Modul akun login belum termuat. Muat ulang halaman.'));
    }
    return AkunAuth.aktifkan(AkunAuth.denganSementara({
      username: item.username,
      passwordBaru: passwordBaru || '',
      role: peta.role,
      nama: item.nama || '',
      sekolahId: item.sekolah_id || '',
      idSiswa: item.id_siswa || '',
      recordId: String(item.id),
      koleksi: peta.koleksi,
      status: item.status || 'aktif'
    }, !!opsi.sandiSementara)).then(function (r) {
      // Tautkan pemilik ke record di SERVER (bukan hanya cache lokal) -
      // syarat eks_peran_saya() mengenali peran saat login di perangkat
      // lain. Tanpa ini pemilik akun melihat "Akun belum siap, hubungi
      // pengelola" padahal akun Auth-nya sudah ada.
      var rekamSegar = EkskulStore.find(collection, id) || item;
      return AkunAuth.tautkanDokumen(peta.koleksi, rekamSegar, r.userId).then(function () {
        return r;
      }, function (e) {
        throw new Error('Akun login dibuat tetapi gagal ditautkan ke data (' +
          ((e && e.message) || 'galat') + '). Tekan "Buat / Perbaiki Akun" sekali lagi.');
      });
    }).then(function (r) {
      var isi = {
        userId: r.userId,
        akun_login: 'aktif',
        // Penanda "wajib ganti kata sandi" hanya untuk akun BARU yang
        // memakai kata sandi sementara - akun yang sudah ada tidak disentuh.
        wajib_ganti_sandi: r.dibuat ? !!opsi.sandiSementara : false
      };
      Object.keys(patch || {}).forEach(function (k) { isi[k] = patch[k]; });
      EkskulStore.update(collection, id, isi);
      return { dibuat: !!r.dibuat };
    });
  }

  // Pemilik akun (siswa/pelatih) mengganti kata sandinya sendiri. Menulis
  // langsung ke penyimpanan (bukan lewat EkskulStore.update yang membatasi
  // role), namun hanya untuk record milik sesi yang sedang aktif.
  function gantiPasswordSendiri(passwordLama, passwordBaru) {
    var s = getSession();
    if (!s || (s.role !== 'siswa' && s.role !== 'pelatih')) {
      return Promise.reject(new Error('Hanya pemilik akun yang dapat mengganti kata sandi di sini.'));
    }
    if (String(passwordBaru || '').length < 6) {
      return Promise.reject(new Error('Kata sandi baru minimal 6 karakter.'));
    }
    var koleksi = s.role === 'siswa' ? 'students' : 'coaches';
    var idMilik = s.role === 'siswa' ? s.siswa_id : s.userId;
    var key = EkskulConfig.PREFIX + koleksi;
    var items = [];
    try {
      items = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(items)) items = [];
    } catch (e) {
      return Promise.reject(new Error('Gagal membaca data akun.'));
    }
    var me = null;
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === idMilik) { me = items[i]; break; }
    }
    if (!me || !me.password_hash) {
      return Promise.reject(new Error('Akun tidak ditemukan atau belum memiliki kata sandi.'));
    }
    return verifyHash(passwordLama, me.password_salt, me.password_hash).then(function (ok) {
      if (ok) return true;
      // Pada akun lama hasil migrasi, hash lokal bisa tidak sinkron dengan
      // Supabase Auth. Yang dipakai saat login adalah Supabase Auth, jadi
      // kata sandi lama juga diperiksa ke sana.
      return AkunAuth.cocokSandi(me.username, passwordLama);
    }).then(function (ok) {
      if (!ok) throw new Error('Kata sandi lama salah.');
      var salt = EkskulHash.makeSalt();
      return EkskulHash.hash(passwordBaru, salt).then(function (hash) {
        // Ganti di Supabase Auth (yang benar-benar dipakai login) lebih dulu.
        // Bila gagal, hash lokal tidak diubah sehingga tidak pernah tidak
        // sinkron dengan akun login.
        var janji = (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && SupabaseAuth.gantiSandi)
          ? SupabaseAuth.gantiSandi(passwordBaru)
          : Promise.resolve(true);
        return janji.then(function () {
          me.password_hash = hash;
          me.password_salt = salt;
          me.wajib_ganti_sandi = false;
          me.diperbarui_pada = new Date().toISOString();
          localStorage.setItem(key, JSON.stringify(items));
          return true;
        });
      });
    });
  }

  // Alur "wajib ganti kata sandi saat login pertama": pengguna membuat kata
  // sandi baru (minimal 6 karakter) SEBELUM masuk dashboard. Memakai jalur
  // mandiri SupabaseAuth.gantiSandi - cukup sesi pemiliknya sendiri.
  function aturSandiPertama(username, passwordBaru) {
    if (String(passwordBaru || '').length < 6) {
      return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    }
    var me = cariRekamLokal(username);
    if (!me) return Promise.reject(new Error('Data pengguna tidak ditemukan.'));
    var janji = (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && SupabaseAuth.gantiSandi)
      ? SupabaseAuth.gantiSandi(passwordBaru).catch(function (e) {
          if (me.userId) throw e;
          return true;
        })
      : Promise.resolve(true);
    return janji.then(function () {
      var salt = EkskulHash.makeSalt();
      return EkskulHash.hash(passwordBaru, salt).then(function (hash) {
        me.password_hash = hash;
        me.password_salt = salt;
        me.wajib_ganti_sandi = false;
        me.akun_login = 'aktif';
        me.diperbarui_pada = new Date().toISOString();
        // Tulis langsung ke koleksi yang benar (bypass hak tulis peran).
        ['schools', 'teachers', 'coaches', 'students'].forEach(function (kol) {
          var items = EkskulStore.all(kol);
          var idx = -1;
          for (var i = 0; i < items.length; i++) {
            if (items[i] && items[i].id === me.id) { idx = i; break; }
          }
          if (idx >= 0) {
            items[idx] = me;
            localStorage.setItem('ekskul_' + kol, JSON.stringify(items));
          }
        });
        return true;
      });
    });
  }

  // Verifikasi terhadap akun superadmin PB Trisula yang SUDAH ADA.
  // Tidak membuat kredensial baru dan tidak pernah menampilkan kata sandi.
  function cekSuperadminPbts(username, password, tanpaVerifikasiSandi) {
    if (typeof Store === 'undefined' || typeof Auth === 'undefined') {
      return Promise.resolve(null);
    }
    return Store.init().then(function () {
      return Auth.migrasiAkunAdmin ? Auth.migrasiAkunAdmin() : null;
    }).then(function () {
      var uname2 = normalizeUsername(username);
      var kandidat = Store.all('users').filter(function (u) {
        return u && normalizeUsername(u.username) === uname2 && u.role === 'pelatih_kepala';
      });
      // Boleh ada lebih dari satu record dengan nama sama (sisa penggabungan
      // data). Pilih yang paling utuh - record basi tanpa hash tidak boleh
      // mengalahkan yang asli (dulu menyebabkan login superadmin selalu
      // ditolak walau kata sandinya benar).
      var user = null;
      kandidat.forEach(function (u) {
        if (!user) { user = u; return; }
        var poinBaru = (u.password_hash ? 2 : 0) + (u.userId ? 1 : 0) + (u.sandi_belum_diatur ? -3 : 0);
        var poinLama = (user.password_hash ? 2 : 0) + (user.userId ? 1 : 0) + (user.sandi_belum_diatur ? -3 : 0);
        if (poinBaru > poinLama) user = u;
      });
      if (!user || user.status === 'nonaktif') return null;
      var janjiCek = tanpaVerifikasiSandi
        ? Promise.resolve(true)
        : verifyHash(password, user.password_salt, user.password_hash);
      return janjiCek.then(function (ok) {
        if (!ok) return null;
        return {
          role: 'superadmin',
          userId: user.id,
          nama: user.nama,
          username: user.username,
          sekolah_id: null,
          sekolah_nama: ''
        };
      });
    }, function () {
      return null;
    });
  }

  // Penanda bahwa akun sudah dimigrasi ke Supabase Auth (ditulis oleh
  // tools/migrasi-auth.js). Selama belum ada, login ekskul memakai hash
  // lokal seperti biasa sehingga tidak ada yang terkunci. Hasil positif
  // disimpan di localStorage agar tetap berlaku bila pembacaan gagal.
  var janjiMigrasi = null;
  var KUNCI_MIGRASI = 'ekskul_auth_sudah_migrasi';
  function sudahMigrasiAuth() {
    // Utamakan Supabase Auth selama modulnya tersedia; tidak bergantung pada
    // penanda yang harus dibaca sebelum login (rawan terhalang RLS).
    if (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && typeof SupabaseAuth.login === 'function') {
      return Promise.resolve(true);
    }
    if (janjiMigrasi) return janjiMigrasi;
    try {
      if (localStorage.getItem(KUNCI_MIGRASI) === '1') return Promise.resolve(true);
    } catch (e) {}
    janjiMigrasi = new Promise(function (resolve) {
      try {
        if (typeof Cloud === 'undefined' || !Cloud || !Cloud.koleksiMuat) { resolve(false); return; }
        Cloud.koleksiMuat('sistem').then(function (rows) {
          var ada = (rows || []).some(function (r) { return r && String(r.id || '') === 'migrasi_auth'; });
          if (ada) { try { localStorage.setItem(KUNCI_MIGRASI, '1'); } catch (e) {} }
          resolve(ada);
        }, function () {
          try { localStorage.setItem(KUNCI_MIGRASI, '1'); } catch (e) {}
          resolve(true);
        });
      } catch (e) { resolve(false); }
    });
    return janjiMigrasi;
  }

  // Cari record akun ekskul berdasarkan nama pengguna (atau ID siswa),
  // untuk memeriksa status akun saat login gagal.
  function cariRekamLokal(uname) {
    var u = normalizeUsername(uname);
    if (!u) return null;
    var kol = ['students', 'teachers', 'coaches', 'schools'];
    for (var i = 0; i < kol.length; i++) {
      var rows = EkskulStore.all(kol[i]);
      for (var j = 0; j < rows.length; j++) {
        var r = rows[j];
        if (!r) continue;
        if (normalizeUsername(r.username) === u) return r;
        if (r.id_siswa && normalizeUsername(r.id_siswa) === u) return r;
      }
    }
    return null;
  }

  // Nama pengguna final untuk percobaan login. Siswa boleh memakai ID
  // (EKS-001) - ID diterjemahkan lebih dulu lewat jalur server (RPC
  // email_untuk_pengguna / aksi resolve-login), tanpa membuka tabel ke anon.
  function siapkanIdentitas(uname, dipaksa) {
    var bentukId = /^eks-?\d+$/i.test(uname) || /^trs-?\d+$/i.test(uname);
    if (!bentukId && !dipaksa) return Promise.resolve(uname);
    if (typeof AkunAuth === 'undefined' || !AkunAuth || !AkunAuth.resolveLogin) {
      return Promise.resolve(uname);
    }
    return AkunAuth.resolveLogin(uname).then(function (hasil) {
      return hasil || uname;
    }, function () {
      return uname;
    });
  }

  // Status akun dari record lokal / metadata - pesan Bahasa Indonesia yang
  // dibedakan (Langkah 4). Melempar Error bila akun tidak boleh masuk.
  function cekStatusRekam(rekam, meta) {
    meta = meta || {};
    if (meta.akun_login === 'menunggu') {
      throw new Error('Akun menunggu persetujuan. Silakan tunggu pengelola menyetujui.');
    }
    if (rekam) {
      if (rekam.status === 'menunggu') {
        throw new Error('Akun menunggu persetujuan. Silakan tunggu pengelola menyetujui.');
      }
      if (rekam.status === 'nonaktif' || rekam.status === 'ditolak' || rekam.status === 'berhenti') {
        throw new Error('Akun dinonaktifkan, hubungi pengelola.');
      }
    }
    return true;
  }

  function login(username, password) {
    var uname = normalizeUsername(username);
    if (!uname || !password) {
      return Promise.reject(new Error('Nama pengguna dan kata sandi wajib diisi.'));
    }
    return EkskulStore.init().then(function () {
      return sudahMigrasiAuth().then(function (pindah) {
        if (!pindah) return loginLama(uname, password);
        // Sudah dimigrasi: login lewat Supabase Auth agar mendapat JWT
        // yang dipakai Row Level Security membedakan hak akses.
        if (typeof SupabaseAuth === 'undefined' || !SupabaseAuth || !SupabaseAuth.login) {
          throw new Error('Modul autentikasi tidak tersedia. Muat ulang halaman.');
        }
        return siapkanIdentitas(uname).then(function (kunci) {
          return cobaSupabase(kunci, uname, password);
        });
      });
    });
  }

  function cobaSupabase(kunci, uname, password) {
    return SupabaseAuth.login(kunci, password).catch(function (e) {
      // Percobaan ulang hanya untuk masukan yang menyerupai ID (EKS-.../TRS...)
      // - bukan untuk setiap salah kata sandi.
      if (kunci !== uname || !/^(trs|eks)/i.test(uname)) return Promise.reject(e);
      return siapkanIdentitas(uname, true).then(function (kunci2) {
        if (!kunci2 || kunci2 === kunci) return Promise.reject(e);
        return SupabaseAuth.login(kunci2, password).then(function (h) {
          return { hasil: h, kunci: kunci2 };
        });
      });
    }).then(function (x) {
      // Bentuk seragam dari kedua jalur di atas.
      if (x && x.hasil) return x;
      return { hasil: x, kunci: kunci };
    }).then(function (x) {
      var hasil = x.hasil;
      var kunciAkun = x.kunci;
      var meta = (hasil && hasil.meta) || {};
      // Penanda "menunggu" di metadata akun hanya berlaku bila catatan lokal
      // tidak menyatakan lain (mis. sudah disetujui pengelola).
      if (meta.akun_login === 'menunggu' && !cariRekamLokal(kunciAkun)) {
        throw new Error('Akun menunggu persetujuan. Silakan tunggu pengelola menyetujui.');
      }
      // Kata sandi sudah terbukti benar di Supabase Auth - jangan
      // verifikasi ulang hash lokal (bisa berbeda setelah kata sandi
      // diganti lewat menu Pengguna). Sesi dibangun dari catatan lokal
      // apa adanya.
      return loginLama(kunciAkun, password, true).catch(function (err) {
        // Belum ada record ekskul lokal (perangkat baru). Ambil record
        // milik sendiri dari server lalu bangun sesinya dari data itu.
        return muatRekamSaya().then(function (rekam) {
          if (rekam) {
            cekStatusRekam(rekam.data || {}, meta);
            var sesi = sesiDariRekam(rekam, hasil);
            if (meta.wajib_ganti_sandi) {
              sesi.perluGantiSandi = true;
              try { localStorage.removeItem(EkskulConfig.SESSION_KEY); } catch (e2) {}
            }
            return sesi;
          }
          // Cadangan terakhir: RPC profil_saya_eks().
          return muatProfilEks().then(function (p) {
            if (!p) throw new Error('Akun belum siap, hubungi pengelola.');
            cekStatusRekam({ status: p.status }, meta);
            return saveSession({
              role: p.peran || 'siswa',
              userId: (hasil && hasil.userId) || '',
              nama: p.username || kunciAkun,
              username: p.username || kunciAkun,
              sekolah_id: p.sekolahId || p.sekolahid || null,
              sekolah_nama: ''
            });
          });
        });
      }).then(function (session) {
        if (session && meta.wajib_ganti_sandi) session.perluGantiSandi = true;
        if (session && session.perluGantiSandi) {
          // Jangan biarkan sesi aplikasi - pengguna WAJIB membuat kata sandi
          // baru (minimal 6 karakter) sebelum masuk dashboard.
          try { localStorage.removeItem(EkskulConfig.SESSION_KEY); } catch (e2) {}
        }
        return session;
      });
    }).catch(function (e) {
      // Bila login sukses di Supabase Auth tetapi ditolak karena status
      // akun, sesi Supabase jangan ditinggalkan terbuka.
      try { if (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && SupabaseAuth.logout) SupabaseAuth.logout(); } catch (e2) {}
      throw e;
    });
  }

  // Record ekskul milik pengguna yang SEDANG LOGIN, diambil dari server
  // (kebijakan RLS "d_eks_milik" mengizinkan pemilik membaca recordnya
  // sendiri). Dipakai saat login di perangkat baru yang localStorage-nya
  // masih kosong - mengembalikan { koleksi, id, data } atau null.
  function muatRekamSaya() {
    if (typeof SupabaseAuth === 'undefined' || !SupabaseAuth || !SupabaseAuth.segarkan) {
      return Promise.resolve(null);
    }
    var k = (typeof AkunAuth !== 'undefined' && AkunAuth && AkunAuth.konfig) ? AkunAuth.konfig() : null;
    if (!k) return Promise.resolve(null);
    return SupabaseAuth.segarkan().then(function (t) {
      if (!t) return null;
      var s = (typeof SupabaseAuth.sesi === 'function') ? SupabaseAuth.sesi() : null;
      var uid = s && s.user && s.user.id ? String(s.user.id) : '';
      if (!uid) return null;
      // Filter jalur JSON: data->>'userId' = <uid>
      var tanya = 'koleksi,id,data&limit=5&data-%3E%3EuserId=eq.' + encodeURIComponent(uid);
      return fetch(k.url + '/rest/v1/dokumen?select=' + tanya, {
        method: 'GET',
        headers: {
          'apikey': k.anonKey || '',
          'Authorization': 'Bearer ' + t
        }
      }).then(function (res) {
        return res.json().then(function (rows) {
          if (!Array.isArray(rows) || !rows.length) return null;
          var r = rows[0];
          return { koleksi: r.koleksi, id: r.id, data: r.data || {} };
        }, function () { return null; });
      }, function () { return null; });
    }, function () { return null; });
  }

  // Bentuk sesi dari record ekskul milik sendiri (lihat loginLama untuk
  // bentuk yang sama agar perilaku tidak berbeda antar perangkat).
  function sesiDariRekam(rekam, hasil) {
    var d = (rekam && rekam.data) || {};
    var peranKoleksi = {
      eks_sekolah: 'sekolah', eks_guru: 'guru',
      eks_pelatih: 'pelatih', eks_siswa: 'siswa'
    };
    var role = peranKoleksi[rekam.koleksi] || 'siswa';
    var idRekam = rekam.id || d.id || '';
    var sesi = {
      role: role,
      userId: idRekam,
      nama: d.nama || d.username || '',
      username: d.username || '',
      sekolah_id: role === 'sekolah' ? idRekam : (d.sekolah_id || null),
      sekolah_nama: role === 'sekolah' ? (d.nama || '') : ''
    };
    if (role === 'siswa') {
      sesi.siswa_id = idRekam;
      sesi.id_siswa = d.id_siswa || null;
    }
    if (role === 'pelatih') {
      sesi.sekolah_ids = Array.isArray(d.sekolah_ids) ? d.sekolah_ids : [];
    }
    return saveSession(sesi);
  }

  // Peran/status pengguna yang sedang login dari tabel ekskul miliknya
  // sendiri (aman untuk perangkat baru - RLS mengizinkan diri sendiri).
  function muatProfilEks() {
    if (typeof SupabaseAuth === 'undefined' || !SupabaseAuth || !SupabaseAuth.segarkan) {
      return Promise.resolve(null);
    }
    var k = (typeof AkunAuth !== 'undefined' && AkunAuth && AkunAuth.konfig) ? AkunAuth.konfig() : null;
    if (!k) return Promise.resolve(null);
    return SupabaseAuth.segarkan().then(function (t) {
      if (!t) return null;
      return fetch(k.url + '/rest/v1/rpc/profil_saya_eks', {
        method: 'POST',
        headers: {
          'apikey': k.anonKey || '',
          'Authorization': 'Bearer ' + t,
          'Content-Type': 'application/json'
        },
        body: '{}'
      }).then(function (res) {
        return res.json().then(function (j) {
          var p = Array.isArray(j) ? j[0] : j;
          return p && p.peran ? p : null;
        }, function () { return null; });
      }, function () { return null; });
    }, function () { return null; });
  }

  // tanpaVerifikasiSandi = true dipakai SETELAH Supabase Auth berhasil:
  // kata sandi sudah terbukti benar di server, jadi hash lokal tidak perlu
  // diperiksa ulang. Tanpa ini, login tetap gagal padahal kredensial benar -
  // misalnya setelah kata sandi diganti lewat menu Pengguna (yang menulis ke
  // Supabase Auth, bukan hanya hash lokal).
  function loginLama(username, password, tanpaVerifikasiSandi) {
    var uname = normalizeUsername(username);
    if (!uname || !password) {
      return Promise.reject(new Error('Nama pengguna dan kata sandi wajib diisi.'));
    }
    function verifikasi(pw, rec) {
      if (tanpaVerifikasiSandi) return Promise.resolve(true);
      return verifyHash(pw, rec.password_salt, rec.password_hash);
    }
    return EkskulStore.init().then(function () {
      var sekolah = EkskulStore.findOne('schools', function (s) {
        return normalizeUsername(s.username) === uname;
      });
      if (sekolah) {
        if (sekolah.status === 'menunggu') {
          throw new Error('Akun menunggu persetujuan. Silakan tunggu Superadmin menyetujui pendaftaran Anda.');
        }
        if (sekolah.status === 'ditolak') {
          throw new Error('Akun Anda ditolak. Hubungi Superadmin untuk informasi lebih lanjut.');
        }
        if (sekolah.status === 'nonaktif') {
          throw new Error('Akun Anda dinonaktifkan. Hubungi Superadmin.');
        }
        return verifikasi(password, sekolah).then(function (ok) {
          if (!ok) throw new Error('Nama pengguna atau kata sandi salah.');
          return saveSession({
            role: 'sekolah',
            userId: sekolah.id,
            nama: sekolah.nama,
            username: sekolah.username,
            sekolah_id: sekolah.id,
            sekolah_nama: sekolah.nama
          });
        });
      }

      var guru = EkskulStore.findOne('teachers', function (t) {
        return normalizeUsername(t.username) === uname;
      });
      if (guru) {
        if (guru.status === 'menunggu') {
          throw new Error('Akun menunggu persetujuan. Silakan tunggu Superadmin menyetujui pendaftaran Anda.');
        }
        if (guru.status === 'ditolak') {
          throw new Error('Akun Anda ditolak. Hubungi Superadmin untuk informasi lebih lanjut.');
        }
        if (guru.status === 'nonaktif') {
          throw new Error('Akun Anda dinonaktifkan. Hubungi Superadmin.');
        }
        return verifikasi(password, guru).then(function (ok) {
          if (!ok) throw new Error('Nama pengguna atau kata sandi salah.');
          var sekolahGuru = EkskulStore.find('schools', guru.sekolah_id);
          return saveSession({
            role: 'guru',
            userId: guru.id,
            nama: guru.nama,
            username: guru.username,
            sekolah_id: guru.sekolah_id,
            sekolah_nama: sekolahGuru ? sekolahGuru.nama : ''
          });
        });
      }

      // Pelatih ekskul: akun dengan kata sandi, terhubung ke satu/lebih sekolah.
      var pelatih = EkskulStore.findOne('coaches', function (c) {
        return c.username && normalizeUsername(c.username) === uname;
      });
      if (pelatih) {
        if (!tanpaVerifikasiSandi && !pelatih.password_hash) {
          throw new Error('Akun pelatih ini belum memiliki kata sandi. Hubungi Superadmin.');
        }
        if (pelatih.status === 'nonaktif') {
          throw new Error('Akun Anda dinonaktifkan. Hubungi Superadmin.');
        }
        return verifikasi(password, pelatih).then(function (ok) {
          if (!ok) throw new Error('Nama pengguna atau kata sandi salah.');
          var ids = Array.isArray(pelatih.sekolah_ids) ? pelatih.sekolah_ids : [];
          var namaSekolah = ids.map(function (id) {
            var sk = EkskulStore.find('schools', id);
            return sk ? sk.nama : '';
          }).filter(Boolean);
          return saveSession({
            role: 'pelatih',
            userId: pelatih.id,
            nama: pelatih.nama,
            username: pelatih.username,
            sekolah_id: null,
            sekolah_ids: ids,
            sekolah_nama: namaSekolah.join(', ')
          });
        });
      }

      // Siswa/siswi: login lewat nama pengguna ATAU ID siswa (contoh: EKS-001).
      var siswa = EkskulStore.findOne('students', function (st) {
        if (!st.username && !st.password_hash) return false;
        if (st.username && normalizeUsername(st.username) === uname) return true;
        return normalizeUsername(st.id_siswa) === uname;
      });
      if (siswa) {
        if (!tanpaVerifikasiSandi && !siswa.password_hash) {
          throw new Error('Akun siswa ini belum memiliki kata sandi. Hubungi Superadmin untuk membuat akun.');
        }
        if (siswa.status === 'menunggu') {
          throw new Error('Akun menunggu persetujuan. Silakan tunggu persetujuan pelatih atau Superadmin.');
        }
        if (siswa.status === 'nonaktif') {
          throw new Error('Akun Anda dinonaktifkan. Hubungi Superadmin.');
        }
        return verifikasi(password, siswa).then(function (ok) {
          if (!ok) throw new Error('Nama pengguna atau kata sandi salah.');
          var sekolahSiswa = EkskulStore.find('schools', siswa.sekolah_id);
          return saveSession({
            role: 'siswa',
            userId: siswa.id,
            siswa_id: siswa.id,
            nama: siswa.nama,
            username: siswa.username || siswa.id_siswa,
            sekolah_id: siswa.sekolah_id,
            sekolah_nama: sekolahSiswa ? sekolahSiswa.nama : ''
          });
        });
      }

      // Akun superadmin memakai kredensial PB Trisula yang sudah ada.
      return cekSuperadminPbts(uname, password, tanpaVerifikasiSandi).then(function (session) {
        if (!session) throw new Error('Nama pengguna atau kata sandi salah.');
        return saveSession(session);
      });
    });
  }

  // Dipakai halaman dashboard: bila sesi tidak ada, pindah ke halaman login.
  function requireRole() {
    var session = getSession();
    if (!session) {
      window.location.replace('ekskul-login.html');
      return null;
    }
    return session;
  }

  return {
    login: login,
    logout: logout,
    current: current,
    getSession: getSession,
    isSuperadmin: isSuperadmin,
    isViewer: isViewer,
    isSiswa: isSiswa,
    isPelatih: isPelatih,
    hakPelatih: hakPelatih,
    canWrite: canWrite,
    requireRole: requireRole,
    normalizeUsername: normalizeUsername,
    verifyHash: verifyHash,
    terapkanSandi: terapkanSandi,
    aktifkanAkun: aktifkanAkun,
    aturSandiPertama: aturSandiPertama,
    gantiPasswordSendiri: gantiPasswordSendiri,
    makeSalt: EkskulHash.makeSalt,
    hash: EkskulHash.hash
  };
})();

/* --------------------------------------------------------------------------
   Operasi data domain modul ekskul (pendaftaran, penilaian, absensi, dsb).
   -------------------------------------------------------------------------- */
var EkskulData = (function () {
  function sekolahAktif() {
    return EkskulStore.where('schools', function (s) {
      return s.status === 'aktif';
    });
  }

  function semuaSekolah() {
    return EkskulStore.all('schools');
  }

  function siswaOfSchools(sekolahIds) {
    var set = {};
    (sekolahIds || []).forEach(function (id) {
      set[id] = true;
    });
    return EkskulStore.where('students', function (s) {
      return set[s.sekolah_id];
    });
  }

  function sekolahById(id) {
    return EkskulStore.find('schools', id);
  }

  function namaSekolah(id) {
    var s = sekolahById(id);
    return s ? s.nama : '-';
  }

  function siswaById(id) {
    return EkskulStore.find('students', id);
  }

  function usernameTaken(username, kecualiId) {
    var uname = EkskulAuth.normalizeUsername(username);
    if (EkskulConfig.RESERVED_USERNAMES.indexOf(uname) !== -1) return true;
    function milikSendiri(rec) {
      return !!rec && !!kecualiId && rec.id === kecualiId;
    }
    var bySekolah = EkskulStore.findOne('schools', function (s) {
      return EkskulAuth.normalizeUsername(s.username) === uname;
    });
    if (bySekolah && !milikSendiri(bySekolah)) return true;
    var byGuru = EkskulStore.findOne('teachers', function (t) {
      return EkskulAuth.normalizeUsername(t.username) === uname;
    });
    if (byGuru && !milikSendiri(byGuru)) return true;
    var byPelatih = EkskulStore.findOne('coaches', function (c) {
      return c.username && EkskulAuth.normalizeUsername(c.username) === uname;
    });
    if (byPelatih && !milikSendiri(byPelatih)) return true;
    var bySiswa = EkskulStore.findOne('students', function (st) {
      if (st.username && EkskulAuth.normalizeUsername(st.username) === uname) return true;
      // ID siswa (EKS-001) juga bisa dipakai login, jadi jangan sampai bentrok.
      return st.id_siswa && EkskulAuth.normalizeUsername(st.id_siswa) === uname;
    });
    return !!bySiswa && !milikSendiri(bySiswa);
  }

  // Membuat akun Supabase Auth untuk pendaftaran mandiri (tanpa JWT
  // pengelola) lewat aksi 'daftar' Edge Function yang dibatasi laju. Kata
  // sandi yang diketik pendaftar langsung menjadi kata sandi akunnya.
  // Gagal membuat akun TIDAK menggagalkan pendaftaran - pengelola tetap
  // dapat mengaktifkan lewat "Buat atau Perbaiki Akun Login".
  function daftarAkunPublik(rekam, koleksi, password, menunggu) {
    if (!rekam) return Promise.resolve(false);
    if (typeof AkunAuth === 'undefined' || !AkunAuth || !AkunAuth.daftar) {
      return Promise.resolve(false);
    }
    return AkunAuth.daftar({
      username: rekam.username,
      passwordBaru: password,
      role: ({ eks_sekolah: 'sekolah', eks_guru: 'guru', eks_pelatih: 'pelatih', eks_siswa: 'siswa' })[koleksi] || 'siswa',
      nama: rekam.nama || '',
      recordId: String(rekam.id),
      koleksi: koleksi,
      idSiswa: rekam.id_siswa || '',
      sekolahId: rekam.sekolah_id || '',
      status: rekam.status || 'aktif',
      menunggu: !!menunggu
    }).then(function (r) {
      EkskulStore.update(koleksi === 'eks_sekolah' ? 'schools' : koleksi === 'eks_guru' ? 'teachers'
        : koleksi === 'eks_pelatih' ? 'coaches' : 'students', rekam.id, {
        userId: r.userId,
        akun_login: menunggu ? 'menunggu' : 'aktif'
      });
      return true;
    }, function () {
      return false;
    });
  }

  // Daftar sekolah aktif untuk halaman pendaftaran publik (tanpa login).
  // Tabel ekskul DITUTUP bagi anon oleh RLS, jadi daftarnya diambil lewat
  // RPC security-definer 'sekolah_publik' (hanya id/nama/alamat sekolah
  // berstatus aktif). Bila RPC belum tersedia, memakai cache lokal apa
  // adanya (perangkat yang pernah membuka dashboard).
  // Mengembalikan Promise<boolean> - true bila ada data segar dari server.
  function muatSekolahPublik() {
    var k = (typeof AkunAuth !== 'undefined' && AkunAuth && AkunAuth.konfig) ? AkunAuth.konfig() : null;
    if (!k) return Promise.resolve(false);
    return fetch(k.url + '/rest/v1/rpc/sekolah_publik', {
      method: 'POST',
      headers: { 'apikey': k.anonKey || '', 'Content-Type': 'application/json' },
      body: '{}'
    }).then(function (res) {
      return res.json().then(function (rows) {
        if (!Array.isArray(rows) || !rows.length) return false;
        // Hanya TAMBAHAN yang belum ada di cache lokal - record lokal yang
        // lebih lengkap (punya hash, userId, dsb.) tidak boleh tertimpa.
        var lokal = EkskulStore.all('schools') || [];
        var punya = {};
        lokal.forEach(function (s) { if (s && s.id) punya[s.id] = true; });
        var tambahan = [];
        rows.forEach(function (r) {
          if (!r || !r.id || punya[r.id]) return;
          punya[r.id] = true;
          tambahan.push({
            id: r.id,
            nama: r.nama,
            alamat: r.alamat || '',
            status: 'aktif',
            sumber: 'sekolah_publik'
          });
        });
        if (!tambahan.length) return false;
        EkskulStore.muatDariLuar('schools', lokal.concat(tambahan));
        return true;
      }, function () { return false; });
    }, function () { return false; });
  }

  // Pendaftaran sekolah oleh tamu: status "menunggu" sampai disetujui.
  function daftarSekolah(payload) {
    if (usernameTaken(payload.username)) {
      return Promise.reject(new Error('Nama pengguna sudah dipakai atau tidak boleh dipakai.'));
    }
    if (String(payload.password || '').length < 6) {
      return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    }
    var salt = EkskulHash.makeSalt();
    return EkskulHash.hash(payload.password, salt).then(function (hash) {
      var rekam = EkskulStore.insert('schools', {
        nama: String(payload.nama || '').trim(),
        alamat: String(payload.alamat || '').trim(),
        username: EkskulAuth.normalizeUsername(payload.username),
        password_hash: hash,
        password_salt: salt,
        status: 'menunggu'
      });
      return daftarAkunPublik(rekam, 'eks_sekolah', payload.password, true).then(function () {
        return EkskulStore.find('schools', rekam.id) || rekam;
      });
    });
  }

  // Pendaftaran siswa/siswi oleh tamu: mendapat ID otomatis EKS-XXX dan
  // akun login (nama pengguna + kata sandi) untuk melihat hasilnya sendiri.
  function daftarSiswa(payload) {
    var sekolah = sekolahById(payload.sekolah_id);
    if (!sekolah || sekolah.status !== 'aktif') {
      return Promise.reject(new Error('Asal sekolah tidak valid. Pilih sekolah yang sudah disetujui.'));
    }
    var usia = Number(payload.usia);
    if (!isFinite(usia) || Math.floor(usia) !== usia || usia < EkskulConfig.USIA_MIN || usia > EkskulConfig.USIA_MAX) {
      return Promise.reject(new Error('Usia harus bilangan bulat antara ' + EkskulConfig.USIA_MIN + ' dan ' + EkskulConfig.USIA_MAX + '.'));
    }
    var uname = String(payload.username || '').trim();
    if (!uname) {
      return Promise.reject(new Error('Nama pengguna wajib diisi.'));
    }
    if (usernameTaken(uname)) {
      return Promise.reject(new Error('Nama pengguna sudah dipakai atau tidak boleh dipakai.'));
    }
    if (String(payload.password || '').length < 6) {
      return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    }
    var salt = EkskulHash.makeSalt();
    return EkskulHash.hash(payload.password, salt).then(function (hash) {
      var rekam = EkskulStore.insert('students', {
        id_siswa: EkskulStore.nextSiswaId(),
        nama: String(payload.nama || '').trim(),
        kelas: String(payload.kelas || '').trim(),
        sekolah_id: sekolah.id,
        jk: payload.jk,
        usia: usia,
        username: EkskulAuth.normalizeUsername(uname),
        password_hash: hash,
        password_salt: salt,
        status: 'aktif'
      });
      // Siswa langsung aktif - akun loginnya juga langsung dibuat.
      return daftarAkunPublik(rekam, 'eks_siswa', payload.password, false).then(function () {
        return EkskulStore.find('students', rekam.id) || rekam;
      });
    });
  }

  // Pendaftaran guru oleh tamu (tab Daftar Guru): status "menunggu" sampai
  // disetujui Superadmin. Sekolah wajib terdaftar dan berstatus aktif.
  function daftarGuru(payload) {
    var sekolah = sekolahById(payload.sekolah_id);
    if (!sekolah || sekolah.status !== 'aktif') {
      return Promise.reject(new Error('Sekolah tidak valid. Pilih sekolah yang sudah terdaftar dan disetujui.'));
    }
    var uname = String(payload.username || '').trim();
    if (!uname) {
      return Promise.reject(new Error('Nama pengguna wajib diisi.'));
    }
    if (usernameTaken(uname)) {
      return Promise.reject(new Error('Nama pengguna sudah dipakai atau tidak boleh dipakai.'));
    }
    if (String(payload.password || '').length < 6) {
      return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    }
    var salt = EkskulHash.makeSalt();
    return EkskulHash.hash(payload.password, salt).then(function (hash) {
      var rekam = EkskulStore.insert('teachers', {
        nama: String(payload.nama || '').trim(),
        no_hp: String(payload.no_hp || '').trim(),
        sekolah_id: sekolah.id,
        username: EkskulAuth.normalizeUsername(uname),
        password_hash: hash,
        password_salt: salt,
        status: 'menunggu'
      });
      return daftarAkunPublik(rekam, 'eks_guru', payload.password, true).then(function () {
        return EkskulStore.find('teachers', rekam.id) || rekam;
      });
    });
  }

  // Data pelatih ekskul (coaches) — untuk akun maupun referensi sekolah.
  function pelatihById(id) {
    return EkskulStore.find('coaches', id);
  }

  function pelatihSekolahIds(pelatih) {
    return Array.isArray(pelatih && pelatih.sekolah_ids) ? pelatih.sekolah_ids : [];
  }

  function siswaOfSchoolsScoped(sekolahIds) {
    return siswaOfSchools(sekolahIds);
  }

  function duplikatSiswa(payload, kecualiId) {
    return EkskulStore.findOne('students', function (s) {
      return s.id !== kecualiId &&
        String(s.nama).trim().toLowerCase() === String(payload.nama || '').trim().toLowerCase() &&
        String(s.kelas).trim().toLowerCase() === String(payload.kelas || '').trim().toLowerCase() &&
        s.sekolah_id === payload.sekolah_id;
    });
  }

  function parameters(kategori, hanyaAktif) {
    return EkskulStore.where('parameters', function (p) {
      if (kategori && p.kategori !== kategori) return false;
      if (hanyaAktif && !p.aktif) return false;
      return true;
    });
  }

  function kategoriParam() {
    var list = EkskulStore.all('parameters');
    var out = [];
    ['teknik', 'fisik'].forEach(function (k) {
      var items = list.filter(function (p) {
        return p.kategori === k;
      });
      if (items.length) out.push({ id: k, nama: EkskulConfig.KATEGORI_PARAM[k], parameters: items });
    });
    return out;
  }

  function categories() {
    return EkskulStore.where('categories', function (c) {
      return c.aktif !== false;
    });
  }

  function penilaianSiswa(siswaId, dari, sampai) {
    return EkskulStore.where('assessments', function (a) {
      if (a.siswa_id !== siswaId) return false;
      if (dari && a.tanggal < dari) return false;
      if (sampai && a.tanggal > sampai) return false;
      return true;
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0;
    });
  }

  function absensiSiswa(siswaId, dari, sampai) {
    return EkskulStore.where('attendance', function (a) {
      if (a.siswa_id !== siswaId) return false;
      if (dari && a.tanggal < dari) return false;
      if (sampai && a.tanggal > sampai) return false;
      return true;
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0;
    });
  }

  function pertandinganSiswa(siswaIds, dari, sampai) {
    var set = {};
    (siswaIds || []).forEach(function (id) {
      set[id] = true;
    });
    return EkskulStore.where('matches', function (m) {
      if (dari && m.tanggal < dari) return false;
      if (sampai && m.tanggal > sampai) return false;
      return (m.siswa_ids || []).some(function (id) {
        return set[id];
      });
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0;
    });
  }

  function hapusDataSiswa(siswaId) {
    EkskulStore.removeWhere('assessments', function (a) {
      return a.siswa_id === siswaId;
    });
    EkskulStore.removeWhere('attendance', function (a) {
      return a.siswa_id === siswaId;
    });
  }

  /* ---------- Riwayat aktivitas pengelolaan (untuk Superadmin) ----------
     Setiap aksi pengelolaan user (tambah/edit/reset/toggle/hapus/approve)
     dicatat: siapa, kapan, aksi, dan targetnya. */
  function catatAktivitas(aksi, target, detail) {
    var s = (typeof EkskulAuth !== 'undefined' && EkskulAuth && EkskulAuth.getSession)
      ? EkskulAuth.getSession() : null;
    try {
      EkskulStore.insert('activity_log', {
        aksi: String(aksi || ''),
        target: String(target || ''),
        detail: String(detail || ''),
        user_id: s ? (s.userId || '') : '',
        user_nama: s ? (s.nama || '') : 'Proses publik',
        peran: s ? (s.role || '') : 'publik',
        waktu: new Date().toISOString()
      });
    } catch (e) {}
    return true;
  }

  function riwayatAktivitas(limit) {
    var rows = EkskulStore.all('activity_log').slice().sort(function (a, b) {
      return String(b.waktu || b.dibuat_pada || '') < String(a.waktu || a.dibuat_pada || '') ? -1 : 1;
    });
    return limit ? rows.slice(0, limit) : rows;
  }

  // Hapus data siswa TETAPI pertahankan penilaian/absensi/pertandingannya
  // sebagai riwayat (dipakai Pengelola User Pelatih — sesuai aturan:
  // data tersebut tetap tersimpan sebagai riwayat).
  function hapusSiswaPertahankanRiwayat(siswaId) {
    EkskulStore.remove('students', siswaId);
    return true;
  }

  return {
    sekolahAktif: sekolahAktif,
    semuaSekolah: semuaSekolah,
    siswaOfSchools: siswaOfSchools,
    sekolahById: sekolahById,
    namaSekolah: namaSekolah,
    siswaById: siswaById,
    usernameTaken: usernameTaken,
    muatSekolahPublik: muatSekolahPublik,
    daftarSekolah: daftarSekolah,
    daftarSiswa: daftarSiswa,
    daftarGuru: daftarGuru,
    pelatihById: pelatihById,
    pelatihSekolahIds: pelatihSekolahIds,
    duplikatSiswa: duplikatSiswa,
    parameters: parameters,
    kategoriParam: kategoriParam,
    categories: categories,
    penilaianSiswa: penilaianSiswa,
    absensiSiswa: absensiSiswa,
    pertandinganSiswa: pertandinganSiswa,
    hapusDataSiswa: hapusDataSiswa,
    hapusSiswaPertahankanRiwayat: hapusSiswaPertahankanRiwayat,
    catatAktivitas: catatAktivitas,
    riwayatAktivitas: riwayatAktivitas
  };
})();

/* --------------------------------------------------------------------------
   Pengaturan: batas grade A-E + hak akses tampilan role penonton.
   Disimpan di koleksi "settings" (record id "app") sehingga berlaku untuk
   semua role dan ikut tampil konsisten.
   -------------------------------------------------------------------------- */
var EkskulSettings = (function () {
  var ID_APP = 'app';

  function defaults() {
    return {
      grade: EkskulConfig.GRADE_DEFAULT.map(function (g) {
        return { huruf: g.huruf, label: g.label, min: g.min };
      }),
      hak_akses: {}
    };
  }

  function record() {
    return EkskulStore.findOne('settings', function (s) {
      return s && s.id === ID_APP;
    });
  }

  function get() {
    var d = defaults();
    var rec = record();
    if (!rec) return d;
    var grade = d.grade;
    if (Array.isArray(rec.grade) && rec.grade.length === 5) {
      grade = rec.grade.map(function (g) {
        return {
          huruf: String(g.huruf || '').toUpperCase(),
          label: String(g.label || ''),
          min: Number(g.min)
        };
      });
    }
    return { grade: grade, hak_akses: rec.hak_akses || {} };
  }

  function gradeList() {
    return get().grade;
  }

  // Validasi batas grade: 5 tingkat, angka 0-100, urut menurun ketat
  // (tidak tumpang tindih), label wajib diisi.
  function validasiGrade(list) {
    if (!Array.isArray(list) || list.length !== 5) {
      return 'Grade harus terdiri dari 5 tingkat (A sampai E).';
    }
    for (var i = 0; i < list.length; i++) {
      var m = Number(list[i].min);
      if (!isFinite(m) || m < 0 || m > 100) {
        return 'Batas persentase grade ' + (list[i].huruf || (i + 1)) + ' harus antara 0 dan 100.';
      }
      if (!String(list[i].label || '').trim()) {
        return 'Keterangan grade ' + (list[i].huruf || (i + 1)) + ' wajib diisi.';
      }
      if (i > 0 && m >= Number(list[i - 1].min)) {
        return 'Batas grade harus berurutan menurun dan tidak tumpang tindih (A > B > C > D > E).';
      }
    }
    return '';
  }

  function simpanGrade(list) {
    var pesan = validasiGrade(list);
    if (pesan) return Promise.reject(new Error(pesan));
    var rec = record();
    var data = list.map(function (g) {
      return { huruf: String(g.huruf).toUpperCase(), label: String(g.label).trim(), min: Number(g.min) };
    });
    if (rec) {
      EkskulStore.update('settings', rec.id, { grade: data });
    } else {
      EkskulStore.insert('settings', { id: ID_APP, grade: data, hak_akses: {} });
    }
    return Promise.resolve(data);
  }

  function resetGrade() {
    return simpanGrade(defaults().grade);
  }

  // Hak akses tampilan role penonton. Default semua aktif,
  // kecuali "Jurnal Harian" untuk Siswa (default nonaktif).
  function defaultHak(role, bagian) {
    return !(role === 'siswa' && bagian === 'jurnal');
  }

  function hakAkses(role, bagian) {
    if (role === 'superadmin' || role === 'pelatih') return true;
    var s = get().hak_akses[role] || {};
    if (s[bagian] !== undefined) return s[bagian] !== false;
    return defaultHak(role, bagian);
  }

  function hakAksesRole(role) {
    var s = get().hak_akses[role] || {};
    var out = {};
    EkskulConfig.HAK_AKSES_KEYS.forEach(function (k) {
      out[k] = s[k] !== undefined ? (s[k] !== false) : defaultHak(role, k);
    });
    return out;
  }

  function simpanHakAkses(role, bagian, nilai) {
    var rec = record();
    var semua = rec && rec.hak_akses ? JSON.parse(JSON.stringify(rec.hak_akses)) : {};
    if (!semua[role]) semua[role] = {};
    semua[role][bagian] = !!nilai;
    if (rec) {
      EkskulStore.update('settings', rec.id, { hak_akses: semua });
    } else {
      EkskulStore.insert('settings', { id: ID_APP, grade: defaults().grade, hak_akses: semua });
    }
    return true;
  }

  return {
    get: get,
    gradeList: gradeList,
    validasiGrade: validasiGrade,
    simpanGrade: simpanGrade,
    resetGrade: resetGrade,
    hakAkses: hakAkses,
    hakAksesRole: hakAksesRole,
    simpanHakAkses: simpanHakAkses
  };
})();

/* --------------------------------------------------------------------------
   Perhitungan persentase — SEMUanya dihitung dari data, bukan ditulis manual.
   Skala nilai: 1..10  ->  persentase = (nilai / 10) × 100
   -------------------------------------------------------------------------- */
var EkskulHitung = (function () {
  function pctNilai(nilai) {
    var n = Number(nilai);
    if (!isFinite(n)) return null;
    return Math.max(0, Math.min(100, (n / 10) * 100));
  }

  function rata(list) {
    if (!list.length) return null;
    var sum = 0;
    for (var i = 0; i < list.length; i++) sum += list[i];
    return sum / list.length;
  }

  function bulat(v, digit) {
    if (v === null || v === undefined || !isFinite(v)) return null;
    var f = Math.pow(10, digit === undefined ? 0 : digit);
    return Math.round(v * f) / f;
  }

  // Grade A-E dari persentase memakai batas di Pengaturan Grade.
  // SATU fungsi bersama untuk semua role sehingga angka selalu konsisten.
  function grade(persen) {
    if (persen === null || persen === undefined || !isFinite(persen)) return null;
    var list = (typeof EkskulSettings !== 'undefined' && EkskulSettings)
      ? EkskulSettings.gradeList() : EkskulConfig.GRADE_DEFAULT;
    var v = Number(persen);
    for (var i = 0; i < list.length; i++) {
      if (v >= Number(list[i].min)) {
        return { huruf: list[i].huruf, label: list[i].label, warna: String(list[i].huruf).toLowerCase() };
      }
    }
    var akhir = list[list.length - 1];
    return { huruf: akhir.huruf, label: akhir.label, warna: String(akhir.huruf).toLowerCase() };
  }

  // Gabungan ringkas untuk tampilan: persentase + grade dalam satu tempat.
  function nilaiDanGrade(persen) {
    return { persen: persen === undefined ? null : persen, grade: grade(persen) };
  }

  // Minggu ISO (Senin) untuk grafik tren per minggu.
  function weekStart(iso) {
    var parts = String(iso).slice(0, 10).split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var day = d.getDay();
    var diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    var m = d.getMonth() + 1;
    var dd = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
  }

  function weekLabel(isoWeek) {
    if (typeof Utils !== 'undefined') return Utils.fmtDate(isoWeek);
    return isoWeek;
  }

  // Ringkasan penilaian untuk sekumpulan siswa pada rentang tanggal.
  // Mengembalikan: per parameter (%), per kategori (%), keseluruhan (%),
  // serta tren per minggu (%).
  function ringkasanPenilaian(listSiswa, dari, sampai) {
    var siswaIds = {};
    (listSiswa || []).forEach(function (s) {
      siswaIds[s.id] = true;
    });
    var assessments = EkskulStore.where('assessments', function (a) {
      if (!siswaIds[a.siswa_id]) return false;
      if (dari && a.tanggal < dari) return false;
      if (sampai && a.tanggal > sampai) return false;
      return true;
    });

    var params = EkskulStore.all('parameters');
    var paramById = {};
    params.forEach(function (p) {
      paramById[p.id] = p;
    });

    // Kumpulkan nilai mentah per parameter ID.
    var nilaiPerParam = {};
    var kedisiplinan = [];
    assessments.forEach(function (a) {
      var values = a.values || {};
      Object.keys(values).forEach(function (pid) {
        var v = Number(values[pid]);
        if (!isFinite(v)) return;
        if (!nilaiPerParam[pid]) nilaiPerParam[pid] = [];
        nilaiPerParam[pid].push(v);
      });
      if (a.kedisiplinan !== undefined && a.kedisiplinan !== null && a.kedisiplinan !== '') {
        var k = Number(a.kedisiplinan);
        if (isFinite(k)) kedisiplinan.push(k);
      }
    });

    // Nilai rata-rata (skala 1-10) per parameter -> dikonversi ke persen.
    var perParameter = [];
    params.forEach(function (p) {
      var values = nilaiPerParam[p.id] || [];
      var avg = rata(values);
      perParameter.push({
        id: p.id,
        nama: p.nama,
        kategori: p.kategori,
        aktif: !!p.aktif,
        jumlah: values.length,
        rata_nilai: avg === null ? null : bulat(avg, 2),
        persen: avg === null ? null : bulat(pctNilai(avg), 1)
      });
    });

    // Parameter lama yang sudah tidak ada di master tetap ditampilkan
    // (nilainya tidak hilang) agar riwayat tetap utuh.
    Object.keys(nilaiPerParam).forEach(function (pid) {
      if (paramById[pid]) return;
      var avg = rata(nilaiPerParam[pid]);
      perParameter.push({
        id: pid,
        nama: 'Parameter lama',
        kategori: 'lain',
        aktif: false,
        jumlah: nilaiPerParam[pid].length,
        rata_nilai: bulat(avg, 2),
        persen: bulat(pctNilai(avg), 1)
      });
    });

    var avgKedis = rata(kedisiplinan);
    perParameter.push({
      id: EkskulConfig.KEDISIPLINAN_ID,
      nama: 'Kedisiplinan',
      kategori: 'kedisiplinan',
      aktif: true,
      jumlah: kedisiplinan.length,
      rata_nilai: avgKedis === null ? null : bulat(avgKedis, 2),
      persen: avgKedis === null ? null : bulat(pctNilai(avgKedis), 1)
    });

    // Persentase kategori = rata-rata persentase parameter dalam kategori itu.
    var perKategori = [];
    ['teknik', 'fisik', 'kedisiplinan'].forEach(function (k) {
      var persens = perParameter.filter(function (p) {
        return p.kategori === k && p.persen !== null;
      }).map(function (p) {
        return p.persen;
      });
      var avg = rata(persens);
      perKategori.push({
        id: k,
        nama: EkskulConfig.KATEGORI_PARAM[k],
        persen: avg === null ? null : bulat(avg, 1),
        jumlah_parameter: persens.length
      });
    });

    // Keseluruhan = rata-rata ketiga kategori (kategori tanpa data diabaikan).
    var kategoriPersens = perKategori.filter(function (k) {
      return k.persen !== null;
    }).map(function (k) {
      return k.persen;
    });
    var keseluruhan = rata(kategoriPersens);

    // Tren per minggu: rata-rata persentase seluruh parameter tiap minggu.
    var perMinggu = {};
    assessments.forEach(function (a) {
      var wk = weekStart(a.tanggal);
      if (!perMinggu[wk]) perMinggu[wk] = [];
      var values = a.values || {};
      var persens = [];
      Object.keys(values).forEach(function (pid) {
        var v = Number(values[pid]);
        if (isFinite(v)) persens.push(pctNilai(v));
      });
      if (a.kedisiplinan !== undefined && a.kedisiplinan !== null && a.kedisiplinan !== '') {
        var kv = Number(a.kedisiplinan);
        if (isFinite(kv)) persens.push(pctNilai(kv));
      }
      var avg = rata(persens);
      if (avg !== null) perMinggu[wk].push(avg);
    });
    var mingguKeys = Object.keys(perMinggu).sort();
    var tren = mingguKeys.map(function (wk) {
      return { minggu: wk, label: weekLabel(wk), persen: bulat(rata(perMinggu[wk]), 1) };
    });

    // Grade dihitung dari persentase yang sama untuk setiap sub judul,
    // kategori, dan keseluruhan (fungsi grade yang sama di semua role).
    perParameter.forEach(function (p) {
      p.grade = grade(p.persen);
    });
    perKategori.forEach(function (k) {
      k.grade = grade(k.persen);
    });
    var kes = keseluruhan === null ? null : bulat(keseluruhan, 1);

    return {
      jumlah_penilaian: assessments.length,
      per_parameter: perParameter,
      per_kategori: perKategori,
      keseluruhan: kes,
      keseluruhan_grade: grade(kes),
      tren_mingguan: tren
    };
  }

  // Rekap per siswa (persentase + grade keseluruhan) untuk daftar yang
  // bisa diurutkan/difilter berdasarkan grade.
  function ringkasanPerSiswa(listSiswa, dari, sampai) {
    return (listSiswa || []).map(function (s) {
      var r = ringkasanPenilaian([s], dari, sampai);
      return {
        siswa: s,
        jumlah_penilaian: r.jumlah_penilaian,
        keseluruhan: r.keseluruhan,
        grade: r.keseluruhan_grade,
        per_kategori: r.per_kategori
      };
    });
  }

  // Catatan pelatih terbaru (dari entri penilaian yang punya catatan).
  function catatanTerbaru(listSiswa, dari, sampai, limit) {
    var siswaIds = {};
    (listSiswa || []).forEach(function (s) {
      siswaIds[s.id] = true;
    });
    var rows = [];
    EkskulStore.where('assessments', function (a) {
      if (!siswaIds[a.siswa_id]) return false;
      if (dari && a.tanggal < dari) return false;
      if (sampai && a.tanggal > sampai) return false;
      var ada = a.catatan || a.catatan_teknik || a.catatan_fisik || a.catatan_kedisiplinan;
      return !!String(ada || '').trim();
    }).forEach(function (a) {
      var s = EkskulStore.find('students', a.siswa_id);
      var bagian = [];
      if (a.catatan_teknik) bagian.push('Teknik: ' + a.catatan_teknik);
      if (a.catatan_fisik) bagian.push('Fisik: ' + a.catatan_fisik);
      if (a.catatan_kedisiplinan) bagian.push('Kedisiplinan: ' + a.catatan_kedisiplinan);
      if (a.catatan) bagian.push(a.catatan);
      rows.push({
        tanggal: a.tanggal,
        siswa: s ? s.nama : '-',
        siswa_id: a.siswa_id,
        teks: bagian.join(' | '),
        oleh: a.diinput_peran === 'pelatih' ? 'Pelatih' : (a.diinput_peran === 'superadmin' ? 'Superadmin' : '')
      });
    });
    rows.sort(function (x, y) {
      return x.tanggal < y.tanggal ? 1 : x.tanggal > y.tanggal ? -1 : 0;
    });
    return limit ? rows.slice(0, limit) : rows;
  }

  // Kehadiran: persentase = Hadir / total pertemuan × 100
  function ringkasanAbsensi(listSiswa, dari, sampai) {
    var siswaIds = {};
    (listSiswa || []).forEach(function (s) {
      siswaIds[s.id] = true;
    });
    var rows = EkskulStore.where('attendance', function (a) {
      if (!siswaIds[a.siswa_id]) return false;
      if (dari && a.tanggal < dari) return false;
      if (sampai && a.tanggal > sampai) return false;
      return true;
    });

    var rekap = { Hadir: 0, Izin: 0, Sakit: 0, 'Tidak Hadir': 0 };
    var perSiswa = {};
    rows.forEach(function (r) {
      var st = rekap[r.status] === undefined ? r.status : r.status;
      if (rekap[st] === undefined) rekap[st] = 0;
      rekap[st]++;
      if (!perSiswa[r.siswa_id]) perSiswa[r.siswa_id] = { total: 0, Hadir: 0, Izin: 0, Sakit: 0, 'Tidak Hadir': 0 };
      var p = perSiswa[r.siswa_id];
      p.total++;
      if (p[st] === undefined) p[st] = 0;
      p[st]++;
    });

    var daftar = (listSiswa || []).map(function (s) {
      var p = perSiswa[s.id] || { total: 0, Hadir: 0, Izin: 0, Sakit: 0, 'Tidak Hadir': 0 };
      return {
        siswa: s,
        total: p.total,
        Hadir: p.Hadir,
        Izin: p.Izin,
        Sakit: p.Sakit,
        'Tidak Hadir': p['Tidak Hadir'],
        persen: p.total ? bulat((p.Hadir / p.total) * 100, 1) : null
      };
    });

    var total = rows.length;
    var keseluruhan = total ? bulat((rekap.Hadir / total) * 100, 1) : null;

    return {
      jumlah_pertemuan: total,
      rekap: rekap,
      per_siswa: daftar,
      keseluruhan: keseluruhan
    };
  }

  // Pertandingan: rasio menang = Menang / total × 100
  function ringkasanPertandingan(listSiswa, dari, sampai) {
    var siswaIds = {};
    (listSiswa || []).forEach(function (s) {
      siswaIds[s.id] = true;
    });
    var rows = EkskulStore.where('matches', function (m) {
      if (dari && m.tanggal < dari) return false;
      if (sampai && m.tanggal > sampai) return false;
      if (!siswaIds || !Object.keys(siswaIds).length) return true;
      return (m.siswa_ids || []).some(function (id) {
        return siswaIds[id];
      });
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });

    var menang = 0;
    var kalah = 0;
    rows.forEach(function (m) {
      if (m.hasil === 'Menang') menang++;
      else if (m.hasil === 'Kalah') kalah++;
    });

    return {
      jumlah: rows.length,
      menang: menang,
      kalah: kalah,
      rasio_menang: rows.length ? bulat((menang / rows.length) * 100, 1) : null,
      daftar: rows
    };
  }

  return {
    pctNilai: pctNilai,
    rata: rata,
    bulat: bulat,
    grade: grade,
    nilaiDanGrade: nilaiDanGrade,
    weekStart: weekStart,
    weekLabel: weekLabel,
    ringkasanPenilaian: ringkasanPenilaian,
    ringkasanPerSiswa: ringkasanPerSiswa,
    catatanTerbaru: catatanTerbaru,
    ringkasanAbsensi: ringkasanAbsensi,
    ringkasanPertandingan: ringkasanPertandingan
  };
})();
