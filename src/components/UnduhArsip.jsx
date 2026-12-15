import { useState } from "react";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

// Tombol unduh daftar Arsip (PDF dan Excel) sesuai filter yang sedang tampil.
// info: { tahun, status, instansi, cari } berupa teks penjelas filter.
export default function UnduhArsip({ daftar, info }) {
  const [proses, setProses] = useState(null); // null | "pdf" | "excel"

  const unduh = async (jenis) => {
    if (daftar.length === 0) {
      toast.error("Tidak ada peserta untuk diunduh");
      return;
    }
    setProses(jenis);
    try {
      if (jenis === "pdf") {
        const { downloadArsipPdf } = await import("../utils/pdfExport");
        await downloadArsipPdf(daftar, info);
      } else {
        const { unduhArsipExcel } = await import("../utils/arsipExcel");
        await unduhArsipExcel(daftar, info);
      }
      toast.success(jenis === "pdf" ? "PDF berhasil dibuat" : "Excel berhasil dibuat");
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Gagal membuat berkas");
    } finally {
      setProses(null);
    }
  };

  const cls =
    "flex items-center gap-1.5 rounded-full bg-primary-700 px-4 py-2 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(3,105,161,0.28)] transition hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50";
  const Ikon = (jenis, Biasa) =>
    proses === jenis ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Biasa className="h-4 w-4" aria-hidden="true" />;

  return (
    <div className="flex items-center gap-2">
      <button onClick={() => unduh("pdf")} disabled={!!proses || daftar.length === 0} className={cls}>
        {Ikon("pdf", FileText)}
        PDF
      </button>
      <button onClick={() => unduh("excel")} disabled={!!proses || daftar.length === 0} className={cls}>
        {Ikon("excel", FileSpreadsheet)}
        Excel
      </button>
    </div>
  );
}
