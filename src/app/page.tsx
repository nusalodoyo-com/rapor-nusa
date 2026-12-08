"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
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
  getAllUsers,
  getAllSiswa,
  getHomeroomAssignments,
  getDropdownOptions,
  getLeggerDataByKelas,
  getMatriksNilaiMadrasah,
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
  ArrowRight,
  ChevronLeft,
  Sparkles,
  Crown,
  X,
  Loader2,
  Eye,
  EyeOff,
  BarChart3,
  Printer,
  UserCog,
} from "lucide-react";

const ProfilGuruModal = dynamic(() => import("@/components/guru/ProfilGuruModal"), {
  ssr: false,
});
const WelcomeGuruModal = dynamic(() => import("@/components/guru/WelcomeGuruModal"), {
  ssr: false,
});

const SESSION_STORAGE_KEY = "rapor_nusa_session_v1";

interface PersistedSession {
  madrasahId: MadrasahId;
  userId: string;
  username: string;
  role: User["role"];
  is_super_admin?: boolean;
  dualRoleMode?: "guru" | "wali";
}

interface LandingCardSummary {
  config: SchoolConfig;
  siswaCount: number;
  kelasCount: number;
}

function savePersistedSession(session: PersistedSession | null) {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

function loadPersistedSession(): PersistedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    if (
      (parsed.madrasahId === "mts" || parsed.madrasahId === "ma") &&
      typeof parsed.userId === "string" &&
      typeof parsed.username === "string" &&
      typeof parsed.role === "string"
    ) {
      return parsed as PersistedSession;
    }
    return null;
  } catch {
    return null;
  }
}

function rehydrateUserFromSession(session: PersistedSession): User | null {
  const mid = session.madrasahId;

  // Super Admin terpadu (tidak tersimpan di array guru per madrasah)
  if (session.is_super_admin || session.userId === "super-admin-nusa") {
    return {
      id: "super-admin-nusa",
      madrasah_id: mid,
      username: session.username,
      nama_user: "Administrator Utama (MTs & MA)",
      role: "admin",
      kelas_diampu: "Semua",
      is_super_admin: true,
    };
  }

  const users = getAllUsers(mid);
  const found =
    users.find(u => u.id === session.userId) ||
    users.find(u => u.username.toLowerCase() === session.username.toLowerCase());
  if (!found) return null;

  // Jaga role admin & kamad agar tidak tertimpa homeroom
  if (found.role === "admin" || found.role === "kamad") {
    return { ...found, madrasah_id: mid };
  }

  // Re-enrich peran Wali Kelas dari homeroom assignments
  const myHomerooms = getHomeroomAssignments(mid).filter(h => h.wali_guru_id === found.id);
  if (myHomerooms.length > 0) {
    return {
      ...found,
      madrasah_id: mid,
      role: "guru_walikelas",
      kelas_diampu: myHomerooms.map(h => h.kelas).join(", "),
    };
  }

  return { ...found, madrasah_id: mid };
}

