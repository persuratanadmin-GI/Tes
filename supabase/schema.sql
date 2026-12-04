-- =====================================================================
-- Skema Supabase untuk aplikasi Input Hasil Uji PMS (FR.04-TRS.16)
-- Jalankan di: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =====================================================================

create table if not exists public.pms_records (
  id          text primary key,                         -- id formulir dari aplikasi
  owner       uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  lokasi      text,                                     -- kolom bantu untuk pencarian/filter
  bay         text,
  tanggal     date,
  data        jsonb not null,                           -- seluruh isi formulir
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists pms_records_updated_idx on public.pms_records (updated_at desc);
create index if not exists pms_records_lokasi_idx  on public.pms_records (lokasi);

alter table public.pms_records enable row level security;

-- Model akses: SEMUA pengguna yang sudah login berbagi data (tim).
-- Menambah & mengubah: semua user login. Menghapus: hanya pembuat formulir.
drop policy if exists "pms_select" on public.pms_records;
drop policy if exists "pms_insert" on public.pms_records;
drop policy if exists "pms_update" on public.pms_records;
drop policy if exists "pms_delete" on public.pms_records;

create policy "pms_select" on public.pms_records
  for select to authenticated using (true);

create policy "pms_insert" on public.pms_records
  for insert to authenticated with check (owner = auth.uid());

create policy "pms_update" on public.pms_records
  for update to authenticated using (true) with check (true);

create policy "pms_delete" on public.pms_records
  for delete to authenticated using (owner = auth.uid());

-- ---------------------------------------------------------------------
-- ALTERNATIF: tiap user hanya melihat/mengubah datanya sendiri.
-- Ganti policy select/update di atas dengan:
--   create policy "pms_select" on public.pms_records for select to authenticated using (owner = auth.uid());
--   create policy "pms_update" on public.pms_records for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
-- ---------------------------------------------------------------------
