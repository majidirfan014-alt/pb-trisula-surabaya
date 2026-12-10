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
