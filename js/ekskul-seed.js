/* ==========================================================================
   EKSTRAKURIKULER — pemuat data contoh (demo) untuk mencoba hasil dashboard.
   Versi 2: 3 sekolah aktif + akun, 3 guru sekolah + akun, 2 pelatih,
   15 siswa/siswi (EKS-001..EKS-015) dengan akun login, serta penilaian,
   absensi, dan pertandingan contoh. Seluruh nama bersifat fiktif.
   Tidak menimpa data nyata: sekolah/siswa dengan nama pengguna "demo.*"
   milik seed versi lama dibersihkan lebih dulu, data lain tetap utuh.
   ========================================================================== */

var EkskulSeed = (function () {
  var PREFIX = EkskulConfig.PREFIX;
  var FLAG_VERSI = PREFIX + 'seed_v2';
  var FLAG_UP = PREFIX + 'seed_v3_up';
  var FLAG_UP4 = PREFIX + 'seed_v4_up';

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

  // Penulisan langsung ke localStorage: utilitas demo dipakai dari halaman
  // publik tanpa sesi, namun tetap aman bila browser menyimpan sesi viewer.
  function write(collection, items) {
    localStorage.setItem(key(collection), JSON.stringify(items));
  }

  function uid(nama) {
    return PREFIX + nama + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function iso(date) {
    var m = date.getMonth() + 1;
    var d = date.getDate();
    return date.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
  }

  function hariLalu(n) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    return iso(d);
  }

  function buatAkun(password) {
    var salt = EkskulHash.makeSalt();
    return EkskulHash.hash(password, salt).then(function (hash) {
      return { password_salt: salt, password_hash: hash };
    });
  }

  // Hapus hanya data yang dibuat seed (username demo.*/guru.* milik seed dan
  // record berlabel diinput_oleh 'seed'). Data nyata pengguna tetap utuh.
  function bersihkanSeedLama() {
    write('schools', read('schools').filter(function (s) {
      return String(s.username || '').indexOf('demo.') !== 0;
    }));
    write('students', read('students').filter(function (s) {
      return String(s.username || '').indexOf('demo.') !== 0;
    }));
    write('teachers', read('teachers').filter(function (t) {
      return t.diinput_oleh !== 'seed';
    }));
    write('coaches', read('coaches').filter(function (c) {
      return c.diinput_oleh !== 'seed';
    }));
    write('assessments', read('assessments').filter(function (a) {
      return a.diinput_oleh !== 'seed';
    }));
    write('attendance', read('attendance').filter(function (a) {
      return a.diinput_oleh !== 'seed';
    }));
    write('matches', read('matches').filter(function (m) {
      return m.diinput_oleh !== 'seed';
    }));
  }

  // Nilai contoh per sesi: nilai dasar siswa + tren ringan + variasi kecil
  // (skala 1-10) sehingga rata-rata akhirnya stabil di sekitar nilai dasar.
  function nilaiSesi(dasar, trend, sesi) {
    var values = {};
    var params = EkskulStore.all('parameters');
    params.forEach(function (p, i) {
      var v = Math.round(dasar + trend * (sesi - 2) * 0.3 + ((i + sesi) % 3) - 1);
      if (v < 1) v = 1;
      if (v > 10) v = 10;
      values[p.id] = v;
    });
    var kedis = Math.round(dasar + trend * (sesi - 2) * 0.3 + (sesi % 2 ? 0.5 : -0.5));
    if (kedis < 1) kedis = 1;
    if (kedis > 10) kedis = 10;
    return { values: values, kedisiplinan: kedis };
  }

  // Penanda ID siswa tertinggi (termasuk data nyata yang tidak disentuh seed).
  function sinkronkanSeqSiswa() {
    var max = 0;
    read('students').forEach(function (s) {
      var m = /^EKS-(\d+)$/.exec(String(s.id_siswa || ''));
      if (m) max = Math.max(max, Number(m[1]));
    });
    var seqKey = key('seq');
    var seq = {};
    try {
      seq = JSON.parse(localStorage.getItem(seqKey) || '{}') || {};
    } catch (e) {
      seq = {};
    }
    seq.siswa = max;
    localStorage.setItem(seqKey, JSON.stringify(seq));
    return 'EKS-' + String(max).padStart(3, '0');
  }

  function nextIdSiswa(counter) {
    return 'EKS-' + String(counter).padStart(3, '0');
  }

  /* --- Definisi data contoh (semua nama fiktif) --------------------------- */

  var SEKOLAH = [
    { key: 'cendekia', nama: 'SMP Cendekia Nusantara', alamat: 'Jl. Melati Raya No. 21, Sawahan, Surabaya', username: 'demo.cendekia' },
    { key: 'bahagia', nama: 'SMA Bahagia Selatan', alamat: 'Jl. Kenanga Indah No. 8, Wonocolo, Surabaya', username: 'demo.bahagia' },
    { key: 'harapan', nama: 'SMP Tunas Harapan', alamat: 'Jl. Anggrek Permai No. 15, Sukolilo, Surabaya', username: 'demo.harapan' }
  ];

  var GURU = [
    { nama: 'Wulandari Anjani', username: 'guru.wulandari', sekolah: 'cendekia' },
    { nama: 'Bagus Prasetyo', username: 'guru.bagus', sekolah: 'bahagia' },
    { nama: 'Lestari Handayani', username: 'guru.lestari', sekolah: 'harapan' }
  ];

  var PELATIH = [
    {
      nama: 'Hendra Gunawan', kontak: '0812-0000-0001', sekolah: ['cendekia', 'bahagia'],
      username: 'pelatih.hendra'
    },
    {
      nama: 'Siska Ramadhani', kontak: 'siska.ramadhani@example.test', sekolah: ['bahagia', 'harapan'],
      username: 'pelatih.siska'
    }
  ];

  // Nilai dasar per siswa (skala 1-10) sengaja disebar agar hasil akhirnya
  // memunculkan semua grade A sampai E pada beberapa siswa.
  var SISWA = [
    { nama: 'Budi Santoso', kelas: '8A', jk: 'Laki-laki', usia: 13, username: 'demo.budi', sekolah: 'cendekia', dasar: 9.3, trend: 0.5 },
    { nama: 'Siti Aminah', kelas: '8B', jk: 'Perempuan', usia: 13, username: 'demo.siti', sekolah: 'cendekia', dasar: 8.8, trend: 0 },
    { nama: 'Andi Wijaya', kelas: '7A', jk: 'Laki-laki', usia: 12, username: 'demo.andi', sekolah: 'cendekia', dasar: 7.3, trend: 0.5 },
    { nama: 'Rina Amelia', kelas: '9A', jk: 'Perempuan', usia: 14, username: 'demo.rina', sekolah: 'cendekia', dasar: 9.0, trend: 0 },
    { nama: 'Doni Kurniawan', kelas: '10A', jk: 'Laki-laki', usia: 15, username: 'demo.doni', sekolah: 'cendekia', dasar: 5.2, trend: -0.5 },
    { nama: 'Maya Puspita', kelas: '7B', jk: 'Perempuan', usia: 12, username: 'demo.maya', sekolah: 'bahagia', dasar: 8.3, trend: 0 },
    { nama: 'Rizky Ramadhan', kelas: '9B', jk: 'Laki-laki', usia: 14, username: 'demo.rizky', sekolah: 'bahagia', dasar: 7.8, trend: 0.5 },
    { nama: 'Nabila Putri', kelas: '11A', jk: 'Perempuan', usia: 16, username: 'demo.nabila', sekolah: 'bahagia', dasar: 6.2, trend: 0 },
    { nama: 'Fajar Nugroho', kelas: '12A', jk: 'Laki-laki', usia: 17, username: 'demo.fajar', sekolah: 'bahagia', dasar: 6.6, trend: -0.5 },
    { nama: 'Intan Permata', kelas: '10B', jk: 'Perempuan', usia: 15, username: 'demo.intan', sekolah: 'bahagia', dasar: 8.7, trend: 0.5 },
    { nama: 'Galih Pratama', kelas: '7C', jk: 'Laki-laki', usia: 12, username: 'demo.galih', sekolah: 'harapan', dasar: 4.2, trend: 0.5 },
    { nama: 'Dewi Larasati', kelas: '8C', jk: 'Perempuan', usia: 13, username: 'demo.dewi', sekolah: 'harapan', dasar: 7.1, trend: 0 },
    { nama: 'Bayu Saputra', kelas: '11B', jk: 'Laki-laki', usia: 16, username: 'demo.bayu', sekolah: 'harapan', dasar: 4.6, trend: -0.5 },
    { nama: 'Citra Ayu', kelas: '12B', jk: 'Perempuan', usia: 17, username: 'demo.citra', sekolah: 'harapan', dasar: 5.8, trend: 0 },
    { nama: 'Yoga Permana', kelas: '9C', jk: 'Laki-laki', usia: 14, username: 'demo.yoga', sekolah: 'harapan', dasar: 3.0, trend: 0.5 }
  ];

  // 5 sesi latihan mingguan (28, 21, 14, 7, 2 hari lalu) untuk tren.
  var TANGGAL_SESI = [28, 21, 14, 7, 2];
  // 8 pertemuan absensi (2x seminggu selama 4 minggu).
  var TANGGAL_ABSEN = [2, 4, 7, 9, 11, 14, 16, 18];

  // Pendaftaran contoh yang sengaja berstatus "menunggu persetujuan".
  var GURU_MENUNGGU = [
    { nama: 'Rahmawati Dewi', username: 'guru.rahma', no_hp: '0812-0000-0002', sekolah: 'cendekia' },
    { nama: 'Andika Putra', username: 'guru.andika', no_hp: '0812-0000-0003', sekolah: 'harapan' }
  ];
  var SISWA_MENUNGGU = [
    { nama: 'Laras Ayu', kelas: '7B', jk: 'Perempuan', usia: 12, username: 'demo.laras', sekolah: 'cendekia' },
    { nama: 'Bagas Wijaya', kelas: '8A', jk: 'Laki-laki', usia: 13, username: 'demo.bagas', sekolah: 'bahagia' }
  ];

  var muatSedang = null;

  function muat() {
    if (muatSedang) return muatSedang;
    muatSedang = jalankanMuat();
    var bersihkan = function () { muatSedang = null; };
    muatSedang.then(bersihkan, bersihkan);
    return muatSedang;
  }

  function jalankanMuat() {
    if (localStorage.getItem(FLAG_VERSI) === '1') {
      // Instalasi lama (seed v2): perbarui data contoh (akun pelatih,
      // sebaran nilai grade A-E, penanda isDummy) sekali jalan saja.
      return perbaruiDummy().then(function (diperbarui) {
        return { sudah: true, akun: daftarAkun(), ringkasan: ringkasanDummy(), diperbarui: diperbarui };
      });
    }

    return EkskulStore.init().then(function () {
      return Promise.all([
        buatAkun('demo1234'),
        buatAkun('siswa1234'),
        buatAkun('pelatih1234')
      ]);
    }).then(function (hashes) {
      var hashDemo = hashes[0];
      var hashSiswa = hashes[1];
      var hashPelatih = hashes[2];
      var waktu = new Date().toISOString();

      bersihkanSeedLama();

      /* --- 3 sekolah aktif + akun --- */
      var sekolahByKey = {};
      var schools = read('schools');
      SEKOLAH.forEach(function (row) {
        var s = {
          id: uid('schools'), nama: row.nama, alamat: row.alamat,
          username: row.username,
          password_hash: hashDemo.password_hash, password_salt: hashDemo.password_salt,
          status: 'aktif', isDummy: true, diinput_oleh: 'seed', dibuat_pada: waktu
        };
        schools.push(s);
        sekolahByKey[row.key] = s;
      });
      write('schools', schools);

      /* --- 3 guru sekolah + akun (satu per sekolah) --- */
      var teachers = read('teachers');
      GURU.forEach(function (row) {
        teachers.push({
          id: uid('teachers'), nama: row.nama,
          sekolah_id: sekolahByKey[row.sekolah].id,
          username: row.username,
          password_hash: hashDemo.password_hash, password_salt: hashDemo.password_salt,
          status: 'aktif', isDummy: true, diinput_oleh: 'seed', dibuat_pada: waktu
        });
      });
      write('teachers', teachers);

      /* --- 2 pelatih ekskul dengan akun login (penilai teknik/fisik/kedisiplinan) --- */
      var coaches = read('coaches');
      var pelatihByKey = {};
      PELATIH.forEach(function (row) {
        var c = {
          id: uid('coaches'), nama: row.nama, kontak: row.kontak,
          sekolah_ids: row.sekolah.map(function (k) { return sekolahByKey[k].id; }),
          username: row.username,
          password_hash: hashPelatih.password_hash, password_salt: hashPelatih.password_salt,
          status: 'aktif', isDummy: true, diinput_oleh: 'seed', dibuat_pada: waktu
        };
        coaches.push(c);
        pelatihByKey[row.nama] = c;
      });
      write('coaches', coaches);

      /* --- 15 siswa/siswi dengan akun login, ID EKS-001..EKS-015 --- */
      var students = read('students');
      var assessments = read('assessments');
      var attendance = read('attendance');
      var byName = {};
      var sekolahKeyDariId = {};

      // Penilaian contoh diatribusikan ke akun pelatih dummy sesuai sekolah.
      function pelatihUntuk(sekolahKey, idx) {
        if (sekolahKey === 'harapan') return pelatihByKey['Siska Ramadhani'];
        if (sekolahKey === 'bahagia') {
          return idx % 2 ? pelatihByKey['Siska Ramadhani'] : pelatihByKey['Hendra Gunawan'];
        }
        return pelatihByKey['Hendra Gunawan'];
      }

      var maxLama = 0;
      students.forEach(function (s) {
        var m = /^EKS-(\d+)$/.exec(String(s.id_siswa || ''));
        if (m) maxLama = Math.max(maxLama, Number(m[1]));
      });

      SISWA.forEach(function (row, idx) {
        var siswa = {
          id: uid('students'),
          id_siswa: nextIdSiswa(maxLama + idx + 1),
          nama: row.nama, kelas: row.kelas, jk: row.jk, usia: row.usia,
          sekolah_id: sekolahByKey[row.sekolah].id,
          username: row.username,
          password_hash: hashSiswa.password_hash, password_salt: hashSiswa.password_salt,
          status: 'aktif', isDummy: true, diinput_oleh: 'seed', dibuat_pada: waktu
        };
        students.push(siswa);
        byName[row.nama] = siswa;
        sekolahKeyDariId[siswa.id] = row.sekolah;

        // Penilaian 5 sesi mingguan (tren ringan, sebaran nilai untuk grade A-E).
        var pelatih = pelatihUntuk(row.sekolah, idx);
        TANGGAL_SESI.forEach(function (mundur, sesi) {
          var nilai = nilaiSesi(row.dasar, row.trend, sesi);
          assessments.push({
            id: uid('assessments'), siswa_id: siswa.id, tanggal: hariLalu(mundur),
            values: nilai.values, kedisiplinan: nilai.kedisiplinan,
            catatan: 'Latihan rutin (data contoh)',
            diinput_oleh: pelatih ? pelatih.id : 'seed',
            diinput_peran: 'pelatih',
            pelatih_id: pelatih ? pelatih.id : '',
            isDummy: true, dibuat_pada: waktu
          });
        });

        // Absensi 8 pertemuan, mayoritas Hadir dengan variasi ringan.
        TANGGAL_ABSEN.forEach(function (mundur, i) {
          var status = 'Hadir';
          var code = (idx + 1) * 13 + i * 7;
          if (code % 17 === 0) status = 'Tidak Hadir';
          else if (code % 13 === 0) status = 'Sakit';
          else if (code % 11 === 0) status = 'Izin';
          attendance.push({
            id: uid('attendance'), siswa_id: siswa.id, tanggal: hariLalu(mundur),
            status: status, jam_mulai: '16:00', jam_selesai: '18:00',
            alasan: status === 'Hadir' ? '' : status + ' (contoh)',
            diinput_oleh: pelatih ? pelatih.id : 'seed',
            diinput_nama: pelatih ? pelatih.nama : '',
            diinput_peran: 'pelatih',
            pelatih_id: pelatih ? pelatih.id : '',
            isDummy: true, dibuat_pada: waktu
          });
        });
      });
      write('students', students);
      write('assessments', assessments);
      write('attendance', attendance);
      sinkronkanSeqSiswa();

      /* --- 7 pertandingan contoh --- */
      var matches = read('matches');
      var lomba = [
        {
          nomor: 'TP-D1', mundur: 5, turnamen: 'Kejuaraan Pelajar Surabaya', kategori: 'Tunggal Putra',
          lawan: 'SMP Harapan Jaya', hasil: 'Menang', peserta: ['Budi Santoso'], skor: ['21-17', '21-15']
        },
        {
          nomor: 'TP-D2', mundur: 4, turnamen: 'Kejuaraan Pelajar Surabaya', kategori: 'Tunggal Putri',
          lawan: 'SMP Melati', hasil: 'Kalah', peserta: ['Siti Aminah'], skor: ['19-21', '18-21']
        },
        {
          nomor: 'GP-D3', mundur: 2, turnamen: 'Liga Bulutangkis Jatim', kategori: 'Ganda Campuran',
          lawan: 'SMP Melati', hasil: 'Menang', peserta: ['Rina Amelia', 'Doni Kurniawan'], skor: ['21-18', '17-21', '21-19']
        },
        {
          nomor: 'TP-D4', mundur: 9, turnamen: 'Kejuaraan Pelajar Surabaya', kategori: 'Tunggal Putra',
          lawan: 'SMP Cempaka', hasil: 'Menang', peserta: ['Rizky Ramadhan'], skor: ['21-12', '21-19']
        },
        {
          nomor: 'GP-D5', mundur: 7, turnamen: 'Turnamen Persahabatan Surabaya', kategori: 'Ganda Putri',
          lawan: 'SMP Cempaka', hasil: 'Kalah', peserta: ['Maya Puspita', 'Nabila Putri'], skor: ['18-21', '21-19', '19-21']
        },
        {
          nomor: 'TP-D6', mundur: 12, turnamen: 'Kejuaraan Kota Surabaya', kategori: 'Tunggal Putri',
          lawan: 'SMP Harapan Jaya', hasil: 'Menang', peserta: ['Dewi Larasati'], skor: ['21-14', '21-16']
        },
        {
          nomor: 'GP-D7', mundur: 10, turnamen: 'Turnamen Persahabatan Surabaya', kategori: 'Ganda Putra',
          lawan: 'SMP Melati', hasil: 'Menang', peserta: ['Fajar Nugroho', 'Yoga Permana'], skor: ['21-15', '21-18']
        }
      ];
      lomba.forEach(function (row) {
        var pesertaIds = row.peserta.map(function (n) { return byName[n].id; });
        var sxPertama = byName[row.peserta[0]];
        var pelatih = pelatihUntuk(sekolahKeyDariId[pesertaIds[0]] || '', 0) ||
          pelatihByKey['Hendra Gunawan'];
        matches.push({
          id: uid('matches'), nomor: row.nomor, tanggal: hariLalu(row.mundur),
          turnamen: row.turnamen, kategori: row.kategori, lawan: row.lawan,
          hasil: row.hasil,
          siswa_ids: pesertaIds,
          skor_sets: row.skor, catatan: 'Data contoh',
          diinput_oleh: pelatih ? pelatih.id : 'seed',
          diinput_nama: pelatih ? pelatih.nama : '',
          diinput_peran: 'pelatih',
          pelatih_id: pelatih ? pelatih.id : '',
          isDummy: true, dibuat_pada: waktu
        });
      });
      write('matches', matches);

      /* --- Pendaftaran contoh yang MENUNGGU persetujuan --- */
      var teachersM = read('teachers');
      GURU_MENUNGGU.forEach(function (row) {
        teachersM.push({
          id: uid('teachers'), nama: row.nama, no_hp: row.no_hp,
          sekolah_id: sekolahByKey[row.sekolah].id,
          username: row.username,
          password_hash: hashDemo.password_hash, password_salt: hashDemo.password_salt,
          status: 'menunggu', isDummy: true, diinput_oleh: 'seed', dibuat_pada: waktu
        });
      });
      write('teachers', teachersM);

      var studentsM = read('students');
      var maxBaru = 0;
      studentsM.forEach(function (sx) {
        var m = /^EKS-(\d+)$/.exec(String(sx.id_siswa || ''));
        if (m) maxBaru = Math.max(maxBaru, Number(m[1]));
      });
      SISWA_MENUNGGU.forEach(function (row, i) {
        studentsM.push({
          id: uid('students'),
          id_siswa: nextIdSiswa(maxBaru + i + 1),
          nama: row.nama, kelas: row.kelas, jk: row.jk, usia: row.usia,
          sekolah_id: sekolahByKey[row.sekolah].id,
          username: row.username,
          password_hash: hashSiswa.password_hash, password_salt: hashSiswa.password_salt,
          status: 'menunggu', isDummy: true, diinput_oleh: 'seed', dibuat_pada: waktu
        });
      });
      write('students', studentsM);
      sinkronkanSeqSiswa();

      localStorage.setItem(FLAG_VERSI, '1');
      localStorage.setItem(FLAG_UP, '1');
      localStorage.setItem(FLAG_UP4, '1');
      return { sudah: false, akun: daftarAkun(), ringkasan: ringkasanDummy() };
    });
  }

  function daftarAkun() {
    var akun = [];
    SEKOLAH.forEach(function (s) {
      akun.push({ peran: 'Sekolah', nama: s.nama, username: s.username, password: 'demo1234' });
    });
    GURU.forEach(function (g) {
      akun.push({ peran: 'Guru', nama: g.nama, username: g.username, password: 'demo1234' });
    });
    PELATIH.forEach(function (p) {
      akun.push({ peran: 'Pelatih', nama: p.nama, username: p.username, password: 'pelatih1234' });
    });
    SISWA.forEach(function (s) {
      akun.push({ peran: 'Siswa', nama: s.nama, username: s.username, password: 'siswa1234' });
    });
    return akun;
  }

  // Jumlah ringkas data contoh (untuk ditampilkan di antarmuka TANPA
  // daftar akun/kata sandi — daftar itu hanya untuk laporan).
  function ringkasanDummy() {
    function hitung(koleksi, filter) {
      return read(koleksi).filter(filter || function () {
        return true;
      }).length;
    }
    var dummy = function (r) {
      return !!(r && (r.isDummy === true || r.diinput_oleh === 'seed' || String(r.username || '').indexOf('demo.') === 0));
    };
    return {
      sekolah: hitung('schools', dummy),
      guru: hitung('teachers', dummy),
      pelatih: hitung('coaches', dummy),
      siswa: hitung('students', dummy),
      penilaian: hitung('assessments', dummy),
      absensi: hitung('attendance', dummy),
      pertandingan: hitung('matches', dummy)
    };
  }

  // Hapus HANYA data contoh (berpenanda isDummy / diinput_oleh 'seed' /
  // akun demo.*). Data nyata pengguna tidak disentuh.
  function hapusDataDummy() {
    var dummy = function (r) {
      return !!(r && (r.isDummy === true || r.diinput_oleh === 'seed' || String(r.username || '').indexOf('demo.') === 0));
    };
    var jumlah = 0;
    ['schools', 'students', 'teachers', 'coaches', 'assessments', 'attendance', 'matches'].forEach(function (k) {
      var items = read(k);
      var next = items.filter(function (r) {
        return !dummy(r);
      });
      jumlah += items.length - next.length;
      write(k, next);
    });
    localStorage.removeItem(FLAG_VERSI);
    localStorage.removeItem(FLAG_UP);
    return jumlah;
  }

  // Pembaruan data contoh untuk instalasi lama (seed v2) — berjalan sekali:
  // memberi akun pada pelatih dummy, menyebar ulang nilai penilaian agar
  // grade A-E muncul, dan menandai isDummy. Data nyata tidak disentuh.
  function perbaruiDummy() {
    if (localStorage.getItem(FLAG_UP) === '1') return Promise.resolve(0);
    var jumlah = 0;

    var coachesAwal = read('coaches');
    var perluAkun = coachesAwal.filter(function (c) {
      return c && (c.isDummy === true || c.diinput_oleh === 'seed') && !c.username;
    });

    return (perluAkun.length ? buatAkun('pelatih1234') : Promise.resolve(null)).then(function (hashPelatih) {
      if (hashPelatih) {
        var coaches = read('coaches');
        coaches.forEach(function (c) {
          if (c && (c.isDummy === true || c.diinput_oleh === 'seed') && !c.username) {
            var def = null;
            PELATIH.forEach(function (p) {
              if (p.nama === c.nama) def = p;
            });
            c.username = def ? def.username : 'pelatih.' + String(c.nama || 'ekskul').toLowerCase().replace(/[^a-z0-9]+/g, '');
            c.password_hash = hashPelatih.password_hash;
            c.password_salt = hashPelatih.password_salt;
            c.status = 'aktif';
            c.isDummy = true;
            jumlah++;
          }
        });
        write('coaches', coaches);
      }

      var targetDariNama = {};
      SISWA.forEach(function (row) {
        targetDariNama[row.nama] = row;
      });
      var pelatihDariNama = {};
      read('coaches').forEach(function (c) {
        pelatihDariNama[c.nama] = c;
      });

      var students = read('students');
      var siswaDummy = {};
      students.forEach(function (s) {
        if (s && (s.isDummy === true || s.diinput_oleh === 'seed' || String(s.username || '').indexOf('demo.') === 0)) {
          s.isDummy = true;
          siswaDummy[s.id] = s;
        }
      });
      write('students', students);

      var assessments = read('assessments');
      var sesiDariTanggal = {};
      TANGGAL_SESI.forEach(function (mundur, i) {
        sesiDariTanggal[hariLalu(mundur)] = i;
      });
      assessments.forEach(function (a) {
        if (!a) return;
        var sx = siswaDummy[a.siswa_id];
        if (!sx && a.diinput_oleh !== 'seed' && a.isDummy !== true) return;
        a.isDummy = true;
        var target = sx ? targetDariNama[sx.nama] : null;
        if (target) {
          var nilai = nilaiSesi(target.dasar, target.trend, sesiDariTanggal[a.tanggal] || 0);
          a.values = nilai.values;
          a.kedisiplinan = nilai.kedisiplinan;
          var pelatih = target.sekolah === 'harapan'
            ? pelatihDariNama['Siska Ramadhani']
            : pelatihDariNama['Hendra Gunawan'];
          if (pelatih) {
            a.diinput_oleh = pelatih.id;
            a.diinput_peran = 'pelatih';
            a.pelatih_id = pelatih.id;
          }
        }
        jumlah++;
      });
      write('assessments', assessments);

      ['teachers', 'attendance', 'matches'].forEach(function (k) {
        var items = read(k);
        items.forEach(function (r) {
          if (r && (r.diinput_oleh === 'seed' || r.isDummy === true) && r.isDummy !== true) {
            r.isDummy = true;
            jumlah++;
          }
        });
        write(k, items);
      });

      localStorage.setItem(FLAG_UP, '1');

      // ---- Tahap v4: absensi/pertandingan contoh diatribusikan ke pelatih
      // dummy + tambah pendaftaran contoh yang menunggu persetujuan. ----
      if (localStorage.getItem(FLAG_UP4) === '1') return jumlah;
      return Promise.all([buatAkun('demo1234'), buatAkun('siswa1234')]).then(function (h) {
        var hashDemo = h[0];
        var hashSiswa = h[1];
        var daftarCoach = read('coaches');
        function cariCoach(nama) {
          var out = null;
          daftarCoach.forEach(function (c) {
            if (c && c.nama === nama) out = c;
          });
          return out;
        }
        function sekolahDariSiswa(id) {
          var sx = null;
          read('students').forEach(function (x) {
            if (x && x.id === id) sx = x;
          });
          return sx ? EkskulData.namaSekolah(sx.sekolah_id) : '';
        }
        function atribusi(r) {
          var p = sekolahDariSiswa((r.siswa_ids || [])[0] || r.siswa_id).indexOf('Harapan') !== -1
            ? cariCoach('Siska Ramadhani') : cariCoach('Hendra Gunawan');
          if (!p) return false;
          r.diinput_oleh = p.id;
          r.diinput_nama = p.nama;
          r.diinput_peran = 'pelatih';
          r.pelatih_id = p.id;
          r.isDummy = true;
          jumlah++;
          return true;
        }
        var att = read('attendance');
        att.forEach(function (a) {
          if (a && a.diinput_peran !== 'pelatih' && (a.isDummy === true || a.diinput_oleh === 'seed')) atribusi(a);
        });
        write('attendance', att);
        var mt = read('matches');
        mt.forEach(function (m) {
          if (m && m.diinput_peran !== 'pelatih' && (m.isDummy === true || m.diinput_oleh === 'seed')) atribusi(m);
        });
        write('matches', mt);

        // Pendaftaran contoh menunggu persetujuan (bila belum ada).
        var namaSekolahDariKey = {};
        SEKOLAH.forEach(function (row) {
          namaSekolahDariKey[row.key] = row.nama;
        });
        function idSekolahKey(key) {
          var out = null;
          read('schools').forEach(function (sx) {
            if (sx && sx.nama === namaSekolahDariKey[key]) out = sx.id;
          });
          return out;
        }
        var teachersU = read('teachers');
        GURU_MENUNGGU.forEach(function (row) {
          var ada = teachersU.some(function (t) {
            return t && t.username === row.username;
          });
          var sid = idSekolahKey(row.sekolah);
          if (ada || !sid) return;
          teachersU.push({
            id: uid('teachers'), nama: row.nama, no_hp: row.no_hp,
            sekolah_id: sid,
            username: row.username,
            password_hash: hashDemo.password_hash, password_salt: hashDemo.password_salt,
            status: 'menunggu', isDummy: true, diinput_oleh: 'seed', dibuat_pada: new Date().toISOString()
          });
          jumlah++;
        });
        write('teachers', teachersU);

        var studentsU = read('students');
        var maxBaru = 0;
        studentsU.forEach(function (sx) {
          var mm = /^EKS-(\d+)$/.exec(String(sx.id_siswa || ''));
          if (mm) maxBaru = Math.max(maxBaru, Number(mm[1]));
        });
        SISWA_MENUNGGU.forEach(function (row, i) {
          var ada = studentsU.some(function (sx) {
            return sx && sx.username === row.username;
          });
          var sid = idSekolahKey(row.sekolah);
          if (ada || !sid) return;
          studentsU.push({
            id: uid('students'),
            id_siswa: nextIdSiswa(maxBaru + i + 1),
            nama: row.nama, kelas: row.kelas, jk: row.jk, usia: row.usia,
            sekolah_id: sid,
            username: row.username,
            password_hash: hashSiswa.password_hash, password_salt: hashSiswa.password_salt,
            status: 'menunggu', isDummy: true, diinput_oleh: 'seed', dibuat_pada: new Date().toISOString()
          });
          jumlah++;
        });
        write('students', studentsU);
        sinkronkanSeqSiswa();

        localStorage.setItem(FLAG_UP4, '1');
        return jumlah;
      });
    });
  }

  return {
    muat: muat,
    daftarAkun: daftarAkun,
    ringkasanDummy: ringkasanDummy,
    hapusDataDummy: hapusDataDummy,
    perbaruiDummy: perbaruiDummy
  };
})();
