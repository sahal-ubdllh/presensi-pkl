/* eslint-disable react-hooks/set-state-in-effect */
import AvatarUser from "../components/AvatarUser";
import { useState, useEffect, useCallback, useMemo } from "react";
import { Search, ChevronLeft, ChevronRight, LayoutGrid, Table as IkonTabel, CalendarSearch } from "lucide-react";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { supabase } from "../lib/supabase";
import { hitungStatistik, rentangBulan } from "../utils/statistikPeserta";
import toast from "react-hot-toast";
import DashboardLayout from "../components/DashboardLayout";
import CekKuotaModal from "../components/CekKuotaModal";
import UnduhStatistik from "../components/UnduhStatistik";
import { FONT, TINTA, WARNA, LATAR_KONTUR, PITA_LOGO, INPUT_CLS } from "../utils/tema";

// Ambil semua baris (Supabase membatasi 1000 baris per permintaan)
const fetchAll = async (buildQuery) => {
  const rows = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await buildQuery().range(from, from + size - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < size) break;
  }
  return rows;
};

const warna = (persen) =>
  persen >= 80 ? WARNA.hijau : persen >= 60 ? WARNA.ochre : WARNA.merah;

// Warna dan nama status harian pada tampilan Tabel (selaras dengan kartu: izin kuning, sakit biru)
const STATUS_HARI = {
  hadir: { label: "Hadir", warna: WARNA.hijau },
  alfa: { label: "Alfa", warna: WARNA.merah },
  sakit: { label: "Sakit", warna: WARNA.biru },
  izin: { label: "Izin", warna: WARNA.ochre },
};

// Kunci baru (v2) agar semua pengguna mulai dari tampilan Tabel sebagai tampilan utama
const KUNCI_TAMPILAN = "sigap.statistik.tampilan.v2";
const bacaTampilan = () => {
  try {
    return localStorage.getItem(KUNCI_TAMPILAN) === "kartu" ? "kartu" : "tabel";
  } catch {
    return "tabel";
  }
};

