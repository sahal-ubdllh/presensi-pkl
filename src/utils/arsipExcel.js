// Ekspor daftar Arsip peserta ke Excel (.xlsx). Pustaka exceljs dimuat hanya saat tombol ditekan.
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { MEREK } from "./merek";

// "2026-10-09" -> Date UTC (agar tanggal di Excel tidak bergeser karena zona waktu)
const keTanggal = (t) => {
  const s = String(t ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
};

const namaBerkas = (tahun) =>
  `arsip-peserta-pkl_${String(tahun || "semua-tahun").toLowerCase().replace(/[^a-z0-9]+/g, "-")}_${format(new Date(), "yyyy-MM-dd")}.xlsx`;

// rows: baris tabel users; info: { tahun, status, instansi, cari }
export async function buildArsipExcel(rows, info = {}) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = MEREK.nama;
  wb.created = new Date();
  const ws = wb.addWorksheet("Arsip peserta", { views: [{ state: "frozen", ySplit: 7 }] });

  const kolom = [
    ["No", 6],
    ["Nama", 32],
    ["NIS/NIM/NPM", 18],
    ["Email", 34],
    ["Jenis", 12],
    ["Asal Instansi", 34],
    ["Mulai PKL", 14],
    ["Selesai PKL", 14],
    ["Status", 10],
  ];
  ws.columns = kolom.map(([, lebar]) => ({ width: lebar }));
  const jml = kolom.length;
  const gabung = (baris, teks, gaya = {}) => {
    ws.mergeCells(baris, 1, baris, jml);
    const c = ws.getCell(baris, 1);
    c.value = teks;
    Object.assign(c, { font: { name: "Times New Roman", size: 11, ...gaya } });
  };

  const aktif = rows.filter((p) => (p.status_akun || "aktif") !== "selesai").length;
  gabung(1, "ARSIP PESERTA PKL", { bold: true, size: 14 });
  gabung(2, `${MEREK.nama} - ${MEREK.instansi}`);
  gabung(
    3,
    `Tahun: ${info.tahun || "Semua tahun"}  |  Status: ${info.status || "Semua"}  |  Instansi: ${info.instansi || "Semua instansi"}${info.cari ? `  |  Pencarian: ${info.cari}` : ""}`,
  );
  gabung(4, `${rows.length} peserta (${aktif} aktif, ${rows.length - aktif} selesai)`);
  gabung(5, `Dicetak: ${format(new Date(), "dd MMMM yyyy, HH:mm", { locale: localeId })}`, { italic: true, color: { argb: "FF555555" } });

  const kepala = ws.getRow(7);
  kolom.forEach(([nama], i) => {
    const c = kepala.getCell(i + 1);
    c.value = nama;
    c.font = { name: "Times New Roman", size: 11, bold: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E2E2" } };
    c.alignment = { vertical: "middle", horizontal: "center" };
  });
  kepala.height = 20;

  rows.forEach((p, n) => {
    const r = ws.getRow(8 + n);
    r.values = [
      n + 1,
      p.nama_lengkap || "-",
      p.nomor_induk || "-",
      p.email || "-",
      p.jenis_peserta || "-",
      p.asal_instansi || "-",
      keTanggal(p.periode_mulai),
      keTanggal(p.periode_selesai),
      (p.status_akun || "aktif") === "selesai" ? "Selesai" : "Aktif",
    ];
    r.getCell(7).numFmt = "dd-mm-yyyy";
    r.getCell(8).numFmt = "dd-mm-yyyy";
    [1, 3, 5, 7, 8, 9].forEach((k) => (r.getCell(k).alignment = { horizontal: "center", vertical: "top" }));
    [2, 4, 6].forEach((k) => (r.getCell(k).alignment = { vertical: "top", wrapText: true }));
  });

  const akhir = 7 + Math.max(rows.length, 0);
  for (let br = 7; br <= akhir; br++) {
    for (let k = 1; k <= jml; k++) {
      const c = ws.getCell(br, k);
      c.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
      if (br > 7) c.font = { name: "Times New Roman", size: 11 };
    }
  }
  ws.autoFilter = { from: { row: 7, column: 1 }, to: { row: 7, column: jml } };
  ws.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return wb;
}

export async function unduhArsipExcel(rows, info) {
  const wb = await buildArsipExcel(rows, info);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaBerkas(info?.tahun);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
