#!/usr/bin/env node
/* ======================================================================
   uji-login-superadmin-eks.js - reproduksi PERSIS alur
   EkskulAuth.login('superadmin', ...) dengan seluruh modul produksi asli
   (config, utils, store, auth, akun-auth, supabase-auth, ekskul-store).
   Hanya satu langkah yang ditiru: verifikasi kata sandi ke
   POST /auth/v1/token (karena kata sandi asli tidak diketahui) -
   dipalsukan SUKSES, sehingga semua logika setelahnya adalah kode asli.

   Kasus uji:
     A. perangkat KOSONG (Store.init membuat usr_superadmin dari seed)
     B. perangkat dengan DUA record superadmin (basi + asli, kondisi
        produksi saat ini)
     C. pesan galat yang muncul bila verifikasi kata sandi gagal
   ===================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

let lulus = 0, gagal = 0;
function cek(nama, kondisi, detail) {
  if (kondisi) { lulus++; console.log('  LULUS  ' + nama); }
  else { gagal++; console.log('  GAGAL  ' + nama + (detail ? '  -> ' + detail : '')); }
}

// ---- localStorage simulasi (di-reset tiap kasus = perangkat berbeda) ---
const storeMap = new Map();
global.localStorage = {
  getItem: function (k) { return storeMap.has(k) ? storeMap.get(k) : null; },
  setItem: function (k, v) { storeMap.set(k, String(v)); },
  removeItem: function (k) { storeMap.delete(k); },
  key: function (i) { return Array.from(storeMap.keys())[i] || null; },
  get length() { return storeMap.size; }
};
global.window = {
  SUPABASE_CONFIG: {
    url: 'https://ezhdjhusesuwnngurouj.supabase.co',
    anonKey: 'sb_publishable_y4stesbeGz8o-npBQG5epA_EgYYMcod'
  },
  crypto: globalThis.crypto,
  addEventListener: function () {},
  removeEventListener: function () {}
};

// ---- fetch: tiru HANYA /auth/v1/token; sisanya jaringan asli -----------
let modeSandi = 'benar'; // 'benar' | 'salah'
const fetchAsli = global.fetch;
global.fetch = function (url, opsi) {
  const u = String(url || '');
  if (u.indexOf('/auth/v1/token?grant_type=password') !== -1) {
    if (modeSandi === 'salah') {
      return Promise.resolve({
        ok: false, status: 400,
        json: function () {
          return Promise.resolve({ error_description: 'Invalid login credentials' });
        },
        text: function () {
          return Promise.resolve('{"error_description":"Invalid login credentials"}');
        }
      });
    }
    return Promise.resolve({
      ok: true, status: 200,
      json: function () {
        return Promise.resolve({
          access_token: 'jwt-tiruan',
          refresh_token: 'rt-tiruan',
          expires_in: 3600,
          user: {
            id: 'e46b10c7-73a9-437f-a5e4-01429997f151',
            email: 'superadmin@pbtrisula.local',
            user_metadata: { username: 'superadmin', nama: 'Ahmad Fauzi', peran: 'superadmin' }
          }
        });
      },
      text: function () {
        return Promise.resolve(JSON.stringify({ access_token: 'jwt-tiruan' }));
      }
    });
  }
  return fetchAsli.apply(globalThis, arguments);
};

// ---- muat modul produksi apa adanya ------------------------------------
for (const f of ['js/config.js', 'js/utils.js', 'js/store.js', 'js/akun-auth.js',
                 'js/auth.js', 'js/supabase-auth.js', 'js/ekskul-store.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
}
const EkskulAuth = global.EkskulAuth;
const EkskulStore = global.EkskulStore;
const Store = global.Store;
if (!EkskulAuth || !EkskulStore || !Store) fail('modul gagal dimuat.');
function fail(p) { console.error('ERROR: ' + p); process.exit(1); }

const DUA_RECORD = [
  {
    id: 'usr_superadmin', nama: 'Ahmad Fauzi', username: 'superadmin',
    role: 'pelatih_kepala', status: 'aktif', userId: null,
    sandi_belum_diatur: true, password_hash: '', password_salt: ''
  },
  {
    id: 'users_mv107c2jp3kia', nama: 'Ahmad Fauzi', username: 'superadmin',
    role: 'pelatih_kepala', status: 'aktif',
    userId: 'e46b10c7-73a9-437f-a5e4-01429997f151',
    akun_login: 'aktif', password_hash: 'hash', password_salt: 'salt'
  }
];

async function kasus(nama, siapkan, perintah) {
  console.log('\n' + nama);
  storeMap.clear();
  global.App = undefined;
  await siapkan();
  try {
    const hasil = await perintah();
    return { ok: true, hasil };
  } catch (e) {
    return { ok: false, e };
  }
}

(async function utama() {
  console.log('=== UJI LOGIN SUPERADMIN EKSKUL (modul produksi) ===');

  // ---- A. perangkat kosong ------------------------------------------
  const A = await kasus('Kasus A - perangkat KOSONG (baru, localStorage kosong)', async function () {
    await EkskulStore.init();
    await Store.init();
  }, function () {
    return EkskulAuth.login('superadmin', 'PwTiruan-123');
  });
  cek('A: login superadmin di perangkat kosong', A.ok,
    A.ok ? JSON.stringify({ role: A.hasil && A.hasil.role, userId: A.hasil && A.hasil.userId, perluGanti: A.hasil && A.hasil.perluGantiSandi })
         : ('"' + (A.e && A.e.message) + '"'));
  cek('A: sesi berperan superadmin', A.ok && A.hasil && A.hasil.role === 'superadmin', '');

  // ---- B. perangkat dengan dua record (kondisi produksi) -------------
  const B = await kasus('Kasus B - DUA record superadmin (basi + asli)', async function () {
    await EkskulStore.init();
    await Store.init();
    for (const r of DUA_RECORD) Store.insert('users', JSON.parse(JSON.stringify(r)));
  }, function () {
    return EkskulAuth.login('superadmin', 'PwTiruan-123');
  });
  cek('B: login superadmin TIDAK terhalang', B.ok,
    B.ok ? JSON.stringify({ role: B.hasil && B.hasil.role, userId: B.hasil && B.hasil.userId, perluGanti: B.hasil && B.hasil.perluGantiSandi })
         : ('"' + (B.e && B.e.message) + '"'));
  cek('B: sesi berperan superadmin', B.ok && B.hasil && B.hasil.role === 'superadmin', '');
  cek('B: tidak dipaksa ganti kata sandi', B.ok && !(B.hasil && B.hasil.perluGantiSandi), '');

  // ---- C. verifikasi kata sandi gagal -> pesan yang benar ------------
  modeSandi = 'salah';
  const C = await kasus('Kasus C - kata sandi salah (pesan harus Indonesia)', async function () {
    await EkskulStore.init();
    await Store.init();
    for (const r of DUA_RECORD) Store.insert('users', JSON.parse(JSON.stringify(r)));
  }, function () {
    return EkskulAuth.login('superadmin', 'SalahTotal');
  });
  cek('C: gagal dengan pesan Indonesia yang jelas',
    !C.ok && !!C.e && /Nama pengguna atau kata sandi salah|menunggu|dinonaktifkan/.test(C.e.message),
    '"' + (C.e && C.e.message) + '"');
  modeSandi = 'benar';

  console.log('\n=== HASIL: ' + lulus + ' lulus, ' + gagal + ' gagal ===');
  process.exit(gagal ? 1 : 0);
})().catch(function (e) {
  console.error('\nERROR: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
