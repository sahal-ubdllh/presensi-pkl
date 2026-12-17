// Ekspor riwayat ke PDF (A4, Times New Roman 12pt, berkop Dinas Sosial).
// Seluruh proses berjalan di browser. jsPDF dimuat hanya saat tombol Download
// ditekan (tidak memperberat halaman awal).
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import logoUrl from "../assets/logo-dinsos.png";
import { MEREK } from "./merek";
import { siapkanBukti } from "./buktiPdf";
import { teksPeriode } from "./periode";
import { labelNomorInduk } from "./nomorInduk";

// Font bawaan PDF hanya mendukung karakter Latin. Ganti tanda baca "pintar" dan
// buang emoji/karakter lain supaya teks tidak berubah menjadi simbol aneh.
const clean = (value) =>
  String(value ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/•/g, "-")
    .replace(/\r?\n/g, " ")
    .replace(/[^ -ÿ]/g, "")
    .trim();

const tgl = (d) => {
  try {
    return format(new Date(d), "dd MMM yyyy", { locale: localeId });
  } catch {
    return "-";
  }
};
const jam = (d) => {
  try {
    return format(new Date(d), "HH:mm");
  } catch {
    return "-";
  }
};

const safeName = (s) =>
  clean(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
  "peserta";

// ---- Tata letak A4 (mm) ----
const FONT = "times"; // Times New Roman (font bawaan PDF)
const UKURAN = 12;
const MARGIN = 20; // kiri/kanan
const LEBAR = 210 - MARGIN * 2; // 170 mm
const TENGAH = 105;

// Logo dimuat sebagai data URL agar bisa disematkan ke PDF
async function muatLogo() {
  try {
    const blob = await (await fetch(logoUrl)).blob();
    return await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  } catch {
    return null; // tanpa logo bila gagal dimuat; PDF tetap jadi
  }
}

async function newDoc() {
  const [{ jsPDF }, autoTableModule, logo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    muatLogo(),
  ]);
  const autoTable = autoTableModule.default || autoTableModule.autoTable;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setFont(FONT, "normal");
  doc.setFontSize(UKURAN);
  return { doc, autoTable, logo };
}

// Kop surat + judul + identitas. Mengembalikan posisi Y awal tabel.
// `identitas` (opsional): daftar [label, nilai] pengganti baris Nama/Instansi/Dicetak.
function header(doc, logo, title, profile, ringkasan, identitas = null) {
  // Logo di kiri, teks kop di tengah
  if (logo) {
    try {
      doc.addImage(logo, "PNG", MARGIN, 11, 22, 22);
    } catch {
      /* lewati logo bila format tidak terbaca */
    }
  }
  doc.setTextColor(0, 0, 0);
  doc.setFont(FONT, "bold");
  doc.setFontSize(UKURAN);
  doc.text("PEMERINTAH KABUPATEN MAJALENGKA", TENGAH + 8, 17, { align: "center" });
  doc.setFontSize(16);
  doc.text("DINAS SOSIAL", TENGAH + 8, 24, { align: "center" });
  doc.setFont(FONT, "normal");
  doc.setFontSize(UKURAN);
  doc.text(`${MEREK.nama} - ${MEREK.keterangan}`, TENGAH + 8, 30.5, { align: "center" });

  // Garis kop (tebal di atas, tipis di bawah)
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.9);
  doc.line(MARGIN, 36, 210 - MARGIN, 36);
  doc.setLineWidth(0.25);
  doc.line(MARGIN, 37.4, 210 - MARGIN, 37.4);

  // Judul dokumen
  doc.setFont(FONT, "bold");
  doc.setFontSize(UKURAN);
  const judul = title.toUpperCase();
  doc.text(judul, TENGAH, 47, { align: "center" });
  const w = doc.getTextWidth(judul);
  doc.setLineWidth(0.3);
  doc.line(TENGAH - w / 2, 48.2, TENGAH + w / 2, 48.2);

  // Identitas (label : nilai, titik dua sejajar)
  doc.setFont(FONT, "normal");
  const baris = identitas ?? [
    ["Nama", clean(profile?.nama_lengkap) || "-"],
    ...(profile?.nomor_induk
      ? [[labelNomorInduk(profile.jenis_peserta), clean(profile.nomor_induk)]]
      : []),
    ["Instansi", clean(profile?.asal_instansi) || "-"],
    ["Dicetak", format(new Date(), "dd MMMM yyyy, HH:mm", { locale: localeId })],
  ];
  let y = 57;
  baris.forEach(([label, nilai]) => {
    doc.text(label, MARGIN, y);
    doc.text(":", MARGIN + 24, y);
    const potong = doc.splitTextToSize(nilai, LEBAR - 28);
    doc.text(potong, MARGIN + 28, y);
    y += 6 * potong.length;
  });

  // Ringkasan
  doc.text("Ringkasan", MARGIN, y);
  doc.text(":", MARGIN + 24, y);
  const rk = doc.splitTextToSize(clean(ringkasan), LEBAR - 28);
  doc.text(rk, MARGIN + 28, y);
  y += 6 * rk.length;

  return y + 3; // posisi Y awal tabel
}

