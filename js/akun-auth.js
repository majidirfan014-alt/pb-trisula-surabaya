/* ======================================================================
   AkunAuth - akun login Supabase Auth untuk PB Trisula (Club) DAN
   Ekstrakurikuler. Satu sumber logika supaya tidak ada perbedaan bug
   antar modul.

   INI SATU-SATUNYA jalur membuat/mengubah akun Supabase Auth di klien.
   Kunci service_role TIDAK PERNAH ada di klien: setiap pemanggilan memakai
   JWT pengguna yang sedang login (Superadmin / Pelatih Ekskul) dan
   diteruskan ke Edge Function "admin-manage-user" yang sudah ter-deploy.

   Kontrak akun (wajib sama di semua tempat):
     - Email internal = emailDari(username)
                       = <username bersih>@pbtrisula.local
       Sama persis dengan js/supabase-auth.js -> emailDari() dan
       supabase/functions/admin-manage-user/index.ts -> emailDari().
     - Club   : pemilik akun ditandai di tabel profil  (kolom userid).
     - Ekskul : pemilik akun ditandai di tabel dokumen (data.userId).
       Tanpa penanda ini peran_saya()/eks_peran_saya() selalu 'anon'
       sehingga RLS menolak semua data - login terlihat berhasil tetapi
       kosong.

   Alur "siapkanAkun" bersifat ATOMIK: bila pembuatan akun GAGAL, tidak ada
   data setengah jadi (catatan lokal ikut dibatalkan); bila penautan yang
   gagal, akun Auth yang baru dibuat juga dibatalkan.
   ====================================================================== */
