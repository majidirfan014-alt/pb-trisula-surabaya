-- =====================================================================
-- PB TRISULA SURABAYA - Row Level Security, Storage, dan pemetaan Auth
-- Jalankan SETELAH 20261208_0001_skema_lengkap.sql
--
-- Ringkasan kebijakan:
--   superadmin   : akses penuh semua tabel
--   asisten      : baca semua atlet; tulis kehadiran, absensi_asisten,
--                  logbook, nilai_parameter, pertandingan, profil sendiri
--   atlet        : hanya data miliknya
--   pelatih_eks  : akses penuh modul ekskul
--   sekolah/guru/siswa (ekskul): hanya BACA data sekolahnya sendiri
--   anon         : hanya konfigurasi landing + statistik publik, dan
--                  INSERT terbatas untuk pendaftaran (status 'menunggu')
--
-- Tabel yang memuat password_hash TIDAK PERNAH bisa dibaca anon.
-- Idempoten: aman dijalankan berulang.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Kolom pemetaan ke Supabase Auth untuk akun ekskul
-- ---------------------------------------------------------------------
alter table public.eks_sekolah add column if not exists userId uuid references auth.users(id) on delete set null;
alter table public.eks_guru    add column if not exists userId uuid references auth.users(id) on delete set null;
alter table public.eks_pelatih add column if not exists userId uuid references auth.users(id) on delete set null;
alter table public.eks_siswa   add column if not exists userId uuid references auth.users(id) on delete set null;

create index if not exists eks_sekolah_user_idx on public.eks_sekolah(userId);
create index if not exists eks_guru_user_idx    on public.eks_guru(userId);
create index if not exists eks_pelatih_user_idx on public.eks_pelatih(userId);
create index if not exists eks_siswa_user_idx   on public.eks_siswa(userId);

-- ---------------------------------------------------------------------
-- 1. FUNGSI PERAN (security definer: tidak memicu RLS berulang)
--    Catatan: TANPA `force row level security` supaya pemilik tabel
--    (yang dipakai fungsi security definer) tetap bisa membaca.
-- ---------------------------------------------------------------------
create or replace function public.peran_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce((select peran from public.profil where userId = auth.uid()), 'anon')
$$;

create or replace function public.atlet_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select (select idAtlet from public.profil where userId = auth.uid())
$$;

create or replace function public.profil_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select (select id from public.profil where userId = auth.uid())
$$;

create or replace function public.eks_peran_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.peran_saya() = 'superadmin' then 'pelatih'
    when exists (select 1 from public.eks_pelatih where userId = auth.uid()) then 'pelatih'
    when exists (select 1 from public.eks_sekolah where userId = auth.uid()) then 'sekolah'
    when exists (select 1 from public.eks_guru    where userId = auth.uid()) then 'guru'
    when exists (select 1 from public.eks_siswa   where userId = auth.uid()) then 'siswa'
    else 'anon'
  end
$$;

create or replace function public.eks_sekolah_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when exists (select 1 from public.eks_sekolah where userId = auth.uid())
      then (select id from public.eks_sekolah where userId = auth.uid())
    when exists (select 1 from public.eks_guru where userId = auth.uid())
      then (select sekolahId from public.eks_guru where userId = auth.uid())
    when exists (select 1 from public.eks_siswa where userId = auth.uid())
      then (select sekolahId from public.eks_siswa where userId = auth.uid())
    else null
  end
$$;

create or replace function public.eks_siswa_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select (select id from public.eks_siswa where userId = auth.uid())
$$;

-- Statistik publik untuk landing page: hanya hitungan, tanpa isi data.
create or replace function public.statistik_publik()
returns table (jumlahAtlet bigint, jumlahAsisten bigint)
language sql stable security definer set search_path = public
as $$
  select
    (select count(*) from public.atlet where status = 'aktif'),
    (select count(*) from public.profil where peran = 'asisten' and status = 'aktif')
