import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FileText, ExternalLink } from "lucide-react";
import { supabase } from "../lib/supabase";
import { buatLinkBukti, bukaBukti } from "../lib/buktiFile";
import { formatDate } from "../utils/dateUtils";
import PageShell from "../components/PageShell";
import { FONT, TINTA } from "../utils/tema";
import toast from "react-hot-toast";

export default function DetailKegiatan() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [kegiatan, setKegiatan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [linkGambar, setLinkGambar] = useState(null);

  useEffect(() => {
    const fetchDetail = async () => {
      try {
        const { data, error } = await supabase
          .from("kegiatan")
          .select("*")
          .eq("id", id)
          .single();

        if (error) throw error;
        setKegiatan(data);
      } catch (error) {
        toast.error(error.message || "Gagal memuat detail");
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [id]);

  const adalahGambar = /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(kegiatan?.bukti_file || "");
  useEffect(() => {
    if (!kegiatan?.bukti_file || !adalahGambar) return;
    buatLinkBukti("bukti-kegiatan", kegiatan.bukti_file).then(setLinkGambar).catch(() => setLinkGambar(null));
  }, [kegiatan?.bukti_file, adalahGambar]);

  if (loading || !kegiatan) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-[#f0f9ff]"
        style={{ ...FONT, color: TINTA }}
      >
        {loading ? (
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#0369a1] border-t-transparent" />
        ) : (
          <div className="text-center">
            <p className="text-[#0c2d48]/70">Kegiatan tidak ditemukan</p>
            <button
              onClick={() => navigate(-1)}
              className="mt-3 text-sm font-semibold text-[#0369a1] hover:underline"
            >
              Kembali
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <PageShell
      onBack={() => navigate(-1)}
      judul="Detail kegiatan"
      deskripsi={undefined}
      samping={
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm text-[#0369a1]">{formatDate(kegiatan.tanggal)}</span>
        </div>
      }
      lebar="lg:max-w-lg"
    >
      <div className="space-y-6">
        <section>
          <h2 className="mb-2 text-sm font-semibold">Uraian kegiatan</h2>
          <p className="whitespace-pre-wrap rounded-2xl border border-primary-100 bg-white shadow-kartu p-4 text-[15px] leading-relaxed lg:border-[#0c2d48]/20">
            {kegiatan.uraian}
          </p>
        </section>

        {kegiatan.bukti_file && (
          <section>
            <h2 className="mb-2 text-sm font-semibold">Bukti kegiatan</h2>
            {adalahGambar ? (
              linkGambar && (
                <button
                  type="button"
                  onClick={() => bukaBukti("bukti-kegiatan", kegiatan.bukti_file).catch(() => toast.error("Gagal membuka file"))}
                  className="group relative block w-full overflow-hidden rounded-2xl border border-primary-100 bg-primary-50/60 shadow-kartu"
                  aria-label="Buka gambar ukuran penuh"
                >
                  <img
                    src={linkGambar}
                    alt="Bukti kegiatan"
                    className="mx-auto max-h-[340px] w-full object-contain"
                  />
                  <span className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-[#0c2d48]/75 px-3 py-1.5 text-xs font-semibold text-white opacity-90 backdrop-blur transition group-hover:opacity-100">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Buka ukuran penuh
                  </span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => bukaBukti("bukti-kegiatan", kegiatan.bukti_file).catch(() => toast.error("Gagal membuka file"))}
                className="flex w-full items-center gap-3 text-left rounded-xl border border-[#0c2d48]/15 bg-white p-4 transition-colors hover:bg-[#f0f9ff]"
              >
                <FileText className="h-5 w-5 text-[#0369a1]" />
                <span className="flex-1 truncate text-sm">Lihat file</span>
                <ExternalLink className="h-4 w-4 text-[#0c2d48]/40" />
              </button>
            )}
          </section>
        )}

        {kegiatan.catatan_pembimbing && (
          <section>
            <h2 className="mb-2 text-sm font-semibold">Catatan pembimbing</h2>
            <p className="rounded-xl border-l-2 border-[#0369a1] bg-[#f0f9ff] p-4 text-[15px] leading-relaxed">
              {kegiatan.catatan_pembimbing}
            </p>
          </section>
        )}
      </div>
    </PageShell>
  );
}