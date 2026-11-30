/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect } from "react";
import {
  Megaphone, Plus, X, Send, Save, Trash2, Pencil, ChevronDown, CalendarDays, FileText, TriangleAlert, Users,
} from "lucide-react";
import { format, formatDistanceToNowStrict, differenceInCalendarDays } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { formatDate } from "../utils/dateUtils";
import toast from "react-hot-toast";
import DashboardLayout from "../components/DashboardLayout";
import { FONT, TINTA, WARNA, LATAR_KONTUR, INPUT_CLS, SOFT, PITA_LOGO } from "../utils/tema";

// RLS yang menolak perintah TIDAK menghasilkan error, hanya 0 baris terpengaruh.
// Karena itu hasilnya wajib dicek lewat .select() agar tidak menampilkan "berhasil" palsu.
const pastikanBerubah = (data, pesan) => {
  if (!data || data.length === 0) throw new Error(pesan);
};

// ─── Komponen kecil ────────────────────────────────────────────────────────────

// Jenis pengumuman ditebak dari kata kunci judul/isi supaya tiap kartu punya ikon dan warna
// yang membantu dipindai sekilas. Tidak perlu kolom baru di database.
const JENIS = [
  { cocok: /(penting|wajib|segera|darurat|peringatan|perhatian)/i, ikon: TriangleAlert, warna: "merah", label: "Penting" },
  { cocok: /(libur|cuti|hari raya|natal|tahun baru|idul|nyepi|kemerdekaan)/i, ikon: CalendarDays, warna: "kuning", label: "Libur" },
  { cocok: /(laporan|tugas|kumpul|deadline|batas|logbook|kegiatan)/i, ikon: FileText, warna: "biru", label: "Tugas" },
  { cocok: /(rapat|jadwal|acara|pertemuan|kunjungan|apel)/i, ikon: Users, warna: "hijau", label: "Acara" },
];
const jenisDari = (item) =>
  JENIS.find((j) => j.cocok.test(item.judul || "")) ||
  JENIS.find((j) => j.cocok.test(item.isi || "")) ||
  { ikon: Megaphone, warna: "biru", label: "Info" };

const hariLalu = (tgl) => differenceInCalendarDays(new Date(), new Date(tgl));
const barukah = (tgl) => hariLalu(tgl) <= 7;
const waktuRelatif = (tgl) => {
  const d = hariLalu(tgl);
  if (d <= 0) return "Hari ini";
  if (d === 1) return "Kemarin";
  return `${formatDistanceToNowStrict(new Date(tgl), { locale: localeId, unit: d < 30 ? "day" : undefined })} lalu`;
};
const bulanTahun = (tgl) => format(new Date(tgl), "MMMM yyyy", { locale: localeId });
const panjang = (isi) => (isi || "").length > 140 || (isi || "").split("\n").length > 2;

