"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  MadrasahId,
  User,
  SchoolConfig,
  RaporWaliItem,
  NilaiP5RAItem,
  NilaiEkskulItem,
  LeggerResponse,
} from "@/types";
import {
  getRaporWaliByKelas,
  simpanRaporWaliBatch,
  getNilaiP5RA,
  saveNilaiP5RABatch,
  getNilaiEkskulByKelas,
  simpanNilaiEkskulBatch,
  getRekapKirimNilaiKelas,
  getMatriksNilaiMadrasah,
  getClassConnectedTeachers,
  getLeggerDataByKelas,
  invalidateQueryCache,
  sortRombelList,
  type ClassConnectedTeachersReport,
} from "@/lib/storage";
import { getTingkatFromKelas, isSameKelas } from "@/lib/grading";
import {
  JENIS_PRESTASI_OPTIONS,
  parsePrestasiList,
  serializePrestasiList,
  type PrestasiEntry,
} from "@/lib/prestasi";
import {
  buildWaliDraftKey,
  computeWaliFingerprint,
  areWaliBatchesEquivalent,
  saveLocalDraft,
  loadLocalDraft,
  clearLocalDraft,
  type LocalDraftEnvelope,
} from "@/lib/localDraft";
import { downloadExcelWali, parseExcelUpload } from "@/lib/excel/excelHandler";
import DashboardSidebar, { type SidebarGroup } from "@/components/layout/DashboardSidebar";
import RaporWaliTable, { type AutoSaveStatus } from "@/components/RaporWaliTable";
import CetakRaporModal from "@/components/CetakRaporModal";
import {
  Button,
  Badge,
  Card,
  CardHeader,
  ProgressBar,
  EmptyState,
  Toast,
  ConfirmDialog,
  Tabs,
  Breadcrumb,
  Stepper,
  type StepItem,
  type BadgeTone,
} from "@/components/ui";
import {
  ClipboardCheck,
  Award,
  Heart,
  CheckCircle2,
  Clock,
  FileText,
  Printer,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Save,
  FileSpreadsheet,
  Upload,
  Info,
  GraduationCap,
  Users,
  RefreshCw,
  AlertTriangle,
  Trophy,
  BellRing,
  Eye,
  BookOpen,
  Sparkles,
  Check,
  Loader2,
  Plus,
  Trash2,
  Search,
} from "lucide-react";

interface Props {
  madrasahId: MadrasahId;
  currentUser: User;
  config: SchoolConfig;
  allKelas: string[];
  allMapel: { kode: string; nama: string; kelompok?: string; kkm?: number }[];
  allEkskul: string[];
  tahun?: string;
  semester?: string;
  activePeriodLabel?: string;
  onOpenLegger: (kelas: string) => void;
  onOpenCetakRapor: (kelas: string) => void;
  onSwitchToGuru?: () => void;
  isMobileSidebarOpen?: boolean;
  onCloseMobileSidebar?: () => void;
}

interface MonitoringRow {
  kode: string;
  nama: string;
  kelompok: string;
  guru: string;
  is_sent: boolean;
  tanggal_kirim?: string;
  siswa_ternilai: number;
  total_siswa: number;
  status_progres: "lengkap" | "sebagian" | "kosong";
}

type WizardStepId = 1 | 2 | 3 | 4;
type SupportSubTab = "absensi" | "sikap" | "ekskul" | "catatan" | "prestasi";

interface ToastState {
  tone: BadgeTone;
  title: string;
  description?: string;
}

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  tone: "danger" | "warning" | "primary";
  onConfirm: () => void;
}

function safeNonNegNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function formatTopTenRank(rank?: number | null): string {
  const n = Number(rank);
  return Number.isFinite(n) && n >= 1 && n <= 10 ? String(Math.floor(n)) : "-";
}

