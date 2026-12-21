import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  UserX,
  CalendarRange,
  Archive,
  Search,
  UserPlus,
  X,
  ShieldCheck,
  KeyRound,
  RefreshCw,
  Copy,
  Pencil,
  CalendarSearch,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { callAdminUsers } from "../lib/adminUsers";
import { teksPeriode, hariIniWIB } from "../utils/periode";
import { labelNomorInduk } from "../utils/nomorInduk";
import { samarkanEmail } from "../utils/samarkanEmail";
import toast from "react-hot-toast";
import AvatarUser from "../components/AvatarUser";
import KonfirmasiDialog from "../components/KonfirmasiDialog";
import CatatanEmail from "../components/CatatanEmail";
import CatatanKuota from "../components/CatatanKuota";
import CekKuotaModal from "../components/CekKuotaModal";
import { useCekKuota } from "../lib/useCekKuota";
import { useCekEmail, bingkaiEmail } from "../lib/useCekEmail";
import PageShell, { RingkasanAngka } from "../components/PageShell";
import { FONT, TINTA, WARNA, INPUT_CLS } from "../utils/tema";

// Panggil Edge Function admin-users dan ambil pesan error yang jelas
export default function ManageUsers() {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  // Reset password oleh admin
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPw, setResetPw] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("peserta"); // Tab: peserta | pembimbing

  // State form tambah user
  const [newUser, setNewUser] = useState({
    email: "",
    password: "",
    nama_lengkap: "",
    jenis_peserta: "Mahasiswa",
    asal_instansi: "",
    nomor_induk: "",
    kirim_konfirmasi: true,
    role: "peserta",
    periode_mulai: hariIniWIB(),
    periode_selesai: "",
  });
  // Id akun yang emailnya belum dikonfirmasi, dan akun yang sedang dikirimi ulang
  const [belumKonfirmasi, setBelumKonfirmasi] = useState(() => new Set());
  const [mengirimUlang, setMengirimUlang] = useState(null);
  const [mengonfirmasi, setMengonfirmasi] = useState(null);
  // Ubah periode PKL peserta
  const [periodeTarget, setPeriodeTarget] = useState(null);
  const [periodeForm, setPeriodeForm] = useState({ mulai: "", selesai: "" });
  const [periodeSaving, setPeriodeSaving] = useState(false);
  // Konfirmasi nonaktifkan akun (dialog dalam aplikasi)
  const [nonaktifTarget, setNonaktifTarget] = useState(null);
  const [menonaktifkan, setMenonaktifkan] = useState(false);
  // Edit data akun
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    email: "",
    nama_lengkap: "",
    jenis_peserta: "Mahasiswa",
    asal_instansi: "",
    nomor_induk: "",
  });
  const [editSaving, setEditSaving] = useState(false);
  // Pemeriksaan email langsung saat mengetik
  const cekTambah = useCekEmail();
  const cekEdit = useCekEmail();
  // Sisa kuota peserta PKL (maksimal 25 per hari) pada periode yang diisi
  const kuotaTambah = useCekKuota();
  const kuotaPeriode = useCekKuota();
  // Cek kuota untuk surat pengajuan (tanpa membuat akun)
  const [cekKuotaBuka, setCekKuotaBuka] = useState(false);

  // Daftar akun yang belum klik tautan konfirmasi (gagal dimuat = tanpa penanda)
  const muatStatusKonfirmasi = async () => {
    try {
      const res = await callAdminUsers({ action: "status_konfirmasi" });
      setBelumKonfirmasi(new Set(res?.belum || []));
    } catch {
      /* penanda hanya pelengkap */
    }
  };

  const kirimUlang = async (user) => {
    setMengirimUlang(user.id);
    try {
      await callAdminUsers({ action: "kirim_ulang_konfirmasi", id: user.id });
      toast.success(`Email konfirmasi dikirim ulang ke ${samarkanEmail(user.email)}`);
    } catch (err) {
      toast.error(err.message || "Gagal mengirim ulang email");
    } finally {
      setMengirimUlang(null);
    }
  };

  // Email tidak sampai: admin menandai akun sebagai terkonfirmasi (peserta bisa langsung login)
  const konfirmasiManual = async (user) => {
    setMengonfirmasi(user.id);
    try {
      await callAdminUsers({ action: "konfirmasi_manual", id: user.id });
      setBelumKonfirmasi((s) => {
        const baru = new Set(s);
        baru.delete(user.id);
        return baru;
      });
      toast.success(`Akun ${user.nama_lengkap || "pengguna"} dikonfirmasi, sudah bisa login`);
    } catch (err) {
      toast.error(err.message || "Gagal mengonfirmasi akun");
    } finally {
      setMengonfirmasi(null);
    }
  };

  // Fetch users berdasarkan tab yang aktif
  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from("users")
          .select("*")
          .eq("role", activeTab === "peserta" ? "peserta" : "pembimbing")
          .neq("status_akun", "selesai") // yang sudah selesai ada di halaman Arsip
          .order("created_at", { ascending: false });

        if (error) throw error;
        setUsers(data || []);
        muatStatusKonfirmasi();
      } catch (err) {
        console.error(err);
        toast.error(`Gagal memuat daftar ${activeTab}`);
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, [activeTab]);

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (cekTambah.terblokir || (newUser.role === "peserta" && kuotaTambah.terblokir)) return;
    setLoading(true);

    try {
      // Akun dibuat di server (Edge Function), sesi admin tidak tertimpa
      const hasil = await callAdminUsers({ action: "create", ...newUser });

      const jenisAkun = newUser.role === "pembimbing" ? "Pembimbing" : "Peserta";
      if (hasil?.email_terkirim === false) {
        toast.error(
          `${jenisAkun} ditambahkan, tetapi email konfirmasi gagal dikirim (${hasil.pesan_email || "tidak diketahui"}). Gunakan "Kirim ulang".`,
          { duration: 8000 },
        );
      } else if (hasil?.email_terkirim) {
        toast.success(
          `${jenisAkun} ditambahkan. Email konfirmasi dikirim ke ${newUser.email.trim()}.`,
        );
      } else {
        toast.success(`${jenisAkun} berhasil ditambahkan!`);
      }
      setShowModal(false);
      cekTambah.atur();
      kuotaTambah.atur();
      setNewUser({
        email: "",
        password: "",
        nama_lengkap: "",
        jenis_peserta: "Mahasiswa",
        asal_instansi: "",
        nomor_induk: "",
        kirim_konfirmasi: true,
        role: activeTab === "peserta" ? "peserta" : "pembimbing",
        periode_mulai: hariIniWIB(),
        periode_selesai: "",
      });

      // Refresh list setelah delay singkat agar trigger DB selesai
      muatStatusKonfirmasi();
      setTimeout(() => {
        const fetchUsers = async () => {
          const { data } = await supabase
            .from("users")
            .select("*")
            .eq("role", activeTab === "peserta" ? "peserta" : "pembimbing")
            .neq("status_akun", "selesai")
            .order("created_at", { ascending: false });
          setUsers(data || []);
        };
        fetchUsers();
      }, 1000);
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Gagal menambahkan user");
    } finally {
      setLoading(false);
    }
  };

  const passwordAcak = () => {
    const abjad = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
    const acak = new Uint32Array(10);
    crypto.getRandomValues(acak);
    return Array.from(acak, (n) => abjad[n % abjad.length]).join("");
  };

  const bukaReset = (user) => {
    setResetTarget(user);
    setResetPw(passwordAcak());
    setResetDone(false);
  };

  const tutupReset = () => {
    setResetTarget(null);
    setResetPw("");
    setResetDone(false);
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (resetPw.length < 6) {
      toast.error("Password minimal 6 karakter");
      return;
    }
    setResetting(true);
    try {
      await callAdminUsers({
        action: "reset_password",
        id: resetTarget.id,
        password: resetPw,
      });
      setResetDone(true);
      toast.success("Password berhasil diubah");
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Gagal mengubah password");
    } finally {
      setResetting(false);
    }
  };

  const salinPassword = async () => {
    try {
      await navigator.clipboard.writeText(resetPw);
      toast.success("Password disalin");
    } catch {
      toast.error("Tidak bisa menyalin, salin manual");
    }
  };

  const konfirmasiNonaktif = async () => {
    const user = nonaktifTarget;
    if (!user) return;
    const peserta = user.role === "peserta";
    setMenonaktifkan(true);
    try {
      // Akun diblokir login dan ditandai selesai; email dan datanya tidak diubah
      await callAdminUsers({ action: "deactivate", id: user.id });

      toast.success(
        peserta
          ? "Peserta dinonaktifkan dan dipindah ke Arsip"
          : "Akun dinonaktifkan",
      );
      setUsers((daftar) => daftar.filter((u) => u.id !== user.id));
      setNonaktifTarget(null);
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Gagal menonaktifkan user");
    } finally {
      setMenonaktifkan(false);
    }
  };

  const bukaEdit = (user) => {
    cekEdit.atur();
    setEditTarget(user);
    setEditForm({
      email: user.email || "",
      nama_lengkap: user.nama_lengkap || "",
      jenis_peserta: user.jenis_peserta || "Mahasiswa",
      asal_instansi: user.asal_instansi || "",
      nomor_induk: user.nomor_induk || "",
    });
  };

  const tutupEdit = () => {
    cekEdit.atur();
    setEditTarget(null);
  };

  const simpanEdit = async (e) => {
    e.preventDefault();
    if (cekEdit.terblokir) return;
    setEditSaving(true);
    try {
      await callAdminUsers({
        action: "update_profil",
        id: editTarget.id,
        ...editForm,
      });
      toast.success("Data akun disimpan");
      const email = editForm.email.trim().toLowerCase();
      setUsers((daftar) =>
        daftar.map((u) =>
          u.id === editTarget.id
            ? {
                ...u,
                email,
                nama_lengkap: editForm.nama_lengkap.trim(),
                ...(u.role === "peserta"
                  ? {
                      jenis_peserta: editForm.jenis_peserta,
                      asal_instansi: editForm.asal_instansi.trim(),
                      nomor_induk: editForm.nomor_induk.trim() || null,
                    }
                  : {}),
              }
            : u,
        ),
      );
      tutupEdit();
    } catch (err) {
      toast.error(err.message || "Gagal menyimpan data akun");
    } finally {
      setEditSaving(false);
    }
  };

  const bukaPeriode = (user) => {
    kuotaPeriode.atur();
    setPeriodeTarget(user);
    setPeriodeForm({
      mulai: user.periode_mulai || "",
      selesai: user.periode_selesai || "",
    });
  };

  const simpanPeriode = async (e) => {
    e.preventDefault();
    if (kuotaPeriode.terblokir) return;
    setPeriodeSaving(true);
    try {
      await callAdminUsers({
        action: "update_periode",
        id: periodeTarget.id,
        periode_mulai: periodeForm.mulai,
        periode_selesai: periodeForm.selesai,
      });
      toast.success("Periode PKL disimpan");
      setUsers((daftar) =>
        daftar.map((u) =>
          u.id === periodeTarget.id
            ? {
                ...u,
                periode_mulai: periodeForm.mulai,
                periode_selesai: periodeForm.selesai,
              }
            : u,
        ),
      );
      kuotaPeriode.atur();
      setPeriodeTarget(null);
    } catch (err) {
      toast.error(err.message || "Gagal menyimpan periode");
    } finally {
      setPeriodeSaving(false);
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.nama_lengkap?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.nomor_induk?.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const peranTab = activeTab === "peserta" ? "Peserta" : "Pembimbing";

  const bukaTambah = () => {
    cekTambah.atur();
    kuotaTambah.atur();
    setNewUser((prev) => ({
      ...prev,
      role: activeTab === "peserta" ? "peserta" : "pembimbing",
    }));
    setShowModal(true);
  };

  // Dari hasil "Cek kuota": buka form Tambah peserta dengan periode yang sama
  const lanjutBuatAkun = (mulai, selesai) => {
    setCekKuotaBuka(false);
    setActiveTab("peserta");
    cekTambah.atur();
    setNewUser((prev) => ({
      ...prev,
      role: "peserta",
      periode_mulai: mulai,
      periode_selesai: selesai,
    }));
    kuotaTambah.periksa(mulai, selesai);
    setShowModal(true);
  };

  const labelCls = "mb-1.5 block text-sm font-semibold";
  const overlayCls =
    "fixed inset-0 z-50 flex items-end justify-center bg-[#0c2d48]/50 p-4 backdrop-blur-sm sm:items-center";
  const panelCls =
    "relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-[#0c2d48] shadow-2xl";
  const panelLebarCls =
    "relative max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 text-[#0c2d48] shadow-2xl sm:p-6";
  const labelCompact = "mb-1 block text-sm font-semibold";
  const tutupCls =
    "absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-primary-50 hover:text-primary-700";

  return (
    <>
      <PageShell
        onBack={() => navigate(-1)}
        aksi={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCekKuotaBuka(true)}
              className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-primary-700 ring-1 ring-primary-200 transition hover:bg-primary-50"
            >
              <CalendarSearch className="h-4 w-4" />
              Cek kuota
            </button>
            <button
              onClick={bukaTambah}
              className="flex items-center gap-1.5 rounded-full bg-primary-700 px-4 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(3,105,161,0.25)] transition hover:bg-primary-600"
            >
              <UserPlus className="h-4 w-4" />
              Tambah akun
            </button>
          </div>
        }
        judul="Kelola pengguna"
        deskripsi="Tambah akun, ubah data akun, atur periode PKL, dan nonaktifkan akun. Peserta yang sudah selesai ada di Arsip."
        samping={
          <>
            <RingkasanAngka
              data={[[`${peranTab} aktif`, users.length]]}
              memuat={loading}
            />
            <button
              onClick={() => navigate("/arsip-peserta")}
              className="mt-6 hidden items-center gap-1.5 text-sm font-semibold text-primary-700 hover:underline lg:inline-flex"
            >
              <Archive className="h-4 w-4" />
              Lihat arsip peserta
            </button>
          </>
        }
        lebar="lg:max-w-xl"
      >
        <div className="space-y-4">
          {/* Tab */}
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-primary-50 p-1 ring-1 ring-primary-100">
            {["peserta", "pembimbing"].map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  setSearchTerm("");
                }}
                className={`h-10 rounded-xl text-sm font-semibold transition ${
                  activeTab === tab
                    ? "bg-primary-700 text-white shadow-[0_4px_12px_rgba(3,105,161,0.3)]"
                    : "text-primary-800 hover:bg-white"
                }`}
              >
                {tab === "peserta" ? "Peserta" : "Pembimbing"}
              </button>
            ))}
          </div>

          {/* Cari */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-500" />
            <input
              type="text"
              placeholder={`Cari ${activeTab}...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${INPUT_CLS} h-12 pl-10 text-sm`}
            />
          </div>

          {/* Daftar */}
          {loading ? (
            <div className="flex justify-center rounded-2xl border border-primary-100 bg-white py-14 shadow-kartu">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0369a1] border-t-transparent" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-primary-200 bg-primary-50/60 px-6 py-12 text-center text-sm text-primary-800">
              Tidak ada data ditemukan.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filteredUsers.map((user) => (
                <li
                  key={user.id}
                  className="flex items-center gap-3 rounded-2xl border border-primary-100 bg-white px-4 py-3.5 shadow-kartu"
                >
                  <AvatarUser
                    nama={user.nama_lengkap}
                    foto={user.foto_profil}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold">
                        {user.nama_lengkap}
                      </p>
                      {user.role === "pembimbing" && (
                        <ShieldCheck
                          size={14}
                          className="shrink-0 text-primary-600"
                        />
                      )}
                    </div>
                    <p className="truncate text-xs text-[#0c2d48]/60">
                      {samarkanEmail(user.email)}
                    </p>
                    {belumKonfirmasi.has(user.id) && (
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] font-medium text-amber-700">
                        Menunggu konfirmasi email
                        <button
                          type="button"
                          onClick={() => kirimUlang(user)}
                          disabled={mengirimUlang === user.id}
                          className="underline underline-offset-2 hover:text-amber-900 disabled:opacity-60"
                        >
                          {mengirimUlang === user.id ? "Mengirim..." : "Kirim ulang"}
                        </button>
                        <button
                          type="button"
                          onClick={() => konfirmasiManual(user)}
                          disabled={mengonfirmasi === user.id}
                          className="underline underline-offset-2 hover:text-amber-900 disabled:opacity-60"
                        >
                          {mengonfirmasi === user.id ? "Memproses..." : "Konfirmasi manual"}
                        </button>
                      </p>
                    )}
                    {(user.jenis_peserta || user.asal_instansi) && (
                      <p className="mt-0.5 truncate text-[11px] text-[#0c2d48]/45">
                        {[
                          user.jenis_peserta,
                          user.asal_instansi,
                          user.nomor_induk &&
                            `${labelNomorInduk(user.jenis_peserta)} ${user.nomor_induk}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    {user.role === "peserta" && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-medium text-primary-700">
                        <CalendarRange className="h-3 w-3 shrink-0" />
                        {teksPeriode(user.periode_mulai, user.periode_selesai)}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button
                      onClick={() => bukaEdit(user)}
                      className="rounded-full p-2 text-primary-600 transition-colors hover:bg-primary-50"
                      title="Edit data akun"
                      aria-label="Edit data akun"
                    >
                      <Pencil className="h-[18px] w-[18px]" />
                    </button>
                    {user.role === "peserta" && (
                      <button
                        onClick={() => bukaPeriode(user)}
                        className="rounded-full p-2 text-primary-600 transition-colors hover:bg-primary-50"
                        title="Atur periode PKL"
                        aria-label="Atur periode PKL"
                      >
                        <CalendarRange className="h-[18px] w-[18px]" />
                      </button>
                    )}
                    <button
                      onClick={() => bukaReset(user)}
                      className="rounded-full p-2 text-primary-600 transition-colors hover:bg-primary-50"
                      title="Reset password"
                      aria-label="Reset password"
                    >
                      <KeyRound className="h-[18px] w-[18px]" />
                    </button>
                    <button
                      onClick={() => setNonaktifTarget(user)}
                      className="rounded-full p-2 transition-colors hover:bg-[#fee2e2]"
                      style={{ color: WARNA.merah }}
                      title="Nonaktifkan akun"
                      aria-label="Nonaktifkan akun"
                    >
                      <UserX className="h-[18px] w-[18px]" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PageShell>

      {/* Cek kuota PKL untuk surat pengajuan */}
      {cekKuotaBuka && (
        <CekKuotaModal
          onTutup={() => setCekKuotaBuka(false)}
          onLanjut={lanjutBuatAkun}
        />
      )}

      {/* Modal reset password */}
      {resetTarget && (
        <div className={overlayCls} style={{ ...FONT, color: TINTA }}>
          <div className={panelCls}>
            <button
              onClick={tutupReset}
              className={tutupCls}
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold tracking-tight">Reset password</h2>
            <p className="mb-5 mt-1 break-all text-sm text-[#0c2d48]/65">
              {resetTarget.nama_lengkap}
              <br />
              <span className="text-xs">{samarkanEmail(resetTarget.email)}</span>
            </p>

            {resetDone ? (
              <div className="space-y-4">
                <p
                  className="rounded-lg p-3 text-sm leading-relaxed"
                  style={{ color: WARNA.hijau, backgroundColor: "#dcfce7" }}
                >
                  Password berhasil diubah. Berikan password ini kepada
                  pengguna, lalu minta mereka menyimpannya. Password tidak akan
                  ditampilkan lagi.
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-lg bg-[#f0f9ff] px-4 py-3 font-mono text-base tracking-wide">
                    {resetPw}
                  </code>
                  <button
                    type="button"
                    onClick={salinPassword}
                    className="rounded-lg bg-[#f0f9ff] p-3 hover:bg-[#e0f2fe]"
                    aria-label="Salin password"
                  >
                    <Copy className="h-5 w-5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={tutupReset}
                  className="h-12 w-full rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600"
                >
                  Selesai
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label htmlFor="pw-baru" className={labelCls}>
                    Password baru
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="pw-baru"
                      type="text"
                      value={resetPw}
                      onChange={(e) => setResetPw(e.target.value)}
                      minLength={6}
                      required
                      autoComplete="off"
                      placeholder="Min. 6 karakter"
                      className={`${INPUT_CLS} h-11 flex-1 font-mono`}
                    />
                    <button
                      type="button"
                      onClick={() => setResetPw(passwordAcak())}
                      className="rounded-lg bg-[#f0f9ff] p-3 hover:bg-[#e0f2fe]"
                      title="Buat acak"
                      aria-label="Buat password acak"
                    >
                      <RefreshCw className="h-5 w-5" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-[#0c2d48]/55">
                    Minimal 6 karakter. Pengguna yang sedang login tidak
                    otomatis keluar.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={resetting}
                  className="h-12 w-full rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600 disabled:opacity-60"
                >
                  {resetting ? "Menyimpan..." : "Simpan password baru"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal atur periode PKL */}
      {periodeTarget && (
        <div className={overlayCls} style={{ ...FONT, color: TINTA }}>
          <div className={panelCls}>
            <button
              onClick={() => {
                kuotaPeriode.atur();
                setPeriodeTarget(null);
              }}
              className={tutupCls}
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold tracking-tight">Periode PKL</h2>
            <p className="mb-5 mt-1 text-sm text-[#0c2d48]/65">
              {periodeTarget.nama_lengkap}
            </p>
            <form onSubmit={simpanPeriode} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="p-mulai" className={labelCls}>
                    Mulai
                  </label>
                  <input
                    id="p-mulai"
                    required
                    type="date"
                    value={periodeForm.mulai}
                    onChange={(e) => {
                      setPeriodeForm({ ...periodeForm, mulai: e.target.value });
                      kuotaPeriode.periksa(e.target.value, periodeForm.selesai, periodeTarget.id);
                    }}
                    className={`${INPUT_CLS} h-11`}
                  />
                </div>
                <div>
                  <label htmlFor="p-selesai" className={labelCls}>
                    Selesai
                  </label>
                  <input
                    id="p-selesai"
                    required
                    type="date"
                    min={periodeForm.mulai || undefined}
                    value={periodeForm.selesai}
                    onChange={(e) => {
                      setPeriodeForm({
                        ...periodeForm,
                        selesai: e.target.value,
                      });
                      kuotaPeriode.periksa(periodeForm.mulai, e.target.value, periodeTarget.id);
                    }}
                    className={`${INPUT_CLS} h-11`}
                  />
                </div>
              </div>
              <CatatanKuota hasil={kuotaPeriode.hasil} id="p-kuota-info" />
              <p className="text-xs text-[#0c2d48]/60">
                Memperpanjang PKL? Ubah tanggal selesai di sini sebelum
                tanggalnya lewat, supaya akun tidak dinonaktifkan otomatis.
              </p>
              <button
                type="submit"
                disabled={periodeSaving || kuotaPeriode.terblokir}
                className="h-12 w-full rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600 disabled:opacity-60"
              >
                {periodeSaving ? "Menyimpan..." : "Simpan periode"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal tambah user */}
      {showModal && (
        <div className={overlayCls} style={{ ...FONT, color: TINTA }}>
          <div className={panelLebarCls}>
            <button
              onClick={() => {
                cekTambah.atur();
                kuotaTambah.atur();
                setShowModal(false);
              }}
              className={tutupCls}
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="mb-4 text-lg font-bold tracking-tight">
              Tambah{" "}
              {activeTab === "peserta" ? "peserta baru" : "pembimbing baru"}
            </h2>

            <form
              onSubmit={handleAddUser}
              className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2"
            >
              <div>
                <label htmlFor="u-role" className={labelCompact}>
                  Role akun
                </label>
                <select
                  id="u-role"
                  value={newUser.role}
                  onChange={(e) => {
                    setNewUser({ ...newUser, role: e.target.value });
                    if (e.target.value === "peserta") {
                      kuotaTambah.periksa(newUser.periode_mulai, newUser.periode_selesai);
                    } else {
                      kuotaTambah.atur();
                    }
                  }}
                  className={`${INPUT_CLS} h-10`}
                >
                  <option value="peserta">Peserta PKL</option>
                  <option value="pembimbing">Pembimbing Lapangan</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              {newUser.role === "peserta" ? (
                <div>
                  <label htmlFor="u-jenis" className={labelCompact}>
                    Jenis
                  </label>
                  <select
                    id="u-jenis"
                    value={newUser.jenis_peserta}
                    onChange={(e) =>
                      setNewUser({ ...newUser, jenis_peserta: e.target.value })
                    }
                    className={`${INPUT_CLS} h-10`}
                  >
                    <option value="Mahasiswa">Mahasiswa (D3/S1)</option>
                    <option value="Siswa">Siswa (SMK/SMA)</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label htmlFor="u-pw" className={labelCompact}>
                    Password default
                  </label>
                  <input
                    id="u-pw"
                    required
                    type="text"
                    value={newUser.password}
                    onChange={(e) =>
                      setNewUser({ ...newUser, password: e.target.value })
                    }
                    className={`${INPUT_CLS} h-10`}
                    placeholder="Min. 6 karakter"
                  />
                </div>
              )}

              <div>
                <label htmlFor="u-nama" className={labelCompact}>
                  Nama lengkap
                </label>
                <input
                  id="u-nama"
                  required
                  type="text"
                  value={newUser.nama_lengkap}
                  onChange={(e) =>
                    setNewUser({ ...newUser, nama_lengkap: e.target.value })
                  }
                  placeholder="Nama lengkap"
                  className={`${INPUT_CLS} h-10`}
                />
              </div>

              <div>
                <label htmlFor="u-email" className={labelCompact}>
                  Email
                </label>
                <input
                  id="u-email"
                  required
                  type="email"
                  value={newUser.email}
                  onChange={(e) => {
                    setNewUser({ ...newUser, email: e.target.value });
                    cekTambah.periksa(e.target.value);
                  }}
                  placeholder="nama@email.com"
                  autoComplete="off"
                  aria-invalid={cekTambah.hasil.status === "dipakai" || cekTambah.hasil.status === "salah" || undefined}
                  aria-describedby="u-email-info"
                  className={`${INPUT_CLS} h-10 ${bingkaiEmail(cekTambah.hasil)}`}
                />
                <CatatanEmail id="u-email-info" hasil={cekTambah.hasil} />
              </div>

              {/* Isian khusus peserta */}
              {newUser.role === "peserta" && (
                <>
                  <div>
                    <label htmlFor="u-inst" className={labelCompact}>
                      Instansi
                    </label>
                    <input
                      id="u-inst"
                      required
                      type="text"
                      value={newUser.asal_instansi}
                      onChange={(e) =>
                        setNewUser({ ...newUser, asal_instansi: e.target.value })
                      }
                      placeholder="Sekolah / universitas"
                      className={`${INPUT_CLS} h-10`}
                    />
                  </div>
                  <div>
                    <label htmlFor="u-nomor" className={labelCompact}>
                      {labelNomorInduk(newUser.jenis_peserta, true)}
                    </label>
                    <input
                      id="u-nomor"
                      required
                      type="text"
                      inputMode="text"
                      maxLength={30}
                      value={newUser.nomor_induk}
                      onChange={(e) =>
                        setNewUser({ ...newUser, nomor_induk: e.target.value })
                      }
                      placeholder={
                        newUser.jenis_peserta === "Siswa"
                          ? "Nomor induk siswa"
                          : "Nomor induk mahasiswa"
                      }
                      className={`${INPUT_CLS} h-10`}
                    />
                  </div>
                  <div>
                    <label htmlFor="u-mulai" className={labelCompact}>
                      Mulai PKL
                    </label>
                    <input
                      id="u-mulai"
                      required
                      type="date"
                      value={newUser.periode_mulai}
                      onChange={(e) => {
                        setNewUser({ ...newUser, periode_mulai: e.target.value });
                        kuotaTambah.periksa(e.target.value, newUser.periode_selesai);
                      }}
                      className={`${INPUT_CLS} h-10`}
                    />
                  </div>
                  <div>
                    <label htmlFor="u-selesai" className={labelCompact}>
                      Selesai PKL
                    </label>
                    <input
                      id="u-selesai"
                      required
                      type="date"
                      min={newUser.periode_mulai || undefined}
                      value={newUser.periode_selesai}
                      onChange={(e) => {
                        setNewUser({ ...newUser, periode_selesai: e.target.value });
                        kuotaTambah.periksa(newUser.periode_mulai, e.target.value);
                      }}
                      className={`${INPUT_CLS} h-10`}
                    />
                  </div>
                  <CatatanKuota
                    hasil={kuotaTambah.hasil}
                    id="u-kuota-info"
                    className="sm:col-span-2 -mt-1"
                  />
                  <div>
                    <label htmlFor="u-pw" className={labelCompact}>
                      Password default
                    </label>
                    <input
                      id="u-pw"
                      required
                      type="text"
                      value={newUser.password}
                      onChange={(e) =>
                        setNewUser({ ...newUser, password: e.target.value })
                      }
                      className={`${INPUT_CLS} h-10`}
                      placeholder="Min. 6 karakter"
                    />
                  </div>
                  <p className="self-end pb-1 text-xs leading-snug text-[#0c2d48]/60">
                    Akun nonaktif otomatis sehari setelah tanggal selesai; data
                    tetap ada di Arsip.
                  </p>
                </>
              )}

              <label className="flex items-start gap-2 text-sm text-[#0c2d48] sm:col-span-2">
                <input
                  type="checkbox"
                  checked={newUser.kirim_konfirmasi}
                  onChange={(e) =>
                    setNewUser({ ...newUser, kirim_konfirmasi: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                <span>
                  Kirim email konfirmasi ke alamat ini
                  <span className="block text-xs text-[#0c2d48]/60">
                    Pengguna klik tautan di email lalu bisa langsung masuk.
                    Hilangkan centang bila email tidak aktif.
                  </span>
                </span>
              </label>

              <div className="flex gap-3 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    cekTambah.atur();
                    kuotaTambah.atur();
                    setShowModal(false);
                  }}
                  className="h-11 flex-1 rounded-xl border border-slate-200 font-semibold text-[#0c2d48] hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    loading ||
                    cekTambah.terblokir ||
                    (newUser.role === "peserta" && kuotaTambah.terblokir)
                  }
                  className="h-11 flex-[2] rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600 disabled:opacity-60"
                >
                  {loading ? "Memproses..." : "Simpan akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal edit data akun */}
      {editTarget && (
        <div className={overlayCls} style={{ ...FONT, color: TINTA }}>
          <div className={panelCls}>
            <button
              onClick={tutupEdit}
              className={tutupCls}
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold tracking-tight">Edit data akun</h2>
            <p className="mb-5 mt-1 text-sm text-[#0c2d48]/65">
              Perbaiki data yang salah input. Presensi dan kegiatan tetap
              tersimpan.
            </p>
            <form onSubmit={simpanEdit} className="space-y-4">
              <div>
                <label htmlFor="e-email" className={labelCls}>
                  Email
                </label>
                <input
                  id="e-email"
                  required
                  type="email"
                  value={editForm.email}
                  onChange={(e) => {
                    setEditForm({ ...editForm, email: e.target.value });
                    // Email milik akun ini sendiri tidak dihitung sebagai "sudah dipakai"
                    if (e.target.value.trim().toLowerCase() === (editTarget.email || "").toLowerCase()) {
                      cekEdit.atur();
                    } else {
                      cekEdit.periksa(e.target.value, editTarget.id);
                    }
                  }}
                  placeholder="nama@email.com"
                  autoComplete="off"
                  aria-invalid={cekEdit.hasil.status === "dipakai" || cekEdit.hasil.status === "salah" || undefined}
                  aria-describedby="e-email-info"
                  className={`${INPUT_CLS} h-11 ${bingkaiEmail(cekEdit.hasil)}`}
                />
                <CatatanEmail id="e-email-info" hasil={cekEdit.hasil} />
              </div>
              <div>
                <label htmlFor="e-nama" className={labelCls}>
                  Nama lengkap
                </label>
                <input
                  id="e-nama"
                  required
                  type="text"
                  value={editForm.nama_lengkap}
                  onChange={(e) =>
                    setEditForm({ ...editForm, nama_lengkap: e.target.value })
                  }
                  placeholder="Nama lengkap"
                  className={`${INPUT_CLS} h-11`}
                />
              </div>
              {editTarget.role === "peserta" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="e-jenis" className={labelCls}>
                      Jenis
                    </label>
                    <select
                      id="e-jenis"
                      value={editForm.jenis_peserta}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          jenis_peserta: e.target.value,
                        })
                      }
                      className={`${INPUT_CLS} h-11`}
                    >
                      <option value="Mahasiswa">Mahasiswa (D3/S1)</option>
                      <option value="Siswa">Siswa (SMK/SMA)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="e-inst" className={labelCls}>
                      Instansi
                    </label>
                    <input
                      id="e-inst"
                      required
                      type="text"
                      value={editForm.asal_instansi}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          asal_instansi: e.target.value,
                        })
                      }
                      placeholder="Sekolah / universitas"
                      className={`${INPUT_CLS} h-11`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="e-nomor" className={labelCls}>
                      {labelNomorInduk(editForm.jenis_peserta, true)}
                    </label>
                    <input
                      id="e-nomor"
                      type="text"
                      maxLength={30}
                      value={editForm.nomor_induk}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          nomor_induk: e.target.value,
                        })
                      }
                      placeholder="Boleh dikosongkan untuk akun lama"
                      className={`${INPUT_CLS} h-11`}
                    />
                  </div>
                </div>
              )}
              <p className="text-xs text-[#0c2d48]/60">
                Periode PKL diubah lewat tombol kalender. Password diubah lewat
                tombol kunci.
              </p>
              <button
                type="submit"
                disabled={editSaving || cekEdit.terblokir}
                className="h-12 w-full rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600 disabled:opacity-60"
              >
                {editSaving ? "Menyimpan..." : "Simpan perubahan"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Konfirmasi nonaktifkan akun */}
      <KonfirmasiDialog
        buka={!!nonaktifTarget}
        ikon="nonaktif"
        judul={`Nonaktifkan ${nonaktifTarget?.nama_lengkap || nonaktifTarget?.email || "akun"}?`}
        pesan={`Akun ini tidak bisa login lagi.${
          nonaktifTarget?.role === "peserta"
            ? " Data presensi dan kegiatannya tetap tersimpan di Arsip peserta"
            : ""
        }, dan akun bisa diaktifkan kembali kapan saja.`}
        labelYa="Nonaktifkan"
        memproses={menonaktifkan}
        onYa={konfirmasiNonaktif}
        onBatal={() => !menonaktifkan && setNonaktifTarget(null)}
      />
    </>
  );
}
