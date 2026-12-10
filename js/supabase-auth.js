/* ======================================================================
   SupabaseAuth - login aplikasi memakai Supabase Auth.

   Nama pengguna aplikasi dipetakan ke email internal:
       budi  ->  budi@pbtrisula.local
   (tidak pernah dikirim ke email sungguhan; hanya format internal Supabase)

   Sesi disimpan di localStorage sebagai token JWT (access_token +
   refresh_token) lalu disertakan di setiap permintaan REST, sehingga
   Row Level Security dapat membedakan Superadmin / Asisten / Atlet /
   Sekolah / Guru / Siswa / Pelatih Ekskul.

   Bila Supabase Auth belum diisi (belum menjalankan tools/migrasi-auth.js),
   modul ini mengembalikan gagal dan aplikasi jatuh ke login lama.
   ====================================================================== */
var SupabaseAuth = (function () {

  var KEY = 'pbts_auth';
  var BATAS = 60 * 1000; // perbarui token bila tersisa < 60 detik

  function konfig() {
    if (typeof window !== 'undefined' && window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url) {
      return {
        url: String(window.SUPABASE_CONFIG.url).replace(/\/+$/, ''),
        anonKey: window.SUPABASE_CONFIG.anonKey || ''
      };
    }
    if (typeof Cloud !== 'undefined' && Cloud && Cloud.KONFIG) {
      return { url: String(Cloud.KONFIG.url || '').replace(/\/+$/, ''), anonKey: Cloud.KONFIG.anonKey || '' };
    }
    return null;
  }

  // HARUS sama dengan js/akun-auth.js -> emailDari() dan
  // supabase/functions/admin-manage-user -> emailDari(). Bila modul
  // AkunAuth sudah termuat, gunakan itu sebagai satu-satunya sumber.
  function emailDari(username) {
    if (typeof AkunAuth !== 'undefined' && AkunAuth && typeof AkunAuth.emailDari === 'function') {
      return AkunAuth.emailDari(username);
    }
    return String(username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') + '@pbtrisula.local';
  }

  // Pesan kegagalan login dalam Bahasa Indonesia (Langkah 4). Supabase
  // sengaja menyamakan pesan untuk "tidak terdaftar" dan "sandi salah" -
  // kita ikut menyamakannya agar tidak membocorkan keberadaan akun.
  function pesanLogin(e) {
    var pesan = String((e && e.message) || '');
    var status = e && e.status;
    if (/network|fetch failed|failed to fetch|load failed/i.test(pesan)) {
      return 'Tidak dapat terhubung, coba lagi.';
    }
    if (status === 429 || /rate|too many/i.test(pesan)) {
      return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
    }
    if (status >= 500) {
      return 'Tidak dapat terhubung, coba lagi.';
    }
    return 'Nama pengguna atau kata sandi salah.';
  }

  function simpan(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
    return s;
  }

  function sesi() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      return (s && s.access_token) ? s : null;
    } catch (e) { return null; }
  }

  function hapus() {
    try { localStorage.removeItem(KEY); } catch (e) {}
  }

  function panggil(api, opsi) {
    var k = konfig();
    if (!k) return Promise.reject(new Error('Konfigurasi Supabase belum tersedia.'));
    opsi = opsi || {};
    var h = {
      'apikey': k.anonKey || '',
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + (opsi.token || k.anonKey || '')
    };
    if (opsi.header) {
      for (var kk in opsi.header) h[kk] = opsi.header[kk];
    }
    return fetch(k.url + api, {
      method: opsi.method || 'POST',
      headers: h,
      body: opsi.body ? (typeof opsi.body === 'string' ? opsi.body : JSON.stringify(opsi.body)) : undefined
    }).then(function (res) {
      return res.text().then(function (teks) {
        var j = null;
        try { j = JSON.parse(teks); } catch (e) { j = teks; }
        return { ok: res.ok, status: res.status, data: j };
      });
    });
  }

  // Perbarui access_token memakai refresh_token bila hampir kedaluwarsa.
  function segarkan() {
    var s = sesi();
    if (!s) return Promise.resolve(null);
    var sisa = Number(s.expires_at || 0) - Date.now();
    if (s.access_token && sisa > BATAS) return Promise.resolve(s.access_token);
    if (!s.refresh_token) return Promise.resolve(s.access_token || null);
    return panggil('/auth/v1/token?grant_type=refresh_token', {
      body: { refresh_token: s.refresh_token }
    }).then(function (r) {
      if (!r.ok) { hapus(); return null; }
      simpan({
        access_token: r.data.access_token,
        refresh_token: r.data.refresh_token,
        expires_at: Date.now() + Number(r.data.expires_in || 3600) * 1000,
        user: r.data.user || s.user
      });
      return r.data.access_token;
    }, function () { return s.access_token || null; });
  }

  // Token yang boleh disertakan pada permintaan REST. Bila belum login,
  // kembalikan null supaya pemanggil memakai anon key seperti biasa.
  function token() {
    var s = sesi();
    return s ? s.access_token : null;
  }

  function sudahLogin() { return !!sesi(); }

  // Login: username + kata sandi -> JWT.
  function login(username, password) {
    var email = emailDari(username);
    return panggil('/auth/v1/token?grant_type=password', {
      body: { email: email, password: String(password || '') }
    }).then(function (r) {
      if (!r.ok) {
        // Pesan asli Supabase (berbahasa Inggris) TIDAK ditampilkan apa
        // adanya - diganti pesan Indonesia yang tidak membocorkan apakah
        // akunnya terdaftar (Langkah 4).
        var e = new Error(pesanLogin({ message: (r.data && (r.data.error_description || r.data.msg || r.data.message)) || '', status: r.status }));
        e.status = r.status;
        e.kode = r.status === 400 || r.status === 401 ? 'sandi-salah' : 'galat';
        throw e;
      }
      var pengguna = r.data.user || null;
      simpan({
        access_token: r.data.access_token,
        refresh_token: r.data.refresh_token,
        expires_at: Date.now() + Number(r.data.expires_in || 3600) * 1000,
        user: pengguna
      });
      return {
        userId: pengguna && pengguna.id,
        email: email,
        username: String(username || '').trim().toLowerCase(),
        meta: (pengguna && pengguna.user_metadata) || {}
      };
    }, function (e) {
      // Galat jaringan / CORS - bukan salah kata sandi.
      throw new Error(pesanLogin(e));
    });
  }

  // Ganti kata sandi milik sendiri (dipakai menu "Ganti Kata Sandi" dan
  // alur "wajib ganti kata sandi saat login pertama"). Sekaligus membersihkan
  // penanda wajib_ganti_sandi di metadata akun.
  function gantiSandi(passwordBaru) {
    return segarkan().then(function (t) {
      if (!t) return Promise.reject(new Error('Sesi login tidak valid. Silakan masuk kembali.'));
      return panggil('/auth/v1/user', {
        method: 'PUT',
        token: t,
        body: {
          password: String(passwordBaru || ''),
          data: { wajib_ganti_sandi: false }
        }
      }).then(function (r) {
        if (!r.ok) {
          throw new Error((r.data && (r.data.msg || r.data.message)) || 'Gagal mengganti kata sandi.');
        }
        return true;
      });
    });
  }

  function logout() {
    var s = sesi();
    if (s && s.access_token) {
      panggil('/auth/v1/logout', { method: 'POST', token: s.access_token }).then(function () {}, function () {});
    }
    hapus();
    return Promise.resolve(true);
  }

  // Ambil baris profil milik pengguna yang SEDANG LOGIN.
  //
  // PENTING: disaring berdasarkan user id milik sesi sendiri. Tanpa filter
  // ini, Superadmin/Asisten (yang memang boleh membaca profil orang lain)
  // akan menerima baris pertama yang kebetulan ada - bisa jadi akun orang
  // lain sehingga identitas dan perannya tertukar.
  var janjiProfil = null;
  function profilSaya() {
    if (janjiProfil) return janjiProfil;
    janjiProfil = segarkan().then(function (t) {
      if (!t) return null;
      var s = sesi();
      var uid = (s && s.user && s.user.id) ? String(s.user.id) : '';
      if (!uid) return null;
      return panggil('/rest/v1/profil?select=id,username,nama,peran,idatlet,status&limit=1&userid=eq.' + encodeURIComponent(uid), {
        method: 'GET', token: t
      }).then(function (r) {
        if (!r.ok || !r.data || !r.data.length) return null;
        var p = r.data[0];
        // Pastikan memang profil miliknya sendiri.
        return (p && String(p.id || '') && p.username) ? p : null;
      }, function () { return null; });
    });
    return janjiProfil;
  }

  // Sesi yang sedang berlaku (untuk ditampilkan di Profil).
  function info() {
    var s = sesi();
    return s ? { userId: s.user && s.user.id, email: s.user && s.user.email, expires_at: s.expires_at } : null;
  }

  return {
    emailDari: emailDari,
    pesanLogin: pesanLogin,
    login: login,
    logout: logout,
    token: token,
    segarkan: segarkan,
    gantiSandi: gantiSandi,
    sudahLogin: sudahLogin,
    profilSaya: profilSaya,
    sesi: sesi,
    info: info
  };
})();
