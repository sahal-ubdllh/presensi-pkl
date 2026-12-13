import { useCallback, useEffect, useRef, useState } from "react";
import { callAdminUsers } from "./adminUsers";

const FORMAT = /^\S+@\S+\.\S+$/;
const DIAM = { status: "diam", pesan: "" };

// Memeriksa email selagi admin mengetik: format dulu (langsung), lalu ke server
// setelah berhenti mengetik ±0,5 detik. Pemeriksaan dilakukan dari event handler
// (bukan effect), jadi tidak ada setState sinkron di dalam effect.
//   status: diam | memeriksa | ok | salah | dipakai | galat
export function useCekEmail() {
  const [hasil, setHasil] = useState(DIAM);
  const timer = useRef(null);
  const urut = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const periksa = useCallback((nilai, kecualiId = null) => {
    clearTimeout(timer.current);
    const surel = String(nilai || "").trim().toLowerCase();
    const nomor = ++urut.current;
    if (!surel) return setHasil(DIAM);
    if (!FORMAT.test(surel)) {
      return setHasil({
        status: "salah",
        pesan: "Format email belum benar. Contoh: nama@email.com",
      });
    }
    setHasil({ status: "memeriksa", pesan: "Memeriksa email..." });
    timer.current = setTimeout(async () => {
      try {
        const r = await callAdminUsers({ action: "cek_email", email: surel, exclude_id: kecualiId });
        if (nomor !== urut.current) return; // hasil basi (sudah mengetik lagi)
        setHasil(
          r?.tersedia
            ? { status: "ok", pesan: "Email belum dipakai." }
            : { status: "dipakai", pesan: "Email sudah dipakai akun lain." },
        );
      } catch {
        if (nomor !== urut.current) return;
        setHasil({
          status: "galat",
          pesan: "Belum bisa memeriksa email. Akan diperiksa lagi saat disimpan.",
        });
      }
    }, 500);
  }, []);

  const atur = useCallback(() => {
    clearTimeout(timer.current);
    urut.current += 1;
    setHasil(DIAM);
  }, []);

  // Email tidak boleh disimpan bila format salah, sudah dipakai, atau masih diperiksa
  const terblokir = ["salah", "dipakai", "memeriksa"].includes(hasil.status);
  return { hasil, periksa, atur, terblokir };
}

// Kelas bingkai merah untuk kolom email yang bermasalah
export const bingkaiEmail = (hasil) =>
  hasil?.status === "dipakai" || hasil?.status === "salah"
    ? "!border-red-400 focus:!border-red-500 focus:!ring-red-500/15"
    : "";
