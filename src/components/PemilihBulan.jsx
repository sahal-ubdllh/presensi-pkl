import { ChevronLeft, ChevronRight } from "lucide-react";
import { bulanIni, geserBulan, labelBulan } from "../utils/bulan";

/**
 * Pemilih bulan untuk halaman riwayat.
 * nilai: "2026-11" (satu bulan) atau null (semua bulan)
 * awal : bulan tertua yang punya data (batas panah kiri)
 */
export default function PemilihBulan({ nilai, onUbah, awal }) {
  const batasAkhir = bulanIni();
  if (nilai === null) {
    return (
      <div className="mt-5 flex items-center justify-between rounded-2xl border border-primary-100 bg-white px-4 py-3 shadow-kartu">
        <span className="text-sm font-semibold">Semua bulan</span>
        <button onClick={() => onUbah(batasAkhir)} className="text-sm font-semibold text-primary-700 hover:underline">
          Pilih per bulan
        </button>
      </div>
    );
  }
  const bisaMundur = !awal || nilai > awal;
  const bisaMaju = nilai < batasAkhir;
  const panah =
    "flex h-9 w-9 items-center justify-center rounded-full bg-primary-50 text-primary-700 transition hover:bg-primary-100 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-primary-50";
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between rounded-2xl border border-primary-100 bg-white p-1.5 shadow-kartu">
        <button onClick={() => onUbah(geserBulan(nilai, -1))} disabled={!bisaMundur} className={panah} aria-label="Bulan sebelumnya">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-bold" aria-live="polite">{labelBulan(nilai)}</span>
        <button onClick={() => onUbah(geserBulan(nilai, 1))} disabled={!bisaMaju} className={panah} aria-label="Bulan berikutnya">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-1.5 text-right">
        <button onClick={() => onUbah(null)} className="text-xs font-semibold text-primary-700 hover:underline">
          Tampilkan semua bulan
        </button>
      </div>
    </div>
  );
}