export default function HomePage() {
  // 1. Multi-Madrasah Tenant State
  const [selectedMadrasah, setSelectedMadrasah] = useState<MadrasahId | null>(null);
  const [landingSummary, setLandingSummary] = useState<{
    mts: LandingCardSummary;
    ma: LandingCardSummary;
  } | null>(null);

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
  const [cetakInitialNis, setCetakInitialNis] = useState<string | undefined>(undefined);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState(false);
  const [leggerData, setLeggerData] = useState<LeggerResponse | null>(null);
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);

  const refreshLandingSummary = useCallback(() => {
    setLandingSummary({
      mts: {
        config: getSchoolConfig("mts"),
        siswaCount: getAllSiswa("mts").length,
        kelasCount: getDropdownOptions("mts").kelas.length,
      },
      ma: {
        config: getSchoolConfig("ma"),
        siswaCount: getAllSiswa("ma").length,
        kelasCount: getDropdownOptions("ma").kelas.length,
      },
    });
  }, []);

  const loadMadrasahContext = useCallback((mid: MadrasahId, preferredKelas?: string) => {
    setSelectedMadrasah(mid);
    localStorage.setItem("rapor_nusa_active_mid", mid);
    const cfg = getSchoolConfig(mid);
    setSchoolConfig(cfg);
    const opts = getDropdownOptions(mid);
    setDropdowns(opts);

    if (preferredKelas && opts.kelas.includes(preferredKelas)) {
      setFilterKelas(preferredKelas);
    } else if (opts.kelas.length > 0) {
      setFilterKelas(opts.kelas[0]);
    } else {
      setFilterKelas("");
    }

    const periods = getAcademicPeriods(mid);
    setAcademicPeriods(periods);
    const currentActivePeriod = getActivePeriod(mid);
    setActivePeriodState(currentActivePeriod);
    setFilterTahun(currentActivePeriod.tahun);
    setFilterSemester(currentActivePeriod.semester);
    setLoginError("");

    return opts;
  }, []);

  // Inisialisasi awal + rehydrate sesi login yang tersimpan
  useEffect(() => {
    initializeLocalStorage();
    refreshLandingSummary();

    const savedSession = loadPersistedSession();
    if (savedSession) {
      const restoredUser = rehydrateUserFromSession(savedSession);
      if (restoredUser) {
        const isNonAdminWali =
          restoredUser.role !== "admin" &&
          restoredUser.role !== "kamad" &&
          Boolean(
            restoredUser.kelas_diampu &&
              restoredUser.kelas_diampu !== "-" &&
              restoredUser.kelas_diampu !== "Semua"
          );
        const preferredKelas = isNonAdminWali
          ? restoredUser.kelas_diampu!.split(",")[0].trim()
          : undefined;
        loadMadrasahContext(savedSession.madrasahId, preferredKelas);
        setCurrentUser(restoredUser);
        if (savedSession.dualRoleMode === "guru" || savedSession.dualRoleMode === "wali") {
          setDualRoleMode(isNonAdminWali ? savedSession.dualRoleMode : "guru");
        } else {
          setDualRoleMode(isNonAdminWali ? "wali" : "guru");
        }
      } else {
        savePersistedSession(null);
        const savedMid = localStorage.getItem("rapor_nusa_active_mid") as MadrasahId | null;
        if (savedMid === "mts" || savedMid === "ma") {
          loadMadrasahContext(savedMid);
        }
      }
    } else {
      const savedMid = localStorage.getItem("rapor_nusa_active_mid") as MadrasahId | null;
      if (savedMid === "mts" || savedMid === "ma") {
        loadMadrasahContext(savedMid);
      }
    }

    const timer = setTimeout(() => {
      setIsLoadingApp(false);
    }, 300);

    return () => {
      clearTimeout(timer);
    };
  }, [loadMadrasahContext, refreshLandingSummary]);

  // Shortcut Ctrl+K hanya aktif saat sudah login
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        if (!currentUser) return;
        e.preventDefault();
        setIsSearchOpen(prev => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentUser]);

  // Persist sesi setiap kali user / madrasah / dualRoleMode berubah
  useEffect(() => {
    if (!currentUser || !selectedMadrasah) return;
    savePersistedSession({
      madrasahId: selectedMadrasah,
      userId: currentUser.id,
      username: currentUser.username,
      role: currentUser.role,
      is_super_admin: currentUser.is_super_admin,
      dualRoleMode,
    });
  }, [currentUser, selectedMadrasah, dualRoleMode]);

  // Buka Welcome Modal otomatis 1x saat login (berlaku untuk Guru & Wali Kelas, tidak re-pop saat pindah tab)
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      currentUser?.id &&
      currentUser.role !== "admin" &&
      currentUser.role !== "kamad"
    ) {
      const dismissed = localStorage.getItem(`rapor_nusa_welcome_dismissed_${currentUser.id}`);
      if (dismissed !== "true") {
        setIsWelcomeModalOpen(true);
      }
    }
  }, [currentUser?.id, currentUser?.role]);

  const handleSelectMadrasah = (mid: MadrasahId) => {
    loadMadrasahContext(mid);
  };

  const handleSelectPeriod = (periodId: string) => {
    if (!selectedMadrasah) return;
    const res = setActivePeriod(selectedMadrasah, periodId);
    if (res.success && res.period) {
      setActivePeriodState(res.period);
      setFilterTahun(res.period.tahun);
      setFilterSemester(res.period.semester);
      setAcademicPeriods(getAcademicPeriods(selectedMadrasah));
      const cfg = getSchoolConfig(selectedMadrasah);
      setSchoolConfig(cfg);
    }
  };

  const handleMasterDataUpdated = useCallback(() => {
    if (!selectedMadrasah) return;
    const opts = getDropdownOptions(selectedMadrasah);
    setDropdowns(opts);
    setFilterKelas(prev => (prev && opts.kelas.includes(prev) ? prev : opts.kelas[0] || ""));
    setSchoolConfig(getSchoolConfig(selectedMadrasah));
    setAcademicPeriods(getAcademicPeriods(selectedMadrasah));
    const curAct = getActivePeriod(selectedMadrasah);
    setActivePeriodState(curAct);
    setFilterTahun(curAct.tahun);
    setFilterSemester(curAct.semester);
    refreshLandingSummary();
  }, [selectedMadrasah, refreshLandingSummary]);

  const handleSwitchMadrasah = (targetMid?: MadrasahId) => {
    // Validasi ketat agar SyntheticEvent tidak pernah dianggap sebagai MadrasahId
    const validTarget: MadrasahId | undefined =
      targetMid === "mts" || targetMid === "ma" ? targetMid : undefined;

    if (currentUser && currentUser.role === "admin" && currentUser.is_super_admin) {
      const nextMid: MadrasahId = validTarget || (selectedMadrasah === "mts" ? "ma" : "mts");
      loadMadrasahContext(nextMid);
      setCurrentUser({
        ...currentUser,
        madrasah_id: nextMid,
      });
      setIsLeggerOpen(false);
      setIsCetakRaporOpen(false);
      setIsSearchOpen(false);
      return;
    }

    if (currentUser) {
      const confirmed = window.confirm(
        "Beralih ke lembaga madrasah lain akan mengeluarkan sesi Anda saat ini. Lanjutkan?"
      );
      if (!confirmed) return;
    }

    savePersistedSession(null);
    setCurrentUser(null);
    setIsProfileModalOpen(false);
    setIsWelcomeModalOpen(false);
    setIsLeggerOpen(false);
    setIsCetakRaporOpen(false);
    setIsSearchOpen(false);

    if (validTarget) {
      loadMadrasahContext(validTarget);
    } else {
      setSelectedMadrasah(null);
      localStorage.removeItem("rapor_nusa_active_mid");
      refreshLandingSummary();
    }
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
        const user = res.user;
        const opts = getDropdownOptions(selectedMadrasah);
        setDropdowns(opts);

        const isNonAdminWali =
          user.role !== "admin" &&
          user.role !== "kamad" &&
          Boolean(user.kelas_diampu && user.kelas_diampu !== "-" && user.kelas_diampu !== "Semua");

        if (isNonAdminWali) {
          const firstClass = user.kelas_diampu!.split(",")[0].trim();
          setFilterKelas(firstClass || opts.kelas[0] || "");
          setDualRoleMode("wali");
        } else {
          // Untuk Admin, Kamad, dan Guru Mapel biasa: pastikan filterKelas adalah kelas pertama yang valid (bukan "Semua")
          setFilterKelas(opts.kelas[0] || "");
          setDualRoleMode("guru");
        }

        setCurrentUser(user);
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
        const opts = loadMadrasahContext("mts");
        setFilterKelas(opts.kelas[0] || "");
        setDualRoleMode("guru");
        setCurrentUser({
          ...res.user,
          is_super_admin: true,
          role: "admin",
        });
        setSuperAdminPassword("");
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
    savePersistedSession(null);
    setCurrentUser(null);
    setUsernameInput("");
    setPasswordInput("");
    setSuperAdminPassword("");
    setShowPassword(false);
    setShowSuperAdminPassword(false);
    setIsProfileModalOpen(false);
    setIsWelcomeModalOpen(false);
    setIsLeggerOpen(false);
    setIsCetakRaporOpen(false);
    setCetakInitialNis(undefined);
    setIsSearchOpen(false);
  };

  // Buka Modal Legger
  const handleOpenLegger = (targetKelas?: string) => {
    if (!selectedMadrasah) return;
    const fallbackKelas = dropdowns.kelas[0] || "";
    const candidate = targetKelas || (filterKelas && filterKelas !== "Semua" ? filterKelas : fallbackKelas);
    const k = candidate || fallbackKelas;
    if (!k) return;
    const data = getLeggerDataByKelas(selectedMadrasah, filterTahun, filterSemester, k);
    setLeggerData(data);
    setFilterKelas(k);
    setIsLeggerOpen(true);
  };

  // Buka Modal Cetak Rapor
  const handleOpenCetakRapor = (targetKelas?: string, targetNis?: string) => {
    if (!selectedMadrasah) return;
    const fallbackKelas = dropdowns.kelas[0] || "";
    const candidate = targetKelas || (filterKelas && filterKelas !== "Semua" ? filterKelas : fallbackKelas);
    const k = candidate || fallbackKelas;
    if (!k) return;
    const data = getLeggerDataByKelas(selectedMadrasah, filterTahun, filterSemester, k);
    setLeggerData(data);
    setFilterKelas(k);
    setCetakInitialNis(targetNis);
    setIsCetakRaporOpen(true);
  };

  // Matriks progres riil untuk Dashboard Kepala Madrasah (Kamad)
  const kamadMatriks = useMemo(() => {
    if (!selectedMadrasah || currentUser?.role !== "kamad") return null;
    return getMatriksNilaiMadrasah(selectedMadrasah, filterTahun, filterSemester);
  }, [selectedMadrasah, currentUser?.role, filterTahun, filterSemester]);

  // ================= VIEW 0: RETRO LOADING SCREEN =================
  if (isLoadingApp) {
    return (
      <main className="min-h-screen bg-[#07130a] retro-dark-grid flex flex-col items-center justify-center p-4">
        <div className="card-retro bg-white p-6 sm:p-8 max-w-sm w-full text-center space-y-4 border-3 border-retro-border shadow-[8px_8px_0px_0px_#00ab00] animate-pulse">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#06330b] p-2.5 border-2 border-retro-border shadow-retro-sm flex items-center justify-center">
            <img
              src="/logo.png"
              alt="Logo Nusa Lodoyo"
              className="w-full h-full object-contain animate-spin"
              style={{ animationDuration: "5s" }}
            />
          </div>
          <div>
            <span className="badge-retro bg-retro-yellow text-retro-black text-[10px] mb-2 font-black uppercase">
              MEMUAT SISTEM...
            </span>
            <h2 className="text-sm sm:text-base font-black text-retro-black uppercase tracking-tight">
              PORTAL RAPOR INTERNAL NUSALODOYO
            </h2>
            <p className="text-xs text-slate-500 font-bold mt-1">
              Menyiapkan basis data MTs &amp; MA...
            </p>
          </div>
          <div className="w-full bg-slate-100 h-2.5 rounded-full border-2 border-retro-border overflow-hidden">
            <div className="bg-brand-500 h-full w-2/3 animate-pulse" />
          </div>
        </div>
      </main>
    );
  }

  // ================= VIEW 1: PILIHAN MADRASAH (BOLD RETRO-MODERNISM) =================
  if (!selectedMadrasah) {
    const mtsCfg = landingSummary?.mts.config || getSchoolConfig("mts");
    const maCfg = landingSummary?.ma.config || getSchoolConfig("ma");
    const mtsSiswaCount = landingSummary?.mts.siswaCount ?? getAllSiswa("mts").length;
    const maSiswaCount = landingSummary?.ma.siswaCount ?? getAllSiswa("ma").length;
    const mtsKelasCount = landingSummary?.mts.kelasCount ?? getDropdownOptions("mts").kelas.length;
    const maKelasCount = landingSummary?.ma.kelasCount ?? getDropdownOptions("ma").kelas.length;

    return (
      <main className="min-h-screen bg-[#07130a] retro-dark-grid flex flex-col justify-between p-4 sm:p-8 text-white relative">
        <div className="max-w-4xl w-full mx-auto my-auto py-6 sm:py-10 relative z-10">
          {/* Hero Header with Logo Utama */}
          <div className="text-center space-y-4 mb-8 sm:mb-12">
            <div className="flex flex-col items-center justify-center">
              <div className="relative mb-4 group cursor-pointer">
                <div className="w-24 h-24 sm:w-32 sm:h-32 bg-white rounded-2xl p-2.5 sm:p-3 border-3 border-retro-black shadow-[6px_6px_0px_0px_#00ab00] group-hover:shadow-[8px_8px_0px_0px_#ffc83b] group-hover:-translate-y-1 transition-all duration-200 flex items-center justify-center">
                  <img
                    src="/logo.png"
                    alt="Logo Utama Rapor Digital Madrasah"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-lg border-2 border-retro-border bg-retro-yellow text-retro-black font-black text-[11px] sm:text-xs uppercase tracking-wider shadow-retro-sm">
                <Sparkles className="w-4 h-4 text-retro-black" />
                <span>STANDAR KMA NOMOR 1503 TAHUN 2025</span>
              </div>
            </div>

            <h1 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight uppercase text-white drop-shadow-[2px_2px_0px_#00ab00]">
              PORTAL RAPOR INTERNAL NUSALODOYO
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed px-2 font-medium">
              Sistem Penilaian &amp; Rapor Internal Terpadu KMA 1503 Tahun 2025 • {mtsCfg.nama_madrasah} &amp; {maCfg.nama_madrasah}.
            </p>

            {/* Tombol Khusus Login Admin Utama (Super Admin) */}
            <div className="pt-2 sm:pt-4 flex flex-col items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  setSuperAdminError("");
                  setSuperAdminPassword("");
                  setIsSuperAdminModalOpen(true);
                }}
                className="btn-retro bg-gradient-to-r from-retro-yellow via-amber-300 to-retro-yellow hover:from-amber-400 hover:to-amber-300 text-retro-black font-black text-xs sm:text-sm px-6 sm:px-8 py-3.5 rounded-2xl border-3 border-retro-border shadow-[4px_4px_0px_0px_#ffffff] hover:shadow-[6px_6px_0px_0px_#00ab00] hover:-translate-y-0.5 active:translate-x-0.5 transition-all flex items-center justify-center gap-2.5 uppercase tracking-wider group"
              >
                <Crown className="w-5 h-5 text-retro-black group-hover:scale-110 transition-transform flex-shrink-0" />
                <span>LOGIN ADMIN UTAMA (SUPER ADMIN)</span>
                <ArrowRight className="w-4 h-4 text-retro-black group-hover:translate-x-1 transition-transform flex-shrink-0" />
              </button>
              <p className="text-[11px] text-emerald-200/90 font-bold mt-2 text-center">
                Akses Terpadu Seluruh Data {mtsCfg.nama_madrasah} &amp; {maCfg.nama_madrasah}
              </p>
            </div>
          </div>

          {/* Kartu Pilihan Dua Madrasah (Dinamis dari SchoolConfig & Database Siswa) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 max-w-3xl mx-auto">
            {/* KARTU 1: MTs */}
            <div
              onClick={() => handleSelectMadrasah("mts")}
              className="bg-retro-cream text-retro-black border-3 border-retro-border rounded-2xl p-6 sm:p-7 cursor-pointer transition-all duration-200 shadow-retro-lg hover:shadow-retro-xl hover:-translate-x-1 hover:-translate-y-1 flex flex-col justify-between group relative"
            >
              <div className="absolute top-3 right-3">
                <span className="badge-retro bg-brand-500 text-white">
                  {mtsKelasCount} Rombel
                </span>
              </div>

              <div>
                <div className="w-14 h-14 rounded-xl bg-white p-1.5 border-2 border-retro-border shadow-retro-sm mb-4 group-hover:rotate-3 transition duration-200">
                  <img src={mtsCfg.logo_url || "/logo-mts.png"} alt={`Logo ${mtsCfg.nama_madrasah}`} className="w-full h-full object-contain" />
                </div>

                <span className="badge-retro bg-retro-yellow text-retro-black mb-2">
                  Jenjang {mtsCfg.jenjang}
                </span>

                <h3 className="text-lg sm:text-xl font-black text-retro-black uppercase leading-tight mt-1">
                  {mtsCfg.nama_madrasah}
                </h3>
                <p className="text-xs text-slate-600 font-bold mt-1">
                  {mtsCfg.nama_yayasan} • {mtsCfg.website || "nusalodoyo.com"}
                </p>

                <div className="mt-5 pt-4 border-t-2 border-dashed border-slate-300 space-y-1.5 text-xs text-slate-700 font-semibold">
                  <p>• <strong>Peserta Didik:</strong> {mtsSiswaCount.toLocaleString("id-ID")} Siswa Aktif ({mtsKelasCount} Rombel)</p>
                  <p>• <strong>NSM / NPSN:</strong> {mtsCfg.nsm} / {mtsCfg.npsn}</p>
                  <p>• <strong>Akreditasi:</strong> {mtsCfg.akreditasi}</p>
                  <p>• <strong>Kepala Madrasah:</strong> {mtsCfg.kepala_madrasah}</p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t-2 border-retro-border flex items-center justify-between text-xs font-black uppercase text-brand-700 group-hover:text-retro-black">
                <span>Buka Rapor {mtsCfg.jenjang}</span>
                <span className="w-8 h-8 rounded-lg bg-brand-500 text-white border-2 border-retro-border shadow-retro-sm flex items-center justify-center group-hover:translate-x-1 transition">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>

            {/* KARTU 2: MA */}
            <div
              onClick={() => handleSelectMadrasah("ma")}
              className="bg-retro-cream text-retro-black border-3 border-retro-border rounded-2xl p-6 sm:p-7 cursor-pointer transition-all duration-200 shadow-retro-lg hover:shadow-retro-xl hover:-translate-x-1 hover:-translate-y-1 flex flex-col justify-between group relative"
            >
              <div className="absolute top-3 right-3">
                <span className="badge-retro bg-retro-blue text-white">
                  {maKelasCount} Rombel
                </span>
              </div>

              <div>
                <div className="w-14 h-14 rounded-xl bg-white p-1.5 border-2 border-retro-border shadow-retro-sm mb-4 group-hover:rotate-3 transition duration-200">
                  <img src={maCfg.logo_url || "/logo-ma.png"} alt={`Logo ${maCfg.nama_madrasah}`} className="w-full h-full object-contain" />
                </div>

                <span className="badge-retro bg-retro-yellow text-retro-black mb-2">
                  Jenjang {maCfg.jenjang}
                </span>

                <h3 className="text-lg sm:text-xl font-black text-retro-black uppercase leading-tight mt-1">
                  {maCfg.nama_madrasah}
                </h3>
                <p className="text-xs text-slate-600 font-bold mt-1">
                  {maCfg.nama_yayasan} • {maCfg.website || "nusalodoyo.com"}
                </p>

                <div className="mt-5 pt-4 border-t-2 border-dashed border-slate-300 space-y-1.5 text-xs text-slate-700 font-semibold">
                  <p>• <strong>Peserta Didik:</strong> {maSiswaCount.toLocaleString("id-ID")} Siswa Aktif ({maKelasCount} Rombel)</p>
                  <p>• <strong>NSM / NPSN:</strong> {maCfg.nsm} / {maCfg.npsn}</p>
                  <p>• <strong>Status:</strong> {maCfg.akreditasi}</p>
                  <p>• <strong>Kepala Madrasah:</strong> {maCfg.kepala_madrasah}</p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t-2 border-retro-border flex items-center justify-between text-xs font-black uppercase text-brand-700 group-hover:text-retro-black">
                <span>Buka Rapor {maCfg.jenjang}</span>
                <span className="w-8 h-8 rounded-lg bg-brand-500 text-white border-2 border-retro-border shadow-retro-sm flex items-center justify-center group-hover:translate-x-1 transition">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Khusus Login Admin Utama (Super Admin) */}
        {isSuperAdminModalOpen && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border-3 border-retro-border shadow-retro-xl max-w-md w-full overflow-hidden my-auto text-retro-black">
              <div className="p-5 text-center text-white relative bg-[#06330b] border-b-3 border-retro-border">
                <button
                  type="button"
                  onClick={() => setIsSuperAdminModalOpen(false)}
                  className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition border border-white/20"
                  title="Tutup Modal"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="w-14 h-14 rounded-2xl bg-retro-yellow text-retro-black p-2 mx-auto mb-3 border-2 border-retro-border shadow-retro-sm flex items-center justify-center">
                  <Crown className="w-8 h-8 fill-retro-black" />
                </div>

                <span className="badge-retro bg-retro-yellow text-retro-black text-[10px] font-black uppercase mb-1">
                  Kredensial Super Admin
                </span>

                <h3 className="text-base sm:text-lg font-black uppercase tracking-tight text-white mt-1">
                  LOGIN ADMIN UTAMA
                </h3>
                <p className="text-[11px] text-emerald-200 font-bold">
                  Akses Terpadu {mtsCfg.nama_madrasah} &amp; {maCfg.nama_madrasah}
                </p>
              </div>

              <div className="p-5 sm:p-6 space-y-4 bg-retro-cream">
                {superAdminError && (
                  <div className="p-3 rounded-xl bg-red-100 border-2 border-red-600 text-red-900 text-xs font-black shadow-retro-sm flex items-start gap-2">
                    <span>⚠️</span>
                    <span>{superAdminError}</span>
                  </div>
                )}

                <form onSubmit={handleSuperAdminLogin} className="space-y-3.5">
                  <div>
                    <label className="text-xs font-black text-retro-black uppercase block mb-1">
                      Username Admin Utama:
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Username admin"
                      value={superAdminUsername}
                      onChange={e => setSuperAdminUsername(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border-2 border-retro-border bg-white text-xs font-mono font-bold text-retro-black shadow-retro-sm focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-black text-retro-black uppercase block mb-1">
                      Kata Sandi:
                    </label>
                    <div className="relative">
                      <input
                        type={showSuperAdminPassword ? "text" : "password"}
                        required
                        placeholder="Masukkan kata sandi admin"
                        value={superAdminPassword}
                        onChange={e => setSuperAdminPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 pr-10 rounded-lg border-2 border-retro-border bg-white text-xs font-bold text-retro-black shadow-retro-sm focus:outline-none focus:border-brand-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSuperAdminPassword(prev => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-retro-black focus:outline-none"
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
                    className="w-full py-3 btn-retro-primary text-xs font-black uppercase tracking-wider disabled:opacity-50 mt-3 flex items-center justify-center gap-2 shadow-retro-sm"
                  >
                    {isSuperAdminLoggingIn ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>MEMVERIFIKASI...</span>
                      </>
                    ) : (
                      <span>MASUK KE DASHBOARD ADMIN UTAMA →</span>
                    )}
                  </button>
                </form>

                <div className="pt-3 border-t-2 border-dashed border-slate-300 text-center">
                  <button
                    type="button"
                    onClick={() => setIsSuperAdminModalOpen(false)}
                    className="text-xs font-bold text-slate-500 hover:text-retro-black underline"
                  >
                    Batal dan kembali ke pilihan lembaga
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <footer className="text-center text-xs text-slate-400 pb-4 relative z-10 font-bold">
          © {new Date().getFullYear()} Portal Rapor Internal Nusa Lodoyo • KMA 1503 Tahun 2025
        </footer>
      </main>
    );
  }

  // ================= VIEW 2: LOGIN SCREEN PER MADRASAH =================
  if (!currentUser) {
    const isMts = selectedMadrasah === "mts";
    const activeCfg = schoolConfig || getSchoolConfig(selectedMadrasah);

    return (
      <main className="min-h-screen bg-slate-900 retro-dark-grid flex items-center justify-center p-3 sm:p-6 relative">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden my-auto">
          {/* Header Box Clean Madrasah */}
          <div className="p-6 text-center text-white relative bg-emerald-800 border-b border-emerald-700">
            <button
              type="button"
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

            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-400 text-slate-900 mb-1.5">
              {activeCfg.jenjang} &bull; KMA 1503/2025
            </span>

            <h2 className="text-base sm:text-lg font-bold tracking-tight uppercase text-white leading-tight">
              {activeCfg.nama_madrasah}
            </h2>
            <p className="text-xs text-emerald-200 font-medium mt-0.5">
              {activeCfg.nama_yayasan}
            </p>
          </div>

          {/* Form Box */}
          <div className="p-6 space-y-4 bg-white">
            {loginError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs font-semibold shadow-xs flex items-start gap-2">
                <span className="text-red-600">⚠️</span>
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-slate-800 uppercase block mb-1">
                  Username / Email / No. WhatsApp:
                </label>
                <input
                  type="text"
                  required
                  placeholder="Isikan username, email, atau no. WhatsApp"
                  value={usernameInput}
                  onChange={e => setUsernameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                />
                <p className="text-[11px] text-slate-500 font-normal mt-1">
                  💡 Anda dapat masuk memakai Username, Email, atau No. WhatsApp profil.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 uppercase block mb-1">
                  Kata Sandi:
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="Masukkan kata sandi"
                    value={passwordInput}
                    onChange={e => setPasswordInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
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
                className="w-full py-2.5 btn-primary text-xs font-bold uppercase tracking-wider disabled:opacity-50 mt-2 flex items-center justify-center gap-2 shadow-sm"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>MEMVERIFIKASI...</span>
                  </>
                ) : (
                  <span>MASUK KE SISTEM →</span>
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
  const isAdmin = currentUser.role === "admin";
  const isKamad = currentUser.role === "kamad";
  const hasHomeroom =
    !isAdmin &&
    !isKamad &&
    Boolean(
      currentUser.kelas_diampu &&
        currentUser.kelas_diampu !== "-" &&
        currentUser.kelas_diampu !== "Semua"
    );
  const isDualRole = !isAdmin && !isKamad && (currentUser.role === "guru_walikelas" || hasHomeroom);
  const canEditProfile = !currentUser.is_super_admin;
  const canAccessLeggerAndRapor = isAdmin || isKamad || currentUser.role === "wali_kelas" || isDualRole;
  const showGuruView = !isAdmin && !isKamad && (currentUser.role === "guru" || (isDualRole && dualRoleMode === "guru"));
  const showWaliView = !isAdmin && !isKamad && (currentUser.role === "wali_kelas" || (isDualRole && dualRoleMode === "wali"));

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
          onSwitchMadrasah={() => handleSwitchMadrasah()}
          onOpenLegger={() => handleOpenLegger()}
          onOpenCetakRapor={() => handleOpenCetakRapor()}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenProfile={canEditProfile ? () => setIsProfileModalOpen(true) : undefined}
          isWali={canAccessLeggerAndRapor}
          dualRoleMode={dualRoleMode}
          onToggleDualRole={isDualRole ? mode => setDualRoleMode(mode) : undefined}
          kelasDiampu={hasHomeroom ? currentUser.kelas_diampu : undefined}
        />
      </div>

      <main className="no-print flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5">
        {/* Breadcrumb Context Navigation */}
        <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span>{activeCfg.nama_madrasah}</span>
            <span>&rsaquo;</span>
            <span className="font-semibold text-slate-800">
              {isAdmin
                ? "Portal Administrator"
                : isKamad
                ? "Dashboard Kepala Madrasah"
                : showWaliView
                ? `Ruang Wali Kelas (${currentUser.kelas_diampu || "Binaan"})`
                : "Ruang Guru (Penilaian Mapel)"}
            </span>
          </div>
          {isDualRole && (
            <div className="flex md:hidden items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setDualRoleMode("guru")}
                className={`px-2 py-1 text-[11px] font-bold rounded ${
                  dualRoleMode === "guru" ? "bg-white text-emerald-800 shadow-xs" : "text-slate-600"
                }`}
              >
                Guru
              </button>
              <button
                type="button"
                onClick={() => setDualRoleMode("wali")}
                className={`px-2 py-1 text-[11px] font-bold rounded ${
                  dualRoleMode === "wali" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"
                }`}
              >
                Wali
              </button>
            </div>
          )}
        </div>

        {/* 1. VIEW ADMIN / OPERATOR */}
        {isAdmin && (
          <AdminDashboard
            madrasahId={selectedMadrasah}
            config={activeCfg}
            allKelas={dropdowns.kelas}
            allMapel={dropdowns.mapel}
            activePeriod={activePeriod || undefined}
            academicPeriods={academicPeriods}
            onSelectPeriod={handleSelectPeriod}
            onPeriodsUpdated={nextPeriods => setAcademicPeriods(nextPeriods)}
            onConfigUpdated={cfg => {
              setSchoolConfig(cfg);
              refreshLandingSummary();
            }}
            onMasterDataUpdated={handleMasterDataUpdated}
            onSwitchMadrasah={currentUser.is_super_admin ? handleSwitchMadrasah : undefined}
          />
        )}

        {/* 2. VIEW GURU MAPEL */}
        {showGuruView && (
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
            onSwitchToWali={isDualRole ? () => setDualRoleMode("wali") : undefined}
            onUserUpdated={u => setCurrentUser(u)}
            onOpenProfile={canEditProfile ? () => setIsProfileModalOpen(true) : undefined}
            onOpenWelcome={() => setIsWelcomeModalOpen(true)}
            onLogout={handleLogout}
          />
        )}

        {/* 3. VIEW WALI KELAS */}
        {showWaliView && (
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
            onSwitchToGuru={isDualRole ? () => setDualRoleMode("guru") : undefined}
          />
        )}

        {/* 4. VIEW KEPALA MADRASAH (KAMAD) */}
        {isKamad && (
          <div className="space-y-5">
            <div className="card-retro-lg bg-retro-cream p-5 sm:p-6 border-3 border-retro-border flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span className="badge-retro bg-brand-500 text-white">
                    DASHBOARD KEPALA MADRASAH
                  </span>
                  <span className="badge-retro bg-retro-yellow text-retro-black font-black">
                    {activePeriod?.label || `${filterSemester === "1" ? "Gasal" : "Genap"} ${filterTahun}`}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black uppercase text-retro-black">
                  {currentUser.nama_user}
                </h2>
                <p className="text-xs text-slate-600 font-bold mt-0.5">
                  {activeCfg.nama_madrasah} • NSM: {activeCfg.nsm} • Progres Pengisian: {kamadMatriks?.rata_rata_persen ?? 0}%
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Pemilih Kelas untuk Quick Legger / Rapor */}
                <select
                  value={filterKelas}
                  onChange={e => setFilterKelas(e.target.value)}
                  className="text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white font-black text-retro-black shadow-retro-sm"
                  title="Pilih kelas untuk tinjau legger atau cetak rapor"
                >
                  {dropdowns.kelas.map(k => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleOpenLegger(filterKelas)}
                  className="btn-retro-white px-3.5 py-2 text-xs flex items-center gap-1.5"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Tinjau Legger</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCetakRapor(filterKelas)}
                  className="btn-retro-yellow px-3.5 py-2 text-xs flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Rapor</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(true)}
                  className="btn-retro-white px-3 py-2 text-xs flex items-center gap-1.5"
                  title="Ubah Profil & Kata Sandi"
                >
                  <UserCog className="w-3.5 h-3.5 text-slate-600" />
                  <span>Profil</span>
                </button>
              </div>
            </div>

            {/* KPI Ringkasan Kamad */}
            {kamadMatriks && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                <div className="card-retro p-4 bg-white space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-500 block">Total Rombel</span>
                  <span className="text-2xl font-black text-retro-black">{kamadMatriks.total_kelas}</span>
                  <p className="text-[10px] text-slate-500 font-bold">{kamadMatriks.total_siswa} Siswa Aktif</p>
                </div>
                <div className="card-retro p-4 bg-retro-yellow space-y-1">
                  <span className="text-[10px] font-black uppercase text-retro-black block">Rata-Rata Progres</span>
                  <span className="text-2xl font-black text-retro-black">{kamadMatriks.rata_rata_persen}%</span>
                  <div className="w-full bg-white/70 h-2 rounded-full border border-retro-border overflow-hidden">
                    <div
                      className="bg-brand-600 h-full transition-all"
                      style={{ width: `${kamadMatriks.rata_rata_persen}%` }}
                    />
                  </div>
                </div>
                <div className="card-retro p-4 bg-emerald-50 space-y-1">
                  <span className="text-[10px] font-black uppercase text-emerald-800 block">Kelas Lengkap</span>
                  <span className="text-2xl font-black text-emerald-900">{kamadMatriks.kelas_lengkap}</span>
                  <p className="text-[10px] text-emerald-700 font-bold">Siap cetak rapor 100%</p>
                </div>
                <div className="card-retro p-4 bg-amber-50 space-y-1">
                  <span className="text-[10px] font-black uppercase text-amber-800 block">Dalam Proses / Kosong</span>
                  <span className="text-2xl font-black text-amber-900">
                    {kamadMatriks.kelas_sebagian} / {kamadMatriks.kelas_kosong}
                  </span>
                  <p className="text-[10px] text-amber-700 font-bold">Sebagian terisi / Belum diisi</p>
                </div>
              </div>
            )}

            {/* Monitoring Progres Nilai Riil per Rombel */}
            <div className="card-retro p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-retro-border pb-3">
                <h3 className="text-sm font-black uppercase text-retro-black">
                  Monitoring Progres Nilai Seluruh Rombel ({kamadMatriks?.list_kelas.length || dropdowns.kelas.length} Kelas)
                </h3>
                <span className="badge-retro bg-retro-yellow text-retro-black">
                  KMA 1503/2025
                </span>
              </div>
              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {(kamadMatriks?.list_kelas || []).map(k => {
                  const badgeCls =
                    k.persen_progres === 100
                      ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                      : k.persen_progres > 0
                      ? "bg-amber-100 text-amber-900 border-amber-300"
                      : "bg-slate-100 text-slate-600 border-slate-300";

                  return (
                    <div
                      key={k.kelas}
                      className="p-3.5 rounded-xl border-2 border-retro-border bg-white hover:bg-brand-50/40 shadow-retro-sm transition flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-black text-retro-black">Kelas {k.kelas}</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${badgeCls}`}>
                            {k.persen_progres}%
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              k.persen_progres === 100
                                ? "bg-emerald-500"
                                : k.persen_progres > 0
                                ? "bg-amber-400"
                                : "bg-slate-300"
                            }`}
                            style={{ width: `${k.persen_progres}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-600 font-semibold">
                          <span>{k.mapel_lengkap}/{k.total_mapel} Mapel</span>
                          <span>{k.total_siswa} Siswa</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleOpenLegger(k.kelas)}
                          className="py-1.5 px-2 rounded-lg bg-slate-100 hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold transition"
                        >
                          📊 Legger
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenCetakRapor(k.kelas)}
                          className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition"
                        >
                          🖨️ Rapor
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MODALS (DI LUAR <main className="no-print"> AGAR CETAK RAPOR & LEGGER BERFUNGSI) */}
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
        onClose={() => {
          setIsCetakRaporOpen(false);
          setCetakInitialNis(undefined);
        }}
        leggerData={leggerData}
        tahun={filterTahun}
        semester={filterSemester}
        kelas={filterKelas}
        config={activeCfg}
        currentUser={currentUser}
        initialNis={cetakInitialNis}
      />

      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        madrasahId={selectedMadrasah}
        schoolName={activeCfg.nama_madrasah}
        onOpenRapor={(kelas, nis) => {
          setIsSearchOpen(false);
          handleOpenCetakRapor(kelas, nis);
        }}
        onOpenLegger={kelas => {
          setIsSearchOpen(false);
          handleOpenLegger(kelas);
        }}
      />

      {canEditProfile && (
        <ProfilGuruModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          madrasahId={selectedMadrasah}
          currentUser={currentUser}
          onUserUpdated={u => setCurrentUser(u)}
        />
      )}

      {!isAdmin && !isKamad && (
        <WelcomeGuruModal
          isOpen={isWelcomeModalOpen}
          onClose={() => setIsWelcomeModalOpen(false)}
          currentUser={currentUser}
          config={activeCfg}
          onOpenProfile={() => setIsProfileModalOpen(true)}
        />
      )}
    </div>
  );
}
