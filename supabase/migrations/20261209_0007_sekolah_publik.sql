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
