import { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import { BATAS_BULAN, daftarBulan, labelBulan } from "../utils/statistikExport";
import { FONT, TINTA, INPUT_CLS } from "../utils/tema";

const NAMA_BULAN = Array.from({ length: 12 }, (_, m) => labelBulan(2026, m).split(" ")[0]);

// Tombol + jendela unduh statistik peserta (PDF / Excel).
// bulan: { year, month } yang sedang dilihat di halaman. Pilihan: bulan itu saja, atau rentang bulan/tahun sendiri.
export default function UnduhStatistik({ bulan }) {
  const [buka, setBuka] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setBuka(true)}
        className="inline-flex items-center gap-1.5 rounded-full bg-primary-700 px-4 py-2 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(3,105,161,0.28)] transition hover:bg-primary-600"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Unduh statistik
      </button>
      {buka && <JendelaUnduh bulan={bulan} onTutup={() => setBuka(false)} />}
    </>
  );
}

function Pilih({ nilai, set, tahun }) {
  return (
  <div className="grid grid-cols-2 gap-2">
    <select
      aria-label="Bulan"
      className={INPUT_CLS}
      value={nilai.month}
      onChange={(e) => set({ ...nilai, month: Number(e.target.value) })}
    >
      {NAMA_BULAN.map((n, m) => (
        <option key={n} value={m}>{n}</option>
      ))}
    </select>
    <select
      aria-label="Tahun"
      className={INPUT_CLS}
      value={nilai.year}
      onChange={(e) => set({ ...nilai, year: Number(e.target.value) })}
    >
      {tahun.map((t) => (
        <option key={t} value={t}>{t}</option>
      ))}
    </select>
  </div>
);
}

function JendelaUnduh({ bulan, onTutup }) {
  const sekarang = new Date();
  const maks = { year: sekarang.getFullYear(), month: sekarang.getMonth() };
  const [mode, setMode] = useState("bulan"); // "bulan" | "rentang"
  const [dari, setDari] = useState(bulan);
  const [sampai, setSampai] = useState(bulan);
  const [proses, setProses] = useState(null);

  useEffect(() => {
    const tekan = (e) => e.key === "Escape" && !proses && onTutup();
    window.addEventListener("keydown", tekan);
    return () => window.removeEventListener("keydown", tekan);
  }, [onTutup, proses]);

  const tahun = Array.from({ length: 5 }, (_, i) => maks.year - i);
  const awal = mode === "bulan" ? bulan : dari;
  const akhir = mode === "bulan" ? bulan : sampai;
  const jumlah = daftarBulan(awal, akhir).length;
  const galat =
    jumlah === 0
      ? "Bulan awal harus sebelum atau sama dengan bulan akhir."
      : jumlah > BATAS_BULAN
        ? `Rentang maksimal ${BATAS_BULAN} bulan.`
        : akhir.year > maks.year || (akhir.year === maks.year && akhir.month > maks.month)
          ? "Bulan akhir tidak boleh melewati bulan ini."
          : "";

  const unduh = async (jenis) => {
    if (galat) return;
    setProses(jenis);
    try {
      const { ambilStatistikRentang } = await import("../utils/statistikExport");
      const laporan = await ambilStatistikRentang(awal, akhir);
      if (jenis === "pdf") {
        const { downloadStatistikPdf } = await import("../utils/pdfExport");
        await downloadStatistikPdf(laporan);
      } else {
        const { unduhStatistikExcel } = await import("../utils/statistikExport");
        await unduhStatistikExcel(laporan);
      }
      toast.success(jenis === "pdf" ? "PDF berhasil dibuat" : "Excel berhasil dibuat");
      onTutup();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Gagal membuat berkas");
    } finally {
      setProses(null);
    }
  };

  const radio = (nilai, judul, ket) => (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${
        mode === nilai ? "border-primary-600 bg-primary-50" : "border-primary-100"
      }`}
    >
      <input type="radio" name="mode-unduh" className="mt-1" checked={mode === nilai} onChange={() => setMode(nilai)} />
      <span>
        <span className="block text-sm font-semibold">{judul}</span>
        <span className="block text-xs text-[#0c2d48]/65">{ket}</span>
      </span>
    </label>
  );

  const cls =
    "flex h-12 items-center justify-center gap-2 rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50";
  const Ikon = (jenis, Biasa) =>
    proses === jenis ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Biasa className="h-4 w-4" aria-hidden="true" />;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0c2d48]/50 p-4 backdrop-blur-sm sm:items-center"
      style={{ ...FONT, color: TINTA }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="us-judul"
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-[#0c2d48] shadow-2xl"
      >
        <button
          onClick={onTutup}
          disabled={!!proses}
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-primary-50 hover:text-primary-700"
          aria-label="Tutup"
        >
          <X className="h-5 w-5" />
        </button>
        <h2 id="us-judul" className="text-xl font-bold">Unduh statistik peserta</h2>
        <p className="mt-1 text-sm text-[#0c2d48]/65">Kalender kehadiran tanggal 1 sampai akhir bulan, per peserta.</p>

        <div className="mt-4 grid gap-2">
          {radio("bulan", `Bulan ini saja (${labelBulan(bulan.year, bulan.month)})`, "Sesuai bulan yang sedang tampil di halaman.")}
          {radio("rentang", "Pilih bulan / tahun sendiri", "Satu bulan atau beberapa bulan sekaligus (satu halaman/lembar per bulan).")}
        </div>

        {mode === "rentang" && (
          <div className="mt-4 grid gap-3">
            <div>
              <p className="mb-1.5 text-sm font-semibold">Dari</p>
              <Pilih nilai={dari} set={setDari} tahun={tahun} />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-semibold">Sampai</p>
              <Pilih nilai={sampai} set={setSampai} tahun={tahun} />
            </div>
          </div>
        )}

        <p className={`mt-3 min-h-5 text-sm ${galat ? "text-red-600" : "text-[#0c2d48]/65"}`} role={galat ? "alert" : undefined}>
          {galat || `${jumlah} bulan akan diunduh.`}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => unduh("pdf")} disabled={!!proses || !!galat} className={cls}>
            {Ikon("pdf", FileText)} PDF
          </button>
          <button onClick={() => unduh("excel")} disabled={!!proses || !!galat} className={cls}>
            {Ikon("excel", FileSpreadsheet)} Excel
          </button>
        </div>
      </div>
    </div>
  );
}
