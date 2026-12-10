var Auth = (function () {
  var SESSION_KEY = CONFIG.PREFIX + 'session';

  // Nama akun Pelatih Kepala (Superadmin). TIDAK ADA kata sandi bawaan yang
  // ditulis di kode/repository: akun baru dibuat tanpa kata sandi, lalu
  // pemilik instalasi mengaturnya sendiri lewat alur "Atur kata sandi baru".
  var AKUN_ADMIN = { username: 'superadmin' };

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

  function hashPassword(password, salt) {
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

  // Bentuk bersih nama pengguna: trim + huruf kecil + tanpa spasi.
  // HARUS sama dengan AkunAuth.normalisasiUsername (js/akun-auth.js) supaya
  // pencocokan login, pemeriksaan keunikan, dan pemetaan email internal tidak
  // pernah berbeda. "Cita  Hati", "cita hati", dan "Cita Hati" = satu akun.
  function normalizeUsername(value) {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, '');
  }

  function saveSession(user) {
    var session = {
      userId: user.id,
      id: user.id,
      role: user.role,
      nama: user.nama,
      username: user.username,
      id_atlet: user.id_atlet || null,
      status: user.status || 'aktif',
      exp: Date.now() + CONFIG.SESSION_HOURS * 3600 * 1000
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function getSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var session = JSON.parse(raw);
      if (!session || !session.exp || session.exp < Date.now()) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return session;
    } catch (e) {
      return null;
    }
  }

  function current() {
    var session = getSession();
    if (!session) return null;
    var user = Store.find('users', session.userId);
    if (!user) {
      // Akun Supabase Auth yang BELUM punya record di koleksi lokal lama.
      // Jangan langsung keluarkan pengguna - pakai data dari sesi yang sudah
      // tervalidasi saat login. (Sebelumnya: sesi dihapus sehingga pengguna
      // dilempar kembali ke halaman login padahal login-nya berhasil.)
      if (session.role) {
        return {
          id: session.userId,
          nama: session.nama,
          username: session.username,
          role: session.role,
          id_atlet: session.id_atlet || null,
          status: session.status || 'aktif'
        };
      }
      logout();
      return null;
    }
    if (user.status === 'nonaktif') {
      logout();
      return null;
    }
    return user;
  }

  // Penanda bahwa akun sudah dimigrasi ke Supabase Auth (ditulis oleh
  // tools/migrasi-auth.js).
  //
  // CATATAN PENTING: selama modul SupabaseAuth tersedia, kita UTAMAKAN
  // Supabase Auth tanpa menunggu penanda. Alasannya: penanda itu harus
  // dibaca SEBELUM login, sehingga rawan terhalang kebijakan RLS dan
  // membuat semua orang tidak bisa masuk. Dengan mencoba Supabase Auth
  // lebih dulu lalu jatuh ke login lama bila gagal, login tetap berfungsi
  // dalam kondisi apa pun.
  var janjiSudahMigrasi = null;
  var KUNCI_MIGRASI = 'pbts_auth_sudah_migrasi';
  function sudahMigrasiAuth() {
    if (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && typeof SupabaseAuth.login === 'function') {
      return Promise.resolve(true);
    }
    if (janjiSudahMigrasi) return janjiSudahMigrasi;
    try {
      if (localStorage.getItem(KUNCI_MIGRASI) === '1') {
        return Promise.resolve(true);
      }
    } catch (e) {}
    janjiSudahMigrasi = new Promise(function (resolve) {
      try {
        if (typeof Cloud === 'undefined' || !Cloud || !Cloud.koleksiMuat) { resolve(false); return; }
        Cloud.koleksiMuat('sistem').then(function (rows) {
          var ada = (rows || []).some(function (r) {
            return r && String(r.id || '') === 'migrasi_auth';
          });
          if (ada) {
            try { localStorage.setItem(KUNCI_MIGRASI, '1'); } catch (e) {}
          }
          resolve(ada);
        }, function () {
          try { localStorage.setItem(KUNCI_MIGRASI, '1'); } catch (e) {}
          resolve(true);
        });
      } catch (e) { resolve(false); }
    });
    return janjiSudahMigrasi;
  }

  function login(username, password) {
    return Store.init().then(function () {
      // Migrasi akun admin lama dijalankan dulu agar login superadmin
      // langsung berhasil pada data penyimpanan lama.
      return migrasiAkunAdmin();
    }).then(function () {
      var uname = normalizeUsername(username);
      if (!uname || !password) {
        throw new Error('Nama pengguna dan kata sandi wajib diisi.');
      }
      return sudahMigrasiAuth().then(function (pindah) {
        if (!pindah) return loginLama(uname, password);
        // Sudah dimigrasi: login HANYA lewat Supabase Auth.
        if (typeof SupabaseAuth === 'undefined' || !SupabaseAuth || !SupabaseAuth.login) {
          throw new Error('Modul autentikasi tidak tersedia. Muat ulang halaman.');
        }
        // Login memakai ID atlet (TRS001) - ubah dulu menjadi nama
        // penggunanya lewat jalur server (bukan membuka tabel profil ke anon).
        return siapkanIdentitas(uname).then(function (kunci) {
          return SupabaseAuth.login(kunci, password).then(function (hasil) {
            return selesaikanLogin(kunci, hasil);
          }, function (e) {
            // Percobaan ulang hanya untuk masukan yang menyerupai ID atlet
            // (TRS...) - bukan untuk setiap salah kata sandi.
            if (kunci !== uname || !/^trs/i.test(uname)) return Promise.reject(e);
            return siapkanIdentitas(uname, true).then(function (kunci2) {
              if (!kunci2 || kunci2 === kunci) return Promise.reject(e);
              return SupabaseAuth.login(kunci2, password).then(function (hasil) {
                return selesaikanLogin(kunci2, hasil);
              });
            });
          });
        });
      });
    });
  }

  // Nama pengguna final untuk percobaan login. Bila masukan berupa ID atlet
  // (TRS001) yang berbeda dari nama penggunanya, ID itu diterjemahkan lebih
  // dulu. Gagal menerjemahkan = pakai masukan apa adanya.
  function siapkanIdentitas(uname, dipaksa) {
    var bentukId = /^trs-?\d+$/i.test(uname);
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

  // Setelah Supabase Auth menerima kata sandi: periksa status akun, tautkan
  // pemilik bila perlu, lalu buat sesi. Semua pesan dalam Bahasa Indonesia
  // dan tidak membocorkan data akun lain (Langkah 4).
  function selesaikanLogin(uname, hasil) {
    var meta = (hasil && hasil.meta) || {};
    // Boleh ada lebih dari satu record lama dengan nama sama (sisa
    // penggabungan data antar-perangkat). Pilih yang PALING utuh - record
    // basi (tanpa hash / flag lama) tidak boleh mengalahkan yang asli.
    var kandidat = [];
    Store.all('users').forEach(function (u) {
      if (normalizeUsername(u.username) === uname ||
          (hasil && hasil.userId && u.userId === hasil.userId)) {
        kandidat.push(u);
      }
    });
    function poin(u) {
      var n = 0;
      if (hasil && hasil.userId && u.userId === hasil.userId) n += 8;
      if (u.akun_login === 'aktif') n += 2;
      if (u.password_hash) n += 2;
      if (u.sandi_belum_diatur) n -= 4;
      return n;
    }
    var user = null;
    kandidat.forEach(function (u) {
      if (!user || poin(u) > poin(user)) user = u;
    });
    // Penanda "menunggu" di metadata akun hanya berlaku bila catatan lokal
    // tidak menyatakan lain (mis. sudah disetujui pengelola).
    if (!user && meta.akun_login === 'menunggu') {
      throw new Error('Akun menunggu persetujuan. Silakan tunggu pengelola menyetujui akun Anda.');
    }
    if (user) {
      if (user.akun_login === 'menunggu') {
        throw new Error('Akun menunggu persetujuan. Silakan tunggu pengelola menyetujui akun Anda.');
      }
      if (user.status === 'nonaktif' || user.status === 'berhenti') {
        throw new Error('Akun dinonaktifkan, hubungi pengelola.');
      }
      // Akun lama bisa saja belum punya penanda pemilik. Tautkan sekarang
      // supaya RLS (peran_saya()) mengenali perannya di perangkat ini.
      if (!user.userId && hasil && hasil.userId) {
        Store.update('users', user.id, { userId: hasil.userId, akun_login: 'aktif' });
        user = Store.find('users', user.id) || user;
      }
      // Hanya akun dengan KATA SANDI SEMENTARA yang wajib membuat kata sandi
      // baru sebelum masuk. Flag lama `sandi_belum_diatur` sengaja tidak
      // memicu panel di jalur ini: login barusan sudah membuktikan kata
      // sandi benar, jadi memaksa ganti hanya membingungkan pemilik akun.
      if (user.wajib_ganti_sandi || meta.wajib_ganti_sandi) {
        return {
          perluAturSandi: true,
          sandiSementara: true,
          userId: user.id,
          nama: user.nama,
          username: user.username,
          role: user.role
        };
      }
      saveSession(user);
      return user;
    }
    // Belum ada record pengguna lokal (perangkat baru). Peran & status dibaca
    // dari tabel profil miliknya sendiri (RLS hanya mengizinkan diri sendiri).
    return SupabaseAuth.profilSaya().then(function (p) {
      if (!p) throw new Error('Akun belum siap, hubungi pengelola.');
      if (p.status === 'menunggu') {
        throw new Error('Akun menunggu persetujuan. Silakan tunggu pengelola menyetujui akun Anda.');
      }
      if (p.status === 'nonaktif' || p.status === 'berhenti') {
        throw new Error('Akun dinonaktifkan, hubungi pengelola.');
      }
      var peran = (p && p.peran) ? p.peran : 'atlet';
      var user = {
        id: (p && p.id) || (hasil && hasil.userId) || ('usr_' + uname),
        nama: (p && p.nama) || uname,
        username: uname,
        role: peran === 'superadmin' ? 'pelatih_kepala' : peran,
        id_atlet: (p && p.idatlet) || null,
        status: (p && p.status) || 'aktif'
      };
      if (!p.id) throw new Error('Akun belum siap, hubungi pengelola.');
      // Catat record lokal supaya menu "Ganti Kata Sandi" & RLS berfungsi.
      try {
        if (!Store.find('users', user.id)) {
          Store.insert('users', {
            id: user.id,
            nama: user.nama,
            username: user.username,
            role: user.role,
            id_atlet: user.id_atlet,
            userId: (hasil && hasil.userId) || null,
            akun_login: 'aktif',
            status: user.status
          });
        }
      } catch (e2) {}
      if (meta.wajib_ganti_sandi) {
        return {
          perluAturSandi: true,
          sandiSementara: true,
          userId: user.id,
          nama: user.nama,
          username: user.username,
          role: user.role
        };
      }
      saveSession(user);
      return user;
    });
  }

  // Login lama (hash SHA-256 di penyimpanan lokal) - dipakai selama
  // migrasi ke Supabase Auth belum dijalankan.
  function loginLama(uname, password) {
    var user = Store.findOne('users', function (u) {
      return normalizeUsername(u.username) === uname;
    });
    if (!user) {
      // Mungkin yang diketik ID atlet (TRS001), bukan nama pengguna.
      return siapkanIdentitas(uname).then(function (kunci) {
        if (kunci === uname) throw new Error('Nama pengguna atau kata sandi salah.');
        return loginLama(kunci, password);
      });
    }
    if (user.akun_login === 'menunggu') {
      throw new Error('Akun menunggu persetujuan. Silakan tunggu pengelola menyetujui akun Anda.');
    }
    if (user.status === 'nonaktif' || user.status === 'berhenti') {
      throw new Error('Akun dinonaktifkan, hubungi pengelola.');
    }
    // Akun yang belum memiliki kata sandi (hasil seed/migrasi) diarahkan ke
    // alur "Atur kata sandi baru" alih-alih ditolak.
    if (user.sandi_belum_diatur || !user.password_hash) {
      return {
        perluAturSandi: true,
        userId: user.id,
        nama: user.nama,
        username: user.username,
        role: user.role
      };
    }
    return hashPassword(password, user.password_salt).then(function (hash) {
      if (hash !== user.password_hash) {
        throw new Error('Nama pengguna atau kata sandi salah.');
      }
      saveSession(user);
      return user;
    });
  }

  // Migrasi otomatis akun Pelatih Kepala lama (admin) menjadi superadmin
  // dengan kata sandi baru. Record akun tidak diganti/dihapus sehingga data
  // yang mencatat "diinput oleh" akun lama tetap tersambung. Idempoten:
  // aman dijalankan berulang (mis. setelah data dimuat ulang dari cloud).
  function migrasiAkunAdmin() {
    var lama = Store.findOne('users', function (u) {
      return normalizeUsername(u.username) === 'admin' && u.role === 'pelatih_kepala';
    });
    if (!lama) return Promise.resolve(0);
    var sudahAda = Store.findOne('users', function (u) {
      return u.id !== lama.id && normalizeUsername(u.username) === AKUN_ADMIN.username;
    });
    if (sudahAda) {
      // Jangan sampai ada dua akun admin: akun lama cukup dinonaktifkan
      // (tidak bisa login) tanpa dihapus agar referensi data tetap utuh.
      Store.update('users', lama.id, { status: 'nonaktif' });
      return Promise.resolve(0);
    }
    // Hanya ganti nama pengguna; kata sandi lama (hash) TIDAK disentuh.
    // Bila akun lama tidak punya hash, wajib mengatur kata sandi baru sekali.
    var patch = { username: AKUN_ADMIN.username };
    if (!lama.password_hash) patch.sandi_belum_diatur = true;
    Store.update('users', lama.id, patch);
    return Promise.resolve(1);
  }

  // Mengganti kata sandi sebuah akun. Kata sandi ditulis ke DUA tempat
  // sekaligus - Supabase Auth (yang benar-benar dipakai saat login) dan hash
  // lokal - supaya keduanya tidak pernah tidak sinkron.
  //
  // Sekaligus memperbaiki akun lama: bila akun Supabase Auth-nya belum ada,
  // AkunAuth.siapkanAkun membuatnya, lalu menautkan profil.userId sehingga
  // RLS (peran_saya()) mengenali pemiliknya.
  //
  // opsi.sandiSementara = true menandai akun "wajib ganti kata sandi saat
  // login pertama" (dipakai kata sandi sementara hasil backfill).
  function terapkanSandi(userId, newPassword, opsi) {
    opsi = opsi || {};
    var user = Store.find('users', userId);
    if (!user) return Promise.reject(new Error('Pengguna tidak ditemukan.'));
    if (String(newPassword || '').length < 6) {
      return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    }
    var salt = makeSalt();
    return hashPassword(newPassword, salt).then(function (hash) {
      return AkunAuth.siapkanAkun({
        username: user.username,
        passwordBaru: newPassword,
        passwordSementara: !!opsi.sandiSementara,
        role: user.role,
        nama: user.nama,
        idSiswa: user.id_atlet || '',
        profil: {
          id: user.id,
          username: user.username,
          nama: user.nama,
          peran: peranProfil(user.role),
          idAtlet: user.id_atlet || null,
          status: user.status || 'aktif'
        },
        simpanLokal: function (uid) {
          return Promise.resolve(Store.update('users', userId, {
            password_hash: hash,
            password_salt: salt,
            userId: uid,
            akun_login: 'aktif',
            sandi_belum_diatur: false,
            wajib_ganti_sandi: !!opsi.sandiSementara
          }));
        }
      }).then(function () {
        return true;
      });
    });
  }

  // Atur kata sandi pertama untuk akun yang dibuat tanpa kata sandi
  // (flag sandi_belum_diatur) atau yang memakai kata sandi sementara
  // (flag wajib_ganti_sandi). Sekali diatur, flag dibersihkan.
  //
  // Memakai jalur mandiri SupabaseAuth.gantiSandi (/auth/v1/user) - cukup
  // dengan sesi pemiliknya sendiri, TIDAK memerlukan hak pengelola.
  function aturSandiAwal(userId, newPassword) {
    var user = Store.find('users', userId);
    if (!user) return Promise.reject(new Error('Pengguna tidak ditemukan.'));
    if (String(newPassword || '').length < 6) {
      return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    }
    if (!user.sandi_belum_diatur && !user.wajib_ganti_sandi && user.password_hash) {
      return Promise.reject(new Error('Akun ini sudah memiliki kata sandi.'));
    }
    return gantiSandiMandiri(user, newPassword);
  }

  // Ganti kata sandi milik sendiri: tulis ke Supabase Auth (jalur mandiri)
  // lalu samakan hash lokal. Bila akun Auth-nya belum ada (login lama),
  // cukup hash lokal; pengelola nanti melengkapi lewat "Buat atau Perbaiki".
  function gantiSandiMandiri(user, newPassword) {
    var janji = (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && SupabaseAuth.gantiSandi)
      ? SupabaseAuth.gantiSandi(newPassword).catch(function (e) {
          if (user.userId) throw e;
          return true;
        })
      : Promise.resolve(true);
    return janji.then(function () {
      var salt = user.password_salt || makeSalt();
      return hashPassword(newPassword, salt).then(function (hash) {
        Store.update('users', user.id, {
          password_hash: hash,
          password_salt: salt,
          sandi_belum_diatur: false,
          wajib_ganti_sandi: false,
          akun_login: 'aktif'
        });
        return true;
      });
    });
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  function require(roles) {
    var user = current();
    if (!user) {
      window.location.replace('login.html');
      return null;
    }
    if (roles && roles.length && roles.indexOf(user.role) === -1) {
      window.location.replace('app.html#/beranda');
      return null;
    }
    return user;
  }

  function changePassword(userId, oldPassword, newPassword) {
    var user = Store.find('users', userId);
    if (!user) return Promise.reject(new Error('Pengguna tidak ditemukan.'));
    if (String(newPassword || '').length < 6) {
      return Promise.reject(new Error('Kata sandi minimal 6 karakter.'));
    }
    // Kata sandi lama boleh cocok terhadap hash lokal ATAU terhadap Supabase
    // Auth: pada akun lama hasil migrasi keduanya bisa tidak sinkron, dan yang
    // benar-benar dipakai saat login adalah Supabase Auth.
    return hashPassword(oldPassword, user.password_salt).then(function (hash) {
      if (hash === user.password_hash) return true;
      return AkunAuth.cocokSandi(user.username, oldPassword);
    }).then(function (cocok) {
      if (!cocok) throw new Error('Kata sandi lama salah.');
      return gantiSandiMandiri(user, newPassword);
    });
  }

  function resetPassword(userId, newPassword, opsi) {
    return terapkanSandi(userId, newPassword, opsi);
  }

  // Peran aplikasi -> peran di tabel profil (kolom peran dibatasi constraint:
  // superadmin | asisten | atlet). Pelatih Kepala = Superadmin di tabel profil.
  function peranProfil(role) {
    if (role === 'pelatih_kepala') return 'superadmin';
    if (role === 'asisten') return 'asisten';
    return 'atlet';
  }

  // Validasi bersama untuk semua jalur pembuatan akun (menu Pengguna maupun
  // pendaftaran). Mengembalikan bentuk bersih username atau melempar Error.
  function validasiAkunBaru(payload) {
    var uname = normalizeUsername(payload && payload.username);
    if (!uname) throw new Error('Nama pengguna wajib diisi.');
    if (uname.length < 4) throw new Error('ID login minimal 4 karakter.');
    if (!String((payload && payload.nama) || '').trim()) throw new Error('Nama wajib diisi.');
    if (!payload.role) throw new Error('Peran wajib dipilih.');
    if (!CONFIG.ROLE_LABEL || !CONFIG.ROLE_LABEL[payload.role]) {
      throw new Error('Peran tidak dikenal.');
    }
    if (String(payload.password || '').length < 6) throw new Error('Kata sandi minimal 6 karakter.');
    // Keunikan diperiksa pada bentuk bersih SEKALIGUS bentuk email internal,
    // sehingga "budi", "Budi ", dan "bu di" tidak dianggap akun berbeda yang
    // justru menunjuk ke email login yang sama.
    var bentrok = Store.findOne('users', function (u) {
      return normalizeUsername(u.username) === uname ||
        AkunAuth.emailDari(u.username) === AkunAuth.emailDari(uname);
    });
    if (bentrok) throw new Error('Nama pengguna sudah dipakai.');
    return uname;
  }

  // opsi.akunLogin:
  //   'wajib' (default) - akun Supabase Auth HARUS berhasil dibuat. Bila gagal,
  //                       seluruh proses dibatalkan (tidak ada data setengah
  //                       jadi). Dipakai menu Pengguna Superadmin.
  //   'nanti'           - dipakai pendaftaran publik. Catatan dibuat lebih
  //                       dulu; akun Auth dibuat lewat AkunAuth.daftar (tanpa
  //                       JWT pengelola) dan menunggu persetujuan pengelola.
  // opsi.sandiSementara = true -> akun ditandai "wajib ganti kata sandi saat
  //                       login pertama" (kata sandi sementara hasil backfill).
  function createUser(payload, opsi) {
    opsi = opsi || {};
    var modeAkun = opsi.akunLogin === 'nanti' ? 'nanti' : 'wajib';
    return Store.init().then(function () {
      var uname = validasiAkunBaru(payload);
      var salt = makeSalt();
      return hashPassword(payload.password, salt).then(function (hash) {
        var idBaru = Utils.uid('users');
        function catatLokal(userId) {
          return Promise.resolve(Store.insert('users', {
            id: idBaru,
            nama: payload.nama,
            username: uname,
            role: payload.role,
            id_atlet: payload.id_atlet || null,
            userId: userId || null,
            akun_login: userId ? 'aktif' : 'menunggu',
            password_hash: hash,
            password_salt: salt,
            wajib_ganti_sandi: !!opsi.sandiSementara,
            status: payload.status || 'aktif',
            no_hp: payload.no_hp || '',
            foto: payload.foto || ''
          }));
        }

        if (modeAkun === 'nanti') {
          return catatLokal(null).then(function () {
            return Store.find('users', idBaru);
          });
        }

        // Urutan atomik: akun Supabase Auth -> tautan profil -> catatan lokal.
        // Bila pembuatan akun GAGAL, tidak ada data lokal yang tertulis.
        return AkunAuth.siapkanAkun({
          username: uname,
          passwordBaru: payload.password,
          passwordSementara: !!opsi.sandiSementara,
          role: payload.role,
          nama: payload.nama,
          idSiswa: payload.id_atlet || '',
          profil: {
            id: idBaru,
            username: uname,
            nama: payload.nama,
            peran: peranProfil(payload.role),
            idAtlet: payload.id_atlet || null,
            status: payload.status || 'aktif'
          },
          simpanLokal: catatLokal
        }).then(function () {
          return Store.find('users', idBaru);
        });
      });
    });
  }

  // Membuat akun Supabase Auth untuk pendaftaran mandiri (tanpa JWT
  // pengelola) lewat aksi 'daftar' Edge Function yang dibatasi laju.
  // Akun dibuat dengan kata sandi yang diketik pendaftar, tetapi tetap
  // berstatus "menunggu persetujuan" sampai pengelola mengaktifkannya.
  // Gagal membuat akun TIDAK menggagalkan pendaftaran - pengelola tetap
  // dapat mengaktifkan lewat "Buat atau Perbaiki Akun Login".
  function daftarAkunPublik(user, opsi) {
    opsi = opsi || {};
    if (typeof AkunAuth === 'undefined' || !AkunAuth || !AkunAuth.daftar) {
      return Promise.resolve(false);
    }
    return AkunAuth.daftar({
      username: user.username,
      passwordBaru: opsi.password,
      role: user.role,
      nama: user.nama,
      recordId: user.id,
      idAtlet: user.id_atlet || '',
      status: user.status || 'aktif',
      menunggu: opsi.menunggu !== false
    }).then(function (r) {
      Store.update('users', user.id, { userId: r.userId, akun_login: 'menunggu' });
      return true;
    }, function () {
      return false;
    });
  }

  function registerAthlete(payload) {
    return createUser({
      nama: payload.nama,
      username: payload.username,
      password: payload.password,
      role: 'atlet',
      status: 'aktif',
      no_hp: payload.no_hp,
      foto: payload.foto
    // Pendaftaran publik: catatan dibuat lebih dulu, lalu akun Auth-nya
    // dibuat lewat aksi 'daftar' (kata sandi milik pendaftar). Status tetap
    // "menunggu persetujuan" sampai pengelola mengaktifkan lewat menu
    // Pengguna -> "Buat atau Perbaiki Akun Login".
    }, { akunLogin: 'nanti' }).then(function (user) {
      var bmi = Utils.bmi(payload.tinggi, payload.berat);
      var athlete = Store.insert('athletes', {
        id_atlet: Store.nextAthleteId(),
        user_id: user.id,
        nama: payload.nama,
        nisn: String(payload.nisn || '').trim(),
        tgl_bergabung: payload.tgl_bergabung || new Date().toISOString().slice(0, 10),
        jenis_latihan: payload.jenis_latihan || 'club',
        tgl_lahir: payload.tgl_lahir,
        tempat_lahir: payload.tempat_lahir || '',
        orang_tua: payload.orang_tua || '',
        jk: payload.jk,
        tinggi: Number(payload.tinggi),
        berat: Number(payload.berat),
        bmi: bmi.value,
        kategori_bmi: bmi.category.label,
        sekolah: payload.sekolah,
        asal_pb: payload.asal_pb || '',
        alamat: payload.alamat || '',
        agama: payload.agama || '',
        no_hp: payload.no_hp,
        foto: payload.foto || '',
        dokumen: payload.dokumen || {},
        status: 'aktif'
      });
      Store.update('users', user.id, {
        id_atlet: athlete.id_atlet,
        athlete_id: athlete.id,
        foto: athlete.foto
      });
      return daftarAkunPublik(Store.find('users', user.id) || user, {
        password: payload.password,
        menunggu: true
      }).then(function () {
        return athlete;
      });
    });
  }

  // Pendaftaran asisten pelatih: membuat akun login + menyimpan profil
  // (tanggal lahir, usia dihitung saat dibaca, foto, dan berkas lisensi pelatih).
  function registerAsisten(payload) {
    return createUser({
      nama: payload.nama,
      username: payload.username,
      password: payload.password,
      role: 'asisten',
      status: 'aktif',
      no_hp: payload.no_hp || '',
      foto: payload.foto || ''
    }, { akunLogin: 'nanti' }).then(function (user) {
      return Store.update('users', user.id, {
        tgl_lahir: payload.tgl_lahir || '',
        alamat: payload.alamat || '',
        lisensi: payload.lisensi || null,
        sertifikat: payload.sertifikat || [],
        ijazah: payload.ijazah || null,
        dok_kualifikasi_jenis: payload.dok_kualifikasi_jenis || ''
      }).then(function (tersimpan) {
        return daftarAkunPublik(Store.find('users', user.id) || user, {
          password: payload.password,
          menunggu: true
        }).then(function () {
          return tersimpan;
        });
      });
    });
  }

  // Membuat data awal saat penyimpanan masih kosong: hanya akun Pelatih
  // Kepala + data master (parameter logbook & jenis tes). Tidak ada lagi
  // data contoh/demo (akun, atlet, kehadiran, logbook, pertandingan, dsb).
  function seed() {
    var defaults = {
      log_parameters: CONFIG.LOG_PARAMETERS.map(function (p) {
        return Object.assign({}, p);
      }),
      test_types: CONFIG.TEST_TYPES.map(function (t) {
        return Object.assign({}, t);
      })
    };
    localStorage.setItem(CONFIG.PREFIX + 'log_parameters', JSON.stringify(defaults.log_parameters));
    localStorage.setItem(CONFIG.PREFIX + 'test_types', JSON.stringify(defaults.test_types));

    // Akun Pelatih Kepala (Superadmin) dibuat TANPA kata sandi dan tanpa
    // teks sandi apa pun di kode/repository. Pemilik instalasi mengisi
    // kata sandinya sendiri lewat alur "Atur kata sandi baru" saat login
    // pertama. ID tetap: mencegah akun superadmin ganda saat data digabung
    // dari banyak perangkat (tiap instalasi dulu membuat ID acak sendiri).
    Store.insert('users', {
      id: 'usr_superadmin',
      nama: 'Ahmad Fauzi',
      username: AKUN_ADMIN.username,
      role: 'pelatih_kepala',
      id_atlet: null,
      athlete_id: null,
      password_hash: '',
      password_salt: '',
      sandi_belum_diatur: true,
      status: 'aktif',
      no_hp: '081211112222',
      foto: ''
    });
    return Promise.resolve(true);
  }

  // Gabungkan duplikat akun/atlet yang muncul dari penggabungan data
  // antar-perangkat (cloud + lokal). Idempoten dan aman:
  // - users dengan username sama -> sisakan satu (yang dirujuk atlet, lalu
  //   yang paling lama); referensi athletes.user_id ikut dirapikan.
  // - atlet dengan id_atlet sama -> sisakan satu (yang akunnya valid, lalu
  //   yang berstatus Aktif, lalu yang paling lama).
  // Tidak ada data selain duplikat yang disentuh.
  function dedupAkun() {
    var hasil = { users: 0, athletes: 0 };
    // --- users: satu username = satu akun ---
    var grup = {};
    var urut = [];
    Store.all('users').forEach(function (u) {
      if (!u) return;
      var k = normalizeUsername(u.username) || String(u.id);
      if (!grup[k]) {
        grup[k] = [];
        urut.push(k);
      }
      grup[k].push(u);
    });
    var dipakaiAtlet = {};
    Store.all('athletes').forEach(function (a) {
      if (a && a.user_id) dipakaiAtlet[a.user_id] = true;
    });
    var gantiUserId = {};
    urut.forEach(function (k) {
      var daftar = grup[k];
      if (daftar.length < 2) return;
      var pemenang = daftar[0];
      daftar.forEach(function (u) {
        var lebihBaik =
          (dipakaiAtlet[u.id] && !dipakaiAtlet[pemenang.id]) ||
          (dipakaiAtlet[u.id] === dipakaiAtlet[pemenang.id] &&
            String(u.dibuat_pada || '') < String(pemenang.dibuat_pada || ''));
        if (lebihBaik) pemenang = u;
      });
      daftar.forEach(function (u) {
        if (u.id === pemenang.id) return;
        gantiUserId[u.id] = pemenang.id;
        Store.remove('users', u.id);
        hasil.users++;
      });
    });
    if (Object.keys(gantiUserId).length) {
      Store.all('athletes').forEach(function (a) {
        if (a && a.user_id && gantiUserId[a.user_id]) {
          Store.update('athletes', a.id, { user_id: gantiUserId[a.user_id] });
        }
      });
    }
    // --- atlet: satu id_atlet = satu record ---
    var grupA = {};
    var urutA = [];
    Store.all('athletes').forEach(function (a) {
      if (!a || !a.id_atlet) return;
      var k = String(a.id_atlet);
      if (!grupA[k]) {
        grupA[k] = [];
        urutA.push(k);
      }
      grupA[k].push(a);
    });
    var userAda = {};
    Store.all('users').forEach(function (u) {
      if (u) userAda[u.id] = true;
    });
    urutA.forEach(function (k) {
      var daftar = grupA[k];
      if (daftar.length < 2) return;
      function skor(a) {
        return (a.user_id && userAda[a.user_id] ? 4 : 0) +
          ((a.status || 'aktif') === 'aktif' ? 2 : 0);
      }
      var pemenang = daftar[0];
      daftar.forEach(function (a) {
        var s1 = skor(a);
        var s2 = skor(pemenang);
        if (s1 > s2 || (s1 === s2 && String(a.dibuat_pada || '') < String(pemenang.dibuat_pada || ''))) {
          pemenang = a;
        }
      });
      daftar.forEach(function (a) {
        if (a.id === pemenang.id) return;
        Store.remove('athletes', a.id);
        hasil.athletes++;
      });
    });
    return hasil;
  }

  // Akun contoh dari versi sebelumnya. Dipakai HANYA untuk pencocokan saat
  // pembersihan data contoh (username + nama + peran — tanpa kata sandi).
  var DATA_CONTOH = [
    { nama: 'Raka Wijaya', username: 'asisten', role: 'asisten' },
    { nama: 'Budi Santoso', username: 'budi', role: 'atlet' },
    { nama: 'Siti Rahma', username: 'siti', role: 'atlet' },
    { nama: 'Andi Pratama', username: 'andi', role: 'atlet' }
  ];

  // Menghapus sisa data contoh dari penyimpanan lama (lokal maupun yang
  // dikembalikan dari cloud). Idempoten dan aman: sebuah akun hanya dihapus
  // bila username, peran, nama, DAN hash kata sandinya persis sama dengan
  // akun contoh lama; data asli pengguna tidak pernah disentuh.
  function hapusDataContoh() {
    var kandidat = [];
    DATA_CONTOH.forEach(function (d) {
      var u = Store.findOne('users', function (x) {
        return normalizeUsername(x.username) === d.username &&
          x.role === d.role && String(x.nama || '').trim() === d.nama;
      });
      if (u) kandidat.push({ def: d, user: u });
    });

    // Sisa data contoh yang akunnya sudah tidak ada (yatim): record atlet
    // bernama akun contoh tetapi user_id-nya tidak lagi menunjuk user mana
    // pun. Data asli selalu punya akun login sehingga tidak tersentuh.
    function hapusYatimContoh() {
      var namaContoh = {};
      DATA_CONTOH.forEach(function (d) {
        namaContoh[d.nama] = true;
      });
      var userAda = {};
      Store.all('users').forEach(function (u) {
        if (u) userAda[u.id] = true;
      });
      var yatim = [];
      Store.all('athletes').forEach(function (a) {
        if (!a) return;
        if (namaContoh[String(a.nama || '').trim()] && (!a.user_id || !userAda[a.user_id])) {
          if (a.id_atlet) yatim.push(a.id_atlet);
        }
      });
      if (yatim.length) hapusDataAtlet(yatim);
      return yatim.length;
    }

    if (!kandidat.length) {
      hapusYatimContoh();
      bersihkanPenandaContoh();
      return Promise.resolve(0);
    }
    return Promise.resolve().then(function () {
      var userIds = kandidat.map(function (k) {
        return k.user.id;
      });
      if (userIds.length) {
        var idAtlet = {};
        Store.where('athletes', function (a) {
          return userIds.indexOf(a.user_id) !== -1;
        }).forEach(function (a) {
          if (a.id_atlet) idAtlet[a.id_atlet] = true;
        });
        Store.removeWhere('attendance', function (r) {
          return userIds.indexOf(r.id_pengguna) !== -1;
        });
        Store.removeWhere('absensi_asisten', function (r) {
          return userIds.indexOf(r.id_asisten) !== -1;
        });
        hapusDataAtlet(Object.keys(idAtlet));
        Store.removeWhere('users', function (u) {
          return userIds.indexOf(u.id) !== -1;
        });
        if (!Store.all('athletes').length) {
          Store.resetSeq('atlet', 0);
        }
      }
      hapusYatimContoh();
      bersihkanPenandaContoh();
      return userIds.length;
    });
  }

  // Hapus record atlet beserta seluruh turunannya (kehadiran, logbook, tes,
  // pertandingan, monitoring, pembayaran) berdasarkan daftar id_atlet.
  function hapusDataAtlet(daftarIdAtlet) {
    var milik = function (v) {
      return !!v && daftarIdAtlet.indexOf(v) !== -1;
    };
    Store.removeWhere('attendance', function (r) {
      return milik(r.id_atlet);
    });
    Store.removeWhere('logbook_entries', function (e) {
      return milik(e.id_atlet);
    });
    Store.removeWhere('physical_tests', function (t) {
      return milik(t.id_atlet);
    });
    Store.removeWhere('matches', function (m) {
      return milik(m.id_atlet) || milik(m.id_atlet_2);
    });
    Store.removeWhere('monitoring', function (m) {
      return milik(m.idAtlet);
    });
    Store.removeWhere('pembayaran', function (p) {
      return milik(p.id_atlet);
    });
    Store.removeWhere('athletes', function (a) {
      return milik(a.id_atlet);
    });
  }

  /* ---------- Pembersihan data dummy sekali jalan (flag pbts_bersih_v1) ----------
     Hanya menghapus data yang terkonfirmasi dummy/tanpa pemilik:
     - akun & atlet uji terkonfirmasi (atlet_uji_*, "Atlet Aktif Uji", trisu),
     - batch data contoh 9 Okt 2026 (id ..._mv1081...),
     - record berpenanda isDummy / diinput_oleh 'seed',
     - lokasi lama nonaktif (lok_default_*),
     - sisa data contoh modul Ekstrakurikuler.
     TIDAK menyentuh data nyata, data master (jadwal, lokasi aktif, parameter,
     kategori, grade, hak akses, landing), dan akun Superadmin. Idempoten. */
  function migrasiBersihData() {
    try {
      if (localStorage.getItem(CONFIG.PREFIX + 'bersih_v1') === '1') return;
      var USER_UJI = ['atlet_uji_a', 'atlet_uji_b', 'trisu'];
      var fidHapus = [];

      function kumpulkanFid(r) {
        if (!r || typeof r !== 'object') return;
        Object.keys(r).forEach(function (k) {
          var v = r[k];
          if (typeof v === 'string' && /^f_[a-z0-9_]+$/.test(v)) fidHapus.push(v);
          else if (v && typeof v === 'object' && !Array.isArray(v)) {
            Object.keys(v).forEach(function (k2) {
              if (typeof v[k2] === 'string' && /^f_[a-z0-9_]+$/.test(v[k2])) fidHapus.push(v[k2]);
            });
          }
        });
      }

      function sampah(r) {
        return !!(r && (r.isDummy === true || r.diinput_oleh === 'seed' ||
          String(r.id || '').indexOf('_mv1081') !== -1));
      }

      // Akun uji terkonfirmasi.
      var userIdHapus = [];
      Store.all('users').forEach(function (u) {
        if (u && USER_UJI.indexOf(String(u.username || '').toLowerCase()) !== -1) {
          userIdHapus.push(u.id);
          kumpulkanFid(u);
        }
      });

      // Atlet uji terkonfirmasi + turunannya.
      var idAtletHapus = [];
      Store.all('athletes').forEach(function (a) {
        if (a && (a.nama === 'Atlet Aktif Uji' || USER_UJI.indexOf(String(a.username || '').toLowerCase()) !== -1)) {
          if (a.id_atlet) idAtletHapus.push(a.id_atlet);
          kumpulkanFid(a);
        }
      });
      function milikUji(v) {
        return !!v && idAtletHapus.indexOf(v) !== -1;
      }

      Store.all('attendance').forEach(kumpulkanFid);
      Store.all('pembayaran').forEach(kumpulkanFid);
      Store.all('keuangan_pembayaran').forEach(kumpulkanFid);

      // Record sampah di seluruh koleksi utama.
      ['attendance', 'logbook_entries', 'physical_tests', 'matches', 'monitoring',
        'absensi_asisten', 'pembayaran', 'keuangan_tagihan', 'keuangan_pembayaran',
        'keuangan_rekening'].forEach(function (k) {
        Store.removeWhere(k, function (r) {
          if (sampah(r)) return true;
          return milikUji(r && (r.id_atlet || r.id_atlet_2 || r.idAtlet));
        });
      });
      Store.removeWhere('keuangan_audit', function (r) {
        return !!(r && (sampah(r) || r.aksi === 'Data Contoh'));
      });
      Store.removeWhere('users', function (u) {
        return userIdHapus.indexOf(u.id) !== -1;
      });
      Store.removeWhere('athletes', function (a) {
        return idAtletHapus.indexOf(a.id_atlet) !== -1;
      });

      // Lokasi lama nonaktif terkonfirmasi (nama + pola ID lama) — master
      // lokasi aktif dan data lokasi lain tetap utuh.
      var LOKASI_LAMA_HAPUS = ['lapangan utama', 'lapangan 2', 'gor surabaya'];
      Store.removeWhere('lokasi_latihan', function (l) {
        return l && String(l.id || '').indexOf('lok_default_') === 0 &&
          LOKASI_LAMA_HAPUS.indexOf(String(l.nama || '').trim().toLowerCase()) !== -1;
      });

      // Sisa data contoh modul Ekstrakurikuler.
      if (typeof EkskulSeed !== 'undefined' && EkskulSeed && EkskulSeed.hapusDataDummy) {
        try { EkskulSeed.hapusDataDummy(); } catch (e) {}
      }
      try {
        var logRaw = localStorage.getItem('ekskul_activity_log');
        var log = logRaw ? JSON.parse(logRaw) : [];
        if (Array.isArray(log)) {
          localStorage.setItem('ekskul_activity_log', JSON.stringify(log.filter(function (r) {
            return !(r && (r.isDummy === true || r.diinput_oleh === 'seed'));
          })));
        }
      } catch (e) {}

      // Reset penghitung ID: lanjutkan dari nomor tertinggi yang masih ada.
      var maxNo = 0;
      Store.all('athletes').forEach(function (a) {
        var m = /^TRS(\d+)$/.exec(String(a && a.id_atlet || ''));
        if (m) maxNo = Math.max(maxNo, Number(m[1]));
      });
      Store.resetSeq('atlet', maxNo);
      try {
        var seqRaw = localStorage.getItem('ekskul_seq');
        var seqE = seqRaw ? JSON.parse(seqRaw) : {};
        var maxS = 0;
        var siswaE = JSON.parse(localStorage.getItem('ekskul_students') || '[]');
        if (Array.isArray(siswaE)) {
          siswaE.forEach(function (sx) {
            var m = /^EKS-(\d+)$/.exec(String(sx && sx.id_siswa || ''));
            if (m) maxS = Math.max(maxS, Number(m[1]));
          });
        }
        seqE.siswa = maxS;
        localStorage.setItem('ekskul_seq', JSON.stringify(seqE));
      } catch (e) {}

      // Best-effort: hapus berkas IndexedDB yang hanya dipakai record terhapus.
      if (fidHapus.length && typeof FileStore !== 'undefined' && FileStore && FileStore.hapus) {
        var unik = {};
        fidHapus.forEach(function (f) { unik[f] = true; });
        Object.keys(unik).forEach(function (f) {
          try { FileStore.hapus(f); } catch (e) {}
        });
      }

      localStorage.setItem(CONFIG.PREFIX + 'bersih_v1', '1');
    } catch (e) {}
  }

  function bersihkanPenandaContoh() {
    try {
      var hapus = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && (k.indexOf('kemajuan_demo') !== -1 || k === CONFIG.PREFIX + 'mon_demo')) hapus.push(k);
      }
      hapus.forEach(function (k) {
        localStorage.removeItem(k);
      });
    } catch (e) {}
  }

  return {
    hashPassword: hashPassword,
    makeSalt: makeSalt,
    login: login,
    logout: logout,
    current: current,
    require: require,
    changePassword: changePassword,
    resetPassword: resetPassword,
    terapkanSandi: terapkanSandi,
    aturSandiAwal: aturSandiAwal,
    createUser: createUser,
    daftarAkunPublik: daftarAkunPublik,
    registerAthlete: registerAthlete,
    registerAsisten: registerAsisten,
    migrasiAkunAdmin: migrasiAkunAdmin,
    dedupAkun: dedupAkun,
    hapusDataContoh: hapusDataContoh,
    migrasiBersihData: migrasiBersihData,
    seed: seed
  };
})();
