/* ======================================================================
   EkskulAkun - pengelolaan akun login modul Ekstrakurikuler.

   Semua pembuatan/perubahan akun Supabase Auth dilakukan LEWAT Edge
   Function (supabase/functions/admin-manage-user) di sisi server.
   Klien TIDAK PERNAH memegang kunci service_role, dan TIDAK PERNAH
   mencatat kata sandi apa pun.

   Dipakai oleh menu Pengguna (Superadmin & Pelatih sesuai hak).
   ====================================================================== */
var EkskulAkun = (function () {

  function konfig() {
    if (typeof window !== 'undefined' && window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url) {
      return { url: String(window.SUPABASE_CONFIG.url).replace(/\/+$/, '') };
    }
    if (typeof Cloud !== 'undefined' && Cloud && Cloud.KONFIG) {
      return { url: String(Cloud.KONFIG.url || '').replace(/\/+$/, '') };
    }
    return null;
  }

  function token() {
    try {
      if (typeof SupabaseAuth !== 'undefined' && SupabaseAuth && SupabaseAuth.token) {
        return SupabaseAuth.token() || '';
      }
    } catch (e) {}
    return '';
  }

  // Kirim permintaan ke Edge Function admin-manage-user.
  function kirim(aksi, data) {
    var k = konfig();
    if (!k) return Promise.reject(new Error('Konfigurasi Supabase belum tersedia.'));
    var jwt = token();
    if (!jwt) return Promise.reject(new Error('Anda harus login terlebih dahulu.'));
    return fetch(k.url + '/functions/v1/admin-manage-user', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + jwt,
        'Content-Type': 'application/json',
        'apikey': (typeof SupabaseAuth !== 'undefined' && window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.anonKey) || ''
      },
      body: JSON.stringify(Object.assign({ aksi: aksi }, data || {}))
    }).then(function (res) {
      return res.text().then(function (teks) {
        var j = null;
        try { j = JSON.parse(teks); } catch (e) { j = { galat: teks.slice(0, 160) }; }
        return { ok: res.ok, status: res.status, data: j };
      });
    });
  }

  function pesanDari(hasil) {
    return (hasil && hasil.data && (hasil.data.galat || hasil.data.message)) || 'Terjadi kesalahan.';
  }

  // ---- API publik ---------------------------------------------------
  function buatAkun(d) {
    return kirim('buat', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  function gantiSandi(d) {
    return kirim('ubah-sandi', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  function setStatus(d) {
    return kirim(d.aktif ? 'unban' : 'ban', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  function ubahUsername(d) {
    return kirim('ubah-username', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
  }

  function hapus(d) {
    return kirim('hapus', d).then(function (r) {
      if (!r.ok) throw new Error(pesanDari(r));
      return r.data;
    });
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

  return {
    buatAkun: buatAkun,
    gantiSandi: gantiSandi,
    setStatus: setStatus,
    ubahUsername: ubahUsername,
    hapus: hapus,
    sandiSementara: sandiSementara
  };
})();
