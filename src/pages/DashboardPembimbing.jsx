/* eslint-disable react-hooks/set-state-in-effect */
import AvatarUser from "../components/AvatarUser";
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Megaphone, Paperclip, BarChart3, Archive, ChevronRight, ChevronLeft, Hourglass } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { getTodayString } from "../utils/dateUtils";
import toast from "react-hot-toast";
import { bukaBukti } from "../lib/buktiFile";
import DashboardLayout from "../components/DashboardLayout";
import { FONT, TINTA, WARNA, LATAR_KONTUR, PITA_LOGO, gayaChip } from "../utils/tema";

// Jumlah pengajuan per halaman pada daftar presensi manual
const PER_HALAMAN = 5;
// Hanya pengajuan manual (presensi manual dan izin/sakit)
const FILTER_MANUAL = "metode.eq.manual,kategori.in.(izin,sakit)";

export default function DashboardPembimbing() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    totalPeserta: 0,
    hadirHariIni: 0,
    totalPengumuman: 0,
  });
  const [recentActivities, setRecentActivities] = useState([]);
  // Daftar presensi manual: tab "menunggu" (antrean, terlama dulu) atau "diproses" (terbaru dulu)
  const [tab, setTab] = useState("menunggu");
  const [halaman, setHalaman] = useState(1);
  const [daftarPresensi, setDaftarPresensi] = useState([]);
  const [jumlahTab, setJumlahTab] = useState({ menunggu: 0, diproses: 0 });
  const [memuatDaftar, setMemuatDaftar] = useState(false);
  const [segeraSelesai, setSegeraSelesai] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboardData = useCallback(async () => {
    try {
      // 1. Total Peserta
      const { count: totalPeserta } = await supabase
        .from("users")
        .select("*", { count: "exact", head: true })
        .eq("role", "peserta")
        .neq("status_akun", "selesai");

      // 2. Presensi Hari Ini
      const today = getTodayString();
      const { count: hadirHariIni } = await supabase
        .from("presensi")
        .select("*", { count: "exact", head: true })
        .eq("tanggal", today)
        .eq("jenis", "masuk")
        .in("status", ["hadir", "terlambat"]);

      // 2b. Jumlah pengajuan manual: menunggu dan sudah diproses
      const [{ count: nMenunggu }, { count: nDiproses }] = await Promise.all([
        supabase
          .from("presensi")
          .select("*", { count: "exact", head: true })
          .or(FILTER_MANUAL)
          .eq("status", "menunggu"),
        supabase
          .from("presensi")
          .select("*", { count: "exact", head: true })
          .or(FILTER_MANUAL)
          .neq("status", "menunggu"),
      ]);

      // 3b. Peserta yang masa PKL-nya berakhir dalam 7 hari ke depan
      const hariIni = getTodayString();
      const batas = new Date(`${hariIni}T00:00:00`);
      batas.setDate(batas.getDate() + 7);
      const batasStr = `${batas.getFullYear()}-${String(batas.getMonth() + 1).padStart(2, "0")}-${String(batas.getDate()).padStart(2, "0")}`;
      const { data: akanSelesai } = await supabase
        .from("users")
        .select("id, nama_lengkap, asal_instansi, periode_selesai")
        .eq("role", "peserta")
        .neq("status_akun", "selesai")
        .gte("periode_selesai", hariIni)
        .lte("periode_selesai", batasStr)
        .order("periode_selesai");

      // 4. Total Pengumuman
      const { count: totalPengumuman } = await supabase
        .from("pengumuman")
        .select("*", { count: "exact", head: true });

      // 5. Kegiatan Terbaru (Monitoring)
      // Draft peserta bersifat privat, jadi tidak ditampilkan ke reviewer.
      // Nama diambil lewat query terpisah agar tidak bergantung pada relasi FK.
      const { data: actRows, error: actError } = await supabase
        .from("kegiatan")
        .select("*")
        .neq("status", "draft")
        .order("created_at", { ascending: false })
        .limit(5);
      if (actError) {
        console.error(actError);
        toast.error("Gagal memuat daftar kegiatan: " + actError.message);
      }
      let activities = actRows || [];
      const ids = [...new Set(activities.map((a) => a.user_id))];
      if (ids.length > 0) {
        const { data: namaRows } = await supabase
          .from("users")
          .select("id, nama_lengkap, foto_profil")
          .in("id", ids);
        const byId = Object.fromEntries((namaRows || []).map((u) => [u.id, u]));
        activities = activities.map((a) => ({ ...a, users: byId[a.user_id] || null }));
      }

      setStats({
        totalPeserta: totalPeserta || 0,
        hadirHariIni: hadirHariIni || 0,
        totalPengumuman: totalPengumuman || 0,
      });
      setRecentActivities(activities || []);
      setSegeraSelesai(akanSelesai || []);
      setJumlahTab({ menunggu: nMenunggu || 0, diproses: nDiproses || 0 });
    } catch (err) {
      console.error(err);
      toast.error("Gagal memuat data dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  // Memuat satu halaman daftar presensi manual sesuai tab
  const muatDaftar = useCallback(async () => {
    setMemuatDaftar(true);
    try {
      let q = supabase
        .from("presensi")
        .select("*", { count: "exact" })
        .or(FILTER_MANUAL);
      q =
        tab === "menunggu"
          ? q
              .eq("status", "menunggu")
              .order("tanggal", { ascending: true }) // antrean: terlama dulu
              .order("jenis", { ascending: true })
          : q
              .neq("status", "menunggu")
              .order("tanggal", { ascending: false }) // sudah diproses: terbaru dulu
              .order("jenis", { ascending: false });
      const dari = (halaman - 1) * PER_HALAMAN;
      const { data, count, error } = await q.range(dari, dari + PER_HALAMAN - 1);
      if (error) {
        console.error(error);
        toast.error("Gagal memuat presensi manual: " + error.message);
        return;
      }
      // Halaman terakhir mendadak kosong (mis. semua sudah diproses): mundur satu halaman
      if ((data || []).length === 0 && halaman > 1) {
        setHalaman(halaman - 1);
        return;
      }
      let rows = data || [];
      const ids = [...new Set(rows.map((r) => r.user_id))];
      if (ids.length > 0) {
        const { data: nama } = await supabase
          .from("users")
          .select("id, nama_lengkap, foto_profil")
          .in("id", ids);
        const byId = Object.fromEntries((nama || []).map((u) => [u.id, u]));
        rows = rows.map((r) => ({ ...r, users: byId[r.user_id] || null }));
      }
      setDaftarPresensi(rows);
      setJumlahTab((j) => ({ ...j, [tab]: count ?? j[tab] }));
    } finally {
      setMemuatDaftar(false);
    }
  }, [tab, halaman]);

  useEffect(() => {
    if (!profile) return;
    loadDashboardData();
  }, [profile, loadDashboardData]);

  useEffect(() => {
    if (!profile) return;
    muatDaftar();
  }, [profile, muatDaftar]);

  const gantiTab = (t) => {
    if (t === tab) return;
    setTab(t);
    setHalaman(1);
  };

  const handleReviewPresensi = async (id, isApproved, kategori) => {
    try {
      // Pengajuan izin/sakit disetujui menjadi izin/sakit, bukan hadir
      const disetujui = kategori === "izin" || kategori === "sakit" ? kategori : "hadir";
      const target = isApproved ? disetujui : "ditolak";
      const { data, error } = await supabase
        .from("presensi")
        .update({ status: target })
        .eq("id", id)
        .select("id, status");
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error(
          "Status tidak berubah. Database menolak update (cek izin pembimbing).",
        );
      }
      toast.success(
        isApproved ? "Presensi disetujui!" : "Presensi ditolak!",
      );
    } catch (err) {
      toast.error(err.message || "Gagal memperbarui presensi");
    } finally {
      loadDashboardData();
      muatDaftar();
    }
  };

  if (loading)
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-[#f0f9ff]"
        style={{ ...FONT, color: TINTA }}
      >
        <div className="text-center">
          <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-[#0369a1] border-t-transparent" />
          <p className="text-sm text-[#0c2d48]/65">Memuat dashboard...</p>
        </div>
      </div>
    );

  const namaDepan = profile?.nama_lengkap?.split(" ")[0] || "Pembimbing";
  const peran = profile?.role === "admin" ? "Admin" : "Pembimbing";
  const tanggal = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  // Daftar presensi menunggu dibatasi 20 baris
  const jumlahPresensi = jumlahTab.menunggu;
  const totalHalaman = Math.max(1, Math.ceil(jumlahTab[tab] / PER_HALAMAN));

  const ringkasan = [
    ["Peserta", stats.totalPeserta],
    ["Hadir hari ini", stats.hadirHariIni],
    ["Pengumuman", stats.totalPengumuman],
  ];

  return (
    <DashboardLayout className="bg-[#f0f9ff]">
      <div style={{ ...FONT, color: TINTA }}>
        <header style={LATAR_KONTUR} className="relative pb-16 pt-6">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ backgroundImage: PITA_LOGO }} />
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img src="/logo-dinsos.png" alt="Logo Dinas Sosial" className="h-9 w-auto" />
                <div className="border-l border-[#0c2d48]/20 pl-3 text-xs leading-snug">
                  <p className="font-semibold">Dinas Sosial</p>
                  <p className="text-[#0c2d48]/65">Kabupaten Majalengka</p>
                </div>
              </div>
              <button
                onClick={() => navigate("/pengumuman")}
                className="flex h-10 items-center gap-2 rounded-lg bg-[#0369a1] px-4 text-sm font-semibold text-white transition hover:bg-[#075985]"
              >
                <Megaphone className="h-4 w-4" />
                <span className="hidden sm:inline">Buat pengumuman</span>
                <span className="sm:hidden">Pengumuman</span>
              </button>
            </div>

            <div className="mt-8">
              <p className="font-mono text-xs tracking-wide text-[#0369a1]">{tanggal}</p>
              <h1 className="mt-1.5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                Halo, {namaDepan}
              </h1>
              <p className="mt-1 text-[15px] text-[#0c2d48]/70">Dashboard {peran}</p>
            </div>
          </div>
        </header>

        <div className="relative mx-auto -mt-10 max-w-6xl space-y-8 px-5 pb-6 sm:px-8">
          {/* Ringkasan */}
          <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-primary-600 to-primary-800 p-5 text-white shadow-[0_12px_28px_-12px_rgba(3,105,161,0.65)] sm:p-6 lg:flex lg:items-end lg:justify-between lg:gap-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/60">
                Perlu ditinjau
              </p>
              <div className="mt-4 flex items-end gap-10">
                <div>
                  <p className="font-mono text-5xl font-semibold tabular-nums leading-none">
                    {jumlahPresensi}
                  </p>
                  <p className="mt-2 text-sm text-white/70">Presensi manual</p>
                </div>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 pt-5 lg:mt-0 lg:w-[22rem] lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              {ringkasan.map(([label, nilai], i) => (
                <div key={label} className={i === 0 ? "pr-3" : "px-3"}>
                  <dd className="font-mono text-2xl font-semibold tabular-nums leading-none">{nilai}</dd>
                  <dt className="mt-1.5 text-[11px] leading-tight text-white/65">{label}</dt>
                </div>
              ))}
            </dl>
          </section>

          {/* Menu cepat */}
          <section className="grid gap-3 sm:grid-cols-3">
            {[
              { ke: "/statistik-peserta", ikon: BarChart3, judul: "Statistik peserta", ket: "Kehadiran dan kegiatan tiap peserta", warna: "#0369a1", bg: "#e0f2fe" },
              { ke: "/arsip-peserta", ikon: Archive, judul: "Arsip peserta", ket: "Riwayat peserta PKL per tahun", warna: "#a16207", bg: "#fef3c7" },
              { ke: "/pengumuman", ikon: Megaphone, judul: "Pengumuman", ket: "Buat dan kelola pengumuman", warna: "#2e7d32", bg: "#dcfce7" },
            ].map(({ ke, ikon: Ikon, judul, ket, warna, bg }) => (
              <button
                key={ke}
                onClick={() => navigate(ke)}
                className="group flex items-center gap-3.5 rounded-2xl border border-primary-100 bg-white p-4 text-left shadow-kartu transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-md"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: bg, color: warna }}>
                  <Ikon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{judul}</span>
                  <span className="mt-0.5 block truncate text-xs text-[#0c2d48]/60">{ket}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#0c2d48]/30 transition group-hover:translate-x-0.5 group-hover:text-primary-700" />
              </button>
            ))}
          </section>

          {/* Masa PKL segera berakhir */}
          {segeraSelesai.length > 0 && (
            <section className="rounded-2xl border border-[#f5d58a] bg-[#fffbeb] p-4 sm:p-5">
              <h2 className="flex items-center gap-2.5 text-sm font-semibold text-[#a16207]">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#fef3c7]">
                  <Hourglass className="h-4 w-4" />
                </span>
                Masa PKL segera berakhir
                <span className="rounded-full bg-[#fef3c7] px-2 py-0.5 font-mono text-xs">{segeraSelesai.length}</span>
              </h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {segeraSelesai.map((p) => {
                  const sisa = Math.round((new Date(`${p.periode_selesai}T00:00:00`) - new Date(`${getTodayString()}T00:00:00`)) / 86400000);
                  return (
                    <li key={p.id}>
                      <button
                        onClick={() => navigate(`/arsip-peserta/${p.id}`)}
                        className="flex w-full items-center gap-3 rounded-xl bg-white px-3.5 py-2.5 text-left ring-1 ring-[#f5d58a]/60 transition hover:ring-[#e6b84d]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{p.nama_lengkap}</span>
                          <span className="block truncate text-xs text-[#0c2d48]/60">{p.asal_instansi || "-"}</span>
                        </span>
                        <span className="shrink-0 rounded-full bg-[#fef3c7] px-2.5 py-1 text-[11px] font-semibold text-[#a16207]">
                          {sisa === 0 ? "Hari ini" : `${sisa} hari lagi`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
            {/* Presensi manual: antrean menunggu + riwayat yang sudah diproses */}
            <section>
              <h2 className="mb-2.5 flex items-baseline gap-3 text-sm font-semibold">
                <span className="font-mono text-xs tabular-nums text-[#0369a1]">01</span>
                Presensi manual
              </h2>

              <div role="tablist" aria-label="Status presensi manual" className="mb-3 inline-flex rounded-xl bg-white p-1 shadow-kartu ring-1 ring-primary-100">
                {[
                  ["menunggu", "Menunggu"],
                  ["diproses", "Sudah diproses"],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => gantiTab(k)}
                    className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                      tab === k ? "bg-[#0369a1] text-white" : "text-[#0c2d48]/70 hover:bg-primary-50"
                    }`}
                  >
                    {label}
                    <span
                      className={`rounded-full px-1.5 font-mono text-xs ${
                        tab === k ? "bg-white/20 text-white" : "bg-[#e0f2fe] text-[#0369a1]"
                      }`}
                    >
                      {jumlahTab[k]}
                    </span>
                  </button>
                ))}
              </div>

              {tab === "menunggu" && jumlahTab.menunggu > 0 && (
                <p className="mb-2 text-xs text-[#0c2d48]/60">Diurutkan dari pengajuan terlama (antrean).</p>
              )}

              {daftarPresensi.length === 0 && !memuatDaftar ? (
                <Kosong
                  pesan={
                    tab === "menunggu"
                      ? "Tidak ada presensi manual yang menunggu."
                      : "Belum ada pengajuan yang diproses."
                  }
                />
              ) : (
                <ul className={`divide-y divide-[#0c2d48]/10 overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-kartu transition-opacity ${memuatDaftar ? "opacity-60" : ""}`}>
                  {daftarPresensi.map((item) => (
                    <li key={item.id} className="p-4 sm:p-5">
                      <div className="flex items-start gap-3">
                        <AvatarUser nama={item.users?.nama_lengkap} foto={item.users?.foto_profil} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">
                            {item.users?.nama_lengkap || "Peserta"}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-[#0369a1]">
                            {new Date(item.tanggal).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                            {" · "}
                            {item.kategori === "izin"
                              ? "Pengajuan izin"
                              : item.kategori === "sakit"
                                ? "Pengajuan sakit"
                                : `Presensi ${item.jenis}`}
                          </p>
                        </div>
                        <StatusBadge status={item.status === "menunggu" ? "menunggu" : item.status === "ditolak" ? "ditolak" : "disetujui"} />
                      </div>
                      {item.alasan && (
                        <p className="mt-2.5 text-sm leading-relaxed text-[#0c2d48]/85">{item.alasan}</p>
                      )}
                      {typeof item.bukti_file === "string" && item.bukti_file.startsWith("http") && (
                        <button
                          type="button"
                          onClick={() => bukaBukti("bukti-presensi", item.bukti_file).catch(() => toast.error("Gagal membuka bukti"))}
                          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369a1] hover:underline"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          Lihat bukti
                        </button>
                      )}
                      {item.status === "menunggu" && (
                        <TombolTinjau
                          onSetuju={() => handleReviewPresensi(item.id, true, item.kategori)}
                          onTolak={() => handleReviewPresensi(item.id, false, item.kategori)}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {totalHalaman > 1 && (
                <nav aria-label="Halaman presensi manual" className="mt-3 flex items-center justify-between gap-3">
                  <button
                    onClick={() => setHalaman((h) => Math.max(1, h - 1))}
                    disabled={halaman <= 1 || memuatDaftar}
                    className="flex h-9 items-center gap-1 rounded-lg border border-primary-100 bg-white px-3 text-sm font-semibold text-[#0369a1] transition hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Sebelumnya
                  </button>
                  <span className="font-mono text-xs tabular-nums text-[#0c2d48]/70">
                    {halaman} / {totalHalaman}
                  </span>
                  <button
                    onClick={() => setHalaman((h) => Math.min(totalHalaman, h + 1))}
                    disabled={halaman >= totalHalaman || memuatDaftar}
                    className="flex h-9 items-center gap-1 rounded-lg border border-primary-100 bg-white px-3 text-sm font-semibold text-[#0369a1] transition hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Berikutnya
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </nav>
              )}
            </section>

            {/* Monitoring kegiatan terbaru */}
            <section>
              <h2 className="mb-2.5 flex items-baseline gap-3 text-sm font-semibold">
                <span className="font-mono text-xs tabular-nums text-[#0369a1]">02</span>
                Kegiatan terbaru
              </h2>
              {recentActivities.length === 0 ? (
                <Kosong pesan="Belum ada kegiatan yang dilaporkan." />
              ) : (
                <ul className="divide-y divide-[#0c2d48]/10 overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-kartu">
                  {recentActivities.map((item) => (
                    <li key={item.id} className="p-4 sm:p-5">
                      <div className="flex items-start gap-3">
                        <AvatarUser nama={item.users?.nama_lengkap} foto={item.users?.foto_profil} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">
                            {item.users?.nama_lengkap || "Peserta"}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-[#0369a1]">
                            {new Date(item.tanggal || item.created_at).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                      </div>
                      {item.judul && <p className="mt-2 text-sm font-medium">{item.judul}</p>}
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#0c2d48]/85">
                        {item.uraian}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

// Komponen pendukung

function TombolTinjau({ onSetuju, onTolak }) {
  return (
    <div className="mt-3.5 flex gap-2">
      <button
        onClick={onSetuju}
        className="h-9 flex-1 rounded-lg text-sm font-semibold text-white transition hover:brightness-110"
        style={{ backgroundColor: WARNA.hijau }}
      >
        Setujui
      </button>
      <button
        onClick={onTolak}
        className="h-9 flex-1 rounded-lg border text-sm font-semibold transition hover:bg-[#d32f2f]/10"
        style={{ color: WARNA.merah, borderColor: `${WARNA.merah}59` }}
      >
        Tolak
      </button>
    </div>
  );
}

function StatusBadge({ status }) {
  const peta = {
    menunggu: { label: "Menunggu", warna: WARNA.biru },
    disetujui: { label: "Disetujui", warna: WARNA.hijau },
    ditolak: { label: "Ditolak", warna: WARNA.merah },
  };
  const st = peta[status] || { label: status, warna: WARNA.tinta };
  return (
    <span
      className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold"
      style={gayaChip(st.warna)}
    >
      {st.label}
    </span>
  );
}

function Kosong({ pesan }) {
  return (
    <div className="rounded-xl border border-dashed border-[#0c2d48]/25 bg-white/60 px-6 py-10 text-center text-sm text-[#0c2d48]/65">
      {pesan}
    </div>
  );
}