export default function StatistikPeserta() {
  const sekarang = new Date();
  const [bulan, setBulan] = useState({ year: sekarang.getFullYear(), month: sekarang.getMonth() });
  const [data, setData] = useState(null);
  const [cekKuotaBuka, setCekKuotaBuka] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cari, setCari] = useState("");
  const [urut, setUrut] = useState("nama");
  const [tampilan, setTampilan] = useState(bacaTampilan); // "tabel" (utama) | "kartu"
  const ubahTampilan = (nilai) => {
    setTampilan(nilai);
    try {
      localStorage.setItem(KUNCI_TAMPILAN, nilai);
    } catch {
      /* penyimpanan tidak tersedia: abaikan */
    }
  };

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const { awal, akhir } = rentangBulan(bulan.year, bulan.month);
      const [peserta, presensi, kegiatan] = await Promise.all([
        fetchAll(() =>
          supabase
            .from("users")
            .select("id, nama_lengkap, asal_instansi, jenis_peserta, foto_profil, periode_mulai")
            .eq("role", "peserta")
            .or("status_akun.is.null,status_akun.eq.aktif") // hanya peserta yang masih aktif
            .order("nama_lengkap"),
        ),
        // Seluruh riwayat sampai akhir bulan: dibutuhkan untuk mengetahui presensi pertama tiap peserta
        fetchAll(() =>
          supabase
            .from("presensi")
            .select("user_id, tanggal, status")
            .eq("jenis", "masuk")
            .lte("tanggal", akhir)
            .order("tanggal", { ascending: true })
            .order("user_id", { ascending: true }),
        ),
        fetchAll(() =>
          supabase
            .from("kegiatan")
            .select("user_id, status, tanggal")
            .neq("status", "draft")
            .gte("tanggal", awal)
            .lte("tanggal", akhir),
        ),
      ]);
      setData(
        hitungStatistik({ peserta, presensi, kegiatan, year: bulan.year, month: bulan.month, today: new Date() }),
      );
    } catch (err) {
      console.error(err);
      toast.error("Gagal memuat statistik: " + (err.message || ""));
    } finally {
      setLoading(false);
    }
  }, [bulan]);

  useEffect(() => {
    muat();
  }, [muat]);

  const geser = (delta) =>
    setBulan(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  const bulanIni = bulan.year === sekarang.getFullYear() && bulan.month === sekarang.getMonth();
  const label = format(new Date(bulan.year, bulan.month, 1), "MMMM yyyy", { locale: localeId });

  const daftar = useMemo(() => {
    if (!data) return [];
    const q = cari.trim().toLowerCase();
    const hasil = data.daftar.filter(
      (p) =>
        !q ||
        (p.nama_lengkap || "").toLowerCase().includes(q) ||
        (p.asal_instansi || "").toLowerCase().includes(q),
    );
    if (urut === "terendah") hasil.sort((a, b) => a.persen - b.persen || (a.nama_lengkap || "").localeCompare(b.nama_lengkap || ""));
    return hasil;
  }, [data, cari, urut]);

  const ringkasan = data
    ? [
        ["Peserta aktif", data.ringkasan.totalPeserta],
        ["Rata-rata hadir", `${data.ringkasan.rataKehadiran}%`],
        ["Kegiatan bulan ini", data.ringkasan.kegiatanTotal],
      ]
    : [];

  return (
    <DashboardLayout className="bg-[#f0f9ff]">
      <div style={{ ...FONT, color: TINTA }}>
        <header style={LATAR_KONTUR} className="relative pb-12 pt-10">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ backgroundImage: PITA_LOGO }} />
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 sm:px-8 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="inline-block rounded-full bg-white/80 px-3 py-1 font-mono text-xs font-medium tracking-wide text-primary-700 ring-1 ring-primary-100">Sigap</p>
              <h1 className="mt-1.5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                Statistik peserta
              </h1>
              <p className="mt-2 text-[15px] text-[#0c2d48]/70">
                Kehadiran dan kegiatan tiap peserta PKL.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCekKuotaBuka(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-primary-700 ring-1 ring-primary-200 transition hover:bg-primary-50"
                >
                  <CalendarSearch className="h-4 w-4" />
                  Cek kuota PKL
                </button>
                <UnduhStatistik bulan={bulan} />
              </div>
            </div>

            {/* Pemilih bulan */}
            <div className="flex w-full items-center justify-between rounded-lg border border-[#0c2d48]/15 bg-white/80 p-1 backdrop-blur-sm md:w-64">
              <button
                onClick={() => geser(-1)}
                className="rounded-md p-2 text-[#0c2d48]/70 hover:bg-[#0c2d48]/10"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="text-sm font-semibold capitalize">{label}</span>
              <button
                onClick={() => geser(1)}
                disabled={bulanIni}
                className="rounded-md p-2 text-[#0c2d48]/70 hover:bg-[#0c2d48]/10 disabled:opacity-30 disabled:hover:bg-transparent"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-5 pb-28 pt-6 sm:px-8">
          {loading || !data ? (
            <div className="flex justify-center py-20">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#0369a1] border-t-transparent" />
            </div>
          ) : (
            <>
              {/* Ringkasan */}
              <dl className="grid grid-cols-3 divide-x divide-[#0c2d48]/10 rounded-2xl border border-primary-100 bg-white shadow-kartu py-5">
                {ringkasan.map(([label, nilai]) => (
                  <div key={label} className="px-5">
                    <dd className="font-mono text-3xl font-semibold tabular-nums leading-none sm:text-4xl">
                      {nilai}
                    </dd>
                    <dt className="mt-2 text-xs text-[#0c2d48]/65">{label}</dt>
                  </div>
                ))}
              </dl>
              <p className="mt-2.5 text-xs leading-relaxed text-[#0c2d48]/55">
                Hanya peserta yang masih aktif. Hari kerja (Senin-Jumat) dihitung sejak presensi pertama
                tiap peserta; libur nasional tidak dikurangi. Presensi manual yang belum disetujui belum
                dihitung hadir.
              </p>

              {/* Cari & urut */}
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0c2d48]/40" />
                  <input
                    value={cari}
                    onChange={(e) => setCari(e.target.value)}
                    placeholder="Cari nama atau instansi..."
                    className={`${INPUT_CLS} h-11 pl-10 text-sm`}
                  />
                </div>
                <select
                  value={urut}
                  onChange={(e) => setUrut(e.target.value)}
                  className={`${INPUT_CLS} h-11 text-sm sm:w-56`}
                >
                  <option value="nama">Urut nama</option>
                  <option value="terendah">Kehadiran terendah</option>
                </select>
                <div
                  role="group"
                  aria-label="Tampilan daftar"
                  className="grid h-11 grid-cols-2 gap-1 rounded-xl bg-primary-50 p-1 ring-1 ring-primary-100 sm:w-48"
                >
                  {[
                    ["tabel", "Tabel", IkonTabel],
                    ["kartu", "Kartu", LayoutGrid],
                  ].map(([nilai, nama, Ikon]) => (
                    <button
                      key={nilai}
                      type="button"
                      onClick={() => ubahTampilan(nilai)}
                      aria-pressed={tampilan === nilai}
                      className={`flex items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition ${
                        tampilan === nilai
                          ? "bg-primary-700 text-white shadow-[0_4px_12px_rgba(3,105,161,0.3)]"
                          : "text-primary-800 hover:bg-white"
                      }`}
                    >
                      <Ikon className="h-4 w-4" aria-hidden="true" />
                      {nama}
                    </button>
                  ))}
                </div>
              </div>

              {/* Daftar peserta */}
              {daftar.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-[#0c2d48]/25 bg-white/60 px-6 py-12 text-center text-sm text-[#0c2d48]/65">
                  {data.daftar.length === 0 ? "Belum ada peserta" : "Peserta tidak ditemukan"}
                </div>
              ) : tampilan === "tabel" ? (
                <TabelRekap daftar={daftar} />
              ) : (
                <div className="mt-4 grid gap-3 lg:grid-cols-2">
                  {daftar.map((p) => {
                    const w = warna(p.persen);
                    return (
                      <article
                        key={p.id}
                        className="rounded-2xl border border-primary-100 bg-white shadow-kartu p-4 sm:p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <AvatarUser nama={p.nama_lengkap} foto={p.foto_profil} />
                            <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{p.nama_lengkap || "-"}</p>
                            <p className="mt-0.5 truncate text-xs text-[#0c2d48]/60">
                              {[p.jenis_peserta, p.asal_instansi].filter(Boolean).join(" · ") || "-"}
                            </p>
                            </div>
                          </div>
                          {p.belumMulai ? (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[#0c2d48]/[0.07] px-2.5 py-1 text-[11px] font-semibold text-[#0c2d48]/60">
                              Belum mulai
                            </span>
                          ) : (
                            <span
                              className="shrink-0 font-mono text-2xl font-semibold tabular-nums leading-none"
                              style={{ color: w }}
                            >
                              {p.persen}%
                            </span>
                          )}
                        </div>

                        <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-[#0c2d48]/10">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${p.persen}%`, backgroundColor: w }}
                          />
                        </div>
                        <p className="mt-1.5 text-[11px] text-[#0c2d48]/55">
                          {p.mulai
                            ? `Mulai presensi ${format(new Date(p.mulai), "dd MMM yyyy", { locale: localeId })}${
                                p.belumMulai
                                  ? " (setelah bulan ini)"
                                  : ` · ${p.hariKerja} hari kerja${p.terlambat > 0 ? ` · ${p.terlambat}x terlambat` : ""}`
                              }`
                            : "Belum pernah presensi"}
                        </p>

                        <dl className="mt-4 grid grid-cols-4 divide-x divide-[#0c2d48]/10 border-y border-primary-100 py-3">
                          <Mini nilai={p.hadir} label="Hadir" warna={WARNA.tinta} awal />
                          <Mini nilai={p.izin} label="Izin" warna={WARNA.ochre} />
                          <Mini nilai={p.sakit} label="Sakit" warna={WARNA.biru} />
                          <Mini nilai={p.tidakHadir} label="Tidak hadir" warna={WARNA.merah} />
                        </dl>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#0c2d48]/60">
                          <span className="font-semibold text-[#0c2d48]">Kegiatan bulan ini: {p.kegiatan.total}</span>
                          <span className="ml-auto font-mono">
                            Terakhir hadir{" "}
                            {p.terakhir ? format(new Date(p.terakhir), "dd MMM", { locale: localeId }) : "-"}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {cekKuotaBuka && <CekKuotaModal onTutup={() => setCekKuotaBuka(false)} />}
    </DashboardLayout>
  );
}

function Mini({ nilai, label, warna: w, awal }) {
  return (
    <div className={awal ? "pr-2 text-center" : "px-2 text-center"}>
      <dd className="font-mono text-xl font-semibold tabular-nums leading-none" style={{ color: w }}>
        {nilai}
      </dd>
      <dt className="mt-1.5 text-[10px] text-[#0c2d48]/60">{label}</dt>
    </div>
  );
}

// Tampilan Tabel: satu baris per peserta, kalender penuh tanggal 1 sampai akhir bulan (sama untuk semua peserta)
function TabelRekap({ daftar }) {
  const kisi = { gridTemplateColumns: `repeat(${daftar[0]?.kalender.length ?? 31}, 1.5rem)`, width: "max-content" };
  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-kartu">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-primary-100 px-4 py-3 text-xs text-[#0c2d48]/70">
        <span className="font-semibold text-[#0c2d48]">Keterangan</span>
        {Object.values(STATUS_HARI).map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: s.warna }} />
            {s.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-3 rounded-full bg-slate-300" />
          Libur
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-3 rounded-full bg-primary-700 ring-2 ring-[#0c2d48] ring-offset-1" />
          Awal PKL
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-primary-100 text-xs text-[#0c2d48]/65">
              <th scope="col" className="w-10 px-4 py-2.5 font-semibold">No</th>
              <th scope="col" className="px-2 py-2.5 font-semibold">Nama</th>
              <th scope="col" className="px-2 py-2.5 font-semibold">
                <div className="mb-1">Kehadiran per hari</div>
                <div className="grid gap-1" style={kisi}>
                  {(daftar[0]?.kalender ?? []).map((k) => (
                    <div
                      key={k.tanggal}
                      className={`text-center font-mono text-[10px] leading-tight tabular-nums ${
                        k.hariKe === 0 || k.hariKe === 6 || k.ket ? "text-rose-600" : "text-[#0c2d48]/70"
                      }`}
                    >
                      <span className="block font-normal opacity-70">{"MSSRKJS"[k.hariKe]}</span>
                      {Number(k.tanggal.slice(8, 10))}
                    </div>
                  ))}
                </div>
              </th>
              <th scope="col" className="hidden whitespace-nowrap px-4 py-2.5 font-semibold sm:table-cell">Rekap</th>
            </tr>
          </thead>
          <tbody>
            {daftar.map((p, i) => (
              <tr key={p.id} className="border-b border-primary-50 align-top last:border-0">
                <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#0c2d48]/55">{i + 1}</td>
                <td className="min-w-[9rem] px-2 py-3">
                  <p className="font-semibold leading-snug">{p.nama_lengkap || "-"}</p>
                  <p className="mt-0.5 text-xs text-[#0c2d48]/60">
                    {[p.jenis_peserta, p.asal_instansi].filter(Boolean).join(" · ") || "-"}
                  </p>
                  {p.mulaiPkl && (
                    <p className="mt-0.5 text-xs text-[#0c2d48]/60">
                      Mulai PKL {format(new Date(`${p.mulaiPkl}T00:00:00`), "d MMM yyyy", { locale: localeId })}
                    </p>
                  )}
                  {p.hari.length > 0 && (
                    <p className="mt-1 text-xs text-[#0c2d48]/70 sm:hidden">
                      <span className="font-mono font-semibold tabular-nums" style={{ color: warna(p.persen) }}>
                        {p.persen}%
                      </span>{" "}
                      · {p.hadir} hadir dari {p.hariKerja} hari
                    </p>
                  )}
                </td>
                <td className="px-2 py-3">
                  <ul className="grid gap-1" style={kisi}>
                    {p.kalender.map((k) => {
                      const nama = format(new Date(`${k.tanggal}T00:00:00`), "EEEE, d MMM", { locale: localeId });
                      const st = k.jenis === "status" ? STATUS_HARI[k.status] : null;
                      const ket = st ? st.label : k.jenis === "libur" ? `Libur (${k.ket})` : k.jenis === "akan" ? "Belum tiba" : "Belum mulai presensi";
                      const awal = k.awalPkl ? " · Awal PKL" : "";
                      return (
                        <li
                          key={k.tanggal}
                          title={`${nama}: ${ket}${awal}`}
                          aria-label={`${nama}: ${ket}${awal}`}
                          className="flex h-6 items-center justify-center"
                        >
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[9px] font-bold text-white ${
                              k.awalPkl ? "ring-2 ring-[#0c2d48] ring-offset-1" : ""
                            } ${k.jenis === "libur" ? "bg-slate-300" : k.jenis === "status" ? "" : "bg-primary-100/70"}`}
                            style={st ? { backgroundColor: st.warna } : undefined}
                          >
                            {k.awalPkl ? "▶" : ""}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {p.hari.length === 0 && (
                    <p className="mt-1 text-xs text-[#0c2d48]/55">
                      {p.mulai ? "Belum mulai di bulan ini" : "Belum pernah presensi"}
                    </p>
                  )}
                </td>
                <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-[#0c2d48]/70 sm:table-cell">
                  {p.hari.length === 0 ? (
                    "-"
                  ) : (
                    <>
                      <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: warna(p.persen) }}>
                        {p.persen}%
                      </span>
                      <span className="block">{p.hadir} hadir dari {p.hariKerja} hari</span>
                      {p.izin + p.sakit > 0 && (
                        <span className="block">{p.izin} izin · {p.sakit} sakit</span>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
