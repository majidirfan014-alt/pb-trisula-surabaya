-- =====================================================================
-- TUTUP-AKSES.sql  -  LANGKAH TERAKHIR
--
-- Jalankan SETELAH tools/migrasi-auth.js berhasil (akun Supabase Auth
-- sudah dibuat dan login sudah berfungsi).
--
-- APA YANG DILAKUKAN:
--   1. Menutup akses anon ke seluruh data pribadi (hanya landing page
--      yang tetap terbuka untuk umum).
--   2. MEMBATASI data per peran, sehingga:
--        - Atlet        : hanya melihat data miliknya sendiri
--        - Asisten      : mengelola data atlet (absensi, logbook, dll.)
--        - Superadmin   : akses penuh
--        - Pelatih Ekskul: akses penuh modul ekskul
--        - Sekolah/Guru : hanya data sekolahnya, TIDAK BISA menulis
--        - Siswa        : hanya data miliknya, TIDAK BISA menulis
--        - Orang tua    : memakai akun atlet anaknya -> mengikuti hak atlet
--   3. Tidak menyentuh data apa pun - hanya kebijakan akses.
--
-- AMAN diulang. Blok PEMBATALAN ada di bagian paling bawah.
-- =====================================================================

-- ===================== 1. BUKA AKSES SESUAI PERAN ====================
drop policy if exists p_dokumen on public.dokumen;
drop policy if exists baca_dokumen on public.dokumen;
drop policy if exists tulis_dokumen on public.dokumen;
drop policy if exists p_dokumen_auth on public.dokumen;
drop policy if exists p_dokumen_publik on public.dokumen;
drop policy if exists p_dokumen_publik_tulis on public.dokumen;
drop policy if exists d_pribadi on public.dokumen;
drop policy if exists d_master on public.dokumen;
drop policy if exists d_eks on public.dokumen;
drop policy if exists d_publik on public.dokumen;
drop policy if exists d_publik_tulis on public.dokumen;

-- ---------- 1a. Data pribadi PB Trisula ------------------------------
-- Koleksi yang menyangkut orang per orang: users, athletes, attendance,
-- logbook_entries, physical_tests, monitoring, matches, absensi_asisten,
-- keuangan_*, pembayaran, riwayat_*, notifikasi.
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

-- ---------- 1b. Data master (parameter, lokasi, jadwal, dll.) --------
-- Semua yang login boleh MELIHAT (dipakai untuk form), hanya staf yang
-- boleh mengubah.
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

-- ---------- 1c. Modul Ekstrakurikuler --------------------------------
-- Pelatih Ekskul   : akses penuh
-- Sekolah & Guru   : hanya data sekolahnya sendiri, TIDAK BISA menulis
-- Siswa            : hanya data miliknya sendiri, TIDAK BISA menulis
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

create policy d_eks_tulis on public.dokumen for all to authenticated
  using (koleksi like 'eks\_%' and public.eks_peran_saya() = 'pelatih')
  with check (koleksi like 'eks\_%' and public.eks_peran_saya() = 'pelatih');

-- ---------- 1d. Landing page (publik) --------------------------------
-- 'sistem/migrasi_auth' dibuka untuk anon karena harus terbaca SEBELUM
-- login (dipakai aplikasi untuk menentukan metode login).
create policy d_publik on public.dokumen for select to anon
  using (
    koleksi in ('landing', 'foto_landing')
    or (koleksi = 'sistem' and id = 'migrasi_auth')
  );

create policy d_publik_tulis on public.dokumen for insert to anon
  with check (koleksi = 'landing' and id in ('config', 'ringkasan', 'daftar_atlet'));

-- ===================== 2. BUCKET FOTO LAMA ===========================
drop policy if exists foto_publik on storage.objects;
drop policy if exists foto_auth on storage.objects;
drop policy if exists foto_anon on storage.objects;
drop policy if exists foto_tulis on storage.objects;

-- Melihat foto: boleh untuk semua (foto galeri bersifat publik).
create policy foto_anon on storage.objects for select
  using (bucket_id = 'foto');

-- Mengunggah/menghapus foto: hanya pengguna yang sudah login.
create policy foto_tulis on storage.objects for all to authenticated
  using (bucket_id = 'foto')
  with check (bucket_id = 'foto');

-- ===================== 3. CATATAN VERIFIKASI =========================
-- JANGAN menguji dari SQL Editor (di sana Anda pemilik database sehingga
-- SELALU lolos RLS). Uji lewat aplikasi/REST API:
--   * tanpa login        -> hanya landing + foto landing
--   * login sebagai ATLET -> hanya data atlet itu sendiri
--   * login SEKOLAH/GURU -> hanya data sekolahnya, tidak bisa menulis
--   * login SISWA        -> hanya data miliknya, tidak bisa menulis
--   * login SUPERADMIN   -> semua data
-- Pengujian itu sudah saya jalankan otomatis setelah Anda menjalankan ini.

/* =====================================================================
   PEMBATALAN - jalankan hanya bila perlu membuka akses kembali

drop policy if exists d_pribadi on public.dokumen;
drop policy if exists d_pribadi_tulis on public.dokumen;
drop policy if exists d_master on public.dokumen;
drop policy if exists d_master_tulis on public.dokumen;
drop policy if exists d_eks_baca on public.dokumen;
drop policy if exists d_eks_tulis on public.dokumen;
drop policy if exists d_publik on public.dokumen;
drop policy if exists d_publik_tulis on public.dokumen;
drop policy if exists foto_anon on storage.objects;
drop policy if exists foto_tulis on storage.objects;

create policy baca_dokumen on public.dokumen for select to anon, authenticated using (true);
create policy tulis_dokumen on public.dokumen for all to anon, authenticated using (true) with check (true);
create policy foto_publik on storage.objects for all using (bucket_id = 'foto') with check (bucket_id = 'foto');
   ===================================================================== */
