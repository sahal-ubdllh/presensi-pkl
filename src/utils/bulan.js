// Penolong untuk mengelompokkan data per bulan. Kunci bulan berbentuk "2026-11".
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, getWeekOfMonth } from "date-fns";
import { id as localeId } from "date-fns/locale";

// Ambil "yyyy-MM" langsung dari teks tanggal agar tidak terpengaruh zona waktu
export const kunciBulan = (tanggal) => String(tanggal ?? "").slice(0, 7);

const jadiTanggal = (kunci) => {
  const [y, m] = kunci.split("-").map(Number);
  return new Date(y, m - 1, 1);
};

export const labelBulan = (kunci) => format(jadiTanggal(kunci), "MMMM yyyy", { locale: localeId });

export const bulanIni = () => format(new Date(), "yyyy-MM");

export const geserBulan = (kunci, selisih) => {
  const d = jadiTanggal(kunci);
  d.setMonth(d.getMonth() + selisih);
  return format(d, "yyyy-MM");
};

// Daftar kunci bulan unik dari data, urut menurun (terbaru dulu)
export const daftarBulan = (rows, ambilTanggal) =>
  [...new Set(rows.map((r) => kunciBulan(ambilTanggal(r))).filter(Boolean))].sort().reverse();

// Bulan awal tampilan: bulan berjalan bila ada datanya, jika tidak bulan terbaru yang ada datanya
export const bulanAwal = (kunciAda) => {
  const sekarang = bulanIni();
  if (kunciAda.length === 0 || kunciAda.includes(sekarang)) return sekarang;
  return kunciAda[0];
};

// Pengelompokan per minggu dalam satu bulan (minggu mulai Senin).
// Mengembalikan [{ label, items }] urut menurun.
export const kelompokMinggu = (rows, ambilTanggal) => {
  const peta = new Map();
  rows.forEach((r) => {
    const d = new Date(String(ambilTanggal(r)).slice(0, 10) + "T00:00:00");
    const awalMinggu = startOfWeek(d, { weekStartsOn: 1 });
    const k = format(awalMinggu, "yyyy-MM-dd");
    if (!peta.has(k)) {
      const dari = awalMinggu < startOfMonth(d) ? startOfMonth(d) : awalMinggu;
      const akhirM = endOfWeek(d, { weekStartsOn: 1 });
      const sampai = akhirM > endOfMonth(d) ? endOfMonth(d) : akhirM;
      peta.set(k, {
        urut: k,
        label: `Minggu ke-${getWeekOfMonth(d, { weekStartsOn: 1 })} · ${format(dari, "d")}-${format(sampai, "d MMM", { locale: localeId })}`,
        items: [],
      });
    }
    peta.get(k).items.push(r);
  });
  return [...peta.values()].sort((a, b) => (a.urut < b.urut ? 1 : -1));
};
