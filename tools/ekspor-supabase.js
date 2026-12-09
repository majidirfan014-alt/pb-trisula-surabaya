#!/usr/bin/env node
/* ======================================================================
   Ekspor cadangan tabel Supabase ke folder backup/ (tidak ikut repository).

   Pemakaian:
     node tools/ekspor-supabase.js

   Kredensial diambil dari (urutan prioritas, TIDAK PERNAH ditulis di repo):
     1. variabel lingkungan SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
        (atau SUPABASE_ANON_KEY bila service_role tidak tersedia)
     2. berkas .env / .env.local (di-gitignore-kan)
     3. fallback: URL + publishable key yang memang sudah publik di js/cloud.js

   Hasil: backup/supabase-YYYY-MM-DD/<tabel>.json + ringkasan.json
   ====================================================================== */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function bacaEnvFile(nama) {
  const p = path.join(ROOT, nama);
  if (!fs.existsSync(p)) return {};
  const out = {};
  for (const baris of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(baris);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

function kredensial() {
  const file = Object.assign({}, bacaEnvFile('.env'), bacaEnvFile('.env.local'));
  let url = process.env.SUPABASE_URL || file.SUPABASE_URL || '';
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY || file.SUPABASE_SERVICE_ROLE_KEY || '';
  let jenis = 'service_role';

  if (!key) {
    key = process.env.SUPABASE_ANON_KEY || file.SUPABASE_ANON_KEY || '';
    jenis = 'anon';
  }
  if (!url || !key) {
    // Fallback: konfigurasi publik yang memang ada di js/cloud.js.
    const cloud = path.join(ROOT, 'js', 'cloud.js');
    if (fs.existsSync(cloud)) {
      const s = fs.readFileSync(cloud, 'utf8');
      const u = /url:\s*'([^']+)'/.exec(s);
      const a = /anonKey:\s*'([^']+)'/.exec(s);
      if (u) url = url || u[1];
      if (a && !key) { key = a[1]; jenis = 'anon (js/cloud.js)'; }
    }
  }
  if (!url || !key) {
    console.error('Tidak ada kredensial Supabase. Set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }
  return { url: url.replace(/\/+$/, ''), key, jenis };
}

async function getJson(baseUrl, key, pathApi) {
  const res = await fetch(baseUrl + pathApi, {
    headers: { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json' }
  });
  const teks = await res.text();
  if (!res.ok) {
    const e = new Error('HTTP ' + res.status + ' untuk ' + pathApi + ': ' + teks.slice(0, 200));
    e.status = res.status;
    throw e;
  }
  try { return JSON.parse(teks); } catch (e) { return teks; }
}

async function utama() {
  const { url, key, jenis } = kredensial();
  console.log('Supabase :', url);
  console.log('Kunci    :', jenis === 'service_role' ? 'service_role (RAHASIA - jangan bagikan)' : jenis);
  if (jenis !== 'service_role') {
    console.log('CATATAN  : memakai kunci publik. Bila RLS membatasi baris, ekspor bisa tidak lengkap.');
  }

  const tgl = new Date().toISOString().slice(0, 10);
  const jam = new Date().toISOString().slice(11, 19).replace(/:/g, '');
  const folder = path.join(ROOT, 'backup', 'supabase-' + tgl + '_' + jam);
  fs.mkdirSync(folder, { recursive: true });

  // Daftar tabel: dicoba dari katalog; fallback ke daftar yang dipakai aplikasi.
  let tabel = [];
  try {
    const katalog = await getJson(url, key, '/rest/v1/');
    if (katalog && typeof katalog === 'object' && !Array.isArray(katalog)) {
      tabel = Object.keys(katalog).filter(function (t) {
        return katalog[t] && katalog[t].definitions;
      });
    }
  } catch (e) {
    console.log('Katalog tabel tidak bisa dibaca:', e.message);
  }
  const BAKU = ['dokumen', 'jurnal'];
  BAKU.forEach(function (t) { if (tabel.indexOf(t) === -1) tabel.push(t); });
  tabel.sort();

  const ringkasan = { dibuat_pada: new Date().toISOString(), sumber: url, kunci: jenis, tabel: {} };

  for (const t of tabel) {
    try {
      const rows = await getJson(url, key, '/rest/v1/' + encodeURIComponent(t) + '?select=*&limit=100000');
      const n = Array.isArray(rows) ? rows.length : 0;
      fs.writeFileSync(path.join(folder, t + '.json'), JSON.stringify(rows, null, 1), 'utf8');
      ringkasan.tabel[t] = { jumlah: n, status: 'ok' };
      console.log('  tabel ' + t + ': ' + n + ' baris');
    } catch (e) {
      ringkasan.tabel[t] = { jumlah: 0, status: 'gagal', pesan: e.message };
      console.log('  tabel ' + t + ': GAGAL - ' + e.message);
    }
  }

  // Storage: daftar bucket + objek di tiap bucket.
  try {
    const buckets = await getJson(url, key, '/storage/v1/bucket');
    const daftar = Array.isArray(buckets) ? buckets : (buckets && buckets.data) || [];
    ringkasan.storage = {};
    for (const b of daftar) {
      const nama = b.name || b.id;
      try {
        const obj = await getJson(url, key, '/storage/v1/object/list/' + encodeURIComponent(nama) + '?limit=1000&offset=0');
        const items = Array.isArray(obj) ? obj : (obj && obj.data) || [];
        fs.writeFileSync(path.join(folder, 'storage-' + nama + '.json'), JSON.stringify(items, null, 1), 'utf8');
        ringkasan.storage[nama] = { jumlah: items.length, status: 'ok' };
        console.log('  bucket ' + nama + ': ' + items.length + ' objek');
      } catch (e) {
        ringkasan.storage[nama] = { jumlah: 0, status: 'gagal', pesan: e.message };
        console.log('  bucket ' + nama + ': GAGAL - ' + e.message);
      }
    }
  } catch (e) {
    console.log('  storage tidak bisa dibaca:', e.message);
  }

  fs.writeFileSync(path.join(folder, 'ringkasan.json'), JSON.stringify(ringkasan, null, 1), 'utf8');
  console.log('\nSelesai. Hasil di:', folder);
  console.log('Folder backup/ sudah ada di .gitignore sehingga tidak ikut repository.');
}

utama().catch(function (e) {
  console.error('GAGAL:', e && e.message ? e.message : e);
  process.exit(1);
});
