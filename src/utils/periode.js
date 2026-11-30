import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";

const tgl = (t, pola = "d MMM yyyy") => format(new Date(`${String(t).slice(0, 10)}T00:00:00`), pola, { locale: localeId });

// "1 Sep 2026 - 30 Nov 2026"; bagian yang kosong ditulis "belum diisi"
export function teksPeriode(mulai, selesai) {
  if (!mulai && !selesai) return "Periode belum diisi";
  return `${mulai ? tgl(mulai) : "?"} - ${selesai ? tgl(selesai) : "belum ditentukan"}`;
}

// Tahun arsip = tahun mulai PKL (jika kosong, tahun akun dibuat)
export const tahunArsip = (u) => Number(String(u.periode_mulai || u.created_at || "").slice(0, 4)) || null;

export const hariIniWIB = () => format(new Date(), "yyyy-MM-dd");
