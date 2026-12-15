import { useCallback, useEffect, useRef, useState } from "react";
import { callAdminUsers } from "./adminUsers";

const DIAM = { status: "diam" };

// Memeriksa kuota peserta PKL (maksimal per hari) untuk periode yang sedang diisi.
// Dipanggil dari event handler (bukan effect): setelah admin berhenti mengubah tanggal ±0,5 detik.
//   status: diam | memeriksa | ok | penuh | galat
//   `kecualiId`: akun yang sedang diedit periodenya (tidak dihitung dua kali)
export function useCekKuota() {
  const [hasil, setHasil] = useState(DIAM);
  const timer = useRef(null);
  const urut = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const periksa = useCallback((mulai, selesai, kecualiId = null) => {
    clearTimeout(timer.current);
    const nomor = ++urut.current;
    if (!mulai || !selesai || selesai < mulai) return setHasil(DIAM);
    setHasil({ status: "memeriksa" });
    timer.current = setTimeout(async () => {
      try {
        const r = await callAdminUsers({
          action: "cek_kuota",
          periode_mulai: mulai,
          periode_selesai: selesai,
          exclude_id: kecualiId || undefined,
        });
        if (nomor !== urut.current) return; // hasil basi (tanggal sudah diubah lagi)
        setHasil({ ...r, status: r?.tersedia ? "ok" : "penuh" });
      } catch {
        if (nomor !== urut.current) return;
        setHasil({ status: "galat" });
      }
    }, 500);
  }, []);

  const atur = useCallback(() => {
    clearTimeout(timer.current);
    urut.current += 1;
    setHasil(DIAM);
  }, []);

  // Tidak bisa disimpan bila kuota penuh atau masih diperiksa. Bila server gagal dihubungi (galat),
  // tombol tetap aktif: server akan memeriksa lagi dan menolak bila memang penuh.
  const terblokir = hasil.status === "penuh" || hasil.status === "memeriksa";
  return { hasil, periksa, atur, terblokir };
}
