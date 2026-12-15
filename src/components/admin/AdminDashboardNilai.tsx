"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  MadrasahId,
  SchoolConfig,
  MatriksOverviewMadrasah,
  MatriksKelasProgress,
  MatriksMapelItem,
  Mapel,
  HomeroomAssignment,
  TeacherAssignment,
  Siswa,
  User,
} from "@/types";
import { getTingkatFromKelas, isSameKelas } from "@/lib/grading";
import {
  Button,
  Badge,
  Card,
  CardHeader,
  StatCard,
  ProgressBar,
  EmptyState,
  Toast,
  StatsCardSkeleton,
  TableSkeleton,
  Stepper,
  type StepItem,
  type BadgeTone,
  type ProgressTone,
} from "@/components/ui";
import {
  FileSpreadsheet,
  Bell,
  RefreshCw,
  Search,
  LayoutGrid,
  Table2,
  List,
  CheckCircle2,
  Clock,
  CircleDashed,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Users,
  School,
  UserCheck,
  UserX,
  ArrowRight,
  X,
  Copy,
  Check,
  Printer,
  BarChart3,
  MessageSquare,
  SlidersHorizontal,
  Minus,
} from "lucide-react";

export type AdminDashboardTabTarget =
  | "visualisasi"
  | "pembobotan"
  | "guru"
  | "plotting"
  | "wali"
  | "siswa"
  | "kurikulum"
  | "pengaturan";

export interface AdminDashboardNilaiProps {
  madrasahId: MadrasahId;
  config: SchoolConfig;
  activePeriodLabel?: string;
  currentUserId?: string;
  matriksOverview: MatriksOverviewMadrasah | null;
  sortedKelas: string[];
  mapelList: Mapel[];
  effectiveMapelHeaders?: { kode: string; nama: string; kelompok?: string; kkm?: number }[];
  homerooms: HomeroomAssignment[];
  assignments: TeacherAssignment[];
  allSiswa: Siswa[];
  teachers?: User[];
  isLoading?: boolean;
  isDownloadingBulk?: boolean;
  deadlineDate?: string;
  onDownloadBulkLegger: () => void;
  onRefresh?: (force?: boolean) => void;
  onNavigateTab: (tab: AdminDashboardTabTarget) => void;
  onOpenLegger?: (kelas?: string) => void;
  onOpenCetakRapor?: (kelas?: string) => void;
  onSendReminder?: (summary: { count: number; message: string }) => void;
}

type ViewMode = "grid" | "matrix" | "list";
type StatusFilter = "all" | "lengkap" | "sebagian" | "kosong";
type SortOption = "nama" | "progres_asc" | "progres_desc" | "terbaru";

interface AttentionIssue {
  id: string;
  title: string;
  detail: string;
  tone: "warning" | "danger";
  actionLabel: string;
  onAction: () => void;
}

function getLatestUpdateTimestamp(kelasItem: MatriksKelasProgress): number {
  let latest = 0;
  for (const d of kelasItem.details) {
    if (d.tanggal_kirim) {
      const ts = Date.parse(d.tanggal_kirim);
      if (Number.isFinite(ts) && ts > latest) {
        latest = ts;
      }
    }
  }
  return latest;
}

function getClassStatusMeta(
  kelasItem: MatriksKelasProgress,
  isPastDeadline: boolean
): {
  tone: BadgeTone;
  progressTone: ProgressTone;
  label: string;
  icon: React.ReactNode;
} {
  if (kelasItem.persen_progres === 100 && kelasItem.total_mapel > 0) {
    return {
      tone: "success",
      progressTone: "success",
      label: "Lengkap",
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    };
  }
  if (isPastDeadline) {
    return {
      tone: "danger",
      progressTone: "danger",
      label: "Lewat tenggat",
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    };
  }
  if (kelasItem.persen_progres > 0 || kelasItem.mapel_sebagian > 0) {
    return {
      tone: "warning",
      progressTone: "warning",
      label: `Proses ${kelasItem.persen_progres}%`,
      icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    };
  }
  return {
    tone: "neutral",
    progressTone: "neutral",
    label: "Belum dimulai",
    icon: <CircleDashed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  };
}