function TombolKelola({ item, onEdit, onDelete, terang = false }) {
  const dasar = terang
    ? "text-white/80 hover:bg-white/15 hover:text-white"
    : "text-primary-600 hover:bg-primary-50";
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        onClick={() => onEdit(item)}
        className={`rounded-full p-2 transition-colors ${dasar}`}
        title="Edit pengumuman"
        aria-label="Edit pengumuman"
      >
        <Pencil className="h-4 w-4" />
      </button>
      <button
        onClick={() => onDelete(item)}
        className={`rounded-full p-2 transition-colors ${terang ? "text-white/80 hover:bg-white/15 hover:text-white" : "hover:bg-[#fee2e2]"}`}
        style={terang ? undefined : { color: WARNA.merah }}
        title="Hapus pengumuman"
        aria-label="Hapus pengumuman"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

// Pengumuman paling baru: kartu besar berlatar gradien biru
function PengumumanUtama({ item, canManage, onEdit, onDelete }) {
  const [buka, setBuka] = useState(false);
  const j = jenisDari(item);
  const Ikon = j.ikon;
  const bisaBuka = panjang(item.isi);
  return (
    <article className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-700 to-primary-900 p-5 text-white shadow-[0_16px_36px_-14px_rgba(3,105,161,0.7)] sm:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 right-16 h-40 w-40 rounded-full bg-[#facc15]/15" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-8 bottom-0 h-24 w-24 rounded-full bg-[#4caf50]/15" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ring-1 ring-white/25">
            Terbaru
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/90">
            <Ikon className="h-3.5 w-3.5" /> {j.label}
          </span>
        </div>
        {canManage && <TombolKelola item={item} onEdit={onEdit} onDelete={onDelete} terang />}
      </div>

      <h2 className="relative mt-4 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{item.judul}</h2>
      <p className="relative mt-1.5 font-mono text-xs text-white/75">
        {formatDate(item.created_at)} · {waktuRelatif(item.created_at)}
      </p>
      <p className={`relative mt-4 whitespace-pre-wrap text-[15px] leading-relaxed text-white/90 ${buka ? "" : "line-clamp-4"}`}>
        {item.isi}
      </p>
      {bisaBuka && (
        <button
          onClick={() => setBuka((v) => !v)}
          className="relative mt-3 inline-flex items-center gap-1 text-sm font-semibold text-white underline-offset-4 hover:underline"
        >
          {buka ? "Ringkas" : "Baca selengkapnya"}
          <ChevronDown className={`h-4 w-4 transition-transform ${buka ? "rotate-180" : ""}`} />
        </button>
      )}
    </article>
  );
}

function AnnouncementCard({ item, canManage, onEdit, onDelete }) {
  const [buka, setBuka] = useState(false);
  const j = jenisDari(item);
  const Ikon = j.ikon;
  const warna = SOFT[j.warna];
  const bisaBuka = panjang(item.isi);
  return (
    <li className="group relative flex gap-3.5 overflow-hidden rounded-2xl border border-primary-100 bg-white p-4 shadow-kartu transition duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-md sm:gap-4 sm:p-5">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: warna.fg }} />
      <span
        className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
        style={{ backgroundColor: warna.bg, color: warna.fg }}
      >
        <Ikon className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="text-[15px] font-semibold leading-snug">{item.judul}</h3>
              {barukah(item.created_at) && (
                <span className="rounded-full bg-primary-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  Baru
                </span>
              )}
            </div>
            <p className="mt-0.5 font-mono text-xs font-medium text-primary-700">
              {formatDate(item.created_at)}
              <span className="font-sans font-normal text-[#0c2d48]/50"> · {waktuRelatif(item.created_at)}</span>
            </p>
          </div>
          {canManage && <TombolKelola item={item} onEdit={onEdit} onDelete={onDelete} />}
        </div>
        <p className={`mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[#0c2d48]/85 ${buka ? "" : "line-clamp-3"}`}>
          {item.isi}
        </p>
        {bisaBuka && (
          <button
            onClick={() => setBuka((v) => !v)}
            className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-primary-700 hover:text-primary-800"
          >
            {buka ? "Ringkas" : "Selengkapnya"}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${buka ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
    </li>
  );
}

// Kerangka saat memuat (lebih nyaman dilihat daripada spinner)
function KerangkaMuat() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat pengumuman">
      <div className="h-48 animate-pulse rounded-3xl bg-primary-100/80" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-4 rounded-2xl border border-primary-100 bg-white p-5 shadow-kartu">
          <div className="h-11 w-11 animate-pulse rounded-2xl bg-primary-100" />
          <div className="flex-1 space-y-2.5">
            <div className="h-3.5 w-1/2 animate-pulse rounded bg-primary-100" />
            <div className="h-3 w-1/4 animate-pulse rounded bg-primary-50" />
            <div className="h-3 w-full animate-pulse rounded bg-primary-50" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Formulir untuk membuat (initial kosong) dan mengedit (initial = pengumuman yang dipilih)
function FormModal({ initial, onClose, onSaved }) {
  const { profile } = useAuth();
  const editing = Boolean(initial);
  const [form, setForm] = useState({
    judul: initial?.judul ?? "",
    isi: initial?.isi ?? "",
  });
  const [submitting, setSubmitting] = useState(false);

  // Tutup dengan tombol Esc
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const judul = form.judul.trim();
    const isi = form.isi.trim();
    if (!judul || !isi) {
      toast.error("Judul dan isi pengumuman wajib diisi");
      return;
    }
    if (editing && judul === initial.judul && isi === initial.isi) {
      toast("Tidak ada perubahan");
      onClose();
      return;
    }
    setSubmitting(true);
    try {
      if (editing) {
        const { data, error } = await supabase
          .from("pengumuman")
          .update({ judul, isi })
          .eq("id", initial.id)
          .select("id");
        if (error) throw error;
        pastikanBerubah(
          data,
          "Pengumuman tidak tersimpan. Database menolak perubahan (cek izin pembimbing).",
        );
        toast.success("Pengumuman berhasil diperbarui!");
      } else {
        const { error } = await supabase.from("pengumuman").insert([
          { judul, isi, dibuat_oleh: profile.id },
        ]);
        if (error) throw error;
        toast.success("Pengumuman berhasil dibuat!");
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message || (editing ? "Gagal menyimpan perubahan" : "Gagal membuat pengumuman"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0c2d48]/50 p-4 backdrop-blur-sm sm:items-center"
      style={{ ...FONT, color: TINTA }}
      role="dialog"
      aria-modal="true"
      aria-label={editing ? "Edit pengumuman" : "Buat pengumuman"}
    >
      <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-primary-50 hover:text-primary-700"
          aria-label="Tutup"
        >
          <X className="h-5 w-5" />
        </button>
        <h2 className="mb-5 text-lg font-bold tracking-tight">
          {editing ? "Edit pengumuman" : "Buat pengumuman"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="p-judul" className="mb-1.5 block text-sm font-semibold">
              Judul pengumuman
            </label>
            <input
              id="p-judul"
              required
              type="text"
              value={form.judul}
              onChange={(e) => setForm({ ...form, judul: e.target.value })}
              placeholder="Contoh: Libur Hari Raya 2026"
              className={`${INPUT_CLS} h-12`}
            />
          </div>
          <div>
            <label htmlFor="p-isi" className="mb-1.5 block text-sm font-semibold">
              Isi pengumuman
            </label>
            <textarea
              id="p-isi"
              required
              value={form.isi}
              onChange={(e) => setForm({ ...form, isi: e.target.value })}
              placeholder="Tulis isi pengumuman di sini..."
              className={`${INPUT_CLS} min-h-[130px] resize-none py-3`}
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-700 font-bold text-white shadow-[0_6px_16px_rgba(3,105,161,0.28)] transition hover:bg-primary-600 disabled:opacity-60 disabled:shadow-none"
          >
            {submitting ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : editing ? (
              <Save className="h-4 w-4" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {submitting ? "Menyimpan..." : editing ? "Simpan perubahan" : "Kirim pengumuman"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Komponen utama ────────────────────────────────────────────────────────────

/**
 * @param {boolean} readOnly  — jika true, tampilkan versi mini untuk embed di Dashboard
 */
export default function Pengumuman({ readOnly = false }) {
  const { profile } = useAuth();
  const [pengumuman, setPengumuman] = useState([]);
  const [loading, setLoading] = useState(true);
  // null = tertutup | { item: null } = buat baru | { item } = edit pengumuman itu
  const [formState, setFormState] = useState(null);

  const canManage = profile?.role === "pembimbing" || profile?.role === "admin";

  const fetchPengumuman = async () => {
    try {
      const { data, error } = await supabase
        .from("pengumuman")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(readOnly ? 3 : 50);

      if (error) throw error;
      setPengumuman(data || []);
    } catch (err) {
      console.error(err);
      if (!readOnly) toast.error("Gagal memuat pengumuman");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPengumuman();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus pengumuman "${item.judul}"?`)) return;
    try {
      const { data, error } = await supabase
        .from("pengumuman")
        .delete()
        .eq("id", item.id)
        .select("id");
      if (error) throw error;
      pastikanBerubah(
        data,
        "Pengumuman tidak terhapus. Database menolak penghapusan (cek izin pembimbing).",
      );
      toast.success("Pengumuman dihapus");
      setPengumuman((prev) => prev.filter((p) => p.id !== item.id));
    } catch (err) {
      toast.error(err.message || "Gagal menghapus");
    }
  };

  // ── MODE EMBED (di dalam Dashboard peserta) ────────────────────────────────
  if (readOnly) {
    return (
      <section className="flex flex-col rounded-2xl border border-primary-100 bg-white p-5 text-[#0c2d48] shadow-kartu sm:p-6">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold">Pengumuman terbaru</h2>
          <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: SOFT.kuning.bg, color: SOFT.kuning.fg }}><Megaphone className="h-4 w-4" /></span>
        </div>
        {loading ? (
          <div className="flex justify-center py-8">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#0369a1] border-t-transparent" />
          </div>
        ) : pengumuman.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#0c2d48]/50">Belum ada pengumuman</p>
        ) : (
          <ul className="mt-3 flex flex-1 flex-col divide-y divide-primary-100">
            {pengumuman.map((item) => {
              const j = jenisDari(item);
              const Ikon = j.ikon;
              return (
                <li key={item.id} className="flex flex-1 items-center gap-3 py-3 first:pt-1 last:pb-0">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: SOFT[j.warna].bg, color: SOFT[j.warna].fg }}
                  >
                    <Ikon className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="line-clamp-1 text-sm font-semibold">{item.judul}</p>
                      {barukah(item.created_at) && (
                        <span className="shrink-0 rounded-full bg-primary-700 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                          Baru
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-[#0c2d48]/70">{item.isi}</p>
                    <p className="mt-1.5 font-mono text-[11px] font-medium text-primary-700">{formatDate(item.created_at)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  // ── MODE FULL PAGE ─────────────────────────────────────────────────────────
  // Pengumuman terbaru tampil besar; sisanya dikelompokkan per bulan.
  const kelompok = [];
  pengumuman.slice(1).forEach((p) => {
    const bulan = bulanTahun(p.created_at);
    const grup = kelompok.find(([b]) => b === bulan);
    if (grup) grup[1].push(p);
    else kelompok.push([bulan, [p]]);
  });

  return (
    <DashboardLayout className="bg-[#f0f9ff]">
      <div style={{ ...FONT, color: TINTA }}>
        <header style={LATAR_KONTUR} className="relative pb-12 pt-10">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ backgroundImage: PITA_LOGO }} />
          <div className="mx-auto flex max-w-5xl items-end justify-between gap-4 px-5 sm:px-8">
            <div>
              <p className="inline-block rounded-full bg-white/80 px-3 py-1 font-mono text-xs font-medium tracking-wide text-primary-700 ring-1 ring-primary-100">Dinas Sosial Majalengka</p>
              <h1 className="mt-1.5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                Pengumuman
              </h1>
              <p className="mt-2 text-[15px] text-[#0c2d48]/70">Informasi terbaru dari pembimbing.</p>
            </div>
            {canManage && (
              <button
                onClick={() => setFormState({ item: null })}
                className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-primary-700 px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(3,105,161,0.28)] transition hover:bg-primary-600"
              >
                <Plus className="h-4 w-4" />
                Buat
              </button>
            )}
          </div>
        </header>

        <div className="mx-auto max-w-5xl px-5 pb-28 pt-6 sm:px-8">
          <div className="lg:max-w-3xl">
            {loading ? (
              <KerangkaMuat />
            ) : pengumuman.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-primary-200 bg-white/70 px-6 py-14 text-center">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-100 text-primary-700">
                  <Megaphone className="h-7 w-7" strokeWidth={1.8} />
                </span>
                <p className="mt-4 text-base font-semibold">Belum ada pengumuman</p>
                <p className="mt-1 text-sm text-[#0c2d48]/65">Informasi dari pembimbing akan muncul di sini.</p>
                {canManage && (
                  <button
                    onClick={() => setFormState({ item: null })}
                    className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-primary-700 px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(3,105,161,0.28)] hover:bg-primary-600"
                  >
                    <Plus className="h-4 w-4" />
                    Buat pengumuman pertama
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                <PengumumanUtama
                  item={pengumuman[0]}
                  canManage={canManage}
                  onEdit={(it) => setFormState({ item: it })}
                  onDelete={handleDelete}
                />
                {kelompok.map(([bulan, daftarBulan]) => (
                  <section key={bulan}>
                    <h2 className="mb-2.5 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-[#0c2d48]/60">
                      {bulan}
                      <span className="rounded-full bg-primary-100 px-2 py-0.5 font-mono text-[11px] text-primary-700">
                        {daftarBulan.length}
                      </span>
                      <span aria-hidden="true" className="h-px flex-1 bg-primary-100" />
                    </h2>
                    <ul className="space-y-2.5">
                      {daftarBulan.map((item) => (
                        <AnnouncementCard
                          key={item.id}
                          item={item}
                          canManage={canManage}
                          onEdit={(it) => setFormState({ item: it })}
                          onDelete={handleDelete}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {formState && (
        <FormModal
          key={formState.item?.id ?? "baru"}
          initial={formState.item}
          onClose={() => setFormState(null)}
          onSaved={fetchPengumuman}
        />
      )}
    </DashboardLayout>
  );
}
