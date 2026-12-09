#!/usr/bin/env node
/* ======================================================================
   gabung-migrasi.js - gabungkan berkas migrasi SQL menjadi SATU berkas
   supaya cukup ditempel SEKALI di Supabase Dashboard > SQL Editor.

   Pemakaian:  node tools/gabung-migrasi.js

   Hasil: supabase/JALANKAN-SEMUA-URUT.sql  (hasil generate - jangan diedit
   manual; ubah berkas di supabase/migrations/ lalu jalankan skrip ini lagi)
   ====================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'supabase', 'migrations');
const OUT = path.join(ROOT, 'supabase', 'JALANKAN-SEMUA-URUT.sql');

const URUTAN = [
  '20261207_0001_jurnal_harian.sql',
  '20261208_0001_skema_lengkap.sql',
  '20261208_0002_rls_storage_auth.sql',
  '20261208_0003_daftar_atlet_excel.sql'
];

const kepala = [
  '-- =====================================================================',
  '-- HASIL GENERATE (tools/gabung-migrasi.js) - JANGAN diedit manual.',
  '-- Ubah berkas di supabase/migrations/ lalu jalankan ulang skripnya.',
  '--',
  '-- CARA PAKAI:',
  '--   1. Buka Supabase Dashboard -> SQL Editor',
  '--   2. Tempel SELURUH isi berkas ini, lalu klik Run',
  '--   3. Jalankan sekali saja. Semua pernyataan idempoten & non-destruktif',
  '--      (create if not exists / add column if not exists / drop policy if exists)',
  '--      sehingga aman diulang.',
  '--',
  '-- Urutan sumber:',
  ...URUTAN.map(u => '--   - supabase/migrations/' + u),
  '-- =====================================================================',
  ''
].join('\n');

let keluar = kepala;
for (const f of URUTAN) {
  const p = path.join(SRC, f);
  if (!fs.existsSync(p)) {
    console.error('ERROR: berkas tidak ditemukan: ' + p);
    process.exit(1);
  }
  const isi = fs.readFileSync(p, 'utf8');
  keluar += '\n\n-- =====================================================================\n';
  keluar += '-- >>> ' + f + '\n';
  keluar += '-- =====================================================================\n\n';
  keluar += isi.trim() + '\n';
}

fs.writeFileSync(OUT, keluar, 'utf8');
console.log('Ditulis: ' + path.relative(ROOT, OUT));
console.log('Ukuran : ' + (keluar.length / 1024).toFixed(1) + ' KB');
console.log('Sumber : ' + URUTAN.length + ' berkas migrasi');
