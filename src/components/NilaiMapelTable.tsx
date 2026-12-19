"use client";

import React, { useState, useEffect, useMemo, memo, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { NilaiMapelItem, BobotNilai, MadrasahId, KKTPConfig, StatusKirimNilai } from "@/types";
import {
  Sparkles,
  Lock,
  Save,
  Target,
  Sliders,
  SlidersHorizontal,
  CheckCircle2,
  AlertTriangle,
  Info,
  BookOpen,
  Send,
  Unlock,
  Eye,
  ListFilter,
  ArrowDown,
  Check,
  AlertCircle,
  Clock,
  RotateCcw,
  RefreshCw,
  X,
  FileSpreadsheet,
  Search,
  Download,
  Upload,
  Undo2,
  Redo2,
  MoreVertical,
  History,
  LayoutGrid,
  Table2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { getKKTPConfig, saveKKTPConfig, evaluateStudentKKTP, getDefaultKKTPConfig, type D1SyncResult } from "@/lib/storage";
import { calculateNilaiMapel, calculatePredikat, isLanguageDevMapel, getStandardKKM, generateCapaianKompetensi } from "@/lib/grading";
import {
  buildNilaiDraftKey,
  computeNilaiFingerprint,
  areNilaiBatchesEquivalent,
  saveLocalDraft,
  loadLocalDraft,
  clearLocalDraft,
  type LocalDraftEnvelope,
} from "@/lib/localDraft";
import { downloadTemplateRdmSiapUnggah } from "@/lib/excel/excelHandler";
import { Badge, Button, EmptyState, HelpTooltip } from "@/components/ui";

const formatBobot = (val?: number, fallback = 25): string => {
  const n = Number(val ?? fallback);
  return Number.isFinite(n) ? Number(n.toFixed(2)).toString() : String(fallback);
};

// Lazy loading modal KKTP untuk meringankan bundle utama
const KelolaKKTPModal = dynamic(() => import("./guru/KelolaKKTPModal"), {
  ssr: false,
});

// Debounced score input cell dengan navigasi keyboard spreadsheet, dukungan 0 eksplisit, Excel paste & inline validation
interface ScoreInputProps {
  value: number;
  disabled?: boolean;
  onChange: (val: number) => void;
  className?: string;
  cellId?: string;
  onNavigateDown?: () => void;
  onNavigateUp?: () => void;
  onNavigateLeft?: () => void;
  onNavigateRight?: () => void;
  onPasteGrid?: (text: string) => void;
  inputRefCallback?: (el: HTMLInputElement | null) => void;
}

const DebouncedScoreInput = memo(function DebouncedScoreInput({
  value,
  disabled,
  onChange,
  className = "",
  cellId,
  onNavigateDown,
  onNavigateUp,
  onNavigateLeft,
  onNavigateRight,
  onPasteGrid,
  inputRefCallback,
}: ScoreInputProps) {
  const [val, setVal] = useState<string>(value > 0 ? String(value) : "");
  const [isInvalid, setIsInvalid] = useState(false);
  const explicitZeroRef = useRef(false);
  const skipNextBlurRef = useRef(false);
  const lastCellIdRef = useRef(cellId);

  useEffect(() => {
    if (lastCellIdRef.current !== cellId) {
      explicitZeroRef.current = false;
      lastCellIdRef.current = cellId;
    }
    if (value > 0) {
      explicitZeroRef.current = false;
      setVal(String(value));
    } else if (explicitZeroRef.current) {
      setVal("0");
    } else {
      setVal("");
    }
    setIsInvalid(false);
  }, [value, cellId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setVal(next);

    const num = Number(next);
    if (next !== "" && (isNaN(num) || num < 0 || num > 100)) {
      setIsInvalid(true);
    } else {
      setIsInvalid(false);
    }
  };

  const commitValue = () => {
    if (val.trim() === "") {
      explicitZeroRef.current = false;
      if (value !== 0) onChange(0);
      setIsInvalid(false);
      return;
    }
    const num = Number(val);
    if (isNaN(num)) {
      setVal(value > 0 ? String(value) : explicitZeroRef.current ? "0" : "");
      setIsInvalid(false);
      return;
    }
    const clamped = Math.min(100, Math.max(0, num));
    explicitZeroRef.current = clamped === 0;
    setVal(String(clamped));
    setIsInvalid(false);
    if (clamped !== value) {
      onChange(clamped);
    }
  };

  const handleBlur = () => {
    if (skipNextBlurRef.current) {
      skipNextBlurRef.current = false;
      return;
    }
    commitValue();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      skipNextBlurRef.current = true;
      commitValue();
      onNavigateDown?.();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      skipNextBlurRef.current = true;
      commitValue();
      onNavigateUp?.();
    } else if (e.key === "ArrowLeft" && onNavigateLeft) {
      e.preventDefault();
      skipNextBlurRef.current = true;
      commitValue();
      onNavigateLeft();
    } else if (e.key === "ArrowRight" && onNavigateRight) {
      e.preventDefault();
      skipNextBlurRef.current = true;
      commitValue();
      onNavigateRight();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (disabled || !onPasteGrid) return;
    const text = e.clipboardData.getData("text");
    if (text && (text.includes("\t") || text.includes("\n") || text.includes("\r"))) {
      e.preventDefault();
      onPasteGrid(text);
    }
  };

  return (
    <div className="relative inline-block">
      <input
        ref={inputRefCallback}
        id={cellId}
        type="number"
        min={0}
        max={100}
        disabled={disabled}
        value={val}
        placeholder="-"
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onFocus={e => e.target.select()}
        className={`w-14 text-center font-bold tabular-nums text-sm py-1.5 px-1 rounded-md border transition-all focus:outline-none focus:ring-2 focus:ring-[var(--mcm-primary)]/30 focus:border-[var(--mcm-primary)] disabled:bg-slate-100 disabled:text-slate-400 ${
          isInvalid
            ? "border-red-400 bg-red-50 text-red-900 focus:ring-red-400"
            : "border-slate-200 bg-white text-slate-800"
        } ${className}`}
      />
      {isInvalid && (
        <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 text-[9px] font-bold text-red-600 whitespace-nowrap bg-red-50 px-1 rounded border border-red-200 z-20">
          0-100
        </span>
      )}
    </div>
  );
});

// Debounced text input cell untuk catatan capaian kompetensi
interface TextInputProps {
  value: string;
  disabled?: boolean;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  onNavigateDown?: () => void;
  onNavigateUp?: () => void;
  inputRefCallback?: (el: HTMLInputElement | null) => void;
}

const DebouncedTextInput = memo(function DebouncedTextInput({
  value,
  disabled,
  onChange,
  placeholder = "",
  className = "",
  onNavigateDown,
  onNavigateUp,
  inputRefCallback,
}: TextInputProps) {
  const [val, setVal] = useState(value || "");
  const skipNextBlurRef = useRef(false);

  useEffect(() => {
    setVal(value || "");
  }, [value]);

  const commitText = () => {
    if (val !== (value || "")) {
      onChange(val);
    }
  };

  const handleBlur = () => {
    if (skipNextBlurRef.current) {
      skipNextBlurRef.current = false;
      return;
    }
    commitText();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      skipNextBlurRef.current = true;
      commitText();
      onNavigateDown?.();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      skipNextBlurRef.current = true;
      commitText();
      onNavigateUp?.();
    }
  };

  return (
    <input
      ref={inputRefCallback}
      type="text"
      disabled={disabled}
      value={val}
      onChange={e => setVal(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      className={`w-full text-xs px-3 py-1.5 rounded-md border border-slate-200 bg-white text-slate-800 font-medium transition focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-400 ${className}`}
    />
  );
});

export type SaveNilaiResult =
  | boolean
  | void
  | {
      success: boolean;
      message?: string;
      changedCount?: number;
      skippedCount?: number;
      syncPromise?: Promise<D1SyncResult>;
    };

interface Props {
  initialData: NilaiMapelItem[];
  onSave: (data: NilaiMapelItem[], options?: { silent?: boolean }) => SaveNilaiResult;
  onKirimNilai?: (latestData?: NilaiMapelItem[]) => void;
  onBatalKirim?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onRegisterFlush?: (flushFn: (() => Promise<boolean>) | null) => void;
  onLiveProgressChange?: (filled: number, total: number) => void;
  onSyncFeedback?: (status: "success" | "error", title: string, message: string) => void;
  isSaving: boolean;
  bobot?: BobotNilai;
  readOnly?: boolean;
  madrasahId?: MadrasahId;
  kodeMapel?: string;
  namaMapel?: string;
  kelas?: string;
  tahun?: string;
  semester?: string;
  statusKirim?: StatusKirimNilai;
  onOpenBobot?: () => void;
  onDownloadRdmKatrol?: (format?: "sumatif" | "sas" | "rekap_lm") => void;
  onOpenImport?: () => void;
  onDownloadTemplate?: () => void;
  onExportExcel?: (overrideData?: NilaiMapelItem[]) => void;
  onOpenHistory?: () => void;
}

export default function NilaiMapelTable({
  initialData,
  onSave,
  onKirimNilai,
  onBatalKirim,
  onDirtyChange,
  onRegisterFlush,
  onLiveProgressChange,
  onSyncFeedback,
  isSaving,
  bobot,
  readOnly = false,
  madrasahId = "ma",
  kodeMapel = "",
  namaMapel = "",
  kelas = "",
  tahun = "2026/2027",
  semester = "1",
  statusKirim,
  onOpenBobot,
  onDownloadRdmKatrol,
  onOpenImport,
  onDownloadTemplate,
  onExportExcel,
  onOpenHistory,
}: Props) {
  const [data, setData] = useState<NilaiMapelItem[]>([]);
  const [materi1, setMateri1] = useState("");
  const [materi2, setMateri2] = useState("");
  const [materi3, setMateri3] = useState("");
  const [materi4, setMateri4] = useState("");
  const [materi5, setMateri5] = useState("");
  const [materi6, setMateri6] = useState("");

  // Mode Tampilan: 'lengkap' (Semua H1-H6, STS, SAS, NA, KKTP) vs 'ringkas' (NIS, Nama, NA, Pred, Capaian)
  const [viewMode, setViewMode] = useState<"lengkap" | "ringkas">("lengkap");
  // Toggle Kolom Isian Self Report Harian (agar tabel tetap ramping saat entri angka)
  const [showSelfReport, setShowSelfReport] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [filterUnfilled, setFilterUnfilled] = useState(false);
  const [mobileCardView, setMobileCardView] = useState(false);
  const [isMateriExpanded, setIsMateriExpanded] = useState(true);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  // Undo / Redo stack untuk pengeditan tabel
  const [undoStack, setUndoStack] = useState<NilaiMapelItem[][]>([]);
  const [redoStack, setRedoStack] = useState<NilaiMapelItem[][]>([]);

  const isRowFilled = useCallback(
    (item: NilaiMapelItem) =>
      viewMode === "ringkas"
        ? (item.nilai_akhir || 0) > 0
        : (item.nilai_harian_1 || 0) > 0 ||
          (item.nilai_harian_2 || 0) > 0 ||
          (item.nilai_harian_3 || 0) > 0 ||
          (item.nilai_harian_4 || 0) > 0 ||
          (item.nilai_harian_5 || 0) > 0 ||
          (item.nilai_harian_6 || 0) > 0 ||
          (item.nilai_uts || 0) > 0 ||
          (item.nilai_uas || 0) > 0 ||
          (item.nilai_akhir || 0) > 0,
    [viewMode]
  );

  const filteredData = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return data.filter(item => {
      if (filterUnfilled && isRowFilled(item)) return false;
      if (!q) return true;
      return (
        item.nama_siswa.toLowerCase().includes(q) ||
        item.nis.toLowerCase().includes(q)
      );
    });
  }, [data, studentSearch, filterUnfilled, isRowFilled]);

  // Tutup dropdown "Lainnya" saat klik di luar atau tekan Escape
  useEffect(() => {
    if (!isMoreMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMoreMenuOpen]);

  // Status Penyimpanan Jujur:
  // 'idle' | 'local_saved' (draf lokal tersimpan, menunggu jeda sync) | 'saving' | 'saved' (server terkonfirmasi) | 'pending_sync' (gagal sync server, aman di draf lokal)
  const [saveStatus, setSaveStatus] = useState<"idle" | "local_saved" | "saving" | "saved" | "pending_sync">("idle");
  const [lastSavedTime, setLastSavedTime] = useState<string>("");
  const [lastLocalDraftTime, setLastLocalDraftTime] = useState<string>("");
  const [syncErrorMessage, setSyncErrorMessage] = useState<string>("");
  const [isDirty, setIsDirty] = useState(false);
  const [recoverableDraft, setRecoverableDraft] = useState<{
    draft: LocalDraftEnvelope<NilaiMapelItem>;
    hasServerChanged: boolean;
  } | null>(null);

  // Modal Konfirmasi Kirim Nilai
  const [isConfirmKirimOpen, setIsConfirmKirimOpen] = useState(false);

  // Modal KKTP State
  const [isKKTPModalOpen, setIsKKTPModalOpen] = useState(false);
  const [kktpConfig, setKktpConfig] = useState<KKTPConfig>(() =>
    getKKTPConfig(madrasahId, kodeMapel, kelas, tahun, semester, namaMapel)
  );

  // Popover Asal Hitungan NA (read-only breakdown)
  const [naBreakdown, setNaBreakdown] = useState<{
    item: NilaiMapelItem;
    calc: ReturnType<typeof calculateNilaiMapel>;
    anchorRect: { top: number; bottom: number; left: number; right: number };
  } | null>(null);
  const naPopoverRef = useRef<HTMLDivElement>(null);

  // Input references map untuk navigasi keyboard panah & enter
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localDraftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInFlightRef = useRef<boolean>(false);
  const queuedSyncAfterFlightRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const contextKey = `${madrasahId}|${tahun}|${semester}|${kelas}|${kodeMapel}`;
  const draftKey = useMemo(
    () =>
      kelas && kodeMapel
        ? buildNilaiDraftKey(madrasahId, tahun, semester, kelas, kodeMapel)
        : "",
    [madrasahId, tahun, semester, kelas, kodeMapel]
  );
  const lastContextKeyRef = useRef<string>(contextKey);
  const serverFingerprintRef = useRef<string>("");
  const latestStateRef = useRef<{
    isDirty: boolean;
    readOnly: boolean;
    draftKey: string;
    saveStatus: "idle" | "local_saved" | "saving" | "saved" | "pending_sync";
    buildPayload: () => NilaiMapelItem[];
    onSave: Props["onSave"];
    madrasahId: MadrasahId;
    tahun: string;
    semester: string;
    kelas: string;
    kodeMapel: string;
  } | null>(null);

  // Muat preferensi view mode dari localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedMode = localStorage.getItem("rapor_view_mode_mapel");
      if (savedMode === "ringkas" || savedMode === "lengkap") {
        setViewMode(savedMode);
      }
    }
  }, []);

  const handleToggleViewMode = (mode: "lengkap" | "ringkas") => {
    setViewMode(mode);
    if (typeof window !== "undefined") {
      localStorage.setItem("rapor_view_mode_mapel", mode);
    }
  };

  // Deteksi Language Development Program (MA: EDP / ADP)
  const isLanguageDevProgram = useMemo(() => {
    const nm = (namaMapel || "").toLowerCase();
    return (
      isLanguageDevMapel(kodeMapel) ||
      nm.includes("english development") ||
      nm.includes("arabic development")
    );
  }, [kodeMapel, namaMapel]);

  const isEDP = (kodeMapel || "").toUpperCase() === "EDP" || (namaMapel || "").toLowerCase().includes("english development");

  // Re-fetch KKTP config whenever context changes
  useEffect(() => {
    if (kodeMapel && kelas) {
      setKktpConfig(getKKTPConfig(madrasahId, kodeMapel, kelas, tahun, semester, namaMapel));
    }
  }, [madrasahId, kodeMapel, kelas, tahun, semester, namaMapel]);

  // Sinkronkan data & materi saat initialData / konteks berubah + cek pemulihan draf lokal
  useEffect(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (localDraftTimerRef.current) {
      clearTimeout(localDraftTimerRef.current);
      localDraftTimerRef.current = null;
    }

    const isContextChanged = lastContextKeyRef.current !== contextKey;
    if (isContextChanged) {
      // Flush draf lokal & sync dari konteks sebelumnya jika masih dirty sebelum berpindah
      const prev = latestStateRef.current;
      if (prev && prev.isDirty && !prev.readOnly && prev.draftKey) {
        try {
          const prevPayload = prev.buildPayload();
          saveLocalDraft({
            version: 1,
            kind: "nilai",
            contextKey: prev.draftKey,
            madrasahId: prev.madrasahId,
            tahun: prev.tahun,
            semester: prev.semester,
            kelas: prev.kelas,
            kodeMapel: prev.kodeMapel,
            savedAt: new Date().toISOString(),
            baseFingerprint: serverFingerprintRef.current,
            syncState: "local_only",
            items: prevPayload,
          });
          prev.onSave(prevPayload, { silent: true });
        } catch {
          // Non-blocking saat pindah konteks
        }
      }

      lastContextKeyRef.current = contextKey;
      setLastSavedTime("");
      setLastLocalDraftTime("");
      setSyncErrorMessage("");
      setSaveStatus("idle");
      setUndoStack([]);
      setRedoStack([]);
      setNaBreakdown(null);
      setRecoverableDraft(null);
    }

    setData(initialData);
    setIsDirty(false);

    const serverFp = computeNilaiFingerprint(initialData);
    serverFingerprintRef.current = serverFp;

    // Cek apakah terdapat draf lokal yang belum tersinkron ke server (mis. setelah reload/offline/limit)
    if (draftKey && !readOnly && initialData.length > 0) {
      const existingDraft = loadLocalDraft<NilaiMapelItem>(draftKey);
      if (existingDraft && existingDraft.syncState !== "synced") {
        if (areNilaiBatchesEquivalent(existingDraft.items, initialData)) {
          clearLocalDraft(draftKey);
          setRecoverableDraft(null);
        } else {
          setRecoverableDraft({
            draft: existingDraft,
            hasServerChanged:
              Boolean(existingDraft.baseFingerprint) && existingDraft.baseFingerprint !== serverFp,
          });
        }
      } else {
        setRecoverableDraft(null);
      }
    } else {
      setRecoverableDraft(null);
    }

    if (initialData.length > 0) {
      const stripPlaceholder = (v?: string) => {
        const s = (v || "").trim();
        return /^materi\s+ph\s*[1-6]$/i.test(s) ? "" : s;
      };
      const foundM1 = stripPlaceholder(initialData.find(r => stripPlaceholder(r.materi_1))?.materi_1);
      const foundM2 = stripPlaceholder(initialData.find(r => stripPlaceholder(r.materi_2))?.materi_2);
      const foundM3 = stripPlaceholder(initialData.find(r => stripPlaceholder(r.materi_3))?.materi_3);
      const foundM4 = stripPlaceholder(initialData.find(r => stripPlaceholder(r.materi_4))?.materi_4);
      const foundM5 = stripPlaceholder(initialData.find(r => stripPlaceholder(r.materi_5))?.materi_5);
      const foundM6 = stripPlaceholder(initialData.find(r => stripPlaceholder(r.materi_6))?.materi_6);

      const defaultM1 = isLanguageDevProgram
        ? (isEDP ? "Reading Comprehension" : "Qira'ah (Membaca Teks Arab)")
        : "";
      const defaultM2 = isLanguageDevProgram
        ? (isEDP ? "Speaking & Dialogue" : "Kalam (Muhadatsah / Berbicara)")
        : "";
      const defaultM3 = isLanguageDevProgram
        ? (isEDP ? "Listening Comprehension" : "Istima' (Menyimak Audio Arab)")
        : "";
      const defaultM4 = isLanguageDevProgram
        ? (isEDP ? "Writing & Grammar" : "Kitabah & Insya' (Menulis Kalimat)")
        : "";

      setMateri1(foundM1 || defaultM1);
      setMateri2(foundM2 || defaultM2);
      setMateri3(foundM3 || defaultM3);
      setMateri4(foundM4 || defaultM4);
      setMateri5(isLanguageDevProgram ? "" : foundM5);
      setMateri6(isLanguageDevProgram ? "" : foundM6);
    } else {
      setMateri1("");
      setMateri2("");
      setMateri3("");
      setMateri4("");
      setMateri5("");
      setMateri6("");
    }
  }, [initialData, contextKey, draftKey, readOnly, isLanguageDevProgram, isEDP]);

  // Laporkan status dirty/pending ke parent (GuruDashboard)
  useEffect(() => {
    onDirtyChange?.(isDirty || saveStatus === "pending_sync");
  }, [isDirty, saveStatus, onDirtyChange]);

  // Peringatan keluar halaman + simpan draf lokal instan sebelum tab ditutup
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const snap = latestStateRef.current;
      if (snap && (snap.isDirty || snap.saveStatus === "pending_sync") && !snap.readOnly) {
        if (snap.draftKey) {
          try {
            saveLocalDraft({
              version: 1,
              kind: "nilai",
              contextKey: snap.draftKey,
              madrasahId: snap.madrasahId,
              tahun: snap.tahun,
              semester: snap.semester,
              kelas: snap.kelas,
              kodeMapel: snap.kodeMapel,
              savedAt: new Date().toISOString(),
              baseFingerprint: serverFingerprintRef.current,
              syncState: snap.saveStatus === "pending_sync" ? "failed" : "local_only",
              items: snap.buildPayload(),
            });
          } catch {
            // Abaikan error kuota storage
          }
        }
        e.preventDefault();
        e.returnValue = "Masih ada perubahan nilai yang menunggu sinkron ke server. Draf lokal sudah diamankan di perangkat ini.";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const activeKkm = useMemo(
    () => kktpConfig.nilai_tuntas_minimal ?? getStandardKKM(kodeMapel, namaMapel),
    [kktpConfig.nilai_tuntas_minimal, kodeMapel, namaMapel]
  );

  const buildPayload = useCallback((): NilaiMapelItem[] => {
    const materis = [materi1, materi2, materi3, materi4, materi5, materi6];
    return data.map(item => {
      const calc = calculateNilaiMapel(item, bobot, { kkm: activeKkm, useOlahan: true });
      const h1 = Number(item.nilai_harian_1) || 0;
      const h2 = Number(item.nilai_harian_2) || 0;
      const h3 = Number(item.nilai_harian_3) || 0;
      const h4 = Number(item.nilai_harian_4) || 0;

      const baseRow: NilaiMapelItem = {
        ...item,
        materi_1: materi1,
        materi_2: materi2,
        materi_3: materi3,
        materi_4: materi4,
        materi_5: isLanguageDevProgram ? undefined : materi5,
        materi_6: isLanguageDevProgram ? undefined : materi6,
        nilai_harian_5: isLanguageDevProgram ? undefined : (item.nilai_harian_5 ?? null),
        nilai_harian_6: isLanguageDevProgram ? undefined : (item.nilai_harian_6 ?? null),
        rata_harian_murni: calc.rataHarianMurni,
        rata_harian_olahan: calc.rataHarianOlahan,
        nilai_uts_olahan: calc.stsOlahan,
        nilai_uas_olahan: calc.sasOlahan,
        nilai_akhir_murni: calc.nilaiAkhirMurni,
        nilai_akhir: calc.nilaiAkhirOlahan,
        nilai_olahan: calc.nilaiAkhirOlahan,
        is_manual_na: calc.isManualNa,
        predikat: calc.predikat,
        sub_skills: isLanguageDevProgram
          ? {
              reading: h1,
              speaking: h2,
              listening: h3,
              writing: h4,
            }
          : undefined,
      };

      if (!baseRow.is_manual_catatan && calc.hasScore && !(baseRow.catatan_mapel || "").trim()) {
        baseRow.catatan_mapel = generateCapaianKompetensi(baseRow, {
          kkm: activeKkm,
          namaMapel: namaMapel || kodeMapel,
          isLanguageDev: isLanguageDevProgram,
          materis,
        });
      }

      return baseRow;
    });
  }, [data, materi1, materi2, materi3, materi4, materi5, materi6, bobot, activeKkm, isLanguageDevProgram, namaMapel, kodeMapel]);

  const formatNowTime = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  };

  // Simpan salinan draf lokal instan ke localStorage
  const persistLocalDraftNow = useCallback(
    (payloadOverride?: NilaiMapelItem[], syncState: "local_only" | "syncing" | "failed" = "local_only", errMsg?: string) => {
      if (!draftKey || readOnly) return;
      const items = payloadOverride ?? buildPayload();
      const saved = saveLocalDraft<NilaiMapelItem>({
        version: 1,
        kind: "nilai",
        contextKey: draftKey,
        madrasahId,
        tahun,
        semester,
        kelas,
        kodeMapel,
        savedAt: new Date().toISOString(),
        baseFingerprint: serverFingerprintRef.current,
        syncState,
        lastSyncError: errMsg,
        items,
      });
      if (saved && isMountedRef.current) {
        setLastLocalDraftTime(formatNowTime());
      }
    },
    [draftKey, readOnly, buildPayload, madrasahId, tahun, semester, kelas, kodeMapel]
  );

  // Sinkronisasi single-flight ke server D1 dengan status jujur (anti duplikasi request)
  const executeSyncToServer = useCallback(
    async (options?: { silent?: boolean; payloadOverride?: NilaiMapelItem[] }): Promise<boolean> => {
      if (readOnly || data.length === 0) return false;

      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      if (localDraftTimerRef.current) {
        clearTimeout(localDraftTimerRef.current);
        localDraftTimerRef.current = null;
      }

      if (syncInFlightRef.current) {
        queuedSyncAfterFlightRef.current = true;
        return false;
      }

      const payload = options?.payloadOverride ?? buildPayload();
      persistLocalDraftNow(payload, "syncing");

      syncInFlightRef.current = true;
      if (isMountedRef.current) {
        setSaveStatus("saving");
      }

      try {
        const result = onSave(payload, { silent: options?.silent ?? true });
        if (result === false) {
          persistLocalDraftNow(payload, "failed", "Penyimpanan ditolak atau nilai terkunci.");
          if (isMountedRef.current) {
            setSyncErrorMessage("Penyimpanan ditolak atau nilai sedang terkunci.");
            setSaveStatus("pending_sync");
          }
          return false;
        }

        const syncPromise =
          result && typeof result === "object" && "syncPromise" in result
            ? result.syncPromise
            : undefined;

        if (syncPromise) {
          const syncRes = await syncPromise;
          if (!syncRes.ok) {
            const reason =
              syncRes.message ||
              (syncRes.status === 0
                ? "Koneksi internet terputus."
                : `Server sibuk/terbatas (HTTP ${syncRes.status || 503}).`);
            persistLocalDraftNow(payload, "failed", reason);
            if (isMountedRef.current) {
              setSyncErrorMessage(reason);
              setSaveStatus("pending_sync");
            }
            onSyncFeedback?.(
              "error",
              "Gagal Sinkron ke Server",
              `${reason} Nilai tetap aman di draf lokal perangkat ini — klik Kirim Ulang atau Ekspor Excel Cadangan.`
            );
            return false;
          }
        }

        // Terkonfirmasi tersimpan di server
        if (draftKey) {
          clearLocalDraft(draftKey);
        }
        serverFingerprintRef.current = computeNilaiFingerprint(payload);
        const changedCount =
          result && typeof result === "object" && "changedCount" in result
            ? Number(result.changedCount ?? 0)
            : 0;
        if (isMountedRef.current) {
          setIsDirty(false);
          setSyncErrorMessage("");
          setSaveStatus("saved");
          setLastSavedTime(formatNowTime());
          setRecoverableDraft(null);
        }
        if ((options?.silent ?? true) && changedCount > 0) {
          onSyncFeedback?.(
            "success",
            "Nilai Tersimpan di Server",
            `${changedCount} perubahan nilai siswa Kelas ${kelas} berhasil tersinkron otomatis ke server.`
          );
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gangguan jaringan saat menyinkronkan ke server.";
        persistLocalDraftNow(payload, "failed", msg);
        if (isMountedRef.current) {
          setSyncErrorMessage(msg);
          setSaveStatus("pending_sync");
        }
        onSyncFeedback?.(
          "error",
          "Gagal Sinkron ke Server",
          `${msg} Nilai tetap aman di draf lokal perangkat ini.`
        );
        return false;
      } finally {
        syncInFlightRef.current = false;
        if (queuedSyncAfterFlightRef.current && isMountedRef.current) {
          queuedSyncAfterFlightRef.current = false;
          void executeSyncToServer({ silent: true });
        }
      }
    },
    [readOnly, data.length, buildPayload, persistLocalDraftNow, onSave, draftKey, onSyncFeedback, kelas]
  );

  // Perbarui ref terbaru untuk unmount / pindah konteks / beforeunload
  useEffect(() => {
    latestStateRef.current = {
      isDirty,
      readOnly,
      draftKey,
      saveStatus,
      buildPayload,
      onSave,
      madrasahId,
      tahun,
      semester,
      kelas,
      kodeMapel,
    };
  }, [isDirty, readOnly, draftKey, saveStatus, buildPayload, onSave, madrasahId, tahun, semester, kelas, kodeMapel]);

  // Daftarkan flush handler ke parent (GuruDashboard) untuk navigasi langkah / kelas
  useEffect(() => {
    if (!onRegisterFlush) return;
    onRegisterFlush(async () => {
      const snap = latestStateRef.current;
      if (!snap || snap.readOnly || (!snap.isDirty && snap.saveStatus !== "pending_sync")) {
        return true;
      }
      return executeSyncToServer({ silent: true });
    });
    return () => onRegisterFlush(null);
  }, [onRegisterFlush, executeSyncToServer]);

  // Flush saat komponen unmount (misal berpindah tab atau keluar menu)
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      if (localDraftTimerRef.current) clearTimeout(localDraftTimerRef.current);
      const snap = latestStateRef.current;
      if (snap && snap.isDirty && !snap.readOnly) {
        try {
          const finalPayload = snap.buildPayload();
          if (snap.draftKey) {
            saveLocalDraft({
              version: 1,
              kind: "nilai",
              contextKey: snap.draftKey,
              madrasahId: snap.madrasahId,
              tahun: snap.tahun,
              semester: snap.semester,
              kelas: snap.kelas,
              kodeMapel: snap.kodeMapel,
              savedAt: new Date().toISOString(),
              baseFingerprint: serverFingerprintRef.current,
              syncState: "local_only",
              items: finalPayload,
            });
          }
          snap.onSave(finalPayload, { silent: true });
        } catch {
          // Abaikan error saat unmount
        }
      }
    };
  }, []);

  // 1. Draf lokal instan (350 ms ke localStorage) — melindungi ketikan walau koneksi putus
  useEffect(() => {
    if (!isDirty || readOnly || data.length === 0) return;
    if (localDraftTimerRef.current) clearTimeout(localDraftTimerRef.current);
    localDraftTimerRef.current = setTimeout(() => {
      persistLocalDraftNow(undefined, saveStatus === "pending_sync" ? "failed" : "local_only");
    }, 350);
    return () => {
      if (localDraftTimerRef.current) {
        clearTimeout(localDraftTimerRef.current);
        localDraftTimerRef.current = null;
      }
    };
  }, [isDirty, readOnly, data, materi1, materi2, materi3, materi4, materi5, materi6, persistLocalDraftNow, saveStatus]);

  // 2. Auto-save ke server D1 debounced 9 detik (hemat >90% kuota write D1)
  useEffect(() => {
    if (!isDirty || readOnly || isSaving || data.length === 0) return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = setTimeout(() => {
      void executeSyncToServer({ silent: true });
    }, 9000);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [isDirty, readOnly, isSaving, data, materi1, materi2, materi3, materi4, materi5, materi6, executeSyncToServer]);

  // 3. Saat koneksi internet kembali online, otomatis coba sinkron ulang 1x dengan aman (idempoten)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOnline = () => {
      const snap = latestStateRef.current;
      if (snap && !snap.readOnly && (snap.saveStatus === "pending_sync" || snap.isDirty)) {
        void executeSyncToServer({ silent: true });
      }
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [executeSyncToServer]);

  // Statistik ringkas kelas (Terisi X/Y, Rata-rata, Tertinggi, Terendah)
  const summaryStats = useMemo(() => {
    const total = data.length;
    const scores: number[] = [];
    for (const item of data) {
      const calc = calculateNilaiMapel(item, bobot, { kkm: activeKkm, useOlahan: true });
      if (calc.hasScore && Number.isFinite(calc.nilaiAkhirOlahan)) {
        scores.push(calc.nilaiAkhirOlahan);
      }
    }
    const terisi = scores.length;
    if (terisi === 0) {
      return { terisi: 0, total, rataRata: null as number | null, tertinggi: null as number | null, terendah: null as number | null };
    }
    const sum = scores.reduce((acc, n) => acc + n, 0);
    return {
      terisi,
      total,
      rataRata: Number((sum / terisi).toFixed(1)),
      tertinggi: Math.max(...scores),
      terendah: Math.min(...scores),
    };
  }, [data, bobot, activeKkm]);

  // Laporkan progres pengisian nilai secara real-time ke Sticky Top Context Bar
  useEffect(() => {
    onLiveProgressChange?.(summaryStats.terisi, summaryStats.total);
  }, [summaryStats.terisi, summaryStats.total, onLiveProgressChange]);

  const materiListMeta = useMemo(() => {
    const items = isLanguageDevProgram
      ? [
          { num: 1 as const, code: "Sub 1", label: isEDP ? "Reading" : "Reading (Qira'ah)", value: materi1, placeholder: "Reading Comprehension...", tip: "Aspek Membaca" },
          { num: 2 as const, code: "Sub 2", label: isEDP ? "Speaking" : "Speaking (Kalam)", value: materi2, placeholder: "Speaking & Dialogue...", tip: "Aspek Berbicara" },
          { num: 3 as const, code: "Sub 3", label: isEDP ? "Listening" : "Listening (Istima')", value: materi3, placeholder: "Listening Comprehension...", tip: "Aspek Menyimak" },
          { num: 4 as const, code: "Sub 4", label: isEDP ? "Writing" : "Writing (Kitabah)", value: materi4, placeholder: "Writing & Grammar...", tip: "Aspek Menulis" },
        ]
      : [
          { num: 1 as const, code: "PH1", label: "Materi 1", value: materi1, placeholder: "Contoh: Hukum Bacaan Mad...", tip: "Lingkup Materi 1 (PH1)" },
          { num: 2 as const, code: "PH2", label: "Materi 2", value: materi2, placeholder: "Contoh: Meneladani Akhlak...", tip: "Lingkup Materi 2 (PH2)" },
          { num: 3 as const, code: "PH3", label: "Materi 3", value: materi3, placeholder: "Contoh: Memahami Kaidah...", tip: "Lingkup Materi 3 (PH3)" },
          { num: 4 as const, code: "PH4", label: "Materi 4", value: materi4, placeholder: "Contoh: Menelaah Sumber...", tip: "Lingkup Materi 4 (PH4)" },
          { num: 5 as const, code: "PH5", label: "Materi 5", value: materi5, placeholder: "Opsional: Penerapan Konsep...", tip: "Lingkup Materi 5 (PH5)" },
          { num: 6 as const, code: "PH6", label: "Materi 6", value: materi6, placeholder: "Opsional: Analisis Lanjutan...", tip: "Lingkup Materi 6 (PH6)" },
        ];
    const filledCount = items.filter((m) => m.value.trim().length > 0).length;
    return { items, filledCount, totalCount: items.length };
  }, [isLanguageDevProgram, isEDP, materi1, materi2, materi3, materi4, materi5, materi6]);

  const pushUndoSnapshot = useCallback((snapshot: NilaiMapelItem[]) => {
    setUndoStack(prev => [...prev.slice(-29), snapshot]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    if (readOnly || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack(prev => prev.slice(0, -1));
    setRedoStack(prev => [...prev.slice(-29), data]);
    setData(previous);
    setIsDirty(true);
    setSaveStatus("local_saved");
  }, [readOnly, undoStack, data]);

  const handleRedo = useCallback(() => {
    if (readOnly || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(prev => prev.slice(0, -1));
    setUndoStack(prev => [...prev.slice(-29), data]);
    setData(next);
    setIsDirty(true);
    setSaveStatus("local_saved");
  }, [readOnly, redoStack, data]);

  // Pintasan keyboard Ctrl+Z / Ctrl+Y untuk Undo/Redo tabel
  useEffect(() => {
    const handleGlobalUndoRedo = (e: KeyboardEvent) => {
      if (readOnly) return;
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && (target as HTMLInputElement).type === "text"))) {
        return;
      }
      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
        if (redoStack.length > 0) {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener("keydown", handleGlobalUndoRedo);
    return () => window.removeEventListener("keydown", handleGlobalUndoRedo);
  }, [readOnly, undoStack.length, redoStack.length, handleUndo, handleRedo]);

  // Hitung progres kelengkapan nilai (cek seluruh H1-H6, STS, SAS, NA)
  const progressStats = useMemo(() => {
    const total = data.length;
    if (total === 0) return { total: 0, filled: 0, percent: 0, firstUnfilledNis: null };

    let filled = 0;
    let firstUnfilledNis: string | null = null;

    data.forEach(item => {
      const isFilled =
        viewMode === "ringkas"
          ? (item.nilai_akhir || 0) > 0
          : (item.nilai_harian_1 || 0) > 0 ||
            (item.nilai_harian_2 || 0) > 0 ||
            (item.nilai_harian_3 || 0) > 0 ||
            (item.nilai_harian_4 || 0) > 0 ||
            (item.nilai_harian_5 || 0) > 0 ||
            (item.nilai_harian_6 || 0) > 0 ||
            (item.nilai_uts || 0) > 0 ||
            (item.nilai_uas || 0) > 0 ||
            (item.nilai_akhir || 0) > 0;

      if (isFilled) {
        filled++;
      } else if (!firstUnfilledNis) {
        firstUnfilledNis = item.nis;
      }
    });

    const percent = Math.round((filled / total) * 100);
    return { total, filled, percent, firstUnfilledNis };
  }, [data, viewMode]);

  // Hitung statistik KKTP & pratinjau Katrol RDM (hanya evaluasi siswa bernilai — berbasis nilai murni)
  const kktpStats = useMemo(() => {
    let tuntas = 0;
    let remedial = 0;
    let belowKkmCount = 0;
    data.forEach(s => {
      const calc = calculateNilaiMapel(s, bobot, { kkm: activeKkm, useOlahan: true });
      if (!calc.hasScore) return;
      if (calc.nilaiAkhirMurni > 0 && calc.nilaiAkhirMurni < activeKkm) {
        belowKkmCount++;
      }
      if (evaluateStudentKKTP(calc.nilaiAkhirMurni, kktpConfig).isTuntas) {
        tuntas++;
      } else {
        remedial++;
      }
    });
    return { tuntas, remedial, belowKkmCount };
  }, [data, bobot, activeKkm, kktpConfig]);

  // Tombol Lompat ke Siswa yang Belum Terisi
  const handleJumpToUnfilled = () => {
    if (!progressStats.firstUnfilledNis) return;
    const focusTarget = (nis: string) => {
      const targetInput =
        inputRefs.current[`${nis}-h1`] ||
        inputRefs.current[`${nis}-na`] ||
        inputRefs.current[`${nis}-sts`];

      if (targetInput) {
        targetInput.scrollIntoView({ behavior: "smooth", block: "center" });
        targetInput.focus();
        targetInput.select();
        return true;
      }
      return false;
    };

    if (!focusTarget(progressStats.firstUnfilledNis) && studentSearch.trim()) {
      setStudentSearch("");
      setTimeout(() => {
        if (progressStats.firstUnfilledNis) {
          focusTarget(progressStats.firstUnfilledNis);
        }
      }, 60);
    }
  };

  const handleMateriChange = (idx: 1 | 2 | 3 | 4 | 5 | 6, value: string) => {
    if (readOnly) return;
    if (idx === 1) setMateri1(value);
    if (idx === 2) setMateri2(value);
    if (idx === 3) setMateri3(value);
    if (idx === 4) setMateri4(value);
    if (idx === 5) setMateri5(value);
    if (idx === 6) setMateri6(value);

    const nextMateris = [materi1, materi2, materi3, materi4, materi5, materi6];
    nextMateris[idx - 1] = value;

    setIsDirty(true);
    setSaveStatus("local_saved");
    setData(prev =>
      prev.map(row => {
        const updatedRow: NilaiMapelItem = {
          ...row,
          [`materi_${idx}`]: value,
        };
        if (!updatedRow.is_manual_catatan) {
          updatedRow.catatan_mapel = generateCapaianKompetensi(updatedRow, {
            kkm: activeKkm,
            namaMapel: namaMapel || kodeMapel,
            isLanguageDev: isLanguageDevProgram,
            materis: nextMateris,
          });
        }
        return updatedRow;
      })
    );
  };

  const handleRowChange = (
    nis: string,
    field: keyof NilaiMapelItem,
    val: string | number
  ) => {
    if (readOnly) return;
    pushUndoSnapshot(data);
    setIsDirty(true);
    setSaveStatus("local_saved");
    const currentMateris = [materi1, materi2, materi3, materi4, materi5, materi6];

    setData(prev =>
      prev.map(row => {
        if (row.nis !== nis) return row;

        if (field === "catatan_mapel") {
          return {
            ...row,
            catatan_mapel: String(val),
            is_manual_catatan: true,
          };
        }

        if (
          field === "self_report_1" ||
          field === "self_report_2" ||
          field === "self_report_3" ||
          field === "self_report_4" ||
          field === "self_report_5" ||
          field === "self_report_6"
        ) {
          return {
            ...row,
            [field]: String(val),
          };
        }

        if (field === "nilai_akhir") {
          const parsedNa = Number(val);
          const manualNa = Number.isFinite(parsedNa) ? Math.round(Math.min(100, Math.max(0, parsedNa))) : 0;
          const nextManualRow: NilaiMapelItem = {
            ...row,
            nilai_akhir: manualNa,
            nilai_olahan: manualNa,
            nilai_akhir_murni: manualNa,
            is_manual_na: manualNa > 0,
            predikat: manualNa > 0 ? calculatePredikat(manualNa, activeKkm) : undefined,
          };
          if (!nextManualRow.is_manual_catatan) {
            nextManualRow.catatan_mapel = generateCapaianKompetensi(nextManualRow, {
              kkm: activeKkm,
              namaMapel: namaMapel || kodeMapel,
              isLanguageDev: isLanguageDevProgram,
              materis: currentMateris,
            });
          }
          return nextManualRow;
        }

        const updated: NilaiMapelItem = {
          ...row,
          [field]: val,
          is_manual_na: false,
        };

        const calc = calculateNilaiMapel(updated, bobot, { kkm: activeKkm, useOlahan: true });
        const h1 = Number(updated.nilai_harian_1) || 0;
        const h2 = Number(updated.nilai_harian_2) || 0;
        const h3 = Number(updated.nilai_harian_3) || 0;
        const h4 = Number(updated.nilai_harian_4) || 0;

        const nextRow: NilaiMapelItem = {
          ...updated,
          rata_harian_murni: calc.rataHarianMurni,
          rata_harian_olahan: calc.rataHarianOlahan,
          nilai_uts_olahan: calc.stsOlahan,
          nilai_uas_olahan: calc.sasOlahan,
          nilai_akhir_murni: calc.nilaiAkhirMurni,
          nilai_akhir: calc.nilaiAkhirOlahan,
          nilai_olahan: calc.nilaiAkhirOlahan,
          is_manual_na: calc.isManualNa,
          predikat: calc.predikat,
          sub_skills: isLanguageDevProgram
            ? {
                reading: h1,
                speaking: h2,
                listening: h3,
                writing: h4,
              }
            : undefined,
        };

        if (!nextRow.is_manual_catatan) {
          nextRow.catatan_mapel = generateCapaianKompetensi(nextRow, {
            kkm: activeKkm,
            namaMapel: namaMapel || kodeMapel,
            isLanguageDev: isLanguageDevProgram,
            materis: currentMateris,
          });
        }

        return nextRow;
      })
    );
  };

  const handleResetRowDeskripsi = (nis: string) => {
    if (readOnly) return;
    const currentMateris = [materi1, materi2, materi3, materi4, materi5, materi6];
    setIsDirty(true);
    setSaveStatus("local_saved");
    setData(prev =>
      prev.map(row => {
        if (row.nis !== nis) return row;
        const generated = generateCapaianKompetensi(row, {
          kkm: activeKkm,
          namaMapel: namaMapel || kodeMapel,
          isLanguageDev: isLanguageDevProgram,
          materis: currentMateris,
        });
        return {
          ...row,
          catatan_mapel: generated,
          is_manual_catatan: false,
        };
      })
    );
  };

  const handleAutoGenerateDeskripsi = () => {
    if (readOnly) return;
    const currentMateris = [materi1, materi2, materi3, materi4, materi5, materi6];

    setIsDirty(true);
    setSaveStatus("local_saved");
    setData(prev =>
      prev.map(row => {
        const desc = generateCapaianKompetensi(row, {
          kkm: activeKkm,
          namaMapel: namaMapel || kodeMapel,
          isLanguageDev: isLanguageDevProgram,
          materis: currentMateris,
        });
        return {
          ...row,
          catatan_mapel: desc,
          is_manual_catatan: false,
        };
      })
    );
  };

  const handleSaveAll = useCallback((): boolean => {
    if (readOnly) return false;
    void executeSyncToServer({ silent: false });
    return true;
  }, [readOnly, executeSyncToServer]);

  const handleRestoreDraftAndSync = useCallback(() => {
    if (!recoverableDraft || readOnly) return;
    const restored = recoverableDraft.draft.items;
    setData(restored);
    const stripPlaceholder = (v?: string) => {
      const s = (v || "").trim();
      return /^materi\s+ph\s*[1-6]$/i.test(s) ? "" : s;
    };
    const m1 = stripPlaceholder(restored.find(r => stripPlaceholder(r.materi_1))?.materi_1);
    const m2 = stripPlaceholder(restored.find(r => stripPlaceholder(r.materi_2))?.materi_2);
    const m3 = stripPlaceholder(restored.find(r => stripPlaceholder(r.materi_3))?.materi_3);
    const m4 = stripPlaceholder(restored.find(r => stripPlaceholder(r.materi_4))?.materi_4);
    const m5 = stripPlaceholder(restored.find(r => stripPlaceholder(r.materi_5))?.materi_5);
    const m6 = stripPlaceholder(restored.find(r => stripPlaceholder(r.materi_6))?.materi_6);
    if (m1) setMateri1(m1);
    if (m2) setMateri2(m2);
    if (m3) setMateri3(m3);
    if (m4) setMateri4(m4);
    if (!isLanguageDevProgram && m5) setMateri5(m5);
    if (!isLanguageDevProgram && m6) setMateri6(m6);
    setIsDirty(true);
    setRecoverableDraft(null);
    void executeSyncToServer({ silent: false, payloadOverride: restored });
  }, [recoverableDraft, readOnly, isLanguageDevProgram, executeSyncToServer]);

  const handleDiscardRecoverableDraft = useCallback(() => {
    if (draftKey) clearLocalDraft(draftKey);
    setRecoverableDraft(null);
  }, [draftKey]);

  const handleSaveKKTP = (newConfig: KKTPConfig) => {
    if (readOnly) return;
    saveKKTPConfig(madrasahId, newConfig);
    setKktpConfig(newConfig);
  };

  const handleResetDefaultKKTP = () => {
    if (readOnly) return;
    const def = getDefaultKKTPConfig(madrasahId, kodeMapel, kelas, tahun, semester, namaMapel);
    saveKKTPConfig(madrasahId, def);
    setKktpConfig(def);
  };

  useEffect(() => {
    if (!naBreakdown) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target;
      if (
        naPopoverRef.current &&
        target instanceof Node &&
        !naPopoverRef.current.contains(target)
      ) {
        if (target instanceof Element && target.closest("[data-na-trigger]")) return;
        setNaBreakdown(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNaBreakdown(null);
      }
    };
    const handleResize = () => {
      setNaBreakdown(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [naBreakdown]);

  const handleToggleNaBreakdown = useCallback(
    (
      e: React.MouseEvent<HTMLButtonElement>,
      item: NilaiMapelItem,
      calc: ReturnType<typeof calculateNilaiMapel>
    ) => {
      e.stopPropagation();
      if (!calc.hasScore) return;
      if (naBreakdown && naBreakdown.item.nis === item.nis) {
        setNaBreakdown(null);
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      setNaBreakdown({
        item,
        calc,
        anchorRect: {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
        },
      });
    },
    [naBreakdown]
  );

  const naPopoverStyle = useMemo(() => {
    if (!naBreakdown || typeof window === "undefined") return undefined;
    const width = Math.min(320, window.innerWidth - 24);
    const estimatedHeight = 290;
    const spaceBelow = window.innerHeight - naBreakdown.anchorRect.bottom;
    const openAbove = spaceBelow < estimatedHeight && naBreakdown.anchorRect.top > estimatedHeight;
    const top = openAbove
      ? Math.max(12, naBreakdown.anchorRect.top - estimatedHeight - 8)
      : Math.min(window.innerHeight - estimatedHeight - 12, naBreakdown.anchorRect.bottom + 8);
    const left = Math.max(
      12,
      Math.min(window.innerWidth - width - 12, naBreakdown.anchorRect.right - width)
    );
    return { top: `${top}px`, left: `${left}px`, width: `${width}px` };
  }, [naBreakdown]);

  // Urutan kolom skor untuk navigasi horizontal (ArrowLeft/ArrowRight) & Excel Paste
  const scoreColumnDefs = useMemo<Array<{ key: string; field: keyof NilaiMapelItem }>>(() => {
    if (viewMode === "ringkas") {
      return [{ key: "na", field: "nilai_akhir" }];
    }
    const base: Array<{ key: string; field: keyof NilaiMapelItem }> = [
      { key: "h1", field: "nilai_harian_1" },
      { key: "h2", field: "nilai_harian_2" },
      { key: "h3", field: "nilai_harian_3" },
      { key: "h4", field: "nilai_harian_4" },
    ];
    if (!isLanguageDevProgram) {
      base.push(
        { key: "h5", field: "nilai_harian_5" },
        { key: "h6", field: "nilai_harian_6" }
      );
    }
    base.push(
      { key: "sts", field: "nilai_uts" },
      { key: "sas", field: "nilai_uas" }
    );
    return base;
  }, [viewMode, isLanguageDevProgram]);

  // Navigasi vertikal antar siswa di kolom yang sama (mengikuti hasil filter aktif)
  const navigateVertical = (currentIndex: number, columnKey: string, direction: "up" | "down") => {
    const targetIndex = direction === "down" ? currentIndex + 1 : currentIndex - 1;
    if (targetIndex >= 0 && targetIndex < filteredData.length) {
      const targetNis = filteredData[targetIndex].nis;
      const targetInput = inputRefs.current[`${targetNis}-${columnKey}`];
      if (targetInput) {
        targetInput.focus();
        targetInput.select();
      }
    }
  };

  // Navigasi horizontal antar kolom skor pada baris siswa yang sama
  const navigateHorizontal = (currentIndex: number, columnKey: string, direction: "left" | "right") => {
    const colIdx = scoreColumnDefs.findIndex(c => c.key === columnKey);
    if (colIdx === -1) return;
    const targetColIdx = direction === "right" ? colIdx + 1 : colIdx - 1;
    if (targetColIdx < 0 || targetColIdx >= scoreColumnDefs.length) return;
    const row = filteredData[currentIndex];
    if (!row) return;
    const targetInput = inputRefs.current[`${row.nis}-${scoreColumnDefs[targetColIdx].key}`];
    if (targetInput) {
      targetInput.focus();
      targetInput.select();
    }
  };

  // Dukungan Excel Paste (Ctrl+V tab/newline multi-sel)
  const handlePasteGrid = useCallback(
    (startRowIdx: number, startColKey: string, clipboardText: string) => {
      if (readOnly) return;
      const startColIdx = scoreColumnDefs.findIndex(c => c.key === startColKey);
      if (startColIdx === -1) return;

      const rawRows = clipboardText
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .split("\n")
        .filter((line, i, arr) => !(i === arr.length - 1 && line === ""));

      if (rawRows.length === 0) return;

      const updatesByNis = new Map<string, Partial<NilaiMapelItem>>();
      rawRows.forEach((line, rOffset) => {
        const targetRow = filteredData[startRowIdx + rOffset];
        if (!targetRow) return;
        const cells = line.split("\t");
        cells.forEach((cellRaw, cOffset) => {
          const colDef = scoreColumnDefs[startColIdx + cOffset];
          if (!colDef) return;
          const cleaned = cellRaw.trim().replace(",", ".");
          if (cleaned === "" || cleaned === "-") return;
          const num = Number(cleaned);
          if (!Number.isFinite(num)) return;
          const clamped = Math.round(Math.min(100, Math.max(0, num)));
          const existing = updatesByNis.get(targetRow.nis) || {};
          (existing as Record<string, number>)[colDef.field as string] = clamped;
          updatesByNis.set(targetRow.nis, existing);
        });
      });

      if (updatesByNis.size === 0) return;

      pushUndoSnapshot(data);
      setIsDirty(true);
      setSaveStatus("local_saved");
      const currentMateris = [materi1, materi2, materi3, materi4, materi5, materi6];

      setData(prev =>
        prev.map(row => {
          const patch = updatesByNis.get(row.nis);
          if (!patch) return row;

          if (viewMode === "ringkas" && typeof patch.nilai_akhir === "number") {
            const manualNa = patch.nilai_akhir;
            const nextManualRow: NilaiMapelItem = {
              ...row,
              nilai_akhir: manualNa,
              nilai_olahan: manualNa,
              nilai_akhir_murni: manualNa,
              is_manual_na: manualNa > 0,
              predikat: manualNa > 0 ? calculatePredikat(manualNa, activeKkm) : undefined,
            };
            if (!nextManualRow.is_manual_catatan) {
              nextManualRow.catatan_mapel = generateCapaianKompetensi(nextManualRow, {
                kkm: activeKkm,
                namaMapel: namaMapel || kodeMapel,
                isLanguageDev: isLanguageDevProgram,
                materis: currentMateris,
              });
            }
            return nextManualRow;
          }

          const updated: NilaiMapelItem = {
            ...row,
            ...patch,
            is_manual_na: false,
          };
          const calc = calculateNilaiMapel(updated, bobot, { kkm: activeKkm, useOlahan: true });
          const nextRow: NilaiMapelItem = {
            ...updated,
            rata_harian_murni: calc.rataHarianMurni,
            rata_harian_olahan: calc.rataHarianOlahan,
            nilai_uts_olahan: calc.stsOlahan,
            nilai_uas_olahan: calc.sasOlahan,
            nilai_akhir_murni: calc.nilaiAkhirMurni,
            nilai_akhir: calc.nilaiAkhirOlahan,
            nilai_olahan: calc.nilaiAkhirOlahan,
            is_manual_na: calc.isManualNa,
            predikat: calc.predikat,
            sub_skills: isLanguageDevProgram
              ? {
                  reading: Number(updated.nilai_harian_1) || 0,
                  speaking: Number(updated.nilai_harian_2) || 0,
                  listening: Number(updated.nilai_harian_3) || 0,
                  writing: Number(updated.nilai_harian_4) || 0,
                }
              : undefined,
          };
          if (!nextRow.is_manual_catatan) {
            nextRow.catatan_mapel = generateCapaianKompetensi(nextRow, {
              kkm: activeKkm,
              namaMapel: namaMapel || kodeMapel,
              isLanguageDev: isLanguageDevProgram,
              materis: currentMateris,
            });
          }
          return nextRow;
        })
      );
    },
    [
      readOnly,
      scoreColumnDefs,
      filteredData,
      pushUndoSnapshot,
      data,
      materi1,
      materi2,
      materi3,
      materi4,
      materi5,
      materi6,
      viewMode,
      activeKkm,
      namaMapel,
      kodeMapel,
      isLanguageDevProgram,
      bobot,
    ]
  );

  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={<BookOpen className="w-5 h-5 text-[var(--mcm-text-muted)]" />}
        title="Belum Ada Data Peserta Didik"
        description="Daftar siswa untuk kelas dan mata pelajaran ini belum tersedia. Pastikan rombongan belajar telah diisi oleh admin."
      />
    );
  }

  // Label Pendekatan KKTP untuk Header
  const getPendekatanLabel = (p: string) => {
    if (p === "deskripsi_kriteria") return "Deskripsi Kriteria";
    if (p === "rubrik") return "Rubrik Penilaian";
    return "Interval Nilai (0-100%)";
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Banner Pemulihan Draf Lokal (setelah reload / offline / limit D1) */}
      {recoverableDraft && !readOnly && (
        <div
          role="region"
          aria-label="Pemulihan draf lokal nilai"
          className="p-3.5 rounded-xl border border-[var(--mcm-warning-border)] bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] shadow-sm space-y-2.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-xs">
                <p className="font-bold">
                  Draf Lokal Ditemukan (Tersimpan di perangkat{" "}
                  {new Date(recoverableDraft.draft.savedAt).toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  ) — Belum Tersinkron ke Server
                </p>
                <p className="opacity-90 leading-relaxed">
                  {recoverableDraft.hasServerChanged
                    ? "Perhatian: Data di server juga mengalami pembaruan sejak draf ini dibuat. Sebaiknya unduh Ekspor Draf ke Excel terlebih dahulu sebelum memulihkan agar tidak menimpa data server yang lebih baru."
                    : "Perubahan nilai Anda sebelumnya tersimpan aman di browser ini saat jaringan/server terganggu. Anda dapat memulihkan dan mengirim ulang ke server sekarang."}
                </p>
                {recoverableDraft.draft.lastSyncError && (
                  <p className="text-[11px] opacity-80">
                    Catatan terakhir: {recoverableDraft.draft.lastSyncError}
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Button
              variant="primary"
              size="sm"
              onClick={handleRestoreDraftAndSync}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Pulihkan Draf &amp; Kirim Ulang
            </Button>
            {onExportExcel && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onExportExcel(recoverableDraft.draft.items)}
                leftIcon={<FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Ekspor Draf ke Excel
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDiscardRecoverableDraft}
            >
              Gunakan Data Server (Buang Draf)
            </Button>
          </div>
        </div>
      )}

      {/* Banner Peringatan Jujur Saat Sinkron Server Gagal / Tertunda */}
      {saveStatus === "pending_sync" && !readOnly && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-[var(--mcm-warning-border)] bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] shadow-sm flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-bold">
                Menunggu Sinkron ke Server — Draf Aman di Perangkat{lastLocalDraftTime ? ` (${lastLocalDraftTime})` : ""}
              </p>
              <p className="opacity-90 leading-relaxed">
                {syncErrorMessage
                  ? `Pengiriman ke server belum berhasil (${syncErrorMessage}). `
                  : "Koneksi atau kuota server sedang sibuk. "}
                Perubahan Anda tetap aman di draf lokal browser ini. Jangan khawatir kehilangan nilai: klik <strong>Kirim Ulang</strong> saat jaringan/server normal atau unduh <strong>Ekspor Excel Cadangan</strong>.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={() => void executeSyncToServer({ silent: false })}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Kirim Ulang
            </Button>
            {onExportExcel && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onExportExcel(buildPayload())}
                leftIcon={<FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Ekspor Excel Cadangan
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Banner Lock jika ReadOnly */}
      {readOnly && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-amber-900 shadow-sm">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {statusKirim?.is_sent ? (
                <>
                  Nilai telah dikirim ke Wali Kelas dan dalam status terkunci. Untuk mengubah nilai, klik <strong>Buka Kunci</strong>.
                </>
              ) : (
                <>
                  Pengisian nilai sedang dikunci sementara (Kunci Upload aktif). Buka kunci di <strong>Langkah 5: Finalisasi</strong> untuk mengedit kembali.
                </>
              )}
            </span>
          </div>
          {statusKirim?.is_sent && onBatalKirim && (
            <button
              type="button"
              onClick={onBatalKirim}
              className="px-3 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-semibold transition flex items-center gap-1 shadow-sm"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Buka Kunci</span>
            </button>
          )}
        </div>
      )}

      {/* Banner Khusus EDP / ADP Language Development Program MA */}
      {isLanguageDevProgram && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-sm">
              {isEDP ? "EDP" : "ADP"}
            </div>
            <div>
              <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                {isEDP ? "English Development Program (EDP)" : "Arabic Development Program (ADP)"} &bull; MA Nurus Salam
              </h4>
              <p className="text-[11px] text-emerald-800 font-normal">
                Mencakup 4 Poin Sub-Penilaian Keterampilan Bahasa: <strong>Reading</strong>, <strong>Speaking</strong>, <strong>Listening</strong>, dan <strong>Writing</strong>.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-emerald-900 bg-white px-2.5 py-1 rounded-md border border-emerald-200 shadow-sm">
            Sub-nilai otomatis tertera pada Rapor MA
          </span>
        </div>
      )}

      {/* Header Lingkup Materi Pembelajaran & Pengaturan KKTP (Collapsible, Kontras Tinggi, Sinkron dengan Kolom PH1-PH6) */}
      <div id="section-kktp-materi" className="p-4 sm:p-5 bg-[var(--mcm-surface)] border border-[var(--mcm-border)] rounded-[var(--mcm-radius-md)] space-y-3.5 shadow-[var(--mcm-shadow-xs)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--mcm-border)] pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-[var(--mcm-text)] uppercase tracking-wide flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              {isLanguageDevProgram
                ? "4 Sub-Penilaian Keterampilan Berbahasa"
                : "Lingkup Materi / Deskripsi Pokok Bahasan (PH1–PH6)"}
            </span>
            <Badge
              kind="count"
              tone={materiListMeta.filledCount > 0 ? "success" : "neutral"}
            >
              {materiListMeta.filledCount}/{materiListMeta.totalCount} Terisi
            </Badge>
            <span className="text-[11px] bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] px-2.5 py-0.5 rounded-full font-medium">
              Bobot: Formatif {formatBobot(bobot?.bobot_formatif, 50)}% | STS {formatBobot(bobot?.bobot_sts, 25)}% | SAS {formatBobot(bobot?.bobot_sas, 25)}%
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMateriExpanded(prev => !prev)}
              aria-expanded={isMateriExpanded}
              className="btn-secondary px-2.5 py-1.5 text-xs flex items-center gap-1.5 font-semibold"
              title={isMateriExpanded ? "Lipat form materi agar tabel nilai lebih lega" : "Buka form materi untuk mengisi judul pokok bahasan PH1–PH6"}
            >
              {isMateriExpanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lipat Materi</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Isi / Ubah Materi</span>
                </>
              )}
            </button>

            {/* Tombol Buka KKTP Kurikulum Merdeka (Mode baca saja saat terkunci) */}
            <button
              type="button"
              onClick={() => setIsKKTPModalOpen(true)}
              className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 font-medium border-[var(--mcm-border)] hover:border-emerald-400"
              title={
                readOnly
                  ? "Lihat pengaturan KKTP (mode baca saja karena nilai terkunci)"
                  : "Atur KKTP (Kriteria Ketercapaian Tujuan Pembelajaran) Kurikulum Merdeka"
              }
            >
              {readOnly ? (
                <Lock className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Target className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span>
                {readOnly ? "Lihat KKTP" : "KKTP"}: {getPendekatanLabel(kktpConfig.pendekatan)} (≥{kktpConfig.nilai_tuntas_minimal ?? 75})
              </span>
            </button>

            {!readOnly && (
              <button
                type="button"
                onClick={handleAutoGenerateDeskripsi}
                className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 font-semibold !text-amber-900 dark:!text-amber-200 !bg-amber-50 hover:!bg-amber-100 dark:!bg-amber-950/60 dark:hover:!bg-amber-900/60 !border-amber-300 dark:!border-amber-700"
                title="Generate ulang seluruh deskripsi capaian kompetensi otomatis dari nilai PH 1-6 dan KKTP"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Generate Ulang Deskripsi</span>
              </button>
            )}
          </div>
        </div>

        {/* Ringkasan Chip Materi saat Dilipat */}
        {!isMateriExpanded && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {materiListMeta.filledCount > 0 ? (
              materiListMeta.items
                .filter((m) => m.value.trim().length > 0)
                .map((m) => (
                  <span
                    key={m.num}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--mcm-primary-soft)] text-[var(--mcm-success-text)] border border-[var(--mcm-primary-border)] font-medium max-w-[260px]"
                    title={`${m.code}: ${m.value}`}
                  >
                    <strong className="shrink-0">{m.code}:</strong>
                    <span className="truncate">{m.value}</span>
                  </span>
                ))
            ) : (
              <span className="text-[var(--mcm-text-muted)] italic">
                Belum ada judul lingkup materi yang diisi. Klik <strong>Isi / Ubah Materi</strong> untuk menambahkan judul PH1–PH6.
              </span>
            )}
          </div>
        )}

        {/* Form Input 6 Materi (atau 4 Sub-Skills untuk EDP/ADP) — Kontras Tinggi & Panduan Jelas */}
        {isMateriExpanded && (
          <div className="space-y-3">
            <p className="text-[12px] text-[var(--mcm-text-secondary)] flex items-start gap-1.5 leading-relaxed">
              <Info className="w-3.5 h-3.5 text-[var(--mcm-primary)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Tulis judul singkat materi/bab yang dinilai. Judul ini langsung muncul di bawah header kolom <strong>PH1–PH6</strong> pada tabel nilai di bawah dan otomatis dirangkai menjadi narasi rapor.
              </span>
            </p>
            <div className={`grid grid-cols-1 sm:grid-cols-2 ${isLanguageDevProgram ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-3`}>
              {materiListMeta.items.map((m) => {
                const isFilled = m.value.trim().length > 0;
                return (
                  <div
                    key={m.num}
                    className={`p-2.5 rounded-lg border transition-colors ${
                      isFilled
                        ? "border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50/40 dark:bg-emerald-950/25"
                        : "border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 mb-1.5">
                      <label
                        htmlFor={`materi-input-${m.num}`}
                        className="text-[11px] font-bold text-[var(--mcm-text)] flex items-center gap-1.5"
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold tracking-wide ${
                            isFilled
                              ? "bg-emerald-600 text-white"
                              : "bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] border border-[var(--mcm-border-strong)]"
                          }`}
                        >
                          {m.code}
                        </span>
                        <span>{m.label}</span>
                        {isFilled && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                        )}
                      </label>
                      <div className="flex items-center gap-1">
                        {isFilled && !readOnly && (
                          <button
                            type="button"
                            onClick={() => handleMateriChange(m.num, "")}
                            className="p-0.5 rounded text-[var(--mcm-text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                            title={`Kosongkan ${m.label}`}
                            aria-label={`Kosongkan ${m.label}`}
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <HelpTooltip
                          title={m.tip}
                          content={`Judul pokok bahasan atau tujuan pembelajaran untuk kolom ${m.code}.`}
                        />
                      </div>
                    </div>
                    <input
                      id={`materi-input-${m.num}`}
                      type="text"
                      disabled={readOnly}
                      value={m.value}
                      onChange={e => handleMateriChange(m.num, e.target.value)}
                      placeholder={m.placeholder}
                      className="w-full text-[13px] px-3 py-2 rounded-lg border border-[var(--mcm-border-strong)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] placeholder:text-[var(--mcm-text-muted)]/80 font-medium shadow-2xs transition focus:outline-none focus:ring-2 focus:ring-emerald-500/35 focus:border-emerald-600 disabled:bg-[var(--mcm-surface-muted)] disabled:text-[var(--mcm-text-muted)]"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Ringkasan Tujuan Pembelajaran KKTP */}
        <div className="flex flex-wrap items-center justify-between text-xs pt-2 text-[var(--mcm-text-secondary)] gap-2 border-t border-[var(--mcm-border)]">
          <div className="flex items-center gap-1.5 truncate max-w-xl">
            <Target className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">
              <strong className="text-[var(--mcm-text)]">Tujuan Pembelajaran:</strong> &quot;{kktpConfig.tujuan_pembelajaran || "Belum ditentukan"}&quot;
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
            Pendekatan: {getPendekatanLabel(kktpConfig.pendekatan)}
          </span>
        </div>
      </div>

      {/* Toolbar Rapi: Pencarian, Filter Belum Diisi, Undo/Redo, Status Simpan Permanen, Simpan Sekarang, & Lainnya */}
      <div className="ui-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        {/* Sisi Kiri: Search + Filter Belum diisi + Mode Tampilan + Undo/Redo */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-44 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={studentSearch}
              onChange={e => setStudentSearch(e.target.value)}
              placeholder="Cari nama atau NIS..."
              aria-label="Cari siswa berdasarkan nama atau NIS"
              className="w-full min-h-[44px] sm:min-h-[36px] pl-8 pr-10 sm:pr-7 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] focus:bg-[var(--mcm-surface)] text-xs text-[var(--mcm-text)] placeholder:text-[var(--mcm-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--mcm-primary)]/20 focus:border-[var(--mcm-primary)] transition-colors"
            />
            {studentSearch && (
              <button
                type="button"
                onClick={() => setStudentSearch("")}
                className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700"
                aria-label="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Filter "Belum diisi" */}
          <button
            type="button"
            onClick={() => setFilterUnfilled(prev => !prev)}
            aria-pressed={filterUnfilled}
            className={`min-h-[44px] sm:min-h-[36px] px-2.5 rounded-[var(--mcm-radius-sm)] border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 tabular-nums ${
              filterUnfilled
                ? "bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border-[var(--mcm-warning-border)]"
                : "bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)]"
            }`}
            title="Tampilkan hanya siswa yang nilainya belum diisi"
          >
            <ListFilter className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Belum diisi</span>
            <span className="px-1.5 py-0.2 rounded-full text-[11px] bg-black/5">
              {Math.max(0, progressStats.total - progressStats.filled)}
            </span>
          </button>

          {/* Segmented View Mode (Lengkap / Ringkas) */}
          <div className="inline-flex bg-[var(--mcm-surface-muted)] p-0.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)]">
            <button
              type="button"
              onClick={() => handleToggleViewMode("lengkap")}
              className={`min-h-[44px] sm:min-h-[34px] px-3 sm:px-2.5 py-1.5 text-xs font-semibold rounded-[6px] transition-all ${
                viewMode === "lengkap"
                  ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] shadow-[var(--mcm-shadow-xs)]"
                  : "text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)]"
              }`}
            >
              Lengkap
            </button>
            <button
              type="button"
              onClick={() => handleToggleViewMode("ringkas")}
              className={`min-h-[44px] sm:min-h-[34px] px-3 sm:px-2.5 py-1.5 text-xs font-semibold rounded-[6px] transition-all ${
                viewMode === "ringkas"
                  ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] shadow-[var(--mcm-shadow-xs)]"
                  : "text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)]"
              }`}
            >
              Ringkas
            </button>
          </div>

          {/* Toggle Tabel / Kartu khusus Mobile (< md) */}
          <div className="inline-flex md:hidden bg-[var(--mcm-surface-muted)] p-0.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)]">
            <button
              type="button"
              onClick={() => setMobileCardView(false)}
              aria-pressed={!mobileCardView}
              className={`min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded-[6px] inline-flex items-center gap-1.5 ${
                !mobileCardView
                  ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] shadow-[var(--mcm-shadow-xs)]"
                  : "text-[var(--mcm-text-muted)]"
              }`}
            >
              <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tabel</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileCardView(true)}
              aria-pressed={mobileCardView}
              className={`min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded-[6px] inline-flex items-center gap-1.5 ${
                mobileCardView
                  ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] shadow-[var(--mcm-shadow-xs)]"
                  : "text-[var(--mcm-text-muted)]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kartu</span>
            </button>
          </div>

          {/* Undo / Redo Stack */}
          {!readOnly && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] hover:bg-[var(--mcm-surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Urungkan perubahan terakhir (Ctrl+Z)"
                aria-label="Urungkan perubahan terakhir"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] hover:bg-[var(--mcm-surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Ulangi perubahan (Ctrl+Y)"
                aria-label="Ulangi perubahan"
              >
                <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Sisi Kanan: Status Simpan Permanen + Simpan Sekarang + Menu Lainnya */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Indikator Status Simpan Jujur (Bedakan Draf Lokal vs Tersimpan di Server) */}
          <div className="flex items-center gap-1.5 text-xs tabular-nums" role="status" aria-live="polite">
            {(saveStatus === "saving" || isSaving) && (
              <span className="inline-flex items-center gap-1.5 text-[var(--mcm-text-secondary)] font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--mcm-primary)]" aria-hidden="true" />
                <span>Menyinkronkan ke server...</span>
              </span>
            )}
            {saveStatus === "saved" && !isSaving && (
              <span
                className="inline-flex items-center gap-1.5 text-[var(--mcm-success-text)] font-semibold"
                title="Perubahan nilai telah terkonfirmasi masuk ke database server D1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tersimpan di server{lastSavedTime ? ` ${lastSavedTime}` : ""}</span>
              </span>
            )}
            {saveStatus === "idle" && !isSaving && (
              <span className="inline-flex items-center gap-1.5 text-[var(--mcm-text-muted)] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sinkron dengan server{lastSavedTime ? ` ${lastSavedTime}` : ""}</span>
              </span>
            )}
            {saveStatus === "local_saved" && !isSaving && (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--mcm-info-bg)] text-[var(--mcm-info-text)] border border-[var(--mcm-info-border)] font-semibold"
                title="Draf aman tersimpan di browser perangkat ini dan akan dikirim otomatis ke server setelah jeda 9 detik atau saat Anda klik Simpan Sekarang"
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Draf lokal{lastLocalDraftTime ? ` ${lastLocalDraftTime}` : ""} &bull; Menunggu sinkron</span>
              </span>
            )}
            {saveStatus === "pending_sync" && !isSaving && (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border border-[var(--mcm-warning-border)] font-semibold"
                title={syncErrorMessage || "Sinkronisasi ke server gagal; nilai aman di draf lokal perangkat ini"}
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Menunggu Sinkron ke Server</span>
              </span>
            )}
          </div>

          {/* Aksi Langsung: Unduh Template (Biru) & Impor Nilai (Indigo) — warna kontras tinggi & mudah dibedakan */}
          {onDownloadTemplate && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onDownloadTemplate}
              leftIcon={<Download className="w-3.5 h-3.5 text-white" aria-hidden="true" />}
              className="!bg-sky-700 hover:!bg-sky-800 !text-white !border-sky-700 font-semibold shadow-xs"
              title="Unduh template Excel (.xlsx) untuk mengisi nilai di komputer"
            >
              Unduh Template
            </Button>
          )}

          {onOpenImport && (
            <Button
              variant="secondary"
              size="sm"
              disabled={readOnly}
              onClick={onOpenImport}
              leftIcon={<Upload className="w-3.5 h-3.5 text-white" aria-hidden="true" />}
              className="!bg-indigo-600 hover:!bg-indigo-700 !text-white !border-indigo-600 font-semibold shadow-xs disabled:!bg-slate-200 disabled:!text-slate-500 disabled:!border-slate-300"
              title={
                readOnly
                  ? "Impor dinonaktifkan saat nilai terkunci/terkirim"
                  : "Impor nilai dari file Excel (.xlsx) dengan pratinjau aman"
              }
            >
              Impor Nilai
            </Button>
          )}

          {/* Aksi Primer: Simpan Sekarang (Hijau Emerald) */}
          <Button
            variant="primary"
            size="sm"
            onClick={handleSaveAll}
            disabled={readOnly || isSaving}
            loading={isSaving}
            leftIcon={<Save className="w-3.5 h-3.5" aria-hidden="true" />}
            title="Simpan seluruh perubahan nilai sekarang"
          >
            Simpan Sekarang
          </Button>

          {/* Menu Dropdown "Lainnya" (Abu-abu Netral Kontras Tinggi) */}
          <div className="relative" ref={moreMenuRef}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsMoreMenuOpen(prev => !prev)}
              aria-expanded={isMoreMenuOpen}
              aria-haspopup="menu"
              leftIcon={<MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />}
              rightIcon={<ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
              className="!bg-slate-100 hover:!bg-slate-200 !text-slate-900 !border-slate-300 font-semibold"
            >
              Lainnya
            </Button>

            {isMoreMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-64 rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] py-1.5 z-40"
              >
                {onExportExcel && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onExportExcel(buildPayload());
                    }}
                    className="w-full min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-left text-xs font-medium text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] flex items-center gap-2.5"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[var(--mcm-primary)] shrink-0" aria-hidden="true" />
                    <span>Ekspor Excel Cadangan</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    if (onDownloadRdmKatrol) {
                      onDownloadRdmKatrol("sumatif");
                      return;
                    }
                    const payload = isDirty ? buildPayload() : data;
                    void downloadTemplateRdmSiapUnggah({
                      kelas,
                      kodeMapel,
                      namaMapel: namaMapel || kodeMapel,
                      semester,
                      tahun,
                      dataNilai: payload,
                      applyKatrol: true,
                      targetMax: 98,
                      format: "sumatif",
                      useStandardKkm: true,
                    });
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] flex items-center gap-2.5"
                >
                  <RefreshCw className="w-4 h-4 text-[var(--mcm-primary)] shrink-0" aria-hidden="true" />
                  <span>Unduh Template RDM Sumatif (Katrol KKM)</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    if (onDownloadRdmKatrol) {
                      onDownloadRdmKatrol("sas");
                      return;
                    }
                    const payload = isDirty ? buildPayload() : data;
                    void downloadTemplateRdmSiapUnggah({
                      kelas,
                      kodeMapel,
                      namaMapel: namaMapel || kodeMapel,
                      semester,
                      tahun,
                      dataNilai: payload,
                      applyKatrol: true,
                      targetMax: 98,
                      format: "sas",
                      useStandardKkm: true,
                    });
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] flex items-center gap-2.5"
                >
                  <RefreshCw className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
                  <span>Unduh Template RDM SAS (Katrol KKM)</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    if (onDownloadRdmKatrol) {
                      onDownloadRdmKatrol("rekap_lm");
                      return;
                    }
                    const payload = isDirty ? buildPayload() : data;
                    void downloadTemplateRdmSiapUnggah({
                      kelas,
                      kodeMapel,
                      namaMapel: namaMapel || kodeMapel,
                      semester,
                      tahun,
                      dataNilai: payload,
                      applyKatrol: true,
                      targetMax: 98,
                      format: "rekap_lm",
                      useStandardKkm: true,
                    });
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] flex items-center gap-2.5"
                >
                  <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>Rekap Lingkup Materi (1 Sheet • Katrol KKM)</span>
                </button>

                <div className="my-1 border-t border-[var(--mcm-border)]" />

                {onOpenBobot && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={readOnly}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      if (readOnly) return;
                      if (isDirty) {
                        void executeSyncToServer({ silent: true });
                      }
                      onOpenBobot();
                    }}
                    className="w-full min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-left text-xs font-medium text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] disabled:opacity-40 flex items-center gap-2.5"
                  >
                    <Sliders className="w-4 h-4 text-[var(--mcm-text-muted)] shrink-0" aria-hidden="true" />
                    <span>Atur Bobot Penilaian</span>
                  </button>
                )}

                {viewMode === "lengkap" && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      setShowSelfReport(prev => !prev);
                    }}
                    className="w-full min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-left text-xs font-medium text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <BookOpen className="w-4 h-4 text-[var(--mcm-text-muted)] shrink-0" aria-hidden="true" />
                      <span>Catatan Self Report</span>
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--mcm-primary)]">
                      {showSelfReport ? "Aktif" : "Mati"}
                    </span>
                  </button>
                )}

                {onOpenHistory && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onOpenHistory();
                    }}
                    className="w-full min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-left text-xs font-medium text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] flex items-center gap-2.5"
                  >
                    <History className="w-4 h-4 text-[var(--mcm-text-muted)] shrink-0" aria-hidden="true" />
                    <span>Riwayat Impor</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Summary Strip + Live Progress Bar Pengisian Nilai Kelas */}
      <div className="px-3.5 py-2.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 tabular-nums">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--mcm-text-muted)]">Terisi</span>
              <strong className="text-[var(--mcm-text)]">
                {summaryStats.terisi}/{summaryStats.total}
              </strong>
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                ({summaryStats.total > 0 ? Math.round((summaryStats.terisi / summaryStats.total) * 100) : 0}%)
              </span>
            </div>
            <span className="text-[var(--mcm-border-strong)]" aria-hidden="true">&bull;</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--mcm-text-muted)]">Rata-rata</span>
              <strong className="text-[var(--mcm-text)]">
                {summaryStats.rataRata !== null ? summaryStats.rataRata : "—"}
              </strong>
            </div>
            <span className="text-[var(--mcm-border-strong)]" aria-hidden="true">&bull;</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--mcm-text-muted)]">Tertinggi</span>
              <strong className="text-[var(--mcm-success-text)]">
                {summaryStats.tertinggi !== null ? summaryStats.tertinggi : "—"}
              </strong>
            </div>
            <span className="text-[var(--mcm-border-strong)]" aria-hidden="true">&bull;</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--mcm-text-muted)]">Terendah</span>
              <strong
                className={
                  summaryStats.terendah !== null && summaryStats.terendah < activeKkm
                    ? "text-[var(--mcm-warning-text)]"
                    : "text-[var(--mcm-text)]"
                }
              >
                {summaryStats.terendah !== null ? summaryStats.terendah : "—"}
              </strong>
            </div>
            {progressStats.filled < progressStats.total && progressStats.firstUnfilledNis && (
              <button
                type="button"
                onClick={handleJumpToUnfilled}
                className="text-xs font-semibold text-[var(--mcm-primary)] hover:underline inline-flex items-center gap-1 ml-1"
              >
                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lompat ke belum diisi</span>
              </button>
            )}
          </div>

          <span className="text-[11px] text-[var(--mcm-text-muted)] shrink-0">
            Navigasi:{" "}
            <kbd className="px-1 py-0.5 rounded bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] text-[10px] font-semibold text-[var(--mcm-text)]">
              Enter
            </kbd>{" "}
            /{" "}
            <kbd className="px-1 py-0.5 rounded bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] text-[10px] font-semibold text-[var(--mcm-text)]">
              &larr;&uarr;&darr;&rarr;
            </kbd>{" "}
            &bull; Tempel Excel{" "}
            <kbd className="px-1 py-0.5 rounded bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] text-[10px] font-semibold text-[var(--mcm-text)]">
              Ctrl+V
            </kbd>
          </span>
        </div>

        {/* Visual Progress Bar Pengisian Nilai Kelas */}
        <div
          className="w-full h-2 rounded-full bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]/70 overflow-hidden"
          role="progressbar"
          aria-label="Progres pengisian nilai kelas"
          aria-valuenow={summaryStats.total > 0 ? Math.round((summaryStats.terisi / summaryStats.total) * 100) : 0}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              summaryStats.total > 0 && summaryStats.terisi >= summaryStats.total
                ? "bg-emerald-600"
                : summaryStats.terisi > 0
                  ? "bg-amber-500"
                  : "bg-slate-300 dark:bg-slate-600"
            }`}
            style={{
              width: `${
                summaryStats.total > 0
                  ? Math.max(summaryStats.terisi > 0 ? 3 : 0, Math.round((summaryStats.terisi / summaryStats.total) * 100))
                  : 0
              }%`,
            }}
          />
        </div>
      </div>

      {/* TAMPILAN KARTU PER SISWA KHUSUS MOBILE (< md saat mobileCardView aktif) */}
      {mobileCardView && (
        <div className="md:hidden space-y-3">
          {filteredData.length === 0 ? (
            <EmptyState
              icon={<Search className="w-5 h-5 text-[var(--mcm-text-muted)]" />}
              title="Tidak Ada Siswa yang Cocok"
              description={
                filterUnfilled
                  ? "Semua siswa sudah memiliki nilai terisi."
                  : `Tidak ditemukan siswa dengan kata kunci "${studentSearch}".`
              }
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setStudentSearch("");
                    setFilterUnfilled(false);
                  }}
                >
                  Reset Filter
                </Button>
              }
            />
          ) : (
            filteredData.map((item, idx) => {
              const calc = calculateNilaiMapel(item, bobot, { kkm: activeKkm, useOlahan: true });
              const na = Number.isFinite(calc.nilaiAkhirOlahan) ? calc.nilaiAkhirOlahan : 0;
              const naMurni = Number.isFinite(calc.nilaiAkhirMurni) ? calc.nilaiAkhirMurni : 0;
              const isBelowKkm = calc.hasScore && naMurni < activeKkm;

              return (
                <div
                  key={item.nis}
                  className="rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] p-3.5 space-y-3 shadow-[var(--mcm-shadow-xs)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--mcm-text)] truncate">
                        <span className="text-[var(--mcm-text-muted)] tabular-nums mr-1.5">
                          {idx + 1}.
                        </span>
                        {item.nama_siswa}
                      </p>
                      <p className="text-xs text-[var(--mcm-text-muted)] tabular-nums">
                        NIS {item.nis}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0 tabular-nums">
                      <div className="inline-flex items-center gap-1">
                        <span className="text-sm font-bold text-[var(--mcm-text)]">
                          NA {calc.hasScore ? na : "—"}
                        </span>
                        {calc.hasScore && (
                          <button
                            type="button"
                            data-na-trigger="true"
                            onClick={e => handleToggleNaBreakdown(e, item, calc)}
                            aria-label="Lihat asal hitungan nilai akhir"
                            aria-expanded={naBreakdown?.item.nis === item.nis}
                            title="Lihat asal hitungan Nilai Akhir"
                            className="p-1 rounded-md text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:text-white dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                          >
                            <Info className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {isBelowKkm ? (
                        <Badge tone="warning" icon={<AlertTriangle className="w-3 h-3" aria-hidden="true" />}>
                          Di bawah KKM
                        </Badge>
                      ) : calc.hasScore ? (
                        <Badge tone="success" icon={<CheckCircle2 className="w-3 h-3" aria-hidden="true" />}>
                          Tuntas
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Belum diisi</Badge>
                      )}
                    </div>
                  </div>

                  {viewMode === "ringkas" ? (
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--mcm-border)]">
                      <label className="text-xs font-medium text-[var(--mcm-text-secondary)]">
                        Nilai Akhir (0–100)
                      </label>
                      <DebouncedScoreInput
                        cellId={`card-${item.nis}-na`}
                        disabled={readOnly}
                        value={na}
                        onChange={val => handleRowChange(item.nis, "nilai_akhir", val)}
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[var(--mcm-border)]">
                      {(
                        [
                          { label: isLanguageDevProgram ? "Read" : "H1", field: "nilai_harian_1" as const, val: item.nilai_harian_1 || 0 },
                          { label: isLanguageDevProgram ? "Speak" : "H2", field: "nilai_harian_2" as const, val: item.nilai_harian_2 || 0 },
                          { label: isLanguageDevProgram ? "List" : "H3", field: "nilai_harian_3" as const, val: item.nilai_harian_3 || 0 },
                          { label: isLanguageDevProgram ? "Write" : "H4", field: "nilai_harian_4" as const, val: item.nilai_harian_4 || 0 },
                          ...(!isLanguageDevProgram
                            ? [
                                { label: "H5", field: "nilai_harian_5" as const, val: item.nilai_harian_5 ?? 0 },
                                { label: "H6", field: "nilai_harian_6" as const, val: item.nilai_harian_6 ?? 0 },
                              ]
                            : []),
                          { label: "STS", field: "nilai_uts" as const, val: item.nilai_uts || 0 },
                          { label: "SAS", field: "nilai_uas" as const, val: item.nilai_uas || 0 },
                        ]
                      ).map(col => (
                        <div key={col.field} className="flex flex-col items-center gap-1">
                          <span className="text-[11px] font-semibold text-[var(--mcm-text-muted)]">
                            {col.label}
                          </span>
                          <DebouncedScoreInput
                            cellId={`card-${item.nis}-${col.field}`}
                            disabled={readOnly}
                            value={col.val}
                            onChange={val => handleRowChange(item.nis, col.field, val)}
                            className="w-full"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Grid Tabel Siswa & Nilai dengan Sticky No+Nama & Grouped Sticky Header */}
      <div
        id="section-tabel-nilai"
        role="region"
        tabIndex={0}
        aria-label={`Tabel penilaian siswa kelas ${kelas}`}
        className={`${mobileCardView ? "hidden md:block" : "block"} relative overflow-x-auto rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-xs)] bg-[var(--mcm-surface)] custom-scrollbar max-h-[68vh]`}
      >
        <table className="w-full text-[13px] text-left border-collapse">
          {/* Header Tabel Sticky Top dengan Grup Kolom */}
          <thead className="sticky top-0 z-20 bg-slate-50/95 backdrop-blur-xs text-[11px] font-semibold uppercase tracking-wider text-slate-600 border-b border-slate-200">
            {/* Baris 1: Header Grup Kolom */}
            <tr className="border-b border-slate-200/80">
              <th
                scope="col"
                rowSpan={2}
                className="py-2.5 px-2 text-center w-14 min-w-[56px] max-w-[56px] sticky-col-left bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] z-30 tabular-nums"
              >
                No
              </th>
              <th
                scope="col"
                rowSpan={2}
                className="py-2.5 px-3 w-[200px] min-w-[200px] max-w-[240px] sticky-col-left-2 bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] border-r border-[var(--mcm-border)] sticky-shadow z-30"
              >
                Nama Siswa
              </th>
              {viewMode === "lengkap" && (
                <>
                  <th
                    scope="colgroup"
                    colSpan={isLanguageDevProgram ? 4 : 6}
                    className="py-1.5 px-2 text-center bg-emerald-50/80 text-emerald-950 border-b border-emerald-200/70 border-r border-slate-200/70"
                  >
                    Formatif / Harian
                  </th>
                  <th
                    scope="colgroup"
                    colSpan={1}
                    className="py-1.5 px-2 text-center bg-amber-50/80 text-amber-950 border-b border-amber-200/70 border-r border-slate-200/70"
                  >
                    STS
                  </th>
                  <th
                    scope="colgroup"
                    colSpan={1}
                    className="py-1.5 px-2 text-center bg-blue-50/80 text-blue-950 border-b border-blue-200/70 border-r border-slate-200/70"
                  >
                    SAS
                  </th>
                  <th
                    scope="colgroup"
                    colSpan={1}
                    className="py-1.5 px-3 text-left bg-slate-50 text-slate-700 border-b border-slate-200 border-r border-slate-200/70"
                  >
                    Status KKTP
                  </th>
                </>
              )}
              <th
                scope="colgroup"
                colSpan={2}
                className="py-1.5 px-2 text-center bg-slate-100 text-slate-900 border-b border-slate-200 md:sticky md:right-0 md:z-30 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]"
              >
                Nilai Akhir
              </th>
            </tr>

            {/* Baris 2: Sub-kolom detail */}
            <tr>
              {/* MODE LENGKAP: Tampilkan Lingkup Materi PH1–PH6, STS, SAS */}
              {viewMode === "lengkap" && (
                <>
                  {/* PH1 / Reading */}
                  <th scope="col" className="py-2.5 px-2 text-center w-20 min-w-[78px] bg-emerald-50/60 text-emerald-950 border-b border-slate-200" title={materi1 ? `PH1: ${materi1}` : undefined}>
                    <div className="flex flex-col items-center justify-center gap-0.5">
                      <div className="flex items-center justify-center gap-1">
                        <span>{isLanguageDevProgram ? "Reading" : "PH1"}</span>
                        <HelpTooltip
                          title={isLanguageDevProgram ? "Sub 1: Reading" : "PH 1 (Asesmen Formatif)"}
                          content={materi1 ? `Materi 1: ${materi1} (skor 0-100).` : "Nilai asesmen formatif lingkup materi 1 (skor 0-100)."}
                        />
                      </div>
                      {materi1.trim() && (
                        <span className="max-w-[74px] truncate text-[9px] font-medium normal-case tracking-normal text-emerald-800/85">
                          {materi1.trim()}
                        </span>
                      )}
                    </div>
                  </th>

                  {/* PH2 / Speaking */}
                  <th scope="col" className="py-2.5 px-2 text-center w-20 min-w-[78px] bg-emerald-50/60 text-emerald-950 border-b border-slate-200" title={materi2 ? `PH2: ${materi2}` : undefined}>
                    <div className="flex flex-col items-center justify-center gap-0.5">
                      <div className="flex items-center justify-center gap-1">
                        <span>{isLanguageDevProgram ? "Speaking" : "PH2"}</span>
                        <HelpTooltip
                          title={isLanguageDevProgram ? "Sub 2: Speaking" : "PH 2 (Asesmen Formatif)"}
                          content={materi2 ? `Materi 2: ${materi2} (skor 0-100).` : "Nilai asesmen formatif lingkup materi 2 (skor 0-100)."}
                        />
                      </div>
                      {materi2.trim() && (
                        <span className="max-w-[74px] truncate text-[9px] font-medium normal-case tracking-normal text-emerald-800/85">
                          {materi2.trim()}
                        </span>
                      )}
                    </div>
                  </th>

                  {/* PH3 / Listening */}
                  <th scope="col" className="py-2.5 px-2 text-center w-20 min-w-[78px] bg-emerald-50/60 text-emerald-950 border-b border-slate-200" title={materi3 ? `PH3: ${materi3}` : undefined}>
                    <div className="flex flex-col items-center justify-center gap-0.5">
                      <div className="flex items-center justify-center gap-1">
                        <span>{isLanguageDevProgram ? "Listening" : "PH3"}</span>
                        <HelpTooltip
                          title={isLanguageDevProgram ? "Sub 3: Listening" : "PH 3 (Asesmen Formatif)"}
                          content={materi3 ? `Materi 3: ${materi3} (skor 0-100).` : "Nilai asesmen formatif lingkup materi 3 (skor 0-100)."}
                        />
                      </div>
                      {materi3.trim() && (
                        <span className="max-w-[74px] truncate text-[9px] font-medium normal-case tracking-normal text-emerald-800/85">
                          {materi3.trim()}
                        </span>
                      )}
                    </div>
                  </th>

                  {/* PH4 / Writing */}
                  <th scope="col" className="py-2.5 px-2 text-center w-20 min-w-[78px] bg-emerald-50/60 text-emerald-950 border-b border-slate-200" title={materi4 ? `PH4: ${materi4}` : undefined}>
                    <div className="flex flex-col items-center justify-center gap-0.5">
                      <div className="flex items-center justify-center gap-1">
                        <span>{isLanguageDevProgram ? "Writing" : "PH4"}</span>
                        <HelpTooltip
                          title={isLanguageDevProgram ? "Sub 4: Writing" : "PH 4 (Asesmen Formatif)"}
                          content={materi4 ? `Materi 4: ${materi4} (skor 0-100).` : "Nilai asesmen formatif lingkup materi 4 (skor 0-100)."}
                        />
                      </div>
                      {materi4.trim() && (
                        <span className="max-w-[74px] truncate text-[9px] font-medium normal-case tracking-normal text-emerald-800/85">
                          {materi4.trim()}
                        </span>
                      )}
                    </div>
                  </th>

                  {!isLanguageDevProgram && (
                    <>
                      {/* PH5 */}
                      <th scope="col" className="py-2.5 px-2 text-center w-20 min-w-[78px] bg-emerald-50/60 text-emerald-950 border-b border-slate-200" title={materi5 ? `PH5: ${materi5}` : undefined}>
                        <div className="flex flex-col items-center justify-center gap-0.5">
                          <div className="flex items-center justify-center gap-1">
                            <span>PH5</span>
                            <HelpTooltip
                              title="PH 5 (Asesmen Formatif)"
                              content={materi5 ? `Materi 5: ${materi5} (skor 0-100).` : "Nilai asesmen formatif lingkup materi 5 (skor 0-100)."}
                            />
                          </div>
                          {materi5.trim() && (
                            <span className="max-w-[74px] truncate text-[9px] font-medium normal-case tracking-normal text-emerald-800/85">
                              {materi5.trim()}
                            </span>
                          )}
                        </div>
                      </th>

                      {/* PH6 */}
                      <th scope="col" className="py-2.5 px-2 text-center w-20 min-w-[78px] bg-emerald-50/60 text-emerald-950 border-b border-slate-200" title={materi6 ? `PH6: ${materi6}` : undefined}>
                        <div className="flex flex-col items-center justify-center gap-0.5">
                          <div className="flex items-center justify-center gap-1">
                            <span>PH6</span>
                            <HelpTooltip
                              title="PH 6 (Asesmen Formatif)"
                              content={materi6 ? `Materi 6: ${materi6} (skor 0-100).` : "Nilai asesmen formatif lingkup materi 6 (skor 0-100)."}
                            />
                          </div>
                          {materi6.trim() && (
                            <span className="max-w-[74px] truncate text-[9px] font-medium normal-case tracking-normal text-emerald-800/85">
                              {materi6.trim()}
                            </span>
                          )}
                        </div>
                      </th>
                    </>
                  )}

                  {/* STS */}
                  <th scope="col" className="py-3 px-2 text-center w-16 bg-amber-50/60 text-amber-950 border-b border-slate-200">
                    <div className="flex items-center justify-center gap-1">
                      <span>STS</span>
                      <HelpTooltip
                        title="Sumatif Tengah Semester (STS)"
                        content={`Nilai tes sumatif di tengah semester (sebelumnya dikenal sebagai PTS). Bobot aktif: ${formatBobot(bobot?.bobot_sts, 25)}%.`}
                      />
                    </div>
                  </th>

                  {/* SAS */}
                  <th scope="col" className="py-3 px-2 text-center w-16 bg-blue-50/60 text-blue-950 border-b border-slate-200">
                    <div className="flex items-center justify-center gap-1">
                      <span>SAS</span>
                      <HelpTooltip
                        title="Sumatif Akhir Semester (SAS)"
                        content={`Nilai tes sumatif di akhir semester. Bobot aktif: ${formatBobot(bobot?.bobot_sas, 25)}%.`}
                      />
                    </div>
                  </th>

                  {/* Status KKTP & Tindak Lanjut */}
                  <th scope="col" className="py-3 px-3 min-w-[170px] bg-slate-50 text-slate-800 border-b border-slate-200">
                    <div className="flex items-center gap-1">
                      <span>Status KKTP &amp; Tindak Lanjut</span>
                      <HelpTooltip
                        title="Kriteria Ketercapaian Tujuan Pembelajaran"
                        content="Deskripsi capaian rapor dapat ditinjau & disunting khusus pada Langkah 4: Capaian Kompetensi."
                      />
                    </div>
                  </th>
                </>
              )}

              {/* Nilai Akhir (NA) — Sticky Right Desktop */}
              <th scope="col" className="py-3 px-2 text-center w-[76px] min-w-[76px] bg-slate-100 text-slate-900 border-b border-l border-slate-200 md:sticky md:right-[64px] md:z-30 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                <div className="flex items-center justify-center gap-1">
                  <span>NA</span>
                  <HelpTooltip
                    title="Nilai Akhir (NA)"
                    content="Kalkulasi terbobot: Formatif + STS + SAS sesuai aturan KMA 1503 Tahun 2025."
                  />
                </div>
              </th>

              {/* Predikat — Sticky Right Desktop */}
              <th scope="col" className="py-3 px-2 text-center w-[64px] min-w-[64px] bg-slate-100 text-slate-900 border-b border-slate-200 md:sticky md:right-0 md:z-30">
                <div className="flex items-center justify-center gap-1">
                  <span>Pred</span>
                  <HelpTooltip
                    title="Predikat Capaian"
                    content="A = Sangat Baik (>=90), B = Baik (80-89), C = Cukup (70-79), D = Perlu Bimbingan (<70)."
                  />
                </div>
              </th>
            </tr>
          </thead>

          {/* Body Tabel Siswa dengan Zebra Rows Halus & Highlight Hover */}
          <tbody className="divide-y divide-slate-100 text-slate-800">
            {filteredData.length === 0 ? (
              <tr>
                <td
                  colSpan={viewMode === "ringkas" ? 4 : isLanguageDevProgram ? 10 : 12}
                  className="py-10 px-4 text-center"
                >
                  <p className="text-sm font-semibold text-slate-700">
                    Tidak ada siswa yang cocok dengan &ldquo;{studentSearch}&rdquo;
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Periksa kembali ejaan nama atau nomor induk siswa.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStudentSearch("")}
                    className="btn-secondary mt-3 h-8 px-3 text-xs"
                  >
                    Tampilkan Semua Siswa
                  </button>
                </td>
              </tr>
            ) : (
              filteredData.map((item, idx) => {
              const calc = calculateNilaiMapel(item, bobot, { kkm: activeKkm, useOlahan: true });
              const na = Number.isFinite(calc.nilaiAkhirOlahan) ? calc.nilaiAkhirOlahan : 0;
              const naMurni = Number.isFinite(calc.nilaiAkhirMurni) ? calc.nilaiAkhirMurni : 0;
              const pred = calc.predikat;
              const kktpEval = calc.hasScore ? evaluateStudentKKTP(naMurni, kktpConfig) : null;

              return (
                <tr
                  key={item.nis}
                  className="hover:bg-emerald-50/30 transition-colors group"
                >
                  {/* Kolom 1: No (Sticky Left — fixed 56px agar tidak menggeser/menimpa kolom H1) */}
                  <td className="py-2.5 px-2 text-center tabular-nums text-xs font-semibold text-[var(--mcm-text-muted)] w-14 min-w-[56px] max-w-[56px] sticky-col-left bg-[var(--mcm-surface)] group-hover:bg-[var(--mcm-surface-muted)]">
                    {idx + 1}
                  </td>

                  {/* Kolom 2: Nama Siswa + NIS + Ikon Riwayat Opsional (Sticky Left 56px) */}
                  <td className="py-2 px-3 w-[200px] min-w-[200px] max-w-[240px] sticky-col-left-2 bg-[var(--mcm-surface)] border-r border-[var(--mcm-border)] sticky-shadow group-hover:bg-[var(--mcm-surface-muted)]">
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--mcm-text)] truncate block" title={item.nama_siswa}>
                          {item.nama_siswa}
                        </span>
                        <span className="text-[11.5px] text-slate-600 dark:text-slate-400 tabular-nums block">
                          {item.nis}
                        </span>
                      </div>
                      {onOpenHistory && (
                        <button
                          type="button"
                          onClick={onOpenHistory}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-[var(--mcm-primary)] hover:bg-[var(--mcm-surface-muted)] transition-opacity shrink-0"
                          title="Lihat riwayat impor & perubahan nilai"
                          aria-label={`Riwayat nilai ${item.nama_siswa}`}
                        >
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>

                  {/* MODE LENGKAP: Input Nilai H1-H4, STS, SAS */}
                  {viewMode === "lengkap" && (
                    <>
                      {/* Reading / H1 */}
                      <td className="p-1.5 text-center bg-emerald-50/20">
                        <DebouncedScoreInput
                          inputRefCallback={el => (inputRefs.current[`${item.nis}-h1`] = el)}
                          cellId={`${item.nis}-h1`}
                          disabled={readOnly}
                          value={item.nilai_harian_1 || 0}
                          onChange={val => handleRowChange(item.nis, "nilai_harian_1", val)}
                          onNavigateDown={() => navigateVertical(idx, "h1", "down")}
                          onNavigateUp={() => navigateVertical(idx, "h1", "up")}
                          onNavigateLeft={() => navigateHorizontal(idx, "h1", "left")}
                          onNavigateRight={() => navigateHorizontal(idx, "h1", "right")}
                          onPasteGrid={text => handlePasteGrid(idx, "h1", text)}
                        />
                        {showSelfReport ? (
                          <input
                            type="text"
                            disabled={readOnly}
                            placeholder="Catatan tugas..."
                            value={item.self_report_1 || ""}
                            onChange={e => handleRowChange(item.nis, "self_report_1", e.target.value)}
                            className="w-full mt-1 px-1 py-0.5 text-[9px] rounded border border-slate-200 bg-white text-slate-700 outline-none focus:border-emerald-500 placeholder:text-slate-300"
                            title="Catatan mandiri tugas harian 1"
                          />
                        ) : item.self_report_1 ? (
                          <span
                            className="block text-[8px] text-emerald-800 font-medium truncate max-w-[56px] mx-auto mt-0.5 cursor-pointer bg-emerald-100/60 rounded px-1"
                            title={`Catatan: ${item.self_report_1}`}
                            onClick={() => setShowSelfReport(true)}
                          >
                            {item.self_report_1}
                          </span>
                        ) : null}
                      </td>

                      {/* Speaking / H2 */}
                      <td className="p-1.5 text-center bg-emerald-50/20">
                        <DebouncedScoreInput
                          inputRefCallback={el => (inputRefs.current[`${item.nis}-h2`] = el)}
                          cellId={`${item.nis}-h2`}
                          disabled={readOnly}
                          value={item.nilai_harian_2 || 0}
                          onChange={val => handleRowChange(item.nis, "nilai_harian_2", val)}
                          onNavigateDown={() => navigateVertical(idx, "h2", "down")}
                          onNavigateUp={() => navigateVertical(idx, "h2", "up")}
                          onNavigateLeft={() => navigateHorizontal(idx, "h2", "left")}
                          onNavigateRight={() => navigateHorizontal(idx, "h2", "right")}
                          onPasteGrid={text => handlePasteGrid(idx, "h2", text)}
                        />
                        {showSelfReport ? (
                          <input
                            type="text"
                            disabled={readOnly}
                            placeholder="Catatan tugas..."
                            value={item.self_report_2 || ""}
                            onChange={e => handleRowChange(item.nis, "self_report_2", e.target.value)}
                            className="w-full mt-1 px-1 py-0.5 text-[9px] rounded border border-slate-200 bg-white text-slate-700 outline-none focus:border-emerald-500 placeholder:text-slate-300"
                            title="Catatan mandiri tugas harian 2"
                          />
                        ) : item.self_report_2 ? (
                          <span
                            className="block text-[8px] text-emerald-800 font-medium truncate max-w-[56px] mx-auto mt-0.5 cursor-pointer bg-emerald-100/60 rounded px-1"
                            title={`Catatan: ${item.self_report_2}`}
                            onClick={() => setShowSelfReport(true)}
                          >
                            {item.self_report_2}
                          </span>
                        ) : null}
                      </td>

                      {/* Listening / H3 */}
                      <td className="p-1.5 text-center bg-emerald-50/20">
                        <DebouncedScoreInput
                          inputRefCallback={el => (inputRefs.current[`${item.nis}-h3`] = el)}
                          cellId={`${item.nis}-h3`}
                          disabled={readOnly}
                          value={item.nilai_harian_3 || 0}
                          onChange={val => handleRowChange(item.nis, "nilai_harian_3", val)}
                          onNavigateDown={() => navigateVertical(idx, "h3", "down")}
                          onNavigateUp={() => navigateVertical(idx, "h3", "up")}
                          onNavigateLeft={() => navigateHorizontal(idx, "h3", "left")}
                          onNavigateRight={() => navigateHorizontal(idx, "h3", "right")}
                          onPasteGrid={text => handlePasteGrid(idx, "h3", text)}
                        />
                        {showSelfReport ? (
                          <input
                            type="text"
                            disabled={readOnly}
                            placeholder="Catatan tugas..."
                            value={item.self_report_3 || ""}
                            onChange={e => handleRowChange(item.nis, "self_report_3", e.target.value)}
                            className="w-full mt-1 px-1 py-0.5 text-[9px] rounded border border-slate-200 bg-white text-slate-700 outline-none focus:border-emerald-500 placeholder:text-slate-300"
                            title="Catatan mandiri tugas harian 3"
                          />
                        ) : item.self_report_3 ? (
                          <span
                            className="block text-[8px] text-emerald-800 font-medium truncate max-w-[56px] mx-auto mt-0.5 cursor-pointer bg-emerald-100/60 rounded px-1"
                            title={`Catatan: ${item.self_report_3}`}
                            onClick={() => setShowSelfReport(true)}
                          >
                            {item.self_report_3}
                          </span>
                        ) : null}
                      </td>

                      {/* Writing / H4 */}
                      <td className="p-1.5 text-center bg-emerald-50/20">
                        <DebouncedScoreInput
                          inputRefCallback={el => (inputRefs.current[`${item.nis}-h4`] = el)}
                          cellId={`${item.nis}-h4`}
                          disabled={readOnly}
                          value={item.nilai_harian_4 || 0}
                          onChange={val => handleRowChange(item.nis, "nilai_harian_4", val)}
                          onNavigateDown={() => navigateVertical(idx, "h4", "down")}
                          onNavigateUp={() => navigateVertical(idx, "h4", "up")}
                          onNavigateLeft={() => navigateHorizontal(idx, "h4", "left")}
                          onNavigateRight={() => navigateHorizontal(idx, "h4", "right")}
                          onPasteGrid={text => handlePasteGrid(idx, "h4", text)}
                        />
                        {showSelfReport ? (
                          <input
                            type="text"
                            disabled={readOnly}
                            placeholder="Catatan tugas..."
                            value={item.self_report_4 || ""}
                            onChange={e => handleRowChange(item.nis, "self_report_4", e.target.value)}
                            className="w-full mt-1 px-1 py-0.5 text-[9px] rounded border border-slate-200 bg-white text-slate-700 outline-none focus:border-emerald-500 placeholder:text-slate-300"
                            title="Catatan mandiri tugas harian 4"
                          />
                        ) : item.self_report_4 ? (
                          <span
                            className="block text-[8px] text-emerald-800 font-medium truncate max-w-[56px] mx-auto mt-0.5 cursor-pointer bg-emerald-100/60 rounded px-1"
                            title={`Catatan: ${item.self_report_4}`}
                            onClick={() => setShowSelfReport(true)}
                          >
                            {item.self_report_4}
                          </span>
                        ) : null}
                      </td>

                      {!isLanguageDevProgram && (
                        <>
                          {/* H5 */}
                          <td className="p-1.5 text-center bg-emerald-50/20">
                            <DebouncedScoreInput
                              inputRefCallback={el => (inputRefs.current[`${item.nis}-h5`] = el)}
                              cellId={`${item.nis}-h5`}
                              disabled={readOnly}
                              value={item.nilai_harian_5 ?? 0}
                              onChange={val => handleRowChange(item.nis, "nilai_harian_5", val)}
                              onNavigateDown={() => navigateVertical(idx, "h5", "down")}
                              onNavigateUp={() => navigateVertical(idx, "h5", "up")}
                              onNavigateLeft={() => navigateHorizontal(idx, "h5", "left")}
                              onNavigateRight={() => navigateHorizontal(idx, "h5", "right")}
                              onPasteGrid={text => handlePasteGrid(idx, "h5", text)}
                            />
                            {showSelfReport ? (
                              <input
                                type="text"
                                disabled={readOnly}
                                placeholder="Catatan tugas..."
                                value={item.self_report_5 || ""}
                                onChange={e => handleRowChange(item.nis, "self_report_5", e.target.value)}
                                className="w-full mt-1 px-1 py-0.5 text-[9px] rounded border border-slate-200 bg-white text-slate-700 outline-none focus:border-emerald-500 placeholder:text-slate-300"
                                title="Catatan mandiri tugas harian 5"
                              />
                            ) : item.self_report_5 ? (
                              <span
                                className="block text-[8px] text-emerald-800 font-medium truncate max-w-[56px] mx-auto mt-0.5 cursor-pointer bg-emerald-100/60 rounded px-1"
                                title={`Catatan: ${item.self_report_5}`}
                                onClick={() => setShowSelfReport(true)}
                              >
                                {item.self_report_5}
                              </span>
                            ) : null}
                          </td>

                          {/* H6 */}
                          <td className="p-1.5 text-center bg-emerald-50/20">
                            <DebouncedScoreInput
                              inputRefCallback={el => (inputRefs.current[`${item.nis}-h6`] = el)}
                              cellId={`${item.nis}-h6`}
                              disabled={readOnly}
                              value={item.nilai_harian_6 ?? 0}
                              onChange={val => handleRowChange(item.nis, "nilai_harian_6", val)}
                              onNavigateDown={() => navigateVertical(idx, "h6", "down")}
                              onNavigateUp={() => navigateVertical(idx, "h6", "up")}
                              onNavigateLeft={() => navigateHorizontal(idx, "h6", "left")}
                              onNavigateRight={() => navigateHorizontal(idx, "h6", "right")}
                              onPasteGrid={text => handlePasteGrid(idx, "h6", text)}
                            />
                            {showSelfReport ? (
                              <input
                                type="text"
                                disabled={readOnly}
                                placeholder="Catatan tugas..."
                                value={item.self_report_6 || ""}
                                onChange={e => handleRowChange(item.nis, "self_report_6", e.target.value)}
                                className="w-full mt-1 px-1 py-0.5 text-[9px] rounded border border-slate-200 bg-white text-slate-700 outline-none focus:border-emerald-500 placeholder:text-slate-300"
                                title="Catatan mandiri tugas harian 6"
                              />
                            ) : item.self_report_6 ? (
                              <span
                                className="block text-[8px] text-emerald-800 font-medium truncate max-w-[56px] mx-auto mt-0.5 cursor-pointer bg-emerald-100/60 rounded px-1"
                                title={`Catatan: ${item.self_report_6}`}
                                onClick={() => setShowSelfReport(true)}
                              >
                                {item.self_report_6}
                              </span>
                            ) : null}
                          </td>
                        </>
                      )}

                      {/* STS */}
                      <td className="p-1.5 text-center bg-amber-50/20">
                        <DebouncedScoreInput
                          inputRefCallback={el => (inputRefs.current[`${item.nis}-sts`] = el)}
                          cellId={`${item.nis}-sts`}
                          disabled={readOnly}
                          value={item.nilai_uts || 0}
                          onChange={val => handleRowChange(item.nis, "nilai_uts", val)}
                          className="text-amber-900 border-amber-200"
                          onNavigateDown={() => navigateVertical(idx, "sts", "down")}
                          onNavigateUp={() => navigateVertical(idx, "sts", "up")}
                          onNavigateLeft={() => navigateHorizontal(idx, "sts", "left")}
                          onNavigateRight={() => navigateHorizontal(idx, "sts", "right")}
                          onPasteGrid={text => handlePasteGrid(idx, "sts", text)}
                        />
                      </td>

                      {/* SAS */}
                      <td className="p-1.5 text-center bg-blue-50/20">
                        <DebouncedScoreInput
                          inputRefCallback={el => (inputRefs.current[`${item.nis}-sas`] = el)}
                          cellId={`${item.nis}-sas`}
                          disabled={readOnly}
                          value={item.nilai_uas || 0}
                          onChange={val => handleRowChange(item.nis, "nilai_uas", val)}
                          className="text-blue-900 border-blue-200"
                          onNavigateDown={() => navigateVertical(idx, "sas", "down")}
                          onNavigateUp={() => navigateVertical(idx, "sas", "up")}
                          onNavigateLeft={() => navigateHorizontal(idx, "sas", "left")}
                          onNavigateRight={() => navigateHorizontal(idx, "sas", "right")}
                          onPasteGrid={text => handlePasteGrid(idx, "sas", text)}
                        />
                      </td>
                    </>
                  )}

                  {/* Status KKTP & Tindak Lanjut (Hanya tampil di Mode Lengkap; deskripsi dikelola di Langkah 4) */}
                  {viewMode === "lengkap" && (
                    <td className="py-2 px-3 bg-slate-50/40">
                      {kktpEval ? (
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[10.5px] font-bold px-2 py-0.5 rounded ${
                                kktpEval.isTuntas
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {kktpEval.status}
                            </span>
                            {kktpEval.isTuntas ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 inline" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 inline" />
                            )}
                          </div>
                          <span
                            className="text-[11.5px] text-slate-700 dark:text-slate-300 font-normal line-clamp-1 leading-tight"
                            title={kktpEval.tindakLanjut}
                          >
                            {kktpEval.tindakLanjut}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11.5px] text-slate-600 dark:text-slate-400 italic">Belum dinilai</span>
                      )}
                    </td>
                  )}

                  {/* Nilai Akhir NA — Sticky Right Desktop */}
                  <td className="py-2 px-2 text-center font-bold bg-emerald-50/95 dark:bg-emerald-950/60 border-l border-r border-emerald-200/80 md:sticky md:right-[64px] md:z-20 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                    {viewMode === "ringkas" ? (
                      <div className="inline-flex items-center justify-center gap-1">
                        <DebouncedScoreInput
                          inputRefCallback={el => (inputRefs.current[`${item.nis}-na`] = el)}
                          cellId={`${item.nis}-na`}
                          disabled={readOnly}
                          value={na}
                          onChange={val => handleRowChange(item.nis, "nilai_akhir", val)}
                          className="font-bold text-slate-900 bg-emerald-50/40 border-emerald-300"
                          onNavigateDown={() => navigateVertical(idx, "na", "down")}
                          onNavigateUp={() => navigateVertical(idx, "na", "up")}
                          onPasteGrid={text => handlePasteGrid(idx, "na", text)}
                        />
                        {calc.hasScore && (
                          <button
                            type="button"
                            data-na-trigger="true"
                            onClick={e => handleToggleNaBreakdown(e, item, calc)}
                            aria-label="Lihat asal hitungan nilai akhir"
                            aria-expanded={naBreakdown?.item.nis === item.nis}
                            title="Lihat asal hitungan Nilai Akhir"
                            className="p-1 rounded text-emerald-700 hover:text-emerald-900 hover:bg-emerald-200/70 dark:text-emerald-300 dark:hover:text-white dark:hover:bg-emerald-800/60 transition-colors cursor-pointer shrink-0"
                          >
                            <Info className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-0.5 tabular-nums">
                        <div className="inline-flex items-center gap-1">
                          <span className="text-xs font-bold text-slate-900 dark:text-emerald-100" title={`Nilai Olahan (Rapor): ${na}`}>
                            {calc.hasScore ? na : "—"}
                          </span>
                          {calc.hasScore && (
                            <button
                              type="button"
                              data-na-trigger="true"
                              onClick={e => handleToggleNaBreakdown(e, item, calc)}
                              aria-label="Lihat asal hitungan nilai akhir"
                              aria-expanded={naBreakdown?.item.nis === item.nis}
                              title="Lihat asal hitungan Nilai Akhir"
                              className="p-0.5 rounded text-emerald-700 hover:text-emerald-900 hover:bg-emerald-200/70 dark:text-emerald-300 dark:hover:text-white dark:hover:bg-emerald-800/60 transition-colors cursor-pointer"
                            >
                              <Info className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        {calc.hasScore && naMurni < activeKkm && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border border-[var(--mcm-warning-border)]"
                            title={`Nilai murni ${naMurni} di bawah KKM ${activeKkm}`}
                          >
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            <span>&lt; KKM</span>
                          </span>
                        )}
                        {calc.hasScore && naMurni !== na && (
                          <span className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300" title={`Nilai Murni Asli: ${naMurni}`}>
                            Murni: {naMurni}
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  {/* Predikat — Sticky Right Desktop */}
                  <td className="py-2 px-1 text-center font-bold bg-[var(--mcm-surface)] group-hover:bg-[var(--mcm-surface-muted)] md:sticky md:right-0 md:z-20">
                    {pred ? (
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                          pred === "A"
                            ? "bg-emerald-100 text-emerald-800"
                            : pred === "B"
                            ? "bg-blue-100 text-blue-800"
                            : pred === "C"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {pred}
                      </span>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-600">
                        -
                      </span>
                    )}
                  </td>
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>

      {/* STICKY ACTION BAR DI DALAM WORKSPACE (Tidak tertutup bottom-nav mobile) */}
      <div id="section-kirim-nilai" className="sticky bottom-16 md:bottom-3 z-20 bg-[var(--mcm-surface)]/95 backdrop-blur-md border border-[var(--mcm-border)] rounded-xl px-4 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-3">
        {/* Sisi Kiri: Status Simpan & Statistik Siswa */}
        <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-700">
          <div className="flex items-center gap-2">
            <span className="font-semibold">
              {progressStats.filled} / {progressStats.total} Siswa Terisi
            </span>
            <span className="text-slate-300">&bull;</span>
            <span className="text-emerald-700 font-medium hidden sm:inline">
              {kktpStats.tuntas} Tuntas KKTP
            </span>
            {kktpStats.remedial > 0 && (
              <>
                <span className="text-slate-300 hidden sm:inline">&bull;</span>
                <span className="text-amber-700 font-medium hidden sm:inline">
                  {kktpStats.remedial} Perlu Remedial
                </span>
              </>
            )}
          </div>
        </div>

        {/* Sisi Kanan: Tombol Simpan Draf & Tombol Kirim ke Wali Kelas */}
        <div className="flex items-center gap-2.5">
          {!readOnly && (
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving}
              className="btn-secondary px-4 py-2 text-xs sm:text-sm flex items-center gap-1.5"
              title="Simpan nilai sementara. Anda masih bebas mengedit kapan saja."
            >
              <Save className="w-4 h-4 text-slate-600" />
              <span>{isSaving ? "Menyimpan..." : "Simpan Draf"}</span>
            </button>
          )}

          {statusKirim?.is_sent ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 font-semibold text-xs border border-emerald-200">
                <Check className="w-4 h-4 text-emerald-700" />
                <span>Nilai Terkirim ke Wali Kelas</span>
              </span>
              {onBatalKirim && (
                <button
                  type="button"
                  onClick={onBatalKirim}
                  className="btn-outline-danger px-3 py-1.5 text-xs flex items-center gap-1"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Buka Kunci</span>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsConfirmKirimOpen(true)}
              disabled={isSaving || readOnly || progressStats.filled === 0}
              className="btn-primary px-5 py-2 text-xs sm:text-sm flex items-center gap-2"
              title={
                readOnly
                  ? "Nilai sedang terkunci"
                  : progressStats.filled === 0
                    ? "Isi minimal 1 nilai siswa sebelum mengirim ke Wali Kelas"
                    : "Kirim nilai ke Wali Kelas untuk pengesahan dan pencetakan rapor"
              }
            >
              <Send className="w-4 h-4" />
              <span>Kirim Nilai ke Wali Kelas</span>
            </button>
          )}
        </div>
      </div>

      {/* MODAL KONFIRMASI PENGIRIMAN NILAI KE WALI KELAS */}
      {isConfirmKirimOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in"
        >
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden animate-in zoom-in-95">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Konfirmasi Pengiriman Nilai
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsConfirmKirimOpen(false)}
                className="text-slate-400 hover:text-slate-700 rounded-lg p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <p className="leading-relaxed">
                Anda akan mengirim nilai mata pelajaran <strong>{namaMapel || kodeMapel}</strong> (Kelas {kelas}) ke Wali Kelas untuk dimasukkan ke Leger dan Buku Rapor.
              </p>

              {/* Ringkasan Data Siswa */}
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Peserta Didik:</span>
                  <span className="font-bold text-slate-900">{data.length} Siswa</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Nilai Sudah Terisi:</span>
                  <span className="font-bold text-emerald-700">{progressStats.filled} Siswa</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Tuntas KKTP:</span>
                  <span className="font-bold text-emerald-700">{kktpStats.tuntas} Siswa</span>
                </div>
                {kktpStats.remedial > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Perlu Remedial / Bimbingan:</span>
                    <span className="font-bold text-amber-700">{kktpStats.remedial} Siswa</span>
                  </div>
                )}
                {progressStats.filled < data.length && (
                  <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-center gap-1.5 mt-2">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Perhatian: Masih ada {data.length - progressStats.filled} siswa yang nilainya belum terisi.</span>
                  </div>
                )}
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-950 text-[11px] leading-relaxed">
                ℹ️ <strong>Catatan:</strong> Setelah dikirim, data nilai akan terkunci sementara agar tidak bentrok dengan pencetakan rapor. Anda dapat membuka kembali kunci pengeditan kapan saja bila diperlukan koreksi.
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                autoFocus
                onClick={() => setIsConfirmKirimOpen(false)}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsConfirmKirimOpen(false);
                  if (autoSaveTimerRef.current) {
                    clearTimeout(autoSaveTimerRef.current);
                    autoSaveTimerRef.current = null;
                  }
                  const latestPayload = buildPayload();
                  if (draftKey) clearLocalDraft(draftKey);
                  if (onKirimNilai) {
                    // Teruskan payload terbaru secara langsung agar tidak tertimpa stale closure
                    onKirimNilai(latestPayload);
                  } else {
                    void executeSyncToServer({ silent: false, payloadOverride: latestPayload });
                  }
                }}
                className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Ya, Kirim Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popover Asal Hitungan NA (Fixed positioning agar tidak terpotong overflow tabel) */}
      {naBreakdown && (
        <div
          ref={naPopoverRef}
          role="dialog"
          aria-label="Asal Hitungan Nilai Akhir"
          style={naPopoverStyle}
          className="fixed z-50 rounded-xl bg-[var(--mcm-surface)] text-[var(--mcm-text)] border border-[var(--mcm-border-strong)] shadow-[var(--mcm-shadow-lg)] p-3.5 space-y-2.5 max-h-[calc(100vh-24px)] overflow-y-auto tabular-nums"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[var(--mcm-border)] pb-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--mcm-text)]">Asal Hitungan NA</p>
              <p className="text-[11px] text-[var(--mcm-text-muted)] truncate">
                {naBreakdown.item.nama_siswa}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNaBreakdown(null)}
              aria-label="Tutup rincian nilai akhir"
              className="p-1 rounded-lg text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] transition-colors shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--mcm-text-secondary)]">Rata-rata Harian Murni</span>
              <span className="font-semibold text-[var(--mcm-text)]">
                {naBreakdown.calc.filledFormatifCount > 0 ? naBreakdown.calc.rataHarianMurni : "—"} &times;{" "}
                {formatBobot(bobot?.bobot_formatif, 50)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--mcm-text-secondary)]">Nilai STS</span>
              <span className="font-semibold text-[var(--mcm-text)]">
                {naBreakdown.item.nilai_uts && naBreakdown.item.nilai_uts > 0
                  ? naBreakdown.item.nilai_uts
                  : "—"}{" "}
                &times; {formatBobot(bobot?.bobot_sts, 25)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--mcm-text-secondary)]">Nilai SAS</span>
              <span className="font-semibold text-[var(--mcm-text)]">
                {naBreakdown.item.nilai_uas && naBreakdown.item.nilai_uas > 0
                  ? naBreakdown.item.nilai_uas
                  : "—"}{" "}
                &times; {formatBobot(bobot?.bobot_sas, 25)}%
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] p-2.5 space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2 font-bold text-[var(--mcm-text)]">
              <span>Nilai Akhir Murni &rarr; Olahan</span>
              <span>
                {naBreakdown.calc.nilaiAkhirMurni} &rarr; {naBreakdown.calc.nilaiAkhirOlahan}
              </span>
            </div>
            <p className="text-[11px] text-[var(--mcm-text-muted)] leading-snug">
              {naBreakdown.calc.isManualNa
                ? "Mode Ringkas / NA manual aktif: memakai angka NA yang diinput langsung."
                : naBreakdown.calc.nilaiAkhirOlahan === naBreakdown.calc.nilaiAkhirMurni
                  ? "Nilai Olahan = Nilai Murni."
                  : `Nilai Olahan disesuaikan minimal ke batas ketuntasan (${activeKkm}).`}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
            <span className="text-[var(--mcm-text-secondary)] font-medium">
              Status KKTP Guru (&ge; {activeKkm})
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                naBreakdown.calc.nilaiAkhirMurni >= activeKkm
                  ? "bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)] border-[var(--mcm-success-border)]"
                  : "bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border-[var(--mcm-warning-border)]"
              }`}
            >
              {naBreakdown.calc.nilaiAkhirMurni >= activeKkm ? "Tuntas" : "Remedial"}
            </span>
          </div>
        </div>
      )}

      {/* Modal Kelola KKTP */}
      <KelolaKKTPModal
        isOpen={isKKTPModalOpen}
        onClose={() => setIsKKTPModalOpen(false)}
        config={kktpConfig}
        onSave={handleSaveKKTP}
        onResetDefault={handleResetDefaultKKTP}
        madrasahId={madrasahId}
        namaMapel={namaMapel || kodeMapel}
        kelas={kelas}
        tahun={tahun}
        semester={semester}
        readOnly={readOnly}
      />
    </div>
  );
}
