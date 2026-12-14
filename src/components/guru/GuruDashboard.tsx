"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  MadrasahId,
  User,
  SchoolConfig,
  BobotNilai,
  StatusKirimNilai,
  NilaiMapelItem,
  NilaiEkskulItem,
  KKTPConfig,
  KelasMapelProgressItem,
} from "@/types";
import {
  getBobotNilai,
  saveBobotNilai,
  getStatusKirimNilai,
  kirimNilaiKeWali,
  batalKirimNilai,
  getNilaiByKelasMapel,
  simpanNilaiBatch,
  getNilaiEkskulByKelas,
  simpanNilaiEkskulBatch,
  sortRombelList,
  getAllSiswa,
  getGuruAssignmentsByGuru,
  saveGuruSelfAssignments,
  getKKTPConfig,
  saveKKTPConfig,
  getDefaultKKTPConfig,
  saveBobotNilaiMultiKelas,
  getStandardKKM,
  isUploadLocked,
  setUploadLocked,
  getGuruKelasMapelProgress,
  getGuruAssignedPairsProgress,
  isAdminUser,
} from "@/lib/storage";
import {
  isSameKelas,
  normalizeKelasKey,
  validateAndNormalizeBobot,
  generateCapaianKompetensi,
  isLanguageDevMapel,
  calculateNilaiMapel,
} from "@/lib/grading";
import {
  SEED_MAPEL_MTS,
  SEED_MAPEL_MA,
  SEED_EKSKUL_MTS,
  SEED_EKSKUL_MA,
} from "@/lib/constants/seedData";
import {
  downloadExcelMapel,
  downloadTemplateTerintegrasi,
  downloadTemplateRdmHarian,
  downloadTemplateRdmSumatif,
  downloadTemplateRdmPAS,
  downloadTemplateRdmPTS,
  downloadTemplateRdmSiapUnggah,
} from "@/lib/excel/excelHandler";
import NilaiMapelTable from "@/components/NilaiMapelTable";
import NilaiEkskulTable from "@/components/NilaiEkskulTable";
import {
  BookOpen,
  Send,
  Lock,
  Unlock,
  Sliders,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle,
  Calendar,
  UserCheck,
  Trophy,
  UserCog,
  HelpCircle,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Check,
  Download,
  Info,
  Clock,
  History,
  Target,
  LogOut,
  Sparkles,
  RotateCcw,
  Save,
  Search,
  Printer,
  ClipboardList,
  FileText,
  Layers,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import dynamic from "next/dynamic";
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  HelpTooltip,
  ProgressBar,
} from "@/components/ui";

const ProfilGuruModal = dynamic(() => import("./ProfilGuruModal"), {
  ssr: false,
});
const WelcomeGuruModal = dynamic(() => import("./WelcomeGuruModal"), {
  ssr: false,
});
const ImportNilaiModal = dynamic(() => import("./ImportNilaiModal"), {
  ssr: false,
});
const RiwayatImporModal = dynamic(() => import("./RiwayatImporModal"), {
  ssr: false,
});
const KelolaKKTPModal = dynamic(() => import("./KelolaKKTPModal"), {
  ssr: false,
});
const KelolaBobotModal = dynamic(() => import("./KelolaBobotModal"), {
  ssr: false,
});
const SessionLockModal = dynamic(() => import("./SessionLockModal"), {
  ssr: false,
});
import DashboardSidebar, { SidebarGroup } from "@/components/layout/DashboardSidebar";

interface Props {
  madrasahId: MadrasahId;
  currentUser: User;
  config: SchoolConfig;
  allKelas?: string[];
  allMapel?: { kode: string; nama: string; kelompok?: string; kkm?: number }[];
  allEkskul?: string[];
  tahun?: string;
  semester?: string;
  activePeriodLabel?: string;
  onSwitchToWali?: () => void;
  onUserUpdated?: (updatedUser: User) => void;
  onOpenProfile?: () => void;
  onOpenWelcome?: () => void;
  isWelcomeOpen?: boolean;
  onLogout: () => void;
  isMobileSidebarOpen?: boolean;
  onCloseMobileSidebar?: () => void;
  onOpenMobileSidebar?: () => void;
}

function formatWeightPct(val: number | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : Number(n.toFixed(2)).toString();
}

function extractClassMateris(rows: NilaiMapelItem[]): string[] {
  const findFirst = (getter: (r: NilaiMapelItem) => string | undefined): string => {
    for (const r of rows) {
      const val = getter(r)?.trim();
      if (val) return val;
    }
    return "";
  };
  return [
    findFirst((r) => r.materi_1),
    findFirst((r) => r.materi_2),
    findFirst((r) => r.materi_3),
    findFirst((r) => r.materi_4),
    findFirst((r) => r.materi_5),
    findFirst((r) => r.materi_6),
  ];
}

function hasStudentScore(item: NilaiMapelItem): boolean {
  const hasSub = Boolean(
    item.sub_skills &&
      (Number(item.sub_skills.reading) > 0 ||
        Number(item.sub_skills.speaking) > 0 ||
        Number(item.sub_skills.listening) > 0 ||
        Number(item.sub_skills.writing) > 0)
  );
  return (
    Number(item.nilai_harian_1) > 0 ||
    Number(item.nilai_harian_2) > 0 ||
    Number(item.nilai_harian_3) > 0 ||
    Number(item.nilai_harian_4) > 0 ||
    Number(item.nilai_harian_5) > 0 ||
    Number(item.nilai_harian_6) > 0 ||
    Number(item.nilai_uts) > 0 ||
    Number(item.nilai_uas) > 0 ||
    Number(item.nilai_akhir) > 0 ||
    hasSub
  );
}

