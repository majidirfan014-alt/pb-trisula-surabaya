-- =====================================================================
-- PERBAIKI-DAN-CEK.sql  (untuk proyek yang BENAR: ezhdjhusesuwnngurouj)
--
-- Dua tujuan:
--   (A) MEMPERBAIKI objek yang belum/belum sempurna terbentuk:
--       bucket Storage, kebijakan Storage, kebijakan pendaftaran publik,
--       dan 3 fungsi autentikasi di ujung berkas.
--   (B) MENAMPILKAN diagnosis di panel Hasil - salin hasilnya lalu
--       kirim ke saya supaya saya tahu persis keadaannya.
--
-- CARA PAKAI: buka SQL Editor proyek "PB Trisula" (ref ezhdjhusesuwnngurouj),
-- tempel seluruh isi berkas ini -> Run. Ulangi kapan pun, AMAN (idempoten).
-- =====================================================================

-- ============================ (A) PERBAIKAN ===========================

create extension if not exists pgcrypto;

-- --- A1. Bucket Storage (belum terbentuk saat dicek) ------------------
insert into storage.buckets (id, name, public)
values ('landing-publik', 'landing-publik', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('dokumen-privat', 'dokumen-privat', false)
on conflict (id) do nothing;

-- --- A2. Kebijakan Storage --------------------------------------------
drop policy if exists landing_publik_baca on storage.objects;
create policy landing_publik_baca on storage.objects for select
  using (bucket_id = 'landing-publik');

drop policy if exists landing_publik_tulis on storage.objects;
create policy landing_publik_tulis on storage.objects for all to authenticated
  using (bucket_id = 'landing-publik' and public.peran_saya() in ('superadmin','asisten'))
  with check (bucket_id = 'landing-publik' and public.peran_saya() in ('superadmin','asisten'));

drop policy if exists dokumen_privat_akses on storage.objects;
create policy dokumen_privat_akses on storage.objects for all to authenticated
  using (bucket_id = 'dokumen-privat' and (public.peran_saya() in ('superadmin','asisten') or public.eks_peran_saya() = 'pelatih'))
  with check (bucket_id = 'dokumen-privat' and (public.peran_saya() in ('superadmin','asisten') or public.eks_peran_saya() = 'pelatih'));

drop policy if exists dokumen_privat_milik on storage.objects;
create policy dokumen_privat_milik on storage.objects for select to authenticated
  using (bucket_id = 'dokumen-privat' and (public.peran_saya() = 'atlet' or public.eks_peran_saya() in ('sekolah','guru','siswa')));

-- --- A3. Kebijakan pendaftaran publik (dipastikan ada) ----------------
drop policy if exists p_publik_daftar_profil on public.profil;
create policy p_publik_daftar_profil on public.profil for insert to anon
  with check (peran = 'atlet' and status in ('menunggu','aktif'));

drop policy if exists p_publik_daftar_atlet on public.atlet;
create policy p_publik_daftar_atlet on public.atlet for insert to anon
  with check (status in ('menunggu','aktif'));

drop policy if exists p_publik_daftar_eks_sekolah on public.eks_sekolah;
create policy p_publik_daftar_eks_sekolah on public.eks_sekolah for insert to anon
  with check (status = 'menunggu');

drop policy if exists p_publik_daftar_eks_guru on public.eks_guru;
create policy p_publik_daftar_eks_guru on public.eks_guru for insert to anon
  with check (status = 'menunggu');

-- --- A4. Fungsi autentikasi di ujung berkas ---------------------------
create or replace function public.email_internal(nama_pengguna text)
returns text language sql immutable
as $$
  select lower(regexp_replace(trim(nama_pengguna), '[^a-z0-9._-]', '', 'g')) || '@pbtrisula.local'
$$;

create or replace function public.login_transaksi(p_username text, p_password text)
returns table (id text, nama text, peran text, idAtlet text, sandiBelumDiatur boolean)
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  h text;
begin
  select * into r from public.profil
   where lower(username) = lower(trim(p_username)) and status = 'aktif';
  if not found then return; end if;
  if r.password_hash is null or r.password_hash = '' then
    return query select r.id, r.nama, r.peran, r.idAtlet, true; return;
  end if;
  select encode(digest(coalesce(r.password_salt,'') || '::' || p_password, 'sha256'), 'hex') into h;
  if h = r.password_hash then
    return query select r.id, r.nama, r.peran, r.idAtlet, false; return;
  end if;
end;
$$;
revoke all on function public.login_transaksi(text, text) from public;
grant execute on function public.login_transaksi(text, text) to anon, authenticated;

create or replace function public.tandai_atur_sandi_baru(p_id text)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if public.peran_saya() <> 'superadmin' then
    raise exception 'Hanya Superadmin yang boleh mereset kata sandi.';
  end if;
  update public.profil
     set sandiBelumDiatur = true, password_hash = null, password_salt = null
   where id = p_id;
  return found;
end;
$$;
revoke all on function public.tandai_atur_sandi_baru(text) from public;
grant execute on function public.tandai_atur_sandi_baru(text) to authenticated;

-- ============================ (B) DIAGNOSIS ===========================
-- Salin SELURUH isi panel "Results" di bawah lalu kirim ke saya.

select '1_BUCKET' as bagian, coalesce(name, '-') as nama, coalesce(public::text, '-') as keterangan
  from storage.buckets
union all
select '2_KEBIJAKAN', tablename || ' / ' || policyname,
       cmd || ' -> ' || coalesce(roles::text, '-')
  from pg_policies
 where schemaname = 'public'
union all
select '3_FUNGSI', proname, 'ada'
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('peran_saya','profil_saya','atlet_saya','eks_peran_saya','eks_sekolah_saya',
                   'eks_siswa_saya','statistik_publik','email_internal','login_transaksi',
                   'tandai_atur_sandi_baru','id_atlet_baru','id_siswa_baru')
union all
select '4_JUMLAH_BARIS', tbl, jml::text from (
  select 'atlet' as tbl, count(*)::int as jml from public.atlet
  union all select 'profil', count(*)::int from public.profil
  union all select 'eks_siswa', count(*)::int from public.eks_siswa
  union all select 'eks_sekolah', count(*)::int from public.eks_sekolah
  union all select 'dokumen', count(*)::int from public.dokumen
) x
order by 1, 2;
