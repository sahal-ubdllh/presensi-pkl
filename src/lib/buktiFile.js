import { supabase } from "./supabase";

// Bucket bukti bersifat private. Nilai yang tersimpan di database bisa berupa
// link publik lama (".../object/public/<bucket>/<path>") atau path saja,
// jadi path diambil lalu dibuatkan link sementara bertanda tangan.
const BERLAKU_DETIK = 60 * 60;

export function ambilPath(bucket, tersimpan) {
  if (!tersimpan) return null;
  const s = String(tersimpan);
  const m = s.match(new RegExp(`/object/(?:public|sign|authenticated)/${bucket}/([^?]+)`));
  if (m) return decodeURIComponent(m[1]);
  return s.startsWith("http") ? null : s;
}

export async function buatLinkBukti(bucket, tersimpan) {
  const path = ambilPath(bucket, tersimpan);
  if (!path) throw new Error("Lokasi file tidak dikenali");
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, BERLAKU_DETIK);
  if (error) throw error;
  return data.signedUrl;
}

// Untuk tombol "lihat file": tab dibuka dulu (agar tidak diblokir browser), lalu diarahkan.
export async function bukaBukti(bucket, tersimpan) {
  const tab = window.open("", "_blank");
  try {
    const url = await buatLinkBukti(bucket, tersimpan);
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.href = url;
    }
  } catch (err) {
    if (tab) tab.close();
    throw err;
  }
}
