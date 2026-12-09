#!/usr/bin/env node
/* ======================================================================
   firestore-ekspor.js - ekspor SELURUH data Firebase ke folder backup/

   Pemakaian:
     node tools/firestore-ekspor.js                 # ekspor penuh
     node tools/firestore-ekspor.js --hanya-inventaris

   Isi backup/firestore-YYYY-MM-DD/:
     koleksi/<nama>.json   semua dokumen Firestore per koleksi
     storage.json          daftar berkas Firebase Storage
     auth.json             daftar pengguna Firebase Auth
     ringkasan.json        jumlah + daftar ID (untuk pencocokan dengan Supabase)

   Kredensial: token OAuth `firebase login` dibaca dari configstore
   firebase-tools SAAT BERJALAN saja. Tidak ada token/kunci yang pernah
   ditulis ke repository. Berkas backup/ sudah ada di .gitignore.
   ====================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');

const PROJECT_ID = 'pb-trisula-surabaya';
const ROOT = path.resolve(__dirname, '..');
const CONFIGSTORE = path.join(process.env.USERPROFILE || process.env.HOME, '.config', 'configstore', 'firebase-tools.json');
const FT_API = path.join(process.env.APPDATA || process.env.HOME, 'npm', 'node_modules', 'firebase-tools', 'lib', 'api.js');

function fail(p) { console.error('ERROR: ' + p); process.exit(1); }

function bacaConfigstore() {
  if (!fs.existsSync(CONFIGSTORE)) fail('configstore firebase-tools tidak ditemukan. Jalankan `firebase login`.');
  return JSON.parse(fs.readFileSync(CONFIGSTORE, 'utf8'));
}

function kredensialKlien() {
  if (!fs.existsSync(FT_API)) fail('firebase-tools tidak ditemukan di ' + FT_API);
  const api = require(FT_API);
  return { clientId: api.clientId(), clientSecret: api.clientSecret() };
}

async function tokenAkses(cfg) {
  const t = cfg.tokens || {};
  if (t.access_token && Number(t.expires_at || 0) - Date.now() > 60 * 1000) return t.access_token;
  if (!t.refresh_token) fail('refresh_token tidak ada. Jalankan `firebase login` ulang.');
  const { clientId, clientSecret } = kredensialKlien();
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId, client_secret: clientSecret,
      refresh_token: t.refresh_token, grant_type: 'refresh_token'
    }).toString()
  });
  const json = await res.json();
  if (!res.ok) fail('gagal memperbarui token: ' + JSON.stringify(json));
  t.access_token = json.access_token;
  t.expires_at = Date.now() + Number(json.expires_in || 3600) * 1000;
  cfg.tokens = t;
  fs.writeFileSync(CONFIGSTORE, JSON.stringify(cfg, null, 2));
  return t.access_token;
}

/* ---- decode nilai Firestore REST -> JS polos ---- */
function decode(v) {
  if (v === null || v === undefined) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('bytesValue' in v) return v.bytesValue;
  if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(decode);
  if ('mapValue' in v) return decodeFields((v.mapValue && v.mapValue.fields) || {});
  return null;
}
function decodeFields(fields) {
  const out = {};
  Object.keys(fields || {}).forEach(k => { out[k] = decode(fields[k]); });
  return out;
}

async function authGet(token, url) {
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  const teks = await res.text();
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url + ' :: ' + teks.slice(0, 200));
  try { return JSON.parse(teks); } catch (e) { return {}; }
}

async function authPost(token, url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const teks = await res.text();
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url + ' :: ' + teks.slice(0, 200));
  try { return JSON.parse(teks); } catch (e) { return {}; }
}

/* ---- daftar koleksi root Firestore ---- */
async function daftarKoleksi(token) {
  const url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID +
    '/databases/(default)/documents:listCollectionIds';
  const out = [];
  let pageToken = '';
  do {
    const j = await authPost(token, url, { pageSize: 300, pageToken: pageToken || undefined });
    (j.collectionIds || []).forEach(c => out.push(c));
    pageToken = j.nextPageToken || '';
  } while (pageToken);
  return out.sort();
}

/* ---- semua dokumen satu koleksi (dengan sub-koleksi sederhana) ---- */
async function bacaKoleksi(token, koleksi) {
  const out = [];
  let pageToken = '';
  do {
    const url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID +
      '/databases/(default)/documents/' + encodeURIComponent(koleksi) +
      '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const j = await authGet(token, url);
    (j.documents || []).forEach(d => {
      const id = String(d.name || '').split('/').pop();
      const data = decodeFields(d.fields || {});
      data.id = data.id || id;
      data.__path = String(d.name || '');
      out.push(data);
    });
    pageToken = j.nextPageToken || '';
  } while (pageToken);
  return out;
}

