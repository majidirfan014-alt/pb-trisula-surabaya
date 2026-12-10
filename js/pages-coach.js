var PagesCoach = (function () {

  function buildAthleteForm(athlete) {
    var a = athlete || {};
    var isEdit = !!athlete;
    var html = '<form id="form-atlet" novalidate>' +
      '<div class="form-grid cols-2">' +
      UI.field({ name: 'nama', label: 'Nama Atlet', required: true, value: a.nama, placeholder: 'Nama lengkap' }) +
      UI.field({ name: 'tgl_lahir', label: 'Tanggal Lahir', type: 'date', required: true, value: a.tgl_lahir }) +
      UI.field({ name: 'tempat_lahir', label: 'Tempat Lahir', value: a.tempat_lahir, placeholder: 'contoh: Surabaya', help: 'Opsional.' }) +
      UI.field({
        name: 'agama', label: 'Agama', type: 'select', value: a.agama || '',
        options: [{ value: '', label: '-- Pilih --' }].concat(CONFIG.AGAMA || ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Lainnya'])
      }) +
      UI.field({ name: 'orang_tua', label: 'Nama Orang Tua / Wali', required: true, value: a.orang_tua, placeholder: 'contoh: Budi Santoso (Ayah)' }) +
      UI.field({
        name: 'tgl_bergabung', label: 'Tanggal Bergabung', type: 'date', required: true,
        value: a.tgl_bergabung || (a.dibuat_pada ? String(a.dibuat_pada).slice(0, 10) : ''),
        help: 'Tanggal pertama bergabung dengan PB Trisula.'
      }) +
      UI.field({
        name: 'jenis_latihan', label: 'Jenis Latihan', type: 'select', required: true,
        value: a.jenis_latihan || '',
        options: [{ value: '', label: '-- Pilih --' }].concat(CONFIG.JENIS_LATIHAN),
        help: 'Club: latihan bersama tim. Private: latihan privat.'
      }) +
      UI.field({ name: 'jk', label: 'Jenis Kelamin', type: 'select', required: true, value: a.jk, options: [{ value: '', label: '-- Pilih --' }].concat(CONFIG.GENDER) }) +
      UI.field({ name: 'sekolah', label: 'Asal Sekolah', required: true, value: a.sekolah, placeholder: 'Nama sekolah' }) +
      UI.field({ name: 'tinggi', label: 'Tinggi Badan (cm)', type: 'number', required: true, value: a.tinggi, min: 80, max: 230, step: '0.5' }) +
      UI.field({ name: 'berat', label: 'Berat Badan (kg)', type: 'number', required: true, value: a.berat, min: 20, max: 200, step: '0.5' }) +
      '</div>' +
      '<div class="bmi-preview" id="form-bmi"><b>-</b><div><b class="fs-sm">BMI otomatis</b><div class="small muted">Isi tinggi &amp; berat badan.</div></div></div>' +
      '<div class="form-grid cols-2">' +
      UI.field({ name: 'asal_pb', label: 'Asal PB', value: a.asal_pb, placeholder: 'Opsional' }) +
      UI.field({ name: 'no_hp', label: 'No. HP', required: true, value: a.no_hp, placeholder: '08xxxxxxxxxx' }) +
      '</div>' +
      UI.field({ name: 'alamat', label: 'Alamat Rumah', type: 'textarea', rows: 2, value: a.alamat, placeholder: 'Nama jalan, nomor rumah, kelurahan, kecamatan, kota', help: 'Opsional.' }) +
      '<div class="form-grid cols-2">' +
      UI.field({ name: 'username', label: 'ID Login', required: !isEdit, value: a.username || (a.id_atlet ? a.id_atlet.toLowerCase() : ''), help: isEdit ? 'Tidak dapat diubah.' : 'Kosongkan untuk memakai ID atlet otomatis.', disabled: isEdit }) +
      UI.field({ name: 'password', label: isEdit ? 'Kata Sandi Baru (opsional)' : 'Kata Sandi (opsional)', type: 'password', required: false, value: '', help: isEdit ? 'Biarkan kosong bila tidak diubah.' : 'Minimal 6 karakter. Kosongkan untuk membuat kata sandi sementara otomatis.' }) +
      '</div>' +
      '<div class="field">' +
      '<label class="label">Foto Profil (opsional)</label>' +
      '<div class="photo-upload"><div id="form-photo-preview">' + (a.foto ? UI.avatar({ nama: a.nama, foto: a.foto }, 56) : '') + '</div>' +
      '<input class="input" type="file" name="foto_file" accept="image/*"></div>' +
      '</div>' +
      (isEdit ? UI.field({
        name: 'status', label: 'Status Keanggotaan', type: 'select', value: a.status || 'aktif',
        options: CONFIG.STATUS_ATLET,
        help: 'Cuti: akun masih bisa masuk. Non-Aktif / Berhenti: akun diblokir login dan tidak muncul di pilihan atlet.'
      }) : '') +
      '<div id="form-jadwal"></div>' +
      Docs.sectionHtml() +
      '</form>';

    return html;
  }

  function bindBmiPreview(form) {
    var t = form.querySelector('[name="tinggi"]');
    var b = form.querySelector('[name="berat"]');
    var box = form.querySelector('#form-bmi');
    function upd() {
      if (!box) return;
      var r = Utils.bmi(t.value, b.value);
      if (r.value === null) {
        box.innerHTML = '<b>-</b><div><b class="fs-sm">BMI otomatis</b><div class="small muted">Isi tinggi &amp; berat badan.</div></div>';
        return;
      }
      box.innerHTML = '<b>' + r.value + '</b><div><b class="fs-sm">BMI ' + Utils.esc(r.category.label) + '</b><div class="small muted">Dihitung otomatis dari tinggi &amp; berat.</div></div>';
    }
    if (t) t.addEventListener('input', upd);
    if (b) b.addEventListener('input', upd);
    upd();
  }

  function openAthleteForm(athlete) {
    var host = document.getElementById('modal-host') || document.body;
    host.innerHTML = UI.modalShell('m-atlet', athlete ? 'Edit Data Atlet' : 'Tambah Atlet Baru',
      UI.backButton({ closeModal: 'm-atlet' }) + buildAthleteForm(athlete),
      '<button type="button" class="btn btn-ghost" data-back-close="m-atlet">Batal</button>' +
      '<button type="submit" class="btn" form="form-atlet">' + (athlete ? 'Simpan Perubahan' : 'Tambah Atlet') + '</button>');
    UI.openModal('m-atlet');

    var form = document.getElementById('form-atlet');
    bindBmiPreview(form);

    var docsApi = null;
    var docsHost = form.querySelector('.docs-card');
    if (docsHost) {
      docsApi = Docs.bind(docsHost.parentElement, { dokumen: athlete && athlete.dokumen ? athlete.dokumen : {} });
    }

    var jadwalApi = null;
    var jadwalHost = form.querySelector('#form-jadwal');
    if (jadwalHost && typeof Jadwal !== 'undefined' && Jadwal && Jadwal.pickerJadwal) {
      jadwalApi = Jadwal.pickerJadwal(jadwalHost, {
        label: 'Jadwal Latihan',
        value: (athlete && athlete.jadwal_sesi) || [],
        atlet: athlete || null
      });
    }

    var photoInput = form.querySelector('[name="foto_file"]');
    var photoPreview = form.querySelector('#form-photo-preview');
    var photoData = athlete && athlete.foto ? athlete.foto : '';
    if (photoInput) {
      photoInput.addEventListener('change', function () {
        var file = photoInput.files && photoInput.files[0];
        if (!file) return;
        var pesanSalah = (typeof Cloud !== 'undefined' && Cloud && Cloud.validasiGambar)
          ? Cloud.validasiGambar(file, 5 * 1024 * 1024) : '';
        if (pesanSalah) {
          Utils.toast(pesanSalah, 'danger');
          photoInput.value = '';
          return;
        }
        if (photoPreview) photoPreview.innerHTML = '<div class="upload-loading">Mengunggah foto...</div>';
        Utils.readImage(file, 256).then(function (dataUrl) {
          return Utils.keCloud(dataUrl, 'foto/atlet', file.name || 'foto-atlet.jpg');
        }).then(function (hasil) {
          photoData = hasil;
          if (photoPreview) photoPreview.innerHTML = UI.avatar({ nama: 'Foto', foto: hasil }, 56);
          Utils.toast(/^https?:/.test(hasil) ? 'Foto tersimpan di cloud.' : 'Foto dipakai lokal — belum terunggah ke cloud.', 'success');
        }).catch(function (err) {
          photoData = athlete && athlete.foto ? athlete.foto : '';
          if (photoPreview) photoPreview.innerHTML = photoData ? UI.avatar({ nama: 'Foto', foto: photoData }, 56) : '';
          Utils.toast(err.message, 'danger');
          photoInput.value = '';
        });
      });
    }

    UI.bindSubmit(form, function () {
      Utils.clearErrors(form);
      var data = Utils.formData(form);
      var errors = {};
      if (!data.nama) errors.nama = 'Nama wajib diisi.';
      if (!data.tgl_lahir) errors.tgl_lahir = 'Tanggal lahir wajib diisi.';
      if (!data.orang_tua) errors.orang_tua = 'Nama orang tua / wali wajib diisi.';
      if (!data.tgl_bergabung) errors.tgl_bergabung = 'Tanggal bergabung wajib diisi.';
      else {
        var tglBergabung = Utils.parseISO(data.tgl_bergabung);
        var hariIniBergabung = Utils.parseISO(Utils.todayISO());
        hariIniBergabung.setHours(0, 0, 0, 0);
        if (!tglBergabung || isNaN(tglBergabung.getTime())) errors.tgl_bergabung = 'Tanggal bergabung tidak valid.';
        else if (tglBergabung.getTime() > hariIniBergabung.getTime()) errors.tgl_bergabung = 'Tanggal bergabung tidak boleh di masa depan.';
      }
      var daftarJenis = (CONFIG.JENIS_LATIHAN || []).map(function (o) { return o.value; });
      if (!data.jenis_latihan || daftarJenis.indexOf(data.jenis_latihan) === -1) {
        errors.jenis_latihan = 'Jenis latihan wajib dipilih.';
      }
      if (!data.jk) errors.jk = 'Jenis kelamin wajib dipilih.';
      if (!data.sekolah) errors.sekolah = 'Asal sekolah wajib diisi.';
      if (!data.tinggi || Number(data.tinggi) < 80) errors.tinggi = 'Tinggi badan tidak valid.';
      if (!data.berat || Number(data.berat) < 20) errors.berat = 'Berat badan tidak valid.';
      if (!data.no_hp) errors.no_hp = 'No. HP wajib diisi.';
      if (!athlete) {
        if (data.username && data.username.length < 4) errors.username = 'ID login minimal 4 karakter.';
        // Kata sandi opsional: bila kosong, dibuatkan kata sandi sementara
        // otomatis yang wajib diganti saat login pertama.
        if (data.password && data.password.length < 6) errors.password = 'Kata sandi minimal 6 karakter.';
      } else if (data.password && data.password.length < 6) {
        errors.password = 'Kata sandi minimal 6 karakter.';
      }
      if (Object.keys(errors).length) {
        Utils.showErrors(form, errors);
        Utils.toast('Periksa kembali isian yang ditandai.', 'danger');
      }

      var docsOk = true;
      if (docsApi) docsOk = docsApi.validate();
      if (Object.keys(errors).length || !docsOk) {
        if (!docsOk) Utils.toast('Seluruh dokumen pendaftaran wajib diunggah.', 'danger');
        return;
      }
      var dokumen = docsApi ? docsApi.get() : {};

      if (athlete) {
        var bmi = Utils.bmi(data.tinggi, data.berat);
        // Berkas dokumen lama yang tidak lagi dikelola form (mis. Surat
        // Kebenaran Usia) tetap dipertahankan — hanya ditimpa bagian yang
        // dikelola form (KK & Akte).
        var dokumenEdit = Object.assign({}, athlete.dokumen || {}, dokumen);
        var lamaJadwal = (athlete.jadwal_sesi || []).slice();
        var baruJadwal = jadwalApi ? jadwalApi.getValue() : (athlete.jadwal_sesi || []);
        Store.update('athletes', athlete.id, {
          nama: data.nama,
          tgl_bergabung: data.tgl_bergabung,
          jenis_latihan: data.jenis_latihan,
          tgl_lahir: data.tgl_lahir,
          tempat_lahir: data.tempat_lahir || '',
          orang_tua: data.orang_tua,
          agama: data.agama || '',
          alamat: data.alamat || '',
          jk: data.jk,
          tinggi: Number(data.tinggi),
          berat: Number(data.berat),
          bmi: bmi.value,
          kategori_bmi: bmi.category.label,
          sekolah: data.sekolah,
          asal_pb: data.asal_pb,
          no_hp: data.no_hp,
          foto: photoData,
          dokumen: dokumenEdit,
          jadwal_sesi: baruJadwal
        });
        // Perubahan jadwal oleh Superadmin ikut dicatat di riwayat atlet.
        if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.catatRiwayatJadwal) {
          Jadwal.catatRiwayatJadwal(athlete, lamaJadwal, baruJadwal, { peran: 'Superadmin' });
        }
        Store.update('users', athlete.user_id, {
          nama: data.nama,
          no_hp: data.no_hp,
          foto: photoData
        });
        // Status ditulis lewat helper agar riwayat tercatat dan login ikut
        // dibuka/ditutup (nilai lama diambil dari record sebelum edit).
        var olehStatus = Auth.current() ? Auth.current().nama : '-';
        if (Shared.catatPerubahanStatus(athlete, data.status || 'aktif', olehStatus)) {
          UI.toast('Status keanggotaan diubah menjadi ' + UI.labelStatusAtlet(data.status || 'aktif') + '.', 'success');
          if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.peringatanPenuh) {
            var penuhKembali = Jadwal.peringatanPenuh(UI.athleteById(athlete.id_atlet));
            if (penuhKembali.length) {
              Utils.toast('Perhatian: sesi ' + penuhKembali.map(function (s) {
                return Jadwal.labelPendek(s);
              }).join(', ') + ' sudah penuh. Naikkan kuota lewat Kelola Jadwal & Kuota bila perlu.', 'danger');
            }
          }
        }
        if (data.password) {
          // Kata sandi harus dibuat di Supabase Auth, bukan hanya hash lokal -
          // kalau tidak, akun tetap tidak bisa dipakai login. Menunggu hasilnya
          // supaya kegagalan terlihat dan tidak ada data setengah jadi.
          return Auth.resetPassword(athlete.user_id, data.password).then(function () {
            UI.closeModal('m-atlet');
            UI.toast('Data atlet berhasil diperbarui.', 'success');
          }).catch(function (err) {
            Utils.toast('Data atlet tersimpan, tetapi kata sandi gagal diperbarui: ' + err.message, 'danger');
          });
        }
        UI.closeModal('m-atlet');
        UI.toast('Data atlet berhasil diperbarui.', 'success');
        return;
      }

      var idAtlet = Store.nextAthleteId();
      var username = (data.username || idAtlet).toLowerCase();
      // "Buat akun login": bila kata sandi dikosongkan, dibuatkan kata sandi
      // sementara otomatis (ditampilkan satu kali, wajib diganti saat login
      // pertama). Kata sandi tidak pernah disimpan polos.
      var sandiDipakai = data.password || AkunAuth.sandiSementara();
      var sementara = !data.password;
      return Auth.createUser({
        nama: data.nama,
        username: username,
        password: sandiDipakai,
        role: 'atlet',
        id_atlet: idAtlet,
        no_hp: data.no_hp,
        foto: photoData
      }, { sandiSementara: sementara }).then(function (newUser) {
        var bmi = Utils.bmi(data.tinggi, data.berat);
        var created = Store.insert('athletes', {
          id_atlet: idAtlet,
          user_id: newUser.id,
          nama: data.nama,
          tgl_bergabung: data.tgl_bergabung,
          jenis_latihan: data.jenis_latihan,
          tgl_lahir: data.tgl_lahir,
          tempat_lahir: data.tempat_lahir || '',
          orang_tua: data.orang_tua,
          agama: data.agama || '',
          alamat: data.alamat || '',
          jk: data.jk,
          tinggi: Number(data.tinggi),
          berat: Number(data.berat),
          bmi: bmi.value,
          kategori_bmi: bmi.category.label,
          sekolah: data.sekolah,
          asal_pb: data.asal_pb,
          no_hp: data.no_hp,
          foto: photoData,
          dokumen: dokumen,
          jadwal_sesi: jadwalApi ? jadwalApi.getValue() : [],
          status: 'aktif'
        });
        Store.update('users', newUser.id, { athlete_id: created.id });
        UI.closeModal('m-atlet');
        UI.toast('Atlet ditambahkan dengan ID ' + created.id_atlet, 'success');
        if (sementara) {
          // Tampilkan kata sandi sementara SATU KALI untuk dibagikan.
          tampilkanSementara([{
            nama: data.nama,
            username: username,
            role: 'atlet',
            sandi: sandiDipakai
          }]);
        }
      }).catch(function (err) {
        UI.toast(err.message, 'danger');
      });
    });
  }

  // Membuat akun login untuk atlet yang belum punya (mis. hasil impor Excel
  // atau data lama). Menghasilkan record pengguna + akun Supabase Auth,
  // dengan opsi kata sandi sementara otomatis (wajib diganti saat login
  // pertama) yang ditampilkan SATU KALI.
  function openBuatAkunAtlet(atlet, onDone) {
    if (!atlet) return;
    var host = document.getElementById('modal-host') || document.body;
    host.innerHTML = UI.modalShell('m-buat-akun-atlet', 'Buat Akun Login Atlet',
      UI.backButton({ closeModal: 'm-buat-akun-atlet' }) +
      '<form id="form-buat-akun-atlet" novalidate>' +
      '<div class="notice" style="text-align:left">' + UI.icon('info', 20) +
      '<div>Membuat akun login untuk <b>' + Utils.esc(atlet.nama) + '</b> (ID ' + Utils.esc(atlet.id_atlet) + '). ' +
      'Bila kata sandi dikosongkan, dibuatkan kata sandi sementara otomatis yang wajib diganti saat login pertama.</div></div>' +
      '<div class="form-grid cols-2 mt-2">' +
      UI.field({ name: 'username', label: 'ID Login', value: (atlet.id_atlet || '').toLowerCase(), help: 'Minimal 4 karakter. Boleh memakai ID atlet.' }) +
      UI.field({ name: 'password', label: 'Kata Sandi (opsional)', type: 'password', help: 'Minimal 6 karakter. Kosongkan untuk kata sandi sementara otomatis.' }) +
      '</div>' +
      '<div id="buat-akun-galat" class="field-error"></div>' +
      '</form>',
      '<button type="button" class="btn btn-ghost" data-back-close="m-buat-akun-atlet">Batal</button>' +
      '<button type="submit" class="btn" form="form-buat-akun-atlet">Buat Akun Login</button>');
    UI.openModal('m-buat-akun-atlet');

    var form = document.getElementById('form-buat-akun-atlet');
    UI.bindSubmit(form, function () {
      Utils.clearErrors(form);
      var galat = form.querySelector('#buat-akun-galat');
      if (galat) galat.textContent = '';
      var d = Utils.formData(form);
      d.username = String(d.username || '').trim();
      var errors = {};
      if (!d.username) errors.username = 'ID login wajib diisi.';
      else if (d.username.length < 4) errors.username = 'ID login minimal 4 karakter.';
      if (d.password && d.password.length < 6) errors.password = 'Kata sandi minimal 6 karakter.';
      var bentrok = Store.findOne('users', function (u) {
        return AkunAuth.normalisasiUsername(u.username) === AkunAuth.normalisasiUsername(d.username) ||
          AkunAuth.emailDari(u.username) === AkunAuth.emailDari(d.username);
      });
      if (bentrok) errors.username = 'Nama pengguna sudah dipakai.';
      if (Object.keys(errors).length) {
        Utils.showErrors(form, errors);
        return;
      }
      var sandiDipakai = d.password || AkunAuth.sandiSementara();
      var sementara = !d.password;
      return Auth.createUser({
        nama: atlet.nama,
        username: d.username,
        password: sandiDipakai,
        role: 'atlet',
        id_atlet: atlet.id_atlet,
        no_hp: atlet.no_hp || '',
        foto: atlet.foto || ''
      }, { sandiSementara: sementara }).then(function (newUser) {
        Store.update('athletes', atlet.id, { user_id: newUser.id });
        Store.update('users', newUser.id, {
          athlete_id: atlet.id,
          id_atlet: atlet.id_atlet,
          tgl_lahir: atlet.tgl_lahir || '',
          alamat: atlet.alamat || ''
        });
        UI.closeModal('m-buat-akun-atlet');
        UI.toast('Akun login untuk ' + atlet.nama + ' berhasil dibuat.', 'success');
        if (sementara) {
          tampilkanSementara([{
            nama: atlet.nama,
            username: AkunAuth.normalisasiUsername(d.username),
            role: 'atlet',
            sandi: sandiDipakai
          }]);
        }
        if (typeof onDone === 'function') onDone();
      }).catch(function (err) {
        if (galat) galat.textContent = (err && err.message) || 'Gagal membuat akun login.';
        else UI.toast((err && err.message) || 'Gagal membuat akun login.', 'danger');
      });
    });
  }

  // Riwayat perubahan status keanggotaan atlet (terbaru di atas).
  function riwayatStatusHtml(a) {
    var rows = (a && a.riwayat_status) || [];
    if (!rows.length) return UI.emptyState('Belum ada perubahan status.', 'info');
    return '<div class="list-rows">' + rows.map(function (r) {
      var tanggal = r.pada ? String(r.pada).slice(0, 10) : '';
      return '<div class="list-row"><div class="grow">' +
        '<b>' + Utils.esc(UI.labelStatusAtlet(r.dari)) + ' → ' + Utils.esc(UI.labelStatusAtlet(r.ke)) + '</b>' +
        '<span>' + (tanggal ? Utils.fmtDate(tanggal, true) : '-') + ' · oleh ' + Utils.esc(r.oleh || '-') + '</span>' +
        '</div>' + UI.statusBadge(r.ke) + '</div>';
    }).join('') + '</div>';
  }

  // Riwayat perubahan jadwal atlet (siapa, kapan, sesi lama & baru,
  // penanda peran "Atlet" / "Superadmin").
  function riwayatJadwalHtml(a) {
    var rows = (a && a.riwayat_jadwal) || [];
    if (!rows.length) return UI.emptyState('Belum ada perubahan jadwal.', 'info');
    function chipSesi(ids, kelas) {
      return (ids || []).map(function (id) {
        var s = (typeof Jadwal !== 'undefined' && Jadwal) ? Jadwal.byId(id) : null;
        return '<span class="' + kelas + '">' + Utils.esc(s ? Jadwal.labelPendek(s) : id) + '</span>';
      }).join(' ');
    }
    return '<div class="list-rows">' + rows.map(function (r) {
      return '<div class="list-row"><div class="grow">' +
        '<b>' + Utils.esc(r.pada ? Utils.fmtDateTime(r.pada) : '-') + '</b>' +
        '<span>oleh ' + Utils.esc(r.oleh || '-') + '</span>' +
        ((r.tambah && r.tambah.length) ? '<div class="small">Ditambah: ' + chipSesi(r.tambah, 'js-chip-tambah') + '</div>' : '') +
        ((r.lepas && r.lepas.length) ? '<div class="small">Dilepas: ' + chipSesi(r.lepas, 'js-chip-lepas') + '</div>' : '') +
        '</div>' + UI.badge(r.peran || '-', r.peran === 'Atlet' ? 'primary' : 'warn') + '</div>';
    }).join('') + '</div>';
  }

  function openAthleteDetail(idAtlet) {
    var a = UI.athleteById(idAtlet);
    if (!a) return;
    var user = Store.find('users', a.user_id);

    function v(value) {
      var s = String(value === undefined || value === null ? '' : value).trim();
      return { kosong: !s, html: Utils.esc(s) };
    }

    var jkSingkat = a.jk === 'Laki-laki' ? 'L (Laki-laki)' : (a.jk === 'Perempuan' ? 'P (Perempuan)' : (a.jk || ''));

    var body =
      '<div class="biodata-kepala">' + UI.avatar(a, 68) +
      '<div><h3 class="mt-0 mb-0">' + Utils.esc(a.nama) + '</h3>' +
      '<div class="flex items-center gap-1 mt-1">' + UI.badge(a.id_atlet, 'primary') + UI.statusBadge(a.status) + '</div></div></div>' +

      '<h4 class="mt-3 mb-1">Biodata</h4>' +
      '<div class="biodata-excel">' +
      UI.biodataRow('Tanggal Bergabung', Utils.fmtDate(a.tgl_bergabung, true), !a.tgl_bergabung) +
      UI.biodataRow('Nama Atlet', Utils.esc(a.nama), false) +
      UI.biodataRow('Jenis Kelamin', Utils.esc(jkSingkat), !a.jk) +
      (function () { var t = v(a.tempat_lahir); return UI.biodataRow('Tempat Lahir', t.html, t.kosong); })() +
      UI.biodataRow('Tanggal Lahir', Utils.fmtDate(a.tgl_lahir, true), !a.tgl_lahir) +
      UI.biodataRow('Usia', Utils.esc(Utils.age(a.tgl_lahir)) + ' tahun', false) +
      (function () { var t = v(a.agama); return UI.biodataRow('Agama', t.html, t.kosong); })() +
      (function () { var t = v(a.sekolah); return UI.biodataRow('Asal Sekolah', t.html, t.kosong); })() +
      (function () { var t = v(a.alamat); return UI.biodataRow('Alamat', t.html, t.kosong); })() +
      (function () { var t = v(a.orang_tua); return UI.biodataRow('Nama Orang Tua / Wali', t.html, t.kosong); })() +
      '</div>' +

      '<h4 class="mt-3 mb-1">Data Tambahan</h4>' +
      '<div class="biodata-excel">' +
      UI.biodataRow('Jenis Latihan', Utils.esc(UI.labelJenisLatihan(a.jenis_latihan)), !a.jenis_latihan) +
      UI.biodataRow('Jadwal Latihan',
        (typeof Jadwal !== 'undefined' && Jadwal) ? Jadwal.chipsHtml(a, { panjang: true, kosongHtml: '<span class="muted">Belum dijadwalkan</span>' }) : '',
        !(a.jadwal_sesi && a.jadwal_sesi.length)) +
      (function () { var t = v(a.asal_pb); return UI.biodataRow('Asal PB', t.html, t.kosong); })() +
      (function () { var t = v(a.no_hp); return UI.biodataRow('No. HP', t.html, t.kosong); })() +
      UI.biodataRow('Tinggi / Berat', Utils.esc(a.tinggi) + ' cm / ' + Utils.esc(a.berat) + ' kg', false) +
      UI.biodataRow('BMI', Utils.esc(a.bmi) + ' (' + Utils.esc(a.kategori_bmi) + ')', false) +
      UI.biodataRow('Status Keanggotaan', UI.statusBadge(a.status), false) +
      UI.biodataRow('ID Login', Utils.esc(user ? user.username : '-'), !user) +
      '</div>' +

      '<h4 class="mt-3">Dokumen Pendaftaran</h4>' + Docs.viewerHtml(a.dokumen || {}) +
      '<h4 class="mt-3">Riwayat Status</h4>' + riwayatStatusHtml(a) +
      '<h4 class="mt-3">Riwayat Perubahan Jadwal</h4>' + riwayatJadwalHtml(a) +
      '<h4 class="mt-3">Kartu Atlet</h4><div id="m-detail-kartu"></div>';

    document.getElementById('modal-host').innerHTML =
      UI.modalShell('m-detail', 'Detail Atlet',
        UI.backButton({ closeModal: 'm-detail' }) + body,
        '<button type="button" class="btn btn-ghost" data-back-close="m-detail">Tutup</button>' +
        '<button type="button" class="btn" id="m-detail-edit">Edit Data</button>');
    UI.openModal('m-detail');

    if (typeof KartuAtlet !== 'undefined' && KartuAtlet && KartuAtlet.render) {
      KartuAtlet.render(document.getElementById('m-detail-kartu'), a);
    }

    Docs.bindViewer(document.getElementById('m-detail-body'), a.dokumen || {});

    var editBtn = document.getElementById('m-detail-edit');
    if (editBtn) {
      editBtn.addEventListener('click', function () {
        UI.closeModal('m-detail');
        openAthleteForm(a);
      });
    }
  }

  // Riwayat pembayaran per atlet: SPP / Pertandingan / Persahabatan.
  // Ditampilkan dalam satu modal: form tambah/edit di atas, daftar di bawah.
  function bukaPembayaran(idAtlet) {
    var a = UI.athleteById(idAtlet);
    if (!a) return;
    var editId = null;

    function totalHtml(rows) {
      var lunas = 0, belum = 0;
      rows.forEach(function (r) {
        var n = Number(r.nominal) || 0;
        if (r.status === 'lunas') lunas += n;
        else belum += n;
      });
      return '<div class="stat-grid" style="grid-template-columns:repeat(3,1fr)">' +
        UI.statCard('Total Entri', rows.length, 'semua kategori', 'clipboard', 'primary') +
        UI.statCard('Sudah Lunas', 'Rp ' + Utils.fmtNumber(lunas, 0), 'pembayaran lunas', 'check', 'ok') +
        UI.statCard('Belum Lunas', 'Rp ' + Utils.fmtNumber(belum, 0), 'perlu ditindaklanjuti', 'alert', 'warn') +
        '</div>';
    }

    function listHtml() {
      var rows = Utils.sortBy(Store.where('pembayaran', function (r) {
        return r.id_atlet === idAtlet;
      }), 'tanggal', 'desc');
      if (!rows.length) return UI.emptyState('Belum ada riwayat pembayaran.', 'save');
      return totalHtml(rows) +
        '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Tanggal</th><th>Kategori</th><th class="align-right">Nominal</th><th>Keterangan</th><th>Status</th><th class="align-center">Aksi</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr>' +
            '<td>' + Utils.fmtDate(r.tanggal, true) + '</td>' +
            '<td>' + UI.badge(r.kategori, 'primary') + '</td>' +
            '<td class="align-right fw-bold">Rp ' + Utils.fmtNumber(Number(r.nominal) || 0, 0) + '</td>' +
            '<td class="small">' + Utils.esc(r.keterangan || '-') + '</td>' +
            '<td>' + (r.status === 'lunas' ? UI.badge('Lunas', 'ok') : UI.badge('Belum Lunas', 'warn')) + '</td>' +
            '<td class="align-center"><div class="flex gap-1" style="justify-content:center">' +
            '<button type="button" class="btn btn-sm btn-secondary" data-bayar-edit="' + Utils.esc(r.id) + '">Edit</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-bayar-hapus="' + Utils.esc(r.id) + '">Hapus</button>' +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    function formHtml() {
      return '<form id="form-bayar" novalidate class="mb-2">' +
        '<div class="form-grid cols-2">' +
        UI.field({ name: 'tanggal', label: 'Tanggal', type: 'date', required: true, value: Utils.todayISO() }) +
        UI.field({ name: 'kategori', label: 'Kategori', type: 'select', required: true, value: 'SPP', options: CONFIG.KATEGORI_PEMBAYARAN }) +
        UI.field({ name: 'nominal', label: 'Nominal (Rp)', type: 'number', required: true, min: 0, step: '1000', placeholder: 'contoh: 150000' }) +
        UI.field({ name: 'status', label: 'Status', type: 'select', value: 'lunas', options: CONFIG.STATUS_PEMBAYARAN }) +
        UI.field({ name: 'keterangan', label: 'Keterangan', placeholder: 'Opsional, contoh: SPP Oktober' }) +
        '</div>' +
        '<div class="flex gap-1 flex-wrap">' +
        '<button class="btn" type="submit">' + UI.icon('save', 20) + ' Simpan Pembayaran</button>' +
        '<button type="button" class="btn btn-ghost" data-bayar-batal>Batal</button>' +
        '</div></form>';
    }

    function render() {
      document.getElementById('m-bayar-body').innerHTML = formHtml() +
        '<h4 class="mt-2">Riwayat Pembayaran</h4>' + listHtml();
      var form = document.getElementById('form-bayar');
      if (editId) {
        var r = Store.find('pembayaran', editId);
        if (r) {
          form.querySelector('[name="tanggal"]').value = r.tanggal || '';
          form.querySelector('[name="kategori"]').value = r.kategori || 'SPP';
          form.querySelector('[name="nominal"]').value = r.nominal === undefined ? '' : r.nominal;
          form.querySelector('[name="status"]').value = r.status || 'lunas';
          form.querySelector('[name="keterangan"]').value = r.keterangan || '';
        }
      }
      UI.bindSubmit(form, function () {
        Utils.clearErrors(form);
        var d = Utils.formData(form);
        var errors = {};
        if (!d.tanggal) errors.tanggal = 'Tanggal wajib diisi.';
        if (!d.kategori) errors.kategori = 'Kategori wajib dipilih.';
        if (d.nominal === '' || isNaN(Number(d.nominal)) || Number(d.nominal) < 0) errors.nominal = 'Nominal tidak valid.';
        if (Object.keys(errors).length) {
          Utils.showErrors(form, errors);
          Utils.toast('Mohon lengkapi isian yang ditandai.', 'danger');
          return;
        }
        var payload = {
          id_atlet: idAtlet,
          tanggal: d.tanggal,
          kategori: d.kategori,
          nominal: Number(d.nominal),
          keterangan: d.keterangan || '',
          status: d.status === 'lunas' ? 'lunas' : 'belum'
        };
        if (editId) {
          Store.update('pembayaran', editId, payload);
          Utils.toast('Pembayaran berhasil diperbarui.', 'success');
        } else {
          Store.insert('pembayaran', payload);
          Utils.toast('Pembayaran berhasil ditambahkan.', 'success');
        }
        editId = null;
        render();
      });
    }

    document.getElementById('modal-host').innerHTML =
      UI.modalShell('m-bayar', 'Riwayat Pembayaran - ' + a.nama,
        UI.backButton({ closeModal: 'm-bayar' }) + '<div id="m-bayar-body"></div>',
        '<button type="button" class="btn btn-ghost" data-back-close="m-bayar">Tutup</button>');
    UI.openModal('m-bayar');
    render();

    var host = document.getElementById('m-bayar');
    host.addEventListener('click', function (e) {
      var edit = e.target.closest('[data-bayar-edit]');
      if (edit) {
        editId = edit.getAttribute('data-bayar-edit');
        render();
        return;
      }
      var hapus = e.target.closest('[data-bayar-hapus]');
      if (hapus) {
        UI.confirmDialog('Data pembayaran ini akan dihapus. Lanjutkan?', 'Konfirmasi Hapus').then(function (ok) {
          if (!ok) return;
          Store.remove('pembayaran', hapus.getAttribute('data-bayar-hapus'));
          if (editId === hapus.getAttribute('data-bayar-hapus')) editId = null;
          Utils.toast('Data pembayaran dihapus.', 'success');
          render();
        });
        return;
      }
      if (e.target.closest('[data-bayar-batal]')) {
        editId = null;
        render();
      }
    });
  }

  // Ekspor Daftar Atlet ke Excel memakai format yang sama persis dengan
  // template (11 kolom) sehingga hasil ekspor bisa langsung di-import ulang.
  // `rows` = daftar atlet yang sedang tampil (mengikuti filter aktif).
  function eksporDaftarAtlet(rows) {
    if (typeof ExcelAtlet === 'undefined' || !ExcelAtlet) {
      return Promise.reject(new Error('Modul Excel tidak tersedia.'));
    }
    return ExcelAtlet.ekspor(rows || Store.all('athletes'));
  }

  /* ---------- Import Excel Daftar Atlet (khusus Superadmin) ---------- */
  // Modal: pilih/seret berkas -> pratinjau per baris -> simpan batch.
  function bukaImportExcel(selesai) {
    var state = { baris: [], namaFile: '', diproses: false };

    document.getElementById('modal-host').innerHTML =
      UI.modalShell('m-import-atlet', 'Import Excel Daftar Atlet',
        UI.backButton({ closeModal: 'm-import-atlet' }) +
        '<p class="muted small">Unggah berkas <b>.xlsx</b> atau <b>.xls</b> (maksimal 5 MB) memakai format template. ' +
        'Kolom <b>Usia</b> tidak dibaca dari berkas karena dihitung otomatis dari Tanggal Lahir.</p>' +

        '<div class="drop-zone" id="impor-drop" tabindex="0" role="button" aria-label="Pilih atau seret berkas Excel">' +
        '<div class="drop-zone-ikon">' + UI.icon('save', 28) + '</div>' +
        '<div><b>Seret berkas Excel ke sini</b><br>' +
        '<span class="muted small">atau klik untuk memilih berkas</span></div>' +
        '<input type="file" id="impor-file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden>' +
        '</div>' +
        '<div class="small muted mt-1" id="impor-nama-file"></div>' +
        '<div class="field-error" id="impor-galat"></div>' +

        '<div id="impor-ringkasan"></div>' +
        '<div id="impor-pratinjau"></div>' +
        '<div id="impor-kemajuan"></div>',

        '<div class="flex gap-1 flex-wrap items-center">' +
        '<label class="flex items-center gap-1 small" style="margin-right:auto">Duplikat: ' +
        '<select class="input" id="impor-duplikat" style="max-width:190px">' +
        '<option value="lewati">Lewati</option>' +
        '<option value="perbarui">Perbarui data yang ada</option>' +
        '</select></label>' +
        '<button type="button" class="btn btn-ghost" data-back-close="m-import-atlet">Batal</button>' +
        '<button type="button" class="btn btn-secondary" id="impor-laporan" disabled>Unduh laporan error</button>' +
        '<button type="button" class="btn" id="impor-simpan" disabled>Simpan</button>' +
        '</div>');

    UI.openModal('m-import-atlet');

    var drop = document.getElementById('impor-drop');
    var input = document.getElementById('impor-file');
    var elGalat = document.getElementById('impor-galat');
    var elNama = document.getElementById('impor-nama-file');
    var elRingkas = document.getElementById('impor-ringkasan');
    var elTabel = document.getElementById('impor-pratinjau');
    var elKemajuan = document.getElementById('impor-kemajuan');
    var btnSimpan = document.getElementById('impor-simpan');
    var btnLaporan = document.getElementById('impor-laporan');
    var elDuplikat = document.getElementById('impor-duplikat');

    function tampilkanGalat(pesan) {
      elGalat.textContent = pesan || '';
    }

    function renderRingkasan() {
      var h = { total: 0, valid: 0, peringatan: 0, error: 0, duplikat: 0 };
      state.baris.forEach(function (b) {
        h.total++;
        if (b.status === 'valid') h.valid++;
        else if (b.status === 'peringatan') h.peringatan++;
        else if (b.status === 'error') h.error++;
        else if (b.status === 'duplikat') h.duplikat++;
      });
      if (!h.total) { elRingkas.innerHTML = ''; return h; }
      elRingkas.innerHTML =
        '<div class="impor-ringkas">' +
        '<span class="impor-kartu"><b>' + h.total + '</b><small>Total baris</small></span>' +
        '<span class="impor-kartu ok"><b>' + h.valid + '</b><small>Valid</small></span>' +
        '<span class="impor-kartu warn"><b>' + h.peringatan + '</b><small>Peringatan</small></span>' +
        '<span class="impor-kartu danger"><b>' + h.error + '</b><small>Error</small></span>' +
        '<span class="impor-kartu info"><b>' + h.duplikat + '</b><small>Duplikat</small></span>' +
        '</div>';
      return h;
    }

    function renderPratinjau() {
      if (!state.baris.length) { elTabel.innerHTML = ''; return; }
      var warna = { valid: 'ok', peringatan: 'warn', error: 'danger', duplikat: 'info' };
      var label = { valid: 'Valid', peringatan: 'Peringatan', error: 'Error', duplikat: 'Duplikat' };
      elTabel.innerHTML =
        '<div class="table-wrap" style="max-height:320px;overflow:auto;margin-top:10px">' +
        '<table class="table"><thead><tr>' +
        '<th>Baris</th><th>Nama Atlet</th><th>L/P</th><th>Tgl Bergabung</th><th>Tgl Lahir</th>' +
        '<th>Agama</th><th>Asal Sekolah</th><th class="align-center">Status</th><th>Keterangan</th>' +
        '</tr></thead><tbody>' +
        state.baris.map(function (b) {
          var d = b.data || {};
          return '<tr>' +
            '<td>' + b.barisExcel + '</td>' +
            '<td>' + Utils.esc(d.nama || '-') + '</td>' +
            '<td>' + Utils.esc(d.jk ? (d.jk === 'Laki-laki' ? 'L' : 'P') : '-') + '</td>' +
            '<td>' + Utils.esc(d.tgl_bergabung ? ExcelAtlet.fmtTglIndo(d.tgl_bergabung) : '-') + '</td>' +
            '<td>' + Utils.esc(d.tgl_lahir ? ExcelAtlet.fmtTglIndo(d.tgl_lahir) : '-') + '</td>' +
            '<td>' + Utils.esc(d.agama || '-') + '</td>' +
            '<td>' + Utils.esc(d.sekolah || '-') + '</td>' +
            '<td class="align-center">' + UI.badge(label[b.status] || b.status, warna[b.status] || 'primary') + '</td>' +
            '<td class="small">' + Utils.esc((b.pesan || []).join(' ') || '-') + '</td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>';
    }

    function setelahBaca(hasil) {
      state.baris = hasil.baris || [];
      tampilkanGalat('');
      renderRingkasan();
      renderPratinjau();
      var ada = state.baris.some(function (b) { return b.status === 'error' || b.status === 'duplikat'; });
      btnLaporan.disabled = !ada;
      btnSimpan.disabled = !state.baris.some(function (b) {
        return b.status === 'valid' || b.status === 'peringatan' || b.status === 'duplikat';
      });
    }

    function prosesFile(file) {
      tampilkanGalat('');
      elNama.textContent = file ? ('Berkas: ' + file.name + ' (' + Math.round(file.size / 1024) + ' KB)') : '';
      if (typeof ExcelAtlet === 'undefined' || !ExcelAtlet) {
        tampilkanGalat('Modul Excel tidak tersedia.');
        return;
      }
      ExcelAtlet.baca(file, Store.all('athletes')).then(setelahBaca, function (err) {
        state.baris = [];
        renderRingkasan();
        renderPratinjau();
        btnSimpan.disabled = true;
        btnLaporan.disabled = true;
        tampilkanGalat(err && err.message ? err.message : 'Berkas tidak bisa dibaca.');
      });
    }

    drop.addEventListener('click', function () { input.click(); });
    drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    input.addEventListener('change', function () {
      if (input.files && input.files[0]) prosesFile(input.files[0]);
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) {
        e.preventDefault();
        drop.classList.add('seret');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) {
        e.preventDefault();
        drop.classList.remove('seret');
      });
    });
    drop.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) prosesFile(f);
    });

    btnLaporan.addEventListener('click', function () {
      if (typeof ExcelAtlet === 'undefined' || !ExcelAtlet) return;
      ExcelAtlet.unduhLaporanError(state.baris);
    });

    btnSimpan.addEventListener('click', function () {
      if (state.diproses || !state.baris.length) return;
      var mode = elDuplikat.value;
      UI.confirmDialog(
        'Simpan data ke daftar atlet? Baris valid akan ditambahkan sebagai atlet baru' +
        (mode === 'perbarui' ? ' dan baris duplikat akan memperbarui data yang sudah ada' : ', baris duplikat akan dilewati') + '.',
        'Konfirmasi Simpan'
      ).then(function (ok) {
        if (!ok) return;
        state.diproses = true;
        btnSimpan.disabled = true;
        btnLaporan.disabled = true;
        elKemajuan.innerHTML = '<div class="mt-2"><div class="small muted" id="impor-progres-teks">Menyimpan...</div>' +
          '<div class="bar-track" style="margin-top:6px"><div class="bar-fill" id="impor-bar" style="width:0%"></div></div></div>';
        ExcelAtlet.simpan(state.baris, { duplikat: mode }, function (sudah, total) {
          var p = total ? Math.round(sudah / total * 100) : 100;
          var bar = document.getElementById('impor-bar');
          var teks = document.getElementById('impor-progres-teks');
          if (bar) bar.style.width = p + '%';
          if (teks) teks.textContent = 'Menyimpan ' + sudah + ' dari ' + total + ' baris...';
        }).then(function (h) {
          state.diproses = false;
          elKemajuan.innerHTML =
            '<div class="card mt-2"><div class="card-title">' + UI.icon('save', 18) + 'Hasil Impor</div>' +
            '<p class="mb-0"><b>' + h.berhasil + '</b> berhasil ditambahkan' +
            (h.diperbarui ? ', <b>' + h.diperbarui + '</b> diperbarui' : '') +
            (h.dilewati ? ', <b>' + h.dilewati + '</b> dilewati (duplikat)' : '') +
            (h.gagal ? ', <b>' + h.gagal + '</b> gagal' : '') + '.</p>' +
            (h.gagal ? '<p class="small muted mt-1">Unduh laporan error untuk melihat rinciannya.</p>' : '') +
            '</div>';
          btnLaporan.disabled = !state.baris.some(function (b) { return b.status === 'error' || b.status === 'duplikat'; });
          UI.toast('Impor selesai: ' + h.berhasil + ' berhasil, ' + h.dilewati + ' dilewati, ' + h.gagal + ' gagal.',
            h.gagal ? 'danger' : 'success');
          if (typeof selesai === 'function') selesai();
        });
      });
    });
  }

  // Bilah aksi Daftar Atlet. Di layar kecil tombol Excel/impor digabung ke
  // dalam menu dropdown "Data Excel" agar tidak meluber. Fitur Excel hanya
  // untuk Superadmin (Pelatih Kepala).
  function aksiDaftarAtletHtml(user) {
    var superadmin = !!(user && user.role === 'pelatih_kepala');
    return '' +
      '<div class="aksi-grup">' +
      '<button type="button" class="btn btn-sm btn-ghost aksi-item" data-kelola-jadwal>' + UI.icon('calendar', 18) + ' Kelola Jadwal & Kuota</button>' +
      (superadmin
        ? '<button type="button" class="btn btn-secondary aksi-item" data-unduh-template>' + UI.icon('save', 20) + ' Unduh Template</button>' +
          '<button type="button" class="btn btn-secondary aksi-item" data-import-excel>' + UI.icon('refresh', 20) + ' Import Excel</button>' +
          '<button type="button" class="btn btn-secondary aksi-item" data-ekspor-atlet>' + UI.icon('save', 20) + ' Ekspor Excel</button>' +
          '<button type="button" class="btn btn-secondary aksi-toggle" data-aksi-toggle aria-expanded="false">' +
          UI.icon('save', 18) + ' Data Excel</button>'
        : '') +
      '<button type="button" class="btn" data-add-atlet>' + UI.icon('plus', 20) + ' Tambah Atlet</button>' +
      '</div>';
  }

  function daftarAtlet(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Daftar Atlet', 'Cari, lihat detail, dan kelola data atlet.', aksiDaftarAtletHtml(user)) +
      '<div class="card">' +
      '<div class="filter-bar">' +
      '<input class="input" id="filter-cari" placeholder="Cari nama atau ID atlet...">' +
      '<select class="input" id="filter-jk" style="max-width:180px"><option value="">Semua jenis kelamin</option>' +
      CONFIG.GENDER.map(function (g) { return '<option value="' + Utils.esc(g) + '">' + Utils.esc(g) + '</option>'; }).join('') +
      '</select>' +
      '<select class="input" id="filter-sekolah" style="max-width:220px"><option value="">Semua sekolah</option></select>' +
      '<select class="input" id="filter-status" style="max-width:180px" aria-label="Filter status">' +
      '<option value="">Semua status</option>' +
      CONFIG.STATUS_ATLET.map(function (o) {
        return '<option value="' + Utils.esc(o.value) + '">' + Utils.esc(o.label) + '</option>';
      }).join('') +
      '</select>' +
      '<select class="input" id="filter-jenis" style="max-width:160px" aria-label="Filter jenis latihan">' +
      '<option value="">Semua jenis latihan</option>' +
      (CONFIG.JENIS_LATIHAN || []).map(function (o) {
        return '<option value="' + Utils.esc(o.value) + '">' + Utils.esc(o.label) + '</option>';
      }).join('') +
      '</select>' +
      '<select class="input" id="filter-lengkap" style="max-width:190px" aria-label="Filter kelengkapan data">' +
      '<option value="">Semua data</option>' +
      '<option value="lengkap">Data lengkap</option>' +
      '<option value="belum">Data belum lengkap</option>' +
      '</select>' +
      '<select class="input" id="filter-jadwal" style="max-width:230px" aria-label="Filter jadwal latihan">' +
      '<option value="">Semua jadwal</option>' +
      '</select>' +
      '</div>' +
      '<div id="daftar-atlet-list"></div>' +
      '</div></div>';

    var page = root.querySelector('.page');
    var listBox = page.querySelector('#daftar-atlet-list');

    function sel(v) {
      var s = String(v === undefined || v === null ? '' : v).trim();
      return s ? Utils.esc(s) : '<span class="sel-kosong">-</span>';
    }

    function tanggalPendek(iso) {
      if (!iso) return '<span class="sel-kosong">-</span>';
      var t = String(iso).slice(0, 10).split('-');
      return Utils.esc(t[2] + '/' + t[1] + '/' + t[0]);
    }

    function belumLengkap(a) {
      return !a.tgl_bergabung || !a.jk || !a.tempat_lahir || !a.agama || !a.sekolah || !a.alamat || !a.orang_tua;
    }

    function fillSchools() {
      var select = page.querySelector('#filter-sekolah');
      var schools = {};
      Store.all('athletes').forEach(function (a) {
        if (a.sekolah) schools[a.sekolah] = true;
      });
      var current = select.value;
      select.innerHTML = '<option value="">Semua sekolah</option>' +
        Object.keys(schools).sort().map(function (s) {
          return '<option value="' + Utils.esc(s) + '">' + Utils.esc(s) + '</option>';
        }).join('');
      select.value = current;
    }

    function fillJadwalFilter() {
      var select = page.querySelector('#filter-jadwal');
      if (!select) return;
      var current = select.value;
      var html = '<option value="">Semua jadwal</option>';
      if (typeof Jadwal !== 'undefined' && Jadwal) {
        Jadwal.grupLokasi().forEach(function (g) {
          html += '<optgroup label="' + Utils.esc(g.nama) + '">' +
            g.sesi.map(function (s) {
              return '<option value="ses:' + Utils.esc(s.id) + '">' + Utils.esc(Jadwal.labelSesi(s)) +
                (s.aktif === false ? ' (nonaktif)' : '') + '</option>';
            }).join('') + '</optgroup>';
        });
      }
      html += '<option value="belum">Belum dijadwalkan</option>';
      select.innerHTML = html;
      select.value = current;
    }

    // Daftar atlet yang sedang tampil (mengikuti seluruh filter aktif).
    // Dipakai tabel DAN ekspor Excel supaya hasilnya selalu sama.
    function barisTersaring() {
      var q = page.querySelector('#filter-cari').value.trim().toLowerCase();
      var jk = page.querySelector('#filter-jk').value;
      var sekolah = page.querySelector('#filter-sekolah').value;
      var status = page.querySelector('#filter-status').value;
      var jenis = page.querySelector('#filter-jenis').value;
      var lengkap = page.querySelector('#filter-lengkap').value;
      var jadwal = page.querySelector('#filter-jadwal').value;
      return Store.all('athletes').filter(function (a) {
        if (jk && a.jk !== jk) return false;
        if (sekolah && a.sekolah !== sekolah) return false;
        if (status && (a.status || 'aktif') !== status) return false;
        if (jenis && (a.jenis_latihan || '') !== jenis) return false;
        if (lengkap === 'belum' && !belumLengkap(a)) return false;
        if (lengkap === 'lengkap' && belumLengkap(a)) return false;
        if (jadwal === 'belum') {
          if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.sesiAtlet(a).length) return false;
          if (!(typeof Jadwal !== 'undefined' && Jadwal) && a.jadwal_sesi && a.jadwal_sesi.length) return false;
        } else if (jadwal && jadwal.indexOf('ses:') === 0) {
          var idSesi = jadwal.slice(4);
          if (!a.jadwal_sesi || a.jadwal_sesi.indexOf(idSesi) === -1) return false;
        }
        if (q && (a.nama || '').toLowerCase().indexOf(q) === -1 && (a.id_atlet || '').toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
    }

    function buildRows() {
      var rows = barisTersaring();

      if (!rows.length) return UI.emptyState('Tidak ada atlet yang cocok.', 'users');

      return '<div class="table-wrap"><table class="table tabel-excel"><thead><tr>' +
        '<th class="kol-sticky kol-no">No</th>' +
        '<th class="kol-sticky kol-bergabung">Tanggal Bergabung</th>' +
        '<th class="kol-sticky kol-nama">Nama Atlet</th>' +
        '<th>L/P</th><th>Tempat Lahir</th><th>Tanggal Lahir</th><th>Usia</th><th>Agama</th>' +
        '<th>Asal Sekolah</th><th>Alamat</th><th>Nama Orang Tua</th><th>Jadwal Latihan</th><th>Status</th>' +
        '<th class="align-center">Aksi</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (a, i) {
          return '<tr>' +
            '<td class="kol-sticky kol-no" data-label="No">' + (i + 1) + '</td>' +
            '<td class="kol-sticky kol-bergabung" data-label="Tanggal Bergabung">' + tanggalPendek(a.tgl_bergabung) + '</td>' +
            '<td class="kol-sticky kol-nama" data-label="Nama Atlet"><div class="flex items-center gap-1">' + UI.avatar(a, 38) +
            '<div><b>' + Utils.esc(a.nama) + '</b> ' + UI.badge(a.id_atlet, 'primary') +
            (belumLengkap(a) ? ' ' + UI.badge('Belum lengkap', 'warn') : '') + '</div></div></td>' +
            '<td data-label="L/P">' + sel(a.jk === 'Laki-laki' ? 'L' : (a.jk === 'Perempuan' ? 'P' : a.jk)) + '</td>' +
            '<td data-label="Tempat Lahir">' + sel(a.tempat_lahir) + '</td>' +
            '<td data-label="Tanggal Lahir">' + tanggalPendek(a.tgl_lahir) + '</td>' +
            '<td data-label="Usia">' + Utils.age(a.tgl_lahir) + '</td>' +
            '<td data-label="Agama">' + sel(a.agama) + '</td>' +
            '<td data-label="Asal Sekolah">' + sel(a.sekolah) + '</td>' +
            '<td data-label="Alamat">' + sel(a.alamat) + '</td>' +
            '<td data-label="Nama Orang Tua">' + sel(a.orang_tua) + '</td>' +
            '<td data-label="Jadwal Latihan">' +
            ((typeof Jadwal !== 'undefined' && Jadwal)
              ? Jadwal.chipsHtml(a, { kosongHtml: '<span class="muted small">Belum dijadwalkan</span>' })
              : '-') + '</td>' +
            '<td data-label="Status"><select class="input" style="max-width:132px" data-status-atlet="' + Utils.esc(a.id_atlet) + '"' +
            ' aria-label="Status atlet ' + Utils.esc(a.nama) + '">' +
            CONFIG.STATUS_ATLET.map(function (o) {
              var dipilih = ((a.status || 'aktif') === o.value) ? ' selected' : '';
              return '<option value="' + Utils.esc(o.value) + '"' + dipilih + '>' + Utils.esc(o.label) + '</option>';
            }).join('') +
            '</select></td>' +
            '<td class="align-center" data-label="Aksi"><div class="flex gap-1" style="justify-content:center">' +
            '<button type="button" class="btn btn-sm btn-ghost" data-detail-atlet="' + Utils.esc(a.id_atlet) + '">Detail</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-edit-atlet="' + Utils.esc(a.id_atlet) + '">Edit</button>' +
            (a.user_id ? '' :
              '<button type="button" class="btn btn-sm btn-primary" data-buat-akun-atlet="' + Utils.esc(a.id_atlet) + '">Buat Akun Login</button>') +
            '<button type="button" class="btn btn-sm" data-bayar-atlet="' + Utils.esc(a.id_atlet) + '">Bayar</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-delete-atlet="' + Utils.esc(a.id_atlet) + '">Hapus</button>' +
            '</div></td></tr>';
        }).join('') +
        '</tbody></table></div>';
    }

    function refresh() {
      fillSchools();
      fillJadwalFilter();
      listBox.innerHTML = buildRows();
    }

    refresh();

    page.addEventListener('input', Utils.debounce(function (e) {
      if (e.target.id === 'filter-cari') refresh();
    }, 180));
    page.addEventListener('change', function (e) {
      var selStatus = e.target.closest && e.target.closest('[data-status-atlet]');
      if (selStatus) {
        var idStatus = selStatus.getAttribute('data-status-atlet');
        var atletStatus = UI.athleteById(idStatus);
        if (!atletStatus) return;
        var olehStatus = Auth.current() ? Auth.current().nama : '-';
        if (Shared.catatPerubahanStatus(atletStatus, selStatus.value, olehStatus)) {
          UI.toast('Status ' + atletStatus.nama + ' diubah menjadi ' + UI.labelStatusAtlet(selStatus.value) + '.', 'success');
          if (selStatus.value === 'aktif' && typeof Jadwal !== 'undefined' && Jadwal && Jadwal.peringatanPenuh) {
            var penuhKembali = Jadwal.peringatanPenuh(UI.athleteById(idStatus));
            if (penuhKembali.length) {
              Utils.toast('Perhatian: sesi ' + penuhKembali.map(function (s) {
                return Jadwal.labelPendek(s);
              }).join(', ') + ' sudah penuh. Naikkan kuota lewat Kelola Jadwal & Kuota bila perlu.', 'danger');
            }
          }
        }
        refresh();
        return;
      }
      if (e.target.id === 'filter-cari' || e.target.id === 'filter-jk' ||
        e.target.id === 'filter-sekolah' || e.target.id === 'filter-status' ||
        e.target.id === 'filter-jenis' || e.target.id === 'filter-lengkap' ||
        e.target.id === 'filter-jadwal') refresh();
    });

    page.addEventListener('click', function (e) {
      var toggle = e.target.closest('[data-aksi-toggle]');
      if (toggle) {
        var grup = toggle.closest('.aksi-grup');
        if (grup) {
          var buka = grup.classList.toggle('terbuka');
          toggle.setAttribute('aria-expanded', buka ? 'true' : 'false');
        }
        return;
      }
      // Fitur Excel hanya untuk Superadmin (Pelatih Kepala).
      var fiturExcel = e.target.closest('[data-unduh-template],[data-import-excel],[data-ekspor-atlet]');
      if (fiturExcel && (!user || user.role !== 'pelatih_kepala')) {
        UI.toast('Fitur ini hanya untuk Superadmin.', 'danger');
        return;
      }
      if (e.target.closest('[data-unduh-template]')) {
        if (typeof ExcelAtlet === 'undefined' || !ExcelAtlet) {
          UI.toast('Modul Excel tidak tersedia.', 'danger');
          return;
        }
        UI.toast('Menyiapkan template Excel...', 'info');
        ExcelAtlet.unduhTemplate().then(function () {
          UI.toast('Template Excel berhasil diunduh.', 'success');
        }).catch(function (err) {
          UI.toast(err.message, 'danger');
        });
        return;
      }
      if (e.target.closest('[data-import-excel]')) {
        bukaImportExcel(refresh);
        return;
      }
      if (e.target.closest('[data-kelola-jadwal]')) {
        if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.bukaKelola) {
          Jadwal.bukaKelola(refresh);
        }
        return;
      }
      if (e.target.closest('[data-ekspor-atlet]')) {
        eksporDaftarAtlet(barisTersaring()).then(function () {
          UI.toast('Berkas Excel daftar atlet berhasil dibuat.', 'success');
        }).catch(function (err) {
          UI.toast(err.message, 'danger');
        });
        return;
      }
      if (e.target.closest('[data-add-atlet]')) {
        openAthleteForm(null);
        return;
      }
      var bayar = e.target.closest('[data-bayar-atlet]');
      if (bayar) {
        bukaPembayaran(bayar.getAttribute('data-bayar-atlet'));
        return;
      }
      var buatAkunAtlet = e.target.closest('[data-buat-akun-atlet]');
      if (buatAkunAtlet) {
        openBuatAkunAtlet(UI.athleteById(buatAkunAtlet.getAttribute('data-buat-akun-atlet')), function () {
          refresh();
        });
        return;
      }
      var detail = e.target.closest('[data-detail-atlet]');
      if (detail) {
        openAthleteDetail(detail.getAttribute('data-detail-atlet'));
        return;
      }
      var edit = e.target.closest('[data-edit-atlet]');
      if (edit) {
        var a = UI.athleteById(edit.getAttribute('data-edit-atlet'));
        UI.closeModal('m-detail');
        if (a) openAthleteForm(a);
        return;
      }
      var del = e.target.closest('[data-delete-atlet]');
      if (del) {
        var target = UI.athleteById(del.getAttribute('data-delete-atlet'));
        if (!target) return;
        UI.confirmDialog('Hapus atlet ' + target.nama + ' beserta seluruh data kehadiran, logbook, tes, dan pertandingannya?', 'Hapus Atlet').then(function (ok) {
          if (!ok) return;
          Store.removeWhere('attendance', function (r) { return r.id_atlet === target.id_atlet; });
          Store.removeWhere('logbook_entries', function (r) { return r.id_atlet === target.id_atlet; });
          Store.removeWhere('physical_tests', function (r) { return r.id_atlet === target.id_atlet; });
          Store.removeWhere('matches', function (r) { return r.id_atlet === target.id_atlet; });
          Store.remove('athletes', target.id);
          Store.remove('users', target.user_id);
          UI.toast('Atlet dihapus.', 'success');
          refresh();
        });
      }
    });

    app.subscribe('athletes', refresh);
    app.subscribe('attendance', refresh);
    app.subscribe('jadwal_sesi', refresh);
  }

  /* ---------- Ekspor kehadiran (khusus Pelatih Kepala) ---------- */

  // Opsi filter lokasi: master lokasi + lokasi yang tercatat pada data lama.
  // Nama yang sama (beda ejaan) dipadatkan ke nama kanonik master agar tidak
  // muncul ganda; teks bebas "Lainnya" tetap memakai nama aslinya.
  function kanonikanNamaLokasi(teks) {
    if (typeof Picker !== 'undefined' && Picker && Picker.masterCariNama) {
      var l = Picker.masterCariNama(teks);
      if (l && l.nama) return l.nama;
    }
    return teks;
  }

  function daftarLokasiKehadiran() {
    var nama = {};
    if (typeof Picker !== 'undefined' && Picker && Picker.masterSemua) {
      Picker.masterSemua().forEach(function (l) {
        if (l.nama) nama[l.nama] = true;
      });
    }
    ['attendance', 'absensi_asisten'].forEach(function (koleksi) {
      Store.all(koleksi).forEach(function (r) {
        var n = Picker.nilaiLokasi(r);
        n.nama.forEach(function (t) {
          nama[kanonikanNamaLokasi(t)] = true;
        });
        if (n.lainnya) nama[n.lainnya] = true;
        if (!n.nama.length && !n.lainnya && r.lokasi) nama[kanonikanNamaLokasi(String(r.lokasi))] = true;
      });
    });
    return Object.keys(nama).sort();
  }

  // Apakah record kehadiran cocok dengan nama lokasi filter (kosong = semua).
  function cocokLokasiNama(rec, filterLokasi) {
    if (!filterLokasi) return true;
    var n = Picker.nilaiLokasi(rec);
    var cocok = false;
    n.nama.forEach(function (t) {
      if (t === filterLokasi) cocok = true;
    });
    if (n.lainnya && n.lainnya === filterLokasi) cocok = true;
    if (!n.nama.length && !n.lainnya && rec.lokasi && String(rec.lokasi) === filterLokasi) cocok = true;
    return cocok;
  }
  function kumpulkanKehadiran(periode, mulai, akhir, jenis, filterLokasi) {
    function dalamRentang(tgl) {
      if (!tgl) return false;
      if (mulai && tgl < mulai) return false;
      if (akhir && tgl > akhir) return false;
      return true;
    }
    function lokasiAtlet(r) {
      if (r && (r.lokasi_ids || r.lokasi)) {
        var teks = Picker.labelLokasi(r);
        if (teks) return teks;
      }
      var hasil = [];
      Store.all('absensi_asisten').forEach(function (j) {
        if (!j || j.tanggal !== r.tanggal) return;
        if ((j.atlet || []).indexOf(r.id_atlet) === -1) return;
        var t = Picker.labelLokasi(j);
        if (t && hasil.indexOf(t) === -1) hasil.push(t);
      });
      return hasil.join('; ');
    }
    // Filter lokasi untuk catatan atlet: pakai lokasi record, atau lokasi
    // jurnal asisten pada tanggal yang sama bila record tidak punya lokasi.
    function cocokLokasiAtlet(r) {
      if (!filterLokasi) return true;
      if (cocokLokasiNama(r, filterLokasi)) return true;
      var hasil = false;
      Store.all('absensi_asisten').forEach(function (j) {
        if (!j || j.tanggal !== r.tanggal) return;
        if ((j.atlet || []).indexOf(r.id_atlet) === -1) return;
        if (cocokLokasiNama(j, filterLokasi)) hasil = true;
      });
      return hasil;
    }
    var hasil = [];
    if (jenis !== 'asisten') {
      Store.where('attendance', function (r) {
        return r.tipe === 'atlet' && dalamRentang(r.tanggal) && cocokLokasiAtlet(r);
      }).forEach(function (r) {
        var a = UI.athleteById(r.id_atlet);
        hasil.push({
          id: r.id_atlet,
          nama: a ? a.nama : '-',
          peran: 'Atlet',
          tanggal: r.tanggal,
          status: r.status || '-',
          jam_masuk: r.jam_masuk || '',
          lokasi: lokasiAtlet(r),
          catatan: r.catatan || '',
          input: UI.userName(r.input_oleh)
        });
      });
    }
    if (jenis !== 'atlet') {
      var statusAsisten = {};
      Store.where('attendance', function (r) {
        return r.tipe === 'asisten' && dalamRentang(r.tanggal);
      }).forEach(function (r) {
        statusAsisten[(r.id_pengguna || r.id_atlet) + '|' + r.tanggal] = r;
      });
      Store.all('absensi_asisten').forEach(function (r) {
        if (!dalamRentang(r.tanggal)) return;
        if (!cocokLokasiNama(r, filterLokasi)) return;
        var u = Store.find('users', r.id_asisten);
        var legacy = statusAsisten[r.id_asisten + '|' + r.tanggal];
        var atlet = (r.atlet || []).map(function (id) {
          var a = UI.athleteById(id);
          return a ? a.nama : id;
        }).join(', ');
        var catatan = [];
        if (r.program) catatan.push('Program: ' + r.program);
        if (atlet) catatan.push('Atlet: ' + atlet);
        hasil.push({
          id: r.id_asisten,
          nama: (u && u.nama) || r.nama_asisten || '-',
          peran: 'Asisten Pelatih',
          tanggal: r.tanggal,
          status: (legacy && legacy.status) || 'Hadir',
          jam_masuk: (legacy && legacy.jam_masuk) || '',
          lokasi: Picker.labelLokasi(r) || r.lokasi || '',
          catatan: catatan.join(' / '),
          input: (u && u.nama) || r.nama_asisten || '-'
        });
      });
    }
    return hasil.sort(function (a, b) {
      if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
      return String(a.nama) < String(b.nama) ? -1 : 1;
    });
  }

  function ringkasanKehadiran(rows) {
    var per = {};
    rows.forEach(function (r) {
      var k = r.id + '|' + r.peran;
      if (!per[k]) per[k] = { nama: r.nama, id: r.id, peran: r.peran, Hadir: 0, Izin: 0, Sakit: 0, 'Tidak Hadir': 0, total: 0 };
      per[k].total++;
      if (per[k][r.status] !== undefined) per[k][r.status]++;
    });
    return Object.keys(per).map(function (k) {
      var p = per[k];
      return [
        p.nama, p.id, p.peran,
        p.Hadir, p.Izin, p.Sakit, p['Tidak Hadir'],
        p.total, Utils.pct(p.Hadir, p.total)
      ];
    });
  }

  function bukaEkspor(user, filterAwal) {
    var terkunci = false;
    document.getElementById('modal-host').innerHTML =
      UI.modalShell('m-ekspor', 'Ekspor Data Kehadiran',
        UI.backButton({ closeModal: 'm-ekspor' }) +
        '<form id="form-ekspor" novalidate>' +
        UI.field({
          name: 'periode', label: 'Periode', type: 'select', required: true,
          value: (filterAwal && filterAwal.periode) || 'semua',
          options: [
            { value: 'hari', label: 'Hari ini' },
            { value: 'minggu', label: 'Minggu ini' },
            { value: 'bulan', label: 'Bulan ini' },
            { value: 'rentang', label: 'Rentang tanggal' },
            { value: 'semua', label: 'Semua data' }
          ]
        }) +
        '<div class="form-grid cols-2" id="ekspor-rentang" hidden>' +
        UI.field({ name: 'mulai', label: 'Tanggal Mulai', type: 'date' }) +
        UI.field({ name: 'akhir', label: 'Tanggal Akhir', type: 'date' }) +
        '</div>' +
        UI.field({
          name: 'jenis', label: 'Data', type: 'select', required: true,
          value: (filterAwal && filterAwal.jenis) || 'semua',
          options: [
            { value: 'atlet', label: 'Atlet' },
            { value: 'asisten', label: 'Asisten Pelatih' },
            { value: 'semua', label: 'Keduanya' }
          ]
        }) +
        UI.field({
          name: 'lokasi', label: 'Lokasi', type: 'select',
          value: (filterAwal && filterAwal.lokasi) || '',
          options: [{ value: '', label: 'Semua lokasi' }].concat(daftarLokasiKehadiran().map(function (l) {
            return { value: l, label: l };
          })),
          help: 'Filter dan kolom Lokasi Latihan ikut disertakan dalam ekspor dan ringkasan persentase.'
        }) +
        UI.field({
          name: 'format', label: 'Format', type: 'select', required: true, value: 'xlsx',
          options: [{ value: 'xlsx', label: 'Unduh Excel (.xlsx)' }, { value: 'csv', label: 'Unduh CSV (.csv)' }]
        }) +
        '<p class="small muted mb-0">Data mengikuti periode dan jenis yang dipilih. Bila tidak ada data, file tidak akan diunduh.</p>' +
        '</form>',
        '<button type="button" class="btn btn-ghost" data-back-close="m-ekspor">Batal</button>' +
        '<button type="submit" class="btn" form="form-ekspor">' + UI.icon('save', 20) + ' Unduh Sekarang</button>');
    UI.openModal('m-ekspor');

    var form = document.getElementById('form-ekspor');
    function segarkanRentang() {
      var box = document.getElementById('ekspor-rentang');
      if (box) box.hidden = form.querySelector('[name="periode"]').value !== 'rentang';
    }
    form.querySelector('[name="periode"]').addEventListener('change', segarkanRentang);
    segarkanRentang();

    UI.bindSubmit(form, function () {
      if (terkunci) return;
      terkunci = true;
      var d = Utils.formData(form);
      var errors = {};
      if (!d.periode) errors.periode = 'Periode wajib dipilih.';
      if (!d.jenis) errors.jenis = 'Data wajib dipilih.';
      if (!d.format) errors.format = 'Format wajib dipilih.';
      if (d.periode === 'rentang' && (!d.mulai || !d.akhir)) errors.mulai = 'Isi tanggal mulai dan tanggal akhir.';
      if (d.periode === 'rentang' && d.mulai && d.akhir && d.mulai > d.akhir) errors.akhir = 'Tanggal akhir tidak boleh sebelum tanggal mulai.';
      if (Object.keys(errors).length) {
        terkunci = false;
        Utils.showErrors(form, errors);
        Utils.toast('Mohon lengkapi isian yang ditandai.', 'danger');
        return;
      }

      var mulai = '';
      var akhir = '';
      var hariIni = Utils.todayISO();
      function seninDari(iso) {
        var d = Utils.parseISO(iso);
        var hari = d.getDay();
        d.setDate(d.getDate() + (hari === 0 ? -6 : 1 - hari));
        return Utils.toISODate(d);
      }
      if (d.periode === 'hari') {
        mulai = hariIni;
        akhir = hariIni;
      } else if (d.periode === 'minggu') {
        mulai = seninDari(hariIni);
        akhir = Utils.addDaysISO(mulai, 6);
      } else if (d.periode === 'bulan') {
        mulai = Utils.monthKey(hariIni) + '-01';
        var t = Utils.parseISO(mulai);
        akhir = Utils.toISODate(new Date(t.getFullYear(), t.getMonth() + 1, 0));
      } else if (d.periode === 'rentang') {
        mulai = d.mulai;
        akhir = d.akhir;
      }

      var rows = kumpulkanKehadiran(d.periode, mulai, akhir, d.jenis, d.lokasi || '');
      if (!rows.length) {
        terkunci = false;
        Utils.toast('Tidak ada data untuk diekspor.', 'danger');
        return;
      }

      var kolom = ['No', 'ID Atlet/ID Pengguna', 'Nama', 'Peran', 'Tanggal', 'Hari', 'Status',
        'Jam Masuk', 'Lokasi Latihan', 'Catatan', 'Diinput Oleh'];
      var baris = rows.map(function (r, i) {
        return [
          i + 1, r.id, r.nama, r.peran,
          Ekspor.tanggalIndo(r.tanggal), Ekspor.hariIndo(r.tanggal), r.status,
          r.jam_masuk || '-', r.lokasi || '-', r.catatan || '-', r.input || '-'
        ];
      });

      var labelJenis = d.jenis === 'atlet' ? 'Atlet' : d.jenis === 'asisten' ? 'Asisten' : 'Semua';
      var namaFile = 'Kehadiran_PB-Trisula_' + labelJenis + '_' + hariIni;
      var paket = {
        judul: 'REKAP KEHADIRAN PB TRISULA SURABAYA',
        periode: d.periode === 'hari' ? 'Hari ini (' + Ekspor.tanggalIndo(hariIni) + ')'
          : d.periode === 'minggu' ? 'Minggu ini (' + Ekspor.tanggalIndo(mulai) + ' - ' + Ekspor.tanggalIndo(akhir) + ')'
            : d.periode === 'bulan' ? 'Bulan ini (' + Utils.fmtDate(mulai + '-01', true) + ')'
              : d.periode === 'rentang' ? Ekspor.tanggalIndo(mulai) + ' - ' + Ekspor.tanggalIndo(akhir)
                : 'Seluruh data',
        kolom: kolom,
        baris: baris,
        kolomRingkasan: ['Nama', 'ID', 'Peran', 'Hadir', 'Izin', 'Sakit', 'Tidak Hadir', 'Total Pertemuan', 'Persentase Kehadiran (%)'],
        ringkasan: ringkasanKehadiran(rows)
      };

      var janji = d.format === 'csv'
        ? Ekspor.unduhCsv(paket, namaFile + '.csv')
        : Ekspor.unduhXlsx(paket, namaFile + '.xlsx');

      janji.then(function () {
        terkunci = false;
        UI.closeModal('m-ekspor');
        Utils.toast('File berhasil diunduh.', 'success');
      }, function (err) {
        terkunci = false;
        Utils.toast(err && err.message ? err.message : 'Gagal membuat file ekspor.', 'danger');
      });
    });
  }

  function kehadiran(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Kehadiran', 'Pantau kehadiran atlet dan jurnal asisten pelatih.',
        '<button type="button" class="btn" data-ekspor-kehadiran>' + UI.icon('save', 20) + ' Ekspor</button>') +
      '<div class="card">' +
      '<div class="tabs" role="tablist" id="kh-jurnal">' +
      '<button type="button" class="tab active" data-jurnal="atlet" role="tab">Jurnal Kehadiran Atlet</button>' +
      '<button type="button" class="tab" data-jurnal="asisten" role="tab">Jurnal Kehadiran Asisten Pelatih</button>' +
      '</div>' +
      '<div id="kh-jurnal-isi"></div>' +
      '</div></div>';

    var page = root.querySelector('.page');
    var isi = page.querySelector('#kh-jurnal-isi');
    var jurnal = 'atlet';
    var modeAtlet = 'hari';
    var filterLokasi = '';

    /* ---------- JURNAL KEHADIRAN ATLET (fitur lama) ---------- */

    function cocokLokasiFilter(rec) {
      return cocokLokasiNama(rec, filterLokasi);
    }

    function renderAtlet() {
      return '<div class="filter-bar">' +
        UI.tabs([{ id: 'hari', label: 'Hari Ini' }, { id: 'bulan', label: 'Rekap Bulanan' }], modeAtlet) +
        '<input class="input" type="date" id="kh-tanggal" style="max-width:220px"' + (modeAtlet === 'hari' ? '' : ' hidden') + '>' +
        '<select class="input" id="kh-bulan" style="max-width:220px"' + (modeAtlet === 'bulan' ? '' : ' hidden') + '></select>' +
        '<select class="input" id="kh-lokasi" style="max-width:220px" aria-label="Filter lokasi">' +
        '<option value="">Semua lokasi</option>' +
        daftarLokasiKehadiran().map(function (l) {
          return '<option value="' + Utils.esc(l) + '"' + (filterLokasi === l ? ' selected' : '') + '>' + Utils.esc(l) + '</option>';
        }).join('') +
        '</select>' +
        '</div>' +
        '<div id="kh-body"></div>';
    }

    function renderHari(tgl) {
      var athletes = Shared.activeAthletes();
      var s = Shared.attendanceSummary(tgl);
      var html = '<div class="stat-grid" style="grid-template-columns:repeat(2,1fr)">' +
        UI.statCard('Total Hadir', s.Hadir + ' / ' + s.total, s.persen + '% kehadiran', 'check', 'ok') +
        UI.statCard('Izin / Sakit / Absen', (s.Izin + s.Sakit + s['Tidak Hadir']) + ' atlet', s.Izin + ' izin / ' + s.Sakit + ' sakit / ' + s['Tidak Hadir'] + ' absen', 'alert', 'warn') +
        '</div>';

      if (!athletes.length) {
        html += UI.emptyState('Belum ada atlet terdaftar.', 'users');
        return html;
      }

      html += '<div class="attendance-grid mt-2">';
      athletes.forEach(function (a) {
        var rec = Shared.attendanceFor(tgl, a.id_atlet);
        if (filterLokasi && (!rec || !cocokLokasiFilter(rec))) return;
        html += '<div class="attendance-item">' +
          '<div class="attendance-head">' + UI.avatar(a, 42) +
          '<div class="grow"><b>' + Utils.esc(a.nama) + '</b><span>' + Utils.esc(a.id_atlet) + ' / ' + Utils.esc(a.sekolah) + '</span></div>' +
          (rec ? UI.statusBadge(rec.status) : UI.badge('Belum diabsen', 'muted')) +
          '</div>' +
          (rec ? '<div class="small muted">Diinput oleh ' + Utils.esc(UI.userName(rec.input_oleh)) +
            (rec.catatan ? ' / ' + Utils.esc(rec.catatan) : '') + '</div>' +
            (Picker.labelLokasi(rec) ? '<div class="mt-1">' + Picker.chipLokasi(rec) + '</div>' : '')
            : '<div class="small muted">Belum ada catatan untuk tanggal ini.</div>') +
          '</div>';
      });
      html += '</div>';
      return html;
    }

    function renderBulan(key) {
      var athletes = Shared.activeAthletes();
      if (!athletes.length) return UI.emptyState('Belum ada atlet terdaftar.', 'users');
      var html = '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Atlet</th><th class="align-center">Hadir</th><th class="align-center">Izin</th><th class="align-center">Sakit</th>' +
        '<th class="align-center">Tidak Hadir</th><th class="align-center">Total</th><th class="align-center">Persen</th>' +
        '<th>Lokasi</th>' +
        '</tr></thead><tbody>';
      var adaBaris = false;
      athletes.forEach(function (a) {
        var rows = Store.where('attendance', function (r) {
          return r.id_atlet === a.id_atlet && r.tipe === 'atlet' && Utils.monthKey(r.tanggal) === key;
        });
        if (filterLokasi) rows = rows.filter(cocokLokasiFilter);
        if (filterLokasi && !rows.length) return;
        var c = { Hadir: 0, Izin: 0, Sakit: 0, 'Tidak Hadir': 0 };
        rows.forEach(function (r) {
          if (c[r.status] !== undefined) c[r.status]++;
        });
        var total = rows.length;
        var pct = Utils.pct(c.Hadir, total);
        var lokasiUnik = [];
        rows.forEach(function (r) {
          var teks = Picker.labelLokasi(r);
          if (teks && lokasiUnik.indexOf(teks) === -1) lokasiUnik.push(teks);
        });
        var selLokasi = lokasiUnik.length
          ? '<div class="lokasi-chips">' + lokasiUnik.map(function (t) {
            return '<span class="lokasi-chip">' + Utils.esc(t) + '</span>';
          }).join('') + '</div>'
          : '<span class="sel-kosong">-</span>';
        adaBaris = true;
        html += '<tr>' +
          '<td><div class="flex items-center gap-1">' + UI.avatar(a, 34) + '<b>' + Utils.esc(a.nama) + '</b></div></td>' +
          '<td class="align-center text-ok fw-bold">' + c.Hadir + '</td>' +
          '<td class="align-center">' + c.Izin + '</td>' +
          '<td class="align-center">' + c.Sakit + '</td>' +
          '<td class="align-center text-danger">' + c['Tidak Hadir'] + '</td>' +
          '<td class="align-center">' + total + '</td>' +
          '<td class="align-center">' + (total ? (pct < 75 ? '<span class="text-danger fw-bold">' + pct + '%</span>' : '<span class="text-ok fw-bold">' + pct + '%</span>') : '-') + '</td>' +
          '<td>' + selLokasi + '</td>' +
          '</tr>';
      });
      html += '</tbody></table></div>';
      return adaBaris ? html : UI.emptyState('Tidak ada data kehadiran untuk filter ini.', 'users');
    }

    function fillMonths(selectEl) {
      var current = selectEl.value;
      var map = {};
      var adaData = {};
      Store.all('attendance').forEach(function (r) {
        var k = Utils.monthKey(r.tanggal);
        map[k] = true;
        adaData[k] = true;
      });
      map[Utils.monthKey(Utils.todayISO())] = true;
      var keys = Object.keys(map).sort().reverse();
      selectEl.innerHTML = keys.map(function (m) {
        return '<option value="' + m + '">' + Utils.esc(Utils.fmtDate(m + '-01', true)) + '</option>';
      }).join('');
      if (current && map[current]) {
        selectEl.value = current;
      } else {
        // Bulan default: bulan terakhir yang benar-benar punya data kehadiran
        // (bulan berjalan yang kosong tidak menampilkan rekap kosong).
        var dgnData = keys.filter(function (k) {
          return adaData[k];
        });
        selectEl.value = dgnData.length ? dgnData[0] : (keys[0] || '');
      }
    }

    function refreshAtlet() {
      var body = isi.querySelector('#kh-body');
      if (!body) return;
      var tanggalInput = isi.querySelector('#kh-tanggal');
      var bulanSelect = isi.querySelector('#kh-bulan');
      if (modeAtlet === 'hari') {
        body.innerHTML = renderHari(tanggalInput.value || Utils.todayISO());
      } else {
        fillMonths(bulanSelect);
        body.innerHTML = renderBulan(bulanSelect.value);
      }
    }

    /* ---------- JURNAL KEHADIRAN ASISTEN PELATIH ---------- */
    function renderAsisten() {
      var namaAsisten = {};
      Store.all('absensi_asisten').forEach(function (r) {
        var u = Store.find('users', r.id_asisten);
        namaAsisten[r.id_asisten] = (u && u.nama) || r.nama_asisten || r.id_asisten;
      });
      var lokasiList = {};
      Store.all('absensi_asisten').forEach(function (r) {
        var n = Picker.nilaiLokasi(r);
        if (n.nama.length || n.lainnya) {
          n.nama.forEach(function (t) {
            lokasiList[t] = true;
          });
          if (n.lainnya) lokasiList[n.lainnya] = true;
        } else if (r.lokasi) {
          lokasiList[String(r.lokasi)] = true;
        }
      });

      var fTanggal = isi.querySelector('#ka-tanggal');
      var fAsisten = isi.querySelector('#ka-asisten');
      var fLokasi = isi.querySelector('#ka-lokasi');
      var nilaiTanggal = fTanggal ? fTanggal.value : '';
      var nilaiAsisten = fAsisten ? fAsisten.value : '';
      var nilaiLokasi = fLokasi ? fLokasi.value : '';

      var rows = Store.where('absensi_asisten', function (r) {
        if (nilaiTanggal && r.tanggal !== nilaiTanggal) return false;
        if (nilaiAsisten && r.id_asisten !== nilaiAsisten) return false;
        if (nilaiLokasi) {
          var n = Picker.nilaiLokasi(r);
          var cocok = false;
          n.nama.forEach(function (t) {
            if (t === nilaiLokasi) cocok = true;
          });
          if (n.lainnya && n.lainnya.indexOf(nilaiLokasi) !== -1) cocok = true;
          if (!n.nama.length && !n.lainnya && r.lokasi && String(r.lokasi).indexOf(nilaiLokasi) !== -1) cocok = true;
          if (!cocok) return false;
        }
        return true;
      });
      rows = Utils.sortBy(rows, 'tanggal', 'desc');

      var filterHtml = '<div class="filter-bar">' +
        '<input class="input" type="date" id="ka-tanggal" style="max-width:200px" value="' + Utils.esc(nilaiTanggal) + '" aria-label="Filter tanggal">' +
        '<select class="input" id="ka-asisten" style="max-width:220px" aria-label="Filter nama asisten">' +
        '<option value="">Semua asisten</option>' +
        Object.keys(namaAsisten).map(function (id) {
          return '<option value="' + Utils.esc(id) + '"' + (nilaiAsisten === id ? ' selected' : '') + '>' + Utils.esc(namaAsisten[id]) + '</option>';
        }).join('') +
        '</select>' +
        '<select class="input" id="ka-lokasi" style="max-width:220px" aria-label="Filter lokasi">' +
        '<option value="">Semua lokasi</option>' +
        Object.keys(lokasiList).sort().map(function (l) {
          return '<option value="' + Utils.esc(l) + '"' + (nilaiLokasi === l ? ' selected' : '') + '>' + Utils.esc(l) + '</option>';
        }).join('') +
        '</select>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-reset-filter>Reset</button>' +
        '</div>';

      if (!rows.length) {
        return filterHtml + UI.emptyState('Belum ada jurnal kehadiran asisten pelatih.', 'user');
      }

      return filterHtml +
        '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Asisten</th><th>Tanggal</th><th>Lokasi</th><th>Atlet yang Dilatih</th><th>Program</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (r) {
          var atlet = (r.atlet || []).map(function (id) {
            var a = UI.athleteById(id);
            return Utils.esc(a ? a.nama : id);
          }).join(', ');
          var u = Store.find('users', r.id_asisten);
          return '<tr>' +
            '<td><div class="flex items-center gap-1">' + UI.avatar(u || { nama: r.nama_asisten || '-' }, 34) +
            '<b>' + Utils.esc((u && u.nama) || r.nama_asisten || '-') + '</b></div></td>' +
            '<td>' + Utils.fmtDate(r.tanggal, true) + '</td>' +
            '<td>' + Picker.chipLokasi(r) + '</td>' +
            '<td class="small">' + (atlet || '-') + '</td>' +
            '<td class="small">' + Utils.esc(r.program || '-') + '</td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>';
    }

    function refresh() {
      if (jurnal === 'atlet') {
        isi.innerHTML = renderAtlet();
        refreshAtlet();
      } else {
        isi.innerHTML = renderAsisten();
      }
    }

    refresh();

    page.addEventListener('click', function (e) {
      if (e.target.closest('[data-ekspor-kehadiran]')) {
        bukaEkspor(user, { jenis: jurnal === 'asisten' ? 'asisten' : 'atlet', lokasi: filterLokasi });
        return;
      }
      var tombolJurnal = e.target.closest('[data-jurnal]');
      if (tombolJurnal) {
        jurnal = tombolJurnal.getAttribute('data-jurnal');
        page.querySelectorAll('[data-jurnal]').forEach(function (t) {
          t.classList.toggle('active', t === tombolJurnal);
        });
        refresh();
        return;
      }
      var tabAtlet = e.target.closest('[data-tab]');
      if (tabAtlet && jurnal === 'atlet') {
        modeAtlet = tabAtlet.getAttribute('data-tab');
        refresh();
        return;
      }
      if (e.target.closest('[data-reset-filter]')) {
        refresh();
      }
    });

    page.addEventListener('change', function (e) {
      var id = e.target.id;
      if (id === 'kh-tanggal' || id === 'kh-bulan') {
        refreshAtlet();
        return;
      }
      if (id === 'kh-lokasi') {
        filterLokasi = e.target.value;
        refreshAtlet();
        return;
      }
      if (id === 'ka-tanggal' || id === 'ka-asisten' || id === 'ka-lokasi') {
        refresh();
      }
    });

    app.subscribe('attendance', refresh);
    app.subscribe('absensi_asisten', refresh);
    app.subscribe('athletes', refresh);
    app.subscribe('users', refresh);
  }

  function tesFisik(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Tes Fisik', 'Input dan pantau hasil tes fisik setiap atlet.',
        '<button type="button" class="btn btn-ghost" data-manage-tes>' + UI.icon('settings', 20) + ' Kelola Jenis Tes</button>') +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('plus', 20) + 'Input Hasil Tes</div>' +
      '<form id="form-tes" novalidate><div class="form-grid cols-2">' +
      '<div id="tes-atlet"></div>' +
      UI.field({ name: 'id_tes', label: 'Jenis Tes', type: 'select', required: true, options: [{ value: '', label: '-- Pilih jenis tes --' }].concat(Shared.testTypes().map(function (t) { return { value: t.id, label: t.nama + ' (' + t.satuan + ')' }; })) }) +
      UI.field({ name: 'tanggal', label: 'Tanggal Tes', type: 'date', required: true, value: Utils.todayISO() }) +
      UI.field({ name: 'hasil', label: 'Hasil', type: 'number', required: true, step: '0.1', placeholder: 'contoh: 8.4' }) +
      '</div>' +
      '<button type="submit" class="btn">' + UI.icon('save', 20) + ' Simpan Hasil</button>' +
      '</form></div>' +
      '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('chart', 20) + 'Riwayat &amp; Grafik</div>' +
      '<div class="filter-bar">' +
      '<div class="field" style="flex:1;min-width:200px;margin-bottom:0">' +
      '<label class="label" for="tf-atlet-sel">Atlet</label>' +
      '<select class="input" id="tf-atlet-sel"><option value="">Semua atlet</option>' +
      Shared.activeAthletes().map(function (a) {
        return '<option value="' + Utils.esc(a.id_atlet) + '">' + Utils.esc(a.nama) + ' (' + Utils.esc(a.id_atlet) + ')</option>';
      }).join('') + '</select></div>' +
      '<div class="field" style="flex:1;min-width:200px;margin-bottom:0">' +
      '<label class="label" for="tf-jenis">Jenis Tes</label>' +
      '<select class="input" id="tf-jenis"><option value="">Semua jenis tes</option>' +
      Shared.testTypes().map(function (t) { return '<option value="' + Utils.esc(t.id) + '">' + Utils.esc(t.nama) + '</option>'; }).join('') +
      '</select></div>' +
      '</div>' +
      '<div class="chart-box tall"><canvas id="chart-tes"></canvas><div class="chart-fallback" id="chart-tes-hint" hidden></div></div>' +
      '<div id="tf-riwayat" class="mt-2"></div>' +
      '</div></div>';

    var page = root.querySelector('.page');
    var form = page.querySelector('#form-tes');
    var riwayat = page.querySelector('#tf-riwayat');

    Picker.atlet(page.querySelector('#tes-atlet'), {
      name: 'id_atlet',
      label: 'Atlet',
      required: true,
      mode: 'single',
      help: 'Klik untuk mencari atlet berdasarkan nama atau ID.'
    });

    UI.bindSubmit(form, function () {
      Utils.clearErrors(form);
      var data = Utils.formData(form);
      var errors = {};
      if (!data.id_atlet) errors.id_atlet = 'Pilih atlet.';
      if (!data.id_tes) errors.id_tes = 'Pilih jenis tes.';
      if (!data.tanggal) errors.tanggal = 'Tanggal wajib diisi.';
      if (data.hasil === '' || isNaN(Number(data.hasil))) errors.hasil = 'Hasil tidak valid.';
      if (Object.keys(errors).length) {
        Utils.showErrors(form, errors);
        Utils.toast('Periksa kembali isian yang ditandai.', 'danger');
        return;
      }
      var tt = Store.find('test_types', data.id_tes);
      Store.insert('physical_tests', {
        id_atlet: data.id_atlet,
        tanggal: data.tanggal,
        id_tes: data.id_tes,
        jenis_tes: tt ? tt.nama : data.id_tes,
        hasil: Number(data.hasil),
        satuan: tt ? tt.satuan : '',
        lebih_baik: tt ? tt.lebih_baik : 'tinggi',
        input_oleh: user.id
      });
      UI.toast('Hasil tes berhasil disimpan.', 'success');
      form.reset();
      form.querySelector('[name="tanggal"]').value = Utils.todayISO();
      refresh();
    });

    function refresh() {
      var sel = page.querySelector('#tf-atlet-sel');
      var idAtlet = sel ? sel.value : '';
      var idTes = page.querySelector('#tf-jenis').value;
      var rows = Utils.sortBy(Store.where('physical_tests', function (t) {
        if (idAtlet && t.id_atlet !== idAtlet) return false;
        if (idTes && t.id_tes !== idTes) return false;
        return true;
      }), 'tanggal', 'desc');

      riwayat.innerHTML = rows.length ? '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Tanggal</th><th>Atlet</th><th>Jenis Tes</th><th class="align-right">Hasil</th><th>Input Oleh</th>' +
        '</tr></thead><tbody>' +
        rows.slice(0, 60).map(function (t) {
          var a = UI.athleteById(t.id_atlet);
          return '<tr><td>' + Utils.fmtDate(t.tanggal) + '</td>' +
            '<td>' + Utils.esc(a ? a.nama : '-') + '</td>' +
            '<td>' + Utils.esc(t.jenis_tes) + '</td>' +
            '<td class="align-right fw-bold">' + Utils.esc(t.hasil) + ' <span class="small muted">' + Utils.esc(t.satuan) + '</span></td>' +
            '<td>' + Utils.esc(UI.userName(t.input_oleh)) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : UI.emptyState('Belum ada hasil tes fisik.', 'activity');

      var canvas = page.querySelector('#chart-tes');
      var hint = page.querySelector('#chart-tes-hint');
      if (!canvas) return;
      if (!idAtlet) {
        Charts.destroy(canvas);
        canvas.style.display = 'none';
        if (hint) {
          hint.hidden = false;
          hint.textContent = 'Pilih atlet terlebih dahulu untuk melihat grafik perkembangan tes fisik.';
        }
        return;
      }
      canvas.style.display = '';
      if (hint) hint.hidden = true;
      var history = Shared.testHistory(idAtlet, idTes || null);
      var byType = {};
      history.forEach(function (t) {
        if (!byType[t.jenis_tes]) byType[t.jenis_tes] = { labels: [], data: [] };
        byType[t.jenis_tes].labels.push(Utils.fmtDate(t.tanggal));
        byType[t.jenis_tes].data.push(t.hasil);
      });
      var labels = [];
      Object.keys(byType).forEach(function (k) {
        if (byType[k].labels.length > labels.length) labels = byType[k].labels;
      });
      Charts.line(canvas, labels, Object.keys(byType).map(function (k) {
        return { label: k, data: byType[k].data };
      }), { yTitle: 'Hasil' });
    }

    page.addEventListener('change', function (e) {
      if (e.target.id === 'tf-atlet-sel' || e.target.id === 'tf-jenis') refresh();
    });

    page.addEventListener('click', function (e) {
      if (!e.target.closest('[data-manage-tes]')) return;
      var types = Store.all('test_types');
      document.getElementById('modal-host').innerHTML = UI.modalShell('m-tes', 'Kelola Jenis Tes Fisik',
        UI.backButton({ closeModal: 'm-tes' }) +
        '<div class="list-rows">' + types.map(function (t) {
          return '<div class="list-row"><div class="grow"><b>' + Utils.esc(t.nama) + '</b>' +
            '<span>' + Utils.esc(t.satuan) + ' · lebih baik ' + Utils.esc(t.lebih_baik) + '</span></div>' +
            '<button type="button" class="btn btn-sm btn-danger" data-del-tes="' + Utils.esc(t.id) + '">Hapus</button></div>';
        }).join('') + '</div>' +
        '<h4 class="mt-3">Tambah Jenis Tes</h4>' +
        '<form id="form-tes-baru"><div class="form-grid cols-2">' +
        UI.field({ name: 'nama', label: 'Nama Tes', required: true, placeholder: 'contoh: Lari 40m' }) +
        UI.field({ name: 'satuan', label: 'Satuan', required: true, placeholder: 'contoh: detik' }) +
        UI.field({ name: 'lebih_baik', label: 'Nilai Lebih Baik', type: 'select', options: [{ value: 'tinggi', label: 'Semakin tinggi semakin baik' }, { value: 'rendah', label: 'Semakin rendah semakin baik' }] }) +
        '</div></form>',
        '<button type="button" class="btn btn-ghost" data-back-close="m-tes">Tutup</button>' +
        '<button class="btn" type="submit" form="form-tes-baru">Tambah</button>');
      UI.openModal('m-tes');

      var f = document.getElementById('form-tes-baru');
      UI.bindSubmit(f, function () {
        var d = Utils.formData(f);
        if (!d.nama || !d.satuan) {
          Utils.toast('Nama tes dan satuan wajib diisi.', 'danger');
          return;
        }
        Store.insert('test_types', {
          id: 'tt' + Date.now(),
          nama: d.nama,
          satuan: d.satuan,
          lebih_baik: d.lebih_baik
        });
        UI.toast('Jenis tes berhasil ditambahkan.', 'success');
        UI.closeModal('m-tes');
        App.render();
      });

      document.getElementById('m-tes').addEventListener('click', function (ev) {
        var del = ev.target.closest('[data-del-tes]');
        if (!del) return;
        var t = Store.find('test_types', del.getAttribute('data-del-tes'));
        UI.confirmDialog('Hapus jenis tes "' + (t ? t.nama : '') + '"?', 'Hapus Jenis Tes').then(function (ok) {
          if (!ok) return;
          Store.remove('test_types', del.getAttribute('data-del-tes'));
          UI.toast('Jenis tes dihapus.', 'success');
          UI.closeModal('m-tes');
          App.render();
        });
      });
    });

    refresh();
    app.subscribe('physical_tests', refresh);
  }

  function buildParameterForm(p) {
    var v = p || {};
    return '<form id="form-param">' +
      '<div class="form-grid cols-2">' +
      UI.field({ name: 'nama', label: 'Nama Parameter', required: true, value: v.nama, placeholder: 'contoh: Ketahanan Lengan' }) +
      UI.field({ name: 'kategori', label: 'Kategori', type: 'select', value: v.kategori || 'fisik', options: [{ value: 'fisik', label: 'Fisik Harian' }, { value: 'teknik', label: 'Teknik' }] }) +
      UI.field({ name: 'satuan', label: 'Satuan / Skala', required: true, value: v.satuan || 'skala 1-10', placeholder: 'contoh: skala 1-10' }) +
      UI.field({ name: 'aktif', label: 'Status', type: 'select', value: v.aktif === false ? 'false' : 'true', options: [{ value: 'true', label: 'Aktif' }, { value: 'false', label: 'Nonaktif' }] }) +
      '</div>' +
      '</form>';
  }

  function logbook(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Logbook', 'Fisik harian, penilaian teknik, dan pengaturan parameter.') +
      '<div class="card">' +
      UI.tabs([
        { id: 'fisik', label: 'Fisik Harian' },
        { id: 'teknik', label: 'Penilaian Teknik' },
        { id: 'parameter', label: 'Pengaturan Parameter' }
      ], 'fisik') +
      '<div id="logbook-body"></div>' +
      '</div></div>';

    var page = root.querySelector('.page');
    var body = page.querySelector('#logbook-body');
    var mode = 'fisik';

    function renderInputTab(kategori) {
      var params = Shared.activeParameters(kategori);
      var html = '<form id="form-log" novalidate>' +
        '<div class="form-grid cols-2">' +
        UI.field({ name: 'tanggal', label: 'Tanggal', type: 'date', required: true, value: Utils.todayISO() }) +
        '</div>' +
        '<div id="log-atlet"></div>' +
        '<div id="log-lokasi"></div>' +
        UI.field({
          name: 'program', label: 'Program Latihan', type: 'textarea', rows: 2, required: true,
          placeholder: 'contoh: Pemanasan, footwork 6 titik, smash, pendinginan'
        });
      if (!params.length) {
        html += UI.emptyState('Belum ada parameter ' + kategori + ' yang aktif. Tambahkan melalui tab Pengaturan Parameter.', 'settings');
      } else {
        html += '<div class="param-grid">' + params.map(function (p) {
          return '<div class="param-item">' +
            UI.skalaField({ name: 'p_' + p.id, label: p.nama, required: false, help: p.satuan }) +
            '</div>';
        }).join('') + '</div>';
      }
      html += '<div class="field" id="log-override" hidden>' +
        '<label class="label">Penyesuaian Nilai per Atlet <span class="small muted">(opsional)</span></label>' +
        '<div class="help">Kosongkan untuk memakai nilai dasar di atas. Isi hanya yang perlu dibedakan tiap atlet.</div>' +
        '<div id="log-override-list"></div>' +
        '</div>';
      html += UI.field({ name: 'catatan', label: 'Catatan untuk atlet', type: 'textarea', rows: 2, placeholder: 'Opsional. Contoh: servis sudah lebih stabil, pertahankan.' }) +
        '<button class="btn" type="submit">' + UI.icon('save', 20) + ' Simpan Logbook</button>' +
        '</form>';

      html += '<h4 class="mt-3">Entri ' + (kategori === 'fisik' ? 'Fisik Harian' : 'Teknik') + ' Terbaru</h4><div id="log-list"></div>';
      return html;
    }

    function renderParameterTab() {
      var params = Store.all('log_parameters');
      return '<div class="flex items-center justify-between flex-wrap gap-1 mb-2">' +
        '<p class="muted mb-0">Parameter dipakai pada form logbook asisten pelatih. Ubah sesuai kebutuhan tim.</p>' +
        '<button type="button" class="btn btn-sm" data-add-param>' + UI.icon('plus', 18) + ' Tambah Parameter</button>' +
        '</div>' +
        (params.length ? '<div class="table-wrap"><table class="table"><thead><tr>' +
          '<th>Parameter</th><th>Kategori</th><th>Satuan</th><th>Status</th><th class="align-center">Aksi</th>' +
          '</tr></thead><tbody>' +
          params.map(function (p) {
            return '<tr>' +
              '<td><b>' + Utils.esc(p.nama) + '</b></td>' +
              '<td>' + UI.badge(p.kategori === 'fisik' ? 'Fisik Harian' : 'Teknik', 'primary') + '</td>' +
              '<td>' + Utils.esc(p.satuan) + '</td>' +
              '<td>' + UI.statusBadge(p.aktif ? 'aktif' : 'nonaktif') + '</td>' +
              '<td class="align-center"><div class="flex gap-1" style="justify-content:center">' +
              '<button type="button" class="btn btn-sm btn-secondary" data-edit-param="' + Utils.esc(p.id) + '">Edit</button>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-toggle-param="' + Utils.esc(p.id) + '">' + (p.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
              '<button type="button" class="btn btn-sm btn-danger" data-del-param="' + Utils.esc(p.id) + '">Hapus</button>' +
              '</div></td></tr>';
          }).join('') + '</tbody></table></div>' : UI.emptyState('Belum ada parameter.', 'settings'));
    }

    function refreshList(kategori) {
      var listHost = body.querySelector('#log-list');
      if (!listHost) return;
      var rows = Store.where('logbook_entries', function (e) {
        return e.kategori === kategori;
      });
      rows = Utils.sortBy(rows, 'tanggal', 'desc');
      if (!rows.length) {
        listHost.innerHTML = UI.emptyState('Belum ada entri.', 'clipboard');
        return;
      }
      var grouped = {};
      rows.forEach(function (r) {
        var key = r.id_atlet + '|' + r.tanggal;
        if (!grouped[key]) grouped[key] = { id_atlet: r.id_atlet, tanggal: r.tanggal, items: [], catatan: '', input_oleh: r.input_oleh };
        grouped[key].items.push(r);
        if (r.catatan) grouped[key].catatan = r.catatan;
      });
      var keys = Object.keys(grouped).sort().reverse();
      listHost.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Tanggal</th><th>Atlet</th><th>Lokasi</th><th>Program Latihan</th><th>Ringkasan</th><th>Catatan</th><th>Input Oleh</th><th class="align-center">Aksi</th>' +
        '</tr></thead><tbody>' +
        keys.slice(0, 40).map(function (k) {
          var g = grouped[k];
          var a = UI.athleteById(g.id_atlet);
          var pills = g.items.map(function (i) {
            return '<span class="score-pill">' + Utils.esc(Shared.namaParameter(i)) + ': ' + Utils.esc(i.nilai) + '</span>';
          }).join('');
          var kunci = Utils.esc(g.id_atlet) + '|' + Utils.esc(g.tanggal) + '|' + Utils.esc(kategori);
          return '<tr>' +
            '<td>' + Utils.fmtDate(g.tanggal) + '</td>' +
            '<td><b>' + Utils.esc(a ? a.nama : '-') + '</b></td>' +
            '<td>' + Picker.chipLokasi(g.items[0]) + '</td>' +
            '<td class="small">' + Utils.esc(Shared.programLatihan(g.items[0])) + '</td>' +
            '<td><div class="score-pills">' + pills + '</div></td>' +
            '<td class="small">' + Utils.esc(g.catatan || '-') + '</td>' +
            '<td class="small">' + Utils.esc(Shared.labelPenginput(g.items[0])) + '</td>' +
            '<td class="align-center"><div class="flex gap-1" style="justify-content:center">' +
            '<button type="button" class="btn btn-sm btn-secondary" data-log-edit="' + kunci + '">Edit</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-log-hapus="' + kunci + '">Hapus</button>' +
            '</div></td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>';
    }

    function refresh() {
      if (mode === 'parameter') {
        body.innerHTML = renderParameterTab();
        return;
      }
      body.innerHTML = renderInputTab(mode);
      refreshList(mode);

      var form = body.querySelector('#form-log');
      if (form) {
        var pickerApi = Picker.atlet(form.querySelector('#log-atlet'), {
          name: 'id_atlet',
          label: 'Atlet',
          required: true,
          mode: 'multi',
          help: 'Pilih satu atau beberapa atlet. Entri disimpan terpisah untuk setiap atlet.',
          onChange: function () {
            renderOverride();
          }
        });
        var lokasiApi = Picker.lokasi(form.querySelector('#log-lokasi'), {
          label: 'Lokasi Latihan',
          required: true,
          help: 'Pilih satu atau beberapa lokasi yang dipakai hari ini.'
        });

        function renderOverride() {
          var box = form.querySelector('#log-override');
          var list = form.querySelector('#log-override-list');
          if (!box || !list) return;
          var ids = pickerApi.getValue();
          var paramsAktif = Shared.activeParameters(mode);
          if (ids.length < 2 || !paramsAktif.length) {
            box.hidden = true;
            list.innerHTML = '';
            return;
          }
          box.hidden = false;
          list.innerHTML = '<div class="list-rows">' + ids.map(function (id) {
            var a = UI.athleteById(id);
            return '<div class="list-row" style="flex-wrap:wrap">' +
              '<div class="grow"><b>' + Utils.esc(a ? a.nama : id) + '</b><span>' + Utils.esc(id) + '</span></div>' +
              '<div class="flex gap-1 flex-wrap">' +
              paramsAktif.map(function (p) {
                return '<div style="min-width:210px">' +
                  UI.skalaField({
                    name: 'ov_' + id + '_' + p.id,
                    label: p.nama,
                    required: false,
                    compact: true,
                    help: 'kosong = nilai dasar'
                  }) +
                  '</div>';
              }).join('') +
              '</div></div>';
          }).join('') + '</div>';
        }

        renderOverride();

        UI.bindSkala(form);

        UI.bindSubmit(form, function () {
          Utils.clearErrors(form);
          var data = Utils.formData(form);
          var errors = {};
          var nilaiLokasi = lokasiApi.getValue();
          var dipilih = pickerApi.getValue();
          if (!dipilih.length) errors.id_atlet = 'Pilih atlet.';
          if (!data.tanggal) errors.tanggal = 'Tanggal wajib diisi.';
          if (!nilaiLokasi.ids.length && !nilaiLokasi.lainnya) errors.lokasi = 'Lokasi latihan wajib diisi.';
          if (!String(data.program || '').trim()) errors.program = 'Program latihan wajib diisi.';
          var params = Shared.activeParameters(mode);
          if (!params.length) {
            Utils.toast('Tidak ada parameter aktif. Tambahkan dulu di tab Pengaturan Parameter.', 'danger');
            return;
          }
          function nilaiUntuk(id, p) {
            var ov = data['ov_' + id + '_' + p.id];
            if (ov !== undefined && ov !== null && String(ov).trim() !== '') return ov;
            return data['p_' + p.id];
          }
          var belumIsi = [];
          dipilih.forEach(function (id) {
            var n = 0;
            params.forEach(function (p) {
              var val = nilaiUntuk(id, p);
              if (val === '' || val === undefined) return;
              n++;
              var num = Number(val);
              if (isNaN(num) || num < 1 || num > 10) errors['p_' + p.id] = 'Isi nilai 1 - 10.';
            });
            if (!n) belumIsi.push(id);
          });
          if (belumIsi.length) errors['p_' + params[0].id] = 'Isi minimal satu nilai parameter untuk setiap atlet terpilih.';
          if (Object.keys(errors).length) {
            Utils.showErrors(form, errors);
            Utils.toast('Periksa kembali isian.', 'danger');
            return;
          }
          var lokasiPayload = Picker.payloadLokasi(nilaiLokasi);
          dipilih.forEach(function (id) {
            params.forEach(function (p) {
              var val = nilaiUntuk(id, p);
              if (val === '' || val === undefined) return;
              Store.insert('logbook_entries', Object.assign({
                id_atlet: id,
                tanggal: data.tanggal,
                id_parameter: p.id,
                nama_parameter: p.nama,
                satuan: p.satuan,
                kategori: p.kategori,
                nilai: Number(val),
                program: data.program || '',
                catatan: data.catatan || '',
                input_oleh: user.id,
                input_peran: CONFIG.ROLE_LABEL[user.role] || ''
              }, lokasiPayload));
            });
          });
          UI.toast('Berhasil disimpan untuk ' + dipilih.length + ' atlet.', 'success');
          form.reset();
          form.querySelector('[name="tanggal"]').value = Utils.todayISO();
          lokasiApi.setValue({ ids: [], lainnya: '' });
          pickerApi.setValue([]);
          renderOverride();
          refreshList(mode);
        });
      }
    }

    refresh();

    page.addEventListener('click', function (e) {
      var tab = e.target.closest('[data-tab]');
      if (tab) {
        mode = tab.getAttribute('data-tab');
        page.querySelectorAll('.tab').forEach(function (t) {
          t.classList.toggle('active', t === tab);
        });
        refresh();
        return;
      }

      var editLog = e.target.closest('[data-log-edit]');
      if (editLog) {
        var bagianEdit = editLog.getAttribute('data-log-edit').split('|');
        Shared.bukaEditorLogbook({
          idAtlet: bagianEdit[0],
          tanggal: bagianEdit[1],
          kategori: bagianEdit.slice(2).join('|'),
          user: user,
          onSelesai: function () {
            refresh();
          }
        });
        return;
      }
      var hapusLog = e.target.closest('[data-log-hapus]');
      if (hapusLog) {
        var bagianHapus = hapusLog.getAttribute('data-log-hapus').split('|');
        UI.confirmDialog('Seluruh penilaian pada tanggal ini untuk atlet terkait akan dihapus. Lanjutkan?', 'Konfirmasi Hapus Logbook').then(function (ok) {
          if (!ok) return;
          Shared.hapusGrupLogbook(bagianHapus[0], bagianHapus[1], bagianHapus.slice(2).join('|'));
          Utils.toast('Entri logbook dihapus.', 'success');
          refresh();
        });
        return;
      }

      if (e.target.closest('[data-add-param]')) {
        openParamForm(null);
        return;
      }
      var edit = e.target.closest('[data-edit-param]');
      if (edit) {
        openParamForm(Store.find('log_parameters', edit.getAttribute('data-edit-param')));
        return;
      }
      var toggle = e.target.closest('[data-toggle-param]');
      if (toggle) {
        var p = Store.find('log_parameters', toggle.getAttribute('data-toggle-param'));
        if (!p) return;
        Store.update('log_parameters', p.id, { aktif: !p.aktif });
        UI.toast('Status parameter diperbarui.', 'success');
        refresh();
        return;
      }
      var del = e.target.closest('[data-del-param]');
      if (del) {
        var target = Store.find('log_parameters', del.getAttribute('data-del-param'));
        if (!target) return;
        UI.confirmDialog('Hapus parameter "' + target.nama + '"? Entri lama yang memakai parameter ini tetap tersimpan.', 'Hapus Parameter').then(function (ok) {
          if (!ok) return;
          Store.remove('log_parameters', target.id);
          UI.toast('Parameter dihapus.', 'success');
          refresh();
        });
      }
    });

    function openParamForm(p) {
      document.getElementById('modal-host').innerHTML =
        UI.modalShell('m-param', p ? 'Edit Parameter' : 'Tambah Parameter',
          UI.backButton({ closeModal: 'm-param' }) + buildParameterForm(p),
          '<button type="button" class="btn btn-ghost" data-back-close="m-param">Batal</button>' +
          '<button type="submit" class="btn" form="form-param">Simpan Parameter</button>');
      UI.openModal('m-param');
      var form = document.getElementById('form-param');
      UI.bindSubmit(form, function () {
        var d = Utils.formData(form);
        if (!d.nama || !d.satuan) {
          Utils.toast('Nama parameter dan satuan wajib diisi.', 'danger');
          return;
        }
        var payload = {
          nama: d.nama,
          kategori: d.kategori,
          satuan: d.satuan,
          aktif: d.aktif === 'true'
        };
        if (p) Store.update('log_parameters', p.id, payload);
        else Store.insert('log_parameters', Object.assign({ id: 'lp' + Date.now(), skala_min: 1, skala_max: 10 }, payload));
        UI.closeModal('m-param');
        Utils.toast('Parameter berhasil disimpan.', 'success');
        refresh();
      });
    }

    app.subscribe('log_parameters', function () {
      if (mode === 'parameter') refresh();
    });
    app.subscribe('logbook_entries', function () {
      if (mode !== 'parameter') refreshList(mode);
    });
  }

  function isSkorValid(value) {
    return Utils.isSkorValid(value);
  }

  function buildMatchForm(match, presetIdAtlet) {
    var m = match || {};
    var sets = (m.skor_set && m.skor_set.length ? m.skor_set : ['']);
    return '<form id="form-match" novalidate>' +
      '<div class="form-grid cols-2">' +
      UI.field({
        name: 'nomor', label: 'Nomor', type: 'select', required: true,
        value: m.nomor || 'Tunggal',
        options: [{ value: 'Tunggal', label: 'Tunggal (1 atlet)' }, { value: 'Ganda', label: 'Ganda (2 atlet / pasangan)' }]
      }) +
      UI.field({ name: 'tanggal', label: 'Tanggal', type: 'date', required: true, value: m.tanggal || Utils.todayISO() }) +
      UI.field({ name: 'turnamen', label: 'Turnamen', required: true, value: m.turnamen, placeholder: 'contoh: Surabaya Open 2026' }) +
      UI.field({
        name: 'kategori', label: 'Kategori Pertandingan', type: 'select', required: true,
        value: m.kategori || '',
        options: MatchKategori.opsiDropdown(m.kategori)
      }) +
      '<div data-kategori-lain-wrap hidden>' +
      UI.field({
        name: 'kategori_lain', label: 'Kategori (isi sendiri)', required: true,
        value: '', placeholder: 'contoh: Pra Remaja Putra',
        help: 'Kategori yang Anda tulis otomatis tersimpan untuk input berikutnya.'
      }) +
      '</div>' +
      UI.chipPilihan({
        name: 'kelas', label: 'Kelas', required: true, value: m.kelas || '',
        options: ['SD', 'SMP', 'SMA'],
        help: 'Tingkat sekolah atlet saat bertanding.'
      }) +
      UI.field({ name: 'lawan', label: 'Lawan', required: true, value: m.lawan, placeholder: 'contoh: PB Jaya Raya' }) +
      UI.field({ name: 'hasil', label: 'Hasil', type: 'select', required: true, value: m.hasil || 'Menang', options: ['Menang', 'Kalah'] }) +
      '</div>' +
      '<div id="match-atlet"></div>' +
      UI.field({ name: 'catatan', label: 'Catatan', type: 'textarea', value: m.catatan, rows: 2, placeholder: 'Opsional' }) +
      '<div class="field">' +
      '<label class="label">Skor per Set <span class="req">*</span></label>' +
      '<div class="help" style="margin:0 0 8px">Format angka-angka, contoh: 21-18</div>' +
      '<div id="set-rows">' +
      sets.map(function (s, i) {
        return '<div class="set-row"><input class="input" name="set_' + i + '" value="' + Utils.esc(s) + '" placeholder="contoh: 21-18" inputmode="numeric" aria-label="Skor set ' + (i + 1) + '">' +
          '<button type="button" class="icon-btn" data-remove-set="' + i + '" aria-label="Hapus set">' + UI.icon('trash', 18) + '</button></div>';
      }).join('') +
      '</div>' +
      '<div class="field-error" data-error-for="set_0"></div>' +
      '<button type="button" class="btn btn-sm btn-ghost" data-add-set>' + UI.icon('plus', 18) + ' Tambah Set</button>' +
      '<div class="field-error" data-error-for="skor_set"></div>' +
      '</div>' +
      '</form>';
  }

  function openMatchForm(match, presetIdAtlet, onSave) {
    var isEdit = !!match;
    document.getElementById('modal-host').innerHTML =
      UI.modalShell('m-match', isEdit ? 'Edit Hasil Pertandingan' : 'Input Hasil Pertandingan',
        UI.backButton({ closeModal: 'm-match' }) + buildMatchForm(match, presetIdAtlet),
        '<button type="button" class="btn btn-ghost" data-back-close="m-match">Batal</button>' +
        '<button type="submit" class="btn" form="form-match">Simpan Hasil</button>');
    UI.openModal('m-match');
    var form = document.getElementById('form-match');
    var atletHost = form.querySelector('#match-atlet');
    var pickerApi = null;

    function pasangPickerAtlet(nilaiAwal) {
      var nomor = form.querySelector('[name="nomor"]').value;
      pickerApi = Picker.atlet(atletHost, {
        name: 'id_atlet',
        label: 'Atlet',
        required: true,
        mode: nomor === 'Ganda' ? 'pair' : 'single',
        value: nilaiAwal || [],
        help: nomor === 'Ganda'
          ? 'Pilih tepat 2 atlet sebagai pasangan ganda.'
          : 'Pilih 1 atlet untuk nomor tunggal (klik untuk mencari).'
      });
    }

    var nilaiAwalAtlet = [];
    if (match && match.id_atlet) nilaiAwalAtlet.push(match.id_atlet);
    if (match && match.id_atlet_2) nilaiAwalAtlet.push(match.id_atlet_2);
    else if (!match && presetIdAtlet) nilaiAwalAtlet.push(presetIdAtlet);
    pasangPickerAtlet(nilaiAwalAtlet);

    form.querySelector('[name="nomor"]').addEventListener('change', function () {
      pasangPickerAtlet(pickerApi.getValue());
    });

    UI.bindChipPilihan(form);

    var selKategori = form.querySelector('[name="kategori"]');
    var wrapLain = form.querySelector('[data-kategori-lain-wrap]');
    function perbaruiKategoriLain() {
      if (wrapLain) wrapLain.hidden = selKategori.value !== MatchKategori.NILAI_LAINNYA;
    }
    selKategori.addEventListener('change', perbaruiKategoriLain);
    perbaruiKategoriLain();

    form.addEventListener('click', function (e) {
      var add = e.target.closest('[data-add-set]');
      if (add) {
        var rows = form.querySelector('#set-rows');
        var idx = rows.children.length;
        var div = document.createElement('div');
        div.className = 'set-row';
        div.innerHTML = '<input class="input" name="set_' + idx + '" placeholder="contoh: 21-18" inputmode="numeric" aria-label="Skor set ' + (idx + 1) + '">' +
          '<button type="button" class="icon-btn" data-remove-set="' + idx + '" aria-label="Hapus set">' + UI.icon('trash', 18) + '</button>';
        rows.appendChild(div);
        div.querySelector('input').focus();
        return;
      }
      var rm = e.target.closest('[data-remove-set]');
      if (rm) {
        var row = rm.parentElement;
        if (row.parentElement.children.length > 1) row.remove();
        else row.querySelector('input').value = '';
      }
    });

    UI.bindSubmit(form, function () {
      Utils.clearErrors(form);
      var data = Utils.formData(form);
      var errors = {};
      var dipilih = pickerApi.getValue();
      var nomor = data.nomor || 'Tunggal';
      if (!dipilih.length) errors.id_atlet = 'Atlet wajib dipilih.';
      else if (nomor === 'Ganda' && dipilih.length !== 2) errors.id_atlet = 'Nomor ganda memerlukan tepat 2 atlet sebagai pasangan.';
      else if (nomor === 'Tunggal' && dipilih.length !== 1) errors.id_atlet = 'Nomor tunggal memerlukan tepat 1 atlet.';
      if (!data.tanggal) errors.tanggal = 'Tanggal wajib diisi.';
      if (!data.turnamen) errors.turnamen = 'Turnamen wajib diisi.';
      if (!data.kategori) errors.kategori = 'Kategori pertandingan wajib dipilih.';
      else if (data.kategori === MatchKategori.NILAI_LAINNYA && !String(data.kategori_lain || '').trim()) {
        errors.kategori_lain = 'Tulis kategori pertandingan Anda.';
      }
      if (!data.kelas) errors.kelas = 'Kelas wajib dipilih.';
      if (!data.lawan) errors.lawan = 'Lawan wajib diisi.';
      if (!data.hasil) errors.hasil = 'Hasil wajib dipilih.';

      var sets = [];
      var inputs = form.querySelectorAll('#set-rows input');
      var firstBadSet = null;
      for (var i = 0; i < inputs.length; i++) {
        var val = inputs[i].value.trim();
        if (!val) continue;
        if (!isSkorValid(val)) {
          if (!firstBadSet) firstBadSet = inputs[i];
          continue;
        }
        sets.push(val.replace(/\s+/g, ''));
      }
      if (!sets.length) {
        errors.skor_set = 'Isi minimal satu skor set dengan format angka-angka, contoh: 21-18.';
      } else if (firstBadSet) {
        errors.skor_set = 'Format skor harus angka-angka, contoh: 21-18. Periksa set yang masih salah.';
      }
      if (Object.keys(errors).length) {
        Utils.showErrors(form, errors);
        Utils.toast('Periksa kembali isian yang ditandai.', 'danger');
        if (firstBadSet && firstBadSet.focus) firstBadSet.focus();
        return;
      }

      var payload = {
        id_atlet: dipilih[0],
        id_atlet_2: dipilih[1] || '',
        nomor: nomor,
        tanggal: data.tanggal,
        turnamen: data.turnamen,
        kategori: MatchKategori.nilaiDariForm(data),
        kelas: data.kelas || '',
        lawan: data.lawan,
        skor_set: sets,
        hasil: data.hasil,
        catatan: data.catatan || '',
        input_oleh: (Auth.current() || {}).id
      };
      if (isEdit) Store.update('matches', match.id, payload);
      else Store.insert('matches', payload);
      UI.closeModal('m-match');
      Utils.toast('Hasil pertandingan berhasil disimpan.', 'success');
      if (onSave) onSave();
    });
  }

  // Kelola kategori pertandingan (Superadmin): ubah nama kategori buatan
  // sendiri dan aktif/nonaktifkan kategori yang tersedia di dropdown.
  function bukaKelolaKategori(onSelesai) {
    function isiHtml() {
      var daftar = MatchKategori.semua();
      return '<div class="list-rows">' + daftar.map(function (k) {
        return '<div class="list-row" style="flex-wrap:wrap">' +
          '<div class="grow">' +
          (k.bawaan
            ? '<b>' + Utils.esc(k.nama) + '</b>'
            : '<input class="input" style="max-width:260px" data-kat-nama="' + Utils.esc(k.id) + '" value="' + Utils.esc(k.nama) + '" aria-label="Nama kategori">') +
          '<span>' + (k.bawaan ? 'Kategori bawaan' : 'Kategori buatan sendiri') + '</span></div>' +
          (k.bawaan ? '' : '<button type="button" class="btn btn-sm btn-secondary" data-kat-simpan="' + Utils.esc(k.id) + '">Simpan Nama</button>') +
          '<button type="button" class="btn btn-sm ' + (k.aktif === false ? '' : 'btn-danger') + '" data-kat-toggle="' + Utils.esc(k.id) + '">' +
          (k.aktif === false ? 'Aktifkan' : 'Nonaktifkan') + '</button>' +
          '</div>';
      }).join('') + '</div>' +
        '<p class="small muted mt-2">Kategori yang dinonaktifkan tidak muncul di form input baru, tetapi data lama tetap tampil.</p>';
    }

    var host = document.getElementById('modal-host') || document.body;
    host.innerHTML = UI.modalShell('m-kelola-kategori', 'Kelola Kategori Pertandingan',
      UI.backButton({ closeModal: 'm-kelola-kategori' }) + '<div id="kat-list">' + isiHtml() + '</div>',
      '<button type="button" class="btn" data-back-close="m-kelola-kategori">Selesai</button>');
    UI.openModal('m-kelola-kategori');

    var body = document.getElementById('m-kelola-kategori-body');
    body.addEventListener('click', function (e) {
      var el;
      if ((el = e.target.closest('[data-kat-toggle]'))) {
        MatchKategori.toggle(el.getAttribute('data-kat-toggle'));
        document.getElementById('kat-list').innerHTML = isiHtml();
        if (onSelesai) onSelesai();
        return;
      }
      if ((el = e.target.closest('[data-kat-simpan]'))) {
        var id = el.getAttribute('data-kat-simpan');
        var input = body.querySelector('[data-kat-nama="' + id + '"]');
        if (input && input.value.trim()) {
          MatchKategori.ubahNama(id, input.value);
          UI.toast('Nama kategori diperbarui.', 'success');
          document.getElementById('kat-list').innerHTML = isiHtml();
          if (onSelesai) onSelesai();
        }
      }
    });
  }

  function pertandingan(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Pertandingan', 'Lihat, edit, dan koreksi hasil pertandingan atlet.',
        '<button type="button" class="btn btn-secondary" data-kelola-kategori>Kelola Kategori</button>' +
        '<button type="button" class="btn" data-add-match>' + UI.icon('plus', 20) + ' Input Pertandingan</button>') +
      '<div class="card">' +
      '<div class="filter-bar">' +
      '<select class="input" id="pg-atlet" style="max-width:260px"><option value="">Semua atlet</option>' +
      Shared.activeAthletes().map(function (a) {
        return '<option value="' + Utils.esc(a.id_atlet) + '">' + Utils.esc(a.nama) + '</option>';
      }).join('') + '</select>' +
      '<select class="input" id="pg-hasil" style="max-width:180px"><option value="">Semua hasil</option><option>Menang</option><option>Kalah</option></select>' +
      '<select class="input" id="pg-kategori" style="max-width:200px" aria-label="Filter kategori pertandingan">' +
      '<option value="">Semua kategori</option>' +
      MatchKategori.opsiFilter().map(function (k) {
        return '<option value="' + Utils.esc(k) + '">' + Utils.esc(k) + '</option>';
      }).join('') +
      '<option value="__belum">Belum dikategorikan</option>' +
      '</select>' +
      '<select class="input" id="pg-kelas" style="max-width:150px" aria-label="Filter kelas">' +
      '<option value="">Semua kelas</option>' +
      '<option value="SD">SD</option><option value="SMP">SMP</option><option value="SMA">SMA</option>' +
      '</select>' +
      '</div>' +
      '<div id="pg-list"></div>' +
      '</div></div>';

    var page = root.querySelector('.page');
    var list = page.querySelector('#pg-list');

    function refresh() {
      var idAtlet = page.querySelector('#pg-atlet').value;
      var hasil = page.querySelector('#pg-hasil').value;
      var kategori = page.querySelector('#pg-kategori').value;
      var kelas = page.querySelector('#pg-kelas').value;
      var rows = Shared.matchesFor(idAtlet || null).filter(function (m) {
        if (hasil && m.hasil !== hasil) return false;
        if (kelas && (m.kelas || '') !== kelas) return false;
        if (kategori === '__belum') {
          if (m.kategori) return false;
        } else if (kategori && m.kategori !== kategori) return false;
        return true;
      });
      if (!rows.length) {
        list.innerHTML = UI.emptyState('Belum ada data pertandingan.', 'trophy');
        return;
      }
      list.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Tanggal</th><th>Atlet</th><th>Kategori</th><th>Kelas</th><th>Turnamen</th><th>Lawan</th><th>Skor</th><th>Hasil</th><th class="align-center">Aksi</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (m) {
          return '<tr>' +
            '<td>' + Utils.fmtDate(m.tanggal) + '</td>' +
            '<td><b>' + Utils.esc(Shared.labelAtletMatch(m)) + '</b>' +
            (m.nomor === 'Ganda' ? ' <span class="small muted">(Ganda)</span>' : '') + '</td>' +
            '<td>' + Shared.badgeKategori(m.kategori) + '</td>' +
            '<td>' + (m.kelas ? UI.badge(m.kelas, 'primary') : '<span class="sel-kosong">-</span>') + '</td>' +
            '<td>' + Utils.esc(m.turnamen) + '</td>' +
            '<td>' + Utils.esc(m.lawan) + '</td>' +
            '<td><div class="score-pills">' + (m.skor_set || []).map(function (s) {
              return '<span class="score-pill">' + Utils.esc(s) + '</span>';
            }).join('') + '</div></td>' +
            '<td>' + UI.statusBadge(m.hasil) + '</td>' +
            '<td class="align-center"><div class="flex gap-1" style="justify-content:center">' +
            '<button type="button" class="btn btn-sm btn-secondary" data-edit-match="' + Utils.esc(m.id) + '">Edit</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-del-match="' + Utils.esc(m.id) + '">Hapus</button>' +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    refresh();

    page.addEventListener('change', function (e) {
      if (e.target.id === 'pg-atlet' || e.target.id === 'pg-hasil' ||
        e.target.id === 'pg-kategori' || e.target.id === 'pg-kelas') refresh();
    });

    page.addEventListener('click', function (e) {
      if (e.target.closest('[data-kelola-kategori]')) {
        bukaKelolaKategori(refresh);
        return;
      }
      if (e.target.closest('[data-add-match]')) {
        openMatchForm(null, null, refresh);
        return;
      }
      var edit = e.target.closest('[data-edit-match]');
      if (edit) {
        openMatchForm(Store.find('matches', edit.getAttribute('data-edit-match')), null, refresh);
        return;
      }
      var del = e.target.closest('[data-del-match]');
      if (del) {
        UI.confirmDialog('Hapus data pertandingan ini?', 'Hapus Pertandingan').then(function (ok) {
          if (!ok) return;
          Store.remove('matches', del.getAttribute('data-del-match'));
          UI.toast('Data pertandingan dihapus.', 'success');
          refresh();
        });
      }
    });

    app.subscribe('matches', refresh);
    app.subscribe('athletes', refresh);
  }

  // Status akun login (Supabase Auth) sebuah record pengguna:
  //   siap      -> punya akun login, bisa dipakai masuk
  //   menunggu  -> pendaftaran mandiri yang belum disetujui pengelola
  //   belum     -> belum punya akun login (perlu "Buat atau Perbaiki")
  //   nonaktif  -> akun diblokir login
  function statusAkunLogin(u) {
    if (!u) return { kunci: 'belum', label: 'Belum punya akun login', warna: 'warn' };
    if (u.status === 'nonaktif' || u.status === 'berhenti') {
      return { kunci: 'nonaktif', label: 'Nonaktif', warna: 'muted' };
    }
    if (u.akun_login === 'menunggu') {
      return { kunci: 'menunggu', label: 'Menunggu persetujuan', warna: 'warn' };
    }
    if (u.userId || u.akun_login === 'aktif') {
      return { kunci: 'siap', label: 'Siap login', warna: 'ok' };
    }
    return { kunci: 'belum', label: 'Belum punya akun login', warna: 'warn' };
  }

  // Membuat / memperbaiki akun login (Supabase Auth) untuk satu pengguna.
  // Bila akun Auth-nya belum ada: dibuat dengan KATA SANDI SEMENTARA acak
  // (wajib diganti saat login pertama) - dikembalikan lewat hasil.sandi
  // untuk ditampilkan SATU KALI oleh pemanggil. Bila sudah ada: diaktifkan
  // tanpa mengganti kata sandinya (hasil.sandi kosong).
  // Kata sandi tidak pernah disimpan di server atau ditulis ke log.
  function perbaikiAkunLogin(userId, opsi) {
    opsi = opsi || {};
    var u = Store.find('users', userId);
    if (!u) return Promise.reject(new Error('Pengguna tidak ditemukan.'));
    if (u.status === 'nonaktif' || u.status === 'berhenti') {
      return Promise.reject(new Error('Akun ini dinonaktifkan. Aktifkan dulu sebelum membuat akun login.'));
    }
    if (!u.username) return Promise.reject(new Error('Nama pengguna belum diisi.'));
    var sandi = opsi.passwordBaru || AkunAuth.sandiSementara();
    var sementara = !opsi.passwordBaru;
    return AkunAuth.aktifkan(AkunAuth.denganSementara({
      username: u.username,
      passwordBaru: sandi,
      role: u.role,
      nama: u.nama,
      recordId: u.id,
      idAtlet: u.id_atlet || '',
      status: u.status || 'aktif'
    }, sementara)).then(function (r) {
      var salt = Auth.makeSalt();
      return Auth.hashPassword(sandi, salt).then(function (hash) {
        var patch = {
          userId: r.userId,
          akun_login: 'aktif',
          sandi_belum_diatur: false
        };
        if (r.dibuat && sementara) {
          // Akun BARU dengan kata sandi sementara - pemilik wajib mengganti
          // saat login pertama.
          patch.wajib_ganti_sandi = true;
          patch.password_hash = hash;
          patch.password_salt = salt;
        } else {
          patch.wajib_ganti_sandi = false;
        }
        Store.update('users', userId, patch);
        // Samakan tabel profil untuk RLS.
        AkunAuth.tautkanProfil({
          id: u.id,
          username: u.username,
          nama: u.nama,
          peran: u.role,
          idAtlet: u.id_atlet || null,
          status: u.status || 'aktif'
        }, r.userId).catch(function () {});
        return {
          dibuat: !!r.dibuat,
          sandi: (r.dibuat && sementara) ? sandi : '',
          nama: u.nama,
          username: u.username,
          role: u.role
        };
      });
    });
  }

  // Menampilkan daftar kata sandi sementara SATU KALI di layar (tidak
  // disimpan di server) dengan tombol salin dan unduh CSV.
  function tampilkanSementara(daftar) {
    var isi = daftar.map(function (d) {
      return '<tr><td>' + Utils.esc(d.nama) + '</td><td>' + Utils.esc(d.username) + '</td><td>' +
        Utils.esc(CONFIG.ROLE_LABEL[d.role] || d.role) + '</td><td><code>' + Utils.esc(d.sandi) + '</code></td></tr>';
    }).join('');
    var teks = 'Nama\tNama Pengguna\tPeran\tKata Sandi Sementara\n' + daftar.map(function (d) {
      return [d.nama, d.username, CONFIG.ROLE_LABEL[d.role] || d.role, d.sandi].join('\t');
    }).join('\n');
    var csv = 'Nama,Nama Pengguna,Peran,Kata Sandi Sementara\n' + daftar.map(function (d) {
      return [d.nama, d.username, CONFIG.ROLE_LABEL[d.role] || d.role, d.sandi].map(function (v) {
        return '"' + String(v).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\n');
    var host = document.getElementById('modal-host');
    if (!host) return;
    host.innerHTML = UI.modalShell('m-sandi-sementara', 'Kata Sandi Sementara',
      '<div class="notice" style="text-align:left">' + UI.icon('info', 20) +
      '<div>Tampilkan dan bagikan kata sandi berikut kepada pemilik akun <b>SATU KALI INI SAJA</b> - ' +
      'tidak disimpan di server dan tidak dapat dilihat lagi. Setiap pemilik <b>wajib mengganti kata sandinya ' +
      'saat login pertama</b>.</div></div>' +
      '<div class="table-wrap mt-2"><table class="table"><thead><tr>' +
      '<th>Nama</th><th>Nama Pengguna</th><th>Peran</th><th>Kata Sandi Sementara</th>' +
      '</tr></thead><tbody>' + isi + '</tbody></table></div>' +
      '<div class="flex gap-1 mt-2" style="flex-wrap:wrap">' +
      '<button type="button" class="btn btn-secondary" id="sandi-salin">Salin Daftar</button>' +
      '<button type="button" class="btn btn-secondary" id="sandi-csv">Unduh CSV</button>' +
      '<button type="button" class="btn" data-modal-close="m-sandi-sementara">Tutup</button>' +
      '</div>');
    UI.openModal('m-sandi-sementara');
    var salin = host.querySelector('#sandi-salin');
    if (salin) salin.addEventListener('click', function () {
      function selesai() { UI.toast('Daftar disalin ke papan klip.', 'success'); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(teks).then(selesai, function () { UI.toast('Gagal menyalin.', 'danger'); });
      } else {
        var ta = document.createElement('textarea');
        ta.value = teks;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); selesai(); } catch (e) { UI.toast('Gagal menyalin.', 'danger'); }
        document.body.removeChild(ta);
      }
    });
    var unduh = host.querySelector('#sandi-csv');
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

  function pengguna(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Pengguna', 'Kelola akun atlet dan asisten pelatih.',
        '<button type="button" class="btn" data-add-user>' + UI.icon('plus', 20) + ' Tambah Pengguna</button>' +
        '<button type="button" class="btn btn-secondary" data-perbaiki-semua>' + UI.icon('key', 20) + ' Perbaiki semua akun yang belum siap</button>') +
      '<div class="card">' +
      '<div class="filter-bar">' +
      '<input class="input" id="pu-cari" placeholder="Cari nama atau username...">' +
      '<select class="input" id="pu-role" style="max-width:220px"><option value="">Semua peran</option>' +
      Object.keys(CONFIG.ROLE_LABEL).map(function (r) {
        return '<option value="' + r + '">' + CONFIG.ROLE_LABEL[r] + '</option>';
      }).join('') + '</select>' +
      '</div>' +
      '<div id="pu-list"></div>' +
      '</div></div>';

    var page = root.querySelector('.page');
    var list = page.querySelector('#pu-list');

    function refresh() {
      var q = page.querySelector('#pu-cari').value.trim().toLowerCase();
      var role = page.querySelector('#pu-role').value;
      var rows = Utils.sortBy(Store.all('users').filter(function (u) {
        if (role && u.role !== role) return false;
        if (q && (u.nama || '').toLowerCase().indexOf(q) === -1 && (u.username || '').toLowerCase().indexOf(q) === -1) return false;
        return true;
      }), 'nama', 'asc');

      if (!rows.length) {
        list.innerHTML = UI.emptyState('Tidak ada pengguna yang cocok.', 'users');
        return;
      }

      list.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Pengguna</th><th>Username</th><th>Peran</th><th>ID Atlet</th><th>Status</th><th>Status Akun Login</th><th class="align-center">Aksi</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (u) {
          var st = statusAkunLogin(u);
          return '<tr>' +
            '<td><div class="flex items-center gap-1">' + UI.avatar(u, 36) + '<b>' + Utils.esc(u.nama) + '</b></div></td>' +
            '<td>' + Utils.esc(u.username) + '</td>' +
            '<td>' + UI.badge(CONFIG.ROLE_LABEL[u.role] || u.role, u.role === 'pelatih_kepala' ? 'primary' : u.role === 'asisten' ? 'info' : 'muted') + '</td>' +
            '<td>' + Utils.esc(u.id_atlet || '-') + '</td>' +
            '<td>' + UI.statusBadge(u.status) + '</td>' +
            '<td>' + UI.badge(st.label, st.warna) + '</td>' +
            '<td class="align-center"><div class="flex gap-1" style="justify-content:center">' +
            (u.id_atlet ? '<button type="button" class="btn btn-sm btn-ghost" data-detail-user="' + Utils.esc(u.id_atlet) + '">Dokumen</button>' : '') +
            (u.role === 'asisten' ? '<button type="button" class="btn btn-sm btn-ghost" data-detail-asisten="' + Utils.esc(u.id) + '">Detail</button>' : '') +
            '<button type="button" class="btn btn-sm btn-secondary" data-edit-user="' + Utils.esc(u.id) + '">Edit</button>' +
            (st.kunci === 'siap'
              ? ''
              : '<button type="button" class="btn btn-sm btn-primary" data-buat-akun="' + Utils.esc(u.id) + '">Buat / Perbaiki Akun</button>') +
            '<button type="button" class="btn btn-sm btn-ghost" data-reset-user="' + Utils.esc(u.id) + '">Reset Sandi</button>' +
            '<button type="button" class="btn btn-sm ' + (u.status === 'nonaktif' ? 'btn-secondary' : 'btn-danger') + '" data-toggle-user="' + Utils.esc(u.id) + '">' +
            (u.status === 'nonaktif' ? 'Aktifkan' : 'Nonaktifkan') + '</button>' +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    refresh();

    page.addEventListener('input', Utils.debounce(function (e) {
      if (e.target.id === 'pu-cari') refresh();
    }, 180));
    page.addEventListener('change', function (e) {
      if (e.target.id === 'pu-cari' || e.target.id === 'pu-role') refresh();
    });

    page.addEventListener('click', function (e) {
      if (e.target.closest('[data-add-user]')) {
        openUserForm(null);
        return;
      }
      if (e.target.closest('[data-perbaiki-semua]')) {
        var target = Store.all('users').filter(function (u) {
          var st = statusAkunLogin(u);
          return (st.kunci === 'belum') && u.username && u.id !== user.id;
        });
        if (!target.length) {
          UI.toast('Semua akun sudah siap login.', 'info');
          return;
        }
        UI.confirmDialog('Buat / perbaiki akun login untuk ' + target.length +
          ' pengguna yang belum siap? Kata sandi sementara akan ditampilkan setelah selesai.', 'Perbaiki Akun').then(function (ok) {
          if (!ok) return;
          var btnAll = page.querySelector('[data-perbaiki-semua]');
          if (btnAll) { btnAll.disabled = true; btnAll.textContent = 'Memproses...'; }
          var hasil = [];
          var janji = Promise.resolve();
          target.forEach(function (u) {
            janji = janji.then(function () {
              return perbaikiAkunLogin(u.id).then(function (r) {
                if (r && r.dibuat && r.sandi) hasil.push(r);
              }, function (err) {
                console.warn('Gagal memperbaiki akun', u.username, '-', err && err.message);
              });
            });
          });
          janji.then(function () {
            if (btnAll) { btnAll.disabled = false; btnAll.innerHTML = UI.icon('key', 20) + ' Perbaiki semua akun yang belum siap'; }
            refresh();
            if (hasil.length) {
              tampilkanSementara(hasil);
            } else {
              UI.toast('Tidak ada akun baru yang dibuat (semuanya sudah punya akun login).', 'success');
            }
          });
        });
        return;
      }
      var buatAkun = e.target.closest('[data-buat-akun]');
      if (buatAkun) {
        var uBuat = Store.find('users', buatAkun.getAttribute('data-buat-akun'));
        if (!uBuat) return;
        UI.confirmDialog('Buat / perbaiki akun login untuk ' + uBuat.nama +
          '? Bila akunnya belum ada, kata sandi sementara dibuat otomatis.', 'Buat Akun Login').then(function (ok) {
          if (!ok) return;
          perbaikiAkunLogin(uBuat.id).then(function (r) {
            refresh();
            if (r.dibuat && r.sandi) {
              tampilkanSementara([r]);
            } else {
              UI.toast('Akun login ' + uBuat.nama + ' sudah aktif (kata sandi tidak diubah).', 'success');
            }
          }).catch(function (err) {
            UI.toast((err && err.message) || 'Gagal membuat akun login.', 'danger');
          });
        });
        return;
      }
      var detail = e.target.closest('[data-detail-user]');
      if (detail) {
        openAthleteDetail(detail.getAttribute('data-detail-user'));
        return;
      }
      var detailAsisten = e.target.closest('[data-detail-asisten]');
      if (detailAsisten) {
        openAsistenDetail(detailAsisten.getAttribute('data-detail-asisten'));
        return;
      }
      var edit = e.target.closest('[data-edit-user]');
      if (edit) {
        openUserForm(Store.find('users', edit.getAttribute('data-edit-user')));
        return;
      }
      var reset = e.target.closest('[data-reset-user]');
      if (reset) {
        openResetForm(Store.find('users', reset.getAttribute('data-reset-user')));
        return;
      }
      var toggle = e.target.closest('[data-toggle-user]');
      if (toggle) {
        var u = Store.find('users', toggle.getAttribute('data-toggle-user'));
        if (!u) return;
        if (u.id === user.id) {
          UI.toast('Anda tidak dapat menonaktifkan akun sendiri.', 'danger');
          return;
        }
        var next = u.status === 'nonaktif' ? 'aktif' : 'nonaktif';
        UI.confirmDialog('Ubah status akun ' + u.nama + ' menjadi ' + next + '?', 'Ubah Status').then(function (ok) {
          if (!ok) return;
          Store.update('users', u.id, { status: next });
          // Bila akun adalah atlet, samakan status keanggotaannya agar
          // riwayat status ikut tercatat dan tidak ada dua sumber kebenaran.
          if (u.role === 'atlet') {
            var atletUser = Store.findOne('athletes', function (r) {
              return r.user_id === u.id || r.id_atlet === u.id_atlet;
            });
            if (atletUser) {
              var sAtlet = atletUser.status || 'aktif';
              if (next === 'nonaktif' && sAtlet !== 'nonaktif' && sAtlet !== 'berhenti') {
                Shared.catatPerubahanStatus(atletUser, 'nonaktif', user.nama);
              } else if (next === 'aktif' && (sAtlet === 'nonaktif' || sAtlet === 'berhenti')) {
                Shared.catatPerubahanStatus(atletUser, 'aktif', user.nama);
              }
            }
          }
          UI.toast('Status akun diperbarui.', 'success');
          refresh();
        });
      }
    });

  // Tampilkan daftar berkas (dengan pratinjau Lihat/Unduh) untuk ref berupa
  // dataURL lama maupun referensi fid di IndexedDB.
  function renderBerkasChips(container, daftar, labelKosong) {
    if (!container) return;
    if (!daftar || !daftar.length) {
      container.innerHTML = '<div class="small muted">' + Utils.esc(labelKosong || 'Belum ada berkas.') + '</div>';
      return;
    }
    container.innerHTML = daftar.map(function (ref, i) {
      return '<div class="file-chip" data-berkas-i="' + i + '">' +
        '<div class="grow"><b>' + Utils.esc(ref && ref.nama ? ref.nama : 'berkas') + '</b>' +
        '<div class="small muted">Memuat berkas...</div></div></div>';
    }).join('');
    daftar.forEach(function (ref, i) {
      Docs.isiBerkas(ref).then(function (src) {
        var el = container.querySelector('[data-berkas-i="' + i + '"]');
        if (!el) return;
        el.innerHTML = '<div class="grow"><b>' + Utils.esc(ref && ref.nama ? ref.nama : 'berkas') + '</b>' +
          '<div class="small muted">' + Utils.esc(ref && ref.tipe ? ref.tipe : '') +
          (ref && ref.ukuran ? ' / ' + Math.max(1, Math.round(ref.ukuran / 1024)) + ' KB' : '') + '</div></div>' +
          (src
            ? '<a class="btn btn-sm btn-secondary" href="' + Utils.esc(src) + '" target="_blank" rel="noopener">Lihat</a>' +
              '<a class="btn btn-sm" href="' + Utils.esc(src) + '" download="' + Utils.esc(ref && ref.nama ? ref.nama : 'berkas') + '">Unduh</a>'
            : '<span class="small muted">Berkas tidak tersedia</span>');
      }).catch(function () {
        var el = container.querySelector('[data-berkas-i="' + i + '"]');
        if (el) el.innerHTML = '<div class="grow"><b>' + Utils.esc(ref && ref.nama ? ref.nama : 'berkas') + '</b>' +
          '<div class="small muted">Berkas tidak tersedia</div></div>';
      });
    });
  }

  // Detail asisten pelatih dari menu Pengguna: biodata + berkas yang bisa
  // dilihat/diunduh oleh Superadmin.
  function openAsistenDetail(idUser) {
    var u = Store.find('users', idUser);
    if (!u) return;

    function usiaTeks() {
      return u.tgl_lahir ? String(Utils.age(u.tgl_lahir)) + ' tahun' : '';
    }

    var body =
      '<div class="biodata-kepala">' + UI.avatar(u, 68) +
      '<div><h3 class="mt-0 mb-0">' + Utils.esc(u.nama) + '</h3>' +
      '<div class="flex items-center gap-1 mt-1">' +
      UI.badge(CONFIG.ROLE_LABEL[u.role] || u.role, 'info') + UI.statusBadge(u.status) + '</div></div></div>' +
      '<h4 class="mt-3 mb-1">Biodata</h4>' +
      '<div class="biodata-excel">' +
      UI.biodataRow('Nama Lengkap', Utils.esc(u.nama), false) +
      UI.biodataRow('Username', Utils.esc(u.username), false) +
      UI.biodataRow('Tanggal Lahir', Utils.fmtDate(u.tgl_lahir, true), !u.tgl_lahir) +
      UI.biodataRow('Usia', Utils.esc(usiaTeks()), !usiaTeks()) +
      UI.biodataRow('No. HP', Utils.esc(u.no_hp || ''), !u.no_hp) +
      UI.biodataRow('Alamat', Utils.esc(u.alamat || ''), !u.alamat) +
      UI.biodataRow('Status', UI.statusBadge(u.status), false) +
      '</div>' +
      '<h4 class="mt-3">Berkas Asisten</h4>' +
      (u.dok_kualifikasi_jenis
        ? '<div class="small muted mb-1">Dokumen kualifikasi: <b>' +
          Utils.esc(Docs.labelKualifikasi(u.dok_kualifikasi_jenis) || u.dok_kualifikasi_jenis) + '</b></div>'
        : '') +
      '<div class="label">Lisensi Pelatih</div><div id="berkas-lisensi"></div>' +
      '<div class="label mt-2">Sertifikat Pelatihan</div><div id="berkas-sertifikat"></div>' +
      '<div class="label mt-2">Ijazah Terakhir</div><div id="berkas-ijazah"></div>';

    document.getElementById('modal-host').innerHTML =
      UI.modalShell('m-detail-asisten', 'Detail Asisten Pelatih',
        UI.backButton({ closeModal: 'm-detail-asisten' }) + body,
        '<button type="button" class="btn" data-back-close="m-detail-asisten">Tutup</button>');
    UI.openModal('m-detail-asisten');

    renderBerkasChips(document.getElementById('berkas-lisensi'),
      u.lisensi ? [u.lisensi] : [], 'Lisensi belum diunggah.');
    renderBerkasChips(document.getElementById('berkas-sertifikat'),
      u.sertifikat || [], 'Belum ada sertifikat pelatihan.');
    renderBerkasChips(document.getElementById('berkas-ijazah'),
      u.ijazah ? [u.ijazah] : [], 'Ijazah belum diunggah.');
  }

    function openUserForm(u) {
      var isEdit = !!u;
      document.getElementById('modal-host').innerHTML = UI.modalShell('m-user', isEdit ? 'Edit Pengguna' : 'Tambah Pengguna',
        UI.backButton({ closeModal: 'm-user' }) +
        '<form id="form-user">' +
        UI.field({ name: 'nama', label: 'Nama Lengkap', required: true, value: u ? u.nama : '' }) +
        UI.field({ name: 'username', label: 'Username', required: true, value: u ? u.username : '' }) +
        UI.field({ name: 'role', label: 'Peran', type: 'select', required: true, value: u ? u.role : 'asisten', options: Object.keys(CONFIG.ROLE_LABEL).map(function (r) { return { value: r, label: CONFIG.ROLE_LABEL[r] }; }) }) +
        UI.field({ name: 'no_hp', label: 'No. HP', value: u ? u.no_hp : '' }) +
        '<div id="user-asisten-bagian"' + ((!u || u.role === 'asisten') ? '' : ' hidden') + '>' +
        UI.field({ name: 'alamat', label: 'Alamat', type: 'textarea', rows: 2, required: true, value: (u && u.alamat) || '', placeholder: 'Nama jalan, nomor rumah, kelurahan, kecamatan, kota' }) +
        '<div id="user-kualifikasi-host">' + Docs.kualifikasiHtml({ key: 'user-kualifikasi', required: true, help: 'Pilih salah satu jenis dokumen kualifikasi, lalu unggah tepat satu berkas (PDF/JPG/PNG).' }) + '</div>' +
        '<div id="user-berkas-lama"></div>' +
        '</div>' +
        (isEdit ? '' : UI.field({ name: 'password', label: 'Kata Sandi', type: 'password', required: true, help: 'Minimal 6 karakter.' })) +
        '</form>',
        '<button type="button" class="btn btn-ghost" data-back-close="m-user">Batal</button>' +
        '<button type="submit" class="btn" form="form-user">Simpan</button>');
      UI.openModal('m-user');

      var userForm = document.getElementById('form-user');

      // Dokumen kualifikasi asisten: pilih salah satu jenis lalu unggah
      // tepat satu berkas. Berkas lama tetap tersimpan dan ditampilkan.
      var hostKual = document.getElementById('user-kualifikasi-host');
      var boxKualUser = null;
      if (hostKual) {
        boxKualUser = Docs.bindKualifikasi(hostKual, {
          key: 'user-kualifikasi',
          required: true
        });
      }
      var hostLama = document.getElementById('user-berkas-lama');
      if (hostLama && u && ((u.sertifikat && u.sertifikat.length) || u.ijazah || u.lisensi)) {
        hostLama.innerHTML = '<h4 class="mt-3 mb-1">Berkas yang Sudah Ada</h4>' +
          (u.sertifikat && u.sertifikat.length ? '<div class="label">Sertifikat Pelatihan</div><div id="user-berkas-sertifikat"></div>' : '') +
          (u.ijazah ? '<div class="label mt-2">Ijazah Terakhir</div><div id="user-berkas-ijazah"></div>' : '') +
          (u.lisensi ? '<div class="label mt-2">Lisensi Pelatih</div><div id="user-berkas-lisensi"></div>' : '') +
          '<div class="help">Berkas lama tidak dihapus. Unggahan baru disimpan sesuai jenis dokumen yang dipilih.</div>';
        renderBerkasChips(document.getElementById('user-berkas-sertifikat'), u.sertifikat || [], '');
        renderBerkasChips(document.getElementById('user-berkas-ijazah'), u.ijazah ? [u.ijazah] : [], '');
        renderBerkasChips(document.getElementById('user-berkas-lisensi'), u.lisensi ? [u.lisensi] : [], '');
      }
      var selRoleUser = userForm.querySelector('[name="role"]');
      var bagianAsisten = document.getElementById('user-asisten-bagian');
      if (selRoleUser && bagianAsisten) {
        selRoleUser.addEventListener('change', function () {
          bagianAsisten.hidden = selRoleUser.value !== 'asisten';
        });
      }

      UI.bindSubmit(userForm, function () {
        var d = Utils.formData(userForm);
        var errors = {};
        if (!d.nama) errors.nama = 'Nama wajib diisi.';
        if (!d.username) errors.username = 'Username wajib diisi.';
        if (!d.role) errors.role = 'Peran wajib dipilih.';
        if (d.role === 'asisten' && !d.alamat) errors.alamat = 'Alamat wajib diisi.';
        if (!isEdit && (!d.password || d.password.length < 6)) errors.password = 'Kata sandi minimal 6 karakter.';
        if (isEdit && d.password && d.password.length < 6) errors.password = 'Kata sandi minimal 6 karakter.';
        if (Object.keys(errors).length) {
          Utils.showErrors(userForm, errors);
          Utils.toast('Periksa kembali isian yang ditandai.', 'danger');
          return;
        }
        var kualBaru = boxKualUser ? boxKualUser.get() : { jenis: '', ref: null };
        if (d.role === 'asisten') {
          var punyaLama = isEdit && u && ((u.sertifikat && u.sertifikat.length) || u.ijazah || u.lisensi);
          if (boxKualUser && boxKualUser.busy() > 0) {
            Utils.toast('Tunggu proses unggahan selesai terlebih dahulu.', 'danger');
            return;
          }
          if (!punyaLama) {
            if (!boxKualUser || !boxKualUser.validate(true)) {
              Utils.toast('Pilih jenis dokumen kualifikasi dan unggah berkasnya.', 'danger');
              return;
            }
          } else if (kualBaru.jenis && !kualBaru.ref) {
            Utils.toast('Unggah berkas untuk jenis dokumen kualifikasi yang dipilih.', 'danger');
            return;
          }
        }

        function terapkan() {
          if (isEdit) {
            // Kecocokan & penyimpanan nama pengguna selalu memakai bentuk
            // bersih (AkunAuth.normalisasiUsername) supaya tidak ada dua akun
            // yang menunjuk ke email login yang sama.
            var kunciBaru = AkunAuth.normalisasiUsername(d.username);
            if (!kunciBaru) {
              Utils.showErrors(userForm, { username: 'Username wajib diisi.' });
              return;
            }
            var dup = Store.findOne('users', function (x) {
              return x.id !== u.id && (
                AkunAuth.normalisasiUsername(x.username) === kunciBaru ||
                AkunAuth.emailDari(x.username) === AkunAuth.emailDari(kunciBaru)
              );
            });
            if (dup) {
              Utils.showErrors(userForm, { username: 'Username sudah dipakai.' });
              return;
            }
            var patch = {
              nama: d.nama,
              username: kunciBaru,
              role: d.role,
              no_hp: d.no_hp
            };
            if (d.role === 'asisten') {
              patch.alamat = d.alamat || '';
              if (kualBaru.jenis && kualBaru.ref) {
                patch.sertifikat = (u.sertifikat || []).slice();
                patch.ijazah = u.ijazah || null;
                patch.lisensi = u.lisensi || null;
                if (kualBaru.jenis === 'sertifikat') {
                  patch.sertifikat = patch.sertifikat.concat([kualBaru.ref]);
                } else {
                  patch[kualBaru.jenis] = kualBaru.ref;
                }
                patch.dok_kualifikasi_jenis = kualBaru.jenis;
              }
            }
            Store.update('users', u.id, patch);
            // Samakan isi tabel profil (dipakai RLS peran_saya()). Best effort:
            // bila penautan gagal, data lokal tetap tersimpan dan bisa dicoba
            // lagi lewat "Reset Kata Sandi".
            var sesudah = Store.find('users', u.id) || {};
            if (sesudah.userId) {
              AkunAuth.tautkanProfil({
                id: u.id,
                username: kunciBaru,
                nama: d.nama,
                peran: d.role,
                idAtlet: sesudah.id_atlet || null,
                status: sesudah.status || 'aktif'
              }, sesudah.userId).catch(function () {});
            }
            UI.closeModal('m-user');
            Utils.toast('Data pengguna berhasil diperbarui.', 'success');
            refresh();
            return;
          }
          return Auth.createUser({
            nama: d.nama,
            username: d.username,
            password: d.password,
            role: d.role,
            no_hp: d.no_hp
          }).then(function (userBaru) {
            if (d.role === 'asisten') {
              var fieldKual = {
                alamat: d.alamat || '',
                sertifikat: [],
                ijazah: null,
                lisensi: null,
                dok_kualifikasi_jenis: kualBaru.jenis || ''
              };
              if (kualBaru.jenis && kualBaru.ref) {
                if (kualBaru.jenis === 'sertifikat') fieldKual.sertifikat = [kualBaru.ref];
                else fieldKual[kualBaru.jenis] = kualBaru.ref;
              }
              Store.update('users', userBaru.id, fieldKual);
            }
            UI.closeModal('m-user');
            Utils.toast('Pengguna berhasil ditambahkan.', 'success');
            refresh();
          }).catch(function (err) {
            // Kegagalan membuat akun login menggagalkan SELURUH proses - tidak
            // ada catatan pengguna yang tertinggal setengah jadi.
            Utils.toast(err.message, 'danger');
            Utils.showErrors(userForm, { username: err.message });
          });
        }

        // Unggahan baru ke slot berkas tunggal (ijazah/lisensi) yang sudah
        // terisi perlu konfirmasi karena berkas lama akan diganti.
        if (isEdit && d.role === 'asisten' && kualBaru.jenis && kualBaru.ref &&
          (kualBaru.jenis === 'ijazah' || kualBaru.jenis === 'lisensi') && u[kualBaru.jenis]) {
          return UI.confirmDialog('Berkas ' + Docs.labelKualifikasi(kualBaru.jenis) +
            ' yang lama akan diganti dengan berkas baru. Lanjutkan?', 'Ganti Berkas').then(function (ok) {
              if (!ok) return;
              return terapkan();
            });
        }
        return terapkan();
      });
    }

    function openResetForm(u) {
      if (!u) return;
      document.getElementById('modal-host').innerHTML = UI.modalShell('m-reset', 'Reset Kata Sandi',
        UI.backButton({ closeModal: 'm-reset' }) +
        '<p class="muted">Atur kata sandi baru untuk <b>' + Utils.esc(u.nama) + '</b> (' + Utils.esc(u.username) + ').</p>' +
        '<form id="form-reset">' +
        UI.field({ name: 'password', label: 'Kata Sandi Baru', type: 'password', required: true, help: 'Minimal 6 karakter.' }) +
        '</form>',
        '<button type="button" class="btn btn-ghost" data-back-close="m-reset">Batal</button>' +
        '<button type="submit" class="btn" form="form-reset">Simpan Kata Sandi</button>');
      UI.openModal('m-reset');

      var resetForm = document.getElementById('form-reset');
      UI.bindSubmit(resetForm, function () {
        var d = Utils.formData(resetForm);
        if (!d.password || d.password.length < 6) {
          Utils.showErrors(resetForm, { password: 'Kata sandi minimal 6 karakter.' });
          return;
        }
        return Auth.resetPassword(u.id, d.password).then(function () {
          UI.closeModal('m-reset');
          Utils.toast('Kata sandi berhasil direset dan akun login diperbarui.', 'success');
          refresh();
        }).catch(function (err) {
          Utils.toast(err.message, 'danger');
        });
      });
    }

    app.subscribe('users', refresh);
  }

  // ---- Aktivitas terbaru: daftar perubahan jadwal atlet (notifikasi) ----
  // Dipakai kartu Beranda, halaman "Aktivitas & Notifikasi", dan modal lonceng.
  function htmlAktivitas(rows, tanpaBatas) {
    if (typeof Jadwal === 'undefined' || !Jadwal) return '';
    if (!rows.length) return UI.emptyState('Belum ada aktivitas.', 'info');
    return '<div class="list-rows">' + rows.map(function (r) {
      return '<div class="list-row' + (r.dibaca ? '' : ' aktivitas-belum') + '">' +
        UI.avatar({ nama: r.nama_atlet || '?' }, 38) +
        '<div class="grow"><b>' + Utils.esc(Jadwal.labelRiwayatJadwal(r)) + '</b>' +
        '<span>Sebelum: ' + Utils.esc(Jadwal.labelDaftarSesi(r.dari)) + '</span>' +
        '<div class="small muted">Sesudah: ' + Utils.esc(Jadwal.labelDaftarSesi(r.ke)) + '</div>' +
        '<div class="small muted">' + Utils.esc(r.pada ? Utils.fmtDateTime(r.pada) : '-') +
        ' · oleh ' + Utils.esc(r.oleh || '-') + '</div></div>' +
        UI.badge(r.peran || '-', r.peran === 'Atlet' ? 'primary' : 'warn') +
        (r.dibaca ? '' : '<button type="button" class="btn btn-sm btn-ghost" data-baca="' +
          Utils.esc((r.id_atlet || '') + ':' + (r.id || '')) + '">Tandai dibaca</button>') +
        '</div>';
    }).join('') + '</div>' +
      (tanpaBatas ? '' : '');
  }

  function home(root, user, app) {
    var aksiBeranda =
      (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.bukaKelola
        ? '<button type="button" class="btn btn-sm btn-ghost" data-kelola-jadwal>' + UI.icon('calendar', 18) + ' Kelola Jadwal &amp; Kuota</button>'
        : '') +
      (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.riwayatSemua
        ? '<button type="button" class="btn btn-sm btn-secondary" data-buka-aktivitas id="home-bell">' +
          UI.icon('bell', 18) + ' Aktivitas<span id="home-bell-badge"></span></button>'
        : '');
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Beranda Pelatih Kepala', 'Ringkasan kondisi atlet hari ini.', aksiBeranda) +
      '<div class="stat-grid" id="home-stats"></div>' +
      '<div class="card mt-2" id="home-kuota">' +
      '<div class="card-title">' + UI.icon('target', 20) + 'Kuota Atlet per Sesi Latihan</div>' +
      '<div class="stat-grid" id="kuota-ringkas"></div>' +
      '<div id="kuota-tabs"></div>' +
      '<div id="kuota-isi"></div>' +
      '</div>' +
      '<div class="grid-2 mt-2">' +
      '<div class="card"><div class="card-title">' + UI.icon('calendar', 20) + 'Kehadiran 7 Hari Terakhir</div>' +
      '<div class="chart-box"><canvas id="chart-home-kehadiran"></canvas></div></div>' +
      '<div class="card"><div class="card-title">' + UI.icon('alert', 20) + 'Atlet Perlu Perhatian</div>' +
      '<div id="home-attention"></div></div>' +
      '</div>' +
      '<div class="grid-2 mt-2">' +
      '<div class="card"><div class="card-title">' + UI.icon('trophy', 20) + 'Pertandingan Terbaru</div><div id="home-matches"></div></div>' +
      '<div class="card"><div class="card-title">' + UI.icon('clipboard', 20) + 'Catatan Latihan Terbaru</div><div id="home-notes"></div></div>' +
      '</div>' +
      '<div class="card mt-2" id="home-aktivitas">' +
      '<div class="card-title">' + UI.icon('bell', 20) + 'Aktivitas Terbaru</div>' +
      '<div id="aktivitas-isi"></div>' +
      '</div></div>';

    var page = root.querySelector('.page');
    var lokasiKuotaAktif = '';

    function tabelKuota(g) {
      if (!g || !g.sesi.length) return UI.emptyState('Belum ada sesi pada lokasi ini.', 'calendar');
      function barisSesi(s) {
        var isi = Jadwal.terisi(s);
        var kuota = Number(s.kuota || 0);
        var sisaK = Math.max(0, kuota - isi);
        var pct = kuota ? Math.min(100, Math.round(isi / kuota * 100)) : 0;
        var tone = pct >= 100 ? 'kat-merah' : (pct >= 75 ? 'kat-kuning' : 'kat-hijau');
        var badge = isi >= kuota ? ' <span class="ku-kat-badge kat-merah">Penuh</span>' : '';
        return {
          s: s, isi: isi, kuota: kuota, sisaK: sisaK, pct: pct, tone: tone, badge: badge
        };
      }
      var data = g.sesi.map(barisSesi);
      var tabel = '<div class="table-wrap kuota-desktop"><table class="table ku-tabel"><thead><tr>' +
        '<th>Hari</th><th>Jam Latihan</th><th class="align-center">Lapangan</th><th class="align-center">Pelatih</th>' +
        '<th class="align-center">Kuota</th><th class="align-center">Terisi</th><th class="align-center">Sisa</th><th>Progres</th>' +
        '</tr></thead><tbody>' +
        data.map(function (d) {
          return '<tr class="kuota-baris" data-sesi-baris="' + Utils.esc(d.s.id) + '" style="cursor:pointer"' +
            ' title="Klik untuk melihat atlet pada sesi ini">' +
            '<td><b>' + Utils.esc(d.s.hari || '-') + '</b></td>' +
            '<td>' + Utils.esc(d.s.jam || '-') + '</td>' +
            '<td class="align-center">' + Utils.esc(d.s.lapangan || 0) + '</td>' +
            '<td class="align-center">' + Utils.esc(d.s.pelatih || 0) + '</td>' +
            '<td class="align-center">' + d.kuota + '</td>' +
            '<td class="align-center fw-bold">' + d.isi + '</td>' +
            '<td class="align-center">' + d.sisaK + '</td>' +
            '<td><div class="flex items-center gap-1" style="flex-wrap:wrap">' +
            '<div class="ku-track" style="width:110px"><div class="ku-isi ' + d.tone + '" style="width:' + d.pct + '%"></div></div>' +
            '<span class="small muted">' + d.pct + '%</span>' + d.badge + '</div></td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>';
      var kartu = '<div class="kuota-mobile">' + data.map(function (d) {
        return '<div class="kuota-kartu" data-sesi-baris="' + Utils.esc(d.s.id) + '" style="cursor:pointer"' +
          ' title="Klik untuk melihat atlet pada sesi ini">' +
          '<div class="flex items-center justify-between gap-1">' +
          '<b>' + Utils.esc(d.s.hari || '-') + ' · ' + Utils.esc(d.s.jam || '-') + '</b>' + d.badge + '</div>' +
          '<div class="small muted">' + Utils.esc(d.s.lapangan || 0) + ' lapangan · ' + Utils.esc(d.s.pelatih || 0) + ' pelatih</div>' +
          '<div class="flex items-center gap-1 mt-1"><b>' + d.isi + ' / ' + d.kuota + '</b>' +
          '<span class="small muted">Terisi · Sisa ' + d.sisaK + '</span></div>' +
          '<div class="ku-track mt-1"><div class="ku-isi ' + d.tone + '" style="width:' + d.pct + '%"></div></div>' +
          '</div>';
      }).join('') + '</div>';
      return tabel + kartu;
    }

    function renderKuota() {
      if (typeof Jadwal === 'undefined' || !Jadwal) return;
      var ringkas = page.querySelector('#kuota-ringkas');
      var tabsHost = page.querySelector('#kuota-tabs');
      var isiHost = page.querySelector('#kuota-isi');
      if (!ringkas || !tabsHost || !isiHost) return;
      var r = Jadwal.ringkasan();
      ringkas.innerHTML =
        UI.statCard('Total Kuota', r.kuota, 'seluruh sesi aktif', 'target', 'primary') +
        UI.statCard('Atlet Terjadwal', r.terisi, 'kursi terisi', 'users', 'ok') +
        UI.statCard('Sisa Kuota', r.sisa, 'kursi tersedia', 'check', 'blue') +
        UI.statCard('Atlet Belum Dijadwalkan', r.belum, 'atlet aktif tanpa sesi', 'alert', r.belum ? 'warn' : 'primary');
      var grup = Jadwal.grupLokasi();
      if (!grup.length) {
        tabsHost.innerHTML = '';
        isiHost.innerHTML = UI.emptyState('Belum ada sesi jadwal latihan. Tambahkan lewat tombol Kelola Jadwal & Kuota.', 'calendar');
        return;
      }
      var ada = false;
      grup.forEach(function (g) {
        if (g.nama === lokasiKuotaAktif) ada = true;
      });
      if (!ada) lokasiKuotaAktif = grup[0].nama;
      tabsHost.innerHTML = '<div class="tabs" role="tablist">' + grup.map(function (g) {
        return '<button type="button" class="tab' + (g.nama === lokasiKuotaAktif ? ' active' : '') +
          '" data-kuota-tab="' + Utils.esc(g.nama) + '" role="tab">' + Utils.esc(g.nama) + '</button>';
      }).join('') + '</div>';
      var aktif = null;
      grup.forEach(function (g) {
        if (g.nama === lokasiKuotaAktif) aktif = g;
      });
      isiHost.innerHTML = tabelKuota(aktif);
    }

    // ---- Aktivitas terbaru: perubahan jadwal atlet (notifikasi) ----
    function renderAktivitas() {
      if (typeof Jadwal === 'undefined' || !Jadwal || !Jadwal.riwayatSemua) return;
      var host = page.querySelector('#aktivitas-isi');
      if (!host) return;
      var rows = Jadwal.riwayatSemua(8);
      var belum = Jadwal.belumDibacaJadwal();
      if (!rows.length) {
        host.innerHTML = UI.emptyState('Belum ada aktivitas.', 'info');
      } else {
        host.innerHTML =
          '<div class="flex items-center justify-between flex-wrap gap-1 mb-2">' +
          '<span class="small muted">' + (belum ? belum + ' perubahan belum dibaca' : 'Semua aktivitas sudah dibaca') + '</span>' +
          (belum ? '<button type="button" class="btn btn-sm btn-ghost" data-tandai-semua>Tandai semua sudah dibaca</button>' : '') +
          '</div>' + htmlAktivitas(rows) +
          '<p class="small muted mt-2">Menampilkan ' + rows.length + ' aktivitas terbaru.</p>';
      }
      var badgeHost = page.querySelector('#home-bell-badge');
      if (badgeHost) badgeHost.innerHTML = belum ? ' <span class="nav-badge">' + (belum > 9 ? '9+' : belum) + '</span>' : '';
    }

    function bukaAktivitas() {
      if (typeof Jadwal === 'undefined' || !Jadwal || !Jadwal.riwayatSemua) return;
      var host = document.getElementById('modal-host');
      if (!host) return;
      var ada = document.getElementById('m-aktivitas');
      if (ada && ada.parentNode) ada.parentNode.removeChild(ada);
      function isi() {
        var rows = Jadwal.riwayatSemua();
        var belum = Jadwal.belumDibacaJadwal();
        return '<div class="flex items-center justify-between flex-wrap gap-1 mb-2">' +
          '<span class="small muted">' + (belum ? belum + ' perubahan belum dibaca' : 'Semua aktivitas sudah dibaca') + '</span>' +
          (belum ? '<button type="button" class="btn btn-sm btn-ghost" data-tandai-semua>Tandai semua sudah dibaca</button>' : '') +
          '</div>' + htmlAktivitas(rows, true);
      }
      host.insertAdjacentHTML('beforeend',
        UI.modalShell('m-aktivitas', 'Aktivitas Terbaru',
          UI.backButton({ closeModal: 'm-aktivitas' }) +
          '<div id="m-aktivitas-isi">' + isi() + '</div>',
          '<button type="button" class="btn" data-back-close="m-aktivitas">Tutup</button>'));
      UI.openModal('m-aktivitas');
      var el = document.getElementById('m-aktivitas');
      if (!el) return;
      el.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest) return;
        var baca = e.target.closest('[data-baca]');
        if (baca) {
          var bagian = baca.getAttribute('data-baca').split(':');
          if (typeof Jadwal.tandaiDibacaJadwal === 'function') {
            Jadwal.tandaiDibacaJadwal(bagian[0], bagian.slice(1).join(':'));
          }
          var kotak = document.getElementById('m-aktivitas-isi');
          if (kotak) kotak.innerHTML = isi();
          renderAktivitas();
          return;
        }
        if (e.target.closest('[data-tandai-semua]')) {
          if (typeof Jadwal.tandaiSemuaDibacaJadwal === 'function') Jadwal.tandaiSemuaDibacaJadwal();
          Utils.toast('Semua aktivitas ditandai sudah dibaca.', 'success');
          var kotak2 = document.getElementById('m-aktivitas-isi');
          if (kotak2) kotak2.innerHTML = isi();
          renderAktivitas();
        }
      });
    }

    function refresh() {
      renderKuota();
      renderAktivitas();
      var athletes = Shared.activeAthletes();
      var today = Shared.attendanceSummary(Utils.todayISO());
      var last = Shared.lastMatch();
      var need = Shared.attentionList();

      page.querySelector('#home-stats').innerHTML =
        UI.statCard('Total Atlet', athletes.length, 'atlet aktif', 'users', 'primary') +
        UI.statCard('Kehadiran Hari Ini', (today.total ? today.persen + '%' : '-'),
          today.Hadir + ' hadir dari ' + today.total + ' diabsen', 'calendar', 'ok') +
        UI.statCard('Perlu Perhatian', need.length, need.length ? 'periksa daftar di samping' : 'semua kondisi baik', 'alert', need.length ? 'warn' : 'primary') +
        UI.statCard('Pertandingan Terakhir', last ? Utils.fmtDate(last.tanggal) : '-', last ? last.hasil + ' vs ' + last.lawan : 'belum ada data', 'trophy', 'blue');

      var att = page.querySelector('#home-attention');
      if (!need.length) {
        att.innerHTML = UI.emptyState('Tidak ada atlet yang perlu perhatian khusus. Kondisi tim terpantau baik.', 'check');
      } else {
        att.innerHTML = '<div class="list-rows">' + need.map(function (n) {
          return '<div class="list-row">' + UI.avatar(n.athlete, 40) +
            '<div class="grow"><b>' + Utils.esc(n.athlete.nama) + '</b>' +
            '<span>' + Utils.esc(n.reasons.join(' · ')) + '</span></div>' +
            UI.badge(n.rate === null ? '-' : n.rate + '%', n.rate !== null && n.rate < 75 ? 'danger' : 'muted') +
            '</div>';
        }).join('') + '</div>';
      }

      var matches = Shared.matchesFor().slice(0, 5);
      var matchHost = page.querySelector('#home-matches');
      matchHost.innerHTML = matches.length ? '<div class="list-rows">' + matches.map(function (m) {
        var a = UI.athleteById(m.id_atlet);
        return '<div class="list-row"><div class="grow"><b>' + Utils.esc(a ? a.nama : '-') + '</b>' +
          '<span>' + Utils.esc(m.turnamen) + ' vs ' + Utils.esc(m.lawan) + ' · ' + Utils.fmtDate(m.tanggal) + '</span></div>' +
          UI.statusBadge(m.hasil) + '</div>';
      }).join('') + '</div>' : UI.emptyState('Belum ada pertandingan.', 'trophy');

      var notes = Utils.sortBy(Store.where('logbook_entries', function (e) {
        return !!e.catatan;
      }), 'tanggal', 'desc').slice(0, 5);
      var noteHost = page.querySelector('#home-notes');
      noteHost.innerHTML = notes.length ? '<div class="list-rows">' + notes.map(function (n) {
        var a = UI.athleteById(n.id_atlet);
        return '<div class="list-row"><div class="grow"><b>' + Utils.esc(a ? a.nama : '-') + '</b>' +
          '<span>' + Utils.esc(n.catatan) + '</span>' +
          '<div class="small muted">' + Utils.fmtDate(n.tanggal) + ' · ' + Utils.esc(n.nama_parameter) + '</div></div></div>';
      }).join('') + '</div>' : UI.emptyState('Belum ada catatan latihan.', 'clipboard');

      var canvas = page.querySelector('#chart-home-kehadiran');
      if (canvas) {
        var series = Shared.attendanceSeries(7);
        Charts.bar(canvas, series.labels, [
          { label: 'Hadir', data: series.hadir, color: '#0b3d91' },
          { label: 'Tidak Hadir', data: series.tidak, color: '#d62839' }
        ], {});
      }
    }

    page.addEventListener('click', function (e) {
      if (e.target.closest('[data-buka-aktivitas]')) {
        bukaAktivitas();
        return;
      }
      var baca = e.target.closest('[data-baca]');
      if (baca) {
        var bagian = baca.getAttribute('data-baca').split(':');
        if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.tandaiDibacaJadwal) {
          Jadwal.tandaiDibacaJadwal(bagian[0], bagian.slice(1).join(':'));
        }
        renderAktivitas();
        return;
      }
      if (e.target.closest('[data-tandai-semua]')) {
        if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.tandaiSemuaDibacaJadwal) {
          Jadwal.tandaiSemuaDibacaJadwal();
        }
        Utils.toast('Semua aktivitas ditandai sudah dibaca.', 'success');
        renderAktivitas();
        return;
      }
      if (e.target.closest('[data-kelola-jadwal]')) {
        if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.bukaKelola) {
          Jadwal.bukaKelola(renderKuota);
        }
        return;
      }
      var tab = e.target.closest('[data-kuota-tab]');
      if (tab) {
        lokasiKuotaAktif = tab.getAttribute('data-kuota-tab');
        renderKuota();
        return;
      }
      var baris = e.target.closest('[data-sesi-baris]');
      if (baris && typeof Jadwal !== 'undefined' && Jadwal && Jadwal.bukaPeserta) {
        Jadwal.bukaPeserta(baris.getAttribute('data-sesi-baris'), {
          onDetail: function (idAtlet) {
            openAthleteDetail(idAtlet);
          }
        });
      }
    });

    refresh();
    app.subscribe('attendance', refresh);
    app.subscribe('matches', refresh);
    app.subscribe('athletes', refresh);
    app.subscribe('logbook_entries', refresh);
    app.subscribe('physical_tests', refresh);
    app.subscribe('jadwal_sesi', refresh);
  }

  /* ---------- Setting: kelola menu dashboard admin ---------- */
  function muatMenuConfig() {
    var simpan = Store.all('menu_config');
    if (simpan.length) return simpan;
    (CONFIG.MENU_ADMIN_DEFAULT || []).forEach(function (m) {
      Store.insert('menu_config', {
        id: m.id,
        label: m.label,
        short: m.short || m.label,
        icon: m.icon || 'info',
        urutan: m.urutan,
        aktif: m.aktif !== false,
        bottom: !!m.bottom,
        kunci: !!m.kunci
      });
    });
    return Store.all('menu_config');
  }

  function setting(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Setting', 'Atur menu yang tampil di sidebar dan navigasi dashboard admin.',
        '<button type="button" class="btn" data-tambah-menu>' + UI.icon('plus', 20) + ' Tambah Menu</button>') +
      '<div class="card">' +
      '<div class="card-title">' + UI.icon('settings', 20) + 'Daftar Menu</div>' +
      '<p class="muted small">Perubahan langsung berlaku di sidebar. Menu <b>Setting</b> tidak dapat dihapus.</p>' +
      '<div id="setting-list"></div>' +
      '</div>' +
      '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('target', 20) + 'Kelola Lokasi Latihan</div>' +
      '<div id="kelola-lokasi"></div>' +
      '</div>' +
      '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('save', 20) + 'Penyimpanan Foto</div>' +
      '<p class="muted small">Foto yang diunggah disimpan ke <b>Supabase Storage</b> sehingga tampil di semua perangkat. ' +
      'Foto lama yang masih tersimpan lokal dapat dipindahkan ke cloud lewat tombol di bawah ini.</p>' +
      '<div class="flex gap-1 flex-wrap items-center">' +
      '<button type="button" class="btn btn-secondary" data-migrasi-foto>' + UI.icon('refresh', 20) + ' Pindahkan Foto Lama ke Cloud</button>' +
      '<span class="small muted" id="migrasi-status">' +
      (typeof Cloud !== 'undefined' && Cloud && Cloud.siap && Cloud.siap() ? 'Cloud tersambung.' : 'Cloud belum tersambung.') +
      '</span>' +
      '</div></div>' +
      '<div class="card mt-2">' +
      '<div class="card-title">' + UI.icon('save', 20) + 'Cadangan & Pemindahan Data</div>' +
      '<p class="muted small"><b>Ekspor</b> mengunduh seluruh data browser ini (localStorage + IndexedDB: atlet, kehadiran, ' +
      'logbook, tes fisik, keuangan, jadwal, pengaturan landing page, foto, dan dokumen) menjadi satu berkas JSON. ' +
      '<b>Impor</b> memindahkan data lokal (atau berkas JSON dari laptop lain) ke Supabase agar tampil di semua perangkat.</p>' +
      '<div class="flex gap-1 flex-wrap items-center">' +
      '<button type="button" class="btn" data-ekspor-cadangan>' + UI.icon('save', 20) + ' Ekspor Cadangan (JSON)</button>' +
      '<button type="button" class="btn btn-secondary" data-ekspor-cadangan-ringan>Ekspor tanpa foto/dokumen</button>' +
      '</div>' +
      '<div class="flex gap-1 flex-wrap items-center mt-2">' +
      '<button type="button" class="btn btn-secondary" data-impor-lokal>' + UI.icon('refresh', 20) + ' Impor Data Lokal ke Supabase</button>' +
      '<button type="button" class="btn btn-secondary" data-impor-json>Impor dari Berkas JSON</button>' +
      '<button type="button" class="btn btn-danger" data-bersihkan-lokal>Bersihkan data lokal</button>' +
      '<input type="file" id="impor-berkas" accept="application/json,.json" hidden>' +
      '</div>' +
      '<div class="small muted mt-1" id="ekspor-status"></div>' +
      '<pre class="small muted" id="impor-laporan" style="white-space:pre-wrap;display:none"></pre>' +
      '</div>' +
      '</div>';

    var page = root.querySelector('.page');

    function renderList() {
      var host = page.querySelector('#setting-list');
      var rows = Utils.sortBy(muatMenuConfig(), 'urutan', 'asc');
      if (!rows.length) {
        host.innerHTML = UI.emptyState('Belum ada menu.', 'settings');
        return;
      }
      host.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>Urutan</th><th>Nama Menu</th><th>Ikon</th><th>Status Tampil</th><th class="align-center">Aksi</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (m) {
          return '<tr>' +
            '<td class="fw-bold">' + Utils.esc(m.urutan) + '</td>' +
            '<td><b>' + Utils.esc(m.label) + '</b><div class="small muted">' + Utils.esc(m.short || '') + '</div></td>' +
            '<td><div class="flex items-center gap-1">' + UI.icon(m.icon || 'info', 20) + '<span class="small muted">' + Utils.esc(m.icon || '-') + '</span></div></td>' +
            '<td>' + UI.statusBadge(m.aktif ? 'aktif' : 'nonaktif') + '</td>' +
            '<td class="align-center"><div class="flex gap-1" style="justify-content:center;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-sm btn-secondary" data-menu-edit="' + Utils.esc(m.id) + '">Edit</button>' +
            '<button type="button" class="btn btn-sm btn-ghost" data-menu-naik="' + Utils.esc(m.id) + '" aria-label="Naik">Naik</button>' +
            '<button type="button" class="btn btn-sm btn-ghost" data-menu-turun="' + Utils.esc(m.id) + '" aria-label="Turun">Turun</button>' +
            '<button type="button" class="btn btn-sm" data-menu-toggle="' + Utils.esc(m.id) + '">' + (m.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
            (m.kunci
              ? '<span class="small muted">Terkunci</span>'
              : '<button type="button" class="btn btn-sm btn-danger" data-menu-hapus="' + Utils.esc(m.id) + '">Hapus</button>') +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    function bukaForm(menu) {
      var opsi = (CONFIG.ICON_MENU || []).map(function (n) {
        return '<option value="' + Utils.esc(n) + '"' + (menu && menu.icon === n ? ' selected' : '') + '>' + Utils.esc(n) + '</option>';
      }).join('');
      document.getElementById('modal-host').innerHTML =
        UI.modalShell('m-menu', menu ? 'Edit Menu' : 'Tambah Menu',
          UI.backButton({ closeModal: 'm-menu' }) +
          '<form id="form-menu" novalidate>' +
          UI.field({ name: 'label', label: 'Nama Menu', required: true, value: menu ? menu.label : '' }) +
          UI.field({ name: 'short', label: 'Nama Pendek (navigasi HP)', value: menu ? (menu.short || '') : '' }) +
          UI.field({ name: 'icon', label: 'Ikon', type: 'select', value: menu ? (menu.icon || 'info') : 'info', options: (CONFIG.ICON_MENU || []).map(function (n) { return { value: n, label: n }; }) }) +
          UI.field({ name: 'urutan', label: 'Urutan', type: 'number', min: 1, step: 1, value: menu ? menu.urutan : (muatMenuConfig().length + 1) }) +
          UI.field({ name: 'aktif', label: 'Status Tampil', type: 'select', value: menu ? (menu.aktif ? '1' : '0') : '1', options: [{ value: '1', label: 'Tampil' }, { value: '0', label: 'Sembunyi' }] }) +
          '</form>',
          '<button type="button" class="btn btn-ghost" data-back-close="m-menu">Batal</button>' +
          '<button type="submit" class="btn" form="form-menu">Simpan Menu</button>');
      UI.openModal('m-menu');

      var form = document.getElementById('form-menu');
      UI.bindSubmit(form, function () {
        Utils.clearErrors(form);
        var d = Utils.formData(form);
        var errors = {};
        if (!d.label) errors.label = 'Nama menu wajib diisi.';
        if (d.urutan === '' || isNaN(Number(d.urutan))) errors.urutan = 'Urutan harus berupa angka.';
        if (Object.keys(errors).length) {
          Utils.showErrors(form, errors);
          Utils.toast('Mohon lengkapi isian yang ditandai.', 'danger');
          return;
        }
        var payload = {
          label: d.label,
          short: d.short || d.label,
          icon: d.icon || 'info',
          urutan: Number(d.urutan),
          aktif: d.aktif === '1'
        };
        if (menu) {
          Store.update('menu_config', menu.id, payload);
          Utils.toast('Menu berhasil diperbarui.', 'success');
        } else {
          var idBaru = 'menu_' + Date.now().toString(36);
          Store.insert('menu_config', Object.assign({ id: idBaru, kunci: false, bottom: false }, payload));
          Utils.toast('Menu baru berhasil ditambahkan.', 'success');
        }
        UI.closeModal('m-menu');
        renderList();
        if (typeof App !== 'undefined' && App && App.render) App.render();
      });
    }

    renderList();
    Picker.kelolaLokasi(page.querySelector('#kelola-lokasi'));

    page.addEventListener('click', function (e) {
      var impor = e.target.closest('[data-impor-lokal],[data-impor-json]');
      if (impor) {
        if (typeof Impor === 'undefined' || !Impor) {
          Utils.toast('Modul impor tidak tersedia.', 'danger');
          return;
        }
        var viaJson = impor.hasAttribute('data-impor-json');
        var kotak = page.querySelector('#impor-laporan');
        function tampilkanLaporan(h) {
          if (kotak) {
            kotak.style.display = 'block';
            kotak.textContent = (typeof Impor.laporanTeks === 'function') ? Impor.laporanTeks(h) : JSON.stringify(h, null, 1);
          }
          Impor.tandaiSudahDiimpor();
          Utils.toast('Impor selesai: ' + h.total.berhasil + ' berhasil, ' + h.total.dilewati +
            ' dilewati, ' + h.total.bentrok + ' bentrok.', h.total.galat ? 'danger' : 'success');
        }
        function jalankanDengan(data) {
          impor.disabled = true;
          if (kotak) { kotak.style.display = 'block'; kotak.textContent = 'Mengimpor...'; }
          return Impor.jalankan(data, function (jenis, hasil) {
            if (kotak) kotak.textContent = 'Mengimpor ' + jenis + '... (' + hasil.berhasil + ' berhasil)';
          }).then(function (h) {
            impor.disabled = false;
            tampilkanLaporan(h);
          }, function (err) {
            impor.disabled = false;
            if (kotak) kotak.textContent = '';
            Utils.toast(err && err.message ? err.message : 'Impor gagal.', 'danger');
          });
        }
        if (viaJson) {
          var input = page.querySelector('#impor-berkas');
          if (!input) return;
          input.onchange = function () {
            var f = input.files && input.files[0];
            if (!f) return;
            Impor.dariBerkas(f).then(function (h) {
              tampilkanLaporan(h);
              input.value = '';
            }, function (err) {
              input.value = '';
              Utils.toast(err && err.message ? err.message : 'Berkas tidak bisa dibaca.', 'danger');
            });
          };
          input.click();
          return;
        }
        UI.confirmDialog(
          'Impor SELURUH data lokal browser ini ke Supabase? Data yang sudah ada dan lebih baru tidak akan ditimpa. ' +
          'Jalankan di SETIAP laptop yang pernah dipakai mengisi data.',
          'Konfirmasi Impor Data Lokal'
        ).then(function (ok) {
          if (!ok) return;
          jalankanDengan(null);
        });
        return;
      }
      if (e.target.closest('[data-bersihkan-lokal]')) {
        UI.confirmDialog(
          'Hapus SEMUA data bisnis di browser ini (localStorage)? Data tidak bisa dikembalikan. ' +
          'Pastikan Anda sudah menjalankan "Impor Data Lokal ke Supabase" dan datanya sudah tampil di perangkat lain.',
          'Konfirmasi Bersihkan Data Lokal'
        ).then(function (ok) {
          if (!ok) return;
          if (typeof Impor === 'undefined' || !Impor || !Impor.bersihkanLokal) return;
          var h = Impor.bersihkanLokal();
          Utils.toast('Data lokal dibersihkan (' + h.jumlah + ' kunci dihapus).', 'success');
          if (typeof App !== 'undefined' && App && App.render) App.render();
        });
        return;
      }
      var ekspor = e.target.closest('[data-ekspor-cadangan],[data-ekspor-cadangan-ringan]');
      if (ekspor) {
        if (typeof Backup === 'undefined' || !Backup || !Backup.eksporLokal) {
          Utils.toast('Modul cadangan tidak tersedia.', 'danger');
          return;
        }
        var ringan = ekspor.hasAttribute('data-ekspor-cadangan-ringan');
        ekspor.disabled = true;
        var st = page.querySelector('#ekspor-status');
        if (st) st.textContent = 'Menyiapkan cadangan...';
        Backup.eksporLokal({ denganBerkas: !ringan }).then(function (hasil) {
          ekspor.disabled = false;
          var total = hasil.ringkasan.reduce(function (n, r) { return n + r.jumlah; }, 0);
          var pesan = 'Cadangan diunduh: ' + hasil.nama + ' (' + hasil.ringkasan.length +
            ' jenis data, ' + total + ' record' + (ringan ? ', tanpa foto/dokumen' : '') + ').';
          if (st) st.textContent = pesan;
          Utils.toast(pesan, 'success');
        }, function (err) {
          ekspor.disabled = false;
          if (st) st.textContent = '';
          Utils.toast(err && err.message ? err.message : 'Ekspor cadangan gagal.', 'danger');
        });
        return;
      }
      var migrasi = e.target.closest('[data-migrasi-foto]');
      if (migrasi) {
        if (typeof Cloud === 'undefined' || !Cloud || !Cloud.migrasiFotoLama) {
          Utils.toast('Layanan cloud tidak tersedia.', 'danger');
          return;
        }
        migrasi.disabled = true;
        Utils.toast('Memindahkan foto lama ke cloud...', 'info');
        Cloud.migrasiFotoLama(true).then(function (hasil) {
          migrasi.disabled = false;
          var st = page.querySelector('#migrasi-status');
          if (st) st.textContent = hasil.pesan;
          Utils.toast(hasil.pesan, hasil.total ? 'success' : 'info');
        }, function (err) {
          migrasi.disabled = false;
          Utils.toast(err && err.message ? err.message : 'Migrasi foto gagal.', 'danger');
        });
        return;
      }
      if (e.target.closest('[data-tambah-menu]')) {
        bukaForm(null);
        return;
      }
      var edit = e.target.closest('[data-menu-edit]');
      if (edit) {
        bukaForm(Store.find('menu_config', edit.getAttribute('data-menu-edit')));
        return;
      }
      var naik = e.target.closest('[data-menu-naik]');
      if (naik) {
        geserMenu(naik.getAttribute('data-menu-naik'), -1);
        return;
      }
      var turun = e.target.closest('[data-menu-turun]');
      if (turun) {
        geserMenu(turun.getAttribute('data-menu-turun'), 1);
        return;
      }
      var toggle = e.target.closest('[data-menu-toggle]');
      if (toggle) {
        var m = Store.find('menu_config', toggle.getAttribute('data-menu-toggle'));
        if (!m) return;
        Store.update('menu_config', m.id, { aktif: !m.aktif });
        UI.toast('Menu ' + (m.aktif ? 'dinonaktifkan' : 'diaktifkan') + '.', 'success');
        renderList();
        if (typeof App !== 'undefined' && App && App.render) App.render();
        return;
      }
      var hapus = e.target.closest('[data-menu-hapus]');
      if (hapus) {
        var target = Store.find('menu_config', hapus.getAttribute('data-menu-hapus'));
        if (!target) return;
        if (target.kunci) {
          Utils.toast('Menu Setting tidak dapat dihapus.', 'danger');
          return;
        }
        UI.confirmDialog('Menu "' + target.label + '" akan dihapus dari navigasi. Lanjutkan?', 'Konfirmasi Hapus Menu').then(function (ok) {
          if (!ok) return;
          Store.remove('menu_config', target.id);
          Utils.toast('Menu dihapus.', 'success');
          renderList();
          if (typeof App !== 'undefined' && App && App.render) App.render();
        });
      }
    });

    function geserMenu(id, arah) {
      var rows = Utils.sortBy(muatMenuConfig(), 'urutan', 'asc');
      var idx = -1;
      rows.forEach(function (r, i) {
        if (r.id === id) idx = i;
      });
      var tukar = idx + arah;
      if (idx < 0 || tukar < 0 || tukar >= rows.length) return;
      var urutanA = rows[idx].urutan;
      var urutanB = rows[tukar].urutan;
      Store.update('menu_config', rows[idx].id, { urutan: urutanB });
      Store.update('menu_config', rows[tukar].id, { urutan: urutanA });
      renderList();
      if (typeof App !== 'undefined' && App && App.render) App.render();
    }

    app.subscribe('menu_config', renderList);
  }

  /* ---------- Menu: Kelola Jadwal & Kuota (halaman penuh) ---------- */
  function kelolaJadwalPage(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Kelola Jadwal & Kuota', 'Atur sesi latihan, kuota atlet, dan lokasi latihan.') +
      '<div class="card"><div id="kj-host"></div></div>' +
      '</div>';
    var host = root.querySelector('#kj-host');
    if (host && typeof Jadwal !== 'undefined' && Jadwal && Jadwal.kelolaJadwal) {
      Jadwal.kelolaJadwal(host);
    }
  }

  /* ---------- Menu: Aktivitas & Notifikasi ---------- */
  function aktivitasNotifikasi(root, user, app) {
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Aktivitas & Notifikasi', 'Perubahan jadwal latihan oleh atlet & superadmin.') +
      '<div class="card">' +
      '<div class="flex items-center justify-between flex-wrap gap-1 mb-2">' +
      '<span class="small muted" id="akt-ringkas"></span>' +
      '<button type="button" class="btn btn-sm btn-ghost" data-tandai-semua>Tandai semua sudah dibaca</button>' +
      '</div>' +
      '<div id="akt-isi"></div>' +
      '</div></div>';
    var page = root.querySelector('.page');

    function render() {
      if (typeof Jadwal === 'undefined' || !Jadwal || !Jadwal.riwayatSemua) return;
      var rows = Jadwal.riwayatSemua();
      var belum = Jadwal.belumDibacaJadwal();
      var ringkas = page.querySelector('#akt-ringkas');
      if (ringkas) {
        ringkas.textContent = rows.length + ' aktivitas · ' +
          (belum ? belum + ' belum dibaca' : 'semua sudah dibaca');
      }
      var host = page.querySelector('#akt-isi');
      if (host) host.innerHTML = htmlAktivitas(rows, true);
    }

    render();

    page.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest) return;
      var baca = e.target.closest('[data-baca]');
      if (baca) {
        var bagian = baca.getAttribute('data-baca').split(':');
        if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.tandaiDibacaJadwal) {
          Jadwal.tandaiDibacaJadwal(bagian[0], bagian.slice(1).join(':'));
        }
        render();
        return;
      }
      if (e.target.closest('[data-tandai-semua]')) {
        if (typeof Jadwal !== 'undefined' && Jadwal && Jadwal.tandaiSemuaDibacaJadwal) {
          Jadwal.tandaiSemuaDibacaJadwal();
        }
        Utils.toast('Semua aktivitas ditandai sudah dibaca.', 'success');
        render();
      }
    });

    app.subscribe('athletes', render);
  }

  /* ---------- Menu: Riwayat Perubahan Jadwal (semua role) ----------
     Superadmin & Asisten melihat seluruh atlet (filter atlet/bulan/peran);
     Atlet hanya melihat riwayatnya sendiri. */
  function riwayatJadwalPage(root, user, app) {
    var atletSendiri = null;
    if (user.role === 'atlet') {
      atletSendiri = Store.findOne('athletes', function (a) {
        return a.id_atlet === user.id_atlet || a.user_id === user.id;
      });
    }
    root.innerHTML =
      '<div class="page">' +
      UI.pageHeader('Riwayat Perubahan Jadwal', atletSendiri
        ? 'Riwayat perubahan jadwal latihan Anda.'
        : 'Riwayat perubahan jadwal latihan seluruh atlet.') +
      '<div class="card">' +
      (atletSendiri ? '' :
        '<div class="filter-bar">' +
        '<select class="input" id="rj-atlet" style="max-width:240px" aria-label="Filter atlet"><option value="">Semua atlet</option></select>' +
        '<select class="input" id="rj-bulan" style="max-width:200px" aria-label="Filter bulan"><option value="">Semua bulan</option></select>' +
        '<select class="input" id="rj-peran" style="max-width:180px" aria-label="Filter peran">' +
        '<option value="">Semua peran</option>' +
        '<option value="Atlet">Atlet</option>' +
        '<option value="Superadmin">Superadmin</option>' +
        '<option value="Asisten Pelatih">Asisten Pelatih</option>' +
        '</select>' +
        '</div>') +
      '<div id="rj-list"></div>' +
      '</div></div>';
    var page = root.querySelector('.page');

    function isiFilter() {
      if (atletSendiri) return;
      var selAtlet = page.querySelector('#rj-atlet');
      var selBulan = page.querySelector('#rj-bulan');
      if (!selAtlet || !selBulan || typeof Jadwal === 'undefined' || !Jadwal) return;
      var curA = selAtlet.value;
      var curB = selBulan.value;
      var nama = {};
      var bulan = {};
      Jadwal.riwayatSemua().forEach(function (r) {
        if (r.id_atlet) nama[r.id_atlet] = r.nama_atlet || r.id_atlet;
        if (r.pada) bulan[String(r.pada).slice(0, 7)] = true;
      });
      selAtlet.innerHTML = '<option value="">Semua atlet</option>' +
        Object.keys(nama).sort().map(function (id) {
          return '<option value="' + Utils.esc(id) + '">' + Utils.esc(nama[id]) + ' (' + Utils.esc(id) + ')</option>';
        }).join('');
      selBulan.innerHTML = '<option value="">Semua bulan</option>' +
        Object.keys(bulan).sort().reverse().map(function (m) {
          return '<option value="' + Utils.esc(m) + '">' + Utils.esc(Utils.fmtDate(m + '-01', true)) + '</option>';
        }).join('');
      selAtlet.value = curA;
      selBulan.value = curB;
    }

    function chipRiwayat(ids, kelas) {
      return (ids || []).map(function (id) {
        var s = (typeof Jadwal !== 'undefined' && Jadwal) ? Jadwal.byId(id) : null;
        return '<span class="' + kelas + '">' + Utils.esc(s ? Jadwal.labelPendek(s) : id) + '</span>';
      }).join(' ');
    }

    function render() {
      if (typeof Jadwal === 'undefined' || !Jadwal || !Jadwal.riwayatSemua) return;
      isiFilter();
      var fAtlet = atletSendiri
        ? (atletSendiri.id_atlet || '')
        : (page.querySelector('#rj-atlet') ? page.querySelector('#rj-atlet').value : '');
      var fBulan = page.querySelector('#rj-bulan') ? page.querySelector('#rj-bulan').value : '';
      var fPeran = page.querySelector('#rj-peran') ? page.querySelector('#rj-peran').value : '';
      var rows = Jadwal.riwayatSemua().filter(function (r) {
        if (fAtlet && r.id_atlet !== fAtlet) return false;
        if (fBulan && String(r.pada || '').slice(0, 7) !== fBulan) return false;
        if (fPeran && (r.peran || '') !== fPeran) return false;
        return true;
      });
      var host = page.querySelector('#rj-list');
      if (!host) return;
      if (!rows.length) {
        host.innerHTML = UI.emptyState('Belum ada perubahan jadwal.', 'info');
        return;
      }
      host.innerHTML = '<div class="list-rows">' + rows.map(function (r) {
        return '<div class="list-row' + (r.dibaca ? '' : ' aktivitas-belum') + '">' +
          UI.avatar({ nama: r.nama_atlet || '?' }, 38) +
          '<div class="grow"><b>' + Utils.esc(r.nama_atlet || r.id_atlet || '-') + '</b>' +
          '<span>' + Utils.esc(r.pada ? Utils.fmtDateTime(r.pada) : '-') + ' · oleh ' + Utils.esc(r.oleh || '-') + '</span>' +
          ((r.tambah && r.tambah.length) ? '<div class="small">Ditambah: ' + chipRiwayat(r.tambah, 'js-chip-tambah') + '</div>' : '') +
          ((r.lepas && r.lepas.length) ? '<div class="small">Dilepas: ' + chipRiwayat(r.lepas, 'js-chip-lepas') + '</div>' : '') +
          '</div>' + UI.badge(r.peran || '-', r.peran === 'Atlet' ? 'primary' : 'warn') + '</div>';
      }).join('') + '</div>' +
        '<p class="small muted mt-2">Menampilkan ' + rows.length + ' perubahan.</p>';
    }

    render();

    page.addEventListener('change', function (e) {
      if (e.target && (e.target.id === 'rj-atlet' || e.target.id === 'rj-bulan' || e.target.id === 'rj-peran')) {
        render();
      }
    });

    app.subscribe('athletes', render);
  }

  function register() {
    App.register('daftar-atlet', {
      title: 'Daftar Atlet',
      subtitle: 'Kelola data atlet PB Trisula Surabaya',
      render: daftarAtlet
    });
    App.register('kehadiran', {
      title: 'Kehadiran',
      subtitle: 'Monitoring kehadiran harian & bulanan',
      render: kehadiran
    });
    App.register('tes-fisik', {
      title: 'Tes Fisik',
      subtitle: 'Hasil tes fisik per atlet',
      render: tesFisik
    });
    App.register('logbook', {
      title: 'Logbook',
      subtitle: 'Fisik harian, teknik, dan parameter',
      render: logbook
    });
    App.register('pertandingan', {
      title: 'Pertandingan',
      subtitle: 'Hasil pertandingan atlet',
      render: pertandingan
    });
    App.register('pengguna', {
      title: 'Pengguna',
      subtitle: 'Kelola akun pengguna',
      render: pengguna
    });
    App.register('setting', {
      title: 'Setting',
      subtitle: 'Kelola menu navigasi admin',
      render: setting
    });
    App.register('kelola-jadwal', {
      title: 'Kelola Jadwal & Kuota',
      subtitle: 'Sesi latihan, kuota atlet, dan lokasi',
      render: kelolaJadwalPage
    });
    App.register('aktivitas-notifikasi', {
      title: 'Aktivitas & Notifikasi',
      subtitle: 'Perubahan jadwal latihan terbaru',
      render: aktivitasNotifikasi
    });
    App.register('riwayat-jadwal', {
      title: 'Riwayat Perubahan Jadwal',
      subtitle: 'Riwayat perubahan jadwal latihan atlet',
      render: riwayatJadwalPage
    });
  }

  return {
    register: register,
    home: home,
    htmlAktivitas: htmlAktivitas
  };
})();
