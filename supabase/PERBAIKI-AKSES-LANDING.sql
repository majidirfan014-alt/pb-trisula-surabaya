-- =====================================================================
-- PERBAIKI-AKSES-LANDING.sql
--
-- MASALAH (terdeteksi dari galat 403 di konsol browser):
--   Setelah TUTUP-AKSES.sql dijalankan, hanya ANON yang boleh membaca
--   'landing' & 'foto_landing'. Pengguna yang SUDAH LOGIN tidak punya
--   kebijakan sama sekali untuk dua koleksi itu, sehingga:
--     - editor Landing Page tidak bisa menyimpan pengaturan
--     - angka "Atlet Terdaftar / Asisten Pelatih" tidak bisa diperbarui
--     - daftar atlet publik tidak bisa diterbitkan
--   Semuanya ditolak HTTP 403.
--
-- PERBAIKAN: buat kebijakan terpisah untuk yang sudah login.
--   - BACA: semua yang login (dibutuhkan untuk menampilkan landing)
--   - TULIS: hanya Superadmin & Asisten
--
-- Jalankan di SQL Editor proyek "PB Trisula" (ezhdjhusesuwnngurouj).
-- AMAN diulang.
-- =====================================================================

drop policy if exists d_landing_baca on public.dokumen;
drop policy if exists d_landing_tulis on public.dokumen;

-- Semua yang sudah login boleh membaca konfigurasi & foto landing page.
create policy d_landing_baca on public.dokumen for select to authenticated
  using (koleksi in ('landing', 'foto_landing'));

-- Hanya Superadmin & Asisten yang boleh mengubahnya.
create policy d_landing_tulis on public.dokumen for all to authenticated
  using (
    koleksi in ('landing', 'foto_landing')
    and public.peran_saya() in ('superadmin', 'asisten')
  )
  with check (
    koleksi in ('landing', 'foto_landing')
    and public.peran_saya() in ('superadmin', 'asisten')
  );

-- Pastikan pengunjung umum tetap bisa membaca (kebijakan yang sama seperti
-- sebelumnya - tidak berubah, hanya dipastikan tetap ada).
drop policy if exists d_publik on public.dokumen;
create policy d_publik on public.dokumen for select to anon
  using (
    koleksi in ('landing', 'foto_landing')
    or (koleksi = 'sistem' and id = 'migrasi_auth')
  );

drop policy if exists d_publik_tulis on public.dokumen;
create policy d_publik_tulis on public.dokumen for insert to anon
  with check (koleksi = 'landing' and id in ('config', 'ringkasan', 'daftar_atlet'));

select 'akses landing diperbaiki' as hasil, now()::text as pada;