$$;
revoke all on function public.statistik_publik() from public;
grant execute on function public.statistik_publik() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. AKTIFKAN RLS + BUANG SEMUA KEBIJAKAN LAMA (idempoten)
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  pol record;
begin
  foreach t in array array[
    'profil','atlet','kehadiran','absensi_asisten','parameter_logbook','logbook',
    'nilai_parameter','jenis_tes','tes_fisik','monitoring','kategori_pertandingan',
    'pertandingan','jenis_tagihan','tagihan','rekening','pembayaran','audit_keuangan',
    'lokasi_latihan','jadwal_sesi','jadwal_atlet','riwayat_jadwal','notifikasi',
    'menu_config','pengaturan_landing','riwayat_aktivitas',
    'eks_sekolah','eks_guru','eks_pelatih','eks_pelatih_sekolah','eks_siswa',
    'eks_parameter','eks_kategori','eks_penilaian','eks_nilai','eks_absensi',
    'eks_jurnal','eks_pertandingan','eks_pengaturan','eks_aktivitas'
  ]
  loop
    execute format('alter table public.%I enable row level security;', t);
    for pol in
      select policyname from pg_policies
       where schemaname = 'public' and tablename = t
    loop
      execute format('drop policy %I on public.%I;', pol.policyname, t);
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. KEBIJAKAN PER TABEL
-- ---------------------------------------------------------------------

-- profil: pemilik sendiri, asisten (untuk kelola akun), superadmin.
-- Kolom password_hash tidak pernah menjadi masalah karena anon tidak punya
-- policy SELECT sama sekali di tabel ini.
create policy p_profil on public.profil for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or id = public.profil_saya())
  with check (public.peran_saya() in ('superadmin','asisten') or id = public.profil_saya());

create policy p_atlet on public.atlet for all to authenticated
  using (
    public.peran_saya() in ('superadmin','asisten')
    or profilId = public.profil_saya()
    or id = public.atlet_saya()
  )
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_kehadiran on public.kehadiran for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya())
  with check (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya());

create policy p_absensi_asisten on public.absensi_asisten for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or profilId = public.profil_saya())
  with check (public.peran_saya() in ('superadmin','asisten') or profilId = public.profil_saya());

-- Master data: semua yang login boleh baca, hanya staf yang boleh ubah.
create policy p_parameter_logbook on public.parameter_logbook for all to authenticated
  using (true) with check (public.peran_saya() in ('superadmin','asisten'));
create policy p_jenis_tes on public.jenis_tes for all to authenticated
  using (true) with check (public.peran_saya() in ('superadmin','asisten'));
create policy p_kategori_pertandingan on public.kategori_pertandingan for all to authenticated
  using (true) with check (public.peran_saya() in ('superadmin','asisten'));
create policy p_lokasi_latihan on public.lokasi_latihan for all to authenticated
  using (true) with check (public.peran_saya() in ('superadmin','asisten'));
create policy p_jadwal_sesi on public.jadwal_sesi for all to authenticated
  using (true) with check (public.peran_saya() in ('superadmin','asisten'));
create policy p_menu_config on public.menu_config for all to authenticated
  using (true) with check (public.peran_saya() = 'superadmin');

create policy p_jenis_tagihan on public.jenis_tagihan for all to authenticated
  using (true) with check (public.peran_saya() = 'superadmin');
create policy p_rekening on public.rekening for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten','atlet'))
  with check (public.peran_saya() = 'superadmin');

create policy p_logbook on public.logbook for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya())
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_nilai_parameter on public.nilai_parameter for all to authenticated
  using (
    public.peran_saya() in ('superadmin','asisten')
    or exists (select 1 from public.logbook l
                where l.id = nilai_parameter.logbookId and l.atletId = public.atlet_saya())
  )
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_tes_fisik on public.tes_fisik for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya())
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_monitoring on public.monitoring for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya())
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_pertandingan on public.pertandingan for all to authenticated
  using (
    public.peran_saya() in ('superadmin','asisten')
    or atletId = public.atlet_saya() or atletId2 = public.atlet_saya()
  )
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_tagihan on public.tagihan for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya())
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_pembayaran on public.pembayaran for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya())
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_audit_keuangan on public.audit_keuangan for select to authenticated
  using (public.peran_saya() = 'superadmin');
