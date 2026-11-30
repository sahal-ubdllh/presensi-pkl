// Edge Function: admin-users
// Aksi: "create" (buat akun), "deactivate" (nonaktifkan akun, bisa diaktifkan lagi),
// "reactivate" (aktifkan kembali), "update_periode" (ubah periode PKL), "reset_password".
// Hanya boleh dipanggil oleh user dengan role 'admin' di public.users.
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
  const { data: me } = await admin
    .from("users").select("role").eq("id", user.id).single();
  if (me?.role !== "admin") return json({ error: "Hanya admin yang diizinkan" }, 403);

  let payload: any;
  try { payload = await req.json(); } catch { return json({ error: "Body tidak valid" }, 400); }

  // ---------- CREATE ----------
  if (payload.action === "create") {
    const email = String(payload.email ?? "").trim().toLowerCase();
    const password = String(payload.password ?? "");
    const nama = String(payload.nama_lengkap ?? "").trim();
    const role = String(payload.role ?? "peserta");
    const jenis = payload.jenis_peserta ?? null;
    const instansi = payload.asal_instansi ?? null;
    const mulai = payload.periode_mulai ? String(payload.periode_mulai) : null;
    const selesai = payload.periode_selesai ? String(payload.periode_selesai) : null;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Email tidak valid" }, 400);
    if (password.length < 6) return json({ error: "Password minimal 6 karakter" }, 400);
    if (!nama) return json({ error: "Nama wajib diisi" }, 400);
    if (!ROLES.includes(role)) return json({ error: "Role tidak valid" }, 400);
    if (role === "peserta") {
      const e = cekPeriode(mulai, selesai);
      if (e) return json({ error: e }, 400);
    }

    const { data, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { nama_lengkap: nama, jenis_peserta: jenis },
    });
    if (error || !data.user) return json({ error: error?.message ?? "Gagal membuat akun" }, 400);

    // Trigger signup membuat baris 'peserta'; service role boleh menetapkan role sebenarnya.
    const { error: dbErr } = await admin.from("users").upsert({
      id: data.user.id, email, nama_lengkap: nama,
      jenis_peserta: role === "peserta" ? jenis : null,
      asal_instansi: role === "peserta" ? instansi : null,
      periode_mulai: role === "peserta" ? mulai : null,
      periode_selesai: role === "peserta" ? selesai : null,
      status_akun: "aktif",
      role,
    });
    if (dbErr) {
      await admin.auth.admin.deleteUser(data.user.id); // batalkan agar tidak setengah jadi
      return json({ error: "Gagal menyimpan profil: " + dbErr.message }, 400);
    }
    return json({ ok: true, id: data.user.id });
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
    const { error: dbErr } = await admin.from("users")
      .update({ periode_mulai: mulai, periode_selesai: selesai }).eq("id", id);
    if (dbErr) return json({ error: "Gagal menyimpan periode: " + dbErr.message }, 400);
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
