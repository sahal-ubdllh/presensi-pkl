import { useEffect, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Download, RotateCcw, X } from "lucide-react";
import OpsiBuktiPdf, { teksUnduh } from "../components/OpsiBuktiPdf";
import toast from "react-hot-toast";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { callAdminUsers } from "../lib/adminUsers";
import PageShell, { RingkasanAngka } from "../components/PageShell";
import PemilihBulan from "../components/PemilihBulan";
import { LencanaStatus } from "./ArsipPeserta";
import { downloadPresensiPdf, downloadKegiatanPdf } from "../utils/pdfExport";
import { daftarBulan, bulanAwal, kunciBulan, labelBulan, kelompokMinggu } from "../utils/bulan";
import { teksPeriode, hariIniWIB } from "../utils/periode";
import { FONT, TINTA, INPUT_CLS } from "../utils/tema";

const jamWIB = (iso) =>
  iso ? new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) : "-";
const hariTeks = (t) =>
  new Date(`${String(t).slice(0, 10)}T00:00:00`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric" });

// Gabungkan baris masuk/pulang menjadi satu baris per hari
function rekapHarian(rows) {
  const peta = new Map();
  rows.forEach((r) => {
    if (!peta.has(r.tanggal)) peta.set(r.tanggal, { tanggal: r.tanggal, masuk: null, pulang: null });
    peta.get(r.tanggal)[r.jenis === "pulang" ? "pulang" : "masuk"] = r;
  });
  return [...peta.values()].sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
}
function statusHari(h) {
  const r = h.masuk || h.pulang;
  const kat = r.kategori === "izin" || r.kategori === "sakit" ? r.kategori : r.status === "izin" || r.status === "sakit" ? r.status : null;
  if (r.status === "menunggu") return { teks: "Menunggu", kelas: "bg-[#e0f2fe] text-[#0369a1]" };
  if (r.status === "ditolak") return { teks: "Ditolak", kelas: "bg-[#fee2e2] text-[#d32f2f]" };
  if (kat === "izin") return { teks: "Izin", kelas: "bg-[#fef3c7] text-[#a16207]" };
  if (kat === "sakit") return { teks: "Sakit", kelas: "bg-[#fee2e2] text-[#d32f2f]" };
  if (r.status === "terlambat") return { teks: "Terlambat", kelas: "bg-[#fef3c7] text-[#a16207]" };
  return { teks: "Hadir", kelas: "bg-[#dcfce7] text-[#2e7d32]" };
}

export default function DetailArsipPeserta() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const kembali = () => {
    location.key !== "default" ? navigate(-1) : navigate("/dashboard", { replace: true});
  }
  const { profile } = useAuth();
  const adaAdmin = profile?.role === "admin";
  const [peserta, setPeserta] = useState(null);
  const [presensi, setPresensi] = useState([]);
  const [kegiatan, setKegiatan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("presensi");
  const [bulan, setBulan] = useState(undefined);
  const [mengunduh, setMengunduh] = useState(false);
  const [sertakan, setSertakan] = useState(false);
  const [kemajuan, setKemajuan] = useState(null);
  const [aktifkan, setAktifkan] = useState(null); // { selesai: "yyyy-mm-dd" }
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [u, p, k] = await Promise.all([
          supabase.from("users").select("*").eq("id", id).single(),
          supabase.from("presensi").select("*").eq("user_id", id)
            .order("tanggal", { ascending: false }).order("jenis", { ascending: true }).limit(3000),
          supabase.from("kegiatan").select("*").eq("user_id", id).neq("status", "draft")
            .order("tanggal", { ascending: false }),
        ]);
        if (u.error) throw u.error;
        setPeserta(u.data);
        setPresensi(p.data || []);
        setKegiatan(k.data || []);
      } catch (err) {
        console.error(err);
        toast.error("Gagal memuat data peserta");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const sumber = tab === "presensi" ? presensi : kegiatan;
  const kunciAda = daftarBulan(sumber, (r) => r.tanggal);
  const bulanTerpilih = bulan === undefined ? bulanAwal(kunciAda) : bulan;
  const tampil = bulanTerpilih === null ? sumber : sumber.filter((r) => kunciBulan(r.tanggal) === bulanTerpilih);

  const hari = rekapHarian(tampil);
  const hitung = (fn) => hari.filter(fn).length;
  const ringkasan =
    tab === "presensi"
      ? [
          ["Hadir", hitung((h) => statusHari(h).teks === "Hadir")],
          ["Terlambat", hitung((h) => statusHari(h).teks === "Terlambat")],
          ["Izin", hitung((h) => statusHari(h).teks === "Izin")],
          ["Sakit", hitung((h) => statusHari(h).teks === "Sakit")],
        ]
      : [
          ["Kegiatan", tampil.length],
          ["Hari ada kegiatan", new Set(tampil.map((k) => String(k.tanggal).slice(0, 10))).size],
        ];

  const unduh = async () => {
    const opsiPdf = { bukti: sertakan, onProgress: (a, b) => setKemajuan([a, b]) };
    setMengunduh(true);
    try {
      if (sumber.length === 0) { toast.error("Belum ada data untuk diunduh"); return; }
      if (tab === "presensi") await downloadPresensiPdf(peserta, presensi, opsiPdf);
      else await downloadKegiatanPdf(peserta, kegiatan, opsiPdf);
      toast.success("PDF berhasil dibuat");
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Gagal membuat PDF");
    } finally {
      setMengunduh(false);
      setKemajuan(null);
    }
  };

  const bukaAktifkan = () => {
    const lama = peserta.periode_selesai;
    setAktifkan({ selesai: lama && lama >= hariIniWIB() ? lama : "" });
  };
  const simpanAktifkan = async (e) => {
    e.preventDefault();
    setMenyimpan(true);
    try {
      await callAdminUsers({ action: "reactivate", id, periode_selesai: aktifkan.selesai });
      setPeserta((p) => ({ ...p, status_akun: "aktif", periode_selesai: aktifkan.selesai }));
      setAktifkan(null);
      toast.success("Akun peserta diaktifkan kembali");
    } catch (err) {
      toast.error(err.message || "Gagal mengaktifkan akun");
    } finally {
      setMenyimpan(false);
    }
  };

  const tabCls = (a) =>
    `h-10 rounded-xl text-sm font-semibold transition ${
      a ? "bg-primary-700 text-white shadow-[0_4px_12px_rgba(3,105,161,0.3)]" : "text-primary-800 hover:bg-white"
    }`;

  return (
    <>
      <PageShell
        onBack={kembali}
        aksi={
          <div className="flex items-center gap-3">
          <OpsiBuktiPdf nilai={sertakan} onUbah={setSertakan} disabled={mengunduh} className="hidden sm:flex" />
          <button
            onClick={unduh}
            disabled={mengunduh || loading}
            className="flex items-center gap-1.5 rounded-full bg-primary-700 px-4 py-2 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(3,105,161,0.28)] transition hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {teksUnduh(mengunduh, kemajuan)}
          </button>
          </div>
        }
        judul={peserta?.nama_lengkap || "Peserta"}
        deskripsi={peserta ? [peserta.jenis_peserta, peserta.asal_instansi].filter(Boolean).join(" · ") : ""}
        samping={
          peserta && (
            <>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <LencanaStatus status={peserta.status_akun} />
                <span className="font-mono text-xs font-medium text-primary-700">
                  {teksPeriode(peserta.periode_mulai, peserta.periode_selesai)}
                </span>
              </div>
              {adaAdmin && peserta.status_akun === "selesai" && (
                <button
                  onClick={bukaAktifkan}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-4 py-2 text-sm font-semibold text-primary-700 ring-1 ring-primary-100 transition hover:bg-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  Aktifkan kembali
                </button>
              )}
              <PemilihBulan nilai={bulanTerpilih} onUbah={setBulan} awal={kunciAda[kunciAda.length - 1]} />
              <RingkasanAngka memuat={loading} data={ringkasan} diHp />
            </>
          )
        }
        lebar="lg:max-w-xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-primary-50 p-1 ring-1 ring-primary-100">
            <button className={tabCls(tab === "presensi")} onClick={() => { setTab("presensi"); setBulan(undefined); }}>
              Presensi
            </button>
            <button className={tabCls(tab === "kegiatan")} onClick={() => { setTab("kegiatan"); setBulan(undefined); }}>
              Kegiatan
            </button>
          </div>

          {loading ? (
            <div className="flex justify-center rounded-2xl border border-primary-100 bg-white py-14 shadow-kartu">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0369a1] border-t-transparent" />
            </div>
          ) : tampil.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-primary-200 bg-white/70 px-6 py-10 text-center text-sm text-[#0c2d48]/70">
              {bulanTerpilih === null ? "Belum ada data." : <>Belum ada data di <b>{labelBulan(bulanTerpilih)}</b>.</>}
            </div>
          ) : tab === "presensi" ? (
            <ul className="space-y-2.5">
              {hari.map((h) => {
                const st = statusHari(h);
                const tanpaJam = st.teks === "Izin" || st.teks === "Sakit" || st.teks === "Menunggu" || st.teks === "Ditolak";
                return (
                  <li key={h.tanggal} className="flex items-center gap-3 rounded-2xl border border-primary-100 bg-white px-4 py-3 shadow-kartu">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{hariTeks(h.tanggal)}</p>
                      <p className="mt-0.5 font-mono text-xs text-[#0c2d48]/65">
                        {tanpaJam
                          ? (h.masuk || h.pulang)?.alasan || "Pengajuan manual"
                          : `Masuk ${h.masuk ? jamWIB(h.masuk.created_at) : "-"} · Pulang ${h.pulang ? jamWIB(h.pulang.created_at) : "-"}`}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${st.kelas}`}>{st.teks}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="space-y-5">
              {(bulanTerpilih === null
                ? kunciAda.map((k) => ({ label: labelBulan(k), items: kegiatan.filter((x) => kunciBulan(x.tanggal) === k) }))
                : kelompokMinggu(tampil, (k) => k.tanggal)
              ).map((g) => (
                <section key={g.label}>
                  <h2 className="mb-2 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-[#0c2d48]/60">
                    {g.label}
                    <span aria-hidden="true" className="h-px flex-1 bg-primary-100" />
                  </h2>
                  <ul className="space-y-2.5">
                    {g.items.map((k) => (
                      <li key={k.id} className="rounded-2xl border border-l-4 border-primary-100 bg-white px-4 py-3.5 shadow-kartu" style={{ borderLeftColor: "#0369a1" }}>
                        <p className="font-mono text-xs font-medium text-primary-700">{hariTeks(k.tanggal)}</p>
                        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{k.uraian}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </PageShell>

      {aktifkan && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0c2d48]/50 p-4 backdrop-blur-sm sm:items-center" style={{ ...FONT, color: TINTA }}>
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <button onClick={() => setAktifkan(null)} className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-primary-50 hover:text-primary-700" aria-label="Tutup">
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold tracking-tight">Aktifkan kembali</h2>
            <p className="mb-5 mt-1 text-sm text-[#0c2d48]/65">
              {peserta.nama_lengkap} bisa login lagi. Tentukan tanggal selesai PKL yang baru supaya tidak dinonaktifkan otomatis.
            </p>
            <form onSubmit={simpanAktifkan} className="space-y-4">
              <div>
                <label htmlFor="a-selesai" className="mb-1.5 block text-sm font-semibold">Selesai PKL (baru)</label>
                <input
                  id="a-selesai"
                  required
                  type="date"
                  min={hariIniWIB()}
                  value={aktifkan.selesai}
                  onChange={(e) => setAktifkan({ selesai: e.target.value })}
                  className={`${INPUT_CLS} h-11`}
                />
              </div>
              <button type="submit" disabled={menyimpan} className="h-12 w-full rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600 disabled:opacity-60">
                {menyimpan ? "Memproses..." : "Aktifkan akun"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
