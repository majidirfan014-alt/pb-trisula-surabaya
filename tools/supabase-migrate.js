#!/usr/bin/env node
/*
 * Migrasi data Firestore (Firebase) -> Supabase tabel "dokumen".
 *
 * Pemakaian:
 *   node tools/supabase-migrate.js <supabaseUrl> <anonKey> [koleksi ...]
 *
 * Contoh:
 *   node tools/supabase-migrate.js https://xxxx.supabase.co eyJhbGci...
 *   node tools/supabase-migrate.js https://xxxx.supabase.co eyJhbGci... log_parameters test_types
 *
 * Bila nama koleksi diberikan, hanya koleksi tersebut yang dimigrasi.
 *
 * - Sumber: Firestore proyek pb-trisula-surabaya (masih bisa dibaca publik
 *   selama rules lama terbuka).
 * - Tujuan: tabel public.dokumen (jalankan tools/supabase-schema.sql dulu).
 * - Bersifat UPSERT (tidak menghapus data di Supabase), aman diulang.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const FIREBASE = {
  projectId: 'pb-trisula-surabaya',
  apiKey: 'AIzaSyDzYnBoTWUFaO2CY0M5QmoPk8U6Q5X7JFo'
};

const KOLEKSI = [
  'users', 'athletes', 'matches', 'logbook_entries',
  'jadwal_sesi', 'lokasi_latihan', 'landing', 'foto_landing',
  'log_parameters', 'test_types', 'attendance',
  'physical_tests', 'monitoring'
];

function fail(pesan) {
  console.error('ERROR: ' + pesan);
  process.exit(1);
}

// Decode nilai Firestore REST (tipe protobuf JSON) ke JS polos.
function decode(v) {
  if (v === null || v === undefined) return null;
  if (Object.prototype.hasOwnProperty.call(v, 'stringValue')) return v.stringValue;
  if (Object.prototype.hasOwnProperty.call(v, 'integerValue')) return Number(v.integerValue);
  if (Object.prototype.hasOwnProperty.call(v, 'doubleValue')) return Number(v.doubleValue);
  if (Object.prototype.hasOwnProperty.call(v, 'booleanValue')) return v.booleanValue;
  if (Object.prototype.hasOwnProperty.call(v, 'nullValue')) return null;
  if (Object.prototype.hasOwnProperty.call(v, 'timestampValue')) return v.timestampValue;
  if (Object.prototype.hasOwnProperty.call(v, 'bytesValue')) return v.bytesValue;
  if (Object.prototype.hasOwnProperty.call(v, 'arrayValue')) {
    return ((v.arrayValue && v.arrayValue.values) || []).map(decode);
  }
  if (Object.prototype.hasOwnProperty.call(v, 'mapValue')) {
    return decodeFields((v.mapValue && v.mapValue.fields) || {});
  }
  return null;
}

function decodeFields(fields) {
  const out = {};
  Object.keys(fields || {}).forEach(function (k) {
    out[k] = decode(fields[k]);
  });
  return out;
}

async function bacaFirestore(koleksi) {
  const url = 'https://firestore.googleapis.com/v1/projects/' + FIREBASE.projectId +
    '/databases/(default)/documents/' + koleksi + '?pageSize=1000&key=' + FIREBASE.apiKey;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) {
    console.warn('  lewati ' + koleksi + ': HTTP ' + res.status + ' ' + await res.text());
    return [];
  }
  const json = await res.json();
  return (json.documents || []).map(function (d) {
    const data = decodeFields(d.fields || {});
    if (!data.id) data.id = String(d.name || '').split('/').pop();
    return data;
  });
}

async function tulisSupabase(base, anonKey, koleksi, rows) {
  if (!rows.length) return 0;
  const body = rows.map(function (r) {
    return {
      koleksi: koleksi,
      id: String(r.id || 'config'),
      data: r,
      diperbarui_pada: new Date().toISOString()
    };
  });
  const res = await fetch(base + '/rest/v1/dokumen', {
    method: 'POST',
    headers: {
      'apikey': anonKey,
      'Authorization': 'Bearer ' + anonKey,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    fail('gagal menulis ' + koleksi + ' ke Supabase: HTTP ' + res.status + ' ' + await res.text());
  }
  return rows.length;
}

async function utama() {
  const url = String(process.argv[2] || '').replace(/\/+$/, '');
  const anonKey = String(process.argv[3] || '');
  const pilih = process.argv.slice(4).filter(Boolean);
  if (!url || !anonKey) {
    fail('pemakaian: node tools/supabase-migrate.js <supabaseUrl> <anonKey> [koleksi ...]');
  }
  let daftar = KOLEKSI;
  if (pilih.length) {
    const tidakDikenal = pilih.filter(function (k) { return KOLEKSI.indexOf(k) === -1; });
    if (tidakDikenal.length) fail('koleksi tidak dikenal: ' + tidakDikenal.join(', '));
    daftar = pilih;
  }

  // Uji koneksi tujuan.
  const uji = await fetch(url + '/rest/v1/dokumen?select=koleksi&limit=1', {
    method: 'GET',
    headers: { 'apikey': anonKey, 'Authorization': 'Bearer ' + anonKey }
  });
  if (!uji.ok) {
    fail('Supabase tidak terjangkau / tabel belum ada (HTTP ' + uji.status + '). ' +
      'Pastikan tools/supabase-schema.sql sudah dijalankan. ' + await uji.text());
  }

  let total = 0;
  for (const k of daftar) {
    const rows = await bacaFirestore(k);
    const n = await tulisSupabase(url, anonKey, k, rows);
    console.log((n ? 'OK  ' : '-   ') + k + ': ' + n + ' dokumen');
    total += n;
  }
  console.log('\nMigrasi selesai: ' + total + ' dokumen ditulis ke ' + url);
}

utama().catch(function (e) {
  fail((e && e.message) || String(e));
});
