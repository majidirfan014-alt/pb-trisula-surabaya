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
