// Edge Function: admin-users
// Aksi: "create" (buat akun), "deactivate" (nonaktifkan akun, bisa diaktifkan lagi),
// "reactivate" (aktifkan kembali), "update_periode" (ubah periode PKL), "reset_password",
// "cek_email" (apakah email sudah dipakai), "update_profil" (ubah email/nama/instansi),
// dan "cek_kuota" (sisa kuota peserta PKL pada suatu periode; maksimal 25 peserta per hari).
// Konfirmasi email: "create" mengirim email konfirmasi (kirim_konfirmasi, default true);
// "kirim_ulang_konfirmasi" mengirim ulang; "konfirmasi_manual" menandai terkonfirmasi tanpa email; "status_konfirmasi" daftar id yang belum konfirmasi.
// Secret opsional APP_URL = alamat aplikasi tujuan setelah tautan konfirmasi diklik.
// Hanya boleh dipanggil oleh user dengan role 'admin' di public.users (pengecualian: pembimbing boleh "cek_kuota").
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const ROLES = ["peserta", "pembimbing", "admin"];
const BAN_LAMA = "876000h"; // ~100 tahun: tidak bisa login
const TGL = /^\d{4}-\d{2}-\d{2}$/;
const hariIni = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // WIB
// Kembalikan pesan error bila periode tidak valid, atau null bila valid
const cekPeriode = (mulai: string | null, selesai: string | null) => {
  if (!mulai || !TGL.test(mulai)) return "Tanggal mulai PKL wajib diisi";
  if (!selesai || !TGL.test(selesai)) return "Tanggal selesai PKL wajib diisi";
  if (selesai < mulai) return "Tanggal selesai tidak boleh sebelum tanggal mulai";
  return null;
};

// Nomor induk peserta (NIS/NIM/NPM)
const POLA_NOMOR_INDUK = /^[0-9A-Za-z./-]{3,30}$/;
const FORMAT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Escape karakter khusus LIKE agar pencarian email memakai pencocokan persis (tanpa beda huruf)
const polaEmail = (e: string) => e.replace(/[\\%_]/g, (c) => "\\" + c);

// ---------- KUOTA PESERTA PKL ----------
// Pada setiap hari, jumlah peserta yang periodenya mencakup hari itu tidak boleh melebihi KUOTA_PESERTA.
const KUOTA_PESERTA = 25;
const HARI_MS = 86400_000;
const keHari = (t: string) => Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10)) / HARI_MS;
const dariHari = (n: number) => new Date(n * HARI_MS).toISOString().slice(0, 10);
const NAMA_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const teksTgl = (t: string) => `${+t.slice(8, 10)} ${NAMA_BULAN[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}`;

