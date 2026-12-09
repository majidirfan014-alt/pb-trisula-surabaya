/* ======================================================================
   DataAPI - SATU lapisan akses data untuk seluruh aplikasi.

   Semua baca/tulis data bisnis (PB Trisula maupun Ekstrakurikuler) lewat
   modul ini, supaya tidak ada lagi data yang hanya tersimpan di satu
   perangkat. Modul ini:
   - mendaftarkan SEMUA entitas ke mesin sinkronisasi Cloud (Supabase)
   - membaca/menulis lewat Store (pbts_*) atau EkskulStore (ekskul_*)
   - menangani kondisi offline/gagal dengan status + pesan "Coba lagi"
   - mengunggah berkas ke Supabase Storage (bukan hanya IndexedDB)

   Penyimpanan lokal tetap dipakai sebagai CACHE OFFLINE (diperlukan agar
   aplikasi tetap jalan tanpa jaringan), bukan sebagai sumber data tunggal.
   ====================================================================== */
var DataAPI = (function () {

  // ---- Daftar seluruh entitas data bisnis -----------------------------
  // sumber: 'pbts'  -> Store (localStorage prefix pbts_)
  //         'eks'   -> EkskulStore (localStorage prefix ekskul_)
  // cloud : nama koleksi di tabel Supabase (nanti: nama tabel relasional)
  var ENTITAS = [
    // --- Modul PB Trisula ---
    { nama: 'users', sumber: 'pbts', cloud: 'users', tabel: 'profil' },
    { nama: 'athletes', sumber: 'pbts', cloud: 'athletes', tabel: 'atlet' },
    { nama: 'attendance', sumber: 'pbts', cloud: 'attendance', tabel: 'kehadiran' },
    { nama: 'absensi_asisten', sumber: 'pbts', cloud: 'absensi_asisten', tabel: 'absensi_asisten' },
    { nama: 'logbook_entries', sumber: 'pbts', cloud: 'logbook_entries', tabel: 'logbook' },
    { nama: 'log_parameters', sumber: 'pbts', cloud: 'log_parameters', tabel: 'parameter_logbook' },
    { nama: 'physical_tests', sumber: 'pbts', cloud: 'physical_tests', tabel: 'tes_fisik' },
    { nama: 'test_types', sumber: 'pbts', cloud: 'test_types', tabel: 'jenis_tes' },
    { nama: 'monitoring', sumber: 'pbts', cloud: 'monitoring', tabel: 'monitoring' },
    { nama: 'matches', sumber: 'pbts', cloud: 'matches', tabel: 'pertandingan' },
    { nama: 'match_kategori', sumber: 'pbts', cloud: 'match_kategori', tabel: 'kategori_pertandingan' },
    { nama: 'keuangan_tagihan', sumber: 'pbts', cloud: 'keuangan_tagihan', tabel: 'tagihan' },
    { nama: 'keuangan_pembayaran', sumber: 'pbts', cloud: 'keuangan_pembayaran', tabel: 'pembayaran' },
    { nama: 'keuangan_rekening', sumber: 'pbts', cloud: 'keuangan_rekening', tabel: 'rekening' },
    { nama: 'keuangan_audit', sumber: 'pbts', cloud: 'keuangan_audit', tabel: 'audit_keuangan' },
    { nama: 'pembayaran', sumber: 'pbts', cloud: 'pembayaran', tabel: 'pembayaran' },
    { nama: 'jadwal_sesi', sumber: 'pbts', cloud: 'jadwal_sesi', tabel: 'jadwal_sesi' },
    { nama: 'lokasi_latihan', sumber: 'pbts', cloud: 'lokasi_latihan', tabel: 'lokasi_latihan' },
    { nama: 'menu_config', sumber: 'pbts', cloud: 'menu_config', tabel: 'menu_config' },

    // --- Modul Ekstrakurikuler ---
    { nama: 'schools', sumber: 'eks', cloud: 'eks_sekolah', tabel: 'eks_sekolah' },
    { nama: 'teachers', sumber: 'eks', cloud: 'eks_guru', tabel: 'eks_guru' },
    { nama: 'coaches', sumber: 'eks', cloud: 'eks_pelatih', tabel: 'eks_pelatih' },
    { nama: 'students', sumber: 'eks', cloud: 'eks_siswa', tabel: 'eks_siswa' },
    { nama: 'parameters', sumber: 'eks', cloud: 'eks_parameter', tabel: 'eks_parameter' },
    { nama: 'categories', sumber: 'eks', cloud: 'eks_kategori', tabel: 'eks_kategori' },
    { nama: 'assessments', sumber: 'eks', cloud: 'eks_penilaian', tabel: 'eks_penilaian' },
    { nama: 'attendance', sumber: 'eks', cloud: 'eks_absensi', tabel: 'eks_absensi' },
    { nama: 'jurnal', sumber: 'eks', cloud: 'eks_jurnal', tabel: 'eks_jurnal' },
    { nama: 'matches', sumber: 'eks', cloud: 'eks_pertandingan', tabel: 'eks_pertandingan' },
    { nama: 'settings', sumber: 'eks', cloud: 'eks_pengaturan', tabel: 'eks_pengaturan' },
    { nama: 'activity_log', sumber: 'eks', cloud: 'eks_aktivitas', tabel: 'eks_aktivitas' }
  ];

  var index = {};
  ENTITAS.forEach(function (e) { index[e.cloud] = e; });

  function entitas(cloud) { return index[cloud] || null; }

  // Apakah modul penyimpanan untuk entitas ini benar-benar dimuat di halaman
  // ini? Halaman PB Trisula (app.html) TIDAK memuat EkskulStore dan halaman
  // Ekstrakurikuler TIDAK memuat Store. Tanpa pengecekan ini, sinkronisasi
  // akan menganggap koleksi milik modul lain kosong lalu menimpanya.
  function tersedia(cloud) {
    var e = entitas(cloud);
    if (!e) return false;
    if (e.sumber === 'eks') {
      return typeof EkskulStore !== 'undefined' && !!EkskulStore;
    }
    return typeof Store !== 'undefined' && !!Store;
  }

  function kunciLokal(e) {
    return (e.sumber === 'eks' ? 'ekskul_' : 'pbts_') + e.nama;
  }

  // ---- Baca / tulis --------------------------------------------------
  function baca(cloud) {
    var e = entitas(cloud);
    if (!e) return [];
    try {
      if (e.sumber === 'eks') {
        return (typeof EkskulStore !== 'undefined' && EkskulStore) ? EkskulStore.all(e.nama) : [];
      }
      return (typeof Store !== 'undefined' && Store) ? Store.all(e.nama) : [];
    } catch (err) {
      return [];
    }
  }

  function bacaSemua() {
    var out = {};
    ENTITAS.forEach(function (e) {
      var rows = baca(e.cloud);
      if (rows && rows.length) out[e.cloud] = rows;
    });
    return out;
  }

  // Tulis satu koleksi ke penyimpanan lokal (bukan ke cloud).
  // Dipakai mesin sinkronisasi saat menerima data dari Supabase.
  function tulisLokal(cloud, rows) {
    var e = entitas(cloud);
    if (!e) return false;
    try {
      if (e.sumber === 'eks') {
        if (typeof EkskulStore !== 'undefined' && EkskulStore && EkskulStore.muatDariLuar) {
          return EkskulStore.muatDariLuar(e.nama, rows);
        }
        localStorage.setItem('ekskul_' + e.nama, JSON.stringify(rows || []));
        return true;
      }
      if (typeof Store !== 'undefined' && Store && Store.muatDariLuar) {
        return Store.muatDariLuar(e.nama, rows);
      }
      localStorage.setItem('pbts_' + e.nama, JSON.stringify(rows || []));
      return true;
    } catch (err) {
      return false;
    }
  }

  // ---- Status koneksi (untuk pesan "Coba lagi") ----------------------
  var status = {
    mode: 'offline',        // 'offline' | 'online' | 'gagal'
    galat: '',
    terakhir: 0
  };

  function setStatus(mode, galat) {
    status.mode = mode;
    status.galat = galat || '';
    status.terakhir = Date.now();
  }

  function infoJaringan() {
    return {
      mode: status.mode,
      galat: status.galat,
      terakhir: status.terakhir,
      online: (typeof navigator !== 'undefined' && navigator.onLine !== false)
    };
  }

  // Banner sederhana yang bisa dipasang di halaman mana pun.
  // Tombol "Coba lagi" memicu muat ulang sinkronisasi.
  function bannerHtml() {
    if (status.mode === 'online') return '';
    var pesan = status.mode === 'gagal'
      ? 'Data terbaru tidak bisa dimuat: ' + (status.galat || 'koneksi terputus.')
      : 'Anda sedang offline. Menampilkan data terakhir yang tersimpan di perangkat ini.';
    return '<div class="card mt-2" role="alert" data-dataapi-banner>' +
      '<div class="flex items-center gap-1 flex-wrap">' +
      '<span class="grow">' + (typeof Utils !== 'undefined' && Utils ? Utils.esc(pesan) : pesan) + '</span>' +
      '<button type="button" class="btn btn-sm btn-secondary" data-dataapi-coba-lagi>Coba lagi</button>' +
      '</div></div>';
  }

  function pasangBanner(host) {
    if (!host) return;
    var lama = host.querySelector('[data-dataapi-banner]');
    if (lama && lama.parentNode) lama.parentNode.removeChild(lama);
    var html = bannerHtml();
    if (!html) return;
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    host.insertBefore(wrap.firstChild, host.firstChild);
    var tombol = host.querySelector('[data-dataapi-coba-lagi]');
    if (tombol) {
      tombol.addEventListener('click', function () {
        tombol.disabled = true;
        if (typeof Cloud !== 'undefined' && Cloud && Cloud.muatUlang) {
          Cloud.muatUlang().then(function () {
            tombol.disabled = false;
            if (typeof App !== 'undefined' && App && App.render) App.render();
          }, function () {
            tombol.disabled = false;
          });
        } else {
          window.location.reload();
        }
      });
    }
  }

  // ---- Berkas (foto/dokumen) ke Supabase Storage ---------------------
  // Berkas tetap disimpan lokal (FileStore) sebagai cache offline, dan
  // diunggah ke bucket privat Supabase agar bisa dibuka dari perangkat lain.
  function unggahBerkas(blob, meta, folder) {
    meta = meta || {};
    var lokal = Promise.resolve(null);
    if (typeof FileStore !== 'undefined' && FileStore && FileStore.simpan) {
      lokal = FileStore.simpan(blob, meta).catch(function () { return null; });
    }
    return lokal.then(function (ref) {
      if (typeof Cloud === 'undefined' || !Cloud || !Cloud.unggahPrivat) {
        return ref;
      }
      return Cloud.unggahPrivat(blob, meta, folder).then(function (url) {
        return {
          fid: ref ? ref.fid : '',
          nama: meta.nama || (blob && blob.name) || 'berkas',
          tipe: meta.tipe || (blob && blob.type) || '',
          ukuran: meta.ukuran || (blob && blob.size) || 0,
          url: url || '',
          lokal: !!ref
        };
      }, function () {
        return ref;
      });
    });
  }

  /* ---------- indikator status sinkronisasi --------------------------
     Tampil HANYA bila ada masalah (gagal kirim / offline) sehingga tidak
     mengubah tampilan saat semuanya normal, tetapi kegagalan tidak pernah
     disembunyikan ("tidak ada berhasil palsu"). */
  function renderStatusSinkron(s) {
    var el = (typeof document !== 'undefined') ? document.getElementById('status-sinkron') : null;
    if (!el) return;
    var bermasalah = !!(s && (s.gagal > 0 || !s.online || (s.siap === false && s.terakhir === 0)));
    if (!bermasalah) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    var pesan = !s.online
      ? 'Anda offline. Perubahan belum terkirim ke server.'
      : (s.gagal > 0
          ? (s.galat || (s.gagal + ' perubahan belum terkirim ke server.'))
          : 'Menyambung ke server...');
    el.hidden = false;
    el.innerHTML =
      '<div class="status-sinkron" role="alert">' +
      '<span class="status-sinkron-teks">' + (typeof Utils !== 'undefined' && Utils ? Utils.esc(pesan) : pesan) + '</span>' +
      '<button type="button" class="btn btn-sm btn-secondary" data-coba-lagi-sinkron>Coba lagi</button>' +
      '</div>';
    var tombol = el.querySelector('[data-coba-lagi-sinkron]');
    if (tombol) {
      tombol.addEventListener('click', function () {
        tombol.disabled = true;
        tombol.textContent = 'Mengirim...';
        var janji = (typeof Cloud !== 'undefined' && Cloud && Cloud.kirimUlang) ? Cloud.kirimUlang() : Promise.resolve();
        janji.then(function (st) {
          tombol.disabled = false;
          tombol.textContent = 'Coba lagi';
          if (st && st.gagal) {
            if (typeof Utils !== 'undefined' && Utils && Utils.toast) {
              Utils.toast('Masih gagal terkirim ke server. Periksa koneksi internet Anda.', 'danger');
            }
          } else if (typeof Utils !== 'undefined' && Utils && Utils.toast) {
            Utils.toast('Semua perubahan berhasil dikirim ke server.', 'success');
            renderStatusSinkron({ gagal: 0, online: true, siap: true });
          }
        }, function () {
          tombol.disabled = false;
          tombol.textContent = 'Coba lagi';
        });
      });
    }
  }

  function pasangStatusSinkron() {
    if (typeof Cloud === 'undefined' || !Cloud || !Cloud.onStatusSinkron) return;
    Cloud.onStatusSinkron(renderStatusSinkron);
    if (Cloud.statusSinkron) renderStatusSinkron(Cloud.statusSinkron());
    if (typeof window !== 'undefined') {
      window.addEventListener('offline', function () {
        renderStatusSinkron({ gagal: 0, online: false, siap: true });
      });
      window.addEventListener('online', function () {
        if (Cloud.statusSinkron) renderStatusSinkron(Cloud.statusSinkron());
      });
    }
  }



  return {
    ENTITAS: ENTITAS,
    entitas: entitas,
    kunciLokal: kunciLokal,
    baca: baca,
    bacaSemua: bacaSemua,
    tulisLokal: tulisLokal,
    daftarCloud: function () {
      return ENTITAS.filter(function (e) { return tersedia(e.cloud); })
        .map(function (e) { return e.cloud; });
    },
    tersedia: tersedia,
    infoJaringan: infoJaringan,
    setStatus: setStatus,
    bannerHtml: bannerHtml,
    pasangBanner: pasangBanner,
    pasangStatusSinkron: pasangStatusSinkron,
    renderStatusSinkron: renderStatusSinkron,
    unggahBerkas: unggahBerkas
  };
})();
