"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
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
  hydrateFromD1,
  refreshFromD1,
  invalidateQueryCache,
  normalizeUsername,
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
  isAdminUser,
  hasAdminAccessForMadrasah,
  isSameKelas,
  fetchPublicSummary,
  fetchServerSession,
  logoutServerSession,
  getPendingD1WriteCount,
  getLastD1HydrateError,
  type D1HydrateErrorInfo,
} from "@/lib/storage";
import Navbar, { type NavbarNotification } from "@/components/Navbar";
import { RoleOnboardingModal, InteractiveOnboardingTour, Toast, type OnboardingRoleKey } from "@/components/ui";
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
  GraduationCap,
  Users,
  ShieldCheck,
} from "lucide-react";

const AdminDashboard = dynamic(() => import("@/components/admin/AdminDashboard"), { ssr: false });
const GuruDashboard = dynamic(() => import("@/components/guru/GuruDashboard"), { ssr: false });
const WaliDashboard = dynamic(() => import("@/components/wali/WaliDashboard"), { ssr: false });
const LeggerModal = dynamic(() => import("@/components/LeggerModal"), { ssr: false });
const CetakRaporModal = dynamic(() => import("@/components/CetakRaporModal"), { ssr: false });
const SearchModal = dynamic(() => import("@/components/SearchModal"), { ssr: false });
const ProfilGuruModal = dynamic(() => import("@/components/guru/ProfilGuruModal"), {
  ssr: false,
});

const LeggerModalCompat = LeggerModal as React.ComponentType<
  React.ComponentProps<typeof LeggerModal> & {
    allKelas?: string[];
    onChangeKelas?: (kelas: string) => void;
  }
>;

const CetakRaporModalCompat = CetakRaporModal as React.ComponentType<
  React.ComponentProps<typeof CetakRaporModal> & {
    allKelas?: string[];
    onChangeKelas?: (kelas: string) => void;
  }
>;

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

const ID_MONTHS: Record<string, number> = {
  januari: 0,
  februari: 1,
  maret: 2,
  april: 3,
  mei: 4,
  juni: 5,
  juli: 6,
  agustus: 7,
  september: 8,
  oktober: 9,
  november: 10,
  desember: 11,
};

function parseDeadlineDate(raw?: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Format ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  // Format Indonesia: "24 Oktober 2026"
  const parts = trimmed.toLowerCase().split(/\s+/);
  if (parts.length >= 3) {
    const d = Number(parts[0]);
    const m = ID_MONTHS[parts[1]];
    const y = Number(parts[2]);
    if (!Number.isNaN(d) && m !== undefined && !Number.isNaN(y)) {
      return new Date(y, m, d);
    }
  }
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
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
  const targetSessionUsername = normalizeUsername(session.username);
  const found =
    users.find(u => u.id === session.userId) ||
    users.find(u => normalizeUsername(u.username) === targetSessionUsername);
  if (!found) return null;

  const cleanUser: User = {
    ...found,
    madrasah_id: mid,
    username: normalizeUsername(found.username) || found.username.trim(),
  };

  // Jaga role admin & kamad agar tidak tertimpa homeroom
  if (cleanUser.role === "admin" || cleanUser.role === "kamad") {
    return cleanUser;
  }

  // Re-enrich peran Wali Kelas dari homeroom assignments
  const myHomerooms = getHomeroomAssignments(mid).filter(h => h.wali_guru_id === cleanUser.id);
  if (myHomerooms.length > 0) {
    return {
      ...cleanUser,
      role: "guru_walikelas",
      kelas_diampu: myHomerooms.map(h => h.kelas).join(", "),
    };
  }

  return {
    ...cleanUser,
    role: cleanUser.role === "guru_walikelas" ? "guru" : cleanUser.role,
    kelas_diampu: cleanUser.role === "guru_walikelas" ? "-" : cleanUser.kelas_diampu,
  };
}

