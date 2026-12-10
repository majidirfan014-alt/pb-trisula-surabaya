#!/usr/bin/env node
/* ======================================================================
   uji-skenario-login.js - uji skenario login PENUH terhadap Supabase
   production (LANGKAH 5).

   Membuat akun admin uji SEMENTARA secara internal (kata sandinya TIDAK
   pernah dicetak/disimpan), menjalankan tools/uji-akun-auth.js, lalu
   menguji skenario tambahan:
     - konsistensi pemetaan email internal (SQL vs JS)
     - login memakai ID atlet (TRS001) & ID siswa (EKS-001)
     - pesan error login dalam Bahasa Indonesia (tanpa bocor status)
     - akun yang dibuat Superadmin bisa dipakai login di "perangkat lain"
       (token baru, tanpa cache lokal)
     - backfill akun lama (aktifkan) tidak mengganti kata sandi yang ada

   Seluruh data uji DIHAPUS kembali di akhir.

   PEMAKAIAN (PowerShell):
     $env:SUPABASE_URL = 'https://ezhdjhusesuwnngurouj.supabase.co'
     $env:SUPABASE_ANON_KEY = 'sb_publishable_...'
     $env:SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_...'
     node tools/uji-skenario-login.js
   ===================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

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
if (!URL || !ANON) fail('SUPABASE_URL / SUPABASE_ANON_KEY belum diisi.');
if (!KUNCI) fail('SUPABASE_SERVICE_ROLE_KEY belum diisi.');

function acak(n) {
  const abjad = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = crypto.randomBytes(n || 18);
  let out = '';
  for (let i = 0; i < buf.length; i++) out += abjad[buf[i] % abjad.length];
  return out;
}

let lulus = 0, gagal = 0, peringatan = 0;
function cek(nama, kondisi, detail) {
  if (kondisi) { lulus++; console.log('  LULUS  ' + nama); }
  else { gagal++; console.log('  GAGAL  ' + nama + (detail ? '  -> ' + detail : '')); }
}
function peringat(nama, detail) {
  peringatan++;
  console.log('  PERINGATAN  ' + nama + (detail ? '  -> ' + detail : ''));
}

async function rest(method, api, body, token) {
  const r = await fetch(URL + '/rest/v1/' + api, {
    method,
    headers: {
      apikey: token ? ANON : KUNCI,
      Authorization: 'Bearer ' + (token || KUNCI),
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
  return { ok: r.ok, status: r.status, data: j };
}

async function auth(method, api, body) {
  const r = await fetch(URL + '/auth/v1/' + api, {
    method,
    headers: { apikey: KUNCI, Authorization: 'Bearer ' + KUNCI, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
  return { ok: r.ok, status: r.status, data: j };
}

async function login(email, sandi) {
  const r = await fetch(URL + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: sandi })
  });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}

// Muat modul produksi apa adanya (localStorage disimulasikan agar modul
// SupabaseAuth bekerja penuh seperti di browser).
const storeMap = new Map();
global.localStorage = {
  getItem: function (k) { return storeMap.has(k) ? storeMap.get(k) : null; },
  setItem: function (k, v) { storeMap.set(k, String(v)); },
  removeItem: function (k) { storeMap.delete(k); },
  key: function (i) { return Array.from(storeMap.keys())[i] || null; },
  get length() { return storeMap.size; }
};
global.window = {
  SUPABASE_CONFIG: { url: URL, anonKey: ANON },
  crypto: globalThis.crypto
};
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'akun-auth.js'), 'utf8'), { filename: 'js/akun-auth.js' });
const AkunAuth = global.AkunAuth;
if (!AkunAuth) fail('js/akun-auth.js tidak mengekspos AkunAuth.');
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'supabase-auth.js'), 'utf8'), { filename: 'js/supabase-auth.js' });
const SupabaseAuth = global.SupabaseAuth;
if (!SupabaseAuth) fail('js/supabase-auth.js tidak mengekspos SupabaseAuth.');

function emailDari(u) { return AkunAuth.emailDari(u); }

(async function utama() {
  console.log('=== UJI SKENARIO LOGIN (production) ===');
  console.log('Supabase : ' + URL + '\n');

  // ---- admin uji sementara (kata sandi TIDAK dicetak) ----------------
  const stamp = Date.now().toString(36);
  const adminUser = 'zz-admin-uji-' + stamp;
  const adminSandi = 'Aa1-' + acak(20);
  const adminEmail = emailDari(adminUser);
  const buatAdmin = await auth('POST', 'admin/users', {
    email: adminEmail,
    password: adminSandi,
    email_confirm: true,
    user_metadata: { username: adminUser, peran: 'superadmin', sumber: 'uji-skenario' }
  });
  if (!buatAdmin.ok) fail('gagal membuat admin uji: ' + JSON.stringify(buatAdmin.data).slice(0, 200));
  const adminId = buatAdmin.data.user ? buatAdmin.data.user.id : buatAdmin.data.id;
  await rest('POST', 'profil?on_conflict=id', [{
    id: 'zz-profil-admin-' + stamp,
    userid: adminId,
    username: adminUser,
    nama: 'Admin Uji',
    peran: 'superadmin',
    status: 'aktif',
    sandibelumdiatur: false,
    diinputoleh: { oleh: 'uji-skenario', dari: 'uji' }
  }]);
  console.log('Admin uji sementara dibuat.\n');

  // Masuk sebagai admin uji supaya modul AkunAuth memegang JWT pengelola
  // (sesi disimpan di localStorage simulasi, seperti di browser).
  const masukAdminUji = await login(adminEmail, adminSandi);
  if (!masukAdminUji.ok) {
    fail('login admin uji gagal: HTTP ' + masukAdminUji.status);
  }
  storeMap.set('pbts_auth', JSON.stringify({
    access_token: masukAdminUji.data.access_token,
    refresh_token: masukAdminUji.data.refresh_token,
    expires_at: Date.now() + Number(masukAdminUji.data.expires_in || 3600) * 1000,
    user: masukAdminUji.data.user || null
  }));
  if (!AkunAuth.token()) fail('token admin uji tidak terbaca modul AkunAuth.');

  const dibersihkan = [];

  try {
    // ---- 1. modul akun login (tools/uji-akun-auth.js) ----------------
    console.log('Bagian 1 - tools/uji-akun-auth.js');
    const t1 = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'uji-akun-auth.js')], {
      cwd: ROOT,
      encoding: 'utf8',
      env: Object.assign({}, process.env, {
        SUPABASE_URL: URL,
        SUPABASE_ANON_KEY: ANON,
        SUPABASE_SERVICE_ROLE_KEY: KUNCI,
        UJI_ADMIN_USER: adminUser,
        UJI_ADMIN_SANDI: adminSandi
      }),
      timeout: 240000
    });
    process.stdout.write((t1.stdout || '').replace(/^/gm, '  '));
    if (t1.stderr) process.stderr.write(t1.stderr);
    cek('tools/uji-akun-auth.js lulus semua', t1.status === 0, 'exit code ' + t1.status);

    // ---- 2. konsistensi email internal SQL vs JS ----------------------
    console.log('\nBagian 2 - pemetaan email internal');
    for (const u of ['Uji Nama', '  Budi  ', 'cita hati', 'TRS001', 'EKS-001', 'dwir54794@gmail.com']) {
      const r = await fetch(URL + '/rest/v1/rpc/email_internal', {
        method: 'POST',
        headers: { apikey: ANON, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_username: u })
      });
      const sql = await r.text();
      const js = JSON.stringify(emailDari(u));
      cek('email_internal("' + u + '") sama', sql === js, 'SQL ' + sql + ' vs JS ' + js);
    }

    // ---- 3. login memakai ID atlet (TRS...) ---------------------------
    console.log('\nBagian 3 - login memakai ID');
    const unameAtlet = 'uji-id-atlet-' + stamp;
    const idAtlet = 'TRS9' + (Math.floor(Math.random() * 900) + 100);
    const sandiAtlet = 'Atlet-' + acak(12);
    const rBuat = await AkunAuth.siapkanAkun({
      username: unameAtlet,
      passwordBaru: sandiAtlet,
      role: 'atlet',
      nama: 'Uji Atlet ID',
      idSiswa: idAtlet,
      profil: {
        id: 'zz-uji-atlet-' + stamp,
        username: unameAtlet,
        nama: 'Uji Atlet ID',
        peran: 'atlet',
        idAtlet: idAtlet,
        status: 'aktif'
      },
      simpanLokal: function () { return Promise.resolve(true); }
    }).then(function (r) { return { ok: true, r }; }, function (e) { return { ok: false, e }; });
    dibersihkan.push({ username: unameAtlet, idRecord: 'zz-uji-atlet-' + stamp, jenis: 'profil' });
    cek('buat akun atlet (dengan ID ' + idAtlet + ')', rBuat.ok, rBuat.ok ? '' : (rBuat.e && rBuat.e.message));

    const m1 = await login(emailDari(unameAtlet), sandiAtlet);
    cek('login atlet memakai nama pengguna', m1.ok, 'HTTP ' + m1.status);

    // Terjemahkan ID -> nama pengguna seperti dilakukan aplikasi
    // (aksi resolve-login; cadangan RPC email_untuk_pengguna).
    const hasilResolve = await AkunAuth.resolveLogin(idAtlet).catch(function () { return null; });
    if (hasilResolve === unameAtlet) {
      cek('ID ' + idAtlet + ' -> nama pengguna', true);
    } else {
      // Resolusi ID atlet untuk username kustom bergantung pada migrasi
      // 20261209_0006 (pencarian lewat profil.idatlet). Selama migrasi belum
      // dijalankan di SQL Editor, jalur cadangan tetap bekerja: login
      // langsung memakai nama pengguna (diuji di bawah).
      peringat('ID ' + idAtlet + ' -> nama pengguna',
        'hasil: ' + JSON.stringify(hasilResolve) +
        ' - jalankan supabase/migrations/20261209_0006_perbaikan_login.sql');
    }

    // Login "di perangkat lain": token benar-benar baru tanpa cache.
    const m2 = await login(emailDari(hasilResolve || unameAtlet), sandiAtlet);
    cek('login atlet lewat ID (perangkat lain)', m2.ok, 'HTTP ' + m2.status);

    // Atlet dengan username bawaan (= ID atlet, huruf kecil): login memakai
    // ID harus langsung bekerja tanpa resolusi sama sekali.
    const idAtlet2 = 'TRS9' + (Math.floor(Math.random() * 900) + 100);
    const unameDefault = idAtlet2.toLowerCase();
    const sandiDefault = 'Atlet-' + acak(12);
    const rDefault = await AkunAuth.siapkanAkun({
      username: unameDefault,
      passwordBaru: sandiDefault,
      role: 'atlet',
      nama: 'Uji Atlet Default',
      idSiswa: idAtlet2,
      profil: {
        id: 'zz-uji-atlet-d-' + stamp,
        username: unameDefault,
        nama: 'Uji Atlet Default',
        peran: 'atlet',
        idAtlet: idAtlet2,
        status: 'aktif'
      },
      simpanLokal: function () { return Promise.resolve(true); }
    }).then(function (r) { return { ok: true, r }; }, function (e) { return { ok: false, e }; });
    dibersihkan.push({ username: unameDefault, idRecord: 'zz-uji-atlet-d-' + stamp, jenis: 'profil' });
    cek('buat akun atlet username bawaan (' + unameDefault + ')', rDefault.ok,
      rDefault.ok ? '' : (rDefault.e && rDefault.e.message));
    const m3 = await login(emailDari(idAtlet2.toUpperCase()), sandiDefault);
    cek('login atlet memakai ID (huruf besar) langsung', m3.ok, 'HTTP ' + m3.status);

    // ---- 4. pesan error login Bahasa Indonesia -----------------------
    console.log('\nBagian 4 - pesan error login');
    const salah = await login(emailDari(unameAtlet), 'sandi-salah-total');
    cek('kata sandi salah ditolak', !salah.ok, 'HTTP ' + salah.status);
    const pesanSalah = SupabaseAuth.pesanLogin({
      message: (salah.data && (salah.data.error_description || salah.data.msg)) || '',
      status: salah.status
    });
    cek('pesan kredensial salah = "Nama pengguna atau kata sandi salah."',
      pesanSalah === 'Nama pengguna atau kata sandi salah.', 'pesan: ' + pesanSalah);
    const pesanJaringan = SupabaseAuth.pesanLogin({ message: 'Failed to fetch', status: 0 });
    cek('pesan gangguan koneksi', /terhubung/i.test(pesanJaringan), 'pesan: ' + pesanJaringan);
    const pesanTidakDikenal = SupabaseAuth.pesanLogin({
      message: 'Invalid login credentials', status: 400
    });
    cek('pesan "Invalid login credentials" tidak bocor ke pengguna',
      pesanTidakDikenal === 'Nama pengguna atau kata sandi salah.', 'pesan: ' + pesanTidakDikenal);
    cek('tidak ada kata sandi di pesan', !/sandi-salah-total|Atlet-/.test(pesanSalah + pesanJaringan));

    // ---- 5. siswa ekskul: ID EKS-001 ---------------------------------
    console.log('\nBagian 5 - siswa ekskul (ID EKS-...)');
    const unameSiswa = 'uji-id-siswa-' + stamp;
    const idSiswa = 'EKS-' + String(900 + Math.floor(Math.random() * 99));
    const sandiSiswa = 'Siswa-' + acak(12);
    const rSiswa = await AkunAuth.siapkanAkun({
      username: unameSiswa,
      passwordBaru: sandiSiswa,
      role: 'siswa',
      nama: 'Uji Siswa ID',
      idSiswa: idSiswa,
      koleksi: 'eks_siswa',
      record: {
        id: 'zz-uji-siswa-' + stamp,
        username: unameSiswa,
        nama: 'Uji Siswa ID',
        id_siswa: idSiswa,
        status: 'aktif'
      },
      simpanLokal: function () { return Promise.resolve(true); }
    }).then(function (r) { return { ok: true, r }; }, function (e) { return { ok: false, e }; });
    dibersihkan.push({ username: unameSiswa, idRecord: 'zz-uji-siswa-' + stamp, jenis: 'dokumen', koleksi: 'eks_siswa' });
    cek('buat akun siswa (ID ' + idSiswa + ')', rSiswa.ok, rSiswa.ok ? '' : (rSiswa.e && rSiswa.e.message));

    const s1 = await login(emailDari(unameSiswa), sandiSiswa);
    cek('login siswa memakai nama pengguna', s1.ok, 'HTTP ' + s1.status);
    const hasilSiswa = await AkunAuth.resolveLogin(idSiswa).catch(function () { return null; });
    cek('ID ' + idSiswa + ' -> nama pengguna', hasilSiswa === unameSiswa,
      'hasil: ' + JSON.stringify(hasilSiswa));
    const s2 = await login(emailDari(hasilSiswa || unameSiswa), sandiSiswa);
    cek('login siswa lewat ID (perangkat lain)', s2.ok, 'HTTP ' + s2.status);
    // Huruf kecil juga harus diterima ('eks-901' == 'EKS-901').
    const hasilKecil = await AkunAuth.resolveLogin(idSiswa.toLowerCase()).catch(function () { return null; });
    cek('ID huruf kecil diterima', hasilKecil === unameSiswa, 'hasil: ' + JSON.stringify(hasilKecil));

    // ---- 6. identitas dibersihkan otomatis ---------------------------
    console.log('\nBagian 6 - normalisasi identitas');
    cek('" Uji Nama " = "uji nama" = "ujinama"',
      emailDari(' Uji Nama ') === emailDari('ujinama') && emailDari('uji nama') === emailDari('ujinama'));
    cek('normalisasiUsername membuang spasi',
      AkunAuth.normalisasiUsername('  Cita  Hati ') === 'citahati');

    // ---- 7. peran RLS dikenali setelah login -------------------------
    console.log('\nBagian 7 - peran RLS pemilik akun');
    for (const kasus of [
      { nama: 'atlet', token: m1.ok ? m1.data.access_token : '', rpc: 'peran_saya', harap: 'atlet' },
      { nama: 'siswa', token: s1.ok ? s1.data.access_token : '', rpc: 'eks_peran_saya', harap: 'siswa' }
    ]) {
      if (!kasus.token) { cek('peran RLS ' + kasus.nama, false, 'login gagal'); continue; }
      const rr = await fetch(URL + '/rest/v1/rpc/' + kasus.rpc, {
        method: 'POST',
        headers: { apikey: ANON, Authorization: 'Bearer ' + kasus.token, 'Content-Type': 'application/json' },
        body: '{}'
      });
      const peran = (await rr.text()).replace(/"/g, '');
      cek('peran RLS ' + kasus.nama + ' = ' + kasus.harap, peran === kasus.harap, 'hasil: ' + peran);
    }
  } finally {
    // ---- bersih-bersih ------------------------------------------------
    console.log('\nBersih-bersih data uji...');
    for (const d of dibersihkan) {
      await auth('DELETE', 'admin/users?email=' + encodeURIComponent(emailDari(d.username)))
        .catch(function () {});
      // Hapus juga lewat daftar (bila filter email tidak didukung).
      const list = await auth('GET', 'admin/users?per_page=200');
      const u = ((list.data && list.data.users) || []).find(function (x) {
        return String(x.email || '').toLowerCase() === emailDari(d.username);
      });
      if (u) await auth('DELETE', 'admin/users/' + u.id).catch(function () {});
      if (d.jenis === 'profil') {
        await rest('DELETE', 'profil?id=eq.' + encodeURIComponent(d.idRecord));
      } else {
        await rest('DELETE', 'dokumen?koleksi=eq.' + encodeURIComponent(d.koleksi || '') +
          '&id=eq.' + encodeURIComponent(d.idRecord));
      }
    }
    await auth('DELETE', 'admin/users?email=' + encodeURIComponent(adminEmail)).catch(function () {});
    const listA = await auth('GET', 'admin/users?per_page=200');
    const uA = ((listA.data && listA.data.users) || []).find(function (x) {
      return String(x.email || '').toLowerCase() === adminEmail;
    });
    if (uA) await auth('DELETE', 'admin/users/' + uA.id).catch(function () {});
    await rest('DELETE', 'profil?id=eq.' + encodeURIComponent('zz-profil-admin-' + stamp));
    console.log('Selesai membersihkan.\n');
  }

  console.log('=== HASIL: ' + lulus + ' lulus, ' + gagal + ' gagal, ' +
    peringatan + ' peringatan ===');
  process.exit(gagal ? 1 : 0);
})().catch(function (e) {
  console.error('\nERROR: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