/* ---- Firebase Storage ---- */
async function daftarStorage(token) {
  const bucket = PROJECT_ID + '.appspot.com';
  const out = [];
  let pageToken = '';
  try {
    do {
      const url = 'https://firebasestorage.googleapis.com/v0/b/' + bucket + '/o?maxResults=1000' +
        (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
      const j = await authGet(token, url);
      (j.items || []).forEach(it => {
        out.push({
          name: it.name,
          bucket: it.bucket,
          size: Number(it.size || 0),
          contentType: it.contentType || '',
          updated: it.updated || '',
          md5Hash: it.md5Hash || ''
        });
      });
      pageToken = j.nextPageToken || '';
    } while (pageToken);
  } catch (e) {
    out.push({ galat: String(e && e.message || e) });
  }
  return { bucket: bucket, berkas: out };
}

/* ---- Firebase Auth ---- */
async function daftarAuth(token) {
  const out = [];
  let pageToken = '';
  try {
    do {
      const j = await authPost(token,
        'https://identitytoolkit.googleapis.com/v1/projects/' + PROJECT_ID + '/accounts:query',
        { pageSize: 500, pageToken: pageToken || undefined });
      (j.userInfo || []).forEach(u => {
        out.push({
          localId: u.localId,
          email: u.email || '',
          displayName: u.displayName || '',
          providerId: (u.providerUserInfo || []).map(p => p.providerId).join(','),
          createdAt: u.createdAt || '',
          lastLoginAt: u.lastLoginAt || '',
          disabled: !!u.disabled
        });
      });
      pageToken = j.nextPageToken || '';
    } while (pageToken);
  } catch (e) {
    out.push({ galat: String(e && e.message || e) });
  }
  return out;
}

async function utama() {
  const hanyaInventaris = process.argv.indexOf('--hanya-inventaris') !== -1;
  const cfg = bacaConfigstore();
  const token = await tokenAkses(cfg);
  console.log('Firebase project : ' + PROJECT_ID);
  console.log('Login sebagai    : ' + ((cfg.user && cfg.user.email) || '(tidak diketahui)'));

  const tgl = new Date().toISOString().slice(0, 10);
  const folder = path.join(ROOT, 'backup', 'firestore-' + tgl);
  if (!hanyaInventaris) fs.mkdirSync(path.join(folder, 'koleksi'), { recursive: true });

  const ringkasan = {
    dibuat_pada: new Date().toISOString(),
    project: PROJECT_ID,
    koleksi: {},
    storage: null,
    auth: null
  };

  // 1. Koleksi Firestore
  const koleksi = await daftarKoleksi(token);
  console.log('Koleksi Firestore: ' + (koleksi.length ? koleksi.join(', ') : '(kosong)'));
  for (const k of koleksi) {
    const rows = await bacaKoleksi(token, k);
    ringkasan.koleksi[k] = {
      jumlah: rows.length,
      ids: rows.map(r => String(r.id || '')).sort()
    };
    if (!hanyaInventaris) {
      fs.writeFileSync(path.join(folder, 'koleksi', k + '.json'), JSON.stringify(rows, null, 1), 'utf8');
    }
    console.log('  ' + k + ': ' + rows.length + ' dokumen');
  }

  // 2. Storage
  const stor = await daftarStorage(token);
  ringkasan.storage = {
    bucket: stor.bucket,
    jumlah: (stor.berkas || []).filter(b => !b.galat).length,
    totalUkuran: (stor.berkas || []).reduce((n, b) => n + (b.size || 0), 0),
    galat: (stor.berkas || []).filter(b => b.galat).map(b => b.galat)
  };
  console.log('Storage ' + stor.bucket + ': ' + ringkasan.storage.jumlah + ' berkas, ' +
    Math.round(ringkasan.storage.totalUkuran / 1024) + ' KB');
  if (!hanyaInventaris) {
    fs.writeFileSync(path.join(folder, 'storage.json'), JSON.stringify(stor, null, 1), 'utf8');
  }

  // 3. Auth
  const akun = await daftarAuth(token);
  ringkasan.auth = {
    jumlah: akun.filter(a => !a.galat).length,
    localIds: akun.filter(a => a.localId).map(a => a.localId).sort(),
    galat: akun.filter(a => a.galat).map(a => a.galat)
  };
  console.log('Firebase Auth: ' + ringkasan.auth.jumlah + ' pengguna');
  if (!hanyaInventaris) {
    fs.writeFileSync(path.join(folder, 'auth.json'), JSON.stringify(akun, null, 1), 'utf8');
  }

  if (!hanyaInventaris) {
    fs.writeFileSync(path.join(folder, 'ringkasan.json'), JSON.stringify(ringkasan, null, 1), 'utf8');
    console.log('\nSelesai. Backup di: ' + folder);
    console.log('Folder backup/ sudah ada di .gitignore sehingga tidak ikut repository.');
  } else {
    console.log('\nRingkasan:\n' + JSON.stringify(ringkasan, null, 1));
  }
}

utama().catch(e => { console.error('GAGAL: ' + (e && e.message ? e.message : e)); process.exit(1); });