var AkunAuth = (function () {
  'use strict';

  var FUNGSI = '/functions/v1/admin-manage-user';

  /* ---------- konfigurasi & identitas ---------- */

  function konfig() {
    if (typeof window !== 'undefined' && window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url) {
      return {
        url: String(window.SUPABASE_CONFIG.url).replace(/\/+$/, ''),
        anonKey: window.SUPABASE_CONFIG.anonKey || ''
      };
    }
    if (typeof Cloud !== 'undefined' && Cloud && Cloud.KONFIG && Cloud.KONFIG.url) {
      return {
        url: String(Cloud.KONFIG.url).replace(/\/+$/, ''),
        anonKey: Cloud.KONFIG.anonKey || ''
      };
    }
    return null;
  }

  // JWT pengguna yang sedang login. Hanya DIBACA - memanggil modul ini tidak
  // pernah mengganti/mengeluarkan sesi Superadmin yang sedang aktif.
  function token() {
    try {
      if (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && typeof SupabaseAuth.token === 'function') {
        return SupabaseAuth.token() || '';
      }
    } catch (e) {}
    return '';
  }

  // Normalisasi nama pengguna: trim + huruf kecil + buang spasi.
  // Dipakai saat MENYIMPAN maupun saat MENCOCOKKAN sehingga "Cita  Hati",
  // "cita hati", dan "Cita Hati" dianggap sama.
  function normalisasiUsername(v) {
    return String(v || '').trim().toLowerCase().replace(/\s+/g, '');
  }

  // HARUS sama persis dengan js/supabase-auth.js -> emailDari().
  function emailDari(username) {
    return normalisasiUsername(username).replace(/[^a-z0-9._-]/g, '') + '@pbtrisula.local';
  }

  function pesanDari(res) {
    var d = res && res.data;
    return (d && (d.galat || d.msg || d.message)) ||
      ('Permintaan akun login ditolak server (HTTP ' + (res && res.status) + ').');
  }

  /* ---------- transport ---------- */

  function panggil(aksi, data) {
    var k = konfig();
    if (!k) return Promise.reject(new Error('Konfigurasi Supabase belum tersedia. Muat ulang halaman.'));
    var jwt = token();
    if (!jwt) return Promise.reject(new Error('Anda harus login sebagai pengelola untuk mengelola akun.'));
    return fetch(k.url + FUNGSI, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + jwt,
        'Content-Type': 'application/json',
        'apikey': k.anonKey || ''
      },
      body: JSON.stringify(Object.assign({ aksi: aksi }, data || {}))
    }).then(function (res) {
      return res.text().then(function (teks) {
        var j = null;
        try { j = JSON.parse(teks); } catch (e) { j = { galat: teks.slice(0, 200) }; }
        return { ok: res.ok, status: res.status, data: j };
      });
    });
  }

  // Tulis baris ke tabel relasional / dokumen memakai JWT yang sama.
  function tulisTabel(tabel, baris, opsi) {
    var k = konfig();
    if (!k) return Promise.reject(new Error('Konfigurasi Supabase belum tersedia.'));
    var jwt = token() || k.anonKey || '';
    return fetch(k.url + '/rest/v1/' + tabel, {
      method: 'POST',
      headers: {
        'apikey': k.anonKey || '',
        'Authorization': 'Bearer ' + jwt,
        'Content-Type': 'application/json',
        'Prefer': (opsi && opsi.prefer) || 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(baris)
    }).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (t) {
          var j = null;
          try { j = JSON.parse(t); } catch (e) { j = { message: t }; }
          throw new Error('Gagal menyimpan tautan akun: ' + (j && (j.message || j.hint) || ('HTTP ' + res.status)));
        });
      }
      return true;
    });
  }

  /* ---------- aksi Edge Function ---------- */

  function buat(d) {
    return panggil('buat', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  function ubahSandi(d) {
    return panggil('ubah-sandi', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  function setStatus(d) {
    return panggil(d && d.aktif ? 'unban' : 'ban', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  function ubahUsername(d) {
    return panggil('ubah-username', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  function hapus(d) {
    return panggil('hapus', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  // Idempoten: membuat akun bila belum ada, mengganti kata sandi bila sudah
  // ada. Dipakai untuk "tambah user" sekaligus "reset kata sandi" sehingga
  // akun lama yang belum punya akun Auth ikut tertangani tanpa error.
  //
  // Keputusan memakai bendera `sudahAda`/`belumAda` dari server, BUKAN
  // mencocokkan teks pesan agar tidak rapuh bila redaksi pesan berubah.
  function simpanSandi(d) {
    return panggil('buat', d).then(function (r) {
      if (r.ok) return { userId: r.data && r.data.userId, dibuat: true };
      if (r.status === 409 && r.data && r.data.sudahAda) {
        return panggil('ubah-sandi', d).then(function (r2) {
          if (!r2.ok) throw new Error(pesanDari(r2));
          return { userId: r2.data && r2.data.userId, dibuat: false };
        });
      }
      throw new Error(pesanDari(r));
    });
  }

  // "Buat atau Perbaiki Akun Login" / persetujuan pendaftaran:
  //   - akun BELUM ada -> dibuat dengan `passwordBaru` (bisa kata sandi
  //     sementara acak; ditandai wajib_ganti_sandi bila diminta)
  //   - akun SUDAH ada -> diaktifkan/ditautkan TANPA mengganti kata sandinya
  //     (jawaban `dibuat: false` sehingga tidak ada kata sandi yang perlu
  //     dibagikan)
  // Kata sandi TIDAK PERNAH dicatat (log) di sini maupun di server.
  //
  // Kompatibilitas: bila Edge Function di server masih versi lama (belum
  // mengenal aksi 'aktifkan'), jatuh ke aksi 'buat'. Akun yang sudah ada
  // TETAP tidak disentuh (tidak jadi diganti kata sandinya).
  function aktifkan(d) {
    return panggil('aktifkan', d).then(function (r) {
      if (r.ok) {
        return {
          userId: r.data && r.data.userId,
          dibuat: !!(r.data && r.data.dibuat),
          email: r.data && r.data.email
        };
      }
      if (r.status === 400 && /aksi tidak dikenal/i.test(pesanDari(r))) {
        return panggil('buat', d).then(function (r2) {
          if (r2.ok) {
            return { userId: r2.data && r2.data.userId, dibuat: true, email: r2.data && r2.data.email };
          }
          if (r2.status === 409 && r2.data && r2.data.sudahAda) {
            // Sudah ada: jangan ganti kata sandinya. Ambil ID akunnya lewat
            // 'ubah-username' (dengan nama yang sama) untuk keperluan tautan.
            return panggil('ubah-username', Object.assign({}, d, { usernameBaru: d.username }))
              .then(function (r3) {
                return {
                  userId: r3.ok ? (r3.data && r3.data.userId) : null,
                  dibuat: false
                };
              }, function () {
                return { userId: null, dibuat: false };
              });
          }
          throw new Error(pesanDari(r2));
        });
      }
      throw new Error(pesanDari(r));
    });
  }

  // Pendaftaran mandiri (halaman register, tanpa JWT pengelola) memakai aksi
  // 'daftar' yang dibatasi laju di server. Kata sandi yang diketik pendaftar
  // langsung menjadi kata sandi akun Auth-nya (tidak disimpan polos).
  function daftar(d) {
    return panggil('daftar', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return { userId: r.data && r.data.userId, email: r.data && r.data.email };
    });
  }

  // Meneruskan penanda "wajib ganti kata sandi saat login pertama".
  function denganSementara(d, passwordSementara) {
    var out = Object.assign({}, d || {});
    if (passwordSementara) out.passwordSementara = true;
    return out;
  }

  // Memeriksa kata sandi terhadap Supabase Auth TANPA mengganti sesi yang
  // sedang berjalan (dipakai untuk memvalidasi "kata sandi lama"). Sesi
  // pengguna yang sedang login tidak tersentuh karena hasilnya tidak
  // disimpan.
  function cocokSandi(username, password) {
    var k = konfig();
    if (!k) return Promise.resolve(false);
    return fetch(k.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'apikey': k.anonKey || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailDari(username), password: String(password || '') })
    }).then(function (res) {
      return !!res.ok;
    }, function () {
      return false;
    });
  }

  // Mengubah satu pengidentifikasi (ID atlet TRS001, ID siswa EKS-001,
  // atau nama pengguna) menjadi nama penggunanya, untuk login memakai ID.
  // Dipakai SEBELUM login sehingga tidak boleh membuka tabel profil ke anon:
  //   1. aksi 'resolve-login' pada Edge Function (dibatasi laju per IP)
  //   2. cadangan: RPC security-definer email_untuk_pengguna()
  //   3. cadangan terakhir: data lokal yang sudah ada di perangkat
  // Mengembalikan Promise<string|null>. Tidak pernah melempar.
  function resolveLogin(identitas) {
    var teks = String(identitas || '').trim();
    if (!teks) return Promise.resolve(null);
    var kunci = normalisasiUsername(teks);
    function dariEmail(email) {
      var e = String(email || '').toLowerCase();
      var su = '@pbtrisula.local';
      return e.indexOf(su, e.length - su.length) !== -1 ? e.slice(0, e.length - su.length) : '';
    }
    function lokal() {
      try {
        if (typeof Store !== 'undefined' && Store && Store.all) {
          var rows = Store.all('users') || [];
          for (var i = 0; i < rows.length; i++) {
            var u = rows[i];
            if (normalisasiUsername(u.username) === kunci) return normalisasiUsername(u.username);
            if (u.id_atlet && String(u.id_atlet).toLowerCase() === teks.toLowerCase()) {
              return normalisasiUsername(u.username);
            }
          }
          var atlet = Store.all('athletes') || [];
          for (var j = 0; j < atlet.length; j++) {
            var a = atlet[j];
            if (a.id_atlet && String(a.id_atlet).toLowerCase() === teks.toLowerCase() && a.user_id) {
              var pemilik = Store.find('users', a.user_id);
              if (pemilik) return normalisasiUsername(pemilik.username);
            }
          }
        }
      } catch (e) {}
      return null;
    }

    var k = konfig();
    if (k) {
      function cariRpc(teks2) {
        return fetch(k.url + '/rest/v1/rpc/email_untuk_pengguna', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': k.anonKey || '' },
          body: JSON.stringify({ p_id: teks2 })
        }).then(function (res) {
          return res.json().then(function (email) {
            return dariEmail(email) || '';
          }, function () { return ''; });
        }, function () { return ''; });
      }
      return fetch(k.url + FUNGSI, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': k.anonKey || ''
        },
        body: JSON.stringify({ aksi: 'resolve-login', identitas: teks })
      }).then(function (res) {
        return res.json().then(function (j) {
          if (res.ok && j && j.username) return String(j.username);
          return null;
        }, function () { return null; });
      }).then(function (hasil) {
        if (hasil) return hasil;
        // Cadangan: RPC email_untuk_pengguna() (deployed lebih dahulu).
        // Coba beberapa variasi huruf karena pencocokannya bisa peka huruf
        // pada versi lama ('EKS-001' vs 'eks-001').
        var variasi = [];
        [teks, teks.toUpperCase(), teks.toLowerCase(), kunci].forEach(function (v) {
          if (v && variasi.indexOf(v) === -1) variasi.push(v);
        });
        var janji = Promise.resolve('');
        variasi.forEach(function (v) {
          janji = janji.then(function (hasil2) {
            if (hasil2) return hasil2;
            return cariRpc(v);
          });
        });
        return janji.then(function (hasil2) {
          return hasil2 || lokal();
        });
      }, function () {
        return lokal();
      });
    }
    return Promise.resolve(lokal());
  }

  // Kata sandi sementara dibuat HANYA di browser, tidak dikirim ke server
  // untuk disimpan, dan tidak pernah dicatat ke log.
  function sandiSementara() {
    var abjad = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var buf = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
    else for (var i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
    var out = '';
    for (var j = 0; j < 12; j++) out += abjad[buf[j % buf.length] % abjad.length];
    return out;
  }

  /* ---------- penautan pemilik akun (wajib untuk RLS) ---------- */

  // Club: tabel profil (id = record users di Store, userid = auth.users.id).
  function tautkanProfil(profil, userId) {
    var peran = String(profil.peran || 'atlet');
    if (peran === 'pelatih_kepala') peran = 'superadmin';
    if (['superadmin', 'asisten', 'atlet'].indexOf(peran) === -1) peran = 'atlet';
    return tulisTabel('profil?on_conflict=id', [{
      id: profil.id,
      userid: userId,
      username: normalisasiUsername(profil.username),
      nama: profil.nama || profil.username || '',
      peran: peran,
      idatlet: profil.idAtlet || null,
      status: profil.status || 'aktif',
      sandibelumdiatur: false,
      diinputoleh: { oleh: 'akun-auth', dari: 'aplikasi' }
    }]);
  }

  // Ekskul: tabel dokumen (data.userId = auth.users.id).
  function tautkanDokumen(koleksi, record, userId) {
    var data = {};
    Object.keys(record || {}).forEach(function (k2) {
      if (k2 !== 'password_hash' && k2 !== 'password_salt') data[k2] = record[k2];
    });
    data.userId = userId;
    data.diperbarui_pada = new Date().toISOString();
    return tulisTabel('dokumen', [{
      koleksi: koleksi,
      id: String(record.id),
      data: data,
      diperbarui_pada: new Date().toISOString()
    }]);
  }

  /* ---------- alur atomik ---------- */

  /*
    siapkanAkun({
      username, passwordBaru, role, nama, sekolahId, idSiswa,
      profil:  { id, username, nama, peran, idAtlet, status }   -> Club
      ATAU
      koleksi: 'eks_guru', record: { ... }                      -> Ekskul
      simpanLokal: function (userId) { ... return Promise ... } -> wajib
    })

    Urutan: akun Auth -> tautan pemilik -> catatan lokal.
    Bila langkah terakhir gagal, akun Auth yang tadi dibuat DIBATALKAN,
    sehingga tidak pernah ada data setengah jadi.
  */
  function siapkanAkun(opt) {
    opt = opt || {};
    var username = normalisasiUsername(opt.username);
    if (!username) return Promise.reject(new Error('Nama pengguna wajib diisi.'));
    var sandi = String(opt.passwordBaru || '');
    if (sandi.length < 6) return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    if (!opt.role) return Promise.reject(new Error('Peran wajib dipilih.'));
    if (typeof opt.simpanLokal !== 'function') {
      return Promise.reject(new Error('Penyimpanan data pengguna belum disiapkan.'));
    }

    var data = {
      username: username,
      passwordBaru: sandi,
      role: String(opt.role),
      nama: String(opt.nama || ''),
      sekolahId: opt.sekolahId ? String(opt.sekolahId) : '',
      idSiswa: opt.idSiswa ? String(opt.idSiswa) : ''
    };
    if (opt.passwordSementara) data.passwordSementara = true;

    var dibuatBaru = false;

    function batalkan(userId) {
      // Hanya akun yang BARU kita buat yang boleh dibatalkan. Akun yang sudah
      // ada sebelumnya (mis. reset kata sandi) tidak boleh ikut terhapus.
      if (!dibuatBaru) return Promise.resolve(false);
      return hapus({ username: username }).then(function () {
        return false;
      }, function () {
        return false;
      });
    }

    return simpanSandi(data).then(function (hasil) {
      dibuatBaru = !!hasil.dibuat;
      var userId = hasil.userId;
      if (!userId) throw new Error('Server tidak mengembalikan ID akun login.');

      var janjiTautan;
      if (opt.profil) {
        janjiTautan = tautkanProfil(opt.profil, userId);
      } else if (opt.koleksi && opt.record) {
        janjiTautan = tautkanDokumen(opt.koleksi, opt.record, userId);
      } else {
        janjiTautan = Promise.resolve(true);
      }

      return janjiTautan.then(function () {
        return Promise.resolve().then(function () {
          return opt.simpanLokal(userId);
        }).then(function () {
          return { userId: userId, dibuat: dibuatBaru };
        }, function (e) {
          return batalkan(userId).then(function () {
            throw new Error('Data pengguna gagal disimpan sehingga akun login dibatalkan: ' +
              (e && e.message ? e.message : e));
          });
        });
      }, function (e) {
        return batalkan(userId).then(function () {
          throw new Error('Akun login berhasil dibuat tetapi gagal ditautkan ke data pengguna: ' +
            (e && e.message ? e.message : e));
        });
      });
    });
  }

  return {
    konfig: konfig,
    token: token,
    normalisasiUsername: normalisasiUsername,
    emailDari: emailDari,
    buat: buat,
    ubahSandi: ubahSandi,
    simpanSandi: simpanSandi,
    aktifkan: aktifkan,
    daftar: daftar,
    denganSementara: denganSementara,
    resolveLogin: resolveLogin,
    cocokSandi: cocokSandi,
    setStatus: setStatus,
    ubahUsername: ubahUsername,
    hapus: hapus,
    sandiSementara: sandiSementara,
    tautkanProfil: tautkanProfil,
    tautkanDokumen: tautkanDokumen,
    siapkanAkun: siapkanAkun
  };
})();

// Nama lama (js/ekskul-akun.js) tetap dikenali supaya tidak ada yang patah.
if (typeof window !== 'undefined' && !window.EkskulAkun) window.EkskulAkun = AkunAuth;
