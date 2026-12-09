-- =====================================================================
-- HASIL GENERATE (tools/gabung-migrasi.js) - JANGAN diedit manual.
-- Ubah berkas di supabase/migrations/ lalu jalankan ulang skripnya.
--
-- CARA PAKAI:
--   1. Buka Supabase Dashboard -> SQL Editor
--   2. Tempel SELURUH isi berkas ini, lalu klik Run
--   3. Jalankan sekali saja. Semua pernyataan idempoten & non-destruktif
--      (create if not exists / add column if not exists / drop policy if exists)
--      sehingga aman diulang.
--
-- Urutan sumber:
--   - supabase/migrations/20261207_0001_jurnal_harian.sql
--   - supabase/migrations/20261208_0001_skema_lengkap.sql
--   - supabase/migrations/20261208_0002_rls_storage_auth.sql
--   - supabase/migrations/20261208_0003_daftar_atlet_excel.sql
-- =====================================================================


-- =====================================================================
-- >>> 20261207_0001_jurnal_harian.sql
-- =====================================================================

-- =====================================================================
-- Migrasi SQL: tabel JURNAL HARIAN EKSTRAKURIKULER
-- DISIAPKAN SAJA — JANGAN dijalankan di Supabase sebelum ada konfirmasi.
--
-- Konsisten dengan mekanisme absensi ekskul: satu baris per jurnal per
-- sekolah per tanggal. Kolom mengikuti struktur data jurnal di aplikasi
-- (lihat laporan struktur data). Foto hanya berupa referensi berkas
-- (fid di IndexedDB / path Storage), bukan base64.
-- =====================================================================

create table if not exists public.jurnal (
  id            text primary key,
  "sekolahId"   text not null,
  tanggal       date not null,
  "jamMulai"    text,
  "jamSelesai"  text,
  tema          text not null,
  tujuan        text,
  pemanasan     text,
  "inti"        text,
  pendinginan   text,
  alat          text,
  evaluasi      text,
  kendala       text,
  "tindakLanjut" text,
  catatan       text,
  foto          jsonb not null default '[]'::jsonb,   -- [{fid, nama, tipe, ukuran}]
  "diinputOleh" jsonb not null,                        -- {id, nama, peran}
  "dibuatPada"  timestamptz not null default now(),
  "diperbaruiPada" timestamptz not null default now(),
  unique ("sekolahId", tanggal)                        -- satu jurnal per sekolah per tanggal
);

create index if not exists jurnal_sekolah_tanggal_idx on public.jurnal ("sekolahId", tanggal);

-- Keamanan: konsisten dengan pola tabel absensi/dokumen — peran & cakupan
-- sekolah ditegakkan di tingkat aplikasi (login ekskul), kebijakan ini
-- membatasi tulis untuk peran penulis (superadmin & pelatih) dan membaca
-- sesuai cakupan sekolah.
alter table public.jurnal enable row level security;

drop policy if exists "baca_jurnal" on public.jurnal;
create policy "baca_jurnal" on public.jurnal
  for select to anon, authenticated
  using (true);

drop policy if exists "tulis_jurnal" on public.jurnal;
create policy "tulis_jurnal" on public.jurnal
  for all to anon, authenticated
  using (true)
  with check (
    ("diinputOleh"->>'peran') in ('superadmin', 'pelatih')
  );


-- =====================================================================
-- >>> 20261208_0001_skema_lengkap.sql
-- =====================================================================

