#!/usr/bin/env node
/* ======================================================================
   pulihkan-dokumen.js - kembalikan record tertentu ke tabel public.dokumen
   dari berkas backup JSON. UPSERT saja (tidak pernah menghapus).

   Pemakaian:
     node tools/pulihkan-dokumen.js <berkas-backup.json> <koleksi>:<id> [<koleksi>:<id> ...]

   Contoh:
     node tools/pulihkan-dokumen.js backup/supabase-2026-11-28.json \
       athletes:athletes_mwzs5ykzvgjh0 users:users_mwzs5ykwi3bxc

   Kredensial Supabase diambil dari js/cloud.js (kunci publik) atau dari
   variabel lingkungan. Tidak ada kunci yang ditulis ke repository.
   ====================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function fail(p) { console.error('ERROR: ' + p); process.exit(1); }

function konfigurasi() {
  const envUrl = String(process.env.SUPABASE_URL || '').trim();
  const envKey = String(process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (envUrl && envKey) return { url: envUrl.replace(/\/+$/, ''), key: envKey };
  const cloud = fs.readFileSync(path.join(ROOT, 'js', 'cloud.js'), 'utf8');
  const u = /url:\s*'([^']+)'/.exec(cloud);
  const k = /anonKey:\s*'([^']+)'/.exec(cloud);
  if (!u || !k) fail('konfigurasi Supabase tidak ditemukan.');
  return { url: u[1].replace(/\/+$/, ''), key: k[1] };
}

async function utama() {
  const berkas = process.argv[2];
  const target = process.argv.slice(3).filter(Boolean);
  if (!berkas || !target.length) {
    fail('pemakaian: node tools/pulihkan-dokumen.js <berkas-backup.json> <koleksi>:<id> [...]');
  }
  const src = JSON.parse(fs.readFileSync(berkas, 'utf8'));
  const rows = Array.isArray(src) ? src : (src.dokumen || []);
  const { url, key } = konfigurasi();

  let dipulihkan = 0, tidakKetemu = 0;
  for (const t of target) {
    const [koleksi, id] = t.split(':');
    const baris = rows.find(r => r.koleksi === koleksi && String(r.id) === String(id));
    if (!baris) {
      console.log('TIDAK KETEMU  ' + t);
      tidakKetemu++;
      continue;
    }
    const data = baris.data || {};
    data.id = data.id || id;
    const body = [{
      koleksi: koleksi,
      id: String(id),
      data: data,
      diperbarui_pada: new Date().toISOString()
    }];
    const res = await fetch(url + '/rest/v1/dokumen', {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      console.log('GAGAL         ' + t + ' :: HTTP ' + res.status + ' ' + (await res.text()).slice(0, 120));
      continue;
    }
    console.log('PULIH         ' + t + ' | ' + (data.nama || data.username || ''));
    dipulihkan++;
  }
  console.log('\nBerhasil memulihkan ' + dipulihkan + ' dari ' + target.length +
    ' record' + (tidakKetemu ? ' (' + tidakKetemu + ' tidak ketemu)' : '') + '.');
}

utama().catch(e => { console.error('GAGAL: ' + (e && e.message ? e.message : e)); process.exit(1); });
