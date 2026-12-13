import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { LogOut, UserX, CircleAlert } from "lucide-react";
import { FONT, TINTA, WARNA } from "../utils/tema";

// Dialog konfirmasi di dalam aplikasi (pengganti window.confirm).
// Contoh:
//   <KonfirmasiDialog buka={x} judul="Keluar dari Sigap?" pesan="..." labelYa="Keluar"
//     ikon="keluar" onYa={...} onBatal={...} />
const IKON = { keluar: LogOut, nonaktif: UserX, peringatan: CircleAlert };

export default function KonfirmasiDialog({
  buka,
  judul,
  pesan,
  labelYa = "Ya",
  labelBatal = "Batal",
  ikon = "peringatan",
  bahaya = true,
  memproses = false,
  onYa,
  onBatal,
}) {
  const tombolBatal = useRef(null);
  const Ikon = IKON[ikon] || CircleAlert;
  const warna = bahaya ? WARNA.merah : "#0369a1";
  const latar = bahaya ? "#fee2e2" : "#e0f2fe";

  useEffect(() => {
    if (!buka) return undefined;
    // Fokus awal ke "Batal" supaya Enter tidak langsung menjalankan aksi berisiko
    tombolBatal.current?.focus();
    const tutup = (e) => {
      if (e.key === "Escape" && !memproses) onBatal?.();
    };
    document.addEventListener("keydown", tutup);
    return () => document.removeEventListener("keydown", tutup);
  }, [buka, memproses, onBatal]);

  if (!buka) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#0c2d48]/50 p-4 backdrop-blur-sm sm:items-center"
      style={{ ...FONT, color: TINTA }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !memproses) onBatal?.();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dlg-judul"
        aria-describedby="dlg-pesan"
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
      >
        <span
          className="flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ backgroundColor: latar, color: warna }}
        >
          <Ikon className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <h2 id="dlg-judul" className="mt-4 text-lg font-bold tracking-tight">
          {judul}
        </h2>
        <p id="dlg-pesan" className="mt-1.5 text-[15px] leading-relaxed text-[#0c2d48]/70">
          {pesan}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            ref={tombolBatal}
            type="button"
            onClick={onBatal}
            disabled={memproses}
            className="h-12 rounded-xl border border-slate-300 bg-white text-sm font-bold text-[#0c2d48] transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-600/20 disabled:opacity-60"
          >
            {labelBatal}
          </button>
          <button
            type="button"
            onClick={onYa}
            disabled={memproses}
            className="h-12 rounded-xl text-sm font-bold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 disabled:opacity-60"
            style={{ backgroundColor: warna }}
          >
            {memproses ? "Memproses..." : labelYa}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
