-- =====================================================================
-- 20261209_0004_akun_login_eks.sql
--
-- Pendukung login modul Ekstrakurikuler setelah pindah ke Supabase Auth.
--
--  1. email_internal()       - pemetaan nama pengguna -> email (satu sumber,
--                              dipakai bersama oleh aplikasi & Edge Function)
--  2. email_untuk_pengguna() - mencari email login dari ID siswa (EKS-001)
--                              TANPA membuka tabel profil ke anon
--  3. profil_saya_eks()      - peran & sekolah pengguna yang sedang login
--  4. RLS: pengguna yang login boleh membaca profil miliknya sendiri
--
-- Jalankan di SQL Editor proyek "PB Trisula" (ezhdjhusesuwnngurouj).
-- AMAN diulang (create or replace / if not exists).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- 1. Pemetaan nama pengguna -> email internal --------------
-- HARUS sama persis dengan js/supabase-auth.js -> emailDari() dan
-- supabase/functions/admin-manage-user/index.ts -> emailDari().
--
-- DROP dulu: versi sebelumnya memakai nama parameter 'nama_pengguna',
-- sedangkan versi ini 'p_username'. CREATE OR REPLACE tidak boleh
-- mengganti nama parameter (galat 42P13), jadi harus di-drop dulu.
drop function if exists public.email_internal(text);
create or replace function public.email_internal(p_username text)
returns text
language sql immutable
as $$
  -- lower() HARUS dijalankan SEBELUM regexp_replace, bukan sesudah.
  -- Versi sebelumnya salah urutan sehingga huruf besar ikut terhapus:
  --   'Uji Nama' -> 'jiama@...' (salah, huruf U dan N hilang)
  --   seharusnya -> 'ujinama@...'
  select regexp_replace(lower(trim(coalesce(p_username, ''))), '[^a-z0-9._-]', '', 'g')
         || '@pbtrisula.local'
$$;

-- ---------- 2. Cari email login dari ID siswa (EKS-001) --------------
-- Dipakai HALAMAN LOGIN (sebelum ada sesi), sehingga tidak boleh membuka
-- data pribadi apa pun - hanya mengembalikan alamat email internal yang
-- memang dibutuhkan untuk mencoba login.
--
-- PERINGATAN KEAMANAN: fungsi ini callable oleh anon. Manfaat yang bisa
-- dipetik sangat kecil (hanya mendapat "apakah ID ini terdaftar"), tetapi
-- pembatasan laju (rate limit) tetap disarankan di lapisan Edge Function
--     bila kelak ada tanda penyalahgunaan.
drop function if exists public.email_untuk_pengguna(text);
create or replace function public.email_untuk_pengguna(p_id text)
returns text
language sql stable security definer set search_path = public
as $$
  select public.email_internal(x.username) from (
    -- CATATAN: tabel dokumen hanya punya kolom (koleksi, id, data, ...).
    -- Nama pengguna berada di DALAM data (jsonb), jadi harus ditulis
    -- data->>'username' - bukan kolom 'username' yang memang tidak ada.
    select data->>'username' as username from public.dokumen
     where koleksi = 'eks_siswa'
       and (data->>'id_siswa' = trim(p_id) or data->>'id' = trim(p_id))
       and data->>'username' is not null
       and btrim(data->>'username') <> ''
    union all
    select data->>'username' as username from public.dokumen
     where koleksi in ('eks_guru','eks_pelatih','eks_sekolah')
       and data->>'username' = trim(p_id)
    union all
    select username from public.profil
     where username = trim(p_id)
  ) x
  where x.username is not null and btrim(x.username) <> ''
  limit 1
$$;
revoke all on function public.email_untuk_pengguna(text) from public;
grant execute on function public.email_untuk_pengguna(text) to anon, authenticated;

-- ---------- 3. Peran & sekolah pengguna yang sedang login ------------
drop function if exists public.profil_saya_eks();
create or replace function public.profil_saya_eks()
returns table (username text, peran text, sekolahId text, sekolahIds jsonb, status text)
language sql stable security definer set search_path = public
as $$
  select
    (d.data->>'username')::text,
    v.peran,
    (d.data->>'sekolah_id')::text,
    d.data->'sekolah_ids',
    (d.data->>'status')::text
  from public.dokumen d
  cross join lateral (select public.eks_peran_saya() as peran) v
  where d.data->>'userId' = auth.uid()::text
    and d.koleksi in ('eks_sekolah','eks_guru','eks_pelatih','eks_siswa')
  limit 1
$$;
revoke all on function public.profil_saya_eks() from public;
grant execute on function public.profil_saya_eks() to authenticated;

-- ---------- 4. RLS: boleh membaca profil milik sendiri ---------------
-- (dipastikan tetap ada - tidak mengubah kebijakan data lain)
drop policy if exists p_profil_milik on public.profil;
create policy p_profil_milik on public.profil for select to authenticated
  using (
    public.peran_saya() in ('superadmin','asisten')
    or userid = auth.uid()
    or id = public.profil_saya()
  );

-- Pengguna ekskul yang belum punya baris 'profil' tetap harus bisa
-- membaca record ekskul miliknya sendiri (dipakai setelah login).
drop policy if exists d_eks_milik on public.dokumen;
create policy d_eks_milik on public.dokumen for select to authenticated
  using (
    koleksi in ('eks_sekolah','eks_guru','eks_pelatih','eks_siswa')
    and data->>'userId' = auth.uid()::text
  );

select 'migrasi akun ekskul siap' as hasil, now()::text as pada;