function formatCurrentTime(): string {
  try {
    return new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

const VALID_KEPUTUSAN: RaporWaliItem["keputusan"][] = [
  "-",
  "Naik Kelas",
  "Tinggal Kelas",
  "Lulus",
  "Tidak Lulus",
];

function normalizeKeputusan(
  raw: string | undefined,
  isGenap: boolean,
  isTingkatAkhir: boolean
): RaporWaliItem["keputusan"] {
  if (!isGenap || !raw) return "-";
  const cleaned = raw.trim();
  const match = VALID_KEPUTUSAN.find(
    (k) => k.toLowerCase() === cleaned.toLowerCase()
  );
  if (!match) return "-";
  if (isTingkatAkhir && (match === "Naik Kelas" || match === "Tinggal Kelas")) {
    return "-";
  }
  if (!isTingkatAkhir && (match === "Lulus" || match === "Tidak Lulus")) {
    return "-";
  }
  return match;
}

const STEP_LABELS: Record<WizardStepId, string> = {
  1: "Pantau Kelengkapan",
  2: "Data Pendukung",
  3: "Pratinjau Rapor",
  4: "Cetak & Leger",
};

export default function WaliDashboard({
  madrasahId,
  currentUser,
  config,
  allKelas,
  allMapel,
  allEkskul,
  tahun: propTahun,
  semester: propSemester,
  activePeriodLabel,
  onOpenLegger,
  onOpenCetakRapor,
  isMobileSidebarOpen = false,
  onCloseMobileSidebar,
}: Props) {
  const sortedKelas = useMemo(() => sortRombelList(allKelas), [allKelas]);

  // Resolusi kelas binaan utama
  const preferredKelas = useMemo(() => {
    const raw = (currentUser.kelas_diampu || "").trim();
    if (raw && raw !== "-" && raw.toLowerCase() !== "semua") {
      const first = raw.split(",")[0].trim();
      const matched = sortedKelas.find((k) => isSameKelas(k, first));
      if (matched) return matched;
      if (first) return first;
    }
    return sortedKelas[0] || "";
  }, [currentUser.kelas_diampu, sortedKelas]);

  const selectableClasses = useMemo(() => {
    const isAdminOrKamad =
      currentUser.role === "admin" ||
      currentUser.role === "kamad" ||
      Boolean(currentUser.is_super_admin);
    const rawAssigned = (currentUser.kelas_diampu || "").trim();

    if (!isAdminOrKamad && rawAssigned && rawAssigned !== "-" && rawAssigned.toLowerCase() !== "semua") {
      const assignedTokens = rawAssigned
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      const matched = assignedTokens.map(
        (tok) => sortedKelas.find((k) => isSameKelas(k, tok)) || tok
      );
      if (matched.length > 0) return Array.from(new Set(matched));
    }

    if (sortedKelas.length > 0) return sortedKelas;
    return preferredKelas ? [preferredKelas] : [];
  }, [sortedKelas, preferredKelas, currentUser.role, currentUser.is_super_admin, currentUser.kelas_diampu]);

  const [activeKelas, setActiveKelas] = useState(preferredKelas);
  const [activeStep, setActiveStep] = useState<WizardStepId>(1);
  const [supportTab, setSupportTab] = useState<SupportSubTab>("absensi");

  const tahun = propTahun || "2026/2027";
  const semester = propSemester || "1";
  const isSemesterGenap = semester === "2";
  const tingkatKelas = getTingkatFromKelas(activeKelas);
  const isTingkatAkhir = tingkatKelas === 9 || tingkatKelas === 12;
  const periodDisplay =
    activePeriodLabel || `${semester === "1" ? "Gasal" : "Genap"} ${tahun}`;

  // Step 1: Monitoring
  const [rekapKirim, setRekapKirim] = useState<MonitoringRow[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [monitoringFilter, setMonitoringFilter] = useState<
    "all" | "incomplete" | "connected" | "unconnected"
  >("all");

  // Step 2: Data Pendukung
  const [dataWali, setDataWali] = useState<RaporWaliItem[]>([]);
  const [presensiReviewed, setPresensiReviewed] = useState(false);
  const [waliAutoSaveStatus, setWaliAutoSaveStatus] =
    useState<AutoSaveStatus>("idle");
  const [waliLastSavedAt, setWaliLastSavedAt] = useState<string | null>(null);
  const [waliSyncError, setWaliSyncError] = useState<string>("");
  const [recoverableWaliDraft, setRecoverableWaliDraft] = useState<{
    draft: LocalDraftEnvelope<RaporWaliItem>;
    hasServerChanged: boolean;
  } | null>(null);
  const waliServerFingerprintRef = useRef<string>("");
  const waliSyncInFlightRef = useRef<boolean>(false);
  const waliDraftKey = useMemo(
    () => (activeKelas ? buildWaliDraftKey(madrasahId, tahun, semester, activeKelas) : ""),
    [madrasahId, tahun, semester, activeKelas]
  );

  const [dataP5RA, setDataP5RA] = useState<NilaiP5RAItem[]>([]);
  const [p5raAutoSaveStatus, setP5raAutoSaveStatus] =
    useState<AutoSaveStatus>("idle");
  const p5raTableRef = useRef<HTMLTableElement | null>(null);
  const p5raTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [selectedEkskul, setSelectedEkskul] = useState(allEkskul[0] || "");
  const [dataEkskul, setDataEkskul] = useState<NilaiEkskulItem[]>([]);

  // Filter Sub-Tab Prestasi Santri (input khusus Wali Kelas -> tercetak di Rapor F4)
  const [prestasiSearch, setPrestasiSearch] = useState("");
  const [prestasiOnlyFilled, setPrestasiOnlyFilled] = useState(false);
  const prestasiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Step 3 & 4: Pratinjau & Cetak 1 Siswa
  const [previewStudentIndex, setPreviewStudentIndex] = useState(0);
  const [previewReviewed, setPreviewReviewed] = useState(false);
  const [selectedSinglePrintNis, setSelectedSinglePrintNis] = useState("");
  const [singleModalOpen, setSingleModalOpen] = useState(false);
  const [singleModalNis, setSingleModalNis] = useState<string | undefined>(
    undefined
  );

  // Global UI states
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);

  const showToast = useCallback(
    (tone: BadgeTone, title: string, description?: string) => {
      setToast({ tone, title, description });
    },
    []
  );

  useEffect(() => {
    return () => {
      if (p5raTimerRef.current) clearTimeout(p5raTimerRef.current);
    };
  }, []);

  // Sinkronkan activeKelas saat madrasahId / currentUser / daftar kelas berubah
  useEffect(() => {
    setActiveKelas((prev) => {
      if (prev && selectableClasses.some((k) => isSameKelas(k, prev))) {
        return selectableClasses.find((k) => isSameKelas(k, prev)) || prev;
      }
      return preferredKelas || selectableClasses[0] || "";
    });
  }, [madrasahId, currentUser.id, preferredKelas, selectableClasses]);

  // Sinkronkan selectedEkskul saat daftar ekskul berubah
  useEffect(() => {
    setSelectedEkskul((prev) => {
      if (prev && allEkskul.includes(prev)) return prev;
      return allEkskul[0] || "";
    });
  }, [allEkskul, madrasahId]);

  // Muat ulang data saat kelas / periode / madrasah berubah
  useEffect(() => {
    if (p5raTimerRef.current) {
      clearTimeout(p5raTimerRef.current);
      p5raTimerRef.current = null;
    }
    setPreviewReviewed(false);
    if (!activeKelas) {
      setRekapKirim([]);
      setDataWali([]);
      setDataP5RA([]);
      setDataEkskul([]);
      return;
    }

    const rekapRaw = getRekapKirimNilaiKelas(
      madrasahId,
      activeKelas,
      tahun,
      semester
    );
    const matriks = getMatriksNilaiMadrasah(madrasahId, tahun, semester);
    const kelasMatriks = matriks.list_kelas.find((k) =>
      isSameKelas(k.kelas, activeKelas)
    );
    const matriksByKode = new Map(
      (kelasMatriks?.details || []).map((d) => [d.kode_mapel.toLowerCase(), d])
    );

    const rows: MonitoringRow[] = rekapRaw.map((item) => {
      const mDetail = matriksByKode.get(item.mapel.kode_mapel.toLowerCase());
      return {
        kode: item.mapel.kode_mapel,
        nama: item.mapel.nama_mapel,
        kelompok: item.mapel.kelompok || "B",
        guru: item.guru_nama,
        is_sent: item.is_sent,
        tanggal_kirim: item.tanggal_kirim,
        siswa_ternilai: mDetail?.siswa_ternilai ?? 0,
        total_siswa: mDetail?.total_siswa ?? kelasMatriks?.total_siswa ?? 0,
        status_progres: mDetail?.status ?? (item.is_sent ? "lengkap" : "kosong"),
      };
    });
    setRekapKirim(rows);

    const rw = getRaporWaliByKelas(madrasahId, tahun, semester, activeKelas);
    setDataWali(rw);
    const serverFp = computeWaliFingerprint(rw);
    waliServerFingerprintRef.current = serverFp;
    const hasAnyWaliData = rw.some(
      (r) =>
        r.sakit > 0 ||
        r.izin > 0 ||
        r.tanpa_keterangan > 0 ||
        Boolean(r.catatan_wali?.trim()) ||
        (r.keputusan && r.keputusan !== "-")
    );
    setPresensiReviewed(hasAnyWaliData);
    setWaliAutoSaveStatus("idle");
    setWaliLastSavedAt(null);
    setWaliSyncError("");

    const dKey = buildWaliDraftKey(madrasahId, tahun, semester, activeKelas);
    const savedDraft = loadLocalDraft<RaporWaliItem>(dKey);
    if (savedDraft && savedDraft.syncState !== "synced") {
      if (areWaliBatchesEquivalent(savedDraft.items, rw)) {
        clearLocalDraft(dKey);
        setRecoverableWaliDraft(null);
      } else {
        setRecoverableWaliDraft({
          draft: savedDraft,
          hasServerChanged:
            Boolean(savedDraft.baseFingerprint) && savedDraft.baseFingerprint !== serverFp,
        });
      }
    } else {
      setRecoverableWaliDraft(null);
    }

    const p5 = getNilaiP5RA(madrasahId, activeKelas, tahun, semester);
    setDataP5RA(p5);
    setP5raAutoSaveStatus("idle");

    setPreviewStudentIndex(0);
    setSelectedSinglePrintNis(rw[0]?.nis || "");
  }, [madrasahId, activeKelas, tahun, semester, allMapel, refreshTick]);

  // Muat data Ekskul secara terpisah
  useEffect(() => {
    if (!activeKelas || !selectedEkskul) {
      setDataEkskul([]);
      return;
    }
    const eks = getNilaiEkskulByKelas(
      madrasahId,
      tahun,
      semester,
      activeKelas,
      selectedEkskul
    );
    setDataEkskul(eks);
  }, [madrasahId, activeKelas, tahun, semester, selectedEkskul]);

  // Laporan keterhubungan guru pengampu
  const connectedTeachersReport =
    useMemo<ClassConnectedTeachersReport | null>(() => {
      if (!activeKelas) return null;
      return getClassConnectedTeachers(madrasahId, activeKelas, tahun, semester);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [madrasahId, activeKelas, tahun, semester, refreshTick]);

  // Data Leger kelas (untuk Pratinjau, Prestasi Top-10, dan Cetak 1 Siswa)
  const leggerData = useMemo<LeggerResponse | null>(() => {
    if (!activeKelas) return null;
    return getLeggerDataByKelas(madrasahId, tahun, semester, activeKelas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, activeKelas, tahun, semester, refreshTick, waliLastSavedAt]);

  const leggerStudents = useMemo(
    () => (leggerData?.success && Array.isArray(leggerData.siswa) ? leggerData.siswa : []),
    [leggerData]
  );

  // Pratinjau Peringkat Kelas (khusus Top 1–10; di luar 10 besar ditampilkan "-")
  const classRankingPreview = useMemo(() => {
    return [...leggerStudents]
      .filter(
        (s) =>
          Number.isFinite(Number(s.averageScore)) && Number(s.averageScore) > 0
      )
      .sort((a, b) => {
        const ra = Number(a.ranking);
        const rb = Number(b.ranking);
        const aTop = Number.isFinite(ra) && ra >= 1 && ra <= 10;
        const bTop = Number.isFinite(rb) && rb >= 1 && rb <= 10;
        if (aTop && bTop) return ra - rb;
        if (aTop) return -1;
        if (bTop) return 1;
        return safeNonNegNum(b.averageScore) - safeNonNegNum(a.averageScore);
      });
  }, [leggerStudents]);

  const handleRefreshMonitoring = () => {
    invalidateQueryCache(madrasahId);
    setRefreshTick((t) => t + 1);
    showToast(
      "info",
      "Data kelas diperbarui",
      `Status nilai dan data Kelas ${activeKelas} telah disegarkan.`
    );
  };

  // Item mapel belum terkirim & pemisahan Draf Lengkap (nilai 100%, belum dikunci guru) vs belum lengkap
  const incompleteConnectedItems = useMemo(() => {
    const items = connectedTeachersReport?.items || [];
    return items.filter((item) => !item.is_sent);
  }, [connectedTeachersReport]);

  const drafLengkapItems = useMemo(
    () => incompleteConnectedItems.filter((item) => item.status === "lengkap"),
    [incompleteConnectedItems]
  );

  const trulyIncompleteItems = useMemo(
    () => incompleteConnectedItems.filter((item) => item.status !== "lengkap"),
    [incompleteConnectedItems]
  );

  const filteredConnectedItems = useMemo(() => {
    const items = connectedTeachersReport?.items || [];
    if (monitoringFilter === "incomplete") return items.filter((i) => !i.is_sent);
    if (monitoringFilter === "connected") return items.filter((i) => i.is_connected);
    if (monitoringFilter === "unconnected") return items.filter((i) => !i.is_connected);
    return items;
  }, [connectedTeachersReport, monitoringFilter]);

  // 1-klik "Ingatkan" / "Minta Finalisasi" guru mapel (buka WhatsApp jika ada nomor + salin pesan + Toast)
  const handleRemindTeacher = async (item: {
    nama_mapel: string;
    kode_mapel: string;
    siswa_ternilai: number;
    total_siswa: number;
    status?: string;
    teachers: { guru_nama: string; no_wa?: string }[];
  }) => {
    const primaryTeacher = item.teachers[0];
    const teacherName = primaryTeacher?.guru_nama || "Bapak/Ibu Guru Pengampu";
    const isDraftComplete =
      item.status === "lengkap" ||
      (safeNonNegNum(item.total_siswa) > 0 &&
        safeNonNegNum(item.siswa_ternilai) >= safeNonNegNum(item.total_siswa));
    const reminderText = isDraftComplete
      ? `Assalamu'alaikum ${teacherName}, nilai mata pelajaran ${item.nama_mapel} untuk Kelas ${activeKelas} (${periodDisplay}) sudah terisi 100% (${safeNonNegNum(item.siswa_ternilai)}/${safeNonNegNum(item.total_siswa)} siswa — status Draf Lengkap), namun belum difinalisasi. Mohon berkenan membuka Langkah 5 dan klik "Finalisasi & Kirim ke Wali Kelas" agar nilai terkunci aman sebelum rapor dicetak. Terima kasih.`
      : `Assalamu'alaikum ${teacherName}, mohon izin mengingatkan pengiriman nilai mata pelajaran ${item.nama_mapel} untuk Kelas ${activeKelas} (${periodDisplay}). Progres saat ini: ${safeNonNegNum(item.siswa_ternilai)}/${safeNonNegNum(item.total_siswa)} siswa. Terima kasih.`;

    let copied = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(reminderText);
        copied = true;
      }
    } catch {
      copied = false;
    }

    const waDigits = (primaryTeacher?.no_wa || "").replace(/\D/g, "");
    if (waDigits.length >= 9) {
      const intl = waDigits.startsWith("0") ? "62" + waDigits.slice(1) : waDigits;
      const waUrl = `https://wa.me/${intl}?text=${encodeURIComponent(reminderText)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      showToast(
        "success",
        `Pengingat dibuka untuk ${teacherName}`,
        copied
          ? `WhatsApp dibuka untuk mapel ${item.nama_mapel} dan pesan juga disalin.`
          : `WhatsApp dibuka untuk mapel ${item.nama_mapel} Kelas ${activeKelas}.`
      );
      return;
    }

    if (copied) {
      showToast(
        "info",
        `Pesan pengingat disalin (${item.nama_mapel})`,
        `Nomor WhatsApp ${teacherName} belum tercatat. Tempel pesan untuk dikirim secara manual.`
      );
    } else {
      showToast(
        "warning",
        `Nomor WhatsApp ${teacherName} belum tersedia`,
        `Hubungi guru pengampu mapel ${item.nama_mapel} untuk menyelesaikan pengiriman nilai.`
      );
    }
  };

  // Simpan draf lokal wali secara instan ke localStorage saat ada ketikan
  const handleWaliDraftChange = useCallback(
    (next: RaporWaliItem[]) => {
      setDataWali(next);
      setWaliAutoSaveStatus("local_saved");
      if (waliDraftKey && activeKelas) {
        saveLocalDraft<RaporWaliItem>({
          version: 1,
          kind: "wali",
          contextKey: waliDraftKey,
          madrasahId,
          tahun,
          semester,
          kelas: activeKelas,
          savedAt: new Date().toISOString(),
          baseFingerprint: waliServerFingerprintRef.current,
          syncState: "local_only",
          items: next,
        });
      }
    },
    [waliDraftKey, activeKelas, madrasahId, tahun, semester]
  );

  // Sanitasi & simpan Presensi/Catatan Wali (dirty-row diff + status sinkronisasi jujur)
  const persistWaliData = useCallback(
    async (source: RaporWaliItem[], silent = false) => {
      if (waliSyncInFlightRef.current) return;
      const sanitized: RaporWaliItem[] = source.map((row) => ({
        ...row,
        sakit: Math.max(0, Math.floor(Number(row.sakit) || 0)),
        izin: Math.max(0, Math.floor(Number(row.izin) || 0)),
        tanpa_keterangan: Math.max(
          0,
          Math.floor(Number(row.tanpa_keterangan) || 0)
        ),
        keputusan: isSemesterGenap
          ? normalizeKeputusan(row.keputusan, true, isTingkatAkhir)
          : "-",
      }));

      if (waliDraftKey && activeKelas) {
        saveLocalDraft<RaporWaliItem>({
          version: 1,
          kind: "wali",
          contextKey: waliDraftKey,
          madrasahId,
          tahun,
          semester,
          kelas: activeKelas,
          savedAt: new Date().toISOString(),
          baseFingerprint: waliServerFingerprintRef.current,
          syncState: "syncing",
          items: sanitized,
        });
      }

      waliSyncInFlightRef.current = true;
      if (!silent) setIsSaving(true);
      setWaliAutoSaveStatus("saving");

      try {
        const res = simpanRaporWaliBatch(madrasahId, tahun, semester, sanitized);
        if (!res.success) {
          setWaliAutoSaveStatus("pending_sync");
          setWaliSyncError(res.message);
          if (waliDraftKey && activeKelas) {
            saveLocalDraft<RaporWaliItem>({
              version: 1,
              kind: "wali",
              contextKey: waliDraftKey,
              madrasahId,
              tahun,
              semester,
              kelas: activeKelas,
              savedAt: new Date().toISOString(),
              baseFingerprint: waliServerFingerprintRef.current,
              syncState: "failed",
              lastSyncError: res.message,
              items: sanitized,
            });
          }
          showToast(
            "warning",
            "Menunggu sinkron ke server",
            `${res.message} Data tetap aman di draf lokal perangkat ini.`
          );
          return;
        }

        setDataWali(sanitized);
        setPresensiReviewed(true);

        const syncRes = res.syncPromise ? await res.syncPromise : { ok: true };
        if (!syncRes.ok) {
          const errMsg =
            syncRes.message ||
            "Koneksi internet terputus atau batas harian server tercapai.";
          setWaliAutoSaveStatus("pending_sync");
          setWaliSyncError(errMsg);
          if (waliDraftKey && activeKelas) {
            saveLocalDraft<RaporWaliItem>({
              version: 1,
              kind: "wali",
              contextKey: waliDraftKey,
              madrasahId,
              tahun,
              semester,
              kelas: activeKelas,
              savedAt: new Date().toISOString(),
              baseFingerprint: waliServerFingerprintRef.current,
              syncState: "failed",
              lastSyncError: errMsg,
              items: sanitized,
            });
          }
          if (!silent) {
            showToast(
              "warning",
              "Menunggu sinkron ke server",
              `${errMsg} Draf aman di perangkat — klik Kirim Ulang atau Ekspor Excel Cadangan.`
            );
          }
          return;
        }

        if (waliDraftKey) clearLocalDraft(waliDraftKey);
        waliServerFingerprintRef.current = computeWaliFingerprint(sanitized);
        setWaliSyncError("");
        setRecoverableWaliDraft(null);
        setWaliAutoSaveStatus("saved");
        setWaliLastSavedAt(formatCurrentTime());
        if (!silent) {
          showToast("success", "Data wali kelas tersimpan di server", res.message);
        }
      } finally {
        waliSyncInFlightRef.current = false;
        if (!silent) setIsSaving(false);
      }
    },
    [madrasahId, tahun, semester, activeKelas, waliDraftKey, isSemesterGenap, isTingkatAkhir, showToast]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOnline = () => {
      if (waliAutoSaveStatus === "pending_sync" && dataWali.length > 0 && !waliSyncInFlightRef.current) {
        void persistWaliData(dataWali, true);
      }
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [waliAutoSaveStatus, dataWali, persistWaliData]);

  // Unduh Template / Cadangan Excel Wali
  const handleDownloadExcelWali = async (overrideRows?: RaporWaliItem[]) => {
    const rowsToExport = overrideRows && overrideRows.length > 0 ? overrideRows : dataWali;
    if (!activeKelas || rowsToExport.length === 0) {
      showToast(
        "warning",
        "Data siswa belum tersedia",
        "Pilih kelas yang memiliki daftar peserta didik sebelum mengunduh template Excel."
      );
      return;
    }
    try {
      await downloadExcelWali(activeKelas, rowsToExport);
      showToast(
        "success",
        "Berkas Excel wali berhasil diunduh",
        `Data absensi & catatan Kelas ${activeKelas} tersimpan sebagai cadangan (.xlsx).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(
        "danger",
        "Gagal membuat template Excel",
        `${msg}. Coba muat ulang halaman lalu unduh kembali.`
      );
    }
  };

  // Unggah Excel Wali (dengan ConfirmDialog bila data sudah ada isian)
  const applyUploadedExcelWali = (
    imported: NonNullable<Awaited<ReturnType<typeof parseExcelUpload>>["dataWali"]>
  ) => {
    const byNis = new Map(
      imported.map((item) => [String(item.nis || "").trim(), item])
    );
    let matchedCount = 0;

    const next = dataWali.map((row) => {
      const found = byNis.get(row.nis.trim());
      if (!found) return row;
      matchedCount++;
      return {
        ...row,
        sakit: Math.max(0, Math.floor(Number(found.sakit) || 0)),
        izin: Math.max(0, Math.floor(Number(found.izin) || 0)),
        tanpa_keterangan: Math.max(
          0,
          Math.floor(Number(found.tanpa_keterangan) || 0)
        ),
        catatan_wali:
          found.catatan_wali !== undefined
            ? found.catatan_wali
            : row.catatan_wali,
        keputusan: isSemesterGenap
          ? normalizeKeputusan(found.keputusan, true, isTingkatAkhir)
          : row.keputusan,
      };
    });

    setDataWali(next);
    setWaliAutoSaveStatus("dirty");
    showToast(
      "success",
      `Berhasil memuat data Excel untuk ${matchedCount} siswa`,
      "Periksa hasil isian lalu klik tombol Simpan untuk menyimpan permanen."
    );
  };

  const handleUploadExcelWali = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const parsed = await parseExcelUpload(file, "wali");
      const imported = parsed.dataWali || [];
      if (imported.length === 0) {
        showToast(
          "danger",
          "Berkas Excel tidak memiliki data siswa yang valid",
          "Pastikan Anda menggunakan template Excel resmi dari tombol Unduh Excel tanpa mengubah kolom NIS."
        );
        return;
      }

      if (presensiReviewed) {
        setConfirmState({
          title: "Timpa data absensi dan catatan saat ini?",
          description: `Berkas "${file.name}" berisi ${imported.length} baris siswa dan akan menimpa isian absensi serta catatan wali Kelas ${activeKelas} yang sudah ada.`,
          confirmLabel: "Ya, Timpa Data",
          tone: "warning",
          onConfirm: () => {
            setConfirmState(null);
            applyUploadedExcelWali(imported);
          },
        });
      } else {
        applyUploadedExcelWali(imported);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(
        "danger",
        "Gagal membaca berkas Excel",
        `${msg}. Pastikan format berkas adalah .xlsx atau .xls yang valid.`
      );
    }
  };

  // Terapkan Keputusan Massal (dengan ConfirmDialog karena menimpa semua siswa)
  const requestBulkKeputusan = (val: RaporWaliItem["keputusan"]) => {
    if (!isSemesterGenap || dataWali.length === 0) return;
    setConfirmState({
      title: `Terapkan keputusan "${val}" ke seluruh kelas?`,
      description: `Keputusan untuk seluruh ${dataWali.length} peserta didik di Kelas ${activeKelas} akan diubah menjadi "${val}". Anda tetap dapat mengubah satu per satu sebelum menyimpan.`,
      confirmLabel: `Terapkan "${val}"`,
      tone: "primary",
      onConfirm: () => {
        setConfirmState(null);
        const next = dataWali.map((r) => ({ ...r, keputusan: val }));
        persistWaliData(next, false);
      },
    });
  };

  // Simpan P5RA / Sikap (KBC)
  const persistP5RA = useCallback(
    (source: NilaiP5RAItem[], silent = false) => {
      if (!silent) setIsSaving(true);
      setP5raAutoSaveStatus("saving");
      const res = saveNilaiP5RABatch(madrasahId, source, tahun, semester);
      if (!silent) setIsSaving(false);
      if (res.success) {
        setP5raAutoSaveStatus("saved");
        if (!silent) {
          showToast("success", "Data sikap (P5RA / KBC) tersimpan", res.message);
        }
      } else {
        setP5raAutoSaveStatus("error");
        showToast(
          "danger",
          "Gagal menyimpan data sikap",
          `${res.message} Silakan coba simpan kembali.`
        );
      }
    },
    [madrasahId, tahun, semester, showToast]
  );

  const handleP5RAChange = (next: NilaiP5RAItem[]) => {
    setDataP5RA(next);
    setP5raAutoSaveStatus("dirty");
    if (p5raTimerRef.current) clearTimeout(p5raTimerRef.current);
    p5raTimerRef.current = setTimeout(() => {
      persistP5RA(next, true);
    }, 1200);
  };

  const handleP5RAKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (
        e.currentTarget instanceof HTMLSelectElement &&
        (e.key === "ArrowDown" || e.key === "ArrowUp")
      ) {
        return;
      }
      e.preventDefault();
      const delta = e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey) ? -1 : 1;
      const targetRow = Math.max(0, Math.min(dataP5RA.length - 1, rowIdx + delta));
      const el = p5raTableRef.current?.querySelector<HTMLElement>(
        `[data-p5-row="${targetRow}"][data-p5-col="${colIdx}"]`
      );
      el?.focus();
    }
  };

  // Simpan Ekskul
  const handleSaveEkskul = (items?: NilaiEkskulItem[]) => {
    if (!selectedEkskul || !activeKelas) return;
    setIsSaving(true);
    const payload = items || dataEkskul;
    const res = simpanNilaiEkskulBatch(
      madrasahId,
      tahun,
      semester,
      selectedEkskul,
      payload,
      activeKelas
    );
    setIsSaving(false);
    if (res.success) {
      showToast("success", `Ekskul ${selectedEkskul} tersimpan`, res.message);
      const updated = getNilaiEkskulByKelas(
        madrasahId,
        tahun,
        semester,
        activeKelas,
        selectedEkskul
      );
      setDataEkskul(updated);
      setRefreshTick((t) => t + 1);
    } else {
      showToast(
        "danger",
        "Gagal menyimpan ekstrakurikuler",
        `${res.message} Periksa data lalu coba simpan kembali.`
      );
    }
  };

  // Tambahkan apresiasi prestasi ke Catatan Wali + kolom resmi Prestasi Santri di rapor
  const handleAppendPrestasiToCatatan = (
    nis: string,
    nama: string,
    rankLabel: string,
    avgScore: number
  ) => {
    const snippet = `Selamat atas capaian Peringkat ${rankLabel} kelas dengan rata-rata ${avgScore.toFixed(1)}. Pertahankan prestasi terbaikmu.`;
    const prestKet = `Peringkat ${rankLabel} Kelas ${activeKelas} (Rata-rata ${avgScore.toFixed(1)})`;
    const next = dataWali.map((r) => {
      if (r.nis !== nis) return r;
      const existingList = parsePrestasiList(r.prestasi);
      const alreadyInPrestasi = existingList.some((p) =>
        p.keterangan.toLowerCase().includes(`peringkat ${rankLabel}`.toLowerCase())
      );
      const updatedPrestasi = alreadyInPrestasi
        ? r.prestasi || ""
        : serializePrestasiList([
            ...existingList,
            { jenis: "Akademik", keterangan: prestKet },
          ]);
      const existingNote = (r.catatan_wali || "").trim();
      const updatedNote = existingNote.includes(`Peringkat ${rankLabel}`)
        ? existingNote
        : existingNote
        ? `${existingNote} ${snippet}`
        : snippet;
      return {
        ...r,
        prestasi: updatedPrestasi,
        catatan_wali: updatedNote,
      };
    });
    void persistWaliData(next, false);
    showToast(
      "success",
      `Prestasi Peringkat ${rankLabel} dicatat untuk ${nama}`,
      "Tersimpan di kolom Prestasi Santri dan Catatan Wali untuk cetakan rapor."
    );
  };

  // Kelola Prestasi Santri per siswa (auto-save ke draft lokal + D1)
  const schedulePrestasiSave = useCallback(
    (next: RaporWaliItem[]) => {
      setDataWali(next);
      setWaliAutoSaveStatus("dirty");
      if (waliDraftKey && activeKelas) {
        saveLocalDraft<RaporWaliItem>({
          version: 1,
          kind: "wali",
          contextKey: waliDraftKey,
          madrasahId,
          tahun,
          semester,
          kelas: activeKelas,
          savedAt: new Date().toISOString(),
          baseFingerprint: waliServerFingerprintRef.current,
          syncState: "local_only",
          items: next,
        });
      }
      if (prestasiTimerRef.current) clearTimeout(prestasiTimerRef.current);
      prestasiTimerRef.current = setTimeout(() => {
        void persistWaliData(next, true);
      }, 9000);
    },
    [waliDraftKey, activeKelas, madrasahId, tahun, semester, persistWaliData]
  );

  useEffect(() => {
    return () => {
      if (prestasiTimerRef.current) clearTimeout(prestasiTimerRef.current);
    };
  }, []);

  const handleUpdateStudentPrestasi = (nis: string, entries: PrestasiEntry[]) => {
    const serialized = serializePrestasiList(entries);
    const next = dataWali.map((r) =>
      r.nis === nis ? { ...r, prestasi: serialized } : r
    );
    schedulePrestasiSave(next);
  };

  const handleAddStudentPrestasi = (nis: string) => {
    const row = dataWali.find((r) => r.nis === nis);
    if (!row) return;
    const current = parsePrestasiList(row.prestasi);
    const nextEntries: PrestasiEntry[] = [
      ...current,
      { jenis: "Akademik", keterangan: "" },
    ];
    const next = dataWali.map((r) =>
      r.nis === nis ? { ...r, prestasi: JSON.stringify(nextEntries) } : r
    );
    setDataWali(next);
  };

  const handleRemoveStudentPrestasi = (nis: string, idxToRemove: number) => {
    const row = dataWali.find((r) => r.nis === nis);
    if (!row) return;
    const current = parsePrestasiList(row.prestasi);
    const remaining = current.filter((_, i) => i !== idxToRemove);
    handleUpdateStudentPrestasi(nis, remaining);
  };

  const handleRawPrestasiFieldChange = (
    nis: string,
    idx: number,
    field: keyof PrestasiEntry,
    value: string
  ) => {
    const row = dataWali.find((r) => r.nis === nis);
    if (!row) return;
    let current: PrestasiEntry[] = [];
    if (row.prestasi && row.prestasi.trim().startsWith("[")) {
      try {
        const parsed = JSON.parse(row.prestasi);
        if (Array.isArray(parsed)) {
          current = parsed.map((item) => ({
            jenis: typeof item?.jenis === "string" ? item.jenis : "Akademik",
            keterangan: typeof item?.keterangan === "string" ? item.keterangan : "",
          }));
        }
      } catch {
        current = parsePrestasiList(row.prestasi);
      }
    } else {
      current = parsePrestasiList(row.prestasi);
    }
    while (current.length <= idx) {
      current.push({ jenis: "Akademik", keterangan: "" });
    }
    current[idx] = { ...current[idx], [field]: value };
    const next = dataWali.map((r) =>
      r.nis === nis ? { ...r, prestasi: JSON.stringify(current) } : r
    );
    schedulePrestasiSave(next);
  };

  const getEditablePrestasiRows = (raw?: string): PrestasiEntry[] => {
    if (!raw || !raw.trim()) return [];
    if (raw.trim().startsWith("[")) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => ({
            jenis: typeof item?.jenis === "string" ? item.jenis : "Akademik",
            keterangan: typeof item?.keterangan === "string" ? item.keterangan : "",
          }));
        }
      } catch {
        // fallback below
      }
    }
    return parsePrestasiList(raw);
  };

  // Statistik kesiapan & penghambat per langkah
  const totalMapel = rekapKirim.length;
  const mapelTerkirim = rekapKirim.filter((r) => r.is_sent).length;
  const persenTerkirim =
    totalMapel > 0 ? Math.round((mapelTerkirim / totalMapel) * 100) : 0;
  const mapelBelumKirimCount = Math.max(0, totalMapel - mapelTerkirim);

  const catatanFilledCount = dataWali.filter((d) =>
    Boolean(d.catatan_wali?.trim())
  ).length;
  const catatanEmptyCount = Math.max(0, dataWali.length - catatanFilledCount);
  const prestasiFilledCount = dataWali.filter(
    (d) => parsePrestasiList(d.prestasi).length > 0
  ).length;
  const keputusanEmptyCount = isSemesterGenap
    ? dataWali.filter((d) => !d.keputusan || d.keputusan === "-").length
    : 0;

  const isMapelReady = totalMapel > 0 && mapelBelumKirimCount === 0;
  const isCatatanReady = dataWali.length > 0 && catatanEmptyCount === 0;
  const step2Blockers =
    (presensiReviewed ? 0 : dataWali.length > 0 ? 1 : 0) +
    (catatanEmptyCount > 0 ? 1 : 0) +
    (keputusanEmptyCount > 0 ? 1 : 0);
  const isStep2Ready = dataWali.length > 0 && step2Blockers === 0;

  // Siswa tanpa nilai sama sekali di Leger
  const studentsMissingGradesCount = useMemo(() => {
    if (leggerStudents.length === 0) return dataWali.length;
    return leggerStudents.filter(
      (s) => !Number.isFinite(Number(s.averageScore)) || Number(s.averageScore) <= 0
    ).length;
  }, [leggerStudents, dataWali.length]);

  const totalBlockers = mapelBelumKirimCount + step2Blockers;

  // Definisi 4 Langkah Wizard Stepper
  const wizardSteps: StepItem[] = [
    {
      id: 1,
      label: STEP_LABELS[1],
      status: activeStep === 1 ? "current" : isMapelReady ? "done" : "pending",
    },
    {
      id: 2,
      label: STEP_LABELS[2],
      status: activeStep === 2 ? "current" : isStep2Ready ? "done" : "pending",
    },
    {
      id: 3,
      label: STEP_LABELS[3],
      status: activeStep === 3 ? "current" : previewReviewed ? "done" : "pending",
    },
    {
      id: 4,
      label: STEP_LABELS[4],
      status: activeStep === 4 ? "current" : "pending",
    },
  ];

  // Siswa aktif untuk Step 3 (Pratinjau Rapor)
  const previewStudentList = useMemo(() => {
    if (leggerStudents.length > 0) return leggerStudents;
    return dataWali.map((w) => ({
      nis: w.nis,
      nama: w.nama_siswa,
      scores: {} as Record<string, number>,
      mapelDetails: {},
      totalScore: 0,
      averageScore: 0,
      ranking: 0,
      ekskul: [] as { nama: string; nilai: string; materi: string }[],
      sakit: w.sakit,
      izin: w.izin,
      alpha: w.tanpa_keterangan,
      catatan: w.catatan_wali,
      keputusan: w.keputusan,
    }));
  }, [leggerStudents, dataWali]);

  const clampedPreviewIdx = Math.max(
    0,
    Math.min(Math.max(0, previewStudentList.length - 1), previewStudentIndex)
  );
  const selectedPreviewStudent = previewStudentList[clampedPreviewIdx] || null;
  const selectedPreviewWaliRow = useMemo(
    () =>
      selectedPreviewStudent
        ? dataWali.find((w) => w.nis === selectedPreviewStudent.nis) || null
        : null,
    [dataWali, selectedPreviewStudent]
  );

  // Daftar kekurangan spesifik untuk siswa yang sedang dipratinjau di Step 3
  const selectedStudentWarnings = useMemo(() => {
    if (!selectedPreviewStudent) return [];
    const warnings: string[] = [];
    const expectedMapels = leggerData?.mapel || [];
    const missingMapels = expectedMapels.filter((m) => {
      const score = selectedPreviewStudent.scores?.[m.kode_mapel];
      return !Number.isFinite(Number(score)) || Number(score) <= 0;
    });
    if (missingMapels.length > 0) {
      const sample = missingMapels
        .slice(0, 3)
        .map((m) => m.nama_mapel)
        .join(", ");
      warnings.push(
        `${missingMapels.length} mata pelajaran belum memiliki nilai (${sample}${
          missingMapels.length > 3 ? `, +${missingMapels.length - 3} lainnya` : ""
        }).`
      );
    }
    const catatanVal =
      selectedPreviewWaliRow?.catatan_wali ??
      selectedPreviewStudent.catatan ??
      "";
    if (!catatanVal.trim()) {
      warnings.push("Catatan Wali Kelas belum diisi untuk siswa ini.");
    }
    const kepVal =
      selectedPreviewWaliRow?.keputusan ??
      selectedPreviewStudent.keputusan ??
      "-";
    if (isSemesterGenap && (!kepVal || kepVal === "-")) {
      warnings.push(
        `Keputusan ${isTingkatAkhir ? "kelulusan" : "kenaikan kelas"} Semester Genap belum ditetapkan.`
      );
    }
    return warnings;
  }, [
    selectedPreviewStudent,
    selectedPreviewWaliRow,
    leggerData,
    isSemesterGenap,
    isTingkatAkhir,
  ]);

  const waliSidebarGroups: SidebarGroup[] = useMemo(
    () => [
      {
        title: "Tugas Wali Kelas",
        items: [
          {
            id: "wali_step_1",
            label: "Pantau Kelengkapan",
            icon: ClipboardCheck,
            badge: `${mapelTerkirim}/${totalMapel}`,
            badgeTone: isMapelReady ? "success" : "warning",
            isActive: activeStep === 1,
            onClick: () => setActiveStep(1),
          },
          {
            id: "wali_step_2",
            label: "Data Pendukung Rapor",
            icon: FileText,
            badge: isStep2Ready ? "Lengkap" : `${step2Blockers} Perlu Cek`,
            badgeTone: isStep2Ready ? "success" : "warning",
            isActive: activeStep === 2,
            onClick: () => setActiveStep(2),
          },
          {
            id: "wali_step_3",
            label: "Pratinjau Rapor Siswa",
            icon: Eye,
            badge: previewReviewed ? "Ditinjau" : `${previewStudentList.length}`,
            badgeTone: previewReviewed ? "success" : "neutral",
            isActive: activeStep === 3,
            onClick: () => setActiveStep(3),
          },
          {
            id: "wali_step_4",
            label: "Cetak Rapor & Leger",
            icon: Printer,
            badge: totalBlockers === 0 ? "Siap" : `${totalBlockers} Perlu Cek`,
            badgeTone: totalBlockers === 0 ? "success" : "warning",
            isActive: activeStep === 4,
            onClick: () => setActiveStep(4),
          },
        ],
      },
      {
        title: "Isian Data Pendukung",
        items: [
          {
            id: "wali_sub_absensi",
            label: "Absensi & Kehadiran",
            icon: Calendar,
            isActive: activeStep === 2 && supportTab === "absensi",
            onClick: () => {
              setActiveStep(2);
              setSupportTab("absensi");
            },
          },
          {
            id: "wali_sub_sikap",
            label: "Sikap & Karakter",
            icon: Heart,
            isActive: activeStep === 2 && supportTab === "sikap",
            onClick: () => {
              setActiveStep(2);
              setSupportTab("sikap");
            },
          },
          {
            id: "wali_sub_ekskul",
            label: "Ringkasan Ekstrakurikuler",
            icon: Award,
            badge: "Baca-Saja",
            badgeTone: "neutral",
            isActive: activeStep === 2 && supportTab === "ekskul",
            onClick: () => {
              setActiveStep(2);
              setSupportTab("ekskul");
            },
          },
          {
            id: "wali_sub_catatan",
            label: "Catatan Wali Kelas",
            icon: BookOpen,
            badge: `${catatanFilledCount}/${dataWali.length}`,
            badgeTone: catatanFilledCount === dataWali.length && dataWali.length > 0 ? "success" : "neutral",
            isActive: activeStep === 2 && supportTab === "catatan",
            onClick: () => {
              setActiveStep(2);
              setSupportTab("catatan");
            },
          },
          {
            id: "wali_sub_prestasi",
            label: "Prestasi Santri",
            icon: Trophy,
            badge: `${prestasiFilledCount}/${dataWali.length}`,
            badgeTone: prestasiFilledCount > 0 ? "success" : "neutral",
            isActive: activeStep === 2 && supportTab === "prestasi",
            onClick: () => {
              setActiveStep(2);
              setSupportTab("prestasi");
            },
          },
        ],
      },
    ],
    [
      activeStep,
      supportTab,
      mapelTerkirim,
      totalMapel,
      isMapelReady,
      isStep2Ready,
      step2Blockers,
      previewReviewed,
      previewStudentList.length,
      totalBlockers,
      catatanFilledCount,
      prestasiFilledCount,
      dataWali.length,
    ]
  );

  const openSingleStudentModal = (nis?: string) => {
    if (!activeKelas) return;
    setPreviewReviewed(true);
    setSingleModalNis(nis || selectedPreviewStudent?.nis || dataWali[0]?.nis);
    setSingleModalOpen(true);
  };

  return (
    <div className="flex w-full min-h-[calc(100vh-4rem)] bg-[var(--mcm-bg)]">
      <DashboardSidebar
        roleTitle="Ruang Wali Kelas"
        roleSubtitle={activeKelas ? `Kelas ${activeKelas}` : "Pilih Kelas Binaan"}
        workspaceTone="wali"
        tourId="wali-sidebar"
        config={config}
        currentUser={currentUser}
        groups={waliSidebarGroups}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={onCloseMobileSidebar || (() => {})}
        activePeriodLabel={periodDisplay}
      />

      <div className="flex-1 min-w-0 max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
      {/* 1. Breadcrumb & Contextual Class Header (Ringkas, tanpa duplikasi nama pengguna / banner madrasah) */}
      <div className="space-y-2.5">
        <Breadcrumb
          items={[
            { label: "Ruang Wali Kelas" },
            { label: activeKelas ? `Kelas ${activeKelas}` : "Pilih Kelas" },
            { label: STEP_LABELS[activeStep] },
          ]}
        />

        <div data-tour="wali-header" className="rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] px-4 py-3 shadow-[var(--mcm-shadow-xs)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2">
              <label
                htmlFor="wali-class-selector"
                className="text-[13px] font-semibold text-[var(--mcm-text-secondary)] whitespace-nowrap"
              >
                Kelas Binaan:
              </label>
              <select
                id="wali-class-selector"
                value={activeKelas}
                onChange={(e) => setActiveKelas(e.target.value)}
                className="min-h-[44px] sm:min-h-[38px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-cream)] text-[14px] font-semibold text-[var(--mcm-primary)] focus:outline-none focus:border-[var(--mcm-primary)] cursor-pointer"
              >
                {selectableClasses.length === 0 ? (
                  <option value="">Belum ada kelas</option>
                ) : (
                  selectableClasses.map((k) => (
                    <option key={k} value={k}>
                      Kelas {k}
                      {preferredKelas &&
                      isSameKelas(k, preferredKelas) &&
                      currentUser.kelas_diampu &&
                      currentUser.kelas_diampu !== "-" &&
                      currentUser.kelas_diampu !== "Semua"
                        ? " (Binaan)"
                        : ""}
                    </option>
                  ))
                )}
              </select>
            </div>

            <Badge
              tone="info"
              icon={<Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            >
              {periodDisplay}
            </Badge>

            <Badge kind="count" tone="neutral">
              {dataWali.length} Siswa
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRefreshMonitoring}
              leftIcon={<RefreshCw className="w-4 h-4" />}
            >
              Segarkan Data
            </Button>
          </div>
        </div>
      </div>

      {/* Global Toast */}
      {toast && (
        <Toast
          tone={toast.tone}
          title={toast.title}
          description={toast.description}
          onClose={() => setToast(null)}
        />
      )}

      {/* 2. 4-Step Wizard (Compact Stepper tunggal; detail navigasi ada di Sidebar Ruang Wali) */}
      <div data-tour="wali-stepper">
        <Stepper
          steps={wizardSteps}
          onStepClick={(id) => setActiveStep(Number(id) as WizardStepId)}
          ariaLabel="Tahapan penyelesaian rapor wali kelas"
        />
      </div>

      {/* =================================================================== */}
      {/* STEP 1: PANTAU KELENGKAPAN                                          */}
      {/* =================================================================== */}
      {activeStep === 1 && (
        <div className="space-y-4">
          {/* Featured Progress Overview + Daftar Mapel Belum Lengkap dengan 1-Klik Ingatkan */}
          <Card variant="featured" className="space-y-4">
            <CardHeader
              title={`Progres Kelengkapan Nilai Kelas ${activeKelas || "-"}`}
              description="Pantau pengiriman nilai dari seluruh guru mata pelajaran dan kirim pengingat 1-klik bagi yang belum selesai."
              action={
                <Badge tone={isMapelReady ? "success" : "warning"}>
                  {isMapelReady
                    ? "Semua Mapel Terkirim"
                    : `${mapelBelumKirimCount} Mapel Belum Kirim`}
                </Badge>
              }
            />

            <ProgressBar
              value={persenTerkirim}
              label="Total Pengiriman Nilai Mata Pelajaran"
              detail={`${mapelTerkirim} / ${totalMapel} mapel (${persenTerkirim}%)`}
              tone={
                persenTerkirim === 100
                  ? "success"
                  : persenTerkirim > 0
                  ? "primary"
                  : "neutral"
              }
            />

            {connectedTeachersReport && (
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--mcm-text-secondary)] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[var(--mcm-primary)]" aria-hidden="true" />
                  <strong>{connectedTeachersReport.unique_teachers.length}</strong> Guru Terhubung
                </span>
                <span>&bull;</span>
                <span>
                  <strong>
                    {connectedTeachersReport.mapel_terhubung}/
                    {connectedTeachersReport.total_mapel}
                  </strong>{" "}
                  Mapel Terampu
                </span>
                {connectedTeachersReport.mapel_belum_terhubung > 0 && (
                  <>
                    <span>&bull;</span>
                    <span className="text-[var(--mcm-warning-text)] font-semibold">
                      {connectedTeachersReport.mapel_belum_terhubung} mapel belum ada guru
                    </span>
                  </>
                )}
              </div>
            )}

            {/* Daftar Cepat Mapel Belum Lengkap + 1-Klik "Ingatkan" */}
            {incompleteConnectedItems.length > 0 ? (
              <div className="rounded-[var(--mcm-radius-md)] border border-[var(--mcm-warning-border)] bg-[var(--mcm-warning-bg)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--mcm-warning-text)]">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Daftar Mata Pelajaran Belum Terkirim ({incompleteConnectedItems.length})
                    </span>
                  </div>
                  <span className="text-[12px] text-[var(--mcm-warning-text)]/90">
                    Klik &ldquo;Ingatkan&rdquo; untuk mengirim pesan WA atau menyalin pengingat
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {incompleteConnectedItems.slice(0, 6).map((item) => {
                    const teacherNames =
                      item.teachers.length > 0
                        ? item.teachers.map((t) => t.guru_nama).join(", ")
                        : "Belum ada guru terhubung";

                      return (
                      <div
                        key={item.kode_mapel}
                        className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] px-3 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-[13px] font-semibold text-[var(--mcm-text)] truncate">
                              {item.nama_mapel}
                            </p>
                            {item.status === "lengkap" && (
                              <Badge tone="info" className="whitespace-nowrap">
                                Draf Lengkap
                              </Badge>
                            )}
                          </div>
                          <p className="text-[12px] text-[var(--mcm-text-muted)] truncate tabular-nums">
                            {teacherNames} &bull; {safeNonNegNum(item.siswa_ternilai)}/
                            {safeNonNegNum(item.total_siswa)} siswa
                            {item.status === "lengkap" ? " (menunggu finalisasi guru)" : ""}
                          </p>
                        </div>
                        {item.teachers.length > 0 ? (
                          <Button
                            variant="cream"
                            size="sm"
                            onClick={() => handleRemindTeacher(item)}
                            leftIcon={<BellRing className="w-3.5 h-3.5" />}
                            className="shrink-0 whitespace-nowrap"
                          >
                            {item.status === "lengkap" ? "Minta Finalisasi" : "Ingatkan"}
                          </Button>
                        ) : (
                          <span className="text-[11px] font-medium text-[var(--mcm-text-muted)] shrink-0">
                            Belum diatur Admin
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {incompleteConnectedItems.length > 6 && (
                  <p className="text-[12px] text-[var(--mcm-text-muted)]">
                    Menampilkan 6 dari {incompleteConnectedItems.length} mapel belum lengkap. Lihat tabel di bawah untuk daftar lengkap.
                  </p>
                )}
              </div>
            ) : totalMapel > 0 ? (
              <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-success-border)] bg-[var(--mcm-success-bg)] px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-semibold text-[var(--mcm-success-text)]">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Seluruh {totalMapel} mata pelajaran telah dikirim oleh guru pengampu. Anda dapat melanjutkan ke Data Pendukung.
                </span>
              </div>
            ) : null}
          </Card>

          {/* Tabel Lengkap Status Mapel */}
          <Card className="space-y-4">
            <CardHeader
              title="Rincian Kelengkapan per Mata Pelajaran"
              description={`Status keterhubungan guru, progres penilaian siswa, dan waktu kirim Kelas ${activeKelas || "-"}.`}
            />

            {connectedTeachersReport && (
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    {
                      id: "all",
                      label: `Semua (${connectedTeachersReport.total_mapel})`,
                    },
                    {
                      id: "incomplete",
                      label: `Belum Kirim (${incompleteConnectedItems.length})`,
                    },
                    {
                      id: "connected",
                      label: `Ada Guru (${connectedTeachersReport.mapel_terhubung})`,
                    },
                    {
                      id: "unconnected",
                      label: `Belum Ada Guru (${connectedTeachersReport.mapel_belum_terhubung})`,
                    },
                  ] as const
                ).map((f) => (
                  <Button
                    key={f.id}
                    variant={monitoringFilter === f.id ? "cream" : "secondary"}
                    size="sm"
                    onClick={() => setMonitoringFilter(f.id)}
                  >
                    {f.label}
                  </Button>
                ))}
              </div>
            )}

            {/* Penjelasan Singkat Perbedaan Status Draf Lengkap vs Terkirim */}
            <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] px-3.5 py-2.5 text-[12px] text-[var(--mcm-text-secondary)] space-y-1">
              <div className="font-semibold text-[var(--mcm-text)] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[var(--mcm-primary)] shrink-0" aria-hidden="true" />
                <span>Perbedaan Status &ldquo;Draf Lengkap&rdquo; vs &ldquo;Terkirim&rdquo;:</span>
              </div>
              <p className="leading-relaxed">
                <strong className="text-[var(--mcm-info-text)]">Draf Lengkap</strong> berarti nilai seluruh siswa sudah 100% terisi dan sudah muncul di pratinjau Cetak Rapor, <strong>tetapi guru belum menekan Finalisasi &amp; Kirim</strong> sehingga nilai masih bisa berubah.{" "}
                <strong className="text-[var(--mcm-success-text)]">Terkirim</strong> berarti nilai sudah final &amp; <strong>dikunci</strong> guru — <strong>pastikan semua mapel berstatus Terkirim sebelum cetak rapor resmi</strong>.
              </p>
            </div>

            {filteredConnectedItems.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="w-5 h-5" />}
                title="Tidak ada mata pelajaran pada filter ini"
                description="Ubah filter di atas atau pastikan mata pelajaran telah diatur untuk jenjang ini."
              />
            ) : (
              <div
                role="region"
                aria-label={`Tabel kelengkapan nilai mapel Kelas ${activeKelas}`}
                tabIndex={0}
                className="w-full overflow-x-auto rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] custom-scrollbar"
              >
                <table className="w-full text-[13px] text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
                      <th className="py-3 px-3 w-12 text-center font-semibold">No</th>
                      <th className="py-3 px-3 min-w-[180px] font-semibold">
                        Mata Pelajaran
                      </th>
                      <th className="py-3 px-3 min-w-[190px] font-semibold">
                        Guru Pengampu
                      </th>
                      <th className="py-3 px-3 min-w-[150px] font-semibold">
                        Progres Siswa
                      </th>
                      <th className="py-3 px-3 text-center min-w-[152px] font-semibold">
                        Status
                      </th>
                      <th className="py-3 px-3 text-center min-w-[144px] font-semibold">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--mcm-border)] tabular-nums">
                    {filteredConnectedItems.map((row, idx) => (
                      <tr
                        key={row.kode_mapel}
                        className="hover:bg-[var(--mcm-cream)]/50 transition-colors"
                      >
                        <td className="py-2.5 px-3 text-center text-[var(--mcm-text-muted)]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[var(--mcm-text)]">
                            {row.nama_mapel}
                          </div>
                          <div className="text-[12px] text-[var(--mcm-text-muted)]">
                            Kel. {row.kelompok} &bull; {row.kode_mapel}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          {row.is_connected ? (
                            <div className="space-y-0.5">
                              {row.teachers.map((t) => (
                                <div
                                  key={t.guru_id}
                                  className="font-medium text-[var(--mcm-text)]"
                                >
                                  {t.guru_nama}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <Badge tone="warning">Belum Ada Guru</Badge>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <ProgressBar
                            size="sm"
                            value={safeNonNegNum(row.percent)}
                            detail={`${safeNonNegNum(row.siswa_ternilai)}/${safeNonNegNum(row.total_siswa)} (${safeNonNegNum(row.percent)}%)`}
                            tone={
                              safeNonNegNum(row.percent) === 100
                                ? "success"
                                : safeNonNegNum(row.percent) > 0
                                ? "warning"
                                : "neutral"
                            }
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {row.is_sent ? (
                            <Badge tone="success" className="whitespace-nowrap">Terkirim</Badge>
                          ) : row.status === "lengkap" ? (
                            <div
                              className="inline-flex flex-col items-center gap-0.5"
                              title="Nilai sudah 100% terisi dan tampil di pratinjau rapor, namun belum dikunci guru. Klik Minta Finalisasi agar guru menekan Kirim ke Wali Kelas."
                            >
                              <Badge tone="info" className="whitespace-nowrap">Draf Lengkap</Badge>
                              <span className="text-[10px] font-medium text-[var(--mcm-text-muted)] whitespace-nowrap">
                                Belum dikunci guru
                              </span>
                            </div>
                          ) : row.status === "sebagian" ? (
                            <Badge tone="warning" className="whitespace-nowrap">Sebagian</Badge>
                          ) : (
                            <Badge tone="neutral" className="whitespace-nowrap">Belum Mulai</Badge>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {row.is_sent ? (
                            <span className="text-[12px] text-[var(--mcm-text-muted)]">
                              {row.tanggal_kirim || "Selesai"}
                            </span>
                          ) : row.teachers.length > 0 ? (
                            <Button
                              variant="cream"
                              size="sm"
                              onClick={() => handleRemindTeacher(row)}
                              leftIcon={<BellRing className="w-3.5 h-3.5" />}
                              className="whitespace-nowrap"
                            >
                              {row.status === "lengkap" ? "Minta Finalisasi" : "Ingatkan"}
                            </Button>
                          ) : (
                            <span className="text-[11px] text-[var(--mcm-text-muted)]">
                              Belum diatur Admin
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Footer Navigasi Step 1 */}
          <div className="flex justify-end">
            <Button
              variant="primary"
              size="md"
              onClick={() => setActiveStep(2)}
              rightIcon={<ChevronRight className="w-4 h-4" />}
            >
              Lanjut ke Data Pendukung
            </Button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 2: DATA PENDUKUNG (5 SUB-TAB)                                  */}
      {/* =================================================================== */}
      {activeStep === 2 && (
        <div className="space-y-4">
          {/* Banner Pemulihan Draf Lokal Wali Kelas (jika ada draf belum tersinkron) */}
          {recoverableWaliDraft && (
            <div
              role="region"
              aria-label="Pemulihan draf lokal wali kelas"
              className="rounded-[var(--mcm-radius-md)] border border-[var(--mcm-warning-border)] bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] p-3.5 space-y-2.5 text-[12px]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-bold">
                    Draf Lokal Absensi &amp; Catatan Wali Ditemukan (
                    {new Date(recoverableWaliDraft.draft.savedAt).toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    ) — Belum Tersinkron ke Server
                  </p>
                  <p className="opacity-90 leading-relaxed">
                    {recoverableWaliDraft.hasServerChanged
                      ? "Data di server juga telah diperbarui. Unduh cadangan Excel dulu sebelum memulihkan agar tidak menimpa data yang lebih baru."
                      : "Perubahan absensi/catatan Anda sebelumnya tersimpan aman di perangkat ini saat koneksi/server terganggu."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const restored = recoverableWaliDraft.draft.items;
                    setDataWali(restored);
                    setRecoverableWaliDraft(null);
                    void persistWaliData(restored, false);
                  }}
                >
                  Pulihkan Draf &amp; Kirim Ulang
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleDownloadExcelWali(recoverableWaliDraft.draft.items)}
                >
                  Ekspor Draf ke Excel
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (waliDraftKey) clearLocalDraft(waliDraftKey);
                    setRecoverableWaliDraft(null);
                  }}
                >
                  Gunakan Data Server (Buang Draf)
                </Button>
              </div>
            </div>
          )}

          <Tabs
            ariaLabel="Sub-bagian data pendukung rapor"
            activeId={supportTab}
            onChange={(id) => setSupportTab(id as SupportSubTab)}
            items={[
              {
                id: "absensi",
                label: "Absensi",
                icon: <ClipboardCheck className="w-4 h-4" />,
                badge: presensiReviewed ? "✓" : dataWali.length,
                badgeTone: presensiReviewed ? "success" : "warning",
              },
              {
                id: "sikap",
                label: "Sikap",
                icon: <Heart className="w-4 h-4" />,
                badge: dataP5RA.length,
                badgeTone: "neutral",
              },
              {
                id: "ekskul",
                label: "Ekskul",
                icon: <Award className="w-4 h-4" />,
                badge: allEkskul.length,
                badgeTone: "neutral",
              },
              {
                id: "catatan",
                label: "Catatan Wali",
                icon: <FileText className="w-4 h-4" />,
                badge: `${catatanFilledCount}/${dataWali.length}`,
                badgeTone: isCatatanReady ? "success" : "warning",
              },
              {
                id: "prestasi",
                label: "Prestasi Santri",
                icon: <Trophy className="w-4 h-4" />,
                badge: `${prestasiFilledCount}/${dataWali.length}`,
                badgeTone: prestasiFilledCount > 0 ? "success" : "neutral",
              },
            ]}
          />

          {/* SUB-TAB 1: ABSENSI */}
          {supportTab === "absensi" && (
            <Card className="space-y-4">
              <CardHeader
                title={`Rekap Absensi Siswa Kelas ${activeKelas || "-"}`}
                description="Masukkan akumulasi hari Sakit (S), Izin (I), dan Alpha (A). Perubahan tersimpan otomatis setelah berhenti mengetik."
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleDownloadExcelWali()}
                      leftIcon={<FileSpreadsheet className="w-4 h-4" />}
                    >
                      Unduh Excel
                    </Button>
                    <label className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3 text-[13px] gap-1.5 font-semibold rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] border border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)] cursor-pointer transition-colors">
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>Unggah Excel</span>
                      <input
                        type="file"
                        accept=".xlsx,.xls"
                        onChange={handleUploadExcelWali}
                        className="hidden"
                      />
                    </label>
                  </div>
                }
              />

              <RaporWaliTable
                mode="absensi"
                initialData={dataWali}
                kelas={activeKelas}
                semester={semester}
                isSaving={isSaving}
                autoSaveStatus={waliAutoSaveStatus}
                lastSavedAt={waliLastSavedAt}
                syncErrorMessage={waliSyncError}
                onChangeData={handleWaliDraftChange}
                onAutoSave={(next) => void persistWaliData(next, true)}
                onSave={(next) => void persistWaliData(next, false)}
                onRetrySync={(next) => void persistWaliData(next, false)}
                onExportBackup={(rows) => void handleDownloadExcelWali(rows)}
                onToast={showToast}
              />
            </Card>
          )}

          {/* SUB-TAB 2: SIKAP (P5RA / KBC) */}
          {supportTab === "sikap" && (
            <Card className="space-y-4">
              <CardHeader
                title="Penilaian Sikap & Kokurikuler P5RA (KBC)"
                description={`Dimensi Panca Cinta sesuai KMA 1503/2025 untuk periode ${periodDisplay}.`}
                action={
                  <div className="flex items-center gap-2">
                    {p5raAutoSaveStatus === "saving" ? (
                      <Badge
                        tone="info"
                        icon={<Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      >
                        Menyimpan...
                      </Badge>
                    ) : p5raAutoSaveStatus === "saved" ? (
                      <Badge tone="success">Tersimpan otomatis</Badge>
                    ) : p5raAutoSaveStatus === "dirty" ? (
                      <Badge tone="warning">Belum disimpan</Badge>
                    ) : null}
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => persistP5RA(dataP5RA, false)}
                      loading={isSaving}
                      leftIcon={<Save className="w-4 h-4" />}
                    >
                      Simpan Sikap
                    </Button>
                  </div>
                }
              />

              {dataP5RA.length === 0 ? (
                <EmptyState
                  icon={<Heart className="w-5 h-5" />}
                  title={`Belum ada data sikap untuk Kelas ${activeKelas || "-"}`}
                  description="Daftar siswa untuk penilaian P5RA/KBC akan muncul otomatis setelah data siswa kelas tersedia."
                />
              ) : (
                <div
                  role="region"
                  aria-label={`Tabel sikap P5RA Kelas ${activeKelas}`}
                  tabIndex={0}
                  className="w-full overflow-x-auto max-h-[60vh] overflow-y-auto rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] custom-scrollbar"
                >
                  <table
                    ref={p5raTableRef}
                    className="w-full text-[13px] text-left border-collapse"
                  >
                    <thead>
                      <tr className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
                        <th className="sticky top-0 left-0 z-20 bg-[var(--mcm-surface-muted)] py-3 px-3 min-w-[170px] font-semibold border-r border-[var(--mcm-border)]">
                          Nama Siswa
                        </th>
                        <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 w-24 text-center font-semibold">
                          NIS
                        </th>
                        <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 min-w-[180px] font-semibold">
                          Tema Projek
                        </th>
                        <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 min-w-[180px] font-semibold">
                          Dimensi Panca Cinta
                        </th>
                        <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 w-40 text-center font-semibold">
                          Predikat
                        </th>
                        <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 min-w-[240px] font-semibold">
                          Catatan Deskripsi
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--mcm-border)] tabular-nums">
                      {dataP5RA.map((row, rowIdx) => (
                        <tr
                          key={row.nis}
                          className="hover:bg-[var(--mcm-cream)]/50 transition-colors"
                        >
                          <td className="sticky left-0 z-10 bg-[var(--mcm-surface)] py-2.5 px-3 font-semibold text-[var(--mcm-text)] border-r border-[var(--mcm-border)]">
                            {row.nama_siswa}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-[12px] text-[var(--mcm-text-muted)]">
                            {row.nis}
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              data-p5-row={rowIdx}
                              data-p5-col={0}
                              onKeyDown={(e) => handleP5RAKeyDown(e, rowIdx, 0)}
                              value={row.tema}
                              onChange={(e) =>
                                handleP5RAChange(
                                  dataP5RA.map((p) =>
                                    p.nis === row.nis
                                      ? { ...p, tema: e.target.value }
                                      : p
                                  )
                                )
                              }
                              className="w-full min-h-[44px] sm:min-h-[38px] text-[13px] px-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                            />
                          </td>
                          <td className="p-1.5">
                            <select
                              data-p5-row={rowIdx}
                              data-p5-col={1}
                              onKeyDown={(e) => handleP5RAKeyDown(e, rowIdx, 1)}
                              value={row.dimensi}
                              onChange={(e) =>
                                handleP5RAChange(
                                  dataP5RA.map((p) =>
                                    p.nis === row.nis
                                      ? {
                                          ...p,
                                          dimensi:
                                            e.target.value as NilaiP5RAItem["dimensi"],
                                        }
                                      : p
                                  )
                                )
                              }
                              className="w-full min-h-[44px] sm:min-h-[38px] text-[13px] px-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] font-medium focus:outline-none focus:border-[var(--mcm-primary)]"
                            >
                              <option value="Cinta Allah & Rasul">
                                Cinta Allah &amp; Rasul
                              </option>
                              <option value="Cinta Ilmu">Cinta Ilmu</option>
                              <option value="Cinta Lingkungan">
                                Cinta Lingkungan
                              </option>
                              <option value="Cinta Sesama">Cinta Sesama</option>
                              <option value="Cinta Tanah Air">
                                Cinta Tanah Air
                              </option>
                            </select>
                          </td>
                          <td className="p-1.5">
                            <select
                              data-p5-row={rowIdx}
                              data-p5-col={2}
                              onKeyDown={(e) => handleP5RAKeyDown(e, rowIdx, 2)}
                              value={row.predikat}
                              onChange={(e) =>
                                handleP5RAChange(
                                  dataP5RA.map((p) =>
                                    p.nis === row.nis
                                      ? {
                                          ...p,
                                          predikat:
                                            e.target.value as NilaiP5RAItem["predikat"],
                                        }
                                      : p
                                  )
                                )
                              }
                              className="w-full min-h-[44px] sm:min-h-[38px] text-[13px] px-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] text-[var(--mcm-text)] font-semibold focus:outline-none focus:border-[var(--mcm-primary)]"
                            >
                              <option value="MB">MB (Mulai Berkembang)</option>
                              <option value="BSh">BSh (Sesuai Harapan)</option>
                              <option value="BSB">BSB (Sangat Baik)</option>
                              <option value="SAB">SAB (Sangat Amat Baik)</option>
                            </select>
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              data-p5-row={rowIdx}
                              data-p5-col={3}
                              onKeyDown={(e) => handleP5RAKeyDown(e, rowIdx, 3)}
                              value={row.deskripsi}
                              onChange={(e) =>
                                handleP5RAChange(
                                  dataP5RA.map((p) =>
                                    p.nis === row.nis
                                      ? { ...p, deskripsi: e.target.value }
                                      : p
                                  )
                                )
                              }
                              className="w-full min-h-[44px] sm:min-h-[38px] text-[13px] px-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* SUB-TAB 3: RINGKASAN EKSKUL (BACA-SAJA — DIISI PEMBINA EKSKUL DI RUANG GURU) */}
          {supportTab === "ekskul" && (
            <Card className="space-y-4">
              <CardHeader
                title="Ringkasan Nilai Ekstrakurikuler (Baca-Saja)"
                description={`Nilai ekstrakurikuler diisi oleh Guru Pembina yang ditunjuk Admin ${config.jenjang} melalui Ruang Guru. Data ini otomatis ikut tercetak di rapor siswa.`}
                action={
                  allEkskul.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="wali-ekskul-select"
                        className="text-[13px] font-semibold text-[var(--mcm-text-secondary)]"
                      >
                        Filter Ekskul:
                      </label>
                      <select
                        id="wali-ekskul-select"
                        value={selectedEkskul}
                        onChange={(e) => setSelectedEkskul(e.target.value)}
                        className="min-h-[44px] sm:min-h-[38px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-cream)] text-[13px] font-semibold text-[var(--mcm-primary)] focus:outline-none focus:border-[var(--mcm-primary)]"
                      >
                        {allEkskul.map((ek) => (
                          <option key={ek} value={ek}>
                            {ek}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null
                }
              />

              <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-info-border)] bg-[var(--mcm-info-bg)] px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-[var(--mcm-info-text)]">
                <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Mode Baca-Saja:</strong> Nilai ekstrakurikuler hanya diisi dan diubah oleh Pembina yang ditunjuk Admin {config.jenjang} di menu Mapel &amp; Ekskul. Wali Kelas bertugas memantau kelengkapannya sebelum cetak rapor.
                </span>
              </div>

              {allEkskul.length === 0 ? (
                <EmptyState
                  icon={<Award className="w-5 h-5" />}
                  title="Belum ada daftar ekstrakurikuler"
                  description="Admin Madrasah dapat menambahkan daftar ekstrakurikuler dan menunjuk pembina melalui menu Mapel & Ekskul."
                />
              ) : (() => {
                const gradedRows = dataEkskul.filter(
                  (row) => Boolean(row.predikat) || Boolean(row.keterangan?.trim())
                );
                if (gradedRows.length === 0) {
                  return (
                    <EmptyState
                      icon={<Award className="w-5 h-5" />}
                      title={`Belum ada nilai ${selectedEkskul} untuk Kelas ${activeKelas}`}
                      description="Pembina ekstrakurikuler yang ditunjuk Admin belum mengisi nilai peserta dari kelas ini."
                    />
                  );
                }
                return (
                  <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)]">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="bg-[var(--mcm-surface-muted)] border-b border-[var(--mcm-border)] text-[11px] uppercase tracking-wider text-[var(--mcm-text-muted)]">
                          <th className="py-2.5 px-3 w-12 text-center">No</th>
                          <th className="py-2.5 px-3">Nama Siswa</th>
                          <th className="py-2.5 px-3 w-36 text-center">Predikat</th>
                          <th className="py-2.5 px-3">Keterangan / Capaian</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--mcm-border)]">
                        {gradedRows.map((row, idx) => (
                          <tr key={row.nis || idx} className="hover:bg-[var(--mcm-cream)]/50 transition-colors">
                            <td className="py-2.5 px-3 text-center tabular-nums text-[var(--mcm-text-muted)]">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[var(--mcm-text)]">
                              <div>{row.nama_siswa}</div>
                              <div className="text-[11px] text-[var(--mcm-text-muted)] tabular-nums">
                                NIS {row.nis}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <Badge tone="success" hideDefaultIcon>
                                {row.predikat || "Baik"}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-[var(--mcm-text-secondary)]">
                              {row.keterangan || "-"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </Card>
          )}

          {/* SUB-TAB 4: CATATAN WALI */}
          {supportTab === "catatan" && (
            <Card className="space-y-4">
              <CardHeader
                title={`Catatan Wali Kelas & ${
                  isTingkatAkhir
                    ? "Keputusan Kelulusan"
                    : "Keputusan Kenaikan Kelas"
                }`}
                description="Gunakan pilihan kalimat cepat di bawah atau tempel langsung dari Excel. Perubahan tersimpan otomatis setelah Anda berhenti mengetik."
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    {isSemesterGenap && (
                      <Button
                        variant="cream"
                        size="sm"
                        onClick={() =>
                          requestBulkKeputusan(
                            isTingkatAkhir ? "Lulus" : "Naik Kelas"
                          )
                        }
                        leftIcon={<Check className="w-4 h-4" />}
                      >
                        Set Semua {isTingkatAkhir ? "Lulus" : "Naik Kelas"}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleDownloadExcelWali()}
                      leftIcon={<FileSpreadsheet className="w-4 h-4" />}
                    >
                      Unduh Excel
                    </Button>
                  </div>
                }
              />

              {!isSemesterGenap && (
                <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-info-border)] bg-[var(--mcm-info-bg)] px-3.5 py-2.5 flex items-start gap-2 text-[13px] text-[var(--mcm-info-text)]">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Periode aktif adalah <strong>Semester Gasal (1)</strong>. Kolom
                    Keputusan Kenaikan/Kelulusan hanya aktif dan dicetak pada{" "}
                    <strong>Semester Genap (2)</strong>.
                  </span>
                </div>
              )}

              <RaporWaliTable
                mode="catatan"
                initialData={dataWali}
                kelas={activeKelas}
                semester={semester}
                isSaving={isSaving}
                autoSaveStatus={waliAutoSaveStatus}
                lastSavedAt={waliLastSavedAt}
                syncErrorMessage={waliSyncError}
                onChangeData={handleWaliDraftChange}
                onAutoSave={(next) => void persistWaliData(next, true)}
                onSave={(next) => void persistWaliData(next, false)}
                onRetrySync={(next) => void persistWaliData(next, false)}
                onExportBackup={(rows) => void handleDownloadExcelWali(rows)}
                onToast={showToast}
              />
            </Card>
          )}

          {/* SUB-TAB 5: PRESTASI SANTRI (INPUT WALI KELAS -> CETAK RAPOR F4 + PERINGKAT 1–10) */}
          {supportTab === "prestasi" && (() => {
            const q = prestasiSearch.trim().toLowerCase();
            const filteredPrestasiRows = dataWali.filter((row) => {
              const hasFilled = parsePrestasiList(row.prestasi).length > 0;
              if (prestasiOnlyFilled && !hasFilled) return false;
              if (!q) return true;
              return (
                row.nama_siswa.toLowerCase().includes(q) ||
                row.nis.toLowerCase().includes(q) ||
                (row.prestasi || "").toLowerCase().includes(q)
              );
            });

            const handleSavePrestasiNow = () => {
              if (prestasiTimerRef.current) {
                clearTimeout(prestasiTimerRef.current);
                prestasiTimerRef.current = null;
              }
              const cleaned = dataWali.map((r) => ({
                ...r,
                prestasi: serializePrestasiList(getEditablePrestasiRows(r.prestasi)),
              }));
              void persistWaliData(cleaned, false);
            };

            return (
              <div className="space-y-4">
                <Card className="space-y-4">
                  <CardHeader
                    title={`Input Prestasi Santri — Kelas ${activeKelas || "-"}`}
                    description="Isi prestasi akademik maupun non-akademik santri. Data ini otomatis tercetak pada bagian Prestasi Santri di output rapor Folio/F4."
                    action={
                      <div className="flex flex-wrap items-center gap-2">
                        {waliAutoSaveStatus === "saving" && (
                          <Badge tone="info" icon={<Loader2 className="w-3.5 h-3.5 animate-spin" />}>
                            Menyimpan...
                          </Badge>
                        )}
                        {waliAutoSaveStatus === "dirty" && (
                          <Badge tone="warning" icon={<Clock className="w-3.5 h-3.5" />}>
                            Belum Disimpan
                          </Badge>
                        )}
                        {waliAutoSaveStatus === "pending_sync" && (
                          <Badge tone="warning" icon={<AlertTriangle className="w-3.5 h-3.5" />}>
                            Menunggu Sinkron
                          </Badge>
                        )}
                        {waliAutoSaveStatus === "saved" && (
                          <Badge tone="success" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                            Tersimpan{waliLastSavedAt ? ` ${waliLastSavedAt}` : ""}
                          </Badge>
                        )}
                        <Button
                          variant="primary"
                          size="sm"
                          loading={isSaving}
                          onClick={handleSavePrestasiNow}
                          leftIcon={<Save className="w-4 h-4" />}
                        >
                          Simpan Prestasi
                        </Button>
                      </div>
                    }
                  />

                  <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-info-border)] bg-[var(--mcm-info-bg)] px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-[var(--mcm-info-text)]">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Klik <strong>+ Tambah</strong> pada baris siswa untuk mencatat satu atau lebih prestasi (misalnya Juara 1 MTQ, Tahfidz Juz 30, atau Juara Futsal). Jika kosong, kolom rapor akan tampil tanda <strong>&ldquo;-&rdquo;</strong>.
                    </span>
                  </div>

                  {/* Pencarian & Filter */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search
                        className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-2.5"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={prestasiSearch}
                        onChange={(e) => setPrestasiSearch(e.target.value)}
                        placeholder="Cari nama siswa / NIS / prestasi..."
                        className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-[13px] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[12px]">
                      <button
                        type="button"
                        onClick={() => setPrestasiOnlyFilled(false)}
                        className={`px-3 py-1.5 rounded-full border font-semibold transition-colors cursor-pointer ${
                          !prestasiOnlyFilled
                            ? "bg-[var(--mcm-primary)] text-white border-[var(--mcm-primary)]"
                            : "bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] border-[var(--mcm-border)]"
                        }`}
                      >
                        Semua Siswa ({dataWali.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrestasiOnlyFilled(true)}
                        className={`px-3 py-1.5 rounded-full border font-semibold transition-colors cursor-pointer ${
                          prestasiOnlyFilled
                            ? "bg-[var(--mcm-primary)] text-white border-[var(--mcm-primary)]"
                            : "bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] border-[var(--mcm-border)]"
                        }`}
                      >
                        Ada Prestasi ({prestasiFilledCount})
                      </button>
                    </div>
                  </div>

                  {filteredPrestasiRows.length === 0 ? (
                    <EmptyState
                      icon={<Trophy className="w-5 h-5" />}
                      title={
                        dataWali.length === 0
                          ? "Belum ada data siswa di kelas ini"
                          : prestasiOnlyFilled
                          ? "Belum ada santri yang memiliki catatan prestasi"
                          : "Siswa tidak ditemukan"
                      }
                      description={
                        prestasiOnlyFilled
                          ? "Matikan filter 'Ada Prestasi' lalu klik '+ Tambah' pada baris siswa untuk mencatat prestasi."
                          : "Coba ubah kata kunci pencarian."
                      }
                    />
                  ) : (
                    <div
                      role="region"
                      aria-label={`Tabel input prestasi santri Kelas ${activeKelas}`}
                      tabIndex={0}
                      className="w-full overflow-x-auto max-h-[60vh] overflow-y-auto rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] custom-scrollbar"
                    >
                      <table className="w-full text-[13px] text-left border-collapse">
                        <thead>
                          <tr className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
                            <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 w-12 text-center font-semibold">
                              No
                            </th>
                            <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 min-w-[180px] font-semibold">
                              Nama Santri / NIS
                            </th>
                            <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 min-w-[380px] font-semibold">
                              Daftar Prestasi (Jenis &amp; Keterangan)
                            </th>
                            <th className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 w-32 text-center font-semibold">
                              Aksi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--mcm-border)]">
                          {filteredPrestasiRows.map((row, idx) => {
                            const entries = getEditablePrestasiRows(row.prestasi);
                            return (
                              <tr key={row.nis} className="align-top hover:bg-[var(--mcm-cream)]/40 transition-colors">
                                <td className="py-3 px-3 text-center font-mono text-[var(--mcm-text-muted)] tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-[var(--mcm-text)]">
                                    {row.nama_siswa}
                                  </div>
                                  <div className="text-[12px] font-mono text-[var(--mcm-text-muted)]">
                                    NIS: {row.nis}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 space-y-2">
                                  {entries.length === 0 ? (
                                    <span className="text-[12px] text-[var(--mcm-text-muted)] italic">
                                      Belum ada prestasi tercatat (tampil &ldquo;-&rdquo; di rapor)
                                    </span>
                                  ) : (
                                    entries.map((entry, eIdx) => (
                                      <div
                                        key={`${row.nis}-p-${eIdx}`}
                                        className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                                      >
                                        <select
                                          aria-label={`Jenis prestasi ${eIdx + 1} untuk ${row.nama_siswa}`}
                                          value={entry.jenis}
                                          onChange={(e) =>
                                            handleRawPrestasiFieldChange(
                                              row.nis,
                                              eIdx,
                                              "jenis",
                                              e.target.value
                                            )
                                          }
                                          className="w-full sm:w-44 min-h-[38px] px-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] text-[12px] font-semibold text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                                        >
                                          {!JENIS_PRESTASI_OPTIONS.includes(
                                            entry.jenis as (typeof JENIS_PRESTASI_OPTIONS)[number]
                                          ) && (
                                            <option value={entry.jenis}>{entry.jenis}</option>
                                          )}
                                          {JENIS_PRESTASI_OPTIONS.map((opt) => (
                                            <option key={opt} value={opt}>
                                              {opt}
                                            </option>
                                          ))}
                                        </select>
                                        <input
                                          type="text"
                                          aria-label={`Keterangan prestasi ${eIdx + 1} untuk ${row.nama_siswa}`}
                                          value={entry.keterangan}
                                          onChange={(e) =>
                                            handleRawPrestasiFieldChange(
                                              row.nis,
                                              eIdx,
                                              "keterangan",
                                              e.target.value
                                            )
                                          }
                                          placeholder="Contoh: Juara 1 MTQ Tingkat Kabupaten Blitar"
                                          className="flex-1 min-w-[200px] min-h-[38px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[13px] text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveStudentPrestasi(row.nis, eIdx)}
                                          aria-label={`Hapus prestasi ${eIdx + 1} milik ${row.nama_siswa}`}
                                          className="min-w-[38px] min-h-[38px] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-danger-border)] bg-[var(--mcm-danger-bg)]/50 text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                                          title="Hapus baris prestasi ini"
                                        >
                                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                                        </button>
                                      </div>
                                    ))
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleAddStudentPrestasi(row.nis)}
                                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                                  >
                                    Tambah
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

                {/* Ringkasan Peringkat 1–10 untuk pintasan 1-klik ke Prestasi Santri & Catatan */}
                <Card className="space-y-4">
                  <CardHeader
                    title={`Referensi Peringkat 1–10 Kelas ${activeKelas || "-"}`}
                    description='Gunakan tombol "Catat Prestasi" untuk menyalin capaian peringkat kelas langsung ke kolom Prestasi Santri dan Catatan Wali.'
                  />

                  <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-info-border)] bg-[var(--mcm-info-bg)] px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-[var(--mcm-info-text)]">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Aturan Peringkat Cetakan Rapor:</strong> Sesuai kebijakan madrasah, hanya <strong>Peringkat 1–10</strong> yang ditampilkan pada Leger dan cetakan rapor. Siswa di luar 10 besar tetap dihitung rata-ratanya dan tampil tanda <strong>&ldquo;-&rdquo;</strong> pada kolom peringkat.
                    </span>
                  </div>

                  {classRankingPreview.length === 0 ? (
                    <EmptyState
                      icon={<Trophy className="w-5 h-5" />}
                      title="Belum ada nilai untuk menghitung peringkat kelas"
                      description="Peringkat 1–10 akan otomatis dihitung setelah guru mata pelajaran memasukkan nilai siswa."
                    />
                  ) : (
                    <div
                      role="region"
                      aria-label={`Tabel peringkat siswa Kelas ${activeKelas}`}
                      tabIndex={0}
                      className="w-full overflow-x-auto rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] custom-scrollbar"
                    >
                      <table className="w-full text-[13px] text-left border-collapse">
                        <thead>
                          <tr className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
                            <th className="py-3 px-3 w-24 text-center font-semibold">
                              Peringkat
                            </th>
                            <th className="py-3 px-3 w-24 text-center font-semibold">
                              NIS
                            </th>
                            <th className="py-3 px-3 min-w-[180px] font-semibold">
                              Nama Siswa
                            </th>
                            <th className="py-3 px-3 w-28 text-center font-semibold">
                              Jumlah Nilai
                            </th>
                            <th className="py-3 px-3 w-28 text-center font-semibold">
                              Rata-Rata
                            </th>
                            <th className="py-3 px-3 w-48 text-center font-semibold">
                              Salin ke Rapor
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--mcm-border)] tabular-nums">
                          {classRankingPreview.slice(0, 12).map((s) => {
                            const rankLabel = formatTopTenRank(s.ranking);
                            const isTop10 = rankLabel !== "-";
                            const totalScore = safeNonNegNum(s.totalScore);
                            const avgScore = safeNonNegNum(s.averageScore);
                            return (
                              <tr
                                key={s.nis}
                                className="hover:bg-[var(--mcm-cream)]/50 transition-colors"
                              >
                                <td className="py-2.5 px-3 text-center">
                                  {isTop10 ? (
                                    <Badge kind="count" tone="warning">
                                      {rankLabel}
                                    </Badge>
                                  ) : (
                                    <span className="text-[var(--mcm-text-muted)] font-semibold">
                                      -
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-center font-mono text-[12px] text-[var(--mcm-text-muted)]">
                                  {s.nis}
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-[var(--mcm-text)]">
                                  {s.nama}
                                </td>
                                <td className="py-2.5 px-3 text-center font-semibold text-[var(--mcm-text-secondary)]">
                                  {totalScore > 0 ? totalScore : "-"}
                                </td>
                                <td className="py-2.5 px-3 text-center font-bold text-[var(--mcm-primary)]">
                                  {avgScore > 0 ? avgScore.toFixed(1) : "-"}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  {isTop10 ? (
                                    <Button
                                      variant="cream"
                                      size="sm"
                                      onClick={() =>
                                        handleAppendPrestasiToCatatan(
                                          s.nis,
                                          s.nama,
                                          rankLabel,
                                          avgScore
                                        )
                                      }
                                      leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                                    >
                                      Catat Prestasi
                                    </Button>
                                  ) : (
                                    <span className="text-[12px] text-[var(--mcm-text-muted)]">
                                      -
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </div>
            );
          })()}

          {/* Footer Navigasi Step 2 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setActiveStep(1)}
              leftIcon={<ChevronLeft className="w-4 h-4" />}
            >
              Kembali ke Pantau Kelengkapan
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => setActiveStep(3)}
              rightIcon={<ChevronRight className="w-4 h-4" />}
            >
              Lanjut ke Pratinjau Rapor
            </Button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 3: PRATINJAU RAPOR                                             */}
      {/* =================================================================== */}
      {activeStep === 3 && (
        <div className="space-y-4">
          {/* Banner Peringatan Kelengkapan Sebelum Cetak */}
          {(mapelBelumKirimCount > 0 ||
            catatanEmptyCount > 0 ||
            keputusanEmptyCount > 0 ||
            selectedStudentWarnings.length > 0) && (
            <div className="rounded-[var(--mcm-radius-md)] border border-[var(--mcm-warning-border)] bg-[var(--mcm-warning-bg)] p-4 space-y-2.5">
              <div className="flex items-start gap-2.5 text-[var(--mcm-warning-text)]">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 min-w-0">
                  <p className="text-[14px] font-semibold">
                    Periksa data yang masih kurang sebelum mencetak rapor
                  </p>
                  <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                    {mapelBelumKirimCount > 0 && (
                      <li>
                        Masih ada <strong>{mapelBelumKirimCount} mata pelajaran</strong>{" "}
                        di Kelas {activeKelas} yang belum dikirim guru pengampu.
                      </li>
                    )}
                    {catatanEmptyCount > 0 && (
                      <li>
                        <strong>{catatanEmptyCount} siswa</strong> belum memiliki
                        Catatan Wali Kelas.
                      </li>
                    )}
                    {keputusanEmptyCount > 0 && (
                      <li>
                        <strong>{keputusanEmptyCount} siswa</strong> belum ditetapkan
                        keputusan {isTingkatAkhir ? "kelulusan" : "kenaikan kelas"}.
                      </li>
                    )}
                    {selectedStudentWarnings.map((w, i) => (
                      <li key={i}>
                        Siswa dipilih ({selectedPreviewStudent?.nama}): {w}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pl-7">
                {mapelBelumKirimCount > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveStep(1)}
                  >
                    Cek Mapel Belum Kirim
                  </Button>
                )}
                {(catatanEmptyCount > 0 || keputusanEmptyCount > 0) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSupportTab("catatan");
                      setActiveStep(2);
                    }}
                  >
                    Lengkapi Catatan Wali
                  </Button>
                )}
              </div>
            </div>
          )}

          {previewStudentList.length === 0 ? (
            <EmptyState
              icon={<Eye className="w-5 h-5" />}
              title={`Belum ada siswa di Kelas ${activeKelas || "-"}`}
              description="Pratinjau rapor akan tersedia setelah data peserta didik kelas ini dimasukkan."
            />
          ) : (
            selectedPreviewStudent && (
              <Card variant="featured" className="space-y-4">
                {/* Kontrol Pemilih Siswa + Prev / Next */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--mcm-border)]">
                  <div className="space-y-0.5">
                    <h3 className="text-[16px] font-semibold text-[var(--mcm-text)]">
                      Pratinjau Rapor per Siswa
                    </h3>
                    <p className="text-[13px] text-[var(--mcm-text-muted)] tabular-nums">
                      Menampilkan siswa ke-{clampedPreviewIdx + 1} dari{" "}
                      {previewStudentList.length} siswa di Kelas {activeKelas}.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={clampedPreviewIdx <= 0}
                      onClick={() =>
                        setPreviewStudentIndex((idx) => Math.max(0, idx - 1))
                      }
                      leftIcon={<ChevronLeft className="w-4 h-4" />}
                    >
                      Sebelumnya
                    </Button>

                    <select
                      aria-label="Pilih siswa untuk pratinjau rapor"
                      value={selectedPreviewStudent.nis}
                      onChange={(e) => {
                        const foundIdx = previewStudentList.findIndex(
                          (s) => s.nis === e.target.value
                        );
                        if (foundIdx >= 0) setPreviewStudentIndex(foundIdx);
                      }}
                      className="min-h-[44px] sm:min-h-[36px] flex-1 sm:flex-none sm:min-w-[220px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[13px] font-semibold text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                    >
                      {previewStudentList.map((s, idx) => (
                        <option key={s.nis} value={s.nis}>
                          {idx + 1}. {s.nama} ({s.nis})
                        </option>
                      ))}
                    </select>

                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={clampedPreviewIdx >= previewStudentList.length - 1}
                      onClick={() =>
                        setPreviewStudentIndex((idx) =>
                          Math.min(previewStudentList.length - 1, idx + 1)
                        )
                      }
                      rightIcon={<ChevronRight className="w-4 h-4" />}
                    >
                      Berikutnya
                    </Button>
                  </div>
                </div>

                {/* Ringkasan Rapor Siswa Terpilih */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                  <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-cream)] p-3">
                    <span className="text-[12px] text-[var(--mcm-text-muted)]">
                      Rata-Rata Nilai
                    </span>
                    <div className="text-[20px] font-bold text-[var(--mcm-primary)] mt-0.5">
                      {safeNonNegNum(selectedPreviewStudent.averageScore) > 0
                        ? safeNonNegNum(selectedPreviewStudent.averageScore).toFixed(1)
                        : "-"}
                    </div>
                  </div>

                  <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] p-3">
                    <span className="text-[12px] text-[var(--mcm-text-muted)]">
                      Peringkat Kelas (1–10)
                    </span>
                    <div className="text-[20px] font-bold text-[var(--mcm-text)] mt-0.5">
                      {formatTopTenRank(selectedPreviewStudent.ranking)}
                    </div>
                    {formatTopTenRank(selectedPreviewStudent.ranking) === "-" && (
                      <span className="text-[11px] text-[var(--mcm-text-muted)]">
                        Di luar 10 besar tampil &ldquo;-&rdquo; di rapor
                      </span>
                    )}
                  </div>

                  <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] p-3">
                    <span className="text-[12px] text-[var(--mcm-text-muted)]">
                      Kehadiran (S / I / A)
                    </span>
                    <div className="text-[18px] font-bold text-[var(--mcm-text)] mt-0.5">
                      {safeNonNegNum(
                        selectedPreviewWaliRow?.sakit ??
                          selectedPreviewStudent.sakit
                      )}{" "}
                      /{" "}
                      {safeNonNegNum(
                        selectedPreviewWaliRow?.izin ??
                          selectedPreviewStudent.izin
                      )}{" "}
                      /{" "}
                      {safeNonNegNum(
                        selectedPreviewWaliRow?.tanpa_keterangan ??
                          selectedPreviewStudent.alpha
                      )}
                    </div>
                  </div>

                  <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] p-3">
                    <span className="text-[12px] text-[var(--mcm-text-muted)]">
                      Ekstrakurikuler
                    </span>
                    <div className="text-[20px] font-bold text-[var(--mcm-text)] mt-0.5">
                      {selectedPreviewStudent.ekskul?.length ?? 0} kegiatan
                    </div>
                  </div>
                </div>

                {/* Catatan Wali & Status Siswa */}
                <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--mcm-text-secondary)]">
                      Catatan Wali Kelas untuk {selectedPreviewStudent.nama}
                    </span>
                    <Badge
                      tone={
                        selectedStudentWarnings.length === 0
                          ? "success"
                          : "warning"
                      }
                    >
                      {selectedStudentWarnings.length === 0
                        ? "Data Siswa Lengkap"
                        : `${selectedStudentWarnings.length} Perlu Dicek`}
                    </Badge>
                  </div>
                  <p className="text-[13px] text-[var(--mcm-text)] leading-relaxed">
                    {(
                      selectedPreviewWaliRow?.catatan_wali ??
                      selectedPreviewStudent.catatan ??
                      ""
                    ).trim() || (
                      <span className="italic text-[var(--mcm-text-muted)]">
                        Belum ada catatan wali kelas.
                      </span>
                    )}
                  </p>
                </div>

                {/* Aksi Primer: Buka Pratinjau Cetak Rapor (CetakRaporModal) */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-[12px] text-[var(--mcm-text-muted)]">
                    Format cetak resmi Folio/F4 (215 &times; 330 mm) sesuai KMA 1503/2025.
                  </span>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() =>
                      openSingleStudentModal(selectedPreviewStudent.nis)
                    }
                    leftIcon={<Eye className="w-4 h-4" />}
                  >
                    Buka Pratinjau Rapor ({selectedPreviewStudent.nama})
                  </Button>
                </div>
              </Card>
            )
          )}

          {/* Footer Navigasi Step 3 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setActiveStep(2)}
              leftIcon={<ChevronLeft className="w-4 h-4" />}
            >
              Kembali ke Data Pendukung
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setPreviewReviewed(true);
                setActiveStep(4);
              }}
              rightIcon={<ChevronRight className="w-4 h-4" />}
            >
              Lanjut ke Cetak &amp; Leger
            </Button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 4: CETAK & LEGER                                               */}
      {/* =================================================================== */}
      {activeStep === 4 && (
        <div className="space-y-4">
          {/* Status Kesiapan Akhir */}
          <div
            className={`rounded-[var(--mcm-radius-md)] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
              totalBlockers === 0
                ? "border-[var(--mcm-success-border)] bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)]"
                : "border-[var(--mcm-warning-border)] bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)]"
            }`}
          >
            <div className="flex items-center gap-2.5 text-[13px] font-semibold">
              {totalBlockers === 0 ? (
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {totalBlockers === 0
                  ? `Seluruh data Kelas ${activeKelas} telah difinalisasi & terkunci — siap dicetak resmi.`
                  : drafLengkapItems.length > 0 && trulyIncompleteItems.length === 0
                  ? `${drafLengkapItems.length} mapel masih berstatus Draf Lengkap (nilai sudah tampil di pratinjau, namun belum dikunci guru). Pastikan seluruh guru menekan Kirim ke Wali Kelas sebelum cetak rapor resmi.`
                  : `Terdapat ${totalBlockers} catatan kelengkapan yang belum tuntas${
                      drafLengkapItems.length > 0
                        ? ` (termasuk ${drafLengkapItems.length} mapel Draf Lengkap yang belum dikunci guru)`
                        : ""
                    }. Anda tetap dapat melihat pratinjau draf atau melengkapinya terlebih dahulu.`}
              </span>
            </div>
            {totalBlockers > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveStep(1)}
              >
                Tinjau Kelengkapan
              </Button>
            )}
          </div>

          {/* 3 Kartu Aksi Jelas: Cetak 1 Siswa, Cetak Seluruh Kelas (Primary), Buka Leger */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Cetak 1 Siswa */}
            <Card className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] text-[var(--mcm-primary)] flex items-center justify-center">
                  <FileText className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-[16px] font-semibold text-[var(--mcm-text)]">
                  Cetak 1 Siswa
                </h3>
                <p className="text-[13px] text-[var(--mcm-text-muted)] leading-relaxed">
                  Pilih satu peserta didik untuk mencetak rapor individu, sampul, atau lembar P5RA.
                </p>

                <select
                  aria-label="Pilih siswa untuk dicetak"
                  value={selectedSinglePrintNis}
                  onChange={(e) => setSelectedSinglePrintNis(e.target.value)}
                  disabled={previewStudentList.length === 0}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[13px] font-medium text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                >
                  {previewStudentList.length === 0 ? (
                    <option value="">Belum ada siswa</option>
                  ) : (
                    previewStudentList.map((s) => (
                      <option key={s.nis} value={s.nis}>
                        {s.nama} ({s.nis})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <Button
                variant="secondary"
                size="md"
                disabled={!activeKelas || previewStudentList.length === 0}
                onClick={() => openSingleStudentModal(selectedSinglePrintNis)}
                leftIcon={<Printer className="w-4 h-4" />}
                className="w-full"
              >
                Cetak Rapor 1 Siswa
              </Button>
            </Card>

            {/* 2. Cetak Seluruh Kelas (Featured / Primary CTA) */}
            <Card variant="featured" className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] flex items-center justify-center">
                  <Printer className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-[16px] font-semibold text-[var(--mcm-text)]">
                  Cetak Seluruh Kelas
                </h3>
                <p className="text-[13px] text-[var(--mcm-text-muted)] leading-relaxed tabular-nums">
                  Cetak rapor sekaligus untuk seluruh{" "}
                  <strong>{dataWali.length} siswa</strong> di Kelas {activeKelas || "-"}{" "}
                  dalam format resmi Folio/F4 KMA 1503/2025.
                </p>
              </div>

              <Button
                variant="primary"
                size="md"
                disabled={!activeKelas}
                onClick={() => activeKelas && onOpenCetakRapor(activeKelas)}
                leftIcon={<Printer className="w-4 h-4" />}
                className="w-full"
              >
                Cetak Seluruh Kelas
              </Button>
            </Card>

            {/* 3. Buka Leger */}
            <Card className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] text-[var(--mcm-primary)] flex items-center justify-center">
                  <BarChart3 className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-[16px] font-semibold text-[var(--mcm-text)]">
                  Buka Leger Kelas
                </h3>
                <p className="text-[13px] text-[var(--mcm-text-muted)] leading-relaxed">
                  Lihat rekap nilai seluruh mata pelajaran, rata-rata kelas, serta peringkat 1–10 (di luar 10 besar tampil &ldquo;-&rdquo;).
                </p>
              </div>

              <Button
                variant="cream"
                size="md"
                disabled={!activeKelas}
                onClick={() => activeKelas && onOpenLegger(activeKelas)}
                leftIcon={<BarChart3 className="w-4 h-4" />}
                className="w-full"
              >
                Buka Leger
              </Button>
            </Card>
          </div>

          {/* Footer Navigasi Step 4 */}
          <div className="flex justify-start">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setActiveStep(3)}
              leftIcon={<ChevronLeft className="w-4 h-4" />}
            >
              Kembali ke Pratinjau Rapor
            </Button>
          </div>
        </div>
      )}

      {/* Modal Pratinjau / Cetak 1 Siswa (menggunakan CetakRaporModal yang sudah ada) */}
      <CetakRaporModal
        isOpen={singleModalOpen}
        onClose={() => setSingleModalOpen(false)}
        leggerData={leggerData}
        tahun={tahun}
        semester={semester}
        kelas={activeKelas}
        config={config}
        currentUser={currentUser}
        initialNis={singleModalNis}
        allKelas={selectableClasses}
        onChangeKelas={(k) => setActiveKelas(k)}
      />

      {/* Dialog Konfirmasi Aksi Timpa / Massal */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ""}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel || "Ya, Lanjutkan"}
        tone={confirmState?.tone || "warning"}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
      </div>
    </div>
  );
}