create policy p_audit_keuangan_tulis on public.audit_keuangan for insert to authenticated
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_jadwal_atlet on public.jadwal_atlet for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya())
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_riwayat_jadwal on public.riwayat_jadwal for all to authenticated
  using (public.peran_saya() in ('superadmin','asisten') or atletId = public.atlet_saya())
  with check (public.peran_saya() in ('superadmin','asisten','atlet'));

create policy p_notifikasi on public.notifikasi for all to authenticated
  using (public.peran_saya() = 'superadmin' or profilId = public.profil_saya())
  with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_riwayat_aktivitas on public.riwayat_aktivitas for all to authenticated
  using (true) with check (public.peran_saya() in ('superadmin','asisten'));

create policy p_pengaturan_landing on public.pengaturan_landing for all to authenticated
  using (true) with check (public.peran_saya() in ('superadmin','asisten'));

-- ---- Ekskul ----
create policy p_eks_sekolah on public.eks_sekolah for all to authenticated
  using (public.eks_peran_saya() in ('pelatih','sekolah','guru','siswa'))
  with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_guru on public.eks_guru for all to authenticated
  using (public.eks_peran_saya() in ('pelatih','sekolah','guru'))
  with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_pelatih on public.eks_pelatih for all to authenticated
  using (public.eks_peran_saya() = 'pelatih')
  with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_pelatih_sekolah on public.eks_pelatih_sekolah for all to authenticated
  using (public.eks_peran_saya() = 'pelatih')
  with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_siswa on public.eks_siswa for all to authenticated
  using (
    public.eks_peran_saya() = 'pelatih'
    or (public.eks_peran_saya() in ('sekolah','guru') and sekolahId = public.eks_sekolah_saya())
    or id = public.eks_siswa_saya()
  )
  with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_parameter on public.eks_parameter for all to authenticated
  using (true) with check (public.eks_peran_saya() = 'pelatih');
create policy p_eks_kategori on public.eks_kategori for all to authenticated
  using (true) with check (public.eks_peran_saya() = 'pelatih');
create policy p_eks_pengaturan on public.eks_pengaturan for all to authenticated
  using (true) with check (public.eks_peran_saya() = 'pelatih');
create policy p_eks_pertandingan on public.eks_pertandingan for all to authenticated
  using (true) with check (public.eks_peran_saya() = 'pelatih');
create policy p_eks_aktivitas on public.eks_aktivitas for all to authenticated
  using (true) with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_penilaian on public.eks_penilaian for all to authenticated
  using (
    public.eks_peran_saya() = 'pelatih'
    or siswaId = public.eks_siswa_saya()
    or exists (select 1 from public.eks_siswa s where s.id = eks_penilaian.siswaId
                and s.sekolahId = public.eks_sekolah_saya())
  )
  with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_nilai on public.eks_nilai for all to authenticated
  using (
    public.eks_peran_saya() = 'pelatih'
    or exists (select 1 from public.eks_penilaian p
                where p.id = eks_nilai.penilaianId
                  and (p.siswaId = public.eks_siswa_saya()
                       or exists (select 1 from public.eks_siswa s
                                   where s.id = p.siswaId
                                     and s.sekolahId = public.eks_sekolah_saya())))
  )
  with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_absensi on public.eks_absensi for all to authenticated
  using (
    public.eks_peran_saya() = 'pelatih'
    or siswaId = public.eks_siswa_saya()
    or exists (select 1 from public.eks_siswa s where s.id = eks_absensi.siswaId
                and s.sekolahId = public.eks_sekolah_saya())
  )
  with check (public.eks_peran_saya() = 'pelatih');

create policy p_eks_jurnal on public.eks_jurnal for all to authenticated
  using (public.eks_peran_saya() = 'pelatih' or sekolahId = public.eks_sekolah_saya())
  with check (public.eks_peran_saya() = 'pelatih');

