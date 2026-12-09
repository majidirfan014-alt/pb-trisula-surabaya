-- =====================================================================
-- PERBAIKI-FUNGSI-PERAN.sql
--
-- MASALAH: fungsi eks_peran_saya(), eks_sekolah_saya(), eks_siswa_saya()
-- membaca dari tabel relasional (public.eks_pelatih, eks_sekolah, ...)
-- yang masih KOSONG, karena data ekskul yang sebenarnya berada di tabel
-- 'dokumen' (koleksi eks_*). Akibatnya Pelatih Ekskul dianggap 'anon'
-- dan tidak melihat data ekskul sama sekali.
--
-- Perbaikan: fungsi-fungsi itu dibaca dari tabel 'dokumen'.
--
-- Jalankan di SQL Editor proyek "PB Trisula" (ezhdjhusesuwnngurouj).
-- AMAN diulang (create or replace).
-- =====================================================================

create or replace function public.eks_peran_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.peran_saya() = 'superadmin' then 'pelatih'
    when exists (
      select 1 from public.dokumen
       where koleksi = 'eks_pelatih' and data->>'userId' = auth.uid()::text
    ) then 'pelatih'
    when exists (
      select 1 from public.dokumen
       where koleksi = 'eks_sekolah' and data->>'userId' = auth.uid()::text
    ) then 'sekolah'
    when exists (
      select 1 from public.dokumen
       where koleksi = 'eks_guru' and data->>'userId' = auth.uid()::text
    ) then 'guru'
    when exists (
      select 1 from public.dokumen
       where koleksi = 'eks_siswa' and data->>'userId' = auth.uid()::text
    ) then 'siswa'
    else 'anon'
  end
$$;

create or replace function public.eks_sekolah_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when exists (
      select 1 from public.dokumen
       where koleksi = 'eks_sekolah' and data->>'userId' = auth.uid()::text
    ) then (
      select data->>'id' from public.dokumen
       where koleksi = 'eks_sekolah' and data->>'userId' = auth.uid()::text
       limit 1
    )
    when exists (
      select 1 from public.dokumen
       where koleksi = 'eks_guru' and data->>'userId' = auth.uid()::text
    ) then (
      select data->>'sekolah_id' from public.dokumen
       where koleksi = 'eks_guru' and data->>'userId' = auth.uid()::text
       limit 1
    )
    when exists (
      select 1 from public.dokumen
       where koleksi = 'eks_siswa' and data->>'userId' = auth.uid()::text
    ) then (
      select data->>'sekolah_id' from public.dokumen
       where koleksi = 'eks_siswa' and data->>'userId' = auth.uid()::text
       limit 1
    )
    else null
  end
$$;

create or replace function public.eks_siswa_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select (
    select data->>'id' from public.dokumen
     where koleksi = 'eks_siswa' and data->>'userId' = auth.uid()::text
     limit 1
  )
$$;

-- Catatan: fungsi-fungsi ini sengaja SECURITY DEFINER sehingga dapat
-- membaca tabel 'dokumen' tanpa memicu RLS-nya sendiri (yang membatasi
-- peran). Hasilnya hanya berupa id/nama peran, bukan data pribadi.

select 'eks_peran_saya' as fungsi, public.eks_peran_saya() as hasil
union all
select 'eks_sekolah_saya', public.eks_sekolah_saya()
union all
select 'eks_siswa_saya', public.eks_siswa_saya();
