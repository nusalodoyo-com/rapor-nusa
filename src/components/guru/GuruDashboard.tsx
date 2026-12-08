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
  getTeacherAssignments,
  getKKTPConfig,
  saveKKTPConfig,
  getDefaultKKTPConfig,
  saveBobotNilaiMultiKelas,
  getStandardKKM,
  isUploadLocked,
  setUploadLocked,
} from "@/lib/storage";
import { isSameKelas } from "@/lib/grading";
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
  Layers,
  LogOut,
} from "lucide-react";
import dynamic from "next/dynamic";
import HelpTooltip from "@/components/ui/HelpTooltip";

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
  onLogout: () => void;
  isMobileSidebarOpen?: boolean;
  onCloseMobileSidebar?: () => void;
  onOpenMobileSidebar?: () => void;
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
  onLogout,
  isMobileSidebarOpen,
  onCloseMobileSidebar,
}: Props) {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isWelcomeOpen, setIsWelcomeOpen] = useState(false);
  const [isKKTPModalOpen, setIsKKTPModalOpen] = useState(false);
  const [kktpConfig, setKktpConfig] = useState<KKTPConfig | null>(null);

  const handleOpenKKTPModal = () => {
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
  };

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
    setNotification({ type: "success", message: "Kriteria KKTP & Tujuan Pembelajaran berhasil disimpan!" });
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
    return def.map(m => ({ kode: m.kode_mapel, nama: m.nama_mapel, kelompok: m.kelompok, kkm: m.kkm }));
  }, [allMapel, madrasahId]);

  // Fallback ekskul jika allEkskul kosong
  const ekskulList = useMemo(() => {
    if (allEkskul.length > 0) return allEkskul;
    const def = madrasahId === "mts" ? SEED_EKSKUL_MTS : SEED_EKSKUL_MA;
    return def.map(e => e.nama_ekskul);
  }, [allEkskul, madrasahId]);

  // Plotting penugasan mengajar resmi dari Admin (TeacherAssignment)
  const myAssignments = useMemo(() => {
    if (currentUser.role === "admin" || currentUser.is_super_admin) return [];
    const all = getTeacherAssignments(madrasahId);
    return all.filter(a => a.guru_id === currentUser.id);
  }, [madrasahId, currentUser.id, currentUser.role, currentUser.is_super_admin]);

  const hasOfficialAssignments = myAssignments.length > 0;

  // Kelas yang tersedia untuk penilaian mapel (terfilter bila guru sudah diplot Admin)
  const availableMapelKelas = useMemo(() => {
    if (!hasOfficialAssignments) return sortedKelas;
    const assigned = sortedKelas.filter(k =>
      myAssignments.some(a => isSameKelas(a.kelas, k))
    );
    return assigned.length > 0 ? assigned : sortedKelas;
  }, [hasOfficialAssignments, sortedKelas, myAssignments]);

  // Pilihan Kelas, Mapel, dan Ekskul
  const [selectedKelas, setSelectedKelas] = useState<string>("");
  const [selectedKodeMapel, setSelectedKodeMapel] = useState<string>("");
  const [selectedNamaEkskul, setSelectedNamaEkskul] = useState<string>("");
  const [isTableDirty, setIsTableDirty] = useState(false);

  // Mapel yang tersedia pada kelas terpilih (terfilter bila guru sudah diplot Admin)
  const availableMapel = useMemo(() => {
    if (!hasOfficialAssignments || !selectedKelas) return mapelList;
    const assignedCodes = new Set(
      myAssignments
        .filter(a => isSameKelas(a.kelas, selectedKelas))
        .map(a => a.kode_mapel.toLowerCase())
    );
    const filtered = mapelList.filter(m => assignedCodes.has(m.kode.toLowerCase()));
    return filtered.length > 0 ? filtered : mapelList;
  }, [hasOfficialAssignments, selectedKelas, myAssignments, mapelList]);

  // Sesi Penguncian Mapel & Kelas saat Pertama Kali Masuk
  const [isSessionLocked, setIsSessionLocked] = useState<boolean>(false);
  const [isSessionModalOpen, setIsSessionModalOpen] = useState<boolean>(false);
  const [isUploadLockedState, setIsUploadLockedState] = useState<boolean>(false);

  // Stepper state: 1 (Unduh Template), 2 (Olah Nilai), 3 (Upload Nilai Lokal), 4 (Finalisasi / Simpan)
  const [activeStep, setActiveStep] = useState<number>(2);
  const kelasSelectRef = useRef<HTMLSelectElement>(null);

  // Inisialisasi Sesi Terkunci dari localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const lockKey = `rapor_nusa_locked_session_${currentUser.id}_${madrasahId}`;
      const savedLock = localStorage.getItem(lockKey);
      if (savedLock) {
        try {
          const parsed = JSON.parse(savedLock);
          if (parsed.kodeMapel && parsed.kelas) {
            const matchedKelas = availableMapelKelas.find(k => isSameKelas(k, parsed.kelas));
            if (matchedKelas) {
              setSelectedKodeMapel(parsed.kodeMapel);
              setSelectedKelas(matchedKelas);
              setIsSessionLocked(true);
              return;
            }
          }
        } catch {}
      }
      // Jika belum ada sesi terkunci yang valid, munculkan modal kunci sesi
      setIsSessionModalOpen(true);
    }
  }, [currentUser.id, madrasahId, availableMapelKelas]);

  const handleLockSession = (km: string, kl: string) => {
    if (!confirmIfDirty()) return;
    setSelectedKodeMapel(km);
    setSelectedKelas(kl);
    setIsSessionLocked(true);
    setIsSessionModalOpen(false);
    if (typeof window !== "undefined") {
      const lockKey = `rapor_nusa_locked_session_${currentUser.id}_${madrasahId}`;
      localStorage.setItem(lockKey, JSON.stringify({ kodeMapel: km, kelas: kl }));
    }
  };

  // Cek Status Kunci Upload (Upload Lock — terisolasi per tahun & semester)
  useEffect(() => {
    if (selectedKodeMapel && selectedKelas) {
      setIsUploadLockedState(isUploadLocked(madrasahId, selectedKodeMapel, selectedKelas, tahun, semester));
    }
  }, [madrasahId, selectedKodeMapel, selectedKelas, tahun, semester]);

  const handleToggleUploadLock = () => {
    if (!selectedKodeMapel || !selectedKelas) return;
    const next = !isUploadLockedState;
    setUploadLocked(madrasahId, selectedKodeMapel, selectedKelas, next, tahun, semester);
    setIsUploadLockedState(next);
    setNotification({
      type: "success",
      message: next
        ? `Upload Template & Pengisian nilai ${activeMapelObj?.nama} (Kelas ${selectedKelas}) berhasil DIKUNCI!`
        : `Kunci upload nilai ${activeMapelObj?.nama} (Kelas ${selectedKelas}) berhasil DIBUKA!`,
    });
  };

  // Unduh Template Terintegrasi (Single All-In-One File dari data terbaru storage)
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
        message: `Template Terintegrasi ${activeMapelObj.nama} (Kelas ${selectedKelas}) berhasil diunduh!`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: "Gagal mengunduh template terintegrasi: " + err.message,
      });
    }
  };

  // Inisialisasi activeStep dari localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedStep = localStorage.getItem("rapor_guru_active_step");
      if (savedStep) {
        const stepNum = parseInt(savedStep, 10);
        if (stepNum >= 1 && stepNum <= 4) {
          setActiveStep(stepNum);
        }
      }
    }
  }, []);

  // Set / reset default pilihan kelas saat daftar berubah (termasuk ganti madrasah / plotting)
  useEffect(() => {
    const activeList = tipePenilaian === "mapel" ? availableMapelKelas : sortedKelas;
    if (activeList.length === 0) return;

    if (!selectedKelas || !activeList.includes(selectedKelas)) {
      const waliMatch = currentUser.kelas_diampu
        ? activeList.find(k => isSameKelas(k, currentUser.kelas_diampu))
        : undefined;
      setSelectedKelas(waliMatch || activeList[0]);
    }
  }, [tipePenilaian, availableMapelKelas, sortedKelas, selectedKelas, currentUser.kelas_diampu]);

  useEffect(() => {
    if (availableMapel.length === 0) return;
    if (!selectedKodeMapel || !availableMapel.some(m => m.kode === selectedKodeMapel)) {
      setSelectedKodeMapel(availableMapel[0].kode);
    }
  }, [availableMapel, selectedKodeMapel]);

  useEffect(() => {
    if (ekskulList.length === 0) return;
    if (!selectedNamaEkskul || !ekskulList.includes(selectedNamaEkskul)) {
      setSelectedNamaEkskul(ekskulList[0]);
    }
  }, [ekskulList, selectedNamaEkskul]);

  const activeMapelObj = availableMapel.find(m => m.kode === selectedKodeMapel) || availableMapel[0] || mapelList[0];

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
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Dropdown Menu Impor & Ekspor Excel
  const [isExcelDropdownOpen, setIsExcelDropdownOpen] = useState(false);
  const excelDropdownRef = useRef<HTMLDivElement>(null);

  // Modal Impor Inkremental & Riwayat Undo
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  const handleSetStep = (step: number) => {
    if (activeStep === 2 && step !== 2 && !confirmIfDirty()) {
      return;
    }
    setActiveStep(step);
    if (typeof window !== "undefined") {
      localStorage.setItem("rapor_guru_active_step", String(step));
    }
  };

  // Konfirmasi bila ada perubahan yang belum sempat tersimpan sebelum ganti kelas/mapel/tab
  const confirmIfDirty = (): boolean => {
    if (!isTableDirty) return true;
    return window.confirm(
      "Masih ada perubahan nilai yang sedang menunggu disimpan. Lanjutkan berpindah? (Sebaiknya tunggu 1 detik atau klik Simpan Draf dahulu.)"
    );
  };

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
    allSiswaList.forEach(s => {
      if (s.nis) map[s.nis] = s.nisn || "";
    });
    return map;
  }, [allSiswaList]);

  // Load Data Nilai Mapel, Bobot, and Status Kirim (terisolasi per tahun & semester)
  useEffect(() => {
    if (!selectedKelas || !selectedKodeMapel) return;

    // 1. Get Bobot (per periode)
    const b = getBobotNilai(madrasahId, currentUser.id, selectedKodeMapel, selectedKelas, tahun, semester);
    setBobot(b);
    setIsBobotOpen(false);

    // 2. Get Status Kirim (per periode)
    const sk = getStatusKirimNilai(madrasahId, selectedKodeMapel, selectedKelas, tahun, semester);
    setStatusKirim(sk);

    // 3. Get Student Grades
    const list = getNilaiByKelasMapel(madrasahId, tahun, semester, selectedKelas, selectedKodeMapel);
    setDataNilai(list);
    setIsTableDirty(false);
  }, [madrasahId, currentUser.id, selectedKelas, selectedKodeMapel, tahun, semester]);

  // Load Data Nilai Ekskul
  useEffect(() => {
    if (!selectedKelas || !selectedNamaEkskul) return;
    const listEks = getNilaiEkskulByKelas(madrasahId, tahun, semester, selectedKelas, selectedNamaEkskul);
    setDataNilaiEkskul(listEks);
  }, [madrasahId, selectedKelas, selectedNamaEkskul, tahun, semester]);

  // Simpan Bobot via Modal Dialog Interaktif (Termasuk Opsi Multi-Kelas & Guard Terkunci)
  const handleSaveBobotModal = (
    updatedBobot: BobotNilai,
    applyToAllClasses: boolean,
    selectedClasses: string[]
  ) => {
    if (!selectedKelas || !selectedKodeMapel) return;

    if (isEffectiveLocked) {
      setNotification({
        type: "error",
        message: "Nilai kelas ini sedang terkunci/terkirim. Buka kunci terlebih dahulu untuk mengubah bobot.",
      });
      setIsBobotOpen(false);
      return;
    }

    const total =
      Number(updatedBobot.bobot_formatif) +
      Number(updatedBobot.bobot_sts) +
      Number(updatedBobot.bobot_sas);

    if (total !== 100) {
      setNotification({
        type: "error",
        message: `Total bobot harus tepat 100%! Saat ini total: ${total}%.`,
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
      bobot_formatif: Number(updatedBobot.bobot_formatif),
      bobot_sts: Number(updatedBobot.bobot_sts),
      bobot_sas: Number(updatedBobot.bobot_sas),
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

      if (selectedClasses.some(k => isSameKelas(k, selectedKelas))) {
        const reloaded = getNilaiByKelasMapel(
          madrasahId,
          tahun,
          semester,
          selectedKelas,
          selectedKodeMapel
        );
        setDataNilai(reloaded);
      }

      setNotification({
        type: "success",
        message: multiRes.message,
      });
    } else {
      const saveRes = saveBobotNilai(madrasahId, normalizedBobot, tahun, semester);
      if (!saveRes.success) {
        setNotification({ type: "error", message: saveRes.message });
        return;
      }

      setBobot(normalizedBobot);
      setIsBobotOpen(false);

      // Re-simpan nilai terbaru dari storage dengan bobot baru untuk mengupdate NA
      const latestFromStorage = getNilaiByKelasMapel(
        madrasahId,
        tahun,
        semester,
        selectedKelas,
        selectedKodeMapel
      );
      if (latestFromStorage.length > 0) {
        simpanNilaiBatch(
          madrasahId,
          tahun,
          semester,
          selectedKodeMapel,
          latestFromStorage,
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

      setNotification({
        type: "success",
        message: `Bobot penilaian kelas ${selectedKelas} berhasil diperbarui: Formatif ${normalizedBobot.bobot_formatif}%, STS ${normalizedBobot.bobot_sts}%, SAS ${normalizedBobot.bobot_sas}%! Nilai Akhir (NA) telah dihitung ulang.`,
      });
    }
  };

  // Simpan Nilai Mapel (mendukung mode silent untuk auto-save & guard status terkunci)
  const handleSaveNilai = useCallback((
    items: NilaiMapelItem[],
    options?: { silent?: boolean }
  ): boolean => {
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
      if (!options?.silent) {
        const reloaded = getNilaiByKelasMapel(
          madrasahId,
          tahun,
          semester,
          selectedKelas,
          selectedKodeMapel
        );
        setDataNilai(reloaded);
        setNotification({ type: "success", message: "Nilai berhasil disimpan sebagai draf aman." });
      }
      return true;
    } else {
      setNotification({ type: "error", message: res.message });
      return false;
    }
  }, [selectedKelas, selectedKodeMapel, isEffectiveLocked, madrasahId, tahun, semester, bobot]);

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

    const toPersist = latestData && latestData.length > 0 ? latestData : dataNilai;

    // 1. Pastikan nilai terbaru tersimpan terlebih dahulu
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

    // 2. Tandai terkirim & kunci per periode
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
      setNotification({
        type: "success",
        message: `Nilai ${activeMapelObj.nama} (Kelas ${selectedKelas}) berhasil dikirim ke Wali Kelas!`,
      });
      setActiveStep(4);
    }
  };

  // Batalkan Kirim Nilai (Unlock per periode)
  const handleBatalKirim = () => {
    if (!selectedKelas || !selectedKodeMapel || !activeMapelObj) return;

    const confirmCancel = window.confirm(
      `Buka kunci pengeditan nilai ${activeMapelObj.nama} (${selectedKelas})?\n\nAnda dapat mengedit kembali nilai siswa.`
    );
    if (!confirmCancel) return;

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
      setNotification({
        type: "success",
        message: `Kunci nilai dibuka. Anda bebas mengedit kembali nilai siswa kelas ${selectedKelas}.`,
      });
    }
  };

  // Unduh Excel Format Standar (Kosong atau Berisi Nilai terbaru dari storage)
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
    setNotification({
      type: "success",
      message,
    });
    return true;
  };

  // Restore snapshot dari fitur Undo (diblokir saat terkunci)
  const handleRestoreNilai = (restored: NilaiMapelItem[], message: string): boolean => {
    if (isEffectiveLocked) {
      setNotification({
        type: "error",
        message: "Gagal mengurungkan impor: Nilai kelas ini sedang terkunci/terkirim ke Wali Kelas.",
      });
      return false;
    }
    const ok = handleSaveNilai(restored, { silent: false });
    if (!ok) return false;
    setNotification({
      type: "success",
      message,
    });
    return true;
  };

  // Unduh Template Standar RDM Kemenag RI (menggunakan ambang KKTP aktif)
  const handleDownloadRdm = (type: "ph" | "sum" | "pas" | "pts") => {
    if (!activeMapelObj || !selectedKelas) return;
    const nm = activeMapelObj.nama;
    const kktpCfg = getKKTPConfig(madrasahId, selectedKodeMapel, selectedKelas, tahun, semester, nm);
    const km = kktpCfg.nilai_tuntas_minimal ?? activeMapelObj.kkm ?? 75;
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

    if (type === "ph") {
      downloadTemplateRdmHarian(opts);
    } else if (type === "sum") {
      downloadTemplateRdmSumatif(opts);
    } else if (type === "pas") {
      downloadTemplateRdmPAS(opts);
    } else if (type === "pts") {
      downloadTemplateRdmPTS(opts);
    }
    setIsExcelDropdownOpen(false);
  };



  // Status kelengkapan per langkah
  const stepStatus = useMemo(() => {
    const isStep1Complete = Boolean(selectedKelas && selectedKodeMapel);
    const isStep2Complete = bobot.bobot_formatif + bobot.bobot_sts + bobot.bobot_sas === 100;
    const isStep3Complete = dataNilai.length > 0 && dataNilai.some(s => (s.nilai_akhir || 0) > 0);
    const isStep4Complete = statusKirim.is_sent;

    return {
      step1: isStep1Complete,
      step2: isStep2Complete,
      step3: isStep3Complete,
      step4: isStep4Complete,
    };
  }, [selectedKelas, selectedKodeMapel, bobot, dataNilai, statusKirim]);

  // Grouping Hierarki Sidebar Ruang Guru
  const guruSidebarGroups: SidebarGroup[] = useMemo(() => [
    {
      title: "Penilaian Siswa",
      items: [
        {
          id: "mapel",
          label: "Nilai Mata Pelajaran",
          icon: BookOpen,
          badge: selectedKodeMapel ? `${selectedKodeMapel} (${selectedKelas})` : undefined,
          badgeColor: "bg-emerald-100 text-emerald-800",
          isActive: tipePenilaian === "mapel",
          onClick: () => {
            if (tipePenilaian !== "mapel" && confirmIfDirty()) setTipePenilaian("mapel");
          },
        },
        {
          id: "ekskul",
          label: "Nilai Ekstrakurikuler",
          icon: Trophy,
          badge: selectedNamaEkskul ? `${selectedNamaEkskul}` : undefined,
          badgeColor: "bg-teal-100 text-teal-800",
          isActive: tipePenilaian === "ekskul",
          onClick: () => {
            if (tipePenilaian !== "ekskul" && confirmIfDirty()) setTipePenilaian("ekskul");
          },
        },
      ],
    },
    {
      title: "Target & Kriteria",
      items: [
        {
          id: "kktp",
          label: isEffectiveLocked ? "Lihat KKTP & TP (Terkunci)" : "Kriteria KKTP & TP",
          icon: Target,
          badge: "KMA 1503",
          badgeColor: "bg-amber-100 text-amber-800",
          onClick: handleOpenKKTPModal,
        },
        {
          id: "bobot",
          label: isEffectiveLocked ? "Bobot Penilaian (Terkunci)" : "Atur Bobot Penilaian",
          icon: Sliders,
          badge: `${bobot.bobot_formatif}/${bobot.bobot_sts}/${bobot.bobot_sas}%`,
          onClick: () => {
            if (isEffectiveLocked) {
              setNotification({
                type: "error",
                message: "Bobot terkunci karena nilai sedang dikunci/terkirim ke Wali Kelas.",
              });
              return;
            }
            setIsBobotOpen(true);
          },
        },
      ],
    },
    {
      title: "Berkas & Impor",
      items: [
        {
          id: "import_excel",
          label: isEffectiveLocked ? "Impor Excel (Terkunci)" : "Impor Nilai Excel / RDM",
          icon: Upload,
          badge: isEffectiveLocked ? "Terkunci" : "Otomatis",
          badgeColor: isEffectiveLocked ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800",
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
          label: "Riwayat & Urungkan Impor",
          icon: History,
          onClick: () => setIsHistoryModalOpen(true),
        },
        {
          id: "template_rdm",
          label: "Unduh Template Excel / RDM",
          icon: FileSpreadsheet,
          onClick: () => {
            if (confirmIfDirty()) {
              setTipePenilaian("mapel");
              setActiveStep(1);
            }
          },
        },
      ],
    },
    {
      title: "Profil & Bantuan",
      items: [
        {
          id: "profil_guru",
          label: "Profil & Kata Sandi",
          icon: UserCog,
          onClick: () => (onOpenProfile ? onOpenProfile() : setIsProfileModalOpen(true)),
        },
        {
          id: "panduan_guru",
          label: "Panduan Pengisian Rapor",
          icon: HelpCircle,
          onClick: () => (onOpenWelcome ? onOpenWelcome() : setIsWelcomeOpen(true)),
        },
      ],
    },
  ], [selectedKodeMapel, selectedKelas, tipePenilaian, selectedNamaEkskul, bobot, isEffectiveLocked, onOpenProfile, onOpenWelcome]);

  const guruFooterActions = useMemo(() => [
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
  ], [onSwitchToWali, onLogout]);

  return (
    <div className="flex w-full min-h-[calc(100vh-4rem)] sm:min-h-[calc(100vh-4.5rem)]">
      {/* SIDEBAR RUANG GURU */}
      <DashboardSidebar
        roleTitle="RUANG GURU"
        config={config}
        currentUser={currentUser}
        groups={guruSidebarGroups}
        isMobileOpen={Boolean(isMobileSidebarOpen)}
        onCloseMobile={onCloseMobileSidebar || (() => {})}
        footerActions={guruFooterActions}
        activePeriodLabel={activePeriodLabel}
      />

      {/* WORKSPACE AREA GURU */}
      <div className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 space-y-5 overflow-x-hidden">
        {/* Top Banner Info Guru — Modern Clean Style */}
      <div className="card-retro bg-white p-5 sm:p-6 border border-slate-200 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-slate-50 p-1.5 border border-slate-200 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
            <img
              src={config.id === "mts" ? "/logo-mts.png" : "/logo-ma.png"}
              alt={config.id === "mts" ? "Logo MTs" : "Logo MA"}
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                Pendidik &bull; {config.jenjang}
              </span>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-700 text-white shadow-2xs">
                <Lock className="w-3.5 h-3.5" />
                <span>Sesi: {activeMapelObj?.nama || selectedKodeMapel} (Kelas {selectedKelas})</span>
              </div>
              <button
                type="button"
                onClick={() => setIsSessionModalOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 hover:text-emerald-950 underline cursor-pointer"
                title="Ganti Mapel atau Kelas untuk mengunci sesi lain"
              >
                Ganti Mapel / Kelas
              </button>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {currentUser.nama_user}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              {config.nama_madrasah} &bull; Sesi: {activeMapelObj?.nama} (Kelas {selectedKelas}) &bull;{" "}
              {hasOfficialAssignments
                ? `Tugas Resmi (${availableMapelKelas.length} Rombel)`
                : "Akses Seluruh Rombel"}
            </p>
          </div>
        </div>

        {/* Action: Panduan, Profil & Switch to Wali */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => (onOpenWelcome ? onOpenWelcome() : setIsWelcomeOpen(true))}
            className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-200"
            title="Panduan Petunjuk Penggunaan Aplikasi Step-by-Step"
          >
            <HelpCircle className="w-4 h-4 text-amber-700" />
            <span>Panduan Penggunaan</span>
          </button>

          <button
            type="button"
            onClick={() => (onOpenProfile ? onOpenProfile() : setIsProfileModalOpen(true))}
            className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
            title="Ubah Biodata & Kata Sandi Guru"
          >
            <UserCog className="w-4 h-4 text-slate-600" />
            <span>Profil &amp; Sandi</span>
          </button>

          {onSwitchToWali && (
            <button
              onClick={onSwitchToWali}
              className="btn-secondary px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100 shadow-2xs transition"
              title="Pindah ke Halaman Pengelolaan Wali Kelas"
            >
              <UserCheck className="w-4 h-4 text-teal-700" />
              <span>Buka Ruang Wali Kelas</span>
            </button>
          )}
        </div>
      </div>

      {/* Banner Pemberitahuan Kelengkapan Email & Nomor WhatsApp Guru */}
      {(!currentUser.email?.trim() || !currentUser.no_wa?.trim()) && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-amber-950 uppercase">
                Pemberitahuan: Lengkapi Alamat Email & Nomor WhatsApp Anda
              </h4>
              <p className="text-xs text-amber-900 font-normal leading-relaxed mt-0.5">
                Bapak/Ibu belum melengkapi {!currentUser.email?.trim() ? <strong>Email</strong> : ""}{!currentUser.email?.trim() && !currentUser.no_wa?.trim() ? " dan " : ""}{!currentUser.no_wa?.trim() ? <strong>Nomor WhatsApp</strong> : ""}. Lengkapi data ini agar Anda dapat login memakai Email atau WhatsApp.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (onOpenProfile ? onOpenProfile() : setIsProfileModalOpen(true))}
            className="btn-secondary bg-white hover:bg-amber-100 text-amber-950 px-3.5 py-1.5 text-xs font-semibold shrink-0 border-amber-300 shadow-sm"
          >
            Isi Sekarang &rarr;
          </button>
        </div>
      )}

      {/* Nav Tabs Alur Pengisian Nilai (Mata Pelajaran vs Ekstrakurikuler) */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
        <button
          onClick={() => {
            if (tipePenilaian !== "mapel" && confirmIfDirty()) {
              setTipePenilaian("mapel");
            }
          }}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition flex items-center gap-2 ${
            tipePenilaian === "mapel"
              ? "bg-white text-emerald-700 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>1. Nilai Mata Pelajaran (Intrakurikuler)</span>
        </button>

        <button
          onClick={() => {
            if (tipePenilaian !== "ekskul" && confirmIfDirty()) {
              setTipePenilaian("ekskul");
            }
          }}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition flex items-center gap-2 ${
            tipePenilaian === "ekskul"
              ? "bg-white text-emerald-700 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>2. Nilai Ekstrakurikuler (Bakat &amp; Minat)</span>
        </button>
      </div>

      {/* ================= SECTION 1: NILAI MATA PELAJARAN ================= */}
      {tipePenilaian === "mapel" && (
        <div className="space-y-4">
          {/* STEPPER HORIZONTAL ALUR KERJA BERPANDU (4 LANGKAH INTUITIF) */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm sticky top-16 z-20">
            <div className="flex items-center justify-between gap-1 sm:gap-2 overflow-x-auto">
              {/* Step 1: Unduh Template */}
              <button
                type="button"
                onClick={() => handleSetStep(1)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition shrink-0 ${
                  activeStep === 1
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-sm"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  activeStep === 1 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                }`}>
                  1
                </span>
                <span>1. Unduh Template</span>
              </button>

              <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />

              {/* Step 2: Olah Nilai */}
              <button
                type="button"
                onClick={() => handleSetStep(2)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition shrink-0 ${
                  activeStep === 2
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-sm"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  activeStep === 2 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                }`}>
                  2
                </span>
                <span>2. Olah Nilai</span>
              </button>

              <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />

              {/* Step 3: Upload Nilai Lokal */}
              <button
                type="button"
                onClick={() => handleSetStep(3)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition shrink-0 ${
                  activeStep === 3
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-sm"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  activeStep === 3 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                }`}>
                  3
                </span>
                <span>3. Upload Nilai Lokal</span>
              </button>

              <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />

              {/* Step 4: Finalisasi / Simpan */}
              <button
                type="button"
                onClick={() => handleSetStep(4)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition shrink-0 ${
                  activeStep === 4
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-sm"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  activeStep === 4 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                }`}>
                  4
                </span>
                <span>4. Finalisasi &amp; Simpan</span>
              </button>
            </div>

            {/* Kalimat Petunjuk Kontekstual Sesuai Step */}
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 px-1">
              <div className="flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {activeStep === 1 && "Langkah 1 dari 4 — Unduh berkas template nilai Excel (Template Terintegrasi Satu Berkas atau Bertahap RDM Kemenag)."}
                  {activeStep === 2 && "Langkah 2 dari 4 — Olah nilai siswa secara langsung (Dual-grade Murni & Olahan, input Self Report, Simpan Bertahap)."}
                  {activeStep === 3 && "Langkah 3 dari 4 — Upload nilai lokal dari berkas Excel dengan pengecekan diff dan perlindungan Kunci Upload."}
                  {activeStep === 4 && "Langkah 4 dari 4 — Periksa ringkasan capaian kelas, atur Kunci Upload Template, dan kirim nilai ke Wali Kelas."}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {activeStep > 1 && (
                  <button
                    type="button"
                    onClick={() => handleSetStep(activeStep - 1)}
                    className="text-slate-500 hover:text-slate-800 font-semibold inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Kembali</span>
                  </button>
                )}
                {activeStep < 4 && (
                  <button
                    type="button"
                    onClick={() => handleSetStep(activeStep + 1)}
                    className="text-emerald-700 hover:text-emerald-900 font-semibold inline-flex items-center gap-1"
                  >
                    <span>Lanjut</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* PANEL KONTROL KELAS, MAPEL, BOBOT & EXCEL */}
          <div id="panel-pilih-kelas" className="card-retro p-4 sm:p-5 bg-white border border-slate-200 rounded-xl space-y-4 shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Selector Rombongan Belajar (Kelas) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    1. Rombel (Kelas):
                  </label>
                  <HelpTooltip
                    title="Rombongan Belajar"
                    content="Pilih kelas peserta didik yang nilainya akan Anda input atau perbarui."
                  />
                </div>
                <select
                  ref={kelasSelectRef}
                  value={selectedKelas}
                  onChange={e => {
                    if (confirmIfDirty()) setSelectedKelas(e.target.value);
                  }}
                  className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 shadow-sm focus:border-emerald-500 focus:bg-white focus:outline-none transition"
                >
                  {availableMapelKelas.map(k => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selector Mata Pelajaran (KMA 1503) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    2. Mata Pelajaran:
                  </label>
                  <HelpTooltip
                    title="Mata Pelajaran KMA 1503"
                    content="Mata pelajaran resmi berdasarkan kurikulum madrasah Kemenag RI."
                  />
                </div>
                <select
                  value={selectedKodeMapel}
                  onChange={e => {
                    if (confirmIfDirty()) setSelectedKodeMapel(e.target.value);
                  }}
                  className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none transition"
                >
                  {availableMapel.map(m => (
                    <option key={m.kode} value={m.kode}>
                      {m.nama} ({m.kode}) {m.kelompok ? `- Kel. ${m.kelompok}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Semester & Tahun Ajaran */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Semester &amp; Tahun:
                </label>
                <div className="flex items-center text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-700 shadow-sm">
                  <Calendar className="w-4 h-4 mr-1.5 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    {activePeriodLabel || `${semester === "1" ? "Gasal" : "Genap"} ${tahun}`}
                  </span>
                </div>
              </div>

              {/* Tombol Atur Bobot Penilaian (dinonaktifkan saat nilai terkunci) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Bobot Penilaian:
                  </label>
                  <HelpTooltip
                    title="Bobot Penilaian RDM"
                    content="Kombinasi persentase Formatif, Sumatif Tengah Semester (STS), dan Sumatif Akhir Semester (SAS). Wajib 100% (boleh 0% untuk komponen yang tidak digunakan)."
                  />
                </div>
                <button
                  type="button"
                  disabled={isEffectiveLocked}
                  onClick={() => {
                    if (!isEffectiveLocked) setIsBobotOpen(true);
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-semibold flex items-center justify-between shadow-sm transition group disabled:opacity-60 disabled:cursor-not-allowed"
                  title={
                    isEffectiveLocked
                      ? "Terkunci: Buka kunci nilai terlebih dahulu untuk mengubah bobot"
                      : "Klik untuk membuka dialog pengaturan bobot penilaian formatif, STS, dan SAS"
                  }
                >
                  <div className="flex items-center gap-1.5 truncate">
                    {isEffectiveLocked ? (
                      <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    ) : (
                      <Sliders className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    )}
                    <span className="truncate">F:{bobot.bobot_formatif}% STS:{bobot.bobot_sts}% SAS:{bobot.bobot_sas}%</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    isEffectiveLocked
                      ? "text-amber-900 bg-amber-100"
                      : "text-emerald-800 bg-emerald-100 group-hover:bg-emerald-200"
                  }`}>
                    {isEffectiveLocked ? "Terkunci" : "Atur"}
                  </span>
                </button>
              </div>
            </div>

            {/* Toolbar Terpadu: Status Nilai & Dropdown Menu Impor/Ekspor Excel */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              {/* Sisi Kiri: Status Kirim Nilai */}
              <div className="flex flex-wrap items-center gap-2.5">
                {statusKirim.is_sent ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 text-xs font-semibold border border-emerald-200">
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Nilai Terkirim ke Wali Kelas ({statusKirim.tanggal_kirim || "Terkonfirmasi"})</span>
                    </span>
                    <button
                      onClick={handleBatalKirim}
                      className="btn-secondary px-3 py-1 text-xs text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-300 flex items-center gap-1"
                      title="Batalkan kirim untuk membuka edit nilai"
                    >
                      <Unlock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Buka Kunci Nilai</span>
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Status Nilai: Masih berupa draf lokal (Belum dikirim ke Wali Kelas)</span>
                  </span>
                )}
              </div>

              {/* Sisi Kanan: Menu Tunggal "Impor & Ekspor Excel" */}
              <div ref={excelDropdownRef} className="relative inline-block text-left">
                <button
                  type="button"
                  onClick={() => setIsExcelDropdownOpen(prev => !prev)}
                  className="btn-secondary px-3.5 py-1.5 text-xs flex items-center gap-1.5 font-semibold text-slate-800"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>Impor &amp; Ekspor Excel</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                {isExcelDropdownOpen && (
                  <div className="origin-top-right absolute right-0 mt-2 w-72 rounded-xl shadow-lg bg-white border border-slate-200 divide-y divide-slate-100 z-50 animate-in fade-in zoom-in-95">
                    <div className="p-2">
                      <span className="block px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Unduh Template RDM Kemenag
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDownloadRdm("ph")}
                        className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                      >
                        <Download className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold text-slate-900">Template Nilai Harian (PH)</div>
                          <div className="text-[10px] text-slate-500">15 Sheet standar formatif RDM</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadRdm("sum")}
                        className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                      >
                        <Download className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold text-slate-900">Template Nilai Sumatif (LM)</div>
                          <div className="text-[10px] text-slate-500">9 Sheet sumatif KMA 1503</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadRdm("pts")}
                        className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                      >
                        <Download className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold text-slate-900">Template Tes Tengah Semester (PTS)</div>
                          <div className="text-[10px] text-slate-500">Sheet STS terisi otomatis</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadRdm("pas")}
                        className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                      >
                        <Download className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold text-slate-900">Template Tes Akhir Semester (PAS)</div>
                          <div className="text-[10px] text-slate-500">Sheet SAS terisi otomatis</div>
                        </div>
                      </button>
                    </div>

                    <div className="p-2">
                      <span className="block px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Template Excel Rapor Madrasah
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDownloadExcel(true)}
                        className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                      >
                        <Download className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold text-slate-900">Unduh Template Berisi Nilai Saat Ini</div>
                          <div className="text-[10px] text-slate-500">Nilai yang ada terisi, siap lanjutkan materi berikutnya</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadExcel(false)}
                        className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-50 flex items-start gap-2 text-slate-700"
                      >
                        <Download className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold text-slate-900">Unduh Template Kosong</div>
                          <div className="text-[10px] text-slate-500">Kolom nilai kosong, nama &amp; NIS siap pakai</div>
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
                              ? "Terkunci: Nilai sedang dikunci/terkirim ke wali kelas"
                              : "Penggabungan cerdas per-sel, pratinjau & bebas cemas"}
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
                          <div className="font-semibold text-slate-900">Riwayat Impor &amp; Urungkan (Undo)</div>
                          <div className="text-[10px] text-slate-500">Lihat sesi impor lalu atau urungkan perubahan</div>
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
                onClick={() => setNotification(null)}
                className="text-slate-400 hover:text-slate-700 font-bold ml-2"
              >
                ✕
              </button>
            </div>
          )}

          {/* STEP 1: UNDUH TEMPLATE */}
          {activeStep === 1 && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black">
                    1
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950">
                      Langkah 1: Unduh Berkas Template Penilaian
                    </h3>
                    <p className="text-xs text-emerald-800">
                      Pilih format template yang Anda butuhkan untuk mata pelajaran <strong>{activeMapelObj?.nama}</strong> (Kelas {selectedKelas}).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSetStep(2)}
                  className="btn-primary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <span>Lanjut ke Olah Nilai &rarr;</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Opsi A: Template Terintegrasi (All-in-One) */}
                <div className="card-retro p-5 bg-white border border-slate-200 rounded-xl space-y-3.5 shadow-sm">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">
                          Template Terintegrasi (All-In-One)
                        </h4>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Satu Berkas Lengkap
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Menampung seluruh komponen nilai dalam 1 lembar kerja: <strong>PH 1-4</strong> beserta kolom <strong>Self Report</strong>, <strong>STS (UTS)</strong>, <strong>SAS (UAS)</strong>, dan <strong>Catatan Mapel</strong>.
                  </p>
                  <div className="pt-2 flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadTerintegrasi(false)}
                      className="btn-secondary flex-1 py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh Format Kosong</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTerintegrasi(true)}
                      className="btn-primary flex-1 py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh Berisi Nilai</span>
                    </button>
                  </div>
                </div>

                {/* Opsi B: Template Bertahap (Modular RDM Kemenag) */}
                <div className="card-retro p-5 bg-white border border-slate-200 rounded-xl space-y-3.5 shadow-sm">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center">
                        <Layers className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">
                          Template Bertahap (Modular RDM)
                        </h4>
                        <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                          Alur Parsial RDM Kemenag
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Unduh file Excel terpisah untuk masing-masing fase penilaian sesuai standar resmi RDM Kemenag RI:
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleDownloadRdm("ph")}
                      className="btn-secondary py-1.5 px-2 text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <Download className="w-3 h-3 text-emerald-600" />
                      <span>1. Harian (PH)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadRdm("sum")}
                      className="btn-secondary py-1.5 px-2 text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <Download className="w-3 h-3 text-amber-600" />
                      <span>2. Sumatif (LM)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadRdm("pts")}
                      className="btn-secondary py-1.5 px-2 text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <Download className="w-3 h-3 text-blue-600" />
                      <span>3. Tes STS (PTS)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadRdm("pas")}
                      className="btn-secondary py-1.5 px-2 text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <Download className="w-3 h-3 text-purple-600" />
                      <span>4. Tes SAS (PAS)</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: OLAH NILAI */}
          {activeStep === 2 && (
            <div className="space-y-4">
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
                  if (!isEffectiveLocked) setIsBobotOpen(true);
                }}
              />

              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => handleSetStep(1)}
                  className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>&larr; Langkah 1: Unduh Template</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetStep(3)}
                    className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <span>Langkah 3: Upload Nilai Lokal</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetStep(4)}
                    className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <span>Langkah 4: Finalisasi &amp; Simpan &rarr;</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: UPLOAD NILAI LOKAL */}
          {activeStep === 3 && (
            <div className="card-retro p-6 bg-white border border-slate-200 rounded-xl space-y-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Langkah 3: Upload Nilai Lokal dari Berkas Excel
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unggah template Excel hasil olahan Anda. Sistem mendukung Template Terintegrasi dan Template Bertahap RDM.
                  </p>
                </div>
                {isEffectiveLocked && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{statusKirim.is_sent ? "Nilai Terkirim" : "Upload Dikunci"}</span>
                  </span>
                )}
              </div>

              {isEffectiveLocked ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-700" />
                    <span>{statusKirim.is_sent ? "Nilai Sudah Terkirim & Terkunci!" : "Upload Template Sedang Terkunci!"}</span>
                  </p>
                  <p>
                    Periode pengisian nilai untuk mapel <strong>{activeMapelObj?.nama}</strong> kelas <strong>{selectedKelas}</strong> sedang dikunci. Buka kunci di <strong>Langkah 4 (Finalisasi)</strong> jika ingin mengunggah perubahan.
                  </p>
                </div>
              ) : (
                <div className="p-8 border-2 border-dashed border-emerald-300 bg-emerald-50/20 rounded-2xl text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto shadow-xs">
                    <Upload className="w-7 h-7" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">
                    Mulai Unggah Berkas Excel Penilaian
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                    Klik tombol di bawah ini untuk membuka dialog impor pintar dengan pratinjau perbedaan (diff), perlindungan konflik, dan riwayat snapshot undo.
                  </p>
                  <div className="pt-2 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={isEffectiveLocked}
                      onClick={() => setIsImportModalOpen(true)}
                      className="btn-primary px-5 py-2.5 text-xs font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Buka Jendela Upload Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsHistoryModalOpen(true)}
                      className="btn-secondary px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <History className="w-4 h-4 text-slate-600" />
                      <span>Riwayat &amp; Undo</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleSetStep(2)}
                  className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>&larr; Kembali ke Olah Nilai</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetStep(4)}
                  className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                >
                  <span>Lanjut ke Finalisasi &amp; Simpan &rarr;</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: FINALISASI & SIMPAN */}
          {activeStep === 4 && (
            <div className="space-y-4">
              <div className="card-retro p-5 bg-white border border-slate-200 rounded-xl space-y-4 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Langkah 4: Finalisasi &amp; Pengesahan Nilai Rapor
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Periksa kelengkapan nilai siswa, amankan data dengan Kunci Upload, dan kirimkan ke Wali Kelas.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Standar KKM: {getStandardKKM(selectedKodeMapel, activeMapelObj?.nama)}
                  </span>
                </div>

                {/* 4 Kartu Statistik Ringkas */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <span className="text-[11px] font-semibold text-slate-500 block">Total Siswa</span>
                    <span className="text-xl font-black text-slate-900">{dataNilai.length}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                    <span className="text-[11px] font-semibold text-emerald-800 block">Siswa Terisi</span>
                    <span className="text-xl font-black text-emerald-950">
                      {dataNilai.filter(d => (d.nilai_akhir || 0) > 0).length} / {dataNilai.length}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-center">
                    <span className="text-[11px] font-semibold text-teal-800 block">Rata-Rata Olahan</span>
                    <span className="text-xl font-black text-teal-950">
                      {dataNilai.length > 0
                        ? Math.round(dataNilai.reduce((a, b) => a + (b.nilai_akhir || 0), 0) / (dataNilai.filter(d => (d.nilai_akhir || 0) > 0).length || 1))
                        : 0}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-center">
                    <span className="text-[11px] font-semibold text-purple-800 block">Rata-Rata Murni</span>
                    <span className="text-xl font-black text-purple-950">
                      {dataNilai.length > 0
                        ? Math.round(dataNilai.reduce((a, b) => a + (b.nilai_akhir_murni || 0), 0) / (dataNilai.filter(d => (d.nilai_akhir_murni || 0) > 0).length || 1))
                        : 0}
                    </span>
                  </div>
                </div>

                {/* Pengaturan Kunci Upload & Pengiriman ke Wali Kelas */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {/* Fitur Kunci Upload */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-slate-700" />
                        <h4 className="text-xs font-bold text-slate-900 uppercase">Kunci Upload Template</h4>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isUploadLockedState ? "bg-amber-100 text-amber-800 border border-amber-200" : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                      }`}>
                        {isUploadLockedState ? "TERKUNCI" : "TERBUKA"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Kunci upload template untuk mengamankan data setelah periode pengisian selesai agar tidak terjadi pengunggahan nilai susulan yang tidak disengaja.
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
                        <h4 className="text-xs font-bold text-slate-900 uppercase">Status Pengesahan Nilai</h4>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        statusKirim.is_sent ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-slate-200 text-slate-700"
                      }`}>
                        {statusKirim.is_sent ? "TERKIRIM KE WALI" : "DRAF GURU"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      {statusKirim.is_sent
                        ? `Nilai telah disahkan dan dikirim ke Wali Kelas pada ${statusKirim.tanggal_kirim || "hari ini"}.`
                        : "Kirimkan nilai akhir ini ke Wali Kelas agar dapat dimasukkan ke dalam pencetakan buku rapor."}
                    </p>
                    {statusKirim.is_sent ? (
                      <button
                        type="button"
                        onClick={handleBatalKirim}
                        className="w-full py-2 px-3 text-xs font-bold rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 flex items-center justify-center gap-1.5"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Batalkan Kirim (Buka Kunci Edit)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleKirimNilai()}
                        className="w-full btn-primary py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim Nilai ke Wali Kelas Sekarang</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleSetStep(2)}
                    className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>&larr; Kembali ke Olah Nilai</span>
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
              {/* Selector Rombongan Belajar (Kelas) */}
              <div>
                <label className="text-xs font-bold text-slate-800 uppercase block mb-1">
                  1. Rombel (Kelas):
                </label>
                <select
                  value={selectedKelas}
                  onChange={e => setSelectedKelas(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none"
                >
                  {sortedKelas.map(k => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selector Ekstrakurikuler */}
              <div>
                <label className="text-xs font-bold text-slate-800 uppercase block mb-1">
                  2. Jenis Ekstrakurikuler:
                </label>
                <select
                  value={selectedNamaEkskul}
                  onChange={e => setSelectedNamaEkskul(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none"
                >
                  {ekskulList.map(eks => (
                    <option key={eks} value={eks}>
                      {eks}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Tabel Nilai Ekskul */}
          <NilaiEkskulTable
            initialData={dataNilaiEkskul}
            onSave={handleSaveNilaiEkskul}
            isSaving={isSaving}
            kelas={selectedKelas}
            namaEkskul={selectedNamaEkskul}
          />
        </div>
      )}

      {/* MODAL PENGATURAN PROFIL & UBAH PASSWORD GURU (fallback lokal bila parent tidak menyediakan onOpenProfile) */}
      {!onOpenProfile && (
        <ProfilGuruModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          madrasahId={madrasahId}
          currentUser={currentUser}
          onUserUpdated={u => {
            if (onUserUpdated) onUserUpdated(u);
          }}
        />
      )}

      {/* MODAL WELCOME SCREEN & PANDUAN PENGGUNAAN APLIKASI STEP BY STEP (fallback lokal bila parent tidak menyediakan onOpenWelcome) */}
      {!onOpenWelcome && (
        <WelcomeGuruModal
          isOpen={isWelcomeOpen}
          onClose={() => setIsWelcomeOpen(false)}
          currentUser={currentUser}
          config={config}
          onOpenProfile={() => (onOpenProfile ? onOpenProfile() : setIsProfileModalOpen(true))}
        />
      )}

      {/* MODAL IMPOR NILAI INKREMENTAL */}
      <ImportNilaiModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSave={handleSaveImportedNilai}
        existingData={dataNilai}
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

      {/* MODAL RIWAYAT IMPOR & UNDO (terisolasi per tahun & semester, terproteksi lock) */}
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

      {/* MODAL KELOLA KRITERIA KKTP & TUJUAN PEMBELAJARAN (KMA 1503) */}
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

      {/* MODAL KELOLA BOBOT PENILAIAN FORMATIF, STS & SAS */}
      <KelolaBobotModal
        isOpen={isBobotOpen}
        onClose={() => setIsBobotOpen(false)}
        bobot={bobot}
        onSave={handleSaveBobotModal}
        madrasahId={madrasahId}
        kodeMapel={selectedKodeMapel}
        namaMapel={activeMapelObj?.nama || selectedKodeMapel}
        currentKelas={selectedKelas}
        allKelas={availableMapelKelas}
        tahun={tahun}
        semester={semester}
        readOnly={isEffectiveLocked}
      />

      {/* MODAL KUNCI SESI MAPEL & KELAS */}
      <SessionLockModal
        isOpen={isSessionModalOpen}
        onClose={() => setIsSessionModalOpen(false)}
        currentUser={currentUser}
        allKelas={availableMapelKelas}
        allMapel={availableMapel}
        currentKelas={selectedKelas}
        currentKodeMapel={selectedKodeMapel}
        onLockSession={handleLockSession}
        canDismiss={isSessionLocked}
      />
      </div>
    </div>
  );
}
