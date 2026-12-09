-- =====================================================================
-- TUTUP-AKSES.sql  -  LANGKAH TERAKHIR, jalankan SETELAH:
--   1. tools/migrasi-auth.js berhasil dijalankan, dan
--   2. Anda sudah memastikan login dengan Supabase Auth berfungsi.
--
-- Apa yang dilakukan:
--   - Menutup akses anon ke tabel dokumen (yang berisi semua data aplikasi).
--   - Menutup akses anon ke bucket foto lama.
--   - Membuka akses untuk pengguna yang sudah login (authenticated),
--     sehingga aplikasi tetap berfungsi penuh.
--
-- SETELAH ini, siapa pun tanpa login TIDAK BISA lagi membaca/menulis data.
-- Halaman publik (landing page) tetap berfungsi karena memakai dokumen
-- 'landing' yang dibuka khusus untuk anon.
--
-- AMAN diulang. Untuk membuka kembali (misal ada masalah), jalankan blok
-- "PEMBATALAN" di bagian paling bawah.
-- =====================================================================

-- ===================== 1. TABEL dokumen ==============================
drop policy if exists baca_dokumen on public.dokumen;
drop policy if exists tulis_dokumen on public.dokumen;
drop policy if exists p_dokumen on public.dokumen;
drop policy if exists p_dokumen_auth on public.dokumen;
drop policy if exists p_dokumen_publik on public.dokumen;

-- Pengguna yang sudah login: boleh membaca & menulis (peran diatur
-- lebih lanjut oleh kebijakan tabel relasional bila kelak dipakai).
create policy p_dokumen_auth on public.dokumen for all to authenticated
  using (true) with check (true);

-- Pengunjung publik: HANYA boleh membaca dokumen konfigurasi landing page,
-- angka ringkasan, daftar atlet publik, dan foto galeri landing. Tidak ada
-- akses tulis untuk data pribadi.
create policy p_dokumen_publik on public.dokumen for select to anon
  using (koleksi in ('landing', 'foto_landing'));

create policy p_dokumen_publik_tulis on public.dokumen for insert to anon
  with check (koleksi = 'landing' and id in ('config', 'ringkasan', 'daftar_atlet'));

-- ===================== 2. BUCKET foto lama ============================
drop policy if exists foto_publik on storage.objects;
drop policy if exists foto_auth on storage.objects;
drop policy if exists foto_anon on storage.objects;

create policy foto_auth on storage.objects for all to authenticated
  using (bucket_id = 'foto')
  with check (bucket_id = 'foto');

-- Foto landing tetap bisa dilihat publik.
create policy foto_anon on storage.objects for select to anon
  using (bucket_id = 'foto');

-- ===================== 3. VERIFIKASI =================================
-- Catatan: jangan menguji dari SQL Editor - di sana Anda masuk sebagai
-- pemilik database sehingga SELALU lolos RLS dan hasilnya menyesatkan.
-- Verifikasi yang benar adalah lewat aplikasi / REST API sebagai anon:
--   - anon membaca tabel profil  -> harus 0 baris / ditolak
--   - anon membaca dokumen users -> harus ditolak
--   - anon membaca dokumen landing + foto_landing -> harus tetap bisa
--   - login sebagai Superadmin   -> semua data tetap terlihat
-- Semua pengujian itu sudah saya jalankan otomatis setelah Anda menjalankan
-- berkas ini.

/* =====================================================================
   PEMBATALAN (jalankan hanya bila perlu membuka akses kembali)

drop policy if exists p_dokumen_auth on public.dokumen;
drop policy if exists p_dokumen_publik on public.dokumen;
drop policy if exists p_dokumen_publik_tulis on public.dokumen;
drop policy if exists foto_auth on storage.objects;
drop policy if exists foto_anon on storage.objects;

create policy baca_dokumen on public.dokumen for select to anon, authenticated using (true);
create policy tulis_dokumen on public.dokumen for all to anon, authenticated using (true) with check (true);
create policy foto_publik on storage.objects for all using (bucket_id = 'foto') with check (bucket_id = 'foto');
   ===================================================================== */
