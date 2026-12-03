// Menyiapkan gambar bukti untuk disematkan ke PDF.
// Setiap gambar diunduh lewat akun yang sedang login (aturan akses bucket tetap
// berlaku), diperkecil di browser, lalu diubah ke JPEG kualitas sedang supaya
// ukuran PDF tetap kecil (sekitar 60-120 KB per foto).
import { supabase } from "../lib/supabase";
import { ambilPath } from "../lib/buktiFile";

export const MAKS_BUKTI = 40; // batas per PDF agar memori browser HP aman
const SISI_MAKS = 800; // px, sisi terpanjang
const KUALITAS = 0.65;
const PARALEL = 4;

const ADALAH_GAMBAR = /\.(jpg|jpeg|png|webp|gif)$/i;

async function kecilkan(blob) {
  const bmp = await createImageBitmap(blob);
  const skala = Math.min(1, SISI_MAKS / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * skala));
  const h = Math.max(1, Math.round(bmp.height * skala));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff"; // PNG transparan menjadi latar putih
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return { data: canvas.toDataURL("image/jpeg", KUALITAS), w, h };
}

async function siapkanSatu(item) {
  const path = ambilPath(item.bucket, item.file);
  const nama = path ? path.split("/").pop() : "";
  const dasar = { tanggal: item.tanggal, keterangan: item.keterangan, nama, gambar: null };
  if (!path || !ADALAH_GAMBAR.test(path)) return dasar; // dokumen: hanya dicantumkan namanya
  try {
    const { data, error } = await supabase.storage.from(item.bucket).download(path);
    if (error) throw error;
    return { ...dasar, gambar: await kecilkan(data) };
  } catch {
    return dasar; // gagal dimuat: PDF tetap jadi
  }
}

// items: [{ bucket, file, tanggal, keterangan }]
export async function siapkanBukti(items, onProgress) {
  const dipakai = items.slice(0, MAKS_BUKTI);
  const hasil = new Array(dipakai.length);
  let berikut = 0;
  let selesai = 0;
  onProgress?.(0, dipakai.length);
  const pekerja = Array.from({ length: Math.min(PARALEL, dipakai.length) }, async () => {
    while (berikut < dipakai.length) {
      const i = berikut++;
      hasil[i] = await siapkanSatu(dipakai[i]);
      onProgress?.(++selesai, dipakai.length);
    }
  });
  await Promise.all(pekerja);
  return { daftar: hasil, dilewati: Math.max(0, items.length - dipakai.length) };
}
