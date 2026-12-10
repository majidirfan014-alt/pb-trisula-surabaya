-- =====================================================================
-- 20261209_0005_tautkan_akun_login.sql
--
-- Pelengkap perbaikan bug "user yang ditambahkan Superadmin tidak bisa
-- login" (Club & Ekstrakurikuler).
--
-- LATAR
-- -----
-- Pembuatan akun lewat menu Pengguna dulu hanya menulis hash kata sandi
-- lokal dan tidak pernah membuat akun Supabase Auth. Akibatnya:
--   (a) login gagal karena alur login mensyaratkan akun Supabase Auth, dan
--   (b) kalaupun berhasil, RLS menganggap pengguna 'anon' karena record
--       tidak punya penanda pemilik.
--
-- Perbaikan kodenya sudah dilakukan di sisi aplikasi (js/akun-auth.js,
-- js/auth.js, js/ekskul-store.js) dan Edge Function admin-manage-user.
-- Berkas SQL ini MELENGKAPI dengan:
--   1. indeks untuk mempercepat pencocokan pemilik yang dipanggil di
--      SETIAP query oleh peran_saya()/eks_peran_saya(),
--   2. perbaikan data: menautkan userId untuk akun yang akun Auth-nya
--      sudah ada tetapi recordnya belum ditandai pemilik,
--   3. laporan akun yang MASIH belum punya akun Auth (harus dibuat lewat
--      menu Pengguna -> "Reset Kata Sandi", atau tools/perbaiki-akun.js).
--
-- CARA PAKAI: buka SQL Editor proyek "PB Trisula" (ref ezhdjhusesuwnngurouj),
-- tempel seluruh isi berkas ini -> Run. AMAN diulang (idempoten).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. INDEKS
--    eks_peran_saya()/eks_sekolah_saya()/eks_siswa_saya() dijalankan di
--    setiap permintaan REST dan menyaring `data->>'userId' = auth.uid()`.
--    Tanpa indeks ini Postgres memindai seluruh isi tabel dokumen.
-- ---------------------------------------------------------------------
create index if not exists dokumen_userid_idx
  on public.dokumen ((data->>'userId'))
  where data ? 'userId';

create index if not exists profil_userid_idx
  on public.profil (userid)
  where userid is not null;

-- ---------------------------------------------------------------------
-- 2. PERBAIKAN DATA: tautkan pemilik akun yang sudah punya akun Auth
--    (2a untuk Club, 2b untuk Ekstrakurikuler).
--    Dijalankan sebagai role postgres sehingga tidak terhalang RLS.
-- ---------------------------------------------------------------------

-- 2a. Club: tabel profil. Baris profil yang belum ada IKUT DIBUAT, karena
--     akun hasil menu Pengguna dulu tidak pernah menulis ke tabel ini.
insert into public.profil (id, userid, username, nama, peran, idatlet, status, sandibelumdiatur)
select
  d.id,
  u.id,
  lower(regexp_replace(d.data->>'username', '\s+', '', 'g')),
  coalesce(nullif(d.data->>'nama', ''), d.data->>'username'),
  case
    when d.data->>'role' in ('pelatih_kepala', 'superadmin') then 'superadmin'
    when d.data->>'role' = 'asisten' then 'asisten'
    else 'atlet'
  end,
  nullif(d.data->>'id_atlet', ''),
  coalesce(nullif(d.data->>'status', ''), 'aktif'),
  false
from public.dokumen d
join public.auth.users u
  on lower(u.email) = public.email_internal(d.data->>'username')
where d.koleksi = 'users'
  and coalesce(d.data->>'username', '') <> ''
  and not exists (select 1 from public.profil p where p.id = d.id)
  and not exists (select 1 from public.profil p
                   where p.username = lower(regexp_replace(d.data->>'username', '\s+', '', 'g'))
                     and p.id <> d.id)
on conflict (id) do update
  set userid   = excluded.userid,
      username = excluded.username,
      nama     = excluded.nama,
      peran    = excluded.peran,
      status   = excluded.status;

-- 2b. Ekskul: tabel dokumen (kunci pemilik = data.userId).
update public.dokumen d
   set data = d.data || jsonb_build_object('userId', u.id::text)
from public.auth.users u
where d.koleksi in ('eks_sekolah', 'eks_guru', 'eks_pelatih', 'eks_siswa')
  and coalesce(d.data->>'username', '') <> ''
  and lower(u.email) = public.email_internal(d.data->>'username')
  and coalesce(d.data->>'userId', '') <> u.id::text;

-- 2c. Samakan juga penanda pemilik pada record users (Club) agar cocok
--     dengan tabel profil yang baru ditautkan.
update public.dokumen d
   set data = d.data || jsonb_build_object('userId', u.id::text)
from public.auth.users u
where d.koleksi = 'users'
  and coalesce(d.data->>'username', '') <> ''
  and lower(u.email) = public.email_internal(d.data->>'username')
  and coalesce(d.data->>'userId', '') <> u.id::text;

-- ---------------------------------------------------------------------
-- 3. LAPORAN: akun yang MASIH belum punya akun Supabase Auth.
--    Akun-akun ini harus dibuat lewat salah satu dari:
--      (a) menu Pengguna -> pilih akun -> "Reset Kata Sandi"
--          (sekaligus membuat akun Auth dengan kata sandi yang Anda ketik),
--      (b) node tools/perbaiki-akun.js  (kata sandi acak / --sandi user=pw).
--    Jalankan blok ini terpisah untuk melihat hasilnya di panel Hasil.
-- ---------------------------------------------------------------------
-- select
--   d.koleksi,
--   d.data->>'username'  as username,
--   d.data->>'nama'      as nama,
--   d.data->>'status'    as status,
--   'belum punya akun Auth' as keterangan
-- from public.dokumen d
-- where (d.koleksi = 'users'
--         or d.koleksi in ('eks_sekolah','eks_guru','eks_pelatih','eks_siswa'))
--   and coalesce(d.data->>'username', '') <> ''
--   and not exists (
--     select 1 from public.auth.users u
--      where lower(u.email) = public.email_internal(d.data->>'username')
--   )
-- order by d.koleksi, d.data->>'username';

select 'tautkan akun login selesai' as hasil, now()::text as pada;
