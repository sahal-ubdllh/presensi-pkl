-- Arsip peserta PKL: periode (mulai/selesai) + status akun + penonaktifan otomatis.
-- Data presensi/kegiatan tidak disentuh. Aman dijalankan ulang. Jalankan seluruh isi berkas ini.

begin;

-- 1. Kolom baru di public.users
alter table public.users add column if not exists periode_mulai date;
alter table public.users add column if not exists periode_selesai date;
alter table public.users add column if not exists status_akun text not null default 'aktif';

alter table public.users drop constraint if exists users_status_akun_check;
alter table public.users add constraint users_status_akun_check check (status_akun in ('aktif', 'selesai'));

-- 2. Peserta yang sudah ada: tanggal mulai = tanggal akun dibuat.
--    Tanggal selesai dibiarkan kosong (admin melengkapi); peserta tanpa tanggal selesai tidak dinonaktifkan otomatis.
update public.users
   set periode_mulai = (created_at at time zone 'Asia/Jakarta')::date
 where role = 'peserta' and periode_mulai is null;

-- 3. Penonaktifan otomatis: peserta aktif yang tanggal selesainya SUDAH LEWAT (mulai hari berikutnya)
--    ditandai 'selesai' dan login-nya diblokir. Presensi/kegiatan tetap utuh.
create or replace function public.nonaktifkan_peserta_selesai()
returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  hari_ini date := (now() at time zone 'Asia/Jakarta')::date;
  jumlah integer;
begin
  with target as (
    update public.users
       set status_akun = 'selesai'
     where role = 'peserta'
       and status_akun = 'aktif'
       and periode_selesai is not null
       and periode_selesai < hari_ini
    returning id
  )
  update auth.users a
     set banned_until = now() + interval '100 years'
    from target t
   where a.id = t.id;
  get diagnostics jumlah = row_count;
  return jumlah;
end;
$$;

revoke all on function public.nonaktifkan_peserta_selesai() from public, anon, authenticated;

commit;

-- 4. Jadwal harian (00.05 WIB = 17.05 UTC). Butuh ekstensi pg_cron.
--    Jika perintah ini gagal: Dashboard Supabase > Database > Extensions > aktifkan "pg_cron", lalu jalankan ulang bagian ini saja.
create extension if not exists pg_cron;
select cron.unschedule('nonaktifkan-peserta-selesai')
 where exists (select 1 from cron.job where jobname = 'nonaktifkan-peserta-selesai');
select cron.schedule('nonaktifkan-peserta-selesai', '5 17 * * *', $$select public.nonaktifkan_peserta_selesai()$$);

-- Pemeriksaan:
-- select status_akun, count(*) from public.users where role = 'peserta' group by 1;
-- select * from cron.job where jobname = 'nonaktifkan-peserta-selesai';
-- Jalankan manual sekali: select public.nonaktifkan_peserta_selesai();

-- Rollback:
-- select cron.unschedule('nonaktifkan-peserta-selesai');
-- drop function if exists public.nonaktifkan_peserta_selesai();
-- alter table public.users drop constraint if exists users_status_akun_check;
-- alter table public.users drop column if exists status_akun, drop column if exists periode_mulai, drop column if exists periode_selesai;
