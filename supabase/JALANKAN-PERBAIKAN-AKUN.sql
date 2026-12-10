-- =====================================================================
-- JALANKAN-PERBAIKAN-AKUN.sql  (gabungan 3 migrasi, AMAN diulang)
--
-- Tujuan: memperbaiki akun login Club & Ekstrakurikuler:
--   1. menautkan akun yang sudah punya Supabase Auth ke data (RLS)
--   2. perbaikan pencarian login memakai ID atlet (TRS001) / ID siswa
--      (EKS-001) - case-insensitive
--   3. membuka daftar sekolah aktif untuk halaman pendaftaran
--      (masalah: nama sekolah tidak muncul di Daftar Guru/Siswa)
--
-- CARA: buka SQL Editor proyek PB Trisula (ezhdjhusesuwnngurouj),
--       tempel SELURUH isi berkas ini -> Run. Tidak menghapus data apa pun.
-- Sumber: supabase/migrations/20261209_0005..0007 (tetap dipertahankan).
-- =====================================================================

-- ====== 20261209_0005_tautkan_akun_login.sql ======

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

-- ====== 20261209_0006_perbaikan_login.sql ======

-- =====================================================================
-- 20261209_0006_perbaikan_login.sql
--
-- Pelengkap perbaikan bug "pengguna yang ditambahkan Superadmin tidak
-- bisa login" (Langkah 2.4 - login memakai ID atlet TRS001 / ID siswa
-- EKS-001).
--
-- Isi (semua NON-DESTRUKTIF - tidak menghapus/mengubah data pengguna):
--   1. email_untuk_pengguna() versi perbaikan:
--        - pencocokan ID tidak peka huruf besar/kecil ('eks-001' = 'EKS-001')
--        - juga mencari lewat ID atlet (TRS001) di tabel profil dan
--          dokumen koleksi 'users', bukan hanya ID siswa ekskul
--      Fungsi ini hanya mengembalikan SATU alamat email internal untuk
--      satu pengidentifikasi - tidak membuka isi tabel profil ke anon.
--   2. email_internal() dipastikan tetap satu sumber dengan
--      js/akun-auth.js -> emailDari() (lower() dulu, baru bersihkan).
--   3. Indeks kecil untuk mempercepat pencarian ID saat login.
--
-- CARA PAKAI: buka SQL Editor proyek "PB Trisula" (ezhdjhusesuwnngurouj),
-- tempel seluruh isi berkas ini -> Run. AMAN diulang (idempoten).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Pemetaan nama pengguna -> email internal (satu sumber kebenaran).
--    HARUS sama dengan js/akun-auth.js -> emailDari() dan
--    supabase/functions/admin-manage-user -> emailDari():
--      trim -> lower -> buang karakter di luar [a-z0-9._-] -> @pbtrisula.local
-- ---------------------------------------------------------------------
drop function if exists public.email_internal(text);
create or replace function public.email_internal(p_username text)
returns text
language sql immutable
as $$
  select regexp_replace(lower(trim(coalesce(p_username, ''))), '[^a-z0-9._-]', '', 'g')
         || '@pbtrisula.local'
$$;

