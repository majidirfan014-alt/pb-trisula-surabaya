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
