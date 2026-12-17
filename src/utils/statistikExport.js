// Unduh statistik peserta (Excel) untuk satu bulan atau rentang bulan.
// Data diambil sekali untuk seluruh rentang, lalu dihitung per bulan dengan aturan yang sama
// seperti halaman Statistik peserta. Pustaka exceljs dimuat hanya saat tombol ditekan.
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { supabase } from "../lib/supabase";
import { MEREK } from "./merek";
import { hitungStatistik, rentangBulan } from "./statistikPeserta";

export const BATAS_BULAN = 24;
export const labelBulan = (year, month) => format(new Date(year, month, 1), "MMMM yyyy", { locale: localeId });

export const daftarBulan = (dari, sampai) => {
  const hasil = [];
  let y = dari.year;
  let m = dari.month;
  while (y < sampai.year || (y === sampai.year && m <= sampai.month)) {
    hasil.push({ year: y, month: m });
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return hasil;
};

const fetchAll = async (buildQuery) => {
  const rows = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await buildQuery().range(from, from + size - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < size) break;
  }
  return rows;
};

// Mengembalikan [{ year, month, label, data: { daftar, ringkasan } }] untuk tiap bulan dalam rentang.
// Peserta yang sudah selesai ikut dihitung bila periodenya beririsan dengan bulan tersebut.
export async function ambilStatistikRentang(dari, sampai) {
  const bulanBulan = daftarBulan(dari, sampai);
  if (bulanBulan.length === 0) throw new Error("Rentang bulan tidak valid");
  if (bulanBulan.length > BATAS_BULAN) throw new Error(`Rentang terlalu panjang (maksimal ${BATAS_BULAN} bulan)`);
  const awalSemua = rentangBulan(dari.year, dari.month).awal;
  const akhirSemua = rentangBulan(sampai.year, sampai.month).akhir;

  const [peserta, presensi, kegiatan] = await Promise.all([
    fetchAll(() =>
      supabase
        .from("users")
        .select("id, nama_lengkap, asal_instansi, jenis_peserta, nomor_induk, periode_mulai, periode_selesai")
        .eq("role", "peserta")
        .order("nama_lengkap"),
    ),
    fetchAll(() =>
      supabase
        .from("presensi")
        .select("user_id, tanggal, status")
        .eq("jenis", "masuk")
        .lte("tanggal", akhirSemua)
        .order("tanggal", { ascending: true })
        .order("user_id", { ascending: true }),
    ),
    fetchAll(() =>
      supabase
        .from("kegiatan")
        .select("user_id, status, tanggal")
        .neq("status", "draft")
        .gte("tanggal", awalSemua)
        .lte("tanggal", akhirSemua),
    ),
  ]);

  return bulanBulan.map(({ year, month }) => {
    const { awal, akhir } = rentangBulan(year, month);
    const pesertaBulan = peserta.filter(
      (p) => (!p.periode_mulai || p.periode_mulai <= akhir) && (!p.periode_selesai || p.periode_selesai >= awal),
    );
    const kegiatanBulan = kegiatan.filter((k) => String(k.tanggal).slice(0, 10) >= awal && String(k.tanggal).slice(0, 10) <= akhir);
    return {
      year,
      month,
      label: labelBulan(year, month),
      data: hitungStatistik({ peserta: pesertaBulan, presensi, kegiatan: kegiatanBulan, year, month, today: new Date() }),
    };
  });
}

export const HURUF_STATUS = { hadir: "H", izin: "I", sakit: "S", alfa: "A" };
export const INISIAL_HARI = "MSSRKJS"; // Minggu, Senin, Selasa, Rabu, Kamis, Jumat, Sabtu

export const namaBerkasStatistik = (laporan, ekstensi) => {
  const a = laporan[0];
  const z = laporan[laporan.length - 1];
  const kunci = (b) => `${b.year}-${String(b.month + 1).padStart(2, "0")}`;
  const rentang = laporan.length === 1 ? kunci(a) : `${kunci(a)}_sd_${kunci(z)}`;
  return `statistik-peserta-pkl_${rentang}.${ekstensi}`;
};

const WARNA = { hadir: "FF2E7D32", izin: "FFB26A00", sakit: "FF0369A1", alfa: "FFD32F2F", libur: "FFD1D5DB" };
const TIPIS = { style: "thin" };
const TEBAL = { style: "medium", color: { argb: "FF0C2D48" } };

