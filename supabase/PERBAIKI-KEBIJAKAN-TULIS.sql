-- =====================================================================
-- PERBAIKI-KEBIJAKAN-TULIS.sql
--
-- BUG YANG DITEMUKAN SAAT PENGUJIAN:
--   Akun dengan peran "asisten" (atau yang karena tabrakan username
--   memperoleh peran itu) BISA MENULIS ke koleksi ekskul, padahal seharusnya
--   hanya Pelatih Ekskul yang boleh.
--
-- SEBAB: kebijakan tulis memakai "for all" tetapi klausa with check hanya
--   memeriksa PERAN, bukan KOLEKSI tujuannya. Karena INSERT hanya dinilai
--   lewat with check, siapa pun dengan peran asisten/superadmin dapat
--   menulis ke koleksi mana pun - termasuk ekskul.
--
-- PERBAIKAN: with check kini ikut membatasi KOLEKSI tujuan.
--
-- Jalankan di SQL Editor proyek "PB Trisula" (ezhdjhusesuwnngurouj).
-- AMAN diulang.
-- =====================================================================

-- ---------- Data pribadi PB Trisula ---------------------------------
drop policy if exists d_pribadi on public.dokumen;
drop policy if exists d_pribadi_tulis on public.dokumen;

create policy d_pribadi on public.dokumen for select to authenticated
  using (
    koleksi in ('users','athletes','attendance','logbook_entries','physical_tests',
                'monitoring','matches','absensi_asisten','pembayaran',
                'keuangan_tagihan','keuangan_pembayaran','keuangan_rekening','keuangan_audit')
    and (
      public.peran_saya() in ('superadmin','asisten')
      or data->>'id_atlet' = public.atlet_saya()
      or data->>'idAtlet' = public.atlet_saya()
      or data->>'id' = public.profil_saya()
    )
  );

-- with check KINI ikut membatasi koleksi tujuan, bukan hanya peran.
create policy d_pribadi_tulis on public.dokumen for all to authenticated
  using (
    koleksi in ('users','athletes','attendance','logbook_entries','physical_tests',
                'monitoring','matches','absensi_asisten','pembayaran',
                'keuangan_tagihan','keuangan_pembayaran','keuangan_rekening','keuangan_audit')
    and public.peran_saya() in ('superadmin','asisten')
  )
  with check (
    koleksi in ('users','athletes','attendance','logbook_entries','physical_tests',
                'monitoring','matches','absensi_asisten','pembayaran',
                'keuangan_tagihan','keuangan_pembayaran','keuangan_rekening','keuangan_audit')
    and public.peran_saya() in ('superadmin','asisten')
  );

-- ---------- Data master ---------------------------------------------
drop policy if exists d_master on public.dokumen;
drop policy if exists d_master_tulis on public.dokumen;

create policy d_master on public.dokumen for select to authenticated
  using (
    koleksi in ('log_parameters','test_types','lokasi_latihan','jadwal_sesi',
                'match_kategori','menu_config','jenis_tagihan','sistem')
  );

create policy d_master_tulis on public.dokumen for all to authenticated
  using (
    koleksi in ('log_parameters','test_types','lokasi_latihan','jadwal_sesi',
                'match_kategori','menu_config','jenis_tagihan','sistem')
    and public.peran_saya() in ('superadmin','asisten')
  )
  with check (
    koleksi in ('log_parameters','test_types','lokasi_latihan','jadwal_sesi',
                'match_kategori','menu_config','jenis_tagihan','sistem')
    and public.peran_saya() in ('superadmin','asisten')
  );

-- ---------- Modul ekskul --------------------------------------------
drop policy if exists d_eks_baca on public.dokumen;
drop policy if exists d_eks_tulis on public.dokumen;

create policy d_eks_baca on public.dokumen for select to authenticated
  using (
    koleksi like 'eks\_%' and (
      public.eks_peran_saya() = 'pelatih'
      or (
        public.eks_peran_saya() in ('sekolah','guru')
        and (
          koleksi in ('eks_sekolah','eks_parameter','eks_kategori','eks_pengaturan','eks_pelatih')
          or data->>'sekolah_id' = public.eks_sekolah_saya()
          or data->>'sekolahId' = public.eks_sekolah_saya()
          or (data->'sekolah_ids') ? public.eks_sekolah_saya()
        )
      )
      or (
        public.eks_peran_saya() = 'siswa'
        and (
          koleksi in ('eks_parameter','eks_kategori','eks_pengaturan')
          or data->>'siswa_id' = public.eks_siswa_saya()
          or data->>'id' = public.eks_siswa_saya()
          or (data->'siswaIds') ? public.eks_siswa_saya()
        )
      )
    )
  );

-- HANYA Pelatih Ekskul (dan Superadmin) yang boleh menulis data ekskul.
create policy d_eks_tulis on public.dokumen for all to authenticated
  using (koleksi like 'eks\_%' and public.eks_peran_saya() = 'pelatih')
  with check (koleksi like 'eks\_%' and public.eks_peran_saya() = 'pelatih');

-- ---------- Penanda migrasi harus terbaca SEBELUM login ---------------
-- Aplikasi membaca dokumen sistem/migrasi_auth untuk mengetahui apakah
-- login kini memakai Supabase Auth. Pembacaan itu terjadi SEBELUM pengguna
-- login, sehingga penanda harus bisa dibaca anon. Hanya baris ber-id
-- 'migrasi_auth' yang dibuka - bukan seluruh koleksi 'sistem'.
drop policy if exists d_publik on public.dokumen;
create policy d_publik on public.dokumen for select to anon
  using (
    koleksi in ('landing', 'foto_landing')
    or (koleksi = 'sistem' and id = 'migrasi_auth')
  );

select 'kebijakan tulis diperbarui' as hasil, now()::text as pada;
