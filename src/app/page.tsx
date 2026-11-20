"use client";

import React, { useState, useEffect } from "react";
import confetti from "canvas-confetti";
import {
  MadrasahId,
  User,
  LeggerResponse,
  SchoolConfig,
  AcademicPeriod,
} from "@/types";
import {
  initializeLocalStorage,
  loginUser,
  getDropdownOptions,
  getLeggerDataByKelas,
  getSchoolConfig,
  getAcademicPeriods,
  getActivePeriod,
  setActivePeriod,
} from "@/lib/storage";
import Navbar from "@/components/Navbar";
import AdminDashboard from "@/components/admin/AdminDashboard";
import GuruDashboard from "@/components/guru/GuruDashboard";
import WaliDashboard from "@/components/wali/WaliDashboard";
import LeggerModal from "@/components/LeggerModal";
import CetakRaporModal from "@/components/CetakRaporModal";
import SearchModal from "@/components/SearchModal";
import {
  GraduationCap,
  School,
  Building2,
  ArrowRight,
  ChevronLeft,
  Sparkles,
  Shield,
  Layers,
  KeyRound,
  UserCheck,
  CheckCircle2,
  Crown,
  Lock,
  X,
  Loader2,
  Eye,
  EyeOff,
  BarChart3,
  Printer,
} from "lucide-react";

