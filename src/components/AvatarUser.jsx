import { useState } from "react";

// Foto profil bulat. Bila belum ada foto (atau gagal dimuat), tampil huruf pertama nama.
export default function AvatarUser({ nama, foto, ukuran = "h-10 w-10", teks = "text-sm", className = "" }) {
  const [gagal, setGagal] = useState(false);
  const tampilFoto = foto && !gagal;
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary-100 to-primary-200 font-bold text-primary-800 ${ukuran} ${teks} ${className}`}
    >
      {tampilFoto ? (
        <img
          src={foto}
          alt={nama ? `Foto ${nama}` : "Foto profil"}
          loading="lazy"
          onError={() => setGagal(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        nama?.charAt(0)?.toUpperCase() || "U"
      )}
    </span>
  );
}
