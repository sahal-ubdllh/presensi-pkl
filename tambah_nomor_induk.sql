-- Jalankan sekali di Supabase (SQL Editor) sebelum memakai form baru.
alter table public.users add column if not exists nomor_induk text;