export default function HomePage() {
  // 1. Multi-Madrasah Tenant State
  const [selectedMadrasah, setSelectedMadrasah] = useState<MadrasahId | null>(null);

  // 2. Auth state
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Loading Screen & Super Admin Quick Login Modal State
  const [isLoadingApp, setIsLoadingApp] = useState(true);
  const [isSuperAdminModalOpen, setIsSuperAdminModalOpen] = useState(false);
  const [superAdminUsername, setSuperAdminUsername] = useState("admin");
  const [superAdminPassword, setSuperAdminPassword] = useState("");
  const [showSuperAdminPassword, setShowSuperAdminPassword] = useState(false);
  const [superAdminError, setSuperAdminError] = useState("");
  const [isSuperAdminLoggingIn, setIsSuperAdminLoggingIn] = useState(false);

  // 3. Dual-role toggle for guru_walikelas
  const [dualRoleMode, setDualRoleMode] = useState<"guru" | "wali">("guru");

  // 4. Dropdowns & filters (scoped to selectedMadrasah)
  const [dropdowns, setDropdowns] = useState<{
    kelas: string[];
    mapel: { kode: string; nama: string; kelompok?: string; kkm?: number }[];
    ekskul: string[];
  }>({ kelas: [], mapel: [], ekskul: [] });

  const [filterKelas, setFilterKelas] = useState("");
  const [filterTahun, setFilterTahun] = useState("2026/2027");
  const [filterSemester, setFilterSemester] = useState("1");
  const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriod[]>([]);
  const [activePeriod, setActivePeriodState] = useState<AcademicPeriod | null>(null);

  // 5. Modals state
  const [isLeggerOpen, setIsLeggerOpen] = useState(false);
  const [isCetakRaporOpen, setIsCetakRaporOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [leggerData, setLeggerData] = useState<LeggerResponse | null>(null);
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);

  // Inisialisasi awal
  useEffect(() => {
    initializeLocalStorage();
    const savedMid = localStorage.getItem("rapor_nusa_active_mid") as MadrasahId | null;
    if (savedMid === "mts" || savedMid === "ma") {
      handleSelectMadrasah(savedMid);
    }

    const timer = setTimeout(() => {
      setIsLoadingApp(false);
    }, 350);

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen(prev => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleSelectMadrasah = (mid: MadrasahId) => {
    setSelectedMadrasah(mid);
    localStorage.setItem("rapor_nusa_active_mid", mid);
    const cfg = getSchoolConfig(mid);
    setSchoolConfig(cfg);
    const opts = getDropdownOptions(mid);
    setDropdowns(opts);
    if (opts.kelas.length > 0) setFilterKelas(opts.kelas[0]);

    // Muat tahun ajaran & semester aktif
    const periods = getAcademicPeriods(mid);
    setAcademicPeriods(periods);
    const currentActivePeriod = getActivePeriod(mid);
    setActivePeriodState(currentActivePeriod);
    setFilterTahun(currentActivePeriod.tahun);
    setFilterSemester(currentActivePeriod.semester);

    setLoginError("");
  };

  const handleSelectPeriod = (periodId: string) => {
    if (!selectedMadrasah) return;
    const res = setActivePeriod(selectedMadrasah, periodId);
    if (res.success && res.period) {
      setActivePeriodState(res.period);
      setFilterTahun(res.period.tahun);
      setFilterSemester(res.period.semester);
      const cfg = getSchoolConfig(selectedMadrasah);
      setSchoolConfig(cfg);
    }
  };

  const handleSwitchMadrasah = (targetMid?: MadrasahId) => {
    if (currentUser && currentUser.role === "admin") {
      const nextMid: MadrasahId = targetMid || (selectedMadrasah === "mts" ? "ma" : "mts");
      setSelectedMadrasah(nextMid);
      setCurrentUser({
        ...currentUser,
        madrasah_id: nextMid,
      });
      localStorage.setItem("rapor_nusa_active_mid", nextMid);
      return;
    }
    setCurrentUser(null);
    setSelectedMadrasah(null);
    localStorage.removeItem("rapor_nusa_active_mid");
  };

  // Login handler
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMadrasah) return;
    setLoginError("");
    setIsLoggingIn(true);

    try {
      const res = await loginUser(selectedMadrasah, usernameInput, passwordInput);
      if (res.success && res.user) {
        setCurrentUser(res.user);

        // Jika guru adalah wali kelas, default ke kelas ampunya
        if (res.user.kelas_diampu && res.user.kelas_diampu !== "-") {
          const firstClass = res.user.kelas_diampu.split(",")[0].trim();
          setFilterKelas(firstClass);
          setDualRoleMode("wali");
        } else {
          setDualRoleMode("guru");
        }
      } else {
        setLoginError(res.message || "Gagal login. Periksa username dan kata sandi.");
      }
    } catch (err: any) {
      setLoginError("Terjadi kesalahan: " + err.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Super Admin direct login handler from front page
  const handleSuperAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuperAdminError("");
    setIsSuperAdminLoggingIn(true);

    try {
      const res = await loginUser("mts", superAdminUsername, superAdminPassword);
      if (res.success && res.user && (res.user.role === "admin" || res.user.is_super_admin)) {
        handleSelectMadrasah("mts");
        setCurrentUser({
          ...res.user,
          is_super_admin: true,
          role: "admin",
        });
        setIsSuperAdminModalOpen(false);
      } else {
        setSuperAdminError(res.message || "Gagal masuk. Username atau kata sandi admin utama salah!");
      }
    } catch (err: any) {
      setSuperAdminError("Terjadi kesalahan: " + err.message);
    } finally {
      setIsSuperAdminLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setUsernameInput("");
    setPasswordInput("");
    setShowPassword(false);
    setShowSuperAdminPassword(false);
  };

  // Buka Modal Legger
  const handleOpenLegger = (targetKelas?: string) => {
    if (!selectedMadrasah) return;
    const k = targetKelas || filterKelas || dropdowns.kelas[0];
    const data = getLeggerDataByKelas(selectedMadrasah, filterTahun, filterSemester, k);
    setLeggerData(data);
    setFilterKelas(k);
    setIsLeggerOpen(true);
  };

  // Buka Modal Cetak Rapor
  const handleOpenCetakRapor = (targetKelas?: string) => {
    if (!selectedMadrasah) return;
    const k = targetKelas || filterKelas || dropdowns.kelas[0];
    const data = getLeggerDataByKelas(selectedMadrasah, filterTahun, filterSemester, k);
    setLeggerData(data);
    setFilterKelas(k);
    setIsCetakRaporOpen(true);
  };

  // ================= VIEW 0: LOADING SCREEN =================
  if (isLoadingApp) {
    return (
      <main className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <div className="bg-white p-6 sm:p-8 max-w-sm w-full text-center space-y-4 rounded-2xl border border-slate-200 shadow-xl">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 p-2.5 border border-emerald-100 shadow-xs flex items-center justify-center">
            <img
              src="/logo.png"
              alt="Logo Nusa Lodoyo"
              className="w-full h-full object-contain animate-spin"
              style={{ animationDuration: "5s" }}
            />
          </div>
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 mb-2">
              Memuat Sistem...
            </span>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Rapor Digital Madrasah
            </h2>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Menyiapkan basis data MTs &amp; MA...
            </p>
          </div>
          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div className="bg-emerald-600 h-full w-2/3 animate-pulse rounded-full" />
          </div>
        </div>
      </main>
    );
  }

  // ================= VIEW 1: PILIHAN MADRASAH (MODERN CLEAN MADRASAH) =================
  if (!selectedMadrasah) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-900 to-emerald-950 flex flex-col justify-between p-4 sm:p-8 text-white relative">
        <div className="max-w-4xl w-full mx-auto my-auto py-6 sm:py-10 relative z-10">
          {/* Hero Header with Logo Utama */}
          <div className="text-center space-y-4 mb-8 sm:mb-12">
            <div className="flex flex-col items-center justify-center">
              <div className="relative mb-3 group">
                <div className="w-20 h-20 sm:w-24 sm:h-24 bg-white rounded-2xl p-2.5 sm:p-3 border border-slate-200/20 shadow-lg flex items-center justify-center">
                  <img
                    src="/logo.png"
                    alt="Logo Utama Rapor Digital Madrasah"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-950/60 text-emerald-300 font-semibold text-xs shadow-xs">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Kurikulum Madrasah &bull; KMA 1503 Tahun 2025</span>
              </div>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Rapor Digital Madrasah
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed px-2 font-normal">
              Sistem Penilaian Terpadu MTs Ma&apos;arif NU 2 Sutojayan &amp; MA Ma&apos;arif Nurus Salam Lodoyo.
            </p>

            {/* Tombol Masuk Admin Utama (Super Admin) */}
            <div className="pt-2 flex flex-col items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  setSuperAdminError("");
                  setSuperAdminPassword("");
                  setIsSuperAdminModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 text-white border border-slate-700 shadow-md hover:border-slate-600 transition text-xs font-semibold group cursor-pointer"
              >
                <Crown className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
                <span>Masuk sebagai Admin Utama</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </div>

          {/* Kartu Pilihan Dua Madrasah */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 max-w-3xl mx-auto">
            {/* KARTU 1: MTs Ma'arif NU 2 Sutojayan */}
            <div
              onClick={() => handleSelectMadrasah("mts")}
              className="bg-white text-slate-800 border border-slate-200 rounded-2xl p-6 sm:p-7 cursor-pointer transition-all duration-200 shadow-sm hover:shadow-xl hover:border-emerald-500 hover:-translate-y-1 flex flex-col justify-between group relative"
            >
              <div className="absolute top-4 right-4">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  35 Rombel
                </span>
              </div>

              <div>
                <div className="w-14 h-14 rounded-xl bg-slate-50 p-1.5 border border-slate-200 shadow-xs mb-4 flex items-center justify-center group-hover:scale-105 transition duration-200">
                  <img src="/logo-mts.png" alt="Logo MTs Ma'arif NU 2 Sutojayan" className="w-full h-full object-contain" />
                </div>
                
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 mb-2">
                  Jenjang MTs
                </span>
                
                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  MTs Ma&apos;arif NU 2 Sutojayan
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  LP Ma&apos;arif NU Kabupaten Blitar &bull; nusalodoyo.com
                </p>

                <div className="mt-5 pt-4 border-t border-slate-100 space-y-1.5 text-xs text-slate-600 font-medium">
                  <p>&bull; <strong>Peserta Didik:</strong> 1.280 Siswa Aktif (35 Rombel)</p>
                  <p>&bull; <strong>NSM / NPSN:</strong> 121235050045 / 20584989</p>
                  <p>&bull; <strong>Akreditasi:</strong> A (Unggul)</p>
                  <p>&bull; <strong>Kepala Madrasah:</strong> Ahmad Ulil Amin, Lc., M.S.I.</p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-emerald-700 group-hover:text-emerald-800">
                <span>Buka Rapor MTs</span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 group-hover:bg-emerald-600 group-hover:text-white text-emerald-700 border border-emerald-200 flex items-center justify-center transition">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>

            {/* KARTU 2: MA Ma'arif Nurus Salam */}
            <div
              onClick={() => handleSelectMadrasah("ma")}
              className="bg-white text-slate-800 border border-slate-200 rounded-2xl p-6 sm:p-7 cursor-pointer transition-all duration-200 shadow-sm hover:shadow-xl hover:border-emerald-500 hover:-translate-y-1 flex flex-col justify-between group relative"
            >
              <div className="absolute top-4 right-4">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-800 border border-teal-200">
                  Kelas X, XI, XII
                </span>
              </div>

              <div>
                <div className="w-14 h-14 rounded-xl bg-slate-50 p-1.5 border border-slate-200 shadow-xs mb-4 flex items-center justify-center group-hover:scale-105 transition duration-200">
                  <img src="/logo-ma.png" alt="Logo MA Ma'arif Nurus Salam" className="w-full h-full object-contain" />
                </div>
                
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 mb-2">
                  Jenjang MA
                </span>
                
                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  MA Ma&apos;arif Nurus Salam
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  Pondok Pesantren Nurus Salam Lodoyo &bull; nusalodoyo.com
                </p>

                <div className="mt-5 pt-4 border-t border-slate-100 space-y-1.5 text-xs text-slate-600 font-medium">
                  <p>&bull; <strong>Peminatan:</strong> IPA, IPS, Keagamaan</p>
                  <p>&bull; <strong>NSM / NPSN:</strong> 131235050062 / 75727401</p>
                  <p>&bull; <strong>Status:</strong> Terdaftar Kemenag</p>
                  <p>&bull; <strong>Kepala Madrasah:</strong> M. Zen Pamuji, S.Pd.</p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-emerald-700 group-hover:text-emerald-800">
                <span>Buka Rapor MA</span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 group-hover:bg-emerald-600 group-hover:text-white text-emerald-700 border border-emerald-200 flex items-center justify-center transition">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Khusus Login Admin Utama (Super Admin) */}
        {isSuperAdminModalOpen && (
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden my-auto text-slate-800">
              {/* Header Box */}
              <div className="p-6 text-center text-white relative bg-slate-900 border-b border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsSuperAdminModalOpen(false)}
                  className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
                  title="Tutup Modal"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="w-12 h-12 rounded-xl bg-amber-400 text-slate-900 p-2 mx-auto mb-2.5 flex items-center justify-center shadow-sm">
                  <Crown className="w-6 h-6" />
                </div>

                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30 uppercase mb-1">
                  Kredensial Super Admin
                </span>

                <h3 className="text-base font-bold text-white mt-1">
                  Masuk sebagai Admin Utama
                </h3>
                <p className="text-xs text-slate-400 font-normal">
                  Akses terpadu MTs Ma&apos;arif NU 2 &amp; MA Ma&apos;arif Nurus Salam
                </p>
              </div>

              {/* Form Box */}
              <div className="p-6 space-y-4 bg-white">
                {superAdminError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs font-semibold flex items-start gap-2">
                    <span className="text-red-600">⚠️</span>
                    <span>{superAdminError}</span>
                  </div>
                )}

                <form onSubmit={handleSuperAdminLogin} className="space-y-3.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Username:
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Username admin"
                      value={superAdminUsername}
                      onChange={e => setSuperAdminUsername(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Kata Sandi:
                    </label>
                    <div className="relative">
                      <input
                        type={showSuperAdminPassword ? "text" : "password"}
                        required
                        placeholder="Masukkan kata sandi admin"
                        value={superAdminPassword}
                        onChange={e => setSuperAdminPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSuperAdminPassword(prev => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 focus:outline-none"
                        title={showSuperAdminPassword ? "Sembunyikan kata sandi" : "Intip kata sandi"}
                        aria-label={showSuperAdminPassword ? "Sembunyikan kata sandi" : "Intip kata sandi"}
                      >
                        {showSuperAdminPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSuperAdminLoggingIn}
                    className="w-full py-2.5 btn-primary text-xs font-bold disabled:opacity-50 mt-2 flex items-center justify-center gap-2 shadow-sm"
                  >
                    {isSuperAdminLoggingIn ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memverifikasi...</span>
                      </>
                    ) : (
                      <span>Masuk ke Dashboard Admin &rarr;</span>
                    )}
                  </button>
                </form>

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setIsSuperAdminModalOpen(false)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800 underline"
                  >
                    Batal dan kembali
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <footer className="text-center text-xs text-slate-500 pb-4 relative z-10 font-normal">
          &copy; {new Date().getFullYear()} Rapor Digital Madrasah &bull; MTs &amp; MA Nusalodoyo
        </footer>
      </main>
    );
  }

  // ================= VIEW 2: LOGIN SCREEN PER MADRASAH =================
  if (!currentUser) {
    const isMts = selectedMadrasah === "mts";
    const activeCfg = schoolConfig || getSchoolConfig(selectedMadrasah);

    return (
      <main className="min-h-screen bg-slate-900 flex items-center justify-center p-3 sm:p-6 relative">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden my-auto">
          {/* Header Box Clean Madrasah */}
          <div className="p-6 text-center text-white relative bg-emerald-800 border-b border-emerald-700">
            <button
              onClick={() => handleSwitchMadrasah()}
              className="absolute top-4 left-4 px-2.5 py-1 text-xs rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium flex items-center gap-1 transition"
              title="Ganti Lembaga"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Ganti</span>
            </button>

            <div className="w-16 h-16 rounded-xl bg-white p-1.5 flex items-center justify-center mx-auto mb-3 shadow-md border border-emerald-600">
              <img
                src={isMts ? "/logo-mts.png" : "/logo-ma.png"}
                alt={isMts ? "Logo MTs" : "Logo MA"}
                className="w-full h-full object-contain"
              />
            </div>
            
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-900 mb-1.5">
              {activeCfg.jenjang} &bull; KMA 1503 Tahun 2025
            </span>
            
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-white leading-tight">
              {activeCfg.nama_madrasah}
            </h2>
            <p className="text-xs text-emerald-200 font-normal mt-0.5">
              {activeCfg.nama_yayasan}
            </p>
          </div>

          {/* Form Box */}
          <div className="p-6 space-y-4 bg-white">
            {loginError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs font-semibold flex items-start gap-2">
                <span className="text-red-600">⚠️</span>
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Username / Email / No. WhatsApp:
                </label>
                <input
                  type="text"
                  required
                  placeholder="Isikan username, email, atau no. WhatsApp"
                  value={usernameInput}
                  onChange={e => setUsernameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                />
                <p className="text-[11px] text-slate-500 font-normal mt-1">
                  Gunakan Username, Email, atau Nomor WhatsApp profil Anda.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Kata Sandi:
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="Masukkan kata sandi"
                    value={passwordInput}
                    onChange={e => setPasswordInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 focus:outline-none"
                    title={showPassword ? "Sembunyikan kata sandi" : "Intip kata sandi"}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Intip kata sandi"}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full py-2.5 btn-primary text-xs font-bold disabled:opacity-50 mt-2 flex items-center justify-center gap-2 shadow-sm"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi...</span>
                  </>
                ) : (
                  <span>Masuk ke Sistem &rarr;</span>
                )}
              </button>
            </form>

            {/* Security & Assistance Note */}
            <div className="pt-3 border-t border-slate-100 text-center space-y-1.5">
              <p className="text-xs text-slate-500 font-normal">
                Akses khusus Pendidik &amp; Tenaga Kependidikan {activeCfg.nama_madrasah}.
              </p>
              <button
                type="button"
                onClick={() => handleSwitchMadrasah()}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Pilih Lembaga Lain</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // ================= VIEW 3: MAIN DASHBOARD POST-LOGIN =================
  const activeCfg = schoolConfig || getSchoolConfig(selectedMadrasah);
  const isTeacherUser = currentUser.role !== "admin" && currentUser.role !== "kamad";
  const isDualRole = isTeacherUser || currentUser.role === "guru_walikelas" || Boolean(currentUser.kelas_diampu && currentUser.kelas_diampu !== "-");

  return (
    <div className={`min-h-screen bg-slate-50 flex flex-col ${isCetakRaporOpen ? "print:bg-white print:p-0 print:m-0" : ""}`}>
      <div className="no-print">
        <Navbar
          currentUser={currentUser}
          currentConfig={activeCfg}
          activePeriod={activePeriod || undefined}
          academicPeriods={academicPeriods}
          onSelectPeriod={handleSelectPeriod}
          onLogout={handleLogout}
          onSwitchMadrasah={handleSwitchMadrasah}
          onOpenLegger={() => handleOpenLegger()}
          onOpenCetakRapor={() => handleOpenCetakRapor()}
          onOpenSearch={() => setIsSearchOpen(true)}
          isWali={isTeacherUser || currentUser.role === "wali_kelas" || currentUser.role === "guru_walikelas" || isDualRole}
          dualRoleMode={dualRoleMode}
          onToggleDualRole={isTeacherUser ? mode => setDualRoleMode(mode) : undefined}
          kelasDiampu={currentUser.kelas_diampu && currentUser.kelas_diampu !== "-" ? currentUser.kelas_diampu : undefined}
          onToggleMobileMenu={() => setIsMobileSidebarOpen(prev => !prev)}
        />
      </div>

      <main className="no-print flex-1 w-full flex flex-col">
        {/* 1. VIEW ADMIN / OPERATOR */}
        {currentUser.role === "admin" && (
          <AdminDashboard
            madrasahId={selectedMadrasah}
            config={activeCfg}
            allKelas={dropdowns.kelas}
            allMapel={dropdowns.mapel}
            onConfigUpdated={cfg => setSchoolConfig(cfg)}
            onSwitchMadrasah={handleSwitchMadrasah}
            isMobileSidebarOpen={isMobileSidebarOpen}
            onCloseMobileSidebar={() => setIsMobileSidebarOpen(false)}
            onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
            currentUser={currentUser}
          />
        )}

        {/* 2. VIEW GURU MAPEL */}
        {isTeacherUser && dualRoleMode === "guru" && (
          <GuruDashboard
            madrasahId={selectedMadrasah}
            currentUser={currentUser}
            config={activeCfg}
            allKelas={dropdowns.kelas}
            allMapel={dropdowns.mapel}
            allEkskul={dropdowns.ekskul}
            tahun={filterTahun}
            semester={filterSemester}
            activePeriodLabel={activePeriod?.label}
            onSwitchToWali={() => setDualRoleMode("wali")}
            onUserUpdated={u => setCurrentUser(u)}
            onLogout={handleLogout}
            isMobileSidebarOpen={isMobileSidebarOpen}
            onCloseMobileSidebar={() => setIsMobileSidebarOpen(false)}
            onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          />
        )}

        {/* 3. VIEW WALI KELAS */}
        {isTeacherUser && dualRoleMode === "wali" && (
          <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5">
            <WaliDashboard
              madrasahId={selectedMadrasah}
              currentUser={currentUser}
              config={activeCfg}
              allKelas={dropdowns.kelas}
              allMapel={dropdowns.mapel}
              allEkskul={dropdowns.ekskul}
              tahun={filterTahun}
              semester={filterSemester}
              activePeriodLabel={activePeriod?.label}
              onOpenLegger={k => handleOpenLegger(k)}
              onOpenCetakRapor={k => handleOpenCetakRapor(k)}
              onSwitchToGuru={() => setDualRoleMode("guru")}
            />
          </div>
        )}

        {/* 4. VIEW KEPALA MADRASAH (KAMAD) */}
        {currentUser.role === "kamad" && (
          <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5">
            <div className="bg-white p-6 border border-slate-200 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 mb-2">
                  Kepala Madrasah &bull; {activeCfg.jenjang}
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {currentUser.nama_user}
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  {activeCfg.nama_madrasah} &bull; NSM: {activeCfg.nsm}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleOpenLegger()}
                  className="btn-secondary px-4 py-2 text-xs font-semibold flex items-center gap-2"
                >
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  <span>Tinjau Legger Kelas</span>
                </button>
                <button
                  onClick={() => handleOpenCetakRapor()}
                  className="btn-primary px-4 py-2 text-xs font-semibold flex items-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Lembar Rapor</span>
                </button>
              </div>
            </div>

            {/* Monitoring per Rombel */}
            <div className="bg-white p-5 border border-slate-200 rounded-xl space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Monitoring Progres Nilai Seluruh Rombel ({dropdowns.kelas.length} Kelas)
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  KMA 1503 Tahun 2025
                </span>
              </div>
              <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                {dropdowns.kelas.map(k => (
                  <div
                    key={k}
                    onClick={() => handleOpenLegger(k)}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 shadow-xs cursor-pointer transition text-center space-y-1 group"
                  >
                    <span className="text-xs font-bold text-slate-800 group-hover:text-emerald-900 block">
                      Kelas {k}
                    </span>
                    <span className="text-[11px] text-emerald-700 font-semibold block">
                      Lihat Legger &rarr;
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MODALS */}
      <LeggerModal
        isOpen={isLeggerOpen}
        onClose={() => setIsLeggerOpen(false)}
        leggerData={leggerData}
        tahun={filterTahun}
        semester={filterSemester}
        kelas={filterKelas}
        config={activeCfg}
      />

      <CetakRaporModal
        isOpen={isCetakRaporOpen}
        onClose={() => setIsCetakRaporOpen(false)}
        leggerData={leggerData}
        tahun={filterTahun}
        semester={filterSemester}
        kelas={filterKelas}
        config={activeCfg}
        currentUser={currentUser}
      />

      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        madrasahId={selectedMadrasah}
        schoolName={activeCfg.nama_madrasah}
      />
    </div>
  );
}
