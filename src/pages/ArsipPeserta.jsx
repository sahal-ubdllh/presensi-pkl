import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import toast from "react-hot-toast";
import { supabase } from "../lib/supabase";
import PageShell, { RingkasanAngka } from "../components/PageShell";
import { INPUT_CLS } from "../utils/tema";
import  AvatarUser  from "../components/AvatarUser";
import { teksPeriode, tahunArsip } from "../utils/periode";
import UnduhArsip from "../components/UnduhArsip";

export function LencanaStatus({ status }) {
  const selesai = status === "selesai";
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        selesai ? "bg-slate-100 text-slate-600" : "bg-[#dcfce7] text-[#2e7d32]"
      }`}
    >
      {selesai ? "Selesai" : "Aktif"}
    </span>
  );
}

// Arsip semua peserta PKL (aktif dan selesai) per tahun. Hanya admin dan pembimbing.
export default function ArsipPeserta() {
  const navigate = useNavigate();
  const [peserta, setPeserta] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tahun, setTahun] = useState(undefined); // undefined = otomatis (terbaru), null = semua
  const [status, setStatus] = useState("semua");
  const [instansi, setInstansi] = useState("");
  const [cari, setCari] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase
          .from("users")
          .select("*")
          .eq("role", "peserta")
          .order("periode_mulai", { ascending: false, nullsFirst: false });
        if (error) throw error;
        setPeserta(data || []);
      } catch (err) {
        console.error(err);
        toast.error("Gagal memuat arsip peserta");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const daftarTahun = useMemo(
    () => [...new Set(peserta.map(tahunArsip).filter(Boolean))].sort((a, b) => b - a),
    [peserta],
  );
  const tahunTerpilih = tahun === undefined ? (daftarTahun[0] ?? null) : tahun;

  const dalamTahun = useMemo(
    () => peserta.filter((p) => tahunTerpilih === null || tahunArsip(p) === tahunTerpilih),
    [peserta, tahunTerpilih],
  );
  const daftarInstansi = useMemo(() => {
    const peta = new Map();
    dalamTahun.forEach((p) => {
      const k = (p.asal_instansi || "").trim() || "(Tanpa instansi)";
      peta.set(k, (peta.get(k) || 0) + 1);
    });
    return [...peta.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [dalamTahun]);

  const tampil = dalamTahun.filter((p) => {
    if (status !== "semua" && (p.status_akun || "aktif") !== status) return false;
    if (instansi && ((p.asal_instansi || "").trim() || "(Tanpa instansi)") !== instansi) return false;
    const q = cari.trim().toLowerCase();
    return !q || p.nama_lengkap?.toLowerCase().includes(q) || p.asal_instansi?.toLowerCase().includes(q);
  });
  const infoUnduh = {
    tahun: tahunTerpilih === null ? "Semua tahun" : String(tahunTerpilih),
    status: { semua: "Semua", aktif: "Aktif", selesai: "Selesai" }[status],
    instansi: instansi || "Semua instansi",
    cari: cari.trim(),
  };
  const jumlahInstansi = new Set(tampil.map((p) => (p.asal_instansi || "").trim() || "(Tanpa instansi)")).size;

  const chip = (aktif) =>
    `h-9 shrink-0 rounded-full px-4 text-sm font-semibold transition ${
      aktif
        ? "bg-primary-700 text-white shadow-[0_4px_12px_rgba(3,105,161,0.3)]"
        : "bg-white text-primary-800 ring-1 ring-primary-100 hover:bg-primary-50"
    }`;

  return (
    <PageShell
      onBack={() => navigate(-1)}
      aksi={<UnduhArsip daftar={tampil} info={infoUnduh} />}
      judul="Arsip peserta PKL"
      deskripsi="Riwayat semua peserta PKL per tahun, termasuk yang sudah selesai. Data presensi dan kegiatannya tetap bisa dibuka."
      samping={
        <RingkasanAngka
          memuat={loading}
          diHp
          data={[
            [tahunTerpilih === null ? "Semua tahun" : `Peserta ${tahunTerpilih}`, tampil.length],
            ["Asal instansi", jumlahInstansi],
          ]}
        />
      }
      lebar="lg:max-w-xl"
    >
      <div className="space-y-4">
        {/* Tahun */}
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Tahun">
          {daftarTahun.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tahunTerpilih === t}
              onClick={() => { setTahun(t); setInstansi(""); }}
              className={chip(tahunTerpilih === t)}
            >
              {t}
            </button>
          ))}
          {daftarTahun.length > 1 && (
            <button
              role="tab"
              aria-selected={tahunTerpilih === null}
              onClick={() => { setTahun(null); setInstansi(""); }}
              className={chip(tahunTerpilih === null)}
            >
              Semua tahun
            </button>
          )}
        </div>

        {/* Status */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-primary-50 p-1 ring-1 ring-primary-100">
          {[["semua", "Semua"], ["aktif", "Aktif"], ["selesai", "Selesai"]].map(([k, l]) => (
            <button
              key={k}
              onClick={() => setStatus(k)}
              className={`h-9 rounded-xl text-sm font-semibold transition ${
                status === k ? "bg-primary-700 text-white shadow-[0_4px_12px_rgba(3,105,161,0.3)]" : "text-primary-800 hover:bg-white"
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        {/* Instansi + cari */}
        <select
          value={instansi}
          onChange={(e) => setInstansi(e.target.value)}
          className={`${INPUT_CLS} h-11 text-sm`}
          aria-label="Filter asal instansi"
        >
          <option value="">Semua instansi ({daftarInstansi.length})</option>
          {daftarInstansi.map(([nama, n]) => (
            <option key={nama} value={nama}>{nama} ({n})</option>
          ))}
        </select>
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-500" />
          <input
            type="text"
            placeholder="Cari nama atau instansi..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            className={`${INPUT_CLS} h-12 pl-10 text-sm`}
          />
        </div>

        {loading ? (
          <div className="flex justify-center rounded-2xl border border-primary-100 bg-white py-14 shadow-kartu">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0369a1] border-t-transparent" />
          </div>
        ) : tampil.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-primary-200 bg-primary-50/60 px-6 py-12 text-center text-sm text-primary-800">
            Tidak ada peserta yang cocok.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {tampil.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => navigate(`/arsip-peserta/${p.id}`)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-primary-100 bg-white px-4 py-3.5 text-left shadow-kartu transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-md"
                >
                  <AvatarUser nama={p.nama_lengkap} foto={p.foto_profil} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{p.nama_lengkap}</p>
                    <p className="truncate text-xs text-[#0c2d48]/60">
                      {[p.jenis_peserta, p.asal_instansi].filter(Boolean).join(" · ") || "-"}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] font-medium text-primary-700">
                      {teksPeriode(p.periode_mulai, p.periode_selesai)}
                    </p>
                  </div>
                  <LencanaStatus status={p.status_akun} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#0c2d48]/40" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PageShell>
  );
}
