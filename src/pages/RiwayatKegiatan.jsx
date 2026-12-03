import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Download, Plus } from "lucide-react";
import { daftarBulan, bulanAwal, kunciBulan, labelBulan, kelompokMinggu } from "../utils/bulan";
import PemilihBulan from "../components/PemilihBulan";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { downloadKegiatanPdf } from "../utils/pdfExport";
import PageShell, { RingkasanAngka } from "../components/PageShell";
import OpsiBuktiPdf, { teksUnduh } from "../components/OpsiBuktiPdf";
import toast from "react-hot-toast";

export default function RiwayatKegiatan() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [kegiatan, setKegiatan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [sertakan, setSertakan] = useState(false);
  const [kemajuan, setKemajuan] = useState(null);
  const [bulan, setBulan] = useState(undefined); // undefined = belum dipilih (otomatis), null = semua bulan

  useEffect(() => {
    const fetchKegiatan = async () => {
      try {
        const { data, error } = await supabase
          .from("kegiatan")
          .select("*")
          .eq("user_id", profile.id)
          .neq("status", "draft")
          .order("tanggal", { ascending: false });

        if (error) throw error;
        setKegiatan(data || []);
      } catch (error) {
        toast.error(error.message || "Gagal memuat riwayat");
      } finally {
        setLoading(false);
      }
    };

    if (profile) fetchKegiatan();
  }, [profile]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadKegiatanPdf(profile, kegiatan, { bukti: sertakan, onProgress: (a, b) => setKemajuan([a, b]) });
      toast.success("PDF berhasil dibuat");
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Gagal membuat PDF");
    } finally {
      setDownloading(false);
      setKemajuan(null);
    }
  };

  const kunciAda = daftarBulan(kegiatan, (k) => k.tanggal);
  const bulanTerpilih = bulan === undefined ? bulanAwal(kunciAda) : bulan;
  const tampil =
    bulanTerpilih === null ? kegiatan : kegiatan.filter((k) => kunciBulan(k.tanggal) === bulanTerpilih);
  const hariAda = new Set(tampil.map((k) => String(k.tanggal).slice(0, 10))).size;

  // Per minggu bila satu bulan dipilih; per bulan bila semua bulan
  const kelompok =
    bulanTerpilih === null
      ? kunciAda.map((k) => ({ label: labelBulan(k), items: kegiatan.filter((x) => kunciBulan(x.tanggal) === k) }))
      : kelompokMinggu(tampil, (k) => k.tanggal);

  const ringkasan =
    bulanTerpilih === null
      ? [["Total kegiatan", kegiatan.length], ["Hari ada kegiatan", hariAda], ["Jumlah bulan", kunciAda.length]]
      : [["Kegiatan bulan ini", tampil.length], ["Hari ada kegiatan", hariAda], ["Total sejak mulai", kegiatan.length]];

  return (
    <PageShell
      onBack={() => navigate(-1)}
      aksi={
        <div className="flex items-center gap-3">
        <OpsiBuktiPdf nilai={sertakan} onUbah={setSertakan} disabled={downloading} className="hidden sm:flex" />
        <button
          onClick={handleDownload}
          disabled={downloading || loading || kegiatan.length === 0}
          className="flex items-center gap-1.5 rounded-full bg-primary-700 px-4 py-2 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(3,105,161,0.28)] transition hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {teksUnduh(downloading, kemajuan)}
        </button>
        </div>
      }
      judul="Riwayat kegiatan"
      deskripsi="Kegiatan yang sudah Anda catat. PDF memuat semua bulan untuk ditandatangani pembimbing."
      samping={
        <>
          <PemilihBulan nilai={bulanTerpilih} onUbah={setBulan} awal={kunciAda[kunciAda.length - 1]} />
          <RingkasanAngka memuat={loading} data={ringkasan} diHp />
          <button
            onClick={() => navigate("/logbook")}
            className="mt-6 hidden items-center gap-1.5 text-sm font-semibold text-[#0369a1] hover:underline lg:inline-flex"
          >
            <Plus className="h-4 w-4" />
            Buat kegiatan baru
          </button>
        </>
      }
      lebar="lg:max-w-lg"
    >
      {loading ? (
        <div className="flex justify-center rounded-2xl border border-primary-100 bg-white shadow-kartu py-14">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0369a1] border-t-transparent" />
        </div>
      ) : kegiatan.length === 0 ? (
        <div className="rounded-2xl border border-primary-100 bg-white shadow-kartu px-6 py-12 text-center">
          <p className="text-[15px] text-[#0c2d48]/70">Belum ada riwayat kegiatan.</p>
          <button
            onClick={() => navigate("/logbook")}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0369a1] hover:underline"
          >
            <Plus className="h-4 w-4" />
            Buat kegiatan
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {tampil.length === 0 && (
            <div className="rounded-2xl border border-dashed border-primary-200 bg-white/70 px-6 py-10 text-center text-sm text-[#0c2d48]/70">
              Belum ada kegiatan di <b>{labelBulan(bulanTerpilih)}</b>.
            </div>
          )}
          {kelompok.map((g) => (
            <section key={g.label}>
              <h2 className="mb-2 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-[#0c2d48]/60">
                {g.label}
                <span aria-hidden="true" className="h-px flex-1 bg-primary-100" />
              </h2>
              <ul className="space-y-2.5">
                {g.items.map((item) => {
                  const d = new Date(`${String(item.tanggal).slice(0, 10)}T00:00:00`);
                  return (
                    <li key={item.id}>
                      <button
                        onClick={() => navigate(`/kegiatan/${item.id}`)}
                        className="flex w-full items-center gap-3.5 rounded-2xl border border-l-4 border-primary-100 bg-white px-4 py-3.5 text-left shadow-kartu transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-md sm:px-5"
                        style={{ borderLeftColor: "#0369a1" }}
                      >
                        <div className="w-11 shrink-0 text-center">
                          <p className="font-mono text-xl font-semibold leading-none tabular-nums">
                            {d.toLocaleDateString("id-ID", { day: "2-digit" })}
                          </p>
                          <p className="mt-1 text-[10px] uppercase tracking-wide text-[#0c2d48]/55">
                            {d.toLocaleDateString("id-ID", { weekday: "short" })}
                          </p>
                        </div>
                        <p className="min-w-0 flex-1 line-clamp-2 text-sm leading-relaxed">{item.uraian}</p>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#0c2d48]/40" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </PageShell>
  );
}
