#!/usr/bin/env node
/* ======================================================================
   generate-env.js - substitusi variabel lingkungan saat build Vercel.

   Dijalankan oleh Vercel lewat `vercel.json` -> buildCommand:
       node tools/generate-env.js

   Membaca SUPABASE_URL dan SUPABASE_ANON_KEY dari environment lalu
   menulisnya ke js/env.js. Keduanya KUNCI PUBLIK (bukan rahasia).
   service_role key TIDAK PERNAH diproses di sini.

   Skrip ini sengaja TIDAK PERNAH membuat build gagal: bila variabel tidak
   ada, nilai yang sudah ada di js/env.js tetap dipakai apa adanya.
   ====================================================================== */

const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '..', 'js', 'env.js');

const url = String(process.env.SUPABASE_URL || '').trim();
const key = String(process.env.SUPABASE_ANON_KEY || '').trim();

let isi;
if (url && key) {
  isi = [
    '/* Dibuat otomatis oleh tools/generate-env.js saat build - jangan diedit manual. */',
    'window.SUPABASE_CONFIG = {',
    '  url: ' + JSON.stringify(url) + ',',
    '  anonKey: ' + JSON.stringify(key) + '',
    '};',
    ''
  ].join('\n');
  console.log('generate-env: SUPABASE_URL + SUPABASE_ANON_KEY terisi dari environment.');
} else if (fs.existsSync(OUT)) {
  console.log('generate-env: variabel lingkungan tidak ada, js/env.js yang sudah ada tetap dipakai.');
  process.exit(0);
} else {
  isi = [
    '/* Dibuat oleh tools/generate-env.js - nilai kosong berarti memakai',
    '   konfigurasi bawaan di js/cloud.js. */',
    'window.SUPABASE_CONFIG = window.SUPABASE_CONFIG || { url: "", anonKey: "" };',
    ''
  ].join('\n');
  console.log('generate-env: membuat js/env.js kosong (memakai konfigurasi bawaan).');
}

try {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, isi, 'utf8');
} catch (e) {
  console.log('generate-env: gagal menulis js/env.js -', e && e.message);
}
process.exit(0);
