-- =====================================================================
-- Skema Supabase MODE PUBLIK (tanpa login) - Input Hasil Uji PMS
-- Jalankan di: Supabase Dashboard -> SQL Editor -> New query -> Run
-- PERINGATAN: siapa pun yang memiliki alamat web (dan anon key di js/config.js)
-- bisa MEMBACA, MENGUBAH, dan MENGHAPUS semua data di tabel ini.
-- Gunakan hanya untuk uji coba / data yang tidak sensitif.
-- =====================================================================

create table if not exists public.pms_records (
  id          text primary key,
  owner       uuid references auth.users (id) on delete set null,   -- boleh kosong (mode publik)
  lokasi      text,
  bay         text,
  tanggal     date,
  data        jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Jika tabel sudah dibuat dari schema.sql (login), longgarkan kolom owner:
alter table public.pms_records alter column owner drop not null;
alter table public.pms_records alter column owner drop default;

create index if not exists pms_records_updated_idx on public.pms_records (updated_at desc);
create index if not exists pms_records_lokasi_idx  on public.pms_records (lokasi);

alter table public.pms_records enable row level security;

drop policy if exists "pms_select" on public.pms_records;
drop policy if exists "pms_insert" on public.pms_records;
drop policy if exists "pms_update" on public.pms_records;
drop policy if exists "pms_delete" on public.pms_records;
drop policy if exists "pms_public_all" on public.pms_records;

create policy "pms_public_all" on public.pms_records
  for all to anon, authenticated
  using (true) with check (true);