export async function buildStatistikExcel(laporan) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = MEREK.nama;
  wb.created = new Date();
  const pakai = new Set();

  for (const bln of laporan) {
    let nama = bln.label.slice(0, 31);
    while (pakai.has(nama)) nama = nama.slice(0, 28) + "_" + pakai.size;
    pakai.add(nama);
    const { daftar, ringkasan } = bln.data;
    const jumlahHari = new Date(bln.year, bln.month + 1, 0).getDate();
    const tetap = 4; // No, Nama, No. Induk, Asal instansi
    const kolomHari = tetap + 1;
    const rekap = ["Hadir", "Izin", "Sakit", "Alfa", "Hari kerja", "% Hadir", "Kegiatan"];
    const jml = tetap + jumlahHari + rekap.length;

    const ws = wb.addWorksheet(nama, { views: [{ state: "frozen", xSplit: 2, ySplit: 8 }] });
    ws.columns = [
      { width: 5 }, { width: 28 }, { width: 16 }, { width: 28 },
      ...Array.from({ length: jumlahHari }, () => ({ width: 3.6 })),
      { width: 7 }, { width: 6 }, { width: 6 }, { width: 6 }, { width: 10 }, { width: 9 }, { width: 10 },
    ];
    const teks = (baris, nilai, gaya = {}) => {
      ws.mergeCells(baris, 1, baris, jml);
      const c = ws.getCell(baris, 1);
      c.value = nilai;
      c.font = { name: "Times New Roman", size: 11, ...gaya };
    };
    teks(1, "STATISTIK KEHADIRAN PESERTA PKL", { bold: true, size: 14 });
    teks(2, `${MEREK.nama} - ${MEREK.instansi}`);
    teks(3, `Bulan: ${bln.label}`, { bold: true });
    teks(4, `${ringkasan.totalPeserta} peserta  |  Rata-rata kehadiran ${ringkasan.rataKehadiran}%  |  ${ringkasan.kegiatanTotal} kegiatan`);
    teks(5, `Dicetak: ${format(new Date(), "dd MMMM yyyy, HH:mm", { locale: localeId })}`, { italic: true, color: { argb: "FF555555" } });
    teks(6, "Keterangan: H = Hadir, I = Izin, S = Sakit, A = Alfa, abu-abu = Libur (Sabtu/Minggu/libur nasional), kotak tebal = awal PKL.", { size: 10 });

    // Kepala dua baris: inisial hari (baris 7) dan tanggal (baris 8)
    const tepi = { top: TIPIS, left: TIPIS, bottom: TIPIS, right: TIPIS };
    const gayaKepala = (c, merah = false) => {
      c.font = { name: "Times New Roman", size: 10, bold: true, color: merah ? { argb: "FFC62828" } : undefined };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E2E2" } };
      c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      c.border = tepi;
    };
    ["No", "Nama", "No. Induk", "Asal Instansi"].forEach((t, i) => {
      ws.mergeCells(7, i + 1, 8, i + 1);
      const c = ws.getCell(7, i + 1);
      c.value = t;
      gayaKepala(c);
      ws.getCell(8, i + 1).border = tepi;
    });
    rekap.forEach((t, i) => {
      const k = kolomHari + jumlahHari + i;
      ws.mergeCells(7, k, 8, k);
      const c = ws.getCell(7, k);
      c.value = t;
      gayaKepala(c);
      ws.getCell(8, k).border = tepi;
    });
    const contoh = daftar[0]?.kalender;
    for (let n = 1; n <= jumlahHari; n++) {
      const dow = new Date(bln.year, bln.month, n).getDay();
      const k = contoh?.[n - 1];
      const merah = dow === 0 || dow === 6 || k?.jenis === "libur";
      const a = ws.getCell(7, kolomHari + n - 1);
      a.value = INISIAL_HARI[dow];
      gayaKepala(a, merah);
      const b = ws.getCell(8, kolomHari + n - 1);
      b.value = n;
      gayaKepala(b, merah);
    }
    ws.getRow(7).height = 16;
    ws.getRow(8).height = 18;

    daftar.forEach((p, i) => {
      const br = 9 + i;
      const r = ws.getRow(br);
      r.getCell(1).value = i + 1;
      r.getCell(2).value = p.nama_lengkap || "-";
      r.getCell(3).value = p.nomor_induk || "-";
      r.getCell(4).value = p.asal_instansi || "-";
      p.kalender.forEach((k, n) => {
        const c = r.getCell(kolomHari + n);
        if (k.jenis === "status") {
          c.value = HURUF_STATUS[k.status];
          c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WARNA[k.status] } };
          c.font = { name: "Times New Roman", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        } else if (k.jenis === "libur") {
          c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WARNA.libur } };
        }
        c.alignment = { horizontal: "center", vertical: "middle" };
        c.border = k.awalPkl ? { top: TEBAL, left: TEBAL, bottom: TEBAL, right: TEBAL } : tepi;
        if (k.awalPkl && k.jenis !== "status") {
          c.value = "M";
          c.font = { name: "Times New Roman", size: 10, bold: true };
        }
      });
      const rk = kolomHari + jumlahHari;
      r.getCell(rk).value = p.hadir;
      r.getCell(rk + 1).value = p.izin;
      r.getCell(rk + 2).value = p.sakit;
      r.getCell(rk + 3).value = p.tidakHadir;
      r.getCell(rk + 4).value = p.hariKerja;
      r.getCell(rk + 5).value = p.hariKerja > 0 ? p.persen / 100 : null;
      r.getCell(rk + 5).numFmt = "0%";
      r.getCell(rk + 6).value = p.kegiatan.total;
      for (let k = 1; k <= jml; k++) {
        const c = r.getCell(k);
        if (k < kolomHari || k >= rk) {
          c.border = tepi;
          c.alignment = { vertical: "middle", horizontal: k === 2 || k === 4 ? "left" : "center", wrapText: k === 2 || k === 4 };
          c.font = { name: "Times New Roman", size: 11 };
        }
      }
    });
    if (daftar.length === 0) teks(9, "Belum ada peserta pada bulan ini.", { italic: true });
    ws.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  }
  return wb;
}

export async function unduhStatistikExcel(laporan) {
  const wb = await buildStatistikExcel(laporan);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaBerkasStatistik(laporan, "xlsx");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
