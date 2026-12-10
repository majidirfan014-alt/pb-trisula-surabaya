#!/usr/bin/env node
/* ======================================================================
   uji-akun-auth.js - menguji modul akun login (js/akun-auth.js) secara
   NYATA terhadap Supabase, memakai berkas yang sama persis dengan yang
   dipakai browser (bukan tiruan/logika ulang).

   Skenario (LANGKAH 3 perbaikan bug login):
     1. Superadmin membuat akun untuk SEMUA role -> login memakai akun itu
        berhasil dan perannya dikenali RLS.
     2. Login dengan kata sandi salah -> ditolak.
     3. Membuat akun dengan nama pengguna yang sama -> ditolak (409 sudahAda).
     4. Mengganti kata sandi -> login memakai kata sandi BARU berhasil.
     5. Sesi Superadmin tidak berubah setelah membuat akun.
     6. Atomisitas: bila penyimpanan data lokal gagal, akun Auth ikut
        dibatalkan (tidak ada data setengah jadi).

   PEMAKAIAN (PowerShell):
     $env:SUPABASE_URL = 'https://ezhdjhusesuwnngurouj.supabase.co'
     $env:SUPABASE_ANON_KEY = 'sb_publishable_...'
     $env:SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_...'
     $env:UJI_ADMIN_USER = 'superadmin'
     $env:UJI_ADMIN_SANDI = '...'
     node tools/uji-akun-auth.js

   Semua akun uji DIHAPUS kembali di akhir.
   ====================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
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

const env = bacaEnv();
const URL = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const ANON = String(env.SUPABASE_ANON_KEY || '').trim();
const KUNCI = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const ADMIN_USER = String(env.UJI_ADMIN_USER || 'superadmin').trim();
const ADMIN_SANDI = String(env.UJI_ADMIN_SANDI || '').trim();
if (!URL || !ANON) fail('SUPABASE_URL / SUPABASE_ANON_KEY belum diisi.');
if (!KUNCI) fail('SUPABASE_SERVICE_ROLE_KEY belum diisi (dipakai untuk membersihkan data uji).');
if (!ADMIN_SANDI) fail('UJI_ADMIN_SANDI belum diisi (kata sandi akun superadmin untuk uji).');

// ---- muat js/akun-auth.js APA ADANYA (kode produksi) ------------------
let jwtAdmin = '';
global.window = {
  SUPABASE_CONFIG: { url: URL, anonKey: ANON },
  crypto: globalThis.crypto
};
global.SupabaseAuth = { token: function () { return jwtAdmin; } };
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'akun-auth.js'), 'utf8'), {
  filename: 'js/akun-auth.js'
});
const AkunAuth = global.AkunAuth;
if (!AkunAuth) fail('js/akun-auth.js tidak mengekspos AkunAuth.');

// ---- pembantu HTTP ----------------------------------------------------
function emailDari(u) { return AkunAuth.emailDari(u); }

async function authToken(email, sandi) {
  const r = await fetch(URL + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email, password: sandi })
  });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}

async function rest(method, api, body) {
  const r = await fetch(URL + '/rest/v1/' + api, {
    method,
    headers: { apikey: KUNCI, Authorization: 'Bearer ' + KUNCI, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}

// Ambil daftar akun Auth (untuk memastikan rollback benar-benar menghapus).
async function adaAuthUser(username) {
  const r = await fetch(URL + '/auth/v1/admin/users?per_page=200', {
    headers: { apikey: KUNCI, Authorization: 'Bearer ' + KUNCI }
  });
  const j = await r.json().catch(() => ({}));
  const email = emailDari(username).toLowerCase();
  return (j.users || []).some(u => String(u.email || '').toLowerCase() === email);
}

let gagal = 0, lulus = 0;
function cek(nama, kondisi, detail) {
  if (kondisi) { lulus++; console.log('  LULUS  ' + nama); }
  else { gagal++; console.log('  GAGAL  ' + nama + (detail ? '  -> ' + detail : '')); }
}

const dibersihkan = []; // { jenis, username, koleksi, idRecord }

(async function utama() {
  console.log('=== UJI MODUL AKUN LOGIN (js/akun-auth.js) ===');
  console.log('Supabase : ' + URL);
  console.log('');

  // Masuk sebagai Superadmin untuk memperoleh JWT pemanggil.
  const masukAdmin = await authToken(emailDari(ADMIN_USER), ADMIN_SANDI);
  if (!masukAdmin.ok) fail('login superadmin gagal: HTTP ' + masukAdmin.status +
    ' ' + JSON.stringify(masukAdmin.data).slice(0, 160));
  jwtAdmin = masukAdmin.data.access_token;
  const jwtAdminAwal = jwtAdmin;
  console.log('Superadmin "' + ADMIN_USER + '" berhasil login.\n');

  const stamp = Date.now().toString(36);

  // ---- Skenario 1: buat akun untuk SEMUA role -> login harus berhasil ----
  console.log('Skenario 1 - tambah user tiap role lalu login memakainya');
  const KASUS = [
    { peran: 'club', role: 'pelatih_kepala', label: 'Head Coach (Club)' },
    { peran: 'club', role: 'asisten', label: 'Asisten Coach (Club)' },
    { peran: 'club', role: 'atlet', label: 'Atlet (Club)' },
    { peran: 'eks', koleksi: 'eks_sekolah', role: 'sekolah', label: 'Sekolah (Ekskul)' },
    { peran: 'eks', koleksi: 'eks_guru', role: 'guru', label: 'Guru (Ekskul)' },
    { peran: 'eks', koleksi: 'eks_pelatih', role: 'pelatih', label: 'Pelatih (Ekskul)' },
    { peran: 'eks', koleksi: 'eks_siswa', role: 'siswa', label: 'Siswa (Ekskul)' }
  ];
  const sandiAwal = 'UjiMasuk-' + stamp;

  for (const k of KASUS) {
    const uname = 'uji-' + k.role.replace(/_/g, '') + '-' + stamp;
    const idRecord = 'zz-uji-' + uname;
    let dicatat = false;
    const hasil = await AkunAuth.siapkanAkun({
      username: uname,
      passwordBaru: sandiAwal,
      role: k.role,
      nama: 'Uji ' + k.label,
      sekolahId: '',
      idSiswa: '',
      profil: k.peran === 'club'
        ? { id: idRecord, username: uname, nama: 'Uji ' + k.label, peran: k.role, idAtlet: null, status: 'aktif' }
        : null,
      koleksi: k.peran === 'eks' ? k.koleksi : null,
      record: k.peran === 'eks'
        ? { id: idRecord, username: uname, nama: 'Uji ' + k.label, status: 'aktif' }
        : null,
      simpanLokal: function () { dicatat = true; return Promise.resolve(true); }
    }).then(function (r) { return { ok: true, r: r }; }, function (e) { return { ok: false, e: e }; });

    dibersihkan.push({
      jenis: k.peran, username: uname, role: k.role,
      koleksi: k.peran === 'eks' ? k.koleksi : 'profil', idRecord: idRecord
    });

    cek('buat ' + k.label, hasil.ok, hasil.ok ? '' : (hasil.e && hasil.e.message));
    if (!hasil.ok) continue;

    const masuk = await authToken(emailDari(uname), sandiAwal);
    cek('login ' + k.label, masuk.ok, 'HTTP ' + masuk.status + ' ' + JSON.stringify(masuk.data).slice(0, 120));

    // Peran harus dikenali RLS (bukan 'anon') berkat tautan pemilik.
    // Catatan: kolom profil.peran dibatasi CHECK ('superadmin','asisten',
    // 'atlet') - Pelatih Kepala disimpan sebagai 'superadmin'.
    const t = masuk.ok ? masuk.data.access_token : '';
    const rpc = k.peran === 'club' ? 'peran_saya' : 'eks_peran_saya';
    const peranHarap = (k.peran === 'club' && k.role === 'pelatih_kepala') ? 'superadmin' : k.role;
    const rr = await fetch(URL + '/rest/v1/rpc/' + rpc, {
      method: 'POST',
      headers: { apikey: ANON, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: '{}'
    });
    const peran = await rr.text();
    cek('peran RLS ' + k.label, peran.replace(/"/g, '') === peranHarap, 'hasil: ' + peran);
    cek('data lokal tercatat ' + k.label, dicatat);
  }

  // ---- Skenario 2: kata sandi salah ------------------------------------
  console.log('\nSkenario 2 - login dengan kata sandi salah');
  const salah = await authToken(emailDari(dibersihkan[0].username), 'sandi-salah-total');
  cek('login dengan sandi salah ditolak', !salah.ok && salah.status >= 400,
    'HTTP ' + salah.status);

  // ---- Skenario 3: nama pengguna duplikat ------------------------------
  console.log('\nSkenario 3 - membuat akun dengan nama pengguna yang sama');
  const pertama = dibersihkan[0];
  const dup = await AkunAuth.buat({
    username: pertama.username, passwordBaru: 'Sandalain-123456',
    role: pertama.role, nama: 'Duplikat', sekolahId: '', idSiswa: ''
  }).then(function () { return { ok: true }; }, function (e) { return { ok: false, e: e }; });
  cek('duplikat ditolak', !dup.ok, dup.ok ? 'justru berhasil (salah)' : '');
  cek('pesan duplikat jelas', !dup.ok && /sudah punya akun login|sudah dipakai/i.test(dup.e && dup.e.message || ''),
    'pesan: ' + (dup.e && dup.e.message));

  // ---- Skenario 4: ganti kata sandi -> login dengan sandi baru ----------
  console.log('\nSkenario 4 - ganti kata sandi lalu login dengan yang baru');
  const target = dibersihkan[1];
  const sandiBaru = 'SandiBaru-' + stamp;
  const ganti = await AkunAuth.simpanSandi({
    username: target.username, passwordBaru: sandiBaru,
    role: target.role, nama: 'Uji', sekolahId: '', idSiswa: ''
  }).then(function (r) { return { ok: true, r: r }; }, function (e) { return { ok: false, e: e }; });
  cek('ganti kata sandi berhasil', ganti.ok, ganti.ok ? '' : (ganti.e && ganti.e.message));
  const masukLama = await authToken(emailDari(target.username), sandiAwal);
  cek('kata sandi lama sudah tidak berlaku', !masukLama.ok, 'HTTP ' + masukLama.status);
  const masukBaru = await authToken(emailDari(target.username), sandiBaru);
  cek('login dengan kata sandi BARU berhasil', masukBaru.ok, 'HTTP ' + masukBaru.status);

  // ---- Skenario 5: sesi Superadmin tidak berubah -----------------------
  console.log('\nSkenario 5 - sesi Superadmin tetap utuh');
  cek('token Superadmin tidak tertimpa', jwtAdmin === jwtAdminAwal);
  const cekSesi = await fetch(URL + '/rest/v1/profil?select=id&limit=1', {
    headers: { apikey: ANON, Authorization: 'Bearer ' + jwtAdmin }
  });
  cek('token Superadmin masih berlaku', cekSesi.ok, 'HTTP ' + cekSesi.status);

  // ---- Skenario 6: atomisitas - batal bila penyimpanan lokal gagal -----
  console.log('\nSkenario 6 - atomisitas (penyimpanan lokal gagal)');
  const unameBatal = 'uji-batal-' + stamp;
  const batal = await AkunAuth.siapkanAkun({
    username: unameBatal, passwordBaru: 'Batal-' + stamp + '-1',
    role: 'siswa', nama: 'Uji Batal', sekolahId: '', idSiswa: '',
    koleksi: 'eks_siswa',
    record: { id: 'zz-uji-' + unameBatal, username: unameBatal, nama: 'Uji Batal', status: 'aktif' },
    simpanLokal: function () {
      return Promise.reject(new Error('simulasi penyimpanan lokal gagal'));
    }
  }).then(function () { return { ok: true }; }, function (e) { return { ok: false, e: e }; });
  cek('proses gagal ketika penyimpanan lokal gagal', !batal.ok);
  cek('pesan kegagalan menjelaskan pembatalan',
    !batal.ok && /dibatalkan/i.test(batal.e && batal.e.message || ''),
    'pesan: ' + (batal.e && batal.e.message));
  cek('akun Auth ikut terhapus (tidak ada data setengah jadi)',
    !(await adaAuthUser(unameBatal)));

  // ---- bersih-bersih: hapus semua akun & data uji ----------------------
  console.log('\nBersih-bersih data uji...');
  for (const d of dibersihkan) {
    await AkunAuth.hapus({ username: d.username }).catch(function () {});
    if (d.jenis === 'club') {
      await rest('DELETE', 'profil?id=eq.' + encodeURIComponent(d.idRecord));
    } else {
      await rest('DELETE', 'dokumen?koleksi=eq.' + encodeURIComponent(d.koleksi) +
        '&id=eq.' + encodeURIComponent(d.idRecord));
    }
  }
  await rest('DELETE', 'dokumen?koleksi=eq.eks_siswa&id=eq.' +
    encodeURIComponent('zz-uji-' + unameBatal)).catch(function () {});
  console.log('Selesai membersihkan.\n');

  console.log('=== HASIL: ' + lulus + ' lulus, ' + gagal + ' gagal ===');
  process.exit(gagal ? 1 : 0);
})().catch(function (e) {
  console.error('\nERROR: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
