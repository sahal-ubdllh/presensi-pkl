-- Bukti kegiatan & bukti presensi tetap PRIVATE; file dibuka lewat link sementara bertanda tangan.
-- Aturan: pemilik file (folder pertama = id pengguna), pembimbing, dan admin boleh membaca.
-- bukti-kegiatan sudah benar ("Read bukti kegiatan"), jadi yang diubah hanya bukti-presensi.

begin;

-- Pastikan keduanya private
update storage.buckets set public = false where id in ('bukti-kegiatan', 'bukti-presensi');

-- Ganti aturan baca bukti-presensi (sebelumnya: semua pengguna login boleh membaca)
drop policy if exists "Allow authenticated read from bukti-presensi" on storage.objects;
drop policy if exists "Read bukti presensi" on storage.objects;
create policy "Read bukti presensi" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'bukti-presensi'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or exists (
        select 1 from public.users u
        where u.id = (select auth.uid()) and u.role in ('admin', 'pembimbing')
      )
    )
  );

-- Upload hanya ke folder milik sendiri (dua aturan lama yang terlalu longgar digabung jadi satu)
drop policy if exists "Allow authenticated upload to bukti-presensi" on storage.objects;
drop policy if exists "Upload bukti presensi manual" on storage.objects;
drop policy if exists "Upload bukti presensi sendiri" on storage.objects;
create policy "Upload bukti presensi sendiri" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'bukti-presensi'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

commit;

-- Pemeriksaan:
-- select id, public from storage.buckets;
-- select policyname, cmd from pg_policies where schemaname='storage' and tablename='objects' order by 1;
