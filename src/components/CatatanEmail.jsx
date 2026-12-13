import { CircleAlert, Check, Loader2 } from "lucide-react";

// Pesan kecil di bawah kolom email (hasil dari useCekEmail)
export default function CatatanEmail({ hasil, id }) {
  if (!hasil || hasil.status === "diam") return null;
  const peta = {
    memeriksa: ["text-slate-500", Loader2, "animate-spin"],
    ok: ["text-green-700", Check, ""],
    salah: ["text-red-700", CircleAlert, ""],
    dipakai: ["text-red-700", CircleAlert, ""],
    galat: ["text-amber-700", CircleAlert, ""],
  };
  const [warna, Ikon, anim] = peta[hasil.status];
  return (
    <p
      id={id}
      role={hasil.status === "dipakai" || hasil.status === "salah" ? "alert" : "status"}
      className={`mt-1.5 flex items-center gap-1.5 text-[13px] font-medium ${warna}`}
    >
      <Ikon size={15} strokeWidth={2.2} className={anim} aria-hidden="true" />
      {hasil.pesan}
    </p>
  );
}