-- ---------------------------------------------------------------------
-- 2. Cari email login dari satu pengidentifikasi (ID atlet TRS001,
--    ID siswa EKS-001, atau nama pengguna). Dipakai halaman login yang
--    belum punya sesi, sehingga TIDAK membuka data pribadi apa pun -
--    hanya alamat email internal yang memang diperlukan untuk mencoba
--    login. Pembatasan laju dilakukan di Edge Function "admin-manage-user"
--    (aksi resolve-login) yang menjadi jalur utama aplikasi.
-- ---------------------------------------------------------------------
drop function if exists public.email_untuk_pengguna(text);
create or replace function public.email_untuk_pengguna(p_id text)
returns text
language sql stable security definer set search_path = public
as $$
  select public.email_internal(x.username)
  from (
    -- Siswa ekskul: ID siswa (EKS-001) atau nama pengguna.
    select data->>'username' as username from public.dokumen
     where koleksi = 'eks_siswa'
       and data->>'username' is not null and btrim(data->>'username') <> ''
       and (
         lower(btrim(coalesce(data->>'id_siswa', ''))) = lower(btrim(p_id))
         or lower(btrim(data->>'username')) = lower(btrim(p_id))
       )
    union all
    -- Pengguna ekskul lain (sekolah/guru/pelatih): nama pengguna.
    select data->>'username' as username from public.dokumen
     where koleksi in ('eks_guru', 'eks_pelatih', 'eks_sekolah')
       and lower(btrim(data->>'username')) = lower(btrim(p_id))
    union all
    -- Atlet Club: nama pengguna ATAU ID atlet (TRS001) di tabel profil.
    select username from public.profil
     where lower(btrim(coalesce(username, ''))) = lower(btrim(p_id))
        or lower(btrim(coalesce(idatlet, ''))) = lower(btrim(p_id))
    union all
    -- Atlet Club: ID atlet pada record users (jalur data lama).
    select data->>'username' as username from public.dokumen
     where koleksi = 'users'
       and data->>'username' is not null and btrim(data->>'username') <> ''
       and (
         lower(btrim(coalesce(data->>'id_atlet', ''))) = lower(btrim(p_id))
         or lower(btrim(data->>'username')) = lower(btrim(p_id))
       )
  ) x
  where x.username is not null and btrim(x.username) <> ''
  limit 1
$$;
revoke all on function public.email_untuk_pengguna(text) from public;
grant execute on function public.email_untuk_pengguna(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Indeks kecil untuk pencarian pemilik & ID saat login.
-- ---------------------------------------------------------------------
create index if not exists profil_idatlet_idx
  on public.profil (lower(btrim(idatlet)))
  where idatlet is not null and btrim(idatlet) <> '';

select 'migrasi perbaikan login siap' as hasil, now()::text as pada;

-- ====== 20261209_0007_sekolah_publik.sql ======

-- =====================================================================
-- 20261209_0007_sekolah_publik.sql
--
-- MASALAH: halaman pendaftaran (ekskul-daftar.html) "Daftar Guru" dan
-- "Daftar Siswa" tidak menampilkan nama sekolah yang sudah diinput
-- Superadmin. SEBAB: halaman itu belum login, sedangkan RLS menutup
-- tabel ekskul (dokumen eks_sekolah / tabel eks_sekolah) bagi anon -
-- yang boleh dibaca anon hanya landing/foto_landing/sistem.
--
-- PERBAIKAN: fungsi security-definer 'sekolah_publik' yang hanya
-- mengembalikan id, nama, dan alamat sekolah BERSTATUS AKTIF. Tidak ada
-- data akun/kata sandi/isi lain yang dibuka. Dipanggil halaman pendaftaran
-- sebelum pengguna login.
--
-- NON-DESTRUKTIF: hanya membuat/mengganti satu fungsi. AMAN diulang.
--
-- CARA PAKAI: buka SQL Editor proyek "PB Trisula" (ezhdjhusesuwnngurouj),
-- tempel seluruh isi berkas ini -> Run.
-- =====================================================================

drop function if exists public.sekolah_publik();
create or replace function public.sekolah_publik()
returns table (id text, nama text, alamat text)
language sql stable security definer set search_path = public
as $$
  select
    (d.data->>'id')::text,
    (d.data->>'nama')::text,
    (d.data->>'alamat')::text
  from public.dokumen d
  where d.koleksi = 'eks_sekolah'
    and coalesce(d.data->>'status', 'aktif') = 'aktif'
    and coalesce(btrim(d.data->>'nama'), '') <> ''
  order by d.data->>'nama'
$$;

revoke all on function public.sekolah_publik() from public;
grant execute on function public.sekolah_publik() to anon, authenticated;

select 'sekolah_publik siap' as hasil, now()::text as pada;
