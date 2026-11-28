-- =====================================================================
-- Skema database Supabase untuk PB Trisula Surabaya
-- Jalankan SEKALI di Supabase Dashboard > SQL Editor (New query > Run).
--
-- Model: satu tabel "dokumen" (koleksi, id, data jsonb) yang menggantikan
-- koleksi Firestore lama: users, athletes, matches, logbook_entries,
-- jadwal_sesi, lokasi_latihan, landing, foto_landing.
-- =====================================================================

create table if not exists public.dokumen (
  koleksi text not null,
  id text not null,
  data jsonb not null,
  diperbarui_pada timestamptz not null default now(),
  primary key (koleksi, id)
);

create index if not exists dokumen_koleksi_idx on public.dokumen (koleksi);

-- Keamanan dasar: RLS aktif dengan kebijakan yang mengizinkan kunci anon
-- (aplikasi memakai login username/password sendiri, bukan Supabase Auth).
-- Catatan: untuk keamanan lebih ketat, ganti "to anon, authenticated"
-- menjadi "to authenticated" setelah aplikasi memakai Supabase Auth.
alter table public.dokumen enable row level security;

drop policy if exists "baca_dokumen" on public.dokumen;
create policy "baca_dokumen" on public.dokumen
  for select to anon, authenticated
  using (true);

drop policy if exists "tulis_dokumen" on public.dokumen;
create policy "tulis_dokumen" on public.dokumen
  for all to anon, authenticated
  using (true)
  with check (true);

-- ---------------------------------------------------------------------
-- Policy Storage untuk bucket publik "foto" (unggah foto/berkas dari
-- aplikasi). Bucket sudah dibuat otomatis; policy ini melengkapinya.
-- ---------------------------------------------------------------------
drop policy if exists "foto_publik" on storage.objects;
create policy "foto_publik" on storage.objects
  for all to anon, authenticated
  using (bucket_id = 'foto')
  with check (bucket_id = 'foto');
