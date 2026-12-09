#!/usr/bin/env node
/* ======================================================================
   buat-akun.js - buat akun baru (Supabase Auth + profil/ekskul) untuk
   aplikasi PB Trisula & Ekstrakurikuler.

   PEMAKAIAN (PowerShell):
     $env:SUPABASE_URL = "https://ezhdjhusesuwnngurouj.supabase.co"
     $env:SUPABASE_SERVICE_ROLE_KEY = "sb_secret_..."
     $env:KATA_SANDI = "kata-sandi-yang-anda-inginkan"

     node tools/buat-akun.js <username> <peran> [nama tampilan]

   PERAN yang didukung:
     superadmin  -> akses penuh PB Trisula + Ekstrakurikuler
     asisten     -> mengelola data atlet (absensi, logbook, pertandingan)
     atlet       -> hanya data miliknya sendiri
     pelatih     -> Pelatih Ekskul (kontrol penuh modul ekskul)
     sekolah     -> akun Sekolah (hanya-lihat, hanya sekolahnya)
     guru        -> akun Guru (hanya-lihat, hanya sekolahnya)
     siswa       -> akun Siswa (hanya data miliknya)

   Bila KATA_SANDI tidak diisi, kata sandi dibuat ACAK dan disimpan ke
   backup/kata-sandi-baru-<tanggal>.txt untuk Anda bagikan.

   Idempoten: akun yang sudah ada akan diperbarui (kata sandi tetap diatur).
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
    for (const b of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(b);
      if (!m) continue;
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (!env[m[1]]) env[m[1]] = v;
    }
  }
  return env;
}

function fail(p) { console.error('\nERROR: ' + p); process.exit(1); }

function emailInternal(u) {
  return String(u || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') + '@pbtrisula.local';
}

function sandiAcak() {
  const abjad = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = crypto.randomBytes(24);
  let out = '';
  for (let i = 0; i < 24; i++) {
    out += abjad[buf[i] % abjad.length];
    if (i === 5 || i === 11 || i === 17) out += '-';
  }
  return out;
}

const PERAN_PB = ['superadmin', 'asisten', 'atlet'];
const PERAN_EKS = { pelatih: 'eks_pelatih', sekolah: 'eks_sekolah', guru: 'eks_guru', siswa: 'eks_siswa' };

(async function () {
  const env = bacaEnv();
  const URL = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const KUNCI = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const username = String(process.argv[2] || '').trim().toLowerCase();
  const peran = String(process.argv[3] || '').trim().toLowerCase();
  const nama = String(process.argv[4] || username).trim();

  if (!URL) fail('SUPABASE_URL belum diisi.');
  if (!KUNCI) fail('SUPABASE_SERVICE_ROLE_KEY belum diisi (lihat .env.local).');
  if (!username) fail('Username belum diisi.\n  pemakaian: node tools/buat-akun.js <username> <peran> [nama]');
  if (PERAN_PB.indexOf(peran) === -1 && !PERAN_EKS[peran]) {
    fail('Peran "' + peran + '" tidak dikenal. Pilih: superadmin, asisten, atlet, pelatih, sekolah, guru, siswa.');
  }

  const H = { apikey: KUNCI, Authorization: 'Bearer ' + KUNCI, 'Content-Type': 'application/json' };
  const email = emailInternal(username);
  let sandi = String(env.KATA_SANDI || '').trim();
  const sandiDibuat = !sandi;
  if (!sandi) sandi = sandiAcak();

  console.log('=== MEMBUAT AKUN ===');
  console.log('Username : ' + username);
  console.log('Email    : ' + email);
  console.log('Peran    : ' + peran);
  console.log('Nama     : ' + nama);
  console.log('Kata sandi: ' + (sandiDibuat ? '(dibuat acak - lihat file backup/)' : '(sesuai yang Anda berikan)'));

  // ---- 1. Cari / buat akun Supabase Auth ------------------------------
  let authUser = null;
  const cari = await fetch(URL + '/auth/v1/admin/users?filter=' + encodeURIComponent(email), { headers: H });
  if (cari.ok) {
    const cj = await cari.json();
    const daftar = cj.users || (Array.isArray(cj) ? cj : []);
    authUser = daftar.find(u => String(u.email || '').toLowerCase() === email) || null;
  }

  if (authUser) {
    console.log('\nAkun Auth : sudah ada (id ' + String(authUser.id).slice(0, 8) + '...)');
    // Perbarui kata sandinya.
    const upd = await fetch(URL + '/auth/v1/admin/users/' + authUser.id, {
      method: 'PUT', headers: H,
      body: JSON.stringify({ password: sandi, email_confirm: true })
    });
    console.log('Kata sandi: ' + (upd.ok ? 'DIPERBARUI' : 'gagal (HTTP ' + upd.status + ')'));
  } else {
    const buat = await fetch(URL + '/auth/v1/admin/users', {
      method: 'POST', headers: H,
      body: JSON.stringify({
        email: email, password: sandi, email_confirm: true,
        user_metadata: { nama: nama, username: username, peran: peran }
      })
    });
    const bj = await buat.json();
    if (!buat.ok) fail('gagal membuat akun Auth: ' + JSON.stringify(bj).slice(0, 200));
    authUser = bj.user || bj;
    console.log('\nAkun Auth : DIBUAT (id ' + String(authUser.id).slice(0, 8) + '...)');
  }

  // ---- 2. Simpan ke tabel profil / ekskul -----------------------------
  if (PERAN_PB.indexOf(peran) !== -1) {
    const isi = {
      id: 'usr_' + username,
      userid: authUser.id,
      username: username,
      nama: nama,
      peran: peran,
      status: 'aktif',
      sandibelumdiatur: false,
      diinputoleh: { oleh: 'buat-akun' },
      dibuatpada: new Date().toISOString(),
      diperbaruipada: new Date().toISOString()
    };
    const up = await fetch(URL + '/rest/v1/profil?on_conflict=id', {
      method: 'POST',
      headers: Object.assign({}, H, { Prefer: 'resolution=merge-duplicates,return=representation' }),
      body: JSON.stringify([isi])
    });
    const upj = await up.text();
    console.log('Profil   : ' + (up.ok ? 'tersimpan di tabel profil' : 'GAGAL (HTTP ' + up.status + ') ' + upj.slice(0, 120)));
  } else {
    // Akun ekskul -> record di tabel dokumen (koleksi eks_*).
    const koleksi = PERAN_EKS[peran];
    const q = await fetch(URL + '/rest/v1/dokumen?select=id,data&koleksi=eq.' + koleksi + '&limit=200', { headers: H });
    const qj = await q.json();
    const ada = (qj || []).find(x => (x.data || {}).username === username);
    const idRec = ada ? ada.id : koleksi + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const data = ada ? Object.assign({}, ada.data) : {};
    data.id = data.id || idRec;
    data.nama = nama;
    data.username = username;
    data.userId = authUser.id;
    data.status = data.status || 'aktif';
    data.diperbarui_pada = new Date().toISOString();
    if (!data.dibuat_pada) data.dibuat_pada = new Date().toISOString();

    const up = await fetch(URL + '/rest/v1/dokumen?on_conflict=koleksi,id', {
      method: 'POST', headers: Object.assign({}, H, { Prefer: 'resolution=merge-duplicates,return=representation' }),
      body: JSON.stringify([{ koleksi: koleksi, id: idRec, data: data, diperbarui_pada: new Date().toISOString() }])
    });
    console.log('Ekskul   : ' + (up.ok ? ('tersimpan di ' + koleksi) : ('GAGAL (HTTP ' + up.status + ')')));
  }

  // ---- 3. Simpan kata sandi ke file bila dibuat acak ------------------
  if (sandiDibuat) {
    const folder = path.join(ROOT, 'backup');
    fs.mkdirSync(folder, { recursive: true });
    const f = path.join(folder, 'kata-sandi-baru-' + new Date().toISOString().slice(0, 10) + '.txt');
    fs.appendFileSync(f, [
      '',
      'Dibuat: ' + new Date().toISOString(),
      'Username : ' + username,
      'Email    : ' + email,
      'Peran    : ' + peran,
      'Kata sandi: ' + sandi,
      ''
    ].join('\n'), 'utf8');
    console.log('\nKata sandi acak disimpan di: ' + f);
  }

  console.log('\nSELESAI. Coba login dengan username "' + username + '" di aplikasi.');
})().catch(e => { console.error('GAGAL: ' + (e && e.message ? e.message : e)); process.exit(1); });
