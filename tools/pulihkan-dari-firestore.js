#!/usr/bin/env node
/* ======================================================================
   pulihkan-dari-firestore.js - salin record dari backup Firestore ke
   tabel public.dokumen, HANYA untuk ID yang belum ada di Supabase.

   - Idempoten: ID yang sudah ada TIDAK disentuh (tidak menimpa data yang
     lebih baru).
   - Tidak pernah menghapus apa pun di kedua sisi.
   - Melewati data contoh (ID mengandung _mv1081, isDummy, diinput_oleh 'seed').

   Pemakaian:
     node tools/pulihkan-dari-firestore.js <folder-backup-firestore> [koleksi ...]

   Contoh:
     node tools/pulihkan-dari-firestore.js backup/firestore-2026-12-08 foto_landing
   ====================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function fail(p) { console.error('ERROR: ' + p); process.exit(1); }

function konfigurasi() {
  const u = String(process.env.SUPABASE_URL || '').trim();
  const k = String(process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (u && k) return { url: u.replace(/\/+$/, ''), key: k };
  const cloud = fs.readFileSync(path.join(ROOT, 'js', 'cloud.js'), 'utf8');
  const a = /url:\s*'([^']+)'/.exec(cloud);
  const b = /anonKey:\s*'([^']+)'/.exec(cloud);
  if (!a || !b) fail('konfigurasi Supabase tidak ditemukan.');
  return { url: a[1].replace(/\/+$/, ''), key: b[1] };
}

function dataContoh(d) {
  return !!(d && (d.isDummy === true || d.diinput_oleh === 'seed' ||
    String(d.id || '').indexOf('_mv1081') !== -1 || String(d.nama || '') === 'Atlet Aktif Uji'));
}

async function idYangAda(cfg) {
  const res = await fetch(cfg.url + '/rest/v1/dokumen?select=koleksi,id&limit=100000', {
    headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key }
  });
  if (!res.ok) fail('gagal membaca Supabase: HTTP ' + res.status + ' ' + (await res.text()).slice(0, 160));
  const rows = await res.json();
  const set = new Set();
  (rows || []).forEach(r => set.add(r.koleksi + ':' + r.id));
  return set;
}

async function upsert(cfg, koleksi, id, data) {
  const body = [{ koleksi, id: String(id), data, diperbarui_pada: new Date().toISOString() }];
  const res = await fetch(cfg.url + '/rest/v1/dokumen', {
    method: 'POST',
    headers: {
      apikey: cfg.key, Authorization: 'Bearer ' + cfg.key,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(body)
  });
  return res.ok;
}

async function utama() {
  const folder = process.argv[2];
  const pilih = process.argv.slice(3).filter(Boolean);
  if (!folder) fail('pemakaian: node tools/pulihkan-dari-firestore.js <folder-backup-firestore> [koleksi ...]');
  const dirKoleksi = path.join(folder, 'koleksi');
  if (!fs.existsSync(dirKoleksi)) fail('folder koleksi tidak ditemukan: ' + dirKoleksi);

  const cfg = konfigurasi();
  const sudah = await idYangAda(cfg);

  const daftar = (pilih.length ? pilih : fs.readdirSync(dirKoleksi).map(f => f.replace(/\.json$/, ''))).sort();
  let dipulihkan = 0, dilewati = 0, contoh = 0;

  for (const k of daftar) {
    const p = path.join(dirKoleksi, k + '.json');
    if (!fs.existsSync(p)) { console.log('-   ' + k + ': tidak ada di backup'); continue; }
    const rows = JSON.parse(fs.readFileSync(p, 'utf8'));
    let n = 0;
    for (const r of rows) {
      const id = String(r.id || '');
      if (!id) { dilewati++; continue; }
      if (sudah.has(k + ':' + id)) { dilewati++; continue; }
      if (dataContoh(r)) { contoh++; continue; }
      const data = Object.assign({}, r);
      delete data.__path;
      data.id = data.id || id;
      const ok = await upsert(cfg, k, id, data);
      if (ok) { n++; dipulihkan++; sudah.add(k + ':' + id); }
      else console.log('   GAGAL ' + k + ':' + id);
    }
    console.log((n ? 'OK  ' : '-   ') + k + ': ' + n + ' dipulihkan (dari ' + rows.length + ' di backup)');
  }
  console.log('\nTotal: ' + dipulihkan + ' dipulihkan, ' + dilewati +
    ' dilewati (sudah ada), ' + contoh + ' dilewati (data contoh).');
}

utama().catch(e => { console.error('GAGAL: ' + (e && e.message ? e.message : e)); process.exit(1); });
