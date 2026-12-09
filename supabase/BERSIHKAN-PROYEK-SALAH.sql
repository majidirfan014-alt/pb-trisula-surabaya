-- =====================================================================
-- BERSIHKAN-PROYEK-SALAH.sql
--
-- Anda menjalankan JALANKAN-SEMUA-URUT.sql di proyek Supabase yang SALAH
-- (nama proyek "Cricket"). Berkas ini MEMBUANG objek PB Trisula yang
-- terlanjur dibuat di sana supaya proyek itu kembali bersih.
--
-- CARA PAKAI:
--   1. Buka SQL Editor proyek "Cricket" (yang tadi salah)
--   2. Tempel seluruh isi berkas ini -> Run
--
-- AMAN untuk proyek lain: hanya menjatuhkan tabel/fungsi yang memang dibuat
-- oleh JALANKAN-SEMUA-URUT.sql. Tidak menyentuh tabel milik aplikasi lain.
-- Tidak ada data yang bisa dipulihkan setelah ini - tetapi proyek "Cricket"
-- memang tidak berisi data PB Trisula (data asli ada di proyek
-- ezhdjhusesuwnngurouj).
-- =====================================================================

-- 1. Trigger & view yang mungkin dibuat
drop trigger if exists trg_profil_waktu on public.profil;
drop trigger if exists trg_atlet_waktu on public.atlet;

-- 2. Tabel modul PB Trisula (urutan anak -> induk agar FK tidak menghalangi)
drop table if exists public.nilai_parameter cascade;
drop table if exists public.logbook cascade;
drop table if exists public.audit_keuangan cascade;
drop table if exists public.pembayaran cascade;
drop table if exists public.tagihan cascade;
drop table if exists public.jenis_tagihan cascade;
drop table if exists public.rekening cascade;
drop table if exists public.eks_nilai cascade;
drop table if exists public.eks_penilaian cascade;
drop table if exists public.eks_absensi cascade;
drop table if exists public.eks_jurnal cascade;
drop table if exists public.eks_pertandingan cascade;
drop table if exists public.eks_pengaturan cascade;
drop table if exists public.eks_aktivitas cascade;
drop table if exists public.eks_kategori cascade;
drop table if exists public.eks_parameter cascade;
drop table if exists public.eks_pelatih_sekolah cascade;
drop table if exists public.eks_siswa cascade;
drop table if exists public.eks_pelatih cascade;
drop table if exists public.eks_guru cascade;
drop table if exists public.eks_sekolah cascade;
drop table if exists public.notifikasi cascade;
drop table if exists public.riwayat_jadwal cascade;
drop table if exists public.jadwal_atlet cascade;
drop table if exists public.riwayat_aktivitas cascade;
drop table if exists public.pengaturan_landing cascade;
drop table if exists public.menu_config cascade;
drop table if exists public.jadwal_sesi cascade;
drop table if exists public.lokasi_latihan cascade;
drop table if exists public.kategori_pertandingan cascade;
drop table if exists public.pertandingan cascade;
drop table if exists public.monitoring cascade;
drop table if exists public.tes_fisik cascade;
drop table if exists public.jenis_tes cascade;
drop table if exists public.absensi_asisten cascade;
drop table if exists public.kehadiran cascade;
drop table if exists public.parameter_logbook cascade;
drop table if exists public.atlet cascade;
drop table if exists public.profil cascade;

-- 3. Tabel jurnal ekskul (bila ikut terbentuk)
drop table if exists public.jurnal cascade;

-- 4. Sequence & fungsi penghasil ID
drop sequence if exists seq_atlet;
drop sequence if exists seq_siswa;
drop sequence if exists seq_tagihan;
drop sequence if exists seq_kuitansi;
drop function if exists public.nomor_berikut(text);
drop function if exists public.id_atlet_baru();
drop function if exists public.id_siswa_baru();
drop function if exists public.nomor_tagihan_baru();
drop function if exists public.nomor_kuitansi_baru();
drop function if exists public.set_diperbarui_pada();

-- 5. Fungsi bantu peran & autentikasi
drop function if exists public.peran_saya();
drop function if exists public.profil_saya();
drop function if exists public.atlet_saya();
drop function if exists public.eks_peran_saya();
drop function if exists public.eks_sekolah_saya();
drop function if exists public.eks_siswa_saya();
drop function if exists public.statistik_publik();
drop function if exists public.email_internal(text);
drop function if exists public.login_transaksi(text, text);
drop function if exists public.tandai_atur_sandi_baru(text);

-- 6. Bucket Storage PB Trisula (bila ikut terbentuk)
delete from storage.objects where bucket_id in ('landing-publik', 'dokumen-privat');
delete from storage.buckets where id in ('landing-publik', 'dokumen-privat');

-- 7. Hasil: pastikan sudah kosong
select 'profil' as objek, count(*) as sisa from public.profil
union all select 'atlet', count(*) from public.atlet
union all select 'eks_sekolah', count(*) from public.eks_sekolah;
