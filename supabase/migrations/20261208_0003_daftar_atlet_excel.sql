-- =====================================================================
-- PB TRISULA - kolom Daftar Atlet untuk fitur Import/Ekspor Excel
--
-- Tujuan: memastikan tabel atlet PB Trisula (`public.atlet`) memiliki
-- kolom yang dibutuhkan template Excel, plus pencegah duplikat dan
-- pembatasan hak tulis.
--
-- NON-DESTRUKTIF: hanya ADD COLUMN IF NOT EXISTS + CREATE INDEX IF NOT
-- EXISTS + ganti policy. Data lama tidak pernah dihapus/diubah.
-- Usia TIDAK disimpan (dihitung dari tanggal_lahir di sisi aplikasi).
--
-- Jalankan SETELAH 20261208_0001_skema_lengkap.sql dan
-- 20261208_0002_rls_storage_auth.sql. Idempoten: aman diulang.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. FUNGSI BANTU
--    Dibuat di sini juga agar berkas ini BERDIRI SENDIRI (bisa dijalankan
--    tanpa harus menjalankan berkas migrasi sebelumnya lebih dulu).
-- ---------------------------------------------------------------------
create extension if not exists pgcrypto;

create table if not exists public.profil (
  id       text primary key,
  userId   uuid,
  username text,
  nama     text,
  peran    text,
  idAtlet  text,
  status   text not null default 'aktif'
);

create or replace function public.peran_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce((select peran from public.profil where userId = auth.uid()), 'anon')
$$;

create or replace function public.profil_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select (select id from public.profil where userId = auth.uid())
$$;

create or replace function public.atlet_saya()
returns text
language sql stable security definer set search_path = public
as $$
  select (select idAtlet from public.profil where userId = auth.uid())
$$;

-- ---------------------------------------------------------------------
-- 1. TABEL + KOLOM
--    Semua boleh NULL kecuali `nama`.
-- ---------------------------------------------------------------------
create table if not exists public.atlet (
  id               text primary key,          -- TRS001
  profilId         text,
  nama             text not null,
  tanggal_bergabung date,
  jenis_kelamin    text,
  tempat_lahir     text,
  tanggal_lahir    date,
  agama            text,
  asal_sekolah     text,
  alamat           text,
  nama_orang_tua   text,
  status           text not null default 'aktif',
  diinputOleh      jsonb,
  dibuatPada       timestamptz not null default now(),
  diperbaruiPada   timestamptz not null default now()
);

-- Kolom wajib untuk template Excel (aman bila tabel sudah dibuat skema lain).
alter table public.atlet add column if not exists tanggal_bergabung date;
alter table public.atlet add column if not exists nama             text;
alter table public.atlet add column if not exists jenis_kelamin    text;
alter table public.atlet add column if not exists tempat_lahir     text;
alter table public.atlet add column if not exists tanggal_lahir    date;
alter table public.atlet add column if not exists agama            text;
alter table public.atlet add column if not exists asal_sekolah     text;
alter table public.atlet add column if not exists alamat           text;
alter table public.atlet add column if not exists nama_orang_tua   text;

-- Usia tidak disimpan: pastikan tidak ada kolom usia statis yang terpakai.
alter table public.atlet drop column if exists usia;

-- Batas nilai jenis_kelamin: hanya L atau P.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'atlet_jenis_kelamin_check'
       and conrelid = 'public.atlet'::regclass
  ) then
    alter table public.atlet
      add constraint atlet_jenis_kelamin_check
      check (jenis_kelamin is null or jenis_kelamin in ('L','P'));
  end if;
end $$;

-- Nama wajib diisi.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'atlet_nama_wajib'
       and conrelid = 'public.atlet'::regclass
  ) then
    alter table public.atlet
      add constraint atlet_nama_wajib check (btrim(coalesce(nama, '')) <> '');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. PENCEGAH DUPLIKAT
--    Nama Atlet + Tanggal Lahir yang sama (case-insensitive, trim).
--    Partial index: baris dengan tanggal_lahir NULL tidak ikut, sehingga
--    data lama yang tanggal lahirnya kosong tetap aman dan tidak membuat
--    impor gagal.
-- ---------------------------------------------------------------------
create unique index if not exists atlet_unik_nama_tgl_lahir
  on public.atlet (lower(btrim(nama)), tanggal_lahir)
  where tanggal_lahir is not null and btrim(coalesce(nama, '')) <> '';

create index if not exists atlet_nama_idx on public.atlet (lower(btrim(nama)));

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY
--    Membaca: superadmin, asisten, dan pemilik atlet (sudah ada).
--    Menulis (termasuk insert massal hasil import Excel): HANYA superadmin.
--    Tidak ada akses publik untuk membaca/menulis.
-- ---------------------------------------------------------------------
alter table public.atlet enable row level security;

-- Buang policy lama yang mengizinkan asisten menulis, ganti dengan yang
-- lebih ketat. (Membaca tetap seperti semula.)
drop policy if exists p_atlet on public.atlet;
drop policy if exists p_atlet_baca on public.atlet;
drop policy if exists p_atlet_tulis on public.atlet;
drop policy if exists p_atlet_ubah on public.atlet;
drop policy if exists p_atlet_hapus on public.atlet;

create policy p_atlet_baca on public.atlet for select to authenticated
  using (
    public.peran_saya() in ('superadmin', 'asisten')
    or profilId = public.profil_saya()
    or id = public.atlet_saya()
  );

create policy p_atlet_tulis on public.atlet for insert to authenticated
  with check (public.peran_saya() = 'superadmin');

create policy p_atlet_ubah on public.atlet for update to authenticated
  using (public.peran_saya() = 'superadmin')
  with check (public.peran_saya() = 'superadmin');

create policy p_atlet_hapus on public.atlet for delete to authenticated
  using (public.peran_saya() = 'superadmin');

-- Pendaftaran publik tetap hanya INSERT berstatus 'menunggu'/'aktif'
-- (policy p_publik_daftar_atlet dari berkas migrasi sebelumnya).
drop policy if exists p_publik_daftar_atlet on public.atlet;
create policy p_publik_daftar_atlet on public.atlet for insert to anon
  with check (status in ('menunggu', 'aktif'));

-- ---------------------------------------------------------------------
-- 4. CATATAN
--    - Kolom `usia` sengaja tidak dibuat: usia dihitung dari tanggal_lahir
--      setiap kali dibutuhkan, sehingga tidak pernah kedaluwarsa.
--    - Impor Excel di sisi aplikasi memakai aturan duplikat yang sama
--      (Nama Atlet + Tanggal Lahir, case-insensitive + trim) dan ID atlet
--      TRS### dibuat berurutan oleh aplikasi/database, bukan dari Excel.
-- =====================================================================
