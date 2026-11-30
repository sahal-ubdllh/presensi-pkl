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
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { callAdminUsers } from "../lib/adminUsers";
import { teksPeriode, hariIniWIB } from "../utils/periode";
import toast from "react-hot-toast";
import AvatarUser from "../components/AvatarUser";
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
    role: "peserta",
    periode_mulai: hariIniWIB(),
    periode_selesai: "",
  });
  // Ubah periode PKL peserta
  const [periodeTarget, setPeriodeTarget] = useState(null);
  const [periodeForm, setPeriodeForm] = useState({ mulai: "", selesai: "" });
  const [periodeSaving, setPeriodeSaving] = useState(false);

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
    setLoading(true);

    try {
      // Akun dibuat di server (Edge Function), sesi admin tidak tertimpa
      await callAdminUsers({ action: "create", ...newUser });

      toast.success(
        `${newUser.role === "pembimbing" ? "Pembimbing" : "Peserta"} berhasil ditambahkan!`,
      );
      setShowModal(false);
      setNewUser({
        email: "",
        password: "",
        nama_lengkap: "",
        jenis_peserta: "Mahasiswa",
        asal_instansi: "",
        role: activeTab === "peserta" ? "peserta" : "pembimbing",
        periode_mulai: hariIniWIB(),
        periode_selesai: "",
      });

      // Refresh list setelah delay singkat agar trigger DB selesai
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

  const handleDeleteUser = async (user) => {
    const peserta = user.role === "peserta";
    if (
      !window.confirm(
        `Nonaktifkan ${user.nama_lengkap || user.email}?\n\nAkun ini tidak bisa login lagi.${
          peserta
            ? " Data presensi dan kegiatannya tetap tersimpan di Arsip peserta"
            : ""
        }, dan akun bisa diaktifkan kembali kapan saja.`,
      )
    )
      return;

    try {
      // Akun diblokir login dan ditandai selesai; email dan datanya tidak diubah
      await callAdminUsers({ action: "deactivate", id: user.id });

      toast.success(
        peserta
          ? "Peserta dinonaktifkan dan dipindah ke Arsip"
          : "Akun dinonaktifkan",
      );
      setUsers((daftar) => daftar.filter((u) => u.id !== user.id));
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Gagal menonaktifkan user");
    }
  };

  const bukaPeriode = (user) => {
    setPeriodeTarget(user);
    setPeriodeForm({
      mulai: user.periode_mulai || "",
      selesai: user.periode_selesai || "",
    });
  };

  const simpanPeriode = async (e) => {
    e.preventDefault();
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
      u.email?.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const peranTab = activeTab === "peserta" ? "Peserta" : "Pembimbing";

  const bukaTambah = () => {
    setNewUser((prev) => ({
      ...prev,
      role: activeTab === "peserta" ? "peserta" : "pembimbing",
    }));
    setShowModal(true);
  };

  const labelCls = "mb-1.5 block text-sm font-semibold";
  const overlayCls =
    "fixed inset-0 z-50 flex items-end justify-center bg-[#0c2d48]/50 p-4 backdrop-blur-sm sm:items-center";
  const panelCls =
    "relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-[#0c2d48] shadow-2xl";
  const tutupCls =
    "absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-primary-50 hover:text-primary-700";

  return (
    <>
      <PageShell
        onBack={() => navigate(-1)}
        aksi={
          <button
            onClick={bukaTambah}
            className="flex items-center gap-1.5 rounded-full bg-primary-700 px-4 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(3,105,161,0.25)] transition hover:bg-primary-600"
          >
            <UserPlus className="h-4 w-4" />
            Tambah akun
          </button>
        }
        judul="Kelola pengguna"
        deskripsi="Tambah akun, atur periode PKL, dan nonaktifkan akun. Peserta yang sudah selesai ada di Arsip."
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
                      {user.email}
                    </p>
                    {(user.jenis_peserta || user.asal_instansi) && (
                      <p className="mt-0.5 truncate text-[11px] text-[#0c2d48]/45">
                        {[user.jenis_peserta, user.asal_instansi]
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
                      onClick={() => handleDeleteUser(user)}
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
              <span className="text-xs">{resetTarget.email}</span>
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
              onClick={() => setPeriodeTarget(null)}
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
                    onChange={(e) =>
                      setPeriodeForm({ ...periodeForm, mulai: e.target.value })
                    }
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
                    onChange={(e) =>
                      setPeriodeForm({
                        ...periodeForm,
                        selesai: e.target.value,
                      })
                    }
                    className={`${INPUT_CLS} h-11`}
                  />
                </div>
              </div>
              <p className="text-xs text-[#0c2d48]/60">
                Memperpanjang PKL? Ubah tanggal selesai di sini sebelum
                tanggalnya lewat, supaya akun tidak dinonaktifkan otomatis.
              </p>
              <button
                type="submit"
                disabled={periodeSaving}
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
          <div className={panelCls}>
            <button
              onClick={() => setShowModal(false)}
              className={tutupCls}
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="mb-5 text-lg font-bold tracking-tight">
              Tambah{" "}
              {activeTab === "peserta" ? "peserta baru" : "pembimbing baru"}
            </h2>

            <form onSubmit={handleAddUser} className="space-y-4">
              <div>
                <label htmlFor="u-email" className={labelCls}>
                  Email
                </label>
                <input
                  id="u-email"
                  required
                  type="email"
                  value={newUser.email}
                  onChange={(e) =>
                    setNewUser({ ...newUser, email: e.target.value })
                  }
                  className={`${INPUT_CLS} h-11`}
                />
              </div>
              <div>
                <label htmlFor="u-pw" className={labelCls}>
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
                  className={`${INPUT_CLS} h-11`}
                  placeholder="Min. 6 karakter"
                />
              </div>
              <div>
                <label htmlFor="u-nama" className={labelCls}>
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
                  className={`${INPUT_CLS} h-11`}
                />
              </div>

              <div>
                <label htmlFor="u-role" className={labelCls}>
                  Role akun
                </label>
                <select
                  id="u-role"
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser({ ...newUser, role: e.target.value })
                  }
                  className={`${INPUT_CLS} h-11`}
                >
                  <option value="peserta">Peserta PKL</option>
                  <option value="pembimbing">Pembimbing Lapangan</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              {/* Isian khusus peserta */}
              {newUser.role === "peserta" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="u-jenis" className={labelCls}>
                      Jenis
                    </label>
                    <select
                      id="u-jenis"
                      value={newUser.jenis_peserta}
                      onChange={(e) =>
                        setNewUser({
                          ...newUser,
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
                    <label htmlFor="u-inst" className={labelCls}>
                      Instansi
                    </label>
                    <input
                      id="u-inst"
                      required
                      type="text"
                      value={newUser.asal_instansi}
                      onChange={(e) =>
                        setNewUser({
                          ...newUser,
                          asal_instansi: e.target.value,
                        })
                      }
                      className={`${INPUT_CLS} h-11`}
                    />
                  </div>
                  <div>
                    <label htmlFor="u-mulai" className={labelCls}>
                      Mulai PKL
                    </label>
                    <input
                      id="u-mulai"
                      required
                      type="date"
                      value={newUser.periode_mulai}
                      onChange={(e) =>
                        setNewUser({
                          ...newUser,
                          periode_mulai: e.target.value,
                        })
                      }
                      className={`${INPUT_CLS} h-11`}
                    />
                  </div>
                  <div>
                    <label htmlFor="u-selesai" className={labelCls}>
                      Selesai PKL
                    </label>
                    <input
                      id="u-selesai"
                      required
                      type="date"
                      min={newUser.periode_mulai || undefined}
                      value={newUser.periode_selesai}
                      onChange={(e) =>
                        setNewUser({
                          ...newUser,
                          periode_selesai: e.target.value,
                        })
                      }
                      className={`${INPUT_CLS} h-11`}
                    />
                  </div>
                  <p className="col-span-2 -mt-1 text-xs text-[#0c2d48]/60">
                    Akun otomatis nonaktif sehari setelah tanggal selesai.
                    Datanya tetap ada di Arsip.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 h-12 w-full rounded-xl bg-primary-700 font-bold text-white hover:bg-primary-600 disabled:opacity-60"
              >
                {loading ? "Memproses..." : "Simpan akun"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
