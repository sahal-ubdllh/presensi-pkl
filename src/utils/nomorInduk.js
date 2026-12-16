// Nomor induk peserta: NIS (siswa) atau NIM/NPM (mahasiswa).
export const POLA_NOMOR_INDUK = /^[0-9A-Za-z./-]{3,30}$/;

export function labelNomorInduk(jenis, panjang = false) {
  if (jenis === "Siswa") return panjang ? "NIS (Nomor Induk Siswa)" : "NIS";
  return panjang ? "NIM/NPM (Nomor Induk Mahasiswa)" : "NIM/NPM";
}
