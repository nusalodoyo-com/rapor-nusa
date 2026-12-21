"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  MadrasahId,
  User,
  TeacherAssignment,
  HomeroomAssignment,
  SchoolConfig,
  Siswa,
  Mapel,
  Ekskul,
  AcademicPeriod,
  LoginLogItem,
  MatriksOverviewMadrasah,
  MatriksKelasProgress,
  MadrasahTeachersOverview,
  TeacherTeachingOverviewItem,
  NilaiMapelItem,
} from "@/types";
import {
  getTingkatFromKelas,
  getStandardKKM,
  traceNilaiCalculation,
  isSameKelas,
  type NilaiCalculationTrace,
} from "@/lib/grading";
import {
  getTeachers,
  addTeacher,
  updateTeacher,
  deleteTeacher,
  getTeacherAssignments,
  addTeacherAssignment,
  deleteTeacherAssignment,
  getHomeroomAssignments,
  setHomeroomAssignment,
  updateSchoolConfig,
  getAllSiswa,
  getSiswaStatusCounts,
  addSiswa,
  updateSiswa,
  deleteSiswa,
  getMapelList,
  addMapel,
  updateMapel,
  deleteMapel,
  getEkskulList,
  addEkskul,
  updateEkskulPembina,
  deleteEkskul,
  sortRombelList,
  getAcademicPeriods,
  getActivePeriod,
  setActivePeriod,
  addAcademicYear,
  getLoginLogs,
  clearLoginLogs,
  getMatriksNilaiMadrasah,
  getAllTeachersTeachingOverview,
  invalidateQueryCache,
  saveKamadTtd,
  resetTeacherPassword,
  resetAllTeachersPassword,
  resetGuruAssignments,
  resetAllGuruAssignments,
  resetMapelToDefault,
  exportMadrasahBackup,
  importMadrasahBackup,
  normalizeUsername,
  getBobotAuditRekap,
  getBobotNilai,
  getNilaiByKelasMapel,
  getKKTPConfig,
  getRdmIdMapByMadrasah,
  saveRdmIdsToServer,
  type BobotAuditRow,
} from "@/lib/storage";
import { extractRdmIdsFromFiles, type RdmIdFileSummary } from "@/lib/excel/excelHandler";
import dynamic from "next/dynamic";
import DashboardSidebar, { SidebarGroup } from "@/components/layout/DashboardSidebar";
import AdminDashboardNilai from "./AdminDashboardNilai";
import {
  Button,
  Badge,
  Card,
  CardHeader,
  Tabs,
  Breadcrumb,
  ConfirmDialog,
  EmptyState,
  Toast,
  ProgressBar,
  FormField,
  getFormInputClass,
} from "@/components/ui";
import { downloadBulkLeggerExcel } from "@/lib/excel/excelHandler";
import { downloadJurnalGuruExcel } from "@/lib/excel/jurnalGuruExcel";
import RiwayatSiswaPanel from "./kesiswaan/RiwayatSiswaPanel";
import PindahKelasPanel from "./kesiswaan/PindahKelasPanel";
import NaikKelasWizard from "./kesiswaan/NaikKelasWizard";
import DataAlumniPanel from "./kesiswaan/DataAlumniPanel";
import MutasiRestorePanel from "./kesiswaan/MutasiRestorePanel";
import {
  Users,
  BookOpen,
  UserCheck,
  Activity,
  Settings,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Shield,
  Search,
  Edit3,
  X,
  GraduationCap,
  BarChart3,
  Check,
  Eye,
  RefreshCw,
  Laptop,
  Grid,
  List,
  Upload,
  Download,
  FileSpreadsheet,
  Copy,
  KeyRound,
  RotateCcw,
  Printer,
  ClipboardList,
  Database,
  Layers,
  ArrowLeftRight,
  Sliders,
  Calculator,
  Info,
  AlertTriangle,
  Scale,
  MoreHorizontal,
  ArrowUp,
  ArrowDown,
  ArrowUpCircle,
  Award,
  History,
  Calendar,
  FileText,
  Menu,
} from "lucide-react";

const CetakDataGuruModal = dynamic(() => import("./CetakDataGuruModal"), {
  ssr: false,
});

interface Props {
  madrasahId: MadrasahId;
  config: SchoolConfig;
  allKelas: string[];
  allMapel: { kode: string; nama: string; kelompok?: string; kkm?: number }[];
  activePeriod?: AcademicPeriod;
  academicPeriods?: AcademicPeriod[];
  onSelectPeriod?: (periodId: string) => void;
  onPeriodsUpdated?: (periods: AcademicPeriod[]) => void;
  onConfigUpdated: (cfg: SchoolConfig) => void;
  onMasterDataUpdated?: () => void;
  onSwitchMadrasah?: (mid?: MadrasahId) => void;
  onOpenLegger?: (kelas?: string) => void;
  onOpenCetakRapor?: (kelas?: string) => void;
  onOpenGuruAudit?: () => void;
  onOpenWaliAudit?: () => void;
  isMobileSidebarOpen?: boolean;
  onCloseMobileSidebar?: () => void;
  onOpenMobileSidebar?: () => void;
  currentUser?: User;
}

type AdminTab =
  | "visualisasi"
  | "pembobotan"
  | "hasil"
  | "guru"
  | "plotting"
  | "wali"
  | "siswa"
  | "riwayat"
  | "pindah"
  | "naik"
  | "alumni"
  | "restore"
  | "kurikulum"
  | "logs"
  | "pengaturan"
  | "integrasi";

async function parseSpreadsheetRows(file: File): Promise<Record<string, string>[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".tsv") || lower.endsWith(".txt")) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) return [];
    const sep = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
    const headers = lines[0].split(sep).map(h => h.replace(/^"|"$/g, "").trim());
    return lines.slice(1).map(line => {
      const cols = line.split(sep).map(c => c.replace(/^"|"$/g, "").trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        if (h) obj[h] = cols[i] ?? "";
      });
      return obj;
    });
  }
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const buf = await file.arrayBuffer();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const headers: string[] = [];
  const rows: Record<string, string>[] = [];
  ws.eachRow((row, rowNumber) => {
    const vals = row.values as unknown[];
    if (rowNumber === 1) {
      for (let i = 1; i < vals.length; i++) {
        headers[i] = String(vals[i] ?? "").trim();
      }
      return;
    }
    const obj: Record<string, string> = {};
    let hasAny = false;
    for (let i = 1; i < headers.length; i++) {
      const key = headers[i];
      if (!key) continue;
      const cellVal = vals[i];
      const str =
        cellVal && typeof cellVal === "object" && "text" in cellVal
          ? String((cellVal as { text?: unknown }).text ?? "").trim()
          : String(cellVal ?? "").trim();
      obj[key] = str;
      if (str) hasAny = true;
    }
    if (hasAny) rows.push(obj);
  });
  return rows;
}

function formatUsernameHandle(raw?: string): string {
  const clean = normalizeUsername(raw || "");
  return clean ? `@${clean}` : "-";
}

function getNextSuggestedStartYear(periodList: AcademicPeriod[]): number {
  let maxYear = new Date().getFullYear();
  for (const p of periodList) {
    const start = parseInt((p.tahun || "").split("/")[0], 10);
    if (Number.isFinite(start) && start > maxYear) {
      maxYear = start;
    }
  }
  return maxYear + 1;
}

function compressSignatureImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = ev => {
      const dataUrl = String(ev.target?.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak dapat dibaca."));
      img.onload = () => {
        const MAX_W = 600;
        const MAX_H = 240;
        let { width, height } = img;
        const ratio = Math.min(1, MAX_W / width, MAX_H / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        // Pertahankan transparansi PNG untuk tanda tangan
        const compressed = canvas.toDataURL("image/png", 0.85);
        resolve(compressed);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminDashboard({
  madrasahId,
  config,
  allKelas,
  allMapel,
  activePeriod: propActivePeriod,
  academicPeriods: propAcademicPeriods,
  onSelectPeriod,
  onPeriodsUpdated,
  onConfigUpdated,
  onMasterDataUpdated,
  onSwitchMadrasah,
  onOpenLegger,
  onOpenCetakRapor,
  onOpenGuruAudit,
  onOpenWaliAudit,
  isMobileSidebarOpen,
  onCloseMobileSidebar,
  onOpenMobileSidebar,
  currentUser,
}: Props) {
  const [activeTab, setActiveTab] = useState<AdminTab>("visualisasi");

  const [teachers, setTeachers] = useState<User[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [homerooms, setHomerooms] = useState<HomeroomAssignment[]>([]);
  const [allSiswa, setAllSiswa] = useState<Siswa[]>([]);
  const [mapelList, setMapelList] = useState<Mapel[]>([]);
  const [ekskulList, setEkskulList] = useState<Ekskul[]>([]);
  const [message, setMessageState] = useState<{
    id: number;
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [justSavedSection, setJustSavedSection] = useState<string | null>(null);

  const setMessage = useCallback(
    (next: { type: "success" | "error"; text: string } | null) => {
      if (!next) {
        setMessageState(null);
        return;
      }
      setMessageState({ id: Date.now() + Math.random(), ...next });
    },
    []
  );

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessageState(null), 5500);
    return () => window.clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (!justSavedSection) return;
    const timer = window.setTimeout(() => setJustSavedSection(null), 4000);
    return () => window.clearTimeout(timer);
  }, [justSavedSection]);

  const sortedKelas = useMemo(() => sortRombelList(allKelas), [allKelas]);

  // Tab 1: Visualisasi Data Penilaian State
  const [matriksOverview, setMatriksOverview] = useState<MatriksOverviewMadrasah | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [overviewTeacherSearch, setOverviewTeacherSearch] = useState("");
  const [overviewTeacherFilter, setOverviewTeacherFilter] = useState<"all" | "connected" | "unconnected">("all");
  const [visViewMode, setVisViewMode] = useState<"grid" | "matrix">("grid");
  const [visFilterStatus, setVisFilterStatus] = useState<"all" | "lengkap" | "sebagian" | "kosong">("all");
  const [visFilterTingkat, setVisFilterTingkat] = useState<string>("all");
  const [visSearchKelas, setVisSearchKelas] = useState<string>("");
  const [selectedDetailKelas, setSelectedDetailKelas] = useState<MatriksKelasProgress | null>(null);

  // Tab 1B: Audit Rekap Pembobotan & Simulasi/Transparansi Logika Nilai
  const [bobotAuditSearch, setBobotAuditSearch] = useState("");
  const [bobotFilterKelas, setBobotFilterKelas] = useState("all");
  const [bobotFilterMapel, setBobotFilterMapel] = useState("all");
  const [bobotFilterStatus, setBobotFilterStatus] = useState<"all" | "valid" | "invalid">("all");
  const [isLogikaModalOpen, setIsLogikaModalOpen] = useState(false);

  // Simulasi / Lacak Hitungan Nilai State
  const [simMode, setSimMode] = useState<"real" | "manual">("real");
  const [simKelas, setSimKelas] = useState("");
  const [simKodeMapel, setSimKodeMapel] = useState("");
  const [simNis, setSimNis] = useState("");
  const [simPh1, setSimPh1] = useState<string>("70");
  const [simPh2, setSimPh2] = useState<string>("72");
  const [simPh3, setSimPh3] = useState<string>("68");
  const [simPh4, setSimPh4] = useState<string>("74");
  const [simPh5, setSimPh5] = useState<string>("");
  const [simPh6, setSimPh6] = useState<string>("");
  const [simSts, setSimSts] = useState<string>("66");
  const [simSas, setSimSas] = useState<string>("70");
  const [simBobotF, setSimBobotF] = useState<string>("50");
  const [simBobotSts, setSimBobotSts] = useState<string>("25");
  const [simBobotSas, setSimBobotSas] = useState<string>("25");
  const [simKkm, setSimKkm] = useState<string>("75");
  const [simClassMinRaw, setSimClassMinRaw] = useState<string>("55");
  const [simClassMaxRaw, setSimClassMaxRaw] = useState<string>("92");

  // Tab 2: Manajemen Guru State
  const [searchTeacher, setSearchTeacher] = useState("");
  const [teacherPage, setTeacherPage] = useState(1);
  const TEACHERS_PER_PAGE = 15;
  const [newNama, setNewNama] = useState("");
  const [newNip, setNewNip] = useState("-");
  const [newJk, setNewJk] = useState<"L" | "P">("L");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("Lodoyo2026");

  // Edit Teacher Modal State
  const [editingTeacher, setEditingTeacher] = useState<User | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editNip, setEditNip] = useState("-");
  const [editJk, setEditJk] = useState<"L" | "P">("L");
  const [editUsername, setEditUsername] = useState("");
  const [editPassword, setEditPassword] = useState("");

  // Tab 3: Plotting Mengajar (TeacherAssignment) State
  const [plotGuruId, setPlotGuruId] = useState("");
  const [plotKodeMapel, setPlotKodeMapel] = useState("");
  const [plotKelasTarget, setPlotKelasTarget] = useState("");
  const [plotFilterKelas, setPlotFilterKelas] = useState("all");
  const [plotSearch, setPlotSearch] = useState("");
  const [plotViewMode, setPlotViewMode] = useState<"terplot" | "belum">("terplot");
  const [plotSortBy, setPlotSortBy] = useState<"kelas_asc" | "kelas_desc" | "mapel_asc" | "guru_asc">("kelas_asc");
  const [plotClassSort, setPlotClassSort] = useState<"missing_desc" | "kelas_asc" | "filled_desc">("missing_desc");

  // Tab 4: Penugasan Wali Kelas State
  const [waliKelasTarget, setWaliKelasTarget] = useState("");
  const [waliGuruTarget, setWaliGuruTarget] = useState("");

  // Tab 5: Database Siswa State (CRUD + Pagination)
  const [searchSiswaQuery, setSearchSiswaQuery] = useState("");
  const [filterSiswaKelas, setFilterSiswaKelas] = useState("all");
  const [siswaPage, setSiswaPage] = useState(1);
  const SISWA_PER_PAGE = 25;
  const [isSiswaModalOpen, setIsSiswaModalOpen] = useState(false);
  const [editingSiswa, setEditingSiswa] = useState<Siswa | null>(null);
  const [formSiswaNis, setFormSiswaNis] = useState("");
  const [formSiswaNisn, setFormSiswaNisn] = useState("");
  const [formSiswaNama, setFormSiswaNama] = useState("");
  const [formSiswaJk, setFormSiswaJk] = useState<"L" | "P">("L");
  const [formSiswaKelas, setFormSiswaKelas] = useState("");
  const [formSiswaOrtu, setFormSiswaOrtu] = useState("");

  // Tab 6: Kurikulum (Mapel & KKM + Ekskul) State
  const [newMapelKode, setNewMapelKode] = useState("");
  const [newMapelNama, setNewMapelNama] = useState("");
  const [newMapelKelompok, setNewMapelKelompok] = useState<"A" | "B" | "C">("B");
  const [newMapelKkm, setNewMapelKkm] = useState(75);
  const [newMapelFase, setNewMapelFase] = useState<"D" | "E" | "F">(madrasahId === "mts" ? "D" : "E");
  const [editingMapel, setEditingMapel] = useState<Mapel | null>(null);
  const [newEkskulNama, setNewEkskulNama] = useState("");
  const [newEkskulPembina, setNewEkskulPembina] = useState("");

  // Tab 7: Riwayat Log Login State
  const [loginLogs, setLoginLogs] = useState<LoginLogItem[]>([]);
  const [logSearchQuery, setLogSearchQuery] = useState("");
  const [logFilterRole, setLogFilterRole] = useState("all");
  const [logFilterStatus, setLogFilterStatus] = useState("all");
  const [logsPage, setLogsPage] = useState(1);
  const LOGS_PER_PAGE = 15;

  // Tab 8: Pengaturan & Periode & Backup State
  const [cfgNamaKamad, setCfgNamaKamad] = useState(config.kepala_madrasah);
  const [cfgNipKamad, setCfgNipKamad] = useState(config.nip_kepala);
  const [cfgTglRapor, setCfgTglRapor] = useState(config.tanggal_rapor || "19 Desember 2026");
  const [cfgKotaTgl, setCfgKotaTgl] = useState(config.kota_tanggal || "Blitar");
  const [periods, setPeriods] = useState<AcademicPeriod[]>(propAcademicPeriods || []);
  const [activePeriodId, setActivePeriodId] = useState(propActivePeriod?.id || "");
  const [newYearInput, setNewYearInput] = useState(2031);
  const [kamadTtdBase64, setKamadTtdBase64] = useState<string>(config.ttd_kamad_url || "");
  const [isDownloadingBulk, setIsDownloadingBulk] = useState(false);
  const [isDownloadingJurnal, setIsDownloadingJurnal] = useState(false);
  const [isCetakGuruModalOpen, setIsCetakGuruModalOpen] = useState(false);
  const [kesiswaanRefreshTick, setKesiswaanRefreshTick] = useState(0);
  const [selectedHistoryStudentId, setSelectedHistoryStudentId] = useState<string | null>(null);
  const [selectedPindahStudent, setSelectedPindahStudent] = useState<Siswa | null>(null);
  const [selectedRestoreStudent, setSelectedRestoreStudent] = useState<Siswa | null>(null);
  const [softDeleteTarget, setSoftDeleteTarget] = useState<Siswa | null>(null);
  const [softDeleteMode, setSoftDeleteMode] = useState<"mutasi_keluar" | "terhapus">("mutasi_keluar");
  const [softDeleteDate, setSoftDeleteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [softDeleteAlasan, setSoftDeleteAlasan] = useState("");
  const [softDeleteSekolahTujuan, setSoftDeleteSekolahTujuan] = useState("");

  // Tab 9: Sinkron RDM State (ID Siswa terenkripsi per rombel)
  const [isImportingRdmIds, setIsImportingRdmIds] = useState(false);
  const [rdmIdImportErrors, setRdmIdImportErrors] = useState<string[]>([]);
  const [rdmFileSummaries, setRdmFileSummaries] = useState<RdmIdFileSummary[]>([]);
  const [rdmSyncSummary, setRdmSyncSummary] = useState<{
    uniqueStudents: number;
    filesProcessed: number;
    updated?: number;
    skipped?: number;
    unmatched?: number;
    serverOk: boolean;
    serverMessage?: string;
  } | null>(null);
  const [rdmIdVersion, setRdmIdVersion] = useState(0);
  const [showRdmGuide, setShowRdmGuide] = useState(false);
  const [rdmClassSearch, setRdmClassSearch] = useState("");
  const [rdmClassFilter, setRdmClassFilter] = useState<"all" | "missing" | "done">("all");

  // UI/UX Modern Clean Madrasah States (dialogs, filters, drawers, sub-tabs)
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    tone?: "danger" | "warning" | "primary";
    onConfirm: () => void;
  } | null>(null);
  const [restoreBackupState, setRestoreBackupState] = useState<{
    step: 1 | 2;
    fileName: string;
    parsed: unknown;
  } | null>(null);
  const [teacherRoleFilter, setTeacherRoleFilter] = useState<"all" | "wali" | "mapel">("all");
  const [teacherStatusFilter, setTeacherStatusFilter] = useState<"all" | "connected" | "unconnected">("all");
  const [openTeacherMenuId, setOpenTeacherMenuId] = useState<string | null>(null);
  const [resetPasswordModal, setResetPasswordModal] = useState<{
    nama: string;
    username: string;
    newPassword: string;
    copied?: boolean;
  } | null>(null);
  const [guruImportPreview, setGuruImportPreview] = useState<{
    fileName: string;
    rows: { nama: string; nip: string; jk: "L" | "P"; username: string; password: string; valid: boolean; reason?: string }[];
  } | null>(null);
  const [plotSelectedClasses, setPlotSelectedClasses] = useState<string[]>([]);
  const [waliTeacherSearch, setWaliTeacherSearch] = useState("");
  const [waliKelasSearch, setWaliKelasSearch] = useState("");
  const [selectedSiswaDrawer, setSelectedSiswaDrawer] = useState<Siswa | null>(null);
  const [siswaImportPreview, setSiswaImportPreview] = useState<{
    fileName: string;
    rows: { nis: string; nisn: string; nama: string; jk: "L" | "P"; kelas: string; ortu: string; valid: boolean; reason?: string }[];
  } | null>(null);
  const [kurikulumSubTab, setKurikulumSubTab] = useState<"mapel" | "ekskul">("mapel");
  const [hasilSelectedKelas, setHasilSelectedKelas] = useState<string>("");
  const [hasilDocTab, setHasilDocTab] = useState<"leger" | "rapor" | "akun" | "jurnal">("leger");
  const [pengaturanSubTab, setPengaturanSubTab] = useState<"umum" | "penilaian" | "tenggat" | "backup">("umum");
  const [cfgTenggatDate, setCfgTenggatDate] = useState<string>("");
  const [logFilterDate, setLogFilterDate] = useState<string>("");

  // Sinkronkan seluruh form pengaturan saat config atau madrasahId berubah
  useEffect(() => {
    setCfgNamaKamad(config.kepala_madrasah || "");
    setCfgNipKamad(config.nip_kepala || "");
    setCfgTglRapor(config.tanggal_rapor || "24 Oktober 2026");
    setCfgKotaTgl(config.kota_tanggal || "Blitar");
    setKamadTtdBase64(config.ttd_kamad_url || "");
    setNewMapelFase(madrasahId === "mts" ? "D" : "E");
    if (typeof window !== "undefined") {
      setCfgTenggatDate(localStorage.getItem(`rapor_tenggat_${madrasahId}`) || "");
    }
  }, [config, madrasahId]);

  // Reset seluruh filter & paginasi ketika pindah madrasah (MTs <-> MA)
  useEffect(() => {
    setVisFilterStatus("all");
    setVisFilterTingkat("all");
    setVisSearchKelas("");
    setOverviewTeacherSearch("");
    setOverviewTeacherFilter("all");
    setSelectedDetailKelas(null);
    setSearchTeacher("");
    setTeacherRoleFilter("all");
    setTeacherStatusFilter("all");
    setOpenTeacherMenuId(null);
    setTeacherPage(1);
    setPlotFilterKelas("all");
    setPlotSearch("");
    setPlotSelectedClasses([]);
    setPlotGuruId("");
    setWaliTeacherSearch("");
    setWaliKelasSearch("");
    setSearchSiswaQuery("");
    setFilterSiswaKelas("all");
    setSiswaPage(1);
    setSelectedSiswaDrawer(null);
    setLogSearchQuery("");
    setLogFilterRole("all");
    setLogFilterStatus("all");
    setLogFilterDate("");
    setLogsPage(1);
    setRdmFileSummaries([]);
    setRdmSyncSummary(null);
    setRdmIdImportErrors([]);
    setRdmClassSearch("");
    setRdmClassFilter("all");
    setEditingTeacher(null);
    setEditingMapel(null);
    setIsSiswaModalOpen(false);
    setBobotAuditSearch("");
    setBobotFilterKelas("all");
    setBobotFilterMapel("all");
    setBobotFilterStatus("all");
    setSimNis("");
  }, [madrasahId]);

  // Sinkronkan target kelas setiap kali sortedKelas (madrasah) berubah
  useEffect(() => {
    const first = sortedKelas[0] || "";
    setWaliKelasTarget(prev => (prev && sortedKelas.includes(prev) ? prev : first));
    setPlotKelasTarget(prev => (prev && sortedKelas.includes(prev) ? prev : first));
    setFormSiswaKelas(prev => (prev && sortedKelas.includes(prev) ? prev : first));
    setSimKelas(prev => (prev && sortedKelas.includes(prev) ? prev : first));
  }, [sortedKelas]);

  // Sinkronkan pre-selected waliGuruTarget sesuai kelas yang dipilih di Tab Wali Kelas
  useEffect(() => {
    if (!waliKelasTarget) {
      setWaliGuruTarget("");
      return;
    }
    const existing = homerooms.find(h => h.kelas === waliKelasTarget);
    setWaliGuruTarget(existing?.wali_guru_id || "");
  }, [waliKelasTarget, homerooms]);

  const refreshData = (forceInvalidateCache = false) => {
    if (forceInvalidateCache) {
      invalidateQueryCache(madrasahId);
    }

    const t = getTeachers(madrasahId);
    setTeachers(t);
    const a = getTeacherAssignments(madrasahId);
    setAssignments(a);
    const h = getHomeroomAssignments(madrasahId);
    setHomerooms(h);
    const s = getAllSiswa(madrasahId);
    setAllSiswa(s);
    const mp = getMapelList(madrasahId);
    setMapelList(mp);
    const eks = getEkskulList(madrasahId);
    setEkskulList(eks);

    if (t.length > 0 && (!plotGuruId || !t.some(x => x.id === plotGuruId))) setPlotGuruId(t[0].id);
    if (mp.length > 0 && (!plotKodeMapel || !mp.some(m => m.kode_mapel === plotKodeMapel))) {
      setPlotKodeMapel(mp[0].kode_mapel);
    }

    const pers = getAcademicPeriods(madrasahId);
    setPeriods(pers);
    setNewYearInput(getNextSuggestedStartYear(pers));

    const curActive = propActivePeriod || getActivePeriod(madrasahId);
    setActivePeriodId(curActive.id);

    const overview = getMatriksNilaiMadrasah(madrasahId, curActive.tahun, curActive.semester);
    setMatriksOverview(overview);

    const logs = getLoginLogs(madrasahId);
    setLoginLogs(logs);
    setRefreshTick(prev => prev + 1);
  };

  // Sinkronisasi dua arah ketika madrasahId, activePeriod dari Navbar, daftar periode, atau D1 hydration selesai
  useEffect(() => {
    refreshData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, propActivePeriod?.id, propActivePeriod?.tahun, propActivePeriod?.semester, propAcademicPeriods?.length]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onHydrated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ madrasahId?: MadrasahId }>).detail;
      if (!detail?.madrasahId || detail.madrasahId === madrasahId) {
        refreshData(false);
      }
    };
    window.addEventListener("rapor-d1-hydrated", onHydrated);
    return () => window.removeEventListener("rapor-d1-hydrated", onHydrated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId]);

  const effectiveActivePeriod = useMemo(() => {
    if (propActivePeriod) return propActivePeriod;
    return periods.find(p => p.id === activePeriodId) || getActivePeriod(madrasahId);
  }, [propActivePeriod, periods, activePeriodId, madrasahId]);

  const effectiveMapelHeaders = useMemo(() => {
    if (mapelList.length > 0) {
      return mapelList.map(m => ({ kode: m.kode_mapel, nama: m.nama_mapel, kelompok: m.kelompok, kkm: m.kkm }));
    }
    return allMapel;
  }, [mapelList, allMapel]);

  // Sinkronkan default simKodeMapel
  useEffect(() => {
    if (effectiveMapelHeaders.length === 0) return;
    setSimKodeMapel(prev =>
      prev && effectiveMapelHeaders.some(m => m.kode.toLowerCase() === prev.toLowerCase())
        ? prev
        : effectiveMapelHeaders[0].kode
    );
  }, [effectiveMapelHeaders]);

  // Audit Rekap Pembobotan Guru Mapel (berbasis periode aktif)
  const bobotAuditRows: BobotAuditRow[] = useMemo(() => {
    return getBobotAuditRekap(
      madrasahId,
      effectiveActivePeriod.tahun,
      effectiveActivePeriod.semester
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, effectiveActivePeriod.tahun, effectiveActivePeriod.semester, refreshTick]);

  const filteredBobotAuditRows = useMemo(() => {
    let list = bobotAuditRows;
    if (bobotFilterKelas !== "all") {
      list = list.filter(r => isSameKelas(r.kelas, bobotFilterKelas));
    }
    if (bobotFilterMapel !== "all") {
      list = list.filter(r => r.kode_mapel.toLowerCase() === bobotFilterMapel.toLowerCase());
    }
    if (bobotFilterStatus === "valid") {
      list = list.filter(r => r.is_valid);
    } else if (bobotFilterStatus === "invalid") {
      list = list.filter(r => !r.is_valid);
    }
    const q = bobotAuditSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        r =>
          r.nama_mapel.toLowerCase().includes(q) ||
          r.kode_mapel.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          r.guru_nama.toLowerCase().includes(q)
      );
    }
    return list;
  }, [bobotAuditRows, bobotFilterKelas, bobotFilterMapel, bobotFilterStatus, bobotAuditSearch]);

  const bobotAuditSummary = useMemo(() => {
    const total = bobotAuditRows.length;
    const valid = bobotAuditRows.filter(r => r.is_valid).length;
    const invalid = total - valid;
    const custom = bobotAuditRows.filter(r => r.is_custom).length;
    return { total, valid, invalid, custom };
  }, [bobotAuditRows]);

  // Data Real untuk Pelacakan Hitungan Nilai Siswa
  const simRealClassRows = useMemo<NilaiMapelItem[]>(() => {
    if (!simKelas || !simKodeMapel) return [];
    return getNilaiByKelasMapel(
      madrasahId,
      effectiveActivePeriod.tahun,
      effectiveActivePeriod.semester,
      simKelas,
      simKodeMapel
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, effectiveActivePeriod.tahun, effectiveActivePeriod.semester, simKelas, simKodeMapel, refreshTick]);

  useEffect(() => {
    if (simRealClassRows.length === 0) {
      setSimNis("");
      return;
    }
    setSimNis(prev =>
      prev && simRealClassRows.some(r => r.nis === prev) ? prev : simRealClassRows[0].nis
    );
  }, [simRealClassRows]);

  const simTrace: NilaiCalculationTrace = useMemo(() => {
    const parseOptNum = (raw: string): number | null => {
      const t = raw.trim();
      if (t === "") return null;
      const n = Number(t);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
    };

    if (simMode === "real" && simRealClassRows.length > 0) {
      const selectedStudent =
        simRealClassRows.find(r => r.nis === simNis) || simRealClassRows[0];
      const mapelMeta = effectiveMapelHeaders.find(
        m => m.kode.toLowerCase() === simKodeMapel.toLowerCase()
      );
      const bobotObj = getBobotNilai(
        madrasahId,
        "",
        simKodeMapel,
        simKelas,
        effectiveActivePeriod.tahun,
        effectiveActivePeriod.semester
      );
      const kktp = getKKTPConfig(
        madrasahId,
        simKodeMapel,
        simKelas,
        effectiveActivePeriod.tahun,
        effectiveActivePeriod.semester,
        mapelMeta?.nama
      );
      const activeKkm =
        kktp.nilai_tuntas_minimal ??
        mapelMeta?.kkm ??
        getStandardKKM(simKodeMapel, mapelMeta?.nama);

      const classRawScores = simRealClassRows.map(row => {
        const t = traceNilaiCalculation(row, bobotObj, activeKkm);
        return t.hasScore ? t.nilaiAkhirMurni : null;
      });

      return traceNilaiCalculation(selectedStudent, bobotObj, activeKkm, classRawScores, 98);
    }

    const manualItem = {
      nilai_harian_1: parseOptNum(simPh1),
      nilai_harian_2: parseOptNum(simPh2),
      nilai_harian_3: parseOptNum(simPh3),
      nilai_harian_4: parseOptNum(simPh4),
      nilai_harian_5: parseOptNum(simPh5),
      nilai_harian_6: parseOptNum(simPh6),
      nilai_uts: parseOptNum(simSts),
      nilai_uas: parseOptNum(simSas),
    };
    const bF = Number(simBobotF);
    const bSts = Number(simBobotSts);
    const bSas = Number(simBobotSas);
    const manualBobot = {
      bobot_formatif: Number.isFinite(bF) ? bF : 50,
      bobot_sts: Number.isFinite(bSts) ? bSts : 25,
      bobot_sas: Number.isFinite(bSas) ? bSas : 25,
    };
    const parsedKkm = Number(simKkm);
    const activeKkm = Number.isFinite(parsedKkm) && parsedKkm > 0 ? parsedKkm : 75;
    const minRaw = parseOptNum(simClassMinRaw);
    const maxRaw = parseOptNum(simClassMaxRaw);
    const sampleTrace = traceNilaiCalculation(manualItem, manualBobot, activeKkm);
    const syntheticClassScores = [
      minRaw,
      sampleTrace.hasScore ? sampleTrace.nilaiAkhirMurni : null,
      maxRaw,
    ].filter((v): v is number => v !== null && v > 0);

    return traceNilaiCalculation(
      manualItem,
      manualBobot,
      activeKkm,
      syntheticClassScores.length > 0 ? syntheticClassScores : undefined,
      98
    );
  }, [
    simMode,
    simRealClassRows,
    simNis,
    simKodeMapel,
    simKelas,
    madrasahId,
    effectiveActivePeriod.tahun,
    effectiveActivePeriod.semester,
    effectiveMapelHeaders,
    simPh1,
    simPh2,
    simPh3,
    simPh4,
    simPh5,
    simPh6,
    simSts,
    simSas,
    simBobotF,
    simBobotSts,
    simBobotSas,
    simKkm,
    simClassMinRaw,
    simClassMaxRaw,
  ]);

  const handleLoadRealToSimulator = (kelasTarget: string, kodeMapelTarget: string) => {
    setSimMode("real");
    setSimKelas(kelasTarget);
    setSimKodeMapel(kodeMapelTarget);
    setActiveTab("pembobotan");
  };

  // Indikator Keterhubungan & Penugasan Guru Mengajar (untuk admin_mts, admin_ma & Super Admin)
  const teachersOverview: MadrasahTeachersOverview = useMemo(() => {
    return getAllTeachersTeachingOverview(
      madrasahId,
      effectiveActivePeriod.tahun,
      effectiveActivePeriod.semester
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, effectiveActivePeriod.tahun, effectiveActivePeriod.semester, refreshTick]);

  const teacherOverviewMap = useMemo(() => {
    const map = new Map<string, TeacherTeachingOverviewItem>();
    for (const item of teachersOverview.teachers) {
      map.set(item.guru_id, item);
    }
    return map;
  }, [teachersOverview]);

  const filteredOverviewTeachers = useMemo(() => {
    let list = teachersOverview.teachers;
    if (overviewTeacherFilter === "connected") {
      list = list.filter(t => t.is_connected);
    } else if (overviewTeacherFilter === "unconnected") {
      list = list.filter(t => !t.is_connected);
    }
    const q = overviewTeacherSearch.trim().toLowerCase();
    const qNoAt = normalizeUsername(q);
    if (q) {
      list = list.filter(
        t =>
          t.guru_nama.toLowerCase().includes(q) ||
          normalizeUsername(t.username).includes(qNoAt || q) ||
          t.mapel_groups.some(
            mg =>
              mg.nama_mapel.toLowerCase().includes(q) ||
              mg.kode_mapel.toLowerCase().includes(q) ||
              mg.kelas_list.some(c => c.kelas.toLowerCase().includes(q))
          )
      );
    }
    return list;
  }, [teachersOverview.teachers, overviewTeacherFilter, overviewTeacherSearch]);

  // ==================== HANDLERS: GURU ====================
  const handleAddTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = normalizeUsername(newUsername);
    if (!newNama.trim() || !cleanUsername) {
      setMessage({ type: "error", text: "Nama dan username wajib diisi!" });
      return;
    }
    const res = addTeacher(madrasahId, {
      nama_user: newNama,
      nip: newNip,
      jenis_kelamin: newJk,
      username: cleanUsername,
      password: newPassword.trim() || "Lodoyo2026",
    });
    if (res.success) {
      setMessage({ type: "success", text: res.message });
      setJustSavedSection("guru");
      setNewNama("");
      setNewNip("-");
      setNewUsername("");
      setNewPassword("Lodoyo2026");
      refreshData(true);
    } else {
      setMessage({ type: "error", text: res.message });
    }
  };

  const openEditTeacher = (t: User) => {
    setEditingTeacher(t);
    setEditNama(t.nama_user);
    setEditNip(t.nip || "-");
    setEditJk(t.jenis_kelamin || "L");
    setEditUsername(normalizeUsername(t.username));
    // Jangan menampilkan password pribadi eksisting secara terbuka; kosong berarti tidak diubah
    setEditPassword("");
  };

  const handleSaveEditTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacher) return;
    const cleanUsername = normalizeUsername(editUsername);
    if (!editNama.trim() || !cleanUsername) {
      setMessage({ type: "error", text: "Nama dan username wajib diisi!" });
      return;
    }

    const nextPassword = editPassword.trim()
      ? editPassword.trim()
      : editingTeacher.password || "Lodoyo2026";

    const res = updateTeacher(madrasahId, {
      ...editingTeacher,
      nama_user: editNama.trim(),
      nip: editNip.trim(),
      jenis_kelamin: editJk,
      username: cleanUsername,
      password: nextPassword,
    });

    if (res.success) {
      setMessage({ type: "success", text: res.message });
      setEditingTeacher(null);
      refreshData(true);
    } else {
      setMessage({ type: "error", text: res.message });
    }
  };

  const handleDeleteTeacher = (id: string, nama: string) => {
    setConfirmState({
      open: true,
      title: `Hapus Akun Guru "${nama}"?`,
      description: `Data akun ${nama} beserta penugasan mengajar dan wali kelas terkait akan dibersihkan. Nilai siswa yang sudah tersimpan tetap aman.`,
      confirmLabel: "Ya, Hapus Guru",
      tone: "danger",
      onConfirm: () => {
        deleteTeacher(madrasahId, id);
        setMessage({ type: "success", text: `Guru ${nama} telah dihapus.` });
        setConfirmState(null);
        refreshData(true);
      },
    });
  };

  const handleResetSinglePassword = (t: User) => {
    setConfirmState({
      open: true,
      title: `Reset Kata Sandi ${t.nama_user}?`,
      description: `Kata sandi akun ${formatUsernameHandle(t.username)} akan disetel ulang ke sandi sementara baru. Sandi akan ditampilkan sekali agar dapat Anda salin.`,
      confirmLabel: "Reset Kata Sandi",
      tone: "warning",
      onConfirm: () => {
        const res = resetTeacherPassword(madrasahId, t.id);
        setConfirmState(null);
        if (res.success) {
          refreshData(false);
          setMessage({ type: "success", text: `Kata sandi ${t.nama_user} berhasil direset dan siap disalin.` });
          setResetPasswordModal({
            nama: t.nama_user,
            username: formatUsernameHandle(t.username),
            newPassword: "Lodoyo2026",
            copied: false,
          });
        } else {
          setMessage({ type: "error", text: res.message });
        }
      },
    });
  };

  const handleResetAllPasswords = () => {
    setConfirmState({
      open: true,
      title: `Reset Semua Kata Sandi (${teachers.length} Guru)?`,
      description: `Seluruh kata sandi guru di ${config.nama_madrasah} akan dikembalikan ke sandi standar "Lodoyo2026".`,
      confirmLabel: "Reset Semua Sandi",
      tone: "danger",
      onConfirm: () => {
        const res = resetAllTeachersPassword(madrasahId);
        setMessage({ type: res.success ? "success" : "error", text: res.message });
        setConfirmState(null);
        if (res.success) refreshData(false);
      },
    });
  };

  const handleGuruExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const rawRows = await parseSpreadsheetRows(file);
      const existingUsernames = new Set(teachers.map(t => normalizeUsername(t.username)));
      const seen = new Set<string>();
      const parsed = rawRows.map((r: Record<string, string>) => {
        const getVal = (keys: string[]) => {
          for (const k of Object.keys(r)) {
            if (keys.some(alias => k.toLowerCase().includes(alias))) return String(r[k] ?? "").trim();
          }
          return "";
        };
        const nama = getVal(["nama"]);
        const nip = getVal(["nip", "nik", "nuptk"]) || "-";
        const rawJk = getVal(["jk", "kelamin", "gender"]).toUpperCase();
        const jk: "L" | "P" = rawJk.startsWith("P") ? "P" : "L";
        const username = normalizeUsername(getVal(["user", "id"]) || nama.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12));
        const password = getVal(["pass", "sandi"]) || "Lodoyo2026";
        let valid = true;
        let reason = "";
        if (!nama) {
          valid = false;
          reason = "Nama kosong";
        } else if (!username) {
          valid = false;
          reason = "Username kosong";
        } else if (existingUsernames.has(username) || seen.has(username)) {
          valid = false;
          reason = "Username sudah terdaftar";
        }
        if (username) seen.add(username);
        return { nama, nip, jk, username, password, valid, reason };
      });
      if (parsed.length === 0) {
        setMessage({ type: "error", text: "File Excel tidak memiliki baris data. Pastikan ada kolom Nama dan Username." });
        return;
      }
      setGuruImportPreview({ fileName: file.name, rows: parsed });
    } catch {
      setMessage({ type: "error", text: "Gagal membaca file Excel guru. Gunakan format .xlsx atau .csv yang valid." });
    }
  };

  const handleConfirmGuruImport = () => {
    if (!guruImportPreview) return;
    const validRows = guruImportPreview.rows.filter(r => r.valid);
    let added = 0;
    for (const r of validRows) {
      const res = addTeacher(madrasahId, {
        nama_user: r.nama,
        nip: r.nip,
        jenis_kelamin: r.jk,
        username: r.username,
        password: r.password,
      });
      if (res.success) added++;
    }
    setGuruImportPreview(null);
    setMessage({ type: "success", text: `Berhasil mengimpor ${added} akun guru baru ke ${config.nama_madrasah}.` });
    refreshData(true);
  };

  // ==================== HANDLERS: PLOTTING MENGAJAR ====================
  const handleAddAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const guru = teachers.find(t => t.id === plotGuruId);
    const mapel = mapelList.find(m => m.kode_mapel === plotKodeMapel);
    const targetClasses = plotSelectedClasses.length > 0 ? plotSelectedClasses : plotKelasTarget ? [plotKelasTarget] : [];
    if (!guru || !mapel || targetClasses.length === 0) {
      setMessage({ type: "error", text: "Pilih Mata Pelajaran, Guru Pengampu, dan minimal 1 Kelas terlebih dahulu." });
      return;
    }

    let okCount = 0;
    let lastError = "";
    for (const kelas of targetClasses) {
      const res = addTeacherAssignment(madrasahId, {
        guru_id: guru.id,
        guru_nama: guru.nama_user,
        kode_mapel: mapel.kode_mapel,
        nama_mapel: mapel.nama_mapel,
        kelas,
      });
      if (res.success) okCount++;
      else lastError = res.message;
    }
    if (okCount > 0) {
      setMessage({
        type: "success",
        text: `Berhasil menyimpan plotting ${mapel.nama_mapel} untuk ${guru.nama_user} di ${okCount} kelas.`,
      });
      setJustSavedSection("plotting");
      setPlotSelectedClasses([]);
      refreshData(true);
    } else {
      setMessage({ type: "error", text: lastError || "Plotting sudah terdaftar untuk kelas yang dipilih." });
    }
  };

  const handleCopyPlottingFromPrevious = () => {
    if (assignments.length > 0) {
      setMessage({
        type: "success",
        text: `Plotting aktif saat ini (${assignments.length} penugasan) sudah berlaku lintas semester di ${config.jenjang} sehingga tidak perlu disalin ulang.`,
      });
      return;
    }
    setMessage({
      type: "error",
      text: "Belum ada data plotting pada semester sebelumnya untuk disalin. Tambahkan plotting melalui formulir di samping.",
    });
  };

  const handleDeleteAssignment = (a: TeacherAssignment) => {
    setConfirmState({
      open: true,
      title: `Hapus Plotting ${a.nama_mapel}?`,
      description: `Penugasan ${a.guru_nama} pada mata pelajaran ${a.nama_mapel} Kelas ${a.kelas} akan dihapus. Nilai siswa tetap aman.`,
      confirmLabel: "Ya, Hapus Plotting",
      tone: "danger",
      onConfirm: () => {
        deleteTeacherAssignment(madrasahId, a.id);
        setMessage({ type: "success", text: `Plotting ${a.nama_mapel} di Kelas ${a.kelas} dihapus.` });
        setConfirmState(null);
        refreshData(true);
      },
    });
  };

  const handleResetTeacherAssignments = (guruId: string, guruNama: string) => {
    setConfirmState({
      open: true,
      title: `Reset Plotting "${guruNama}"?`,
      description: `Seluruh mapel & kelas mengajar untuk ${guruNama} akan dikosongkan agar guru dapat memilih ulang. Nilai siswa tetap aman.`,
      confirmLabel: "Reset Plotting Guru",
      tone: "warning",
      onConfirm: () => {
        const res = resetGuruAssignments(madrasahId, guruId);
        setMessage({ type: res.success ? "success" : "error", text: res.message });
        setConfirmState(null);
        if (res.success) {
          refreshData(true);
          onMasterDataUpdated?.();
        }
      },
    });
  };

  const handleResetAllAssignments = () => {
    setConfirmState({
      open: true,
      title: `Reset Semua Plotting (${assignments.length} Tugas)?`,
      description: `Seluruh plotting mengajar di ${config.nama_madrasah} akan dikosongkan. Nilai siswa dan daftar wali kelas tetap aman.`,
      confirmLabel: "Ya, Reset Semua",
      tone: "danger",
      onConfirm: () => {
        const res = resetAllGuruAssignments(madrasahId);
        setMessage({ type: res.success ? "success" : "error", text: res.message });
        setConfirmState(null);
        if (res.success) {
          refreshData(true);
          onMasterDataUpdated?.();
        }
      },
    });
  };

  // ==================== HANDLERS: WALI KELAS ====================
  const executeSetWali = (kelas: string, guruId: string) => {
    const g = teachers.find(t => t.id === guruId);
    const res = setHomeroomAssignment(
      madrasahId,
      kelas,
      guruId ? (g ? g.id : "") : "",
      guruId ? (g ? g.nama_user : "") : ""
    );
    setMessage({ type: "success", text: res.message });
    setJustSavedSection("wali");
    refreshData(true);
  };

  const handleSetWali = (e: React.FormEvent) => {
    e.preventDefault();
    if (!waliKelasTarget) return;

    if (waliGuruTarget) {
      const existingOther = homerooms.find(
        h => h.wali_guru_id === waliGuruTarget && h.kelas !== waliKelasTarget && h.wali_guru_nama
      );
      if (existingOther) {
        const g = teachers.find(t => t.id === waliGuruTarget);
        setConfirmState({
          open: true,
          title: "Peringatan Penugasan Ganda Wali Kelas",
          description: `${g?.nama_user || "Guru ini"} saat ini sudah ditugaskan sebagai Wali Kelas ${existingOther.kelas}. Tetap tugaskan juga untuk Kelas ${waliKelasTarget}?`,
          confirmLabel: "Tetap Tugaskan",
          tone: "warning",
          onConfirm: () => {
            executeSetWali(waliKelasTarget, waliGuruTarget);
            setConfirmState(null);
          },
        });
        return;
      }
    }

    executeSetWali(waliKelasTarget, waliGuruTarget);
  };

  const handleClearWaliRow = (kelas: string) => {
    setConfirmState({
      open: true,
      title: `Kosongkan Wali Kelas ${kelas}?`,
      description: `Guru yang saat ini ditugaskan pada Kelas ${kelas} akan dilepas dari peran wali kelas untuk rombel ini.`,
      confirmLabel: "Kosongkan Wali",
      tone: "warning",
      onConfirm: () => {
        const res = setHomeroomAssignment(madrasahId, kelas, "", "");
        setMessage({ type: "success", text: res.message });
        setConfirmState(null);
        refreshData(true);
      },
    });
  };

  // ==================== HANDLERS: CRUD SISWA ====================
  const openAddSiswaModal = () => {
    setEditingSiswa(null);
    setFormSiswaNis("");
    setFormSiswaNisn("");
    setFormSiswaNama("");
    setFormSiswaJk("L");
    setFormSiswaKelas(filterSiswaKelas !== "all" ? filterSiswaKelas : sortedKelas[0] || "");
    setFormSiswaOrtu("");
    setIsSiswaModalOpen(true);
  };

  const openEditSiswaModal = (s: Siswa) => {
    setEditingSiswa(s);
    setFormSiswaNis(s.nis);
    setFormSiswaNisn(s.nisn || "");
    setFormSiswaNama(s.nama_siswa);
    setFormSiswaJk(s.jenis_kelamin || "L");
    setFormSiswaKelas(s.kelas);
    setFormSiswaOrtu(s.nama_ortu || "");
    setIsSiswaModalOpen(true);
  };

  const handleSaveSiswa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSiswaNis.trim() || !formSiswaNama.trim() || !formSiswaKelas.trim()) {
      setMessage({ type: "error", text: "NIS, Nama Siswa, dan Rombel/Kelas wajib diisi!" });
      return;
    }

    const res = editingSiswa
      ? updateSiswa(madrasahId, {
          ...editingSiswa,
          nis: formSiswaNis.trim(),
          nisn: formSiswaNisn.trim(),
          nama_siswa: formSiswaNama.trim(),
          jenis_kelamin: formSiswaJk,
          kelas: formSiswaKelas.trim(),
          nama_ortu: formSiswaOrtu.trim(),
        })
      : addSiswa(madrasahId, {
          nis: formSiswaNis.trim(),
          nisn: formSiswaNisn.trim(),
          nama_siswa: formSiswaNama.trim(),
          jenis_kelamin: formSiswaJk,
          kelas: formSiswaKelas.trim(),
          nama_ortu: formSiswaOrtu.trim(),
        });

    setMessage({ type: res.success ? "success" : "error", text: res.message });
    if (res.success) {
      setIsSiswaModalOpen(false);
      refreshData(true);
      onMasterDataUpdated?.();
    }
  };

  const handleDeleteSiswa = (s: Siswa) => {
    setSoftDeleteTarget(s);
    setSoftDeleteMode("mutasi_keluar");
    setSoftDeleteDate(new Date().toISOString().slice(0, 10));
    setSoftDeleteAlasan("");
    setSoftDeleteSekolahTujuan("");
  };

  const handleConfirmSoftDeleteSiswa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!softDeleteTarget) return;
    const s = softDeleteTarget;
    const res = deleteSiswa(madrasahId, s.id, {
      mode: softDeleteMode,
      tanggal_keluar: softDeleteDate,
      alasan:
        softDeleteAlasan.trim() ||
        (softDeleteMode === "terhapus"
          ? "Dihapus dari daftar aktif (dapat dipulihkan)"
          : "Mutasi keluar"),
      sekolah_tujuan: softDeleteMode === "mutasi_keluar" ? softDeleteSekolahTujuan.trim() : undefined,
    });
    setMessage({ type: res.success ? "success" : "error", text: res.message });
    setSoftDeleteTarget(null);
    if (selectedSiswaDrawer?.id === s.id) setSelectedSiswaDrawer(null);
    if (res.success) {
      setKesiswaanRefreshTick(t => t + 1);
      refreshData(true);
      onMasterDataUpdated?.();
    }
  };

  const handleSiswaExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const rawRows = await parseSpreadsheetRows(file);
      const existingNis = new Set(allSiswa.map(s => s.nis.trim().toLowerCase()));
      const seenNis = new Set<string>();
      const parsed = rawRows.map((r: Record<string, string>) => {
        const getVal = (keys: string[]) => {
          for (const k of Object.keys(r)) {
            if (keys.some(alias => k.toLowerCase().includes(alias))) return String(r[k] ?? "").trim();
          }
          return "";
        };
        const nis = (() => {
          for (const k of Object.keys(r)) {
            const lk = k.toLowerCase().trim();
            if (lk === "nis" || (lk.includes("nis") && !lk.includes("nisn"))) return String(r[k] ?? "").trim();
          }
          return "";
        })();
        const nisn = getVal(["nisn"]);
        const nama = getVal(["nama"]);
        const rawJk = getVal(["jk", "kelamin", "l/p", "gender"]).toUpperCase();
        const jk: "L" | "P" = rawJk.startsWith("P") ? "P" : "L";
        const kelas = getVal(["kelas", "rombel"]);
        const ortu = getVal(["ortu", "wali", "ayah", "orang tua"]);
        let valid = true;
        let reason = "";
        if (!nis) {
          valid = false;
          reason = "NIS kosong";
        } else if (!nama) {
          valid = false;
          reason = "Nama kosong";
        } else if (!kelas) {
          valid = false;
          reason = "Rombel/Kelas kosong";
        } else if (existingNis.has(nis.toLowerCase()) || seenNis.has(nis.toLowerCase())) {
          valid = false;
          reason = "NIS duplikat";
        }
        if (nis) seenNis.add(nis.toLowerCase());
        return { nis, nisn, nama, jk, kelas, ortu, valid, reason };
      });
      if (parsed.length === 0) {
        setMessage({ type: "error", text: "File Excel siswa kosong. Pastikan terdapat kolom NIS, Nama, dan Kelas." });
        return;
      }
      setSiswaImportPreview({ fileName: file.name, rows: parsed });
    } catch {
      setMessage({ type: "error", text: "Gagal membaca file Excel siswa. Pastikan file berformat .xlsx atau .csv." });
    }
  };

  const handleConfirmSiswaImport = () => {
    if (!siswaImportPreview) return;
    const validRows = siswaImportPreview.rows.filter(r => r.valid);
    let added = 0;
    for (const r of validRows) {
      const res = addSiswa(madrasahId, {
        nis: r.nis,
        nisn: r.nisn,
        nama_siswa: r.nama,
        jenis_kelamin: r.jk,
        kelas: r.kelas,
        nama_ortu: r.ortu,
      });
      if (res.success) added++;
    }
    setSiswaImportPreview(null);
    setMessage({ type: "success", text: `Berhasil mengimpor ${added} data siswa baru.` });
    refreshData(true);
    onMasterDataUpdated?.();
  };

  // ==================== HANDLERS: KURIKULUM (MAPEL & EKSKUL) ====================
  const handleAddMapel = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addMapel(madrasahId, {
      kode_mapel: newMapelKode,
      nama_mapel: newMapelNama,
      kelompok: newMapelKelompok,
      kkm: Number(newMapelKkm) || 75,
      fase: newMapelFase,
    });
    setMessage({ type: res.success ? "success" : "error", text: res.message });
    if (res.success) {
      setNewMapelKode("");
      setNewMapelNama("");
      setNewMapelKkm(75);
      refreshData(true);
      onMasterDataUpdated?.();
    }
  };

  const handleSaveEditMapel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMapel) return;
    const res = updateMapel(madrasahId, editingMapel);
    setMessage({ type: res.success ? "success" : "error", text: res.message });
    if (res.success) {
      setEditingMapel(null);
      refreshData(true);
      onMasterDataUpdated?.();
    }
  };

  const handleDeleteMapel = (m: Mapel) => {
    setConfirmState({
      open: true,
      title: `Hapus Mata Pelajaran "${m.nama_mapel}"?`,
      description: `Mata pelajaran ${m.nama_mapel} (${m.kode_mapel}) akan dihapus dari daftar kurikulum ${config.jenjang}.`,
      confirmLabel: "Ya, Hapus Mapel",
      tone: "danger",
      onConfirm: () => {
        const res = deleteMapel(madrasahId, m.id);
        setMessage({ type: res.success ? "success" : "error", text: res.message });
        setConfirmState(null);
        if (res.success) {
          refreshData(true);
          onMasterDataUpdated?.();
        }
      },
    });
  };

  const handleMoveMapel = (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= mapelList.length) return;
    const curr = mapelList[index];
    const swap = mapelList[targetIdx];
    const currOrder = curr.urutan ?? index + 1;
    const swapOrder = swap.urutan ?? targetIdx + 1;
    const finalCurrOrder = currOrder === swapOrder ? targetIdx + 1 : swapOrder;
    const finalSwapOrder = currOrder === swapOrder ? index + 1 : currOrder;
    updateMapel(madrasahId, { ...curr, urutan: finalCurrOrder });
    updateMapel(madrasahId, { ...swap, urutan: finalSwapOrder });
    setMessage({
      type: "success",
      text: `Urutan mata pelajaran "${curr.nama_mapel}" berhasil diperbarui.`,
    });
    refreshData(true);
    onMasterDataUpdated?.();
  };

  const handleResetMapelKurikulum = () => {
    setConfirmState({
      open: true,
      title: `Reset Mapel ${config.jenjang} ke Standar KMA 1503?`,
      description: `Perubahan mapel kustom akan dikembalikan ke daftar baku KMA 1503. Nilai siswa yang tersimpan tetap aman.`,
      confirmLabel: "Ya, Reset ke KMA 1503",
      tone: "warning",
      onConfirm: () => {
        const res = resetMapelToDefault(madrasahId);
        setMessage({ type: res.success ? "success" : "error", text: res.message });
        setConfirmState(null);
        if (res.success) {
          refreshData(true);
          onMasterDataUpdated?.();
        }
      },
    });
  };

  const handleAddEkskul = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addEkskul(madrasahId, {
      nama_ekskul: newEkskulNama,
      pembina: newEkskulPembina,
    });
    setMessage({ type: res.success ? "success" : "error", text: res.message });
    if (res.success) {
      setJustSavedSection("ekskul");
      setNewEkskulNama("");
      setNewEkskulPembina("");
      refreshData(true);
      onMasterDataUpdated?.();
    }
  };

  const handleDeleteEkskul = (eks: Ekskul) => {
    setConfirmState({
      open: true,
      title: `Hapus Ekstrakurikuler "${eks.nama_ekskul}"?`,
      description: `Kegiatan ekstrakurikuler ${eks.nama_ekskul} akan dihapus dari daftar pilihan wali kelas.`,
      confirmLabel: "Ya, Hapus Ekskul",
      tone: "danger",
      onConfirm: () => {
        const res = deleteEkskul(madrasahId, eks.id);
        setMessage({ type: res.success ? "success" : "error", text: res.message });
        setConfirmState(null);
        if (res.success) {
          refreshData(true);
          onMasterDataUpdated?.();
        }
      },
    });
  };

  // ==================== HANDLERS: PERIODE, CONFIG, TTD & BACKUP ====================
  const handleSelectActivePeriod = (periodId: string) => {
    if (onSelectPeriod) {
      onSelectPeriod(periodId);
      setActivePeriodId(periodId);
      const target = periods.find(p => p.id === periodId);
      setMessage({
        type: "success",
        text: target ? `Periode aktif diubah ke ${target.label}!` : "Periode aktif diperbarui!",
      });
      if (target) {
        invalidateQueryCache(madrasahId);
        setMatriksOverview(getMatriksNilaiMadrasah(madrasahId, target.tahun, target.semester));
        setRefreshTick(prev => prev + 1);
      }
      return;
    }

    const res = setActivePeriod(madrasahId, periodId);
    if (res.success) {
      setActivePeriodId(periodId);
      setMessage({ type: "success", text: res.message });
      const curPer = periods.find(p => p.id === periodId);
      if (curPer) {
        onConfigUpdated({
          ...config,
          tahun_ajaran_aktif: curPer.tahun,
          semester_aktif: curPer.semester,
        });
      }
      refreshData(true);
    } else {
      setMessage({ type: "error", text: res.message });
    }
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfgNamaKamad.trim() || !cfgKotaTgl.trim() || !cfgTglRapor.trim()) {
      setMessage({
        type: "error",
        text: "Nama Kepala Madrasah, Kota / Tempat Rapor, dan Tanggal Cetak Rapor wajib diisi!",
      });
      return;
    }
    const curPer = periods.find(p => p.id === activePeriodId) || effectiveActivePeriod;
    const updated: SchoolConfig = {
      ...config,
      kepala_madrasah: cfgNamaKamad.trim(),
      nip_kepala: cfgNipKamad.trim(),
      tanggal_rapor: cfgTglRapor.trim(),
      kota_tanggal: cfgKotaTgl.trim(),
      tahun_ajaran_aktif: curPer ? curPer.tahun : config.tahun_ajaran_aktif,
      semester_aktif: curPer ? curPer.semester : config.semester_aktif,
    };
    updateSchoolConfig(madrasahId, updated);
    onConfigUpdated(updated);
    setJustSavedSection("config");
    setMessage({
      type: "success",
      text: "Pengaturan madrasah (Kepala Madrasah, Kota, dan Tanggal Cetak Rapor) berhasil disimpan!",
    });
    refreshData(true);
  };

  const handleAddAcademicYear = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearInput || newYearInput < 2024 || newYearInput > 2060) {
      setMessage({ type: "error", text: "Masukkan tahun awal yang valid (2024–2060)!" });
      return;
    }
    const res = addAcademicYear(madrasahId, newYearInput);
    if (res.success) {
      setJustSavedSection("tahun");
      setMessage({ type: "success", text: res.message });
      setPeriods(res.periods);
      onPeriodsUpdated?.(res.periods);
      setNewYearInput(getNextSuggestedStartYear(res.periods));
    } else {
      setMessage({ type: "error", text: res.message });
    }
  };

  const handleUploadKamadTtd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage({ type: "error", text: "File harus berupa gambar (PNG/JPG/WEBP)!" });
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setMessage({ type: "error", text: "Ukuran file tanda tangan maksimal 3MB!" });
      return;
    }
    try {
      const compressedBase64 = await compressSignatureImage(file);
      const updatedCfg = saveKamadTtd(madrasahId, compressedBase64);
      setKamadTtdBase64(compressedBase64);
      onConfigUpdated(updatedCfg);
      setMessage({
        type: "success",
        text: `Tanda tangan digital Kepala ${config.jenjang} berhasil dikompres & disimpan!`,
      });
    } catch (err: any) {
      setMessage({
        type: "error",
        text: "Gagal menyimpan tanda tangan (cek ukuran file atau kuota penyimpanan): " + (err?.message || ""),
      });
    }
  };

  const handleRemoveKamadTtd = () => {
    setConfirmState({
      open: true,
      title: `Hapus Tanda Tangan Kepala ${config.jenjang}?`,
      description: `Tanda tangan digital yang tersimpan akan dihapus dari pratinjau cetak rapor sampai Anda mengunggah yang baru.`,
      confirmLabel: "Hapus Tanda Tangan",
      tone: "danger",
      onConfirm: () => {
        setKamadTtdBase64("");
        const updatedCfg = saveKamadTtd(madrasahId, "");
        onConfigUpdated(updatedCfg);
        setMessage({ type: "success", text: `Tanda tangan Kepala ${config.jenjang} berhasil dihapus.` });
        setConfirmState(null);
      },
    });
  };

  const handleSaveTenggat = (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof window !== "undefined") {
      if (cfgTenggatDate) {
        localStorage.setItem(`rapor_tenggat_${madrasahId}`, cfgTenggatDate);
      } else {
        localStorage.removeItem(`rapor_tenggat_${madrasahId}`);
      }
    }
    setJustSavedSection("tenggat");
    setMessage({
      type: "success",
      text: cfgTenggatDate
        ? `Tenggat pengisian nilai ${config.jenjang} ditetapkan ke ${cfgTenggatDate}.`
        : `Tenggat pengisian nilai ${config.jenjang} dikosongkan.`,
    });
  };

  const handleExportBackupJson = () => {
    try {
      const backup = exportMadrasahBackup(madrasahId);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `BACKUP_RAPOR_${madrasahId.toUpperCase()}_${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setMessage({ type: "success", text: `Backup JSON ${config.jenjang} berhasil diunduh!` });
    } catch (err: any) {
      setMessage({ type: "error", text: "Gagal membuat file backup: " + err.message });
    }
  };

  const handleImportBackupJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || "{}"));
        setRestoreBackupState({ step: 1, fileName: file.name, parsed });
      } catch {
        setMessage({
          type: "error",
          text: "File JSON tidak valid atau rusak. Pastikan Anda memilih file hasil ekspor Backup JSON Rapor Nusa.",
        });
      }
    };
    reader.readAsText(file);
  };

  const executeRestoreBackup = () => {
    if (!restoreBackupState) return;
    const res = importMadrasahBackup(madrasahId, restoreBackupState.parsed);
    setRestoreBackupState(null);
    setMessage({ type: res.success ? "success" : "error", text: res.message });
    if (res.success) {
      refreshData(true);
      onMasterDataUpdated?.();
    }
  };

  const handleClearLogs = () => {
    setConfirmState({
      open: true,
      title: "Bersihkan Seluruh Riwayat Login?",
      description: `Semua ${loginLogs.length} catatan aktivitas login di ${config.jenjang} akan dihapus secara permanen.`,
      confirmLabel: "Ya, Bersihkan Log",
      tone: "danger",
      onConfirm: () => {
        clearLoginLogs(madrasahId);
        setLoginLogs([]);
        setLogsPage(1);
        setMessage({ type: "success", text: "Riwayat log login berhasil dibersihkan." });
        setConfirmState(null);
      },
    });
  };

  const handleDownloadBulkLegger = async () => {
    setIsDownloadingBulk(true);
    try {
      await downloadBulkLeggerExcel(
        madrasahId,
        effectiveActivePeriod.tahun,
        effectiveActivePeriod.semester,
        sortedKelas,
        config
      );
      setMessage({
        type: "success",
        text: `Berhasil mengunduh seluruh leger nilai ${config.jenjang} (${sortedKelas.length} kelas) dalam file Excel multi-sheet (.xlsx)!`,
      });
    } catch (err: any) {
      setMessage({ type: "error", text: "Gagal mendownload backup seluruh leger: " + err.message });
    } finally {
      setIsDownloadingBulk(false);
    }
  };

  const handleDownloadJurnalGuru = async () => {
    if (isDownloadingJurnal) return;
    if (allSiswa.length === 0) {
      setMessage({
        type: "error",
        text: `Belum ada data siswa aktif di ${config.nama_madrasah} untuk dimasukkan ke Jurnal Guru.`,
      });
      return;
    }
    setIsDownloadingJurnal(true);
    try {
      const res = await downloadJurnalGuruExcel({
        config,
        siswa: allSiswa,
        classes: sortedKelas,
        tahun: effectiveActivePeriod.tahun,
        semester: effectiveActivePeriod.semester,
      });
      setMessage({
        type: "success",
        text: `Berhasil mengunduh ${res.fileName} (${res.classCount} kelas • ${res.studentCount} siswa aktif • 5 sheet siap cetak).`,
      });
    } catch (err: any) {
      setMessage({
        type: "error",
        text: "Gagal membuat file Jurnal Guru: " + (err?.message || String(err)),
      });
    } finally {
      setIsDownloadingJurnal(false);
    }
  };

  // ==================== FILTERING & PAGINATION ====================
  const homeroomTeacherMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const h of homerooms) {
      if (h.wali_guru_id && h.wali_guru_nama) {
        const list = map.get(h.wali_guru_id) || [];
        list.push(h.kelas);
        map.set(h.wali_guru_id, list);
      }
    }
    return map;
  }, [homerooms]);

  const unplottedSlotsCount = useMemo(() => {
    const totalSlots = sortedKelas.length * mapelList.length;
    if (totalSlots === 0) return 0;
    const plottedKeys = new Set(
      assignments.map(a => `${a.kelas.trim().toUpperCase()}__${a.kode_mapel.trim().toUpperCase()}`)
    );
    return Math.max(0, totalSlots - plottedKeys.size);
  }, [sortedKelas.length, mapelList.length, assignments]);

  const filteredWaliTeachers = useMemo(() => {
    const q = waliTeacherSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      t =>
        t.nama_user.toLowerCase().includes(q) ||
        normalizeUsername(t.username).includes(q)
    );
  }, [teachers, waliTeacherSearch]);

  const filteredWaliKelas = useMemo(() => {
    const q = waliKelasSearch.trim().toLowerCase();
    if (!q) return sortedKelas;
    return sortedKelas.filter(k => {
      const h = homerooms.find(item => item.kelas === k);
      return (
        k.toLowerCase().includes(q) ||
        (h?.wali_guru_nama && h.wali_guru_nama.toLowerCase().includes(q))
      );
    });
  }, [sortedKelas, homerooms, waliKelasSearch]);

  const effectiveHasilKelas = useMemo(() => {
    if (hasilSelectedKelas && sortedKelas.includes(hasilSelectedKelas)) return hasilSelectedKelas;
    return sortedKelas[0] || "";
  }, [hasilSelectedKelas, sortedKelas]);

  const filteredTeachers = useMemo(() => {
    let list = teachers;
    if (teacherRoleFilter === "wali") {
      list = list.filter(t => (homeroomTeacherMap.get(t.id)?.length || 0) > 0);
    } else if (teacherRoleFilter === "mapel") {
      list = list.filter(t => (homeroomTeacherMap.get(t.id)?.length || 0) === 0);
    }
    if (teacherStatusFilter === "connected") {
      list = list.filter(t => teacherOverviewMap.get(t.id)?.is_connected);
    } else if (teacherStatusFilter === "unconnected") {
      list = list.filter(t => !teacherOverviewMap.get(t.id)?.is_connected);
    }
    const q = searchTeacher.trim().toLowerCase();
    const qNoAt = normalizeUsername(q);
    if (!q) return list;
    return list.filter(
      t =>
        t.nama_user.toLowerCase().includes(q) ||
        normalizeUsername(t.username).includes(qNoAt || q) ||
        (t.nip && t.nip.toLowerCase().includes(q)) ||
        (t.email && t.email.toLowerCase().includes(q)) ||
        (t.no_wa && t.no_wa.toLowerCase().includes(q))
    );
  }, [teachers, searchTeacher, teacherRoleFilter, teacherStatusFilter, homeroomTeacherMap, teacherOverviewMap]);

  const totalTeacherPages = Math.ceil(filteredTeachers.length / TEACHERS_PER_PAGE) || 1;
  const paginatedTeachers = useMemo(() => {
    const safePage = Math.min(teacherPage, totalTeacherPages);
    const start = (safePage - 1) * TEACHERS_PER_PAGE;
    return filteredTeachers.slice(start, start + TEACHERS_PER_PAGE);
  }, [filteredTeachers, teacherPage, totalTeacherPages]);

  const plottingClassStats = useMemo(() => {
    const plottedSet = new Set(
      assignments.map(a => `${a.kelas.trim().toUpperCase()}__${a.kode_mapel.trim().toUpperCase()}`)
    );
    return sortedKelas.map(kelas => {
      const kKey = kelas.trim().toUpperCase();
      const missingMapels = mapelList.filter(
        m => !plottedSet.has(`${kKey}__${m.kode_mapel.trim().toUpperCase()}`)
      );
      const total = mapelList.length;
      const filled = Math.max(0, total - missingMapels.length);
      const missing = missingMapels.length;
      const pct = total > 0 ? Math.round((filled / total) * 100) : 0;
      return { kelas, total, filled, missing, pct, missingMapels };
    });
  }, [sortedKelas, mapelList, assignments]);

  const filteredPlottingClassStats = useMemo(() => {
    let list = plottingClassStats;
    if (plotFilterKelas !== "all") {
      list = list.filter(item => item.kelas.trim().toUpperCase() === plotFilterKelas.trim().toUpperCase());
    }
    const q = plotSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        item =>
          item.kelas.toLowerCase().includes(q) ||
          item.missingMapels.some(
            m => m.nama_mapel.toLowerCase().includes(q) || m.kode_mapel.toLowerCase().includes(q)
          )
      );
    }
    const copy = [...list];
    if (plotClassSort === "missing_desc") {
      copy.sort((a, b) => b.missing - a.missing || a.kelas.localeCompare(b.kelas, "id", { numeric: true }));
    } else if (plotClassSort === "filled_desc") {
      copy.sort((a, b) => b.pct - a.pct || a.kelas.localeCompare(b.kelas, "id", { numeric: true }));
    } else {
      copy.sort((a, b) => a.kelas.localeCompare(b.kelas, "id", { numeric: true }));
    }
    return copy;
  }, [plottingClassStats, plotFilterKelas, plotSearch, plotClassSort]);

  const incompletePlotClassesCount = useMemo(
    () => plottingClassStats.filter(c => c.missing > 0).length,
    [plottingClassStats]
  );

  const filteredAssignments = useMemo(() => {
    let list = assignments;
    if (plotFilterKelas !== "all") {
      list = list.filter(a => a.kelas.trim().toUpperCase() === plotFilterKelas.trim().toUpperCase());
    }
    const q = plotSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        a =>
          a.guru_nama.toLowerCase().includes(q) ||
          a.nama_mapel.toLowerCase().includes(q) ||
          a.kode_mapel.toLowerCase().includes(q) ||
          a.kelas.toLowerCase().includes(q)
      );
    }
    const copy = [...list];
    if (plotSortBy === "kelas_asc") {
      copy.sort((a, b) => a.kelas.localeCompare(b.kelas, "id", { numeric: true }) || a.nama_mapel.localeCompare(b.nama_mapel, "id"));
    } else if (plotSortBy === "kelas_desc") {
      copy.sort((a, b) => b.kelas.localeCompare(a.kelas, "id", { numeric: true }) || a.nama_mapel.localeCompare(b.nama_mapel, "id"));
    } else if (plotSortBy === "mapel_asc") {
      copy.sort((a, b) => a.nama_mapel.localeCompare(b.nama_mapel, "id") || a.kelas.localeCompare(b.kelas, "id", { numeric: true }));
    } else if (plotSortBy === "guru_asc") {
      copy.sort((a, b) => a.guru_nama.localeCompare(b.guru_nama, "id") || a.kelas.localeCompare(b.kelas, "id", { numeric: true }));
    }
    return copy;
  }, [assignments, plotFilterKelas, plotSearch, plotSortBy]);

  const filteredSiswaList = useMemo(() => {
    let list = allSiswa;
    if (filterSiswaKelas !== "all") {
      list = list.filter(s => s.kelas.trim().toUpperCase() === filterSiswaKelas.trim().toUpperCase());
    }
    const q = searchSiswaQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        s =>
          s.nama_siswa.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          (s.nisn && s.nisn.toLowerCase().includes(q)) ||
          s.kelas.toLowerCase().includes(q)
      );
    }
    return list;
  }, [allSiswa, filterSiswaKelas, searchSiswaQuery]);

  const totalSiswaPages = Math.ceil(filteredSiswaList.length / SISWA_PER_PAGE) || 1;
  const paginatedSiswa = useMemo(() => {
    const safePage = Math.min(siswaPage, totalSiswaPages);
    const start = (safePage - 1) * SISWA_PER_PAGE;
    return filteredSiswaList.slice(start, start + SISWA_PER_PAGE);
  }, [filteredSiswaList, siswaPage, totalSiswaPages]);

  // Filter Visualisasi menggunakan getTingkatFromKelas (presisi VII vs VIII vs IX, X vs XI vs XII)
  const filteredVisKelas = useMemo(() => {
    if (!matriksOverview) return [];
    let list = matriksOverview.list_kelas;

    if (visFilterStatus !== "all") {
      list = list.filter(k => k.status_kelas === visFilterStatus);
    }

    if (visFilterTingkat !== "all") {
      const targetGrade = Number(visFilterTingkat);
      list = list.filter(k => getTingkatFromKelas(k.kelas) === targetGrade);
    }

    const q = visSearchKelas.trim().toLowerCase();
    if (q) {
      list = list.filter(k => k.kelas.toLowerCase().includes(q));
    }

    return list;
  }, [matriksOverview, visFilterStatus, visFilterTingkat, visSearchKelas]);

  const filteredLogs = useMemo(() => {
    let list = loginLogs;
    if (logFilterRole !== "all") {
      list = list.filter(l => l.role === logFilterRole);
    }
    if (logFilterStatus !== "all") {
      list = list.filter(l => l.status === logFilterStatus);
    }
    if (logFilterDate) {
      const [yyyy, mm, dd] = logFilterDate.split("-");
      const idVariants = [
        logFilterDate,
        `${dd}/${mm}/${yyyy}`,
        `${dd}-${mm}-${yyyy}`,
        `${Number(dd)}/${Number(mm)}/${yyyy}`,
      ];
      list = list.filter(l => idVariants.some(v => l.timestamp.includes(v)));
    }
    const q = logSearchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        l =>
          l.nama_user.toLowerCase().includes(q) ||
          l.username.toLowerCase().includes(q) ||
          l.browser_device.toLowerCase().includes(q) ||
          l.timestamp.toLowerCase().includes(q)
      );
    }
    return list;
  }, [loginLogs, logFilterRole, logFilterStatus, logFilterDate, logSearchQuery]);

  const totalLogPages = Math.ceil(filteredLogs.length / LOGS_PER_PAGE) || 1;
  const paginatedLogs = useMemo(() => {
    const safePage = Math.min(logsPage, totalLogPages);
    const start = (safePage - 1) * LOGS_PER_PAGE;
    return filteredLogs.slice(start, start + LOGS_PER_PAGE);
  }, [filteredLogs, logsPage, totalLogPages]);

  // Cakupan ID Siswa RDM terenkripsi per rombel (live untuk badge sidebar & panel Sinkron RDM)
  const rdmCoverage = useMemo(() => {
    // rdmIdVersion memicu hitung ulang setelah impor massal
    void rdmIdVersion;
    const rdmMap = getRdmIdMapByMadrasah(madrasahId);
    const hasId = (s: Siswa) => {
      const nis = (s.nis || "").trim();
      const nisn = (s.nisn || "").trim();
      return Boolean((s.rdm_id || "").trim() || rdmMap[nis] || rdmMap[nisn]);
    };
    const total = allSiswa.length;
    const mapped = allSiswa.filter(hasId).length;
    const missing = Math.max(0, total - mapped);
    const pct = total > 0 ? Math.round((mapped / total) * 100) : 0;

    const byClass = sortedKelas.map((kelas) => {
      const students = allSiswa.filter((s) => isSameKelas(s.kelas, kelas));
      const classTotal = students.length;
      const classMapped = students.filter(hasId).length;
      const classMissing = Math.max(0, classTotal - classMapped);
      const classPct = classTotal > 0 ? Math.round((classMapped / classTotal) * 100) : 0;
      return {
        kelas,
        total: classTotal,
        mapped: classMapped,
        missing: classMissing,
        pct: classPct,
      };
    });
    const completedClasses = byClass.filter((c) => c.total > 0 && c.missing === 0).length;

    return { total, mapped, missing, pct, byClass, completedClasses };
  }, [madrasahId, allSiswa, sortedKelas, rdmIdVersion]);

  const siswaStatusCounts = useMemo(() => {
    void kesiswaanRefreshTick;
    void allSiswa.length;
    return getSiswaStatusCounts(madrasahId);
  }, [madrasahId, kesiswaanRefreshTick, allSiswa.length]);

  // Grouping Hierarki Sidebar Operator/Admin (Persiapan, Kesiswaan, Pemantauan, Hasil, Sistem)
  const adminSidebarGroups: SidebarGroup[] = useMemo(() => [
    {
      title: "Persiapan",
      items: [
        {
          id: "guru",
          label: "Guru & Akun",
          icon: Users,
          badge: teachers.length,
          badgeKind: "count",
          badgeTone: "neutral",
          dotTone: teachers.length === 0 ? "amber" : undefined,
          isActive: activeTab === "guru",
          onClick: () => setActiveTab("guru"),
        },
        {
          id: "kurikulum",
          label: "Mapel & Ekskul",
          icon: Layers,
          badge: mapelList.length,
          badgeKind: "count",
          badgeTone: "neutral",
          isActive: activeTab === "kurikulum",
          onClick: () => setActiveTab("kurikulum"),
        },
        {
          id: "plotting",
          label: "Plotting Mengajar",
          icon: ClipboardList,
          badge: assignments.length,
          badgeKind: "count",
          badgeTone: assignments.length === 0 ? "warning" : "neutral",
          dotTone: assignments.length === 0 ? "amber" : undefined,
          isActive: activeTab === "plotting",
          onClick: () => setActiveTab("plotting"),
        },
        {
          id: "wali",
          label: "Wali Kelas",
          icon: UserCheck,
          badge: `${homerooms.length}/${sortedKelas.length}`,
          badgeKind: homerooms.length < sortedKelas.length ? "status" : "count",
          badgeTone: homerooms.length < sortedKelas.length ? "warning" : "neutral",
          dotTone: homerooms.length < sortedKelas.length ? "amber" : undefined,
          isActive: activeTab === "wali",
          onClick: () => setActiveTab("wali"),
        },
      ],
    },
    {
      title: "Kesiswaan",
      items: [
        {
          id: "siswa",
          label: "Database Siswa",
          icon: GraduationCap,
          badge: siswaStatusCounts.aktif,
          badgeKind: "count",
          badgeTone: "neutral",
          dotTone: siswaStatusCounts.aktif === 0 ? "amber" : undefined,
          isActive: activeTab === "siswa",
          onClick: () => setActiveTab("siswa"),
        },
        {
          id: "riwayat",
          label: "Riwayat Siswa",
          icon: History,
          isActive: activeTab === "riwayat",
          onClick: () => setActiveTab("riwayat"),
        },
        {
          id: "pindah",
          label: "Pindah Kelas",
          icon: ArrowLeftRight,
          isActive: activeTab === "pindah",
          onClick: () => setActiveTab("pindah"),
        },
        {
          id: "naik",
          label: "Naik Kelas",
          icon: ArrowUpCircle,
          isActive: activeTab === "naik",
          onClick: () => setActiveTab("naik"),
        },
        {
          id: "alumni",
          label: "Data Alumni",
          icon: Award,
          badge: siswaStatusCounts.lulus > 0 ? siswaStatusCounts.lulus : undefined,
          badgeKind: "count",
          badgeTone: "neutral",
          isActive: activeTab === "alumni",
          onClick: () => setActiveTab("alumni"),
        },
        {
          id: "restore",
          label: "Mutasi & Restore",
          icon: RotateCcw,
          badge:
            siswaStatusCounts.mutasi_keluar + siswaStatusCounts.terhapus > 0
              ? siswaStatusCounts.mutasi_keluar + siswaStatusCounts.terhapus
              : undefined,
          badgeKind: "count",
          badgeTone: "neutral",
          isActive: activeTab === "restore",
          onClick: () => setActiveTab("restore"),
        },
      ],
    },
    {
      title: "Pemantauan",
      items: [
        {
          id: "visualisasi",
          label: "Dashboard Nilai",
          icon: BarChart3,
          badge: `${matriksOverview?.rata_rata_persen || 0}%`,
          badgeKind: "status",
          badgeTone: (matriksOverview?.rata_rata_persen || 0) >= 100 ? "success" : "neutral",
          isActive: activeTab === "visualisasi",
          onClick: () => setActiveTab("visualisasi"),
        },
        {
          id: "pembobotan",
          label: "Pembobotan & Rumus",
          icon: Sliders,
          badge: bobotAuditSummary.invalid > 0 ? `${bobotAuditSummary.invalid} Cek` : bobotAuditSummary.total,
          badgeKind: bobotAuditSummary.invalid > 0 ? "status" : "count",
          badgeTone: bobotAuditSummary.invalid > 0 ? "danger" : "neutral",
          dotTone: bobotAuditSummary.invalid > 0 ? "danger" : undefined,
          isActive: activeTab === "pembobotan",
          onClick: () => setActiveTab("pembobotan"),
        },
      ],
    },
    {
      title: "Hasil",
      items: [
        {
          id: "hasil",
          label: "Hasil & Cetak",
          icon: Printer,
          description: "Leger, Rapor, Akun",
          isActive: activeTab === "hasil",
          onClick: () => setActiveTab("hasil"),
        },
        {
          id: "download-jurnal-guru",
          label: isDownloadingJurnal ? "Menyiapkan Jurnal..." : "Download Jurnal Guru",
          icon: FileSpreadsheet,
          badge: isDownloadingJurnal ? "..." : `${sortedKelas.length} Kls`,
          badgeKind: "count",
          badgeTone: "neutral",
          description: "5 sheet siap cetak (.xlsx)",
          onClick: () => {
            void handleDownloadJurnalGuru();
          },
        },
      ],
    },
    {
      title: "Sistem",
      items: [
        {
          id: "pengaturan",
          label: "Pengaturan & Backup",
          icon: Settings,
          isActive: activeTab === "pengaturan",
          onClick: () => setActiveTab("pengaturan"),
        },
        {
          id: "integrasi",
          label: "Sinkron RDM",
          icon: RefreshCw,
          badge: `${rdmCoverage.pct}%`,
          badgeKind: "status",
          badgeTone:
            rdmCoverage.pct >= 100 && rdmCoverage.total > 0
              ? "success"
              : rdmCoverage.mapped > 0
              ? "warning"
              : "neutral",
          dotTone: rdmCoverage.total > 0 && rdmCoverage.missing > 0 ? "amber" : undefined,
          isActive: activeTab === "integrasi",
          onClick: () => setActiveTab("integrasi"),
        },
        {
          id: "logs",
          label: "Riwayat Login",
          icon: Shield,
          badge: loginLogs.length,
          badgeKind: "count",
          badgeTone: "neutral",
          isActive: activeTab === "logs",
          onClick: () => setActiveTab("logs"),
        },
      ],
    },
  ], [activeTab, matriksOverview, bobotAuditSummary.invalid, bobotAuditSummary.total, loginLogs.length, teachers.length, assignments.length, homerooms.length, sortedKelas.length, siswaStatusCounts, mapelList.length, rdmCoverage, isDownloadingJurnal]);

  const activeBreadcrumbMeta = useMemo(() => {
    const map: Record<AdminTab, { group: string; label: string }> = {
      visualisasi: { group: "Pemantauan", label: "Dashboard Nilai" },
      pembobotan: { group: "Pemantauan", label: "Pembobotan & Rumus" },
      hasil: { group: "Hasil", label: "Hasil & Cetak" },
      siswa: { group: "Kesiswaan", label: "Database Siswa" },
      riwayat: { group: "Kesiswaan", label: "Riwayat Siswa" },
      pindah: { group: "Kesiswaan", label: "Pindah Kelas" },
      naik: { group: "Kesiswaan", label: "Naik Kelas" },
      alumni: { group: "Kesiswaan", label: "Data Alumni" },
      restore: { group: "Kesiswaan", label: "Mutasi & Restore" },
      guru: { group: "Persiapan", label: "Guru & Akun" },
      kurikulum: { group: "Persiapan", label: "Mapel & Ekskul" },
      plotting: { group: "Persiapan", label: "Plotting Mengajar" },
      wali: { group: "Persiapan", label: "Wali Kelas" },
      pengaturan: { group: "Sistem", label: "Pengaturan & Backup" },
      integrasi: { group: "Sistem", label: "Sinkron RDM" },
      logs: { group: "Sistem", label: "Riwayat Login" },
    };
    return map[activeTab];
  }, [activeTab]);

  return (
    <div className="flex w-full min-h-[calc(100vh-4rem)] bg-[var(--mcm-bg)]">
      {/* SIDEBAR OPERATOR MADRASAH */}
      <DashboardSidebar
        roleTitle="OPERATOR MADRASAH"
        config={config}
        currentUser={currentUser || {
          id: "admin",
          madrasah_id: madrasahId,
          nama_user: "Operator Madrasah",
          username: "admin",
          role: "admin",
        }}
        groups={adminSidebarGroups}
        isMobileOpen={Boolean(isMobileSidebarOpen)}
        onCloseMobile={onCloseMobileSidebar || (() => {})}
        activePeriodLabel={effectiveActivePeriod.label}
      />

      {/* WORKSPACE AREA ADMIN */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 overflow-x-hidden">
        {/* Top Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--mcm-border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Breadcrumb
              items={[
                { label: config.jenjang, onClick: () => setActiveTab("visualisasi") },
                { label: activeBreadcrumbMeta.group },
                { label: activeBreadcrumbMeta.label },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenGuruAudit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onOpenGuruAudit}
                leftIcon={<GraduationCap className="w-4 h-4" />}
              >
                Ruang Guru
              </Button>
            )}
            {onOpenWaliAudit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onOpenWaliAudit}
                leftIcon={<UserCheck className="w-4 h-4" />}
              >
                Ruang Wali
              </Button>
            )}
          </div>
        </div>

        {/* Floating Viewport Toast Notifikasi Aksi Admin (selalu terlihat di mana pun posisi scroll / modal) */}
        {message && (
          <div
            key={message.id}
            role="region"
            aria-live="polite"
            aria-label="Notifikasi aksi admin"
            className="fixed bottom-5 right-4 sm:right-6 z-[70] w-[min(25rem,calc(100vw-2rem))] no-print animate-in fade-in slide-in-from-bottom-2 duration-200"
          >
            <Toast
              tone={message.type === "success" ? "success" : "danger"}
              title={message.type === "success" ? "Tersimpan" : "Perlu Perhatian"}
              description={message.text}
              onClose={() => setMessage(null)}
              className="shadow-[var(--mcm-shadow-lg)] ring-1 ring-black/10 dark:ring-white/15"
            />
          </div>
        )}

      {/* ================= TAB 1: DASHBOARD NILAI (AdminDashboardNilai) ================= */}
      {activeTab === "visualisasi" && (
        <AdminDashboardNilai
          madrasahId={madrasahId}
          config={config}
          matriksOverview={matriksOverview}
          sortedKelas={sortedKelas}
          mapelList={mapelList}
          homerooms={homerooms}
          assignments={assignments}
          allSiswa={allSiswa}
          activePeriodLabel={effectiveActivePeriod.label}
          currentUserId={currentUser?.id}
          effectiveMapelHeaders={effectiveMapelHeaders}
          teachers={teachers}
          isDownloadingBulk={isDownloadingBulk}
          deadlineDate={cfgTenggatDate || undefined}
          onDownloadBulkLegger={handleDownloadBulkLegger}
          onNavigateTab={(tab: AdminTab) => setActiveTab(tab)}
          onRefresh={() => refreshData(true)}
          onOpenLegger={onOpenLegger}
          onOpenCetakRapor={onOpenCetakRapor}
        />
      )}

      {/* ================= TAB HASIL & CETAK (LEGER, RAPOR, AKUN) ================= */}
      {activeTab === "hasil" && (() => {
        const kelasObj = matriksOverview?.list_kelas.find(k => k.kelas === effectiveHasilKelas);
        const waliObj = homerooms.find(h => h.kelas === effectiveHasilKelas);
        const siswaCount = allSiswa.filter(s => isSameKelas(s.kelas, effectiveHasilKelas)).length;
        const pct = kelasObj?.persen_progres ?? 0;
        const incompleteMapels = kelasObj?.details.filter(m => m.status !== "lengkap") || [];
        return (
          <div className="space-y-5">
            <Card variant="default">
              <CardHeader
                title="Hasil & Cetak Dokumen Madrasah"
                description={`Alur terpadu untuk memeriksa kelengkapan nilai, pratinjau, dan mengunduh Leger, Rapor, serta Daftar Akun Guru (${effectiveActivePeriod.label}).`}
                action={
                  <Badge kind="status" tone={pct >= 100 ? "success" : pct > 0 ? "warning" : "neutral"}>
                    {effectiveHasilKelas ? `Kelas ${effectiveHasilKelas}: ${pct}%` : "Belum ada rombel"}
                  </Badge>
                }
              />

              <div className="mt-4 pt-4 border-t border-[var(--mcm-border)] grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <FormField id="hasil-pilih-kelas" label="1. Pilih Kelas / Rombel">
                  <select
                    id="hasil-pilih-kelas"
                    value={effectiveHasilKelas}
                    onChange={e => setHasilSelectedKelas(e.target.value)}
                    className={getFormInputClass(false)}
                  >
                    {sortedKelas.map(k => {
                      const kProg = matriksOverview?.list_kelas.find(item => item.kelas === k);
                      return (
                        <option key={k} value={k}>
                          Kelas {k} ({kProg?.persen_progres ?? 0}% selesai)
                        </option>
                      );
                    })}
                  </select>
                </FormField>

                <div className="space-y-1.5">
                  <span className="block text-[14px] font-medium text-[var(--mcm-text)]">
                    2. Pilih Jenis Dokumen
                  </span>
                  <Tabs
                    ariaLabel="Pilih jenis dokumen hasil"
                    activeId={hasilDocTab}
                    onChange={id => setHasilDocTab(id as "leger" | "rapor" | "akun" | "jurnal")}
                    items={[
                      { id: "leger", label: "Leger Nilai", icon: <FileSpreadsheet className="w-4 h-4" /> },
                      { id: "rapor", label: "Rapor Siswa", icon: <FileText className="w-4 h-4" /> },
                      { id: "akun", label: "Akun Guru", icon: <Users className="w-4 h-4" />, badge: teachers.length },
                      { id: "jurnal", label: "Jurnal Guru", icon: <BookOpen className="w-4 h-4" /> },
                    ]}
                  />
                </div>
              </div>
            </Card>

            {hasilDocTab !== "akun" && hasilDocTab !== "jurnal" && effectiveHasilKelas && (pct < 100 || !waliObj?.wali_guru_nama) && (
              <Toast
                tone="warning"
                title={`Nilai Kelas ${effectiveHasilKelas} Belum Lengkap (${pct}%)`}
                description={
                  !waliObj?.wali_guru_nama
                    ? `Wali kelas belum ditetapkan dan ${incompleteMapels.length} mata pelajaran belum tuntas diisi. Lengkapi terlebih dahulu agar hasil Leger dan Rapor akurat.`
                    : `Masih terdapat ${incompleteMapels.length} mata pelajaran yang belum tuntas diisi. Anda tetap dapat melihat pratinjau sementara.`
                }
                action={
                  <div className="flex flex-wrap gap-2">
                    {!waliObj?.wali_guru_nama && (
                      <Button variant="secondary" size="sm" onClick={() => setActiveTab("wali")}>
                        Tetapkan Wali Kelas
                      </Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setActiveTab("visualisasi")}>
                      Lihat Progres Nilai
                    </Button>
                  </div>
                }
              />
            )}

            {hasilDocTab === "leger" && (
              <Card variant="featured" className="space-y-4">
                <CardHeader
                  title={`Pratinjau & Unduh Leger — Kelas ${effectiveHasilKelas || "-"}`}
                  description="Rekapitulasi nilai seluruh mata pelajaran per rombel atau unduh seluruh kelas sekaligus dalam format Excel (.xlsx)."
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Wali Kelas</span>
                    <span className="text-[14px] font-semibold text-[var(--mcm-text)]">
                      {waliObj?.wali_guru_nama || "Belum ditetapkan"}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Jumlah Peserta Didik</span>
                    <span className="text-[14px] font-semibold text-[var(--mcm-text)] tabular-nums">
                      {siswaCount} Siswa
                    </span>
                  </div>
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <ProgressBar
                      value={pct}
                      label="Kelengkapan Mapel"
                      detail={`${kelasObj?.mapel_lengkap ?? 0}/${kelasObj?.total_mapel ?? mapelList.length}`}
                      tone={pct >= 100 ? "success" : pct > 0 ? "warning" : "neutral"}
                    />
                  </div>
                </div>

                {incompleteMapels.length > 0 && (
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] border border-[var(--mcm-cream-border)] space-y-2">
                    <p className="text-[13px] font-semibold text-[var(--mcm-text)]">
                      Mapel belum lengkap di Kelas {effectiveHasilKelas} ({incompleteMapels.length}):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {incompleteMapels.slice(0, 12).map(m => {
                        const mPct = m.total_siswa > 0 ? Math.round((m.siswa_ternilai / m.total_siswa) * 100) : 0;
                        return (
                          <Badge key={m.kode_mapel} tone="warning" kind="status">
                            {m.kode_mapel} ({mPct}%)
                          </Badge>
                        );
                      })}
                      {incompleteMapels.length > 12 && (
                        <Badge tone="neutral" kind="count">
                          +{incompleteMapels.length - 12} lainnya
                        </Badge>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--mcm-border)]">
                  {onOpenLegger && effectiveHasilKelas && (
                    <Button
                      variant="primary"
                      onClick={() => onOpenLegger(effectiveHasilKelas)}
                      leftIcon={<Eye className="w-4 h-4" />}
                    >
                      Buka Pratinjau Leger Kelas {effectiveHasilKelas}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    loading={isDownloadingBulk}
                    onClick={handleDownloadBulkLegger}
                    leftIcon={<FileSpreadsheet className="w-4 h-4" />}
                  >
                    Unduh Seluruh Leger ({sortedKelas.length} Kelas .xlsx)
                  </Button>
                </div>
              </Card>
            )}

            {hasilDocTab === "rapor" && (
              <Card variant="featured" className="space-y-4">
                <CardHeader
                  title={`Pratinjau & Cetak Rapor — Kelas ${effectiveHasilKelas || "-"}`}
                  description="Cetak rapor resmi per siswa atau seluruh rombel sesuai format KMA 1503."
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Tanggal Cetak Rapor</span>
                    <span className="text-[14px] font-semibold text-[var(--mcm-text)]">
                      {config.kota_tanggal || "Blitar"}, {config.tanggal_rapor || "-"}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Kepala Madrasah</span>
                    <span className="text-[14px] font-semibold text-[var(--mcm-text)] truncate block">
                      {config.kepala_madrasah}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Tanda Tangan Digital</span>
                    <Badge kind="status" tone={kamadTtdBase64 ? "success" : "warning"}>
                      {kamadTtdBase64 ? "Tersedia" : "Belum Diunggah"}
                    </Badge>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--mcm-border)]">
                  {onOpenCetakRapor && effectiveHasilKelas ? (
                    <Button
                      variant="primary"
                      onClick={() => onOpenCetakRapor(effectiveHasilKelas)}
                      leftIcon={<Printer className="w-4 h-4" />}
                    >
                      Buka Pratinjau & Cetak Rapor Kelas {effectiveHasilKelas}
                    </Button>
                  ) : (
                    <EmptyState
                      title="Belum Ada Rombel Tersedia"
                      description="Tambahkan data siswa terlebih dahulu agar rombel muncul untuk pencetakan rapor."
                    />
                  )}
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setActiveTab("pengaturan");
                      setPengaturanSubTab("umum");
                    }}
                  >
                    Ubah Tanggal Cetak &amp; TTD
                  </Button>
                </div>
              </Card>
            )}

            {hasilDocTab === "akun" && (
              <Card variant="featured" className="space-y-4">
                <CardHeader
                  title="Daftar Akun Guru (PDF A4)"
                  description={`Cetak atau unduh kredensial login resmi untuk ${teachers.length} pendidik di ${config.nama_madrasah}.`}
                />
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--mcm-border)]">
                  <Button
                    variant="primary"
                    onClick={() => setIsCetakGuruModalOpen(true)}
                    leftIcon={<Printer className="w-4 h-4" />}
                  >
                    Pratinjau & Unduh Akun Guru (PDF A4)
                  </Button>
                  <Button variant="secondary" onClick={() => setActiveTab("guru")}>
                    Kelola Akun Guru
                  </Button>
                </div>
              </Card>
            )}

            {hasilDocTab === "jurnal" && (
              <Card variant="featured" className="space-y-4">
                <CardHeader
                  title={`Jurnal Guru & Wali Kelas — ${config.nama_madrasah}`}
                  description={`File Excel siap cetak berisi 5 sheet lengkap yang otomatis terisi data siswa aktif ${config.jenjang} (urut A–Z per kelas) untuk ${effectiveActivePeriod.label}.`}
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Total Rombel Aktif</span>
                    <span className="text-[14px] font-semibold text-[var(--mcm-text)] tabular-nums">
                      {sortedKelas.length} Kelas
                    </span>
                  </div>
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Total Siswa Aktif</span>
                    <span className="text-[14px] font-semibold text-[var(--mcm-text)] tabular-nums">
                      {allSiswa.length} Siswa
                    </span>
                  </div>
                  <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Format & Kertas</span>
                    <span className="text-[14px] font-semibold text-[var(--mcm-text)]">
                      Excel (.xlsx) • F4 / Folio
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] border border-[var(--mcm-cream-border)]">
                  <p className="text-[13px] font-semibold text-[var(--mcm-text)] mb-2">
                    Isi 5 Sheet di dalam Workbook:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[12px] text-[var(--mcm-text-muted)]">
                    <div className="px-2.5 py-1.5 rounded bg-[var(--mcm-surface)] border border-[var(--mcm-border)]">
                      <span className="font-semibold text-[var(--mcm-text)] block">1. Cov. J Guru (UTAMA)</span>
                      Sampul, checklist dokumen & data guru
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-[var(--mcm-surface)] border border-[var(--mcm-border)]">
                      <span className="font-semibold text-[var(--mcm-text)] block">2. J. Mengajar</span>
                      Log pertemuan, materi, evaluasi
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-[var(--mcm-surface)] border border-[var(--mcm-border)]">
                      <span className="font-semibold text-[var(--mcm-text)] block">3. catatan Sikap</span>
                      Catatan perilaku & tindak lanjut
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-[var(--mcm-surface)] border border-[var(--mcm-border)]">
                      <span className="font-semibold text-[var(--mcm-text)] block">4. D.HADIR</span>
                      22 pertemuan, DPL, PC & siswa aktif
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-[var(--mcm-surface)] border border-[var(--mcm-border)]">
                      <span className="font-semibold text-[var(--mcm-text)] block">5. Nilai KD</span>
                      LM 1–4, STS, SAS (rumus ke D.HADIR)
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--mcm-border)]">
                  <Button
                    variant="primary"
                    loading={isDownloadingJurnal}
                    onClick={handleDownloadJurnalGuru}
                    leftIcon={<FileSpreadsheet className="w-4 h-4" />}
                  >
                    Download Jurnal Guru ({config.jenjang} .xlsx)
                  </Button>
                  <span className="text-[12px] text-[var(--mcm-text-muted)]">
                    Bisa juga langsung diunduh dari menu <strong>Download Jurnal Guru</strong> di sidebar kiri.
                  </span>
                </div>
              </Card>
            )}
          </div>
        );
      })()}

      {/* ================= TAB 1B: AUDIT REKAP PEMBOBOTAN & TRANSPARANSI LOGIKA NILAI ================= */}
      {activeTab === "pembobotan" && (
        <div className="space-y-5">
          {/* Header & Ringkasan Audit Pembobotan */}
          <Card variant="default" className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--mcm-border)] pb-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge kind="status" tone="info" hideDefaultIcon>
                    Audit Pembobotan ({config.jenjang})
                  </Badge>
                  <Badge kind="count" tone="neutral">
                    {effectiveActivePeriod.label}
                  </Badge>
                </div>
                <h4 className="text-[16px] font-semibold text-[var(--mcm-text)] flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-[var(--mcm-primary)]" />
                  <span>Rekap Pembobotan Guru Mapel &amp; Transparansi Rumus Nilai</span>
                </h4>
                <p className="text-[13px] text-[var(--mcm-text-muted)]">
                  Periksa komposisi bobot (Formatif / STS / SAS) setiap kelas &amp; mapel, sekaligus lacak atau simulasikan perhitungan NA hingga Katrol RDM.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsLogikaModalOpen(true)}
                  leftIcon={<Info className="w-4 h-4" />}
                >
                  Ringkasan Rumus
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    refreshData(true);
                    setMessage({ type: "success", text: "Data audit pembobotan & rumus berhasil disegarkan." });
                  }}
                  aria-label="Segarkan Data Pembobotan"
                  leftIcon={<RefreshCw className="w-4 h-4" />}
                >
                  Segarkan
                </Button>
              </div>
            </div>

            {/* 4 Kartu KPI Bobot */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-[10px] font-black uppercase text-slate-500 block">
                  Total Slot Kelas–Mapel
                </span>
                <span className="text-2xl font-black text-slate-900">{bobotAuditSummary.total}</span>
                <p className="text-[10px] text-slate-500 font-semibold">
                  Kombinasi aktif jenjang {config.jenjang}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <span className="text-[10px] font-black uppercase text-emerald-800 block">
                  Status Valid 100%
                </span>
                <span className="text-2xl font-black text-emerald-950">{bobotAuditSummary.valid}</span>
                <p className="text-[10px] text-emerald-700 font-semibold">
                  Total bobot tepat 100%
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                <span className="text-[10px] font-black uppercase text-amber-800 block">
                  Bobot Kustom Guru
                </span>
                <span className="text-2xl font-black text-amber-950">{bobotAuditSummary.custom}</span>
                <p className="text-[10px] text-amber-700 font-semibold">
                  Disesuaikan selain 50/25/25%
                </p>
              </div>
              <div
                className={`p-3.5 rounded-xl border space-y-1 ${
                  bobotAuditSummary.invalid > 0
                    ? "bg-red-50 border-red-300"
                    : "bg-teal-50 border-teal-200"
                }`}
              >
                <span
                  className={`text-[10px] font-black uppercase block ${
                    bobotAuditSummary.invalid > 0 ? "text-red-800" : "text-teal-800"
                  }`}
                >
                  Perlu Periksa
                </span>
                <span
                  className={`text-2xl font-black ${
                    bobotAuditSummary.invalid > 0 ? "text-red-950" : "text-teal-950"
                  }`}
                >
                  {bobotAuditSummary.invalid}
                </span>
                <p
                  className={`text-[10px] font-semibold ${
                    bobotAuditSummary.invalid > 0 ? "text-red-700" : "text-teal-700"
                  }`}
                >
                  {bobotAuditSummary.invalid > 0
                    ? "Ada total bobot ≠ 100%"
                    : "Semua bobot valid 100%"}
                </p>
              </div>
            </div>

            {/* Filter & Pencarian Rekap Pembobotan */}
            <div className="flex flex-wrap items-center gap-2.5 bg-[var(--mcm-cream)] p-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-cream-border)]">
              <div className="relative flex-1 min-w-[200px]">
                <input
                  type="text"
                  value={bobotAuditSearch}
                  onChange={e => setBobotAuditSearch(e.target.value)}
                  placeholder="Cari mapel, kelas, atau guru pengampu..."
                  className="w-full text-xs py-1.5 pl-8 pr-3 rounded-lg border border-slate-300 bg-white font-semibold"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>

              <select
                value={bobotFilterKelas}
                onChange={e => setBobotFilterKelas(e.target.value)}
                className="text-xs py-1.5 px-2.5 rounded-lg border border-slate-300 bg-white font-bold"
              >
                <option value="all">Semua Kelas ({sortedKelas.length})</option>
                {sortedKelas.map(k => (
                  <option key={k} value={k}>
                    Kelas {k}
                  </option>
                ))}
              </select>

              <select
                value={bobotFilterMapel}
                onChange={e => setBobotFilterMapel(e.target.value)}
                className="text-xs py-1.5 px-2.5 rounded-lg border border-slate-300 bg-white font-bold max-w-[220px]"
              >
                <option value="all">Semua Mapel ({effectiveMapelHeaders.length})</option>
                {effectiveMapelHeaders.map(m => (
                  <option key={m.kode} value={m.kode}>
                    [{m.kode}] {m.nama}
                  </option>
                ))}
              </select>

              <select
                value={bobotFilterStatus}
                onChange={e => setBobotFilterStatus(e.target.value as "all" | "valid" | "invalid")}
                className="text-xs py-1.5 px-2.5 rounded-lg border border-slate-300 bg-white font-bold"
              >
                <option value="all">Semua Status</option>
                <option value="valid">✓ Valid 100%</option>
                <option value="invalid">⚠ Perlu Periksa</option>
              </select>
            </div>

            {/* Tabel Rekap Pembobotan Guru Mapel */}
            <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] max-h-[460px] overflow-y-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center font-semibold">No</th>
                    <th className="py-3 px-3 font-semibold">Mata Pelajaran</th>
                    <th className="py-3 px-3 w-28 font-semibold">Kelas / Rombel</th>
                    <th className="py-3 px-3 font-semibold">Guru Pengampu</th>
                    <th className="py-3 px-3 text-center font-semibold">Bobot (Formatif / STS / SAS)</th>
                    <th className="py-3 px-3 w-20 text-center font-semibold">Total</th>
                    <th className="py-3 px-3 w-32 text-center font-semibold">Status Validitas</th>
                    <th className="py-3 px-3 w-28 text-center font-semibold">Lacak Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                  {filteredBobotAuditRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-[var(--mcm-text-muted)] italic">
                        Tidak ada data pembobotan yang cocok dengan filter yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredBobotAuditRows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-[var(--mcm-cream)]/50 transition-colors">
                        <td className="py-2.5 px-3 text-center text-[var(--mcm-text-muted)] font-mono tabular-nums">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[var(--mcm-text)]">{row.nama_mapel}</div>
                          <div className="text-[12px] text-[var(--mcm-text-muted)] font-mono tabular-nums">
                            {row.kode_mapel} &bull; KKM {row.kkm}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge kind="count" tone="neutral">
                            Kelas {row.kelas}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {row.guru_nama || <span className="text-slate-400 italic">Belum Ditugaskan</span>}
                        </td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums">
                          <div className="inline-flex items-center gap-1.5 flex-wrap justify-center">
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                              F {row.bobot_formatif}%
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                              STS {row.bobot_sts}%
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              SAS {row.bobot_sas}%
                            </span>
                            {row.is_custom && (
                              <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 text-[9px] font-black uppercase">
                                Kustom
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums">
                          {row.total_bobot}%
                        </td>
                        <td className="py-2 px-3 text-center">
                          {row.is_valid ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Valid 100%</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-800 border border-red-300">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Perlu Periksa</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleLoadRealToSimulator(row.kelas, row.kode_mapel)}
                            leftIcon={<Calculator className="w-3.5 h-3.5" />}
                            title={`Lacak hitungan nilai siswa ${row.nama_mapel} Kelas ${row.kelas}`}
                          >
                            Lacak
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Panel Transparansi Logika & Alur Pengolahan Nilai + Simulasi Interaktif */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Kiri: Transparansi Rumus & Aturan Resmi */}
            <Card variant="default" className="lg:col-span-5 space-y-4">
              <div className="border-b border-[var(--mcm-border)] pb-3">
                <h4 className="text-[15px] font-semibold text-[var(--mcm-text)] flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-[var(--mcm-primary)]" />
                  <span>Transparansi Logika &amp; Alur Nilai</span>
                </h4>
                <p className="text-[13px] text-[var(--mcm-text-muted)]">
                  Aturan baku perhitungan nilai rapor dan katrol RDM di {config.nama_madrasah}.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                  <span className="text-[10px] font-black uppercase text-emerald-800 block">
                    a. Rumus Nilai Akhir (NA) Terbobot
                  </span>
                  <div className="font-mono text-[11px] font-bold text-emerald-950 bg-white p-2 rounded-lg border border-emerald-200">
                    NA = ((Rata PH × Bobot Formatif) + (STS × Bobot STS) + (SAS × Bobot SAS)) / 100
                  </div>
                  <p className="text-[11px] text-emerald-900 leading-relaxed">
                    Rata PH hanya menghitung slot PH1–PH6 yang memiliki nilai (slot kosong tidak menurunkan rata-rata). Default standar: 50% / 25% / 25%.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                  <span className="text-[10px] font-black uppercase text-amber-900 block">
                    b. Aturan KKM / KKTP Aktif
                  </span>
                  <ul className="space-y-1 text-[11px] text-amber-950 font-semibold">
                    <li>&bull; <strong>KKM 75:</strong> Matematika (MTK), IPA (IPA/Bio/Fis/Kim), Bahasa Indonesia (BIN), Bahasa Inggris (BIG).</li>
                    <li>&bull; <strong>KKM 80:</strong> Seluruh mata pelajaran lainnya (kecuali disesuaikan pada Kurikulum / KKTP).</li>
                    <li>&bull; <strong>NA Olahan (Rapor):</strong> Siswa bernilai dengan NA Murni &lt; KKM otomatis diangkat minimal ke KKM untuk nilai rapor.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 space-y-1.5">
                  <span className="text-[10px] font-black uppercase text-teal-900 block">
                    c. Rumus Katrol Linear Proporsional RDM (.xlsx)
                  </span>
                  <div className="font-mono text-[11px] font-bold text-teal-950 bg-white p-2 rounded-lg border border-teal-200">
                    Katrol = KKM + ((Skor - MinKelas) / (MaxKelas - MinKelas)) × (98 - KKM)
                  </div>
                  <p className="text-[11px] text-teal-900 leading-relaxed">
                    Jika di kelas terdapat nilai di bawah KKM, seluruh nilai bernilai dipetakan proporsional di rentang <strong>[KKM .. 98]</strong> (batas atas 98, tidak melebihi 100) agar urutan peringkat tetap terjaga. Siswa tanpa nilai tetap kosong.
                  </p>
                </div>
              </div>
            </Card>

            {/* Kanan: Simulasi / Lacak Hitungan Nilai Interaktif */}
            <Card variant="default" className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--mcm-border)] pb-3">
                <div>
                  <h4 className="text-[15px] font-semibold text-[var(--mcm-text)] flex items-center gap-1.5">
                    <Calculator className="w-4 h-4 text-[var(--mcm-primary)]" />
                    <span>Simulasi / Lacak Hitungan Nilai</span>
                  </h4>
                  <p className="text-[13px] text-[var(--mcm-text-muted)]">
                    Lacak proses nilai siswa asli atau uji simulasi angka secara bertahap.
                  </p>
                </div>
                <Tabs
                  ariaLabel="Mode simulasi nilai"
                  activeId={simMode}
                  onChange={id => setSimMode(id as "real" | "manual")}
                  items={[
                    { id: "real", label: "Data Siswa Asli" },
                    { id: "manual", label: "Simulasi Bebas" },
                  ]}
                />
              </div>

              {simMode === "real" ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-[var(--mcm-cream)] p-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-cream-border)]">
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-600 block mb-1">
                      1. Kelas / Rombel
                    </label>
                    <select
                      value={simKelas}
                      onChange={e => setSimKelas(e.target.value)}
                      className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-slate-300 bg-white font-bold"
                    >
                      {sortedKelas.map(k => (
                        <option key={k} value={k}>
                          Kelas {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-600 block mb-1">
                      2. Mata Pelajaran
                    </label>
                    <select
                      value={simKodeMapel}
                      onChange={e => setSimKodeMapel(e.target.value)}
                      className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-slate-300 bg-white font-bold"
                    >
                      {effectiveMapelHeaders.map(m => (
                        <option key={m.kode} value={m.kode}>
                          [{m.kode}] {m.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-600 block mb-1">
                      3. Pilih Siswa ({simRealClassRows.length})
                    </label>
                    <select
                      value={simNis}
                      onChange={e => setSimNis(e.target.value)}
                      disabled={simRealClassRows.length === 0}
                      className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-slate-300 bg-white font-bold disabled:opacity-50"
                    >
                      {simRealClassRows.length === 0 ? (
                        <option value="">Belum ada data siswa</option>
                      ) : (
                        simRealClassRows.map(s => (
                          <option key={s.nis} value={s.nis}>
                            {s.nama_siswa} ({s.nis})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 bg-[var(--mcm-cream)] p-3.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-cream-border)]">
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {[
                      { label: "PH1", val: simPh1, set: setSimPh1 },
                      { label: "PH2", val: simPh2, set: setSimPh2 },
                      { label: "PH3", val: simPh3, set: setSimPh3 },
                      { label: "PH4", val: simPh4, set: setSimPh4 },
                      { label: "PH5", val: simPh5, set: setSimPh5 },
                      { label: "PH6", val: simPh6, set: setSimPh6 },
                    ].map(f => (
                      <div key={f.label}>
                        <label className="text-[10px] font-black uppercase text-slate-600 block mb-0.5">
                          {f.label}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="-"
                          value={f.val}
                          onChange={e => f.set(e.target.value)}
                          className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-center"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-600 block mb-0.5">
                        STS
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={simSts}
                        onChange={e => setSimSts(e.target.value)}
                        className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-center"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-600 block mb-0.5">
                        SAS
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={simSas}
                        onChange={e => setSimSas(e.target.value)}
                        className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-center"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-600 block mb-0.5">
                        Bobot F%
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={simBobotF}
                        onChange={e => setSimBobotF(e.target.value)}
                        className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-center"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-600 block mb-0.5">
                        Bobot STS%
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={simBobotSts}
                        onChange={e => setSimBobotSts(e.target.value)}
                        className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-center"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-600 block mb-0.5">
                        Bobot SAS%
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={simBobotSas}
                        onChange={e => setSimBobotSas(e.target.value)}
                        className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-center"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-600 block mb-0.5">
                        KKM
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={simKkm}
                        onChange={e => setSimKkm(e.target.value)}
                        className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-center"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/70">
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 block mb-0.5">
                        Nilai Terendah Kelas (Simulasi Katrol):
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={simClassMinRaw}
                        onChange={e => setSimClassMinRaw(e.target.value)}
                        className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 block mb-0.5">
                        Nilai Tertinggi Kelas (Simulasi Katrol):
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={simClassMaxRaw}
                        onChange={e => setSimClassMaxRaw(e.target.value)}
                        className="w-full text-xs py-1 px-2 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Hasil Pelacakan Bertahap: PH1-PH6 -> Rata LM -> NA Murni -> NA Olahan -> Katrol RDM */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center tabular-nums">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-500 block">1. PH1–PH6</span>
                    <span className="text-base font-black text-slate-900">
                      {simTrace.filledPhCount} Terisi
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {simTrace.phScores
                        .filter((p: { slot: number; materi: string; score: number | null }) => p.score !== null)
                        .map((p: { slot: number; materi: string; score: number | null }) => p.score)
                        .join(", ") || "-"}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[10px] font-bold text-emerald-800 block">2. Rata LM</span>
                    <span className="text-base font-black text-emerald-950 font-mono">
                      {simTrace.hasScore ? simTrace.avgFormatifRounded : "-"}
                    </span>
                    <span className="text-[10px] text-emerald-700 font-mono block">
                      Eksak: {Number(simTrace.avgFormatifExact || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                    <span className="text-[10px] font-bold text-blue-800 block">3. NA Murni</span>
                    <span className="text-base font-black text-blue-950 font-mono">
                      {simTrace.hasScore ? simTrace.nilaiAkhirMurni : "-"}
                    </span>
                    <span className="text-[10px] text-blue-700 font-mono block">
                      Eksak: {Number(simTrace.rawNaExact || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                    <span className="text-[10px] font-bold text-amber-900 block">4. NA Olahan</span>
                    <span className="text-base font-black text-amber-950 font-mono">
                      {simTrace.hasScore ? simTrace.nilaiAkhirOlahan : "-"}
                    </span>
                    <span className="text-[10px] text-amber-800 block">
                      KKM {simTrace.kkm} &bull; Pred {simTrace.predikat || "-"}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-teal-600 text-white border border-teal-700">
                    <span className="text-[10px] font-bold text-teal-100 block">5. Katrol RDM</span>
                    <span className="text-base font-black font-mono">
                      {simTrace.katrolRdm.katrolScore !== null
                        ? simTrace.katrolRdm.katrolScore
                        : "-"}
                    </span>
                    <span className="text-[10px] text-teal-100 block">
                      {simTrace.katrolRdm.applied ? "Dikatrol ≥ KKM" : "Tetap / Kosong"}
                    </span>
                  </div>
                </div>

                {/* Rincian Kontribusi Bobot & Katrol */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">
                      Komposisi Bobot:{" "}
                      <span className="font-mono">
                        F {simTrace.bobot.bobot_formatif}% | STS {simTrace.bobot.bobot_sts}% | SAS{" "}
                        {simTrace.bobot.bobot_sas}%
                      </span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        simTrace.bobot.is_valid
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      {simTrace.bobot.is_valid ? "Bobot Valid 100%" : "Bobot ≠ 100%"}
                    </span>
                  </div>
                  <div className="font-mono text-slate-700 bg-white p-2 rounded border border-slate-200">
                    {simTrace.formulaSummary || "-"}
                  </div>
                  <div className="text-slate-700">
                    <strong>Penjelasan Katrol RDM:</strong> {simTrace.katrolRdm.reason}
                    {simTrace.katrolRdm.formulaText && (
                      <div className="font-mono text-teal-900 bg-teal-50 p-1.5 rounded border border-teal-200 mt-1">
                        {simTrace.katrolRdm.formulaText}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* MODAL RINGKASAN TRANSPARANSI LOGIKA NILAI */}
      {isLogikaModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
        >
          <Card variant="default" className="max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--mcm-border)] pb-3">
              <div className="space-y-1">
                <Badge kind="status" tone="success" hideDefaultIcon>
                  Transparansi Algoritma Penilaian
                </Badge>
                <h3 className="text-[17px] font-semibold text-[var(--mcm-text)]">
                  Alur &amp; Rumus Pengolahan Nilai Rapor &amp; RDM
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLogikaModalOpen(false)}
                aria-label="Tutup ringkasan rumus"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-[var(--mcm-radius-sm)] flex items-center justify-center text-[var(--mcm-text-muted)] hover:bg-[var(--mcm-surface-muted)] hover:text-[var(--mcm-text)] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-[13px] text-[var(--mcm-text-secondary)]">
              <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                <p className="font-semibold text-[var(--mcm-text)] mb-1">1. Nilai Akhir (NA) Terbobot</p>
                <p className="font-mono text-[12px] bg-[var(--mcm-surface)] p-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] mb-1">
                  NA = ((Rata PH × Bobot Formatif) + (STS × Bobot STS) + (SAS × Bobot SAS)) / 100
                </p>
                <p>Hanya menghitung slot PH1–PH6 yang sudah terisi nilai.</p>
              </div>
              <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                <p className="font-semibold text-[var(--mcm-text)] mb-1">2. Standar KKM Resmi</p>
                <p>
                  <strong>75</strong> untuk Matematika (MTK), IPA (IPA/Biologi/Fisika/Kimia), Bahasa Indonesia (BIN), dan Bahasa Inggris (BIG);{" "}
                  <strong>80</strong> untuk seluruh mata pelajaran lainnya.
                </p>
              </div>
              <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)]">
                <p className="font-semibold text-[var(--mcm-text)] mb-1">3. Katrol RDM Proporsional Linear Di Atas KKM</p>
                <p className="font-mono text-[12px] bg-[var(--mcm-surface)] p-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] mb-1">
                  Katrol = KKM + ((Skor - MinKelas) / (MaxKelas - MinKelas)) × (98 - KKM)
                </p>
                <p>
                  Nilai di bawah KKM diangkat proporsional di atas KKM dengan batas maksimal 98/100 pada file .xlsx RDM, mempertahankan peringkat kelas, dan membiarkan siswa belum dinilai tetap kosong.
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-[var(--mcm-border)]">
              <Button variant="primary" onClick={() => setIsLogikaModalOpen(false)}>
                Tutup
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* ================= TAB 2: MANAJEMEN GURU & AKUN ================= */}
      {activeTab === "guru" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Form Tambah Guru */}
          <Card variant="cream" className="space-y-4 h-fit">
            <CardHeader
              title="Tambah Guru & Pendidik"
              description="Buat akun login baru untuk guru mapel atau wali kelas."
            />
            <form onSubmit={handleAddTeacher} className="space-y-3.5">
              <FormField id="guru-nama" label="Nama Lengkap & Gelar" required>
                <input
                  id="guru-nama"
                  type="text"
                  required
                  value={newNama}
                  onChange={e => setNewNama(e.target.value)}
                  placeholder="Contoh: Siti Fatimah, S.Pd.I."
                  className={getFormInputClass(false)}
                />
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField id="guru-nip" label="NIK / NUPTK">
                  <input
                    id="guru-nip"
                    type="text"
                    value={newNip}
                    onChange={e => setNewNip(e.target.value)}
                    placeholder="35051..."
                    className={getFormInputClass(false, "font-mono tabular-nums")}
                  />
                </FormField>
                <FormField id="guru-jk" label="Jenis Kelamin">
                  <select
                    id="guru-jk"
                    value={newJk}
                    onChange={e => setNewJk(e.target.value as "L" | "P")}
                    className={getFormInputClass(false)}
                  >
                    <option value="L">Laki-Laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </FormField>
              </div>

              <FormField id="guru-username" label="Username Login" required helper="Tanpa spasi dan tanpa simbol @">
                <input
                  id="guru-username"
                  type="text"
                  required
                  value={newUsername}
                  onChange={e => setNewUsername(e.target.value.replace(/^@+/, ""))}
                  placeholder="Contoh: nusa188"
                  className={getFormInputClass(false, "font-mono")}
                />
              </FormField>

              <FormField id="guru-password" label="Kata Sandi Awal" required>
                <input
                  id="guru-password"
                  type="text"
                  required
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  className={getFormInputClass(false, "font-mono")}
                />
              </FormField>

              <div className="space-y-2">
                <Button type="submit" variant="primary" className="w-full" leftIcon={<Plus className="w-4 h-4" />}>
                  Simpan Akun Guru
                </Button>
                {justSavedSection === "guru" && (
                  <Badge kind="status" tone="success" className="w-full justify-center">
                    Akun guru tersimpan
                  </Badge>
                )}
              </div>
            </form>
          </Card>

          {/* Tabel Daftar Guru */}
          <Card variant="default" className="lg:col-span-2 space-y-4">
            <CardHeader
              title={
                <span className="inline-flex items-center gap-2">
                  <span>Daftar Pendidik</span>
                  <Badge kind="count" tone="neutral">{teachers.length}</Badge>
                </span>
              }
              description={`Seluruh guru aktif di ${config.nama_madrasah}. Sandi standar awal: Lodoyo2026.`}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center justify-center font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px] px-3 text-[13px] gap-1.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] border border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)]">
                    <Upload className="w-4 h-4" />
                    <span>Impor Excel</span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleGuruExcelUpload}
                      className="hidden"
                    />
                  </label>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsCetakGuruModalOpen(true)}
                    leftIcon={<Printer className="w-4 h-4" />}
                  >
                    Cetak Akun Guru
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetAllPasswords}
                    leftIcon={<RotateCcw className="w-4 h-4" />}
                  >
                    Reset Semua Sandi
                  </Button>
                </div>
              }
            />

            {/* Filter & Pencarian */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--mcm-border)]">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTeacher}
                  onChange={e => {
                    setSearchTeacher(e.target.value);
                    setTeacherPage(1);
                  }}
                  placeholder="Cari nama, username, NIK..."
                  className={getFormInputClass(false, "pl-9")}
                />
              </div>

              <select
                aria-label="Filter peran guru"
                value={teacherRoleFilter}
                onChange={e => {
                  setTeacherRoleFilter(e.target.value as "all" | "wali" | "mapel");
                  setTeacherPage(1);
                }}
                className={getFormInputClass(false)}
              >
                <option value="all">Semua Peran</option>
                <option value="wali">Wali Kelas</option>
                <option value="mapel">Guru Mapel Saja</option>
              </select>

              <select
                aria-label="Filter status plotting guru"
                value={teacherStatusFilter}
                onChange={e => {
                  setTeacherStatusFilter(e.target.value as "all" | "connected" | "unconnected");
                  setTeacherPage(1);
                }}
                className={getFormInputClass(false)}
              >
                <option value="all">Semua Status Plotting</option>
                <option value="connected">Sudah Terhubung Mapel</option>
                <option value="unconnected">Belum Ada Tugas</option>
              </select>
            </div>

            {paginatedTeachers.length === 0 ? (
              <EmptyState
                icon={<Users className="w-5 h-5" />}
                title="Tidak Ada Guru Ditemukan"
                description={
                  searchTeacher || teacherRoleFilter !== "all" || teacherStatusFilter !== "all"
                    ? "Coba ubah kata kunci pencarian atau setel ulang filter peran dan status."
                    : "Belum ada akun guru terdaftar. Tambahkan melalui formulir atau impor file Excel."
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)]">
                <table className="w-full text-[13px] text-left">
                  <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center font-semibold">No</th>
                      <th className="py-3 px-3 font-semibold">Nama & Penugasan</th>
                      <th className="py-3 px-3 font-semibold">Username</th>
                      <th className="py-3 px-3 font-semibold">Status</th>
                      <th className="py-3 px-3 w-16 text-center font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                    {paginatedTeachers.map((t, idx) => {
                      const isDefaultPass = !t.password || t.password === "Lodoyo2026";
                      const teacherOv = teacherOverviewMap.get(t.id);
                      const waliClasses = homeroomTeacherMap.get(t.id) || [];
                      const isMenuOpen = openTeacherMenuId === t.id;
                      return (
                        <tr key={t.id} className="hover:bg-[var(--mcm-cream)]/50 transition-colors">
                          <td className="py-3 px-3 text-center text-[var(--mcm-text-muted)] tabular-nums">
                            {(Math.min(teacherPage, totalTeacherPages) - 1) * TEACHERS_PER_PAGE + idx + 1}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[var(--mcm-text)] flex items-center gap-2 flex-wrap">
                              <span>{t.nama_user}</span>
                              {waliClasses.length > 0 && (
                                <Badge kind="status" tone="info">
                                  Wali {waliClasses.join(", ")}
                                </Badge>
                              )}
                            </div>
                            <div className="text-[12px] text-[var(--mcm-text-muted)] tabular-nums mt-0.5">
                              NIK: {t.nip || "-"} • {t.jenis_kelamin || "-"}
                            </div>
                            {teacherOv?.is_connected && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {teacherOv.mapel_groups.slice(0, 3).map(mg => (
                                  <Badge key={mg.kode_mapel} kind="count" tone="neutral">
                                    {mg.kode_mapel}: {mg.kelas_list.map(c => c.kelas).join(", ")}
                                  </Badge>
                                ))}
                                {teacherOv.mapel_groups.length > 3 && (
                                  <Badge kind="count" tone="neutral">+{teacherOv.mapel_groups.length - 3}</Badge>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-[13px] text-[var(--mcm-primary)] font-medium">
                            <div>{formatUsernameHandle(t.username)}</div>
                            <div className="text-[11px] text-[var(--mcm-text-muted)] font-sans">
                              {isDefaultPass ? "Sandi standar" : "Sandi pribadi"}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {teacherOv?.is_connected ? (
                              <Badge kind="status" tone="success">
                                Terhubung ({teacherOv.total_slots})
                              </Badge>
                            ) : (
                              <Badge kind="status" tone="warning">
                                Belum Plotting
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center relative">
                            <button
                              type="button"
                              aria-label={`Menu aksi untuk ${t.nama_user}`}
                              aria-expanded={isMenuOpen}
                              onClick={() => setOpenTeacherMenuId(isMenuOpen ? null : t.id)}
                              className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)]"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                className="absolute right-3 top-12 z-30 w-48 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] py-1 text-left"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenTeacherMenuId(null);
                                    openEditTeacher(t);
                                  }}
                                  className="w-full min-h-[40px] px-3 text-[13px] flex items-center gap-2 text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)]"
                                >
                                  <Edit3 className="w-4 h-4 text-[var(--mcm-text-muted)]" />
                                  <span>Ubah Data Guru</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenTeacherMenuId(null);
                                    handleResetSinglePassword(t);
                                  }}
                                  className="w-full min-h-[40px] px-3 text-[13px] flex items-center gap-2 text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)]"
                                >
                                  <KeyRound className="w-4 h-4 text-[var(--mcm-primary)]" />
                                  <span>Reset Kata Sandi</span>
                                </button>
                                {teacherOv?.is_connected && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenTeacherMenuId(null);
                                      handleResetTeacherAssignments(t.id, t.nama_user);
                                    }}
                                    className="w-full min-h-[40px] px-3 text-[13px] flex items-center gap-2 text-[var(--mcm-warning-text)] hover:bg-[var(--mcm-warning-bg)]"
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                    <span>Reset Plotting Mapel</span>
                                  </button>
                                )}
                                <div className="my-1 border-t border-[var(--mcm-border)]" />
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenTeacherMenuId(null);
                                    handleDeleteTeacher(t.id, t.nama_user);
                                  }}
                                  className="w-full min-h-[40px] px-3 text-[13px] flex items-center gap-2 text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  <span>Hapus Akun</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalTeacherPages > 1 && (
              <div className="flex flex-wrap items-center justify-between pt-3 border-t border-[var(--mcm-border)] text-[13px] gap-2">
                <span className="text-[var(--mcm-text-muted)] tabular-nums">
                  Menampilkan {(Math.min(teacherPage, totalTeacherPages) - 1) * TEACHERS_PER_PAGE + 1}–
                  {Math.min(Math.min(teacherPage, totalTeacherPages) * TEACHERS_PER_PAGE, filteredTeachers.length)} dari{" "}
                  {filteredTeachers.length} guru
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={teacherPage <= 1}
                    onClick={() => setTeacherPage(prev => Math.max(1, prev - 1))}
                  >
                    Sebelumnya
                  </Button>
                  <span className="px-2 font-semibold tabular-nums text-[var(--mcm-text)]">
                    {Math.min(teacherPage, totalTeacherPages)} / {totalTeacherPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={teacherPage >= totalTeacherPages}
                    onClick={() => setTeacherPage(prev => Math.min(totalTeacherPages, prev + 1))}
                  >
                    Berikutnya
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* MODAL RESET PASSWORD SEKALI TAMPIL + SALIN */}
      {resetPasswordModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pass-title"
        >
          <Card variant="default" className="w-full max-w-md space-y-4">
            <CardHeader
              title={<span id="reset-pass-title">Kata Sandi Baru Siap Disalin</span>}
              description={`Kata sandi untuk ${resetPasswordModal.nama} (${resetPasswordModal.username}) telah disetel ulang.`}
            />
            <div className="p-4 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] border border-[var(--mcm-cream-border)] flex items-center justify-between gap-3">
              <div>
                <span className="text-[12px] text-[var(--mcm-text-muted)] block">Kata Sandi Sementara</span>
                <code className="text-[18px] font-mono font-bold text-[var(--mcm-primary)] tracking-wide">
                  {resetPasswordModal.newPassword}
                </code>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={resetPasswordModal.copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                onClick={() => {
                  navigator.clipboard.writeText(resetPasswordModal.newPassword);
                  setResetPasswordModal(prev => (prev ? { ...prev, copied: true } : null));
                  setMessage({ type: "success", text: "Kata sandi sementara berhasil disalin ke papan klip." });
                }}
              >
                {resetPasswordModal.copied ? "Tersalin" : "Salin Sandi"}
              </Button>
            </div>
            <p className="text-[13px] text-[var(--mcm-text-muted)]">
              Sandi ini hanya ditampilkan sekali di sini. Berikan kepada guru yang bersangkutan agar dapat segera masuk dan mengganti sandi.
            </p>
            <div className="flex justify-end pt-2 border-t border-[var(--mcm-border)]">
              <Button variant="primary" onClick={() => setResetPasswordModal(null)}>
                Selesai
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* MODAL PRATINJAU IMPOR EXCEL GURU */}
      {guruImportPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <Card variant="default" className="w-full max-w-2xl max-h-[85vh] flex flex-col space-y-4">
            <CardHeader
              title={`Pratinjau Impor Excel Guru — ${guruImportPreview.fileName}`}
              description={`${guruImportPreview.rows.filter(r => r.valid).length} baris valid, ${guruImportPreview.rows.filter(r => !r.valid).length} baris dilewati.`}
              action={
                <Button variant="ghost" size="sm" onClick={() => setGuruImportPreview(null)}>
                  Tutup
                </Button>
              }
            />
            <div className="overflow-y-auto border border-[var(--mcm-border)] rounded-[var(--mcm-radius-sm)] flex-1">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[var(--mcm-surface-muted)] border-b border-[var(--mcm-border)] sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Nama</th>
                    <th className="py-2.5 px-3 font-semibold">Username</th>
                    <th className="py-2.5 px-3 font-semibold">NIK/NUPTK</th>
                    <th className="py-2.5 px-3 font-semibold">Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mcm-border)]">
                  {guruImportPreview.rows.slice(0, 50).map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3 font-medium">{r.nama || "-"}</td>
                      <td className="py-2 px-3 font-mono">{r.username || "-"}</td>
                      <td className="py-2 px-3 font-mono tabular-nums">{r.nip}</td>
                      <td className="py-2 px-3">
                        {r.valid ? (
                          <Badge kind="status" tone="success">Siap Impor</Badge>
                        ) : (
                          <Badge kind="status" tone="danger">{r.reason}</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
              <Button variant="secondary" onClick={() => setGuruImportPreview(null)}>
                Batal
              </Button>
              <Button
                variant="primary"
                disabled={guruImportPreview.rows.filter(r => r.valid).length === 0}
                onClick={handleConfirmGuruImport}
              >
                Impor {guruImportPreview.rows.filter(r => r.valid).length} Akun Valid
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* EDIT GURU MODAL */}
      {editingTeacher && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card variant="default" className="max-w-md w-full space-y-4">
            <CardHeader
              title="Ubah Data Akun Guru"
              action={
                <button
                  type="button"
                  onClick={() => setEditingTeacher(null)}
                  aria-label="Tutup dialog"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-[var(--mcm-radius-sm)] flex items-center justify-center text-[var(--mcm-text-muted)] hover:bg-[var(--mcm-surface-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              }
            />
            <form onSubmit={handleSaveEditTeacher} className="space-y-3.5">
              <FormField id="edit-guru-nama" label="Nama Lengkap & Gelar" required>
                <input
                  id="edit-guru-nama"
                  type="text"
                  required
                  value={editNama}
                  onChange={e => setEditNama(e.target.value)}
                  className={getFormInputClass(false)}
                />
              </FormField>

              <div className="grid grid-cols-2 gap-3">
                <FormField id="edit-guru-nip" label="NIK / NUPTK">
                  <input
                    id="edit-guru-nip"
                    type="text"
                    value={editNip}
                    onChange={e => setEditNip(e.target.value)}
                    className={getFormInputClass(false, "font-mono tabular-nums")}
                  />
                </FormField>
                <FormField id="edit-guru-jk" label="Jenis Kelamin">
                  <select
                    id="edit-guru-jk"
                    value={editJk}
                    onChange={e => setEditJk(e.target.value as "L" | "P")}
                    className={getFormInputClass(false)}
                  >
                    <option value="L">Laki-Laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </FormField>
              </div>

              <FormField id="edit-guru-user" label="Username" required>
                <input
                  id="edit-guru-user"
                  type="text"
                  required
                  value={editUsername}
                  onChange={e => setEditUsername(e.target.value.replace(/^@+/, ""))}
                  className={getFormInputClass(false, "font-mono")}
                />
              </FormField>

              <FormField
                id="edit-guru-pass"
                label="Kata Sandi Baru (Opsional)"
                helper="Biarkan kosong jika tidak ingin mengubah kata sandi."
              >
                <input
                  id="edit-guru-pass"
                  type="text"
                  value={editPassword}
                  onChange={e => setEditPassword(e.target.value)}
                  placeholder="Biarkan kosong agar tetap"
                  className={getFormInputClass(false, "font-mono")}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
                <Button variant="secondary" onClick={() => setEditingTeacher(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary">
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* ================= TAB 3: PLOTTING GURU MENGAJAR (TEACHER ASSIGNMENTS) ================= */}
      {activeTab === "plotting" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card variant="cream" className="space-y-4 h-fit">
            <CardHeader
              title="Plot Guru Mengajar"
              description="Pilih mata pelajaran, guru pengampu, lalu centang satu atau beberapa kelas sekaligus."
            />
            <form onSubmit={handleAddAssignment} className="space-y-3.5">
              <FormField id="plot-mapel" label="1. Mata Pelajaran" required>
                <select
                  id="plot-mapel"
                  value={plotKodeMapel}
                  onChange={e => setPlotKodeMapel(e.target.value)}
                  className={getFormInputClass(false)}
                >
                  {mapelList.map(m => (
                    <option key={m.id} value={m.kode_mapel}>
                      [{m.kode_mapel}] {m.nama_mapel}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField id="plot-guru" label="2. Guru Pengampu" required>
                <select
                  id="plot-guru"
                  value={plotGuruId}
                  onChange={e => setPlotGuruId(e.target.value)}
                  className={getFormInputClass(false)}
                >
                  <option value="">-- Pilih Guru --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.nama_user} ({formatUsernameHandle(t.username)})
                    </option>
                  ))}
                </select>
              </FormField>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[14px] font-medium text-[var(--mcm-text)]">
                    3. Pilih Kelas ({plotSelectedClasses.length} dipilih)
                  </label>
                  <div className="flex items-center gap-2 text-[12px]">
                    <button
                      type="button"
                      onClick={() => setPlotSelectedClasses(sortedKelas)}
                      className="text-[var(--mcm-primary)] font-semibold hover:underline"
                    >
                      Pilih Semua
                    </button>
                    {plotSelectedClasses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPlotSelectedClasses([])}
                        className="text-[var(--mcm-text-muted)] hover:underline"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                </div>
                <div className="max-h-52 overflow-y-auto p-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] grid grid-cols-3 gap-1.5">
                  {sortedKelas.map(k => {
                    const checked = plotSelectedClasses.includes(k);
                    const alreadyPlotted = assignments.some(
                      a => isSameKelas(a.kelas, k) && a.kode_mapel === plotKodeMapel
                    );
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() =>
                          setPlotSelectedClasses(prev =>
                            prev.includes(k) ? prev.filter(item => item !== k) : [...prev, k]
                          )
                        }
                        className={`min-h-[38px] px-2 rounded-[var(--mcm-radius-sm)] text-[12px] font-semibold border transition-colors text-center truncate ${
                          checked
                            ? "bg-[var(--mcm-primary)] text-white border-[var(--mcm-primary)]"
                            : alreadyPlotted
                            ? "bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)] border-[var(--mcm-success-border)]"
                            : "bg-[var(--mcm-surface)] text-[var(--mcm-text)] border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)]"
                        }`}
                        title={alreadyPlotted ? `Kelas ${k} sudah diplot untuk mapel ini` : `Pilih Kelas ${k}`}
                      >
                        {k}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Button type="submit" variant="primary" className="w-full" leftIcon={<Plus className="w-4 h-4" />}>
                  Simpan Plotting {plotSelectedClasses.length > 0 ? `(${plotSelectedClasses.length} Kelas)` : ""}
                </Button>
                {justSavedSection === "plotting" && (
                  <Badge kind="status" tone="success" className="w-full justify-center">
                    Plotting mengajar tersimpan
                  </Badge>
                )}
              </div>
            </form>
          </Card>

          <Card variant="default" className="lg:col-span-2 space-y-4">
            <CardHeader
              title={
                <span className="inline-flex items-center gap-2 flex-wrap">
                  <span>Daftar Plotting Mengajar</span>
                  <Badge kind="count" tone="neutral">{filteredAssignments.length}</Badge>
                  <Badge kind="status" tone={unplottedSlotsCount > 0 ? "warning" : "success"}>
                    {unplottedSlotsCount > 0 ? `${unplottedSlotsCount} belum diplot` : "Semua slot terplot"}
                  </Badge>
                </span>
              }
              description={`Pemetaan Guru → Mata Pelajaran → Kelas pada ${config.nama_madrasah}.`}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleCopyPlottingFromPrevious}
                    leftIcon={<Copy className="w-4 h-4" />}
                  >
                    Salin dari Semester Lalu
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={assignments.length === 0}
                    onClick={handleResetAllAssignments}
                    leftIcon={<RotateCcw className="w-4 h-4" />}
                  >
                    Reset Semua
                  </Button>
                </div>
              }
            />

            <div className="pt-2 border-t border-[var(--mcm-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Tabs
                  ariaLabel="Mode tampilan daftar plotting mengajar"
                  activeId={plotViewMode}
                  onChange={id => setPlotViewMode(id as "terplot" | "belum")}
                  items={[
                    { id: "terplot", label: "Sudah Diplot", badge: filteredAssignments.length },
                    { id: "belum", label: "Belum Terisi per Kelas", badge: incompletePlotClassesCount },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={plotSearch}
                    onChange={e => setPlotSearch(e.target.value)}
                    placeholder={plotViewMode === "belum" ? "Cari kelas atau mapel belum diplot..." : "Cari guru, mapel, atau kelas..."}
                    className={getFormInputClass(false, "pl-9")}
                  />
                </div>
                <select
                  aria-label="Filter kelas plotting"
                  value={plotFilterKelas}
                  onChange={e => setPlotFilterKelas(e.target.value)}
                  className={getFormInputClass(false)}
                >
                  <option value="all">Semua Kelas ({sortedKelas.length})</option>
                  {plottingClassStats.map(item => (
                    <option key={item.kelas} value={item.kelas}>
                      Kelas {item.kelas} ({item.missing > 0 ? `${item.missing} belum diplot` : "Lengkap"})
                    </option>
                  ))}
                </select>
                {plotViewMode === "belum" ? (
                  <select
                    aria-label="Urutkan kelas belum diplot"
                    value={plotClassSort}
                    onChange={e => setPlotClassSort(e.target.value as "missing_desc" | "kelas_asc" | "filled_desc")}
                    className={getFormInputClass(false)}
                  >
                    <option value="missing_desc">Urutkan: Belum Terisi Terbanyak</option>
                    <option value="kelas_asc">Urutkan: Nama Kelas (A–Z)</option>
                    <option value="filled_desc">Urutkan: Paling Lengkap</option>
                  </select>
                ) : (
                  <select
                    aria-label="Urutkan daftar plotting"
                    value={plotSortBy}
                    onChange={e => setPlotSortBy(e.target.value as "kelas_asc" | "kelas_desc" | "mapel_asc" | "guru_asc")}
                    className={getFormInputClass(false)}
                  >
                    <option value="kelas_asc">Urutkan: Kelas (A–Z)</option>
                    <option value="kelas_desc">Urutkan: Kelas (Z–A)</option>
                    <option value="mapel_asc">Urutkan: Mata Pelajaran (A–Z)</option>
                    <option value="guru_asc">Urutkan: Guru Pengampu (A–Z)</option>
                  </select>
                )}
              </div>
            </div>

            {plotViewMode === "belum" ? (
              filteredPlottingClassStats.length === 0 ? (
                <EmptyState
                  icon={<ClipboardList className="w-5 h-5" />}
                  title="Tidak Ada Kelas Sesuai Filter"
                  description="Coba ubah kata kunci pencarian atau pilih 'Semua Kelas'."
                />
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {filteredPlottingClassStats.map(item => (
                    <div
                      key={item.kelas}
                      className={`p-3.5 rounded-[var(--mcm-radius-sm)] border space-y-2.5 transition-colors ${
                        item.missing > 0
                          ? "border-[var(--mcm-cream-border)] bg-[var(--mcm-cream)]/40"
                          : "border-[var(--mcm-border)] bg-[var(--mcm-surface)]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-bold text-[var(--mcm-text)]">
                            Kelas {item.kelas}
                          </span>
                          <Badge kind="status" tone={item.missing === 0 ? "success" : item.filled === 0 ? "neutral" : "warning"}>
                            {item.missing === 0
                              ? "Lengkap"
                              : item.filled === 0
                              ? "Belum Diplot"
                              : `${item.missing} Belum Diplot`}
                          </Badge>
                        </div>
                        <span className="text-[12px] font-medium text-[var(--mcm-text-muted)] tabular-nums">
                          {item.filled}/{item.total} mapel ({item.pct}%)
                        </span>
                      </div>
                      <ProgressBar
                        value={item.pct}
                        tone={item.missing === 0 ? "success" : item.pct > 0 ? "warning" : "neutral"}
                      />
                      {item.missingMapels.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-[var(--mcm-text-muted)]">
                            Klik mapel di bawah untuk langsung memilihnya di formulir kiri:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {item.missingMapels.map(m => (
                              <button
                                key={m.kode_mapel}
                                type="button"
                                onClick={() => {
                                  setPlotKodeMapel(m.kode_mapel);
                                  setPlotSelectedClasses([item.kelas]);
                                  setMessage({
                                    type: "success",
                                    text: `Siap diplot: [${m.kode_mapel}] ${m.nama_mapel} — Kelas ${item.kelas}. Pilih guru di formulir kiri lalu simpan.`,
                                  });
                                }}
                                className="px-2 py-1 text-[11px] font-medium rounded border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:border-[var(--mcm-primary)] hover:bg-[var(--mcm-primary-soft)] text-[var(--mcm-text)] transition-colors"
                              >
                                + [{m.kode_mapel}] {m.nama_mapel}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : filteredAssignments.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="w-5 h-5" />}
                title="Belum Ada Plotting Mengajar"
                description="Pilih mata pelajaran, guru pengampu, dan kelas di panel samping untuk mulai memetakan tugas mengajar."
              />
            ) : (
              <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] max-h-[520px] overflow-y-auto">
                <table className="w-full text-[13px] text-left">
                  <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] sticky top-0 z-10">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center font-semibold">No</th>
                      <th className="py-3 px-3 w-24 font-semibold">Kelas</th>
                      <th className="py-3 px-3 font-semibold">Mata Pelajaran</th>
                      <th className="py-3 px-3 font-semibold">Guru Pengampu</th>
                      <th className="py-3 px-3 w-16 text-center font-semibold">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                    {filteredAssignments.map((a, idx) => (
                      <tr key={a.id} className="hover:bg-[var(--mcm-cream)]/50 transition-colors">
                        <td className="py-2.5 px-3 text-center text-[var(--mcm-text-muted)] tabular-nums">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <Badge kind="count" tone="info">{a.kelas}</Badge>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-[var(--mcm-primary)] font-semibold mr-1.5">[{a.kode_mapel}]</span>
                          <span className="font-medium text-[var(--mcm-text)]">{a.nama_mapel}</span>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--mcm-text-secondary)]">{a.guru_nama}</td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteAssignment(a)}
                            aria-label={`Hapus plotting ${a.nama_mapel} Kelas ${a.kelas}`}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ================= TAB 4: PENUGASAN WALI KELAS ================= */}
      {activeTab === "wali" && (() => {
        const waliProgressPct = sortedKelas.length > 0 ? Math.round((homerooms.length / sortedKelas.length) * 100) : 0;
        const duplicateWaliExisting = waliGuruTarget
          ? homerooms.find(h => h.wali_guru_id === waliGuruTarget && h.kelas !== waliKelasTarget && h.wali_guru_nama)
          : undefined;
        return (
          <div className="space-y-5">
            <Card variant="featured">
              <ProgressBar
                value={waliProgressPct}
                label={`Progres Penugasan Wali Kelas (${config.jenjang})`}
                detail={`${homerooms.length}/${sortedKelas.length} Rombel (${waliProgressPct}%)`}
                tone={waliProgressPct >= 100 ? "success" : waliProgressPct > 0 ? "warning" : "neutral"}
              />
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <Card variant="cream" className="space-y-4 h-fit">
                <CardHeader
                  title="Tetapkan Wali Kelas"
                  description="Wali kelas mengelola Leger, presensi, catatan, dan cetak rapor rombelnya."
                />
                <form onSubmit={handleSetWali} className="space-y-3.5">
                  <FormField id="wali-kelas-select" label="Pilih Kelas / Rombel" required>
                    <select
                      id="wali-kelas-select"
                      value={waliKelasTarget}
                      onChange={e => setWaliKelasTarget(e.target.value)}
                      className={getFormInputClass(false)}
                    >
                      {sortedKelas.map(k => (
                        <option key={k} value={k}>
                          Kelas {k}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField id="wali-guru-search" label="Cari Guru">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="wali-guru-search"
                        type="text"
                        value={waliTeacherSearch}
                        onChange={e => setWaliTeacherSearch(e.target.value)}
                        placeholder="Ketik nama atau username guru..."
                        className={getFormInputClass(false, "pl-9")}
                      />
                    </div>
                  </FormField>

                  <FormField id="wali-guru-select" label="Pilih Guru Sebagai Wali Kelas">
                    <select
                      id="wali-guru-select"
                      value={waliGuruTarget}
                      onChange={e => setWaliGuruTarget(e.target.value)}
                      className={getFormInputClass(Boolean(duplicateWaliExisting))}
                    >
                      <option value="">-- Kosongkan Wali Kelas --</option>
                      {filteredWaliTeachers.map(t => {
                        const existingClasses = homeroomTeacherMap.get(t.id) || [];
                        return (
                          <option key={t.id} value={t.id}>
                            {t.nama_user} ({formatUsernameHandle(t.username)})
                            {existingClasses.length > 0 ? ` — Wali ${existingClasses.join(", ")}` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </FormField>

                  {duplicateWaliExisting && (
                    <Toast
                      tone="warning"
                      title="Peringatan Penugasan Ganda"
                      description={`Guru ini sudah menjadi Wali Kelas ${duplicateWaliExisting.kelas}. Memilih guru ini akan meminta konfirmasi sebelum disimpan.`}
                    />
                  )}

                  <div className="space-y-2">
                    <Button type="submit" variant="primary" className="w-full" leftIcon={<Check className="w-4 h-4" />}>
                      Simpan Wali Kelas
                    </Button>
                    {justSavedSection === "wali" && (
                      <Badge kind="status" tone="success" className="w-full justify-center">
                        Wali kelas tersimpan
                      </Badge>
                    )}
                  </div>
                </form>
              </Card>

              <Card variant="default" className="lg:col-span-2 space-y-4">
                <CardHeader
                  title={
                    <span className="inline-flex items-center gap-2">
                      <span>Daftar Wali Kelas</span>
                      <Badge kind="status" tone={homerooms.length === sortedKelas.length ? "success" : "warning"}>
                        {homerooms.length}/{sortedKelas.length} Rombel
                      </Badge>
                    </span>
                  }
                  description="Wali kelas berwenang mengelola leger nilai, presensi, catatan, dan mencetak rapor."
                  action={
                    <div className="relative w-full sm:w-56">
                      <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={waliKelasSearch}
                        onChange={e => setWaliKelasSearch(e.target.value)}
                        placeholder="Cari kelas atau nama wali..."
                        className={getFormInputClass(false, "pl-9")}
                      />
                    </div>
                  }
                />

                {filteredWaliKelas.length === 0 ? (
                  <EmptyState
                    icon={<UserCheck className="w-5 h-5" />}
                    title="Rombel Tidak Ditemukan"
                    description="Tidak ada kelas atau nama wali yang cocok dengan pencarian Anda."
                  />
                ) : (
                  <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] max-h-[520px] overflow-y-auto">
                    <table className="w-full text-[13px] text-left">
                      <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] sticky top-0 z-10">
                        <tr>
                          <th className="py-3 px-3 w-10 text-center font-semibold">No</th>
                          <th className="py-3 px-3 w-28 font-semibold">Kelas</th>
                          <th className="py-3 px-3 font-semibold">Nama Wali Kelas</th>
                          <th className="py-3 px-3 w-32 text-center font-semibold">Status</th>
                          <th className="py-3 px-3 w-24 text-center font-semibold">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                        {filteredWaliKelas.map((kelas, idx) => {
                          const h = homerooms.find(item => item.kelas === kelas);
                          return (
                            <tr key={kelas} className="hover:bg-[var(--mcm-cream)]/50 transition-colors">
                              <td className="py-2.5 px-3 text-center text-[var(--mcm-text-muted)] tabular-nums">{idx + 1}</td>
                              <td className="py-2.5 px-3 font-semibold text-[var(--mcm-text)]">Kelas {kelas}</td>
                              <td className="py-2.5 px-3">
                                {h?.wali_guru_nama ? (
                                  <span className="font-medium text-[var(--mcm-text)]">{h.wali_guru_nama}</span>
                                ) : (
                                  <span className="text-[var(--mcm-text-muted)] italic">Belum ditentukan</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {h?.wali_guru_nama ? (
                                  <Badge kind="status" tone="success">Aktif</Badge>
                                ) : (
                                  <Badge kind="status" tone="warning">Kosong</Badge>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setWaliKelasTarget(kelas);
                                      setWaliGuruTarget(h?.wali_guru_id || "");
                                    }}
                                    aria-label={`Ubah Wali Kelas ${kelas}`}
                                    className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-primary)] hover:bg-[var(--mcm-cream)] transition-colors"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  {h?.wali_guru_nama && (
                                    <button
                                      type="button"
                                      onClick={() => handleClearWaliRow(kelas)}
                                      aria-label={`Kosongkan Wali Kelas ${kelas}`}
                                      className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)] transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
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
          </div>
        );
      })()}

      {/* ================= TAB 5: DATABASE SISWA (CRUD + PAGINATION + DRAWER + EXCEL) ================= */}
      {activeTab === "siswa" && (
        <Card variant="default" className="space-y-4">
          <CardHeader
            title={
              <span className="inline-flex items-center gap-2">
                <span>Database Peserta Didik</span>
                <Badge kind="count" tone="neutral">{allSiswa.length} Siswa</Badge>
              </span>
            }
            description="Kelola tambah, ubah, hapus, impor Excel, dan pencarian data siswa aktif per rombongan belajar."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center justify-center font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px] px-3 text-[13px] gap-1.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] border border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)]">
                  <Upload className="w-4 h-4" />
                  <span>Impor Excel</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleSiswaExcelUpload}
                    className="hidden"
                  />
                </label>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={openAddSiswaModal}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  Tambah Siswa
                </Button>
              </div>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--mcm-border)]">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchSiswaQuery}
                onChange={e => {
                  setSearchSiswaQuery(e.target.value);
                  setSiswaPage(1);
                }}
                placeholder="Cari nama siswa, NIS, atau NISN..."
                className={getFormInputClass(false, "pl-9")}
              />
            </div>

            <select
              aria-label="Filter rombel siswa"
              value={filterSiswaKelas}
              onChange={e => {
                setFilterSiswaKelas(e.target.value);
                setSiswaPage(1);
              }}
              className={getFormInputClass(false)}
            >
              <option value="all">Semua Rombel ({sortedKelas.length})</option>
              {sortedKelas.map(k => (
                <option key={k} value={k}>
                  Kelas {k}
                </option>
              ))}
            </select>
          </div>

          {paginatedSiswa.length === 0 ? (
            <EmptyState
              icon={<GraduationCap className="w-5 h-5" />}
              title="Data Siswa Tidak Ditemukan"
              description={
                searchSiswaQuery || filterSiswaKelas !== "all"
                  ? "Tidak ada siswa yang cocok dengan filter rombel atau kata kunci pencarian."
                  : "Belum ada data siswa terdaftar. Tambahkan secara manual atau impor file Excel."
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] max-h-[550px] overflow-y-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-3 w-12 text-center font-semibold">No</th>
                    <th className="py-3 px-3 w-28 font-semibold">NIS</th>
                    <th className="py-3 px-3 w-32 font-semibold">NISN</th>
                    <th className="py-3 px-3 font-semibold">Nama Lengkap Siswa</th>
                    <th className="py-3 px-3 w-16 text-center font-semibold">L/P</th>
                    <th className="py-3 px-3 w-24 text-center font-semibold">Rombel</th>
                    <th className="py-3 px-3 w-28 text-center font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                  {paginatedSiswa.map((s, idx) => (
                    <tr
                      key={s.id || s.nis}
                      onClick={() => setSelectedSiswaDrawer(s)}
                      className="hover:bg-[var(--mcm-cream)]/60 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-3 text-center text-[var(--mcm-text-muted)] tabular-nums">
                        {(Math.min(siswaPage, totalSiswaPages) - 1) * SISWA_PER_PAGE + idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--mcm-text-secondary)]">{s.nis}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--mcm-text-muted)]">{s.nisn || "-"}</td>
                      <td className="py-2.5 px-3 font-semibold text-[var(--mcm-text)]">{s.nama_siswa}</td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge kind="count" tone={s.jenis_kelamin === "L" ? "info" : "neutral"}>
                          {s.jenis_kelamin || "-"}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge kind="count" tone="success">{s.kelas}</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-center" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedSiswaDrawer(s)}
                            aria-label={`Detail ${s.nama_siswa}`}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-text-secondary)] hover:bg-[var(--mcm-surface-muted)]"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditSiswaModal(s)}
                            aria-label={`Edit ${s.nama_siswa}`}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-primary)] hover:bg-[var(--mcm-cream)]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSiswa(s)}
                            aria-label={`Hapus ${s.nama_siswa}`}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalSiswaPages > 1 && (
            <div className="flex flex-wrap items-center justify-between pt-3 border-t border-[var(--mcm-border)] text-[13px] gap-2">
              <span className="text-[var(--mcm-text-muted)] tabular-nums">
                Menampilkan {(Math.min(siswaPage, totalSiswaPages) - 1) * SISWA_PER_PAGE + 1}–
                {Math.min(Math.min(siswaPage, totalSiswaPages) * SISWA_PER_PAGE, filteredSiswaList.length)} dari{" "}
                {filteredSiswaList.length} siswa
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={siswaPage <= 1}
                  onClick={() => setSiswaPage(prev => Math.max(1, prev - 1))}
                >
                  Sebelumnya
                </Button>
                <span className="px-2 font-semibold tabular-nums text-[var(--mcm-text)]">
                  {Math.min(siswaPage, totalSiswaPages)} / {totalSiswaPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={siswaPage >= totalSiswaPages}
                  onClick={() => setSiswaPage(prev => Math.min(totalSiswaPages, prev + 1))}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* SLIDE-OVER DRAWER DETAIL SISWA */}
      {selectedSiswaDrawer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Detail Peserta Didik"
          onClick={() => setSelectedSiswaDrawer(null)}
        >
          <div
            className="w-full max-w-md bg-[var(--mcm-surface)] h-full shadow-[var(--mcm-shadow-lg)] border-l border-[var(--mcm-border)] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[var(--mcm-border)] flex items-start justify-between gap-3">
              <div>
                <Badge kind="count" tone="success">Kelas {selectedSiswaDrawer.kelas}</Badge>
                <h3 className="text-[17px] font-semibold text-[var(--mcm-text)] mt-2">
                  {selectedSiswaDrawer.nama_siswa}
                </h3>
                <p className="text-[13px] text-[var(--mcm-text-muted)] font-mono tabular-nums">
                  NIS: {selectedSiswaDrawer.nis}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSiswaDrawer(null)}
                aria-label="Tutup panel detail siswa"
                className="min-w-[44px] min-h-[44px] rounded-[var(--mcm-radius-sm)] flex items-center justify-center text-[var(--mcm-text-muted)] hover:bg-[var(--mcm-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 flex-1 overflow-y-auto text-[14px]">
              <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] flex justify-between">
                <span className="text-[var(--mcm-text-muted)]">NISN</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--mcm-text)]">
                  {selectedSiswaDrawer.nisn || "-"}
                </span>
              </div>
              <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] flex justify-between">
                <span className="text-[var(--mcm-text-muted)]">Jenis Kelamin</span>
                <span className="font-semibold text-[var(--mcm-text)]">
                  {selectedSiswaDrawer.jenis_kelamin === "L"
                    ? "Laki-Laki"
                    : selectedSiswaDrawer.jenis_kelamin === "P"
                    ? "Perempuan"
                    : "-"}
                </span>
              </div>
              <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] flex justify-between">
                <span className="text-[var(--mcm-text-muted)]">Rombongan Belajar</span>
                <span className="font-semibold text-[var(--mcm-text)]">Kelas {selectedSiswaDrawer.kelas}</span>
              </div>
              <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] flex justify-between">
                <span className="text-[var(--mcm-text-muted)]">Orang Tua / Wali</span>
                <span className="font-semibold text-[var(--mcm-text)]">{selectedSiswaDrawer.nama_ortu || "-"}</span>
              </div>
              <div className="p-3.5 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] border border-[var(--mcm-cream-border)] flex justify-between">
                <span className="text-[var(--mcm-text-muted)]">Wali Kelas</span>
                <span className="font-semibold text-[var(--mcm-primary)]">
                  {homerooms.find(h => isSameKelas(h.kelas, selectedSiswaDrawer.kelas))?.wali_guru_nama || "Belum ditentukan"}
                </span>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--mcm-border)] flex items-center justify-between gap-2 bg-[var(--mcm-surface-muted)]/60">
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Trash2 className="w-4 h-4" />}
                onClick={() => handleDeleteSiswa(selectedSiswaDrawer)}
              >
                Hapus Siswa
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Edit3 className="w-4 h-4" />}
                onClick={() => {
                  const target = selectedSiswaDrawer;
                  setSelectedSiswaDrawer(null);
                  openEditSiswaModal(target);
                }}
              >
                Ubah Data
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PRATINJAU IMPOR EXCEL SISWA */}
      {siswaImportPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <Card variant="default" className="w-full max-w-3xl max-h-[85vh] flex flex-col space-y-4">
            <CardHeader
              title={`Pratinjau Validasi Impor Siswa — ${siswaImportPreview.fileName}`}
              description={`${siswaImportPreview.rows.filter(r => r.valid).length} baris valid siap impor, ${siswaImportPreview.rows.filter(r => !r.valid).length} baris perlu diperbaiki/dilewati.`}
              action={
                <Button variant="ghost" size="sm" onClick={() => setSiswaImportPreview(null)}>
                  Tutup
                </Button>
              }
            />
            <div className="overflow-y-auto border border-[var(--mcm-border)] rounded-[var(--mcm-radius-sm)] flex-1">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[var(--mcm-surface-muted)] border-b border-[var(--mcm-border)] sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">NIS</th>
                    <th className="py-2.5 px-3 font-semibold">NISN</th>
                    <th className="py-2.5 px-3 font-semibold">Nama Siswa</th>
                    <th className="py-2.5 px-3 font-semibold">Kelas</th>
                    <th className="py-2.5 px-3 font-semibold">Status Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mcm-border)]">
                  {siswaImportPreview.rows.slice(0, 60).map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3 font-mono tabular-nums">{r.nis || "-"}</td>
                      <td className="py-2 px-3 font-mono tabular-nums">{r.nisn || "-"}</td>
                      <td className="py-2 px-3 font-medium">{r.nama || "-"}</td>
                      <td className="py-2 px-3">{r.kelas || "-"}</td>
                      <td className="py-2 px-3">
                        {r.valid ? (
                          <Badge kind="status" tone="success">Valid</Badge>
                        ) : (
                          <Badge kind="status" tone="danger">{r.reason}</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
              <Button variant="secondary" onClick={() => setSiswaImportPreview(null)}>
                Batal
              </Button>
              <Button
                variant="primary"
                disabled={siswaImportPreview.rows.filter(r => r.valid).length === 0}
                onClick={handleConfirmSiswaImport}
              >
                Impor {siswaImportPreview.rows.filter(r => r.valid).length} Siswa Valid
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT SISWA */}
      {isSiswaModalOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card variant="default" className="max-w-md w-full space-y-4">
            <CardHeader
              title={editingSiswa ? "Ubah Data Siswa" : "Tambah Peserta Didik Baru"}
              action={
                <button
                  type="button"
                  onClick={() => setIsSiswaModalOpen(false)}
                  aria-label="Tutup dialog"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-[var(--mcm-radius-sm)] flex items-center justify-center text-[var(--mcm-text-muted)] hover:bg-[var(--mcm-surface-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              }
            />
            <form onSubmit={handleSaveSiswa} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <FormField id="siswa-nis" label="NIS" required>
                  <input
                    id="siswa-nis"
                    type="text"
                    required
                    value={formSiswaNis}
                    onChange={e => setFormSiswaNis(e.target.value)}
                    className={getFormInputClass(false, "font-mono tabular-nums")}
                  />
                </FormField>
                <FormField id="siswa-nisn" label="NISN">
                  <input
                    id="siswa-nisn"
                    type="text"
                    value={formSiswaNisn}
                    onChange={e => setFormSiswaNisn(e.target.value)}
                    className={getFormInputClass(false, "font-mono tabular-nums")}
                  />
                </FormField>
              </div>

              <FormField id="siswa-nama" label="Nama Lengkap Siswa" required>
                <input
                  id="siswa-nama"
                  type="text"
                  required
                  value={formSiswaNama}
                  onChange={e => setFormSiswaNama(e.target.value)}
                  className={getFormInputClass(false)}
                />
              </FormField>

              <div className="grid grid-cols-2 gap-3">
                <FormField id="siswa-jk" label="Jenis Kelamin">
                  <select
                    id="siswa-jk"
                    value={formSiswaJk}
                    onChange={e => setFormSiswaJk(e.target.value as "L" | "P")}
                    className={getFormInputClass(false)}
                  >
                    <option value="L">Laki-Laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </FormField>
                <FormField id="siswa-kelas" label="Rombel / Kelas" required>
                  <input
                    id="siswa-kelas"
                    type="text"
                    required
                    list="rombel-options-list"
                    value={formSiswaKelas}
                    onChange={e => setFormSiswaKelas(e.target.value)}
                    placeholder="Misal: VII A / 10A"
                    className={getFormInputClass(false)}
                  />
                  <datalist id="rombel-options-list">
                    {sortedKelas.map(k => (
                      <option key={k} value={k} />
                    ))}
                  </datalist>
                </FormField>
              </div>

              <FormField id="siswa-ortu" label="Nama Orang Tua / Wali">
                <input
                  id="siswa-ortu"
                  type="text"
                  value={formSiswaOrtu}
                  onChange={e => setFormSiswaOrtu(e.target.value)}
                  className={getFormInputClass(false)}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
                <Button variant="secondary" onClick={() => setIsSiswaModalOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary">
                  Simpan Siswa
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* ================= TAB 6: MANAJEMEN MAPEL / KKM & EKSTRAKURIKULER ================= */}
      {/* ================= TAB KESISWAAN: RIWAYAT, PINDAH, NAIK, ALUMNI, RESTORE ================= */}
      {activeTab === "riwayat" && (
        <RiwayatSiswaPanel
          madrasahId={madrasahId}
          config={config}
          initialStudentId={selectedHistoryStudentId}
          refreshTick={kesiswaanRefreshTick}
          onJumpToPindah={(s) => {
            setSelectedPindahStudent(s);
            setActiveTab("pindah");
          }}
          onJumpToRestore={(s) => {
            setSelectedRestoreStudent(s);
            setActiveTab("restore");
          }}
          onSuccess={(text) => setMessage({ type: "success", text })}
          onError={(text) => setMessage({ type: "error", text })}
        />
      )}

      {activeTab === "pindah" && (
        <PindahKelasPanel
          madrasahId={madrasahId}
          sortedKelas={sortedKelas}
          activePeriod={effectiveActivePeriod}
          preselectedStudent={selectedPindahStudent}
          refreshTick={kesiswaanRefreshTick}
          onSuccess={(text) => {
            setKesiswaanRefreshTick(t => t + 1);
            refreshData(true);
            onMasterDataUpdated?.();
            setMessage({ type: "success", text });
          }}
          onError={(text) => setMessage({ type: "error", text })}
        />
      )}

      {activeTab === "naik" && (
        <NaikKelasWizard
          madrasahId={madrasahId}
          sortedKelas={sortedKelas}
          activePeriod={effectiveActivePeriod}
          academicPeriods={periods}
          onSuccess={(text) => {
            setKesiswaanRefreshTick(t => t + 1);
            refreshData(true);
            onMasterDataUpdated?.();
            setMessage({ type: "success", text });
          }}
          onError={(text) => setMessage({ type: "error", text })}
        />
      )}

      {activeTab === "alumni" && (
        <DataAlumniPanel
          madrasahId={madrasahId}
          config={config}
          refreshTick={kesiswaanRefreshTick}
          onViewHistory={(s) => {
            setSelectedHistoryStudentId(s.id);
            setActiveTab("riwayat");
          }}
          onSuccess={(text) => {
            setKesiswaanRefreshTick(t => t + 1);
            refreshData(true);
            onMasterDataUpdated?.();
            setMessage({ type: "success", text });
          }}
          onError={(text) => setMessage({ type: "error", text })}
        />
      )}

      {activeTab === "restore" && (
        <MutasiRestorePanel
          madrasahId={madrasahId}
          config={config}
          sortedKelas={sortedKelas}
          preselectedStudent={selectedRestoreStudent}
          refreshTick={kesiswaanRefreshTick}
          onViewHistory={(s) => {
            setSelectedHistoryStudentId(s.id);
            setActiveTab("riwayat");
          }}
          onSuccess={(text) => {
            setKesiswaanRefreshTick(t => t + 1);
            refreshData(true);
            onMasterDataUpdated?.();
            setMessage({ type: "success", text });
          }}
          onError={(text) => setMessage({ type: "error", text })}
        />
      )}

      {/* MODAL SOFT DELETE SISWA (MUTASI KELUAR / ARSIP TERHAPUS) */}
      {softDeleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmSoftDeleteSiswa}
            className="w-full max-w-md rounded-[var(--mcm-radius-lg)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] p-5 space-y-4"
          >
            <div>
              <h4 className="text-[16px] font-bold text-[var(--mcm-text)]">
                Nonaktifkan Siswa: {softDeleteTarget.nama_siswa}
              </h4>
              <p className="text-[13px] text-[var(--mcm-text-muted)]">
                NIS {softDeleteTarget.nis} • Kelas {softDeleteTarget.kelas}. Rekam nilai & rapor tetap <strong>100% tersimpan aman</strong> dan dapat dipulihkan lewat menu <strong>Mutasi & Restore</strong>.
              </p>
            </div>
            <FormField id="sd-mode" label="Alasan Penonaktifan">
              <select
                id="sd-mode"
                value={softDeleteMode}
                onChange={(e) => setSoftDeleteMode(e.target.value as "mutasi_keluar" | "terhapus")}
                className={getFormInputClass(false)}
              >
                <option value="mutasi_keluar">Mutasi Keluar (Pindah Sekolah)</option>
                <option value="terhapus">Hapus dari Daftar Aktif (Salah Entri / Duplikat)</option>
              </select>
            </FormField>
            <FormField id="sd-tanggal" label="Tanggal">
              <input
                id="sd-tanggal"
                type="date"
                value={softDeleteDate}
                onChange={(e) => setSoftDeleteDate(e.target.value)}
                className={getFormInputClass(false)}
              />
            </FormField>
            {softDeleteMode === "mutasi_keluar" && (
              <FormField id="sd-tujuan" label="Sekolah Tujuan (Opsional)">
                <input
                  id="sd-tujuan"
                  value={softDeleteSekolahTujuan}
                  onChange={(e) => setSoftDeleteSekolahTujuan(e.target.value)}
                  placeholder="Mis. MTsN 1 Blitar"
                  className={getFormInputClass(false)}
                />
              </FormField>
            )}
            <FormField id="sd-alasan" label="Catatan / Alasan">
              <input
                id="sd-alasan"
                value={softDeleteAlasan}
                onChange={(e) => setSoftDeleteAlasan(e.target.value)}
                placeholder={softDeleteMode === "mutasi_keluar" ? "Mis. ikut pindah domisili orang tua" : "Mis. duplikat data impor"}
                className={getFormInputClass(false)}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
              <Button type="button" variant="secondary" onClick={() => setSoftDeleteTarget(null)}>
                Batal
              </Button>
              <Button type="submit" variant="danger">
                {softDeleteMode === "mutasi_keluar" ? "Simpan Mutasi Keluar" : "Arsipkan (Soft Delete)"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "kurikulum" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              ariaLabel="Sub-menu Kurikulum"
              activeId={kurikulumSubTab}
              onChange={id => setKurikulumSubTab(id as "mapel" | "ekskul")}
              items={[
                { id: "mapel", label: "Mata Pelajaran & KKM", icon: <BookOpen className="w-4 h-4" />, badge: mapelList.length },
                { id: "ekskul", label: "Ekstrakurikuler", icon: <Layers className="w-4 h-4" />, badge: ekskulList.length },
              ]}
            />
            {kurikulumSubTab === "mapel" && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleResetMapelKurikulum}
                leftIcon={<RotateCcw className="w-4 h-4" />}
              >
                Reset ke Standar KMA 1503
              </Button>
            )}
          </div>

          {kurikulumSubTab === "mapel" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <Card variant="cream" className="space-y-4 h-fit">
                <CardHeader
                  title="Tambah Mata Pelajaran"
                  description="Perubahan KKM dan mapel tersinkronisasi ke Penilaian Guru, Leger, dan Rapor."
                />
                <form onSubmit={handleAddMapel} className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <FormField id="mapel-kode" label="Kode Mapel" required>
                      <input
                        id="mapel-kode"
                        type="text"
                        required
                        value={newMapelKode}
                        onChange={e => setNewMapelKode(e.target.value.toUpperCase())}
                        placeholder="MTK / FIK"
                        className={getFormInputClass(false, "font-mono")}
                      />
                    </FormField>
                    <FormField id="mapel-kkm" label="KKM / KKTP" required>
                      <input
                        id="mapel-kkm"
                        type="number"
                        min={60}
                        max={100}
                        required
                        value={newMapelKkm}
                        onChange={e => setNewMapelKkm(Number(e.target.value))}
                        className={getFormInputClass(false, "font-mono tabular-nums")}
                      />
                    </FormField>
                  </div>

                  <FormField id="mapel-nama" label="Nama Mata Pelajaran" required>
                    <input
                      id="mapel-nama"
                      type="text"
                      required
                      value={newMapelNama}
                      onChange={e => setNewMapelNama(e.target.value)}
                      placeholder="Contoh: Bahasa Inggris"
                      className={getFormInputClass(false)}
                    />
                  </FormField>

                  <div className="grid grid-cols-2 gap-3">
                    <FormField id="mapel-kel" label="Kelompok">
                      <select
                        id="mapel-kel"
                        value={newMapelKelompok}
                        onChange={e => setNewMapelKelompok(e.target.value as "A" | "B" | "C")}
                        className={getFormInputClass(false)}
                      >
                        <option value="A">A (PAI & B. Arab)</option>
                        <option value="B">B (Umum)</option>
                        <option value="C">C (Pilihan / Mulok)</option>
                      </select>
                    </FormField>
                    <FormField id="mapel-fase" label="Fase">
                      <select
                        id="mapel-fase"
                        value={newMapelFase}
                        onChange={e => setNewMapelFase(e.target.value as "D" | "E" | "F")}
                        className={getFormInputClass(false)}
                      >
                        <option value="D">Fase D (MTs)</option>
                        <option value="E">Fase E (MA X)</option>
                        <option value="F">Fase F (MA XI-XII)</option>
                      </select>
                    </FormField>
                  </div>

                  <Button type="submit" variant="primary" className="w-full" leftIcon={<Plus className="w-4 h-4" />}>
                    Tambah Mata Pelajaran
                  </Button>
                </form>
              </Card>

              <Card variant="default" className="lg:col-span-2 space-y-4">
                <CardHeader
                  title={
                    <span className="inline-flex items-center gap-2">
                      <span>Daftar Mata Pelajaran & KKTP</span>
                      <Badge kind="count" tone="neutral">{mapelList.length}</Badge>
                    </span>
                  }
                  description="Gunakan tombol panah atas/bawah untuk mengatur urutan tampil pada Leger dan Rapor."
                />
                {mapelList.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen className="w-5 h-5" />}
                    title="Belum Ada Mata Pelajaran"
                    description="Tambahkan mata pelajaran baru atau muat standar baku KMA 1503."
                  />
                ) : (
                  <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] max-h-[500px] overflow-y-auto">
                    <table className="w-full text-[13px] text-left">
                      <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] sticky top-0 z-10">
                        <tr>
                          <th className="py-3 px-3 w-20 text-center font-semibold">Urutan</th>
                          <th className="py-3 px-3 w-20 font-semibold">Kode</th>
                          <th className="py-3 px-3 font-semibold">Nama Mata Pelajaran</th>
                          <th className="py-3 px-3 w-20 text-center font-semibold">Kel.</th>
                          <th className="py-3 px-3 w-28 text-center font-semibold">KKM / KKTP</th>
                          <th className="py-3 px-3 w-24 text-center font-semibold">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                        {mapelList.map((m, idx) => (
                          <tr key={m.id} className="hover:bg-[var(--mcm-cream)]/50 transition-colors">
                            <td className="py-2.5 px-3 text-center">
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveMapel(idx, "up")}
                                  aria-label={`Naikkan urutan ${m.nama_mapel}`}
                                  className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded text-[var(--mcm-text-secondary)] hover:bg-[var(--mcm-surface-muted)] disabled:opacity-30"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === mapelList.length - 1}
                                  onClick={() => handleMoveMapel(idx, "down")}
                                  aria-label={`Turunkan urutan ${m.nama_mapel}`}
                                  className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded text-[var(--mcm-text-secondary)] hover:bg-[var(--mcm-surface-muted)] disabled:opacity-30"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-[var(--mcm-primary)]">{m.kode_mapel}</td>
                            <td className="py-2.5 px-3 font-medium text-[var(--mcm-text)]">{m.nama_mapel}</td>
                            <td className="py-2.5 px-3 text-center">
                              <Badge kind="count" tone="neutral">{m.kelompok}</Badge>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <Badge kind="status" tone="success" hideDefaultIcon>
                                KKTP {m.kkm}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingMapel({ ...m })}
                                  aria-label={`Edit ${m.nama_mapel}`}
                                  className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-primary)] hover:bg-[var(--mcm-cream)]"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMapel(m)}
                                  aria-label={`Hapus ${m.nama_mapel}`}
                                  className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}

          {kurikulumSubTab === "ekskul" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <Card variant="cream" className="space-y-4 h-fit">
                <CardHeader
                  title="Tambah Ekstrakurikuler"
                  description="Daftar kegiatan pengembangan diri siswa yang dapat dipilih oleh Wali Kelas."
                />
                <form onSubmit={handleAddEkskul} className="space-y-3.5">
                  <FormField id="ekskul-nama" label="Nama Ekstrakurikuler" required>
                    <input
                      id="ekskul-nama"
                      type="text"
                      required
                      value={newEkskulNama}
                      onChange={e => setNewEkskulNama(e.target.value)}
                      placeholder="Contoh: Pramuka / Paskibra / PMR"
                      className={getFormInputClass(false)}
                    />
                  </FormField>
                  <FormField id="ekskul-pembina" label="Akun Guru Pembina (Penunjukan Admin)">
                    <input
                      id="ekskul-pembina"
                      type="text"
                      list="ekskul-pembina-guru-list"
                      value={newEkskulPembina}
                      onChange={e => setNewEkskulPembina(e.target.value)}
                      placeholder="Pilih atau ketik nama / @username guru"
                      className={getFormInputClass(false)}
                    />
                    <datalist id="ekskul-pembina-guru-list">
                      {teachers.map((g) => (
                        <option key={g.id} value={`${g.nama_user} (@${g.username})`} />
                      ))}
                    </datalist>
                  </FormField>
                  <div className="space-y-2">
                    <Button type="submit" variant="primary" className="w-full" leftIcon={<Plus className="w-4 h-4" />}>
                      Simpan Ekstrakurikuler
                    </Button>
                    {justSavedSection === "ekskul" && (
                      <Badge kind="status" tone="success" className="w-full justify-center">
                        Ekstrakurikuler tersimpan
                      </Badge>
                    )}
                  </div>
                </form>
              </Card>

              <Card variant="default" className="lg:col-span-2 space-y-4">
                <CardHeader
                  title={
                    <span className="inline-flex items-center gap-2">
                      <span>Daftar Ekstrakurikuler</span>
                      <Badge kind="count" tone="neutral">{ekskulList.length}</Badge>
                    </span>
                  }
                />
                {ekskulList.length === 0 ? (
                  <EmptyState
                    icon={<Layers className="w-5 h-5" />}
                    title="Belum Ada Ekstrakurikuler"
                    description="Tambahkan kegiatan ekstrakurikuler madrasah melalui formulir di samping."
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {ekskulList.map((eks, idx) => (
                      <div
                        key={eks.id}
                        className="p-3.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-cream)]/60 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold text-[var(--mcm-text)] truncate">
                              {idx + 1}. {eks.nama_ekskul}
                            </p>
                            <p className="text-[12px] text-[var(--mcm-text-muted)] truncate">
                              Pembina: {eks.pembina || "Belum ditunjuk"}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteEkskul(eks)}
                            aria-label={`Hapus ekstrakurikuler ${eks.nama_ekskul}`}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)] shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        {(() => {
                          const matched = teachers.find(
                            (g) =>
                              `${g.nama_user} (@${g.username})` === (eks.pembina || "") ||
                              g.nama_user === (eks.pembina || "") ||
                              g.username === (eks.pembina || "").replace(/^@+/, "")
                          );
                          const selectedVal = matched ? `${matched.nama_user} (@${matched.username})` : "";
                          return (
                            <select
                              aria-label={`Tunjuk guru pembina untuk ${eks.nama_ekskul}`}
                              value={selectedVal}
                              onChange={(e) => {
                                const res = updateEkskulPembina(madrasahId, eks.id, e.target.value);
                                setMessage({ type: res.success ? "success" : "error", text: res.message });
                                if (res.success) {
                                  refreshData(true);
                                  onMasterDataUpdated?.();
                                }
                              }}
                              className="w-full min-h-[36px] px-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[12px] text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)]"
                            >
                              <option value="">-- Tunjuk akun guru pembina --</option>
                              {teachers.map((g) => (
                                <option key={g.id} value={`${g.nama_user} (@${g.username})`}>
                                  {g.nama_user} (@{g.username})
                                </option>
                              ))}
                            </select>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      {/* MODAL EDIT MAPEL */}
      {editingMapel && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card variant="default" className="max-w-md w-full space-y-4">
            <CardHeader
              title="Ubah Mata Pelajaran & KKTP"
              action={
                <button
                  type="button"
                  onClick={() => setEditingMapel(null)}
                  aria-label="Tutup dialog"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-[var(--mcm-radius-sm)] flex items-center justify-center text-[var(--mcm-text-muted)] hover:bg-[var(--mcm-surface-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              }
            />
            <form onSubmit={handleSaveEditMapel} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <FormField id="edit-mapel-kode" label="Kode" required>
                  <input
                    id="edit-mapel-kode"
                    type="text"
                    required
                    value={editingMapel.kode_mapel}
                    onChange={e => setEditingMapel({ ...editingMapel, kode_mapel: e.target.value.toUpperCase() })}
                    className={getFormInputClass(false, "font-mono")}
                  />
                </FormField>
                <FormField id="edit-mapel-kkm" label="KKM / KKTP" required>
                  <input
                    id="edit-mapel-kkm"
                    type="number"
                    min={60}
                    max={100}
                    required
                    value={editingMapel.kkm}
                    onChange={e => setEditingMapel({ ...editingMapel, kkm: Number(e.target.value) })}
                    className={getFormInputClass(false, "font-mono tabular-nums")}
                  />
                </FormField>
              </div>
              <FormField id="edit-mapel-nama" label="Nama Mata Pelajaran" required>
                <input
                  id="edit-mapel-nama"
                  type="text"
                  required
                  value={editingMapel.nama_mapel}
                  onChange={e => setEditingMapel({ ...editingMapel, nama_mapel: e.target.value })}
                  className={getFormInputClass(false)}
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField id="edit-mapel-kel" label="Kelompok">
                  <select
                    id="edit-mapel-kel"
                    value={editingMapel.kelompok}
                    onChange={e => setEditingMapel({ ...editingMapel, kelompok: e.target.value as "A" | "B" | "C" })}
                    className={getFormInputClass(false)}
                  >
                    <option value="A">A (PAI & B. Arab)</option>
                    <option value="B">B (Umum)</option>
                    <option value="C">C (Pilihan / Mulok)</option>
                  </select>
                </FormField>
                <FormField id="edit-mapel-urutan" label="Urutan">
                  <input
                    id="edit-mapel-urutan"
                    type="number"
                    min={1}
                    value={editingMapel.urutan ?? 1}
                    onChange={e => setEditingMapel({ ...editingMapel, urutan: Number(e.target.value) })}
                    className={getFormInputClass(false, "font-mono tabular-nums")}
                  />
                </FormField>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
                <Button variant="secondary" onClick={() => setEditingMapel(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary">
                  Simpan Mapel
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* ================= TAB 7: RIWAYAT / LOG LOGIN SELURUH USER ================= */}
      {activeTab === "logs" && (
        <Card variant="default" className="space-y-4">
          <CardHeader
            title={
              <span className="inline-flex items-center gap-2">
                <span>Riwayat Login Pengguna ({config.jenjang})</span>
                <Badge kind="count" tone="neutral">{loginLogs.length} Sesi</Badge>
              </span>
            }
            description="Memantau aktivitas masuk guru, wali kelas, kepala madrasah, dan operator."
            action={
              <Button
                variant="danger"
                size="sm"
                disabled={loginLogs.length === 0}
                onClick={handleClearLogs}
                leftIcon={<Trash2 className="w-4 h-4" />}
              >
                Bersihkan Log
              </Button>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[var(--mcm-border)]">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={logSearchQuery}
                onChange={e => {
                  setLogSearchQuery(e.target.value);
                  setLogsPage(1);
                }}
                placeholder="Cari pengguna / perangkat..."
                className={getFormInputClass(false, "pl-9")}
              />
            </div>

            <div className="relative">
              <Calendar className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                aria-label="Filter tanggal login"
                value={logFilterDate}
                onChange={e => {
                  setLogFilterDate(e.target.value);
                  setLogsPage(1);
                }}
                className={getFormInputClass(false, "pl-9")}
              />
            </div>

            <select
              aria-label="Filter peran pengguna"
              value={logFilterRole}
              onChange={e => {
                setLogFilterRole(e.target.value);
                setLogsPage(1);
              }}
              className={getFormInputClass(false)}
            >
              <option value="all">Semua Peran</option>
              <option value="admin">Operator (Admin)</option>
              <option value="kamad">Kepala Madrasah</option>
              <option value="guru_walikelas">Wali Kelas (Ganda)</option>
              <option value="wali_kelas">Wali Kelas</option>
              <option value="guru">Guru Mapel</option>
              <option value="unknown">Gagal Login (Tidak Dikenal)</option>
            </select>

            <select
              aria-label="Filter status login"
              value={logFilterStatus}
              onChange={e => {
                setLogFilterStatus(e.target.value);
                setLogsPage(1);
              }}
              className={getFormInputClass(false)}
            >
              <option value="all">Semua Status</option>
              <option value="success">Berhasil</option>
              <option value="failed">Gagal</option>
            </select>
          </div>

          {paginatedLogs.length === 0 ? (
            <EmptyState
              icon={<Shield className="w-5 h-5" />}
              title="Belum Ada Riwayat Login"
              description={
                logSearchQuery || logFilterDate || logFilterRole !== "all" || logFilterStatus !== "all"
                  ? "Tidak ada catatan login yang cocok dengan filter tanggal, peran, atau kata kunci."
                  : "Aktivitas masuk pengguna akan tercatat otomatis di sini."
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] max-h-[540px] overflow-y-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center font-semibold">No</th>
                    <th className="py-3 px-3 w-40 font-semibold">Waktu (WIB)</th>
                    <th className="py-3 px-3 font-semibold">Nama Pengguna</th>
                    <th className="py-3 px-3 w-28 font-semibold">Username</th>
                    <th className="py-3 px-3 w-36 font-semibold">Hak Akses</th>
                    <th className="py-3 px-3 font-semibold">Perangkat</th>
                    <th className="py-3 px-3 w-28 text-center font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                  {paginatedLogs.map((log, idx) => {
                    let roleTone: "neutral" | "info" | "success" | "warning" | "danger" = "neutral";
                    let roleText = "Guru Mapel";
                    if (log.role === "admin") {
                      roleTone = "info";
                      roleText = "Operator";
                    } else if (log.role === "kamad") {
                      roleTone = "success";
                      roleText = "Kepala Madrasah";
                    } else if (log.role === "guru_walikelas" || log.role === "wali_kelas") {
                      roleTone = "info";
                      roleText = "Wali Kelas";
                    } else if (log.role === "unknown") {
                      roleTone = "danger";
                      roleText = "Tidak Dikenal";
                    }

                    return (
                      <tr key={log.id} className="hover:bg-[var(--mcm-cream)]/50 transition-colors">
                        <td className="py-2.5 px-3 text-center text-[var(--mcm-text-muted)] tabular-nums">
                          {(Math.min(logsPage, totalLogPages) - 1) * LOGS_PER_PAGE + idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[12px] tabular-nums text-[var(--mcm-text-secondary)] whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[var(--mcm-text)]">{log.nama_user}</td>
                        <td className="py-2.5 px-3 font-mono text-[var(--mcm-primary)]">
                          {formatUsernameHandle(log.username)}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge kind="status" tone={roleTone} hideDefaultIcon>
                            {roleText}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--mcm-text-muted)] text-[12px]">
                          <div className="flex items-center gap-1.5">
                            <Laptop className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-[200px]">{log.browser_device}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {log.status === "success" ? (
                            <Badge kind="status" tone="success">Berhasil</Badge>
                          ) : (
                            <Badge kind="status" tone="danger">Gagal</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalLogPages > 1 && (
            <div className="flex flex-wrap items-center justify-between pt-3 border-t border-[var(--mcm-border)] text-[13px] gap-2">
              <span className="text-[var(--mcm-text-muted)] tabular-nums">
                Menampilkan {(Math.min(logsPage, totalLogPages) - 1) * LOGS_PER_PAGE + 1}–
                {Math.min(Math.min(logsPage, totalLogPages) * LOGS_PER_PAGE, filteredLogs.length)} dari{" "}
                {filteredLogs.length} sesi
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={logsPage <= 1}
                  onClick={() => setLogsPage(prev => Math.max(1, prev - 1))}
                >
                  Sebelumnya
                </Button>
                <span className="px-2 font-semibold tabular-nums">
                  {Math.min(logsPage, totalLogPages)} / {totalLogPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={logsPage >= totalLogPages}
                  onClick={() => setLogsPage(prev => Math.min(totalLogPages, prev + 1))}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* ================= TAB 8: PENGATURAN & BACKUP (SUB-TABS: UMUM, PENILAIAN, TENGGAT, BACKUP) ================= */}
      {activeTab === "pengaturan" && (
        <div className="space-y-5 max-w-4xl">
          <Tabs
            ariaLabel="Sub-menu Pengaturan Madrasah"
            activeId={pengaturanSubTab}
            onChange={id => setPengaturanSubTab(id as "umum" | "penilaian" | "tenggat" | "backup")}
            items={[
              { id: "umum", label: "Umum", icon: <Settings className="w-4 h-4" /> },
              { id: "penilaian", label: "Penilaian", icon: <Sliders className="w-4 h-4" /> },
              { id: "tenggat", label: "Tenggat", icon: <Calendar className="w-4 h-4" /> },
              { id: "backup", label: "Backup & Restore", icon: <Database className="w-4 h-4" /> },
            ]}
          />

          {pengaturanSubTab === "umum" && (
            <div className="space-y-5">
              {/* Periode Semester Aktif */}
              <Card variant="cream" className="space-y-4">
                <CardHeader
                  title="Semester & Tahun Pelajaran Aktif"
                  description="Perubahan langsung tersinkronisasi dengan bilah navigasi atas, matriks, leger, dan rapor."
                  action={<Badge kind="status" tone="success">{effectiveActivePeriod.label}</Badge>}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {periods.map(p => {
                    const isActive = p.id === effectiveActivePeriod.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectActivePeriod(p.id)}
                        className={`p-3.5 rounded-[var(--mcm-radius-sm)] border text-left transition-colors flex items-center justify-between gap-2 min-h-[64px] ${
                          isActive
                            ? "bg-[var(--mcm-primary)] text-white border-[var(--mcm-primary)] shadow-[var(--mcm-shadow-xs)]"
                            : "bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] border-[var(--mcm-border)] text-[var(--mcm-text)]"
                        }`}
                      >
                        <div>
                          <span className={`text-[12px] block ${isActive ? "text-emerald-100" : "text-[var(--mcm-text-muted)]"}`}>
                            Semester {p.semester === "1" ? "Gasal (1)" : "Genap (2)"}
                          </span>
                          <span className="text-[15px] font-semibold tabular-nums">{p.tahun}</span>
                        </div>
                        {isActive && <Badge kind="status" tone="success" hideDefaultIcon>Aktif</Badge>}
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleAddAcademicYear} className="pt-4 border-t border-[var(--mcm-cream-border)] flex flex-wrap items-end gap-3">
                  <FormField
                    id="tahun-pelajaran-baru"
                    label="Tambah Tahun Pelajaran Baru"
                    helper={`Menghasilkan Semester Gasal & Genap ${newYearInput}/${newYearInput + 1}`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        id="tahun-pelajaran-baru"
                        type="number"
                        min={2024}
                        max={2060}
                        value={newYearInput}
                        onChange={e => setNewYearInput(Number(e.target.value))}
                        className={getFormInputClass(false, "w-28 font-mono tabular-nums")}
                      />
                      <span className="text-[14px] font-mono font-semibold text-[var(--mcm-text-muted)]">
                        /{newYearInput + 1}
                      </span>
                    </div>
                  </FormField>
                  <Button type="submit" variant="secondary" leftIcon={<Plus className="w-4 h-4" />}>
                    Daftarkan Tahun Ajaran
                  </Button>
                  {justSavedSection === "tahun" && (
                    <Badge kind="status" tone="success">Tahun ajaran tersimpan</Badge>
                  )}
                </form>
              </Card>

              {/* Profil Pimpinan & Tanggal Cetak Rapor */}
              <Card variant="default" className="space-y-4">
                <CardHeader
                  title={`Profil Pimpinan & Tanggal Cetak Rapor (${config.jenjang})`}
                  description="Data ini dicetak resmi pada halaman cover, biodata, leger, dan rapor siswa."
                />
                <form onSubmit={handleSaveConfig} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <FormField id="cfg-nama-kamad" label="Nama Kepala Madrasah" required>
                      <input
                        id="cfg-nama-kamad"
                        type="text"
                        required
                        value={cfgNamaKamad}
                        onChange={e => setCfgNamaKamad(e.target.value)}
                        className={getFormInputClass(false)}
                      />
                    </FormField>
                    <FormField id="cfg-nip-kamad" label="NIP Kepala Madrasah (Opsional)">
                      <input
                        id="cfg-nip-kamad"
                        type="text"
                        value={cfgNipKamad}
                        onChange={e => setCfgNipKamad(e.target.value)}
                        className={getFormInputClass(false, "font-mono tabular-nums")}
                      />
                    </FormField>
                    <FormField id="cfg-kota-rapor" label="Kota / Tempat Rapor" required>
                      <input
                        id="cfg-kota-rapor"
                        type="text"
                        required
                        value={cfgKotaTgl}
                        onChange={e => setCfgKotaTgl(e.target.value)}
                        className={getFormInputClass(false)}
                      />
                    </FormField>
                    <FormField
                      id="cfg-tgl-rapor"
                      label="Tanggal Cetak Rapor"
                      helper="Ditampilkan pada kolom pengesahan cetak rapor (mis. 28 Desember 2026)."
                      required
                    >
                      <input
                        id="cfg-tgl-rapor"
                        type="text"
                        required
                        value={cfgTglRapor}
                        onChange={e => setCfgTglRapor(e.target.value)}
                        className={getFormInputClass(false)}
                      />
                    </FormField>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[var(--mcm-border)]">
                    {justSavedSection === "config" && (
                      <Badge kind="status" tone="success">
                        Pengaturan tersimpan
                      </Badge>
                    )}
                    <Button type="submit" variant="primary" leftIcon={<Check className="w-4 h-4" />}>
                      Simpan Pengaturan Madrasah
                    </Button>
                  </div>
                </form>
              </Card>

              {/* Tanda Tangan Digital */}
              <Card variant="default" className="space-y-4">
                <CardHeader
                  title={`Tanda Tangan Digital Kepala Madrasah (${config.jenjang})`}
                  description="Gambar dikompres otomatis agar ringan dan tetap tajam saat pencetakan rapor."
                  action={
                    <Badge kind="status" tone={kamadTtdBase64 ? "success" : "neutral"}>
                      {kamadTtdBase64 ? "Terpasang" : "Belum Diunggah"}
                    </Badge>
                  }
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  <div className="p-4 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-cream)] text-center space-y-2">
                    <span className="text-[12px] text-[var(--mcm-text-muted)] block">Pratinjau Tampilan Rapor</span>
                    <div className="h-20 bg-[var(--mcm-surface)] border border-dashed border-[var(--mcm-border-strong)] rounded-[var(--mcm-radius-sm)] flex items-center justify-center max-w-xs mx-auto">
                      {kamadTtdBase64 ? (
                        <img
                          src={kamadTtdBase64}
                          alt="Tanda Tangan Kepala Madrasah"
                          className="max-h-16 max-w-[150px] object-contain"
                        />
                      ) : (
                        <span className="text-[13px] text-[var(--mcm-text-muted)] italic">Belum ada tanda tangan</span>
                      )}
                    </div>
                    <div className="text-[13px]">
                      <p className="font-semibold text-[var(--mcm-text)]">{config.kepala_madrasah}</p>
                      <p className="text-[12px] text-[var(--mcm-text-muted)] font-mono">NIP: {config.nip_kepala || "-"}</p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <label className="flex flex-col items-center justify-center p-5 rounded-[var(--mcm-radius-sm)] border border-dashed border-[var(--mcm-border-strong)] bg-[var(--mcm-surface-muted)] hover:bg-[var(--mcm-cream)] cursor-pointer transition-colors text-center">
                      <Upload className="w-5 h-5 text-[var(--mcm-primary)] mb-1.5" />
                      <span className="text-[14px] font-semibold text-[var(--mcm-text)]">
                        {kamadTtdBase64 ? "Ganti File Tanda Tangan" : "Unggah Tanda Tangan (PNG/JPG)"}
                      </span>
                      <span className="text-[12px] text-[var(--mcm-text-muted)] mt-0.5">
                        Latar transparan / putih bersih, maks. 3MB
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleUploadKamadTtd}
                        className="hidden"
                      />
                    </label>
                    {kamadTtdBase64 && (
                      <Button
                        variant="danger"
                        size="sm"
                        className="w-full"
                        onClick={handleRemoveKamadTtd}
                        leftIcon={<Trash2 className="w-4 h-4" />}
                      >
                        Hapus Tanda Tangan
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          )}

          {pengaturanSubTab === "penilaian" && (
            <Card variant="default" className="space-y-4">
              <CardHeader
                title="Standar Penilaian & Pembobotan (KMA 1503)"
                description="Kelola rumus pembobotan nilai akhir dan ambang batas ketuntasan (KKM/KKTP) seluruh mata pelajaran."
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Card variant="cream" className="space-y-2">
                  <p className="text-[14px] font-semibold text-[var(--mcm-text)]">Audit Pembobotan & Rumus</p>
                  <p className="text-[13px] text-[var(--mcm-text-muted)]">
                    Total {bobotAuditSummary.total} konfigurasi bobot ({bobotAuditSummary.invalid} perlu diperiksa).
                  </p>
                  <Button variant="secondary" size="sm" onClick={() => setActiveTab("pembobotan")}>
                    Buka Pembobotan & Rumus
                  </Button>
                </Card>
                <Card variant="cream" className="space-y-2">
                  <p className="text-[14px] font-semibold text-[var(--mcm-text)]">KKM / KKTP Mata Pelajaran</p>
                  <p className="text-[13px] text-[var(--mcm-text-muted)]">
                    {mapelList.length} mata pelajaran aktif untuk jenjang {config.jenjang}.
                  </p>
                  <Button variant="secondary" size="sm" onClick={() => setActiveTab("kurikulum")}>
                    Kelola Mapel & KKTP
                  </Button>
                </Card>
              </div>
            </Card>
          )}

          {pengaturanSubTab === "tenggat" && (
            <Card variant="default" className="space-y-4">
              <CardHeader
                title="Tenggat Pengisian Nilai Madrasah"
                description="Tenggat ini digunakan sebagai penanda keterlambatan pada Dashboard Nilai."
                action={
                  <Badge kind="status" tone={cfgTenggatDate ? "info" : "neutral"}>
                    {cfgTenggatDate || "Belum Diatur"}
                  </Badge>
                }
              />
              <form onSubmit={handleSaveTenggat} className="space-y-4 max-w-md">
                <FormField
                  id="cfg-tenggat-date"
                  label="Batas Akhir Input Nilai Guru"
                  helper="Kelas yang belum tuntas melewati tanggal ini akan ditandai merah (lewat tenggat)."
                >
                  <input
                    id="cfg-tenggat-date"
                    type="date"
                    value={cfgTenggatDate}
                    onChange={e => setCfgTenggatDate(e.target.value)}
                    className={getFormInputClass(false)}
                  />
                </FormField>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" variant="primary" leftIcon={<Check className="w-4 h-4" />}>
                    Simpan Tenggat
                  </Button>
                  {cfgTenggatDate && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setCfgTenggatDate("");
                        if (typeof window !== "undefined") {
                          localStorage.removeItem(`rapor_tenggat_${madrasahId}`);
                        }
                        setJustSavedSection("tenggat");
                        setMessage({ type: "success", text: "Tenggat pengisian nilai dihapus." });
                      }}
                    >
                      Hapus Tenggat
                    </Button>
                  )}
                  {justSavedSection === "tenggat" && (
                    <Badge kind="status" tone="success">
                      Tenggat tersimpan
                    </Badge>
                  )}
                </div>
              </form>
            </Card>
          )}

          {pengaturanSubTab === "backup" && (
            <Card variant="default" className="space-y-4">
              <CardHeader
                title={`Cadangan & Pemulihan Database (${config.jenjang})`}
                description="Ekspor seluruh nilai, akun guru, siswa, mapel, KKTP, plotting, dan pengaturan ke file JSON, atau pulihkan dari cadangan."
                action={<Badge kind="status" tone="info">Tenant {config.jenjang}</Badge>}
              />
              <Toast
                tone="warning"
                title="Pemulihan Menggunakan Konfirmasi 2 Langkah"
                description="Memulihkan file JSON akan menimpa seluruh data lokal pada jenjang ini. Unduh cadangan terbaru terlebih dahulu sebelum memulihkan."
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <Button
                  variant="primary"
                  onClick={handleExportBackupJson}
                  leftIcon={<Download className="w-4 h-4" />}
                >
                  Unduh Backup JSON ({config.jenjang})
                </Button>
                <label className="inline-flex items-center justify-center font-semibold transition-colors cursor-pointer min-h-[44px] px-4 text-[14px] gap-2 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] text-[var(--mcm-primary)] border border-[var(--mcm-cream-border)] hover:bg-[var(--mcm-cream-strong)]">
                  <Upload className="w-4 h-4" />
                  <span>Pulihkan dari File JSON</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportBackupJson}
                    className="hidden"
                  />
                </label>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* ================= TAB 9: SINKRON RDM (ID SISWA TERENKRIPSI) ================= */}
      {activeTab === "integrasi" && (() => {
        const filteredClasses = rdmCoverage.byClass.filter((c) => {
          if (rdmClassFilter === "missing" && c.missing === 0) return false;
          if (rdmClassFilter === "done" && !(c.total > 0 && c.missing === 0)) return false;
          const q = rdmClassSearch.trim().toLowerCase();
          if (q && !c.kelas.toLowerCase().includes(q)) return false;
          return true;
        });

        const handleBulkImportRdmIds = async (e: React.ChangeEvent<HTMLInputElement>) => {
          const fileList = e.target.files;
          if (!fileList || fileList.length === 0) return;
          const files = Array.from(fileList);
          e.target.value = "";

          setIsImportingRdmIds(true);
          setRdmIdImportErrors([]);
          setRdmFileSummaries([]);
          setRdmSyncSummary(null);
          try {
            const parsed = await extractRdmIdsFromFiles(files, madrasahId);
            setRdmFileSummaries(parsed.fileSummaries);
            if (parsed.errors.length > 0) {
              setRdmIdImportErrors(parsed.errors);
            }
            const entryKeys = Object.keys(parsed.entries);
            if (entryKeys.length === 0) {
              setMessage({
                type: "error",
                text:
                  parsed.errors[0] ||
                  "Tidak ada token ID Siswa RDM yang ditemukan pada file yang dipilih.",
              });
              return;
            }
            const syncRes = await saveRdmIdsToServer(madrasahId, parsed.entries);
            const serverData = (syncRes.data || {}) as {
              updated?: number;
              skipped?: number;
              unmatched?: number;
            };
            setAllSiswa(getAllSiswa(madrasahId));
            setRdmIdVersion((v) => v + 1);
            setRdmSyncSummary({
              uniqueStudents: parsed.uniqueStudents,
              filesProcessed: parsed.filesProcessed,
              updated: serverData.updated,
              skipped: serverData.skipped,
              unmatched: serverData.unmatched,
              serverOk: Boolean(syncRes.ok),
              serverMessage: syncRes.message,
            });
            if (syncRes.ok) {
              const unmatchedNote =
                typeof serverData.unmatched === "number" && serverData.unmatched > 0
                  ? ` (${serverData.unmatched} ID tidak cocok di jenjang ${config.jenjang})`
                  : "";
              setMessage({
                type: "success",
                text: `${parsed.uniqueStudents} ID Siswa RDM dari ${parsed.filesProcessed} file berhasil dibaca & disinkronkan ke server D1${unmatchedNote}!`,
              });
            } else {
              setMessage({
                type: "error",
                text: `ID Siswa tersimpan di perangkat ini, namun gagal sinkron ke server D1 (${syncRes.message || "gangguan jaringan"}).`,
              });
            }
          } catch (err: unknown) {
            setMessage({
              type: "error",
              text:
                "Gagal membaca file ID Siswa RDM: " +
                (err instanceof Error ? err.message : String(err)),
            });
          } finally {
            setIsImportingRdmIds(false);
          }
        };

        return (
          <div className="space-y-5">
            {/* KARTU UTAMA: SINKRON RDM */}
            <Card variant="featured" className="space-y-4">
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2 flex-wrap">
                    <span>Sinkron RDM — ID Siswa Terenkripsi ({config.jenjang})</span>
                    <Badge
                      kind="status"
                      tone={
                        rdmCoverage.pct >= 100 && rdmCoverage.total > 0
                          ? "success"
                          : rdmCoverage.mapped > 0
                          ? "warning"
                          : "neutral"
                      }
                    >
                      {rdmCoverage.mapped}/{rdmCoverage.total} Siswa ({rdmCoverage.pct}%)
                    </Badge>
                  </span>
                }
                description="Unggah template kosong resmi dari RDM (.xlsx) cukup 1 kali (bisa pilih banyak file kelas sekaligus). Setelah lengkap, seluruh guru dapat mengunduh Template RDM Sumatif (SUM 1–15) & SAS 1 yang sudah terisi nilai katrol KKM, ID Siswa asli, dan proteksi password 8619."
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowRdmGuide((v) => !v)}
                      leftIcon={<Info className="w-4 h-4" />}
                    >
                      {showRdmGuide ? "Tutup Panduan" : "Panduan Ambil Template"}
                    </Button>
                    <label
                      className={`min-h-[40px] px-4 py-2 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary)] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center gap-2 shadow-[var(--mcm-shadow-xs)] transition-opacity cursor-pointer ${
                        isImportingRdmIds ? "opacity-60 pointer-events-none" : ""
                      }`}
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>
                        {isImportingRdmIds
                          ? "Memproses File..."
                          : "Upload Template RDM (.xlsx / .csv / .json)"}
                      </span>
                      <input
                        type="file"
                        accept=".xlsx,.csv,.json"
                        multiple
                        disabled={isImportingRdmIds}
                        onChange={handleBulkImportRdmIds}
                        className="hidden"
                      />
                    </label>
                  </div>
                }
              />

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--mcm-text-secondary)]">
                  <span>Progres Sinkronisasi ID Siswa ke Server D1</span>
                  <span className="font-semibold tabular-nums">
                    {rdmCoverage.missing === 0 && rdmCoverage.total > 0
                      ? "Lengkap 100% — Siap Unduh 1 Klik"
                      : `${rdmCoverage.missing} siswa belum memiliki ID Siswa RDM`}
                  </span>
                </div>
                <ProgressBar
                  value={rdmCoverage.pct}
                  tone={
                    rdmCoverage.pct >= 100 && rdmCoverage.total > 0
                      ? "success"
                      : rdmCoverage.mapped > 0
                      ? "warning"
                      : "neutral"
                  }
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] px-3.5 py-2.5">
                  <span className="text-[11.5px] text-[var(--mcm-text-muted)] block">Total Siswa</span>
                  <span className="text-[20px] font-bold tabular-nums text-[var(--mcm-text)]">
                    {rdmCoverage.total}
                  </span>
                </div>
                <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] px-3.5 py-2.5">
                  <span className="text-[11.5px] text-[var(--mcm-text-muted)] block">Sudah Terhubung</span>
                  <span className="text-[20px] font-bold tabular-nums text-[var(--mcm-success-text)]">
                    {rdmCoverage.mapped}
                  </span>
                </div>
                <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] px-3.5 py-2.5">
                  <span className="text-[11.5px] text-[var(--mcm-text-muted)] block">Belum Ada ID</span>
                  <span className="text-[20px] font-bold tabular-nums text-[var(--mcm-warning-text)]">
                    {rdmCoverage.missing}
                  </span>
                </div>
                <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] px-3.5 py-2.5">
                  <span className="text-[11.5px] text-[var(--mcm-text-muted)] block">Rombel Lengkap</span>
                  <span className="text-[20px] font-bold tabular-nums text-[var(--mcm-primary)]">
                    {rdmCoverage.completedClasses}/{rdmCoverage.byClass.length}
                  </span>
                </div>
              </div>

              {showRdmGuide && (
                <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] p-4 text-[12.5px] text-[var(--mcm-text-secondary)] space-y-2 leading-relaxed">
                  <p className="font-semibold text-[var(--mcm-text)]">
                    Cara Paling Cepat & Aman Sinkron ID Siswa RDM:
                  </p>
                  <ol className="list-decimal pl-5 space-y-1.5">
                    <li>
                      Masuk ke <code>rdm.mtsnusa.my.id</code>, unduh 1{" "}
                      <strong>Template Nilai Sumatif</strong> (atau <strong>SAS</strong>) kosong per kelas — tidak perlu diisi nilai.
                      Cukup 1 mapel saja per kelas karena ID Siswa identik di semua mapel.
                    </li>
                    <li>
                      Klik tombol <strong>Upload Template RDM</strong> di atas lalu{" "}
                      <strong>pilih semua file .xlsx sekaligus</strong> (Ctrl/Cmd + klik).
                    </li>
                    <li>
                      Alternatif CSV/JSON: header <code>nis,nisn,rdm_id</code> atau JSON array{" "}
                      <code>{`[{"nis":"240001","nisn":"0116848395","rdm_id":"..."}]`}</code>.
                    </li>
                  </ol>
                  <p className="text-[11.5px] text-[var(--mcm-text-muted)]">
                    Token hanya disimpan per madrasah di database server (D1) — kunci enkripsi RDM tetap aman di server RDM.
                  </p>
                </div>
              )}
            </Card>

            {/* HASIL AUDIT UPLOAD TERAKHIR */}
            {(rdmSyncSummary || rdmFileSummaries.length > 0 || rdmIdImportErrors.length > 0) && (
              <Card variant="default" className="space-y-4">
                <CardHeader
                  title="Hasil Audit Upload Terakhir"
                  description={
                    rdmSyncSummary
                      ? `${rdmSyncSummary.filesProcessed} file diproses • ${rdmSyncSummary.uniqueStudents} ID Siswa unik terbaca${
                          typeof rdmSyncSummary.updated === "number"
                            ? ` • ${rdmSyncSummary.updated} baru disimpan ke D1`
                            : ""
                        }${
                          typeof rdmSyncSummary.skipped === "number" && rdmSyncSummary.skipped > 0
                            ? ` • ${rdmSyncSummary.skipped} sudah sinkron`
                            : ""
                        }${
                          typeof rdmSyncSummary.unmatched === "number" && rdmSyncSummary.unmatched > 0
                            ? ` • ${rdmSyncSummary.unmatched} tidak cocok di ${config.jenjang}`
                            : ""
                        }`
                      : "Periksa rincian file yang baru diunggah."
                  }
                  action={
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setRdmFileSummaries([]);
                        setRdmSyncSummary(null);
                        setRdmIdImportErrors([]);
                      }}
                    >
                      Tutup Laporan
                    </Button>
                  }
                />

                {rdmIdImportErrors.length > 0 && (
                  <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-warning-border)] bg-[var(--mcm-warning-bg)] p-3 text-[12px] text-[var(--mcm-warning-text)] space-y-1">
                    <p className="font-semibold">Beberapa file perlu dicek:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {rdmIdImportErrors.slice(0, 10).map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {rdmFileSummaries.length > 0 && (
                  <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] max-h-[320px] overflow-y-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] sticky top-0 z-10">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Nama File</th>
                          <th className="py-2.5 px-3 font-semibold">Kelas / Mapel</th>
                          <th className="py-2.5 px-3 text-center font-semibold">Siswa</th>
                          <th className="py-2.5 px-3 text-center font-semibold">ID Terbaca</th>
                          <th className="py-2.5 px-3 text-center font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                        {rdmFileSummaries.map((f, idx) => (
                          <tr key={`${f.name}-${idx}`}>
                            <td className="py-2.5 px-3 font-mono text-[12px] text-[var(--mcm-text)] max-w-[260px] truncate" title={f.name}>
                              {f.name}
                            </td>
                            <td className="py-2.5 px-3 text-[var(--mcm-text-secondary)]">{f.label}</td>
                            <td className="py-2.5 px-3 text-center tabular-nums">{f.studentCount}</td>
                            <td className="py-2.5 px-3 text-center font-semibold tabular-nums">{f.idCount}</td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <Badge
                                kind="status"
                                tone={f.status === "ok" ? "success" : f.status === "warning" ? "warning" : "danger"}
                              >
                                {f.status === "ok" ? "Terbaca" : f.status === "warning" ? "Sebagian" : "Gagal"}
                              </Badge>
                              {f.note && (
                                <p className="text-[11px] text-[var(--mcm-text-muted)] mt-0.5 max-w-[220px] mx-auto whitespace-normal">
                                  {f.note}
                                </p>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )}

            {/* STATUS ID SISWA PER ROMBEL */}
            <Card variant="default" className="space-y-4">
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2 flex-wrap">
                    <span>Status ID Siswa per Rombel</span>
                    <Badge kind="count" tone="neutral">
                      {rdmCoverage.completedClasses}/{rdmCoverage.byClass.length} Lengkap
                    </Badge>
                  </span>
                }
                description="Pantau rombel mana saja yang masih membutuhkan unggahan template kosong RDM."
              />

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-[var(--mcm-border)]">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Cari kelas (contoh: IX-A, VII-B)..."
                    value={rdmClassSearch}
                    onChange={(e) => setRdmClassSearch(e.target.value)}
                    className={getFormInputClass(false, "pl-9")}
                  />
                </div>
                <Tabs
                  ariaLabel="Filter status ID Siswa per rombel"
                  activeId={rdmClassFilter}
                  onChange={(id) => setRdmClassFilter(id as "all" | "missing" | "done")}
                  items={[
                    { id: "all", label: `Semua (${rdmCoverage.byClass.length})` },
                    {
                      id: "missing",
                      label: `Belum (${rdmCoverage.byClass.filter((c) => c.missing > 0).length})`,
                    },
                    { id: "done", label: `Lengkap (${rdmCoverage.completedClasses})` },
                  ]}
                />
              </div>

              {filteredClasses.length === 0 ? (
                <EmptyState
                  icon={<FileSpreadsheet className="w-5 h-5" />}
                  title="Tidak Ada Rombel yang Cocok"
                  description="Ubah kata kunci pencarian atau filter status di atas."
                />
              ) : (
                <div className="overflow-x-auto rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] max-h-[480px] overflow-y-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)] sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Kelas</th>
                        <th className="py-2.5 px-3 text-center font-semibold">Total</th>
                        <th className="py-2.5 px-3 text-center font-semibold">Sudah Ada ID</th>
                        <th className="py-2.5 px-3 text-center font-semibold">Belum Ada ID</th>
                        <th className="py-2.5 px-3 font-semibold min-w-[140px]">Progres</th>
                        <th className="py-2.5 px-3 text-center font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--mcm-border)] bg-[var(--mcm-surface)]">
                      {filteredClasses.map((row) => (
                        <tr key={row.kelas} className="hover:bg-[var(--mcm-cream)]/50 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-[var(--mcm-text)] whitespace-nowrap">
                            Kelas {row.kelas}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums">{row.total}</td>
                          <td className="py-2.5 px-3 text-center tabular-nums font-semibold text-[var(--mcm-success-text)]">
                            {row.mapped}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums text-[var(--mcm-warning-text)]">
                            {row.missing}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <div className="flex-1">
                                <ProgressBar
                                  value={row.pct}
                                  tone={
                                    row.total > 0 && row.missing === 0
                                      ? "success"
                                      : row.mapped > 0
                                      ? "warning"
                                      : "neutral"
                                  }
                                />
                              </div>
                              <span className="text-[12px] font-semibold tabular-nums w-9 text-right">
                                {row.pct}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge
                              kind="status"
                              tone={
                                row.total > 0 && row.missing === 0
                                  ? "success"
                                  : row.mapped > 0
                                  ? "warning"
                                  : "neutral"
                              }
                            >
                              {row.total > 0 && row.missing === 0
                                ? "Siap RDM"
                                : row.mapped > 0
                                ? "Sebagian"
                                : "Belum"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      {/* GLOBAL CONFIRM DIALOG (HAPUS / TIMPA DATA) */}
      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ""}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel || "Ya, Lanjutkan"}
        tone={confirmState?.tone || "danger"}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      {/* 2-STEP CONFIRM DIALOG UNTUK RESTORE BACKUP JSON */}
      <ConfirmDialog
        open={Boolean(restoreBackupState)}
        title={
          restoreBackupState?.step === 1
            ? `Langkah 1/2: Pulihkan Data ${config.jenjang}?`
            : `Langkah 2/2: Konfirmasi Akhir Timpa Data ${config.jenjang}`
        }
        description={
          restoreBackupState?.step === 1
            ? `Anda akan memulihkan data dari file "${restoreBackupState?.fileName}". Seluruh data lokal ${config.jenjang} saat ini akan diganti dengan isi file cadangan tersebut.`
            : `Tindakan ini tidak dapat dibatalkan. Pastikan Anda sudah mengunduh cadangan terbaru sebelum menimpa seluruh data ${config.jenjang} dengan "${restoreBackupState?.fileName}".`
        }
        confirmLabel={
          restoreBackupState?.step === 1 ? "Lanjut ke Konfirmasi Akhir" : "Ya, Timpa & Pulihkan Sekarang"
        }
        tone={restoreBackupState?.step === 1 ? "warning" : "danger"}
        onConfirm={() => {
          if (!restoreBackupState) return;
          if (restoreBackupState.step === 1) {
            setRestoreBackupState({ ...restoreBackupState, step: 2 });
          } else {
            executeRestoreBackup();
          }
        }}
        onCancel={() => setRestoreBackupState(null)}
      />

      {/* MODAL CETAK DATA AKUN GURU (PDF A4 — di-render via Portal ke document.body agar cetak utuh) */}
      <CetakDataGuruModal
        isOpen={isCetakGuruModalOpen}
        onClose={() => setIsCetakGuruModalOpen(false)}
        teachers={teachers}
        config={config}
        tahun={effectiveActivePeriod.tahun}
        semester={effectiveActivePeriod.semester}
      />
      </div>
    </div>
  );
}
