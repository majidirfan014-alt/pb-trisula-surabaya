/* ==========================================================================
   EKSTRAKURIKULER — daftar halaman dashboard.
   Role Superadmin: Pengguna, Input Penilaian, Input Absensi, Result
   Pertandingan, Dashboard. Role Sekolah & Guru Sekolah: hanya melihat
   data sekolahnya; Role Siswa/Siswi: hanya melihat datanya sendiri
   (hanya-lihat juga dijaga di tingkat logika penyimpanan).
   ========================================================================== */

var EkskulPages = (function () {
  var state = {
    penggunaTab: 'sekolah',
    pengaturanTab: 'role',
    pengaturanRoleTab: 'sekolah',
    gradeDraft: null,
    // Input Penilaian: satu komponen untuk Superadmin & Pelatih. Form nilai
    // tampil di dalam kartu siswa yang dicentang (accordion), entri terpisah
    // per siswa per tanggal.
    penilaian: {
      tanggal: '', sekolah_id: '', siswaIds: [],
      nilai: {},        // { [siswaId]: { values:{}, tidak:{}, kedisiplinan, tidakKedis, catatan, ... } }
      buka: {},         // { [siswaId]: true } kartu accordion yang sedang terbuka
      aktif: '',        // siswa yang kartunya sedang "dibuka" (sumber salin nilai)
      cari: '',         // teks pencarian daftar siswa (tidak menghapus pilihan)
      editingId: null
    },
    // Tab "Jurnal Harian" di halaman Input Absensi. Tanggal & sekolah dibagi
    // dengan form absensi (state.absensi / state.absensiPelatih).
    absensiTab: 'absensi',
    jurnal: {
      jam_mulai: '', jam_selesai: '', tema: '', tujuan: '',
      pemanasan: '', inti: '', pendinginan: '', alat: '',
      evaluasi: '', kendala: '', tindak_lanjut: '', catatan: '',
      foto: [],          // [{ fid, nama, tipe, ukuran, url }]
      editId: null,
      tawarJurnal: false, // ajakan "Isi jurnal harian untuk sesi ini?" setelah simpan absensi
      f_sekolah: '', f_dari: '', f_sampai: '', f_cari: ''
    },
    riwayatPelatih: { sekolah_id: '', siswa_id: '', dari: '', sampai: '' },
    absensiPelatih: {
      tanggal: '', sekolah_id: '', siswaIds: [], statusPerSiswa: {},
      jam_mulai: '16:00', jam_selesai: '18:00', alasan: '', catatan: ''
    },
    riwayatAbsensiPelatih: { sekolah_id: '', siswa_id: '', status: '', dari: '', sampai: '' },
    pertandinganPelatih: {
      editId: null, tanggal: '', sekolah_id: '', siswaIds: [],
      nomor: '', turnamen: '', kategori: '', kategoriLain: '', lawan: '', hasil: '', catatan: '', sets: []
    },
    riwayatPertandinganPelatih: { sekolah_id: '', siswa_id: '', turnamen: '', hasil: '', dari: '', sampai: '' },
    pengelolaUser: { tab: 'sekolah', filterSiswa: { sekolah_id: '', kelas: '', status: '', cari: '' } },
    absensi: { tanggal: '', sekolah_id: '', siswaIds: [], statusPerSiswa: {}, jam_mulai: '16:00', jam_selesai: '18:00', alasan: '', catatan: '' },
    pertandingan: { editId: null },
    filterHome: { sekolah_id: '', siswa_id: '', dari: '', sampai: '' },
    filterPenilaian: { siswa_id: '', dari: '', sampai: '', grade: '', urut: 'nama' },
    filterAbsensi: { siswa_id: '', dari: '', sampai: '' },
    filterPertandingan: { siswa_id: '', turnamen: '', dari: '', sampai: '' }
  };

  // Render ulang halaman yang sedang aktif (Pengguna / Pengaturan memakai
  // tab & modal yang sama sehingga keduanya butuh tujuan render berbeda).
  var renderUlang = null;

  // Parameter terakhir yang dirender (dipakai listener delegasi yang hidup
  // lebih lama dari satu render, mis. setelah Tambah Parameter).
  var paramsKini = { aktif: [], teknik: [], fisik: [], mode: 'superadmin' };

  function session() {
    return EkskulAuth.getSession() || {};
  }

  function isSuperadmin() {
    // Pelatih Ekskul bertugas sebagai Superadmin (kontrol penuh).
    return session().role === 'superadmin' || session().role === 'pelatih';
  }

  function isSiswa() {
    return session().role === 'siswa';
  }

  function isPelatih() {
    return session().role === 'pelatih';
  }

  /* =====================  PEMBATASAN CAKUPAN DATA  ===================== */
  // Pelatih Ekskul (kontrol penuh) & Superadmin melihat semua data;
  // Sekolah & Guru Sekolah hanya milik sekolahnya sendiri;
  // Siswa/Siswi hanya melihat datanya sendiri.
  function scopedSchools() {
    var s = session();
    if (isSuperadmin()) return EkskulStore.all('schools');
    return EkskulStore.where('schools', function (x) {
      return x.id === s.sekolah_id;
    });
  }

  function scopedTeachers() {
    var s = session();
    if (isSuperadmin()) return EkskulStore.all('teachers');
    return EkskulStore.where('teachers', function (x) {
      return x.sekolah_id === s.sekolah_id;
    });
  }

  function scopedStudents() {
    var s = session();
    if (isSuperadmin()) {
      return EkskulStore.where('students', function (x) {
        return x.status !== 'nonaktif';
      });
    }
    if (s.role === 'siswa') {
      return EkskulStore.where('students', function (x) {
        return x.id === s.siswa_id;
      });
    }
    return EkskulStore.where('students', function (x) {
      return x.sekolah_id === s.sekolah_id && x.status !== 'nonaktif';
    });
  }

  // Daftar ID sekolah dalam cakupan sesi berjalan (semua untuk Superadmin
  // dan Pelatih Ekskul yang berkontrol penuh).
  function cakupanSekolahIds() {
    var s = session();
    if (isSuperadmin()) {
      return EkskulStore.all('schools').map(function (x) {
        return x.id;
      });
    }
    if (s.sekolah_ids && s.sekolah_ids.length) return s.sekolah_ids;
    return s.sekolah_id ? [s.sekolah_id] : [];
  }

  // Menolak upaya melihat data sekolah lain lewat manipulasi nilai.
  function assertSchoolAccess(sekolahId) {
    var s = session();
    if (isSuperadmin()) return true;
    if (!sekolahId || sekolahId === s.sekolah_id) return true;
    throw new Error('Anda tidak memiliki akses ke data sekolah tersebut.');
  }

  // Hak akses tampilan role penonton (dijaga di UI dan di logika data).
  function bolehTampil(bagian) {
    var s = session();
    if (s.role === 'superadmin' || s.role === 'pelatih') return true;
    if (typeof EkskulSettings === 'undefined' || !EkskulSettings) return true;
    return EkskulSettings.hakAkses(s.role, bagian);
  }

  /* =====================  STATUS AKUN LOGIN (Supabase Auth)  =========== */
  // Kunci: 'siap' | 'menunggu' | 'belum' | 'nonaktif'.
  function statusAkunLoginEks(rec) {
    if (!rec) return { kunci: 'belum', label: 'Belum punya akun login', warna: 'warn' };
    if (rec.status === 'nonaktif' || rec.status === 'ditolak') {
      return { kunci: 'nonaktif', label: 'Nonaktif', warna: 'muted' };
    }
    if (rec.status === 'menunggu') {
      return { kunci: 'menunggu', label: 'Menunggu persetujuan', warna: 'warn' };
    }
    // Hanya record yang SUDAH ditautkan ke akun Auth (userId / akun_login)
    // yang dianggap siap login - hash lokal saja tidak cukup.
    if (rec.userId || rec.akun_login === 'aktif') {
      return { kunci: 'siap', label: 'Siap login', warna: 'ok' };
    }
    return { kunci: 'belum', label: 'Belum punya akun login', warna: 'warn' };
  }

  // Menampilkan kata sandi sementara SATU KALI di layar (tidak disimpan di
  // server) dengan tombol salin dan unduh CSV. Setiap pemilik wajib
  // mengganti kata sandinya saat login pertama.
  function tampilkanSementara(daftar) {
    var isi = (daftar || []).map(function (d) {
      return '<tr><td>' + Utils.esc(d.nama) + '</td><td>' + Utils.esc(d.username) + '</td><td>' +
        Utils.esc(d.role || '-') + '</td><td><code>' + Utils.esc(d.sandi) + '</code></td></tr>';
    }).join('');
    var teks = 'Nama\tNama Pengguna\tPeran\tKata Sandi Sementara\n' + (daftar || []).map(function (d) {
      return [d.nama, d.username, d.role || '-', d.sandi].join('\t');
    }).join('\n');
    var csv = 'Nama,Nama Pengguna,Peran,Kata Sandi Sementara\n' + (daftar || []).map(function (d) {
      return [d.nama, d.username, d.role || '-', d.sandi].map(function (v) {
        return '"' + String(v).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\n');
    var host = document.getElementById('modal-host');
    if (!host) return;
    host.innerHTML = UI.modalShell('modal-sandi-sementara', 'Kata Sandi Sementara',
      '<div class="notice" style="text-align:left">' + UI.icon('info', 20) +
      '<div>Tampilkan dan bagikan kata sandi berikut kepada pemilik akun <b>SATU KALI INI SAJA</b> - ' +
      'tidak disimpan di server dan tidak dapat dilihat lagi. Setiap pemilik <b>wajib mengganti kata sandinya ' +
      'saat login pertama</b>.</div></div>' +
      '<div class="table-wrap mt-2"><table class="table"><thead><tr>' +
      '<th>Nama</th><th>Nama Pengguna</th><th>Peran</th><th>Kata Sandi Sementara</th>' +
      '</tr></thead><tbody>' + isi + '</tbody></table></div>' +
      '<div class="flex gap-1 mt-2" style="flex-wrap:wrap">' +
      '<button type="button" class="btn btn-secondary" id="eks-sandi-salin">Salin Daftar</button>' +
      '<button type="button" class="btn btn-secondary" id="eks-sandi-csv">Unduh CSV</button>' +
      '<button type="button" class="btn" data-modal-close="modal-sandi-sementara">Tutup</button>' +
      '</div>');
    UI.openModal('modal-sandi-sementara');
    var salin = host.querySelector('#eks-sandi-salin');
    if (salin) salin.addEventListener('click', function () {
      function selesai() { Utils.toast('Daftar disalin ke papan klip.', 'success'); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(teks).then(selesai, function () { Utils.toast('Gagal menyalin.', 'danger'); });
      } else {
        var ta = document.createElement('textarea');
        ta.value = teks;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); selesai(); } catch (e) { Utils.toast('Gagal menyalin.', 'danger'); }
        document.body.removeChild(ta);
      }
    });
    var unduh = host.querySelector('#eks-sandi-csv');
    if (unduh) unduh.addEventListener('click', function () {
      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'kata-sandi-sementara-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  }

  // "Buat atau Perbaiki Akun Login" untuk satu record ekskul. Bila akun
  // Auth-nya belum ada -> dibuat dengan kata sandi sementara acak (ditampilkan
  // satu kali); bila sudah ada -> diaktifkan TANPA mengganti kata sandinya.
  function perbaikiAkunEks(collection, id, onDone) {
    var rec = EkskulStore.find(collection, id);
    if (!rec) return;
    if (rec.status === 'nonaktif' || rec.status === 'ditolak') {
      Utils.toast('Akun ini dinonaktifkan. Aktifkan dulu sebelum membuat akun login.', 'danger');
      return;
    }
    if (!rec.username) {
      Utils.toast('Nama pengguna belum diisi. Edit data pengguna lebih dulu.', 'danger');
      return;
    }
    var sandi = AkunAuth.sandiSementara();
    EkskulAuth.aktifkanAkun(collection, id, sandi, null, { sandiSementara: true }).then(function (r) {
      EkskulData.catatAktivitas('Buat / perbaiki akun login', rec.nama || id, collection);
      if (onDone) onDone();
      if (r && r.dibuat) {
        tampilkanSementara([{
          nama: rec.nama || rec.username,
          username: rec.username,
          role: rec.role || collection,
          sandi: sandi
        }]);
      } else {
        Utils.toast('Akun login ' + (rec.nama || rec.username) + ' sudah aktif (kata sandi tidak diubah).', 'success');
      }
    }).catch(function (e) {
      Utils.toast((e && e.message) || 'Gagal membuat akun login.', 'danger');
    });
  }

  // Persetujuan pendaftaran (menunggu -> aktif): pastikan akun Auth-nya ADA
  // dan AKTIF. Bila belum ada, dibuat dengan kata sandi sementara yang
  // ditampilkan satu kali untuk dibagikan ke pemiliknya.
  function setujuiDenganAkun(collection, id, onDone) {
    var rec = EkskulStore.find(collection, id);
    if (!rec) return;
    if (!rec.username) {
      // Belum punya nama pengguna - persetujuan biasa, akun dibuat lewat
      // tombol "Buat / Perbaiki Akun" setelah nama penggunanya diisi.
      EkskulStore.update(collection, id, { status: 'aktif' });
      EkskulData.catatAktivitas('Setujui pendaftaran', rec.nama || id, collection);
      Utils.toast('Pendaftaran disetujui. Isi nama pengguna lalu buat akun loginnya.', 'success');
      if (onDone) onDone();
      return;
    }
    var sandi = AkunAuth.sandiSementara();
    EkskulAuth.aktifkanAkun(collection, id, sandi, null, { sandiSementara: true })
      .then(function (r) {
        EkskulStore.update(collection, id, { status: 'aktif' });
        EkskulData.catatAktivitas('Setujui pendaftaran', rec.nama || id, collection);
        if (onDone) onDone();
        if (r && r.dibuat) {
          Utils.toast('Pendaftaran disetujui. Bagikan kata sandi sementara berikut.', 'success');
          tampilkanSementara([{
            nama: rec.nama || rec.username,
            username: rec.username || '-',
            role: collection,
            sandi: sandi
          }]);
        } else {
          Utils.toast('Pendaftaran disetujui. Akun login sudah aktif.', 'success');
        }
      }).catch(function (e) {
        Utils.toast('Gagal menyiapkan akun login: ' + ((e && e.message) || 'galat') +
          '. Pendaftaran belum disetujui.', 'danger');
      });
  }

  function studentsByIds(ids) {
    var out = [];
    (ids || []).forEach(function (id) {
      var s = EkskulStore.find('students', id);
      if (s) out.push(s);
    });
    return out;
  }

  function sekolahOptions(selected, hanyaAktif) {
    var list = EkskulStore.all('schools').filter(function (s) {
      return !hanyaAktif || s.status === 'aktif';
    }).sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });
    var html = '<option value="">-- Semua sekolah --</option>';
    list.forEach(function (s) {
      var status = s.status === 'aktif' ? '' : ' (' + s.status + ')';
      html += '<option value="' + Utils.esc(s.id) + '"' + (s.id === selected ? ' selected' : '') + '>' +
        Utils.esc(s.nama + status) + '</option>';
    });
    return html;
  }

  function siswaOptions(list, selected, placeholder) {
    var html = '<option value="">' + Utils.esc(placeholder || '-- Semua siswa --') + '</option>';
    list.slice().sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    }).forEach(function (s) {
      html += '<option value="' + Utils.esc(s.id) + '"' + (s.id === selected ? ' selected' : '') + '>' +
        Utils.esc(s.nama + ' (' + (s.id_siswa || '') + ')') + '</option>';
    });
    return html;
  }

  function periodeHtml(prefix, dari, sampai) {
    return '<div class="field"><label class="label" for="' + prefix + '-dari">Dari Tanggal</label>' +
      '<input class="input" type="date" id="' + prefix + '-dari" data-filter="dari" value="' + Utils.esc(dari || '') + '"></div>' +
      '<div class="field"><label class="label" for="' + prefix + '-sampai">Sampai Tanggal</label>' +
      '<input class="input" type="date" id="' + prefix + '-sampai" data-filter="sampai" value="' + Utils.esc(sampai || '') + '"></div>';
  }

  // Kartu identitas singkat untuk tampilan siswa/siswi (tanpa filter sekolah).
  function identitasSiswaHtml() {
    var s = session();
    var me = EkskulStore.find('students', s.siswa_id) || {};
    return '<div class="card">' +
      '<div class="card-title">' + UI.icon('users', 22) + 'Data Saya</div>' +
      '<div class="list-rows">' +
      '<div class="list-row"><div class="grow"><b>' + Utils.esc(me.nama || s.nama || '-') + '</b>' +
      '<span>' + Utils.esc((me.id_siswa || '') + ' · Kelas ' + (me.kelas || '-') + ' · ' + (s.sekolah_nama || '')) + '</span></div></div>' +
      '</div>' +
      '<div class="filter-ekskul cols-2 mt-2">' + periodeHtml('pv', state.filterPenilaian.dari, state.filterPenilaian.sampai) + '</div>' +
      '</div>';
  }

  function bindFilter(root, onChange) {
    if (!root) return;
    root.addEventListener('change', function (e) {
      if (!e.target.hasAttribute || !e.target.hasAttribute('data-filter')) return;
      onChange(e.target.getAttribute('data-filter'), e.target.value);
    });
  }

  // Pasang filter pada SEMUA baris filter dalam halaman (bisa lebih dari satu).
  function bindFilterSemua(root, onChange) {
    if (!root) return;
    root.querySelectorAll('.filter-ekskul').forEach(function (box) {
      bindFilter(box, onChange);
    });
  }

  /* =====================  INPUT PENILAIAN (KARTU SISWA)  =============== */
  // Satu komponen untuk role Superadmin dan Pelatih Ekskul. Alur:
  // Tanggal Latihan -> Sekolah -> daftar kartu siswa. Saat siswa dicentang,
  // kartunya mengembang (accordion) dan form nilai tampil DI DALAM kartu itu
  // — bukan panel terpisah di bawah daftar. Entri tersimpan terpisah per
  // siswa (satu penilaian per siswa per tanggal).

  function pagePenilaian(root) {
    if (isPelatih()) {
      return renderInputPenilaian(root, 'pelatih');
    }
    if (!isSuperadmin()) {
      return pagePenilaianView(root);
    }
    return renderInputPenilaian(root, 'superadmin');
  }

  function modalTambahParameter(kategori, onDone) {
    var label = EkskulConfig.KATEGORI_PARAM[kategori] || kategori;
    var daftar = EkskulStore.where('parameters', function (p) {
      return p.kategori === kategori;
    });
    var body = '<p class="hint-kecil">Parameter disimpan dengan ID tetap — mengubah nama tidak menghapus nilai lama. Menonaktifkan membuat parameter hilang dari form baru, tetapi nilai lama tetap tampil di laporan.</p>' +
      '<div class="field"><label class="label" for="prm-nama">Nama Parameter Baru <span class="req">*</span></label>' +
      '<input class="input" type="text" id="prm-nama" placeholder="contoh: Serve" maxlength="40">' +
      '<div class="field-error" id="prm-error"></div></div>' +
      '<button type="button" class="btn btn-block" id="prm-tambah">Tambahkan Parameter</button>' +
      '<h3 class="mt-3 mb-1">Daftar Parameter ' + Utils.esc(label) + '</h3>' +
      daftar.map(function (p) {
        return '<div class="baris-parameter">' +
          '<div class="grow"><b>' + Utils.esc(p.nama) + '</b><span>ID: ' + Utils.esc(p.id) + '</span></div>' +
          (p.aktif ? UI.badge('Aktif', 'ok') : UI.badge('Nonaktif', 'muted')) +
          (isSuperadmin() ?
            '<button type="button" class="btn btn-sm btn-secondary" data-edit-param="' + Utils.esc(p.id) + '">Ubah Nama</button>' +
            '<button type="button" class="btn btn-sm ' + (p.aktif ? 'btn-danger' : 'btn-secondary') + '" data-toggle-param="' + Utils.esc(p.id) + '">' +
            (p.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-hapus-param="' + Utils.esc(p.id) + '">Hapus</button>'
            : '<span class="small muted">Hanya Superadmin yang dapat mengubah</span>') +
          '</div>';
      }).join('');

    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-parameter', 'Parameter ' + label, body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-parameter">Tutup</button>');
    UI.openModal('modal-parameter');

    host.querySelector('#prm-tambah').addEventListener('click', UI.preventDouble(function () {
      var nama = host.querySelector('#prm-nama').value.trim();
      var err = host.querySelector('#prm-error');
      err.textContent = '';
      if (!nama) {
        err.textContent = 'Nama parameter wajib diisi.';
        return;
      }
      var bentrok = EkskulStore.findOne('parameters', function (p) {
        return p.kategori === kategori && p.nama.toLowerCase() === nama.toLowerCase();
      });
      if (bentrok) {
        err.textContent = 'Nama parameter sudah ada.';
        return;
      }
      EkskulStore.insert('parameters', {
        nama: nama,
        kategori: kategori,
        aktif: true
      });
      Utils.toast('Parameter "' + nama + '" ditambahkan.', 'success');
      UI.closeModal('modal-parameter');
      if (onDone) onDone();
    }));

    host.querySelectorAll('[data-toggle-param]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = EkskulStore.find('parameters', btn.getAttribute('data-toggle-param'));
        if (!p) return;
        EkskulStore.update('parameters', p.id, { aktif: !p.aktif });
        Utils.toast('Parameter ' + p.nama + (p.aktif ? ' dinonaktifkan.' : ' diaktifkan.'), 'success');
        UI.closeModal('modal-parameter');
        if (onDone) onDone();
      });
    });

    host.querySelectorAll('[data-edit-param]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = EkskulStore.find('parameters', btn.getAttribute('data-edit-param'));
        if (!p) return;
        var namaBaru = window.prompt('Ubah nama parameter "' + p.nama + '":', p.nama);
        if (namaBaru === null) return;
        namaBaru = namaBaru.trim();
        if (!namaBaru) {
          Utils.toast('Nama parameter tidak boleh kosong.', 'danger');
          return;
        }
        EkskulStore.update('parameters', p.id, { nama: namaBaru });
        Utils.toast('Nama parameter diperbarui.', 'success');
        UI.closeModal('modal-parameter');
        if (onDone) onDone();
      });
    });

    host.querySelectorAll('[data-hapus-param]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = EkskulStore.find('parameters', btn.getAttribute('data-hapus-param'));
        if (!p) return;
        UI.confirmDialog('Hapus parameter "' + p.nama + '"? Nilai lama tetap tersimpan di riwayat (tampil sebagai "Parameter lama").', 'Konfirmasi Hapus Parameter').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('parameters', p.id);
          Utils.toast('Parameter "' + p.nama + '" dihapus.', 'success');
          UI.closeModal('modal-parameter');
          if (onDone) onDone();
        });
      });
    });
  }

  /* =====================  MESIN INPUT PENILAIAN  ======================== */
  // Form nilai per siswa tampil di dalam kartunya (accordion). Entri
  // tersimpan terpisah per siswa per tanggal dengan struktur data yang sama
  // seperti sebelumnya (values, kedisiplinan, catatan, ...).

  // Nilai awal satu siswa: dari draft yang sudah ada, atau dari penilaian
  // tersimpan pada tanggal tersebut (parameter lama yang belum dinilai
  // otomatis ditandai "tidak dinilai" agar kartu bisa langsung diperbarui).
  function nilaiAwalSiswa(st, siswaId, tanggal) {
    if (st.nilai[siswaId]) return st.nilai[siswaId];
    var existing = EkskulStore.findOne('assessments', function (a) {
      return a.siswa_id === siswaId && a.tanggal === tanggal;
    });
    var data = {
      values: {}, tidak: {}, kedisiplinan: 0, tidakKedis: false,
      catatan_teknik: '', catatan_fisik: '', catatan_kedisiplinan: '', catatan: ''
    };
    if (existing) {
      data.values = Object.assign({}, existing.values || {});
      if (existing.kedisiplinan !== undefined && existing.kedisiplinan !== null && existing.kedisiplinan !== '') {
        data.kedisiplinan = Number(existing.kedisiplinan) || 0;
      } else {
        data.tidakKedis = true;
      }
      data.catatan_teknik = existing.catatan_teknik || '';
      data.catatan_fisik = existing.catatan_fisik || '';
      data.catatan_kedisiplinan = existing.catatan_kedisiplinan || '';
      data.catatan = existing.catatan || '';
      EkskulData.parameters(null, true).forEach(function (p) {
        if (data.values[p.id] === undefined) data.tidak[p.id] = true;
      });
    }
    st.nilai[siswaId] = data;
    return data;
  }

  function adaIsian(data) {
    if (!data) return false;
    var punyaNilai = Object.keys(data.values || {}).some(function (k) {
      return Number(data.values[k]) >= 1;
    });
    return punyaNilai || !!(data.catatan || '').trim();
  }

  // Kelengkapan draft nilai satu siswa.
  // total = parameter aktif + kedisiplinan. "Terisi" = item yang sudah
  // bernilai. "Lengkap" = setiap item bernilai ATAU ditandai "tidak dinilai"
  // (tidak ikut dihitung). Persentase sementara dihitung saat lengkap.
  function hitungKelengkapan(data, paramsAktif) {
    var total = paramsAktif.length + 1;
    var terisi = 0;
    var kurang = [];
    var kat = { teknik: [], fisik: [], kedisiplinan: [] };
    paramsAktif.forEach(function (p) {
      var v = Number(data.values ? data.values[p.id] : NaN);
      if (v >= 1 && v <= 10) {
        terisi++;
        (kat[p.kategori] || kat.teknik).push(EkskulHitung.pctNilai(v));
        return;
      }
      if (data.tidak && data.tidak[p.id]) return; // ditandai tidak dinilai
      kurang.push({ kategori: p.kategori, nama: p.nama });
    });
    var kedis = Number(data.kedisiplinan);
    if (data.tidakKedis) {
      // dilewati
    } else if (kedis >= 1 && kedis <= 10) {
      terisi++;
      kat.kedisiplinan.push(EkskulHitung.pctNilai(kedis));
    } else {
      kurang.push({ kategori: 'kedisiplinan', nama: 'Kedisiplinan' });
    }
    var perKat = ['teknik', 'fisik', 'kedisiplinan'].map(function (k) {
      return EkskulHitung.rata(kat[k]);
    }).filter(function (v) {
      return v !== null;
    });
    return {
      total: total,
      terisi: terisi,
      lengkap: kurang.length === 0,
      kurang: kurang,
      persen: (kurang.length || !perKat.length) ? null : EkskulHitung.bulat(EkskulHitung.rata(perKat), 1)
    };
  }

  // Teks lencana kelengkapan di kepala kartu: "9 dari 11 terisi" +
  // "Belum lengkap"/"Lengkap" + persentase sementara bila lengkap.
  function tandaKelengkapan(k) {
    var teks = k.terisi + ' dari ' + k.total + ' terisi';
    if (!k.lengkap) {
      return UI.badge('Belum lengkap', 'warn') + '<span class="kartu-hitung">' + Utils.esc(teks) + '</span>';
    }
    return UI.badge('Lengkap', 'ok') + '<span class="kartu-hitung">' + Utils.esc(teks) +
      (k.persen === null ? '' : ' · ' + k.persen + '%') + '</span>';
  }

  // Form nilai (di dalam kartu): tiga bagian skala 1-10 + catatan.
  function formKartuHtml(sx, data, paramsTeknik, paramsFisik) {
    function barisParam(p) {
      return EkskulUI.skala10('n_' + sx.id + '_' + p.id, p.nama, {
        value: data.tidak[p.id] ? 0 : data.values[p.id],
        tidakDinilai: !!data.tidak[p.id]
      });
    }
    return '<div class="kartu-grid">' +
      '<div class="bagian-nilai"><div class="bagian-judul">Teknik</div>' +
      paramsTeknik.map(barisParam).join('') + '</div>' +
      '<div class="bagian-nilai"><div class="bagian-judul">Fisik</div>' +
      paramsFisik.map(barisParam).join('') + '</div>' +
      '<div class="bagian-nilai"><div class="bagian-judul">Kedisiplinan</div>' +
      EkskulUI.skala10('n_' + sx.id + '_' + EkskulConfig.KEDISIPLINAN_ID, 'Kedisiplinan', {
        value: data.tidakKedis ? 0 : data.kedisiplinan,
        tidakDinilai: !!data.tidakKedis
      }) + '</div>' +
      '</div>' +
      '<div class="field mt-2"><label class="label">Catatan (opsional)</label>' +
      '<textarea class="input" rows="2" data-catatan="catatan" data-siswa="' + Utils.esc(sx.id) + '"' +
      ' placeholder="Catatan latihan siswa ini.">' + Utils.esc(data.catatan || '') + '</textarea></div>';
  }

  // Kartu siswa: kepala (centang, nama, kelas, ID, lencana) + isi (form).
  function kartuSiswaHtml(st, sx, o) {
    var dipilih = st.siswaIds.indexOf(sx.id) !== -1;
    var buka = dipilih && !!st.buka[sx.id];
    var data = dipilih ? nilaiAwalSiswa(st, sx.id, st.tanggal) : null;
    var existing = EkskulStore.findOne('assessments', function (a) {
      return a.siswa_id === sx.id && a.tanggal === st.tanggal;
    });
    var tanda = existing ? UI.badge('Sudah ada, akan diperbarui', 'info') : '';
    if (dipilih && data) {
      tanda += tandaKelengkapan(hitungKelengkapan(data, o.paramsAktif));
    }
    return '<div class="kartu-siswa' + (dipilih ? ' terpilih' : '') + (buka ? ' buka' : '') + '"' +
      ' data-kartu="' + Utils.esc(sx.id) + '"' + (o.cocok ? '' : ' hidden') + '>' +
      '<div class="kartu-kepala" data-kartu-kepala>' +
      '<label class="kartu-centang"><input type="checkbox" data-pilih-siswa value="' + Utils.esc(sx.id) + '"' +
      (dipilih ? ' checked' : '') + '></label>' +
      '<div class="kartu-identitas"><b>' + Utils.esc(sx.nama) + '</b>' +
      '<span>' + Utils.esc((sx.id_siswa || '') + ' · Kelas ' + (sx.kelas || '-')) + '</span></div>' +
      '<div class="kartu-tanda">' + tanda + '</div>' +
      '<span class="kartu-panah" aria-hidden="true">' + UI.icon('arrowLeft', 18) + '</span>' +
      '</div>' +
      '<div class="kartu-isi"><div class="kartu-isi-dalam">' +
      (dipilih && data ? formKartuHtml(sx, data, o.paramsTeknik, o.paramsFisik) : '') +
      '</div></div>' +
      '</div>';
  }

  // Baca isi semua kartu di DOM kembali ke state (dipanggil sebelum render
  // ulang / simpan supaya draf pengguna tidak hilang).
  function kumpulkanKartu(root, st) {
    root.querySelectorAll('[data-kartu]').forEach(function (kartu) {
      var sid = kartu.getAttribute('data-kartu');
      var isi = kartu.querySelector('.kartu-isi-dalam');
      if (!isi || !isi.querySelector('[data-skala10-row]')) return;
      var data = st.nilai[sid] || nilaiAwalSiswa(st, sid, st.tanggal);
      var values = {};
      var tidak = {};
      isi.querySelectorAll('[data-skala10-row]').forEach(function (row) {
        var name = row.getAttribute('data-skala10-row');
        var input = row.querySelector('[data-skala10-value]');
        var lewat = row.querySelector('[data-skala10-lewat]');
        var v = input ? Number(input.value) : 0;
        var idParam = name.indexOf('n_' + sid + '_') === 0 ? name.slice(('n_' + sid + '_').length) : '';
        if (!idParam) return;
        if (lewat && lewat.checked) {
          tidak[idParam] = true;
          return;
        }
        if (v >= 1 && v <= 10) values[idParam] = v;
      });
      data.values = values;
      data.tidak = tidak;
      data.kedisiplinan = values[EkskulConfig.KEDISIPLINAN_ID] || 0;
      data.tidakKedis = !!tidak[EkskulConfig.KEDISIPLINAN_ID];
      delete data.values[EkskulConfig.KEDISIPLINAN_ID];
      delete data.tidak[EkskulConfig.KEDISIPLINAN_ID];
      var cat = isi.querySelector('[data-catatan="catatan"]');
      data.catatan = cat ? cat.value : (data.catatan || '');
      st.nilai[sid] = data;
    });
  }

  // Perbarui lencana satu kartu + ringkasan + tombol simpan tanpa render ulang.
  function perbaruiKartu(root, st, sid, paramsAktif) {
    var kartu = root.querySelector('[data-kartu="' + sid + '"]');
    if (!kartu) return;
    var existing = EkskulStore.findOne('assessments', function (a) {
      return a.siswa_id === sid && a.tanggal === st.tanggal;
    });
    var tanda = existing ? UI.badge('Sudah ada, akan diperbarui', 'info') : '';
    tanda += tandaKelengkapan(hitungKelengkapan(st.nilai[sid] || {}, paramsAktif));
    var box = kartu.querySelector('.kartu-tanda');
    if (box) box.innerHTML = tanda;
    perbaruiRingkasan(root, st, paramsAktif);
  }

  function perbaruiRingkasan(root, st, paramsAktif) {
    var lengkap = 0;
    st.siswaIds.forEach(function (sid) {
      var k = hitungKelengkapan(st.nilai[sid] || {}, paramsAktif);
      if (k.lengkap) lengkap++;
    });
    var ringkas = root.querySelector('#pp-ringkasan');
    if (ringkas) {
      ringkas.innerHTML = st.siswaIds.length
        ? '<b>' + lengkap + ' dari ' + st.siswaIds.length + ' siswa sudah lengkap</b>'
        : '<span class="muted">Centang siswa untuk mulai mengisi nilai.</span>';
    }
    var simpan = root.querySelector('#pp-simpan');
    if (simpan) {
      var lbl = simpan.querySelector('[data-label-simpan]');
      if (lbl) lbl.textContent = 'Simpan Penilaian (' + st.siswaIds.length + ' siswa)';
    }
    var counter = root.querySelector('#pp-count');
    if (counter) counter.textContent = st.siswaIds.length + ' terpilih';
    var aktif = typeof EkskulApp !== 'undefined' && EkskulApp;
    if (aktif && aktif.setDirty) {
      var kotor = st.siswaIds.length > 0;
      if (!kotor) {
        kotor = st.siswaIds.some(function (sid) { return adaIsian(st.nilai[sid]); });
      }
      aktif.setDirty(kotor);
    }
  }

  function renderInputPenilaian(root, mode) {
    var st = state.penilaian;
    if (!st.tanggal) st.tanggal = Utils.todayISO();

    var sekolahList = scopedSchools().filter(function (x) {
      return x.status === 'aktif';
    }).sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });
    if (!st.sekolah_id || !sekolahList.some(function (x) {
      return x.id === st.sekolah_id;
    })) {
      st.sekolah_id = sekolahList.length ? sekolahList[0].id : '';
    }

    var siswaList = st.sekolah_id
      ? EkskulStore.where('students', function (x) {
        return x.sekolah_id === st.sekolah_id && x.status !== 'nonaktif';
      }).sort(function (a, b) {
        return String(a.nama).localeCompare(String(b.nama));
      })
      : [];

    var paramsTeknik = EkskulData.parameters('teknik', true);
    var paramsFisik = EkskulData.parameters('fisik', true);
    var paramsAktif = EkskulData.parameters(null, true);
    paramsKini.aktif = paramsAktif;
    paramsKini.teknik = paramsTeknik;
    paramsKini.fisik = paramsFisik;
    paramsKini.mode = mode;

    var judul = mode === 'pelatih' ? 'Input Penilaian' : 'Input Penilaian Latihan';
    var sub = 'Pilih siswa, lalu isi nilai langsung di dalam kartu siswa tersebut (skala 1 sampai 10).';

    // ---- Data Latihan -------------------------------------------------
    var opsiSekolah;
    if (!sekolahList.length) {
      opsiSekolah = '<option value="" selected>Belum ada sekolah. Tambahkan di menu Pengguna</option>';
    } else {
      opsiSekolah = sekolahList.map(function (x) {
        return '<option value="' + Utils.esc(x.id) + '"' + (x.id === st.sekolah_id ? ' selected' : '') + '>' +
          Utils.esc(x.nama) + '</option>';
      }).join('');
    }
    var html = UI.pageHeader(judul, sub) +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('clipboard', 22) + 'Data Latihan</div>' +
      '<div class="filter-ekskul cols-2">' +
      '<div class="field"><label class="label" for="pp-tanggal">Tanggal Latihan <span class="req">*</span></label>' +
      '<input class="input" type="date" id="pp-tanggal" value="' + Utils.esc(st.tanggal) + '"></div>' +
      '<div class="field"><label class="label" for="pp-sekolah">Sekolah <span class="req">*</span></label>' +
      '<select class="input" id="pp-sekolah"' + (sekolahList.length ? '' : ' disabled') + '>' +
      opsiSekolah + '</select></div>' +
      '</div></div>';

    if (!sekolahList.length) {
      html += '<div class="card mt-2">' + UI.emptyState('Belum ada sekolah. Tambahkan di menu Pengguna.', 'alert') +
        '<div class="align-center mt-1"><a class="btn btn-secondary btn-sm" href="#/pengguna">Buka menu Pengguna</a></div></div>';
    } else if (!siswaList.length) {
      html += '<div class="card mt-2">' + UI.emptyState('Belum ada siswa di sekolah ini.', 'users') +
        '<div class="align-center mt-1"><a class="btn btn-secondary btn-sm" href="#/pengguna">Buka menu Pengguna</a></div></div>';
    } else {
      // ---- Alat: cari, pilih semua, hitungan, tombol bantu ----
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('users', 22) + 'Siswa/Siswi <span class="req">*</span></div>' +
        '<div class="pp-alat">' +
        '<input class="input" type="search" id="pp-cari" placeholder="Cari nama, kelas, atau ID..."' +
        ' value="' + Utils.esc(st.cari || '') + '" autocomplete="off">' +
        '<div class="flex gap-1 flex-wrap items-center">' +
        '<button type="button" class="btn btn-secondary btn-sm" id="pp-pilih-semua">Pilih semua</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="pp-hapus-pilihan">Hapus pilihan</button>' +
        '<span class="small muted" id="pp-count">' + st.siswaIds.length + ' terpilih</span>' +
        '</div>' +
        '<div class="flex gap-1 flex-wrap items-center">' +
        '<button type="button" class="btn btn-ghost btn-sm" id="pp-buka-semua">Buka semua</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="pp-tutup-semua">Tutup semua</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="pp-salin">' +
        'Isi nilai yang sama untuk semua siswa terpilih</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-tambah-param="teknik">' +
        UI.icon('plus', 16) + 'Tambah Parameter Teknik</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-tambah-param="fisik">' +
        UI.icon('plus', 16) + 'Tambah Parameter Fisik</button>' +
        '</div>' +
        '<div class="pp-ringkasan" id="pp-ringkasan"></div>' +
        '</div>';

      // ---- Daftar kartu siswa ----
      var cari = (st.cari || '').trim().toLowerCase();
      html += '<div class="pp-daftar" id="pp-daftar">' + siswaList.map(function (sx) {
        var teks = ((sx.nama || '') + ' ' + (sx.kelas || '') + ' ' + (sx.id_siswa || '')).toLowerCase();
        return kartuSiswaHtml(st, sx, {
          cocok: !cari || teks.indexOf(cari) !== -1,
          paramsAktif: paramsAktif,
          paramsTeknik: paramsTeknik,
          paramsFisik: paramsFisik
        });
      }).join('') + '</div>';

      html += '<div class="pp-aksi-sticky">' +
        '<button type="button" class="btn btn-block" id="pp-simpan">' + UI.icon('save', 18) +
        '<span data-label-simpan>Simpan Penilaian (' + st.siswaIds.length + ' siswa)</span></button>' +
        '<button type="button" class="btn btn-ghost btn-block mt-1" id="pp-batal">Batal</button>' +
        '</div></div>';
    }

    // ---- Riwayat Penilaian (Superadmin) ----
    if (mode !== 'pelatih') {
      var riwayat = EkskulStore.all('assessments').sort(function (a, b) {
        return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
      });
      var rows = riwayat.map(function (a) {
        var sx = EkskulStore.find('students', a.siswa_id);
        var values = a.values || {};
        var persens = [];
        Object.keys(values).forEach(function (pid) {
          var v = Number(values[pid]);
          if (isFinite(v)) persens.push(EkskulHitung.pctNilai(v));
        });
        if (a.kedisiplinan !== undefined && a.kedisiplinan !== null && a.kedisiplinan !== '') {
          var kv = Number(a.kedisiplinan);
          if (isFinite(kv)) persens.push(EkskulHitung.pctNilai(kv));
        }
        var rataPct = EkskulHitung.bulat(EkskulHitung.rata(persens), 1);
        return '<td>' + Utils.esc(Utils.fmtDate(a.tanggal)) + '</td>' +
          '<td>' + Utils.esc(sx ? sx.nama : '-') + '<div class="small muted">' + Utils.esc(sx ? (sx.id_siswa || '') : '') + '</div>' +
          (a.diinput_peran === 'pelatih' ? '<div class="small tanda-pelatih">Diinput oleh Pelatih ' + Utils.esc(a.diinput_nama || '-') + '</div>' : '') + '</td>' +
          '<td>' + Utils.esc(sx ? EkskulData.namaSekolah(sx.sekolah_id) : '-') + '</td>' +
          '<td class="align-center">' + (rataPct === null ? '—' : EkskulUI.pctBadge(rataPct)) + '</td>' +
          '<td class="align-right">' +
          '<button type="button" class="btn btn-sm btn-secondary" data-edit-penilaian="' + Utils.esc(a.id) + '">Edit</button> ' +
          '<button type="button" class="btn btn-sm btn-danger" data-hapus-penilaian="' + Utils.esc(a.id) + '">Hapus</button>' +
          '</td>';
      });
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('calendar', 22) + 'Riwayat Penilaian</div>' +
        UI.table([
          { label: 'Tanggal' }, { label: 'Siswa' }, { label: 'Sekolah' },
          { label: 'Rata-rata', align: 'center' }, { label: 'Aksi', align: 'right' }
        ], rows, { empty: 'Belum ada penilaian.' }) +
        '</div>';
    }

    root.innerHTML = html;
    EkskulUI.bindSkala10(root);
    bindInputPenilaian(root, st, mode, paramsAktif, paramsTeknik, paramsFisik);
  }

  function bindInputPenilaian(root, st) {
    // Listener delegasi dipasang SEKALI per root (root #page-slot bertahan
    // selama render ulang internal), supaya tidak tumpang tindih.
    if (root.getAttribute('data-pp-bound')) {
      bindInputLangsung(root, st);
      return;
    }
    root.setAttribute('data-pp-bound', '1');

    function segarkan(sid) {
      kumpulkanKartu(root, st);
      perbaruiKartu(root, st, sid, paramsKini.aktif);
    }

    // Centang siswa -> kartu terbuka + form muncul di dalamnya.
    root.addEventListener('change', function (e) {
      var box = e.target.closest ? e.target.closest('[data-pilih-siswa]') : null;
      if (box) {
        var sid = box.value;
        var kartu = root.querySelector('[data-kartu="' + sid + '"]');
        if (box.checked) {
          if (st.siswaIds.indexOf(sid) === -1) st.siswaIds.push(sid);
          nilaiAwalSiswa(st, sid, st.tanggal);
          st.buka[sid] = true;
          st.aktif = sid;
          if (kartu) {
            var dalam = kartu.querySelector('.kartu-isi-dalam');
            var sx = EkskulStore.find('students', sid);
            if (dalam && sx) {
              dalam.innerHTML = formKartuHtml(sx, st.nilai[sid], paramsKini.teknik, paramsKini.fisik);
            }
            kartu.classList.add('terpilih');
            // paksa reflow agar transisi accordion berjalan mulus
            void kartu.offsetWidth;
            kartu.classList.add('buka');
          }
          perbaruiKartu(root, st, sid, paramsKini.aktif);
        } else {
          var data = st.nilai[sid];
          var lanjut = function () {
            st.siswaIds = st.siswaIds.filter(function (x) { return x !== sid; });
            delete st.nilai[sid];
            delete st.buka[sid];
            if (kartu) {
              kartu.classList.remove('buka', 'terpilih');
              var dalam2 = kartu.querySelector('.kartu-isi-dalam');
              if (dalam2) dalam2.innerHTML = '';
            }
            perbaruiRingkasan(root, st, paramsKini.aktif);
          };
          if (adaIsian(data)) {
            box.checked = true;
            UI.confirmDialog('Hapus nilai yang sudah diisi?', 'Konfirmasi').then(function (ok) {
              if (!ok) return;
              box.checked = false;
              lanjut();
            });
          } else {
            lanjut();
          }
        }
        return;
      }
      // Tandai "tidak dinilai" / ganti isi form -> perbarui lencana.
      if (e.target.closest && e.target.closest('.kartu-isi-dalam')) {
        var kartu2 = e.target.closest('[data-kartu]');
        if (kartu2) segarkan(kartu2.getAttribute('data-kartu'));
      }
    });

    // Klik angka skala / kepala kartu.
    root.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.skala10-btn')) {
        var kartu3 = e.target.closest('[data-kartu]');
        if (kartu3) segarkan(kartu3.getAttribute('data-kartu'));
        return;
      }
      var kepala = e.target.closest ? e.target.closest('[data-kartu-kepala]') : null;
      if (kepala && !(e.target.closest('label') || e.target.closest('input'))) {
        var kartu4 = kepala.closest('[data-kartu]');
        var sid4 = kartu4 && kartu4.getAttribute('data-kartu');
        if (sid4 && st.siswaIds.indexOf(sid4) !== -1) {
          st.buka[sid4] = !st.buka[sid4];
          kartu4.classList.toggle('buka', !!st.buka[sid4]);
          st.aktif = st.buka[sid4] ? sid4 : st.aktif;
        }
      }
    });

    root.addEventListener('input', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-catatan')) {
        var kartu5 = e.target.closest('[data-kartu]');
        if (kartu5) segarkan(kartu5.getAttribute('data-kartu'));
        return;
      }
      if (e.target.id === 'pp-cari') {
        st.cari = e.target.value;
        var q = (e.target.value || '').trim().toLowerCase();
        root.querySelectorAll('[data-kartu]').forEach(function (kartu) {
          var sx = EkskulStore.find('students', kartu.getAttribute('data-kartu'));
          var teks = sx ? ((sx.nama || '') + ' ' + (sx.kelas || '') + ' ' + (sx.id_siswa || '')).toLowerCase() : '';
          kartu.hidden = !!(q && teks.indexOf(q) === -1);
        });
      }
    });

    bindInputLangsung(root, st);
  }
  function bindInputLangsung(root, st) {
    // Alat-alat di atas daftar.
    var pilihSemua = root.querySelector('#pp-pilih-semua');
    if (pilihSemua) {
      pilihSemua.addEventListener('click', function () {
        root.querySelectorAll('[data-pilih-siswa]').forEach(function (box) {
          if (box.disabled || box.checked) return;
          var kartu = box.closest('[data-kartu]');
          if (kartu && kartu.hidden) return; // ikuti hasil pencarian
          box.checked = true;
          box.dispatchEvent(new Event('change', { bubbles: true }));
        });
      });
    }
    var hapusPilihan = root.querySelector('#pp-hapus-pilihan');
    if (hapusPilihan) {
      hapusPilihan.addEventListener('click', function () {
        var buang = function () {
          st.siswaIds.forEach(function (sid) {
            delete st.nilai[sid];
            delete st.buka[sid];
            var kartu = root.querySelector('[data-kartu="' + sid + '"]');
            if (kartu) {
              kartu.classList.remove('buka', 'terpilih');
              var dalam = kartu.querySelector('.kartu-isi-dalam');
              if (dalam) dalam.innerHTML = '';
              var box = kartu.querySelector('[data-pilih-siswa]');
              if (box) box.checked = false;
            }
          });
          st.siswaIds = [];
          st.aktif = '';
          perbaruiRingkasan(root, st, paramsKini.aktif);
        };
        var ada = st.siswaIds.some(function (sid) { return adaIsian(st.nilai[sid]); });
        if (ada) {
          UI.confirmDialog('Hapus nilai yang sudah diisi?', 'Konfirmasi').then(function (ok) {
            if (ok) buang();
          });
        } else {
          buang();
        }
      });
    }
    var bukaSemua = root.querySelector('#pp-buka-semua');
    if (bukaSemua) {
      bukaSemua.addEventListener('click', function () {
        st.siswaIds.forEach(function (sid) {
          st.buka[sid] = true;
          var kartu = root.querySelector('[data-kartu="' + sid + '"]');
          if (kartu) kartu.classList.add('buka');
        });
      });
    }
    var tutupSemua = root.querySelector('#pp-tutup-semua');
    if (tutupSemua) {
      tutupSemua.addEventListener('click', function () {
        st.siswaIds.forEach(function (sid) {
          st.buka[sid] = false;
          var kartu = root.querySelector('[data-kartu="' + sid + '"]');
          if (kartu) kartu.classList.remove('buka');
        });
      });
    }
    var salin = root.querySelector('#pp-salin');
    if (salin) {
      salin.addEventListener('click', function () {
        kumpulkanKartu(root, st);
        if (st.siswaIds.length < 2) {
          Utils.toast('Pilih minimal dua siswa untuk menyalin nilai.', 'danger');
          return;
        }
        var sumberId = (st.aktif && st.siswaIds.indexOf(st.aktif) !== -1 && adaIsian(st.nilai[st.aktif]))
          ? st.aktif
          : st.siswaIds.filter(function (x) { return adaIsian(st.nilai[x]); })[0];
        if (!sumberId) {
          Utils.toast('Isi nilai pada minimal satu siswa sebagai sumber penyalinan.', 'danger');
          return;
        }
        var sumber = st.nilai[sumberId] || {};
        var target = st.siswaIds.filter(function (x) { return x !== sumberId; });
        var kosong = target.filter(function (x) { return !adaIsian(st.nilai[x]); });
        var terisi = target.filter(function (x) { return adaIsian(st.nilai[x]); });
        var salinKe = function (daftar) {
          daftar.forEach(function (x) {
            var d = st.nilai[x] || nilaiAwalSiswa(st, x, st.tanggal);
            d.values = Object.assign({}, sumber.values || {});
            d.tidak = Object.assign({}, sumber.tidak || {});
            d.kedisiplinan = sumber.kedisiplinan || 0;
            d.tidakKedis = !!sumber.tidakKedis;
            var sx = EkskulStore.find('students', x);
            var dalam = root.querySelector('[data-kartu="' + x + '"] .kartu-isi-dalam');
            if (sx && dalam) dalam.innerHTML = formKartuHtml(sx, d, paramsKini.teknik, paramsKini.fisik);
            perbaruiKartu(root, st, x, paramsKini.aktif);
          });
          Utils.toast('Nilai disalin ke ' + daftar.length + ' siswa. Silakan sesuaikan bila perlu.', 'success');
        };
        if (terisi.length) {
          UI.confirmDialog('Timpa nilai yang sudah diisi pada ' + terisi.length + ' siswa terpilih?', 'Konfirmasi')
            .then(function (ok) {
              salinKe(ok ? target : kosong);
            });
        } else {
          salinKe(kosong);
        }
      });
    }

    root.querySelectorAll('[data-tambah-param]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        kumpulkanKartu(root, st);
        modalTambahParameter(btn.getAttribute('data-tambah-param'), function () {
          renderInputPenilaian(root, paramsKini.mode);
        });
      });
    });

    var tanggal = root.querySelector('#pp-tanggal');
    if (tanggal) {
      tanggal.addEventListener('change', function (e) {
        kumpulkanKartu(root, st);
        st.tanggal = e.target.value;
        st.nilai = {};
        renderInputPenilaian(root, paramsKini.mode);
      });
    }
    var sekolah = root.querySelector('#pp-sekolah');
    if (sekolah) {
      sekolah.addEventListener('change', function (e) {
        st.sekolah_id = e.target.value;
        st.siswaIds = [];
        st.nilai = {};
        st.buka = {};
        st.aktif = '';
        renderInputPenilaian(root, paramsKini.mode);
      });
    }

    var batal = root.querySelector('#pp-batal');
    if (batal) {
      batal.addEventListener('click', function () {
        var buang = function () {
          st.siswaIds = [];
          st.nilai = {};
          st.buka = {};
          st.aktif = '';
          if (EkskulApp && EkskulApp.setDirty) EkskulApp.setDirty(false);
          renderInputPenilaian(root, paramsKini.mode);
        };
        var ada = st.siswaIds.some(function (sid) { return adaIsian(st.nilai[sid]); });
        if (ada) {
          UI.confirmDialog('Data belum disimpan, yakin membatalkan?', 'Konfirmasi Batal').then(function (ok) {
            if (ok) buang();
          });
        } else {
          buang();
        }
      });
    }

    var simpanBtn = root.querySelector('#pp-simpan');
    if (simpanBtn) {
      simpanBtn.addEventListener('click', UI.preventDouble(function () {
        kumpulkanKartu(root, st);
        var s = session();
        if (!st.tanggal) {
          Utils.toast('Tanggal latihan wajib diisi.', 'danger');
          return;
        }
        if (!st.sekolah_id) {
          Utils.toast('Sekolah wajib dipilih.', 'danger');
          return;
        }
        if (!st.siswaIds.length) {
          Utils.toast('Pilih minimal satu siswa terlebih dahulu.', 'danger');
          return;
        }
        // Validasi kelengkapan per siswa.
        var galat = [];
        var belumLengkap = [];
        st.siswaIds.forEach(function (sid) {
          var d = st.nilai[sid] || {};
          var k = hitungKelengkapan(d, paramsKini.aktif);
          if (k.lengkap) return;
          belumLengkap.push(sid);
          var perKat = {};
          k.kurang.forEach(function (item) {
            (perKat[item.kategori] = perKat[item.kategori] || []).push(item.nama);
          });
          var sx = EkskulStore.find('students', sid);
          var bagian = Object.keys(perKat).map(function (kat) {
            return EkskulConfig.KATEGORI_PARAM[kat] + ' (' + perKat[kat].join(', ') + ')';
          }).join(', ');
          galat.push((sx ? sx.nama : sid) + ': ' + bagian);
        });
        if (galat.length) {
          Utils.toast('Lengkapi nilai atau tandai "Tidak dinilai" — ' + galat.join('; '), 'danger');
          belumLengkap.forEach(function (sid) {
            st.buka[sid] = true;
            var kartu = root.querySelector('[data-kartu="' + sid + '"]');
            if (kartu) kartu.classList.add('buka');
          });
          var pertama = root.querySelector('[data-kartu="' + belumLengkap[0] + '"]');
          if (pertama && pertama.scrollIntoView) {
            pertama.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          return;
        }
        // Simpan per siswa (satu penilaian per siswa per tanggal).
        var tersimpan = 0;
        var diperbarui = 0;
        st.siswaIds.forEach(function (sid) {
          var d = st.nilai[sid] || {};
          var payload = {
            values: d.values,
            kedisiplinan: d.tidakKedis ? '' : d.kedisiplinan,
            catatan: d.catatan || ''
          };
          var existing = EkskulStore.findOne('assessments', function (a) {
            return a.siswa_id === sid && a.tanggal === st.tanggal;
          });
          if (paramsKini.mode === 'pelatih') {
            payload.catatan_teknik = d.catatan_teknik || '';
            payload.catatan_fisik = d.catatan_fisik || '';
            payload.catatan_kedisiplinan = d.catatan_kedisiplinan || '';
            payload.diinput_oleh = s.userId || '';
            payload.diinput_peran = 'pelatih';
            payload.pelatih_id = s.userId || '';
          }
          if (existing) {
            // Patch sesuai perilaku lama: atribusi "diinput oleh" tidak
            // ditimpa saat memperbaiki entri yang sudah ada.
            EkskulStore.update('assessments', existing.id, payload);
            diperbarui++;
          } else {
            payload.siswa_id = sid;
            payload.tanggal = st.tanggal;
            if (paramsKini.mode !== 'pelatih') payload.diinput_oleh = s.userId || '';
            EkskulStore.insert('assessments', payload);
            tersimpan++;
          }
        });
        Utils.toast('Penilaian berhasil disimpan untuk ' + st.siswaIds.length + ' siswa', 'success');
        // Form kembali bersih; tanggal & sekolah tetap.
        st.siswaIds = [];
        st.nilai = {};
        st.buka = {};
        st.aktif = '';
        st.cari = '';
        st.editingId = null;
        if (EkskulApp && EkskulApp.setDirty) EkskulApp.setDirty(false);
        renderInputPenilaian(root, paramsKini.mode);
      }));
    }

    root.querySelectorAll('[data-edit-penilaian]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var a = EkskulStore.find('assessments', btn.getAttribute('data-edit-penilaian'));
        if (!a) return;
        var sx = EkskulStore.find('students', a.siswa_id);
        st.editingId = a.id;
        st.tanggal = a.tanggal;
        st.sekolah_id = sx ? sx.sekolah_id : '';
        st.siswaIds = [a.siswa_id];
        st.nilai = {};
        st.buka = {};
        st.buka[a.siswa_id] = true;
        st.aktif = a.siswa_id;
        renderInputPenilaian(root, paramsKini.mode);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    root.querySelectorAll('[data-hapus-penilaian]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus penilaian ini? Data yang dihapus tidak bisa dikembalikan.', 'Konfirmasi Hapus')
          .then(function (ok) {
            if (!ok) return;
            EkskulStore.remove('assessments', btn.getAttribute('data-hapus-penilaian'));
            Utils.toast('Penilaian dihapus.', 'success');
            renderInputPenilaian(root, paramsKini.mode);
          });
      });
    });

    perbaruiRingkasan(root, st, paramsKini.aktif);
  }

  /* =====================  RIWAYAT PENILAIAN (PELATIH)  ===================== */

  function pageRiwayatPenilaian(root) {
    var f = state.riwayatPelatih;
    var sekolahList = scopedSchools().sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });
    if (f.sekolah_id && !sekolahList.some(function (x) { return x.id === f.sekolah_id; })) f.sekolah_id = '';
    var siswaList = f.sekolah_id
      ? EkskulStore.where('students', function (x) { return x.sekolah_id === f.sekolah_id; })
      : scopedStudents();

    var rowsData = EkskulStore.where('assessments', function (a) {
      var sx = EkskulStore.find('students', a.siswa_id);
      if (!sx) return false;
      if (!isSuperadmin()) {
        var s = session();
        if (s.role === 'pelatih') {
          if (cakupanSekolahIds().indexOf(sx.sekolah_id) === -1) return false;
        }
      }
      if (f.sekolah_id && sx.sekolah_id !== f.sekolah_id) return false;
      if (f.siswa_id && a.siswa_id !== f.siswa_id) return false;
      if (f.dari && a.tanggal < f.dari) return false;
      if (f.sampai && a.tanggal > f.sampai) return false;
      return true;
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });

    var rows = rowsData.map(function (a) {
      var sx = EkskulStore.find('students', a.siswa_id) || {};
      var r = EkskulHitung.ringkasanPenilaian([sx], a.tanggal, a.tanggal);
      var milikSendiri = isSuperadmin() || a.diinput_oleh === session().userId;
      return '<td>' + Utils.esc(Utils.fmtDate(a.tanggal)) + '</td>' +
        '<td><b>' + Utils.esc(sx.nama || '-') + '</b><div class="small muted">' + Utils.esc(sx.id_siswa || '') + '</div></td>' +
        '<td>' + Utils.esc(EkskulData.namaSekolah(sx.sekolah_id)) + '</td>' +
        r.per_kategori.map(function (k) {
          return '<td class="align-center">' + EkskulUI.pctGrade(k.persen) + '</td>';
        }).join('') +
        '<td class="align-center">' + EkskulUI.pctGrade(r.keseluruhan) + '</td>' +
        '<td class="small">' + Utils.esc(a.catatan || '-') + '</td>' +
        (isPelatih() ? '<td class="align-right">' +
          (milikSendiri
            ? '<button type="button" class="btn btn-sm btn-secondary" data-rp-edit="' + Utils.esc(a.id) + '">Edit</button> ' +
            '<button type="button" class="btn btn-sm btn-danger" data-rp-hapus="' + Utils.esc(a.id) + '">Hapus</button>'
            : '<span class="small muted">Diinput pelatih lain</span>') +
          '</td>' : '');
    });

    var html = UI.pageHeader('Riwayat Penilaian', 'Filter dan kelola penilaian yang telah diinput.') +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('search', 22) + 'Filter</div>' +
      '<div class="filter-ekskul cols-4">' +
      '<div class="field"><label class="label" for="rp-sekolah">Sekolah</label>' +
      '<select class="input" id="rp-sekolah" data-filter="sekolah_id">' +
      '<option value="">-- Semua sekolah --</option>' +
      sekolahList.map(function (x) {
        return '<option value="' + Utils.esc(x.id) + '"' + (x.id === f.sekolah_id ? ' selected' : '') + '>' + Utils.esc(x.nama) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label class="label" for="rp-siswa">Siswa</label>' +
      '<select class="input" id="rp-siswa" data-filter="siswa_id">' + siswaOptions(siswaList, f.siswa_id) + '</select></div>' +
      periodeHtml('rp', f.dari, f.sampai) +
      '</div></div>';

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('clipboard', 22) + 'Daftar Penilaian</div>' +
      UI.table([
        { label: 'Tanggal' }, { label: 'Siswa' }, { label: 'Sekolah' },
        { label: 'Teknik', align: 'center' }, { label: 'Fisik', align: 'center' },
        { label: 'Kedisiplinan', align: 'center' }, { label: 'Keseluruhan', align: 'center' },
        { label: 'Catatan' }
      ].concat(isPelatih() ? [{ label: 'Aksi', align: 'right' }] : []), rows,
        { empty: 'Belum ada penilaian.' }) +
      '</div>';

    root.innerHTML = html;

    bindFilter(root.querySelector('.filter-ekskul'), function (key, value) {
      f[key] = value;
      if (key === 'sekolah_id') f.siswa_id = '';
      pageRiwayatPenilaian(root);
    });

    root.querySelectorAll('[data-rp-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var a = EkskulStore.find('assessments', btn.getAttribute('data-rp-edit'));
        if (!a) return;
        var sx = EkskulStore.find('students', a.siswa_id);
        var st = state.penilaian;
        st.editingId = a.id;
        st.tanggal = a.tanggal;
        st.sekolah_id = sx ? sx.sekolah_id : '';
        st.siswaIds = [a.siswa_id];
        st.nilai = {};
        st.buka = {};
        st.buka[a.siswa_id] = true;
        st.aktif = a.siswa_id;
        EkskulApp.go('penilaian');
      });
    });

    root.querySelectorAll('[data-rp-hapus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus penilaian ini? Data yang dihapus tidak bisa dikembalikan.', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('assessments', btn.getAttribute('data-rp-hapus'));
          Utils.toast('Penilaian dihapus.', 'success');
          pageRiwayatPenilaian(root);
        });
      });
    });
  }

  /* =====================  INPUT ABSENSI (PELATIH)  ===================== */
  // Sama dengan form absensi Superadmin, tetapi dibatasi sekolah tautan
  // pelatih. Entri menyimpan "diinput oleh" (nama + peran) dan hanya bisa
  // diubah/dihapus oleh pelatih yang menginputnya.

  function hakPelatih(kunci) {
    return typeof EkskulAuth === 'undefined' || !EkskulAuth || !EkskulAuth.hakPelatih || EkskulAuth.hakPelatih(kunci);
  }

  function pageAbsensiPelatih(root) {
    if (!hakPelatih('absensi')) {
      root.innerHTML = UI.pageHeader('Input Absensi', 'Fitur dinonaktifkan untuk akun Anda.') +
        '<div class="card">' + UI.emptyState('Fitur Input Absensi dinonaktifkan oleh Superadmin.', 'alert') + '</div>';
      return;
    }
    var st = state.absensiPelatih;
    var s = session();
    if (!st.tanggal) st.tanggal = Utils.todayISO();
    if (state.absensiTab === 'jurnal') {
      return pageJurnalPanel(root, st);
    }

    var sekolahList = scopedSchools().filter(function (x) {
      return x.status === 'aktif';
    }).sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });
    if (!st.sekolah_id || !sekolahList.some(function (x) { return x.id === st.sekolah_id; })) {
      st.sekolah_id = sekolahList.length ? sekolahList[0].id : '';
    }
    var siswaList = st.sekolah_id
      ? EkskulStore.where('students', function (x) {
        return x.sekolah_id === st.sekolah_id && x.status !== 'nonaktif';
      })
      : [];

    var html = UI.pageHeader('Input Absensi', 'Tetapkan kehadiran per siswa pada satu tanggal latihan.') + tabAbsensiHtml() +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('calendar', 22) + 'Data Pertemuan</div>' +
      '<div class="filter-ekskul cols-2">' +
      '<div class="field"><label class="label" for="pa-tanggal">Tanggal <span class="req">*</span></label>' +
      '<input class="input" type="date" id="pa-tanggal" value="' + Utils.esc(st.tanggal) + '"></div>' +
      '<div class="field"><label class="label" for="pa-sekolah">Sekolah <span class="req">*</span></label>' +
      '<select class="input" id="pa-sekolah"' + (sekolahList.length > 1 ? '' : ' disabled') + '>' +
      sekolahList.map(function (x) {
        return '<option value="' + Utils.esc(x.id) + '"' + (x.id === st.sekolah_id ? ' selected' : '') + '>' + Utils.esc(x.nama) + '</option>';
      }).join('') +
      '</select><div class="help">Hanya sekolah yang dilatih Anda.</div></div>' +
      '</div>' +
      '<div class="field"><label class="label">Siswa/Siswi <span class="req">*</span></label>' +
      '<div class="flex gap-1 flex-wrap items-center mb-1">' +
      '<button type="button" class="btn btn-secondary btn-sm" id="pa-pilih-semua">Pilih semua</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="pa-hapus-pilihan">Hapus pilihan</button>' +
      '<span class="small muted" id="pa-counter">' + st.siswaIds.length + ' siswa dipilih</span>' +
      '</div>' +
      '<p class="hint-kecil">Cari lalu centang siswa yang akan diabsen. Siswa berstatus tidak aktif tidak tampil.</p>' +
      EkskulUI.pickerHtml({ id: 'pa-siswa', siswa: siswaList, selected: st.siswaIds, label: 'Pilih siswa/siswi' }) +
      '</div></div>';

    if (st.siswaIds.length) {
      var perluAlasan = st.siswaIds.some(function (sid) {
        var status = st.statusPerSiswa[sid] || 'Hadir';
        return status === 'Izin' || status === 'Sakit';
      });
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('check', 22) + 'Status Kehadiran</div>' +
        '<div class="field"><label class="label" for="pa-status-default">Status untuk semua siswa terpilih</label>' +
        '<select class="input" id="pa-status-default">' +
        EkskulConfig.STATUS_KEHADIRAN.map(function (sx) {
          return '<option value="' + Utils.esc(sx) + '">' + Utils.esc(sx) + '</option>';
        }).join('') +
        '</select><div class="help">Pilih status lalu tekan "Terapkan ke Semua", atau atur per siswa di bawah.</div></div>' +
        '<button type="button" class="btn btn-secondary btn-sm mb-2" id="pa-terapkan">Terapkan ke Semua</button>' +
        st.siswaIds.map(function (sid) {
          var sx = EkskulStore.find('students', sid);
          if (!sx) return '';
          var current = st.statusPerSiswa[sid] || 'Hadir';
          return '<div class="absensi-baris" data-pa-row="' + Utils.esc(sid) + '">' +
            '<span class="nama">' + Utils.esc(sx.nama) + ' <span class="muted small">(' + Utils.esc(sx.id_siswa || '') + ')</span></span>' +
            '<div class="status-pill-row">' +
            EkskulConfig.STATUS_KEHADIRAN.map(function (status) {
              return '<button type="button" class="status-pill' + (status === current ? ' active' : '') + '" data-pa-status="' + Utils.esc(status) + '">' + Utils.esc(status) + '</button>';
            }).join('') +
            '</div></div>';
        }).join('') +
        '<div class="form-grid cols-2 mt-2">' +
        '<div class="field"><label class="label" for="pa-jam-mulai">Jam Mulai</label>' +
        '<input class="input" type="time" id="pa-jam-mulai" value="' + Utils.esc(st.jam_mulai) + '"></div>' +
        '<div class="field"><label class="label" for="pa-jam-selesai">Jam Selesai</label>' +
        '<input class="input" type="time" id="pa-jam-selesai" value="' + Utils.esc(st.jam_selesai) + '"></div>' +
        '</div>' +
        '<div class="field" id="pa-alasan-box"' + (perluAlasan ? '' : ' hidden') + '>' +
        '<label class="label" for="pa-alasan">Perizinan (alasan izin/sakit)</label>' +
        '<input class="input" type="text" id="pa-alasan" value="' + Utils.esc(st.alasan) + '" placeholder="misal: izin keluarga / sakit demam"></div>' +
        '<div class="field"><label class="label" for="pa-catatan">Catatan (opsional)</label>' +
        '<textarea class="input" rows="2" id="pa-catatan" placeholder="Catatan pertemuan ini.">' + Utils.esc(st.catatan) + '</textarea></div>' +
        '<div class="aksi-bawah">' +
        '<button type="button" class="btn btn-block" id="pa-simpan">' + UI.icon('save', 18) + ' Simpan Absensi</button>' +
        '<button type="button" class="btn btn-ghost btn-block mt-1" id="pa-batal">Batal</button>' +
        '</div></div>';
    }

    // Ringkasan persentase kehadiran per siswa
    var rekap = EkskulHitung.ringkasanAbsensi(scopedStudents(), state.riwayatAbsensiPelatih.dari, state.riwayatAbsensiPelatih.sampai);
    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('chart', 22) + 'Persentase Kehadiran per Siswa</div>' +
      (rekap.per_siswa.filter(function (r) { return r.total > 0; }).length
        ? rekap.per_siswa.filter(function (r) { return r.total > 0; }).map(function (r) {
          return EkskulUI.barPercent(r.siswa.nama + ' (' + (r.siswa.id_siswa || '') + ')', r.persen,
            { gradeTampil: false, kosong: 'Belum ada data.' });
        }).join('')
        : '<p class="muted mb-0">Belum ada data absensi.</p>') +
      '</div>';

    // Riwayat absensi
    var f = state.riwayatAbsensiPelatih;
    var rowsData = EkskulStore.where('attendance', function (a) {
      var sx = EkskulStore.find('students', a.siswa_id);
      if (!sx) return false;
      if (cakupanSekolahIds().indexOf(sx.sekolah_id) === -1) return false;
      if (f.sekolah_id && sx.sekolah_id !== f.sekolah_id) return false;
      if (f.siswa_id && a.siswa_id !== f.siswa_id) return false;
      if (f.status && a.status !== f.status) return false;
      if (f.dari && a.tanggal < f.dari) return false;
      if (f.sampai && a.tanggal > f.sampai) return false;
      return true;
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });

    var rows = rowsData.map(function (a) {
      var sx = EkskulStore.find('students', a.siswa_id) || {};
      var milikSendiri = isSuperadmin() || a.diinput_oleh === s.userId;
      return '<td>' + Utils.esc(Utils.fmtDate(a.tanggal)) + '</td>' +
        '<td>' + Utils.esc(EkskulData.namaSekolah(sx.sekolah_id)) + '</td>' +
        '<td><b>' + Utils.esc(sx.nama || '-') + '</b><div class="small muted">' + Utils.esc(sx.id_siswa || '') + '</div></td>' +
        '<td class="align-center">' + UI.statusBadge(a.status) + '</td>' +
        '<td class="small">' + Utils.esc((a.jam_mulai || '-') + ' - ' + (a.jam_selesai || '-')) + '</td>' +
        '<td class="small">' + Utils.esc(a.alasan_izin || '-') + '</td>' +
        '<td class="small">' + Utils.esc(a.catatan || '-') + '</td>' +
        '<td class="align-right">' +
        (milikSendiri
          ? '<button type="button" class="btn btn-sm btn-secondary" data-pa-edit="' + Utils.esc(a.id) + '">Edit</button> ' +
          '<button type="button" class="btn btn-sm btn-danger" data-pa-hapus="' + Utils.esc(a.id) + '">Hapus</button>'
          : '<span class="small muted">Diinput ' + Utils.esc(a.diinput_peran === 'pelatih' ? 'pelatih lain' : 'role lain') + '</span>') +
        '</td>';
    });

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('clipboard', 22) + 'Riwayat Absensi</div>' +
      '<div class="filter-ekskul cols-4">' +
      '<div class="field"><label class="label" for="pa-f-sekolah">Sekolah</label>' +
      '<select class="input" id="pa-f-sekolah" data-filter="sekolah_id">' +
      '<option value="">-- Semua sekolah --</option>' +
      sekolahList.map(function (x) {
        return '<option value="' + Utils.esc(x.id) + '"' + (x.id === f.sekolah_id ? ' selected' : '') + '>' + Utils.esc(x.nama) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label class="label" for="pa-f-siswa">Siswa</label>' +
      '<select class="input" id="pa-f-siswa" data-filter="siswa_id">' + siswaOptions(siswaList, f.siswa_id) + '</select></div>' +
      '<div class="field"><label class="label" for="pa-f-status">Status</label>' +
      '<select class="input" id="pa-f-status" data-filter="status">' +
      '<option value="">-- Semua status --</option>' +
      EkskulConfig.STATUS_KEHADIRAN.map(function (sx) {
        return '<option value="' + Utils.esc(sx) + '"' + (f.status === sx ? ' selected' : '') + '>' + Utils.esc(sx) + '</option>';
      }).join('') + '</select></div>' +
      '</div>' +
      '<div class="filter-ekskul cols-2">' + periodeHtml('pa-f', f.dari, f.sampai) + '</div>' +
      UI.table([
        { label: 'Tanggal' }, { label: 'Sekolah' }, { label: 'Siswa' }, { label: 'Status', align: 'center' },
        { label: 'Jam' }, { label: 'Perizinan' }, { label: 'Catatan' }, { label: 'Aksi', align: 'right' }
      ], rows, { empty: 'Belum ada absensi.' }) +
      '</div>';

    html += bantuanJurnalHtml();
    root.innerHTML = html;
    bindTabAbsensi(root, function () { pageAbsensiPelatih(root); });
    bindBantuanJurnal(root, function () { pageAbsensiPelatih(root); });

    var picker = EkskulUI.bindPicker('pa-siswa', function (ids) {
      st.siswaIds = ids;
      var counter = root.querySelector('#pa-counter');
      if (counter) counter.textContent = ids.length + ' siswa dipilih';
      pageAbsensiPelatih(root);
    });

    root.querySelector('#pa-tanggal').addEventListener('change', function (e) {
      st.tanggal = e.target.value;
      pageAbsensiPelatih(root);
    });
    root.querySelector('#pa-sekolah').addEventListener('change', function (e) {
      st.sekolah_id = e.target.value;
      st.siswaIds = [];
      st.statusPerSiswa = {};
      pageAbsensiPelatih(root);
    });

    var pilihSemua = root.querySelector('#pa-pilih-semua');
    if (pilihSemua) {
      pilihSemua.addEventListener('click', function () {
        var boxes = root.querySelectorAll('.picker[data-picker="pa-siswa"] input[type="checkbox"]');
        var ids = [];
        boxes.forEach(function (box) {
          box.checked = true;
          ids.push(box.value);
        });
        st.siswaIds = ids;
        pageAbsensiPelatih(root);
      });
    }
    var hapusPilihan = root.querySelector('#pa-hapus-pilihan');
    if (hapusPilihan) {
      hapusPilihan.addEventListener('click', function () {
        st.siswaIds = [];
        st.statusPerSiswa = {};
        pageAbsensiPelatih(root);
      });
    }

    var terapkan = root.querySelector('#pa-terapkan');
    if (terapkan) {
      terapkan.addEventListener('click', function () {
        var val = root.querySelector('#pa-status-default').value;
        st.siswaIds.forEach(function (sid) {
          st.statusPerSiswa[sid] = val;
        });
        pageAbsensiPelatih(root);
      });
    }

    root.querySelectorAll('[data-pa-row]').forEach(function (row) {
      row.addEventListener('click', function (e) {
        var pill = e.target.closest ? e.target.closest('[data-pa-status]') : null;
        if (!pill) return;
        var sid = row.getAttribute('data-pa-row');
        st.statusPerSiswa[sid] = pill.getAttribute('data-pa-status');
        row.querySelectorAll('[data-pa-status]').forEach(function (b) {
          b.classList.toggle('active', b === pill);
        });
        var perlu = st.siswaIds.some(function (x) {
          var status = st.statusPerSiswa[x] || 'Hadir';
          return status === 'Izin' || status === 'Sakit';
        });
        var boxAlasan = root.querySelector('#pa-alasan-box');
        if (boxAlasan) boxAlasan.hidden = !perlu;
      });
    });

    var jamMulai = root.querySelector('#pa-jam-mulai');
    if (jamMulai) jamMulai.addEventListener('change', function (e) { st.jam_mulai = e.target.value; });
    var jamSelesai = root.querySelector('#pa-jam-selesai');
    if (jamSelesai) jamSelesai.addEventListener('change', function (e) { st.jam_selesai = e.target.value; });
    var alasanInput = root.querySelector('#pa-alasan');
    if (alasanInput) alasanInput.addEventListener('input', function (e) { st.alasan = e.target.value; });
    var catatanInput = root.querySelector('#pa-catatan');
    if (catatanInput) catatanInput.addEventListener('input', function (e) { st.catatan = e.target.value; });

    var batal = root.querySelector('#pa-batal');
    if (batal) {
      batal.addEventListener('click', function () {
        st.siswaIds = [];
        st.statusPerSiswa = {};
        st.alasan = '';
        st.catatan = '';
        pageAbsensiPelatih(root);
      });
    }

    var simpanBtn = root.querySelector('#pa-simpan');
    if (simpanBtn) {
      simpanBtn.addEventListener('click', UI.preventDouble(function () {
        if (!st.tanggal) {
          Utils.toast('Tanggal wajib diisi.', 'danger');
          return;
        }
        if (!st.siswaIds.length) {
          Utils.toast('Pilih minimal satu siswa terlebih dahulu.', 'danger');
          return;
        }
        var tersimpan = 0;
        var diperbarui = 0;
        st.siswaIds.forEach(function (sid) {
          var status = st.statusPerSiswa[sid] || 'Hadir';
          var payload = {
            status: status,
            jam_mulai: st.jam_mulai || '',
            jam_selesai: st.jam_selesai || '',
            alasan_izin: (status === 'Izin' || status === 'Sakit') ? (st.alasan || '') : '',
            catatan: st.catatan || '',
            diinput_oleh: s.userId || '',
            diinput_nama: s.nama || '',
            diinput_peran: 'pelatih'
          };
          var existing = EkskulStore.findOne('attendance', function (a) {
            return a.siswa_id === sid && a.tanggal === st.tanggal;
          });
          if (existing) {
            EkskulStore.update('attendance', existing.id, payload);
            diperbarui++;
          } else {
            EkskulStore.insert('attendance', Object.assign({
              siswa_id: sid,
              tanggal: st.tanggal
            }, payload));
            tersimpan++;
          }
        });
        Utils.toast('Absensi tersimpan: ' + tersimpan + ' baru, ' + diperbarui + ' diperbarui.', 'success');
        state.jurnal.tawarJurnal = true;
        st.siswaIds = [];
        st.statusPerSiswa = {};
        st.alasan = '';
        st.catatan = '';
        pageAbsensiPelatih(root);
      }));
    }

    bindFilterSemua(root, function (key, value) {
      f[key] = value;
      if (key === 'sekolah_id') f.siswa_id = '';
      pageAbsensiPelatih(root);
    });

    root.querySelectorAll('[data-pa-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var a = EkskulStore.find('attendance', btn.getAttribute('data-pa-edit'));
        if (!a) return;
        var sx = EkskulStore.find('students', a.siswa_id);
        st.tanggal = a.tanggal;
        st.sekolah_id = sx ? sx.sekolah_id : '';
        st.siswaIds = [a.siswa_id];
        st.statusPerSiswa = {};
        st.statusPerSiswa[a.siswa_id] = a.status || 'Hadir';
        st.jam_mulai = a.jam_mulai || '16:00';
        st.jam_selesai = a.jam_selesai || '18:00';
        st.alasan = a.alasan_izin || '';
        st.catatan = a.catatan || '';
        pageAbsensiPelatih(root);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    root.querySelectorAll('[data-pa-hapus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus absensi ini? Data yang dihapus tidak bisa dikembalikan.', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('attendance', btn.getAttribute('data-pa-hapus'));
          Utils.toast('Absensi dihapus.', 'success');
          pageAbsensiPelatih(root);
        });
      });
    });
  }

  /* =====================  INPUT PERTANDINGAN (PELATIH)  ===================== */

  function konsistenDenganHasil(sets, hasil) {
    var menang = 0;
    var kalah = 0;
    for (var i = 0; i < sets.length; i++) {
      var p = String(sets[i] || '').split('-');
      var a = Number(p[0]);
      var b = Number(p[1]);
      if (a > b) menang++;
      else kalah++;
    }
    if (hasil === 'Menang') return menang > kalah;
    return kalah > menang;
  }

  function pagePertandinganPelatih(root) {
    if (!hakPelatih('pertandingan')) {
      root.innerHTML = UI.pageHeader('Input Pertandingan', 'Fitur dinonaktifkan untuk akun Anda.') +
        '<div class="card">' + UI.emptyState('Fitur Input Pertandingan dinonaktifkan oleh Superadmin.', 'alert') + '</div>';
      return;
    }
    var st = state.pertandinganPelatih;
    var s = session();
    if (!st.tanggal) st.tanggal = Utils.todayISO();
    if (!st.sets.length) st.sets = [''];

    var sekolahList = scopedSchools().filter(function (x) {
      return x.status === 'aktif';
    }).sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });
    if (!st.sekolah_id || !sekolahList.some(function (x) { return x.id === st.sekolah_id; })) {
      st.sekolah_id = sekolahList.length ? sekolahList[0].id : '';
    }
    var siswaList = st.sekolah_id
      ? EkskulStore.where('students', function (x) {
        return x.sekolah_id === st.sekolah_id && x.status !== 'nonaktif';
      })
      : [];
    var kategoriList = EkskulData.categories();

    var editing = st.editId ? EkskulStore.find('matches', st.editId) : null;

    var html = UI.pageHeader('Input Pertandingan', 'Catat hasil pertandingan siswa binaan Anda.') +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('trophy', 22) + 'Data Pertandingan</div>' +
      '<div class="filter-ekskul cols-2">' +
      '<div class="field"><label class="label" for="ptp-nomor">Nomor Pertandingan <span class="req">*</span></label>' +
      '<input class="input" type="text" id="ptp-nomor" value="' + Utils.esc(st.nomor) + '" placeholder="contoh: TP-001">' +
      '<div class="field-error" id="ptp-nomor-err"></div></div>' +
      '<div class="field"><label class="label" for="ptp-tanggal">Tanggal Pertandingan <span class="req">*</span></label>' +
      '<input class="input" type="date" id="ptp-tanggal" value="' + Utils.esc(st.tanggal) + '">' +
      '<div class="field-error" id="ptp-tanggal-err"></div></div>' +
      '</div>' +
      '<div class="filter-ekskul cols-2">' +
      '<div class="field"><label class="label" for="ptp-turnamen">Turnamen <span class="req">*</span></label>' +
      '<input class="input" type="text" id="ptp-turnamen" value="' + Utils.esc(st.turnamen) + '" placeholder="nama turnamen">' +
      '<div class="field-error" id="ptp-turnamen-err"></div></div>' +
      '<div class="field"><label class="label" for="ptp-kategori">Kategori Pertandingan <span class="req">*</span></label>' +
      '<select class="input" id="ptp-kategori">' +
      '<option value="">-- Pilih kategori --</option>' +
      kategoriList.map(function (k) {
        return '<option value="' + Utils.esc(k.nama) + '"' + (st.kategori === k.nama ? ' selected' : '') + '>' + Utils.esc(k.nama) + '</option>';
      }).join('') +
      '<option value="__lainnya"' + (st.kategori === '__lainnya' ? ' selected' : '') + '>Lainnya...</option>' +
      '</select>' +
      '<div class="field-error" id="ptp-kategori-err"></div></div>' +
      '</div>' +
      (st.kategori === '__lainnya'
        ? '<div class="field"><label class="label" for="ptp-kategori-lain">Nama Kategori Baru <span class="req">*</span></label>' +
        '<input class="input" type="text" id="ptp-kategori-lain" value="' + Utils.esc(st.kategoriLain) + '" placeholder="misal: Ganda Campuran">' +
        '<div class="help">Kategori baru tersimpan untuk dipakai ulang.</div>' +
        '<div class="field-error" id="ptp-kategori-lain-err"></div></div>'
        : '') +
      '<div class="filter-ekskul cols-2">' +
      '<div class="field"><label class="label" for="ptp-lawan">Lawan <span class="req">*</span></label>' +
      '<input class="input" type="text" id="ptp-lawan" value="' + Utils.esc(st.lawan) + '" placeholder="nama lawan/klub">' +
      '<div class="field-error" id="ptp-lawan-err"></div></div>' +
      '<div class="field"><label class="label" for="ptp-hasil">Hasil <span class="req">*</span></label>' +
      '<select class="input" id="ptp-hasil">' +
      '<option value="">-- Pilih hasil --</option>' +
      EkskulConfig.HASIL.map(function (h) {
        return '<option value="' + Utils.esc(h) + '"' + (st.hasil === h ? ' selected' : '') + '>' + Utils.esc(h) + '</option>';
      }).join('') + '</select>' +
      '<div class="field-error" id="ptp-hasil-err"></div></div>' +
      '</div>' +
      '<div class="field"><label class="label">Atlet <span class="req">*</span></label>' +
      '<p class="hint-kecil">Pilih 1 siswa (tunggal) atau 2 siswa (ganda) dari sekolah tautan Anda.</p>' +
      EkskulUI.pickerHtml({ id: 'ptp-siswa', siswa: siswaList, selected: st.siswaIds, label: 'Pilih atlet' }) +
      '<div class="field-error" id="ptp-atlet-err"></div></div>' +
      '<div class="field"><label class="label">Skor per Set <span class="req">*</span></label>' +
      '<p class="hint-kecil">Format angka-angka seperti 21-18 (skor kita di depan). Skor harus konsisten dengan hasil.</p>' +
      '<div id="ptp-sets">' +
      st.sets.map(function (v, i) {
        return '<div class="flex gap-1 items-center mb-1" data-set-row>' +
          '<input class="input" type="text" data-set-value placeholder="21-18" value="' + Utils.esc(v) + '" style="max-width:140px">' +
          '<button type="button" class="btn btn-sm btn-ghost" data-set-hapus="' + i + '">Hapus</button>' +
          '</div>';
      }).join('') + '</div>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="ptp-tambah-set">' + UI.icon('plus', 18) + ' Tambah Set</button>' +
      '<div class="field-error" id="ptp-sets-err"></div></div>' +
      '<div class="field"><label class="label" for="ptp-catatan">Catatan (opsional)</label>' +
      '<textarea class="input" rows="2" id="ptp-catatan" placeholder="Catatan pertandingan.">' + Utils.esc(st.catatan) + '</textarea></div>' +
      '<div class="aksi-bawah">' +
      '<button type="button" class="btn btn-block" id="ptp-simpan">' + UI.icon('save', 18) + (editing ? ' Perbarui Pertandingan' : ' Simpan Pertandingan') + '</button>' +
      (editing ? '<button type="button" class="btn btn-ghost btn-block mt-1" id="ptp-batal-edit">Batalkan Mode Edit</button>' : '') +
      '</div></div>';

    // Riwayat result pertandingan
    var f = state.riwayatPertandinganPelatih;
    var rowsData = EkskulStore.where('matches', function (m) {
      var peserta = (m.siswa_ids || []).map(function (id) {
        return EkskulStore.find('students', id);
      }).filter(Boolean);
      if (!peserta.length) return false;
      var dalam = peserta.some(function (sx) {
        return cakupanSekolahIds().indexOf(sx.sekolah_id) !== -1;
      });
      if (!dalam) return false;
      if (f.sekolah_id && !peserta.some(function (sx) { return sx.sekolah_id === f.sekolah_id; })) return false;
      if (f.siswa_id && (m.siswa_ids || []).indexOf(f.siswa_id) === -1) return false;
      if (f.turnamen && String(m.turnamen || '').toLowerCase().indexOf(f.turnamen.toLowerCase()) === -1) return false;
      if (f.hasil && m.hasil !== f.hasil) return false;
      if (f.dari && m.tanggal < f.dari) return false;
      if (f.sampai && m.tanggal > f.sampai) return false;
      return true;
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });
    var menang = rowsData.filter(function (m) { return m.hasil === 'Menang'; }).length;
    var rasio = rowsData.length ? Math.round(menang / rowsData.length * 100) : null;

    var rows = rowsData.map(function (m) {
      var atlet = (m.siswa_ids || []).map(function (id) {
        var sx = EkskulStore.find('students', id);
        return sx ? sx.nama : '-';
      }).join(' & ');
      var milikSendiri = isSuperadmin() || m.diinput_oleh === s.userId;
      return '<td>' + Utils.esc(m.nomor || '-') + '</td>' +
        '<td>' + Utils.esc(Utils.fmtDate(m.tanggal)) + '</td>' +
        '<td>' + Utils.esc(m.turnamen || '-') + '</td>' +
        '<td>' + Utils.esc(m.kategori || '-') + '</td>' +
        '<td>' + Utils.esc(m.lawan || '-') + '</td>' +
        '<td class="align-center">' + UI.statusBadge(m.hasil) + '</td>' +
        '<td class="small">' + Utils.esc(atlet) + '</td>' +
        '<td class="small">' + Utils.esc((m.skor_sets || []).join(', ') || '-') + '</td>' +
        '<td class="align-right">' +
        (milikSendiri
          ? '<button type="button" class="btn btn-sm btn-secondary" data-ptp-edit="' + Utils.esc(m.id) + '">Edit</button> ' +
          '<button type="button" class="btn btn-sm btn-danger" data-ptp-hapus="' + Utils.esc(m.id) + '">Hapus</button>'
          : '<span class="small muted">Diinput ' + Utils.esc(m.diinput_peran === 'pelatih' ? 'pelatih lain' : 'role lain') + '</span>') +
        '</td>';
    });

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('chart', 22) + 'Ringkasan Pertandingan</div>' +
      '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-angka">' + rowsData.length + '</div><div class="kpi-label">Jumlah Pertandingan</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + menang + '</div><div class="kpi-label">Menang</div></div>' +
      '<div class="kpi-card accent"><div class="kpi-angka">' + (rasio === null ? '-' : rasio + '%') + '</div><div class="kpi-label">Rasio Menang</div></div>' +
      '</div></div>';

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('trophy', 22) + 'Riwayat Result Pertandingan</div>' +
      '<div class="filter-ekskul cols-3">' +
      '<div class="field"><label class="label" for="ptp-f-sekolah">Sekolah</label>' +
      '<select class="input" id="ptp-f-sekolah" data-filter="sekolah_id">' +
      '<option value="">-- Semua sekolah --</option>' +
      sekolahList.map(function (x) {
        return '<option value="' + Utils.esc(x.id) + '"' + (x.id === f.sekolah_id ? ' selected' : '') + '>' + Utils.esc(x.nama) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label class="label" for="ptp-f-siswa">Siswa</label>' +
      '<select class="input" id="ptp-f-siswa" data-filter="siswa_id">' + siswaOptions(siswaList, f.siswa_id) + '</select></div>' +
      '<div class="field"><label class="label" for="ptp-f-turnamen">Turnamen</label>' +
      '<input class="input" type="search" id="ptp-f-turnamen" data-filter="turnamen" value="' + Utils.esc(f.turnamen) + '" placeholder="cari turnamen..."></div>' +
      '</div>' +
      '<div class="filter-ekskul cols-3">' +
      '<div class="field"><label class="label" for="ptp-f-hasil">Hasil</label>' +
      '<select class="input" id="ptp-f-hasil" data-filter="hasil">' +
      '<option value="">-- Semua hasil --</option>' +
      EkskulConfig.HASIL.map(function (h) {
        return '<option value="' + Utils.esc(h) + '"' + (f.hasil === h ? ' selected' : '') + '>' + Utils.esc(h) + '</option>';
      }).join('') + '</select></div>' +
      periodeHtml('ptp-f', f.dari, f.sampai) +
      '</div>' +
      UI.table([
        { label: 'No.' }, { label: 'Tanggal' }, { label: 'Turnamen' }, { label: 'Kategori' }, { label: 'Lawan' },
        { label: 'Hasil', align: 'center' }, { label: 'Atlet' }, { label: 'Skor' }, { label: 'Aksi', align: 'right' }
      ], rows, { empty: 'Belum ada result pertandingan.' }) +
      '</div>';

    root.innerHTML = html;

    EkskulUI.bindPicker('ptp-siswa', function (ids) {
      st.siswaIds = ids;
      pagePertandinganPelatih(root);
    });

    function setField(id, key, e) {
      var el = root.querySelector(id);
      if (el) el.addEventListener('input', function (ev) { st[key] = ev.target.value; });
    }
    setField('#ptp-nomor', 'nomor');
    setField('#ptp-turnamen', 'turnamen');
    setField('#ptp-lawan', 'lawan');
    setField('#ptp-catatan', 'catatan');
    setField('#ptp-kategori-lain', 'kategoriLain');
    var tgl = root.querySelector('#ptp-tanggal');
    if (tgl) tgl.addEventListener('change', function (e) { st.tanggal = e.target.value; });
    var hasilEl = root.querySelector('#ptp-hasil');
    if (hasilEl) hasilEl.addEventListener('change', function (e) { st.hasil = e.target.value; });
    var katEl = root.querySelector('#ptp-kategori');
    if (katEl) {
      katEl.addEventListener('change', function (e) {
        st.kategori = e.target.value;
        pagePertandinganPelatih(root);
      });
    }

    var tambahSet = root.querySelector('#ptp-tambah-set');
    if (tambahSet) {
      tambahSet.addEventListener('click', function () {
        kumpulkanSet(root);
        st.sets.push('');
        pagePertandinganPelatih(root);
      });
    }
    root.querySelectorAll('[data-set-hapus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        kumpulkanSet(root);
        var i = Number(btn.getAttribute('data-set-hapus'));
        st.sets.splice(i, 1);
        if (!st.sets.length) st.sets = [''];
        pagePertandinganPelatih(root);
      });
    });

    var batalEdit = root.querySelector('#ptp-batal-edit');
    if (batalEdit) {
      batalEdit.addEventListener('click', function () {
        resetPertandinganPelatih();
        pagePertandinganPelatih(root);
      });
    }

    var simpanBtn = root.querySelector('#ptp-simpan');
    if (simpanBtn) {
      simpanBtn.addEventListener('click', UI.preventDouble(function () {
        kumpulkanSet(root);
        root.querySelectorAll('.field-error').forEach(function (e2) { e2.textContent = ''; });
        var galat = 0;
        function err(id, pesan) {
          var slot = root.querySelector('#' + id + '-err');
          if (slot) slot.textContent = pesan;
          galat++;
        }
        if (!String(st.nomor || '').trim()) err('ptp-nomor', 'Nomor pertandingan wajib diisi.');
        if (!st.tanggal) err('ptp-tanggal', 'Tanggal pertandingan wajib diisi.');
        if (!String(st.turnamen || '').trim()) err('ptp-turnamen', 'Turnamen wajib diisi.');
        var namaKategori = st.kategori;
        if (st.kategori === '__lainnya') {
          namaKategori = String(st.kategoriLain || '').trim();
          if (!namaKategori) err('ptp-kategori-lain', 'Nama kategori wajib diisi.');
        } else if (!st.kategori) {
          err('ptp-kategori', 'Kategori pertandingan wajib dipilih.');
        }
        if (!String(st.lawan || '').trim()) err('ptp-lawan', 'Lawan wajib diisi.');
        if (!st.hasil) err('ptp-hasil', 'Hasil wajib dipilih.');
        if (!st.siswaIds.length) err('ptp-atlet', 'Pilih minimal satu atlet.');
        else if (st.kategori && st.kategori.toLowerCase().indexOf('ganda') !== -1 && st.siswaIds.length !== 2) {
          err('ptp-atlet', 'Kategori ganda membutuhkan tepat 2 atlet.');
        }
        var setsValid = [];
        var salahFormat = false;
        st.sets.forEach(function (v) {
          var t = String(v || '').trim();
          if (!t) return;
          var m = /^(\d{1,3})\s*-\s*(\d{1,3})$/.exec(t);
          if (!m) {
            salahFormat = true;
            return;
          }
          if (Number(m[1]) === Number(m[2])) {
            salahFormat = true;
            return;
          }
          setsValid.push(Number(m[1]) + '-' + Number(m[2]));
        });
        if (salahFormat) err('ptp-sets', 'Format skor salah (contoh: 21-18) atau skor seri.');
        else if (!setsValid.length) err('ptp-sets', 'Isi minimal satu skor set.');
        else if (st.hasil && !konsistenDenganHasil(setsValid, st.hasil)) {
          err('ptp-sets', 'Skor per set tidak konsisten dengan hasil "' + st.hasil + '".');
        }
        if (galat) {
          Utils.toast('Periksa kembali isian yang ditandai.', 'danger');
          return;
        }

        if (st.kategori === '__lainnya') {
          var ada = EkskulStore.findOne('categories', function (c) {
            return String(c.nama).toLowerCase() === namaKategori.toLowerCase();
          });
          if (ada) {
            if (ada.aktif === false) EkskulStore.update('categories', ada.id, { aktif: true });
          } else {
            EkskulStore.insert('categories', { nama: namaKategori, aktif: true });
          }
        }

        var payload = {
          nomor: String(st.nomor).trim(),
          tanggal: st.tanggal,
          turnamen: String(st.turnamen).trim(),
          kategori: namaKategori,
          lawan: String(st.lawan).trim(),
          hasil: st.hasil,
          siswa_ids: st.siswaIds.slice(),
          skor_sets: setsValid,
          catatan: st.catatan || '',
          diinput_oleh: s.userId || '',
          diinput_nama: s.nama || '',
          diinput_peran: 'pelatih'
        };
        if (st.editId) {
          EkskulStore.update('matches', st.editId, payload);
          Utils.toast('Result pertandingan diperbarui.', 'success');
        } else {
          EkskulStore.insert('matches', payload);
          Utils.toast('Result pertandingan tersimpan.', 'success');
        }
        resetPertandinganPelatih();
        pagePertandinganPelatih(root);
      }));
    }

    bindFilterSemua(root, function (key, value) {
      f[key] = value;
      if (key === 'sekolah_id') f.siswa_id = '';
      pagePertandinganPelatih(root);
    });

    root.querySelectorAll('[data-ptp-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = EkskulStore.find('matches', btn.getAttribute('data-ptp-edit'));
        if (!m) return;
        var sx = EkskulStore.find('students', (m.siswa_ids || [])[0]);
        st.editId = m.id;
        st.nomor = m.nomor || '';
        st.tanggal = m.tanggal || Utils.todayISO();
        st.turnamen = m.turnamen || '';
        var katAda = EkskulStore.findOne('categories', function (c) {
          return c.nama === m.kategori;
        });
        st.kategori = katAda ? m.kategori : '__lainnya';
        st.kategoriLain = katAda ? '' : (m.kategori || '');
        st.lawan = m.lawan || '';
        st.hasil = m.hasil || '';
        st.siswaIds = (m.siswa_ids || []).slice();
        st.sets = (m.skor_sets || []).slice();
        if (!st.sets.length) st.sets = [''];
        st.catatan = m.catatan || '';
        st.sekolah_id = sx ? sx.sekolah_id : st.sekolah_id;
        pagePertandinganPelatih(root);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    root.querySelectorAll('[data-ptp-hapus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus result pertandingan ini? Data yang dihapus tidak bisa dikembalikan.', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('matches', btn.getAttribute('data-ptp-hapus'));
          Utils.toast('Result pertandingan dihapus.', 'success');
          pagePertandinganPelatih(root);
        });
      });
    });
  }

  function kumpulkanSet(root) {
    var st = state.pertandinganPelatih;
    var vals = [];
    root.querySelectorAll('[data-set-value]').forEach(function (inp) {
      vals.push(inp.value);
    });
    if (vals.length) st.sets = vals;
  }

  function resetPertandinganPelatih() {
    var st = state.pertandinganPelatih;
    st.editId = null;
    st.nomor = '';
    st.turnamen = '';
    st.kategori = '';
    st.kategoriLain = '';
    st.lawan = '';
    st.hasil = '';
    st.catatan = '';
    st.siswaIds = [];
    st.sets = [''];
  }

  /* =====================  ABSENSI (SUPERADMIN)  ===================== */

  function pageAbsensi(root) {
    if (isPelatih()) {
      return pageAbsensiPelatih(root);
    }
    if (!isSuperadmin()) {
      return pageAbsensiView(root);
    }
    var st = state.absensi;
    if (!st.tanggal) st.tanggal = Utils.todayISO();
    if (state.absensiTab === 'jurnal') {
      return pageJurnalPanel(root, st);
    }

    var sekolahList = EkskulStore.where('schools', function (s) {
      return s.status === 'aktif';
    }).sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });

    var siswaList = st.sekolah_id
      ? EkskulStore.where('students', function (s) {
        return s.sekolah_id === st.sekolah_id && s.status !== 'nonaktif';
      })
      : [];

    var html = UI.pageHeader('Input Absensi Siswa/Siswi', 'Tetapkan kehadiran per siswa pada satu tanggal latihan.') + tabAbsensiHtml() +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('calendar', 22) + 'Data Pertemuan</div>' +
      '<div class="filter-ekskul cols-2">' +
      '<div class="field"><label class="label" for="abs-tanggal">Tanggal <span class="req">*</span></label>' +
      '<input class="input" type="date" id="abs-tanggal" value="' + Utils.esc(st.tanggal) + '"></div>' +
      '<div class="field"><label class="label" for="abs-sekolah">Sekolah <span class="req">*</span></label>' +
      '<select class="input" id="abs-sekolah">' +
      '<option value="">-- Pilih sekolah --</option>' +
      sekolahList.map(function (s) {
        return '<option value="' + Utils.esc(s.id) + '"' + (s.id === st.sekolah_id ? ' selected' : '') + '>' + Utils.esc(s.nama) + '</option>';
      }).join('') +
      '</select></div>' +
      '</div>' +
      '<div class="field"><label class="label">Siswa/Siswi <span class="req">*</span></label>' +
      '<p class="hint-kecil">Cari lalu centang siswa yang akan diabsen. Status awal berlaku untuk semua, lalu bisa diubah per siswa.</p>' +
      EkskulUI.pickerHtml({ id: 'abs-siswa', siswa: siswaList, selected: st.siswaIds, label: 'Pilih siswa/siswi' }) +
      '</div></div>';

    if (st.siswaIds.length) {
      var statusDefault = 'Hadir';
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('check', 22) + 'Status Kehadiran</div>' +
        '<div class="field"><label class="label" for="abs-status-default">Status untuk semua siswa terpilih</label>' +
        '<select class="input" id="abs-status-default">' +
        EkskulConfig.STATUS_KEHADIRAN.map(function (s) {
          return '<option value="' + Utils.esc(s) + '">' + Utils.esc(s) + '</option>';
        }).join('') +
        '</select><div class="help">Pilih status lalu tekan tombol "Terapkan ke Semua" bila perlu, atau atur per siswa di bawah.</div></div>' +
        '<button type="button" class="btn btn-secondary btn-sm mb-2" id="abs-terapkan">Terapkan ke Semua</button>' +
        st.siswaIds.map(function (sid) {
          var s = EkskulStore.find('students', sid);
          if (!s) return '';
          var current = st.statusPerSiswa[sid] || 'Hadir';
          return '<div class="absensi-baris" data-abs-row="' + Utils.esc(sid) + '">' +
            '<span class="nama">' + Utils.esc(s.nama) + ' <span class="muted small">(' + Utils.esc(s.id_siswa || '') + ')</span></span>' +
            '<div class="status-pill-row">' +
            EkskulConfig.STATUS_KEHADIRAN.map(function (status) {
              return '<button type="button" class="status-pill' + (status === current ? ' active' : '') + '" data-status="' + Utils.esc(status) + '">' + Utils.esc(status) + '</button>';
            }).join('') +
            '</div></div>';
        }).join('') +
        '<div class="form-grid cols-2 mt-2">' +
        '<div class="field"><label class="label" for="abs-jam-mulai">Jam Mulai</label>' +
        '<input class="input" type="time" id="abs-jam-mulai" value="' + Utils.esc(st.jam_mulai) + '"></div>' +
        '<div class="field"><label class="label" for="abs-jam-selesai">Jam Selesai</label>' +
        '<input class="input" type="time" id="abs-jam-selesai" value="' + Utils.esc(st.jam_selesai) + '"></div>' +
        '</div>' +
        '<div class="field"><label class="label" for="abs-alasan">Perizinan (alasan izin/sakit)</label>' +
        '<input class="input" type="text" id="abs-alasan" placeholder="contoh: izin mengikuti lomba sekolah" value="' + Utils.esc(st.alasan) + '">' +
        '<div class="help">Diisi bila ada siswa berstatus Izin atau Sakit.</div></div>' +
        '<div class="field"><label class="label" for="abs-catatan">Catatan (opsional)</label>' +
        '<textarea class="input" id="abs-catatan" rows="2">' + Utils.esc(st.catatan) + '</textarea></div>' +
        '<button type="button" class="btn btn-block" id="abs-simpan">' + UI.icon('save', 18) + 'Simpan Absensi</button>' +
        '</div>';
    }

    var riwayat = EkskulStore.all('attendance').sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });
    var rows = riwayat.map(function (a) {
      var s = EkskulStore.find('students', a.siswa_id);
      return '<td>' + Utils.esc(Utils.fmtDate(a.tanggal)) + '</td>' +
        '<td>' + Utils.esc(s ? s.nama : '-') + '<div class="small muted">' + Utils.esc(s ? (s.id_siswa || '') : '') + '</div>' +
        (a.diinput_peran === 'pelatih' ? '<div class="small tanda-pelatih">Diinput oleh Pelatih ' + Utils.esc(a.diinput_nama || '-') + '</div>' : '') + '</td>' +
        '<td>' + Utils.esc(s ? EkskulData.namaSekolah(s.sekolah_id) : '-') + '</td>' +
        '<td class="align-center">' + UI.statusBadge(a.status) + '</td>' +
        '<td>' + Utils.esc((a.jam_mulai || '-') + ' - ' + (a.jam_selesai || '-')) + '</td>' +
        '<td>' + Utils.esc(a.alasan_izin || '-') + '</td>' +
        '<td class="align-right">' +
        '<button type="button" class="btn btn-sm btn-secondary" data-edit-absensi="' + Utils.esc(a.id) + '">Edit</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-hapus-absensi="' + Utils.esc(a.id) + '">Hapus</button>' +
        '</td>';
    });

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('calendar', 22) + 'Riwayat Absensi</div>' +
      UI.table([
        { label: 'Tanggal' }, { label: 'Siswa' }, { label: 'Sekolah' }, { label: 'Status', align: 'center' },
        { label: 'Jam' }, { label: 'Perizinan' }, { label: 'Aksi', align: 'right' }
      ], rows, { empty: 'Belum ada absensi.' }) +
      '</div>';

    html += bantuanJurnalHtml();
    root.innerHTML = html;
    bindTabAbsensi(root, function () { pageAbsensi(root); });
    bindBantuanJurnal(root, function () { pageAbsensi(root); });

    var picker = EkskulUI.bindPicker('abs-siswa', function (ids) {
      var lama = st.siswaIds.length;
      st.siswaIds = ids;
      if (lama !== ids.length) pageAbsensi(root);
    });
    root.querySelector('#abs-tanggal').addEventListener('change', function (e) {
      st.tanggal = e.target.value;
    });
    root.querySelector('#abs-sekolah').addEventListener('change', function (e) {
      st.sekolah_id = e.target.value;
      st.siswaIds = [];
      st.statusPerSiswa = {};
      pageAbsensi(root);
    });

    root.querySelectorAll('[data-abs-row]').forEach(function (row) {
      var sid = row.getAttribute('data-abs-row');
      if (!st.statusPerSiswa[sid]) st.statusPerSiswa[sid] = 'Hadir';
      row.querySelectorAll('[data-status]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          st.statusPerSiswa[sid] = btn.getAttribute('data-status');
          row.querySelectorAll('[data-status]').forEach(function (b) {
            b.classList.toggle('active', b === btn);
          });
        });
      });
    });

    var terapkan = root.querySelector('#abs-terapkan');
    if (terapkan) {
      terapkan.addEventListener('click', function () {
        var value = root.querySelector('#abs-status-default').value;
        st.siswaIds.forEach(function (sid) {
          st.statusPerSiswa[sid] = value;
        });
        root.querySelectorAll('[data-abs-row]').forEach(function (row) {
          var sid = row.getAttribute('data-abs-row');
          row.querySelectorAll('[data-status]').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-status') === st.statusPerSiswa[sid]);
          });
        });
        Utils.toast('Status "' + value + '" diterapkan ke semua siswa terpilih.', 'success');
      });
    }

    var jamMulai = root.querySelector('#abs-jam-mulai');
    var jamSelesai = root.querySelector('#abs-jam-selesai');
    var alasan = root.querySelector('#abs-alasan');
    var catatan = root.querySelector('#abs-catatan');
    if (jamMulai) jamMulai.addEventListener('change', function (e) { st.jam_mulai = e.target.value; });
    if (jamSelesai) jamSelesai.addEventListener('change', function (e) { st.jam_selesai = e.target.value; });
    if (alasan) alasan.addEventListener('input', function (e) { st.alasan = e.target.value; });
    if (catatan) catatan.addEventListener('input', function (e) { st.catatan = e.target.value; });

    var simpanBtn = root.querySelector('#abs-simpan');
    if (simpanBtn) {
      simpanBtn.addEventListener('click', UI.preventDouble(function () {
        if (!st.tanggal || !st.siswaIds.length) {
          Utils.toast('Tanggal dan minimal satu siswa wajib diisi.', 'danger');
          return;
        }
        var tersimpan = 0;
        var diperbarui = 0;
        st.siswaIds.forEach(function (sid) {
          var status = st.statusPerSiswa[sid] || 'Hadir';
          var perluAlasan = status === 'Izin' || status === 'Sakit';
          var existing = EkskulStore.findOne('attendance', function (a) {
            return a.siswa_id === sid && a.tanggal === st.tanggal;
          });
          var patch = {
            status: status,
            jam_mulai: st.jam_mulai,
            jam_selesai: st.jam_selesai,
            alasan_izin: perluAlasan ? st.alasan : '',
            catatan: st.catatan
          };
          if (existing) {
            EkskulStore.update('attendance', existing.id, patch);
            diperbarui++;
          } else {
            patch.siswa_id = sid;
            patch.tanggal = st.tanggal;
            patch.diinput_oleh = session().userId || '';
            EkskulStore.insert('attendance', patch);
            tersimpan++;
          }
        });
        Utils.toast('Absensi tersimpan: ' + tersimpan + ' baru, ' + diperbarui + ' diperbarui.', 'success');
        state.jurnal.tawarJurnal = true;
        pageAbsensi(root);
      }));
    }

    root.querySelectorAll('[data-edit-absensi]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var a = EkskulStore.find('attendance', btn.getAttribute('data-edit-absensi'));
        if (!a) return;
        var s = EkskulStore.find('students', a.siswa_id);
        st.tanggal = a.tanggal;
        st.sekolah_id = s ? s.sekolah_id : '';
        st.siswaIds = [a.siswa_id];
        st.statusPerSiswa = {};
        st.statusPerSiswa[a.siswa_id] = a.status;
        st.jam_mulai = a.jam_mulai || '16:00';
        st.jam_selesai = a.jam_selesai || '18:00';
        st.alasan = a.alasan_izin || '';
        st.catatan = a.catatan || '';
        pageAbsensi(root);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    root.querySelectorAll('[data-hapus-absensi]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus catatan absensi ini?', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('attendance', btn.getAttribute('data-hapus-absensi'));
          Utils.toast('Absensi dihapus.', 'success');
          pageAbsensi(root);
        });
      });
    });
  }

  /* =====================  PERTANDINGAN (SUPERADMIN)  ===================== */

  function skorSetsHtml(sets) {
    var host = document.getElementById('skor-sets');
    if (!host) return;
    host.innerHTML = (sets && sets.length ? sets : ['']).map(function (s, i) {
      return '<div class="set-input-row">' +
        '<input class="input" type="text" inputmode="numeric" data-set-input placeholder="contoh: 21-18" value="' + Utils.esc(s) + '">' +
        '<button type="button" class="icon-btn" data-hapus-set aria-label="Hapus set">' + UI.icon('trash', 18) + '</button>' +
        '</div>';
    }).join('');
    host.querySelectorAll('[data-hapus-set]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rows = host.querySelectorAll('.set-input-row');
        if (rows.length <= 1) {
          Utils.toast('Minimal satu set skor.', 'info');
          return;
        }
        btn.closest('.set-input-row').parentNode.removeChild(btn.closest('.set-input-row'));
      });
    });
  }

  function pagePertandingan(root) {
    if (isPelatih()) {
      return pagePertandinganPelatih(root);
    }
    if (!isSuperadmin()) {
      return pagePertandinganView(root);
    }
    var editing = state.pertandingan.editId ? EkskulStore.find('matches', state.pertandingan.editId) : null;
    var kategoriList = EkskulData.categories();
    var siswaList = scopedStudents();

    var html = UI.pageHeader('Result Pertandingan', 'Catat hasil pertandingan siswa/siswi beserta skor per set.') +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('trophy', 22) + (editing ? 'Edit Result Pertandingan' : 'Tambah Result Pertandingan') + '</div>' +
      '<div class="form-grid cols-2">' +
      '<div class="field"><label class="label" for="ptd-nomor">Nomor Pertandingan <span class="req">*</span></label>' +
      '<input class="input" type="text" id="ptd-nomor" placeholder="contoh: T-01" value="' + Utils.esc(editing ? editing.nomor : '') + '"></div>' +
      '<div class="field"><label class="label" for="ptd-tanggal">Tanggal Pertandingan <span class="req">*</span></label>' +
      '<input class="input" type="date" id="ptd-tanggal" value="' + Utils.esc(editing ? editing.tanggal : Utils.todayISO()) + '"></div>' +
      '<div class="field"><label class="label" for="ptd-turnamen">Turnamen <span class="req">*</span></label>' +
      '<input class="input" type="text" id="ptd-turnamen" placeholder="contoh: Kejuaraan Pelajar Surabaya" value="' + Utils.esc(editing ? editing.turnamen : '') + '"></div>' +
      '<div class="field"><label class="label" for="ptd-kategori">Kategori Pertandingan <span class="req">*</span></label>' +
      '<select class="input" id="ptd-kategori">' +
      '<option value="">-- Pilih kategori --</option>' +
      kategoriList.map(function (k) {
        return '<option value="' + Utils.esc(k.nama) + '"' + (editing && editing.kategori === k.nama ? ' selected' : '') + '>' + Utils.esc(k.nama) + '</option>';
      }).join('') +
      '</select>' +
      '<button type="button" class="btn btn-sm btn-secondary mt-1" id="ptd-tambah-kategori">' + UI.icon('plus', 16) + 'Tambah Kategori</button></div>' +
      '<div class="field"><label class="label" for="ptd-lawan">Lawan <span class="req">*</span></label>' +
      '<input class="input" type="text" id="ptd-lawan" placeholder="Nama lawan / sekolah lawan" value="' + Utils.esc(editing ? editing.lawan : '') + '"></div>' +
      '<div class="field"><label class="label">Hasil <span class="req">*</span></label>' +
      '<select class="input" id="ptd-hasil">' +
      EkskulConfig.HASIL.map(function (h) {
        return '<option value="' + Utils.esc(h) + '"' + (editing && editing.hasil === h ? ' selected' : '') + '>' + Utils.esc(h) + '</option>';
      }).join('') +
      '</select></div>' +
      '</div>' +
      '<div class="field"><label class="label">Atlet (Siswa/Siswi) <span class="req">*</span></label>' +
      '<p class="hint-kecil">Pilih satu siswa untuk tunggal, atau dua siswa untuk ganda.</p>' +
      EkskulUI.pickerHtml({ id: 'ptd-siswa', siswa: siswaList, selected: editing ? editing.siswa_ids : [], label: 'Pilih atlet' }) +
      '</div>' +
      '<div class="field"><label class="label">Skor per Set <span class="req">*</span></label>' +
      '<div id="skor-sets"></div>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="ptd-tambah-set">' + UI.icon('plus', 16) + 'Tambah Set</button>' +
      '<div class="help">Format angka-angka, misalnya 21-18.</div>' +
      '<div class="field-error" id="ptd-skor-error"></div></div>' +
      '<div class="field"><label class="label" for="ptd-catatan">Catatan (opsional)</label>' +
      '<textarea class="input" id="ptd-catatan" rows="2">' + Utils.esc(editing ? (editing.catatan || '') : '') + '</textarea></div>' +
      '<button type="button" class="btn btn-block" id="ptd-simpan">' + UI.icon('save', 18) +
      (editing ? 'Perbarui Result' : 'Simpan Result') + '</button>' +
      (editing ? '<button type="button" class="btn btn-ghost btn-block mt-1" id="ptd-batal">Batalkan Edit</button>' : '') +
      '</div>';

    // Daftar result + filter
    var f = state.filterPertandingan;
    var siswaScope = scopedStudents();
    var siswaIdSet = {};
    siswaScope.forEach(function (s) {
      siswaIdSet[s.id] = true;
    });
    var daftar = EkskulStore.all('matches').filter(function (m) {
      if (f.dari && m.tanggal < f.dari) return false;
      if (f.sampai && m.tanggal > f.sampai) return false;
      if (f.turnamen && String(m.turnamen).toLowerCase().indexOf(f.turnamen.toLowerCase()) === -1) return false;
      if (f.siswa_id) {
        return (m.siswa_ids || []).indexOf(f.siswa_id) !== -1;
      }
      if (!isSuperadmin()) {
        return (m.siswa_ids || []).some(function (id) {
          return siswaIdSet[id];
        });
      }
      return true;
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });

    var rows = daftar.map(function (m) {
      var atlet = (m.siswa_ids || []).map(function (id) {
        var s = EkskulStore.find('students', id);
        return s ? s.nama : '-';
      }).join(' & ');
      return '<td>' + Utils.esc(m.nomor) + '</td>' +
        '<td>' + Utils.esc(Utils.fmtDate(m.tanggal)) + '</td>' +
        '<td>' + Utils.esc(m.turnamen) + '</td>' +
        '<td>' + Utils.esc(m.kategori) + '</td>' +
        '<td>' + Utils.esc(m.lawan) + '</td>' +
        '<td class="align-center">' + UI.statusBadge(m.hasil) + '</td>' +
        '<td>' + Utils.esc(atlet) +
        (m.diinput_peran === 'pelatih' ? '<div class="small tanda-pelatih">Diinput oleh Pelatih ' + Utils.esc(m.diinput_nama || '-') + '</div>' : '') + '</td>' +
        '<td>' + (m.skor_sets || []).map(function (s) {
          return '<span class="set-skor">' + Utils.esc(s) + '</span>';
        }).join('') + '</td>' +
        '<td class="align-right">' +
        '<button type="button" class="btn btn-sm btn-secondary" data-edit-match="' + Utils.esc(m.id) + '">Edit</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-hapus-match="' + Utils.esc(m.id) + '">Hapus</button>' +
        '</td>';
    });

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('trophy', 22) + 'Daftar Result Pertandingan</div>' +
      '<div class="filter-ekskul cols-4 mb-2">' +
      '<div class="field"><label class="label" for="ptd-f-siswa">Siswa</label>' +
      '<select class="input" id="ptd-f-siswa" data-filter="siswa_id">' + siswaOptions(siswaScope, f.siswa_id) + '</select></div>' +
      '<div class="field"><label class="label" for="ptd-f-turnamen">Turnamen</label>' +
      '<input class="input" type="search" id="ptd-f-turnamen" data-filter="turnamen" placeholder="Cari turnamen..." value="' + Utils.esc(f.turnamen) + '"></div>' +
      periodeHtml('ptd-f', f.dari, f.sampai) +
      '</div>' +
      UI.table([
        { label: 'No.' }, { label: 'Tanggal' }, { label: 'Turnamen' }, { label: 'Kategori' },
        { label: 'Lawan' }, { label: 'Hasil', align: 'center' }, { label: 'Atlet' }, { label: 'Skor' },
        { label: 'Aksi', align: 'right' }
      ], rows, { empty: 'Belum ada result pertandingan.' }) +
      '</div>';

    root.innerHTML = html;

    var picker = EkskulUI.bindPicker('ptd-siswa', null);
    skorSetsHtml(editing ? (editing.skor_sets || []) : ['']);
    var tambahSet = root.querySelector('#ptd-tambah-set');
    tambahSet.addEventListener('click', function () {
      var host = root.querySelector('#skor-sets');
      var row = document.createElement('div');
      row.className = 'set-input-row';
      row.innerHTML = '<input class="input" type="text" inputmode="numeric" data-set-input placeholder="contoh: 21-18">' +
        '<button type="button" class="icon-btn" data-hapus-set aria-label="Hapus set">' + UI.icon('trash', 18) + '</button>';
      host.appendChild(row);
      row.querySelector('[data-hapus-set]').addEventListener('click', function () {
        if (host.querySelectorAll('.set-input-row').length <= 1) {
          Utils.toast('Minimal satu set skor.', 'info');
          return;
        }
        row.parentNode.removeChild(row);
      });
      row.querySelector('input').focus();
    });

    root.querySelector('#ptd-tambah-kategori').addEventListener('click', function () {
      var nama = window.prompt('Nama kategori baru (misalnya: Ganda Campuran U15):');
      if (!nama || !nama.trim()) return;
      nama = nama.trim();
      var ada = EkskulStore.findOne('categories', function (c) {
        return c.nama.toLowerCase() === nama.toLowerCase();
      });
      if (ada) {
        Utils.toast('Kategori sudah ada.', 'danger');
        return;
      }
      EkskulStore.insert('categories', { nama: nama, aktif: true });
      Utils.toast('Kategori "' + nama + '" ditambahkan.', 'success');
      pagePertandingan(root);
    });

    var batal = root.querySelector('#ptd-batal');
    if (batal) {
      batal.addEventListener('click', function () {
        state.pertandingan.editId = null;
        pagePertandingan(root);
      });
    }

    root.querySelector('#ptd-simpan').addEventListener('click', UI.preventDouble(function () {
      var nomor = root.querySelector('#ptd-nomor').value.trim();
      var tanggal = root.querySelector('#ptd-tanggal').value;
      var turnamen = root.querySelector('#ptd-turnamen').value.trim();
      var kategori = root.querySelector('#ptd-kategori').value;
      var lawan = root.querySelector('#ptd-lawan').value.trim();
      var hasil = root.querySelector('#ptd-hasil').value;
      var catatan = root.querySelector('#ptd-catatan').value.trim();
      var siswaIds = picker.getSelected();
      var skorErr = root.querySelector('#ptd-skor-error');
      skorErr.textContent = '';

      if (!nomor || !tanggal || !turnamen || !kategori || !lawan) {
        Utils.toast('Semua kolom wajib diisi.', 'danger');
        return;
      }
      if (!siswaIds.length) {
        Utils.toast('Pilih minimal satu atlet (siswa).', 'danger');
        return;
      }
      var sets = [];
      var inputs = root.querySelectorAll('[data-set-input]');
      for (var i = 0; i < inputs.length; i++) {
        var val = inputs[i].value.trim();
        if (!val) continue;
        if (!Utils.isSkorValid(val)) {
          skorErr.textContent = 'Format skor set harus angka-angka, contoh: 21-18.';
          inputs[i].focus();
          return;
        }
        sets.push(val.replace(/\s+/g, ''));
      }
      if (!sets.length) {
        skorErr.textContent = 'Isi minimal satu set skor.';
        return;
      }

      var payload = {
        nomor: nomor,
        tanggal: tanggal,
        turnamen: turnamen,
        kategori: kategori,
        lawan: lawan,
        hasil: hasil,
        siswa_ids: siswaIds,
        skor_sets: sets,
        catatan: catatan
      };

      if (state.pertandingan.editId) {
        EkskulStore.update('matches', state.pertandingan.editId, payload);
        Utils.toast('Result pertandingan diperbarui.', 'success');
        state.pertandingan.editId = null;
      } else {
        EkskulStore.insert('matches', payload);
        Utils.toast('Result pertandingan tersimpan.', 'success');
      }
      pagePertandingan(root);
    }));

    root.querySelectorAll('[data-edit-match]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.pertandingan.editId = btn.getAttribute('data-edit-match');
        pagePertandingan(root);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    root.querySelectorAll('[data-hapus-match]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus result pertandingan ini?', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('matches', btn.getAttribute('data-hapus-match'));
          Utils.toast('Result pertandingan dihapus.', 'success');
          pagePertandingan(root);
        });
      });
    });

    var filterHost = root.querySelector('.filter-ekskul');
    if (filterHost) {
      bindFilter(filterHost, function (key, value) {
        f[key] = value;
        pagePertandingan(root);
      });
    }
  }

  /* =====================  PENGGUNA (SUPERADMIN)  ===================== */

  // Render ulang halaman pemakai tab/modal bersama (Pengguna / Pengaturan).
  function refreshAktif(root) {
    var fn = renderUlang || pagePengguna;
    fn(root);
  }

  function pagePengguna(root) {
    // Bila dipanggil dari halaman Pengaturan, renderUlang sudah di-set oleh
    // pagePengaturan sehingga tombol/tabel yang sama kembali ke sana.
    renderUlang = null;
    if (!isSuperadmin()) {
      root.innerHTML = UI.pageHeader('Pengguna', 'Menu ini hanya untuk Superadmin.') +
        '<div class="card">' + UI.emptyState('Anda tidak memiliki akses ke menu ini.', 'alert') + '</div>';
      return;
    }
    var tab = state.penggunaTab;
    var html = UI.pageHeader('Pengguna', 'Kelola sekolah, guru sekolah, pelatih ekskul, dan siswa/siswi.',
      '<button type="button" class="btn btn-secondary" data-perbaiki-semua-akun>' +
      UI.icon('key', 18) + ' Perbaiki semua akun yang belum siap</button>') +
      UI.tabs([
        { id: 'sekolah', label: 'Sekolah' },
        { id: 'guru', label: 'Guru Sekolah' },
        { id: 'pelatih', label: 'Pelatih Ekskul' },
        { id: 'siswa', label: 'Siswa/Siswi' }
      ], tab);

    if (tab === 'sekolah') html += tabSekolah();
    else if (tab === 'guru') html += tabGuru();
    else if (tab === 'pelatih') html += tabPelatih();
    else html += tabSiswa();

    root.innerHTML = html;

    root.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.penggunaTab = btn.getAttribute('data-tab');
        refreshAktif(root);
      });
    });

    var perbaikiSemua = root.querySelector('[data-perbaiki-semua-akun]');
    if (perbaikiSemua) perbaikiSemua.addEventListener('click', function () {
      var peta = [
        { collection: 'schools', label: 'Sekolah' },
        { collection: 'teachers', label: 'Guru' },
        { collection: 'coaches', label: 'Pelatih' },
        { collection: 'students', label: 'Siswa' }
      ];
      var target = [];
      peta.forEach(function (p) {
        EkskulStore.all(p.collection).forEach(function (rec) {
          var st = statusAkunLoginEks(rec);
          if (st.kunci === 'belum' && rec.username) {
            target.push({ collection: p.collection, id: rec.id, label: p.label, rec: rec });
          }
        });
      });
      if (!target.length) {
        Utils.toast('Semua akun sudah siap login.', 'info');
        return;
      }
      UI.confirmDialog('Buat / perbaiki akun login untuk ' + target.length +
        ' pengguna yang belum siap? Kata sandi sementara akan ditampilkan setelah selesai.', 'Perbaiki Akun')
        .then(function (ok) {
          if (!ok) return;
          perbaikiSemua.disabled = true;
          perbaikiSemua.textContent = 'Memproses...';
          var hasil = [];
          var janji = Promise.resolve();
          target.forEach(function (t) {
            janji = janji.then(function () {
              var sandi = AkunAuth.sandiSementara();
              return EkskulAuth.aktifkanAkun(t.collection, t.id, sandi, null, { sandiSementara: true })
                .then(function (r) {
                  if (r && r.dibuat) {
                    hasil.push({
                      nama: t.rec.nama || t.rec.username,
                      username: t.rec.username,
                      role: t.label,
                      sandi: sandi
                    });
                  }
                }, function (err) {
                  console.warn('Gagal memperbaiki akun', t.rec.username, '-', err && err.message);
                });
            });
          });
          janji.then(function () {
            perbaikiSemua.disabled = false;
            perbaikiSemua.innerHTML = UI.icon('key', 18) + ' Perbaiki semua akun yang belum siap';
            refreshAktif(root);
            if (hasil.length) tampilkanSementara(hasil);
            else Utils.toast('Tidak ada akun baru yang dibuat (semuanya sudah punya akun login).', 'success');
          });
        });
    });

    if (tab === 'sekolah') bindTabSekolah(root);
    else if (tab === 'guru') bindTabGuru(root);
    else if (tab === 'pelatih') bindTabPelatih(root);
    else bindTabSiswa(root);
  }

  function tabSekolah() {
    var rows = EkskulStore.all('schools').map(function (s) {
      var tone = s.status === 'aktif' ? 'ok' : s.status === 'menunggu' ? 'warn' : s.status === 'ditolak' ? 'danger' : 'muted';
      var label = s.status === 'aktif' ? 'Aktif' : s.status === 'menunggu' ? 'Menunggu' : s.status === 'ditolak' ? 'Ditolak' : 'Nonaktif';
      var st = statusAkunLoginEks(s);
      return '<td><b>' + Utils.esc(s.nama) + '</b><div class="small muted">' + Utils.esc(s.alamat || '-') + '</div></td>' +
        '<td>' + Utils.esc(s.username || '-') + '</td>' +
        '<td class="align-center">' + UI.badge(label, tone) + '</td>' +
        '<td class="align-center">' + UI.badge(st.label, st.warna) + '</td>' +
        '<td class="align-right">' +
        (s.status === 'menunggu'
          ? '<button type="button" class="btn btn-sm btn-secondary" data-setujui="' + Utils.esc(s.id) + '">Setujui</button> ' +
          '<button type="button" class="btn btn-sm btn-danger" data-tolak="' + Utils.esc(s.id) + '">Tolak</button> '
          : '') +
        '<button type="button" class="btn btn-sm btn-secondary" data-edit-sekolah="' + Utils.esc(s.id) + '">Edit</button> ' +
        (st.kunci === 'siap' ? '' :
          '<button type="button" class="btn btn-sm btn-primary" data-buat-akun-sekolah="' + Utils.esc(s.id) + '">Buat / Perbaiki Akun</button> ') +
        '<button type="button" class="btn btn-sm btn-secondary" data-toggle-sekolah="' + Utils.esc(s.id) + '">' +
        (s.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan') + '</button> ' +
        '<button type="button" class="btn btn-sm btn-secondary" data-reset-sekolah="' + Utils.esc(s.id) + '">Reset Kata Sandi</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-hapus-sekolah="' + Utils.esc(s.id) + '">Hapus</button>' +
        '</td>';
    });

    return '<div class="card mt-2">' +
      '<div class="page-head"><div><h2 class="page-title">Daftar Sekolah</h2>' +
      '<p class="page-subtitle">Pendaftaran sekolah berstatus "Menunggu" sampai disetujui.</p></div>' +
      '<div class="page-actions"><button type="button" class="btn" data-tambah-sekolah>' + UI.icon('plus', 18) + 'Tambah Sekolah</button></div></div>' +
      UI.table([{ label: 'Sekolah' }, { label: 'Nama Pengguna' }, { label: 'Status', align: 'center' },
        { label: 'Status Akun Login', align: 'center' }, { label: 'Aksi', align: 'right' }],
        rows, { empty: 'Belum ada sekolah terdaftar.' }) +
      '</div>';
  }

  function bindTabSekolah(root) {
    root.querySelectorAll('[data-setujui]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        // Persetujuan sekaligus menyiapkan akun login Supabase Auth-nya.
        setujuiDenganAkun('schools', btn.getAttribute('data-setujui'), function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-buat-akun-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        perbaikiAkunEks('schools', btn.getAttribute('data-buat-akun-sekolah'), function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-tolak]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Tolak pendaftaran sekolah ini?', 'Konfirmasi Penolakan').then(function (ok) {
          if (!ok) return;
          EkskulStore.update('schools', btn.getAttribute('data-tolak'), { status: 'ditolak' });
          Utils.toast('Pendaftaran sekolah ditolak.', 'success');
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-toggle-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var s = EkskulStore.find('schools', btn.getAttribute('data-toggle-sekolah'));
        if (!s) return;
        EkskulStore.update('schools', s.id, { status: s.status === 'aktif' ? 'nonaktif' : 'aktif' });
        Utils.toast('Status sekolah diperbarui.', 'success');
        refreshAktif(root);
      });
    });
    root.querySelectorAll('[data-edit-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var s = EkskulStore.find('schools', btn.getAttribute('data-edit-sekolah'));
        if (!s) return;
        modalEditSekolah(s, function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-reset-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalResetPassword('schools', btn.getAttribute('data-reset-sekolah'), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-hapus-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-hapus-sekolah');
        var nama = EkskulData.namaSekolah(id);
        UI.confirmDialog('Hapus sekolah "' + nama + '" beserta seluruh data siswa, penilaian, absensi, dan result miliknya?', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.removeWhere('students', function (st) {
            return st.sekolah_id === id;
          });
          EkskulStore.removeWhere('teachers', function (t) {
            return t.sekolah_id === id;
          });
          EkskulStore.remove('schools', id);
          Utils.toast('Sekolah dihapus.', 'success');
          refreshAktif(root);
        });
      });
    });
    var tambah = root.querySelector('[data-tambah-sekolah]');
    if (tambah) {
      tambah.addEventListener('click', function () {
        modalFormSekolah(null, function () { refreshAktif(root); });
      });
    }
  }

  function modalEditSekolah(s, onDone) {
    var body = '<div class="field"><label class="label" for="sk-nama">Nama Sekolah</label>' +
      '<input class="input" type="text" id="sk-nama" value="' + Utils.esc(s.nama) + '"></div>' +
      '<div class="field"><label class="label" for="sk-alamat">Alamat Sekolah</label>' +
      '<input class="input" type="text" id="sk-alamat" value="' + Utils.esc(s.alamat || '') + '"></div>';
    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-edit-sekolah', 'Edit Sekolah', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-edit-sekolah">Batal</button>' +
      '<button type="button" class="btn" id="sk-simpan">Simpan</button>');
    UI.openModal('modal-edit-sekolah');
    host.querySelector('#sk-simpan').addEventListener('click', UI.preventDouble(function () {
      var nama = host.querySelector('#sk-nama').value.trim();
      var alamat = host.querySelector('#sk-alamat').value.trim();
      if (!nama) {
        Utils.toast('Nama sekolah wajib diisi.', 'danger');
        return;
      }
      EkskulStore.update('schools', s.id, { nama: nama, alamat: alamat });
      Utils.toast('Data sekolah diperbarui.', 'success');
      UI.closeModal('modal-edit-sekolah');
      if (onDone) onDone();
    }));
  }

  function modalFormSekolah(existing, onDone) {
    var body = '<div class="field"><label class="label" for="sk2-nama">Nama Sekolah <span class="req">*</span></label>' +
      '<input class="input" type="text" id="sk2-nama" value="' + Utils.esc(existing ? existing.nama : '') + '"></div>' +
      '<div class="field"><label class="label" for="sk2-alamat">Alamat Sekolah</label>' +
      '<input class="input" type="text" id="sk2-alamat" value="' + Utils.esc(existing ? (existing.alamat || '') : '') + '"></div>' +
      '<div class="field"><label class="label" for="sk2-username">Nama Pengguna <span class="req">*</span></label>' +
      '<input class="input" type="text" id="sk2-username" autocomplete="off" value="' + Utils.esc(existing ? existing.username : '') + '"></div>' +
      (existing ? '' :
        '<div class="field"><label class="label" for="sk2-password">Kata Sandi <span class="req">*</span></label>' +
        '<div class="pw-wrap"><input class="input" type="password" id="sk2-password" autocomplete="new-password">' +
        '<button type="button" class="pw-toggle" data-pw-toggle="sk2-password">Lihat</button></div>' +
        '<div class="help">Minimal 6 karakter.</div></div>') +
      '<div class="field-error" id="sk2-error"></div>';
    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-form-sekolah', existing ? 'Edit Akun Sekolah' : 'Tambah Sekolah', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-form-sekolah">Batal</button>' +
      '<button type="button" class="btn" id="sk2-simpan">Simpan</button>');
    UI.openModal('modal-form-sekolah');
    bindPwToggle(host);

    host.querySelector('#sk2-simpan').addEventListener('click', UI.preventDouble(function () {
      var nama = host.querySelector('#sk2-nama').value.trim();
      var alamat = host.querySelector('#sk2-alamat').value.trim();
      var username = host.querySelector('#sk2-username').value.trim();
      var err = host.querySelector('#sk2-error');
      err.textContent = '';
      if (!nama || !username) {
        err.textContent = 'Nama sekolah dan nama pengguna wajib diisi.';
        return;
      }
      if (!existing) {
        var password = host.querySelector('#sk2-password').value;
        if (password.length < 6) {
          err.textContent = 'Kata sandi minimal 6 karakter.';
          return;
        }
        if (EkskulData.usernameTaken(username)) {
          err.textContent = 'Nama pengguna sudah dipakai.';
          return;
        }
        // Record sekolah dibuat lebih dulu (perlu id untuk menautkan akun),
        // lalu akun login Supabase Auth-nya dibuat. Bila pembuatan akun gagal,
        // record ikut dibatalkan agar tidak ada data setengah jadi.
        var rekamSekolah = EkskulStore.insert('schools', {
          nama: nama, alamat: alamat,
          username: EkskulAuth.normalizeUsername(username),
          status: 'aktif'
        });
        EkskulAuth.terapkanSandi('schools', rekamSekolah.id, password).then(function () {
          Utils.toast('Sekolah ditambahkan dan langsung aktif.', 'success');
          UI.closeModal('modal-form-sekolah');
          if (onDone) onDone();
        }).catch(function (e) {
          EkskulStore.remove('schools', rekamSekolah.id);
          err.textContent = (e && e.message) || 'Gagal membuat akun login sekolah.';
        });
      } else {
        if (EkskulAuth.normalizeUsername(username) !== existing.username && EkskulData.usernameTaken(username)) {
          err.textContent = 'Nama pengguna sudah dipakai.';
          return;
        }
        EkskulStore.update('schools', existing.id, {
          nama: nama, alamat: alamat,
          username: EkskulAuth.normalizeUsername(username)
        });
        Utils.toast('Sekolah diperbarui.', 'success');
        UI.closeModal('modal-form-sekolah');
        if (onDone) onDone();
      }
    }));
  }

  function tabGuru() {
    var rows = EkskulStore.all('teachers').map(function (t) {
      var statusTampil = t.status === 'menunggu'
        ? UI.badge('Menunggu Persetujuan', 'warn')
        : t.status === 'ditolak'
          ? UI.badge('Ditolak', 'danger')
          : t.status === 'nonaktif' ? UI.badge('Nonaktif', 'muted') : UI.badge('Aktif', 'ok');
      var st = statusAkunLoginEks(t);
      return '<td><b>' + Utils.esc(t.nama) + '</b>' + (t.no_hp ? '<div class="small muted">' + Utils.esc(t.no_hp) + '</div>' : '') + '</td>' +
        '<td>' + Utils.esc(EkskulData.namaSekolah(t.sekolah_id)) + '</td>' +
        '<td>' + Utils.esc(t.username || '-') + '</td>' +
        '<td class="align-center">' + statusTampil + '</td>' +
        '<td class="align-center">' + UI.badge(st.label, st.warna) + '</td>' +
        '<td class="align-right">' +
        (t.status === 'menunggu'
          ? '<button type="button" class="btn btn-sm btn-secondary" data-setujui-guru="' + Utils.esc(t.id) + '">Setujui</button> ' +
          '<button type="button" class="btn btn-sm btn-danger" data-tolak-guru="' + Utils.esc(t.id) + '">Tolak</button> '
          : '') +
        '<button type="button" class="btn btn-sm btn-secondary" data-edit-guru="' + Utils.esc(t.id) + '">Edit</button> ' +
        (st.kunci === 'siap' ? '' :
          '<button type="button" class="btn btn-sm btn-primary" data-buat-akun-guru="' + Utils.esc(t.id) + '">Buat / Perbaiki Akun</button> ') +
        '<button type="button" class="btn btn-sm btn-secondary" data-toggle-guru="' + Utils.esc(t.id) + '">' +
        (t.status === 'nonaktif' ? 'Aktifkan' : 'Nonaktifkan') + '</button> ' +
        '<button type="button" class="btn btn-sm btn-secondary" data-reset-guru="' + Utils.esc(t.id) + '">Reset Kata Sandi</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-hapus-guru="' + Utils.esc(t.id) + '">Hapus</button>' +
        '</td>';
    });
    return '<div class="card mt-2">' +
      '<div class="page-head"><div><h2 class="page-title">Guru Sekolah</h2>' +
      '<p class="page-subtitle">Akun guru hanya dapat melihat data sekolahnya sendiri. Pendaftaran mandiri berstatus "Menunggu Persetujuan" sampai disetujui.</p></div>' +
      '<div class="page-actions"><button type="button" class="btn" data-tambah-guru>' + UI.icon('plus', 18) + 'Tambah Guru</button></div></div>' +
      UI.table([{ label: 'Nama Guru' }, { label: 'Sekolah' }, { label: 'Nama Pengguna' }, { label: 'Status', align: 'center' },
        { label: 'Status Akun Login', align: 'center' }, { label: 'Aksi', align: 'right' }],
        rows, { empty: 'Belum ada akun guru.' }) +
      '</div>';
  }

  function bindTabGuru(root) {
    var tambah = root.querySelector('[data-tambah-guru]');
    if (tambah) tambah.addEventListener('click', function () { modalFormGuru(null, function () { refreshAktif(root); }); });
    root.querySelectorAll('[data-setujui-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        // Persetujuan sekaligus menyiapkan akun login Supabase Auth-nya.
        setujuiDenganAkun('teachers', btn.getAttribute('data-setujui-guru'), function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-buat-akun-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        perbaikiAkunEks('teachers', btn.getAttribute('data-buat-akun-guru'), function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-tolak-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Tolak pendaftaran guru ini?', 'Konfirmasi Penolakan').then(function (ok) {
          if (!ok) return;
          EkskulStore.update('teachers', btn.getAttribute('data-tolak-guru'), { status: 'ditolak' });
          Utils.toast('Pendaftaran guru ditolak.', 'success');
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-edit-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalFormGuru(EkskulStore.find('teachers', btn.getAttribute('data-edit-guru')), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-toggle-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = EkskulStore.find('teachers', btn.getAttribute('data-toggle-guru'));
        if (!t) return;
        EkskulStore.update('teachers', t.id, { status: t.status === 'nonaktif' ? 'aktif' : 'nonaktif' });
        Utils.toast('Status guru diperbarui.', 'success');
        refreshAktif(root);
      });
    });
    root.querySelectorAll('[data-reset-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalResetPassword('teachers', btn.getAttribute('data-reset-guru'), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-hapus-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus akun guru ini?', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('teachers', btn.getAttribute('data-hapus-guru'));
          Utils.toast('Akun guru dihapus.', 'success');
          refreshAktif(root);
        });
      });
    });
  }

  function modalFormGuru(existing, onDone, opsi) {
    opsi = opsi || {};
    var sekolahList = EkskulStore.where('schools', function (s) {
      return s.status === 'aktif' && (!opsi.sekolahIds || opsi.sekolahIds.indexOf(s.id) !== -1);
    });
    var body = '<div class="field"><label class="label" for="gr-nama">Nama Guru <span class="req">*</span></label>' +
      '<input class="input" type="text" id="gr-nama" value="' + Utils.esc(existing ? existing.nama : '') + '"></div>' +
      '<div class="field"><label class="label" for="gr-no-hp">No. HP (opsional)</label>' +
      '<input class="input" type="text" id="gr-no-hp" value="' + Utils.esc(existing ? (existing.no_hp || '') : '') + '"></div>' +
      '<div class="field"><label class="label" for="gr-sekolah">Sekolah <span class="req">*</span></label>' +
      '<select class="input" id="gr-sekolah">' +
      '<option value="">-- Pilih sekolah --</option>' +
      sekolahList.map(function (s) {
        return '<option value="' + Utils.esc(s.id) + '"' + (existing && existing.sekolah_id === s.id ? ' selected' : '') + '>' + Utils.esc(s.nama) + '</option>';
      }).join('') +
      '</select></div>' +
      '<div class="field"><label class="label" for="gr-username">Nama Pengguna <span class="req">*</span></label>' +
      '<input class="input" type="text" id="gr-username" autocomplete="off" value="' + Utils.esc(existing ? existing.username : '') + '"></div>' +
      (existing ? '' :
        '<div class="field"><label class="label" for="gr-password">Kata Sandi <span class="req">*</span></label>' +
        '<div class="pw-wrap"><input class="input" type="password" id="gr-password" autocomplete="new-password">' +
        '<button type="button" class="pw-toggle" data-pw-toggle="gr-password">Lihat</button></div>' +
        '<div class="help">Minimal 6 karakter.</div></div>') +
      '<div class="field-error" id="gr-error"></div>';
    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-form-guru', existing ? 'Edit Guru Sekolah' : 'Tambah Guru Sekolah', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-form-guru">Batal</button>' +
      '<button type="button" class="btn" id="gr-simpan">Simpan</button>');
    UI.openModal('modal-form-guru');
    bindPwToggle(host);

    host.querySelector('#gr-simpan').addEventListener('click', UI.preventDouble(function () {
      var nama = host.querySelector('#gr-nama').value.trim();
      var noHp = host.querySelector('#gr-no-hp').value.trim();
      var sekolahId = host.querySelector('#gr-sekolah').value;
      var username = host.querySelector('#gr-username').value.trim();
      var err = host.querySelector('#gr-error');
      err.textContent = '';
      if (!nama || !sekolahId || !username) {
        err.textContent = 'Semua kolom wajib diisi.';
        return;
      }
      if (opsi.sekolahIds && opsi.sekolahIds.indexOf(sekolahId) === -1) {
        err.textContent = 'Sekolah di luar tautan Anda tidak dapat dipilih.';
        return;
      }
      if (!existing) {
        var password = host.querySelector('#gr-password').value;
        if (password.length < 6) {
          err.textContent = 'Kata sandi minimal 6 karakter.';
          return;
        }
        if (EkskulData.usernameTaken(username)) {
          err.textContent = 'Nama pengguna sudah dipakai.';
          return;
        }
        // Record guru dibuat lebih dulu (perlu id untuk menautkan akun), lalu
        // akun login Supabase Auth-nya dibuat. Bila pembuatan akun gagal,
        // record ikut dibatalkan agar tidak ada data setengah jadi.
        var rekamGuru = EkskulStore.insert('teachers', {
          nama: nama,
          no_hp: noHp,
          sekolah_id: sekolahId,
          username: EkskulAuth.normalizeUsername(username),
          status: 'aktif'
        });
        EkskulAuth.terapkanSandi('teachers', rekamGuru.id, password).then(function () {
          EkskulData.catatAktivitas('Tambah guru', nama, 'sekolah: ' + EkskulData.namaSekolah(sekolahId));
          Utils.toast('Akun guru dibuat.', 'success');
          UI.closeModal('modal-form-guru');
          if (onDone) onDone();
        }).catch(function (e) {
          EkskulStore.remove('teachers', rekamGuru.id);
          err.textContent = (e && e.message) || 'Gagal membuat akun login guru.';
        });
      } else {
        if (EkskulData.usernameTaken(username, existing.id)) {
          err.textContent = 'Nama pengguna sudah dipakai.';
          return;
        }
        EkskulStore.update('teachers', existing.id, {
          nama: nama, no_hp: noHp, sekolah_id: sekolahId,
          username: EkskulAuth.normalizeUsername(username)
        });
        EkskulData.catatAktivitas('Edit guru', nama, 'sekolah: ' + EkskulData.namaSekolah(sekolahId));
        Utils.toast('Akun guru diperbarui.', 'success');
        UI.closeModal('modal-form-guru');
        if (onDone) onDone();
      }
    }));
  }

  function tabPelatih() {
    var rows = EkskulStore.all('coaches').map(function (c) {
      var sekolah = (c.sekolah_ids || []).map(function (id) {
        return EkskulData.namaSekolah(id);
      }).join(', ');
      var st = statusAkunLoginEks(c);
      return '<td><b>' + Utils.esc(c.nama) + '</b></td>' +
        '<td>' + Utils.esc(c.kontak || '-') + '</td>' +
        '<td>' + Utils.esc(sekolah || '-') + '</td>' +
        '<td>' + Utils.esc(c.username || '-') + '</td>' +
        '<td class="align-center">' + UI.badge(st.label, st.warna) + '</td>' +
        '<td class="align-right">' +
        '<button type="button" class="btn btn-sm" data-hak-pelatih="' + Utils.esc(c.id) + '">Hak Akses</button> ' +
        '<button type="button" class="btn btn-sm btn-secondary" data-edit-pelatih="' + Utils.esc(c.id) + '">Edit</button> ' +
        (st.kunci === 'siap' ? '' :
          '<button type="button" class="btn btn-sm btn-primary" data-buat-akun-pelatih="' + Utils.esc(c.id) + '">Buat / Perbaiki Akun</button> ') +
        (c.username
          ? '<button type="button" class="btn btn-sm btn-secondary" data-toggle-pelatih="' + Utils.esc(c.id) + '">' +
          (c.status === 'nonaktif' ? 'Aktifkan' : 'Nonaktifkan') + '</button> ' +
          '<button type="button" class="btn btn-sm btn-secondary" data-reset-pelatih="' + Utils.esc(c.id) + '">Reset Kata Sandi</button> '
          : '') +
        '<button type="button" class="btn btn-sm btn-danger" data-hapus-pelatih="' + Utils.esc(c.id) + '">Hapus</button>' +
        '</td>';
    });
    return '<div class="card mt-2">' +
      '<div class="page-head"><div><h2 class="page-title">Pelatih Ekskul</h2>' +
      '<p class="page-subtitle">Akun pelatih dapat menginput penilaian untuk sekolah yang ditautkan padanya.</p></div>' +
      '<div class="page-actions"><button type="button" class="btn" data-tambah-pelatih>' + UI.icon('plus', 18) + 'Tambah Pelatih</button></div></div>' +
      UI.table([{ label: 'Nama Pelatih' }, { label: 'Kontak' }, { label: 'Sekolah yang Dilatih' },
        { label: 'Nama Pengguna' }, { label: 'Status Akun Login', align: 'center' }, { label: 'Aksi', align: 'right' }],
        rows, { empty: 'Belum ada pelatih ekskul.' }) +
      '</div>';
  }

  function bindTabPelatih(root) {
    var tambah = root.querySelector('[data-tambah-pelatih]');
    if (tambah) tambah.addEventListener('click', function () { modalFormPelatih(null, function () { refreshAktif(root); }); });
    root.querySelectorAll('[data-hak-pelatih]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalHakAksesPelatih(EkskulStore.find('coaches', btn.getAttribute('data-hak-pelatih')), function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-edit-pelatih]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalFormPelatih(EkskulStore.find('coaches', btn.getAttribute('data-edit-pelatih')), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-toggle-pelatih]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var c = EkskulStore.find('coaches', btn.getAttribute('data-toggle-pelatih'));
        if (!c) return;
        EkskulStore.update('coaches', c.id, { status: c.status === 'nonaktif' ? 'aktif' : 'nonaktif' });
        Utils.toast('Status pelatih diperbarui.', 'success');
        refreshAktif(root);
      });
    });
    root.querySelectorAll('[data-buat-akun-pelatih]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        perbaikiAkunEks('coaches', btn.getAttribute('data-buat-akun-pelatih'), function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-reset-pelatih]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalResetPassword('coaches', btn.getAttribute('data-reset-pelatih'), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-hapus-pelatih]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus data pelatih ekskul ini? Riwayat penilaian yang diinputnya tetap tersimpan.', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('coaches', btn.getAttribute('data-hapus-pelatih'));
          Utils.toast('Pelatih dihapus.', 'success');
          refreshAktif(root);
        });
      });
    });
  }

  function modalFormPelatih(existing, onDone) {
    var sekolahList = EkskulStore.where('schools', function (s) {
      return s.status === 'aktif';
    });
    var body = '<div class="field"><label class="label" for="ch-nama">Nama Pelatih <span class="req">*</span></label>' +
      '<input class="input" type="text" id="ch-nama" value="' + Utils.esc(existing ? existing.nama : '') + '"></div>' +
      '<div class="field"><label class="label" for="ch-kontak">Kontak (No. HP / Email)</label>' +
      '<input class="input" type="text" id="ch-kontak" value="' + Utils.esc(existing ? (existing.kontak || '') : '') + '"></div>' +
      '<div class="field"><label class="label">Sekolah yang Dilatih</label>' +
      '<p class="hint-kecil">Pelatih hanya dapat melihat dan menginput data sekolah yang dipilih di sini.</p>' +
      sekolahList.map(function (s) {
        var checked = existing && (existing.sekolah_ids || []).indexOf(s.id) !== -1 ? ' checked' : '';
        return '<label class="picker-item" style="border:1px solid var(--line);border-radius:10px;margin-bottom:6px">' +
          '<input type="checkbox" data-ch-sekolah value="' + Utils.esc(s.id) + '"' + checked + '>' +
          '<span class="picker-info"><b>' + Utils.esc(s.nama) + '</b></span></label>';
      }).join('') +
      '</div>' +
      '<div class="field"><label class="label" for="ch-username">Nama Pengguna <span class="req">*</span></label>' +
      '<input class="input" type="text" id="ch-username" autocomplete="off" value="' + Utils.esc(existing ? (existing.username || '') : '') + '"></div>' +
      (existing ? '' :
        '<div class="field"><label class="label" for="ch-password">Kata Sandi <span class="req">*</span></label>' +
        '<div class="pw-wrap"><input class="input" type="password" id="ch-password" autocomplete="new-password">' +
        '<button type="button" class="pw-toggle" data-pw-toggle="ch-password">Lihat</button></div>' +
        '<div class="help">Minimal 6 karakter.</div></div>') +
      (existing && existing.username ?
        '<div class="field"><label class="label" for="ch-status">Status Akun</label>' +
        '<select class="input" id="ch-status">' +
        '<option value="aktif"' + (existing.status !== 'nonaktif' ? ' selected' : '') + '>Aktif</option>' +
        '<option value="nonaktif"' + (existing.status === 'nonaktif' ? ' selected' : '') + '>Nonaktif</option>' +
        '</select></div>' : '') +
      '<div class="field-error" id="ch-error"></div>';
    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-form-pelatih', existing ? 'Edit Pelatih Ekskul' : 'Tambah Pelatih Ekskul', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-form-pelatih">Batal</button>' +
      '<button type="button" class="btn" id="ch-simpan">Simpan</button>');
    UI.openModal('modal-form-pelatih');
    bindPwToggle(host);

    host.querySelector('#ch-simpan').addEventListener('click', UI.preventDouble(function () {
      var nama = host.querySelector('#ch-nama').value.trim();
      var kontak = host.querySelector('#ch-kontak').value.trim();
      var username = host.querySelector('#ch-username').value.trim();
      var ids = [];
      host.querySelectorAll('[data-ch-sekolah]:checked').forEach(function (box) {
        ids.push(box.value);
      });
      var err = host.querySelector('#ch-error');
      err.textContent = '';
      if (!nama) {
        err.textContent = 'Nama pelatih wajib diisi.';
        return;
      }
      if (!username) {
        err.textContent = 'Nama pengguna wajib diisi.';
        return;
      }
      if (EkskulData.usernameTaken(username, existing ? existing.id : '')) {
        err.textContent = 'Nama pengguna sudah dipakai.';
        return;
      }
      var statusEl = host.querySelector('#ch-status');
      var status = statusEl ? statusEl.value : (existing ? (existing.status || 'aktif') : 'aktif');

      function simpanDengan() {
        var payload = {
          nama: nama,
          kontak: kontak,
          sekolah_ids: ids,
          username: EkskulAuth.normalizeUsername(username),
          status: status
        };
        if (existing) {
          EkskulStore.update('coaches', existing.id, payload);
          Utils.toast('Data pelatih diperbarui.', 'success');
          UI.closeModal('modal-form-pelatih');
          if (onDone) onDone();
          return;
        }
        // Record pelatih dibuat lebih dulu (perlu id untuk menautkan akun),
        // lalu akun login Supabase Auth-nya dibuat. Bila pembuatan akun
        // gagal, record ikut dibatalkan agar tidak ada data setengah jadi.
        var rekam = EkskulStore.insert('coaches', payload);
        var tombolSimpan = host.querySelector('#ch-simpan');
        if (tombolSimpan) {
          tombolSimpan.disabled = true;
          tombolSimpan.textContent = 'Menyimpan...';
        }
        EkskulAuth.terapkanSandi('coaches', rekam.id, password).then(function () {
          Utils.toast('Pelatih ekskul ditambahkan.', 'success');
          UI.closeModal('modal-form-pelatih');
          if (onDone) onDone();
        }).catch(function (e) {
          EkskulStore.remove('coaches', rekam.id);
          if (tombolSimpan) {
            tombolSimpan.disabled = false;
            tombolSimpan.textContent = 'Simpan';
          }
          err.textContent = (e && e.message) || 'Gagal membuat akun login pelatih.';
        });
      }

      if (existing) {
        simpanDengan();
        return;
      }
      var password = host.querySelector('#ch-password').value;
      if (password.length < 6) {
        err.textContent = 'Kata sandi minimal 6 karakter.';
        return;
      }
      simpanDengan();
    }));
  }

  // Hak akses menu per akun pelatih (Superadmin). Menu yang dimatikan
  // hilang dari navigasi pelatih dan ditolak di tingkat logika.
  function modalHakAksesPelatih(c, onDone) {
    if (!c) return;
    var aktif = c.hak_akses || {};
    var body = '<p class="hint-kecil">Atur menu yang dapat dipakai pelatih <b>' + Utils.esc(c.nama) +
      '</b>. Default semua aktif. Menu yang dimatikan hilang dari navigasi pelatih dan ditolak saat diakses langsung.</p>' +
      EkskulConfig.HAK_PELATIH_KEYS.map(function (k) {
        return '<label class="switch-row">' +
          '<input type="checkbox" data-hak-key="' + Utils.esc(k) + '"' + (aktif[k] !== false ? ' checked' : '') + '>' +
          '<span>' + Utils.esc(EkskulConfig.HAK_PELATIH_LABEL[k]) + '</span></label>';
      }).join('') +
      '<div class="field-error" id="hak-error"></div>';
    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-hak-pelatih', 'Hak Akses Pelatih', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-hak-pelatih">Batal</button>' +
      '<button type="button" class="btn" id="hak-simpan">Simpan</button>');
    UI.openModal('modal-hak-pelatih');

    host.querySelector('#hak-simpan').addEventListener('click', UI.preventDouble(function () {
      var baru = {};
      host.querySelectorAll('[data-hak-key]').forEach(function (box) {
        baru[box.getAttribute('data-hak-key')] = box.checked;
      });
      EkskulStore.update('coaches', c.id, { hak_akses: baru });
      var mati = EkskulConfig.HAK_PELATIH_KEYS.filter(function (k) {
        return baru[k] === false;
      }).map(function (k) {
        return EkskulConfig.HAK_PELATIH_LABEL[k];
      });
      EkskulData.catatAktivitas('Ubah hak akses pelatih', c.nama,
        mati.length ? 'dinonaktifkan: ' + mati.join(', ') : 'semua hak aktif');
      Utils.toast('Hak akses pelatih diperbarui.', 'success');
      UI.closeModal('modal-hak-pelatih');
      if (onDone) onDone();
    }));
  }

  function tabSiswa() {
    var rows = EkskulStore.all('students').sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    }).map(function (s) {
      var punyaAkun = !!(s.username && (s.userId || s.akun_login === 'aktif' || s.password_hash));
      var st = statusAkunLoginEks(s);
      return '<td>' + Utils.esc(s.id_siswa || '-') + '</td>' +
        '<td><b>' + Utils.esc(s.nama) + '</b></td>' +
        '<td>' + Utils.esc(s.kelas) + '</td>' +
        '<td>' + Utils.esc(EkskulData.namaSekolah(s.sekolah_id)) + '</td>' +
        '<td>' + Utils.esc(s.jk || '-') + '</td>' +
        '<td class="align-center">' + Utils.esc(s.usia) + '</td>' +
        '<td>' + Utils.esc(s.username || '-') + '</td>' +
        '<td class="align-center">' + UI.badge(st.label, st.warna) + '</td>' +
        '<td class="align-right">' +
        (st.kunci === 'siap'
          ? '<button type="button" class="btn btn-sm btn-secondary" data-edit-akun-siswa="' + Utils.esc(s.id) + '">Edit Akun</button> '
          : '<button type="button" class="btn btn-sm btn-primary" data-buat-akun-siswa="' + Utils.esc(s.id) + '">Buat / Perbaiki Akun</button> ') +
        (punyaAkun
          ? '<button type="button" class="btn btn-sm btn-secondary" data-toggle-siswa="' + Utils.esc(s.id) + '">' +
          (s.status === 'nonaktif' ? 'Aktifkan' : 'Nonaktifkan') + '</button> ' +
          '<button type="button" class="btn btn-sm btn-secondary" data-reset-siswa="' + Utils.esc(s.id) + '">Reset Kata Sandi</button> '
          : '') +
        '<button type="button" class="btn btn-sm btn-secondary" data-edit-siswa="' + Utils.esc(s.id) + '">Edit / Pindah</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-hapus-siswa="' + Utils.esc(s.id) + '">Hapus</button>' +
        '</td>';
    });
    return '<div class="card mt-2">' +
      '<div class="page-head"><div><h2 class="page-title">Siswa/Siswi</h2>' +
        '<p class="page-subtitle">Siswa tanpa akun diberi status "Belum punya akun login" - Superadmin bisa membuat akun login lewat tombol Buat / Perbaiki Akun.</p></div>' +
      '<div class="page-actions"><button type="button" class="btn" data-tambah-siswa>' + UI.icon('plus', 18) + 'Tambah Siswa</button></div></div>' +
      UI.table([
        { label: 'ID' }, { label: 'Nama' }, { label: 'Kelas' }, { label: 'Sekolah' },
        { label: 'JK' }, { label: 'Usia', align: 'center' }, { label: 'Nama Pengguna' },
        { label: 'Status Akun Login', align: 'center' }, { label: 'Aksi', align: 'right' }
      ], rows, { empty: 'Belum ada siswa terdaftar.' }) +
      '</div>';
  }

  function bindTabSiswa(root) {
    var tambah = root.querySelector('[data-tambah-siswa]');
    if (tambah) tambah.addEventListener('click', function () { modalFormSiswa(null, function () { refreshAktif(root); }); });
    root.querySelectorAll('[data-edit-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalFormSiswa(EkskulStore.find('students', btn.getAttribute('data-edit-siswa')), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-buat-akun-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalAkunSiswa(EkskulStore.find('students', btn.getAttribute('data-buat-akun-siswa')), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-edit-akun-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalAkunSiswa(EkskulStore.find('students', btn.getAttribute('data-edit-akun-siswa')), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-toggle-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var st = EkskulStore.find('students', btn.getAttribute('data-toggle-siswa'));
        if (!st) return;
        EkskulStore.update('students', st.id, { status: st.status === 'nonaktif' ? 'aktif' : 'nonaktif' });
        Utils.toast('Status akun siswa diperbarui.', 'success');
        refreshAktif(root);
      });
    });
    root.querySelectorAll('[data-reset-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalResetPassword('students', btn.getAttribute('data-reset-siswa'), function () { refreshAktif(root); });
      });
    });
    root.querySelectorAll('[data-hapus-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var s = EkskulStore.find('students', btn.getAttribute('data-hapus-siswa'));
        if (!s) return;
        UI.confirmDialog('Hapus siswa "' + s.nama + '" beserta seluruh penilaian, absensi, dan keterangannya di result pertandingan?', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulData.hapusDataSiswa(s.id);
          EkskulStore.removeWhere('matches', function (m) {
            return (m.siswa_ids || []).indexOf(s.id) !== -1;
          });
          EkskulStore.remove('students', s.id);
          Utils.toast('Siswa dihapus.', 'success');
          refreshAktif(root);
        });
      });
    });
  }

  // Buat / edit akun login siswa (nama pengguna + kata sandi) oleh Superadmin.
  function modalAkunSiswa(siswa, onDone) {
    if (!siswa) return;
    var baru = !siswa.username;
    // Belum punya akun Auth (atau belum ditautkan) - kata sandi wajib dibuat.
    var perluAkunBaru = !siswa.userId && siswa.akun_login !== 'aktif';
    var body = '<p class="hint-kecil">ID siswa <b>' + Utils.esc(siswa.id_siswa || '-') + '</b> juga bisa dipakai untuk masuk selain nama pengguna.</p>' +
      '<div class="field"><label class="label" for="sa-username">Nama Pengguna <span class="req">*</span></label>' +
      '<input class="input" type="text" id="sa-username" autocomplete="off" value="' + Utils.esc(baru ? '' : siswa.username) + '"></div>' +
      '<div class="field"><label class="label" for="sa-password">Kata Sandi' + (perluAkunBaru || baru ? ' <span class="req">*</span>' : '') + '</label>' +
      '<div class="pw-wrap"><input class="input" type="password" id="sa-password" autocomplete="new-password"' + (baru || perluAkunBaru ? '' : ' placeholder="Kosongkan bila tidak diganti"') + '>' +
      '<button type="button" class="pw-toggle" data-pw-toggle="sa-password">Lihat</button></div>' +
      '<div class="help">Minimal 6 karakter' + (perluAkunBaru && !baru ? '. Kosongkan untuk membuat kata sandi sementara otomatis.' : (baru ? '.' : ', atau kosongkan bila tidak ingin mengganti.')) + '</div></div>' +
      (baru
        ? '<div class="field"><label class="label" for="sa-password2">Ulangi Kata Sandi <span class="req">*</span></label>' +
        '<input class="input" type="password" id="sa-password2" autocomplete="new-password"></div>'
        : '') +
      '<div class="field-error" id="sa-error"></div>';
    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-akun-siswa', baru ? 'Buat Akun Siswa' : 'Edit Akun Siswa', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-akun-siswa">Batal</button>' +
      '<button type="button" class="btn" id="sa-simpan">Simpan</button>');
    UI.openModal('modal-akun-siswa');
    bindPwToggle(host);

    host.querySelector('#sa-simpan').addEventListener('click', UI.preventDouble(function () {
      var username = host.querySelector('#sa-username').value.trim();
      var password = host.querySelector('#sa-password').value;
      var err = host.querySelector('#sa-error');
      err.textContent = '';
      if (!username) {
        err.textContent = 'Nama pengguna wajib diisi.';
        return;
      }
      if (EkskulAuth.normalizeUsername(username) !== siswa.username && EkskulData.usernameTaken(username)) {
        err.textContent = 'Nama pengguna sudah dipakai atau tidak boleh dipakai.';
        return;
      }
      var patch = { username: EkskulAuth.normalizeUsername(username) };
      function simpan() {
        EkskulStore.update('students', siswa.id, patch);
        Utils.toast(baru ? 'Akun siswa dibuat.' : 'Akun siswa diperbarui.', 'success');
        UI.closeModal('modal-akun-siswa');
        if (onDone) onDone();
      }
      if (!password) {
        if (baru) {
          err.textContent = 'Kata sandi wajib diisi.';
          return;
        }
        if (perluAkunBaru) {
          // Akun login belum ada: buatkan kata sandi sementara otomatis
          // (ditampilkan satu kali, wajib diganti saat login pertama).
          var sandiTmp = AkunAuth.sandiSementara();
          if (baru) patch.status = 'aktif';
          var tombolTmp = host.querySelector('#sa-simpan');
          if (tombolTmp) {
            tombolTmp.disabled = true;
            tombolTmp.textContent = 'Menyimpan...';
          }
          EkskulAuth.terapkanSandi('students', siswa.id, sandiTmp, patch, { sandiSementara: true }).then(function () {
            EkskulStore.update('students', siswa.id, patch);
            UI.closeModal('modal-akun-siswa');
            if (onDone) onDone();
            tampilkanSementara([{
              nama: siswa.nama || siswa.username,
              username: patch.username || siswa.username,
              role: 'Siswa',
              sandi: sandiTmp
            }]);
          }).catch(function (e) {
            if (tombolTmp) {
              tombolTmp.disabled = false;
              tombolTmp.textContent = 'Simpan';
            }
            err.textContent = (e && e.message) || 'Gagal membuat akun login.';
          });
          return;
        }
        simpan();
        return;
      }
      if (password.length < 6) {
        err.textContent = 'Kata sandi minimal 6 karakter.';
        return;
      }
      var pass2 = host.querySelector('#sa-password2');
      if (pass2 && pass2.value !== password) {
        err.textContent = 'Ketikan kata sandi tidak sama.';
        return;
      }
      // Buat/perbarui akun login Supabase Auth + tautan data.userId, lalu
      // tulis hash lokal - satu langkah atomik. Bila gagal, tidak ada
      // perubahan yang tersimpan.
      if (baru) patch.status = 'aktif';
      var tombolSimpan = host.querySelector('#sa-simpan');
      if (tombolSimpan) {
        tombolSimpan.disabled = true;
        tombolSimpan.textContent = 'Menyimpan...';
      }
      EkskulAuth.terapkanSandi('students', siswa.id, password, patch).then(function () {
        simpan();
      }).catch(function (e) {
        if (tombolSimpan) {
          tombolSimpan.disabled = false;
          tombolSimpan.textContent = 'Simpan';
        }
        err.textContent = (e && e.message) || 'Gagal menyimpan akun login.';
      });
    }));
  }

  function modalFormSiswa(existing, onDone, opsi) {
    opsi = opsi || {};
    var sekolahList = EkskulStore.where('schools', function (s) {
      return s.status === 'aktif' && (!opsi.sekolahIds || opsi.sekolahIds.indexOf(s.id) !== -1);
    });
    var body = '<div class="form-grid cols-2">' +
      '<div class="field"><label class="label" for="sw-nama">Nama <span class="req">*</span></label>' +
      '<input class="input" type="text" id="sw-nama" value="' + Utils.esc(existing ? existing.nama : '') + '"></div>' +
      '<div class="field"><label class="label" for="sw-kelas">Kelas <span class="req">*</span></label>' +
      '<input class="input" type="text" id="sw-kelas" placeholder="contoh: 8A" value="' + Utils.esc(existing ? existing.kelas : '') + '"></div>' +
      '<div class="field"><label class="label" for="sw-jk">Jenis Kelamin <span class="req">*</span></label>' +
      '<select class="input" id="sw-jk">' +
      '<option value="">-- Pilih --</option>' +
      EkskulConfig.GENDER.map(function (g) {
        return '<option value="' + Utils.esc(g) + '"' + (existing && existing.jk === g ? ' selected' : '') + '>' + Utils.esc(g) + '</option>';
      }).join('') +
      '</select></div>' +
      '<div class="field"><label class="label" for="sw-usia">Usia <span class="req">*</span></label>' +
      '<input class="input" type="number" id="sw-usia" min="' + EkskulConfig.USIA_MIN + '" max="' + EkskulConfig.USIA_MAX + '" step="1" value="' + Utils.esc(existing ? existing.usia : '') + '"></div>' +
      '</div>' +
      '<div class="field"><label class="label" for="sw-sekolah">Sekolah <span class="req">*</span></label>' +
      '<select class="input" id="sw-sekolah">' +
      '<option value="">-- Pilih sekolah --</option>' +
      sekolahList.map(function (s) {
        return '<option value="' + Utils.esc(s.id) + '"' + (existing && existing.sekolah_id === s.id ? ' selected' : '') + '>' + Utils.esc(s.nama) + '</option>';
      }).join('') +
      '</select></div>' +
      '<div class="field-error" id="sw-error"></div>';
    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-form-siswa', existing ? 'Edit Siswa/Siswi' : 'Tambah Siswa/Siswi', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-form-siswa">Batal</button>' +
      '<button type="button" class="btn" id="sw-simpan">Simpan</button>');
    UI.openModal('modal-form-siswa');

    host.querySelector('#sw-simpan').addEventListener('click', UI.preventDouble(function () {
      var nama = host.querySelector('#sw-nama').value.trim();
      var kelas = host.querySelector('#sw-kelas').value.trim();
      var jk = host.querySelector('#sw-jk').value;
      var usia = Number(host.querySelector('#sw-usia').value);
      var sekolahId = host.querySelector('#sw-sekolah').value;
      var err = host.querySelector('#sw-error');
      err.textContent = '';
      if (!nama || !kelas || !jk || !sekolahId) {
        err.textContent = 'Semua kolom wajib diisi.';
        return;
      }
      if (opsi.sekolahIds && opsi.sekolahIds.indexOf(sekolahId) === -1) {
        err.textContent = 'Sekolah di luar tautan Anda tidak dapat dipilih.';
        return;
      }
      if (!isFinite(usia) || Math.floor(usia) !== usia || usia < EkskulConfig.USIA_MIN || usia > EkskulConfig.USIA_MAX) {
        err.textContent = 'Usia harus bilangan bulat antara ' + EkskulConfig.USIA_MIN + ' dan ' + EkskulConfig.USIA_MAX + '.';
        return;
      }
      if (existing) {
        EkskulStore.update('students', existing.id, {
          nama: nama, kelas: kelas, jk: jk, usia: usia, sekolah_id: sekolahId
        });
        EkskulData.catatAktivitas('Edit siswa', nama, (existing.id_siswa || '') + (existing.kelas !== kelas ? ' (kelas: ' + kelas + ')' : ''));
        Utils.toast('Data siswa diperbarui.', 'success');
        UI.closeModal('modal-form-siswa');
        if (onDone) onDone();
      } else {
        EkskulStore.insert('students', {
          id_siswa: EkskulStore.nextSiswaId(),
          nama: nama, kelas: kelas, jk: jk, usia: usia,
          sekolah_id: sekolahId, status: 'aktif'
        });
        EkskulData.catatAktivitas('Tambah siswa', nama, 'sekolah: ' + EkskulData.namaSekolah(sekolahId));
        Utils.toast('Siswa ditambahkan.', 'success');
        UI.closeModal('modal-form-siswa');
        if (onDone) onDone();
      }
    }));
  }

  function modalResetPassword(collection, id, onDone) {
    var host = document.getElementById('modal-host');
    var body = '<p class="hint-kecil">Masukkan kata sandi baru (minimal 6 karakter). Kata sandi disimpan dalam bentuk hash.</p>' +
      '<div class="field"><label class="label" for="rp-pass">Kata Sandi Baru <span class="req">*</span></label>' +
      '<div class="pw-wrap"><input class="input" type="password" id="rp-pass" autocomplete="new-password">' +
      '<button type="button" class="pw-toggle" data-pw-toggle="rp-pass">Lihat</button></div></div>' +
      '<div class="field"><label class="label" for="rp-pass2">Ulangi Kata Sandi <span class="req">*</span></label>' +
      '<input class="input" type="password" id="rp-pass2" autocomplete="new-password"></div>' +
      '<div class="field-error" id="rp-error"></div>';
    host.innerHTML = UI.modalShell('modal-reset-password', 'Reset Kata Sandi', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-reset-password">Batal</button>' +
      '<button type="button" class="btn" id="rp-simpan">Simpan</button>');
    UI.openModal('modal-reset-password');
    bindPwToggle(host);

    host.querySelector('#rp-simpan').addEventListener('click', UI.preventDouble(function () {
      var p1 = host.querySelector('#rp-pass').value;
      var p2 = host.querySelector('#rp-pass2').value;
      var err = host.querySelector('#rp-error');
      err.textContent = '';
      if (p1.length < 6) {
        err.textContent = 'Kata sandi minimal 6 karakter.';
        return;
      }
      if (p1 !== p2) {
        err.textContent = 'Ketikan kata sandi tidak sama.';
        return;
      }
      var item = EkskulStore.find(collection, id);
      if (!item) return;
      var tombolRp = host.querySelector('#rp-simpan');
      if (tombolRp) {
        tombolRp.disabled = true;
        tombolRp.textContent = 'Menyimpan...';
      }
      // Reset kata sandi sekaligus membuat/memperbarui akun Supabase Auth dan
      // menautkan data.userId - akun yang belum punya akun login pun langsung
      // bisa dipakai masuk setelah ini.
      EkskulAuth.terapkanSandi(collection, id, p1).then(function () {
        EkskulData.catatAktivitas('Reset kata sandi', item.nama || id, collection);
        Utils.toast('Kata sandi berhasil direset dan akun login diperbarui.', 'success');
        UI.closeModal('modal-reset-password');
        if (onDone) onDone();
      }).catch(function (e) {
        if (tombolRp) {
          tombolRp.disabled = false;
          tombolRp.textContent = 'Simpan';
        }
        err.textContent = (e && e.message) || 'Gagal menyimpan kata sandi.';
      });
    }));
  }

  function bindPwToggle(scope) {
    (scope || document).querySelectorAll('[data-pw-toggle]').forEach(function (btn) {
      if (btn.getAttribute('data-bound')) return;
      btn.setAttribute('data-bound', '1');
      btn.addEventListener('click', function () {
        var input = document.getElementById(btn.getAttribute('data-pw-toggle'));
        if (!input) return;
        if (input.type === 'password') {
          input.type = 'text';
          btn.textContent = 'Sembunyi';
        } else {
          input.type = 'password';
          btn.textContent = 'Lihat';
        }
      });
    });
  }

  /* =====================  HALAMAN VIEWER (SEKOLAH / GURU)  ============== */

  function pagePenilaianView(root) {
    var f = state.filterPenilaian;
    var s0 = session();
    var siswaList = scopedStudents();
    var dipilih;
    if (isSiswa()) {
      // Siswa/siswi selalu melihat datanya sendiri.
      dipilih = siswaList;
    } else {
      dipilih = f.siswa_id ? studentsByIds([f.siswa_id]) : siswaList;
      // Pastikan siswa yang dipilih benar-benar milik cakupan sekolah ini.
      var idsSekolah = s0.role === 'pelatih' ? (s0.sekolah_ids || []) : [s0.sekolah_id];
      dipilih = dipilih.filter(function (sx) {
        return idsSekolah.indexOf(sx.sekolah_id) !== -1;
      });
    }

    var hasil = EkskulHitung.ringkasanPenilaian(dipilih, f.dari, f.sampai);
    var tampilPenilaian = bolehTampil('penilaian');
    var tampilGrade = bolehTampil('grade');
    var tampilRincian = bolehTampil('rincian');
    var tampilTren = bolehTampil('tren');
    var tampilCatatan = bolehTampil('catatan');

    var html = UI.pageHeader(isSiswa() ? 'Penilaian Saya' : 'Penilaian Latihan',
      'Nilai ditampilkan dalam persentase (nilai / 10 x 100) beserta grade A sampai E.') +
      (isSiswa()
        ? identitasSiswaHtml()
        : '<div class="card">' +
      '<div class="card-title">' + UI.icon('search', 22) + 'Filter</div>' +
      '<div class="filter-ekskul cols-4">' +
      '<div class="field"><label class="label" for="pv-siswa">Siswa/Siswi</label>' +
      '<select class="input" id="pv-siswa" data-filter="siswa_id">' + siswaOptions(siswaList, f.siswa_id, '-- Semua siswa --') + '</select></div>' +
      '<div class="field"><label class="label" for="pv-grade">Grade</label>' +
      '<select class="input" id="pv-grade" data-filter="grade">' +
      '<option value="">-- Semua grade --</option>' +
      ['A', 'B', 'C', 'D', 'E'].map(function (h) {
        return '<option value="' + h + '"' + (f.grade === h ? ' selected' : '') + '>Grade ' + h + '</option>';
      }).join('') + '</select></div>' +
      periodeHtml('pv', f.dari, f.sampai) +
      '</div></div>');

    if (tampilPenilaian) {
      html += '<div class="card mt-2">' +
        '<div class="nilai-besar">' +
        '<div class="angka">' + (hasil.keseluruhan === null ? '-' : hasil.keseluruhan + '%') + '</div>' +
        (tampilGrade && hasil.keseluruhan_grade ? '<div class="nilai-grade">' + EkskulUI.gradeBadge(hasil.keseluruhan_grade) + '</div>' : '') +
        '<div class="ket">Persentase Keseluruhan (rata-rata Teknik, Fisik, Kedisiplinan)</div>' +
        '</div>' +
        '<h3 class="mb-1">Persentase per Kategori</h3>' +
        hasil.per_kategori.map(function (k) {
          return EkskulUI.barPercent(k.nama, k.persen, { gradeTampil: tampilGrade });
        }).join('') +
        (hasil.jumlah_penilaian ? '' : '<p class="muted small mb-0">Belum ada penilaian.</p>') +
        '</div>';
    } else {
      html += '<div class="card mt-2">' + UI.emptyState('Bagian penilaian disembunyikan oleh Superadmin.', 'alert') + '</div>';
    }

    if (tampilPenilaian && tampilRincian) {
      ['teknik', 'fisik', 'kedisiplinan'].forEach(function (kat) {
        var items = hasil.per_parameter.filter(function (p) {
          return p.kategori === kat;
        });
        if (!items.length) return;
        html += '<div class="card mt-2">' +
          '<div class="card-title">' + UI.icon('activity', 22) + EkskulConfig.KATEGORI_PARAM[kat] + '</div>' +
          items.map(function (p) {
            return EkskulUI.barPercent(p.nama + (p.aktif ? '' : ' (nonaktif)'), p.persen,
              { kosong: 'Belum ada nilai.', gradeTampil: tampilGrade });
          }).join('') +
          '</div>';
      });
    }

    if (tampilPenilaian && tampilTren) {
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('chart', 22) + 'Tren per Minggu</div>' +
        '<div class="chart-box tall"><canvas id="pv-tren"></canvas></div>' +
        (hasil.tren_mingguan.length ? '' : '<p class="muted small mb-0">Belum ada data untuk ditampilkan.</p>') +
        '</div>';
    }

    // Daftar siswa beserta persentase & grade keseluruhan (sekolah/guru),
    // dapat diurutkan dan difilter berdasarkan grade.
    if (!isSiswa() && tampilPenilaian) {
      var daftar = EkskulHitung.ringkasanPerSiswa(dipilih, f.dari, f.sampai);
      if (f.grade) {
        daftar = daftar.filter(function (row) {
          return row.grade && row.grade.huruf === f.grade;
        });
      }
      daftar.sort(function (x, y) {
        if (f.urut === 'nilai') {
          var vx = x.keseluruhan === null ? -1 : x.keseluruhan;
          var vy = y.keseluruhan === null ? -1 : y.keseluruhan;
          return vy - vx;
        }
        return String(x.siswa.nama).localeCompare(String(y.siswa.nama));
      });
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('users', 22) + 'Daftar Siswa (Persentase & Grade)</div>' +
        '<div class="flex gap-1 flex-wrap mb-2">' +
        '<button type="button" class="btn btn-sm ' + (f.urut === 'nilai' ? 'btn-secondary' : '') + '" data-urut-siswa="nama">Urut Nama</button>' +
        '<button type="button" class="btn btn-sm ' + (f.urut === 'nilai' ? '' : 'btn-secondary') + '" data-urut-siswa="nilai">Urut Nilai Tertinggi</button>' +
        '</div>' +
        UI.table([
          { label: 'Siswa' }, { label: 'Kelas' }, { label: 'Jumlah Nilai', align: 'center' },
          { label: 'Teknik', align: 'center' }, { label: 'Fisik', align: 'center' },
          { label: 'Kedisiplinan', align: 'center' }, { label: 'Keseluruhan', align: 'center' },
          { label: 'Grade', align: 'center' }
        ], daftar.map(function (row) {
          if (!row.jumlah_penilaian) {
            return '<td>' + Utils.esc(row.siswa.nama) + '</td>' +
              '<td>' + Utils.esc(row.siswa.kelas || '-') + '</td>' +
              '<td colspan="6" class="align-center muted">Belum ada penilaian</td>';
          }
          var kat = {};
          row.per_kategori.forEach(function (k) {
            kat[k.id] = k.persen;
          });
          return '<td><b>' + Utils.esc(row.siswa.nama) + '</b><div class="small muted">' + Utils.esc(row.siswa.id_siswa || '') + '</div></td>' +
            '<td>' + Utils.esc(row.siswa.kelas || '-') + '</td>' +
            '<td class="align-center">' + row.jumlah_penilaian + '</td>' +
            '<td class="align-center">' + EkskulUI.pctGrade(kat.teknik, { gradeTampil: tampilGrade }) + '</td>' +
            '<td class="align-center">' + EkskulUI.pctGrade(kat.fisik, { gradeTampil: tampilGrade }) + '</td>' +
            '<td class="align-center">' + EkskulUI.pctGrade(kat.kedisiplinan, { gradeTampil: tampilGrade }) + '</td>' +
            '<td class="align-center">' + EkskulUI.pctGrade(row.keseluruhan, { gradeTampil: tampilGrade }) + '</td>' +
            '<td class="align-center">' + (tampilGrade ? EkskulUI.gradeBadge(row.grade) : '-') + '</td>';
        }), { empty: 'Belum ada siswa pada lingkup ini.' }) +
        '</div>';
    }

    if (tampilPenilaian && tampilCatatan) {
      var catatan = EkskulHitung.catatanTerbaru(dipilih, f.dari, f.sampai, 5);
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('clipboard', 22) + 'Catatan Pelatih Terbaru</div>' +
        (catatan.length ? '<div class="list-rows">' + catatan.map(function (c) {
          return '<div class="list-row"><div class="grow"><b>' + Utils.esc(c.siswa) + '</b>' +
            '<span>' + Utils.esc(Utils.fmtDate(c.tanggal, true)) + (c.oleh ? ' - ' + Utils.esc(c.oleh) : '') + '</span>' +
            '<div class="small muted">' + Utils.esc(c.teks) + '</div></div></div>';
        }).join('') + '</div>' : '<p class="muted mb-0">Belum ada catatan pelatih.</p>') +
        '</div>';
    }

    // Riwayat penilaian
    var riwayat = [];
    dipilih.forEach(function (sx) {
      EkskulData.penilaianSiswa(sx.id, f.dari, f.sampai).forEach(function (a) {
        riwayat.push({ a: a, s: sx });
      });
    });
    riwayat.sort(function (x, y) {
      return x.a.tanggal < y.a.tanggal ? 1 : x.a.tanggal > y.a.tanggal ? -1 : 0;
    });
    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('clipboard', 22) + 'Riwayat Penilaian</div>' +
      UI.table([
        { label: 'Tanggal' }, { label: 'Siswa' }, { label: 'Rata-rata', align: 'center' }, { label: 'Grade', align: 'center' }
      ], riwayat.map(function (row) {
        var values = row.a.values || {};
        var persens = [];
        Object.keys(values).forEach(function (pid) {
          var v = Number(values[pid]);
          if (isFinite(v)) persens.push(EkskulHitung.pctNilai(v));
        });
        if (row.a.kedisiplinan !== undefined && row.a.kedisiplinan !== null && row.a.kedisiplinan !== '') {
          var kv = Number(row.a.kedisiplinan);
          if (isFinite(kv)) persens.push(EkskulHitung.pctNilai(kv));
        }
        var rataPct = EkskulHitung.bulat(EkskulHitung.rata(persens), 1);
        var g = EkskulHitung.grade(rataPct);
        return '<td>' + Utils.esc(Utils.fmtDate(row.a.tanggal)) + '</td>' +
          '<td>' + Utils.esc(row.s.nama) + '</td>' +
          '<td class="align-center">' + (rataPct === null ? '-' : EkskulUI.pctBadge(rataPct)) + '</td>' +
          '<td class="align-center">' + (tampilGrade ? EkskulUI.gradeBadge(g) : '-') + '</td>';
      }), { empty: 'Belum ada penilaian.' }) +
      '</div>';

    root.innerHTML = html;

    bindFilter(root.querySelector('.filter-ekskul'), function (key, value) {
      f[key] = value;
      pagePenilaianView(root);
    });

    root.querySelectorAll('[data-urut-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        f.urut = btn.getAttribute('data-urut-siswa');
        pagePenilaianView(root);
      });
    });

    if (tampilTren && hasil.tren_mingguan.length) {
      var canvas = root.querySelector('#pv-tren');
      if (canvas) {
        EkskulUI.drawLine(canvas,
          hasil.tren_mingguan.map(function (t) { return t.label; }),
          [{ label: 'Persentase keseluruhan (%)', data: hasil.tren_mingguan.map(function (t) { return t.persen; }), color: '#0b3d91' }],
          { min: 0, max: 100, noLegend: true, yTitle: 'Persentase (%)', xTitle: 'Minggu' });
      }
    }
  }

  function pageAbsensiView(root) {
    if (!bolehTampil('absensi')) {
      root.innerHTML = UI.pageHeader('Absensi', 'Data kehadiran.') +
        '<div class="card">' + UI.emptyState('Bagian absensi disembunyikan oleh Superadmin.', 'alert') + '</div>';
      return;
    }
    var f = state.filterAbsensi;
    var siswaList = scopedStudents();
    var dipilih;
    if (isSiswa()) {
      dipilih = siswaList;
    } else {
      dipilih = f.siswa_id ? studentsByIds([f.siswa_id]) : siswaList;
      var sekolahId = session().sekolah_id;
      dipilih = dipilih.filter(function (s) {
        return s.sekolah_id === sekolahId;
      });
    }

    var hasil = EkskulHitung.ringkasanAbsensi(dipilih, f.dari, f.sampai);

    var html = UI.pageHeader(isSiswa() ? 'Kehadiran Saya' : 'Absensi Siswa/Siswi',
      'Persentase kehadiran = Hadir / total pertemuan × 100.') +
      (isSiswa()
        ? '<div class="card">' +
      '<div class="card-title">' + UI.icon('calendar', 22) + 'Filter Periode</div>' +
      '<div class="filter-ekskul cols-2">' + periodeHtml('av', f.dari, f.sampai) + '</div></div>'
        : '<div class="card">' +
      '<div class="card-title">' + UI.icon('search', 22) + 'Filter</div>' +
      '<div class="filter-ekskul cols-3">' +
      '<div class="field"><label class="label" for="av-siswa">Siswa/Siswi</label>' +
      '<select class="input" id="av-siswa" data-filter="siswa_id">' + siswaOptions(siswaList, f.siswa_id) + '</select></div>' +
      periodeHtml('av', f.dari, f.sampai) +
      '</div></div>');

    html += '<div class="card mt-2">' +
      '<div class="nilai-besar">' +
      '<div class="angka">' + (hasil.keseluruhan === null ? '—' : hasil.keseluruhan + '%') + '</div>' +
      '<div class="ket">Persentase Kehadiran Keseluruhan</div>' +
      '</div>' +
      '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-angka">' + hasil.rekap.Hadir + '</div><div class="kpi-label">Hadir</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + hasil.rekap.Izin + '</div><div class="kpi-label">Izin</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + hasil.rekap.Sakit + '</div><div class="kpi-label">Sakit</div></div>' +
      '<div class="kpi-card accent"><div class="kpi-angka">' + hasil.rekap['Tidak Hadir'] + '</div><div class="kpi-label">Tidak Hadir</div></div>' +
      '</div></div>';

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('users', 22) + 'Kehadiran per Siswa</div>' +
      UI.table([
        { label: 'Siswa' }, { label: 'Kelas' }, { label: 'Hadir', align: 'center' },
        { label: 'Izin', align: 'center' }, { label: 'Sakit', align: 'center' },
        { label: 'Tidak Hadir', align: 'center' }, { label: 'Persentase', align: 'center' }
      ], hasil.per_siswa.map(function (row) {
        if (!row.total) {
          return '<td>' + Utils.esc(row.siswa.nama) + '</td><td>' + Utils.esc(row.siswa.kelas) + '</td>' +
            '<td colspan="5" class="align-center muted">Belum ada data absensi</td>';
        }
        return '<td>' + Utils.esc(row.siswa.nama) + '</td>' +
          '<td>' + Utils.esc(row.siswa.kelas) + '</td>' +
          '<td class="align-center">' + row.Hadir + '</td>' +
          '<td class="align-center">' + row.Izin + '</td>' +
          '<td class="align-center">' + row.Sakit + '</td>' +
          '<td class="align-center">' + row['Tidak Hadir'] + '</td>' +
          '<td class="align-center">' + EkskulUI.pctBadge(row.persen) + '</td>';
      }), { empty: 'Belum ada data absensi.' }) +
      '</div>';

    root.innerHTML = html;

    bindFilter(root.querySelector('.filter-ekskul'), function (key, value) {
      f[key] = value;
      pageAbsensiView(root);
    });
  }

  function pagePertandinganView(root) {
    if (!bolehTampil('pertandingan')) {
      root.innerHTML = UI.pageHeader('Result Pertandingan', 'Hasil pertandingan.') +
        '<div class="card">' + UI.emptyState('Bagian result pertandingan disembunyikan oleh Superadmin.', 'alert') + '</div>';
      return;
    }
    var f = state.filterPertandingan;
    var siswaList = scopedStudents();
    var sekolahId = session().sekolah_id;
    var siswaIdSet = {};
    siswaList.forEach(function (s) {
      if (s.sekolah_id === sekolahId) siswaIdSet[s.id] = true;
    });

    var daftar = EkskulStore.where('matches', function (m) {
      if (f.dari && m.tanggal < f.dari) return false;
      if (f.sampai && m.tanggal > f.sampai) return false;
      if (f.turnamen && String(m.turnamen).toLowerCase().indexOf(f.turnamen.toLowerCase()) === -1) return false;
      if (f.siswa_id) return (m.siswa_ids || []).indexOf(f.siswa_id) !== -1;
      return (m.siswa_ids || []).some(function (id) {
        return siswaIdSet[id];
      });
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });

    var menang = 0;
    var kalah = 0;
    daftar.forEach(function (m) {
      if (m.hasil === 'Menang') menang++;
      else if (m.hasil === 'Kalah') kalah++;
    });

    var html = UI.pageHeader(isSiswa() ? 'Pertandingan Saya' : 'Result Pertandingan',
      isSiswa() ? 'Daftar hasil pertandingan Anda.' : 'Daftar hasil pertandingan siswa/siswi sekolah ini.') +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('search', 22) + 'Filter</div>' +
      '<div class="filter-ekskul ' + (isSiswa() ? 'cols-3' : 'cols-4') + '">' +
      (isSiswa() ? '' :
        '<div class="field"><label class="label" for="pvv-siswa">Siswa</label>' +
        '<select class="input" id="pvv-siswa" data-filter="siswa_id">' + siswaOptions(siswaList, f.siswa_id) + '</select></div>') +
      '<div class="field"><label class="label" for="pvv-turnamen">Turnamen</label>' +
      '<input class="input" type="search" id="pvv-turnamen" data-filter="turnamen" placeholder="Cari turnamen..." value="' + Utils.esc(f.turnamen) + '"></div>' +
      periodeHtml('pvv', f.dari, f.sampai) +
      '</div></div>';

    html += '<div class="card mt-2">' +
      '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-angka">' + daftar.length + '</div><div class="kpi-label">Total Pertandingan</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + menang + '</div><div class="kpi-label">Menang</div></div>' +
      '<div class="kpi-card accent"><div class="kpi-angka">' + kalah + '</div><div class="kpi-label">Kalah</div></div>' +
      '</div></div>';

    var rows = daftar.map(function (m) {
      var atlet = (m.siswa_ids || []).map(function (id) {
        var s = EkskulStore.find('students', id);
        return s ? s.nama : '-';
      }).join(' & ');
      return '<td>' + Utils.esc(m.nomor) + '</td>' +
        '<td>' + Utils.esc(Utils.fmtDate(m.tanggal)) + '</td>' +
        '<td>' + Utils.esc(m.turnamen) + '</td>' +
        '<td>' + Utils.esc(m.kategori) + '</td>' +
        '<td>' + Utils.esc(m.lawan) + '</td>' +
        '<td class="align-center">' + UI.statusBadge(m.hasil) + '</td>' +
        '<td>' + Utils.esc(atlet) +
        (m.diinput_peran === 'pelatih' ? '<div class="small tanda-pelatih">Diinput oleh Pelatih ' + Utils.esc(m.diinput_nama || '-') + '</div>' : '') + '</td>' +
        '<td class="align-right"><button type="button" class="btn btn-sm btn-secondary" data-detail-match="' + Utils.esc(m.id) + '">Detail</button></td>';
    });

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('trophy', 22) + 'Daftar Pertandingan</div>' +
      UI.table([
        { label: 'No.' }, { label: 'Tanggal' }, { label: 'Turnamen' }, { label: 'Kategori' },
        { label: 'Lawan' }, { label: 'Hasil', align: 'center' }, { label: 'Atlet' }, { label: 'Detail', align: 'right' }
      ], rows, { empty: 'Belum ada result pertandingan.' }) +
      '</div>';

    root.innerHTML = html;

    bindFilter(root.querySelector('.filter-ekskul'), function (key, value) {
      f[key] = value;
      pagePertandinganView(root);
    });

    root.querySelectorAll('[data-detail-match]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = EkskulStore.find('matches', btn.getAttribute('data-detail-match'));
        if (!m) return;
        var atlet = (m.siswa_ids || []).map(function (id) {
          var s = EkskulStore.find('students', id);
          return s ? s.nama + ' (' + (s.id_siswa || '') + ')' : '-';
        }).join(', ');
        var body = '<div class="list-rows">' +
          '<div class="list-row"><div class="grow"><b>Nomor</b><span>' + Utils.esc(m.nomor) + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Tanggal</b><span>' + Utils.esc(Utils.fmtDate(m.tanggal, true)) + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Turnamen</b><span>' + Utils.esc(m.turnamen) + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Kategori</b><span>' + Utils.esc(m.kategori) + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Lawan</b><span>' + Utils.esc(m.lawan) + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Hasil</b><span>' + Utils.esc(m.hasil) + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Atlet</b><span>' + Utils.esc(atlet) + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Diinput oleh</b><span>' +
          (m.diinput_peran === 'pelatih'
            ? 'Pelatih ' + Utils.esc(m.diinput_nama || '-')
            : Utils.esc(m.diinput_nama || m.diinput_oleh || 'Superadmin')) +
          (m.dibuat_pada ? ' - ' + Utils.esc(Utils.fmtDate(String(m.dibuat_pada).slice(0, 10), true)) : '') +
          '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Skor per Set</b><span>' +
          (m.skor_sets || []).map(function (s) {
            return '<span class="set-skor">' + Utils.esc(s) + '</span>';
          }).join('') + '</span></div></div>' +
          (m.catatan ? '<div class="list-row"><div class="grow"><b>Catatan</b><span>' + Utils.esc(m.catatan) + '</span></div></div>' : '') +
          '</div>';
        var host = document.getElementById('modal-host');
        host.innerHTML = UI.modalShell('modal-detail-match', 'Detail Pertandingan', body,
          '<button type="button" class="btn" data-modal-close="modal-detail-match">Tutup</button>');
        UI.openModal('modal-detail-match');
      });
    });
  }

  /* =====================  PENGELOLA USER (PELATIH)  ===================== */
  // Kelola sekolah tautan, guru, dan siswa — dibatasi pada sekolah tautan
  // pelatih. Tidak dapat menambah/menghapus sekolah, mengelola akun
  // Superadmin/Pelatih lain, atau mengubah tautan & hak miliknya sendiri.

  function pagePengelolaUser(root) {
    if (!isPelatih()) {
      root.innerHTML = UI.pageHeader('Pengelola User', 'Menu ini hanya untuk Pelatih Ekskul.') +
        '<div class="card">' + UI.emptyState('Anda tidak memiliki akses ke halaman ini.', 'alert') + '</div>';
      return;
    }
    if (!hakPelatih('pengelola_user')) {
      root.innerHTML = UI.pageHeader('Pengelola User', 'Fitur dinonaktifkan untuk akun Anda.') +
        '<div class="card">' + UI.emptyState('Fitur Pengelola User dinonaktifkan oleh Superadmin.', 'alert') + '</div>';
      return;
    }
    renderUlang = function () {
      pagePengelolaUser(root);
    };
    var st = state.pengelolaUser;
    var tabDef = [
      { id: 'sekolah', label: 'Sekolah', hak: 'kelola_sekolah' },
      { id: 'guru', label: 'Guru', hak: 'kelola_guru' },
      { id: 'siswa', label: 'Siswa/Siswi', hak: 'kelola_siswa' }
    ];
    var boleh = tabDef.filter(function (t) {
      return hakPelatih(t.hak);
    });
    if (!boleh.length) {
      root.innerHTML = UI.pageHeader('Pengelola User', 'Fitur dinonaktifkan untuk akun Anda.') +
        '<div class="card">' + UI.emptyState('Seluruh bagian Pengelola User dinonaktifkan oleh Superadmin.', 'alert') + '</div>';
      return;
    }
    if (!boleh.some(function (t) { return t.id === st.tab; })) st.tab = boleh[0].id;

    var html = UI.pageHeader('Pengelola User', 'Kelola sekolah, guru, dan siswa pada sekolah yang dilatih Anda.') +
      '<div class="tabs" role="tablist">' +
      boleh.map(function (t) {
        return '<button type="button" class="tab' + (st.tab === t.id ? ' active' : '') + '" data-ptab="' + t.id + '" role="tab">' + Utils.esc(t.label) + '</button>';
      }).join('') + '</div>';

    if (st.tab === 'sekolah') html += tabSekolahPelatih();
    else if (st.tab === 'guru') html += tabGuruPelatih();
    else html += tabSiswaPelatih();

    root.innerHTML = html;

    root.querySelectorAll('[data-ptab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        st.tab = btn.getAttribute('data-ptab');
        pagePengelolaUser(root);
      });
    });
    if (st.tab === 'sekolah') bindTabSekolahPelatih(root);
    else if (st.tab === 'guru') bindTabGuruPelatih(root);
    else bindTabSiswaPelatih(root);
  }

  function tabSekolahPelatih() {
    var rows = scopedSchools().map(function (x) {
      var jmlGuru = EkskulStore.where('teachers', function (t) {
        return t.sekolah_id === x.id;
      }).length;
      var jmlSiswa = EkskulStore.where('students', function (sx) {
        return sx.sekolah_id === x.id;
      }).length;
      var tone = x.status === 'aktif' ? 'ok' : x.status === 'menunggu' ? 'warn' : x.status === 'ditolak' ? 'danger' : 'muted';
      var label = x.status === 'aktif' ? 'Aktif' : x.status === 'menunggu' ? 'Menunggu' : x.status === 'ditolak' ? 'Ditolak' : 'Nonaktif';
      return '<td><b>' + Utils.esc(x.nama) + '</b><div class="small muted">' + Utils.esc(x.alamat || '-') + '</div></td>' +
        '<td class="align-center">' + UI.badge(label, tone) + '</td>' +
        '<td class="align-center">' + jmlGuru + '</td>' +
        '<td class="align-center">' + jmlSiswa + '</td>' +
        '<td class="align-right">' +
        '<button type="button" class="btn btn-sm btn-secondary" data-pu-detail-sekolah="' + Utils.esc(x.id) + '">Detail</button> ' +
        (hakPelatih('kelola_sekolah')
          ? '<button type="button" class="btn btn-sm btn-secondary" data-pu-edit-sekolah="' + Utils.esc(x.id) + '">Edit</button> ' +
          '<button type="button" class="btn btn-sm btn-secondary" data-pu-toggle-sekolah="' + Utils.esc(x.id) + '">' +
          (x.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan') + '</button> ' +
          '<button type="button" class="btn btn-sm btn-secondary" data-pu-reset-sekolah="' + Utils.esc(x.id) + '">Reset Kata Sandi</button>'
          : '') +
        '</td>';
    });
    return '<div class="card mt-2">' +
      '<div class="page-head"><div><h2 class="page-title">Sekolah Tautan</h2>' +
      '<p class="page-subtitle">Data sekolah yang ditautkan ke akun Anda (ditentukan Superadmin).</p></div></div>' +
      UI.table([
        { label: 'Sekolah' }, { label: 'Status Akun', align: 'center' },
        { label: 'Jumlah Guru', align: 'center' }, { label: 'Jumlah Siswa', align: 'center' },
        { label: 'Aksi', align: 'right' }
      ], rows, { empty: 'Belum ada sekolah yang ditautkan.' }) +
      '<div class="pesan-panel warn mt-2">Tambah/hapus sekolah dilakukan lewat menu <b>Pengguna &gt; tab Sekolah</b>. Tautan sekolah pelatih diatur lewat <b>Pengguna &gt; tab Pelatih Ekskul &gt; Edit</b>.</div>' +
      '</div>';
  }

  function bindTabSekolahPelatih(root) {
    root.querySelectorAll('[data-pu-detail-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var x = EkskulStore.find('schools', btn.getAttribute('data-pu-detail-sekolah'));
        if (!x) return;
        var jmlGuru = EkskulStore.where('teachers', function (t) { return t.sekolah_id === x.id; }).length;
        var jmlSiswa = EkskulStore.where('students', function (sx) { return sx.sekolah_id === x.id; }).length;
        var body = '<div class="list-rows">' +
          '<div class="list-row"><div class="grow"><b>Nama Sekolah</b><span>' + Utils.esc(x.nama) + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Alamat</b><span>' + Utils.esc(x.alamat || '-') + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Status Akun</b><span>' + Utils.esc(x.status || '-') + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Nama Pengguna</b><span>' + Utils.esc(x.username || '-') + '</span></div></div>' +
          '<div class="list-row"><div class="grow"><b>Jumlah Guru / Siswa</b><span>' + jmlGuru + ' guru, ' + jmlSiswa + ' siswa</span></div></div>' +
          '</div>';
        var host = document.getElementById('modal-host');
        host.innerHTML = UI.modalShell('modal-detail-sekolah', 'Detail Sekolah', body,
          '<button type="button" class="btn" data-modal-close="modal-detail-sekolah">Tutup</button>');
        UI.openModal('modal-detail-sekolah');
      });
    });
    root.querySelectorAll('[data-pu-edit-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var x = EkskulStore.find('schools', btn.getAttribute('data-pu-edit-sekolah'));
        if (!x) return;
        modalEditSekolahPelatih(x, function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-pu-toggle-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var x = EkskulStore.find('schools', btn.getAttribute('data-pu-toggle-sekolah'));
        if (!x) return;
        var baru = x.status === 'aktif' ? 'nonaktif' : 'aktif';
        EkskulStore.update('schools', x.id, { status: baru });
        EkskulData.catatAktivitas('Ubah status sekolah', x.nama, 'status: ' + baru);
        Utils.toast('Status akun sekolah diperbarui.', 'success');
        refreshAktif(root);
      });
    });
    root.querySelectorAll('[data-pu-reset-sekolah]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var x = EkskulStore.find('schools', btn.getAttribute('data-pu-reset-sekolah'));
        if (!x) return;
        modalResetPasswordSekali('schools', x.id, function () {
          refreshAktif(root);
        });
      });
    });
  }

  function modalEditSekolahPelatih(x, onDone) {
    var body = '<div class="field"><label class="label" for="pes-nama">Nama Sekolah</label>' +
      '<input class="input" type="text" id="pes-nama" value="' + Utils.esc(x.nama) + '"></div>' +
      '<div class="field"><label class="label" for="pes-alamat">Alamat Sekolah</label>' +
      '<input class="input" type="text" id="pes-alamat" value="' + Utils.esc(x.alamat || '') + '"></div>' +
      '<div class="field-error" id="pes-error"></div>';
    var host = document.getElementById('modal-host');
    host.innerHTML = UI.modalShell('modal-edit-sekolah-pelatih', 'Edit Data Sekolah', body,
      '<button type="button" class="btn btn-ghost" data-modal-close="modal-edit-sekolah-pelatih">Batal</button>' +
      '<button type="button" class="btn" id="pes-simpan">Simpan</button>');
    UI.openModal('modal-edit-sekolah-pelatih');
    host.querySelector('#pes-simpan').addEventListener('click', UI.preventDouble(function () {
      var nama = host.querySelector('#pes-nama').value.trim();
      var alamat = host.querySelector('#pes-alamat').value.trim();
      if (!nama) {
        host.querySelector('#pes-error').textContent = 'Nama sekolah wajib diisi.';
        return;
      }
      EkskulStore.update('schools', x.id, { nama: nama, alamat: alamat });
      EkskulData.catatAktivitas('Edit data sekolah', nama, 'nama/alamat diperbarui');
      Utils.toast('Data sekolah diperbarui.', 'success');
      UI.closeModal('modal-edit-sekolah-pelatih');
      if (onDone) onDone();
    }));
  }

  // Reset kata sandi dengan kata sandi acak yang ditampilkan SATU kali.
  function modalResetPasswordSekali(collection, id, onDone) {
    var item = EkskulStore.find(collection, id);
    if (!item) return;
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var pwd = '';
    for (var i = 0; i < 8; i++) pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    EkskulAuth.terapkanSandi(collection, id, pwd).then(function () {
      EkskulData.catatAktivitas('Reset kata sandi', item.nama || id, collection);
      var host = document.getElementById('modal-host');
      host.innerHTML = UI.modalShell('modal-reset-sekali', 'Kata Sandi Baru',
        '<div class="pesan-panel ok"><b>Kata sandi baru berhasil dibuat.</b>' +
        'Catat kata sandi berikut — hanya ditampilkan satu kali dan tidak disimpan dalam bentuk polos.</div>' +
        '<div class="field"><label class="label">Kata Sandi Baru</label>' +
        '<input class="input" type="text" id="rs-nilai" value="' + Utils.esc(pwd) + '" readonly></div>',
        '<button type="button" class="btn" data-modal-close="modal-reset-sekali">Tutup</button>');
      UI.openModal('modal-reset-sekali');
      if (onDone) onDone();
    }).catch(function (e) {
      Utils.toast((e && e.message) || 'Gagal membuat kata sandi baru.', 'danger');
    });
  }

  function tabGuruPelatih() {
    var s = session();
    var ids = cakupanSekolahIds();
    var rows = EkskulStore.where('teachers', function (t) {
      return ids.indexOf(t.sekolah_id) !== -1;
    }).sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    }).map(function (t) {
      var statusTampil = t.status === 'menunggu'
        ? UI.badge('Menunggu Persetujuan', 'warn')
        : t.status === 'ditolak'
          ? UI.badge('Ditolak', 'danger')
          : t.status === 'nonaktif' ? UI.badge('Nonaktif', 'muted') : UI.badge('Aktif', 'ok');
      return '<td><b>' + Utils.esc(t.nama) + '</b>' + (t.no_hp ? '<div class="small muted">' + Utils.esc(t.no_hp) + '</div>' : '') + '</td>' +
        '<td>' + Utils.esc(EkskulData.namaSekolah(t.sekolah_id)) + '</td>' +
        '<td>' + Utils.esc(t.username || '-') + '</td>' +
        '<td class="align-center">' + statusTampil + '</td>' +
        '<td class="align-right">' +
        (t.status === 'menunggu'
          ? '<button type="button" class="btn btn-sm btn-secondary" data-pu-setujui-guru="' + Utils.esc(t.id) + '">Setujui</button> ' +
          '<button type="button" class="btn btn-sm btn-danger" data-pu-tolak-guru="' + Utils.esc(t.id) + '">Tolak</button> '
          : '') +
        '<button type="button" class="btn btn-sm btn-secondary" data-pu-edit-guru="' + Utils.esc(t.id) + '">Edit</button> ' +
        '<button type="button" class="btn btn-sm btn-secondary" data-pu-toggle-guru="' + Utils.esc(t.id) + '">' +
        (t.status === 'nonaktif' ? 'Aktifkan' : 'Nonaktifkan') + '</button> ' +
        '<button type="button" class="btn btn-sm btn-secondary" data-pu-reset-guru="' + Utils.esc(t.id) + '">Reset Kata Sandi</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-pu-hapus-guru="' + Utils.esc(t.id) + '">Hapus</button>' +
        '</td>';
    });
    return '<div class="card mt-2">' +
      '<div class="page-head"><div><h2 class="page-title">Guru Sekolah</h2>' +
      '<p class="page-subtitle">Akun guru pada sekolah tautan Anda.</p></div>' +
      '<div class="page-actions">' +
      (hakPelatih('kelola_guru')
        ? '<button type="button" class="btn" data-pu-tambah-guru>' + UI.icon('plus', 18) + 'Tambah Guru</button>'
        : '') +
      '</div></div>' +
      UI.table([
        { label: 'Nama Guru' }, { label: 'Sekolah' }, { label: 'Nama Pengguna' },
        { label: 'Status', align: 'center' }, { label: 'Aksi', align: 'right' }
      ], rows, { empty: 'Belum ada guru pada sekolah tautan Anda.' }) +
      '</div>';
  }

  function bindTabGuruPelatih(root) {
    var s = session();
    var ids = cakupanSekolahIds();
    var tambah = root.querySelector('[data-pu-tambah-guru]');
    if (tambah) {
      tambah.addEventListener('click', function () {
        modalFormGuru(null, function () {
          refreshAktif(root);
        }, { sekolahIds: ids, olehPelatih: true });
      });
    }
    root.querySelectorAll('[data-pu-setujui-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = EkskulStore.find('teachers', btn.getAttribute('data-pu-setujui-guru'));
        if (!t) return;
        // Persetujuan sekaligus menyiapkan akun login Supabase Auth-nya.
        setujuiDenganAkun('teachers', t.id, function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-pu-tolak-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = EkskulStore.find('teachers', btn.getAttribute('data-pu-tolak-guru'));
        if (!t) return;
        UI.confirmDialog('Tolak pendaftaran guru "' + t.nama + '"?', 'Konfirmasi Penolakan').then(function (ok) {
          if (!ok) return;
          EkskulStore.update('teachers', t.id, { status: 'ditolak' });
          EkskulData.catatAktivitas('Tolak pendaftaran guru', t.nama, '');
          Utils.toast('Pendaftaran guru ditolak.', 'success');
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-pu-edit-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalFormGuru(EkskulStore.find('teachers', btn.getAttribute('data-pu-edit-guru')), function () {
          refreshAktif(root);
        }, { sekolahIds: ids, olehPelatih: true });
      });
    });
    root.querySelectorAll('[data-pu-toggle-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = EkskulStore.find('teachers', btn.getAttribute('data-pu-toggle-guru'));
        if (!t) return;
        var baru = t.status === 'nonaktif' ? 'aktif' : 'nonaktif';
        EkskulStore.update('teachers', t.id, { status: baru });
        EkskulData.catatAktivitas('Ubah status guru', t.nama, 'status: ' + baru);
        Utils.toast('Status guru diperbarui.', 'success');
        refreshAktif(root);
      });
    });
    root.querySelectorAll('[data-pu-reset-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalResetPasswordSekali('teachers', btn.getAttribute('data-pu-reset-guru'), function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-pu-hapus-guru]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = EkskulStore.find('teachers', btn.getAttribute('data-pu-hapus-guru'));
        if (!t) return;
        UI.confirmDialog('Hapus akun guru "' + t.nama + '"?', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulStore.remove('teachers', t.id);
          EkskulData.catatAktivitas('Hapus guru', t.nama, '');
          Utils.toast('Akun guru dihapus.', 'success');
          refreshAktif(root);
        });
      });
    });
  }

  function tabSiswaPelatih() {
    var s = session();
    var ids = cakupanSekolahIds();
    var f = state.pengelolaUser.filterSiswa;
    if (f.sekolah_id && ids.indexOf(f.sekolah_id) === -1) f.sekolah_id = '';
    var daftar = EkskulStore.where('students', function (sx) {
      return ids.indexOf(sx.sekolah_id) !== -1;
    });
    var kelasSet = {};
    daftar.forEach(function (sx) {
      if (sx.kelas) kelasSet[sx.kelas] = true;
    });
    var rows = daftar.filter(function (sx) {
      if (f.sekolah_id && sx.sekolah_id !== f.sekolah_id) return false;
      if (f.kelas && sx.kelas !== f.kelas) return false;
      if (f.status && (sx.status || 'aktif') !== f.status) return false;
      if (f.cari) {
        var q = f.cari.toLowerCase();
        var cocok = String(sx.nama || '').toLowerCase().indexOf(q) !== -1 ||
          String(sx.id_siswa || '').toLowerCase().indexOf(q) !== -1 ||
          String(sx.kelas || '').toLowerCase().indexOf(q) !== -1;
        if (!cocok) return false;
      }
      return true;
    }).sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });

    var rowsHtml = rows.map(function (sx) {
      var punyaAkun = !!(sx.username && sx.password_hash);
      var statusMenunggu = sx.status === 'menunggu';
      var toneAkun = sx.status === 'nonaktif' ? 'muted' : statusMenunggu ? 'warn' : punyaAkun ? 'ok' : 'warn';
      var labelAkun = sx.status === 'nonaktif' ? 'Nonaktif' : statusMenunggu ? 'Menunggu Persetujuan' : punyaAkun ? 'Aktif' : 'Belum punya akun';
      return '<td>' + Utils.esc(sx.id_siswa || '-') + '</td>' +
        '<td><b>' + Utils.esc(sx.nama) + '</b></td>' +
        '<td>' + Utils.esc(sx.kelas || '-') + '</td>' +
        '<td>' + Utils.esc(EkskulData.namaSekolah(sx.sekolah_id)) + '</td>' +
        '<td>' + Utils.esc(sx.jk || '-') + '</td>' +
        '<td class="align-center">' + Utils.esc(sx.usia) + '</td>' +
        '<td>' + Utils.esc(punyaAkun ? sx.username : '-') + '</td>' +
        '<td class="align-center">' + UI.badge(labelAkun, toneAkun) + '</td>' +
        '<td class="align-right">' +
        (statusMenunggu
          ? '<button type="button" class="btn btn-sm btn-secondary" data-pu-setujui-siswa="' + Utils.esc(sx.id) + '">Setujui</button> '
          : '') +
        '<button type="button" class="btn btn-sm btn-secondary" data-pu-edit-siswa="' + Utils.esc(sx.id) + '">Edit / Pindah Kelas</button> ' +
        '<button type="button" class="btn btn-sm btn-secondary" data-pu-toggle-siswa="' + Utils.esc(sx.id) + '">' +
        (sx.status === 'nonaktif' ? 'Aktifkan' : 'Nonaktifkan') + '</button> ' +
        '<button type="button" class="btn btn-sm btn-secondary" data-pu-reset-siswa="' + Utils.esc(sx.id) + '">Reset Kata Sandi</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-pu-hapus-siswa="' + Utils.esc(sx.id) + '">Hapus</button>' +
        '</td>';
    });

    return '<div class="card mt-2">' +
      '<div class="page-head"><div><h2 class="page-title">Siswa/Siswi</h2>' +
      '<p class="page-subtitle">Siswa pada sekolah tautan Anda.</p></div>' +
      '<div class="page-actions">' +
      (hakPelatih('kelola_siswa')
        ? '<button type="button" class="btn" data-pu-tambah-siswa>' + UI.icon('plus', 18) + 'Tambah Siswa</button>'
        : '') +
      '</div></div>' +
      '<div class="filter-ekskul cols-4">' +
      '<div class="field"><label class="label" for="pu-cari">Cari</label>' +
      '<input class="input" type="search" id="pu-cari" data-filter="cari" value="' + Utils.esc(f.cari) + '" placeholder="nama / ID / kelas..."></div>' +
      '<div class="field"><label class="label" for="pu-sekolah">Sekolah</label>' +
      '<select class="input" id="pu-sekolah" data-filter="sekolah_id">' +
      '<option value="">-- Semua sekolah --</option>' +
      scopedSchools().map(function (x) {
        return '<option value="' + Utils.esc(x.id) + '"' + (f.sekolah_id === x.id ? ' selected' : '') + '>' + Utils.esc(x.nama) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label class="label" for="pu-kelas">Kelas</label>' +
      '<select class="input" id="pu-kelas" data-filter="kelas">' +
      '<option value="">-- Semua kelas --</option>' +
      Object.keys(kelasSet).sort().map(function (k) {
        return '<option value="' + Utils.esc(k) + '"' + (f.kelas === k ? ' selected' : '') + '>' + Utils.esc(k) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label class="label" for="pu-status">Status</label>' +
      '<select class="input" id="pu-status" data-filter="status">' +
      '<option value="">-- Semua status --</option>' +
      '<option value="aktif"' + (f.status === 'aktif' ? ' selected' : '') + '>Aktif</option>' +
      '<option value="menunggu"' + (f.status === 'menunggu' ? ' selected' : '') + '>Menunggu</option>' +
      '<option value="nonaktif"' + (f.status === 'nonaktif' ? ' selected' : '') + '>Nonaktif</option>' +
      '</select></div>' +
      '</div>' +
      UI.table([
        { label: 'ID' }, { label: 'Nama' }, { label: 'Kelas' }, { label: 'Sekolah' },
        { label: 'JK' }, { label: 'Usia', align: 'center' }, { label: 'Nama Pengguna' },
        { label: 'Status Akun', align: 'center' }, { label: 'Aksi', align: 'right' }
      ], rowsHtml, { empty: 'Belum ada siswa pada sekolah tautan Anda.' }) +
      '</div>';
  }

  function bindTabSiswaPelatih(root) {
    var s = session();
    var ids = cakupanSekolahIds();
    var f = state.pengelolaUser.filterSiswa;

    bindFilter(root.querySelector('.filter-ekskul'), function (key, value) {
      f[key] = value;
      if (key === 'sekolah_id') f.kelas = '';
      pagePengelolaUser(root);
    });

    var tambah = root.querySelector('[data-pu-tambah-siswa]');
    if (tambah) {
      tambah.addEventListener('click', function () {
        modalFormSiswa(null, function () {
          refreshAktif(root);
        }, { sekolahIds: ids, olehPelatih: true });
      });
    }
    root.querySelectorAll('[data-pu-edit-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalFormSiswa(EkskulStore.find('students', btn.getAttribute('data-pu-edit-siswa')), function () {
          refreshAktif(root);
        }, { sekolahIds: ids, olehPelatih: true });
      });
    });
    root.querySelectorAll('[data-pu-setujui-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sx = EkskulStore.find('students', btn.getAttribute('data-pu-setujui-siswa'));
        if (!sx) return;
        // Persetujuan sekaligus menyiapkan akun login Supabase Auth-nya.
        setujuiDenganAkun('students', sx.id, function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-pu-toggle-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sx = EkskulStore.find('students', btn.getAttribute('data-pu-toggle-siswa'));
        if (!sx) return;
        var baru = sx.status === 'nonaktif' ? 'aktif' : 'nonaktif';
        EkskulStore.update('students', sx.id, { status: baru });
        EkskulData.catatAktivitas('Ubah status siswa', sx.nama, 'status: ' + baru);
        Utils.toast('Status akun siswa diperbarui.', 'success');
        refreshAktif(root);
      });
    });
    root.querySelectorAll('[data-pu-reset-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalResetPasswordSekali('students', btn.getAttribute('data-pu-reset-siswa'), function () {
          refreshAktif(root);
        });
      });
    });
    root.querySelectorAll('[data-pu-hapus-siswa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sx = EkskulStore.find('students', btn.getAttribute('data-pu-hapus-siswa'));
        if (!sx) return;
        UI.confirmDialog('Hapus data siswa "' + sx.nama + '"? Data penilaian, absensi, dan pertandingannya TETAP tersimpan sebagai riwayat. ' +
          'Untuk pilihan yang lebih aman, gunakan "Nonaktifkan".', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          EkskulData.hapusSiswaPertahankanRiwayat(sx.id);
          EkskulData.catatAktivitas('Hapus siswa', sx.nama, (sx.id_siswa || '') + ' (riwayat dipertahankan)');
          Utils.toast('Siswa dihapus. Riwayat penilaian/absensi/pertandingan tetap tersimpan.', 'success');
          refreshAktif(root);
        });
      });
    });
  }

  /* =====================  BERANDA / DASHBOARD  ===================== */

  function pageHome(root) {
    if (isPelatih()) return pageHomePelatih(root);
    if (isSuperadmin()) return pageHomeSuperadmin(root);
    return pageHomeViewer(root);
  }

  function pageHomeSuperadmin(root) {
    var f = state.filterHome;
    var semuaSekolah = EkskulStore.all('schools');
    var sekolahAktif = semuaSekolah.filter(function (s) {
      return s.status === 'aktif';
    });
    var totalGuru = EkskulStore.where('teachers', function (t) {
      return t.status !== 'nonaktif';
    }).length;
    var semuaSiswa = EkskulStore.where('students', function (s) {
      return s.status !== 'nonaktif';
    });

    var siswaScope = f.siswa_id
      ? studentsByIds([f.siswa_id])
      : (f.sekolah_id
        ? semuaSiswa.filter(function (s) { return s.sekolah_id === f.sekolah_id; })
        : semuaSiswa);
    var sekolahScope = f.sekolah_id ? semuaSekolah.filter(function (s) { return s.id === f.sekolah_id; }) : sekolahAktif;

    var penilaian = EkskulHitung.ringkasanPenilaian(siswaScope, f.dari, f.sampai);
    var absensi = EkskulHitung.ringkasanAbsensi(siswaScope, f.dari, f.sampai);
    var pertandingan = EkskulHitung.ringkasanPertandingan(siswaScope, f.dari, f.sampai);

    var html = UI.pageHeader(session().role === 'pelatih' ? 'Dashboard Pelatih' : 'Dashboard Superadmin', 'Ringkasan seluruh sekolah binaan ekstrakurikuler.') +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('search', 22) + 'Filter</div>' +
      '<div class="filter-ekskul cols-4">' +
      '<div class="field"><label class="label" for="hs-sekolah">Sekolah</label>' +
      '<select class="input" id="hs-sekolah" data-filter="sekolah_id">' + sekolahOptions(f.sekolah_id, true) + '</select></div>' +
      '<div class="field"><label class="label" for="hs-siswa">Siswa</label>' +
      '<select class="input" id="hs-siswa" data-filter="siswa_id">' + siswaOptions(siswaScope, f.siswa_id) + '</select></div>' +
      periodeHtml('hs', f.dari, f.sampai) +
      '</div></div>';

    html += '<div class="kpi-grid mt-2">' +
      '<div class="kpi-card"><div class="kpi-angka">' + sekolahScope.length + '</div><div class="kpi-label">Sekolah' + (f.sekolah_id ? ' Terpilih' : ' Aktif') + '</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + totalGuru + '</div><div class="kpi-label">Guru Sekolah</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + siswaScope.length + '</div><div class="kpi-label">Siswa/Siswi</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + (penilaian.keseluruhan === null ? '—' : penilaian.keseluruhan + '%') + '</div><div class="kpi-label">Rata-rata Nilai Keseluruhan</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + (absensi.keseluruhan === null ? '—' : absensi.keseluruhan + '%') + '</div><div class="kpi-label">Persentase Kehadiran</div></div>' +
      '<div class="kpi-card accent"><div class="kpi-angka">' + pertandingan.jumlah + '</div><div class="kpi-label">Pertandingan (' +
      (pertandingan.rasio_menang === null ? '—' : pertandingan.rasio_menang + '% menang') + ')</div></div>' +
      '</div>';

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('chart', 22) + 'Penilaian per Kategori</div>' +
      penilaian.per_kategori.map(function (k) {
        return EkskulUI.barPercent(k.nama, k.persen);
      }).join('') +
      '</div>';

    var paramAktif = penilaian.per_parameter.filter(function (p) {
      return p.kategori === 'teknik' || p.kategori === 'fisik' || p.kategori === 'kedisiplinan';
    });
    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('activity', 22) + 'Rincian per Parameter</div>' +
      '<div class="chart-box tall"><canvas id="hs-param"></canvas></div>' +
      (paramAktif.length ? '' : '<p class="muted small mb-0">Belum ada data penilaian.</p>') +
      '</div>';

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('chart', 22) + 'Tren Penilaian per Minggu</div>' +
      '<div class="chart-box tall"><canvas id="hs-tren"></canvas></div>' +
      (penilaian.tren_mingguan.length ? '' : '<p class="muted small mb-0">Belum ada data untuk tren.</p>') +
      '</div>';

    // Absensi per sekolah
    var absPerSekolah = sekolahScope.map(function (s) {
      var siswa = semuaSiswa.filter(function (x) {
        return x.sekolah_id === s.id;
      });
      var r = EkskulHitung.ringkasanAbsensi(siswa, f.dari, f.sampai);
      return { nama: s.nama, persen: r.keseluruhan, rekap: r.rekap, jumlah: r.jumlah_pertemuan };
    });

    var absPerSekolahHtml = absPerSekolah.map(function (row) {
      return EkskulUI.barPercent(row.nama, row.persen);
    }).join('');
    if (!absPerSekolahHtml) absPerSekolahHtml = '<p class="muted mb-0">Belum ada sekolah.</p>';

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('calendar', 22) + 'Absensi</div>' +
      '<h3 class="mb-1">Kehadiran per Sekolah</h3>' +
      absPerSekolahHtml +
      '<h3 class="mt-3 mb-1">Rekap Status Kehadiran</h3>' +
      '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-angka">' + absensi.rekap.Hadir + '</div><div class="kpi-label">Hadir</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + absensi.rekap.Izin + '</div><div class="kpi-label">Izin</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + absensi.rekap.Sakit + '</div><div class="kpi-label">Sakit</div></div>' +
      '<div class="kpi-card accent"><div class="kpi-angka">' + absensi.rekap['Tidak Hadir'] + '</div><div class="kpi-label">Tidak Hadir</div></div>' +
      '</div>' +
      '<div class="chart-box mt-2"><canvas id="hs-abs-donut"></canvas></div>' +
      '</div>';

    var absPerSiswa = absensi.per_siswa.filter(function (row) {
      return row.total > 0;
    }).sort(function (a, b) {
      return b.persen - a.persen;
    });
    var absPerSiswaHtml = absPerSiswa.slice(0, 12).map(function (row) {
      return EkskulUI.barPercent(row.siswa.nama + ' (' + (row.siswa.id_siswa || '') + ')', row.persen);
    }).join('');
    if (!absPerSiswaHtml) absPerSiswaHtml = '<p class="muted mb-0">Belum ada data absensi.</p>';
    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('users', 22) + 'Kehadiran per Siswa</div>' +
      absPerSiswaHtml +
      '</div>';

    var terbaru = pertandingan.daftar.slice(0, 5);
    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('trophy', 22) + 'Pertandingan Terbaru</div>' +
      UI.table([
        { label: 'Tanggal' }, { label: 'Turnamen' }, { label: 'Atlet' }, { label: 'Hasil', align: 'center' }
      ], terbaru.map(function (m) {
        var atlet = (m.siswa_ids || []).map(function (id) {
          var s = EkskulStore.find('students', id);
          return s ? s.nama : '-';
        }).join(' & ');
        return '<td>' + Utils.esc(Utils.fmtDate(m.tanggal)) + '</td>' +
          '<td>' + Utils.esc(m.turnamen) + '</td>' +
          '<td>' + Utils.esc(atlet) + '</td>' +
          '<td class="align-center">' + UI.statusBadge(m.hasil) + '</td>';
      }), { empty: 'Belum ada pertandingan.' }) +
      '</div>';

    root.innerHTML = html;

    bindFilter(root.querySelector('.filter-ekskul'), function (key, value) {
      f[key] = value;
      if (key === 'sekolah_id') f.siswa_id = '';
      pageHomeSuperadmin(root);
    });

    if (paramAktif.length) {
      EkskulUI.drawBar(root.querySelector('#hs-param'),
        paramAktif.map(function (p) { return p.nama; }),
        [{ label: 'Persentase (%)', data: paramAktif.map(function (p) { return p.persen === null ? 0 : p.persen; }), color: '#0b3d91' }],
        { horizontal: true, min: 0, max: 100, noLegend: true, xTitle: 'Persentase (%)' });
    }
    if (penilaian.tren_mingguan.length) {
      EkskulUI.drawLine(root.querySelector('#hs-tren'),
        penilaian.tren_mingguan.map(function (t) { return t.label; }),
        [{ label: 'Persentase (%)', data: penilaian.tren_mingguan.map(function (t) { return t.persen; }), color: '#d62839' }],
        { min: 0, max: 100, noLegend: true, yTitle: 'Persentase (%)', xTitle: 'Minggu' });
    }
    if (absensi.jumlah_pertemuan) {
      EkskulUI.drawDoughnut(root.querySelector('#hs-abs-donut'),
        ['Hadir', 'Izin', 'Sakit', 'Tidak Hadir'],
        [absensi.rekap.Hadir, absensi.rekap.Izin, absensi.rekap.Sakit, absensi.rekap['Tidak Hadir']]);
    }
  }

  function pageHomeViewer(root) {
    var s = session();
    var siswaList = scopedStudents();
    var penilaian = EkskulHitung.ringkasanPenilaian(siswaList, '', '');
    var absensi = EkskulHitung.ringkasanAbsensi(siswaList, '', '');
    var pertandingan = EkskulHitung.ringkasanPertandingan(siswaList, '', '');
    var tampilPenilaian = bolehTampil('penilaian');
    var tampilGrade = bolehTampil('grade');
    var tampilTren = bolehTampil('tren');
    var tampilCatatan = bolehTampil('catatan');
    var tampilAbsensi = bolehTampil('absensi');
    var tampilPertandingan = bolehTampil('pertandingan');

    var judul;
    var sub;
    var kartuPertama;
    if (s.role === 'siswa') {
      var me = EkskulStore.find('students', s.siswa_id) || {};
      judul = 'Halo, ' + (me.nama || s.nama || 'Siswa') + '!';
      sub = (me.id_siswa ? me.id_siswa + ' - ' : '') + (me.kelas ? 'Kelas ' + me.kelas + ' - ' : '') + (s.sekolah_nama || '');
      kartuPertama = '<div class="kpi-card"><div class="kpi-angka">' + penilaian.jumlah_penilaian + '</div><div class="kpi-label">Sesi Latihan Dinilai</div></div>';
    } else {
      judul = s.role === 'guru' ? 'Beranda Guru Sekolah' : 'Beranda Sekolah';
      sub = s.sekolah_nama || '';
      kartuPertama = '<div class="kpi-card"><div class="kpi-angka">' + siswaList.length + '</div><div class="kpi-label">Siswa/Siswi</div></div>';
    }

    var html = UI.pageHeader(judul, sub) +
      '<div class="kpi-grid">' +
      kartuPertama +
      '<div class="kpi-card"><div class="kpi-angka">' + (penilaian.keseluruhan === null ? '-' : penilaian.keseluruhan + '%') + '</div><div class="kpi-label">Rata-rata Nilai</div>' +
      (tampilGrade && penilaian.keseluruhan_grade ? '<div class="kpi-grade">' + EkskulUI.gradeBadge(penilaian.keseluruhan_grade) + '</div>' : '') +
      '</div>' +
      (tampilAbsensi
        ? '<div class="kpi-card"><div class="kpi-angka">' + (absensi.keseluruhan === null ? '-' : absensi.keseluruhan + '%') + '</div><div class="kpi-label">Kehadiran</div></div>'
        : '') +
      (tampilPertandingan
        ? '<div class="kpi-card accent"><div class="kpi-angka">' + pertandingan.menang + ' / ' + pertandingan.kalah + '</div><div class="kpi-label">Menang / Kalah</div></div>'
        : '') +
      '</div>';

    if (tampilPenilaian) {
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('chart', 22) + 'Penilaian per Kategori</div>' +
        penilaian.per_kategori.map(function (k) {
          return EkskulUI.barPercent(k.nama, k.persen, { gradeTampil: tampilGrade });
        }).join('') +
        (penilaian.jumlah_penilaian ? '' : '<p class="muted small mb-0">Belum ada penilaian.</p>') +
        '</div>';
    }

    if (tampilPenilaian && tampilTren) {
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('chart', 22) + 'Tren per Minggu</div>' +
        '<div class="chart-box tall"><canvas id="hv-tren"></canvas></div>' +
        (penilaian.tren_mingguan.length ? '' : '<p class="muted small mb-0">Belum ada data untuk tren.</p>') +
        '</div>';
    }

    if (tampilPenilaian && tampilCatatan) {
      var catatan = EkskulHitung.catatanTerbaru(siswaList, '', '', 5);
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('clipboard', 22) + 'Catatan Pelatih Terbaru</div>' +
        (catatan.length ? '<div class="list-rows">' + catatan.map(function (c) {
          return '<div class="list-row"><div class="grow"><b>' + Utils.esc(c.siswa) + '</b>' +
            '<span>' + Utils.esc(Utils.fmtDate(c.tanggal, true)) + '</span>' +
            '<div class="small muted">' + Utils.esc(c.teks) + '</div></div></div>';
        }).join('') + '</div>' : '<p class="muted mb-0">Belum ada catatan pelatih.</p>') +
        '</div>';
    }

    if (tampilPertandingan) {
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('trophy', 22) + 'Pertandingan Terbaru</div>' +
        UI.table([
          { label: 'Tanggal' }, { label: 'Turnamen' }, { label: 'Hasil', align: 'center' }
        ], pertandingan.daftar.slice(0, 5).map(function (m) {
          return '<td>' + Utils.esc(Utils.fmtDate(m.tanggal)) + '</td>' +
            '<td>' + Utils.esc(m.turnamen) + '</td>' +
            '<td class="align-center">' + UI.statusBadge(m.hasil) + '</td>';
        }), { empty: 'Belum ada pertandingan.' }) +
        '</div>';
    }

    root.innerHTML = html;

    if (tampilTren && penilaian.tren_mingguan.length) {
      EkskulUI.drawLine(root.querySelector('#hv-tren'),
        penilaian.tren_mingguan.map(function (t) { return t.label; }),
        [{ label: 'Persentase (%)', data: penilaian.tren_mingguan.map(function (t) { return t.persen; }), color: '#0b3d91' }],
        { min: 0, max: 100, noLegend: true, yTitle: 'Persentase (%)', xTitle: 'Minggu' });
    }
  }

  /* =====================  BERANDA PELATIH EKSKUL  ===================== */

  function pageHomePelatih(root) {
    var s = session();
    var siswaList = scopedStudents();
    var penilaian = EkskulHitung.ringkasanPenilaian(siswaList, '', '');
    var siswaIds = {};
    siswaList.forEach(function (sx) {
      siswaIds[sx.id] = true;
    });
    var semuaNilai = EkskulStore.where('assessments', function (a) {
      return !!siswaIds[a.siswa_id];
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });
    var terakhir = semuaNilai[0] || null;

    var html = UI.pageHeader('Beranda Pelatih Ekskul',
      'Ringkasan siswa binaan di ' + (s.sekolah_nama || 'sekolah yang dilatih') + '.') +
      '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-angka">' + siswaList.length + '</div><div class="kpi-label">Siswa Binaan</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + penilaian.jumlah_penilaian + '</div><div class="kpi-label">Sesi Dinilai</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + (terakhir ? Utils.esc(Utils.fmtDate(terakhir.tanggal)) : '-') + '</div><div class="kpi-label">Penilaian Terakhir</div></div>' +
      '<div class="kpi-card accent"><div class="kpi-angka">' + (penilaian.keseluruhan === null ? '-' : penilaian.keseluruhan + '%') + '</div>' +
      '<div class="kpi-label">Rata-rata Keseluruhan</div>' +
      (penilaian.keseluruhan_grade ? '<div class="kpi-grade">' + EkskulUI.gradeBadge(penilaian.keseluruhan_grade) + '</div>' : '') +
      '</div>' +
      '</div>';

    // Kartu ringkasan tambahan: kehadiran, pertandingan, pendaftaran menunggu.
    var absensi = EkskulHitung.ringkasanAbsensi(siswaList, '', '');
    var pertandingan = EkskulHitung.ringkasanPertandingan(siswaList, '', '');
    var menunggu = EkskulStore.where('students', function (sx) {
      return sx.status === 'menunggu' && (s.sekolah_ids || []).indexOf(sx.sekolah_id) !== -1;
    }).length;
    html += '<div class="kpi-grid mt-2">' +
      '<div class="kpi-card"><div class="kpi-angka">' + (absensi.keseluruhan === null ? '-' : absensi.keseluruhan + '%') + '</div><div class="kpi-label">Kehadiran Rata-rata</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + pertandingan.jumlah + '</div><div class="kpi-label">Jumlah Pertandingan</div></div>' +
      '<div class="kpi-card"><div class="kpi-angka">' + (pertandingan.rasio_menang === null ? '-' : pertandingan.rasio_menang + '%') + '</div><div class="kpi-label">Rasio Menang</div></div>' +
      (menunggu ? '<div class="kpi-card accent"><div class="kpi-angka">' + menunggu + '</div><div class="kpi-label">Siswa Menunggu Persetujuan</div></div>' : '') +
      '</div>';

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('chart', 22) + 'Rata-rata Nilai per Kategori</div>' +
      penilaian.per_kategori.map(function (k) {
        return EkskulUI.barPercent(k.nama + ' - ' + (k.grade ? k.grade.huruf + ' (' + k.grade.label + ')' : '-'), k.persen);
      }).join('') +
      (penilaian.jumlah_penilaian ? '' : '<p class="muted small mb-0">Belum ada penilaian.</p>') +
      '</div>';

    var daftar = EkskulHitung.ringkasanPerSiswa(siswaList, '', '').sort(function (x, y) {
      var vx = x.keseluruhan === null ? -1 : x.keseluruhan;
      var vy = y.keseluruhan === null ? -1 : y.keseluruhan;
      return vy - vx;
    });
    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('users', 22) + 'Siswa Binaan (Persentase & Grade)</div>' +
      UI.table([
        { label: 'Siswa' }, { label: 'Sekolah' }, { label: 'Jumlah Nilai', align: 'center' },
        { label: 'Keseluruhan', align: 'center' }, { label: 'Grade', align: 'center' }
      ], daftar.map(function (row) {
        return '<td><b>' + Utils.esc(row.siswa.nama) + '</b><div class="small muted">' + Utils.esc(row.siswa.id_siswa || '') + '</div></td>' +
          '<td>' + Utils.esc(EkskulData.namaSekolah(row.siswa.sekolah_id)) + '</td>' +
          '<td class="align-center">' + row.jumlah_penilaian + '</td>' +
          '<td class="align-center">' + EkskulUI.pctGrade(row.keseluruhan) + '</td>' +
          '<td class="align-center">' + (row.grade ? EkskulUI.gradeBadge(row.grade) : '<span class="muted small">Belum ada penilaian</span>') + '</td>';
      }), { empty: 'Belum ada siswa binaan.' }) +
      '</div>';

    root.innerHTML = html;
  }

  /* =====================  PROFIL SISWA  =================================== */

  function pageProfil(root) {
    var s = session();
    if (!isSiswa() && !isPelatih()) {
      root.innerHTML = UI.pageHeader('Profil', 'Halaman ini khusus untuk siswa/siswi dan pelatih.') +
        '<div class="card">' + UI.emptyState('Anda tidak memiliki akses ke halaman ini.', 'alert') + '</div>';
      return;
    }

    var punyaAkun = true;
    var htmlBiodata;
    if (isSiswa()) {
      var me = EkskulStore.find('students', s.siswa_id) || {};
      punyaAkun = !!(me.username && me.password_hash);
      htmlBiodata = '<div class="card">' +
        '<div class="card-title">' + UI.icon('user', 22) + 'Biodata</div>' +
        '<div class="profil-grid">' +
        '<div class="profil-baris"><span class="muted">ID Siswa</span><b>' + Utils.esc(me.id_siswa || '-') + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Nama</span><b>' + Utils.esc(me.nama || '-') + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Kelas</span><b>' + Utils.esc(me.kelas || '-') + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Asal Sekolah</span><b>' + Utils.esc(s.sekolah_nama || EkskulData.namaSekolah(me.sekolah_id)) + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Jenis Kelamin</span><b>' + Utils.esc(me.jk || '-') + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Usia</span><b>' + Utils.esc(me.usia != null ? me.usia + ' tahun' : '-') + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Nama Pengguna</span><b>' + Utils.esc(punyaAkun ? me.username : me.id_siswa || '-') + '</b></div>' +
        '</div>' +
        '</div>';
    } else {
      var pl = EkskulData.pelatihById(s.userId) || {};
      punyaAkun = !!(pl.username && pl.password_hash);
      var sekolahDilatih = (pl.sekolah_ids || []).map(function (id) {
        return EkskulData.namaSekolah(id);
      }).join(', ');
      htmlBiodata = '<div class="card">' +
        '<div class="card-title">' + UI.icon('user', 22) + 'Biodata</div>' +
        '<div class="profil-grid">' +
        '<div class="profil-baris"><span class="muted">Nama</span><b>' + Utils.esc(pl.nama || s.nama || '-') + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Kontak</span><b>' + Utils.esc(pl.kontak || '-') + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Sekolah yang Dilatih</span><b>' + Utils.esc(sekolahDilatih || '-') + '</b></div>' +
        '<div class="profil-baris"><span class="muted">Nama Pengguna</span><b>' + Utils.esc(pl.username || '-') + '</b></div>' +
        '</div>' +
        '</div>';
    }

    var html = UI.pageHeader('Profil Saya', 'Biodata dan pengaturan akun Anda.') + htmlBiodata;

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('settings', 22) + 'Ganti Kata Sandi</div>' +
      (punyaAkun
        ? '<form id="profil-form-ganti" data-no-dirty>' +
        '<div class="field"><label class="label" for="pf-lama">Kata Sandi Lama <span class="req">*</span></label>' +
        '<div class="pw-wrap"><input class="input" type="password" id="pf-lama" autocomplete="current-password">' +
        '<button type="button" class="pw-toggle" data-pw-toggle="pf-lama">Lihat</button></div></div>' +
        '<div class="field"><label class="label" for="pf-baru">Kata Sandi Baru <span class="req">*</span></label>' +
        '<div class="pw-wrap"><input class="input" type="password" id="pf-baru" autocomplete="new-password">' +
        '<button type="button" class="pw-toggle" data-pw-toggle="pf-baru">Lihat</button></div>' +
        '<div class="help">Minimal 6 karakter.</div></div>' +
        '<div class="field"><label class="label" for="pf-baru2">Ulangi Kata Sandi Baru <span class="req">*</span></label>' +
        '<input class="input" type="password" id="pf-baru2" autocomplete="new-password"></div>' +
        '<div class="field-error" id="pf-error"></div>' +
        '<button class="btn" type="submit">Simpan Kata Sandi Baru</button>' +
        '</form>'
        : '<p class="muted mb-0">Akun Anda belum memiliki kata sandi. Hubungi Superadmin untuk membuat kata sandi.</p>') +
      '</div>';

    html += '<div class="card mt-2">' +
      '<button type="button" class="btn btn-danger btn-block" data-eks-logout>Keluar dari Akun</button>' +
      '</div>';

    root.innerHTML = html;

    bindPwToggle(root);
    var form = root.querySelector('#profil-form-ganti');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var lama = root.querySelector('#pf-lama').value;
      var baru = root.querySelector('#pf-baru').value;
      var baru2 = root.querySelector('#pf-baru2').value;
      var err = root.querySelector('#pf-error');
      err.textContent = '';
      if (!lama) { err.textContent = 'Kata sandi lama wajib diisi.'; return; }
      if (baru.length < 6) { err.textContent = 'Kata sandi baru minimal 6 karakter.'; return; }
      if (baru !== baru2) { err.textContent = 'Ketikan kata sandi baru tidak sama.'; return; }
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      EkskulAuth.gantiPasswordSendiri(lama, baru).then(function () {
        form.reset();
        Utils.toast('Kata sandi berhasil diganti.', 'success');
      }, function (ex) {
        err.textContent = ex && ex.message ? ex.message : 'Gagal mengganti kata sandi.';
      }).then(function () {
        btn.disabled = false;
      });
    });
  }

  /* =====================  PENGATURAN (SUPERADMIN)  ===================== */
  // Dua bagian: (a) Pengaturan Role (tab Sekolah/Guru/Siswa/Pelatih +
  //     hak akses tampilan), (b) Pengaturan Grade A-E.

  function hakAksesHtml(role) {
    var labelMap = { sekolah: 'Sekolah', guru: 'Guru Sekolah', siswa: 'Siswa/Siswi', pelatih: 'Pelatih Ekskul' };
    var label = labelMap[role] || role;
    var cfg = EkskulSettings.hakAksesRole(role);
    return '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('settings', 22) + 'Hak Akses Tampilan (' + Utils.esc(label) + ')</div>' +
      '<p class="hint-kecil">Tampilkan atau sembunyikan bagian tampilan untuk role ini. Berlaku di antarmuka dan di tingkat logika. Role ini tetap hanya dapat melihat (tidak dapat mengedit).</p>' +
      EkskulConfig.HAK_AKSES_KEYS.map(function (k) {
        return '<label class="switch-row">' +
          '<input type="checkbox" data-hak-akses="' + Utils.esc(k) + '" data-hak-role="' + Utils.esc(role) + '"' +
          (cfg[k] ? ' checked' : '') + '>' +
          '<span>' + Utils.esc(EkskulConfig.HAK_AKSES_LABEL[k]) + '</span></label>';
      }).join('') +
      '</div>';
  }

  function gradeDraftHtml(list) {
    return '<div class="grade-preview">' + list.map(function (g, i) {
      var atas = i === 0 ? 100 : Number(list[i - 1].min);
      var bawah = Number(g.min);
      return '<div class="grade-baris">' + EkskulUI.gradeBadge({ huruf: g.huruf, label: g.label, warna: String(g.huruf).toLowerCase() }) +
        '<span class="muted small">' + bawah + '% - ' + (i === 0 ? '100' : (atas - 0.1)) + '%</span>' +
        '<div class="bar-track" style="flex:1;min-width:80px"><div class="bar-fill tone-grade-' + String(g.huruf).toLowerCase() + '" style="width:' + Math.max(6, (bawah + atas) / 2) + '%"></div></div>' +
        '</div>';
    }).join('') + '</div>';
  }

  function pagePengaturan(root) {
    if (!isSuperadmin()) {
      root.innerHTML = UI.pageHeader('Pengaturan', 'Menu ini hanya untuk Superadmin.') +
        '<div class="card">' + UI.emptyState('Anda tidak memiliki akses ke menu ini.', 'alert') + '</div>';
      return;
    }
    renderUlang = function () {
      pagePengaturan(root);
    };

    var tab = state.pengaturanTab;
    var html = UI.pageHeader('Pengaturan', 'Kelola role & hak akses tampilan, serta batas grade.') +
      UI.tabs([
        { id: 'role', label: 'Pengaturan Role' },
        { id: 'grade', label: 'Pengaturan Grade' }
      ], tab);

    if (tab === 'role') {
      var rt = state.pengaturanRoleTab;
      html += '<div class="tabs mt-2" role="tablist">' +
        [['sekolah', 'Sekolah'], ['guru', 'Guru'], ['siswa', 'Siswa'], ['pelatih', 'Pelatih']].map(function (p) {
          return '<button type="button" class="tab' + (rt === p[0] ? ' active' : '') + '" data-role-tab="' + p[0] + '" role="tab">' + p[1] + '</button>';
        }).join('') + '</div>';
      if (rt === 'sekolah') {
        html += hakAksesHtml('sekolah') + tabSekolah();
      } else if (rt === 'guru') {
        html += hakAksesHtml('guru') + tabGuru();
      } else if (rt === 'pelatih') {
        html += tabPelatih();
      } else {
        html += hakAksesHtml('siswa') + tabSiswa();
      }

      // Riwayat aktivitas pengelolaan (siapa, kapan, aksi, target).
      var aktivitas = (typeof EkskulData !== 'undefined' && EkskulData.riwayatAktivitas)
        ? EkskulData.riwayatAktivitas(50) : [];
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('clipboard', 22) + 'Riwayat Aktivitas Pengelolaan</div>' +
        '<p class="hint-kecil">Semua aksi pengelolaan user (oleh Superadmin maupun Pelatih) tercatat di sini.</p>' +
        (aktivitas.length
          ? '<div class="list-rows">' + aktivitas.map(function (r) {
            return '<div class="list-row"><div class="grow"><b>' + Utils.esc(r.aksi || '-') + ' — ' + Utils.esc(r.target || '-') + '</b>' +
              '<span>' + Utils.esc(r.waktu ? Utils.fmtDate(String(r.waktu).slice(0, 10), true) + ' ' + String(r.waktu).slice(11, 16) : '-') +
              ' · oleh ' + Utils.esc(r.user_nama || '-') + ' (' + Utils.esc(r.peran || '-') + ')</span>' +
              (r.detail ? '<div class="small muted">' + Utils.esc(r.detail) + '</div>' : '') + '</div></div>';
          }).join('') + '</div>'
          : '<p class="muted mb-0">Belum ada aktivitas pengelolaan.</p>') +
        '</div>';
    } else {
      var draft = state.gradeDraft || EkskulSettings.gradeList().map(function (g) {
        return { huruf: g.huruf, label: g.label, min: g.min };
      });
      state.gradeDraft = draft;
      html += '<div class="card mt-2">' +
        '<div class="card-title">' + UI.icon('target', 22) + 'Pengaturan Grade</div>' +
        '<p class="hint-kecil">Grade ditentukan oleh batas minimum persentase. Batas harus berurutan menurun dan tidak tumpang tindih. Perubahan langsung memengaruhi tampilan grade di semua role.</p>' +
        '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Grade</th><th>Keterangan</th><th>Persentase Minimum (%)</th>' +
        '</tr></thead><tbody>' +
        draft.map(function (g, i) {
          return '<tr>' +
            '<td>' + EkskulUI.gradeBadge({ huruf: g.huruf, label: g.label, warna: String(g.huruf).toLowerCase() }, { compact: true }) + '</td>' +
            '<td><input class="input" data-grade-label="' + i + '" value="' + Utils.esc(g.label) + '"></td>' +
            '<td><input class="input" type="number" min="0" max="100" step="0.5" data-grade-min="' + i + '" value="' + Utils.esc(g.min) + '"></td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="field-error" id="grade-error"></div>' +
        '<div class="flex gap-1 flex-wrap mt-2">' +
        '<button type="button" class="btn" id="grade-simpan">Simpan Pengaturan Grade</button>' +
        '<button type="button" class="btn btn-secondary" id="grade-reset">Kembalikan ke Default</button>' +
        '</div>' +
        '<h3 class="mt-3 mb-1">Pratinjau</h3>' +
        '<div id="grade-preview">' + gradeDraftHtml(draft) + '</div>' +
        '</div>';
    }

    // Cadangan & pemindahan data lokal browser (localStorage + IndexedDB).
    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('save', 22) + 'Cadangan & Pemindahan Data</div>' +
      '<p class="hint-kecil"><b>Ekspor</b> mengunduh seluruh data browser ini (sekolah, guru, pelatih, siswa, penilaian, ' +
      'absensi, jurnal, pertandingan, pengaturan role & grade, foto jurnal) menjadi satu berkas JSON. ' +
      '<b>Impor</b> memindahkan data lokal (atau berkas JSON dari laptop lain) ke Supabase agar tampil di semua perangkat.</p>' +
      '<div class="flex gap-1 flex-wrap items-center">' +
      '<button type="button" class="btn" id="ekspor-cadangan">' + UI.icon('save', 18) + ' Ekspor Cadangan (JSON)</button>' +
      '<button type="button" class="btn btn-secondary" id="ekspor-cadangan-ringan">Ekspor tanpa foto</button>' +
      '</div>' +
      '<div class="flex gap-1 flex-wrap items-center mt-2">' +
      '<button type="button" class="btn btn-secondary" id="impor-lokal">' + UI.icon('refresh', 18) + ' Impor Data Lokal ke Supabase</button>' +
      '<button type="button" class="btn btn-secondary" id="impor-json">Impor dari Berkas JSON</button>' +
      '<button type="button" class="btn btn-danger" id="bersihkan-lokal">Bersihkan data lokal</button>' +
      '<input type="file" id="impor-berkas" accept="application/json,.json" hidden>' +
      '</div>' +
      '<div class="small muted mt-1" id="ekspor-cadangan-status"></div>' +
      '<pre class="small muted" id="impor-laporan" style="white-space:pre-wrap;display:none"></pre>' +
      '</div>';

    root.innerHTML = html;

    root.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.pengaturanTab = btn.getAttribute('data-tab');
        state.gradeDraft = null;
        pagePengaturan(root);
      });
    });
    root.querySelectorAll('[data-role-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.pengaturanRoleTab = btn.getAttribute('data-role-tab');
        pagePengaturan(root);
      });
    });

    function jalanEkspor(tombol, denganBerkas) {
      if (typeof Backup === 'undefined' || !Backup || !Backup.eksporLokal) {
        Utils.toast('Modul cadangan tidak tersedia.', 'danger');
        return;
      }
      tombol.disabled = true;
      var st = root.querySelector('#ekspor-cadangan-status');
      if (st) st.textContent = 'Menyiapkan cadangan...';
      Backup.eksporLokal({ denganBerkas: denganBerkas }).then(function (hasil) {
        tombol.disabled = false;
        var total = hasil.ringkasan.reduce(function (n, r) { return n + r.jumlah; }, 0);
        var pesan = 'Cadangan diunduh: ' + hasil.nama + ' (' + hasil.ringkasan.length +
          ' jenis data, ' + total + ' record' + (denganBerkas ? '' : ', tanpa foto') + ').';
        if (st) st.textContent = pesan;
        Utils.toast(pesan, 'success');
      }, function (err) {
        tombol.disabled = false;
        if (st) st.textContent = '';
        Utils.toast(err && err.message ? err.message : 'Ekspor cadangan gagal.', 'danger');
      });
    }
    var tombolEkspor = root.querySelector('#ekspor-cadangan');
    if (tombolEkspor) tombolEkspor.addEventListener('click', function () { jalanEkspor(tombolEkspor, true); });
    var tombolEksporRingan = root.querySelector('#ekspor-cadangan-ringan');
    if (tombolEksporRingan) tombolEksporRingan.addEventListener('click', function () { jalanEkspor(tombolEksporRingan, false); });

    var kotakImpor = root.querySelector('#impor-laporan');
    function tampilkanLaporanImpor(h) {
      if (kotakImpor) {
        kotakImpor.style.display = 'block';
        kotakImpor.textContent = (typeof Impor !== 'undefined' && Impor && Impor.laporanTeks)
          ? Impor.laporanTeks(h) : JSON.stringify(h, null, 1);
      }
      if (typeof Impor !== 'undefined' && Impor && Impor.tandaiSudahDiimpor) Impor.tandaiSudahDiimpor();
      Utils.toast('Impor selesai: ' + h.total.berhasil + ' berhasil, ' + h.total.dilewati +
        ' dilewati, ' + h.total.bentrok + ' bentrok.', h.total.galat ? 'danger' : 'success');
    }
    function jalankanImpor(tombol) {
      if (typeof Impor === 'undefined' || !Impor) {
        Utils.toast('Modul impor tidak tersedia.', 'danger');
        return;
      }
      tombol.disabled = true;
      if (kotakImpor) { kotakImpor.style.display = 'block'; kotakImpor.textContent = 'Mengimpor...'; }
      Impor.jalankan(null, function (jenis, hasil) {
        if (kotakImpor) kotakImpor.textContent = 'Mengimpor ' + jenis + '... (' + hasil.berhasil + ' berhasil)';
      }).then(function (h) {
        tombol.disabled = false;
        tampilkanLaporanImpor(h);
      }, function (err) {
        tombol.disabled = false;
        if (kotakImpor) kotakImpor.textContent = '';
        Utils.toast(err && err.message ? err.message : 'Impor gagal.', 'danger');
      });
    }
    var tombolImpor = root.querySelector('#impor-lokal');
    if (tombolImpor) {
      tombolImpor.addEventListener('click', function () {
        UI.confirmDialog(
          'Impor SELURUH data lokal browser ini ke Supabase? Data yang sudah ada dan lebih baru tidak akan ditimpa. ' +
          'Jalankan di SETIAP laptop yang pernah dipakai mengisi data.',
          'Konfirmasi Impor Data Lokal'
        ).then(function (ok) {
          if (ok) jalankanImpor(tombolImpor);
        });
      });
    }
    var tombolImporJson = root.querySelector('#impor-json');
    var inputImpor = root.querySelector('#impor-berkas');
    if (tombolImporJson && inputImpor) {
      tombolImporJson.addEventListener('click', function () { inputImpor.click(); });
      inputImpor.addEventListener('change', function () {
        var f = inputImpor.files && inputImpor.files[0];
        if (!f) return;
        if (typeof Impor === 'undefined' || !Impor || !Impor.dariBerkas) return;
        Impor.dariBerkas(f).then(function (h) {
          tampilkanLaporanImpor(h);
          inputImpor.value = '';
        }, function (err) {
          inputImpor.value = '';
          Utils.toast(err && err.message ? err.message : 'Berkas tidak bisa dibaca.', 'danger');
        });
      });
    }
    var tombolBersih = root.querySelector('#bersihkan-lokal');
    if (tombolBersih) {
      tombolBersih.addEventListener('click', function () {
        UI.confirmDialog(
          'Hapus SEMUA data bisnis ekskul di browser ini (localStorage)? Data tidak bisa dikembalikan. ' +
          'Pastikan Anda sudah menjalankan "Impor Data Lokal ke Supabase".',
          'Konfirmasi Bersihkan Data Lokal'
        ).then(function (ok) {
          if (!ok) return;
          if (typeof Impor === 'undefined' || !Impor || !Impor.bersihkanLokal) return;
          var h = Impor.bersihkanLokal();
          Utils.toast('Data lokal dibersihkan (' + h.jumlah + ' kunci dihapus).', 'success');
          pagePengaturan(root);
        });
      });
    }

    if (tab === 'role') {
      var rt2 = state.pengaturanRoleTab;
      if (rt2 === 'sekolah') bindTabSekolah(root);
      else if (rt2 === 'guru') bindTabGuru(root);
      else if (rt2 === 'pelatih') bindTabPelatih(root);
      else bindTabSiswa(root);
      root.querySelectorAll('[data-hak-akses]').forEach(function (box) {
        box.addEventListener('change', function () {
          EkskulSettings.simpanHakAkses(box.getAttribute('data-hak-role'), box.getAttribute('data-hak-akses'), box.checked);
          Utils.toast('Hak akses tampilan diperbarui.', 'success');
        });
      });
    } else {
      function bacaDraft() {
        var d = state.gradeDraft || [];
        root.querySelectorAll('[data-grade-label]').forEach(function (inp) {
          var i = Number(inp.getAttribute('data-grade-label'));
          if (d[i]) d[i].label = inp.value;
        });
        root.querySelectorAll('[data-grade-min]').forEach(function (inp) {
          var i = Number(inp.getAttribute('data-grade-min'));
          if (d[i]) d[i].min = inp.value;
        });
        return d;
      }
      function segarkanPreview() {
        var d = bacaDraft();
        var pv = root.querySelector('#grade-preview');
        if (pv) pv.innerHTML = gradeDraftHtml(d);
      }
      root.querySelectorAll('[data-grade-label], [data-grade-min]').forEach(function (inp) {
        inp.addEventListener('input', segarkanPreview);
      });
      var simpanGrade = root.querySelector('#grade-simpan');
      if (simpanGrade) {
        simpanGrade.addEventListener('click', UI.preventDouble(function () {
          var d = bacaDraft();
          var err = root.querySelector('#grade-error');
          if (err) err.textContent = '';
          EkskulSettings.simpanGrade(d).then(function () {
            Utils.toast('Pengaturan grade tersimpan. Tampilan grade di semua role ikut berubah.', 'success');
            state.gradeDraft = null;
            pagePengaturan(root);
          }, function (ex) {
            if (err) err.textContent = ex && ex.message ? ex.message : 'Gagal menyimpan.';
            Utils.toast(ex && ex.message ? ex.message : 'Gagal menyimpan.', 'danger');
          });
        }));
      }
      var resetGrade = root.querySelector('#grade-reset');
      if (resetGrade) {
        resetGrade.addEventListener('click', UI.preventDouble(function () {
          UI.confirmDialog('Kembalikan batas grade ke pengaturan default (A 85, B 70, C 55, D 40, E 0)?', 'Konfirmasi Reset').then(function (ok) {
            if (!ok) return;
            EkskulSettings.resetGrade().then(function () {
              Utils.toast('Batas grade dikembalikan ke default.', 'success');
              state.gradeDraft = null;
              pagePengaturan(root);
            });
          });
        }));
      }
    }
  }

  /* =====================  JURNAL HARIAN (TAB INPUT ABSENSI)  =========== */
  // Catatan satu sesi latihan: tema/materi, kegiatan, evaluasi, kendala,
  // tindak lanjut + foto dokumentasi. Satu jurnal per sekolah per tanggal.
  // Disimpan memakai mekanisme yang sama dengan data absensi ekskul
  // (EkskulStore) dan foto sebagai berkas di IndexedDB (FileStore).

  // Sekolah yang boleh diisi/dilihat jurnalnya oleh sesi berjalan.
  // Pelatih Ekskul = kontrol penuh (setara Superadmin, sama seperti modul
  // Absensi/Penilaian): semua sekolah dan semua entri boleh dikelola.
  function jurnalSekolahList() {
    var s = session();
    var list;
    if (s.role === 'superadmin' || s.role === 'pelatih') {
      list = EkskulStore.all('schools');
    } else {
      list = EkskulStore.where('schools', function (x) {
        return x.id === s.sekolah_id;
      });
    }
    return list.filter(function (x) {
      return (s.role === 'superadmin' || s.role === 'pelatih') ? x.status === 'aktif' : true;
    }).sort(function (a, b) {
      return String(a.nama).localeCompare(String(b.nama));
    });
  }

  function jurnalBolehKelola(j) {
    var s = session();
    // Superadmin & Pelatih Ekskul: kelola semua entri (kontrol penuh).
    return s.role === 'superadmin' || s.role === 'pelatih';
  }

  function jurnalExisting(sekolahId, tanggal) {
    return EkskulStore.findOne('jurnal', function (j) {
      return j.sekolahId === sekolahId && j.tanggal === tanggal;
    });
  }

  function jurnalSemua() {
    var boleh = {};
    jurnalSekolahList().forEach(function (x) { boleh[x.id] = true; });
    return EkskulStore.where('jurnal', function (j) {
      return !!boleh[j.sekolahId];
    });
  }

  // Jumlah peserta dari data absensi tanggal & sekolah tersebut (hanya-baca).
  function jumlahPeserta(tanggal, sekolahId) {
    if (!tanggal || !sekolahId) return null;
    var rows = EkskulStore.where('attendance', function (a) {
      if (a.tanggal !== tanggal) return false;
      var sx = EkskulStore.find('students', a.siswa_id);
      return !!sx && sx.sekolah_id === sekolahId;
    });
    if (!rows.length) return null;
    var hit = { Hadir: 0, Izin: 0, Sakit: 0, 'Tidak Hadir': 0 };
    rows.forEach(function (a) {
      if (hit[a.status] !== undefined) hit[a.status]++;
    });
    return hit;
  }

  function jumlahPesertaHtml(tanggal, sekolahId) {
    var h = jumlahPeserta(tanggal, sekolahId);
    if (!h) return '-';
    return EkskulConfig.STATUS_KEHADIRAN.map(function (st) {
      return Utils.esc(st) + ' ' + h[st];
    }).join(' · ');
  }

  function ringkasHadir(tanggal, sekolahId) {
    var h = jumlahPeserta(tanggal, sekolahId);
    return h ? ('Hadir ' + h.Hadir) : '-';
  }

  function tabAbsensiHtml() {
    return '<div class="tabs mt-1" role="tablist">' +
      '<button type="button" class="tab' + (state.absensiTab !== 'jurnal' ? ' active' : '') + '" data-tab-abs="absensi">Absensi</button>' +
      '<button type="button" class="tab' + (state.absensiTab === 'jurnal' ? ' active' : '') + '" data-tab-abs="jurnal">Jurnal Harian</button>' +
      '</div>';
  }

  function bindTabAbsensi(root, render) {
    root.querySelectorAll('[data-tab-abs]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tujuan = btn.getAttribute('data-tab-abs');
        if (tujuan === state.absensiTab) return;
        state.absensiTab = tujuan;
        if (tujuan === 'jurnal') state.jurnal.tawarJurnal = false;
        render();
      });
    });
  }

  // Kartu ajakan setelah simpan absensi + pintasan tab jurnal di layar kecil.
  function bantuanJurnalHtml() {
    var tawar = state.jurnal.tawarJurnal
      ? '<div class="card mt-2 kartu-ajak">' +
        '<div class="card-title">' + UI.icon('clipboard', 22) + 'Isi jurnal harian untuk sesi ini?</div>' +
        '<p class="hint-kecil">Catat materi latihan, kendala, dan tindak lanjut sesi yang baru disimpan.</p>' +
        '<button type="button" class="btn btn-secondary btn-block" data-ke-jurnal>Isi Jurnal Harian</button>' +
        '</div>'
      : '';
    var pintasan = '<div class="card mt-2 hanya-hp">' +
      '<div class="card-title">' + UI.icon('clipboard', 22) + 'Jurnal Harian</div>' +
      '<p class="hint-kecil">Tulis catatan sesi latihan pada tab Jurnal Harian.</p>' +
      '<button type="button" class="btn btn-secondary btn-block" data-ke-jurnal>Isi Jurnal Harian</button>' +
      '</div>';
    return tawar + pintasan;
  }

  function bindBantuanJurnal(root, render) {
    root.querySelectorAll('[data-ke-jurnal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.absensiTab = 'jurnal';
        state.jurnal.tawarJurnal = false;
        render();
      });
    });
  }

  /* ---------- Form jurnal + riwayat (di dalam tab Input Absensi) -------- */
  // Jam mulai/selesai dari data absensi (form absensi atau record tersimpan)
  // pada tanggal & sekolah yang sama — dipakai untuk mengisi otomatis.
  function jamAbsensi(tanggal, sekolahId) {
    var mulai = '';
    var selesai = '';
    if (!tanggal || !sekolahId) return { mulai: mulai, selesai: selesai };
    EkskulStore.where('attendance', function (a) {
      if (a.tanggal !== tanggal) return false;
      var sx = EkskulStore.find('students', a.siswa_id);
      return !!sx && sx.sekolah_id === sekolahId;
    }).forEach(function (a) {
      if (!mulai && a.jam_mulai) mulai = a.jam_mulai;
      if (!selesai && a.jam_selesai) selesai = a.jam_selesai;
    });
    return { mulai: mulai, selesai: selesai };
  }

  function pageJurnalPanel(root, stAbs) {
    if (!state.absensiTab) state.absensiTab = 'jurnal';
    var st = state.jurnal;
    var s = session();
    var sekolahList = jurnalSekolahList();

    if (!stAbs.tanggal) stAbs.tanggal = Utils.todayISO();
    if (!stAbs.sekolah_id || !sekolahList.some(function (x) { return x.id === stAbs.sekolah_id; })) {
      stAbs.sekolah_id = sekolahList.length ? sekolahList[0].id : '';
    }

    var existing = jurnalExisting(stAbs.sekolah_id, stAbs.tanggal);

    // Jam latihan otomatis terisi dari absensi bila belum diisi di jurnal.
    if (!st.jam_mulai || !st.jam_selesai) {
      var jamAbs = jamAbsensi(stAbs.tanggal, stAbs.sekolah_id);
      if (!st.jam_mulai && (stAbs.jam_mulai || jamAbs.mulai)) st.jam_mulai = stAbs.jam_mulai || jamAbs.mulai;
      if (!st.jam_selesai && (stAbs.jam_selesai || jamAbs.selesai)) st.jam_selesai = stAbs.jam_selesai || jamAbs.selesai;
    }

    // Aturan: satu jurnal per sekolah per tanggal. Bila sudah ada, form
    // masuk mode edit dan terisi otomatis dengan lencana "Sudah ada, akan
    // diperbarui" sehingga foto & isian lama tidak pernah terhapus.
    if (existing && st.editId !== existing.id) {
      st.editId = existing.id;
      st.jam_mulai = existing.jamMulai || '';
      st.jam_selesai = existing.jamSelesai || '';
      st.tema = existing.tema || '';
      st.tujuan = existing.tujuan || '';
      st.pemanasan = existing.pemanasan || '';
      st.inti = existing.inti || '';
      st.pendinginan = existing.pendinginan || '';
      st.alat = existing.alat || '';
      st.evaluasi = existing.evaluasi || '';
      st.kendala = existing.kendala || '';
      st.tindak_lanjut = existing.tindakLanjut || '';
      st.catatan = existing.catatan || '';
      st.foto = (existing.foto || []).map(function (f) {
        return { fid: f.fid, nama: f.nama, tipe: f.tipe, ukuran: f.ukuran, url: '' };
      });
      if (typeof FileStore !== 'undefined') {
        st.foto.forEach(function (f) {
          if (f.fid) FileStore.url(f.fid).then(function (u) {
            f.url = u || '';
            renderJ();
          }).catch(function () {});
        });
      }
    } else if (!existing && st.editId) {
      // Tanggal/sekolah pindah ke sesi yang belum punya jurnal.
      st.editId = null;
    }
    function renderJ() {
      if (typeof pageJurnalPanel === 'function') pageJurnalPanel(root, stAbs);
    }

    var opsiSekolah = sekolahList.length
      ? sekolahList.map(function (x) {
        return '<option value="' + Utils.esc(x.id) + '"' + (x.id === stAbs.sekolah_id ? ' selected' : '') + '>' +
          Utils.esc(x.nama) + '</option>';
      }).join('')
      : '<option value="" selected>Belum ada sekolah. Tambahkan di menu Pengguna</option>';

    var html = UI.pageHeader('Jurnal Harian', 'Catatan satu sesi latihan: materi, kegiatan, evaluasi, kendala, dan tindak lanjut.') +
      tabAbsensiHtml() +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('clipboard', 22) + 'Data Sesi' +
      (existing ? ' ' + UI.badge('Jurnal sudah ada, akan diperbarui', 'warn') : '') + '</div>' +
      '<div class="filter-ekskul cols-2">' +
      '<div class="field"><label class="label" for="jn-tanggal">Tanggal Latihan <span class="req">*</span></label>' +
      '<input class="input" type="date" id="jn-tanggal" value="' + Utils.esc(stAbs.tanggal) + '"></div>' +
      '<div class="field"><label class="label" for="jn-sekolah">Sekolah <span class="req">*</span></label>' +
      '<select class="input" id="jn-sekolah"' + (sekolahList.length ? '' : ' disabled') + '>' + opsiSekolah + '</select></div>' +
      '<div class="field"><label class="label" for="jn-jam-mulai">Jam Mulai</label>' +
      '<input class="input" type="time" id="jn-jam-mulai" value="' + Utils.esc(st.jam_mulai || '') + '"></div>' +
      '<div class="field"><label class="label" for="jn-jam-selesai">Jam Selesai</label>' +
      '<input class="input" type="time" id="jn-jam-selesai" value="' + Utils.esc(st.jam_selesai || '') + '"></div>' +
      '</div>' +
      '<div class="field"><label class="label" for="jn-tema">Tema / Materi Latihan <span class="req">*</span></label>' +
      '<input class="input" type="text" id="jn-tema" maxlength="120" placeholder="contoh: Footwork dan netting" value="' + Utils.esc(st.tema) + '">' +
      '<div class="field-error" id="jn-tema-error"></div></div>' +
      '<div class="field"><label class="label" for="jn-tujuan">Tujuan Latihan</label>' +
      '<textarea class="input" rows="2" id="jn-tujuan">' + Utils.esc(st.tujuan) + '</textarea></div>' +
      '</div>';

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('activity', 22) + 'Kegiatan Latihan</div>' +
      '<div class="field"><label class="label" for="jn-pemanasan">Pemanasan</label>' +
      '<textarea class="input" rows="2" id="jn-pemanasan" placeholder="contoh: peregangan dinamis 10 menit">' + Utils.esc(st.pemanasan) + '</textarea></div>' +
      '<div class="field"><label class="label" for="jn-inti">Inti Latihan</label>' +
      '<textarea class="input" rows="3" id="jn-inti" placeholder="contoh: drill netting 3x10 menit">' + Utils.esc(st.inti) + '</textarea></div>' +
      '<div class="field"><label class="label" for="jn-pendinginan">Pendinginan</label>' +
      '<textarea class="input" rows="2" id="jn-pendinginan">' + Utils.esc(st.pendinginan) + '</textarea></div>' +
      '<div class="field"><label class="label" for="jn-alat">Alat / Fasilitas yang Digunakan</label>' +
      '<input class="input" type="text" id="jn-alat" placeholder="contoh: 4 kok, 2 lapangan" value="' + Utils.esc(st.alat) + '"></div>' +
      '<div class="field"><label class="label">Jumlah Peserta</label>' +
      '<input class="input" type="text" id="jn-peserta" value="' + Utils.esc(jumlahPesertaHtml(stAbs.tanggal, stAbs.sekolah_id)) + '" readonly>' +
      '<div class="help">Terisi otomatis dari data absensi tanggal dan sekolah ini.</div></div>' +
      '<div class="field"><label class="label" for="jn-evaluasi">Evaluasi Sesi</label>' +
      '<textarea class="input" rows="2" id="jn-evaluasi" placeholder="bagaimana jalannya latihan dan capaian secara umum">' + Utils.esc(st.evaluasi) + '</textarea></div>' +
      '<div class="field"><label class="label" for="jn-kendala">Kendala yang Dihadapi</label>' +
      '<textarea class="input" rows="2" id="jn-kendala">' + Utils.esc(st.kendala) + '</textarea></div>' +
      '<div class="field"><label class="label" for="jn-tindak">Tindak Lanjut / Rencana Pertemuan Berikutnya</label>' +
      '<textarea class="input" rows="2" id="jn-tindak">' + Utils.esc(st.tindak_lanjut) + '</textarea></div>' +
      '<div class="field"><label class="label">Dokumentasi Foto (opsional, maksimal 3)</label>' +
      EkskulUI.uploadFotoHtml('jurnal', { help: 'JPG/PNG/WEBP, file asli maksimal 10 MB, otomatis dikompres di bawah 2 MB.' }) +
      '</div>' +
      '<div class="field"><label class="label" for="jn-catatan">Catatan Tambahan (opsional)</label>' +
      '<textarea class="input" rows="2" id="jn-catatan">' + Utils.esc(st.catatan) + '</textarea></div>' +
      '<div class="field-error" id="jn-error"></div>' +
      '<button type="button" class="btn btn-block" id="jn-simpan">' + UI.icon('save', 18) +
      'Simpan Jurnal</button>' +
      '<button type="button" class="btn btn-ghost btn-block mt-1" id="jn-batal">Batal</button>' +
      '</div>';

    // ---- Riwayat jurnal ----
    var f = st;
    var rowsData = jurnalSemua().filter(function (j) {
      if (f.f_sekolah && j.sekolahId !== f.f_sekolah) return false;
      if (f.f_dari && j.tanggal < f.f_dari) return false;
      if (f.f_sampai && j.tanggal > f.f_sampai) return false;
      if (f.f_cari && String(j.tema || '').toLowerCase().indexOf(String(f.f_cari).toLowerCase()) === -1) return false;
      return true;
    }).sort(function (a, b) {
      return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
    });

    var isiBaris = function (j, kartu) {
      var namaSekolah = EkskulData.namaSekolah(j.sekolahId);
      var aksi = jurnalBolehKelola(j)
        ? '<button type="button" class="btn btn-sm btn-secondary" data-jurnal-edit="' + Utils.esc(j.id) + '">Edit</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-jurnal-hapus="' + Utils.esc(j.id) + '">Hapus</button>'
        : '<span class="small muted">Hanya lihat</span>';
      if (kartu) {
        return '<div class="list-row"><div class="grow">' +
          '<b>' + Utils.esc(j.tema || '(tanpa tema)') + '</b>' +
          '<span>' + Utils.esc(Utils.fmtDate(j.tanggal)) + ' · ' + Utils.esc(namaSekolah) + '</span>' +
          '<div class="small muted">Peserta hadir: ' + Utils.esc(ringkasHadir(j.tanggal, j.sekolahId)) +
          ' · ' + Utils.esc((j.diinputOleh && j.diinputOleh.nama) || '-') + '</div></div>' +
          '<div class="flex gap-1 flex-wrap">' +
          '<button type="button" class="btn btn-sm btn-secondary" data-jurnal-detail="' + Utils.esc(j.id) + '">Lihat Detail</button>' +
          aksi + '</div></div>';
      }
      return '<td>' + Utils.esc(Utils.fmtDate(j.tanggal)) + '</td>' +
        '<td>' + Utils.esc(namaSekolah) + '</td>' +
        '<td>' + Utils.esc(j.tema || '-') + '</td>' +
        '<td class="align-center">' + Utils.esc(ringkasHadir(j.tanggal, j.sekolahId)) + '</td>' +
        '<td>' + Utils.esc((j.diinputOleh && j.diinputOleh.nama) || '-') + '</td>' +
        '<td class="align-right">' +
        '<button type="button" class="btn btn-sm btn-secondary" data-jurnal-detail="' + Utils.esc(j.id) + '">Lihat Detail</button> ' +
        aksi + '</td>';
    };

    html += '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('calendar', 22) + 'Riwayat Jurnal</div>' +
      '<div class="filter-ekskul cols-3">' +
      '<div class="field"><label class="label" for="jn-f-sekolah">Sekolah</label>' +
      '<select class="input" id="jn-f-sekolah">' +
      '<option value="">-- Semua sekolah --</option>' +
      sekolahList.map(function (x) {
        return '<option value="' + Utils.esc(x.id) + '"' + (f.f_sekolah === x.id ? ' selected' : '') + '>' + Utils.esc(x.nama) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label class="label" for="jn-f-dari">Dari Tanggal</label>' +
      '<input class="input" type="date" id="jn-f-dari" value="' + Utils.esc(f.f_dari || '') + '"></div>' +
      '<div class="field"><label class="label" for="jn-f-sampai">Sampai Tanggal</label>' +
      '<input class="input" type="date" id="jn-f-sampai" value="' + Utils.esc(f.f_sampai || '') + '"></div>' +
      '</div>' +
      '<div class="field"><label class="label" for="jn-f-cari">Cari Tema</label>' +
      '<input class="input" type="search" id="jn-f-cari" value="' + Utils.esc(f.f_cari || '') + '" placeholder="contoh: footwork"></div>';

    if (!rowsData.length) {
      html += UI.emptyState('Belum ada jurnal.', 'clipboard');
    } else {
      html += '<div class="jurnal-tabel">' + UI.table([
        { label: 'Tanggal' }, { label: 'Sekolah' }, { label: 'Tema' },
        { label: 'Peserta Hadir', align: 'center' }, { label: 'Penginput' }, { label: 'Aksi', align: 'right' }
      ], rowsData.map(function (j) { return isiBaris(j, false); }), { empty: 'Belum ada jurnal.' }) + '</div>';
      html += '<div class="jurnal-kartu list-rows">' + rowsData.map(function (j) {
        return isiBaris(j, true);
      }).join('') + '</div>';
    }
    html += '</div>';

    root.innerHTML = html;
    EkskulUI.bindUploadFoto(root, st.foto, function () {});
    bindTabAbsensi(root, function () { pageAbsensi(root); });
    bindBantuanJurnal(root, function () { pageAbsensi(root); });

    function render() { pageJurnalPanel(root, stAbs); }

    var t = root.querySelector('#jn-tanggal');
    if (t) t.addEventListener('change', function (e) {
      stAbs.tanggal = e.target.value;
      st.jam_mulai = ''; st.jam_selesai = '';
      render();
    });
    var sk = root.querySelector('#jn-sekolah');
    if (sk) sk.addEventListener('change', function (e) {
      stAbs.sekolah_id = e.target.value;
      render();
    });

    // Field lain disimpan ke draft (tanpa render ulang agar fokus tetap).
    var bidang = {
      'jn-jam-mulai': 'jam_mulai', 'jn-jam-selesai': 'jam_selesai', 'jn-tema': 'tema',
      'jn-tujuan': 'tujuan', 'jn-pemanasan': 'pemanasan', 'jn-inti': 'inti',
      'jn-pendinginan': 'pendinginan', 'jn-alat': 'alat', 'jn-evaluasi': 'evaluasi',
      'jn-kendala': 'kendala', 'jn-tindak': 'tindak_lanjut', 'jn-catatan': 'catatan'
    };
    Object.keys(bidang).forEach(function (id) {
      var el = root.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('input', function (e) {
        st[bidang[id]] = e.target.value;
        if (EkskulApp && EkskulApp.setDirty) EkskulApp.setDirty(true);
      });
    });

    // Filter riwayat.
    var fSek = root.querySelector('#jn-f-sekolah');
    if (fSek) fSek.addEventListener('change', function (e) { f.f_sekolah = e.target.value; render(); });
    var fDari = root.querySelector('#jn-f-dari');
    if (fDari) fDari.addEventListener('change', function (e) { f.f_dari = e.target.value; render(); });
    var fSampai = root.querySelector('#jn-f-sampai');
    if (fSampai) fSampai.addEventListener('change', function (e) { f.f_sampai = e.target.value; render(); });
    var fCari = root.querySelector('#jn-f-cari');
    if (fCari) fCari.addEventListener('input', function (e) {
      f.f_cari = e.target.value;
      var pos = e.target.selectionStart;
      render();
      var lagi = root.querySelector('#jn-f-cari');
      if (lagi) { lagi.focus(); try { lagi.setSelectionRange(pos, pos); } catch (e2) {} }
    });

    root.querySelectorAll('[data-jurnal-detail]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var j = EkskulStore.find('jurnal', btn.getAttribute('data-jurnal-detail'));
        if (j) bukaDetailJurnal(j);
      });
    });
    root.querySelectorAll('[data-jurnal-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var j = EkskulStore.find('jurnal', btn.getAttribute('data-jurnal-edit'));
        if (!j) return;
        st.tema = j.tema || ''; st.tujuan = j.tujuan || '';
        st.pemanasan = j.pemanasan || ''; st.inti = j.inti || ''; st.pendinginan = j.pendinginan || '';
        st.alat = j.alat || ''; st.evaluasi = j.evaluasi || ''; st.kendala = j.kendala || '';
        st.tindak_lanjut = j.tindakLanjut || ''; st.catatan = j.catatan || '';
        st.jam_mulai = j.jamMulai || ''; st.jam_selesai = j.jamSelesai || '';
        st.foto = (j.foto || []).map(function (f2) {
          return { fid: f2.fid, nama: f2.nama, tipe: f2.tipe, ukuran: f2.ukuran, url: '' };
        });
        if (typeof FileStore !== 'undefined') {
          st.foto.forEach(function (f2) {
            if (f2.fid) FileStore.url(f2.fid).then(function (u) {
              f2.url = u || '';
              render();
            }).catch(function () {});
          });
        }
        stAbs.tanggal = j.tanggal;
        stAbs.sekolah_id = j.sekolahId;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    root.querySelectorAll('[data-jurnal-hapus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        UI.confirmDialog('Hapus jurnal ini? Data yang dihapus tidak bisa dikembalikan.', 'Konfirmasi Hapus')
          .then(function (ok) {
            if (!ok) return;
            EkskulStore.remove('jurnal', btn.getAttribute('data-jurnal-hapus'));
            Utils.toast('Jurnal dihapus.', 'success');
            render();
          });
      });
    });

    var batal = root.querySelector('#jn-batal');
    if (batal) {
      batal.addEventListener('click', function () {
        var bersih = function () {
          st.jam_mulai = ''; st.jam_selesai = ''; st.tema = ''; st.tujuan = '';
          st.pemanasan = ''; st.inti = ''; st.pendinginan = ''; st.alat = '';
          st.evaluasi = ''; st.kendala = ''; st.tindak_lanjut = ''; st.catatan = '';
          st.foto = [];
          st.editId = null;
          if (EkskulApp && EkskulApp.setDirty) EkskulApp.setDirty(false);
          render();
        };
        if (st.tema || st.tujuan || st.pemanasan || st.inti || st.pendinginan || st.evaluasi || st.kendala || st.tindak_lanjut || st.catatan) {
          UI.confirmDialog('Data belum disimpan, yakin membatalkan?', 'Konfirmasi Batal').then(function (ok) {
            if (ok) bersih();
          });
        } else {
          bersih();
        }
      });
    }

    var simpan = root.querySelector('#jn-simpan');
    if (simpan) {
      simpan.addEventListener('click', UI.preventDouble(function () {
        var err = root.querySelector('#jn-error');
        var errTema = root.querySelector('#jn-tema-error');
        if (err) err.textContent = '';
        if (errTema) errTema.textContent = '';
        if (!stAbs.tanggal) {
          if (err) err.textContent = 'Tanggal latihan wajib diisi.';
          return;
        }
        if (!stAbs.sekolah_id) {
          if (err) err.textContent = 'Sekolah wajib dipilih.';
          return;
        }
        if (!String(st.tema || '').trim()) {
          if (errTema) errTema.textContent = 'Tema / materi latihan wajib diisi.';
          return;
        }
        var kegiatan = String(st.pemanasan || '') + String(st.inti || '') + String(st.pendinginan || '');
        if (!kegiatan.trim() && !String(st.evaluasi || '').trim() && !String(st.catatan || '').trim()) {
          if (err) err.textContent = 'Isi minimal salah satu dari Kegiatan Latihan, Evaluasi Sesi, atau Catatan Tambahan.';
          return;
        }
        var s = session();
        var payload = {
          sekolahId: stAbs.sekolah_id,
          tanggal: stAbs.tanggal,
          jamMulai: st.jam_mulai || '',
          jamSelesai: st.jam_selesai || '',
          tema: String(st.tema).trim(),
          tujuan: st.tujuan || '',
          pemanasan: st.pemanasan || '',
          inti: st.inti || '',
          pendinginan: st.pendinginan || '',
          alat: st.alat || '',
          evaluasi: st.evaluasi || '',
          kendala: st.kendala || '',
          tindakLanjut: st.tindak_lanjut || '',
          catatan: st.catatan || '',
          foto: (st.foto || []).filter(function (f2) { return !!f2.fid; }).map(function (f2) {
            return { fid: f2.fid, nama: f2.nama, tipe: f2.tipe, ukuran: f2.ukuran };
          }),
          diinputOleh: { id: s.userId || '', nama: s.nama || '', peran: s.role || '' },
          diperbaruiPada: new Date().toISOString()
        };
        var ada = jurnalExisting(stAbs.sekolah_id, stAbs.tanggal);
        if (ada) {
          EkskulStore.update('jurnal', ada.id, payload);
          st.editId = ada.id;
          Utils.toast('Jurnal berhasil diperbarui.', 'success');
        } else {
          payload.dibuatPada = payload.diperbaruiPada;
          var tersimpanBaru = EkskulStore.insert('jurnal', payload);
          st.editId = tersimpanBaru.id;
          Utils.toast('Jurnal berhasil disimpan.', 'success');
        }
        // Form tetap menampilkan isi tersimpan (mode edit) supaya penyimpanan
        // berikutnya tidak menghapus foto / isian yang sudah ada.
        if (EkskulApp && EkskulApp.setDirty) EkskulApp.setDirty(false);
        render();
      }));
    }
  }

  /* ---------- Detail jurnal (modal + cetak/unduh PDF) ------------------- */
  function jurnalCetakHtml(j) {
    var foto = (j.foto || []).map(function (f) {
      var src = f.url || '';
      return '<div class="cetak-foto">' + (src ? '<img src="' + Utils.esc(src) + '" alt="foto">' : '') +
        '<div class="small muted">' + Utils.esc(f.nama || 'foto') + '</div></div>';
    }).join('');
    return '<div class="cetak-jurnal">' +
      '<div class="cetak-kepala">' +
      '<img src="assets/logo-pb-trisula.png" alt="logo" width="52" height="52">' +
      '<div><h1 class="cetak-judul">JURNAL HARIAN EKSTRAKURIKULER</h1>' +
      '<div class="small">' + Utils.esc(EkskulData.namaSekolah(j.sekolahId)) + ' · ' + Utils.esc(Utils.fmtDate(j.tanggal)) + '</div></div>' +
      '</div>' +
      '<table class="cetak-tabel"><tbody>' +
      '<tr><th>Jam Latihan</th><td>' + Utils.esc((j.jamMulai || '-') + ' - ' + (j.jamSelesai || '-')) + '</td></tr>' +
      '<tr><th>Tema / Materi</th><td>' + Utils.esc(j.tema || '-') + '</td></tr>' +
      '<tr><th>Tujuan</th><td>' + Utils.esc(j.tujuan || '-') + '</td></tr>' +
      '<tr><th>Pemanasan</th><td>' + Utils.esc(j.pemanasan || '-') + '</td></tr>' +
      '<tr><th>Inti Latihan</th><td>' + Utils.esc(j.inti || '-') + '</td></tr>' +
      '<tr><th>Pendinginan</th><td>' + Utils.esc(j.pendinginan || '-') + '</td></tr>' +
      '<tr><th>Alat / Fasilitas</th><td>' + Utils.esc(j.alat || '-') + '</td></tr>' +
      '<tr><th>Jumlah Peserta</th><td>' + Utils.esc(jumlahPesertaHtml(j.tanggal, j.sekolahId)) + '</td></tr>' +
      '<tr><th>Evaluasi Sesi</th><td>' + Utils.esc(j.evaluasi || '-') + '</td></tr>' +
      '<tr><th>Kendala</th><td>' + Utils.esc(j.kendala || '-') + '</td></tr>' +
      '<tr><th>Tindak Lanjut</th><td>' + Utils.esc(j.tindakLanjut || '-') + '</td></tr>' +
      '<tr><th>Catatan Tambahan</th><td>' + Utils.esc(j.catatan || '-') + '</td></tr>' +
      '<tr><th>Penginput</th><td>' + Utils.esc((j.diinputOleh && j.diinputOleh.nama) || '-') +
      ' (' + Utils.esc((j.diinputOleh && j.diinputOleh.peran) || '-') + ')</td></tr>' +
      '</tbody></table>' +
      (foto ? '<h3 class="mt-2">Dokumentasi Foto</h3><div class="cetak-foto-grid">' + foto + '</div>' : '') +
      '</div>';
  }

  function bukaDetailJurnal(j) {
    // Siapkan URL foto (Blob IndexedDB -> object URL) sebelum tampil.
    var janji = Promise.resolve();
    if (typeof FileStore !== 'undefined') {
      janji = Promise.all((j.foto || []).map(function (f) {
        if (f.url) return Promise.resolve();
        return FileStore.url(f.fid).then(function (u) {
          f.url = u || '';
        }).catch(function () { f.url = ''; });
      }));
    }
    janji.then(function () {
      var isi = jurnalCetakHtml(j);
      var host = document.getElementById('modal-host');
      host.innerHTML = UI.modalShell('modal-jurnal', 'Detail Jurnal Harian', isi,
        '<button type="button" class="btn btn-secondary" id="jn-cetak">Cetak / Unduh PDF</button>' +
        '<button type="button" class="btn btn-ghost" data-modal-close="modal-jurnal">Tutup</button>');
      UI.openModal('modal-jurnal');
      host.querySelectorAll('.cetak-foto img').forEach(function (img) {
        img.addEventListener('click', function () {
          window.open(img.getAttribute('src'), '_blank');
        });
      });
      var cetak = host.querySelector('#jn-cetak');
      if (cetak) {
        cetak.addEventListener('click', function () {
          window.print();
        });
      }
    });
  }

  /* ---------- Menu "Jurnal Harian" hanya-lihat (Sekolah/Guru/Siswa) ----- */
  function pageJurnalView(root) {
    if (!bolehTampil('jurnal')) {
      root.innerHTML = UI.pageHeader('Jurnal Harian', 'Hanya-lihat.') +
        '<div class="card">' + UI.emptyState('Anda tidak memiliki akses ke menu ini.', 'alert') + '</div>';
      return;
    }
    var st = { f_sekolah: '', f_dari: '', f_sampai: '', f_cari: '' };
    var sekolahList = jurnalSekolahList();

    function render() {
      var rowsData = jurnalSemua().filter(function (j) {
        if (st.f_dari && j.tanggal < st.f_dari) return false;
        if (st.f_sampai && j.tanggal > st.f_sampai) return false;
        if (st.f_cari && String(j.tema || '').toLowerCase().indexOf(String(st.f_cari).toLowerCase()) === -1) return false;
        return true;
      }).sort(function (a, b) {
        return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0;
      });

      var html = UI.pageHeader('Jurnal Harian', 'Catatan sesi latihan ekstrakurikuler (hanya-lihat).') +
        '<div class="card">' +
        '<div class="card-title">' + UI.icon('search', 22) + 'Filter</div>' +
        '<div class="filter-ekskul cols-2">' +
        '<div class="field"><label class="label" for="jv-dari">Dari Tanggal</label>' +
        '<input class="input" type="date" id="jv-dari" value="' + Utils.esc(st.f_dari || '') + '"></div>' +
        '<div class="field"><label class="label" for="jv-sampai">Sampai Tanggal</label>' +
        '<input class="input" type="date" id="jv-sampai" value="' + Utils.esc(st.f_sampai || '') + '"></div>' +
        '</div>' +
        '<div class="field"><label class="label" for="jv-cari">Cari Tema</label>' +
        '<input class="input" type="search" id="jv-cari" value="' + Utils.esc(st.f_cari || '') + '"></div>' +
        '</div>';

      html += '<div class="card mt-2"><div class="card-title">' + UI.icon('clipboard', 22) + 'Daftar Jurnal</div>';
      if (!rowsData.length) {
        html += UI.emptyState('Belum ada jurnal.', 'clipboard');
      } else {
        html += '<div class="list-rows">' + rowsData.map(function (j) {
          return '<div class="list-row"><div class="grow">' +
            '<b>' + Utils.esc(j.tema || '(tanpa tema)') + '</b>' +
            '<span>' + Utils.esc(Utils.fmtDate(j.tanggal)) + ' · ' + Utils.esc(EkskulData.namaSekolah(j.sekolahId)) + '</span>' +
            '<div class="small muted">Peserta hadir: ' + Utils.esc(ringkasHadir(j.tanggal, j.sekolahId)) + '</div></div>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-jurnal-detail="' + Utils.esc(j.id) + '">Lihat Detail</button>' +
            '</div>';
        }).join('') + '</div>';
      }
      html += '</div>';
      root.innerHTML = html;

      var d = root.querySelector('#jv-dari');
      if (d) d.addEventListener('change', function (e) { st.f_dari = e.target.value; render(); });
      var s2 = root.querySelector('#jv-sampai');
      if (s2) s2.addEventListener('change', function (e) { st.f_sampai = e.target.value; render(); });
      var c = root.querySelector('#jv-cari');
      if (c) c.addEventListener('input', function (e) {
        st.f_cari = e.target.value;
        var pos = e.target.selectionStart;
        render();
        var lagi = root.querySelector('#jv-cari');
        if (lagi) { lagi.focus(); try { lagi.setSelectionRange(pos, pos); } catch (e2) {} }
      });
      root.querySelectorAll('[data-jurnal-detail]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var j = EkskulStore.find('jurnal', btn.getAttribute('data-jurnal-detail'));
          if (j) bukaDetailJurnal(j);
        });
      });
    }
    render();
  }


  return {
    home: pageHome,
    pengguna: pagePengguna,
    pengaturan: pagePengaturan,
    penilaian: pagePenilaian,
    riwayatPenilaian: pageRiwayatPenilaian,
    pengelolaUser: pagePengelolaUser,
    absensi: pageAbsensi,
    jurnal: pageJurnalView,
    pertandingan: pagePertandingan,
    profil: pageProfil,
    state: state
  };
})();
