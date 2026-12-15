import { CircleAlert, Check, Loader2 } from "lucide-react";

const tgl = (t) =>
  new Date(`${t}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
const rentang = (r) => (r.dari === r.sampai ? tgl(r.dari) : `${tgl(r.dari)} - ${tgl(r.sampai)}`);

// Keterangan sisa kuota peserta di bawah kolom tanggal (hasil dari useCekKuota)
export default function CatatanKuota({ hasil, id, className = "" }) {
  if (!hasil || hasil.status === "diam") return null;

  let warna = "text-green-700";
  let Ikon = Check;
  let anim = "";
  let teks;
  let peran = "status";

  if (hasil.status === "memeriksa") {
    warna = "text-slate-500";
    Ikon = Loader2;
    anim = "animate-spin";
    teks = "Memeriksa kuota...";
  } else if (hasil.status === "galat") {
    warna = "text-amber-700";
    Ikon = CircleAlert;
    teks = "Belum bisa memeriksa kuota. Akan diperiksa lagi saat disimpan.";
  } else if (hasil.status === "penuh") {
    warna = "text-red-700";
    Ikon = CircleAlert;
    peran = "alert";
    const daftar = (hasil.penuh || []).slice(0, 3).map(rentang).join(", ");
    const lebih = (hasil.penuh || []).length > 3 ? ", dan lainnya" : "";
    teks = `Kuota penuh (${hasil.maks} dari ${hasil.maks} peserta) pada ${daftar}${lebih}. Pilih tanggal lain.`;
  } else {
    if (hasil.sisa <= 3) warna = "text-amber-700";
    teks = `Sisa kuota ${hasil.sisa} dari ${hasil.maks} peserta pada periode ini.`;
  }

  return (
    <p
      id={id}
      role={peran}
      className={`flex items-start gap-1.5 text-[13px] font-medium ${warna} ${className}`}
    >
      <Ikon size={15} strokeWidth={2.2} className={`mt-px shrink-0 ${anim}`} aria-hidden="true" />
      <span>{teks}</span>
    </p>
  );
}
