#!/usr/bin/env node
/* ======================================================================
   perbaiki-akun.js - perbaiki akun login yang sudah terlanjur dibuat
   tetapi tidak bisa dipakai login.

   MASALAH: akun yang dibuat lewat menu Pengguna SEBELUM perbaikan
   2026-12-09 hanya menulis hash kata sandi lokal (tabel dokumen/profil)
   dan TIDAK PERNAH membuat akun Supabase Auth. Alur login kini
   mensyaratkan akun Supabase Auth (<username>@pbtrisula.local), sehingga
   login selalu gagal.

   Skrip ini untuk setiap akun aplikasi:
     1. membuat akun Supabase Auth bila belum ada, lalu
     2. menautkan pemiliknya supaya RLS mengenali perannya:
          - Club   : tabel profil  (kolom userid)
          - Ekskul : tabel dokumen (data.userId)

   KATA SANDI: hash lokal tidak bisa dibalik, jadi kata sandi lama tidak
   bisa dipertahankan. Pilih salah satu:
     (a) tanpa opsi  -> kata sandi ACAK, ditulis ke
                        backup/perbaikan-akun-<tanggal>.txt (untuk dibagikan)
     (b) --sandi user=katasandi -> pakai kata sandi yang sudah Anda ketahui
     (c) lewati akun itu, lalu Superadmin memakai menu Pengguna ->
         "Reset Kata Sandi" (kini juga membuat akun Auth)

   PEMAKAIAN (PowerShell):
     $env:SUPABASE_URL = 'https://ezhdjhusesuwnngurouj.supabase.co'
     $env:SUPABASE_SERVICE_ROLE_KEY = 'isi-kunci-service-role'
     node tools/perbaiki-akun.js --kering          # pratinjau, tanpa tulis
     node tools/perbaiki-akun.js                   # terapkan (sandi acak)
     node tools/perbaiki-akun.js --sandi chgideon=KataSandi123

   Kunci juga bisa ditaruh di .env.local (sudah di-gitignore).
   Idempoten: akun yang sudah lengkap dilewati. AMAN diulang.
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
    for (const baris of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(baris);
      if (!m) continue;
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (!env[m[1]]) env[m[1]] = v;
    }
  }
  return env;
}

function fail(p) { console.error('\nERROR: ' + p); process.exit(1); }

// HARUS sama dengan js/akun-auth.js -> normalisasiUsername().
function normalisasiUsername(v) {
  return String(v || '').trim().toLowerCase().replace(/\s+/g, '');
}

// HARUS sama dengan public.email_internal() dan js/akun-auth.js -> emailDari().
function emailInternal(username) {
  return normalisasiUsername(username).replace(/[^a-z0-9._-]/g, '') + '@pbtrisula.local';
}

function kataSandiAcak() {
  const abjad = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = crypto.randomBytes(24);
  let out = '';
  for (let i = 0; i < 24; i++) {
    out += abjad[buf[i] % abjad.length];
    if (i === 5 || i === 11 || i === 17) out += '-';
  }
  return out;
}

// Peran aplikasi -> peran tabel profil (dibatasi CHECK constraint).
function peranProfil(role) {
  if (role === 'pelatih_kepala' || role === 'superadmin') return 'superadmin';
  if (role === 'asisten') return 'asisten';
  return 'atlet';
}

const PETA_EKS = {
  eks_sekolah: 'sekolah',
  eks_guru: 'guru',
  eks_pelatih: 'pelatih',
  eks_siswa: 'siswa'
};

// Akun uji yang sudah dibuang oleh aplikasi (lihat Auth.migrasiBersihData).
// Sisa barisnya di cloud tidak perlu diberi akun Auth.
const LEWATI = new Set(['atlet_uji_a', 'atlet_uji_b']);

(async function utama() {
  const env = bacaEnv();
  const URL = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const KUNCI = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!URL) fail('SUPABASE_URL belum diisi.');
  if (!KUNCI || KUNCI.length < 12) {
    fail([
      'SUPABASE_SERVICE_ROLE_KEY belum diisi.',
      '',
      '  1. Di terminal ini:',
      '       $env:SUPABASE_SERVICE_ROLE_KEY = "isi-kuncinya"',
      '       node tools/perbaiki-akun.js',
      '  2. Atau taruh di berkas .env.local (sudah di-gitignore).',
      '',
      'Kunci ada di: Supabase Dashboard -> Settings -> API -> "Secret keys".',
      'JANGAN menaruh kunci ini di chat/repository/berkas yang di-commit.'
    ].join('\n'));
  }
  if (KUNCI.indexOf('sb_publishable_') === 0) {
    fail('Kunci yang diisi adalah kunci PUBLIK (sb_publishable_...). ' +
      'Salin dari bagian "Secret keys" (berawalan sb_secret_).');
  }

  const arg = process.argv.slice(2);
  const kering = arg.indexOf('--kering') !== -1;
  const sandiDiketahui = {};
  for (let i = 0; i < arg.length; i++) {
    if (arg[i] === '--sandi' && arg[i + 1]) {
      const p = arg[i + 1].split('=');
      if (p.length < 2) fail('Format --sandi salah. Contoh: --sandi chgideon=KataSandi123');
      sandiDiketahui[normalisasiUsername(p[0])] = p.slice(1).join('=');
      i++;
    }
  }

  const H = {
    apikey: KUNCI, Authorization: 'Bearer ' + KUNCI,
    'Content-Type': 'application/json'
  };

  async function rest(method, api, body) {
    const r = await fetch(URL + '/rest/v1/' + api, {
      method, headers: H, body: body ? JSON.stringify(body) : undefined
    });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
    return { ok: r.ok, status: r.status, data: j };
  }

  async function auth(method, api, body) {
    const r = await fetch(URL + '/auth/v1/' + api, {
      method, headers: H, body: body ? JSON.stringify(body) : undefined
    });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
    return { ok: r.ok, status: r.status, data: j };
  }

  console.log('=== PERBAIKAN AKUN LOGIN ===');
  console.log('Supabase : ' + URL);
  console.log('Mode     : ' + (kering ? 'KERING (tidak ada yang ditulis)' : 'TERAPKAN'));
  if (Object.keys(sandiDiketahui).length) {
    console.log('Kata sandi diketahui untuk: ' + Object.keys(sandiDiketahui).join(', '));
  }
  console.log('');

  // ---- 1. akun Auth yang sudah ada ---------------------------------
  const authByEmail = {};
  {
    let halaman = 1;
    for (;;) {
      const r = await auth('GET', 'admin/users?page=' + halaman + '&per_page=200');
      if (!r.ok) fail('gagal membaca akun Auth: HTTP ' + r.status + ' ' + JSON.stringify(r.data).slice(0, 160));
      const daftar = (r.data && r.data.users) || [];
      daftar.forEach(function (u) {
        authByEmail[String(u.email || '').toLowerCase()] = u;
      });
      const lanjut = (r.data && r.data.next_page) || null;
      if (!lanjut || !daftar.length) break;
      halaman = lanjut;
    }
  }
  console.log('Akun Supabase Auth ada: ' + Object.keys(authByEmail).length);

  // ---- 2. kumpulkan akun aplikasi ----------------------------------
  const akun = [];
  const qUsers = await rest('GET', 'dokumen?select=id,data&koleksi=eq.users&limit=1000');
  if (!qUsers.ok) fail('gagal membaca tabel dokumen: HTTP ' + qUsers.status);
  for (const r of (qUsers.data || [])) {
    const d = r.data || {};
    if (!d.username) continue;
    if (LEWATI.has(normalisasiUsername(d.username))) continue;
    akun.push({
      jenis: 'club', idRecord: r.id, username: d.username,
      nama: d.nama || d.username, role: d.role || 'atlet',
      idAtlet: d.id_atlet || null, status: d.status || 'aktif'
    });
  }

  for (const koleksi of Object.keys(PETA_EKS)) {
    const q = await rest('GET', 'dokumen?select=id,data&koleksi=eq.' + koleksi + '&limit=1000');
    if (!q.ok) continue;
    for (const r of (q.data || [])) {
      const d = r.data || {};
      if (!d.username) continue;
      akun.push({
        jenis: 'eks', koleksi: koleksi, idRecord: r.id, username: d.username,
        nama: d.nama || d.username, role: PETA_EKS[koleksi],
        idSiswa: d.id_siswa || null, sekolahId: d.sekolah_id || null,
        status: d.status || 'aktif', userIdSekarang: d.userId || null
      });
    }
  }
  console.log('Akun aplikasi ditemukan: ' + akun.length +
    '  (club ' + akun.filter(a => a.jenis === 'club').length +
    ', ekskul ' + akun.filter(a => a.jenis === 'eks').length + ')');

  const profilAda = {};
  const qProfil = await rest('GET', 'profil?select=id,userid,username&limit=1000');
  if (qProfil.ok) {
    (qProfil.data || []).forEach(function (p) {
      profilAda[String(p.username || '').toLowerCase()] = p;
    });
  } else {
    console.log('\nPERINGATAN: tabel profil tidak bisa dibaca (' + qProfil.status + ')');
  }

  // ---- 3. perbaiki satu per satu ----------------------------------
  const pad = (s, n) => String(s).padEnd(n);
  const hasil = [];

  for (const a of akun) {
    const uname = normalisasiUsername(a.username);
    const email = emailInternal(uname);
    let status = '', detail = '', sandi = '';

    const sudahPunyaAuth = !!authByEmail[email];
    const userIdSekarang = a.jenis === 'club'
      ? ((profilAda[uname] && profilAda[uname].userid) || null)
      : a.userIdSekarang;

    if (sudahPunyaAuth && userIdSekarang) {
      status = 'sudah lengkap';
      detail = 'akun Auth + tautan sudah ada, dilewati';
    } else if (kering) {
      status = '(kering)';
      detail = sudahPunyaAuth
        ? 'akun Auth ada, tautan BELUM ada -> akan ditautkan'
        : 'akun Auth BELUM ada -> akan dibuat ' +
          (sandiDiketahui[uname] ? '(kata sandi diketahui)' : '(kata sandi acak)');
    } else {
      let uid = sudahPunyaAuth ? authByEmail[email].id : null;
      if (!uid) {
        sandi = sandiDiketahui[uname] || kataSandiAcak();
        const buat = await auth('POST', 'admin/users', {
          email: email,
          password: sandi,
          email_confirm: true,
          user_metadata: {
            nama: a.nama, username: uname, peran: a.role, sumber: 'perbaiki-akun',
            // Kata sandi hasil backfill bersifat sementara: pemilik wajib
            // menggantinya saat login pertama.
            wajib_ganti_sandi: !sandiDiketahui[uname]
          }
        });
        if (!buat.ok) {
          status = 'GAGAL';
          detail = (buat.data && (buat.data.msg || buat.data.message)) || ('HTTP ' + buat.status);
        } else {
          uid = (buat.data && buat.data.user && buat.data.user.id) || (buat.data && buat.data.id);
          authByEmail[email] = { id: uid, email: email };
          status = 'dibuat';
          detail = sandiDiketahui[uname]
            ? 'akun Auth dibuat (kata sandi yang Anda cantumkan)'
            : 'akun Auth dibuat (kata sandi acak)';
        }
      }

      if (uid && status !== 'GAGAL') {
        if (a.jenis === 'club') {
          const isi = {
            id: a.idRecord, userid: uid, username: uname, nama: a.nama,
            peran: peranProfil(a.role), idatlet: a.idAtlet, status: a.status,
            sandibelumdiatur: false,
            diinputoleh: { oleh: 'perbaiki-akun', dari: 'dokumen:users' }
          };
          const up = await rest('POST', 'profil?on_conflict=id', [isi]);
          if (!up.ok) {
            status = 'GAGAL';
            detail += ', tautan profil GAGAL (HTTP ' + up.status + ') ' +
              JSON.stringify(up.data).slice(0, 120);
          } else {
            detail += ', profil ditautkan';
            if (status !== 'dibuat') status = 'ditautkan';
          }
          // Tandai juga record users di dokumen (dipakai kolom "Status Akun
          // Login" dan alur wajib ganti kata sandi di aplikasi).
          const qd = await rest('GET', 'dokumen?select=data&koleksi=eq.users&id=eq.' + a.idRecord);
          const dd = (qd.ok && qd.data && qd.data[0]) ? qd.data[0].data : null;
          if (dd) {
            dd.userId = uid;
            dd.akun_login = 'aktif';
            if (!sandiDiketahui[uname] && status === 'dibuat') dd.wajib_ganti_sandi = true;
            await rest('PATCH', 'dokumen?koleksi=eq.users&id=eq.' + a.idRecord, { data: dd })
              .catch(function () {});
          }
        } else {
          const q = await rest('GET', 'dokumen?select=data&koleksi=eq.' +
            a.koleksi + '&id=eq.' + a.idRecord);
          const d = (q.ok && q.data && q.data[0]) ? q.data[0].data : null;
          if (!d) {
            status = 'GAGAL';
            detail += ', record dokumen tidak ditemukan';
          } else {
            d.userId = uid;
            d.akun_login = 'aktif';
            if (!sandiDiketahui[uname] && status === 'dibuat') d.wajib_ganti_sandi = true;
            d.diperbarui_pada = new Date().toISOString();
            const up = await rest('PATCH', 'dokumen?koleksi=eq.' +
              a.koleksi + '&id=eq.' + a.idRecord, { data: d });
            if (!up.ok) {
              status = 'GAGAL';
              detail += ', tautan data.userId GAGAL (HTTP ' + up.status + ')';
            } else {
              detail += ', data.userId ditautkan';
              if (status !== 'dibuat') status = 'ditautkan';
            }
          }
        }
      }
    }

    hasil.push({ username: uname, email: email, role: a.role, status: status, detail: detail, sandi: sandi });
    console.log('  ' + pad(uname, 22) + pad(a.role, 12) + pad(status, 15) + detail);
  }

  // ---- 4. simpan kata sandi baru ke backup/ ------------------------
  const dibuat = hasil.filter(h => h.sandi);
  if (dibuat.length && !kering) {
    const tgl = new Date().toISOString().slice(0, 10);
    const folder = path.join(ROOT, 'backup');
    fs.mkdirSync(folder, { recursive: true });
    let kandidat = path.join(folder, 'perbaikan-akun-' + tgl + '.txt');
    let n = 1;
    while (fs.existsSync(kandidat)) {
      kandidat = path.join(folder, 'perbaikan-akun-' + tgl + '-' + n + '.txt');
      n++;
    }
    const isi = [
      'KATA SANDI AKUN HASIL PERBAIKAN - ' + new Date().toISOString(),
      'Sumber: tools/perbaiki-akun.js',
      '',
      'Bagikan ke pemilik akun. Mereka WAJIB menggantinya setelah login pertama.',
      'Berkas ini ada di folder backup/ yang TIDAK ikut repository. Hapus setelah dibagikan.',
      '',
      pad('USERNAME', 24) + pad('PERAN', 14) + 'KATA SANDI',
      '-'.repeat(70),
      ...dibuat.map(h => pad(h.username, 24) + pad(h.role, 14) + h.sandi),
      '',
      'TOTAL: ' + dibuat.length + ' kata sandi baru.'
    ].join('\n');
    fs.writeFileSync(kandidat, isi, 'utf8');
    console.log('\nKata sandi baru disimpan di: ' + path.relative(ROOT, kandidat));
  }

  // ---- 5. ringkasan ------------------------------------------------
  const hitung = {};
  hasil.forEach(h => { hitung[h.status] = (hitung[h.status] || 0) + 1; });
  console.log('\nRINGKASAN:');
  Object.keys(hitung).sort().forEach(k => console.log('  ' + pad(k, 16) + hitung[k]));
  if (kering) console.log('\nMode KERING - tidak ada perubahan yang ditulis. Jalankan tanpa --kering untuk menerapkan.');
  else console.log('\nSelesai. Coba login ulang dari aplikasi.');
})().catch(function (e) {
  console.error('\nERROR: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