export default function GuruDashboard({
  madrasahId,
  currentUser,
  config,
  allKelas = [],
  allMapel = [],
  allEkskul = [],
  tahun: propTahun,
  semester: propSemester,
  activePeriodLabel,
  onSwitchToWali,
  onUserUpdated,
  onOpenProfile,
  onOpenWelcome,
  isWelcomeOpen: propIsWelcomeOpen,
  onLogout,
  isMobileSidebarOpen,
  onCloseMobileSidebar,
}: Props) {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isWelcomeOpen, setIsWelcomeOpen] = useState(false);
  const [isKKTPModalOpen, setIsKKTPModalOpen] = useState(false);
  const [kktpConfig, setKktpConfig] = useState<KKTPConfig | null>(null);
  const effectiveWelcomeOpen = Boolean(propIsWelcomeOpen || isWelcomeOpen);

  const tahun = propTahun || "2026/2027";
  const semester = propSemester || "1";

  // Mode Penilaian: Mapel (Intrakurikuler) atau Ekskul (Ekstrakurikuler)
  const [tipePenilaian, setTipePenilaian] = useState<"mapel" | "ekskul">("mapel");

  // Rombel List yang diurutkan rapi VII -> VIII -> IX atau X-A -> X-D
  const sortedKelas = useMemo(() => sortRombelList(allKelas), [allKelas]);

  // Fallback mapel jika allMapel kosong
  const mapelList = useMemo(() => {
    if (allMapel.length > 0) return allMapel;
    const def = madrasahId === "mts" ? SEED_MAPEL_MTS : SEED_MAPEL_MA;
    return def.map((m) => ({
      kode: m.kode_mapel,
      nama: m.nama_mapel,
      kelompok: m.kelompok,
      kkm: m.kkm,
    }));
  }, [allMapel, madrasahId]);

  // Fallback ekskul jika allEkskul kosong
  const ekskulList = useMemo(() => {
    if (allEkskul.length > 0) return allEkskul;
    const def = madrasahId === "mts" ? SEED_EKSKUL_MTS : SEED_EKSKUL_MA;
    return def.map((e) => e.nama_ekskul);
  }, [allEkskul, madrasahId]);

  // Counter pembaruan penugasan mengajar guru (Admin plotting atau self-config guru)
  const [assignmentsVersion, setAssignmentsVersion] = useState(0);

  const isAdminViewer = isAdminUser(currentUser);

  // Penugasan mengajar resmi / pilihan guru (TeacherAssignment)
  const myAssignments = useMemo(() => {
    if (isAdminViewer) return [];
    return getGuruAssignmentsByGuru(madrasahId, currentUser.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, currentUser.id, isAdminViewer, assignmentsVersion]);

  const hasOfficialAssignments = myAssignments.length > 0;

  // Pasangan eksak (kelas, kodeMapel, namaMapel) yang ditugaskan kepada guru
  const exactAssignedPairs = useMemo(() => {
    if (!hasOfficialAssignments) return [];
    const seen = new Set<string>();
    const pairs: Array<{ kelas: string; kodeMapel: string; namaMapel: string }> = [];
    for (const a of myAssignments) {
      const matchedKelas = sortedKelas.find((k) => isSameKelas(k, a.kelas)) || a.kelas;
      const matchedMapel = mapelList.find(
        (m) => m.kode.toLowerCase() === a.kode_mapel.toLowerCase()
      );
      const kodeMapel = matchedMapel?.kode || a.kode_mapel;
      const namaMapel = matchedMapel?.nama || a.nama_mapel || kodeMapel;
      const key = `${normalizeKelasKey(matchedKelas)}::${kodeMapel.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push({ kelas: matchedKelas, kodeMapel, namaMapel });
      }
    }
    return pairs;
  }, [hasOfficialAssignments, myAssignments, sortedKelas, mapelList]);

  // Daftar seluruh Mapel yang diampu guru (lintas seluruh kelas tugasnya)
  const assignedMapels = useMemo(() => {
    if (!hasOfficialAssignments) return mapelList;
    const assignedCodes = new Set(exactAssignedPairs.map((p) => p.kodeMapel.toLowerCase()));
    const filtered = mapelList.filter((m) => assignedCodes.has(m.kode.toLowerCase()));
    return filtered.length > 0 ? filtered : mapelList;
  }, [hasOfficialAssignments, exactAssignedPairs, mapelList]);

  // Kelas yang tersedia untuk penilaian mapel (terfilter bila guru sudah memiliki tugas mengajar)
  const availableMapelKelas = useMemo(() => {
    if (!hasOfficialAssignments) return sortedKelas;
    const assigned = sortedKelas.filter((k) =>
      myAssignments.some((a) => isSameKelas(a.kelas, k))
    );
    return assigned.length > 0 ? assigned : sortedKelas;
  }, [hasOfficialAssignments, sortedKelas, myAssignments]);

  // Pilihan Kelas, Mapel, dan Ekskul
  const [selectedKelas, setSelectedKelas] = useState<string>("");
  const [selectedKodeMapel, setSelectedKodeMapel] = useState<string>("");
  const [selectedNamaEkskul, setSelectedNamaEkskul] = useState<string>("");
  const [isTableDirty, setIsTableDirty] = useState(false);

  // Filter pencarian di Langkah 1 & Langkah 4
  const [kelasSearchQuery, setKelasSearchQuery] = useState("");
  const [capaianSearchQuery, setCapaianSearchQuery] = useState("");
  const [capaianDraft, setCapaianDraft] = useState<NilaiMapelItem[]>([]);
  const [isCapaianDirty, setIsCapaianDirty] = useState(false);

  // Counter untuk memicu perhitungan ulang indikator progres secara real-time tanpa reload
  const [progressVersion, setProgressVersion] = useState(0);

  // Kelas yang ditugaskan khusus untuk Mapel terpilih saat ini
  const assignedKelasForSelectedMapel = useMemo(() => {
    if (!hasOfficialAssignments || !selectedKodeMapel) return availableMapelKelas;
    const targetCode = selectedKodeMapel.toLowerCase();
    const matched = sortedKelas.filter((k) =>
      exactAssignedPairs.some(
        (p) => p.kodeMapel.toLowerCase() === targetCode && isSameKelas(p.kelas, k)
      )
    );
    return matched.length > 0 ? matched : availableMapelKelas;
  }, [hasOfficialAssignments, selectedKodeMapel, sortedKelas, exactAssignedPairs, availableMapelKelas]);

  // Mapel yang tersedia pada kelas terpilih (terfilter bila guru sudah memiliki tugas mengajar)
  const availableMapel = useMemo(() => {
    if (!hasOfficialAssignments || !selectedKelas) return mapelList;
    const assignedCodes = new Set(
      myAssignments
        .filter((a) => isSameKelas(a.kelas, selectedKelas))
        .map((a) => a.kode_mapel.toLowerCase())
    );
    const filtered = mapelList.filter((m) => assignedCodes.has(m.kode.toLowerCase()));
    return filtered.length > 0 ? filtered : assignedMapels;
  }, [hasOfficialAssignments, selectedKelas, myAssignments, mapelList, assignedMapels]);

  const skipStorageKey = `rapor_nusa_skip_assign_modal_${madrasahId}_${currentUser.id}`;

  // Modal Konfigurasi Tugas Mengajar (Multi-Select Kelas & Mapel)
  const [isSessionModalOpen, setIsSessionModalOpen] = useState<boolean>(false);
  const [hasDismissedConfigModal, setHasDismissedConfigModal] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem(skipStorageKey) === "true";
    } catch {
      return false;
    }
  });
  const [isUploadLockedState, setIsUploadLockedState] = useState<boolean>(false);

  // Stepper 5 Langkah:
  // 1: Pilih Kelas & Mata Pelajaran
  // 2: Atur Bobot Penilaian
  // 3: Input Nilai (PH1-PH6, PTS, PAS)
  // 4: Tinjau Capaian Kompetensi Otomatis
  // 5: Finalisasi / Kirim & Cetak Rapor
  const [activeStep, setActiveStep] = useState<number>(3);
  const kelasSelectRef = useRef<HTMLSelectElement>(null);

  // Sinkronkan status dismiss dari sessionStorage setiap madrasah, user, atau penugasan berubah
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setHasDismissedConfigModal(sessionStorage.getItem(skipStorageKey) === "true");
    } catch {
      setHasDismissedConfigModal(false);
    }
  }, [skipStorageKey, assignmentsVersion]);

  const markConfigModalSkipped = useCallback(() => {
    setHasDismissedConfigModal(true);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(skipStorageKey, "true");
      } catch {}
    }
  }, [skipStorageKey]);

  // Buka Welcome Screen otomatis saat guru login pertama kali (HANYA bila parent tidak menyediakan onOpenWelcome)
  useEffect(() => {
    if (onOpenWelcome) return;
    if (typeof window !== "undefined" && currentUser?.id) {
      const dismissed = localStorage.getItem(`rapor_nusa_welcome_dismissed_${currentUser.id}`);
      if (dismissed !== "true") {
        setIsWelcomeOpen(true);
      }
    }
  }, [currentUser?.id, onOpenWelcome]);

  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: "warning" | "danger" | "primary";
    onConfirm: () => void;
  } | null>(null);

  // Konfirmasi via ConfirmDialog bila ada perubahan yang belum sempat tersimpan sebelum ganti kelas/mapel/tab
  const runIfCleanOrConfirm = useCallback(
    (action: () => void) => {
      if (!isTableDirty && !isCapaianDirty) {
        action();
        return;
      }
      setConfirmDialog({
        title: "Perubahan Belum Disimpan",
        description:
          "Masih ada perubahan nilai atau deskripsi yang belum disimpan. Lanjutkan berpindah? Sebaiknya klik Simpan Sekarang terlebih dahulu agar perubahan tidak hilang.",
        confirmLabel: "Lanjutkan Berpindah",
        tone: "warning",
        onConfirm: () => {
          setIsTableDirty(false);
          setIsCapaianDirty(false);
          setConfirmDialog(null);
          action();
        },
      });
    },
    [isTableDirty, isCapaianDirty]
  );

  // Urutan Alur Exact: Guru login -> baca WelcomeGuruModal -> setelah !effectiveWelcomeOpen,
  // jika guru (non-admin) belum memiliki penugasan tersimpan dan belum memilih Lewati di sesi ini,
  // otomatis buka modal Konfigurasi Tugas Mengajar.
  useEffect(() => {
    if (currentUser.role === "admin" || currentUser.is_super_admin) return;
    if (effectiveWelcomeOpen) return;
    let skippedInSession = hasDismissedConfigModal;
    if (typeof window !== "undefined") {
      try {
        if (sessionStorage.getItem(skipStorageKey) === "true") {
          skippedInSession = true;
        }
      } catch {}
    }
    if (myAssignments.length === 0 && !skippedInSession) {
      setIsSessionModalOpen(true);
    }
  }, [
    currentUser.role,
    currentUser.is_super_admin,
    effectiveWelcomeOpen,
    myAssignments.length,
    hasDismissedConfigModal,
    skipStorageKey,
  ]);

  const handleSaveAssignments = (
    pairs: Array<{ kode_mapel: string; nama_mapel: string; kelas: string }>
  ) => {
    if (pairs.length === 0) return;

    const saved = saveGuruSelfAssignments(
      madrasahId,
      currentUser.id,
      currentUser.nama_user,
      pairs
    );
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem(skipStorageKey);
      } catch {}
    }
    setAssignmentsVersion((v) => v + 1);
    setProgressVersion((v) => v + 1);
    setIsSessionModalOpen(false);
    setHasDismissedConfigModal(true);

    // Pastikan selectedKelas & selectedKodeMapel menunjuk ke pasangan valid yang baru disimpan
    const currentStillValid = pairs.some(
      (p) =>
        p.kode_mapel.toLowerCase() === selectedKodeMapel.toLowerCase() &&
        isSameKelas(p.kelas, selectedKelas)
    );
    if (!currentStillValid) {
      const first = pairs[0];
      const matchedKelas = sortedKelas.find((k) => isSameKelas(k, first.kelas)) || first.kelas;
      const matchedMapel = mapelList.find(
        (m) => m.kode.toLowerCase() === first.kode_mapel.toLowerCase()
      );
      setSelectedKelas(matchedKelas);
      setSelectedKodeMapel(matchedMapel?.kode || first.kode_mapel);
    }

    setNotification({
      type: "success",
      message: `Berhasil menyimpan ${saved.count} tugas mengajar (Kelas & Mapel). Anda bebas berpindah antar kelas & mapel kapan saja.`,
    });
  };

  // Pindah Mapel di Langkah 1 sambil otomatis memilih kelas yang diampu untuk mapel tersebut bila perlu
  const handleSelectMapelAndEnsureKelas = (kodeMapel: string) => {
    runIfCleanOrConfirm(() => {
      setSelectedKodeMapel(kodeMapel);
      if (hasOfficialAssignments) {
        const isCurrentKelasAssigned = exactAssignedPairs.some(
          (p) =>
            p.kodeMapel.toLowerCase() === kodeMapel.toLowerCase() &&
            isSameKelas(p.kelas, selectedKelas)
        );
        if (!isCurrentKelasAssigned) {
          const firstForMapel = exactAssignedPairs.find(
            (p) => p.kodeMapel.toLowerCase() === kodeMapel.toLowerCase()
          );
          if (firstForMapel) {
            setSelectedKelas(firstForMapel.kelas);
          }
        }
      }
    });
  };

  const handleSelectExactPair = (kelas: string, kodeMapel: string) => {
    if (
      isSameKelas(kelas, selectedKelas) &&
      kodeMapel.toLowerCase() === selectedKodeMapel.toLowerCase()
    ) {
      return;
    }
    runIfCleanOrConfirm(() => {
      setSelectedKelas(kelas);
      setSelectedKodeMapel(kodeMapel);
    });
  };

  // Cek Status Kunci Upload (Upload Lock — terisolasi per tahun & semester)
  useEffect(() => {
    if (selectedKodeMapel && selectedKelas) {
      setIsUploadLockedState(
        isUploadLocked(madrasahId, selectedKodeMapel, selectedKelas, tahun, semester)
      );
    }
  }, [madrasahId, selectedKodeMapel, selectedKelas, tahun, semester]);

  // Inisialisasi activeStep dari localStorage (rentang 1..5)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedStep = localStorage.getItem("rapor_guru_active_step_v2");
      if (savedStep) {
        const stepNum = parseInt(savedStep, 10);
        if (stepNum >= 1 && stepNum <= 5) {
          setActiveStep(stepNum);
        }
      }
    }
  }, []);

  // Set / reset default pilihan kelas saat daftar berubah
  useEffect(() => {
    const activeList = tipePenilaian === "mapel" ? availableMapelKelas : sortedKelas;
    if (activeList.length === 0) return;

    if (!selectedKelas || !activeList.includes(selectedKelas)) {
      const waliMatch = currentUser.kelas_diampu
        ? activeList.find((k) => isSameKelas(k, currentUser.kelas_diampu))
        : undefined;
      setSelectedKelas(waliMatch || activeList[0]);
    }
  }, [tipePenilaian, availableMapelKelas, sortedKelas, selectedKelas, currentUser.kelas_diampu]);

  useEffect(() => {
    if (availableMapel.length === 0) return;
    if (!selectedKodeMapel || !availableMapel.some((m) => m.kode === selectedKodeMapel)) {
      setSelectedKodeMapel(availableMapel[0].kode);
    }
  }, [availableMapel, selectedKodeMapel]);

  useEffect(() => {
    if (ekskulList.length === 0) return;
    if (!selectedNamaEkskul || !ekskulList.includes(selectedNamaEkskul)) {
      setSelectedNamaEkskul(ekskulList[0]);
    }
  }, [ekskulList, selectedNamaEkskul]);

  const activeMapelObj =
    availableMapel.find((m) => m.kode === selectedKodeMapel) ||
    availableMapel[0] ||
    mapelList[0];

  // Bobot State (via KelolaBobotModal)
  const [isBobotOpen, setIsBobotOpen] = useState(false);
  const [bobot, setBobot] = useState<BobotNilai>({
    id: "",
    madrasah_id: madrasahId,
    guru_id: currentUser.id,
    kode_mapel: "",
    kelas: "",
    tahun_ajaran: tahun,
    semester,
    bobot_formatif: 50,
    bobot_sts: 25,
    bobot_sas: 25,
  });

  // Status Kirim State (terisolasi per tahun & semester)
  const [statusKirim, setStatusKirim] = useState<StatusKirimNilai>({
    id: "",
    madrasah_id: madrasahId,
    kode_mapel: "",
    kelas: "",
    tahun_ajaran: tahun,
    semester,
    is_sent: false,
  });

  const isEffectiveLocked = statusKirim.is_sent || isUploadLockedState;

  // Table Data State
  const [dataNilai, setDataNilai] = useState<NilaiMapelItem[]>([]);
  const [dataNilaiEkskul, setDataNilaiEkskul] = useState<NilaiEkskulItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Dropdown Menu Impor & Ekspor Excel
  const [isExcelDropdownOpen, setIsExcelDropdownOpen] = useState(false);
  const excelDropdownRef = useRef<HTMLDivElement>(null);

  // Modal Impor Inkremental & Riwayat Undo
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  const handleSetStep = useCallback(
    (step: number) => {
      const proceed = () => {
        // Sinkronkan dataNilai terbaru dari storage saat meninggalkan Langkah 3
        // agar hasil auto-save senyap langsung terbaca di Langkah 4 & Langkah 5
        if (activeStep === 3 && step !== 3 && selectedKelas && selectedKodeMapel) {
          const fresh = getNilaiByKelasMapel(
            madrasahId,
            tahun,
            semester,
            selectedKelas,
            selectedKodeMapel
          );
          setDataNilai(fresh);
        }
        setActiveStep(step);
        if (typeof window !== "undefined") {
          localStorage.setItem("rapor_guru_active_step_v2", String(step));
        }
      };

      if ((activeStep === 3 || activeStep === 4) && step !== activeStep) {
        runIfCleanOrConfirm(proceed);
        return;
      }
      proceed();
    },
    [activeStep, runIfCleanOrConfirm, madrasahId, tahun, semester, selectedKelas, selectedKodeMapel]
  );

  // Tutup dropdown Excel saat klik di luar
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (excelDropdownRef.current && !excelDropdownRef.current.contains(e.target as Node)) {
        setIsExcelDropdownOpen(false);
      }
    };
    if (isExcelDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isExcelDropdownOpen]);

  // Map NIS -> NISN untuk kelengkapan 100% template RDM
  const allSiswaList = useMemo(() => getAllSiswa(madrasahId), [madrasahId]);
  const allSiswaMap = useMemo(() => {
    const map: Record<string, string> = {};
    allSiswaList.forEach((s) => {
      if (s.nis) map[s.nis] = s.nisn || "";
    });
    return map;
  }, [allSiswaList]);

  // Load Data Nilai Mapel, Bobot, KKTP, dan Status Kirim (terisolasi per tahun & semester)
  useEffect(() => {
    if (!selectedKelas || !selectedKodeMapel) return;

    const b = getBobotNilai(
      madrasahId,
      currentUser.id,
      selectedKodeMapel,
      selectedKelas,
      tahun,
      semester
    );
    setBobot(b);
    setIsBobotOpen(false);

    const sk = getStatusKirimNilai(madrasahId, selectedKodeMapel, selectedKelas, tahun, semester);
    setStatusKirim(sk);

    const kktp = getKKTPConfig(
      madrasahId,
      selectedKodeMapel,
      selectedKelas,
      tahun,
      semester,
      activeMapelObj?.nama
    );
    setKktpConfig(kktp);

    const list = getNilaiByKelasMapel(
      madrasahId,
      tahun,
      semester,
      selectedKelas,
      selectedKodeMapel
    );
    setDataNilai(list);
    setCapaianDraft(list);
    setIsTableDirty(false);
    setIsCapaianDirty(false);
  }, [madrasahId, currentUser.id, selectedKelas, selectedKodeMapel, tahun, semester, activeMapelObj?.nama]);

  // Sinkronkan capaianDraft saat dataNilai berubah dari penyimpanan / impor / undo
  useEffect(() => {
    setCapaianDraft(dataNilai);
    setIsCapaianDirty(false);
  }, [dataNilai]);

  // Load Data Nilai Ekskul
  useEffect(() => {
    if (!selectedKelas || !selectedNamaEkskul) return;
    const listEks = getNilaiEkskulByKelas(
      madrasahId,
      tahun,
      semester,
      selectedKelas,
      selectedNamaEkskul
    );
    setDataNilaiEkskul(listEks);
  }, [madrasahId, selectedKelas, selectedNamaEkskul, tahun, semester]);

  // =====================================================================
  // INDIKATOR PROGRES REAL-TIME PASANGAN EKSAK KELAS & MAPEL GURU
  // =====================================================================
  const allProgressRaw = useMemo<KelasMapelProgressItem[]>(() => {
    if (hasOfficialAssignments && exactAssignedPairs.length > 0) {
      return getGuruAssignedPairsProgress(madrasahId, tahun, semester, exactAssignedPairs);
    }
    if (availableMapelKelas.length === 0 || mapelList.length === 0) return [];
    const uniqueMapels = mapelList.map((m) => ({ kode: m.kode, nama: m.nama }));
    return getGuruKelasMapelProgress(
      madrasahId,
      tahun,
      semester,
      availableMapelKelas,
      uniqueMapels
    );
    // progressVersion, dataNilai, statusKirim memastikan re-compute instan pasca simpan/kirim
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    hasOfficialAssignments,
    exactAssignedPairs,
    madrasahId,
    tahun,
    semester,
    availableMapelKelas,
    mapelList,
    dataNilai,
    statusKirim,
    progressVersion,
  ]);

  const progressByCell = useMemo(() => {
    const map = new Map<string, KelasMapelProgressItem>();
    for (const item of allProgressRaw) {
      map.set(`${normalizeKelasKey(item.kelas)}::${item.kodeMapel.toLowerCase()}`, item);
    }
    return map;
  }, [allProgressRaw]);

  // Cakupan ringkasan progres keseluruhan guru:
  // Jika punya tugas mengajar -> HANYA pasangan eksak (kelas, mapel) tugas guru (bukan Cartesian product).
  // Jika belum ada penugasan / Admin -> semua kelas untuk mapel aktif saat ini.
  const overallScopeProgress = useMemo<KelasMapelProgressItem[]>(() => {
    if (hasOfficialAssignments) {
      return allProgressRaw;
    }
    if (!selectedKodeMapel) return allProgressRaw;
    return allProgressRaw.filter(
      (p) => p.kodeMapel.toLowerCase() === selectedKodeMapel.toLowerCase()
    );
  }, [hasOfficialAssignments, allProgressRaw, selectedKodeMapel]);

  const overallSummary = useMemo(() => {
    const total = overallScopeProgress.length;
    const lengkap = overallScopeProgress.filter((p) => p.status === "lengkap").length;
    const terkirim = overallScopeProgress.filter((p) => p.isSent).length;
    const sebagian = overallScopeProgress.filter((p) => p.status === "sebagian").length;
    const belum = overallScopeProgress.filter((p) => p.status === "belum").length;
    const percent = total > 0 ? Math.round((lengkap / total) * 100) : 0;
    return { total, lengkap, terkirim, sebagian, belum, percent };
  }, [overallScopeProgress]);

  const activeCellProgress = useMemo(() => {
    if (!selectedKelas || !selectedKodeMapel) return undefined;
    return progressByCell.get(
      `${normalizeKelasKey(selectedKelas)}::${selectedKodeMapel.toLowerCase()}`
    );
  }, [progressByCell, selectedKelas, selectedKodeMapel]);

  const [showAllWorkCards, setShowAllWorkCards] = useState(false);

  // Urutkan kartu "Lanjutkan Pekerjaan" berdasarkan yang paling membutuhkan perhatian:
  // 1) Sebagian terisi (draf berjalan, persentase terendah dulu)
  // 2) Belum diisi sama sekali
  // 3) Lengkap tapi belum dikirim ke Wali Kelas
  // 4) Sudah terkirim
  const prioritizedWorkItems = useMemo<KelasMapelProgressItem[]>(() => {
    const priorityOf = (p: KelasMapelProgressItem): number => {
      if (p.status === "sebagian") return 0;
      if (p.status === "belum") return 1;
      if (!p.isSent) return 2;
      return 3;
    };
    return [...overallScopeProgress].sort((a, b) => {
      const pa = priorityOf(a);
      const pb = priorityOf(b);
      if (pa !== pb) return pa - pb;
      if (a.percent !== b.percent) return a.percent - b.percent;
      return a.kelas.localeCompare(b.kelas, "id", { numeric: true });
    });
  }, [overallScopeProgress]);

  const handleContinueWorkCard = useCallback(
    (kelas: string, kodeMapel: string) => {
      const proceed = () => {
        setSelectedKelas(kelas);
        setSelectedKodeMapel(kodeMapel);
        setTipePenilaian("mapel");
        if (activeStep !== 3) {
          setActiveStep(3);
        }
      };
      const isDifferent =
        !isSameKelas(kelas, selectedKelas) ||
        kodeMapel.toLowerCase() !== selectedKodeMapel.toLowerCase();
      if (isDifferent) {
        runIfCleanOrConfirm(proceed);
        return;
      }
      setTipePenilaian("mapel");
      if (activeStep !== 3) {
        setActiveStep(3);
      }
    },
    [selectedKelas, selectedKodeMapel, runIfCleanOrConfirm, activeStep]
  );

  // =====================================================================
  // HANDLERS: KKTP, UPLOAD LOCK, BOBOT, NILAI, CAPAIAN, KIRIM, EXCEL
  // =====================================================================
  const handleOpenKKTPModal = useCallback(() => {
    if (!selectedKodeMapel || !selectedKelas) return;
    const cfg = getKKTPConfig(
      madrasahId,
      selectedKodeMapel,
      selectedKelas,
      tahun,
      semester,
      activeMapelObj?.nama
    );
    setKktpConfig(cfg);
    setIsKKTPModalOpen(true);
  }, [madrasahId, selectedKodeMapel, selectedKelas, tahun, semester, activeMapelObj?.nama]);

  const handleSaveKKTP = (cfg: KKTPConfig) => {
    if (statusKirim.is_sent || isUploadLockedState) {
      setNotification({
        type: "error",
        message: "Pengaturan KKTP tidak dapat diubah saat nilai dalam status terkunci.",
      });
      setIsKKTPModalOpen(false);
      return;
    }
    saveKKTPConfig(madrasahId, cfg);
    setKktpConfig(cfg);
    setIsKKTPModalOpen(false);
    setNotification({
      type: "success",
      message: "Kriteria KKTP & Tujuan Pembelajaran berhasil disimpan!",
    });
  };

  const handleResetDefaultKKTP = () => {
    if (statusKirim.is_sent || isUploadLockedState) return;
    const def = getDefaultKKTPConfig(
      madrasahId,
      selectedKodeMapel,
      selectedKelas,
      tahun,
      semester,
      activeMapelObj?.nama
    );
    saveKKTPConfig(madrasahId, def);
    setKktpConfig(def);
  };

  const handleToggleUploadLock = () => {
    if (!selectedKodeMapel || !selectedKelas) return;
    const next = !isUploadLockedState;
    setUploadLocked(madrasahId, selectedKodeMapel, selectedKelas, next, tahun, semester);
    setIsUploadLockedState(next);
    setProgressVersion((v) => v + 1);
    setNotification({
      type: "success",
      message: next
        ? `Upload Template & Pengisian nilai ${activeMapelObj?.nama} (Kelas ${selectedKelas}) berhasil DIKUNCI!`
        : `Kunci upload nilai ${activeMapelObj?.nama} (Kelas ${selectedKelas}) berhasil DIBUKA!`,
    });
  };

  const handleDownloadTerintegrasi = async (includeExistingScores: boolean) => {
    if (!selectedKelas || !selectedKodeMapel || !activeMapelObj) return;
    try {
      const freshData = getNilaiByKelasMapel(
        madrasahId,
        tahun,
        semester,
        selectedKelas,
        selectedKodeMapel
      );
      await downloadTemplateTerintegrasi(
        selectedKelas,
        selectedKodeMapel,
        activeMapelObj.nama,
        freshData.length > 0 ? freshData : dataNilai,
        { includeExistingScores }
      );
      setNotification({
        type: "success",
        message: `Template Terintegrasi PH1–PH6 ${activeMapelObj.nama} (Kelas ${selectedKelas}) berhasil diunduh!`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: "Gagal mengunduh template terintegrasi: " + err.message,
      });
    }
  };

  // Simpan Bobot via Modal Dialog Interaktif (mendukung bobot desimal Proporsional Berimbang!)
  const handleSaveBobotModal = (
    updatedBobot: BobotNilai,
    applyToAllClasses: boolean,
    selectedClasses: string[]
  ) => {
    if (!selectedKelas || !selectedKodeMapel) return;

    if (isEffectiveLocked) {
      setNotification({
        type: "error",
        message:
          "Nilai kelas ini sedang terkunci/terkirim. Buka kunci terlebih dahulu untuk mengubah bobot.",
      });
      setIsBobotOpen(false);
      return;
    }

    const bF = Number(updatedBobot.bobot_formatif);
    const bSts = Number(updatedBobot.bobot_sts);
    const bSas = Number(updatedBobot.bobot_sas);
    const totalCents = Math.round(bF * 100) + Math.round(bSts * 100) + Math.round(bSas * 100);
    const validation = validateAndNormalizeBobot(bF, bSts, bSas);

    if (
      !Number.isFinite(bF) ||
      !Number.isFinite(bSts) ||
      !Number.isFinite(bSas) ||
      bF < 0 ||
      bSts < 0 ||
      bSas < 0 ||
      totalCents !== 10000 ||
      !validation.valid
    ) {
      setNotification({
        type: "error",
        message: `Total bobot harus tepat 100%! Saat ini total: ${formatWeightPct(totalCents / 100)}%.`,
      });
      return;
    }

    const normalizedBobot: BobotNilai = {
      ...updatedBobot,
      madrasah_id: madrasahId,
      guru_id: currentUser.id,
      kode_mapel: selectedKodeMapel,
      kelas: selectedKelas,
      tahun_ajaran: tahun,
      semester,
      bobot_formatif: validation.bobot_formatif,
      bobot_sts: validation.bobot_sts,
      bobot_sas: validation.bobot_sas,
    };

    if (applyToAllClasses && selectedClasses.length > 0) {
      const multiRes = saveBobotNilaiMultiKelas(
        madrasahId,
        normalizedBobot,
        selectedClasses,
        tahun,
        semester
      );
      if (!multiRes.success) {
        setNotification({ type: "error", message: multiRes.message });
        return;
      }
      setBobot(normalizedBobot);
      setIsBobotOpen(false);

      if (selectedClasses.some((k) => isSameKelas(k, selectedKelas))) {
        const reloaded = getNilaiByKelasMapel(
          madrasahId,
          tahun,
          semester,
          selectedKelas,
          selectedKodeMapel
        );
        setDataNilai(reloaded);
      }
      setProgressVersion((v) => v + 1);
      setNotification({ type: "success", message: multiRes.message });
    } else {
      const saveRes = saveBobotNilai(madrasahId, normalizedBobot, tahun, semester);
      if (!saveRes.success) {
        setNotification({ type: "error", message: saveRes.message });
        return;
      }

      setBobot(normalizedBobot);
      setIsBobotOpen(false);

      const latestFromStorage = getNilaiByKelasMapel(
        madrasahId,
        tahun,
        semester,
        selectedKelas,
        selectedKodeMapel
      );
      const targetRows = latestFromStorage.length > 0 ? latestFromStorage : dataNilai;
      if (targetRows.length > 0) {
        simpanNilaiBatch(
          madrasahId,
          tahun,
          semester,
          selectedKodeMapel,
          targetRows,
          normalizedBobot
        );
        const reloaded = getNilaiByKelasMapel(
          madrasahId,
          tahun,
          semester,
          selectedKelas,
          selectedKodeMapel
        );
        setDataNilai(reloaded);
      }

      setProgressVersion((v) => v + 1);
      setNotification({
        type: "success",
        message: `Bobot penilaian kelas ${selectedKelas} berhasil diperbarui: Formatif ${formatWeightPct(normalizedBobot.bobot_formatif)}%, STS ${formatWeightPct(normalizedBobot.bobot_sts)}%, SAS ${formatWeightPct(normalizedBobot.bobot_sas)}%! Nilai Akhir (NA) telah dihitung ulang.`,
      });
    }
  };

  // Simpan Nilai Mapel (mendukung mode silent untuk auto-save & guard status terkunci)
  const handleSaveNilai = useCallback(
    (items: NilaiMapelItem[], options?: { silent?: boolean }): boolean => {
      if (!selectedKelas || !selectedKodeMapel) return false;

      if (isEffectiveLocked) {
        setNotification({
          type: "error",
          message: "Gagal menyimpan: Nilai kelas ini sedang terkunci/terkirim ke Wali Kelas.",
        });
        return false;
      }

      setIsSaving(true);
      const res = simpanNilaiBatch(
        madrasahId,
        tahun,
        semester,
        selectedKodeMapel,
        items,
        bobot
      );
      setIsSaving(false);

      if (res.success) {
        setProgressVersion((v) => v + 1);
        if (!options?.silent) {
          const reloaded = getNilaiByKelasMapel(
            madrasahId,
            tahun,
            semester,
            selectedKelas,
            selectedKodeMapel
          );
          setDataNilai(reloaded);
          setIsTableDirty(false);
          setIsCapaianDirty(false);
          setNotification({
            type: "success",
            message: "Nilai & Capaian Kompetensi berhasil disimpan sebagai draf aman.",
          });
        }
        return true;
      } else {
        setNotification({ type: "error", message: res.message });
        return false;
      }
    },
    [selectedKelas, selectedKodeMapel, isEffectiveLocked, madrasahId, tahun, semester, bobot]
  );

  // Simpan Nilai Ekskul (pertahankan seluruh roster kelas di UI & hapus siswa unchecked di storage)
  const handleSaveNilaiEkskul = (items: NilaiEkskulItem[]) => {
    if (!selectedKelas || !selectedNamaEkskul) return;
    setIsSaving(true);
    const res = simpanNilaiEkskulBatch(
      madrasahId,
      tahun,
      semester,
      selectedNamaEkskul,
      items,
      selectedKelas
    );
    setIsSaving(false);

    if (res.success) {
      setDataNilaiEkskul(items);
      setNotification({ type: "success", message: res.message });
    } else {
      setNotification({ type: "error", message: res.message });
    }
  };

  // Kirim Nilai ke Wali Kelas (atomik menggunakan latestData agar bebas stale closure)
  const handleKirimNilai = (latestData?: NilaiMapelItem[]) => {
    if (!selectedKelas || !selectedKodeMapel || !activeMapelObj) return;

    if (isUploadLockedState) {
      setNotification({
        type: "error",
        message: "Upload/pengiriman nilai untuk kelas & mapel ini sedang dikunci.",
      });
      return;
    }

    const toPersist =
      latestData && latestData.length > 0
        ? latestData
        : isCapaianDirty
          ? capaianDraft
          : getNilaiByKelasMapel(madrasahId, tahun, semester, selectedKelas, selectedKodeMapel);

    const hasAnyGraded = toPersist.some((row) =>
      calculateNilaiMapel(row, bobot, { kkm: activeKkm, useOlahan: true }).hasScore
    );
    if (!hasAnyGraded) {
      setNotification({
        type: "error",
        message: "Tidak dapat mengirim nilai: belum ada satu pun siswa yang terisi nilainya (0 siswa).",
      });
      return;
    }

    const saveRes = simpanNilaiBatch(
      madrasahId,
      tahun,
      semester,
      selectedKodeMapel,
      toPersist,
      bobot
    );
    if (!saveRes.success) {
      setNotification({ type: "error", message: saveRes.message });
      return;
    }

    const reloaded = getNilaiByKelasMapel(
      madrasahId,
      tahun,
      semester,
      selectedKelas,
      selectedKodeMapel
    );
    setDataNilai(reloaded);
    setIsTableDirty(false);
    setIsCapaianDirty(false);

    const res = kirimNilaiKeWali(
      madrasahId,
      selectedKodeMapel,
      selectedKelas,
      currentUser.nama_user,
      tahun,
      semester
    );

    if (res.success) {
      const freshStatus = getStatusKirimNilai(
        madrasahId,
        selectedKodeMapel,
        selectedKelas,
        tahun,
        semester
      );
      setStatusKirim(freshStatus);
      setIsBobotOpen(false);
      setProgressVersion((v) => v + 1);
      setNotification({
        type: "success",
        message: `Nilai ${activeMapelObj.nama} (Kelas ${selectedKelas}) berhasil dikirim ke Wali Kelas!`,
      });
      setActiveStep(5);
    }
  };

  // Batalkan Kirim Nilai (Unlock per periode via ConfirmDialog)
  const handleBatalKirim = () => {
    if (!selectedKelas || !selectedKodeMapel || !activeMapelObj) return;

    setConfirmDialog({
      title: "Buka Kunci Pengeditan Nilai",
      description: `Buka kunci pengeditan nilai ${activeMapelObj.nama} (Kelas ${selectedKelas})? Anda dapat mengedit kembali nilai siswa sebelum mengirim ulang ke Wali Kelas.`,
      confirmLabel: "Ya, Buka Kunci",
      tone: "warning",
      onConfirm: () => {
        setConfirmDialog(null);
        const res = batalKirimNilai(
          madrasahId,
          selectedKodeMapel,
          selectedKelas,
          tahun,
          semester
        );

        if (res.success) {
          const freshStatus = getStatusKirimNilai(
            madrasahId,
            selectedKodeMapel,
            selectedKelas,
            tahun,
            semester
          );
          setStatusKirim(freshStatus);
          setProgressVersion((v) => v + 1);
          setNotification({
            type: "success",
            message: `Kunci nilai dibuka. Anda bebas mengedit kembali nilai siswa kelas ${selectedKelas}.`,
          });
        }
      },
    });
  };

  // Unduh Excel Format Standar
  const handleDownloadExcel = (includeScores: boolean = false) => {
    if (!activeMapelObj || !selectedKelas) return;
    const freshData = getNilaiByKelasMapel(
      madrasahId,
      tahun,
      semester,
      selectedKelas,
      selectedKodeMapel
    );
    downloadExcelMapel(
      selectedKelas,
      selectedKodeMapel,
      activeMapelObj.nama,
      freshData.length > 0 ? freshData : dataNilai,
      { includeExistingScores: includeScores }
    );
    setIsExcelDropdownOpen(false);
  };

  // Simpan hasil impor nilai inkremental
  const handleSaveImportedNilai = (merged: NilaiMapelItem[], message: string): boolean => {
    if (isEffectiveLocked) {
      setNotification({
        type: "error",
        message: "Gagal menerapkan impor: Nilai kelas ini sedang terkunci/terkirim ke Wali Kelas.",
      });
      return false;
    }
    const ok = handleSaveNilai(merged, { silent: false });
    if (!ok) return false;
    setNotification({ type: "success", message });
    return true;
  };

  // Restore snapshot dari fitur Undo (diblokir saat terkunci)
  const handleRestoreNilai = (restored: NilaiMapelItem[], message: string): boolean => {
    if (isEffectiveLocked) {
      setNotification({
        type: "error",
        message:
          "Gagal mengurungkan impor: Nilai kelas ini sedang terkunci/terkirim ke Wali Kelas.",
      });
      return false;
    }
    const ok = handleSaveNilai(restored, { silent: false });
    if (!ok) return false;
    setNotification({ type: "success", message });
    return true;
  };

  // Unduh Template Standar RDM Kemenag RI
  const handleDownloadRdm = (type: "ph" | "sum" | "pas" | "pts") => {
    if (!activeMapelObj || !selectedKelas) return;
    const nm = activeMapelObj.nama;
    const cfg = getKKTPConfig(madrasahId, selectedKodeMapel, selectedKelas, tahun, semester, nm);
    const km = cfg.nilai_tuntas_minimal ?? activeMapelObj.kkm ?? 75;
    const freshData = getNilaiByKelasMapel(
      madrasahId,
      tahun,
      semester,
      selectedKelas,
      selectedKodeMapel
    );

    const opts = {
      kelas: selectedKelas,
      kodeMapel: selectedKodeMapel,
      namaMapel: nm,
      semester,
      tahun,
      kkm: km,
      dataNilai: freshData.length > 0 ? freshData : dataNilai,
      allSiswaMap,
    };

    if (type === "ph") downloadTemplateRdmHarian(opts);
    else if (type === "sum") downloadTemplateRdmSumatif(opts);
    else if (type === "pas") downloadTemplateRdmPAS(opts);
    else if (type === "pts") downloadTemplateRdmPTS(opts);
    setIsExcelDropdownOpen(false);
  };

  // Unduh Template Resmi RDM MTs/MA (Sumatif SUM 1–15 / SAS 1) dengan Katrol Otomatis KKM Standar
  const handleDownloadRdmKatrol = async (format: "sumatif" | "sas" | "rekap_lm" | "pas" | "pts" | "harian" = "sumatif") => {
    if (!activeMapelObj || !selectedKelas) return;
    try {
      const nm = activeMapelObj.nama;
      const stdKkm = getStandardKKM(selectedKodeMapel, nm);
      const freshData = getNilaiByKelasMapel(
        madrasahId,
        tahun,
        semester,
        selectedKelas,
        selectedKodeMapel
      );
      await downloadTemplateRdmSiapUnggah({
        kelas: selectedKelas,
        kodeMapel: selectedKodeMapel,
        namaMapel: nm,
        semester,
        tahun,
        kkm: stdKkm,
        dataNilai: freshData.length > 0 ? freshData : dataNilai,
        allSiswaMap,
        applyKatrol: true,
        targetMax: 98,
        format,
        useStandardKkm: true,
      });
      setIsExcelDropdownOpen(false);
      const labelMap: Record<string, string> = {
        sumatif: "Template Nilai Sumatif RDM (SUM 1–15)",
        sas: "Template SAS RDM (SAS 1)",
        pas: "Template SAS RDM (SAS 1)",
        rekap_lm: "Rekap Lingkup Materi (1 File)",
        harian: "Template Harian RDM (PH 1–15)",
        pts: "Template PTS RDM (PTS 1)",
      };
      setNotification({
        type: "success",
        message: `${labelMap[format] || format.toUpperCase()} • Katrol KKM Standar ${stdKkm} (maks. 98) untuk ${nm} Kelas ${selectedKelas} berhasil diunduh!`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: "Gagal mengunduh Template RDM Katrol: " + (err?.message || String(err)),
      });
    }
  };

  // =====================================================================
  // LANGKAH 4: HANDLER TINJAU & GENERATE ULANG CAPAIAN KOMPETENSI OTOMATIS
  // =====================================================================
  const activeKkm = useMemo(() => {
    return (
      kktpConfig?.nilai_tuntas_minimal ??
      activeMapelObj?.kkm ??
      getStandardKKM(selectedKodeMapel, activeMapelObj?.nama)
    );
  }, [kktpConfig?.nilai_tuntas_minimal, activeMapelObj, selectedKodeMapel]);

  const classMateris = useMemo(() => extractClassMateris(capaianDraft), [capaianDraft]);

  const handleCapaianTextChange = (nis: string, text: string) => {
    if (isEffectiveLocked) return;
    setCapaianDraft((prev) =>
      prev.map((row) =>
        row.nis === nis
          ? { ...row, catatan_mapel: text, is_manual_catatan: true }
          : row
      )
    );
    setIsCapaianDirty(true);
  };

  const handleRegenerateSingleCapaian = (nis: string) => {
    if (isEffectiveLocked) return;
    const isLdp = isLanguageDevMapel(selectedKodeMapel, activeMapelObj?.nama);
    setCapaianDraft((prev) =>
      prev.map((row) => {
        if (row.nis !== nis) return row;
        const generated = generateCapaianKompetensi(row, {
          kkm: activeKkm,
          namaMapel: activeMapelObj?.nama || selectedKodeMapel,
          isLanguageDev: isLdp,
          materis: classMateris,
        });
        return {
          ...row,
          catatan_mapel: generated,
          is_manual_catatan: false,
        };
      })
    );
    setIsCapaianDirty(true);
  };

  const handleRegenerateAllCapaian = () => {
    if (isEffectiveLocked) {
      setNotification({
        type: "error",
        message: "Deskripsi terkunci karena nilai kelas ini sedang dikunci/terkirim.",
      });
      return;
    }
    const isLdp = isLanguageDevMapel(selectedKodeMapel, activeMapelObj?.nama);
    const regenerated = capaianDraft.map((row) => {
      const generated = generateCapaianKompetensi(row, {
        kkm: activeKkm,
        namaMapel: activeMapelObj?.nama || selectedKodeMapel,
        isLanguageDev: isLdp,
        materis: classMateris,
      });
      return {
        ...row,
        catatan_mapel: generated,
        is_manual_catatan: false,
      };
    });

    setCapaianDraft(regenerated);
    const ok = handleSaveNilai(regenerated, { silent: false });
    if (ok) {
      setNotification({
        type: "success",
        message: `Deskripsi Capaian Kompetensi otomatis berhasil diperbarui dan disimpan untuk ${regenerated.filter((r) => Boolean(r.catatan_mapel?.trim())).length} siswa!`,
      });
    }
  };

  const handleSaveCapaianDraft = () => {
    if (isEffectiveLocked) return;
    handleSaveNilai(capaianDraft, { silent: false });
  };

  // =====================================================================
  // STATISTIK KELAS AKTIF & KELENGKAPAN 5 LANGKAH
  // =====================================================================
  const classStats = useMemo(() => {
    const total = dataNilai.length;
    const graded = dataNilai.filter(hasStudentScore).length;
    const capaianFilled = capaianDraft.filter((r) => Boolean(r.catatan_mapel?.trim())).length;
    const capaianManual = capaianDraft.filter(
      (r) => Boolean(r.catatan_mapel?.trim()) && r.is_manual_catatan
    ).length;
    const capaianAuto = Math.max(0, capaianFilled - capaianManual);

    const olahanList = dataNilai
      .map((d) => Number(d.nilai_akhir))
      .filter((v) => Number.isFinite(v) && v > 0);
    const murniList = dataNilai
      .map((d) => Number(d.nilai_akhir_murni))
      .filter((v) => Number.isFinite(v) && v > 0);
    const avgOlahan =
      olahanList.length > 0
        ? Math.round(olahanList.reduce((a, b) => a + b, 0) / olahanList.length)
        : 0;
    const avgMurni =
      murniList.length > 0
        ? Math.round(murniList.reduce((a, b) => a + b, 0) / murniList.length)
        : 0;

    const kkmPreview =
      kktpConfig?.nilai_tuntas_minimal ??
      activeMapelObj?.kkm ??
      getStandardKKM(selectedKodeMapel, activeMapelObj?.nama);
    let belowKkmKatrolCount = 0;
    for (const row of dataNilai) {
      const calc = calculateNilaiMapel(row, bobot, { kkm: kkmPreview, useOlahan: true });
      if (calc.hasScore && calc.nilaiAkhirMurni > 0 && calc.nilaiAkhirMurni < kkmPreview) {
        belowKkmKatrolCount++;
      }
    }

    return {
      total,
      graded,
      capaianFilled,
      capaianManual,
      capaianAuto,
      avgOlahan,
      avgMurni,
      belowKkmKatrolCount,
    };
  }, [dataNilai, capaianDraft, bobot, kktpConfig?.nilai_tuntas_minimal, activeMapelObj, selectedKodeMapel]);

  const bobotTotal = useMemo(() => {
    return Number(
      (
        (Number(bobot.bobot_formatif) || 0) +
        (Number(bobot.bobot_sts) || 0) +
        (Number(bobot.bobot_sas) || 0)
      ).toFixed(2)
    );
  }, [bobot]);

  const isProportionalBobot = useMemo(() => {
    const vals = [
      Number(bobot.bobot_formatif) || 0,
      Number(bobot.bobot_sts) || 0,
      Number(bobot.bobot_sas) || 0,
    ].filter((v) => v > 0);
    if (vals.length === 0) return false;
    const expected = 100 / vals.length;
    return vals.every((v) => Math.abs(v - expected) <= 0.05);
  }, [bobot]);

  const stepStatus = useMemo(() => {
    return {
      step1: Boolean(selectedKelas && selectedKodeMapel),
      step2: Math.abs(bobotTotal - 100) <= 0.05,
      step3: classStats.total > 0 && classStats.graded >= classStats.total,
      step3Partial: classStats.graded > 0 && classStats.graded < classStats.total,
      step4: classStats.graded > 0 && classStats.capaianFilled >= classStats.graded,
      step5: statusKirim.is_sent,
    };
  }, [selectedKelas, selectedKodeMapel, bobotTotal, classStats, statusKirim.is_sent]);

  const filteredCapaianRows = useMemo(() => {
    const q = capaianSearchQuery.trim().toLowerCase();
    if (!q) return capaianDraft;
    return capaianDraft.filter(
      (r) =>
        r.nama_siswa.toLowerCase().includes(q) ||
        r.nis.toLowerCase().includes(q) ||
        (r.catatan_mapel || "").toLowerCase().includes(q)
    );
  }, [capaianDraft, capaianSearchQuery]);

  const filteredKelasCards = useMemo(() => {
    const baseList = assignedKelasForSelectedMapel;
    const q = kelasSearchQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter((k) => k.toLowerCase().includes(q));
  }, [assignedKelasForSelectedMapel, kelasSearchQuery]);

  // Helper format label opsi dropdown dengan indikator status progres
  const formatKelasOptionLabel = (k: string): string => {
    const prog = selectedKodeMapel
      ? progressByCell.get(`${normalizeKelasKey(k)}::${selectedKodeMapel.toLowerCase()}`)
      : undefined;
    if (!prog) return `Kelas ${k}`;
    if (prog.isSent) return `Kelas ${k} — ✓ Terkirim`;
    if (prog.status === "lengkap") return `Kelas ${k} — ✓ Lengkap (${prog.siswaTernilai}/${prog.totalSiswa})`;
    if (prog.status === "sebagian") return `Kelas ${k} — ◐ Sebagian (${prog.siswaTernilai}/${prog.totalSiswa})`;
    return `Kelas ${k} — ○ Belum Diisi`;
  };

  const formatMapelOptionLabel = (m: { kode: string; nama: string; kelompok?: string }): string => {
    const prog = selectedKelas
      ? progressByCell.get(`${normalizeKelasKey(selectedKelas)}::${m.kode.toLowerCase()}`)
      : undefined;
    const base = `${m.nama} (${m.kode})`;
    if (!prog) return base;
    if (prog.isSent) return `${base} — ✓ Terkirim`;
    if (prog.status === "lengkap") return `${base} — ✓ Lengkap`;
    if (prog.status === "sebagian") return `${base} — ◐ ${prog.siswaTernilai}/${prog.totalSiswa}`;
    return `${base} — ○ Belum`;
  };

  // Grouping Hierarki Sidebar Ruang Guru (Hallmark-aligned 4 Kategori)
  const guruSidebarGroups: SidebarGroup[] = useMemo(
    () => [
      {
        title: "Penilaian Akademik",
        items: [
          {
            id: "step_1",
            label: "Pilih Kelas & Mapel",
            icon: ClipboardList,
            badge: selectedKelas || undefined,
            badgeColor: "bg-slate-100 text-slate-600",
            isActive: tipePenilaian === "mapel" && activeStep === 1,
            onClick: () => {
              if (tipePenilaian !== "mapel") {
                runIfCleanOrConfirm(() => {
                  setTipePenilaian("mapel");
                  handleSetStep(1);
                });
                return;
              }
              handleSetStep(1);
            },
          },
          {
            id: "step_2",
            label: "Bobot Penilaian",
            icon: Sliders,
            badge: `${formatWeightPct(bobot.bobot_formatif)}/${formatWeightPct(bobot.bobot_sts)}/${formatWeightPct(bobot.bobot_sas)}%`,
            isActive: tipePenilaian === "mapel" && activeStep === 2,
            onClick: () => {
              if (tipePenilaian !== "mapel") {
                runIfCleanOrConfirm(() => {
                  setTipePenilaian("mapel");
                  handleSetStep(2);
                });
                return;
              }
              handleSetStep(2);
            },
          },
          {
            id: "step_3",
            label: "Input Nilai PH1–PH6",
            icon: BookOpen,
            badge: `${classStats.graded}/${classStats.total}`,
            badgeColor:
              stepStatus.step3
                ? "bg-emerald-100 text-emerald-800"
                : stepStatus.step3Partial
                  ? "bg-amber-50 text-amber-700"
                  : "bg-slate-100 text-slate-600",
            isActive: tipePenilaian === "mapel" && activeStep === 3,
            onClick: () => {
              if (tipePenilaian !== "mapel") {
                runIfCleanOrConfirm(() => {
                  setTipePenilaian("mapel");
                  handleSetStep(3);
                });
                return;
              }
              handleSetStep(3);
            },
          },
          {
            id: "step_4",
            label: "Capaian Kompetensi",
            icon: Sparkles,
            badge: `${classStats.capaianFilled}/${classStats.total}`,
            badgeColor:
              stepStatus.step4
                ? "bg-emerald-100 text-emerald-800"
                : "bg-slate-100 text-slate-600",
            isActive: tipePenilaian === "mapel" && activeStep === 4,
            onClick: () => {
              if (tipePenilaian !== "mapel") {
                runIfCleanOrConfirm(() => {
                  setTipePenilaian("mapel");
                  handleSetStep(4);
                });
                return;
              }
              handleSetStep(4);
            },
          },
          {
            id: "step_5",
            label: "Finalisasi & Kirim",
            icon: Send,
            badge: statusKirim.is_sent ? "Terkirim" : "Draft",
            badgeColor: statusKirim.is_sent
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-50 text-amber-700",
            isActive: tipePenilaian === "mapel" && activeStep === 5,
            onClick: () => {
              if (tipePenilaian !== "mapel") {
                runIfCleanOrConfirm(() => {
                  setTipePenilaian("mapel");
                  handleSetStep(5);
                });
                return;
              }
              handleSetStep(5);
            },
          },
        ],
      },
      {
        title: "Tugas Mengajar",
        items: [
          ...(currentUser.role !== "admin" && !currentUser.is_super_admin
            ? [
                {
                  id: "atur_tugas_mengajar",
                  label: "Tugas Mengajar",
                  icon: Layers,
                  badge: hasOfficialAssignments
                    ? `${exactAssignedPairs.length}`
                    : "Belum",
                  badgeColor: hasOfficialAssignments
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-50 text-amber-700",
                  onClick: () => setIsSessionModalOpen(true),
                },
              ]
            : []),
          {
            id: "ekskul",
            label: "Ekstrakurikuler",
            icon: Trophy,
            badge: selectedNamaEkskul ? "Aktif" : undefined,
            badgeColor: "bg-teal-50 text-teal-700",
            isActive: tipePenilaian === "ekskul",
            onClick: () => {
              if (tipePenilaian !== "ekskul") {
                runIfCleanOrConfirm(() => setTipePenilaian("ekskul"));
              }
            },
          },
        ],
      },
      {
        title: "Data & Import",
        items: [
          {
            id: "kktp",
            label: isEffectiveLocked ? "KKTP & TP (Kunci)" : "KKTP & TP",
            icon: Target,
            badge: `KKM ${activeKkm}`,
            badgeColor: "bg-slate-100 text-slate-600",
            onClick: handleOpenKKTPModal,
          },
          {
            id: "import_excel",
            label: isEffectiveLocked ? "Import (Kunci)" : "Import Excel",
            icon: Upload,
            badge: isEffectiveLocked ? "Kunci" : "PH1–PH6",
            badgeColor: isEffectiveLocked
              ? "bg-amber-50 text-amber-700"
              : "bg-emerald-50 text-emerald-700",
            onClick: () => {
              if (isEffectiveLocked) {
                setNotification({
                  type: "error",
                  message: "Impor dinonaktifkan saat nilai dalam status terkunci/terkirim.",
                });
                return;
              }
              setIsImportModalOpen(true);
            },
          },
          {
            id: "history_import",
            label: "Riwayat Import",
            icon: History,
            onClick: () => setIsHistoryModalOpen(true),
          },
        ],
      },
      {
        title: "Akun & Bantuan",
        items: [
          {
            id: "profil_guru",
            label: "Profil & Sandi",
            icon: UserCog,
            onClick: () => (onOpenProfile ? onOpenProfile() : setIsProfileModalOpen(true)),
          },
          {
            id: "panduan_guru",
            label: "Panduan",
            icon: HelpCircle,
            onClick: () => (onOpenWelcome ? onOpenWelcome() : setIsWelcomeOpen(true)),
          },
        ],
      },
    ],
    [
      selectedKelas,
      tipePenilaian,
      activeStep,
      bobot,
      classStats.graded,
      classStats.total,
      classStats.capaianFilled,
      stepStatus.step3,
      stepStatus.step3Partial,
      stepStatus.step4,
      statusKirim.is_sent,
      selectedNamaEkskul,
      isEffectiveLocked,
      activeKkm,
      hasOfficialAssignments,
      exactAssignedPairs.length,
      currentUser.role,
      currentUser.is_super_admin,
      runIfCleanOrConfirm,
      handleSetStep,
      handleOpenKKTPModal,
      onOpenProfile,
      onOpenWelcome,
    ]
  );

  const guruFooterActions = useMemo(
    () => [
      ...(onSwitchToWali
        ? [
            {
              label: "Pindah ke Ruang Wali Kelas",
              icon: UserCheck,
              onClick: onSwitchToWali,
              variant: "brand" as const,
            },
          ]
        : []),
      {
        label: "Keluar / Logout",
        icon: LogOut,
        onClick: onLogout,
        variant: "danger" as const,
      },
    ],
    [onSwitchToWali, onLogout]
  );

  const STEPS_META = [
    {
      num: 1,
      title: "Kelas & Mapel",
      done: stepStatus.step1,
      guide: "Pilih mata pelajaran dan rombongan belajar yang ingin dinilai, lalu klik Lanjut.",
    },
    {
      num: 2,
      title: "Bobot",
      done: stepStatus.step2,
      guide: "Atur porsi bobot Formatif, STS, dan SAS (total 100%) atau pakai preset standar.",
    },
    {
      num: 3,
      title: "Nilai PH1–PH6",
      done: stepStatus.step3,
      guide: "Isi nilai harian (PH1–PH6), STS, dan SAS di tabel atau impor Excel — progres tersimpan otomatis.",
    },
    {
      num: 4,
      title: "Capaian",
      done: stepStatus.step4,
      guide: "Periksa deskripsi capaian kompetensi otomatis; sunting manual bila perlu lalu klik Simpan.",
    },
    {
      num: 5,
      title: "Finalisasi",
      done: stepStatus.step5,
      guide: "Cek ringkasan nilai lalu klik Kirim Nilai ke Wali Kelas agar masuk ke Leger & Rapor.",
    },
  ];
  const currentStepMeta = STEPS_META.find((s) => s.num === activeStep) || STEPS_META[2];

  return (
    <div className="flex w-full min-h-[calc(100vh-3.5rem)] bg-[var(--mcm-bg)]">
      {/* SIDEBAR RUANG GURU */}
      <DashboardSidebar
        roleTitle="Ruang Guru"
        config={config}
        currentUser={currentUser}
        groups={guruSidebarGroups}
        isMobileOpen={Boolean(isMobileSidebarOpen)}
        onCloseMobile={onCloseMobileSidebar || (() => {})}
        footerActions={guruFooterActions}
        activePeriodLabel={activePeriodLabel}
      />

      {/* WORKSPACE AREA GURU */}
      <div className="flex-1 min-w-0 max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-6 space-y-4 overflow-x-hidden">
        {/* 1. BREADCRUMB & CONTEXTUAL PAGE HEADER (Ringkas, tanpa duplikasi Topbar) */}
        <header className="space-y-1.5 pb-1">
          <Breadcrumb
            items={[
              {
                label: "Ruang Guru",
                onClick: () => {
                  setTipePenilaian("mapel");
                  handleSetStep(1);
                },
              },
              {
                label:
                  tipePenilaian === "mapel"
                    ? activeMapelObj?.nama || selectedKodeMapel || "Mata Pelajaran"
                    : selectedNamaEkskul || "Ekstrakurikuler",
                onClick:
                  tipePenilaian === "mapel" && activeStep !== 1
                    ? () => handleSetStep(1)
                    : undefined,
              },
              ...(selectedKelas ? [{ label: `Kelas ${selectedKelas}` }] : []),
            ]}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold text-[var(--mcm-text)] tracking-tight truncate">
                  {tipePenilaian === "mapel"
                    ? activeMapelObj?.nama || selectedKodeMapel || "Penilaian Mata Pelajaran"
                    : `Ekstrakurikuler: ${selectedNamaEkskul || "Bakat & Minat"}`}
                </h1>
                {selectedKelas && (
                  <Badge tone="success" icon={<BookOpen className="w-3.5 h-3.5" aria-hidden="true" />}>
                    Kelas {selectedKelas}
                  </Badge>
                )}
                {tipePenilaian === "mapel" && (
                  <Badge kind="count" tone="neutral">
                    KKM {activeKkm}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-[var(--mcm-text-muted)] mt-1 flex items-center gap-2 flex-wrap">
                <span className="tabular-nums">
                  {hasOfficialAssignments
                    ? `${exactAssignedPairs.length} tugas (${assignedMapels.length} mapel, ${availableMapelKelas.length} rombel)`
                    : `${availableMapelKelas.length} rombel tersedia`}
                </span>
                {currentUser.role !== "admin" && !currentUser.is_super_admin && (
                  <>
                    <span className="text-[var(--mcm-border-strong)]">&bull;</span>
                    <button
                      type="button"
                      onClick={() => setIsSessionModalOpen(true)}
                      className="text-[var(--mcm-primary)] hover:underline font-semibold cursor-pointer py-0.5"
                    >
                      Atur tugas mengajar
                    </button>
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => (onOpenWelcome ? onOpenWelcome() : setIsWelcomeOpen(true))}
                leftIcon={<HelpCircle className="w-4 h-4 text-[var(--mcm-text-muted)]" aria-hidden="true" />}
                title="Panduan Penggunaan"
              >
                Panduan
              </Button>
            </div>
          </div>
        </header>

        {/* 2. CONTEXTUAL ALERT COMPACT (Email & WhatsApp) */}
        {(!currentUser.email?.trim() || !currentUser.no_wa?.trim()) && (
          <div
            role="status"
            className="px-3.5 py-2.5 rounded-lg bg-amber-50/80 border border-amber-200/80 flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              <p className="text-xs text-amber-900 leading-snug">
                <span className="font-semibold">Lengkapi profil:</span>{" "}
                {!currentUser.email?.trim() ? "Alamat Email" : ""}
                {!currentUser.email?.trim() && !currentUser.no_wa?.trim() ? " dan " : ""}
                {!currentUser.no_wa?.trim() ? "Nomor WhatsApp" : ""} belum diisi untuk kemudahan login.
              </p>
            </div>
            <button
              type="button"
              onClick={() => (onOpenProfile ? onOpenProfile() : setIsProfileModalOpen(true))}
              className="px-2.5 py-1 rounded-md bg-white hover:bg-amber-100/70 text-amber-900 border border-amber-300/80 text-xs font-semibold transition shrink-0"
            >
              Lengkapi Sekarang
            </button>
          </div>
        )}

        {/* ================= SECTION 1: NILAI MATA PELAJARAN (ALUR 5 LANGKAH) ================= */}
        {tipePenilaian === "mapel" && (
          <div className="space-y-4">
            {/* 3. COMPACT PROGRESS OVERVIEW STRIP (< 3 detik pemindaian) */}
            <div className="ui-card px-4 py-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 sm:gap-6 flex-wrap">
                <div>
                  <span className="text-[11px] font-medium text-slate-500 block">
                    {hasOfficialAssignments ? "Total Tugas" : "Total Rombel"}
                  </span>
                  <span className="text-base font-bold text-slate-900 tabular-nums mt-0.5 block">
                    {overallSummary.total}
                  </span>
                </div>

                <div className="h-7 w-px bg-slate-200/80 hidden sm:block" aria-hidden="true" />

                <div className="flex items-center gap-4 text-xs tabular-nums">
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 block">Selesai</span>
                    <span className="text-sm font-bold text-emerald-700 mt-0.5 block">
                      {overallSummary.lengkap}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 block">Sebagian</span>
                    <span className="text-sm font-bold text-amber-700 mt-0.5 block">
                      {overallSummary.sebagian}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 block">Belum</span>
                    <span className="text-sm font-bold text-slate-500 mt-0.5 block">
                      {overallSummary.belum}
                    </span>
                  </div>
                </div>
              </div>

              {/* Refined Progress Bar + Real-time Status */}
              <div className="flex items-center gap-3 min-w-[200px] flex-1 sm:flex-initial sm:w-64">
                <div className="flex-1">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-medium text-slate-500">
                      Progres Real-Time
                      {overallSummary.terkirim > 0 ? ` (${overallSummary.terkirim} terkirim)` : ""}
                    </span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {overallSummary.percent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                      style={{ width: `${overallSummary.percent}%` }}
                    />
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${
                    statusKirim.is_sent
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                      : "bg-slate-100 text-slate-600 border border-slate-200/70"
                  }`}
                >
                  {statusKirim.is_sent ? "Terkirim" : "Draft"}
                </span>
              </div>
            </div>

            {/* 4. REFINED 5-STEP WORKFLOW STEPPER (Compact & Anti-Clip tepat di bawah Navbar h-16) */}
            <div className="ui-card px-3 py-2 sticky top-16 z-20 bg-[var(--mcm-surface)]/95 backdrop-blur-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 min-w-0 overflow-x-auto scrollbar-thin">
                  <ol className="flex items-center gap-1 min-w-max py-0.5">
                    {STEPS_META.map((st, idx) => {
                      const isActive = activeStep === st.num;
                      return (
                        <React.Fragment key={st.num}>
                          <li>
                            <button
                              type="button"
                              onClick={() => handleSetStep(st.num)}
                              aria-current={isActive ? "step" : undefined}
                              className={`min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap ${
                                isActive
                                  ? "bg-emerald-50 text-emerald-900 font-semibold ring-1 ring-emerald-200"
                                  : st.done
                                    ? "text-slate-700 hover:bg-slate-50 font-medium"
                                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50 font-medium"
                              }`}
                            >
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold tabular-nums shrink-0 ${
                                  isActive
                                    ? "bg-emerald-600 text-white"
                                    : st.done
                                      ? "bg-emerald-100 text-emerald-700"
                                      : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {st.done && !isActive ? (
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  st.num
                                )}
                              </span>
                              <span>{st.title}</span>
                            </button>
                          </li>
                          {idx < STEPS_META.length - 1 && (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </ol>
                </div>

                {/* Consistent Step Navigation Controls (Always visible, never clipped) */}
                <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-slate-100">
                  <button
                    type="button"
                    disabled={activeStep <= 1}
                    onClick={() => handleSetStep(activeStep - 1)}
                    aria-label="Langkah sebelumnya"
                    className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] px-2.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none inline-flex items-center justify-center gap-1 transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden lg:inline">Kembali</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeStep >= 5}
                    onClick={() => handleSetStep(activeStep + 1)}
                    aria-label="Langkah berikutnya"
                    className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] px-2.5 rounded-md text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-35 disabled:pointer-events-none inline-flex items-center justify-center gap-1 transition-colors"
                  >
                    <span className="hidden lg:inline">Lanjut</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <p className="mt-1.5 pt-1.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  <strong className="text-slate-700 font-semibold">Langkah {currentStepMeta.num}:</strong>{" "}
                  {currentStepMeta.guide}
                </span>
              </p>
            </div>

            {/* 5. BAR KONTROL CEPAT (KELAS, MAPEL, BOBOT & EXCEL) */}
            <div
              id="panel-pilih-kelas"
              className="ui-card p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Quick Selector Rombel */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="guru-select-kelas" className="text-xs font-medium text-slate-600">
                      Rombongan Belajar
                    </label>
                    <HelpTooltip
                      title="Rombongan Belajar"
                      content="Indikator status tampil langsung pada setiap kelas (✓ Terkirim/Lengkap, ◐ Sebagian, ○ Belum)."
                    />
                  </div>
                  <select
                    id="guru-select-kelas"
                    ref={kelasSelectRef}
                    value={selectedKelas}
                    onChange={(e) => {
                      const nextKelas = e.target.value;
                      runIfCleanOrConfirm(() => setSelectedKelas(nextKelas));
                    }}
                    className="ui-select font-semibold"
                  >
                    {availableMapelKelas.map((k) => (
                      <option key={k} value={k}>
                        {formatKelasOptionLabel(k)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quick Selector Mata Pelajaran */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="guru-select-mapel" className="text-xs font-medium text-slate-600">
                      Mata Pelajaran
                    </label>
                    <HelpTooltip
                      title="Mata Pelajaran KMA 1503"
                      content="Status kelengkapan per mapel untuk kelas aktif tampil langsung di daftar."
                    />
                  </div>
                  <select
                    id="guru-select-mapel"
                    value={selectedKodeMapel}
                    onChange={(e) => {
                      const nextMapel = e.target.value;
                      runIfCleanOrConfirm(() => setSelectedKodeMapel(nextMapel));
                    }}
                    className="ui-select"
                  >
                    {availableMapel.map((m) => (
                      <option key={m.kode} value={m.kode}>
                        {formatMapelOptionLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Periode Aktif */}
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">
                    Semester &amp; Tahun
                  </label>
                  <div className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/80 text-[13px] font-medium text-slate-700 flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {activePeriodLabel || `${semester === "1" ? "Gasal" : "Genap"} ${tahun}`}
                    </span>
                  </div>
                </div>

                {/* Tombol Cepat Atur Bobot */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-600">
                      Bobot Aktif
                    </label>
                    <HelpTooltip
                      title="Bobot Penilaian"
                      content="Mendukung bobot proporsional desimal (mis. 33.33% / 33.33% / 33.34%) maupun kustom total 100%."
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isEffectiveLocked && !isAdminViewer}
                    onClick={() => {
                      if (!isEffectiveLocked || isAdminViewer) setIsBobotOpen(true);
                    }}
                    className="w-full h-9 px-3 rounded-lg bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 text-[13px] font-medium text-slate-700 flex items-center justify-between transition-colors group disabled:opacity-60 disabled:cursor-not-allowed"
                    title={
                      isEffectiveLocked
                        ? isAdminViewer
                          ? "Lihat bobot penilaian (mode audit admin)"
                          : "Terkunci: Buka kunci nilai terlebih dahulu untuk mengubah bobot"
                        : "Klik untuk mengatur bobot Formatif, STS, dan SAS"
                    }
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      {isEffectiveLocked ? (
                        <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      ) : (
                        <Sliders className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                      <span className="truncate font-mono">
                        {formatWeightPct(bobot.bobot_formatif)}/{formatWeightPct(bobot.bobot_sts)}/
                        {formatWeightPct(bobot.bobot_sas)}%
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        isEffectiveLocked
                          ? "text-amber-900 bg-amber-100"
                          : "text-emerald-800 bg-emerald-100 group-hover:bg-emerald-200"
                      }`}
                    >
                      {isEffectiveLocked ? "Terkunci" : "Atur"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Bar Status Aktif & Dropdown Excel */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  {statusKirim.is_sent ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-100 text-emerald-900 text-xs font-semibold border border-emerald-200">
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          Terkirim ke Wali Kelas ({statusKirim.tanggal_kirim || "Terkonfirmasi"})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleBatalKirim}
                        className="btn-secondary min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-xs text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-300 flex items-center gap-1"
                      >
                        <Unlock className="w-3.5 h-3.5 text-amber-700" />
                        <span>Buka Kunci</span>
                      </button>
                    </>
                  ) : activeCellProgress?.status === "lengkap" ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        Selesai / Lengkap ({activeCellProgress.siswaTernilai}/
                        {activeCellProgress.totalSiswa} siswa) — Siap dikirim di Langkah 5
                      </span>
                    </span>
                  ) : activeCellProgress?.status === "sebagian" ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold border border-amber-200">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Sebagian Terisi ({activeCellProgress.siswaTernilai}/
                        {activeCellProgress.totalSiswa} siswa)
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold border border-slate-200">
                      <span>Belum Diisi (0/{classStats.total} siswa)</span>
                    </span>
                  )}

                  {isUploadLockedState && !statusKirim.is_sent && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-xs font-bold border border-amber-300">
                      <Lock className="w-3 h-3" />
                      <span>Upload Dikunci</span>
                    </span>
                  )}
                </div>

                {/* Menu Tunggal Impor & Ekspor Excel */}
                <div ref={excelDropdownRef} className="relative inline-block text-left">
                  <button
                    type="button"
                    onClick={() => setIsExcelDropdownOpen((prev) => !prev)}
                    className="btn-secondary min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 text-xs flex items-center gap-1.5 font-semibold text-slate-800"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>Impor &amp; Ekspor Excel</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                  </button>

                  {isExcelDropdownOpen && (
                    <div className="origin-top-right absolute right-0 mt-2 w-72 rounded-xl shadow-lg bg-white border border-slate-200 divide-y divide-slate-100 z-50 animate-in fade-in zoom-in-95">
                      <div className="p-2">
                        <span className="block px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Template Terintegrasi (PH1–PH6)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsExcelDropdownOpen(false);
                            handleDownloadTerintegrasi(true);
                          }}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-emerald-50 flex items-start gap-2 text-slate-700"
                        >
                          <Download className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Template Terintegrasi (Berisi Nilai)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              PH 1–6 + Self Report + STS + SAS + Catatan
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsExcelDropdownOpen(false);
                            handleDownloadTerintegrasi(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                        >
                          <Download className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Template Terintegrasi (Kosong)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Format baru PH 1–6 siap isi dari nol
                            </div>
                          </div>
                        </button>
                      </div>

                      <div className="p-2">
                        <span className="block px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Template Resmi RDM Kemenag (MTs &amp; MA)
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDownloadRdmKatrol("sumatif")}
                          className="w-full text-left px-2.5 py-2 text-xs rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 flex items-start gap-2 text-emerald-950 mb-1.5"
                        >
                          <Download className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold text-emerald-950">
                              Unduh Template RDM Sumatif (Katrol Di Atas KKM)
                            </div>
                            <div className="text-[10px] text-emerald-800">
                              Format asli RDM 15 Sheet (SUM 1–SUM 15) • Katrol KKM Standar {activeKkm} (maks. 98)
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadRdmKatrol("sas")}
                          className="w-full text-left px-2.5 py-2 text-xs rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 flex items-start gap-2 text-teal-950 mb-1.5"
                        >
                          <Download className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold text-teal-950">
                              Unduh Template RDM SAS (Katrol Di Atas KKM)
                            </div>
                            <div className="text-[10px] text-teal-800">
                              Format asli RDM Sheet SAS 1 • Katrol KKM Standar {activeKkm} (maks. 98)
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadRdmKatrol("rekap_lm")}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                        >
                          <Download className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Rekap Lingkup Materi (1 Sheet • Katrol KKM)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Ringkasan PH1–PH6, STS, SAS, &amp; NA Olahan dalam 1 tabel
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadRdm("sum")}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                        >
                          <Download className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Template RDM Sumatif (Nilai Murni)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              15 Sheet (SUM 1–SUM 15) tanpa katrol
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadRdm("pas")}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                        >
                          <Download className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Template RDM SAS (Nilai Murni)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Sheet SAS 1 tanpa katrol
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadRdm("ph")}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                        >
                          <Download className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Template Nilai Harian (PH 1–15)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              15 Sheet standar formatif RDM
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadRdm("pts")}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                        >
                          <Download className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Template Tengah Semester (PTS 1)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Sheet PTS 1 terisi otomatis
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadExcel(true)}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                        >
                          <Download className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Template Ringkas Standar (PH1–PH6)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Tanpa kolom Self Report, berisi nilai saat ini
                            </div>
                          </div>
                        </button>
                      </div>

                      <div className="p-2">
                        <span className="block px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Impor Nilai Inkremental &amp; Riwayat
                        </span>
                        <button
                          type="button"
                          disabled={isEffectiveLocked}
                          onClick={() => {
                            if (isEffectiveLocked) return;
                            setIsExcelDropdownOpen(false);
                            setIsImportModalOpen(true);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg flex items-start gap-2 ${
                            isEffectiveLocked
                              ? "opacity-50 cursor-not-allowed bg-slate-50 text-slate-400"
                              : "hover:bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          <Upload className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold">Impor Nilai dari Excel (.xlsx)</div>
                            <div className="text-[10px] text-slate-500">
                              {isEffectiveLocked
                                ? "Terkunci: Nilai sedang dikunci/terkirim"
                                : "Pratinjau perubahan per-sel & dukungan PH1–PH6"}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsExcelDropdownOpen(false);
                            setIsHistoryModalOpen(true);
                          }}
                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                        >
                          <History className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              Riwayat Impor &amp; Urungkan (Undo)
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Lihat sesi impor lalu atau urungkan perubahan
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Toast Notification */}
            {notification && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-semibold shadow-sm flex items-center justify-between ${
                  notification.type === "success"
                    ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                    : "bg-red-50 text-red-900 border-red-200"
                }`}
              >
                <div className="flex items-center gap-2">
                  {notification.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                  <span>{notification.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotification(null)}
                  aria-label="Tutup notifikasi"
                  className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-black/5 font-bold ml-2 shrink-0"
                >
                  ✕
                </button>
              </div>
            )}

            {/* KARTU PINTASAN WALI KELAS (Dual-Role: Guru Mapel + Wali Kelas) */}
            {onSwitchToWali && (
              <Card variant="cream" padded={false} className="px-4 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface)] border border-[var(--mcm-cream-border)] flex items-center justify-center text-[var(--mcm-primary)] shrink-0">
                      <UserCheck className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-[var(--mcm-text)]">
                          Tugas Wali Kelas
                        </h2>
                        <Badge tone="info" hideDefaultIcon>
                          Peran Ganda
                        </Badge>
                      </div>
                      <p className="text-xs text-[var(--mcm-text-muted)] mt-0.5">
                        Pantau progres nilai mapel, cek Leger, dan cetak rapor kelas binaan Anda.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onSwitchToWali}
                    rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  >
                    Buka Ruang Wali Kelas
                  </Button>
                </div>
              </Card>
            )}

            {/* LANJUTKAN PEKERJAAN & EMPTY STATE TUGAS MENGAJAR */}
            {!hasOfficialAssignments &&
            currentUser.role !== "admin" &&
            !currentUser.is_super_admin ? (
              <EmptyState
                icon={<Layers className="w-5 h-5 text-[var(--mcm-primary)]" />}
                title="Belum Ada Kelas & Mapel Tugas yang Diplot"
                description="Pilih mata pelajaran dan rombongan belajar yang Anda ampu agar daftar pekerjaan dan progres penilaian lebih terfokus."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsSessionModalOpen(true)}
                    leftIcon={<Layers className="w-4 h-4" aria-hidden="true" />}
                  >
                    Atur Tugas Mengajar
                  </Button>
                }
              />
            ) : prioritizedWorkItems.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="w-5 h-5 text-[var(--mcm-text-muted)]" />}
                title="Belum Ada Kelas Tersedia"
                description="Data rombongan belajar atau mata pelajaran untuk periode ini belum tersedia. Hubungi admin madrasah untuk plotting."
              />
            ) : (
              <section aria-label="Lanjutkan Pekerjaan" className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--mcm-text)]">
                      Lanjutkan Pekerjaan
                    </h2>
                    <p className="text-xs text-[var(--mcm-text-muted)]">
                      Diurutkan dari kelas yang paling membutuhkan perhatian pengisian nilai.
                    </p>
                  </div>
                  {prioritizedWorkItems.length > 6 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowAllWorkCards((prev) => !prev)}
                    >
                      {showAllWorkCards
                        ? "Tampilkan ringkas"
                        : `Lihat semua (${prioritizedWorkItems.length})`}
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(showAllWorkCards
                    ? prioritizedWorkItems
                    : prioritizedWorkItems.slice(0, 6)
                  ).map((item, idx) => {
                    const isCurrent =
                      isSameKelas(item.kelas, selectedKelas) &&
                      item.kodeMapel.toLowerCase() === selectedKodeMapel.toLowerCase();
                    const needsAttention = item.status === "sebagian" || item.status === "belum";
                    const isFirstPriority = idx === 0 && needsAttention;
                    const badgeTone = item.isSent
                      ? "success"
                      : item.status === "lengkap"
                        ? "info"
                        : item.status === "sebagian"
                          ? "warning"
                          : "neutral";
                    const badgeLabel = item.isSent
                      ? "Terkirim"
                      : item.status === "lengkap"
                        ? "Siap Dikirim"
                        : item.status === "sebagian"
                          ? "Perlu Dilengkapi"
                          : "Belum Diisi";
                    const progressTone = item.isSent
                      ? "success"
                      : item.status === "lengkap"
                        ? "primary"
                        : item.status === "sebagian"
                          ? "warning"
                          : "neutral";

                    return (
                      <Card
                        key={`${item.kelas}::${item.kodeMapel}`}
                        variant={isFirstPriority || isCurrent ? "featured" : "default"}
                        padded={false}
                        className="p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--mcm-text)] truncate">
                                {item.namaMapel}
                              </p>
                              <p className="text-xs text-[var(--mcm-text-muted)]">
                                Kelas {item.kelas}
                              </p>
                            </div>
                            <Badge tone={badgeTone} className="shrink-0">
                              {badgeLabel}
                            </Badge>
                          </div>

                          <ProgressBar
                            value={item.percent}
                            size="sm"
                            tone={progressTone}
                            label="Terisi"
                            detail={`${item.siswaTernilai}/${item.totalSiswa}`}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--mcm-border)]/70">
                          <span className="text-[11px] text-[var(--mcm-text-muted)] tabular-nums">
                            {item.totalSiswa - item.siswaTernilai > 0
                              ? `${item.totalSiswa - item.siswaTernilai} siswa tersisa`
                              : item.isSent
                                ? "Sudah masuk Leger"
                                : "Siap dikirim ke Wali"}
                          </span>
                          <Button
                            variant={isFirstPriority ? "primary" : "secondary"}
                            size="sm"
                            onClick={() => handleContinueWorkCard(item.kelas, item.kodeMapel)}
                            rightIcon={<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
                          >
                            Isi Nilai
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ================================================================= */}
            {/* LANGKAH 1: PILIH KELAS & MATA PELAJARAN (INDIKATOR PROGRES)       */}
            {/* ================================================================= */}
            {activeStep === 1 && (
              <div className="space-y-4">
                <div className="card-retro p-5 bg-white border border-slate-200 rounded-xl shadow-sm space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-slate-900">
                        Langkah 1: Pilih Kelas &amp; Mata Pelajaran
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Klik kartu mata pelajaran atau rombongan belajar di bawah untuk memantau
                        status pengisian dan langsung memulai penilaian.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDownloadRdmKatrol("sumatif")}
                        className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                        title={`Unduh Template Nilai Sumatif RDM (SUM 1–15) dengan katrol otomatis di atas KKM ${activeKkm} (maks. 98)`}
                      >
                        <Download className="w-4 h-4 text-emerald-700" />
                        <span>Template RDM Sumatif (Katrol)</span>
                        <span className="px-1.5 py-0.2 rounded bg-white text-emerald-800 border border-emerald-200 text-[10px] font-bold tabular-nums">
                          KKM {activeKkm}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadRdmKatrol("sas")}
                        className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100"
                        title={`Unduh Template SAS RDM (SAS 1) dengan katrol otomatis di atas KKM ${activeKkm} (maks. 98)`}
                      >
                        <Download className="w-4 h-4 text-teal-700" />
                        <span>Template RDM SAS (Katrol)</span>
                      </button>
                      {!isAdminViewer && (
                        <button
                          type="button"
                          onClick={() => setIsSessionModalOpen(true)}
                          className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100"
                        >
                          <Layers className="w-4 h-4 text-teal-700" />
                          <span>Atur / Ubah Tugas Mengajar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSetStep(2)}
                        className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                      >
                        <span>Lanjut ke Atur Bobot</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Bagian 1A: Kartu Mata Pelajaran yang Diampu Guru */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        {hasOfficialAssignments
                          ? "A. Mata Pelajaran Tugas Anda (Klik untuk Melihat Kelasnya)"
                          : `A. Mata Pelajaran (Status pada Kelas ${selectedKelas})`}
                      </h4>
                      <span className="text-[11px] text-slate-500">
                        {assignedMapels.length} mata pelajaran{" "}
                        {hasOfficialAssignments ? "diampu" : "tersedia"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {assignedMapels.map((m) => {
                        const isSelected = m.kode.toLowerCase() === selectedKodeMapel.toLowerCase();
                        const mapelPairs = hasOfficialAssignments
                          ? exactAssignedPairs.filter(
                              (p) => p.kodeMapel.toLowerCase() === m.kode.toLowerCase()
                            )
                          : [];
                        const mapelProgs = hasOfficialAssignments
                          ? mapelPairs
                              .map((p) =>
                                progressByCell.get(
                                  `${normalizeKelasKey(p.kelas)}::${m.kode.toLowerCase()}`
                                )
                              )
                              .filter((x): x is KelasMapelProgressItem => Boolean(x))
                          : [];

                        const singleProg = selectedKelas
                          ? progressByCell.get(
                              `${normalizeKelasKey(selectedKelas)}::${m.kode.toLowerCase()}`
                            )
                          : undefined;

                        const totalMapelClasses = mapelProgs.length;
                        const doneMapelClasses = mapelProgs.filter(
                          (p) => p.isSent || p.status === "lengkap"
                        ).length;
                        const partialMapelClasses = mapelProgs.filter(
                          (p) => p.status === "sebagian"
                        ).length;
                        const allSent =
                          totalMapelClasses > 0 && mapelProgs.every((p) => p.isSent);

                        const pct = hasOfficialAssignments
                          ? totalMapelClasses > 0
                            ? Math.round((doneMapelClasses / totalMapelClasses) * 100)
                            : 0
                          : singleProg?.percent ?? 0;

                        return (
                          <button
                            key={m.kode}
                            type="button"
                            onClick={() => {
                              if (!isSelected) {
                                handleSelectMapelAndEnsureKelas(m.kode);
                              }
                            }}
                            className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-2 ${
                              isSelected
                                ? "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20 shadow-xs"
                                : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50/70"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 w-full">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  {m.nama}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  {m.kode}
                                  {hasOfficialAssignments
                                    ? ` • ${totalMapelClasses} Kelas`
                                    : m.kelompok
                                      ? ` • Kel. ${m.kelompok}`
                                      : ""}
                                </div>
                              </div>
                              {hasOfficialAssignments ? (
                                allSent ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                                    ✓ Terkirim ({totalMapelClasses}/{totalMapelClasses})
                                  </span>
                                ) : doneMapelClasses === totalMapelClasses &&
                                  totalMapelClasses > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                                    ✓ Lengkap ({doneMapelClasses}/{totalMapelClasses})
                                  </span>
                                ) : doneMapelClasses > 0 || partialMapelClasses > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                                    ◐ {doneMapelClasses}/{totalMapelClasses} Kelas
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 shrink-0">
                                    ○ Belum Diisi
                                  </span>
                                )
                              ) : singleProg?.isSent ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                                  Terkirim
                                </span>
                              ) : singleProg?.status === "lengkap" ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                                  Selesai
                                </span>
                              ) : singleProg?.status === "sebagian" ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                                  {singleProg.siswaTernilai}/{singleProg.totalSiswa}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 shrink-0">
                                  Belum Diisi
                                </span>
                              )}
                            </div>

                            <div className="w-full space-y-1">
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    pct === 100
                                      ? "bg-emerald-500"
                                      : pct > 0 || partialMapelClasses > 0 || singleProg?.status === "sebagian"
                                        ? "bg-amber-500"
                                        : "bg-slate-300"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bagian 1B: Grid Rombongan Belajar dengan Status Real-Time untuk Mapel Aktif */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        B. Rombongan Belajar (Progres Mapel {activeMapelObj?.nama || selectedKodeMapel})
                      </h4>
                      {assignedKelasForSelectedMapel.length > 8 && (
                        <div className="relative w-48">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                          <input
                            type="text"
                            value={kelasSearchQuery}
                            onChange={(e) => setKelasSearchQuery(e.target.value)}
                            placeholder="Cari kelas..."
                            className="w-full pl-8 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                      {filteredKelasCards.map((k) => {
                        const isSelected = isSameKelas(k, selectedKelas);
                        const prog = selectedKodeMapel
                          ? progressByCell.get(
                              `${normalizeKelasKey(k)}::${selectedKodeMapel.toLowerCase()}`
                            )
                          : undefined;
                        const pct = prog?.percent ?? 0;

                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => {
                              if (!isSelected) {
                                runIfCleanOrConfirm(() => setSelectedKelas(k));
                              }
                            }}
                            className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-2 ${
                              isSelected
                                ? "border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-500/20 shadow-xs"
                                : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50/80"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-black text-slate-900">Kelas {k}</span>
                              {prog?.isSent ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : prog?.status === "lengkap" ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                              ) : prog?.status === "sebagian" ? (
                                <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                              ) : (
                                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 shrink-0" />
                              )}
                            </div>

                            <div className="space-y-1">
                              <div className="text-[10px] font-bold">
                                {prog?.isSent ? (
                                  <span className="text-emerald-700">✓ Terkirim</span>
                                ) : prog?.status === "lengkap" ? (
                                  <span className="text-emerald-700">
                                    ✓ Lengkap ({prog.siswaTernilai}/{prog.totalSiswa})
                                  </span>
                                ) : prog?.status === "sebagian" ? (
                                  <span className="text-amber-700">
                                    ◐ Sebagian ({prog.siswaTernilai}/{prog.totalSiswa} siswa)
                                  </span>
                                ) : (
                                  <span className="text-slate-500">○ Belum Diisi</span>
                                )}
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    prog?.isSent || prog?.status === "lengkap"
                                      ? "bg-emerald-500"
                                      : prog?.status === "sebagian"
                                        ? "bg-amber-500"
                                        : "bg-slate-200"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bagian 1C: Lompat Cepat Semua Pasangan Tugas Mengajar (jika mengampu > 1 Mapel) */}
                  {hasOfficialAssignments && assignedMapels.length > 1 && (
                    <div className="space-y-2 pt-3 border-t border-slate-100">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        C. Semua Tugas Mengajar Anda ({exactAssignedPairs.length} Kelas–Mapel)
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {exactAssignedPairs.map((pair) => {
                          const prog = progressByCell.get(
                            `${normalizeKelasKey(pair.kelas)}::${pair.kodeMapel.toLowerCase()}`
                          );
                          const isActive =
                            isSameKelas(pair.kelas, selectedKelas) &&
                            pair.kodeMapel.toLowerCase() === selectedKodeMapel.toLowerCase();
                          return (
                            <button
                              key={`${pair.kelas}::${pair.kodeMapel}`}
                              type="button"
                              onClick={() => handleSelectExactPair(pair.kelas, pair.kodeMapel)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition inline-flex items-center gap-1.5 ${
                                isActive
                                  ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                                  : prog?.isSent || prog?.status === "lengkap"
                                    ? "bg-emerald-50 text-emerald-900 border-emerald-200 hover:border-emerald-400"
                                    : prog?.status === "sebagian"
                                      ? "bg-amber-50 text-amber-900 border-amber-200 hover:border-amber-400"
                                      : "bg-white text-slate-700 border-slate-200 hover:border-emerald-300"
                              }`}
                            >
                              <span>
                                {pair.namaMapel} • {pair.kelas}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                  isActive
                                    ? "bg-white/20 text-white"
                                    : prog?.isSent
                                      ? "bg-emerald-200/70 text-emerald-900"
                                      : prog?.status === "lengkap"
                                        ? "bg-emerald-100 text-emerald-800"
                                        : prog?.status === "sebagian"
                                          ? "bg-amber-100 text-amber-800"
                                          : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {prog?.isSent
                                  ? "✓ Terkirim"
                                  : prog?.status === "lengkap"
                                    ? "✓ Lengkap"
                                    : prog?.status === "sebagian"
                                      ? `◐ ${prog.siswaTernilai}/${prog.totalSiswa}`
                                      : "○ Belum"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* LANGKAH 2: ATUR BOBOT PENILAIAN (PROPORSIONAL BERIMBANG & KKTP)   */}
            {/* ================================================================= */}
            {activeStep === 2 && (
              <div className="card-retro p-5 sm:p-6 bg-white border border-slate-200 rounded-xl shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-slate-900">
                      Langkah 2: Pengaturan Bobot Penilaian &amp; KKTP
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Bobot menentukan rumus Nilai Akhir (NA) untuk{" "}
                      <strong>{activeMapelObj?.nama}</strong> — Kelas{" "}
                      <strong>{selectedKelas}</strong>.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isProportionalBobot && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        ✓ Proporsional Berimbang
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                      Total: {formatWeightPct(bobotTotal)}%
                    </span>
                  </div>
                </div>

                {/* 3 Kartu Komponen Bobot */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-1">
                    <span className="text-[11px] font-bold text-emerald-800 uppercase">
                      Formatif / Harian (PH1–PH6)
                    </span>
                    <div className="text-2xl font-black font-mono text-emerald-950">
                      {formatWeightPct(bobot.bobot_formatif)}%
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Rerata otomatis seluruh PH1–PH6 yang terisi nilai.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/40 space-y-1">
                    <span className="text-[11px] font-bold text-teal-800 uppercase">
                      Sumatif Tengah Semester (STS / PTS)
                    </span>
                    <div className="text-2xl font-black font-mono text-teal-950">
                      {formatWeightPct(bobot.bobot_sts)}%
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {Number(bobot.bobot_sts) === 0
                        ? "Nonaktif (0%) pada skema bobot ini."
                        : "Dihitung sesuai porsi persen terhadap NA."}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-1">
                    <span className="text-[11px] font-bold text-indigo-800 uppercase">
                      Sumatif Akhir Semester (SAS / PAS)
                    </span>
                    <div className="text-2xl font-black font-mono text-indigo-950">
                      {formatWeightPct(bobot.bobot_sas)}%
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {Number(bobot.bobot_sas) === 0
                        ? "Nonaktif (0%) pada skema bobot ini."
                        : "Dihitung sesuai porsi persen terhadap NA."}
                    </p>
                  </div>
                </div>

                {/* Tombol Aksi Bobot & KKTP */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-slate-900">
                      Ubah Skema Bobot atau Kriteria Ketuntasan (KKTP)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tersedia preset <strong>Proporsional Berimbang</strong> (33.33%/33.33%/33.34%
                      atau 50%/50% sesuai komponen aktif) serta sinkronisasi multi-kelas.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenKKTPModal}
                      className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Target className="w-4 h-4 text-amber-600" />
                      <span>KKTP &amp; TP (KKM {activeKkm})</span>
                    </button>
                    <button
                      type="button"
                      disabled={isEffectiveLocked && !isAdminViewer}
                      onClick={() => setIsBobotOpen(true)}
                      className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Sliders className="w-4 h-4" />
                      <span>
                        {isEffectiveLocked
                          ? isAdminViewer
                            ? "Lihat Bobot (Terkunci)"
                            : "Bobot Terkunci"
                          : "Atur Bobot Penilaian"}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleSetStep(1)}
                    className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Langkah 1: Pilih Kelas &amp; Mapel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetStep(3)}
                    className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <span>Lanjut ke Input Nilai (PH1–PH6)</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* LANGKAH 3: INPUT NILAI (PH1–PH6, PTS, PAS) + EXCEL CEPAT          */}
            {/* ================================================================= */}
            {activeStep === 3 && (
              <div className="space-y-4">
                {/* Info Ringkas Bobot & Katrol RDM (aksi Excel terpusat di menu Lainnya tabel) */}
                <div className="rounded-[var(--mcm-radius-md)] bg-[var(--mcm-cream)] border border-[var(--mcm-cream-border)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mcm-text-secondary)]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <FileSpreadsheet className="w-4 h-4 text-[var(--mcm-primary)] shrink-0" aria-hidden="true" />
                    <span>
                      Bobot:{" "}
                      <strong className="tabular-nums text-[var(--mcm-text)]">
                        F {formatWeightPct(bobot.bobot_formatif)}% &bull; STS{" "}
                        {formatWeightPct(bobot.bobot_sts)}% &bull; SAS{" "}
                        {formatWeightPct(bobot.bobot_sas)}%
                      </strong>{" "}
                      &bull; KKM/KKTP <strong className="tabular-nums text-[var(--mcm-text)]">{activeKkm}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={classStats.belowKkmKatrolCount > 0 ? "warning" : "success"}
                      icon={
                        classStats.belowKkmKatrolCount > 0 ? (
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )
                      }
                    >
                      {classStats.belowKkmKatrolCount > 0
                        ? `${classStats.belowKkmKatrolCount} siswa di bawah KKM ${activeKkm}`
                        : `Semua ≥ KKM ${activeKkm}`}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => setIsHistoryModalOpen(true)}
                      className="text-xs font-semibold text-[var(--mcm-primary)] hover:underline inline-flex items-center gap-1 py-1"
                    >
                      <History className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Riwayat Impor</span>
                    </button>
                  </div>
                </div>

                {/* Tabel Utama Penilaian PH1–PH6 */}
                <NilaiMapelTable
                  initialData={dataNilai}
                  onSave={handleSaveNilai}
                  onKirimNilai={handleKirimNilai}
                  onBatalKirim={handleBatalKirim}
                  onDirtyChange={setIsTableDirty}
                  isSaving={isSaving}
                  bobot={bobot}
                  readOnly={isEffectiveLocked}
                  madrasahId={madrasahId}
                  kodeMapel={selectedKodeMapel}
                  namaMapel={activeMapelObj?.nama || selectedKodeMapel}
                  kelas={selectedKelas}
                  tahun={tahun}
                  semester={semester}
                  statusKirim={statusKirim}
                  onOpenBobot={() => {
                    if (!isEffectiveLocked || isAdminViewer) setIsBobotOpen(true);
                  }}
                  onDownloadRdmKatrol={handleDownloadRdmKatrol}
                  onOpenImport={() => setIsImportModalOpen(true)}
                  onDownloadTemplate={() => handleDownloadTerintegrasi(true)}
                  onExportExcel={() => handleDownloadExcel(true)}
                  onOpenHistory={() => setIsHistoryModalOpen(true)}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => handleSetStep(2)}
                    className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Langkah 2: Atur Bobot</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetStep(4)}
                    className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <span>Lanjut ke Langkah 4: Tinjau Capaian Kompetensi</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* LANGKAH 4: TINJAU CAPAIAN KOMPETENSI OTOMATIS                     */}
            {/* ================================================================= */}
            {activeStep === 4 && (
              <div className="card-retro p-5 bg-white border border-slate-200 rounded-xl shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      <span>Langkah 4: Tinjau Capaian Kompetensi Otomatis</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Deskripsi rapor disusun otomatis dari capaian PH1–PH6, STS, &amp; SAS terhadap
                      KKM/KKTP <strong>{activeKkm}</strong>. Anda dapat menyunting manual tiap siswa
                      atau membuat ulang otomatis.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isEffectiveLocked || isSaving}
                      onClick={handleRegenerateAllCapaian}
                      className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Generate Ulang Semua Deskripsi</span>
                    </button>
                    <button
                      type="button"
                      disabled={isEffectiveLocked || isSaving || !isCapaianDirty}
                      onClick={handleSaveCapaianDraft}
                      className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSaving ? "Menyimpan..." : "Simpan Deskripsi"}</span>
                    </button>
                  </div>
                </div>

                {/* Ringkasan Statistik Deskripsi + Pencarian */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-full bg-white text-slate-700 border border-slate-200">
                      Total: {classStats.total} Siswa
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Otomatis: {classStats.capaianAuto}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                      Disunting Manual: {classStats.capaianManual}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-slate-200/70 text-slate-600">
                      Kosong: {Math.max(0, classStats.total - classStats.capaianFilled)}
                    </span>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={capaianSearchQuery}
                      onChange={(e) => setCapaianSearchQuery(e.target.value)}
                      placeholder="Cari nama siswa / NIS..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Daftar Pratinjau & Sunting Inline Deskripsi Siswa */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-50 text-slate-700 font-bold uppercase border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 text-center w-10">No</th>
                        <th className="py-2.5 px-3 w-48">Peserta Didik</th>
                        <th className="py-2.5 px-2 text-center w-20">NA / Pred</th>
                        <th className="py-2.5 px-2 text-center w-32">Sumber</th>
                        <th className="py-2.5 px-3">Narasi Capaian Kompetensi (Rapor)</th>
                        <th className="py-2.5 px-2 text-center w-24">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCapaianRows.map((row, idx) => {
                        const scored = hasStudentScore(row);
                        const hasText = Boolean(row.catatan_mapel?.trim());
                        const isManual = Boolean(row.is_manual_catatan && hasText);
                        return (
                          <tr key={row.nis} className="hover:bg-slate-50/70 align-top">
                            <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900">{row.nama_siswa}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                NIS: {row.nis}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono">
                              {scored ? (
                                <div className="inline-flex flex-col items-center">
                                  <span className="font-black text-slate-900 text-sm">
                                    {row.nilai_akhir ?? "-"}
                                  </span>
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    {row.predikat || "-"}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {!scored && !hasText ? (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                                  Belum Bernilai
                                </span>
                              ) : isManual ? (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                  Disunting Manual
                                </span>
                              ) : (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  Otomatis
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              <textarea
                                rows={2}
                                disabled={isEffectiveLocked}
                                value={row.catatan_mapel || ""}
                                onChange={(e) => handleCapaianTextChange(row.nis, e.target.value)}
                                placeholder={
                                  scored
                                    ? "Klik Generate Ulang untuk menyusun narasi otomatis..."
                                    : "Belum ada nilai siswa pada kelas ini."
                                }
                                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-500 resize-y"
                              />
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <button
                                type="button"
                                disabled={isEffectiveLocked || !scored}
                                onClick={() => handleRegenerateSingleCapaian(row.nis)}
                                title="Buat ulang narasi otomatis dari nilai siswa ini"
                                className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-[11px] font-semibold text-slate-700 hover:text-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Auto</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleSetStep(3)}
                    className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Langkah 3: Input Nilai</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetStep(5)}
                    className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <span>Lanjut ke Langkah 5: Finalisasi &amp; Kirim</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* LANGKAH 5: FINALISASI / KIRIM & CETAK RAPOR                       */}
            {/* ================================================================= */}
            {activeStep === 5 && (
              <div className="space-y-4">
                <div className="card-retro p-5 bg-white border border-slate-200 rounded-xl space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-slate-900">
                        Langkah 5: Finalisasi, Kirim Nilai &amp; Persiapan Cetak Rapor
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Periksa kelengkapan nilai dan deskripsi Capaian Kompetensi untuk{" "}
                        <strong>{activeMapelObj?.nama}</strong> — Kelas{" "}
                        <strong>{selectedKelas}</strong> sebelum dikirim ke Wali Kelas.
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      KKM / KKTP Aktif: {activeKkm}
                    </span>
                  </div>

                  {/* 5 Kartu Statistik Kesiapan Kelas */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                      <span className="text-[11px] font-medium text-slate-500 block">
                        Total Siswa
                      </span>
                      <span className="text-xl font-bold text-slate-900">{classStats.total}</span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                      <span className="text-[11px] font-medium text-emerald-800 block">
                        Nilai Terisi
                      </span>
                      <span className="text-xl font-bold text-emerald-950">
                        {classStats.graded} / {classStats.total}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
                      <span className="text-[11px] font-medium text-blue-800 block">
                        Deskripsi Terisi
                      </span>
                      <span className="text-xl font-bold text-blue-950">
                        {classStats.capaianFilled} / {classStats.total}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-center">
                      <span className="text-[11px] font-medium text-teal-800 block">
                        Rata-Rata Olahan
                      </span>
                      <span className="text-xl font-bold text-teal-950">
                        {classStats.avgOlahan || "-"}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-center">
                      <span className="text-[11px] font-medium text-purple-800 block">
                        Rata-Rata Murni
                      </span>
                      <span className="text-xl font-bold text-purple-950">
                        {classStats.avgMurni || "-"}
                      </span>
                    </div>
                  </div>

                  {/* Peringatan bila masih ada siswa belum terisi */}
                  {classStats.graded < classStats.total && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        Masih ada{" "}
                        <strong>{classStats.total - classStats.graded} siswa</strong> yang belum
                        memiliki nilai di kelas {selectedKelas}. Anda tetap dapat mengirim nilai
                        atau kembali ke Langkah 3 untuk melengkapinya terlebih dahulu.
                      </span>
                    </div>
                  )}

                  {/* Pengaturan Kunci Upload & Pengiriman ke Wali Kelas */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    {/* Kunci Upload Template */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Lock className="w-4 h-4 text-slate-700" />
                          <h4 className="text-xs font-semibold text-slate-900">
                            Kunci Upload Template
                          </h4>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            isUploadLockedState
                              ? "bg-amber-100 text-amber-800 border border-amber-200"
                              : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          }`}
                        >
                          {isUploadLockedState ? "Terkunci" : "Terbuka"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        Amankan data setelah pengisian selesai agar tidak tertimpa oleh unggahan
                        Excel yang tidak disengaja.
                      </p>
                      <button
                        type="button"
                        onClick={handleToggleUploadLock}
                        className={`w-full py-2 px-3 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
                          isUploadLockedState
                            ? "bg-amber-100 text-amber-900 hover:bg-amber-200 border border-amber-300"
                            : "bg-slate-200 text-slate-800 hover:bg-slate-300 border border-slate-300"
                        }`}
                      >
                        {isUploadLockedState ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Buka Kunci Upload Template</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Kunci Upload Template Sekarang</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Pengiriman Nilai ke Wali Kelas */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Send className="w-4 h-4 text-emerald-700" />
                          <h4 className="text-xs font-semibold text-slate-900">
                            Pengesahan &amp; Kirim ke Wali Kelas
                          </h4>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            statusKirim.is_sent
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {statusKirim.is_sent ? "Terkirim" : "Draf"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        {statusKirim.is_sent
                          ? `Nilai & Capaian Kompetensi telah disahkan ke Wali Kelas pada ${statusKirim.tanggal_kirim || "hari ini"}.`
                          : "Kirim nilai akhir & deskripsi ini ke Wali Kelas agar langsung masuk ke Leger dan Rapor Cetak."}
                      </p>
                      {statusKirim.is_sent ? (
                        <button
                          type="button"
                          onClick={handleBatalKirim}
                          className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 flex items-center justify-center gap-1.5"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Batalkan Kirim (Buka Kunci Edit)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={classStats.total === 0 || classStats.graded === 0 || isEffectiveLocked}
                          onClick={() => handleKirimNilai()}
                          className="w-full btn-primary py-2 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                          title={
                            classStats.graded === 0
                              ? "Isi minimal 1 nilai siswa terlebih dahulu sebelum mengirim ke Wali Kelas"
                              : isEffectiveLocked
                                ? "Pengiriman terkunci"
                                : "Kirim nilai ke Wali Kelas"
                          }
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Kirim Nilai ke Wali Kelas Sekarang</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Tautan Cepat Cetak Rapor (Khusus Wali Kelas) / Info Cetak */}
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Printer className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-xs font-bold text-emerald-950 uppercase">
                          Integrasi Otomatis ke Leger &amp; Cetak Rapor KMA 1503/2025
                        </h4>
                        <p className="text-[11px] text-emerald-900 mt-0.5">
                          {onSwitchToWali
                            ? "Sebagai Wali Kelas, Anda dapat langsung berpindah ke Ruang Wali Kelas untuk mengecek Leger dan mencetak buku rapor."
                            : "Setelah status berubah menjadi TERKIRIM, seluruh nilai (LM, STS, SAS, Murni, NA, Predikat) dan narasi Capaian Kompetensi langsung tersedia di Ruang Wali Kelas."}
                        </p>
                      </div>
                    </div>
                    {onSwitchToWali && (
                      <button
                        type="button"
                        onClick={onSwitchToWali}
                        className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5 shrink-0"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Ke Ruang Wali &amp; Cetak Rapor &rarr;</span>
                      </button>
                    )}
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleSetStep(4)}
                      className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Langkah 4: Tinjau Capaian Kompetensi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetStep(1)}
                      className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 text-emerald-800 border-emerald-200 hover:bg-emerald-50"
                    >
                      <ClipboardList className="w-4 h-4" />
                      <span>Pilih Kelas / Mapel Berikutnya</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 2: NILAI EKSTRAKURIKULER ================= */}
        {tipePenilaian === "ekskul" && (
          <div className="space-y-4">
            <div className="card-retro p-4 sm:p-5 bg-white border border-slate-200 rounded-xl space-y-4 shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-slate-800 uppercase block mb-1">
                    1. Rombel (Kelas):
                  </label>
                  <select
                    value={selectedKelas}
                    onChange={(e) => setSelectedKelas(e.target.value)}
                    className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none"
                  >
                    {sortedKelas.map((k) => (
                      <option key={k} value={k}>
                        Kelas {k}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-800 uppercase block mb-1">
                    2. Jenis Ekstrakurikuler:
                  </label>
                  <select
                    value={selectedNamaEkskul}
                    onChange={(e) => setSelectedNamaEkskul(e.target.value)}
                    className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none"
                  >
                    {ekskulList.map((eks) => (
                      <option key={eks} value={eks}>
                        {eks}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <NilaiEkskulTable
              initialData={dataNilaiEkskul}
              onSave={handleSaveNilaiEkskul}
              isSaving={isSaving}
              kelas={selectedKelas}
              namaEkskul={selectedNamaEkskul}
            />
          </div>
        )}

        {/* MODAL PENGATURAN PROFIL & UBAH PASSWORD GURU (jangan render untuk Super Admin virtual) */}
        {!onOpenProfile && !currentUser.is_super_admin && (
          <ProfilGuruModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
            madrasahId={madrasahId}
            currentUser={currentUser}
            onUserUpdated={(u) => {
              if (onUserUpdated) onUserUpdated(u);
            }}
          />
        )}

        {/* MODAL WELCOME SCREEN & PANDUAN */}
        {!onOpenWelcome && (
          <WelcomeGuruModal
            isOpen={isWelcomeOpen}
            onClose={() => setIsWelcomeOpen(false)}
            currentUser={currentUser}
            config={config}
            onOpenProfile={() => (onOpenProfile ? onOpenProfile() : setIsProfileModalOpen(true))}
          />
        )}

        {/* MODAL IMPOR NILAI INKREMENTAL (selalu baca snapshot segar dari storage agar auto-save tidak tertimpa) */}
        <ImportNilaiModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSave={handleSaveImportedNilai}
          existingData={
            isImportModalOpen && selectedKelas && selectedKodeMapel
              ? getNilaiByKelasMapel(madrasahId, tahun, semester, selectedKelas, selectedKodeMapel)
              : dataNilai
          }
          madrasahId={madrasahId}
          kodeMapel={selectedKodeMapel}
          namaMapel={activeMapelObj?.nama || selectedKodeMapel}
          kelas={selectedKelas}
          tahun={tahun}
          semester={semester}
          bobot={bobot}
          isLocked={isEffectiveLocked}
          onOpenHistory={() => setIsHistoryModalOpen(true)}
        />

        {/* MODAL RIWAYAT IMPOR & UNDO */}
        <RiwayatImporModal
          isOpen={isHistoryModalOpen}
          onClose={() => setIsHistoryModalOpen(false)}
          onRestore={handleRestoreNilai}
          madrasahId={madrasahId}
          kodeMapel={selectedKodeMapel}
          namaMapel={activeMapelObj?.nama || selectedKodeMapel}
          kelas={selectedKelas}
          tahun={tahun}
          semester={semester}
          isLocked={isEffectiveLocked}
        />

        {/* MODAL KELOLA KRITERIA KKTP & TUJUAN PEMBELAJARAN */}
        {isKKTPModalOpen && kktpConfig && (
          <KelolaKKTPModal
            isOpen={isKKTPModalOpen}
            onClose={() => setIsKKTPModalOpen(false)}
            config={kktpConfig}
            onSave={handleSaveKKTP}
            onResetDefault={handleResetDefaultKKTP}
            madrasahId={madrasahId}
            namaMapel={activeMapelObj?.nama || selectedKodeMapel}
            kelas={selectedKelas}
            tahun={tahun}
            semester={semester}
            readOnly={isEffectiveLocked}
          />
        )}

        {/* MODAL KELOLA BOBOT PENILAIAN */}
        <KelolaBobotModal
          isOpen={isBobotOpen}
          onClose={() => setIsBobotOpen(false)}
          bobot={bobot}
          onSave={handleSaveBobotModal}
          madrasahId={madrasahId}
          kodeMapel={selectedKodeMapel}
          namaMapel={activeMapelObj?.nama || selectedKodeMapel}
          currentKelas={selectedKelas}
          allKelas={assignedKelasForSelectedMapel}
          tahun={tahun}
          semester={semester}
          readOnly={isEffectiveLocked}
        />

        {/* MODAL KONFIGURASI TUGAS MENGAJAR (MULTI-SELECT KELAS & MAPEL) */}
        <SessionLockModal
          isOpen={isSessionModalOpen}
          onClose={() => {
            setIsSessionModalOpen(false);
            markConfigModalSkipped();
          }}
          currentUser={currentUser}
          allKelas={sortedKelas}
          allMapel={mapelList}
          currentKelas={selectedKelas}
          currentKodeMapel={selectedKodeMapel}
          initialAssignments={myAssignments}
          onSaveAssignments={handleSaveAssignments}
          canDismiss={true}
        />

        {/* DIALOG KONFIRMASI STANDAR */}
        <ConfirmDialog
          open={Boolean(confirmDialog)}
          title={confirmDialog?.title ?? ""}
          description={confirmDialog?.description ?? ""}
          confirmLabel={confirmDialog?.confirmLabel ?? "Ya, Lanjutkan"}
          tone={confirmDialog?.tone ?? "warning"}
          onConfirm={() => confirmDialog?.onConfirm()}
          onCancel={() => setConfirmDialog(null)}
        />
      </div>

      {/* MOBILE BOTTOM NAVIGATION (< md) */}
      <nav
        aria-label="Navigasi Cepat Guru"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--mcm-surface)]/95 backdrop-blur-sm border-t border-[var(--mcm-border)] shadow-[var(--mcm-shadow-md)]"
      >
        <div className="grid grid-cols-4 h-14 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => {
              setTipePenilaian("mapel");
              handleSetStep(3);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold transition-colors ${
              tipePenilaian === "mapel" && activeStep === 3
                ? "text-[var(--mcm-primary)]"
                : "text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)]"
            }`}
          >
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
            <span>Nilai</span>
          </button>

          <button
            type="button"
            disabled={isEffectiveLocked}
            onClick={() => setIsImportModalOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] disabled:opacity-40 transition-colors"
          >
            <Upload className="w-5 h-5" aria-hidden="true" />
            <span>Impor</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isEffectiveLocked || isAdminViewer) {
                setIsBobotOpen(true);
              } else {
                setTipePenilaian("mapel");
                handleSetStep(2);
              }
            }}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold transition-colors ${
              isBobotOpen || activeStep === 2
                ? "text-[var(--mcm-primary)]"
                : "text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)]"
            }`}
          >
            <Sliders className="w-5 h-5" aria-hidden="true" />
            <span>Bobot</span>
          </button>

          <button
            type="button"
            onClick={() => (onOpenWelcome ? onOpenWelcome() : setIsWelcomeOpen(true))}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] transition-colors"
          >
            <HelpCircle className="w-5 h-5" aria-hidden="true" />
            <span>Bantuan</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