function footer(doc) {
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont(FONT, "normal");
    doc.setFontSize(10);
    doc.setTextColor(60, 60, 60);
    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, 284, 210 - MARGIN, 284);
    doc.text(`${MEREK.nama} - ${MEREK.instansi}`, MARGIN, 289);
    doc.text(`Halaman ${i} dari ${total}`, 210 - MARGIN, 289, { align: "right" });
  }
}

// Gaya tabel bersama: bergaris, Times 12pt, kepala abu-abu muda
const gayaTabel = {
  theme: "grid",
  styles: {
    font: FONT,
    fontSize: UKURAN,
    cellPadding: { top: 2, bottom: 2, left: 2.2, right: 2.2 },
    overflow: "linebreak",
    valign: "middle",
    textColor: [0, 0, 0],
    lineColor: [0, 0, 0],
    lineWidth: 0.2,
  },
  headStyles: {
    font: FONT,
    fontStyle: "bold",
    fillColor: [226, 226, 226],
    textColor: [0, 0, 0],
    halign: "center",
  },
  margin: { top: 20, left: MARGIN, right: MARGIN, bottom: 20 },
  tableWidth: LEBAR,
};

const labelPresensi = (r) => {
  if (r.status === "menunggu") return "Menunggu persetujuan";
  if (r.status === "ditolak") return "Ditolak";
  if (r.status === "hadir") return "Hadir";
  if (r.status === "terlambat") return "Terlambat";
  if (r.status === "izin") return "Izin";
  if (r.status === "sakit") return "Sakit";
  return clean(r.status) || "-";
};