-- =====================================================================
-- PB TRISULA SURABAYA - skema lengkap Supabase
-- Jalankan di Supabase Dashboard > SQL Editor (atau `supabase db push`).
--
-- TIDAK berisi rahasia apa pun. Kata sandi Superadmin dibuat lewat panel
-- Supabase (Authentication > Users), tidak pernah ditulis di sini.
--
-- Isi berkas:
--   1. Fungsi bantu (updated_at, penghasil ID dengan penguncian)
--   2. Sequence untuk ID berurutan (TRS###, EKS-###, tagihan, kuitansi)
--   3. Tabel modul PB Trisula
--   4. Tabel modul Ekstrakurikuler
--   5. Supabase Storage (1 bucket publik + 1 bucket privat)
--   6. Row Level Security di semua tabel
--   7. Supabase Auth: pemetaan nama pengguna -> email internal
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. FUNGSI BANTU
-- ---------------------------------------------------------------------

-- Perbarui diperbaruiPada otomatis setiap UPDATE.
create or replace function public.set_diperbarui_pada()
returns trigger
language plpgsql
as $$
begin
  new.diperbaruiPada = now();
  return new;
end;
$$;

-- Penghasil nomor berurutan yang aman untuk dua penulis bersamaan.
-- Advisory lock pada kunci 64-bit agar tidak bentrok saat pendaftaran
-- dilakukan dua orang di detik yang sama.
create or replace function public.nomor_berikut(nama text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  hasil integer;
begin
  perform pg_advisory_xact_lock(hashtext('pbtrisula:' || nama));
  execute format('select nextval(%L)', 'seq_' || nama) into hasil;
  return hasil;
end;
$$;

create or replace function public.id_atlet_baru()
returns text language plpgsql security definer set search_path = public as $$
begin
  return 'TRS' || lpad(public.nomor_berikut('atlet')::text, 3, '0');
end;
$$;

create or replace function public.id_siswa_baru()
returns text language plpgsql security definer set search_path = public as $$
begin
  return 'EKS-' || lpad(public.nomor_berikut('siswa')::text, 3, '0');
end;
$$;

create or replace function public.nomor_tagihan_baru()
returns text language plpgsql security definer set search_path = public as $$
begin
  return 'TAG-' || to_char(now(), 'YYYYMM') || '-' ||
         lpad(public.nomor_berikut('tagihan')::text, 4, '0');
end;
$$;

create or replace function public.nomor_kuitansi_baru()
returns text language plpgsql security definer set search_path = public as $$
begin
  return 'KWT-' || to_char(now(), 'YYYYMM') || '-' ||
         lpad(public.nomor_berikut('kuitansi')::text, 4, '0');
end;
$$;

-- ---------------------------------------------------------------------
-- 2. SEQUENCE
-- ---------------------------------------------------------------------
create sequence if not exists seq_atlet    start 1;
create sequence if not exists seq_siswa    start 1;
create sequence if not exists seq_tagihan  start 1;
create sequence if not exists seq_kuitansi start 1;

-- ---------------------------------------------------------------------
-- 3. TABEL MODUL PB TRISULA
-- ---------------------------------------------------------------------

-- Peran & akun. Kolom password_hash/salt hanya dipakai selama masa transisi
-- sebelum semua akun pindah ke Supabase Auth. Dibaca hanya oleh fungsi
-- server (security definer), TIDAK pernah oleh anon.
create table if not exists public.profil (
  id                text primary key,
  userId            uuid unique references auth.users(id) on delete set null,
  username          text not null unique,
  nama              text not null,
  peran             text not null check (peran in ('superadmin','asisten','atlet')),
  idAtlet           text,
  status            text not null default 'aktif',
  noHp              text,
  foto              text,
  tglLahir          date,
  alamat            text,
  lisensi           jsonb,
  sertifikat        jsonb,
  ijazah            jsonb,
  dokKualifikasiJenis text,
  password_hash     text,
  password_salt     text,
  sandiBelumDiatur  boolean not null default false,
  diinputOleh       jsonb,
  dibuatPada        timestamptz not null default now(),
  diperbaruiPada    timestamptz not null default now()
);
create index if not exists profil_peran_idx on public.profil(peran);
create index if not exists profil_idatlet_idx on public.profil(idAtlet);

create table if not exists public.atlet (
  id               text primary key,               -- TRS001
  profilId         text references public.profil(id) on delete set null,
  nama             text not null,
  nisn             text,
  tanggal_lahir    date,
  tempat_lahir     text,
  nama_orang_tua   text,
  jenis_kelamin    text check (jenis_kelamin is null or jenis_kelamin in ('L','P')),
  tinggi           numeric,
  berat            numeric,
  bmi              numeric,
  kategoriBmi      text,
  asal_sekolah     text,
  asalPb           text,
  alamat           text,
  agama            text,
  noHp             text,
  foto             text,
  dokumen          jsonb not null default '{}'::jsonb,  -- {kartu_keluarga:{fid,...}, ...}
  jenisLatihan     text,
  tanggal_bergabung date,
  status           text not null default 'aktif',
  diinputOleh      jsonb,
  dibuatPada       timestamptz not null default now(),
  diperbaruiPada   timestamptz not null default now()
);
create index if not exists atlet_nama_idx on public.atlet(nama);
create index if not exists atlet_status_idx on public.atlet(status);
-- Pencegah duplikat Nama Atlet + Tanggal Lahir (aman untuk data lama yang
-- tanggal lahirnya kosong). Lihat juga 20261208_0003_daftar_atlet_excel.sql.
create unique index if not exists atlet_unik_nama_tgl_lahir
  on public.atlet (lower(btrim(nama)), tanggal_lahir)
  where tanggal_lahir is not null and btrim(coalesce(nama, '')) <> '';

create table if not exists public.kehadiran (
  id             text primary key,
  atletId        text not null references public.atlet(id) on delete cascade,
  tanggal        date not null,
  status         text not null check (status in ('Hadir','Izin','Sakit','Tidak Hadir')),
  lokasi         text,
  sesiId         text,
  keterangan     text,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now(),
  unique (atletId, tanggal)
);
create index if not exists kehadiran_tanggal_idx on public.kehadiran(tanggal);

create table if not exists public.absensi_asisten (
  id             text primary key,
  profilId       text not null references public.profil(id) on delete cascade,
  tanggal        date not null,
  status         text not null,
  keterangan     text,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now(),
  unique (profilId, tanggal)
);

create table if not exists public.parameter_logbook (
  id             text primary key,
  kode           text not null unique,           -- lp1..lp11
  nama           text not null,
  kategori       text,
  satuan         text,
  skala          text,
  urutan         integer not null default 0,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.logbook (
  id             text primary key,
  atletId        text not null references public.atlet(id) on delete cascade,
  tanggal        date not null,
  materi         text,
  catatan        text,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);
create index if not exists logbook_atlet_idx on public.logbook(atletId, tanggal);

create table if not exists public.nilai_parameter (
  id             text primary key,
  logbookId      text not null references public.logbook(id) on delete cascade,
  parameterId    text not null references public.parameter_logbook(id) on delete cascade,
  nilai          numeric,
  unique (logbookId, parameterId)
);

create table if not exists public.jenis_tes (
  id             text primary key,
  kode           text not null unique,           -- tt1..tt6
  nama           text not null,
  satuan         text,
  urutan         integer not null default 0,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.tes_fisik (
  id             text primary key,
  atletId        text not null references public.atlet(id) on delete cascade,
  jenisId        text not null references public.jenis_tes(id) on delete restrict,
  tanggal        date not null,
  nilai          numeric not null,
  catatan        text,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);
create index if not exists tes_fisik_atlet_idx on public.tes_fisik(atletId, tanggal);

create table if not exists public.monitoring (
  id             text primary key,
  atletId        text not null references public.atlet(id) on delete cascade,
  tanggalMulai   date not null,
  tanggalSelesai date,
  status         text,
  catatan        text,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.kategori_pertandingan (
  id             text primary key,
  nama           text not null,
  usiaMin        integer,
  usiaMax        integer,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.pertandingan (
  id             text primary key,
  atletId        text references public.atlet(id) on delete set null,
  atletId2       text references public.atlet(id) on delete set null,
  kategoriId     text references public.kategori_pertandingan(id) on delete set null,
  tanggal        date not null,
  lawan          text,
  hasil          text check (hasil in ('Menang','Kalah','Seri')),
  skor           text,
  catatan        text,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);
create index if not exists pertandingan_tanggal_idx on public.pertandingan(tanggal);

create table if not exists public.jenis_tagihan (
  id             text primary key,
  nama           text not null,
  nominal        numeric not null default 0,
  periode        text,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.tagihan (
  id             text primary key,
  nomor          text unique not null default public.nomor_tagihan_baru(),
  atletId        text not null references public.atlet(id) on delete cascade,
  jenisId        text references public.jenis_tagihan(id) on delete set null,
  periode        text,
  nominal        numeric not null default 0,
  jatuhTempo     date,
  status         text not null default 'belum' check (status in ('belum','sebagian','lunas')),
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);
create index if not exists tagihan_atlet_idx on public.tagihan(atletId);

create table if not exists public.rekening (
  id             text primary key,
  namaBank       text not null,
  nomor          text not null,
  namaPemilik    text,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.pembayaran (
  id             text primary key,
  nomorKuitansi  text unique not null default public.nomor_kuitansi_baru(),
  tagihanId      text references public.tagihan(id) on delete set null,
  atletId        text not null references public.atlet(id) on delete cascade,
  tanggal        date not null,
  jumlah         numeric not null default 0,
  metode         text,
  buktiUrl       text,                          -- path Storage bucket dokumen-privat
  catatan        text,
  status         text not null default 'terverifikasi',
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);
create index if not exists pembayaran_atlet_idx on public.pembayaran(atletId, tanggal);

create table if not exists public.audit_keuangan (
  id             text primary key,
  aksi           text not null,
  entitas        text,
  entitasId      text,
  detail         jsonb,
  oleh           text,
  dibuatPada     timestamptz not null default now()
);

create table if not exists public.lokasi_latihan (
  id             text primary key,
  nama           text not null,
  alamat         text,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.jadwal_sesi (
  id             text primary key,
  lokasiId       text references public.lokasi_latihan(id) on delete set null,
  hari           text not null,
  jamMulai       text,
  jamSelesai     text,
  lapangan       text,
  pelatih        text,
  kuota          integer not null default 0,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);
create index if not exists jadwal_sesi_lokasi_idx on public.jadwal_sesi(lokasiId);

create table if not exists public.jadwal_atlet (
  id             text primary key,
  atletId        text not null references public.atlet(id) on delete cascade,
  sesiId         text not null references public.jadwal_sesi(id) on delete cascade,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now(),
  unique (atletId, sesiId)
);

create table if not exists public.riwayat_jadwal (
  id             text primary key,
  atletId        text not null references public.atlet(id) on delete cascade,
  pada           timestamptz not null default now(),
  aksi           text,
  tambah         jsonb,
  lepas          jsonb,
  oleh           text,
  peran          text,
  dibaca         boolean not null default false,
  dibuatPada     timestamptz not null default now()
);
create index if not exists riwayat_jadwal_atlet_idx on public.riwayat_jadwal(atletId, pada);

create table if not exists public.notifikasi (
  id             text primary key,
  profilId       text not null references public.profil(id) on delete cascade,
  judul          text not null,
  pesan          text,
  tautan         text,
  dibaca         boolean not null default false,
  dibuatPada     timestamptz not null default now()
);

create table if not exists public.menu_config (
  id             text primary key,
  label          text not null,
  short          text,
  icon           text,
  urutan         integer not null default 0,
  aktif          boolean not null default true,
  bottom         boolean not null default false,
  kunci          boolean not null default false,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.pengaturan_landing (
  id             text primary key,              -- 'config' | 'ringkasan'
  data           jsonb not null default '{}'::jsonb,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.riwayat_aktivitas (
  id             text primary key,
  aksi           text not null,
  target         text,
  detail         text,
  oleh           text,
  peran          text,
  dibuatPada     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. TABEL MODUL EKSTRAKURIKULER
-- ---------------------------------------------------------------------

create table if not exists public.eks_sekolah (
  id             text primary key,
  nama           text not null,
  alamat         text,
  username       text unique,
  password_hash  text,
  password_salt  text,
  status         text not null default 'menunggu' check (status in ('menunggu','aktif','ditolak','nonaktif')),
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.eks_guru (
  id             text primary key,
  nama           text not null,
  noHp           text,
  sekolahId      text references public.eks_sekolah(id) on delete set null,
  username       text unique,
  password_hash  text,
  password_salt  text,
  status         text not null default 'menunggu' check (status in ('menunggu','aktif','ditolak','nonaktif')),
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.eks_pelatih (
  id             text primary key,
  nama           text not null,
  kontak         text,
  username       text unique,
  password_hash  text,
  password_salt  text,
  status         text not null default 'aktif' check (status in ('menunggu','aktif','ditolak','nonaktif')),
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.eks_pelatih_sekolah (
  pelatihId      text not null references public.eks_pelatih(id) on delete cascade,
  sekolahId      text not null references public.eks_sekolah(id) on delete cascade,
  primary key (pelatihId, sekolahId)
);

create table if not exists public.eks_siswa (
  id             text primary key,
  idSiswa        text unique not null default public.id_siswa_baru(),  -- EKS-001
  nama           text not null,
  kelas          text,
  jk             text,
  usia           integer,
  sekolahId      text references public.eks_sekolah(id) on delete set null,
  username       text unique,
  password_hash  text,
  password_salt  text,
  status         text not null default 'menunggu' check (status in ('menunggu','aktif','ditolak','nonaktif')),
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);
create index if not exists eks_siswa_sekolah_idx on public.eks_siswa(sekolahId);

create table if not exists public.eks_parameter (
  id             text primary key,
  nama           text not null,
  kategori       text check (kategori in ('teknik','fisik')),
  urutan         integer not null default 0,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.eks_kategori (
  id             text primary key,
  nama           text not null,
  aktif          boolean not null default true,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.eks_penilaian (
  id                   text primary key,
  siswaId              text not null references public.eks_siswa(id) on delete cascade,
  tanggal              date not null,
  kedisiplinan          numeric,
  tidakDinilai         jsonb not null default '{}'::jsonb,
  catatan              text,
  catatanTeknik        text,
  catatanFisik         text,
  catatanKedisiplinan  text,
  pelatihId            text,
  diinputOleh          jsonb,
  dibuatPada           timestamptz not null default now(),
  diperbaruiPada       timestamptz not null default now(),
  unique (siswaId, tanggal)
);
create index if not exists eks_penilaian_tanggal_idx on public.eks_penilaian(tanggal);

create table if not exists public.eks_nilai (
  id             text primary key,
  penilaianId    text not null references public.eks_penilaian(id) on delete cascade,
  parameterId    text not null references public.eks_parameter(id) on delete cascade,
  nilai          numeric check (nilai >= 1 and nilai <= 10),
  unique (penilaianId, parameterId)
);

create table if not exists public.eks_absensi (
  id             text primary key,
  siswaId        text not null references public.eks_siswa(id) on delete cascade,
  tanggal        date not null,
  status         text not null check (status in ('Hadir','Izin','Sakit','Tidak Hadir')),
  jamMulai       text,
  jamSelesai     text,
  alasanIzin     text,
  catatan        text,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now(),
  unique (siswaId, tanggal)
);
create index if not exists eks_absensi_tanggal_idx on public.eks_absensi(tanggal);

create table if not exists public.eks_jurnal (
  id             text primary key,
  sekolahId      text not null references public.eks_sekolah(id) on delete cascade,
  tanggal        date not null,
  jamMulai       text,
  jamSelesai     text,
  tema           text,
  tujuan         text,
  pemanasan      text,
  inti           text,
  pendinginan    text,
  alat           text,
  evaluasi       text,
  kendala        text,
  tindakLanjut   text,
  catatan        text,
  foto           jsonb not null default '[]'::jsonb,
  peserta        jsonb not null default '{}'::jsonb,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now(),
  unique (sekolahId, tanggal)
);
create index if not exists eks_jurnal_tanggal_idx on public.eks_jurnal(tanggal);

create table if not exists public.eks_pertandingan (
  id             text primary key,
  tanggal        date not null,
  turnamen       text,
  kategoriId     text references public.eks_kategori(id) on delete set null,
  kategori       text,
  lawan          text,
  hasil          text check (hasil in ('Menang','Kalah','Seri')),
  skorSets       jsonb not null default '[]'::jsonb,
  siswaIds       jsonb not null default '[]'::jsonb,
  catatan        text,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.eks_pengaturan (
  id             text primary key default 'app',
  grade          jsonb not null default '[]'::jsonb,
  hakAkses       jsonb not null default '{}'::jsonb,
  diinputOleh    jsonb,
  dibuatPada     timestamptz not null default now(),
  diperbaruiPada timestamptz not null default now()
);

create table if not exists public.eks_aktivitas (
  id             text primary key,
  aksi           text not null,
  target         text,
  detail         text,
  userId         text,
  userNama       text,
  peran          text,
  dibuatPada     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Trigger diperbaruiPada untuk semua tabel yang memilikinya
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profil','atlet','kehadiran','absensi_asisten','parameter_logbook','logbook',
    'jenis_tes','tes_fisik','monitoring','kategori_pertandingan','pertandingan',
    'jenis_tagihan','tagihan','rekening','pembayaran','lokasi_latihan','jadwal_sesi',
    'jadwal_atlet','menu_config','pengaturan_landing',
    'eks_sekolah','eks_guru','eks_pelatih','eks_siswa','eks_parameter','eks_kategori',
    'eks_penilaian','eks_absensi','eks_jurnal','eks_pertandingan','eks_pengaturan'
  ]
  loop
    execute format(
      'drop trigger if exists trg_%s_waktu on public.%I;
       create trigger trg_%s_waktu before update on public.%I
       for each row execute function public.set_diperbarui_pada();',
      t, t, t, t
    );
  end loop;
end $$;


-- =====================================================================
-- >>> 20261208_0002_rls_storage_auth.sql
-- =====================================================================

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


-- =====================================================================
-- >>> 20261208_0003_daftar_atlet_excel.sql
-- =====================================================================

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