function clearSkipAssignModalSessionKeys() {
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith("rapor_nusa_skip_assign_modal_")) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Abaikan jika sessionStorage dibatasi
  }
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
  const [d1HydrateError, setD1HydrateError] = useState<D1HydrateErrorInfo | null>(null);
  const [isRetryingHydrate, setIsRetryingHydrate] = useState(false);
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

  // 3. Dual-role toggle for guru_walikelas + Admin Audit Workspace switcher
  const [dualRoleMode, setDualRoleMode] = useState<"guru" | "wali">("guru");
  const [adminViewMode, setAdminViewMode] = useState<"admin" | "guru" | "wali">("admin");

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
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [leggerData, setLeggerData] = useState<LeggerResponse | null>(null);
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [d1SyncAlert, setD1SyncAlert] = useState<string | null>(null);
  const activeModalKelasRef = useRef<string>("");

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

  // Pantau status error / pemulihan koneksi database D1 agar data tidak terlihat "hilang" saat limit tercapai
  useEffect(() => {
    setD1HydrateError(getLastD1HydrateError());
    const onErr = (ev: Event) => {
      const detail = (ev as CustomEvent<D1HydrateErrorInfo | null>).detail ?? getLastD1HydrateError();
      setD1HydrateError(detail);
    };
    const onHydrated = () => setD1HydrateError(null);
    window.addEventListener("rapor-d1-error", onErr);
    window.addEventListener("rapor-d1-hydrated", onHydrated);
    return () => {
      window.removeEventListener("rapor-d1-error", onErr);
      window.removeEventListener("rapor-d1-hydrated", onHydrated);
    };
  }, []);

  // Inisialisasi awal: pakai /api/public/summary & /api/auth/me (hindari dump 2 madrasah penuh sebelum login!)
  useEffect(() => {
    let cancelled = false;

    async function bootApplication() {
      initializeLocalStorage();

      // 1. Cek ringkasan publik & sesi server-side secara paralel
      const [pubSummary, serverAuth] = await Promise.all([
        fetchPublicSummary(),
        fetchServerSession(),
      ]);
      if (cancelled) return;

      if (pubSummary) {
        setLandingSummary(pubSummary);
      } else {
        refreshLandingSummary();
      }

      const savedSession = loadPersistedSession();

      // 2a. Jika server auth aktif (Cloudflare Pages), WAJIB percayai sesi cookie server (cegah spoof localStorage)
      if (serverAuth.available) {
        if (serverAuth.authenticated && serverAuth.user) {
          const targetMid: MadrasahId =
            (savedSession?.madrasahId === "mts" || savedSession?.madrasahId === "ma") &&
            serverAuth.user.is_super_admin
              ? savedSession.madrasahId
              : serverAuth.madrasahId || serverAuth.user.madrasah_id || "mts";

          await hydrateFromD1(targetMid);
          if (cancelled) return;

          const restoredUser = serverAuth.user.is_super_admin
            ? { ...serverAuth.user, madrasah_id: targetMid }
            : rehydrateUserFromSession({
                madrasahId: targetMid,
                userId: serverAuth.user.id,
                username: serverAuth.user.username,
                role: serverAuth.user.role,
                is_super_admin: serverAuth.user.is_super_admin,
                dualRoleMode: savedSession?.dualRoleMode,
              }) || serverAuth.user;

          const isTeacherRestored = restoredUser.role !== "admin" && restoredUser.role !== "kamad";
          const isNonAdminWali =
            isTeacherRestored &&
            Boolean(
              restoredUser.kelas_diampu &&
                restoredUser.kelas_diampu !== "-" &&
                restoredUser.kelas_diampu !== "Semua"
            );
          const preferredKelas = isNonAdminWali
            ? restoredUser.kelas_diampu!.split(",")[0].trim()
            : undefined;
          loadMadrasahContext(targetMid, preferredKelas);
          setCurrentUser(restoredUser);
          if (savedSession?.dualRoleMode === "guru" || savedSession?.dualRoleMode === "wali") {
            setDualRoleMode(isTeacherRestored ? savedSession.dualRoleMode : "guru");
          } else {
            const lastRole =
              typeof window !== "undefined"
                ? localStorage.getItem(`rapor_nusa_last_role_${restoredUser.id}`)
                : null;
            setDualRoleMode(isNonAdminWali && lastRole === "wali" ? "wali" : "guru");
          }
        } else {
          // Belum login di server -> bersihkan localStorage session lama agar tidak bisa spoof
          savePersistedSession(null);
          const savedMid = localStorage.getItem("rapor_nusa_active_mid") as MadrasahId | null;
          if (savedMid === "mts" || savedMid === "ma") {
            loadMadrasahContext(savedMid);
          }
        }
      } else {
        // 2b. Fallback lokal (`next dev` tanpa Cloudflare Functions)
        if (savedSession) {
          const restoredUser = rehydrateUserFromSession(savedSession);
          if (restoredUser) {
            const isTeacherRestored = restoredUser.role !== "admin" && restoredUser.role !== "kamad";
            const isNonAdminWali =
              isTeacherRestored &&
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
              setDualRoleMode(isTeacherRestored ? savedSession.dualRoleMode : "guru");
            } else {
              const lastRole =
                typeof window !== "undefined"
                  ? localStorage.getItem(`rapor_nusa_last_role_${restoredUser.id}`)
                  : null;
              setDualRoleMode(isNonAdminWali && lastRole === "wali" ? "wali" : "guru");
            }
          } else {
            savePersistedSession(null);
          }
        } else {
          const savedMid = localStorage.getItem("rapor_nusa_active_mid") as MadrasahId | null;
          if (savedMid === "mts" || savedMid === "ma") {
            loadMadrasahContext(savedMid);
          }
        }
      }

      if (!cancelled) {
        setIsLoadingApp(false);
      }
    }

    void bootApplication();

    return () => {
      cancelled = true;
    };
  }, [loadMadrasahContext, refreshLandingSummary]);

  // Peringatkan saat menutup tab bila masih ada penulisan D1 tertunda + tampilkan galat sinkronisasi D1
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (getPendingD1WriteCount() > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const handleSyncError = (ev: Event) => {
      const detail = (ev as CustomEvent<{ path?: string; status?: number; message?: string }>).detail;
      const msg = detail?.message || `Gagal menyinkronkan ke server (${detail?.path || "API"}).`;
      setD1SyncAlert(
        `${msg} Perubahan tetap aman di draf lokal perangkat ini — gunakan tombol Kirim Ulang atau Ekspor Excel Cadangan.`
      );
    };
    const handleSyncSuccess = () => {
      setD1SyncAlert(null);
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("rapor-d1-sync-error", handleSyncError);
    window.addEventListener("rapor-d1-sync-success", handleSyncSuccess);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("rapor-d1-sync-error", handleSyncError);
      window.removeEventListener("rapor-d1-sync-success", handleSyncSuccess);
    };
  }, []);

  // Sinkronkan ulang state UI bila hidrasi D1 selesai di latar belakang
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleD1Hydrated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ madrasahId?: MadrasahId }>).detail;
      refreshLandingSummary();
      if (selectedMadrasah && (!detail?.madrasahId || detail.madrasahId === selectedMadrasah)) {
        const opts = getDropdownOptions(selectedMadrasah);
        setDropdowns(opts);
        const nextFilterKelas = filterKelas && opts.kelas.includes(filterKelas) ? filterKelas : opts.kelas[0] || "";
        setFilterKelas(nextFilterKelas);
        setSchoolConfig(getSchoolConfig(selectedMadrasah));
        setAcademicPeriods(getAcademicPeriods(selectedMadrasah));
        const curAct = getActivePeriod(selectedMadrasah);
        setActivePeriodState(curAct);
        setFilterTahun(curAct.tahun);
        setFilterSemester(curAct.semester);

        if ((isLeggerOpen || isCetakRaporOpen) && nextFilterKelas) {
          invalidateQueryCache(selectedMadrasah);
          setLeggerData(
            getLeggerDataByKelas(selectedMadrasah, curAct.tahun, curAct.semester, nextFilterKelas)
          );
        }
      }
    };
    window.addEventListener("rapor-d1-hydrated", handleD1Hydrated);
    return () => window.removeEventListener("rapor-d1-hydrated", handleD1Hydrated);
  }, [selectedMadrasah, refreshLandingSummary, filterKelas, isLeggerOpen, isCetakRaporOpen]);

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

  // Persist sesi & peran terakhir setiap kali user / madrasah / dualRoleMode berubah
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
    if (typeof window !== "undefined" && currentUser.id) {
      localStorage.setItem(`rapor_nusa_last_role_${currentUser.id}`, dualRoleMode);
    }
  }, [currentUser, selectedMadrasah, dualRoleMode]);

  const handleSelectMadrasah = (mid: MadrasahId) => {
    loadMadrasahContext(mid);
    void hydrateFromD1(mid);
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
      if ((isLeggerOpen || isCetakRaporOpen) && filterKelas && filterKelas !== "Semua") {
        invalidateQueryCache(selectedMadrasah);
        setLeggerData(
          getLeggerDataByKelas(selectedMadrasah, res.period.tahun, res.period.semester, filterKelas)
        );
      }
      void hydrateFromD1(selectedMadrasah, {
        force: true,
        tahun: res.period.tahun,
        semester: res.period.semester,
      });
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
      void hydrateFromD1(nextMid);
      setCurrentUser({
        ...currentUser,
        madrasah_id: nextMid,
      });
      setAdminViewMode("admin");
      setIsLeggerOpen(false);
      setIsCetakRaporOpen(false);
      setIsSearchOpen(false);
      setIsMobileSidebarOpen(false);
      return;
    }

    if (currentUser) {
      const confirmed = window.confirm(
        "Beralih ke lembaga madrasah lain akan mengeluarkan sesi Anda saat ini. Lanjutkan?"
      );
      if (!confirmed) return;
    }

    savePersistedSession(null);
    void logoutServerSession();
    setCurrentUser(null);
    setIsProfileModalOpen(false);
    setIsOnboardingOpen(false);
    setIsMobileSidebarOpen(false);
    setIsLeggerOpen(false);
    setIsCetakRaporOpen(false);
    setIsSearchOpen(false);

    if (validTarget) {
      loadMadrasahContext(validTarget);
      void hydrateFromD1(validTarget);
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
          // Peran terakhir dipakai; login pertama selalu mendarat di Ruang Guru Mapel
          const lastRole =
            typeof window !== "undefined"
              ? localStorage.getItem(`rapor_nusa_last_role_${user.id}`)
              : null;
          setDualRoleMode(lastRole === "wali" ? "wali" : "guru");
        } else {
          // Untuk Admin, Kamad, dan Guru Mapel biasa: pastikan filterKelas adalah kelas pertama yang valid (bukan "Semua")
          setFilterKelas(opts.kelas[0] || "");
          setDualRoleMode("guru");
        }

        setAdminViewMode("admin");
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
      if (res.success && res.user && res.user.is_super_admin) {
        const opts = loadMadrasahContext("mts");
        setFilterKelas(opts.kelas[0] || "");
        setDualRoleMode("guru");
        setAdminViewMode("admin");
        setCurrentUser({
          ...res.user,
          is_super_admin: true,
          role: "admin",
        });
        setSuperAdminPassword("");
        setIsSuperAdminModalOpen(false);
      } else if (res.success && res.user && res.user.role === "admin") {
        setSuperAdminError(
          `Akun Operator jenjang (${res.user.username}) silakan masuk melalui kartu MTs atau MA.`
        );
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
    void logoutServerSession();
    clearSkipAssignModalSessionKeys();
    setCurrentUser(null);
    setAdminViewMode("admin");
    setUsernameInput("");
    setPasswordInput("");
    setSuperAdminPassword("");
    setShowPassword(false);
    setShowSuperAdminPassword(false);
    setIsProfileModalOpen(false);
    setIsOnboardingOpen(false);
    setIsMobileSidebarOpen(false);
    setIsLeggerOpen(false);
    setIsCetakRaporOpen(false);
    setCetakInitialNis(undefined);
    setIsSearchOpen(false);
  };

  const loadFreshLeggerForModal = useCallback(
    (kelasTarget: string) => {
      if (!selectedMadrasah || !kelasTarget) return;
      activeModalKelasRef.current = kelasTarget;
      invalidateQueryCache(selectedMadrasah);
      const localData = getLeggerDataByKelas(selectedMadrasah, filterTahun, filterSemester, kelasTarget);
      setLeggerData(localData);
      setFilterKelas(kelasTarget);

      // Tarik snapshot terbaru dari D1 di latar belakang agar Admin/Wali selalu melihat nilai terkini
      const reqMid = selectedMadrasah;
      const reqTahun = filterTahun;
      const reqSemester = filterSemester;
      void refreshFromD1(reqMid).then(ok => {
        if (!ok || activeModalKelasRef.current !== kelasTarget) return;
        invalidateQueryCache(reqMid);
        setDropdowns(getDropdownOptions(reqMid));
        setLeggerData(getLeggerDataByKelas(reqMid, reqTahun, reqSemester, kelasTarget));
      });
    },
    [selectedMadrasah, filterTahun, filterSemester]
  );

  const handleChangeModalKelas = useCallback(
    (nextKelas: string) => {
      if (!selectedMadrasah || !nextKelas) return;
      setCetakInitialNis(undefined);
      loadFreshLeggerForModal(nextKelas);
    },
    [selectedMadrasah, loadFreshLeggerForModal]
  );

  // Buka Modal Legger (muat ulang dropdown kelas & data segar D1/storage)
  const handleOpenLegger = (targetKelas?: string) => {
    if (!selectedMadrasah) return;
    const freshOpts = getDropdownOptions(selectedMadrasah);
    setDropdowns(freshOpts);
    const allK = freshOpts.kelas;
    const matchedTarget = targetKelas ? allK.find(cls => isSameKelas(cls, targetKelas)) : undefined;
    const matchedFilter =
      filterKelas && filterKelas !== "Semua"
        ? allK.find(cls => isSameKelas(cls, filterKelas))
        : undefined;
    const k = matchedTarget || matchedFilter || allK[0] || "";
    if (!k) return;
    loadFreshLeggerForModal(k);
    setIsLeggerOpen(true);
  };

  // Buka Modal Cetak Rapor (muat ulang dropdown kelas & data segar D1/storage)
  const handleOpenCetakRapor = (targetKelas?: string, targetNis?: string) => {
    if (!selectedMadrasah) return;
    const freshOpts = getDropdownOptions(selectedMadrasah);
    setDropdowns(freshOpts);
    const allK = freshOpts.kelas;
    const matchedTarget = targetKelas ? allK.find(cls => isSameKelas(cls, targetKelas)) : undefined;
    const matchedFilter =
      filterKelas && filterKelas !== "Semua"
        ? allK.find(cls => isSameKelas(cls, filterKelas))
        : undefined;
    const k = matchedTarget || matchedFilter || allK[0] || "";
    if (!k) return;
    setCetakInitialNis(targetNis);
    loadFreshLeggerForModal(k);
    setIsCetakRaporOpen(true);
  };

  // Matriks progres riil untuk Dashboard Kepala Madrasah (Kamad)
  const kamadMatriks = useMemo(() => {
    if (!selectedMadrasah || currentUser?.role !== "kamad") return null;
    return getMatriksNilaiMadrasah(selectedMadrasah, filterTahun, filterSemester);
  }, [selectedMadrasah, currentUser?.role, filterTahun, filterSemester]);

  const activeHelpRole = useMemo<OnboardingRoleKey>(() => {
    if (!currentUser) return "guru";
    if (isAdminUser(currentUser)) {
      if (adminViewMode === "guru") return "guru";
      if (adminViewMode === "wali") return "wali";
      return "admin";
    }
    if (currentUser.role === "kamad") return "kamad";
    if (currentUser.role === "wali_kelas") return "wali";
    if (currentUser.role === "guru_walikelas") {
      return dualRoleMode === "wali" ? "wali" : "guru";
    }
    return "guru";
  }, [currentUser, adminViewMode, dualRoleMode]);

  useEffect(() => {
    if (!currentUser || !selectedMadrasah) return;
    try {
      const key = `rapor_nusa_onboarding_done_${currentUser.id}_${activeHelpRole}`;
      if (!localStorage.getItem(key)) {
        setIsOnboardingOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [currentUser, selectedMadrasah, activeHelpRole]);

  const markOnboardingDone = useCallback(() => {
    setIsOnboardingOpen(false);
    if (!currentUser) return;
    try {
      const key = `rapor_nusa_onboarding_done_${currentUser.id}_${activeHelpRole}`;
      localStorage.setItem(key, "1");
    } catch {
      // ignore storage errors
    }
  }, [currentUser, activeHelpRole]);

  const navbarNotifications = useMemo<NavbarNotification[]>(() => {
    if (!currentUser || !selectedMadrasah) return [];
    const items: NavbarNotification[] = [];

    // Notifikasi tenggat pengisian rapor (selaras key Admin `rapor_tenggat_<mid>` -> fallback `tanggal_rapor`)
    let deadlineRaw = schoolConfig?.tanggal_rapor || "";
    try {
      const savedDeadline =
        localStorage.getItem(`rapor_tenggat_${selectedMadrasah}`) ||
        localStorage.getItem(`rapor_nusa_deadline_${selectedMadrasah}`);
      if (savedDeadline) deadlineRaw = savedDeadline;
    } catch {
      // ignore
    }
    const deadlineDate = parseDeadlineDate(deadlineRaw);
    if (deadlineDate) {
      const today = new Date();
      const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const diffDays = Math.ceil((deadlineDate.getTime() - startToday.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        items.push({
          id: "deadline-overdue",
          title: `Tenggat rapor terlewat ${Math.abs(diffDays)} hari`,
          description: `Target ${deadlineRaw}. Segera tuntaskan nilai dan cetak rapor.`,
          tone: "danger",
          timeLabel: "Perlu tindakan segera",
        });
      } else if (diffDays <= 7) {
        items.push({
          id: "deadline-soon",
          title:
            diffDays === 0
              ? "Tenggat rapor jatuh hari ini"
              : `Tenggat rapor ${diffDays} hari lagi`,
          description: `Target tanggal rapor: ${deadlineRaw}. Pastikan seluruh nilai siswa terisi.`,
          tone: "warning",
          timeLabel: diffDays === 0 ? "Hari ini" : `H-${diffDays}`,
        });
      } else {
        items.push({
          id: "deadline-upcoming",
          title: `Jadwal rapor: ${deadlineRaw}`,
          description: `Tersisa ${diffDays} hari menuju tanggal pembagian rapor.`,
          tone: "info",
          timeLabel: `H-${diffDays}`,
        });
      }
    }

    if (activePeriod) {
      items.push({
        id: `period-${activePeriod.id}`,
        title: `Periode aktif: ${activePeriod.label}`,
        description: `Jenjang ${schoolConfig?.jenjang || selectedMadrasah.toUpperCase()} siap menerima input nilai.`,
        tone: "info",
      });
    }
    if (kamadMatriks && kamadMatriks.kelas_kosong > 0) {
      items.push({
        id: "kamad-empty-classes",
        title: `${kamadMatriks.kelas_kosong} kelas belum terisi nilai`,
        description: "Pantau progres rombel untuk mempercepat kelengkapan rapor.",
        tone: "warning",
      });
    }
    return items;
  }, [currentUser, selectedMadrasah, activePeriod, schoolConfig?.jenjang, schoolConfig?.tanggal_rapor, kamadMatriks]);

  // ================= VIEW 0: LOADING SCREEN =================
  if (isLoadingApp) {
    return (
      <main className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <div className="bg-white p-6 sm:p-8 max-w-sm w-full text-center space-y-4 rounded-2xl border border-slate-200 shadow-xl">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 p-2.5 border border-emerald-100 shadow-xs flex items-center justify-center">
            <img
              src="/logo.png"
              alt="Logo Nusa Lodoyo"
              width={44}
              height={44}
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
    const mtsCfg = landingSummary?.mts.config || getSchoolConfig("mts");
    const maCfg = landingSummary?.ma.config || getSchoolConfig("ma");
    const mtsSiswaCount = landingSummary?.mts.siswaCount ?? getAllSiswa("mts").length;
    const maSiswaCount = landingSummary?.ma.siswaCount ?? getAllSiswa("ma").length;
    const mtsKelasCount = landingSummary?.mts.kelasCount ?? getDropdownOptions("mts").kelas.length;
    const maKelasCount = landingSummary?.ma.kelasCount ?? getDropdownOptions("ma").kelas.length;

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
              Sistem Penilaian Terpadu {mtsCfg.nama_madrasah} &amp; {maCfg.nama_madrasah}.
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

          {/* Kartu Pilihan Dua Madrasah (Desain Modern Clean + Data Dinamis) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 max-w-3xl mx-auto">
            {/* KARTU 1: MTs */}
            <div
              onClick={() => handleSelectMadrasah("mts")}
              className="bg-white text-slate-800 border border-slate-200 rounded-2xl p-6 sm:p-7 cursor-pointer transition-all duration-200 shadow-sm hover:shadow-xl hover:border-emerald-500 hover:-translate-y-1 flex flex-col justify-between group relative"
            >
              <div className="absolute top-4 right-4">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {mtsKelasCount} Rombel
                </span>
              </div>

              <div>
                <div className="w-14 h-14 rounded-xl bg-slate-50 p-1.5 border border-slate-200 shadow-xs mb-4 flex items-center justify-center group-hover:scale-105 transition duration-200">
                  <img src={mtsCfg.logo_url || "/logo-mts.png"} alt={`Logo ${mtsCfg.nama_madrasah}`} className="w-full h-full object-contain" />
                </div>

                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 mb-2">
                  Jenjang {mtsCfg.jenjang}
                </span>

                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  {mtsCfg.nama_madrasah}
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  {mtsCfg.nama_yayasan} &bull; {mtsCfg.website || "nusalodoyo.com"}
                </p>

                <div className="mt-5 pt-4 border-t border-slate-100 space-y-1.5 text-xs text-slate-600 font-medium">
                  <p>&bull; <strong>Peserta Didik:</strong> {mtsSiswaCount.toLocaleString("id-ID")} Siswa Aktif ({mtsKelasCount} Rombel)</p>
                  <p>&bull; <strong>NSM / NPSN:</strong> {mtsCfg.nsm} / {mtsCfg.npsn}</p>
                  <p>&bull; <strong>Akreditasi:</strong> {mtsCfg.akreditasi}</p>
                  <p>&bull; <strong>Kepala Madrasah:</strong> {mtsCfg.kepala_madrasah}</p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-emerald-700 group-hover:text-emerald-800">
                <span>Buka Rapor {mtsCfg.jenjang}</span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 group-hover:bg-emerald-600 group-hover:text-white text-emerald-700 border border-emerald-200 flex items-center justify-center transition">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>

            {/* KARTU 2: MA */}
            <div
              onClick={() => handleSelectMadrasah("ma")}
              className="bg-white text-slate-800 border border-slate-200 rounded-2xl p-6 sm:p-7 cursor-pointer transition-all duration-200 shadow-sm hover:shadow-xl hover:border-emerald-500 hover:-translate-y-1 flex flex-col justify-between group relative"
            >
              <div className="absolute top-4 right-4">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-800 border border-teal-200">
                  {maKelasCount} Rombel (X–XII)
                </span>
              </div>

              <div>
                <div className="w-14 h-14 rounded-xl bg-slate-50 p-1.5 border border-slate-200 shadow-xs mb-4 flex items-center justify-center group-hover:scale-105 transition duration-200">
                  <img src={maCfg.logo_url || "/logo-ma.png"} alt={`Logo ${maCfg.nama_madrasah}`} className="w-full h-full object-contain" />
                </div>

                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 mb-2">
                  Jenjang {maCfg.jenjang}
                </span>

                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  {maCfg.nama_madrasah}
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  {maCfg.nama_yayasan} &bull; {maCfg.website || "nusalodoyo.com"}
                </p>

                <div className="mt-5 pt-4 border-t border-slate-100 space-y-1.5 text-xs text-slate-600 font-medium">
                  <p>&bull; <strong>Peserta Didik:</strong> {maSiswaCount.toLocaleString("id-ID")} Siswa Aktif ({maKelasCount} Rombel)</p>
                  <p>&bull; <strong>NSM / NPSN:</strong> {maCfg.nsm} / {maCfg.npsn}</p>
                  <p>&bull; <strong>Status:</strong> {maCfg.akreditasi}</p>
                  <p>&bull; <strong>Kepala Madrasah:</strong> {maCfg.kepala_madrasah}</p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-emerald-700 group-hover:text-emerald-800">
                <span>Buka Rapor {maCfg.jenjang}</span>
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
                  Akses terpadu {mtsCfg.nama_madrasah} &amp; {maCfg.nama_madrasah}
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
          &copy; {new Date().getFullYear()} Rapor Digital Madrasah &bull; MTs &amp; MA Nusalodoyo &bull; KMA 1503 Tahun 2025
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
  const isAdmin = isAdminUser(currentUser) && hasAdminAccessForMadrasah(currentUser, selectedMadrasah);
  const isKamad = currentUser.role === "kamad";
  const isTeacherUser = !isAdmin && !isKamad;
  const hasHomeroom =
    isTeacherUser &&
    Boolean(
      currentUser.kelas_diampu &&
        currentUser.kelas_diampu !== "-" &&
        currentUser.kelas_diampu !== "Semua"
    );
  const canEditProfile = !currentUser.is_super_admin;
  const canSwitchMadrasah = Boolean(currentUser.is_super_admin);
  const showAdminPanel = isAdmin && adminViewMode === "admin";
  const showGuruView = (isTeacherUser && dualRoleMode === "guru") || (isAdmin && adminViewMode === "guru");
  const showWaliView = (isTeacherUser && dualRoleMode === "wali") || (isAdmin && adminViewMode === "wali");
  const modalSelectableKelas =
    isAdmin || isKamad
      ? dropdowns.kelas.length > 0
        ? dropdowns.kelas
        : getDropdownOptions(selectedMadrasah).kelas
      : hasHomeroom && currentUser.kelas_diampu
        ? (() => {
            const assigned = currentUser.kelas_diampu
              .split(",")
              .map(k => k.trim())
              .filter(Boolean);
            return assigned.length > 1 ? assigned : undefined;
          })()
        : undefined;

  return (
    <div className={`min-h-screen bg-[var(--mcm-bg)] flex flex-col ${isCetakRaporOpen ? "print:bg-white print:p-0 print:m-0" : ""}`}>
      <div className="sticky top-0 z-40 no-print">
        <Navbar
          currentUser={currentUser}
          currentConfig={activeCfg}
          activePeriod={activePeriod || undefined}
          academicPeriods={academicPeriods}
          onSelectPeriod={handleSelectPeriod}
          onLogout={handleLogout}
          onSwitchMadrasah={handleSwitchMadrasah}
          canSwitchMadrasah={canSwitchMadrasah}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenProfile={canEditProfile ? () => setIsProfileModalOpen(true) : undefined}
          dualRoleMode={dualRoleMode}
          onToggleDualRole={hasHomeroom ? mode => setDualRoleMode(mode) : undefined}
          kelasDiampu={hasHomeroom ? currentUser.kelas_diampu : undefined}
          onToggleMobileMenu={() => setIsMobileSidebarOpen(prev => !prev)}
          notifications={navbarNotifications}
          helpRole={activeHelpRole}
          onReplayOnboarding={() => setIsOnboardingOpen(true)}
          isAdminPanel={showAdminPanel}
        />
      </div>

      <main className="no-print flex-1 w-full flex flex-col">
        {/* Peringatan Jujur jika D1 mencapai batas kuota harian / gagal memuat data */}
        {d1HydrateError && (
          <div
            role="alert"
            className="bg-amber-50 dark:bg-amber-950/60 border-b-2 border-amber-400 dark:border-amber-600 px-4 sm:px-6 py-3.5 text-amber-950 dark:text-amber-100"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs sm:text-sm max-w-4xl">
                <p className="font-bold">
                  {d1HydrateError.isQuotaLimit
                    ? "⚠️ Batas Baca Harian Database (Cloudflare D1) Tercapai — Data Anda 100% AMAN & TIDAK HILANG"
                    : "⚠️ Gagal Memuat Data dari Server Database — Data Anda Aman di Server"}
                </p>
                <p className="text-amber-900/90 dark:text-amber-200/90">
                  {d1HydrateError.isQuotaLimit
                    ? "Tampilan yang terlihat kosong/0 saat ini HANYA karena server sementara membatasi pembacaan hingga reset otomatis pukul 07:00 WIB (atau langsung pulih setelah upgrade Cloudflare Workers Paid). Seluruh nilai guru, plotting mengajar, dan tugas wali kelas tetap utuh di server. Hindari menekan tombol Reset/Simpan sampai koneksi pulih."
                    : d1HydrateError.message}
                </p>
              </div>
              <button
                type="button"
                disabled={isRetryingHydrate}
                onClick={async () => {
                  setIsRetryingHydrate(true);
                  try {
                    const ok = await hydrateFromD1(selectedMadrasah, { force: true });
                    if (ok) {
                      loadMadrasahContext(selectedMadrasah);
                    }
                  } finally {
                    setIsRetryingHydrate(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition shrink-0"
              >
                {isRetryingHydrate ? "Memuat Ulang..." : "Coba Muat Ulang Data"}
              </button>
            </div>
          </div>
        )}

        {/* Bilah Navigasi Audit Admin saat meninjau Ruang Guru atau Ruang Wali */}
        {isAdmin && adminViewMode !== "admin" && (
          <div className="bg-slate-900 text-white border-b border-slate-800 px-3 sm:px-6 py-2">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-bold">
                  Mode Audit Admin ({currentUser.is_super_admin ? "Admin Utama" : `Operator ${activeCfg.jenjang}`})
                </span>
                <span className="text-slate-400 hidden sm:inline">
                  &bull; Akses penuh seluruh kelas &amp; mapel {activeCfg.jenjang}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAdminViewMode("admin")}
                  className="px-2.5 py-1 rounded-lg bg-white text-slate-900 font-bold hover:bg-slate-100 transition inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Panel Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminViewMode("guru")}
                  className={`px-2.5 py-1 rounded-lg font-bold transition inline-flex items-center gap-1 ${
                    adminViewMode === "guru"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Ruang Guru</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminViewMode("wali")}
                  className={`px-2.5 py-1 rounded-lg font-bold transition inline-flex items-center gap-1 ${
                    adminViewMode === "wali"
                      ? "bg-teal-600 text-white"
                      : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Ruang Wali</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenLegger()}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold transition inline-flex items-center gap-1"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Leger</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCetakRapor()}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition inline-flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Rapor</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 1. VIEW ADMIN / OPERATOR */}
        {showAdminPanel && (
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
            onOpenLegger={k => handleOpenLegger(k)}
            onOpenCetakRapor={k => handleOpenCetakRapor(k)}
            onOpenGuruAudit={() => setAdminViewMode("guru")}
            onOpenWaliAudit={() => setAdminViewMode("wali")}
            isMobileSidebarOpen={isMobileSidebarOpen}
            onCloseMobileSidebar={() => setIsMobileSidebarOpen(false)}
            onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
            currentUser={currentUser}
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
            onSwitchToWali={() => (isAdmin ? setAdminViewMode("wali") : setDualRoleMode("wali"))}
            onUserUpdated={u => setCurrentUser(u)}
            onOpenProfile={canEditProfile ? () => setIsProfileModalOpen(true) : undefined}
            onOpenWelcome={() => setIsOnboardingOpen(true)}
            isWelcomeOpen={isOnboardingOpen}
            onLogout={handleLogout}
            isMobileSidebarOpen={isMobileSidebarOpen}
            onCloseMobileSidebar={() => setIsMobileSidebarOpen(false)}
            onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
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
            isMobileSidebarOpen={isMobileSidebarOpen}
            onCloseMobileSidebar={() => setIsMobileSidebarOpen(false)}
          />
        )}

        {/* 4. VIEW KEPALA MADRASAH (KAMAD) */}
        {isKamad && (
          <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5">
            <div className="bg-white p-5 sm:p-6 border border-slate-200 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                    Kepala Madrasah &bull; {activeCfg.jenjang}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900">
                    {activePeriod?.label || `${filterSemester === "1" ? "Gasal" : "Genap"} ${filterTahun}`}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Ringkasan Progres Madrasah
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-1 tabular-nums">
                  {activeCfg.nama_madrasah} &bull; NSM: {activeCfg.nsm} &bull; Progres Pengisian: {kamadMatriks?.rata_rata_persen ?? 0}%
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterKelas}
                  onChange={e => setFilterKelas(e.target.value)}
                  className="text-xs min-h-[44px] px-3 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 shadow-xs"
                  title="Pilih kelas untuk tinjau leger atau cetak rapor"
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
                  className="btn-secondary min-h-[44px] px-3.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  <span>Tinjau Leger</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCetakRapor(filterKelas)}
                  className="btn-primary min-h-[44px] px-3.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Rapor</span>
                </button>
              </div>
            </div>

            {/* KPI Ringkasan Kamad */}
            {kamadMatriks && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-slate-500 block">Total Rombel</span>
                  <span className="text-2xl font-bold text-slate-900">{kamadMatriks.total_kelas}</span>
                  <p className="text-[11px] text-slate-500 font-medium">{kamadMatriks.total_siswa} Siswa Aktif</p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 shadow-xs space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-amber-900 block">Rata-Rata Progres</span>
                  <span className="text-2xl font-bold text-amber-950">{kamadMatriks.rata_rata_persen}%</span>
                  <div className="w-full bg-white h-2 rounded-full border border-amber-200 overflow-hidden">
                    <div
                      className="bg-emerald-600 h-full transition-all"
                      style={{ width: `${kamadMatriks.rata_rata_persen}%` }}
                    />
                  </div>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 shadow-xs space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-emerald-800 block">Kelas Lengkap</span>
                  <span className="text-2xl font-bold text-emerald-950">{kamadMatriks.kelas_lengkap}</span>
                  <p className="text-[11px] text-emerald-700 font-medium">Siap cetak rapor 100%</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-slate-600 block">Proses / Kosong</span>
                  <span className="text-2xl font-bold text-slate-900">
                    {kamadMatriks.kelas_sebagian} / {kamadMatriks.kelas_kosong}
                  </span>
                  <p className="text-[11px] text-slate-500 font-medium">Sebagian terisi / Belum diisi</p>
                </div>
              </div>
            )}

            {/* Monitoring Progres Nilai Riil per Rombel */}
            <div className="bg-white p-5 border border-slate-200 rounded-xl space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Monitoring Progres Nilai Seluruh Rombel ({kamadMatriks?.list_kelas.length || dropdowns.kelas.length} Kelas)
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  KMA 1503 Tahun 2025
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
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/40 hover:border-emerald-300 shadow-xs transition flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-bold text-slate-900">Kelas {k.kelas}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badgeCls}`}>
                            {k.persen_progres}%
                          </span>
                        </div>
                        <div className="w-full bg-slate-200/70 h-2 rounded-full overflow-hidden">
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
                        <div className="flex items-center justify-between text-[11px] text-slate-600 font-medium">
                          <span>{k.mapel_lengkap}/{k.total_mapel} Mapel</span>
                          <span>{k.total_siswa} Siswa</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200/70">
                        <button
                          type="button"
                          onClick={() => handleOpenLegger(k.kelas)}
                          className="min-h-[44px] px-2 rounded-lg bg-white hover:bg-emerald-50 border border-slate-200 text-emerald-900 text-[11px] font-semibold transition"
                        >
                          Leger
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenCetakRapor(k.kelas)}
                          className="min-h-[44px] px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition"
                        >
                          Rapor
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
      <LeggerModalCompat
        isOpen={isLeggerOpen}
        onClose={() => setIsLeggerOpen(false)}
        leggerData={leggerData}
        tahun={filterTahun}
        semester={filterSemester}
        kelas={filterKelas}
        config={activeCfg}
        allKelas={modalSelectableKelas}
        onChangeKelas={modalSelectableKelas ? handleChangeModalKelas : undefined}
      />

      <CetakRaporModalCompat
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
        allKelas={modalSelectableKelas}
        onChangeKelas={modalSelectableKelas ? handleChangeModalKelas : undefined}
      />

      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        madrasahId={selectedMadrasah}
        schoolName={activeCfg.nama_madrasah}
        onOpenRapor={
          isAdmin || isKamad || hasHomeroom
            ? (kelas, nis) => {
                if (!isAdmin && !isKamad && hasHomeroom && currentUser.kelas_diampu) {
                  const allowed = currentUser.kelas_diampu.split(",").map((k) => k.trim());
                  if (!allowed.some((k) => isSameKelas(k, kelas))) return;
                }
                setIsSearchOpen(false);
                handleOpenCetakRapor(kelas, nis);
              }
            : undefined
        }
        onOpenLegger={
          isAdmin || isKamad || hasHomeroom
            ? (kelas) => {
                if (!isAdmin && !isKamad && hasHomeroom && currentUser.kelas_diampu) {
                  const allowed = currentUser.kelas_diampu.split(",").map((k) => k.trim());
                  if (!allowed.some((k) => isSameKelas(k, kelas))) return;
                }
                setIsSearchOpen(false);
                handleOpenLegger(kelas);
              }
            : undefined
        }
      />

      {d1SyncAlert && (
        <div className="fixed bottom-4 right-4 z-50 max-w-md no-print">
          <Toast
            tone="warning"
            title="Menunggu Sinkron ke Server"
            description={d1SyncAlert}
            onClose={() => setD1SyncAlert(null)}
          />
        </div>
      )}

      {canEditProfile && (
        <ProfilGuruModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          madrasahId={selectedMadrasah}
          currentUser={currentUser}
          onUserUpdated={u => setCurrentUser(u)}
        />
      )}

      {/* Tur Interaktif Berbasis Spotlight khusus Guru Mapel & Wali Kelas (menggantikan Welcome Screen statis) */}
      {(activeHelpRole === "guru" || activeHelpRole === "wali") ? (
        <InteractiveOnboardingTour
          open={isOnboardingOpen}
          role={activeHelpRole}
          currentUser={currentUser}
          config={activeCfg}
          onClose={markOnboardingDone}
          onComplete={markOnboardingDone}
          onOpenProfile={canEditProfile ? () => setIsProfileModalOpen(true) : undefined}
        />
      ) : (
        <RoleOnboardingModal
          open={isOnboardingOpen}
          role={activeHelpRole}
          onClose={markOnboardingDone}
          onComplete={markOnboardingDone}
        />
      )}
    </div>
  );
}
