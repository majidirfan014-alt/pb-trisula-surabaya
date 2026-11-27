#!/usr/bin/env node
/*
 * Uji integrasi js/cloud.js (backend Supabase) terhadap mock server lokal.
 * Jalankan: node tools/uji-lokal/uji-supabase.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { buatMock } = require('./mock-supabase.js');

const ROOT = path.resolve(__dirname, '..', '..');
const hasil = [];

function assert(nama, kondisi, detail) {
  hasil.push({ nama: nama, ok: !!kondisi, detail: detail || '' });
}

function tunda(ms) {
  return new Promise(function (r) { setTimeout(r, ms || 60); });
}

function buatSandbox(urlMock, isiStore) {
  const merge = {};
  const subscribers = [];
  const storeData = Object.assign({
    users: [], athletes: [], matches: [], logbook_entries: [],
    jadwal_sesi: [], lokasi_latihan: []
  }, isiStore || {});

  const ctx = {
    console: console,
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    Date: Date, Math: Math, JSON: JSON, Promise: Promise,
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    atob: function (s) { return Buffer.from(String(s), 'base64').toString('binary'); },
    btoa: function (s) { return Buffer.from(String(s), 'binary').toString('base64'); },
    fetch: fetch,
    Blob: Blob,
    localStorage: {
      _d: {},
      getItem: function (k) { return this._d[k] === undefined ? null : this._d[k]; },
      setItem: function (k, v) { this._d[k] = String(v); },
      removeItem: function (k) { delete this._d[k]; }
    }
  };
  ctx.window = ctx;
  ctx.CONFIG = { PREFIX: 'pbts_' };
  ctx.File = File;
  ctx.Store = {
    all: function (n) { return (storeData[n] || []).slice(); },
    subscribe: function (n, fn) { subscribers.push({ n: n, fn: fn }); return function () {}; },
    // Seperti Store.asli: gabungkan baris cloud + lokal (union by id).
    muatDariLuar: function (n, rows) {
      merge[n] = rows;
      var ada = {};
      (storeData[n] || []).forEach(function (r) { ada[String(r.id)] = true; });
      storeData[n] = (storeData[n] || []).slice();
      (rows || []).forEach(function (r) {
        if (!ada[String(r.id)]) {
          storeData[n].push(r);
          ada[String(r.id)] = true;
        }
      });
      return true;
    },
    update: function () {}
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'cloud.js'), 'utf8'), ctx, { filename: 'cloud.js' });
  ctx.Cloud.KONFIG.url = urlMock;
  ctx.Cloud.KONFIG.anonKey = 'uji';
  return { ctx: ctx, merge: merge, subscribers: subscribers, storeData: storeData };
}

async function utama() {
  const mock = buatMock();
  await new Promise(function (r) { mock.server.listen(0, r); });
  const url = 'http://127.0.0.1:' + mock.server.address().port;

  // ---------- 1. Roundtrip tulis -> muat koleksi ----------
  let s = buatSandbox(url);
  let ok = await s.ctx.Cloud.koleksiTulis('users', [
    { id: 'u1', nama: 'A' },
    { id: 'u2', nama: 'B' }
  ]);
  assert('koleksiTulis menyimpan baris ke tabel dokumen', ok && mock.jumlah('users') === 2,
    'jumlah=' + mock.jumlah('users'));
  let rows = await s.ctx.Cloud.koleksiMuat('users');
  assert('koleksiMuat membaca kembali data yang sama',
    Array.isArray(rows) && rows.length === 2 && rows.some(function (r) { return r.id === 'u1' && r.nama === 'A'; }),
    JSON.stringify(rows));

  // ---------- 2. Semantik timpa: hapus ikut tersinkron ----------
  ok = await s.ctx.Cloud.koleksiTulis('users', [{ id: 'u1', nama: 'A2' }]);
  assert('koleksiTulis menghapus dokumen yang tidak ada lagi di lokal',
    ok && mock.jumlah('users') === 1 && mock.isi('users', 'u1').nama === 'A2',
    'jumlah=' + mock.jumlah('users'));

  // ---------- 3. Gagal muat != koleksi kosong (anti-hapus) ----------
  const sMati = buatSandbox('http://127.0.0.1:1');
  sMati.ctx.Cloud.koleksiMuat('users').then(function () {}, function () {});
  const rowsMati = await sMati.ctx.Cloud.koleksiMuat('users');
  assert('koleksiMuat saat koneksi gagal -> null (bukan [])',
    rowsMati === null, String(rowsMati));
  const tulisMati = await sMati.ctx.Cloud.koleksiTulis('users', [{ id: 'x', nama: 'X' }]);
  assert('koleksiTulis saat koneksi gagal -> false (tidak menghapus cloud)',
    tulisMati === false, String(tulisMati));

  // ---------- 4. Foto: simpan banyak, hapus satu (tidak ikut-ikutan) ----------
  const foto1 = await s.ctx.Cloud.fotoDbSimpan('data:image/png;base64,AAAA');
  const foto2 = await s.ctx.Cloud.fotoDbSimpan('data:image/png;base64,BBBB');
  assert('fotoDbSimpan membuat dokumen foto', !!foto1 && !!foto2 && mock.jumlah('foto_landing') === 2,
    'jumlah=' + mock.jumlah('foto_landing'));
  const semuaFoto = await s.ctx.Cloud.fotoDbSemua();
  assert('fotoDbSemua membaca semua foto', Array.isArray(semuaFoto) && semuaFoto.length === 2);
  await s.ctx.Cloud.fotoDbHapus(foto1);
  assert('fotoDbHapus hanya menghapus satu foto', mock.jumlah('foto_landing') === 1 &&
    mock.isi('foto_landing', foto2) !== undefined);

  // ---------- 5. Ringkasan publik ----------
  await s.ctx.Cloud.ringkasanTulis({ jumlahAtlet: 12, jumlahAsisten: 3 });
  const rk = await s.ctx.Cloud.ringkasanBaca();
  assert('ringkasanTulis/Baca roundtrip angka',
    rk && rk.jumlahAtlet === 12 && rk.jumlahAsisten === 3, JSON.stringify(rk));

  // ---------- 6. Unggah Storage -> URL publik -> hapus ----------
  const blob = new Blob([Buffer.from('foto-uji')], { type: 'image/jpeg' });
  const file = new File([blob], 'uji.jpg', { type: 'image/jpeg' });
  const urlFoto = await s.ctx.Cloud.unggahPublik(file, 'foto/atlet', 'uji.jpg');
  assert('unggahPublik mengembalikan URL Storage publik',
    typeof urlFoto === 'string' && urlFoto.indexOf('/storage/v1/object/public/foto/') !== -1, urlFoto);
  const adaObjek = mock.storage.size === 1;
  const dihapus = await s.ctx.Cloud.hapusFile(urlFoto);
  assert('hapusFile menghapus objek Storage milik sendiri', adaObjek && dihapus === true && mock.storage.size === 0);

  // ---------- 7. Push awal koleksi kosong + tahan push saat pull lambat ----------
  const mock2 = buatMock();
  await new Promise(function (r) { mock2.server.listen(0, r); });
  const url2 = 'http://127.0.0.1:' + mock2.server.address().port;
  mock2.benih('matches', [{ id: 'm1', hasil: 'Menang' }]);
  mock2.benih('users', [{ id: 'uA', nama: 'A' }, { id: 'uB', nama: 'B' }]);
  mock2.opsi.tundaGet = 1200; // pull lambat

  const s2 = buatSandbox(url2, {
    users: [{ id: 'lokal1', nama: 'Lokal' }],
    matches: [{ id: 'm0', hasil: 'Kalah' }],
    logbook_entries: [{ id: 'lb1', catatan: 'uji' }]
  });
  s2.ctx.Cloud.mulaiSinkron();
  // Ubah data lokal SEBELUM pull selesai -> push harus tertahan.
  s2.subscribers.forEach(function (sub) {
    if (sub.n === 'users') sub.fn();
  });
  await tunda(1100); // debounce 900ms sudah lewat, tetapi pull belum selesai
  assert('Push tertahan selama pull berlangsung (anti-hapus data cloud)',
    mock2.jumlah('users') === 2, 'users cloud=' + mock2.jumlah('users'));
  await tunda(4500); // pull selesai + push tertunda ter-flush (termasuk GET tertunda 1200ms)
  assert('Setelah pull selesai: data lokal tergabung & terunggah tanpa menghapus cloud',
    mock2.jumlah('users') === 3 && mock2.isi('users', 'lokal1') !== undefined &&
    mock2.isi('users', 'uA') !== undefined, 'users=' + mock2.jumlah('users'));
  assert('Pull awal menggabungkan data cloud ke lokal (matches)',
    Array.isArray(s2.merge.matches) && s2.merge.matches.length === 1 &&
    s2.merge.matches[0].id === 'm1' && s2.storeData.matches.length === 2,
    JSON.stringify(s2.merge.matches));
  assert('Push awal untuk koleksi yang kosong di cloud (logbook_entries)',
    mock2.jumlah('logbook_entries') === 1 && mock2.isi('logbook_entries', 'lb1') !== undefined,
    'logbook=' + mock2.jumlah('logbook_entries'));
  mock2.server.close();

  // ---------- 8. Konfigurasi kosong -> nonaktif dengan pesan jelas ----------
  const s3 = buatSandbox(url);
  s3.ctx.Cloud.KONFIG.anonKey = '';
  const ok3 = await s3.ctx.Cloud.init();
  const diag = s3.ctx.Cloud.diagnosa();
  assert('Tanpa anon key: cloud nonaktif (aplikasi tetap jalan lokal)',
    ok3 === false && diag.konfigKurang.indexOf('anonKey') !== -1 && !!diag.galatMuat,
    diag.galatMuat);

  mock.server.close();

  // ---------- Laporan ----------
  const jmlOk = hasil.filter(function (h) { return h.ok; }).length;
  hasil.forEach(function (h) {
    console.log((h.ok ? 'OK   ' : 'GAGAL') + ' | ' + h.nama + (h.detail ? ' | ' + h.detail : ''));
  });
  console.log('\nRINGKASAN: ' + jmlOk + '/' + hasil.length + ' lulus');
  if (jmlOk !== hasil.length) process.exit(1);
}

utama().catch(function (e) {
  console.error('FATAL: ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
