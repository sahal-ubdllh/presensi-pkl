import { useEffect, useState } from "react";
import { X, CalendarSearch } from "lucide-react";
import { useCekKuota } from "../lib/useCekKuota";
import CatatanKuota from "./CatatanKuota";
import { hariIniWIB } from "../utils/periode";
import { FONT, TINTA, INPUT_CLS } from "../utils/tema";

// Cek kuota peserta PKL untuk periode yang diajukan, TANPA membuat akun.
// Dipakai saat surat pengajuan masuk: bila masih ada kuota, admin bisa membalas surat penerimaan,
// lalu lanjut membuat akun dengan tanggal yang sama (tombol "Lanjut buat akun").
// Komponen dipasang hanya saat dibuka, sehingga isiannya otomatis kosong lagi setiap dibuka.
export default function CekKuotaModal({ onTutup, onLanjut }) {
  const [mulai, setMulai] = useState(hariIniWIB());
  const [selesai, setSelesai] = useState("");
  const cek = useCekKuota();
  const { periksa } = cek;

  useEffect(() => {
    const tekan = (e) => e.key === "Escape" && onTutup();
    window.addEventListener("keydown", tekan);
    return () => window.removeEventListener("keydown", tekan);
  }, [onTutup]);

  const h = cek.hasil;
  const labelCls = "mb-1.5 block text-sm font-semibold";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0c2d48]/50 p-4 backdrop-blur-sm sm:items-center"
      style={{ ...FONT, color: TINTA }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ck-judul"
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-[#0c2d48] shadow-2xl"
      >
        <button
          onClick={onTutup}
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-primary-50 hover:text-primary-700"
          aria-label="Tutup"
        >
          <X className="h-5 w-5" />
        </button>
        <h2 id="ck-judul" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <CalendarSearch className="h-5 w-5 text-primary-700" aria-hidden="true" />
          Cek kuota PKL
        </h2>
        <p className="mb-5 mt-1 text-sm text-[#0c2d48]/65">
          Isi periode yang diajukan di surat. Tidak ada akun yang dibuat dari sini.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ck-mulai" className={labelCls}>Mulai PKL</label>
            <input
              id="ck-mulai"
              type="date"
              value={mulai}
              onChange={(e) => {
                setMulai(e.target.value);
                periksa(e.target.value, selesai);
              }}
              className={`${INPUT_CLS} h-11`}
            />
          </div>
          <div>
            <label htmlFor="ck-selesai" className={labelCls}>Selesai PKL</label>
            <input
              id="ck-selesai"
              type="date"
              min={mulai || undefined}
              value={selesai}
              onChange={(e) => {
                setSelesai(e.target.value);
                periksa(mulai, e.target.value);
              }}
              className={`${INPUT_CLS} h-11`}
            />
          </div>
        </div>

        <div className="mt-4 min-h-[5.5rem]" aria-live="polite">
          {h.status === "diam" && (
            <p className="rounded-2xl border border-dashed border-primary-200 bg-primary-50/60 px-4 py-4 text-sm text-primary-800">
              Isi tanggal mulai dan selesai untuk melihat sisa kuota.
            </p>
          )}
          {(h.status === "ok" || h.status === "penuh") && (
            <div
              className={`rounded-2xl border px-4 py-3.5 ${
                h.status === "penuh" ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"
              }`}
            >
              <p className="text-sm font-semibold">
                {h.status === "penuh" ? "Kuota penuh" : "Masih ada kuota"}
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {h.sisa} <span className="text-sm font-medium text-[#0c2d48]/60">sisa dari {h.maks}</span>
              </p>
              <p className="mt-1 text-xs text-[#0c2d48]/65">
                Terisi paling banyak {h.puncak} peserta pada satu hari dalam periode ini.
              </p>
              {h.status === "penuh" && <CatatanKuota hasil={h} className="mt-2" />}
            </div>
          )}
          {(h.status === "memeriksa" || h.status === "galat") && <CatatanKuota hasil={h} />}
        </div>

        <div className="mt-5 grid gap-2">
          {onLanjut && (
            <button
              type="button"
              disabled={h.status !== "ok"}
              onClick={() => onLanjut(mulai, selesai)}
              className="h-12 w-full rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600 disabled:opacity-50"
            >
              Lanjut buat akun
            </button>
          )}
          <button
            type="button"
            onClick={onTutup}
            className="h-11 w-full rounded-xl font-semibold text-primary-800 hover:bg-primary-50"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