export function AdminDashboardNilai({
  madrasahId,
  config,
  activePeriodLabel,
  currentUserId,
  matriksOverview,
  sortedKelas,
  mapelList,
  effectiveMapelHeaders,
  homerooms,
  assignments,
  allSiswa,
  teachers = [],
  isLoading = false,
  isDownloadingBulk = false,
  deadlineDate,
  onDownloadBulkLegger,
  onRefresh,
  onNavigateTab,
  onOpenLegger,
  onOpenCetakRapor,
  onSendReminder,
}: AdminDashboardNilaiProps) {
  const storageKey = `rapor_nusa_admin_dash_view_${currentUserId || "admin"}_${madrasahId}`;
  const defaultViewMode: ViewMode = sortedKelas.length > 12 ? "matrix" : "grid";

  const [viewMode, setViewMode] = useState<ViewMode>(defaultViewMode);
  const [hasUserChosenView, setHasUserChosenView] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [tingkatFilter, setTingkatFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortOption>("nama");

  const [isStepperCollapsed, setIsStepperCollapsed] = useState(false);
  const [isClassSectionExpanded, setIsClassSectionExpanded] = useState(false);

  const [detailState, setDetailState] = useState<{
    kelas: MatriksKelasProgress;
    focusedMapel?: MatriksMapelItem | null;
  } | null>(null);

  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [copiedReminder, setCopiedReminder] = useState(false);
  const [toast, setToast] = useState<{
    tone: BadgeTone;
    title: string;
    description?: string;
  } | null>(null);

  // Reset filter & detail modal saat pindah madrasah (MTs <-> MA) agar tidak muncul empty state palsu
  useEffect(() => {
    setStatusFilter("all");
    setTingkatFilter("all");
    setSearchQuery("");
    setDetailState(null);
  }, [madrasahId]);

  // Hydrate persisted view preference per user
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === "grid" || saved === "matrix" || saved === "list") {
        setViewMode(saved);
        setHasUserChosenView(true);
        return;
      }
    } catch {
      // ignore storage errors
    }
    setHasUserChosenView(false);
    setViewMode(sortedKelas.length > 12 ? "matrix" : "grid");
  }, [storageKey, sortedKelas.length]);

  // Adjust default if rombel count loads async and user has not explicitly picked a view
  useEffect(() => {
    if (!hasUserChosenView) {
      setViewMode(sortedKelas.length > 12 ? "matrix" : "grid");
    }
  }, [sortedKelas.length, hasUserChosenView]);

  const handleChangeViewMode = useCallback(
    (next: ViewMode) => {
      setViewMode(next);
      setHasUserChosenView(true);
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // ignore storage errors
      }
    },
    [storageKey]
  );

  // Close modal with Escape
  useEffect(() => {
    if (!detailState && !isReminderModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDetailState(null);
        setIsReminderModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailState, isReminderModalOpen]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const isPastDeadline = useMemo(() => {
    if (!deadlineDate) return false;
    const ts = Date.parse(deadlineDate);
    if (!Number.isFinite(ts)) return false;
    return Date.now() > ts;
  }, [deadlineDate]);

  const mapelHeaders = useMemo(() => {
    if (effectiveMapelHeaders && effectiveMapelHeaders.length > 0) {
      return effectiveMapelHeaders;
    }
    return mapelList.map(m => ({
      kode: m.kode_mapel,
      nama: m.nama_mapel,
      kelompok: m.kelompok,
      kkm: m.kkm,
    }));
  }, [effectiveMapelHeaders, mapelList]);

  const waliByKelas = useMemo(() => {
    const map = new Map<string, HomeroomAssignment>();
    for (const h of homerooms) {
      map.set(h.kelas.trim().toLowerCase(), h);
    }
    return map;
  }, [homerooms]);

  const findWaliForKelas = useCallback(
    (kelas: string): HomeroomAssignment | undefined => {
      const direct = waliByKelas.get(kelas.trim().toLowerCase());
      if (direct) return direct;
      return homerooms.find(h => isSameKelas(h.kelas, kelas));
    },
    [waliByKelas, homerooms]
  );

  const listKelas = useMemo(
    () => matriksOverview?.list_kelas ?? [],
    [matriksOverview]
  );

  const totalKelas = matriksOverview?.total_kelas ?? sortedKelas.length;
  const totalSiswa = matriksOverview?.total_siswa ?? allSiswa.length;
  const rataPersen = matriksOverview?.rata_rata_persen ?? 0;
  const kelasLengkap = matriksOverview?.kelas_lengkap ?? 0;
  const kelasProses = matriksOverview?.kelas_sebagian ?? 0;
  const kelasBelum = matriksOverview?.kelas_kosong ?? Math.max(0, totalKelas - kelasLengkap - kelasProses);

  const isAllZero = useMemo(() => {
    if (totalKelas === 0) return false;
    if (rataPersen > 0) return false;
    return listKelas.every(k => k.persen_progres === 0 && k.mapel_sebagian === 0);
  }, [totalKelas, rataPersen, listKelas]);

  // Stepper: Langkah Persiapan (hanya tampil saat belum selesai)
  const prepStepsData = useMemo(() => {
    const siswaDone = allSiswa.length > 0;
    const plottingDone = assignments.length > 0;
    const waliDone = sortedKelas.length > 0 && homerooms.length >= sortedKelas.length;
    const nilaiDone = totalKelas > 0 && rataPersen === 100;

    const raw = [
      {
        id: "siswa" as const,
        label: "Data Siswa",
        done: siswaDone,
        cta: "Lengkapi Data Siswa",
        hint: "Impor atau tambahkan data siswa per rombel agar daftar nilai siap digunakan.",
        tab: "siswa" as AdminDashboardTabTarget,
      },
      {
        id: "plotting" as const,
        label: "Plotting",
        done: plottingDone,
        cta: "Atur Plotting Mengajar",
        hint: "Hubungkan guru dengan mata pelajaran dan rombel yang diampu.",
        tab: "plotting" as AdminDashboardTabTarget,
      },
      {
        id: "wali" as const,
        label: "Wali Kelas",
        done: waliDone,
        cta: "Tetapkan Wali Kelas",
        hint:
          sortedKelas.length > 0
            ? `${Math.max(0, sortedKelas.length - homerooms.length)} dari ${sortedKelas.length} rombel belum memiliki wali kelas.`
            : "Tetapkan wali kelas untuk setiap rombel aktif.",
        tab: "wali" as AdminDashboardTabTarget,
      },
      {
        id: "nilai" as const,
        label: "Input Nilai",
        done: nilaiDone,
        cta: "Kirim Pengingat Guru",
        hint:
          rataPersen === 0
            ? "Persiapan selesai. Ingatkan guru mapel untuk mulai mengisi nilai semester ini."
            : `Progres pengisian saat ini ${rataPersen}%. Pantau kelas yang belum lengkap.`,
        tab: null,
      },
    ];

    const firstIncompleteIdx = raw.findIndex(s => !s.done);
    const allComplete = firstIncompleteIdx === -1;

    const items: StepItem[] = raw.map((s, idx) => ({
      id: s.id,
      label: s.label,
      status: s.done ? "done" : idx === firstIncompleteIdx ? "current" : "pending",
    }));

    const nextStep = firstIncompleteIdx >= 0 ? raw[firstIncompleteIdx] : null;
    const completedCount = raw.filter(s => s.done).length;

    return { items, nextStep, allComplete, completedCount, totalSteps: raw.length };
  }, [allSiswa.length, assignments.length, sortedKelas.length, homerooms.length, totalKelas, rataPersen]);

  // Panel "Perlu Perhatian" (maks 5 isu 1-klik)
  const attentionIssues = useMemo<AttentionIssue[]>(() => {
    const issues: AttentionIssue[] = [];

    if (allSiswa.length === 0) {
      issues.push({
        id: "no-siswa",
        title: "Database siswa masih kosong",
        detail: "Tambahkan atau impor data siswa agar guru dapat mulai mengisi nilai.",
        tone: "warning",
        actionLabel: "Kelola Siswa",
        onAction: () => onNavigateTab("siswa"),
      });
    }

    const missingWaliCount = sortedKelas.filter(k => !findWaliForKelas(k)).length;
    if (missingWaliCount > 0) {
      issues.push({
        id: "missing-wali",
        title: `${missingWaliCount} rombel belum memiliki wali kelas`,
        detail: "Penetapan wali kelas diperlukan untuk verifikasi kelengkapan dan cetak rapor.",
        tone: "warning",
        actionLabel: "Tetapkan Wali",
        onAction: () => onNavigateTab("wali"),
      });
    }

    const totalExpectedSlots = sortedKelas.length * mapelHeaders.length;
    const unplottedSlots = Math.max(0, totalExpectedSlots - assignments.length);
    if (assignments.length === 0 && totalExpectedSlots > 0) {
      issues.push({
        id: "no-plotting",
        title: "Plotting mengajar belum diatur",
        detail: `Belum ada guru yang dipetakan untuk ${sortedKelas.length} rombel aktif.`,
        tone: "warning",
        actionLabel: "Atur Plotting",
        onAction: () => onNavigateTab("plotting"),
      });
    } else if (unplottedSlots > 0 && sortedKelas.length > 0) {
      issues.push({
        id: "partial-plotting",
        title: `${unplottedSlots} slot kelas–mapel belum diplot`,
        detail: "Sebagian mata pelajaran di rombel belum terhubung ke guru pengampu.",
        tone: "warning",
        actionLabel: "Lengkapi Plotting",
        onAction: () => onNavigateTab("plotting"),
      });
    }

    if (mapelHeaders.length === 0) {
      issues.push({
        id: "no-mapel",
        title: "Daftar mata pelajaran belum tersedia",
        detail: "Atur kurikulum dan mata pelajaran aktif terlebih dahulu.",
        tone: "warning",
        actionLabel: "Atur Mapel",
        onAction: () => onNavigateTab("kurikulum"),
      });
    }

    if (kelasBelum > 0) {
      issues.push({
        id: "kelas-belum",
        title: `${kelasBelum} kelas belum memulai pengisian nilai`,
        detail: isPastDeadline
          ? "Batas waktu pengisian telah terlewati. Segera hubungi guru pengampu."
          : "Filter daftar untuk melihat rombel yang belum memiliki nilai masuk.",
        tone: isPastDeadline ? "danger" : "warning",
        actionLabel: "Lihat Kelas",
        onAction: () => {
          setStatusFilter("kosong");
          setIsClassSectionExpanded(true);
        },
      });
    }

    if (kelasProses > 0) {
      issues.push({
        id: "kelas-proses",
        title: `${kelasProses} kelas masih dalam proses pengisian`,
        detail: isPastDeadline
          ? "Sebagian mapel belum lengkap melewati tenggat waktu."
          : "Pantau mata pelajaran yang masih tersisa di masing-masing rombel.",
        tone: isPastDeadline ? "danger" : "warning",
        actionLabel: "Filter Proses",
        onAction: () => {
          setStatusFilter("sebagian");
          setIsClassSectionExpanded(true);
        },
      });
    }

    return issues.slice(0, 5);
  }, [
    allSiswa.length,
    sortedKelas,
    findWaliForKelas,
    mapelHeaders.length,
    assignments.length,
    kelasBelum,
    kelasProses,
    isPastDeadline,
    onNavigateTab,
  ]);

  // Filter & Sort list kelas
  const filteredAndSortedKelas = useMemo(() => {
    let items = [...listKelas];

    if (statusFilter !== "all") {
      items = items.filter(k => {
        if (statusFilter === "lengkap") return k.persen_progres === 100 && k.total_mapel > 0;
        if (statusFilter === "sebagian")
          return k.persen_progres < 100 && (k.persen_progres > 0 || k.mapel_sebagian > 0);
        return k.persen_progres === 0 && k.mapel_sebagian === 0;
      });
    }

    if (tingkatFilter !== "all") {
      items = items.filter(k => String(getTingkatFromKelas(k.kelas)) === tingkatFilter);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      items = items.filter(k => {
        const wali = findWaliForKelas(k.kelas);
        return (
          k.kelas.toLowerCase().includes(q) ||
          (wali?.wali_guru_nama?.toLowerCase().includes(q) ?? false)
        );
      });
    }

    items.sort((a, b) => {
      if (sortBy === "progres_asc") {
        if (a.persen_progres !== b.persen_progres) return a.persen_progres - b.persen_progres;
        return a.kelas.localeCompare(b.kelas, "id", { numeric: true });
      }
      if (sortBy === "progres_desc") {
        if (a.persen_progres !== b.persen_progres) return b.persen_progres - a.persen_progres;
        return a.kelas.localeCompare(b.kelas, "id", { numeric: true });
      }
      if (sortBy === "terbaru") {
        const tsA = getLatestUpdateTimestamp(a);
        const tsB = getLatestUpdateTimestamp(b);
        if (tsA !== tsB) return tsB - tsA;
        if (a.persen_progres !== b.persen_progres) return b.persen_progres - a.persen_progres;
        return a.kelas.localeCompare(b.kelas, "id", { numeric: true });
      }
      return a.kelas.localeCompare(b.kelas, "id", { numeric: true });
    });

    return items;
  }, [listKelas, statusFilter, tingkatFilter, searchQuery, sortBy, findWaliForKelas]);

  // Reminder summary & message
  const reminderSummary = useMemo(() => {
    const incompleteClasses = listKelas.filter(k => k.persen_progres < 100);
    const periodText = activePeriodLabel || matriksOverview?.label_periode || "semester aktif";
    const message = [
      `Assalamu'alaikum Bapak/Ibu Guru ${config.nama_madrasah},`,
      `Mohon bantuannya untuk melengkapi pengisian nilai rapor periode ${periodText}.`,
      `Saat ini progres pengisian madrasah sebesar ${rataPersen}% (${kelasLengkap}/${totalKelas} kelas lengkap, ${incompleteClasses.length} kelas masih perlu dilengkapi).`,
      `Terima kasih atas kerja samanya.`,
    ].join("\n");
    return {
      incompleteClasses,
      count: incompleteClasses.length,
      message,
    };
  }, [listKelas, activePeriodLabel, matriksOverview?.label_periode, config.nama_madrasah, rataPersen, kelasLengkap, totalKelas]);

  const handleCopyReminder = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(reminderSummary.message);
      setCopiedReminder(true);
      window.setTimeout(() => setCopiedReminder(false), 2500);
      onSendReminder?.({
        count: reminderSummary.count,
        message: reminderSummary.message,
      });
      setToast({
        tone: "success",
        title: "Pesan pengingat disalin",
        description: "Pesan siap ditempel dan dikirim melalui grup WhatsApp guru.",
      });
    } catch {
      setToast({
        tone: "danger",
        title: "Gagal menyalin pesan",
        description: "Izin papan klip tidak tersedia. Salin teks secara manual dari kotak pesan.",
      });
    }
  }, [reminderSummary, onSendReminder]);

  const handleToggleStatusFilter = useCallback((next: StatusFilter) => {
    setStatusFilter(prev => (prev === next ? "all" : next));
    setIsClassSectionExpanded(true);
  }, []);

  const periodLabel = activePeriodLabel || matriksOverview?.label_periode || "";
  const showClassSection = !isAllZero || isClassSectionExpanded;

  const progressHeadlineTone: ProgressTone =
    rataPersen === 100 && totalKelas > 0
      ? "success"
      : isPastDeadline
      ? "danger"
      : rataPersen > 0
      ? "warning"
      : "neutral";

  const progressBadgeTone: BadgeTone =
    rataPersen === 100 && totalKelas > 0
      ? "success"
      : isPastDeadline
      ? "danger"
      : rataPersen > 0
      ? "warning"
      : "neutral";

  const progressStatusLabel =
    rataPersen === 100 && totalKelas > 0
      ? "Lengkap"
      : isPastDeadline
      ? "Lewat tenggat"
      : rataPersen > 0
      ? "Sedang berjalan"
      : "Belum dimulai";

  if (isLoading) {
    return (
      <div className="space-y-5">
        <StatsCardSkeleton count={4} />
        <TableSkeleton rows={6} cols={6} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Floating Viewport Toast Umpan Balik */}
      {toast && (
        <div
          role="region"
          aria-live="polite"
          aria-label="Notifikasi dashboard nilai"
          className="fixed bottom-5 right-4 sm:right-6 z-[70] w-[min(25rem,calc(100vw-2rem))] no-print animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <Toast
            tone={toast.tone}
            title={toast.title}
            description={toast.description}
            onClose={() => setToast(null)}
            className="shadow-[var(--mcm-shadow-lg)] ring-1 ring-black/10 dark:ring-white/15"
          />
        </div>
      )}

      {/* Header Ringkas: 1 tombol primer + 1 tombol sekunder */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[var(--mcm-text)] leading-tight">
              Dashboard Nilai
            </h2>
            {periodLabel && (
              <Badge tone="info" hideDefaultIcon>
                {periodLabel}
              </Badge>
            )}
          </div>
          <p className="text-[13px] text-[var(--mcm-text-muted)] truncate">
            Pemantauan kelengkapan nilai {config.nama_madrasah}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRefresh && (
            <Button
              variant="ghost"
              size="md"
              onClick={() => {
                onRefresh(true);
                setToast({
                  tone: "info",
                  title: "Data diperbarui",
                  description: "Ringkasan nilai terbaru telah dimuat.",
                });
              }}
              aria-label="Segarkan data nilai"
              title="Segarkan data nilai"
              className="px-3"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Segarkan</span>
            </Button>
          )}
          <Button
            variant="secondary"
            size="md"
            leftIcon={<Bell className="w-4 h-4" aria-hidden="true" />}
            onClick={() => setIsReminderModalOpen(true)}
          >
            Kirim Pengingat
          </Button>
          <Button
            variant="primary"
            size="md"
            loading={isDownloadingBulk}
            leftIcon={<FileSpreadsheet className="w-4 h-4" aria-hidden="true" />}
            onClick={onDownloadBulkLegger}
          >
            {isDownloadingBulk ? "Menyiapkan Leger..." : "Unduh Seluruh Leger"}
          </Button>
        </div>
      </div>

      {/* Collapsible Stepper: Langkah Persiapan (hanya tampil jika belum selesai) */}
      {!prepStepsData.allComplete && (
        <Card variant="cream" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <h3 className="text-[15px] font-semibold text-[var(--mcm-text)]">
                Langkah Persiapan
              </h3>
              <Badge tone="neutral" kind="count">
                {prepStepsData.completedCount}/{prepStepsData.totalSteps}
              </Badge>
            </div>
            <button
              type="button"
              onClick={() => setIsStepperCollapsed(prev => !prev)}
              aria-expanded={!isStepperCollapsed}
              className="min-h-[44px] sm:min-h-[36px] px-3 rounded-[var(--mcm-radius-sm)] text-[13px] font-medium text-[var(--mcm-text-secondary)] hover:bg-[var(--mcm-cream-strong)] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>{isStepperCollapsed ? "Tampilkan" : "Sembunyikan"}</span>
              {isStepperCollapsed ? (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {!isStepperCollapsed && (
            <div className="space-y-3">
              <Stepper
                steps={prepStepsData.items}
                ariaLabel="Langkah persiapan rapor"
                onStepClick={stepId => {
                  if (stepId === "siswa" || stepId === "plotting" || stepId === "wali") {
                    onNavigateTab(stepId);
                  } else if (stepId === "nilai") {
                    setIsReminderModalOpen(true);
                  }
                }}
              />

              {prepStepsData.nextStep && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] px-4 py-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[13px] font-semibold text-[var(--mcm-text)]">
                      Langkah berikutnya: {prepStepsData.nextStep.label}
                    </p>
                    <p className="text-[13px] text-[var(--mcm-text-muted)]">
                      {prepStepsData.nextStep.hint}
                    </p>
                  </div>
                  <Button
                    variant="cream"
                    size="sm"
                    rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                    onClick={() => {
                      if (prepStepsData.nextStep?.tab) {
                        onNavigateTab(prepStepsData.nextStep.tab);
                      } else {
                        setIsReminderModalOpen(true);
                      }
                    }}
                    className="shrink-0"
                  >
                    {prepStepsData.nextStep.cta}
                  </Button>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* 4 StatCard dengan Hierarki Visual Jelas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-4">
        {/* Card 1: Progres Pengisian — Featured & Terbesar */}
        <Card
          variant="featured"
          className="sm:col-span-2 xl:col-span-4 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[13px] font-medium text-[var(--mcm-text-muted)]">
                Progres Pengisian Madrasah
              </span>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="text-[32px] font-bold tracking-tight text-[var(--mcm-text)] tabular-nums leading-none">
                  {rataPersen}%
                </span>
                <Badge tone={progressBadgeTone}>{progressStatusLabel}</Badge>
              </div>
            </div>
            <span
              className="w-10 h-10 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <BarChart3 className="w-5 h-5" />
            </span>
          </div>

          <div className="space-y-1.5">
            <ProgressBar
              value={rataPersen}
              tone={progressHeadlineTone}
              size="md"
              label={
                rataPersen === 0
                  ? "Belum dimulai"
                  : `${kelasLengkap} dari ${totalKelas} kelas lengkap`
              }
              detail={`${rataPersen}%`}
              className="[&_[role=progressbar]]:h-3"
            />
          </div>
        </Card>

        {/* Card 2: Status Kelas (Lengkap / Proses / Belum dapat diklik untuk filter) */}
        <Card
          variant="default"
          className="sm:col-span-2 xl:col-span-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[var(--mcm-text-muted)]">
              Status Kelengkapan Kelas
            </span>
            {statusFilter !== "all" && (
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className="text-[12px] font-semibold text-[var(--mcm-primary)] hover:underline"
              >
                Reset filter
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleToggleStatusFilter("lengkap")}
              aria-pressed={statusFilter === "lengkap"}
              className={`min-h-[56px] px-2.5 py-2 rounded-[var(--mcm-radius-sm)] border text-left transition-all flex flex-col justify-between ${
                statusFilter === "lengkap"
                  ? "bg-[var(--mcm-success-bg)] border-[var(--mcm-primary)] ring-2 ring-[#14532d]/20"
                  : "bg-[var(--mcm-success-bg)]/60 border-[var(--mcm-success-border)] hover:bg-[var(--mcm-success-bg)]"
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--mcm-success-text)]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Lengkap</span>
              </span>
              <span className="text-[20px] font-bold text-[var(--mcm-success-text)] tabular-nums leading-tight">
                {kelasLengkap}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleStatusFilter("sebagian")}
              aria-pressed={statusFilter === "sebagian"}
              className={`min-h-[56px] px-2.5 py-2 rounded-[var(--mcm-radius-sm)] border text-left transition-all flex flex-col justify-between ${
                statusFilter === "sebagian"
                  ? "bg-[var(--mcm-warning-bg)] border-[#d97706] ring-2 ring-[#d97706]/25"
                  : "bg-[var(--mcm-warning-bg)]/60 border-[var(--mcm-warning-border)] hover:bg-[var(--mcm-warning-bg)]"
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--mcm-warning-text)]">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Proses</span>
              </span>
              <span className="text-[20px] font-bold text-[var(--mcm-warning-text)] tabular-nums leading-tight">
                {kelasProses}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleStatusFilter("kosong")}
              aria-pressed={statusFilter === "kosong"}
              className={`min-h-[56px] px-2.5 py-2 rounded-[var(--mcm-radius-sm)] border text-left transition-all flex flex-col justify-between ${
                statusFilter === "kosong"
                  ? "bg-[var(--mcm-neutral-bg)] border-[var(--mcm-text-muted)] ring-2 ring-slate-400/30"
                  : "bg-[var(--mcm-neutral-bg)]/70 border-[var(--mcm-neutral-border)] hover:bg-[var(--mcm-neutral-bg)]"
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--mcm-neutral-text)]">
                <CircleDashed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Belum</span>
              </span>
              <span className="text-[20px] font-bold text-[var(--mcm-text)] tabular-nums leading-tight">
                {kelasBelum}
              </span>
            </button>
          </div>
        </Card>

        {/* Card 3: Total Rombel */}
        <StatCard
          label="Total Rombel"
          value={totalKelas}
          helper={`Jenjang ${config.jenjang} aktif`}
          icon={<School className="w-4 h-4" />}
          className="xl:col-span-2"
        />

        {/* Card 4: Peserta Didik */}
        <StatCard
          label="Peserta Didik"
          value={totalSiswa.toLocaleString("id-ID")}
          helper={`${mapelHeaders.length} mapel aktif`}
          icon={<Users className="w-4 h-4" />}
          className="xl:col-span-2"
        />
      </div>

      {/* Panel "Perlu Perhatian" (Maksimal 5 isu 1-klik) */}
      {attentionIssues.length > 0 && (
        <Card variant="default" className="space-y-3">
          <CardHeader
            title={
              <span className="inline-flex items-center gap-2">
                <span>Perlu Perhatian</span>
                <Badge tone={isPastDeadline ? "danger" : "warning"} kind="count">
                  {attentionIssues.length}
                </Badge>
              </span>
            }
            description="Tindakan prioritas yang dapat diselesaikan langsung dari halaman ini."
          />

          <ul className="divide-y divide-[var(--mcm-border)]">
            {attentionIssues.map(issue => (
              <li
                key={issue.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`mt-0.5 w-7 h-7 rounded-[var(--mcm-radius-sm)] flex items-center justify-center shrink-0 ${
                      issue.tone === "danger"
                        ? "bg-[var(--mcm-danger-bg)] text-[var(--mcm-danger-text)]"
                        : "bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)]"
                    }`}
                    aria-hidden="true"
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[var(--mcm-text)] leading-snug">
                      {issue.title}
                    </p>
                    <p className="text-[13px] text-[var(--mcm-text-muted)] leading-snug">
                      {issue.detail}
                    </p>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
                  onClick={issue.onAction}
                  className="shrink-0 self-start sm:self-center"
                >
                  {issue.actionLabel}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Kondisi Semua Kelas 0%: 1 Banner Ringkas + CTA + Toggle Daftar Kelas */}
      {isAllZero && (
        <Card variant="cream" className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface)] border border-[var(--mcm-cream-border)] text-[var(--mcm-primary)] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <CircleDashed className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="text-[15px] font-semibold text-[var(--mcm-text)]">
                  Pengisian nilai belum dimulai di seluruh kelas
                </h3>
                <p className="text-[13px] text-[var(--mcm-text-muted)] leading-relaxed">
                  Seluruh {totalKelas} rombel masih pada progres 0%. Pastikan persiapan selesai lalu kirim pengingat ke guru pengampu.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setIsClassSectionExpanded(prev => !prev)}
                rightIcon={
                  isClassSectionExpanded ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )
                }
              >
                {isClassSectionExpanded
                  ? "Sembunyikan Rombel"
                  : `Tampilkan Rombel (${totalKelas})`}
              </Button>
              <Button
                variant="cream"
                size="md"
                leftIcon={<Bell className="w-4 h-4" aria-hidden="true" />}
                onClick={() => setIsReminderModalOpen(true)}
              >
                Ingatkan Guru
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Bagian Daftar / Grid / Matriks Kelas */}
      {showClassSection && (
        <div className="space-y-4">
          {/* Toolbar: Filter, Pencarian, Urutkan, Pengalih Tampilan */}
          <Card variant="default" className="p-3.5 sm:p-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Filter & Pencarian */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px] sm:flex-initial sm:w-52">
                  <Search
                    className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Cari kelas atau wali..."
                    aria-label="Cari kelas atau wali kelas"
                    className="w-full min-h-[44px] sm:min-h-[40px] pl-9 pr-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[14px] text-[var(--mcm-text)] placeholder:text-[var(--mcm-text-muted)] focus:outline-none focus:border-[var(--mcm-primary)]"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value as StatusFilter)}
                  aria-label="Filter status kelengkapan"
                  className="min-h-[44px] sm:min-h-[40px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[13px] font-medium text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                >
                  <option value="all">Semua Status</option>
                  <option value="lengkap">Lengkap (100%)</option>
                  <option value="sebagian">Sedang Proses</option>
                  <option value="kosong">Belum Dimulai</option>
                </select>

                <select
                  value={tingkatFilter}
                  onChange={e => setTingkatFilter(e.target.value)}
                  aria-label="Filter tingkat kelas"
                  className="min-h-[44px] sm:min-h-[40px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[13px] font-medium text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                >
                  <option value="all">Semua Tingkat</option>
                  {config.jenjang === "MTs" ? (
                    <>
                      <option value="7">Kelas VII (7)</option>
                      <option value="8">Kelas VIII (8)</option>
                      <option value="9">Kelas IX (9)</option>
                    </>
                  ) : (
                    <>
                      <option value="10">Kelas X (10)</option>
                      <option value="11">Kelas XI (11)</option>
                      <option value="12">Kelas XII (12)</option>
                    </>
                  )}
                </select>

                <div className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal
                    className="w-4 h-4 text-[var(--mcm-text-muted)] hidden sm:block"
                    aria-hidden="true"
                  />
                  <select
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value as SortOption)}
                    aria-label="Urutkan kelas"
                    className="min-h-[44px] sm:min-h-[40px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[13px] font-medium text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                  >
                    <option value="nama">Urut: Nama Kelas</option>
                    <option value="progres_asc">Urut: Progres Terendah</option>
                    <option value="progres_desc">Urut: Progres Tertinggi</option>
                    <option value="terbaru">Urut: Terbaru Diperbarui</option>
                  </select>
                </div>
              </div>

              {/* Pengalih Tampilan: Grid | Matriks | Daftar */}
              <div
                role="group"
                aria-label="Pilih mode tampilan"
                className="inline-flex items-center rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] p-1 self-start lg:self-auto"
              >
                {(
                  [
                    { id: "grid", label: "Grid", icon: LayoutGrid },
                    { id: "matrix", label: "Matriks", icon: Table2 },
                    { id: "list", label: "Daftar", icon: List },
                  ] as const
                ).map(opt => {
                  const Icon = opt.icon;
                  const active = viewMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleChangeViewMode(opt.id)}
                      aria-pressed={active}
                      className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-[8px] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        active
                          ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] shadow-[var(--mcm-shadow-xs)]"
                          : "text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)]"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* Empty State jika hasil filter kosong */}
          {filteredAndSortedKelas.length === 0 ? (
            <EmptyState
              title="Tidak ada rombel yang sesuai"
              description="Ubah filter status, tingkat, atau kata kunci pencarian untuk menampilkan daftar kelas."
              action={
                (statusFilter !== "all" || tingkatFilter !== "all" || searchQuery !== "") && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setStatusFilter("all");
                      setTingkatFilter("all");
                      setSearchQuery("");
                    }}
                  >
                    Tampilkan Semua Rombel
                  </Button>
                )
              }
            />
          ) : (
            <>
              {/* VIEW 1: GRID */}
              {viewMode === "grid" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredAndSortedKelas.map(k => {
                    const wali = findWaliForKelas(k.kelas);
                    const statusMeta = getClassStatusMeta(k, isPastDeadline);

                    return (
                      <div
                        key={k.kelas}
                        role="button"
                        tabIndex={0}
                        onClick={() => setDetailState({ kelas: k, focusedMapel: null })}
                        onKeyDown={e => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setDetailState({ kelas: k, focusedMapel: null });
                          }
                        }}
                        aria-label={`Buka detail nilai Kelas ${k.kelas}`}
                        className="group rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-xs)] hover:border-[var(--mcm-primary-border)] hover:shadow-[var(--mcm-shadow-sm)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mcm-primary)] p-4 flex flex-col justify-between gap-3.5 transition-all cursor-pointer text-left"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="text-[16px] font-bold text-[var(--mcm-text)] group-hover:text-[var(--mcm-primary)] transition-colors">
                                Kelas {k.kelas}
                              </h4>
                              <p className="text-[12px] text-[var(--mcm-text-muted)] tabular-nums mt-0.5">
                                {k.total_siswa} siswa
                              </p>
                            </div>
                            <Badge tone={statusMeta.tone} icon={statusMeta.icon}>
                              {statusMeta.label}
                            </Badge>
                          </div>

                          {/* Info Wali Kelas */}
                          <div className="flex items-center justify-between gap-2 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] px-3 py-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {wali ? (
                                <UserCheck
                                  className="w-4 h-4 text-[var(--mcm-primary)] shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <UserX
                                  className="w-4 h-4 text-[var(--mcm-warning-text)] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span
                                className={`text-[13px] truncate ${
                                  wali
                                    ? "text-[var(--mcm-text-secondary)] font-medium"
                                    : "text-[var(--mcm-warning-text)] font-medium"
                                }`}
                                title={wali?.wali_guru_nama || "Belum ada wali kelas"}
                              >
                                {wali ? wali.wali_guru_nama : "Belum ada wali"}
                              </span>
                            </div>
                            {!wali && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  onNavigateTab("wali");
                                }}
                                className="min-h-[32px] px-2.5 rounded-[8px] text-[12px] font-semibold text-[var(--mcm-primary)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] hover:bg-[var(--mcm-primary-soft)] transition-colors shrink-0"
                              >
                                Tetapkan
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Progress Bar X/17 mapel */}
                        <ProgressBar
                          value={k.persen_progres}
                          tone={statusMeta.progressTone}
                          size="sm"
                          label="Kelengkapan mapel"
                          detail={`${k.mapel_lengkap}/${k.total_mapel} mapel`}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* VIEW 2: MATRIKS (kelas × mapel) */}
              {viewMode === "matrix" && (
                <Card variant="default" padded={false} className="overflow-hidden">
                  <div className="px-4 py-3.5 border-b border-[var(--mcm-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--mcm-text)]">
                        Matriks Kelengkapan Nilai (Kelas × Mata Pelajaran)
                      </h3>
                      <p className="text-[13px] text-[var(--mcm-text-muted)]">
                        Klik sel mata pelajaran atau nama kelas untuk melihat rincian guru dan jumlah siswa ternilai.
                      </p>
                    </div>

                    {/* Legenda: Ikon + Warna + Label */}
                    <div className="flex flex-wrap items-center gap-3 text-[12px] font-medium text-[var(--mcm-text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-[6px] bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)] border border-[var(--mcm-success-border)] inline-flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <span>Lengkap</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-[6px] bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border border-[var(--mcm-warning-border)] inline-flex items-center justify-center">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <span>Proses</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-[6px] bg-[var(--mcm-neutral-bg)] text-[var(--mcm-neutral-text)] border border-[var(--mcm-neutral-border)] inline-flex items-center justify-center">
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <span>Belum</span>
                      </span>
                      {isPastDeadline && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-[6px] bg-[var(--mcm-danger-bg)] text-[var(--mcm-danger-text)] border border-[var(--mcm-danger-border)] inline-flex items-center justify-center">
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                          <span>Lewat tenggat</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    role="region"
                    aria-label="Matriks pengisian nilai per kelas dan mata pelajaran"
                    tabIndex={0}
                    className="overflow-auto max-h-[600px] focus:outline-none"
                  >
                    <table className="w-full text-[13px] text-left border-collapse">
                      <thead>
                        <tr className="bg-[var(--mcm-cream)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
                          <th
                            scope="col"
                            className="py-3 px-3.5 font-semibold sticky top-0 left-0 z-30 bg-[var(--mcm-cream)] border-r border-[var(--mcm-border)] min-w-[128px] shadow-[1px_0_0_var(--mcm-border)]"
                          >
                            Kelas
                          </th>
                          <th
                            scope="col"
                            className="py-3 px-2.5 font-semibold text-center sticky top-0 z-20 bg-[var(--mcm-cream)] border-r border-[var(--mcm-border)] min-w-[82px]"
                          >
                            Progres
                          </th>
                          {mapelHeaders.map(m => (
                            <th
                              key={m.kode}
                              scope="col"
                              title={`${m.kode} — ${m.nama}`}
                              className="py-3 px-1.5 font-semibold text-center sticky top-0 z-20 bg-[var(--mcm-cream)] border-r border-[var(--mcm-border)]/70 min-w-[60px]"
                            >
                              <span className="block text-[11px] font-mono text-[var(--mcm-text)]">
                                {m.kode}
                              </span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--mcm-border)]">
                        {filteredAndSortedKelas.map(k => {
                          const statusMeta = getClassStatusMeta(k, isPastDeadline);
                          return (
                            <tr
                              key={k.kelas}
                              className="hover:bg-[var(--mcm-cream)]/40 transition-colors"
                            >
                              <th
                                scope="row"
                                className="py-2 px-3.5 font-semibold text-[var(--mcm-text)] sticky left-0 z-10 bg-[var(--mcm-surface)] border-r border-[var(--mcm-border)] shadow-[1px_0_0_var(--mcm-border)]"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailState({ kelas: k, focusedMapel: null })
                                  }
                                  className="min-h-[40px] w-full text-left flex flex-col justify-center hover:text-[var(--mcm-primary)] transition-colors"
                                >
                                  <span>Kelas {k.kelas}</span>
                                  <span className="text-[11px] font-normal text-[var(--mcm-text-muted)] tabular-nums">
                                    {k.mapel_lengkap}/{k.total_mapel} mapel
                                  </span>
                                </button>
                              </th>

                              <td className="py-2 px-2 text-center border-r border-[var(--mcm-border)] tabular-nums">
                                <Badge tone={statusMeta.tone} hideDefaultIcon>
                                  {k.persen_progres}%
                                </Badge>
                              </td>

                              {(() => {
                                const detailByKode = new Map(
                                  k.details.map((d) => [d.kode_mapel.toLowerCase(), d])
                                );
                                return mapelHeaders.map(m => {
                                  const item = detailByKode.get(m.kode.toLowerCase());
                                  const isFull = item?.status === "lengkap";
                                  const isHalf = item?.status === "sebagian";
                                  const isOverdueCell = isPastDeadline && !isFull;

                                  const cellStyle = isFull
                                    ? "bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)] border-[var(--mcm-success-border)] hover:brightness-95"
                                    : isOverdueCell
                                    ? "bg-[var(--mcm-danger-bg)] text-[var(--mcm-danger-text)] border-[var(--mcm-danger-border)] hover:brightness-95"
                                    : isHalf
                                    ? "bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border-[var(--mcm-warning-border)] hover:brightness-95"
                                    : "bg-[var(--mcm-neutral-bg)] text-[var(--mcm-neutral-text)] border-[var(--mcm-neutral-border)] hover:brightness-95";

                                const statusText = isFull
                                  ? "Lengkap"
                                  : isOverdueCell
                                  ? "Lewat tenggat"
                                  : isHalf
                                  ? "Sebagian"
                                  : "Belum dimulai";

                                const tooltipText = `${m.nama} — Kelas ${k.kelas}: ${statusText} (${item?.siswa_ternilai ?? 0}/${item?.total_siswa ?? k.total_siswa} siswa) • Guru: ${item?.guru_pengampu || "Belum diplot"}`;

                                return (
                                  <td
                                    key={m.kode}
                                    className="py-1.5 px-1 text-center border-r border-[var(--mcm-border)]/60"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDetailState({
                                          kelas: k,
                                          focusedMapel:
                                            item ?? {
                                              kode_mapel: m.kode,
                                              nama_mapel: m.nama,
                                              guru_pengampu: "Belum diplot",
                                              total_siswa: k.total_siswa,
                                              siswa_ternilai: 0,
                                              status: "kosong",
                                              is_sent: false,
                                            },
                                        })
                                      }
                                      title={tooltipText}
                                      aria-label={tooltipText}
                                      className={`w-9 h-9 rounded-[8px] border inline-flex items-center justify-center transition-colors ${cellStyle}`}
                                    >
                                      {isFull ? (
                                        <Check className="w-4 h-4" aria-hidden="true" />
                                      ) : isOverdueCell ? (
                                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                                      ) : isHalf ? (
                                        <Clock className="w-4 h-4" aria-hidden="true" />
                                      ) : (
                                        <Minus className="w-4 h-4" aria-hidden="true" />
                                      )}
                                    </button>
                                  </td>
                                );
                                });
                              })()}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              {/* VIEW 3: DAFTAR */}
              {viewMode === "list" && (
                <Card variant="default" padded={false} className="overflow-hidden">
                  <div
                    role="region"
                    aria-label="Daftar kelengkapan nilai per rombel"
                    tabIndex={0}
                    className="overflow-x-auto"
                  >
                    <table className="w-full text-[14px] text-left border-collapse">
                      <thead>
                        <tr className="bg-[var(--mcm-cream)] text-[var(--mcm-text-secondary)] text-[13px] border-b border-[var(--mcm-border)]">
                          <th scope="col" className="py-3 px-4 font-semibold">
                            Rombel
                          </th>
                          <th scope="col" className="py-3 px-4 font-semibold">
                            Wali Kelas
                          </th>
                          <th scope="col" className="py-3 px-4 font-semibold text-right">
                            Siswa
                          </th>
                          <th scope="col" className="py-3 px-4 font-semibold min-w-[200px]">
                            Progres Mapel
                          </th>
                          <th scope="col" className="py-3 px-4 font-semibold">
                            Status
                          </th>
                          <th scope="col" className="py-3 px-4 font-semibold text-right">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--mcm-border)]">
                        {filteredAndSortedKelas.map(k => {
                          const wali = findWaliForKelas(k.kelas);
                          const statusMeta = getClassStatusMeta(k, isPastDeadline);
                          return (
                            <tr
                              key={k.kelas}
                              onClick={() => setDetailState({ kelas: k, focusedMapel: null })}
                              className="hover:bg-[var(--mcm-cream)]/40 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 font-semibold text-[var(--mcm-text)] whitespace-nowrap">
                                Kelas {k.kelas}
                              </td>
                              <td className="py-3 px-4">
                                {wali ? (
                                  <span className="text-[var(--mcm-text-secondary)]">
                                    {wali.wali_guru_nama}
                                  </span>
                                ) : (
                                  <div className="inline-flex items-center gap-2">
                                    <span className="text-[13px] text-[var(--mcm-warning-text)] font-medium">
                                      Belum ada wali
                                    </span>
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        onNavigateTab("wali");
                                      }}
                                      className="min-h-[32px] px-2.5 rounded-[8px] text-[12px] font-semibold text-[var(--mcm-primary)] bg-[var(--mcm-primary-soft)] border border-[var(--mcm-primary-border)] hover:bg-emerald-100 transition-colors"
                                    >
                                      Tetapkan
                                    </button>
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right tabular-nums text-[var(--mcm-text-secondary)]">
                                {k.total_siswa}
                              </td>
                              <td className="py-3 px-4">
                                <ProgressBar
                                  value={k.persen_progres}
                                  tone={statusMeta.progressTone}
                                  size="sm"
                                  detail={`${k.mapel_lengkap}/${k.total_mapel} mapel`}
                                />
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <Badge tone={statusMeta.tone} icon={statusMeta.icon}>
                                  {statusMeta.label}
                                </Badge>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div
                                  className="inline-flex items-center gap-1.5"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      setDetailState({ kelas: k, focusedMapel: null })
                                    }
                                  >
                                    Lihat Detail
                                  </Button>
                                  {onOpenLegger && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => onOpenLegger(k.kelas)}
                                    >
                                      Buka Leger
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      )}

      {/* MODAL / DRAWER DETAIL KELENGKAPAN KELAS & MAPEL */}
      {detailState && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-kelas-title"
          onClick={() => setDetailState(null)}
        >
          <div
            className="bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] rounded-t-[var(--mcm-radius-lg)] sm:rounded-[var(--mcm-radius-lg)] w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="px-5 py-4 border-b border-[var(--mcm-border)] flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="detail-kelas-title"
                    className="text-[18px] font-bold text-[var(--mcm-text)]"
                  >
                    Kelas {detailState.kelas.kelas}
                  </h3>
                  {(() => {
                    const meta = getClassStatusMeta(detailState.kelas, isPastDeadline);
                    return (
                      <Badge tone={meta.tone} icon={meta.icon}>
                        {meta.label}
                      </Badge>
                    );
                  })()}
                </div>
                <p className="text-[13px] text-[var(--mcm-text-muted)] tabular-nums">
                  {detailState.kelas.total_siswa} siswa •{" "}
                  {detailState.kelas.mapel_lengkap}/{detailState.kelas.total_mapel} mapel lengkap •{" "}
                  Wali:{" "}
                  {findWaliForKelas(detailState.kelas.kelas)?.wali_guru_nama ??
                    "Belum ditetapkan"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDetailState(null)}
                aria-label="Tutup rincian kelas"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 rounded-[var(--mcm-radius-sm)] flex items-center justify-center text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Body Modal */}
            <div className="p-5 overflow-y-auto space-y-4">
              {/* Sorotan sel mapel yang diklik dari matriks */}
              {detailState.focusedMapel && (
                <div className="rounded-[var(--mcm-radius-md)] bg-[var(--mcm-cream)] border border-[var(--mcm-cream-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <span className="text-[12px] font-semibold text-[var(--mcm-primary)]">
                      Mapel Dipilih ({detailState.focusedMapel.kode_mapel})
                    </span>
                    <h4 className="text-[15px] font-bold text-[var(--mcm-text)]">
                      {detailState.focusedMapel.nama_mapel}
                    </h4>
                    <p className="text-[13px] text-[var(--mcm-text-secondary)]">
                      Guru pengampu:{" "}
                      <span className="font-semibold">
                        {detailState.focusedMapel.guru_pengampu || "Belum diplot"}
                      </span>
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                    <span className="text-[14px] font-bold text-[var(--mcm-text)] tabular-nums">
                      {detailState.focusedMapel.siswa_ternilai}/
                      {detailState.focusedMapel.total_siswa} siswa
                    </span>
                    <Badge
                      tone={
                        detailState.focusedMapel.status === "lengkap"
                          ? "success"
                          : isPastDeadline
                          ? "danger"
                          : detailState.focusedMapel.status === "sebagian"
                          ? "warning"
                          : "neutral"
                      }
                    >
                      {detailState.focusedMapel.status === "lengkap"
                        ? "Lengkap"
                        : isPastDeadline
                        ? "Lewat tenggat"
                        : detailState.focusedMapel.status === "sebagian"
                        ? "Sebagian"
                        : "Belum dimulai"}
                    </Badge>
                  </div>
                </div>
              )}

              {/* Tabel seluruh mapel di kelas ini */}
              <div className="rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] overflow-x-auto">
                <table className="w-full text-[13px] text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
                      <th scope="col" className="py-2.5 px-3 font-semibold w-10 text-center">
                        No
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-semibold">
                        Mata Pelajaran
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-semibold">
                        Guru Pengampu
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-semibold text-center">
                        Ternilai
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-semibold text-right">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--mcm-border)]">
                    {detailState.kelas.details.map((m, idx) => {
                      const isFocused =
                        detailState.focusedMapel?.kode_mapel.toLowerCase() ===
                        m.kode_mapel.toLowerCase();
                      const mTone: BadgeTone =
                        m.status === "lengkap"
                          ? "success"
                          : isPastDeadline
                          ? "danger"
                          : m.status === "sebagian"
                          ? "warning"
                          : "neutral";
                      const mLabel =
                        m.status === "lengkap"
                          ? "Lengkap"
                          : isPastDeadline
                          ? "Lewat tenggat"
                          : m.status === "sebagian"
                          ? "Proses"
                          : "Belum";

                      return (
                        <tr
                          key={m.kode_mapel}
                          className={
                            isFocused
                              ? "bg-[var(--mcm-primary-soft)]/60"
                              : "hover:bg-[var(--mcm-surface-muted)]/50"
                          }
                        >
                          <td className="py-2.5 px-3 text-center text-[var(--mcm-text-muted)] tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-[var(--mcm-text)] block">
                              {m.nama_mapel}
                            </span>
                            <span className="text-[11px] font-mono text-[var(--mcm-text-muted)]">
                              {m.kode_mapel}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[var(--mcm-text-secondary)]">
                            {m.guru_pengampu || (
                              <span className="text-[var(--mcm-warning-text)]">
                                Belum diplot
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums font-medium text-[var(--mcm-text)]">
                            {m.siswa_ternilai}/{m.total_siswa}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <Badge tone={mTone}>{mLabel}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="px-5 py-3.5 border-t border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {onOpenLegger && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<FileSpreadsheet className="w-4 h-4" aria-hidden="true" />}
                    onClick={() => {
                      const kls = detailState.kelas.kelas;
                      setDetailState(null);
                      onOpenLegger(kls);
                    }}
                  >
                    Buka Leger
                  </Button>
                )}
                {onOpenCetakRapor && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Printer className="w-4 h-4" aria-hidden="true" />}
                    onClick={() => {
                      const kls = detailState.kelas.kelas;
                      setDetailState(null);
                      onOpenCetakRapor(kls);
                    }}
                  >
                    Cetak Rapor
                  </Button>
                )}
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => setDetailState(null)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KIRIM PENGINGAT */}
      {isReminderModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reminder-modal-title"
          onClick={() => setIsReminderModalOpen(false)}
        >
          <div
            className="bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] rounded-t-[var(--mcm-radius-lg)] sm:rounded-[var(--mcm-radius-lg)] w-full max-w-lg overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--mcm-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-9 h-9 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] text-[var(--mcm-primary)] flex items-center justify-center"
                  aria-hidden="true"
                >
                  <MessageSquare className="w-4 h-4" />
                </span>
                <div>
                  <h3
                    id="reminder-modal-title"
                    className="text-[16px] font-bold text-[var(--mcm-text)]"
                  >
                    Kirim Pengingat Pengisian Nilai
                  </h3>
                  <p className="text-[13px] text-[var(--mcm-text-muted)] tabular-nums">
                    {reminderSummary.count} kelas belum lengkap dari {totalKelas} rombel
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsReminderModalOpen(false)}
                aria-label="Tutup dialog pengingat"
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-[var(--mcm-radius-sm)] flex items-center justify-center text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="reminder-preview-text"
                  className="text-[13px] font-semibold text-[var(--mcm-text)]"
                >
                  Pratinjau Pesan Pengingat
                </label>
                <textarea
                  id="reminder-preview-text"
                  readOnly
                  rows={5}
                  value={reminderSummary.message}
                  className="w-full rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] p-3 text-[13px] text-[var(--mcm-text)] leading-relaxed focus:outline-none"
                />
              </div>

              {teachers.some(t => Boolean(t.no_wa)) && (
                <p className="text-[12px] text-[var(--mcm-text-muted)]">
                  Salin pesan di atas lalu kirimkan ke grup WhatsApp guru atau hubungi guru mapel terkait.
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/60 flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsReminderModalOpen(false)}
              >
                Tutup
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={
                  copiedReminder ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )
                }
                onClick={handleCopyReminder}
              >
                {copiedReminder ? "Pesan Tersalin" : "Salin Pesan Pengingat"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboardNilai;
