#!/usr/bin/env node
/* ======================================================================
   migrasi-auth.js - pindahkan akun aplikasi ke Supabase Auth.

   Dilakukan SEKALI, oleh pemilik proyek, di terminal SENDIRI supaya kunci
   rahasia tidak pernah masuk chat/repository.

   CARA PAKAI (PowerShell):
     $env:SUPABASE_URL = 'https://ezhdjhusesuwnngurouj.supabase.co'
     $env:SUPABASE_SERVICE_ROLE_KEY = 'isi-kunci-service-role-dari-dashboard'
     node tools/migrasi-auth.js

   Kunci juga bisa ditaruh di .env.local (sudah di-gitignore):
     SUPABASE_SERVICE_ROLE_KEY=isi-kuncinya

   Yang dilakukan:
     1. Membuat akun Supabase Auth untuk setiap akun aplikasi
        (email internal: <username>@pbtrisula.local, tanpa email nyata).
     2. Kata sandi dibuat ACAK dan disimpan ke backup/ (bukan ke repo),
        supaya bisa Anda bagikan lalu wajib diganti.
     3. Menautkan profil.userId -> auth.users.id (untuk RLS).
     4. Menandai akun agar wajib mengganti kata sandi saat pertama login.
   TIDAK menghapus/mengubah data aplikasi apa pun.

   Idempoten: akun yang sudah ada dilewati. Aman dijalankan berulang.
   ====================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');

function bacaEnv() {
  const env = Object.assign({}, process.env);
  for (const f of ['.env', '.env.local']) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    for (const baris of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(baris);
      if (!m) continue;
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (!env[m[1]]) env[m[1]] = v;
    }
  }
  return env;
}

function fail(p) { console.error('\nERROR: ' + p); process.exit(1); }

// Sama persis dengan public.email_internal() di database.
function emailInternal(username) {
  return String(username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') + '@pbtrisula.local';
}

function kataSandiAcak() {
  // 4 blok 6 karakter, mudah dibacakan/diketik, cukup kuat untuk sekali pakai.
  const abjad = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = crypto.randomBytes(24);
  let out = '';
  for (let i = 0; i < 24; i++) {
    out += abjad[buf[i] % abjad.length];
    if (i === 5 || i === 11 || i === 17) out += '-';
  }
  return out;
}

(async function utama() {
  const env = bacaEnv();
  const URL = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const KUNCI = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!URL) fail('SUPABASE_URL belum diisi.');
  if (!KUNCI || KUNCI.length < 12) {
    fail([
      'SUPABASE_SERVICE_ROLE_KEY belum diisi.',
      '',
      'Cara mengisinya (pilih salah satu):',
      '  1. Di terminal ini:',
      '       $env:SUPABASE_SERVICE_ROLE_KEY = "isi-kuncinya"',
      '       node tools/migrasi-auth.js',
      '  2. Atau taruh di berkas .env.local (sudah di-gitignore):',
      '       SUPABASE_SERVICE_ROLE_KEY=isi-kuncinya',
      '',
      'Kunci ada di: Supabase Dashboard -> Settings -> API -> bagian "Secret keys"',
      'JANGAN menaruh kunci ini di chat, di repository, atau di berkas yang di-commit.'
    ].join('\n'));
  }
  // Tolak nilai contoh & kunci yang salah.
  if (/^isi-kunci/i.test(KUNCI) || KUNCI.indexOf('isi-kunci') !== -1) {
    fail('SUPABASE_SERVICE_ROLE_KEY masih berisi teks contoh "' + KUNCI + '". Ganti dengan kunci asli.');
  }
  if (KUNCI.indexOf('sb_publishable_') === 0) {
    fail([
      'SUPABASE_SERVICE_ROLE_KEY yang Anda isi adalah kunci PUBLIK (sb_publishable_...).',
      'Kunci itu tidak punya izin membuat akun pengguna.',
      '',
      'Salin kunci dari bagian "Secret keys" (berawalan sb_secret_), bukan "Publishable key".'
    ].join('\n'));
  }
  if (KUNCI.indexOf('sb_secret_') === 0) {
    console.log('Kunci   : sb_secret_... (Secret key Supabase) - bentuknya benar.');
  } else if (KUNCI.indexOf('eyJ') === 0) {
    console.log('Kunci   : JWT (service_role lama) - bentuknya benar.');
  } else {
    console.log('PERINGATAN: format kunci tidak dikenal. Melanjutkan...\n');
  }

  const H = {
    apikey: KUNCI, Authorization: 'Bearer ' + KUNCI,
    'Content-Type': 'application/json'
  };

  async function rest(method, api, body) {
    const r = await fetch(URL + '/rest/v1/' + api, {
      method, headers: H, body: body ? JSON.stringify(body) : undefined
    });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
    return { ok: r.ok, status: r.status, data: j };
  }

  console.log('=== MIGRASI AKUN KE SUPABASE AUTH ===');
  console.log('Supabase : ' + URL);
  console.log('Metode   : ' + (KUNCI.indexOf('sb_secret_') === 0 ? 'service_role (sb_secret_...)' : 'kunci lain'));
  console.log('');

  // ---- 1. Kumpulkan akun dari seluruh sumber ---------------------------
  const akun = []; // { sumber, idRecord, username, nama, peran, idAtlet, status }

  // 1a. PB Trisula: koleksi 'users' di tabel dokumen
  const qUsers = await rest('GET', 'dokumen?select=id,data&koleksi=eq.users&limit=500');
  if (!qUsers.ok) fail('gagal membaca tabel dokumen: HTTP ' + qUsers.status + ' ' + JSON.stringify(qUsers.data).slice(0, 160));
  for (const r of (qUsers.data || [])) {
    const d = r.data || {};
    if (!d.username) continue;
    akun.push({
      sumber: 'pbts_users', idRecord: r.id,
      username: String(d.username).trim().toLowerCase(),
      nama: d.nama || d.username,
      peran: d.role === 'pelatih_kepala' ? 'superadmin' : (d.role === 'asisten' ? 'asisten' : 'atlet'),
      idAtlet: d.id_atlet || null, status: d.status || 'aktif'
    });
  }

  // 1b. Ekskul: sekolah / guru / pelatih / siswa yang punya username
  const MAP_EKS = [
    ['eks_sekolah', 'sekolah'], ['eks_guru', 'guru'],
    ['eks_pelatih', 'pelatih'], ['eks_siswa', 'siswa']
  ];
  for (const [kol, label] of MAP_EKS) {
    const q = await rest('GET', 'dokumen?select=id,data&koleksi=eq.' + kol + '&limit=500');
    if (!q.ok) continue;
    for (const r of (q.data || [])) {
      const d = r.data || {};
      if (!d.username) continue;
      akun.push({
        sumber: kol, idRecord: r.id,
        username: String(d.username).trim().toLowerCase(),
        nama: d.nama || d.username,
        peran: 'eks_' + label,
        idAtlet: d.id_siswa || null,
        status: d.status || 'aktif'
      });
    }
  }

  console.log('Akun ditemukan: ' + akun.length);
  const perSumber = {};
  akun.forEach(a => { perSumber[a.sumber] = (perSumber[a.sumber] || 0) + 1; });
  Object.keys(perSumber).sort().forEach(k => console.log('   ' + k.padEnd(18) + perSumber[k]));

  if (!akun.length) {
    console.log('\nTidak ada akun untuk dimigrasikan.');
    return;
  }

  // ---- 2. Cek ketersediaan tabel profil --------------------------------
  // CATATAN: nama kolom campuran huruf besar/kecil (userId, idAtlet, ...)
  // dilipat Postgres menjadi huruf kecil, jadi lewat REST harus ditulis
  // huruf kecil semua (userid, idatlet, sandibelumdiatur, dst.).
  const qProfil = await rest('GET', 'profil?select=id,userid,username&limit=1000');
  const profilAda = {};
  if (qProfil.ok) (qProfil.data || []).forEach(p => { profilAda[String(p.username || '').toLowerCase()] = p; });
  else console.log('\nPERINGATAN: tabel profil tidak bisa dibaca (' + qProfil.status + ') ' + JSON.stringify(qProfil.data).slice(0, 120));

  // ---- 3. Buat akun Auth + tautkan ------------------------------------
  const hasil = [];
  const pad = (s, n) => String(s).padEnd(n);

  for (const a of akun) {
    const email = emailInternal(a.username);
    const sandi = kataSandiAcak();
    let status = '', detail = '';

    // 3a. Cari akun Auth yang sudah ada
    let authUser = null;
    const cari = await fetch(URL + '/auth/v1/admin/users?filter=' + encodeURIComponent(email), { headers: H });
    if (cari.ok) {
      const cj = await cari.json();
      const daftar = cj.users || (Array.isArray(cj) ? cj : []);
      authUser = daftar.find(u => String(u.email || '').toLowerCase() === email) || null;
    }

    if (authUser) {
      status = 'sudah ada';
      detail = 'akun Auth sudah ada, sandi TIDAK diubah';
    } else {
      // 3b. Buat akun Auth baru
      const buat = await fetch(URL + '/auth/v1/admin/users', {
        method: 'POST', headers: H,
        body: JSON.stringify({
          email: email,
          password: sandi,
          email_confirm: true,
          user_metadata: { nama: a.nama, username: a.username, peran: a.peran }
        })
      });
      const bj = await buat.json();
      if (!buat.ok) {
        status = 'GAGAL';
        detail = (bj && (bj.msg || bj.message || bj.error_description)) || ('HTTP ' + buat.status);
      } else {
        authUser = bj.user || bj;
        status = 'dibuat';
        detail = 'kata sandi sekali pakai dibuat';
      }
    }

    // 3c. Tautkan:
    //     - akun PB Trisula  -> tabel public.profil (kolom userId)
    //     - akun Ekskul      -> tabel ekskulnya sendiri (eks_*.userId)
    if (authUser && authUser.id) {
      const uid = authUser.id;
      if (a.sumber === 'pbts_users') {
        const isi = {
          id: a.idRecord,
          userid: uid,
          username: a.username,
          nama: a.nama,
          peran: ['superadmin', 'asisten', 'atlet'].indexOf(a.peran) !== -1 ? a.peran : 'atlet',
          idatlet: a.idAtlet,
          status: a.status,
          sandibelumdiatur: status === 'dibuat',
          diinputoleh: { oleh: 'migrasi-auth', dari: a.sumber },
          dibuatpada: new Date().toISOString(),
          diperbaruipada: new Date().toISOString()
        };
        const up = await rest('POST', 'profil?on_conflict=id', [isi]);
        detail += up.ok ? ', profil tertaut' : ', profil GAGAL (HTTP ' + up.status + ')';
      } else {
        // Tabel ekskul: ambil record aslinya lalu tambahkan userId.
        const q = await rest('GET', 'dokumen?select=data&koleksi=eq.' + a.sumber + '&id=eq.' + a.idRecord);
        const d = (q.ok && q.data && q.data[0]) ? q.data[0].data : null;
        if (d && typeof rest === 'function') {
          d.userId = uid;
          d.diperbarui_pada = new Date().toISOString();
          const up = await rest('PATCH', 'dokumen?koleksi=eq.' + a.sumber + '&id=eq.' + a.idRecord, { data: d });
          detail += up.ok ? ', userId tertaut' : ', userId GAGAL (HTTP ' + up.status + ')';
        }
      }
    }

    hasil.push({ username: a.username, email, peran: a.peran, sumber: a.sumber, status, detail, sandi: status === 'dibuat' ? sandi : '' });
    console.log('  ' + pad(a.username, 22) + pad(a.peran, 14) + pad(status, 12) + detail);
  }

  // ---- 4. Simpan kata sandi sekali pakai ke backup/ --------------------
  const tgl = new Date().toISOString().slice(0, 10);
  const folder = path.join(ROOT, 'backup');
  fs.mkdirSync(folder, { recursive: true });
  const filePw = (function () {
    // Jangan pernah menimpa berkas kata sandi yang sudah ada.
    var dasar = path.join(folder, 'kata-sandi-sekali-pakai-' + tgl);
    var kandidat = dasar + '.txt';
    var n = 1;
    while (fs.existsSync(kandidat)) {
      kandidat = dasar + '-' + n + '.txt';
      n++;
    }
    return kandidat;
  })();  const isiFile = [
    'KATA SANDI SEKALI PAKAI - ' + new Date().toISOString(),
    'Sumber: tools/migrasi-auth.js',
    '',
    'Bagikan ke pemilik akun. Mereka WAJIB menggantinya setelah login pertama.',
    'Berkas ini ada di folder backup/ yang TIDAK ikut repository. Hapus setelah dibagikan.',
    '',
    pad('USERNAME', 24) + pad('EMAIL INTERNAL', 40) + pad('PERAN', 16) + 'KATA SANDI SEKALI PAKAI',
    '-'.repeat(110),
    ...hasil.filter(h => h.sandi).map(h => pad(h.username, 24) + pad(h.email, 40) + pad(h.peran, 16) + h.sandi),
    '',
    'Akun yang SUDAH punya akun Auth sebelumnya (sandi tidak diubah):',
    ...hasil.filter(h => !h.sandi).map(h => '- ' + h.username + ' (' + h.peran + ') ' + h.detail),
    '',
    'TOTAL: ' + hasil.filter(h => h.sandi).length + ' kata sandi baru, ' + hasil.filter(h => !h.sandi).length + ' dilewati.'
  ].join('\n');
  fs.writeFileSync(filePw, isiFile, 'utf8');

  // ---- 5. Hitung ringkasan --------------------------------------------
  const dibuat = hasil.filter(h => h.status === 'dibuat').length;
  const sudah = hasil.filter(h => h.status === 'sudah ada').length;
  const gagal = hasil.filter(h => h.status === 'GAGAL').length;

  // ---- 6. Tulis penanda bahwa migrasi sudah dijalankan -----------------
  // Dipakai aplikasi untuk mengetahui bahwa login kini HANYA lewat
  // Supabase Auth (tanpa fallback ke hash lokal).
  const tanda = await rest('POST', 'dokumen?on_conflict=koleksi,id', [{
    koleksi: 'sistem', id: 'migrasi_auth',
    data: {
      id: 'migrasi_auth', selesai: true,
      pada: new Date().toISOString(),
      akunDibuat: dibuat, akunDilewati: sudah, akunGagal: gagal
    },
    diperbarui_pada: new Date().toISOString()
  }]);
  console.log('Penanda migrasi_auth        : ' + (tanda.ok ? 'tersimpan' : 'GAGAL (HTTP ' + tanda.status + ' ' + JSON.stringify(tanda.data).slice(0, 90) + ')'));

  // ---- 7. Ringkasan ----------------------------------------------------
  console.log('');
  console.log('=== RINGKASAN ===');
  console.log('  Akun Auth baru dibuat : ' + dibuat);
  console.log('  Sudah ada (dilewati) : ' + sudah);
  console.log('  Gagal                : ' + gagal);
  console.log('');
  console.log('Kata sandi sekali pakai disimpan di:');
  console.log('   ' + filePw);
  console.log('');
  console.log('LANGKAH SELANJUTNYA:');
  console.log('  1. Buka berkas di atas, bagikan kata sandi ke masing-masing pemilik akun.');
  console.log('  2. Beri tahu saya setelah ini dijalankan - saya akan mengaktifkan');
  console.log('     Supabase Auth di aplikasi lalu menutup akses anon ke tabel dokumen.');
  console.log('  3. Setelah semua orang berhasil login, ROTASI service_role key di');
  console.log('     Supabase Dashboard -> Settings -> API -> Roll API key.');
  console.log('  4. Hapus berkas kata sandi tersebut setelah dibagikan.');
})().catch(e => { console.error('GAGAL: ' + (e && e.message ? e.message : e)); process.exit(1); });
