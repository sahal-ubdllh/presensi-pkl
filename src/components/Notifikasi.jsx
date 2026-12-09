import { useEffect, useState } from "react";
import { Toaster } from "react-hot-toast";
import { FONT, TINTA, WARNA } from "../utils/tema";

// Satu tempat untuk gaya semua notifikasi (toast) di aplikasi.
// Kartu putih dengan garis aksen berwarna di kiri: hijau (berhasil),
// merah (gagal), biru (memproses). Di layar lebar muncul di kanan bawah,
// di ponsel di tengah bawah dan dinaikkan agar tidak menutupi menu bawah.
const KARTU = {
  ...FONT,
  background: "#ffffff",
  color: TINTA,
  border: "1px solid #e2e8f0",
  borderLeftWidth: "5px",
  borderRadius: "14px",
  padding: "12px 16px",
  fontSize: "14.5px",
  fontWeight: 500,
  lineHeight: 1.45,
  maxWidth: "min(92vw, 380px)",
  boxShadow: "0 12px 32px rgba(12,45,72,.16), 0 2px 6px rgba(12,45,72,.08)",
};

function useLayarLebar() {
  const [lebar, setLebar] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const ubah = (e) => setLebar(e.matches);
    mq.addEventListener("change", ubah);
    return () => mq.removeEventListener("change", ubah);
  }, []);
  return lebar;
}

export default function Notifikasi() {
  const lebar = useLayarLebar();
  return (
    <Toaster
      position={lebar ? "bottom-right" : "bottom-center"}
      containerStyle={lebar ? { bottom: 24, right: 24 } : { bottom: 88 }}
      toastOptions={{
        duration: 3200,
        style: { ...KARTU, borderLeftColor: WARNA.biru },
        success: {
          duration: 2800,
          style: { ...KARTU, borderLeftColor: WARNA.hijau },
          iconTheme: { primary: WARNA.hijau, secondary: "#ffffff" },
        },
        error: {
          duration: 5000,
          style: { ...KARTU, borderLeftColor: WARNA.merah },
          iconTheme: { primary: WARNA.merah, secondary: "#ffffff" },
        },
        loading: {
          style: { ...KARTU, borderLeftColor: WARNA.biru },
          iconTheme: { primary: WARNA.biru, secondary: "#e0f2fe" },
        },
      }}
    />
  );
}