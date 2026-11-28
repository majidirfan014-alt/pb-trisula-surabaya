/* ==========================================================================
   EKSTRAKURIKULER — pembersih sisa data contoh (demo).

   Data contoh TIDAK lagi dibuat maupun ditampilkan oleh aplikasi. Modul ini
   hanya membersihkan sisa data contoh dari instalasi lama (berpenanda
   isDummy / diinput_oleh 'seed' / akun demo.*) secara aman dan idempoten.
   Data asli pengguna tidak pernah disentuh.
   ========================================================================== */

var EkskulSeed = (function () {
  var PREFIX = EkskulConfig.PREFIX;
  // Flag lama milik versi sebelumnya — ikut dibersihkan.
  var FLAG_LAMA = [PREFIX + 'seed_v2', PREFIX + 'seed_v3_up', PREFIX + 'seed_v4_up'];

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

  function write(collection, items) {
    localStorage.setItem(key(collection), JSON.stringify(items));
  }

  function isDummy(r) {
    return !!(r && (r.isDummy === true || r.diinput_oleh === 'seed' ||
      String(r.username || '').indexOf('demo.') === 0));
  }

  // Hapus HANYA data contoh. Data nyata pengguna tetap utuh.
  function hapusDataDummy() {
    var jumlah = 0;
    ['schools', 'students', 'teachers', 'coaches', 'assessments', 'attendance', 'matches'].forEach(function (k) {
      var items = read(k);
      var next = items.filter(function (r) {
        return !isDummy(r);
      });
      jumlah += items.length - next.length;
      if (next.length !== items.length) write(k, next);
    });
    FLAG_LAMA.forEach(function (f) {
      localStorage.removeItem(f);
    });
    return jumlah;
  }

  // Jumlah sisa data contoh (untuk keperluan pemeriksaan).
  function ringkasanDummy() {
    function hitung(koleksi) {
      return read(koleksi).filter(isDummy).length;
    }
    return {
      sekolah: hitung('schools'),
      guru: hitung('teachers'),
      pelatih: hitung('coaches'),
      siswa: hitung('students'),
      penilaian: hitung('assessments'),
      absensi: hitung('attendance'),
      pertandingan: hitung('matches')
    };
  }

  // Dipanggil saat halaman publik dibuka: bersihkan sisa data contoh lama
  // tanpa membuat data baru apa pun.
  function muat() {
    var jumlah = 0;
    try {
      jumlah = hapusDataDummy();
    } catch (e) {}
    return Promise.resolve({
      sudah: true,
      dibersihkan: jumlah,
      akun: [],
      ringkasan: ringkasanDummy()
    });
  }

  return {
    muat: muat,
    hapusDataDummy: hapusDataDummy,
    ringkasanDummy: ringkasanDummy,
    daftarAkun: function () {
      return [];
    }
  };
})();