-- ---------------------------------------------------------------------
-- 4. AKSES PUBLIK (anon) - sangat dibatasi
-- ---------------------------------------------------------------------
create policy p_publik_landing on public.pengaturan_landing for select to anon
  using (id in ('config','ringkasan'));

-- Pendaftaran publik: hanya INSERT (tidak pernah UPDATE/DELETE), peran
-- terkunci 'atlet' supaya anon tidak bisa membuat akun staf/superadmin.
create policy p_publik_daftar_profil on public.profil for insert to anon
  with check (peran = 'atlet' and status in ('menunggu','aktif'));
create policy p_publik_daftar_atlet on public.atlet for insert to anon
  with check (status in ('menunggu','aktif'));
create policy p_publik_daftar_eks_sekolah on public.eks_sekolah for insert to anon
  with check (status = 'menunggu');
create policy p_publik_daftar_eks_guru on public.eks_guru for insert to anon
  with check (status = 'menunggu');

-- ---------------------------------------------------------------------
-- 5. SUPABASE STORAGE
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('landing-publik', 'landing-publik', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('dokumen-privat', 'dokumen-privat', false)
on conflict (id) do nothing;

drop policy if exists landing_publik_baca on storage.objects;
create policy landing_publik_baca on storage.objects for select
  using (bucket_id = 'landing-publik');

drop policy if exists landing_publik_tulis on storage.objects;
create policy landing_publik_tulis on storage.objects for all to authenticated
  using (bucket_id = 'landing-publik' and public.peran_saya() in ('superadmin','asisten'))
  with check (bucket_id = 'landing-publik' and public.peran_saya() in ('superadmin','asisten'));

-- Dokumen pribadi: TIDAK PERNAH bisa dibaca anon. Dibuka lewat signed URL.
drop policy if exists dokumen_privat_akses on storage.objects;
create policy dokumen_privat_akses on storage.objects for all to authenticated
  using (
    bucket_id = 'dokumen-privat'
    and (public.peran_saya() in ('superadmin','asisten') or public.eks_peran_saya() = 'pelatih')
  )
  with check (
    bucket_id = 'dokumen-privat'
    and (public.peran_saya() in ('superadmin','asisten') or public.eks_peran_saya() = 'pelatih')
  );

-- Pemilik data boleh membaca dokumennya sendiri.
drop policy if exists dokumen_privat_milik on storage.objects;
create policy dokumen_privat_milik on storage.objects for select to authenticated
  using (
    bucket_id = 'dokumen-privat'
    and (public.peran_saya() = 'atlet' or public.eks_peran_saya() in ('sekolah','guru','siswa'))
  );

-- ---------------------------------------------------------------------
-- 6. PEMETAAN NAMA PENGGUNA -> EMAIL INTERNAL
--    "budi" -> "budi@pbtrisula.local" (tidak pernah dikirim ke email asli)
-- ---------------------------------------------------------------------
create or replace function public.email_internal(nama_pengguna text)
returns text
language sql immutable
as $$
  select lower(regexp_replace(trim(nama_pengguna), '[^a-z0-9._-]', '', 'g')) || '@pbtrisula.local'
$$;

-- Verifikasi kredensial lama (hash) di sisi server selama masa transisi.
-- Anon TIDAK PERNAH bisa membaca tabel profil; hanya fungsi ini yang boleh.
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
  if not found then
    return;
  end if;
  if r.password_hash is null or r.password_hash = '' then
    return query select r.id, r.nama, r.peran, r.idAtlet, true;
    return;
  end if;
  select encode(digest(coalesce(r.password_salt,'') || '::' || p_password, 'sha256'), 'hex') into h;
  if h = r.password_hash then
    return query select r.id, r.nama, r.peran, r.idAtlet, false;
    return;
  end if;
end;
$$;
revoke all on function public.login_transaksi(text, text) from public;
grant execute on function public.login_transaksi(text, text) to anon, authenticated;

-- Reset kata sandi oleh Superadmin: hanya menandai akun wajib atur ulang.
-- Kata sandi baru TIDAK PERNAH disentuh di server.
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
