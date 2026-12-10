#!/usr/bin/env node
/* ======================================================================
   uji-diagnosa-ekskul.js - reproduksi nyata dua keluhan:
     1. akun sekolah/guru hasil input Superadmin tidak bisa login
        (diuji di "perangkat lain": localStorage KOSONG, seperti HP guru)
     2. daftar sekolah pada halaman daftar-guru tidak muncul
        (anon membaca eks_sekolah -> RLS?)

   Memakai modul produksi apa adanya (js/ekskul-store.js, js/akun-auth.js,
   js/supabase-auth.js). Seluruh data uji DIHAPUS kembali.

   PEMAKAIAN (PowerShell):
     $env:SUPABASE_URL = 'https://ezhdjhusesuwnngurouj.supabase.co'
     $env:SUPABASE_ANON_KEY = 'sb_publishable_...'
     $env:SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_...'
     node tools/uji-diagnosa-ekskul.js
   ===================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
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

// ---- localStorage simulasi (bisa dikosongkan = "perangkat lain") -------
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
  crypto: globalThis.crypto,
  addEventListener: function () {},
  removeEventListener: function () {}
};
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'supabase-auth.js'), 'utf8'), { filename: 'js/supabase-auth.js' });
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'akun-auth.js'), 'utf8'), { filename: 'js/akun-auth.js' });
const AkunAuth = global.AkunAuth;
const SupabaseAuth = global.SupabaseAuth;
if (!AkunAuth || !SupabaseAuth) fail('modul akun gagal dimuat.');

(async function utama() {
  console.log('=== DIAGNOSA EKSKUL (production) ===');
  console.log('Supabase : ' + URL + '\n');

  // ---- admin uji sementara ------------------------------------------
  const stamp = Date.now().toString(36);
  const adminUser = 'zz-admin-eks-' + stamp;
  const adminSandi = 'Aa1-' + acak(20);
  const adminEmail = AkunAuth.emailDari(adminUser);
  const buatAdmin = await auth('POST', 'admin/users', {
    email: adminEmail, password: adminSandi, email_confirm: true,
    user_metadata: { username: adminUser, peran: 'superadmin', sumber: 'uji-diagnosa' }
  });
  if (!buatAdmin.ok) fail('gagal membuat admin uji: ' + JSON.stringify(buatAdmin.data).slice(0, 200));
  const adminId = buatAdmin.data.user ? buatAdmin.data.user.id : buatAdmin.data.id;
  await rest('POST', 'profil?on_conflict=id', [{
    id: 'zz-profil-eks-' + stamp, userid: adminId, username: adminUser,
    nama: 'Admin Uji', peran: 'superadmin', status: 'aktif',
    sandibelumdiatur: false, diinputoleh: { oleh: 'uji-diagnosa', dari: 'uji' }
  }]);
  const masukAdmin = await login(adminEmail, adminSandi);
  storeMap.set('pbts_auth', JSON.stringify({
    access_token: masukAdmin.data.access_token,
    refresh_token: masukAdmin.data.refresh_token,
    expires_at: Date.now() + 3600 * 1000,
    user: masukAdmin.data.user || null
  }));

  const dibersihkan = [];

  try {
    // ================================================================
    console.log('Bagian A - input Superadmin: sekolah + guru (jalur produksi)');
    // ================================================================
    const uSekolah = 'uji-sekolah-' + stamp;
    const sandiSekolah = 'Sk-' + acak(14);
    const idSekolah = 'zz-sekolah-' + stamp;
    const buatSekolah = await AkunAuth.siapkanAkun({
      username: uSekolah, passwordBaru: sandiSekolah, role: 'sekolah',
      nama: 'Sekolah Uji', sekolahId: idSekolah,
      koleksi: 'eks_sekolah',
      record: { id: idSekolah, username: uSekolah, nama: 'Sekolah Uji', alamat: 'Jl. Uji', status: 'aktif' },
      simpanLokal: function () { return Promise.resolve(true); }
    }).then(function (r) { return { ok: true, r }; }, function (e) { return { ok: false, e }; });
    dibersihkan.push({ koleksi: 'eks_sekolah', id: idSekolah, username: uSekolah });
    cek('Superadmin membuat akun sekolah', buatSekolah.ok,
      buatSekolah.ok ? '' : (buatSekolah.e && buatSekolah.e.message));

    const uGuru = 'uji-guru-' + stamp;
    const sandiGuru = 'Gr-' + acak(14);
    const idGuru = 'zz-guru-' + stamp;
    const buatGuru = await AkunAuth.siapkanAkun({
      username: uGuru, passwordBaru: sandiGuru, role: 'guru',
      nama: 'Guru Uji', sekolahId: idSekolah,
      koleksi: 'eks_guru',
      record: { id: idGuru, username: uGuru, nama: 'Guru Uji', sekolah_id: idSekolah, status: 'aktif' },
      simpanLokal: function () { return Promise.resolve(true); }
    }).then(function (r) { return { ok: true, r }; }, function (e) { return { ok: false, e }; });
    dibersihkan.push({ koleksi: 'eks_guru', id: idGuru, username: uGuru });
    cek('Superadmin membuat akun guru', buatGuru.ok,
      buatGuru.ok ? '' : (buatGuru.e && buatGuru.e.message));

    // Pastikan tautan pemilik benar-benar ada di cloud (data.userId).
    const qS = await rest('GET', 'dokumen?select=data&koleksi=eq.eks_sekolah&id=eq.' + idSekolah);
    const dS = (qS.ok && qS.data && qS.data[0]) ? qS.data[0].data : null;
    cek('record sekolah punya data.userId (RLS)', !!(dS && dS.userId),
      'data: ' + JSON.stringify(dS || {}).slice(0, 120));

    // ================================================================
    console.log('\nBagian B - login dari PERANGKAT LAIN (localStorage kosong)');
    // ================================================================
    // Bersihkan seluruh cache lokal = browser HP guru/sekolah yang baru.
    storeMap.clear();
    // Muat EkskulStore/EkskulAuth produksi apa adanya.
    vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'ekskul-store.js'), 'utf8'), { filename: 'js/ekskul-store.js' });
    const EkskulAuth = global.EkskulAuth;
    const EkskulStore = global.EkskulStore;
    if (!EkskulAuth) fail('js/ekskul-store.js tidak mengekspos EkskulAuth.');
    await EkskulStore.init();

    const hasilSekolah = await EkskulAuth.login(uSekolah, sandiSekolah)
      .then(function (s) { return { ok: true, s }; }, function (e) { return { ok: false, e }; });
    cek('login SEKOLAH di perangkat lain', hasilSekolah.ok,
      hasilSekolah.ok
        ? ('sesi: ' + JSON.stringify({
            role: hasilSekolah.s && hasilSekolah.s.role,
            sekolah_id: hasilSekolah.s && hasilSekolah.s.sekolah_id
          }))
        : ('pesan: "' + (hasilSekolah.e && hasilSekolah.e.message) + '"'));
    if (hasilSekolah.ok) {
      cek('sesi sekolah lengkap (sekolah_id terisi)',
        !!(hasilSekolah.s && hasilSekolah.s.sekolah_id),
        JSON.stringify(hasilSekolah.s));
    }

    const hasilGuru = await EkskulAuth.login(uGuru, sandiGuru)
      .then(function (s) { return { ok: true, s }; }, function (e) { return { ok: false, e }; });
    cek('login GURU di perangkat lain', hasilGuru.ok,
      hasilGuru.ok
        ? ('sesi: ' + JSON.stringify({
            role: hasilGuru.s && hasilGuru.s.role,
            sekolah_id: hasilGuru.s && hasilGuru.s.sekolah_id
          }))
        : ('pesan: "' + (hasilGuru.e && hasilGuru.e.message) + '"'));
    if (hasilGuru.ok) {
      cek('sesi guru lengkap (sekolah_id terisi)',
        !!(hasilGuru.s && hasilGuru.s.sekolah_id),
        JSON.stringify(hasilGuru.s));
    }

    // ================================================================
    console.log('\nBagian C - daftar sekolah di halaman daftar-guru (anon)');
    // ================================================================
    const qAnon = await fetch(URL + '/rest/v1/dokumen?select=id&koleksi=eq.eks_sekolah&limit=5', {
      headers: { apikey: ANON }
    });
    const tAnon = await qAnon.text();
    cek('anon TIDAK bisa membaca eks_sekolah langsung (RLS menutup)',
      qAnon.ok && tAnon.trim() === '[]', 'HTTP ' + qAnon.status + ' -> ' + tAnon.slice(0, 100));

    const rPublik = await fetch(URL + '/rest/v1/rpc/sekolah_publik', {
      method: 'POST',
      headers: { apikey: ANON, 'Content-Type': 'application/json' },
      body: '{}'
    });
    const tPublik = await rPublik.text();
    if (rPublik.ok && tPublik.indexOf('[') === 0 && tPublik.indexOf('[]') !== 0) {
      cek('RPC sekolah_publik() tersedia & berisi data', true);
    } else if (rPublik.ok) {
      cek('RPC sekolah_publik() tersedia', true);
      peringat('RPC sekolah_publik() masih kosong',
        'belum ada sekolah berstatus aktif di tabel dokumen');
    } else {
      peringat('RPC sekolah_publik() BELUM ada di production',
        'HTTP ' + rPublik.status + ' - jalankan supabase/JALANKAN-PERBAIKAN-AKUN.sql ' +
        'di SQL Editor supaya daftar sekolah muncul di halaman Daftar Guru/Siswa');
    }

    // ================================================================
    console.log('\nBagian D - perbaikan akun lama ("Buat / Perbaiki Akun")');
    // ================================================================
    // Simulasi akun lama: record TANPA akun Auth (seperti 6 akun produksi).
    const uLama = 'uji-lama-' + stamp;
    const idLama = 'zz-lama-' + stamp;
    await rest('POST', 'dokumen?on_conflict=koleksi,id', [{
      koleksi: 'eks_guru', id: idLama,
      data: { id: idLama, username: uLama, nama: 'Guru Lama', sekolah_id: idSekolah, status: 'aktif' },
      diperbarui_pada: new Date().toISOString()
    }]);
    dibersihkan.push({ koleksi: 'eks_guru', id: idLama, username: uLama });
    storeMap.clear();
    vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'ekskul-store.js'), 'utf8'), { filename: 'js/ekskul-store.js' });
    const EA2 = global.EkskulAuth;
    const ES2 = global.EkskulStore;
    await ES2.init();
    // Sisipkan record lama ke cache lokal (seolah sudah tersinkron).
    ES2.muatDariLuar('teachers', [{ id: idLama, username: uLama, nama: 'Guru Lama', sekolah_id: idSekolah, status: 'aktif' }]);
    if (!ES2.find('teachers', idLama)) fail('record uji tidak masuk ke cache lokal.');

    // Masuk sebagai admin (untuk hak pengelola) lalu jalankan perbaikan.
    storeMap.set('pbts_auth', JSON.stringify({
      access_token: masukAdmin.data.access_token,
      refresh_token: masukAdmin.data.refresh_token,
      expires_at: Date.now() + 3600 * 1000,
      user: masukAdmin.data.user || null
    }));
    const sandiTmp = AkunAuth.sandiSementara();
    const perbaiki = await EA2.aktifkanAkun('teachers', idLama, sandiTmp, null, { sandiSementara: true })
      .then(function (r) { return { ok: true, r }; }, function (e) { return { ok: false, e }; });
    cek('"Buat / Perbaiki Akun" untuk akun lama berhasil', perbaiki.ok,
      perbaiki.ok ? JSON.stringify(perbaiki.r) : (perbaiki.e && perbaiki.e.message));

    const qLama = await rest('GET', 'dokumen?select=data&koleksi=eq.eks_guru&id=eq.' + idLama);
    const dLama = (qLama.ok && qLama.data && qLama.data[0]) ? qLama.data[0].data : null;
    cek('hasil perbaikan menautkan data.userId di cloud', !!(dLama && dLama.userId),
      'data: ' + JSON.stringify(dLama || {}).slice(0, 120));

    // Login sebagai akun lama dari perangkat lain.
    storeMap.clear();
    vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'ekskul-store.js'), 'utf8'), { filename: 'js/ekskul-store.js' });
    const EA3 = global.EkskulAuth;
    await global.EkskulStore.init();
    const hasilLama = await EA3.login(uLama, sandiTmp)
      .then(function (s) { return { ok: true, s }; }, function (e) { return { ok: false, e }; });
    cek('login akun lama setelah diperbaiki (perangkat lain)', hasilLama.ok,
      hasilLama.ok
        ? ('sesi: ' + JSON.stringify({
            role: hasilLama.s && hasilLama.s.role,
            sekolah_id: hasilLama.s && hasilLama.s.sekolah_id
          }))
        : ('pesan: "' + (hasilLama.e && hasilLama.e.message) + '"'));
    if (hasilLama.ok) {
      cek('sesi akun lama lengkap (sekolah_id terisi)',
        !!(hasilLama.s && hasilLama.s.sekolah_id), JSON.stringify(hasilLama.s));
    }
    if (hasilLama.ok && hasilLama.s && hasilLama.s.perluGantiSandi !== undefined) {
      cek('akun lama ditandai wajib ganti sandi', hasilLama.s.perluGantiSandi === true,
        JSON.stringify(hasilLama.s.perluGantiSandi));
    }
    // ================================================================
    console.log('\nBagian E - Club: perbaikan akun lama lalu login (perangkat lain)');
    // ================================================================
    const uClub = 'uji-club-' + stamp;
    const idClub = 'zz-user-club-' + stamp;
    const idAtletClub = 'TRS9' + (Math.floor(Math.random() * 900) + 100);
    // Akun lama gaya pra-perbaikan: ada record users TANPA akun Auth.
    await rest('POST', 'dokumen?on_conflict=koleksi,id', [{
      koleksi: 'users', id: idClub,
      data: {
        id: idClub, username: uClub, nama: 'Atlet Club Uji', role: 'atlet',
        id_atlet: idAtletClub, status: 'aktif'
      },
      diperbarui_pada: new Date().toISOString()
    }]);
    dibersihkan.push({ koleksi: 'users', id: idClub, username: uClub, profil: idClub });

    storeMap.set('pbts_auth', JSON.stringify({
      access_token: masukAdmin.data.access_token,
      refresh_token: masukAdmin.data.refresh_token,
      expires_at: Date.now() + 3600 * 1000,
      user: masukAdmin.data.user || null
    }));
    const sandiClub = AkunAuth.sandiSementara();
    // Sama persis dengan tombol "Buat / Perbaiki Akun Login" di menu Pengguna.
    const perbaikiClub = await AkunAuth.aktifkan(AkunAuth.denganSementara({
      username: uClub, passwordBaru: sandiClub, role: 'atlet',
      nama: 'Atlet Club Uji', recordId: idClub, idAtlet: idAtletClub, status: 'aktif'
    }, true)).then(function (r) { return { ok: true, r }; }, function (e) { return { ok: false, e }; });
    cek('"Buat / Perbaiki Akun" Club untuk akun lama', perbaikiClub.ok,
      perbaikiClub.ok ? JSON.stringify(perbaikiClub.r) : (perbaikiClub.e && perbaikiClub.e.message));

    let clubRapi = false;
    if (perbaikiClub.ok && perbaikiClub.r && perbaikiClub.r.userId) {
      await AkunAuth.tautkanProfil({
        id: idClub, username: uClub, nama: 'Atlet Club Uji',
        peran: 'atlet', idAtlet: idAtletClub, status: 'aktif'
      }, perbaikiClub.r.userId).then(function () { clubRapi = true; }, function () { clubRapi = false; });
    }
    cek('profil Club ditautkan (RLS peran_saya)', clubRapi);

    // Login "perangkat lain": hanya SupabaseAuth + profilSaya (tanpa cache).
    storeMap.clear();
    const loginClub = await SupabaseAuth.login(uClub, sandiClub)
      .then(function (h) {
        return SupabaseAuth.profilSaya().then(function (p) {
          return { ok: !!(p && p.username), p: p, h: h };
        });
      }, function (e) { return { ok: false, e }; });
    cek('login Club + profil terbaca di perangkat lain', loginClub.ok,
      loginClub.ok
        ? JSON.stringify({
            peran: loginClub.p && loginClub.p.peran,
            status: loginClub.p && loginClub.p.status,
            idatlet: loginClub.p && loginClub.p.idatlet
          })
        : ((loginClub.e && loginClub.e.message) || JSON.stringify(loginClub.p)));

    // ================================================================
    console.log('\nBagian F - regresi "superadmin tidak bisa login" (record basi ganda)');
    // ================================================================
    // Kasus produksi: ada DUA record 'superadmin' - satu basi (seed lama,
    // sandi_belum_diatur=true, tanpa hash) dan satu asli (punya hash & sudah
    // ditautkan). Login yang benar tidak boleh lagi memunculkan panel
    // "Atur Kata Sandi Baru" dan harus memilih record yang asli.
    const catatan = [
      {
        id: 'usr_superadmin', nama: 'Ahmad Fauzi', username: 'superadmin',
        role: 'pelatih_kepala', status: 'aktif', userId: null,
        sandi_belum_diatur: true, password_hash: ''
      },
      {
        id: 'users_asli', nama: 'Ahmad Fauzi', username: 'superadmin',
        role: 'pelatih_kepala', status: 'aktif', userId: 'uid-super-1',
        akun_login: 'aktif', password_hash: 'hash-lama', password_salt: 'salt'
      }
    ];
    global.CONFIG = {
      PREFIX: 'uji_', SESSION_HOURS: 2,
      ROLE_LABEL: { pelatih_kepala: 'Pelatih Kepala', asisten: 'Asisten', atlet: 'Atlet' },
      LOG_PARAMETERS: [], TEST_TYPES: [], STATUS_ATLET: []
    };
    global.Utils = {
      uid: function () { return 'usr_baru'; },
      bmi: function () { return { value: null, category: { label: '-' } }; }
    };
    global.Store = {
      init: function () { return Promise.resolve(true); },
      all: function (koleksi) { return catatan.slice(); },
      findOne: function (koleksi, f) { return catatan.find(f) || null; },
      find: function (koleksi, id) {
        return catatan.find(function (r) { return r.id === id; }) || null;
      },
      insert: function (koleksi, rec) { catatan.push(rec); return rec; },
      update: function (koleksi, id, patch) {
        const r = catatan.find(function (x) { return x.id === id; });
        if (r) Object.assign(r, patch);
        return r;
      }
    };
    global.AkunAuth = {
      resolveLogin: function (u) { return Promise.resolve(u); },
      emailDari: function (u) { return String(u).toLowerCase() + '@pbtrisula.local'; },
      normalisasiUsername: function (u) { return String(u).trim().toLowerCase().replace(/\s+/g, ''); }
    };
    global.SupabaseAuth = {
      login: function (u) {
        return Promise.resolve({
          userId: u === 'sementara1' ? 'uid-sem-1' : 'uid-super-1',
          email: String(u).toLowerCase() + '@pbtrisula.local',
          username: String(u).toLowerCase(),
          meta: {}
        });
      },
      profilSaya: function () { return Promise.resolve(null); },
      logout: function () { return Promise.resolve(true); }
    };
    vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'), { filename: 'js/auth.js' });
    const AuthUji = global.Auth;
    const hasilSuper = await AuthUji.login('superadmin', 'ApaSaja-123')
      .then(function (u) { return { ok: true, u }; }, function (e) { return { ok: false, e }; });
    cek('login superadmin TIDAK lagi terhalang panel "Atur Kata Sandi"',
      hasilSuper.ok && !hasilSuper.u.perluAturSandi,
      hasilSuper.ok ? JSON.stringify(hasilSuper.u) : (hasilSuper.e && hasilSuper.e.message));
    cek('record asli yang dipilih (bukan record basi)',
      hasilSuper.ok && hasilSuper.u && hasilSuper.u.id === 'users_asli',
      hasilSuper.ok ? 'dipilih: ' + (hasilSuper.u && hasilSuper.u.id) : '-');

    // Kontrol positif: akun dengan KATA SANDI SEMENTARA tetap wajib ganti.
    catatan.push({
      id: 'usr_sementara', nama: 'Uji Sementara', username: 'sementara1',
      role: 'asisten', status: 'aktif', userId: 'uid-sem-1',
      akun_login: 'aktif', password_hash: 'h', password_salt: 's',
      wajib_ganti_sandi: true
    });
    const hasilSem = await AuthUji.login('sementara1', 'ApaSaja-123')
      .then(function (u) { return { ok: true, u }; }, function (e) { return { ok: false, e }; });
    cek('akun bersandi sementara tetap wajib ganti sandi dulu',
      hasilSem.ok && hasilSem.u && hasilSem.u.perluAturSandi === true,
      hasilSem.ok ? JSON.stringify(hasilSem.u) : (hasilSem.e && hasilSem.e.message));
  } finally {
    console.log('\nBersih-bersih data uji...');
    for (const d of dibersihkan) {
      await rest('DELETE', 'dokumen?koleksi=eq.' + d.koleksi + '&id=eq.' + d.id);
      if (d.profil) await rest('DELETE', 'profil?id=eq.' + d.profil);
      const list = await auth('GET', 'admin/users?per_page=200');
      const u = ((list.data && list.data.users) || []).find(function (x) {
        return String(x.email || '').toLowerCase() === AkunAuth.emailDari(d.username);
      });
      if (u) await auth('DELETE', 'admin/users/' + u.id).catch(function () {});
    }
    const listA = await auth('GET', 'admin/users?per_page=200');
    const uA = ((listA.data && listA.data.users) || []).find(function (x) {
      return String(x.email || '').toLowerCase() === adminEmail;
    });
    if (uA) await auth('DELETE', 'admin/users/' + uA.id).catch(function () {});
    await rest('DELETE', 'profil?id=eq.zz-profil-eks-' + stamp);
    console.log('Selesai.\n');
  }

  console.log('=== HASIL: ' + lulus + ' lulus, ' + gagal + ' gagal, ' +
    peringatan + ' peringatan ===');
  process.exit(gagal ? 1 : 0);
})().catch(function (e) {
  console.error('\nERROR: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