// ---------------- Bagian per bulan ----------------
// Satu PDF memuat semua bulan. Tiap bulan mulai di halaman baru, punya judul,
// ringkasan, tabel sendiri (nomor urut mulai dari 1), dan kotak tanda tangan pembimbing.
const NAMA_BULAN = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const kunciBulan = (t) => String(t ?? "").slice(0, 7);
const labelBulan = (k) => `${NAMA_BULAN[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;

// Kelompokkan baris per bulan, bulan tertua dulu, isi bulan urut kronologis
function kelompokkan(rows, ambilTanggal) {
  const peta = new Map();
  [...rows]
    .sort((a, b) => String(ambilTanggal(a)).localeCompare(String(ambilTanggal(b))) || (a.jenis === "pulang") - (b.jenis === "pulang"))
    .forEach((r) => {
      const k = kunciBulan(ambilTanggal(r));
      if (!peta.has(k)) peta.set(k, []);
      peta.get(k).push(r);
    });
  return [...peta.entries()].sort(([a], [b]) => a.localeCompare(b));
}

// Tanggal di kotak tanda tangan: akhir bulan tersebut (atau hari ini bila bulannya belum berakhir)
function tanggalTtd(kunci) {
  const [y, m] = kunci.split("-").map(Number);
  const akhir = new Date(y, m, 0);
  const t = akhir > new Date() ? new Date() : akhir;
  return format(t, "dd MMMM yyyy", { locale: localeId });
}

// Kotak tanda tangan pembimbing (tanda tangan basah) di bawah tabel.
// Jika sisa halaman tidak cukup, kotak dipindah utuh ke halaman berikutnya.
function kotakTandaTangan(doc, kunci) {
  const TINGGI = 52;
  const batasBawah = 280;
  let y = (doc.lastAutoTable?.finalY ?? 60) + 12;
  if (y + TINGGI > batasBawah) {
    doc.addPage();
    y = 30;
  }
  const x = 210 - MARGIN - 35;
  doc.setFont(FONT, "normal");
  doc.setFontSize(UKURAN);
  doc.setTextColor(0, 0, 0);
  doc.text(`Majalengka, ${tanggalTtd(kunci)}`, x, y, { align: "center" });
  doc.text("Pembimbing Lapangan,", x, y + 6, { align: "center" });
  doc.setLineWidth(0.3);
  doc.setDrawColor(0, 0, 0);
  doc.line(x - 35, y + 42, x + 35, y + 42);
  doc.text("Nama / NIP", x, y + 47, { align: "center" });
}

function bagianBulan(doc, autoTable, { kunci, pertama, yAwal, ringkasan, head, body, columnStyles, gayaTambahan }) {
  let y = yAwal;
  if (!pertama) {
    doc.addPage();
    y = 28;
  }
  doc.setTextColor(0, 0, 0);
  doc.setFont(FONT, "bold");
  doc.setFontSize(UKURAN);
  doc.text(`Bulan: ${labelBulan(kunci)}`, MARGIN, y);
  doc.setFont(FONT, "normal");
  doc.text(clean(ringkasan), MARGIN, y + 6);
  autoTable(doc, { ...gayaTabel, ...gayaTambahan, startY: y + 11, head, body, columnStyles });
  kotakTandaTangan(doc, kunci);
}

const rangkumPeriode = (kunciList) =>
  kunciList.length === 1
    ? labelBulan(kunciList[0])
    : `${labelBulan(kunciList[0])} - ${labelBulan(kunciList[kunciList.length - 1])}`;


// Lampiran bukti: kisi 3 kolom, gambar kecil + keterangan. Dokumen non-gambar
// hanya dicantumkan namanya.
function lampiranBukti(doc, judul, { daftar, dilewati }) {
  if (daftar.length === 0) return;
  const KOLOM = 3;
  const GAP = 4;
  const LEB = (LEBAR - GAP * (KOLOM - 1)) / KOLOM; // sekitar 54 mm
  const TINGGI_GBR = 40;
  const TINGGI_SEL = TINGGI_GBR + 13;
  const Y0 = 36;
  const YMAKS = 278;
  let y = Y0;
  const halaman = () => {
    doc.addPage();
    doc.setTextColor(0, 0, 0);
    doc.setFont(FONT, "bold");
    doc.setFontSize(UKURAN);
    doc.text(judul.toUpperCase(), TENGAH, 26, { align: "center" });
    y = Y0;
  };
  halaman();
  daftar.forEach((b, i) => {
    const kol = i % KOLOM;
    if (kol === 0 && i > 0) y += TINGGI_SEL;
    if (y + TINGGI_SEL > YMAKS) halaman();
    const x = MARGIN + kol * (LEB + GAP);
    doc.setDrawColor(170, 170, 170);
    doc.setLineWidth(0.2);
    doc.rect(x, y, LEB, TINGGI_GBR);
    if (b.gambar) {
      const rasio = Math.min(LEB / b.gambar.w, TINGGI_GBR / b.gambar.h);
      const w = b.gambar.w * rasio;
      const h = b.gambar.h * rasio;
      try {
        doc.addImage(b.gambar.data, "JPEG", x + (LEB - w) / 2, y + (TINGGI_GBR - h) / 2, w, h, undefined, "FAST");
      } catch {
        /* lewati gambar yang tidak terbaca */
      }
    } else {
      doc.setFont(FONT, "italic");
      doc.setFontSize(9);
      doc.setTextColor(90, 90, 90);
      doc.text(doc.splitTextToSize(b.nama ? `Dokumen: ${clean(b.nama)}` : "Bukti tidak tersedia", LEB - 4), x + 2, y + 6);
    }
    doc.setTextColor(0, 0, 0);
    doc.setFont(FONT, "bold");
    doc.setFontSize(9);
    doc.text(tgl(b.tanggal), x, y + TINGGI_GBR + 4.5);
    doc.setFont(FONT, "normal");
    doc.text(doc.splitTextToSize(clean(b.keterangan) || "-", LEB).slice(0, 2), x, y + TINGGI_GBR + 8.5);
  });
  if (dilewati > 0) {
    doc.setFont(FONT, "italic");
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text(
      `${dilewati} bukti lainnya tidak disertakan (batas per PDF). Lihat di aplikasi atau unduh per bulan.`,
      MARGIN,
      YMAKS + 3,
    );
  }
  doc.setFontSize(UKURAN);
  doc.setTextColor(0, 0, 0);
}

// ---------------- Presensi ----------------
export async function buildPresensiPdf(profile, rows, opsi = {}) {
  const { doc, autoTable, logo } = await newDoc();
  const bulanBulan = kelompokkan(rows, (r) => r.tanggal);
  const hariUnik = (rs, fn) => new Set(rs.filter(fn).map((r) => r.tanggal)).size;
  const hitungHadir = (rs) => hariUnik(rs, (r) => r.jenis === "masuk" && r.status === "hadir");
  const hitungTerlambat = (rs) => hariUnik(rs, (r) => r.jenis === "masuk" && r.status === "terlambat");
  const hitungStatus = (rs, st) => hariUnik(rs, (r) => r.jenis === "masuk" && r.status === st);

  const startY = header(
    doc,
    logo,
    "Riwayat Presensi",
    profile,
    `Periode ${bulanBulan.length ? rangkumPeriode(bulanBulan.map(([k]) => k)) : "-"} (${bulanBulan.length} bulan); hadir ${hitungHadir(rows)} hari; terlambat ${hitungTerlambat(rows)} hari; izin ${hitungStatus(rows, "izin")} hari; sakit ${hitungStatus(rows, "sakit")} hari.`,
  );

  bulanBulan.forEach(([kunci, rs], i) => {
    bagianBulan(doc, autoTable, {
      kunci,
      pertama: i === 0,
      yAwal: startY,
      ringkasan: `Hadir ${hitungHadir(rs)} hari; terlambat ${hitungTerlambat(rs)} hari; izin ${hitungStatus(rs, "izin")} hari; sakit ${hitungStatus(rs, "sakit")} hari.`,
      head: [["No", "Tanggal", "Jenis", "Jam", "Metode", "Status", "Keterangan"]],
      body: rs.map((r, n) => [
        n + 1,
        tgl(r.tanggal),
        r.jenis === "pulang" ? "Pulang" : "Masuk",
        r.metode === "manual" ? "-" : jam(r.created_at),
        r.metode === "manual" ? "Manual" : "Otomatis",
        labelPresensi(r),
        r.metode === "manual" ? clean(r.alasan) || "-" : r.dalam_radius ? "Di area kantor" : "Di luar area",
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 27 },
        2: { cellWidth: 17, halign: "center" },
        3: { cellWidth: 15, halign: "center" },
        4: { cellWidth: 21, halign: "center" },
        5: { cellWidth: 30 },
        6: { cellWidth: "auto" },
      },
    });
  });
  if (bulanBulan.length === 0) doc.text("Belum ada data presensi.", MARGIN, startY + 4);
  if (opsi.bukti) {
    const items = rows
      .filter((r) => r.bukti_file)
      .map((r) => ({
        bucket: "bukti-presensi",
        file: r.bukti_file,
        tanggal: r.tanggal,
        keterangan: `${labelPresensi(r)}${r.alasan ? ` - ${r.alasan}` : ""}`,
      }));
    lampiranBukti(doc, "Lampiran Bukti Presensi", await siapkanBukti(items, opsi.onProgress));
  }
  footer(doc);
  return doc;
}

export async function downloadPresensiPdf(profile, rows, opsi) {
  const doc = await buildPresensiPdf(profile, rows, opsi);
  doc.save(`riwayat-presensi_${safeName(profile?.nama_lengkap)}_${format(new Date(), "yyyy-MM-dd")}.pdf`);
}

// ---------------- Kegiatan ----------------
export async function buildKegiatanPdf(profile, rows, opsi = {}) {
  const { doc, autoTable, logo } = await newDoc();
  const ambilTgl = (r) => r.tanggal || r.created_at;
  const bulanBulan = kelompokkan(rows, ambilTgl);
  const adaJudul = rows.some((r) => clean(r.judul));
  const hariAda = (rs) => new Set(rs.map((r) => String(ambilTgl(r)).slice(0, 10))).size;

  const startY = header(
    doc,
    logo,
    "Riwayat Kegiatan",
    profile,
    `Total ${rows.length} kegiatan pada ${hariAda(rows)} hari${bulanBulan.length ? `; periode ${rangkumPeriode(bulanBulan.map(([k]) => k))} (${bulanBulan.length} bulan)` : ""}.`,
  );

  bulanBulan.forEach(([kunci, rs], i) => {
    bagianBulan(doc, autoTable, {
      kunci,
      pertama: i === 0,
      yAwal: startY,
      ringkasan: `${rs.length} kegiatan pada ${hariAda(rs)} hari.`,
      head: [adaJudul ? ["No", "Tanggal", "Judul", "Uraian Kegiatan"] : ["No", "Tanggal", "Uraian Kegiatan"]],
      body: rs.map((r, n) => [
        n + 1,
        tgl(ambilTgl(r)),
        ...(adaJudul ? [clean(r.judul) || "-"] : []),
        clean(r.uraian) || "-",
      ]),
      gayaTambahan: { styles: { ...gayaTabel.styles, valign: "top" } },
      columnStyles: adaJudul
        ? { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 27 }, 2: { cellWidth: 40 }, 3: { cellWidth: "auto" } }
        : { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 27 }, 2: { cellWidth: "auto" } },
    });
  });
  if (bulanBulan.length === 0) doc.text("Belum ada data kegiatan.", MARGIN, startY + 4);
  if (opsi.bukti) {
    const items = rows
      .filter((r) => r.bukti_file)
      .map((r) => ({
        bucket: "bukti-kegiatan",
        file: r.bukti_file,
        tanggal: ambilTgl(r),
        keterangan: clean(r.judul) || clean(r.uraian),
      }));
    lampiranBukti(doc, "Lampiran Bukti Kegiatan", await siapkanBukti(items, opsi.onProgress));
  }
  footer(doc);
  return doc;
}

export async function downloadKegiatanPdf(profile, rows, opsi) {
  const doc = await buildKegiatanPdf(profile, rows, opsi);
  doc.save(`riwayat-kegiatan_${safeName(profile?.nama_lengkap)}_${format(new Date(), "yyyy-MM-dd")}.pdf`);
}

// ---------------- Arsip peserta ----------------
// Daftar peserta pada halaman Arsip (sesuai filter yang sedang dipilih).
// info: { tahun, status, instansi, cari } berupa teks yang menjelaskan filter.
export async function buildArsipPdf(rows, info = {}) {
  const { doc, autoTable, logo } = await newDoc();
  const aktif = rows.filter((p) => (p.status_akun || "aktif") !== "selesai").length;
  const startY = header(
    doc,
    logo,
    "Arsip Peserta PKL",
    null,
    `${rows.length} peserta (${aktif} aktif, ${rows.length - aktif} selesai).`,
    [
      ["Tahun", clean(info.tahun) || "Semua tahun"],
      ["Status", clean(info.status) || "Semua"],
      ["Instansi", clean(info.instansi) || "Semua instansi"],
      ...(info.cari ? [["Pencarian", clean(info.cari)]] : []),
      ["Dicetak", format(new Date(), "dd MMMM yyyy, HH:mm", { locale: localeId })],
    ],
  );
  if (rows.length === 0) {
    doc.text("Tidak ada peserta pada filter ini.", MARGIN, startY + 4);
  } else {
    autoTable(doc, {
      ...gayaTabel,
      styles: { ...gayaTabel.styles, fontSize: 10, valign: "top" },
      startY,
      head: [["No", "Nama", "No. Induk", "Jenis", "Asal Instansi", "Periode PKL", "Status"]],
      body: rows.map((p, n) => [
        n + 1,
        clean(p.nama_lengkap) || "-",
        clean(p.nomor_induk) || "-",
        clean(p.jenis_peserta) || "-",
        clean(p.asal_instansi) || "-",
        clean(teksPeriode(p.periode_mulai, p.periode_selesai)),
        (p.status_akun || "aktif") === "selesai" ? "Selesai" : "Aktif",
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: "auto" },
        2: { cellWidth: 26, halign: "center" },
        3: { cellWidth: 20, halign: "center" },
        4: { cellWidth: 32 },
        5: { cellWidth: 36 },
        6: { cellWidth: 17, halign: "center" },
      },
    });
  }
  footer(doc);
  return doc;
}

export async function downloadArsipPdf(rows, info) {
  const doc = await buildArsipPdf(rows, info);
  doc.save(`arsip-peserta-pkl_${safeName(info?.tahun || "semua-tahun")}_${format(new Date(), "yyyy-MM-dd")}.pdf`);
}

// ---------------- Statistik peserta ----------------
// Kalender kehadiran per bulan (A4 mendatar): satu halaman atau lebih per bulan.
// laporan: [{ year, month, label, data: { daftar, ringkasan } }]
const WARNA_STATUS_PDF = { hadir: [46, 125, 50], izin: [178, 106, 0], sakit: [3, 105, 161], alfa: [211, 47, 47] };
const HURUF_PDF = { hadir: "H", izin: "I", sakit: "S", alfa: "A" };

export async function buildStatistikPdf(laporan) {
  const [{ jsPDF }, autoTableModule, logo] = await Promise.all([import("jspdf"), import("jspdf-autotable"), muatLogo()]);
  const autoTable = autoTableModule.default || autoTableModule.autoTable;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const M = 10;
  const dicetak = format(new Date(), "dd MMMM yyyy, HH:mm", { locale: localeId });

  laporan.forEach((bln, idx) => {
    if (idx > 0) doc.addPage();
    const { daftar, ringkasan } = bln.data;
    if (logo) {
      try {
        doc.addImage(logo, "PNG", M, 8, 16, 16);
      } catch {
        /* lewati logo bila tidak terbaca */
      }
    }
    doc.setTextColor(0, 0, 0);
    doc.setFont(FONT, "bold");
    doc.setFontSize(12);
    doc.text("PEMERINTAH KABUPATEN MAJALENGKA - DINAS SOSIAL", M + 20, 13);
    doc.setFontSize(14);
    doc.text(`STATISTIK KEHADIRAN PESERTA PKL - ${clean(bln.label).toUpperCase()}`, M + 20, 20);
    doc.setFont(FONT, "normal");
    doc.setFontSize(10);
    doc.text(
      `${ringkasan.totalPeserta} peserta  |  Rata-rata kehadiran ${ringkasan.rataKehadiran}%  |  ${ringkasan.kegiatanTotal} kegiatan  |  Dicetak ${dicetak}`,
      M + 20,
      25.5,
    );
    doc.setLineWidth(0.5);
    doc.line(M, 28, 297 - M, 28);
    doc.setFontSize(8.5);
    doc.text("Keterangan: H = Hadir, I = Izin, S = Sakit, A = Alfa, abu-abu = Libur (Sabtu/Minggu/libur nasional), kotak tebal = awal PKL.", M, 32.5);

    if (daftar.length === 0) {
      doc.setFontSize(11);
      doc.text("Belum ada peserta pada bulan ini.", M, 42);
      return;
    }
    const jumlahHari = new Date(bln.year, bln.month + 1, 0).getDate();
    const kal = daftar[0].kalender;
    const inisial = Array.from({ length: jumlahHari }, (_, n) => "MSSRKJS"[new Date(bln.year, bln.month, n + 1).getDay()]);
    const awalHari = 3; // kolom No, Nama, Instansi
    autoTable(doc, {
      theme: "grid",
      startY: 35,
      margin: { left: M, right: M, top: 12, bottom: 14 },
      styles: { font: FONT, fontSize: 7.5, cellPadding: 0.8, lineColor: [0, 0, 0], lineWidth: 0.15, textColor: [0, 0, 0], valign: "middle", overflow: "ellipsize" },
      headStyles: { fillColor: [226, 226, 226], textColor: [0, 0, 0], halign: "center", fontStyle: "bold", fontSize: 7 },
      head: [
        [
          { content: "No", rowSpan: 2 },
          { content: "Nama", rowSpan: 2 },
          { content: "Asal Instansi", rowSpan: 2 },
          ...inisial.map((h) => ({ content: h })),
          { content: "Hadir", rowSpan: 2 },
          { content: "Izin", rowSpan: 2 },
          { content: "Sakit", rowSpan: 2 },
          { content: "Alfa", rowSpan: 2 },
          { content: "%", rowSpan: 2 },
        ],
        kal.map((_, n) => ({ content: String(n + 1) })),
      ],
      body: daftar.map((p, i) => [
        i + 1,
        clean(p.nama_lengkap) || "-",
        clean(p.asal_instansi) || "-",
        ...p.kalender.map((k) => (k.jenis === "status" ? HURUF_PDF[k.status] : k.awalPkl ? "M" : "")),
        p.hadir,
        p.izin,
        p.sakit,
        p.tidakHadir,
        p.hariKerja > 0 ? `${p.persen}%` : "-",
      ]),
      columnStyles: {
        0: { cellWidth: 7, halign: "center" },
        1: { cellWidth: 38 },
        2: { cellWidth: 36 },
        ...Object.fromEntries(Array.from({ length: jumlahHari }, (_, n) => [awalHari + n, { cellWidth: 4.5, halign: "center", fontSize: 6.5 }])),
        [awalHari + jumlahHari]: { cellWidth: 9, halign: "center" },
        [awalHari + jumlahHari + 1]: { cellWidth: 8, halign: "center" },
        [awalHari + jumlahHari + 2]: { cellWidth: 8, halign: "center" },
        [awalHari + jumlahHari + 3]: { cellWidth: 8, halign: "center" },
        [awalHari + jumlahHari + 4]: { cellWidth: 10, halign: "center" },
      },
      didParseCell: (d) => {
        const k = d.column.index - awalHari;
        if (k < 0 || k >= jumlahHari) return;
        if (d.section === "head") {
          const dow = new Date(bln.year, bln.month, k + 1).getDay();
          if (dow === 0 || dow === 6 || kal[k]?.jenis === "libur") d.cell.styles.textColor = [198, 40, 40];
          return;
        }
        if (d.section !== "body") return;
        const sel = daftar[d.row.index]?.kalender[k];
        if (!sel) return;
        if (sel.jenis === "status") {
          d.cell.styles.fillColor = WARNA_STATUS_PDF[sel.status];
          d.cell.styles.textColor = [255, 255, 255];
          d.cell.styles.fontStyle = "bold";
        } else if (sel.jenis === "libur") {
          d.cell.styles.fillColor = [209, 213, 219];
        }
        if (sel.awalPkl) {
          d.cell.styles.lineWidth = 0.7;
          d.cell.styles.lineColor = [12, 45, 72];
          d.cell.styles.fontStyle = "bold";
        }
      },
    });
  });

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont(FONT, "normal");
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    doc.setLineWidth(0.2);
    doc.line(M, 200, 297 - M, 200);
    doc.text(`${MEREK.nama} - ${MEREK.instansi}`, M, 205);
    doc.text(`Halaman ${i} dari ${total}`, 297 - M, 205, { align: "right" });
  }
  return doc;
}

export async function downloadStatistikPdf(laporan) {
  const doc = await buildStatistikPdf(laporan);
  const kunci = (b) => `${b.year}-${String(b.month + 1).padStart(2, "0")}`;
  const a = laporan[0];
  const z = laporan[laporan.length - 1];
  doc.save(`statistik-peserta-pkl_${laporan.length === 1 ? kunci(a) : `${kunci(a)}_sd_${kunci(z)}`}.pdf`);
}
