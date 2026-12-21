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
  getEkskulList,
  isUserAppointedPembina,
  getRdmIdMapByMadrasah,
  saveRdmIdsToServer,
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
  downloadRdmInjectedIntoOfficialTemplate,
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
  MessageCircleQuestion,
  X,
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
  Toast,
} from "@/components/ui";
import {
  PAGE_HELP_FAQS,
  type GuruFaqCategory,
} from "@/components/ui/PageHelpButton";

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

  // Mode Penilaian: Mapel (Intrakurikuler), Ekskul (Ekstrakurikuler), atau FAQ Bantuan Guru
  const [tipePenilaian, setTipePenilaian] = useState<"mapel" | "ekskul" | "faq">("mapel");

  // Progres pengisian nilai real-time dari NilaiMapelTable (selalu sinkron saat mengetik)
  const [liveClassProgress, setLiveClassProgress] = useState<{
    filled: number;
    total: number;
  } | null>(null);

  // Filter status di Langkah 4 (Capaian Kompetensi)
  const [capaianFilter, setCapaianFilter] = useState<"all" | "auto" | "manual" | "empty">("all");

  // State halaman FAQ Guru di Sidebar
  const [faqSearch, setFaqSearch] = useState("");
  const [faqCategory, setFaqCategory] = useState<"Semua" | GuruFaqCategory>("Semua");
  const [expandedFaqIds, setExpandedFaqIds] = useState<Record<number, boolean>>({ 0: true, 1: true });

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

  const isAdminViewer = isAdminUser(currentUser);

  // Daftar ekskul yang boleh diisi: hanya ekskul yang ditunjuk Admin MTs/MA kepada guru pembina ini (atau semua bagi Admin)
  const ekskulList = useMemo(() => {
    const masterList = getEkskulList(madrasahId);
    const source =
      masterList.length > 0
        ? masterList
        : (madrasahId === "mts" ? SEED_EKSKUL_MTS : SEED_EKSKUL_MA);

    if (isAdminViewer) {
      return allEkskul.length > 0 ? allEkskul : source.map((e) => e.nama_ekskul);
    }

    return source
      .filter((e) => isUserAppointedPembina(currentUser, e.pembina))
      .map((e) => e.nama_ekskul);
  }, [allEkskul, madrasahId, isAdminViewer, currentUser]);

  const canManageEkskul = isAdminViewer || ekskulList.length > 0;

  // Counter pembaruan penugasan mengajar guru (Admin plotting atau self-config guru)
  const [assignmentsVersion, setAssignmentsVersion] = useState(0);
  const [waliHintDismissed, setWaliHintDismissed] = useState(false);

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
  const tableFlushRef = useRef<(() => Promise<boolean>) | null>(null);

  const handleRegisterTableFlush = useCallback((fn: (() => Promise<boolean>) | null) => {
    tableFlushRef.current = fn;
  }, []);

  const runIfCleanOrConfirm = useCallback(
    (action: () => void) => {
      if (!isTableDirty && !isCapaianDirty) {
        action();
        return;
      }
      if (isTableDirty && tableFlushRef.current) {
        // Flush draf lokal + sinkronkan perubahan ke server saat guru berpindah langkah/halaman
        void tableFlushRef.current().finally(() => {
          setIsTableDirty(false);
          action();
        });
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
  const [notificationState, setNotificationState] = useState<{
    id: number;
    type: "success" | "error";
    title?: string;
    message: string;
  } | null>(null);

  const setNotification = useCallback(
    (
      next:
        | {
            type: "success" | "error";
            title?: string;
            message: string;
          }
        | null
    ) => {
      if (!next) {
        setNotificationState(null);
        return;
      }
      setNotificationState({
        id: Date.now() + Math.floor(Math.random() * 1000),
        type: next.type,
        title: next.title,
        message: next.message,
      });
    },
    []
  );

  // Auto-dismiss notifikasi floating (6.5 detik sukses, 10 detik galat agar sempat dibaca)
  useEffect(() => {
    if (!notificationState) return;
    const ms = notificationState.type === "error" ? 10000 : 6500;
    const timer = window.setTimeout(() => {
      setNotificationState((prev) => (prev && prev.id === notificationState.id ? null : prev));
    }, ms);
    return () => window.clearTimeout(timer);
  }, [notificationState]);

  // Reset progres live saat berganti kelas / mapel / periode
  useEffect(() => {
    setLiveClassProgress(null);
  }, [madrasahId, tahun, semester, selectedKelas, selectedKodeMapel]);

  const handleLiveProgressChange = useCallback((filled: number, total: number) => {
    setLiveClassProgress((prev) => {
      if (prev && prev.filled === filled && prev.total === total) return prev;
      return { filled, total };
    });
  }, []);

  const handleTableSyncFeedback = useCallback(
    (status: "success" | "error", title: string, message: string) => {
      setNotification({ type: status, title, message });
    },
    [setNotification]
  );

  // Dropdown Menu Impor & Ekspor Excel
  const [isExcelDropdownOpen, setIsExcelDropdownOpen] = useState(false);
  const excelDropdownRef = useRef<HTMLDivElement>(null);

  // Modal Impor Inkremental & Riwayat Undo
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [rdmOfficialModalFormat, setRdmOfficialModalFormat] = useState<
    "sumatif" | "sas" | "rekap_lm" | "pas" | "pts" | "harian" | null
  >(null);
  const [rdmMissingCount, setRdmMissingCount] = useState(0);
  const [isInjectingRdm, setIsInjectingRdm] = useState(false);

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
          window.scrollTo({ top: 0, behavior: "smooth" });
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
    const savedThreshold = cfg.nilai_tuntas_minimal ?? activeKkm;
    setNotification({
      type: "success",
      message: `KKTP Guru (≥ ${savedThreshold}) & Tujuan Pembelajaran disimpan. Status Tuntas/Remedial di Tabel Nilai & Leger diperbarui tanpa mengubah nilai murni siswa atau KKM Standar (${activeKkm}).`,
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
      setNotification({
        type: "success",
        message: `${multiRes.message} Nilai Akhir (NA) dihitung ulang otomatis tanpa menghapus nilai PH, STS, atau SAS yang sudah Anda isi.`,
      });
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
        message: `Bobot penilaian kelas ${selectedKelas} berhasil diperbarui (Formatif ${formatWeightPct(normalizedBobot.bobot_formatif)}%, STS ${formatWeightPct(normalizedBobot.bobot_sts)}%, SAS ${formatWeightPct(normalizedBobot.bobot_sas)}%). Nilai Akhir (NA) diperbarui otomatis tanpa menghapus nilai PH, STS, atau SAS yang sudah Anda isi.`,
      });
    }
  };

  // Simpan Nilai Mapel (mendukung mode silent untuk auto-save, dirty-row diff, & status sync jujur)
  const handleSaveNilai = useCallback(
    (items: NilaiMapelItem[], options?: { silent?: boolean }) => {
      if (!selectedKelas || !selectedKodeMapel) return false as const;

      if (isEffectiveLocked) {
        setNotification({
          type: "error",
          message: "Gagal menyimpan: Nilai kelas ini sedang terkunci/terkirim ke Wali Kelas.",
        });
        return false as const;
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
          setIsCapaianDirty(false);
          if (res.syncPromise) {
            void res.syncPromise.then((syncRes) => {
              if (syncRes.ok) {
                setIsTableDirty(false);
                setNotification({
                  type: "success",
                  title: "Nilai Tersimpan di Server",
                  message:
                    res.changedCount && res.changedCount > 0
                      ? `${res.changedCount} perubahan nilai siswa berhasil tersinkron ke server.`
                      : "Semua nilai sudah tersinkron dengan server.",
                });
              } else {
                setNotification({
                  type: "error",
                  title: "Sinkronisasi ke Server Tertunda",
                  message: `Gagal menghubungi server (${syncRes.message || "gangguan jaringan/kuota"}). Nilai tetap aman di draf lokal perangkat ini — gunakan tombol Kirim Ulang atau Ekspor Excel Cadangan.`,
                });
              }
            });
          } else {
            setIsTableDirty(false);
            setNotification({
              type: "success",
              title: "Nilai Tersimpan",
              message: res.message,
            });
          }
        }
        return res;
      } else {
        setNotification({
          type: "error",
          title: "Gagal Menyimpan Nilai",
          message: res.message,
        });
        return false as const;
      }
    },
    [selectedKelas, selectedKodeMapel, isEffectiveLocked, madrasahId, tahun, semester, bobot, setNotification]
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
      setActiveStep(5);

      const targetMapelName = activeMapelObj.nama;
      const targetKelasName = selectedKelas;
      const pendingPromises = [saveRes.syncPromise, res.syncPromise].filter(
        (p): p is NonNullable<typeof p> => Boolean(p)
      );

      if (pendingPromises.length > 0) {
        void Promise.all(pendingPromises).then((results) => {
          const failed = results.find((r) => !r.ok);
          if (failed) {
            setNotification({
              type: "error",
              title: "Pengiriman Nilai ke Server Gagal / Tertunda",
              message: `Nilai ${targetMapelName} (Kelas ${targetKelasName}) tersimpan di perangkat ini, namun sinkronisasi ke server gagal (${failed.message || "gangguan jaringan/kuota"}). Silakan ekspor Excel cadangan atau kirim ulang saat koneksi pulih.`,
            });
          } else {
            setNotification({
              type: "success",
              title: "Nilai Berhasil Dikirim ke Wali Kelas",
              message: `Nilai ${targetMapelName} (Kelas ${targetKelasName}) telah terkunci dan tersinkron ke server untuk Wali Kelas.`,
            });
          }
        });
      } else {
        setNotification({
          type: "success",
          title: "Nilai Berhasil Dikirim ke Wali Kelas",
          message: `Nilai ${targetMapelName} (Kelas ${targetKelasName}) telah terkunci untuk Wali Kelas.`,
        });
      }
    } else {
      setNotification({
        type: "error",
        title: "Gagal Mengirim Nilai",
        message: res.message || "Terjadi kendala saat mengirim nilai ke Wali Kelas.",
      });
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
          const targetKelasName = selectedKelas;
          if (res.syncPromise) {
            void res.syncPromise.then((syncRes) => {
              if (syncRes.ok) {
                setNotification({
                  type: "success",
                  title: "Kunci Nilai Dibuka",
                  message: `Pengeditan nilai kelas ${targetKelasName} kembali dibuka dan tersinkron ke server.`,
                });
              } else {
                setNotification({
                  type: "error",
                  title: "Buka Kunci Belum Tersinkron",
                  message: `Kunci dibuka secara lokal, tetapi gagal menyinkronkan ke server (${syncRes.message || "gangguan jaringan"}).`,
                });
              }
            });
          } else {
            setNotification({
              type: "success",
              title: "Kunci Nilai Dibuka",
              message: `Kunci nilai dibuka. Anda bebas mengedit kembali nilai siswa kelas ${targetKelasName}.`,
            });
          }
        }
      },
    });
  };

  // Unduh Excel Format Standar
  const handleDownloadExcel = (includeScores: boolean = false, overrideData?: NilaiMapelItem[]) => {
    if (!activeMapelObj || !selectedKelas) return;
    const sourceData =
      overrideData && overrideData.length > 0
        ? overrideData
        : (() => {
            const freshData = getNilaiByKelasMapel(
              madrasahId,
              tahun,
              semester,
              selectedKelas,
              selectedKodeMapel
            );
            return freshData.length > 0 ? freshData : dataNilai;
          })();
    downloadExcelMapel(
      selectedKelas,
      selectedKodeMapel,
      activeMapelObj.nama,
      sourceData,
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

    const rdmIdMap = getRdmIdMapByMadrasah(madrasahId);
    const opts = {
      madrasahId,
      kelas: selectedKelas,
      kodeMapel: selectedKodeMapel,
      namaMapel: nm,
      semester,
      tahun,
      kkm: km,
      dataNilai: freshData.length > 0 ? freshData : dataNilai,
      allSiswaMap,
      rdmIdMap,
    };

    if (type === "ph") downloadTemplateRdmHarian(opts);
    else if (type === "sum") downloadTemplateRdmSumatif(opts);
    else if (type === "pas") downloadTemplateRdmPAS(opts);
    else if (type === "pts") downloadTemplateRdmPTS(opts);
    setIsExcelDropdownOpen(false);
  };

  const executeDirectRdmKatrolDownload = async (
    format: "sumatif" | "sas" | "rekap_lm" | "pas" | "pts" | "harian"
  ) => {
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
      const rdmIdMap = getRdmIdMapByMadrasah(madrasahId);
      await downloadTemplateRdmSiapUnggah({
        madrasahId,
        kelas: selectedKelas,
        kodeMapel: selectedKodeMapel,
        namaMapel: nm,
        semester,
        tahun,
        kkm: stdKkm,
        dataNilai: freshData.length > 0 ? freshData : dataNilai,
        allSiswaMap,
        rdmIdMap,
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
        title: "Template RDM Berhasil Diunduh",
        message: `${labelMap[format] || format.toUpperCase()} • Katrol KKM Standar ${stdKkm} (maks. 98) untuk ${nm} Kelas ${selectedKelas} berhasil diunduh.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        title: "Gagal Mengunduh Template RDM",
        message: "Gagal mengunduh Template RDM Katrol: " + (err?.message || String(err)),
      });
    }
  };

  // Unduh Template Resmi RDM MTs/MA (Sumatif SUM 1–15 / SAS 1) dengan Katrol Otomatis KKM Standar
  const handleDownloadRdmKatrol = async (format: "sumatif" | "sas" | "rekap_lm" | "pas" | "pts" | "harian" = "sumatif") => {
    if (!activeMapelObj || !selectedKelas) return;
    if (format === "rekap_lm") {
      await executeDirectRdmKatrolDownload(format);
      return;
    }

    const freshData = getNilaiByKelasMapel(
      madrasahId,
      tahun,
      semester,
      selectedKelas,
      selectedKodeMapel
    );
    const targetRows = freshData.length > 0 ? freshData : dataNilai;
    const d1RdmMap = getRdmIdMapByMadrasah(madrasahId);

    // Cek juga cache localStorage scoped v2 / legacy v1
    let localMap: Record<string, string> = {};
    if (typeof window !== "undefined") {
      try {
        const legacy = JSON.parse(window.localStorage.getItem("rapor_nusa_rdm_id_siswa_map_v1") || "{}");
        const scoped = JSON.parse(
          window.localStorage.getItem(`rapor_nusa_rdm_id_siswa_map_v2_${madrasahId}`) || "{}"
        );
        localMap = { ...(legacy || {}), ...(scoped || {}) };
      } catch {
        localMap = {};
      }
    }

    const missing = targetRows.filter((s) => {
      const nis = String(s.nis ?? "").trim();
      const nisn = String(allSiswaMap[nis] || s.nisn || "").trim();
      return !(d1RdmMap[nis] || d1RdmMap[nisn] || localMap[nis] || localMap[nisn]);
    }).length;

    if (targetRows.length > 0 && missing > 0) {
      setRdmMissingCount(missing);
      setRdmOfficialModalFormat(format);
      return;
    }

    await executeDirectRdmKatrolDownload(format);
  };

  const handleInjectOfficialRdmFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !rdmOfficialModalFormat || !activeMapelObj || !selectedKelas) return;

    setIsInjectingRdm(true);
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
      const res = await downloadRdmInjectedIntoOfficialTemplate(file, {
        madrasahId,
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
        format: rdmOfficialModalFormat,
        useStandardKkm: true,
      });

      if (Object.keys(res.discoveredRdmIds).length > 0) {
        void saveRdmIdsToServer(madrasahId, res.discoveredRdmIds);
      }

      setRdmOfficialModalFormat(null);
      setNotification({
        type: "success",
        title: "Template Asli RDM Siap Diunggah!",
        message: `${res.fileName} berhasil diisi nilai katrol (${res.matchedStudents}/${res.totalTemplateStudents} siswa cocok, ${res.filledSheets} sheet terisi) dengan ID Siswa & kunci proteksi asli tetap utuh.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        title: "Gagal Mengisi Template Asli RDM",
        message:
          "Pastikan file yang dipilih adalah template resmi .xlsx dari RDM (" +
          (err?.message || String(err)) +
          ").",
      });
    } finally {
      setIsInjectingRdm(false);
    }
  };

  // =====================================================================
  // LANGKAH 4: HANDLER TINJAU & GENERATE ULANG CAPAIAN KOMPETENSI OTOMATIS
  // =====================================================================
  // KKM Standar Madrasah (75 untuk MTK/IPA/B.Ind/B.Ing, 80 untuk mapel lain) — tidak tertimpa ambang KKTP internal 70
  const activeKkm = useMemo(() => {
    return getStandardKKM(selectedKodeMapel, activeMapelObj?.nama);
  }, [activeMapelObj?.nama, selectedKodeMapel]);

  // Ambang ketuntasan internal kelas (display-only; fallback ke KKM Standar)
  const kktpThreshold = kktpConfig?.nilai_tuntas_minimal ?? activeKkm;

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
    return capaianDraft.filter((r) => {
      const hasText = Boolean(r.catatan_mapel?.trim());
      const isManual = Boolean(r.is_manual_catatan && hasText);
      if (capaianFilter === "auto" && (!hasText || isManual)) return false;
      if (capaianFilter === "manual" && !isManual) return false;
      if (capaianFilter === "empty" && hasText) return false;
      if (!q) return true;
      return (
        r.nama_siswa.toLowerCase().includes(q) ||
        r.nis.toLowerCase().includes(q) ||
        (r.catatan_mapel || "").toLowerCase().includes(q)
      );
    });
  }, [capaianDraft, capaianSearchQuery, capaianFilter]);

  const guruFaqCategories: Array<"Semua" | GuruFaqCategory> = [
    "Semua",
    "Input Nilai & Materi",
    "KKM, KKTP & Bobot",
    "Simpan & Server",
    "Excel & RDM",
    "Finalisasi & Ekskul",
  ];

  const filteredGuruFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    return PAGE_HELP_FAQS.guru
      .map((item, idx) => ({ ...item, idx }))
      .filter((item) => {
        if (faqCategory !== "Semua" && item.category !== faqCategory) return false;
        if (!q) return true;
        return (
          item.question.toLowerCase().includes(q) ||
          item.answer.toLowerCase().includes(q) ||
          (item.category || "").toLowerCase().includes(q)
        );
      });
  }, [faqSearch, faqCategory]);

  // Progres pengisian nilai kelas aktif untuk indikator terkunci di Top Bar
  const activeClassProgress = useMemo(() => {
    const filled = liveClassProgress ? liveClassProgress.filled : classStats.graded;
    const total = liveClassProgress ? liveClassProgress.total : classStats.total;
    const percent = total > 0 ? Math.min(100, Math.round((filled / total) * 100)) : 0;
    return { filled, total, percent };
  }, [liveClassProgress, classStats.graded, classStats.total]);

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
            isActive:
              !isSessionModalOpen &&
              !isKKTPModalOpen &&
              !isImportModalOpen &&
              !isHistoryModalOpen &&
              tipePenilaian === "mapel" &&
              activeStep === 1,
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
            isActive:
              !isSessionModalOpen &&
              !isKKTPModalOpen &&
              !isImportModalOpen &&
              !isHistoryModalOpen &&
              tipePenilaian === "mapel" &&
              activeStep === 2,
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
            isActive:
              !isSessionModalOpen &&
              !isKKTPModalOpen &&
              !isImportModalOpen &&
              !isHistoryModalOpen &&
              tipePenilaian === "mapel" &&
              activeStep === 3,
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
            isActive:
              !isSessionModalOpen &&
              !isKKTPModalOpen &&
              !isImportModalOpen &&
              !isHistoryModalOpen &&
              tipePenilaian === "mapel" &&
              activeStep === 4,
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
            isActive:
              !isSessionModalOpen &&
              !isKKTPModalOpen &&
              !isImportModalOpen &&
              !isHistoryModalOpen &&
              tipePenilaian === "mapel" &&
              activeStep === 5,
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
                  isActive: isSessionModalOpen,
                  onClick: () => setIsSessionModalOpen(true),
                },
              ]
            : []),
          ...(canManageEkskul
            ? [
                {
                  id: "ekskul",
                  label: "Nilai Ekstrakurikuler",
                  icon: Trophy,
                  isActive:
                    !isSessionModalOpen &&
                    !isKKTPModalOpen &&
                    !isImportModalOpen &&
                    !isHistoryModalOpen &&
                    tipePenilaian === "ekskul",
                  onClick: () => {
                    if (tipePenilaian !== "ekskul") {
                      runIfCleanOrConfirm(() => {
                        setTipePenilaian("ekskul");
                        if (typeof window !== "undefined") {
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }
                      });
                    }
                  },
                },
              ]
            : []),
        ],
      },
      {
        title: "Data & Impor",
        items: [
          {
            id: "kktp",
            label: isEffectiveLocked ? "KKTP & TP (Terkunci)" : "KKTP & Tujuan Pembelajaran",
            icon: Target,
            isActive: isKKTPModalOpen,
            onClick: handleOpenKKTPModal,
          },
          {
            id: "import_excel",
            label: isEffectiveLocked ? "Impor Nilai (Terkunci)" : "Impor Nilai Excel",
            icon: Upload,
            badge: isEffectiveLocked ? "Kunci" : undefined,
            badgeColor: isEffectiveLocked ? "bg-amber-50 text-amber-700" : undefined,
            isActive: isImportModalOpen,
            onClick: () => {
              if (isEffectiveLocked) {
                setNotification({
                  type: "error",
                  message: "Impor dinonaktifkan saat nilai dalam status terkunci/terkirim.",
                });
                return;
              }
              if (tipePenilaian !== "mapel") {
                setTipePenilaian("mapel");
              }
              if (activeStep !== 3) {
                handleSetStep(3);
              }
              setIsImportModalOpen(true);
            },
          },
          {
            id: "history_import",
            label: "Riwayat Impor",
            icon: History,
            isActive: isHistoryModalOpen,
            onClick: () => setIsHistoryModalOpen(true),
          },
        ],
      },
      {
        title: "Bantuan & FAQ",
        items: [
          {
            id: "guru_faq",
            label: "Tanya Jawab (FAQ)",
            icon: MessageCircleQuestion,
            badge: `${PAGE_HELP_FAQS.guru.length}`,
            badgeColor: "bg-sky-100 text-sky-800",
            isActive:
              !isSessionModalOpen &&
              !isKKTPModalOpen &&
              !isImportModalOpen &&
              !isHistoryModalOpen &&
              tipePenilaian === "faq",
            onClick: () => {
              if (tipePenilaian !== "faq") {
                runIfCleanOrConfirm(() => {
                  setTipePenilaian("faq");
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                });
              }
            },
          },
          {
            id: "guru_tour",
            label: "Tur Panduan Interaktif",
            icon: HelpCircle,
            isActive: effectiveWelcomeOpen,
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
      canManageEkskul,
      isEffectiveLocked,
      hasOfficialAssignments,
      exactAssignedPairs.length,
      currentUser.role,
      currentUser.is_super_admin,
      runIfCleanOrConfirm,
      handleSetStep,
      handleOpenKKTPModal,
      isSessionModalOpen,
      isKKTPModalOpen,
      isImportModalOpen,
      isHistoryModalOpen,
      effectiveWelcomeOpen,
      onOpenWelcome,
      setNotification,
    ]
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
      {/* SIDEBAR RUANG GURU MAPEL */}
      <DashboardSidebar
        roleTitle="Ruang Guru Mapel"
        roleSubtitle={selectedKelas ? `Kelas ${selectedKelas}` : undefined}
        workspaceTone="guru"
        tourId="guru-sidebar"
        config={config}
        currentUser={currentUser}
        groups={guruSidebarGroups}
        isMobileOpen={Boolean(isMobileSidebarOpen)}
        onCloseMobile={onCloseMobileSidebar || (() => {})}
        activePeriodLabel={activePeriodLabel}
      />

      {/* WORKSPACE AREA GURU (overflow-x-clip agar sticky top bar bekerja sempurna) */}
      <div className="flex-1 min-w-0 max-w-[1440px] mx-auto px-3 sm:px-6 pb-24 md:pb-6 space-y-4 overflow-x-clip">
        {/* 1. TOP BAR KONTEKS GURU TERKUNCI (Sticky tepat di bawah Navbar — anti salah kelas, KKTP, & bobot) */}
        <header
          data-tour="guru-locked-topbar"
          aria-label="Indikator Kelas, Mapel, KKTP, Bobot & Progres Aktif"
          className="sticky top-16 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2.5 bg-[var(--mcm-surface)]/95 backdrop-blur-md border-b border-[var(--mcm-border)] shadow-sm transition-colors"
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <Breadcrumb
                  items={[
                    {
                      label: "Ruang Guru",
                      onClick: () => {
                        runIfCleanOrConfirm(() => {
                          setTipePenilaian("mapel");
                          handleSetStep(1);
                        });
                      },
                    },
                    {
                      label:
                        tipePenilaian === "mapel"
                          ? activeMapelObj?.nama || selectedKodeMapel || "Mata Pelajaran"
                          : tipePenilaian === "ekskul"
                            ? selectedNamaEkskul || "Ekstrakurikuler"
                            : "Tanya Jawab (FAQ)",
                      onClick:
                        tipePenilaian === "mapel" && activeStep !== 1
                          ? () => handleSetStep(1)
                          : tipePenilaian !== "mapel"
                            ? () => runIfCleanOrConfirm(() => setTipePenilaian("mapel"))
                            : undefined,
                    },
                    ...(tipePenilaian !== "faq" && selectedKelas
                      ? [{ label: `Kelas ${selectedKelas}` }]
                      : []),
                  ]}
                />

                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-extrabold text-[var(--mcm-text)] tracking-tight truncate max-w-[240px] sm:max-w-[340px]">
                    {tipePenilaian === "mapel"
                      ? activeMapelObj?.nama || selectedKodeMapel || "Penilaian Mata Pelajaran"
                      : tipePenilaian === "ekskul"
                        ? `Ekskul: ${selectedNamaEkskul || "Bakat & Minat"}`
                        : "Tanya Jawab (FAQ) Guru"}
                  </h1>

                  {tipePenilaian !== "faq" && selectedKelas && (
                    <span
                      title="Kelas yang sedang aktif diedit — pastikan selalu sesuai sebelum mengisi nilai"
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-700 text-white shadow-xs"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Kelas {selectedKelas}</span>
                    </span>
                  )}

                  {tipePenilaian === "mapel" && (
                    <>
                      <span
                        title="Acuan standar madrasah untuk RDM dan katrol nilai"
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border border-[var(--mcm-border)] tabular-nums cursor-help"
                      >
                        KKM Standar {activeKkm}
                      </span>

                      <button
                        type="button"
                        onClick={handleOpenKKTPModal}
                        title="Klik untuk cek atau ubah batas ketuntasan kelas (KKTP Guru)"
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-200 border border-sky-300 dark:border-sky-700 hover:bg-sky-200 dark:hover:bg-sky-900/70 tabular-nums transition-colors cursor-pointer"
                      >
                        <Target className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>KKTP Guru &ge; {kktpThreshold}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isEffectiveLocked && !isAdminViewer}
                        onClick={() => {
                          if (!isEffectiveLocked || isAdminViewer) setIsBobotOpen(true);
                        }}
                        title={
                          Math.abs(bobotTotal - 100) > 0.05
                            ? `PERINGATAN: Total bobot saat ini ${formatWeightPct(bobotTotal)}% (harus 100%). Klik untuk memperbaiki!`
                            : isEffectiveLocked
                              ? "Bobot penilaian aktif (nilai sedang terkunci/terkirim)"
                              : "Klik untuk cek atau ubah bobot Formatif / STS / SAS"
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border tabular-nums transition-colors ${
                          Math.abs(bobotTotal - 100) > 0.05
                            ? "bg-red-100 text-red-900 dark:bg-red-950/70 dark:text-red-200 border-red-300 dark:border-red-700 hover:bg-red-200 cursor-pointer"
                            : "bg-amber-100/90 text-amber-950 dark:bg-amber-950/60 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-200/80 dark:hover:bg-amber-900/70 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
                        }`}
                      >
                        <Sliders className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>
                          Bobot {formatWeightPct(bobot.bobot_formatif)}/
                          {formatWeightPct(bobot.bobot_sts)}/
                          {formatWeightPct(bobot.bobot_sas)}%
                        </span>
                      </button>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                          statusKirim.is_sent
                            ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700"
                            : activeClassProgress.total > 0 &&
                                activeClassProgress.filled >= activeClassProgress.total
                              ? "bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200 border-sky-200 dark:border-sky-800"
                              : "bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-[var(--mcm-border)]"
                        }`}
                      >
                        {statusKirim.is_sent ? (
                          <>
                            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Terkirim</span>
                          </>
                        ) : activeClassProgress.total > 0 &&
                          activeClassProgress.filled >= activeClassProgress.total ? (
                          <span>Draf Lengkap</span>
                        ) : (
                          <span>Draft</span>
                        )}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Aksi Kanan Top Bar Terkunci */}
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {currentUser.role !== "admin" && !currentUser.is_super_admin && tipePenilaian !== "faq" && (
                  <button
                    type="button"
                    onClick={() => setIsSessionModalOpen(true)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--mcm-primary)] bg-[var(--mcm-primary-soft)] hover:opacity-90 border border-[var(--mcm-border)] inline-flex items-center gap-1.5 transition-opacity cursor-pointer"
                    title="Atur daftar mata pelajaran dan rombongan belajar yang Anda ampu"
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Atur Tugas</span>
                    <span className="text-[11px] tabular-nums opacity-80">
                      ({hasOfficialAssignments ? exactAssignedPairs.length : availableMapelKelas.length})
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (tipePenilaian === "faq") {
                      setTipePenilaian("mapel");
                    } else {
                      runIfCleanOrConfirm(() => {
                        setTipePenilaian("faq");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      });
                    }
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    tipePenilaian === "faq"
                      ? "bg-sky-700 text-white border-sky-700"
                      : "bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[var(--mcm-text)] border-[var(--mcm-border)]"
                  }`}
                  title="Buka daftar tanya jawab (FAQ) guru"
                >
                  <MessageCircleQuestion className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tipePenilaian === "faq" ? "Kembali ke Nilai" : "FAQ"}</span>
                </button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => (onOpenWelcome ? onOpenWelcome() : setIsWelcomeOpen(true))}
                  leftIcon={<HelpCircle className="w-4 h-4 text-[var(--mcm-text-muted)]" aria-hidden="true" />}
                  title="Tur Panduan Interaktif"
                >
                  <span className="hidden sm:inline">Panduan</span>
                </Button>
              </div>
            </div>

            {/* Bar Progres Pengisian Nilai Real-Time Kelas Aktif (selalu terlihat saat scroll) */}
            {tipePenilaian === "mapel" && selectedKelas && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1.5 border-t border-[var(--mcm-border)]/70">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--mcm-text-secondary)] shrink-0">
                  <span>Progres Nilai {selectedKelas}:</span>
                  <span
                    className={`tabular-nums font-extrabold ${
                      activeClassProgress.percent >= 100
                        ? "text-emerald-700 dark:text-emerald-400"
                        : activeClassProgress.filled > 0
                          ? "text-amber-700 dark:text-amber-400"
                          : "text-[var(--mcm-text-muted)]"
                    }`}
                  >
                    {activeClassProgress.filled}/{activeClassProgress.total} siswa (
                    {activeClassProgress.percent}%)
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label={`Progres pengisian nilai kelas ${selectedKelas}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={activeClassProgress.percent}
                  className="flex-1 min-w-[120px] h-2 rounded-full bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]/60 overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      statusKirim.is_sent || activeClassProgress.percent >= 100
                        ? "bg-emerald-600 dark:bg-emerald-500"
                        : activeClassProgress.filled > 0
                          ? "bg-amber-500"
                          : "bg-slate-400/50"
                    }`}
                    style={{
                      width: `${
                        activeClassProgress.percent > 0
                          ? Math.max(4, activeClassProgress.percent)
                          : 0
                      }%`,
                    }}
                  />
                </div>

                {!statusKirim.is_sent &&
                  activeClassProgress.total > 0 &&
                  activeClassProgress.filled >= activeClassProgress.total &&
                  activeStep !== 5 && (
                    <button
                      type="button"
                      onClick={() => handleSetStep(5)}
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                    >
                      <Send className="w-3 h-3" aria-hidden="true" />
                      <span>Kirim ke Wali</span>
                    </button>
                  )}
              </div>
            )}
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

            {/* 4. REFINED 5-STEP WORKFLOW STEPPER (mengalir rapi di bawah Top Bar Konteks Terkunci) */}
            <div data-tour="guru-stepper" className="ui-card px-3 py-2 bg-[var(--mcm-surface)]">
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
              data-tour="guru-context-bar"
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
                        className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white border border-amber-700 shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5 text-white" />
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

                {/* Aksi Langsung: Unduh Template (Biru) & Impor Nilai (Indigo) — warna kontras tinggi & mudah dibedakan */}
                <div data-tour="guru-excel-actions" className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadTerintegrasi(true)}
                    className="min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-lg border border-sky-700 bg-sky-700 hover:bg-sky-800 text-white text-xs flex items-center gap-1.5 font-semibold shadow-xs transition-colors cursor-pointer"
                    title="Unduh template Excel (.xlsx) terintegrasi PH1–PH6, STS, dan SAS"
                  >
                    <Download className="w-4 h-4 text-white shrink-0" />
                    <span>Unduh Template</span>
                  </button>
                  <button
                    type="button"
                    disabled={isEffectiveLocked}
                    onClick={() => {
                      if (isEffectiveLocked) return;
                      if (activeStep !== 3) handleSetStep(3);
                      setIsImportModalOpen(true);
                    }}
                    className={`min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 text-xs rounded-lg border flex items-center gap-1.5 font-semibold shadow-xs transition-colors ${
                      isEffectiveLocked
                        ? "opacity-60 cursor-not-allowed bg-slate-200 text-slate-600 border-slate-300"
                        : "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700 cursor-pointer"
                    }`}
                    title={
                      isEffectiveLocked
                        ? "Impor dinonaktifkan saat nilai terkunci/terkirim"
                        : "Impor nilai siswa dari file Excel (.xlsx) dengan pratinjau aman"
                    }
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span>Impor Nilai</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Notifikasi dipindahkan ke Floating Viewport Toast di kanan bawah agar selalu terlihat saat scroll */}

            {/* Info Ringkas Peran Ganda (Non-modal, dapat ditutup; pindah peran tetap tunggal via Topbar) */}
            {onSwitchToWali && !waliHintDismissed && currentUser.kelas_diampu && currentUser.kelas_diampu !== "-" && (
              <div className="px-3.5 py-2 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-cream-border)] bg-[var(--mcm-cream)]/80 text-xs text-[var(--mcm-text-secondary)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <UserCheck className="w-4 h-4 text-[var(--mcm-primary)] shrink-0" aria-hidden="true" />
                  <span>
                    Anda juga Wali Kelas <strong>{currentUser.kelas_diampu}</strong>. Gunakan pemilih{" "}
                    <strong>Guru Mapel | Wali Kelas</strong> di bilah atas untuk beralih ruang kerja.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setWaliHintDismissed(true)}
                  aria-label="Tutup informasi peran ganda"
                  className="text-slate-400 hover:text-slate-700 px-1.5 py-0.5 rounded font-bold shrink-0"
                >
                  ✕
                </button>
              </div>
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
            {activeStep === 1 && (hasOfficialAssignments || isAdminViewer) && (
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
                        className="px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-teal-700 bg-teal-700 text-white hover:bg-teal-800 shadow-xs transition-colors cursor-pointer"
                        title={`Unduh Template Nilai Sumatif RDM (SUM 1–15) dengan katrol otomatis di atas KKM ${activeKkm} (maks. 98)`}
                      >
                        <Download className="w-4 h-4 text-white shrink-0" />
                        <span>Template RDM Sumatif (Katrol)</span>
                        <span className="px-1.5 py-0.5 rounded bg-teal-900/60 text-white border border-teal-400/50 text-[10px] font-bold tabular-nums">
                          KKM {activeKkm}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadRdmKatrol("sas")}
                        className="px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-violet-700 bg-violet-700 text-white hover:bg-violet-800 shadow-xs transition-colors cursor-pointer"
                        title={`Unduh Template SAS RDM (SAS 1) dengan katrol otomatis di atas KKM ${activeKkm} (maks. 98)`}
                      >
                        <Download className="w-4 h-4 text-white shrink-0" />
                        <span>Template RDM SAS (Katrol)</span>
                      </button>
                      {!isAdminViewer && (
                        <button
                          type="button"
                          onClick={() => setIsSessionModalOpen(true)}
                          className="px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200 shadow-xs transition-colors cursor-pointer"
                        >
                          <Layers className="w-4 h-4 text-amber-800 shrink-0" />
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
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-[var(--mcm-text)]">
                      Ubah Skema Bobot atau Kriteria Ketuntasan (KKTP)
                    </p>
                    <p className="text-[11px] text-[var(--mcm-text-muted)]">
                      Tersedia pilihan <strong>Proporsional Berimbang</strong> (33,33%/33,33%/33,34%
                      atau 50%/50% sesuai komponen aktif) serta sinkronisasi multi-kelas.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenKKTPModal}
                      title="Atur ambang ketuntasan kelas (KKTP Guru) dan tujuan pembelajaran tanpa mengubah nilai murni atau KKM Standar"
                      className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Target className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>KKTP &amp; TP (&ge; {kktpThreshold})</span>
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
                      &bull; KKM Standar{" "}
                      <strong className="tabular-nums text-[var(--mcm-text)]">{activeKkm}</strong>{" "}
                      &bull; KKTP Guru{" "}
                      <strong className="tabular-nums text-[var(--mcm-text)]">
                        &ge; {kktpThreshold}
                      </strong>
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
                        ? `${classStats.belowKkmKatrolCount} siswa di bawah KKTP (${kktpThreshold})`
                        : `Semua ≥ KKTP (${kktpThreshold})`}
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

                {/* Pengingat Finalisasi: Nilai 100% terisi (Draf Lengkap) tetapi belum dikunci untuk Wali Kelas */}
                {!statusKirim.is_sent && classStats.total > 0 && classStats.graded >= classStats.total && (
                  <div className="p-3.5 rounded-[var(--mcm-radius-md)] border border-[var(--mcm-info-border)] bg-[var(--mcm-info-bg)] text-[var(--mcm-info-text)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="space-y-0.5">
                        <p className="font-bold">
                          Status saat ini: Draf Lengkap ({classStats.graded}/{classStats.total} siswa) — Belum Dikunci
                        </p>
                        <p className="opacity-90 leading-relaxed">
                          Nilai sudah tampil di pratinjau rapor Wali Kelas, namun <strong>masih bisa berubah</strong> sampai Anda menekan <strong>Kirim ke Wali Kelas</strong> di Langkah 5. Segera finalisasi jika nilai sudah pasti.
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleSetStep(5)}
                      rightIcon={<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Ke Langkah 5: Finalisasi
                    </Button>
                  </div>
                )}

                {/* Tabel Utama Penilaian PH1–PH6 */}
                <NilaiMapelTable
                  initialData={dataNilai}
                  onSave={handleSaveNilai}
                  onKirimNilai={handleKirimNilai}
                  onBatalKirim={handleBatalKirim}
                  onDirtyChange={setIsTableDirty}
                  onRegisterFlush={handleRegisterTableFlush}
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
                  onExportExcel={(overrideRows) => handleDownloadExcel(true, overrideRows)}
                  onOpenHistory={() => setIsHistoryModalOpen(true)}
                  onLiveProgressChange={handleLiveProgressChange}
                  onSyncFeedback={handleTableSyncFeedback}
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
              <div className="ui-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--mcm-border)] pb-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-[var(--mcm-text)] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Langkah 4: Tinjau Capaian Kompetensi Otomatis</span>
                    </h3>
                    <p className="text-xs text-[var(--mcm-text-muted)] mt-0.5">
                      Deskripsi rapor disusun otomatis dari judul Lingkup Materi (PH1–PH6) dan nilai siswa terhadap
                      KKM Standar <strong className="text-[var(--mcm-text)]">{activeKkm}</strong>. Anda dapat mengedit langsung tiap
                      siswa atau membuat ulang otomatis.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isEffectiveLocked || isSaving}
                      onClick={handleRegenerateAllCapaian}
                      className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Generate Ulang Semua</span>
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

                {/* Ringkasan Judul Lingkup Materi Aktif yang Menjadi Sumber Narasi */}
                <div className="rounded-xl border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/70 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--mcm-text)] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[var(--mcm-primary)]" aria-hidden="true" />
                      <span>Judul Lingkup Materi Aktif ({classMateris.filter((m) => m.trim()).length}/6 terisi):</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSetStep(3)}
                      className="text-xs font-semibold text-[var(--mcm-primary)] hover:underline cursor-pointer"
                    >
                      Ubah Judul Materi di Langkah 3 &rarr;
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {classMateris.map((m, i) => (
                      <span
                        key={i}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] border ${
                          m.trim()
                            ? "bg-[var(--mcm-surface)] border-emerald-300 dark:border-emerald-700 text-[var(--mcm-text)] font-medium"
                            : "bg-[var(--mcm-surface)]/50 border-dashed border-[var(--mcm-border)] text-[var(--mcm-text-muted)]"
                        }`}
                      >
                        <strong className="text-[var(--mcm-primary)] font-mono">PH{i + 1}</strong>
                        <span className="max-w-[200px] truncate">{m.trim() || "Belum diisi"}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Filter Status Deskripsi + Pencarian */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--mcm-surface-muted)] p-3 rounded-xl border border-[var(--mcm-border)]">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setCapaianFilter("all")}
                      className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                        capaianFilter === "all"
                          ? "bg-[var(--mcm-primary)] text-white border-[var(--mcm-primary)]"
                          : "bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] border-[var(--mcm-border)] hover:border-[var(--mcm-primary)]"
                      }`}
                    >
                      Semua: {classStats.total}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCapaianFilter("auto")}
                      className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                        capaianFilter === "auto"
                          ? "bg-emerald-700 text-white border-emerald-700"
                          : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
                      }`}
                    >
                      Otomatis: {classStats.capaianAuto}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCapaianFilter("manual")}
                      className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                        capaianFilter === "manual"
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800"
                      }`}
                    >
                      Manual: {classStats.capaianManual}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCapaianFilter("empty")}
                      className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                        capaianFilter === "empty"
                          ? "bg-slate-700 text-white border-slate-700"
                          : "bg-[var(--mcm-surface)] text-[var(--mcm-text-muted)] border-[var(--mcm-border)]"
                      }`}
                    >
                      Kosong: {Math.max(0, classStats.total - classStats.capaianFilled)}
                    </button>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-[var(--mcm-text-muted)] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={capaianSearchQuery}
                      onChange={(e) => setCapaianSearchQuery(e.target.value)}
                      placeholder="Cari nama siswa / NIS..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] placeholder:text-[var(--mcm-text-muted)] focus:outline-none focus:border-[var(--mcm-primary)]"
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
                    <span
                      title="KKM Standar adalah acuan katrol RDM/rapor, sedangkan KKTP Guru adalah ambang ketuntasan internal kelas ini"
                      className="px-3 py-1 rounded-full text-xs font-bold bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border border-[var(--mcm-border)] tabular-nums cursor-help"
                    >
                      KKM Standar: {activeKkm} &bull; KKTP Guru: &ge; {kktpThreshold}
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
                      <span className="text-xl font-bold text-teal-950 tabular-nums">
                        {classStats.avgOlahan || "-"}
                      </span>
                      <span className="text-[10px] text-teal-700 block mt-0.5">
                        Nilai akhir tampil di rapor
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-center">
                      <span className="text-[11px] font-medium text-purple-800 block">
                        Rata-Rata Murni
                      </span>
                      <span className="text-xl font-bold text-purple-950 tabular-nums">
                        {classStats.avgMurni || "-"}
                      </span>
                      <span className="text-[10px] text-purple-700 block mt-0.5">
                        Nilai asli sebelum olahan
                      </span>
                    </div>
                  </div>

                  {/* Peringatan jujur sesuai jumlah nilai terisi (G2) */}
                  {classStats.graded === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        Belum ada siswa yang memiliki nilai di kelas <strong>{selectedKelas}</strong>.
                        Isi minimal 1 nilai siswa di <strong>Langkah 3: Input Nilai PH1–PH6</strong> agar tombol Kirim Nilai ke Wali Kelas aktif.
                      </span>
                    </div>
                  ) : classStats.graded < classStats.total ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        Masih ada{" "}
                        <strong>{classStats.total - classStats.graded} siswa</strong> yang belum
                        memiliki nilai di kelas {selectedKelas}. Anda tetap dapat mengirim nilai
                        sebagian sekarang atau kembali ke Langkah 3 untuk melengkapinya terlebih dahulu.
                      </span>
                    </div>
                  ) : null}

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
                        <div className="space-y-1.5">
                          <button
                            type="button"
                            disabled={classStats.total === 0 || classStats.graded === 0 || isEffectiveLocked}
                            onClick={() => handleKirimNilai()}
                            className="w-full btn-primary py-2 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Kirim Nilai ke Wali Kelas Sekarang</span>
                          </button>
                          {(classStats.total === 0 || classStats.graded === 0 || isEffectiveLocked) && (
                            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 leading-snug">
                              {classStats.total === 0
                                ? "Tidak ada data siswa pada kelas ini."
                                : classStats.graded === 0
                                  ? "Tombol nonaktif: isi minimal 1 nilai siswa di Langkah 3 terlebih dahulu."
                                  : "Tombol nonaktif: buka kunci upload terlebih dahulu sebelum mengirim."}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Info Integrasi Otomatis ke Leger & Rapor */}
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-start gap-2.5">
                    <Printer className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-emerald-950 uppercase">
                        Integrasi Otomatis ke Leger &amp; Cetak Rapor KMA 1503/2025
                      </h4>
                      <p className="text-[11px] text-emerald-900 mt-0.5">
                        Setelah status berubah menjadi TERKIRIM, seluruh nilai dan narasi Capaian Kompetensi langsung tersedia di Ruang Wali Kelas untuk Leger dan cetak buku rapor.
                      </p>
                    </div>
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

        {/* ================= SECTION 2: NILAI EKSTRAKURIKULER (KHUSUS PEMBINA DITUNJUK ADMIN) ================= */}
        {tipePenilaian === "ekskul" && (
          !canManageEkskul ? (
            <EmptyState
              icon={<Trophy className="w-5 h-5 text-[var(--mcm-text-muted)]" />}
              title="Akses Penilaian Ekstrakurikuler Terbatas"
              description={`Hanya akun guru pembina ekstrakurikuler yang ditunjuk oleh Admin ${config.jenjang} yang dapat mengisi nilai ekstrakurikuler.`}
              action={
                <Button variant="secondary" size="sm" onClick={() => setTipePenilaian("mapel")}>
                  Kembali ke Penilaian Mapel
                </Button>
              }
            />
          ) : (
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
          )
        )}

        {/* ================= SECTION 3: PUSAT BANTUAN & TANYA JAWAB (FAQ) GURU ================= */}
        {tipePenilaian === "faq" && (
          <section aria-label="Tanya Jawab Guru" className="space-y-4">
            <div className="ui-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--mcm-border)] pb-4">
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-extrabold text-[var(--mcm-text)] flex items-center gap-2">
                    <MessageCircleQuestion
                      className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Tanya Jawab (FAQ) &amp; Solusi Masalah Guru</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--mcm-text-muted)] max-w-2xl">
                    Kumpulan jawaban praktis atas kendala yang sering dialami guru saat mengisi nilai,
                    mengatur KKTP &amp; bobot, menggunakan template Excel/RDM, hingga mengirim nilai ke Wali Kelas.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => (onOpenWelcome ? onOpenWelcome() : setIsWelcomeOpen(true))}
                    leftIcon={<HelpCircle className="w-4 h-4" aria-hidden="true" />}
                  >
                    Mulai Tur Interaktif
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setTipePenilaian("mapel")}
                    leftIcon={<ChevronLeft className="w-4 h-4" aria-hidden="true" />}
                  >
                    Kembali ke Input Nilai
                  </Button>
                </div>
              </div>

              {/* Pencarian & Filter Kategori FAQ */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search
                      className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-2.5"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={faqSearch}
                      onChange={(e) => setFaqSearch(e.target.value)}
                      placeholder="Cari kendala (mis. KKTP, bobot, katrol, gagal kirim, RDM)..."
                      className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm rounded-lg border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] placeholder:text-[var(--mcm-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--mcm-primary)]/20 focus:border-[var(--mcm-primary)]"
                    />
                    {faqSearch && (
                      <button
                        type="button"
                        onClick={() => setFaqSearch("")}
                        aria-label="Hapus kata pencarian FAQ"
                        className="absolute right-2.5 top-2 p-1 rounded text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[var(--mcm-text-muted)] tabular-nums">
                      Menampilkan <strong>{filteredGuruFaqs.length}</strong> dari{" "}
                      {PAGE_HELP_FAQS.guru.length} topik
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const allExpanded =
                          filteredGuruFaqs.length > 0 &&
                          filteredGuruFaqs.every((f) => Boolean(expandedFaqIds[f.idx]));
                        if (allExpanded) {
                          setExpandedFaqIds({});
                        } else {
                          const next: Record<number, boolean> = {};
                          for (const f of filteredGuruFaqs) next[f.idx] = true;
                          setExpandedFaqIds(next);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] hover:bg-[var(--mcm-surface)] text-[var(--mcm-text)] font-semibold transition-colors cursor-pointer"
                    >
                      {filteredGuruFaqs.length > 0 &&
                      filteredGuruFaqs.every((f) => Boolean(expandedFaqIds[f.idx]))
                        ? "Tutup Semua"
                        : "Buka Semua"}
                    </button>
                  </div>
                </div>

                {/* Filter Kategori */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {guruFaqCategories.map((cat) => {
                    const active = faqCategory === cat;
                    const count =
                      cat === "Semua"
                        ? PAGE_HELP_FAQS.guru.length
                        : PAGE_HELP_FAQS.guru.filter((f) => f.category === cat).length;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFaqCategory(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--mcm-primary)] text-white border-[var(--mcm-primary)]"
                            : "bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-[var(--mcm-border)] hover:border-[var(--mcm-primary)]"
                        }`}
                      >
                        {cat} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Daftar Accordion Pertanyaan & Jawaban */}
              {filteredGuruFaqs.length === 0 ? (
                <EmptyState
                  icon={<Search className="w-5 h-5 text-[var(--mcm-text-muted)]" />}
                  title="Topik FAQ Tidak Ditemukan"
                  description={`Tidak ada pertanyaan yang cocok dengan "${faqSearch}". Coba kata kunci lebih singkat seperti "KKTP", "bobot", "RDM", atau "kirim".`}
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setFaqSearch("");
                        setFaqCategory("Semua");
                      }}
                    >
                      Tampilkan Semua FAQ
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2.5">
                  {filteredGuruFaqs.map((item) => {
                    const isOpen = Boolean(expandedFaqIds[item.idx]);
                    return (
                      <div
                        key={item.idx}
                        className={`rounded-xl border transition-colors ${
                          isOpen
                            ? "border-[var(--mcm-primary)]/50 bg-[var(--mcm-surface)] shadow-xs"
                            : "border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/40 hover:bg-[var(--mcm-surface)]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedFaqIds((prev) => ({
                              ...prev,
                              [item.idx]: !prev[item.idx],
                            }))
                          }
                          aria-expanded={isOpen}
                          className="w-full px-4 py-3.5 text-left flex items-start justify-between gap-3 cursor-pointer"
                        >
                          <div className="space-y-1 min-w-0">
                            {item.category && (
                              <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide bg-sky-100 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 border border-sky-200 dark:border-sky-800">
                                {item.category}
                              </span>
                            )}
                            <p className="text-sm font-bold text-[var(--mcm-text)] leading-snug">
                              {item.question}
                            </p>
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 text-[var(--mcm-text-muted)] shrink-0 mt-1 transition-transform ${
                              isOpen ? "rotate-180 text-[var(--mcm-primary)]" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-4 pt-1 border-t border-[var(--mcm-border)]/70">
                            <p className="text-xs sm:text-[13px] text-[var(--mcm-text-secondary)] leading-relaxed whitespace-pre-line">
                              {item.answer}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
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
          onDownloadTemplate={() => handleDownloadTerintegrasi(true)}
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

        {/* DIALOG SERTAKAN ID SISWA ASLI RDM */}
        {rdmOfficialModalFormat && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="rdm-id-modal-title"
            className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          >
            <div className="bg-[var(--mcm-surface)] border border-[var(--mcm-border)] rounded-2xl shadow-2xl w-full max-w-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3
                    id="rdm-id-modal-title"
                    className="text-base font-extrabold text-[var(--mcm-text)] flex items-center gap-2"
                  >
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" aria-hidden="true" />
                    <span>Sertakan ID Siswa Asli RDM</span>
                  </h3>
                  <p className="text-xs text-[var(--mcm-text-muted)]">
                    Kelas {selectedKelas} &bull; {activeMapelObj?.nama}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRdmOfficialModalFormat(null)}
                  aria-label="Tutup dialog"
                  className="p-1.5 rounded-lg text-[var(--mcm-text-muted)] hover:bg-[var(--mcm-surface-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/50 dark:border-amber-700 p-3.5 text-xs text-amber-950 dark:text-amber-100 leading-relaxed space-y-1.5">
                <p>
                  Ditemukan <strong>{rdmMissingCount} siswa</strong> yang belum memiliki token{" "}
                  <strong>ID Siswa terenkripsi</strong> dari server RDM (kolom tersembunyi{" "}
                  <code>B</code>).
                </p>
                <p>
                  Jika diunggah tanpa ID Siswa tersebut, aplikasi RDM akan menolak file atau{" "}
                  <strong>membaca 0 nilai</strong>.
                </p>
              </div>

              <div className="space-y-2.5">
                <label
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer ${
                    isInjectingRdm ? "opacity-60 pointer-events-none" : ""
                  }`}
                >
                  <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isInjectingRdm
                      ? "Menyuntikkan Nilai ke Template Asli..."
                      : "Pilih Template Asli RDM (.xlsx) — Direkomendasikan"}
                  </span>
                  <input
                    type="file"
                    accept=".xlsx"
                    disabled={isInjectingRdm}
                    onChange={handleInjectOfficialRdmFile}
                    className="hidden"
                  />
                </label>
                <p className="text-[11px] text-[var(--mcm-text-muted)] leading-snug text-center">
                  Cukup lakukan <strong>1 kali</strong> per kelas: nilai terkatrol langsung
                  disuntikkan ke file asli RDM (metadata, proteksi, &amp; ID Siswa 100% utuh) dan
                  ID Siswa otomatis disimpan untuk unduhan berikutnya.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--mcm-border)]">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setRdmOfficialModalFormat(null)}
                >
                  Batal
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const fmt = rdmOfficialModalFormat;
                    setRdmOfficialModalFormat(null);
                    if (fmt) void executeDirectRdmKatrolDownload(fmt);
                  }}
                  leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Tetap Unduh Tanpa ID Siswa
                </Button>
              </div>
            </div>
          </div>
        )}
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
            onClick={() => {
              if (tipePenilaian === "faq") {
                setTipePenilaian("mapel");
              } else {
                runIfCleanOrConfirm(() => {
                  setTipePenilaian("faq");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                });
              }
            }}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold transition-colors ${
              tipePenilaian === "faq"
                ? "text-[var(--mcm-primary)]"
                : "text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)]"
            }`}
          >
            <MessageCircleQuestion className="w-5 h-5" aria-hidden="true" />
            <span>FAQ</span>
          </button>
        </div>
      </nav>

      {/* FLOATING VIEWPORT TOAST NOTIFIKASI (Selalu terlihat di posisi mana pun saat scroll) */}
      {notificationState && (
        <div
          aria-live="polite"
          className="fixed bottom-16 md:bottom-5 right-4 sm:right-6 z-[70] w-[min(26rem,calc(100vw-2rem))] no-print"
        >
          <Toast
            tone={notificationState.type === "success" ? "success" : "danger"}
            title={
              notificationState.title ||
              (notificationState.type === "success" ? "Berhasil" : "Perhatian / Gagal")
            }
            description={notificationState.message}
            onClose={() => setNotificationState(null)}
            className="shadow-xl ring-1 ring-black/10 dark:ring-white/10"
          />
        </div>
      )}
    </div>
  );
}
