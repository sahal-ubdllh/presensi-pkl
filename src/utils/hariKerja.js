// Presensi hanya Senin-Jumat menurut waktu WIB.
export const akhirPekanWIB = () => {
  const hari = new Date().toLocaleDateString("en-US", { weekday: "short", timeZone: "Asia/Jakarta" });
  return hari === "Sat" || hari === "Sun";
};
export const PESAN_AKHIR_PEKAN = "Presensi hanya dapat dilakukan pada hari kerja (Senin-Jumat).";
