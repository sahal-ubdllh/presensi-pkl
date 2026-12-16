# Setup konfirmasi email (Supabase)

Urutan dikerjakan satu kali sebelum fitur "Kirim email konfirmasi" dipakai.

1. **SQL**: jalankan `tambah_nomor_induk.sql` di SQL Editor (kolom NIS/NIM).
2. **SMTP sendiri** (Authentication > Emails > SMTP Settings > Enable custom SMTP).
   Contoh Gmail: host `smtp.gmail.com`, port `465`, username = alamat Gmail pengirim,
   password = *App Password* 16 karakter (akun Google harus memakai verifikasi 2 langkah;
   buat di myaccount.google.com > Keamanan > Sandi aplikasi), sender email = Gmail yang sama,
   sender name = `Sigap Dinsos Majalengka`. Batas kirim Gmail sekitar 500 email per hari.
3. **Authentication > Sign In / Providers > Email**: pastikan *Confirm email* AKTIF.
4. **Authentication > URL Configuration**: *Site URL* = alamat Vercel aplikasi;
   tambahkan alamat yang sama di *Redirect URLs*.
5. (Opsional) **Authentication > Emails > Templates > Confirm signup**: ubah teks ke Bahasa Indonesia.
   Masa berlaku tautan diatur di pengaturan *Email OTP expiration*.
6. **Secret Edge Function** (opsional): `supabase secrets set APP_URL=https://alamat-vercel-anda`
7. **Deploy ulang** Edge Function: `supabase functions deploy admin-users`.

Uji: buat peserta dengan Gmail asli, buka email, klik tautan; seharusnya masuk ke aplikasi.