// periode: peserta lain yang periodenya beririsan dengan [mulai, selesai].
// Hasil: puncak = jumlah peserta tertinggi pada satu hari; penuh = rentang hari yang sudah mencapai kuota.
const hitungKuota = (periode: { mulai: string; selesai: string }[], mulai: string, selesai: string, maks: number) => {
  const a = keHari(mulai);
  const b = keHari(selesai);
  const n = b - a + 1;
  const selisih = new Array(n + 1).fill(0);
  for (const p of periode) {
    const s = Math.max(keHari(p.mulai), a);
    const e = Math.min(keHari(p.selesai), b);
    if (s <= e) { selisih[s - a] += 1; selisih[e - a + 1] -= 1; }
  }
  let berjalan = 0;
  let puncak = 0;
  const penuh: { dari: string; sampai: string }[] = [];
  for (let i = 0; i < n; i++) {
    berjalan += selisih[i];
    if (berjalan > puncak) puncak = berjalan;
    if (berjalan >= maks) {
      const hari = dariHari(a + i);
      const akhir = penuh[penuh.length - 1];
      if (akhir && keHari(akhir.sampai) === a + i - 1) akhir.sampai = hari;
      else penuh.push({ dari: hari, sampai: hari });
    }
  }
  return { maks, puncak, sisa: Math.max(0, maks - puncak), tersedia: puncak < maks, penuh };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method tidak diizinkan" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // 1) Siapa pemanggilnya?
  const caller = createClient(url, anon, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json({ error: "Belum login" }, 401);

  // 2) Wajib admin (dicek dengan service role, bukan dari metadata)
  const admin = createClient(url, service);
  // Klien tanpa sesi, khusus untuk mengirim email konfirmasi lewat SMTP proyek
  const publik = createClient(url, anon);
  const APP_URL = Deno.env.get("APP_URL") || undefined;
  // Kembalikan pesan galat, atau null bila email terkirim
  const kirimKonfirmasi = async (email: string): Promise<string | null> => {
    const { error } = await publik.auth.resend({
      type: "signup", email, options: APP_URL ? { emailRedirectTo: APP_URL } : undefined,
    });
    return error ? error.message : null;
  };
  const { data: me } = await admin
    .from("users").select("role").eq("id", user.id).single();
  let payload: any;
  try { payload = await req.json(); } catch { return json({ error: "Body tidak valid" }, 400); }
  // Admin boleh semua aksi. Pembimbing hanya boleh memeriksa kuota (hanya-baca, tidak mengubah data).
  const bolehPembimbing = me?.role === "pembimbing" && payload.action === "cek_kuota";
  if (me?.role !== "admin" && !bolehPembimbing) return json({ error: "Hanya admin yang diizinkan" }, 403);

  // Cari akun lain yang sudah memakai email ini (abaikan akun `kecualiId`)
  const emailDipakai = async (email: string, kecualiId: string | null) => {
    let q = admin.from("users").select("id", { head: true, count: "exact" })
      .ilike("email", polaEmail(email));
    if (kecualiId) q = q.neq("id", kecualiId);
    const { count, error } = await q;
    if (error) throw new Error(error.message);
    if ((count ?? 0) > 0) return true;
    // Cek juga sistem login (Auth): akun yang barisnya sudah dihapus dari tabel users
    // tetap memblokir email yang sama di Auth.
    const kecil = email.trim().toLowerCase();
    for (let hal = 1; hal <= 10; hal++) {
      const { data, error: e2 } = await admin.auth.admin.listUsers({ page: hal, perPage: 1000 });
      if (e2) throw new Error(e2.message);
      if (data.users.some((u) => String(u.email ?? "").toLowerCase() === kecil && u.id !== kecualiId)) return true;
      if (data.users.length < 1000) break;
    }
    return false;
  };

  // Hitung kuota peserta untuk periode tertentu (abaikan akun `kecualiId`, mis. yang sedang diedit)
  const kuotaPeriode = async (mulai: string, selesai: string, kecualiId: string | null) => {
    if (keHari(selesai) - keHari(mulai) > 800) throw new Error("Rentang periode terlalu panjang");
    let q = admin.from("users").select("periode_mulai, periode_selesai")
      .eq("role", "peserta")
      .lte("periode_mulai", selesai)
      .gte("periode_selesai", mulai)
      .limit(5000);
    if (kecualiId) q = q.neq("id", kecualiId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const periode = (data ?? [])
      .filter((r) => r.periode_mulai && r.periode_selesai)
      .map((r) => ({ mulai: String(r.periode_mulai), selesai: String(r.periode_selesai) }));
    return hitungKuota(periode, mulai, selesai, KUOTA_PESERTA);
  };
  const pesanKuotaPenuh = (k: { maks: number; penuh: { dari: string; sampai: string }[] }) => {
    const rentang = k.penuh.slice(0, 3)
      .map((r) => (r.dari === r.sampai ? teksTgl(r.dari) : `${teksTgl(r.dari)} - ${teksTgl(r.sampai)}`))
      .join(", ");
    return `Kuota PKL penuh (${k.maks} peserta) pada ${rentang}${k.penuh.length > 3 ? ", dan lainnya" : ""}. Pilih tanggal lain.`;
  };

  // ---------- CEK KUOTA ----------
  if (payload.action === "cek_kuota") {
    const mulai = payload.periode_mulai ? String(payload.periode_mulai) : null;
    const selesai = payload.periode_selesai ? String(payload.periode_selesai) : null;
    const e = cekPeriode(mulai, selesai);
    if (e) return json({ error: e }, 400);
    const kecuali = payload.exclude_id ? String(payload.exclude_id) : null;
    try {
      return json(await kuotaPeriode(mulai!, selesai!, kecuali));
    } catch (err) {
      return json({ error: "Gagal memeriksa kuota: " + (err as Error).message }, 500);
    }
  }

  // ---------- CEK EMAIL ----------
  if (payload.action === "cek_email") {
    const email = String(payload.email ?? "").trim().toLowerCase();
    if (!FORMAT_EMAIL.test(email)) return json({ error: "Email tidak valid" }, 400);
    const kecuali = payload.exclude_id ? String(payload.exclude_id) : null;
    try {
      return json({ tersedia: !(await emailDipakai(email, kecuali)) });
    } catch (e) {
      return json({ error: "Gagal memeriksa email: " + (e as Error).message }, 500);
    }
  }

  // ---------- CREATE ----------
  if (payload.action === "create") {
    const email = String(payload.email ?? "").trim().toLowerCase();
    const password = String(payload.password ?? "");
    const nama = String(payload.nama_lengkap ?? "").trim();
    const role = String(payload.role ?? "peserta");
    const jenis = payload.jenis_peserta ?? null;
    const instansi = payload.asal_instansi ?? null;
    const nomor = String(payload.nomor_induk ?? "").trim();
    const kirim = payload.kirim_konfirmasi !== false; // default: wajib konfirmasi email
    const mulai = payload.periode_mulai ? String(payload.periode_mulai) : null;
    const selesai = payload.periode_selesai ? String(payload.periode_selesai) : null;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Email tidak valid" }, 400);
    if (password.length < 6) return json({ error: "Password minimal 6 karakter" }, 400);
    if (!nama) return json({ error: "Nama wajib diisi" }, 400);
    if (!ROLES.includes(role)) return json({ error: "Role tidak valid" }, 400);
    if (role === "peserta") {
      const e = cekPeriode(mulai, selesai);
      if (e) return json({ error: e }, 400);
      if (!POLA_NOMOR_INDUK.test(nomor)) {
        return json({ error: `${jenis === "Siswa" ? "NIS" : "NIM/NPM"} wajib diisi (3-30 karakter: huruf, angka, titik, garis miring, atau strip)` }, 400);
      }
    }

    try {
      if (await emailDipakai(email, null)) return json({ error: "Email sudah dipakai akun lain." }, 400);
    } catch (e) {
      return json({ error: "Gagal memeriksa email: " + (e as Error).message }, 500);
    }

    if (role === "peserta") {
      try {
        const k = await kuotaPeriode(mulai!, selesai!, null);
        if (!k.tersedia) return json({ error: pesanKuotaPenuh(k) }, 400);
      } catch (e) {
        return json({ error: "Gagal memeriksa kuota: " + (e as Error).message }, 500);
      }
    }

    const { data, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: !kirim,
      user_metadata: { nama_lengkap: nama, jenis_peserta: jenis },
    });
    if (error || !data.user) {
      const msg = error?.message ?? "Gagal membuat akun";
      return json({ error: /already been registered/i.test(msg)
        ? "Email sudah terdaftar di sistem login. Jika akun lamanya sudah tidak dipakai, hapus dulu di Supabase (Authentication > Users)."
        : msg }, 400);
    }

    // Trigger signup membuat baris 'peserta'; service role boleh menetapkan role sebenarnya.
    const { error: dbErr } = await admin.from("users").upsert({
      id: data.user.id, email, nama_lengkap: nama,
      jenis_peserta: role === "peserta" ? jenis : null,
      asal_instansi: role === "peserta" ? instansi : null,
      nomor_induk: role === "peserta" ? nomor : null,
      periode_mulai: role === "peserta" ? mulai : null,
      periode_selesai: role === "peserta" ? selesai : null,
      status_akun: "aktif",
      role,
    });
    if (dbErr) {
      await admin.auth.admin.deleteUser(data.user.id); // batalkan agar tidak setengah jadi
      return json({ error: "Gagal menyimpan profil: " + dbErr.message }, 400);
    }
    if (!kirim) return json({ ok: true, id: data.user.id, email_terkirim: null });
    // Akun tetap dibuat walau email gagal terkirim; admin bisa memakai "Kirim ulang".
    const gagal = await kirimKonfirmasi(email);
    return json({ ok: true, id: data.user.id, email_terkirim: !gagal, pesan_email: gagal });
  }

  // ---------- KIRIM ULANG KONFIRMASI ----------
  if (payload.action === "kirim_ulang_konfirmasi") {
    const id = String(payload.id ?? "");
    if (!id) return json({ error: "id wajib" }, 400);
    const { data: au, error: auErr } = await admin.auth.admin.getUserById(id);
    if (auErr || !au?.user) return json({ error: "User tidak ditemukan" }, 404);
    if (au.user.email_confirmed_at) return json({ error: "Email sudah dikonfirmasi." }, 400);
    const gagal = await kirimKonfirmasi(String(au.user.email));
    if (gagal) return json({ error: "Email gagal dikirim: " + gagal }, 400);
    return json({ ok: true });
  }

  // ---------- KONFIRMASI MANUAL ----------
  // Untuk akun yang emailnya tidak sampai: admin menandai email sebagai terkonfirmasi.
  if (payload.action === "konfirmasi_manual") {
    const id = String(payload.id ?? "");
    if (!id) return json({ error: "id wajib" }, 400);
    const { data: au, error: auErr } = await admin.auth.admin.getUserById(id);
    if (auErr || !au?.user) return json({ error: "User tidak ditemukan" }, 404);
    if (au.user.email_confirmed_at) return json({ error: "Email sudah dikonfirmasi." }, 400);
    const { error: upErr } = await admin.auth.admin.updateUserById(id, { email_confirm: true });
    if (upErr) return json({ error: "Gagal mengonfirmasi: " + upErr.message }, 400);
    return json({ ok: true });
  }

  // ---------- STATUS KONFIRMASI ----------
  if (payload.action === "status_konfirmasi") {
    const belum: string[] = [];
    try {
      for (let hal = 1; hal <= 10; hal++) {
        const { data, error } = await admin.auth.admin.listUsers({ page: hal, perPage: 1000 });
        if (error) throw error;
        for (const u of data.users) if (!u.email_confirmed_at) belum.push(u.id);
        if (data.users.length < 1000) break;
      }
    } catch (e) {
      return json({ error: "Gagal membaca status konfirmasi: " + (e as Error).message }, 500);
    }
    return json({ belum });
  }

  // ---------- DEACTIVATE ----------
  // Akun diblokir login dan ditandai 'selesai'. Email, role, dan semua data TIDAK diubah,
  // jadi peserta tetap tampil di arsip dan bisa diaktifkan kembali.
  if (payload.action === "deactivate") {
    const id = String(payload.id ?? "");
    if (!id) return json({ error: "id wajib" }, 400);
    if (id === user.id) return json({ error: "Tidak bisa menonaktifkan akun sendiri" }, 400);

    const { data: target } = await admin
      .from("users").select("role, status_akun, periode_selesai").eq("id", id).single();
    if (!target || target.role === "deleted") return json({ error: "User tidak ditemukan" }, 404);

    // Penonaktifan manual lebih awal: tanggal selesai dirapikan menjadi hari ini
    const perubahan: Record<string, unknown> = { status_akun: "selesai" };
    if (target.role === "peserta" && (!target.periode_selesai || target.periode_selesai > hariIni())) {
      perubahan.periode_selesai = hariIni();
    }
    const { error: dbErr } = await admin.from("users").update(perubahan).eq("id", id);
    if (dbErr) return json({ error: "Gagal memperbarui profil: " + dbErr.message }, 400);

    const { error: banErr } = await admin.auth.admin.updateUserById(id, { ban_duration: BAN_LAMA });
    if (banErr) {
      await admin.from("users").update({
        status_akun: target.status_akun, periode_selesai: target.periode_selesai,
      }).eq("id", id);
      return json({ error: "Gagal memblokir akun: " + banErr.message }, 400);
    }
    return json({ ok: true });
  }

  // ---------- REACTIVATE ----------
  // Peserta yang tanggal selesainya sudah lewat wajib diberi tanggal selesai baru,
  // kalau tidak penonaktifan otomatis akan menguncinya lagi besok.
  if (payload.action === "reactivate") {
    const id = String(payload.id ?? "");
    if (!id) return json({ error: "id wajib" }, 400);

    const { data: target } = await admin
      .from("users").select("role, status_akun, periode_mulai, periode_selesai").eq("id", id).single();
    if (!target || target.role === "deleted") return json({ error: "User tidak ditemukan" }, 404);

    const perubahan: Record<string, unknown> = { status_akun: "aktif" };
    if (target.role === "peserta") {
      const selesaiBaru = payload.periode_selesai ? String(payload.periode_selesai) : target.periode_selesai;
      if (!selesaiBaru || !TGL.test(String(selesaiBaru)) || String(selesaiBaru) < hariIni()) {
        return json({ error: "Isi tanggal selesai PKL yang baru (hari ini atau setelahnya)" }, 400);
      }
      if (target.periode_mulai && String(selesaiBaru) < target.periode_mulai) {
        return json({ error: "Tanggal selesai tidak boleh sebelum tanggal mulai" }, 400);
      }
      perubahan.periode_selesai = String(selesaiBaru);
      // Peserta aktif kembali mulai hari ini: kuota dihitung dari hari ini sampai tanggal selesai baru
      try {
        const k = await kuotaPeriode(hariIni(), String(selesaiBaru), id);
        if (!k.tersedia) return json({ error: pesanKuotaPenuh(k) }, 400);
      } catch (e) {
        return json({ error: "Gagal memeriksa kuota: " + (e as Error).message }, 500);
      }
    }

    const { error: banErr } = await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
    if (banErr) return json({ error: "Gagal membuka blokir akun: " + banErr.message }, 400);
    const { error: dbErr } = await admin.from("users").update(perubahan).eq("id", id);
    if (dbErr) {
      await admin.auth.admin.updateUserById(id, { ban_duration: BAN_LAMA }); // kembalikan agar konsisten
      return json({ error: "Gagal memperbarui profil: " + dbErr.message }, 400);
    }
    return json({ ok: true });
  }

  // ---------- UPDATE PERIODE ----------
  if (payload.action === "update_periode") {
    const id = String(payload.id ?? "");
    if (!id) return json({ error: "id wajib" }, 400);
    const mulai = payload.periode_mulai ? String(payload.periode_mulai) : null;
    const selesai = payload.periode_selesai ? String(payload.periode_selesai) : null;
    const e = cekPeriode(mulai, selesai);
    if (e) return json({ error: e }, 400);

    const { data: target } = await admin
      .from("users").select("role, status_akun").eq("id", id).single();
    if (!target || target.role !== "peserta") return json({ error: "Peserta tidak ditemukan" }, 404);
    // Peserta aktif tidak boleh diberi tanggal selesai yang sudah lewat (akan langsung terkunci)
    if (target.status_akun === "aktif" && selesai! < hariIni()) {
      return json({ error: "Tanggal selesai sudah lewat. Nonaktifkan peserta bila PKL-nya memang sudah selesai." }, 400);
    }
    try {
      const k = await kuotaPeriode(mulai!, selesai!, id);
      if (!k.tersedia) return json({ error: pesanKuotaPenuh(k) }, 400);
    } catch (e) {
      return json({ error: "Gagal memeriksa kuota: " + (e as Error).message }, 500);
    }
    const { error: dbErr } = await admin.from("users")
      .update({ periode_mulai: mulai, periode_selesai: selesai }).eq("id", id);
    if (dbErr) return json({ error: "Gagal menyimpan periode: " + dbErr.message }, 400);
    return json({ ok: true });
  }

  // ---------- UPDATE PROFIL ----------
  // Admin memperbaiki data yang salah input. Email diubah di Auth dan di tabel users;
  // id akun tetap sama sehingga presensi dan kegiatan tidak terpengaruh.
  if (payload.action === "update_profil") {
    const id = String(payload.id ?? "");
    const email = String(payload.email ?? "").trim().toLowerCase();
    const nama = String(payload.nama_lengkap ?? "").trim();
    if (!id) return json({ error: "id wajib" }, 400);
    if (!FORMAT_EMAIL.test(email)) return json({ error: "Email tidak valid" }, 400);
    if (!nama) return json({ error: "Nama wajib diisi" }, 400);

    const { data: target } = await admin
      .from("users").select("role, email, nama_lengkap, jenis_peserta, asal_instansi").eq("id", id).single();
    if (!target || target.role === "deleted") return json({ error: "User tidak ditemukan" }, 404);

    const emailBerubah = email !== String(target.email ?? "").toLowerCase();
    // Akun yang belum konfirmasi tetap belum konfirmasi bila emailnya diganti
    const { data: au } = await admin.auth.admin.getUserById(id);
    const belumKonfirmasi = !!au?.user && !au.user.email_confirmed_at;
    if (emailBerubah) {
      try {
        if (await emailDipakai(email, id)) return json({ error: "Email sudah dipakai akun lain." }, 400);
      } catch (e) {
        return json({ error: "Gagal memeriksa email: " + (e as Error).message }, 500);
      }
    }

    const perubahan: Record<string, unknown> = { email, nama_lengkap: nama };
    if (target.role === "peserta") {
      const instansi = String(payload.asal_instansi ?? "").trim();
      const jenis = String(payload.jenis_peserta ?? "");
      if (!instansi) return json({ error: "Instansi wajib diisi" }, 400);
      if (!["Mahasiswa", "Siswa"].includes(jenis)) return json({ error: "Jenis peserta tidak valid" }, 400);
      const nomor = String(payload.nomor_induk ?? "").trim();
      if (nomor && !POLA_NOMOR_INDUK.test(nomor)) {
        return json({ error: "Nomor induk tidak valid (3-30 karakter: huruf, angka, titik, garis miring, atau strip)" }, 400);
      }
      perubahan.asal_instansi = instansi;
      perubahan.jenis_peserta = jenis;
      perubahan.nomor_induk = nomor || null;
    }

    // 1) Ubah email di Auth lebih dulu (email_confirm: tidak perlu verifikasi ulang)
    if (emailBerubah) {
      const { error: authErr } = await admin.auth.admin.updateUserById(id, { email, email_confirm: !belumKonfirmasi });
      if (authErr) return json({ error: "Gagal mengubah email: " + authErr.message }, 400);
    }
    // 2) Simpan di tabel users; bila gagal, kembalikan email di Auth agar konsisten
    const { error: dbErr } = await admin.from("users").update(perubahan).eq("id", id);
    if (dbErr) {
      if (emailBerubah) {
        await admin.auth.admin.updateUserById(id, { email: String(target.email), email_confirm: !belumKonfirmasi });
      }
      return json({ error: "Gagal menyimpan data akun: " + dbErr.message }, 400);
    }
    if (emailBerubah && belumKonfirmasi) {
      const gagal = await kirimKonfirmasi(email);
      return json({ ok: true, email_terkirim: !gagal, pesan_email: gagal });
    }
    return json({ ok: true });
  }

  // ---------- RESET PASSWORD ----------
  if (payload.action === "reset_password") {
    const id = String(payload.id ?? "");
    const password = String(payload.password ?? "");
    if (!id) return json({ error: "id wajib" }, 400);
    if (password.length < 6) return json({ error: "Password minimal 6 karakter" }, 400);

    const { data: target } = await admin
      .from("users").select("role").eq("id", id).single();
    if (!target || target.role === "deleted") {
      return json({ error: "User tidak ditemukan atau sudah dinonaktifkan" }, 404);
    }

    const { error } = await admin.auth.admin.updateUserById(id, { password });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  return json({ error: "action tidak dikenal" }, 400);
});
