"use client";

import React, { useState, useEffect, useMemo } from "react";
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
  ApiIntegrationConfig,
  SyncLogItem,
  SiNusaStudentPayload,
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
  addSiswa,
  updateSiswa,
  deleteSiswa,
  getMapelList,
  addMapel,
  updateMapel,
  deleteMapel,
  getEkskulList,
  addEkskul,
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
  getIntegrationConfig,
  saveIntegrationConfig,
  getSyncLogs,
  appendSyncLogs,
  clearSyncLogs,
  buildSiNusaPayloads,
  DEFAULT_SINUSA_CONFIG,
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
  type BobotAuditRow,
} from "@/lib/storage";
import dynamic from "next/dynamic";
import DashboardSidebar, { SidebarGroup } from "@/components/layout/DashboardSidebar";
import { downloadBulkLeggerExcel } from "@/lib/excel/excelHandler";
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
  Globe,
  Radio,
  Send,
  Code,
  Lock,
  Unlock,
  CloudLightning,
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
  | "guru"
  | "plotting"
  | "wali"
  | "siswa"
  | "kurikulum"
  | "logs"
  | "pengaturan"
  | "integrasi";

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
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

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
  const [isCetakGuruModalOpen, setIsCetakGuruModalOpen] = useState(false);

  // Tab 9: Integrasi SI-NUSA State
  const [integrationConfig, setIntegrationConfig] = useState<ApiIntegrationConfig>(DEFAULT_SINUSA_CONFIG);
  const [syncLogs, setSyncLogs] = useState<SyncLogItem[]>([]);
  const [inputTargetName, setInputTargetName] = useState("SI-NUSA Portal (Pusat)");
  const [inputEndpointUrl, setInputEndpointUrl] = useState("https://si-nusa.com/api/v1/sync-grades");
  const [inputSecretToken, setInputSecretToken] = useState("sinusa_sec_token_live_9f83a4c2e1");
  const [inputIsActive, setInputIsActive] = useState(true);
  const [showToken, setShowToken] = useState(false);
  const [syncScope, setSyncScope] = useState<"all" | "class">("all");
  const [selectedSyncClass, setSelectedSyncClass] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [selectedPayloadDetail, setSelectedPayloadDetail] = useState<SiNusaStudentPayload | null>(null);
  const [syncLogSearch, setSyncLogSearch] = useState("");
  const [syncLogFilterStatus, setSyncLogFilterStatus] = useState<"all" | "SUCCESS" | "FAILED">("all");
  const [previewSamplePayload, setPreviewSamplePayload] = useState<SiNusaStudentPayload | null>(null);
  const [activeApiDocTab, setActiveApiDocTab] = useState<"laravel" | "express" | "curl" | "json">("laravel");
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Sinkronkan seluruh form pengaturan saat config atau madrasahId berubah
  useEffect(() => {
    setCfgNamaKamad(config.kepala_madrasah || "");
    setCfgNipKamad(config.nip_kepala || "");
    setCfgTglRapor(config.tanggal_rapor || "24 Oktober 2026");
    setCfgKotaTgl(config.kota_tanggal || "Blitar");
    setKamadTtdBase64(config.ttd_kamad_url || "");
    setNewMapelFase(madrasahId === "mts" ? "D" : "E");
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
    setTeacherPage(1);
    setPlotFilterKelas("all");
    setPlotSearch("");
    setSearchSiswaQuery("");
    setFilterSiswaKelas("all");
    setSiswaPage(1);
    setLogSearchQuery("");
    setLogFilterRole("all");
    setLogFilterStatus("all");
    setLogsPage(1);
    setSyncLogSearch("");
    setSyncLogFilterStatus("all");
    setShowToken(false);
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
    setSelectedSyncClass(prev => (prev && sortedKelas.includes(prev) ? prev : first));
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

    if (t.length > 0 && !plotGuruId) setPlotGuruId(t[0].id);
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

    const intCfg = getIntegrationConfig(madrasahId);
    setIntegrationConfig(intCfg);
    setInputTargetName(intCfg.target_name);
    setInputEndpointUrl(intCfg.endpoint_url);
    setInputSecretToken(intCfg.secret_token);
    setInputIsActive(intCfg.is_active);

    const sLogs = getSyncLogs(madrasahId);
    setSyncLogs(sLogs);
    setRefreshTick(prev => prev + 1);
  };

  // Sinkronisasi dua arah ketika madrasahId, activePeriod dari Navbar, atau daftar periode berubah
  useEffect(() => {
    refreshData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, propActivePeriod?.id, propActivePeriod?.tahun, propActivePeriod?.semester, propAcademicPeriods?.length]);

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
    if (confirm(`Hapus guru ${nama} dari sistem? Penugasan mengajar & wali kelas terkait juga akan dibersihkan.`)) {
      deleteTeacher(madrasahId, id);
      setMessage({ type: "success", text: `Guru ${nama} telah dihapus.` });
      refreshData(true);
    }
  };

  const handleResetSinglePassword = (t: User) => {
    if (confirm(`Reset kata sandi guru "${t.nama_user}" (${formatUsernameHandle(t.username)}) ke default "Lodoyo2026"?`)) {
      const res = resetTeacherPassword(madrasahId, t.id);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) refreshData(false);
    }
  };

  const handleResetAllPasswords = () => {
    if (
      confirm(
        `Apakah Anda yakin ingin me-reset seluruh kata sandi (${teachers.length} guru) ke default "Lodoyo2026"?`
      )
    ) {
      const res = resetAllTeachersPassword(madrasahId);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) refreshData(false);
    }
  };

  // ==================== HANDLERS: PLOTTING MENGAJAR ====================
  const handleAddAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const guru = teachers.find(t => t.id === plotGuruId);
    const mapel = mapelList.find(m => m.kode_mapel === plotKodeMapel);
    if (!guru || !mapel || !plotKelasTarget) {
      setMessage({ type: "error", text: "Pilih Guru, Mata Pelajaran, dan Kelas terlebih dahulu!" });
      return;
    }

    const res = addTeacherAssignment(madrasahId, {
      guru_id: guru.id,
      guru_nama: guru.nama_user,
      kode_mapel: mapel.kode_mapel,
      nama_mapel: mapel.nama_mapel,
      kelas: plotKelasTarget,
    });
    setMessage({ type: res.success ? "success" : "error", text: res.message });
    if (res.success) refreshData(true);
  };

  const handleDeleteAssignment = (a: TeacherAssignment) => {
    if (confirm(`Hapus plotting ${a.guru_nama} (${a.nama_mapel} - Kelas ${a.kelas})?`)) {
      deleteTeacherAssignment(madrasahId, a.id);
      setMessage({ type: "success", text: `Plotting ${a.nama_mapel} di Kelas ${a.kelas} dihapus.` });
      refreshData(true);
    }
  };

  const handleResetTeacherAssignments = (guruId: string, guruNama: string) => {
    if (
      confirm(
        `Reset seluruh pengaturan mapel & kelas mengajar untuk "${guruNama}"?\n\nGuru tersebut akan diminta memilih ulang tugas mapel & kelas saat masuk kembali. Nilai siswa yang sudah diinput TETAP AMAN.`
      )
    ) {
      const res = resetGuruAssignments(madrasahId, guruId);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) {
        refreshData(true);
        onMasterDataUpdated?.();
      }
    }
  };

  const handleResetAllAssignments = () => {
    if (
      confirm(
        `Reset SEMUA pengaturan mapel & kelas / plotting mengajar (${assignments.length} tugas) di ${config.nama_madrasah}?\n\nSeluruh guru dapat memilih ulang mapel & kelas mereka. Nilai siswa & daftar wali kelas TETAP AMAN.`
      )
    ) {
      const res = resetAllGuruAssignments(madrasahId);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) {
        refreshData(true);
        onMasterDataUpdated?.();
      }
    }
  };

  // ==================== HANDLERS: WALI KELAS ====================
  const handleSetWali = (e: React.FormEvent) => {
    e.preventDefault();
    if (!waliKelasTarget) return;

    const g = teachers.find(t => t.id === waliGuruTarget);
    const res = setHomeroomAssignment(
      madrasahId,
      waliKelasTarget,
      waliGuruTarget ? (g ? g.id : "") : "",
      waliGuruTarget ? (g ? g.nama_user : "") : ""
    );

    setMessage({ type: "success", text: res.message });
    refreshData(true);
  };

  const handleClearWaliRow = (kelas: string) => {
    if (confirm(`Kosongkan penugasan Wali Kelas ${kelas}?`)) {
      const res = setHomeroomAssignment(madrasahId, kelas, "", "");
      setMessage({ type: "success", text: res.message });
      refreshData(true);
    }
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
    if (confirm(`Hapus siswa "${s.nama_siswa}" (NIS: ${s.nis}, Kelas ${s.kelas})?`)) {
      const res = deleteSiswa(madrasahId, s.id);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) {
        refreshData(true);
        onMasterDataUpdated?.();
      }
    }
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
    if (confirm(`Hapus mata pelajaran "${m.nama_mapel}" (${m.kode_mapel})?`)) {
      const res = deleteMapel(madrasahId, m.id);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) {
        refreshData(true);
        onMasterDataUpdated?.();
      }
    }
  };

  const handleResetMapelKurikulum = () => {
    if (
      confirm(
        `Kembalikan daftar mata pelajaran ${config.jenjang} ke standar bawaan KMA 1503?\n\nPerubahan mapel kustom akan diganti ke daftar baku KMA 1503, namun nilai siswa yang tersimpan TETAP AMAN.`
      )
    ) {
      const res = resetMapelToDefault(madrasahId);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) {
        refreshData(true);
        onMasterDataUpdated?.();
      }
    }
  };

  const handleAddEkskul = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addEkskul(madrasahId, {
      nama_ekskul: newEkskulNama,
      pembina: newEkskulPembina,
    });
    setMessage({ type: res.success ? "success" : "error", text: res.message });
    if (res.success) {
      setNewEkskulNama("");
      setNewEkskulPembina("");
      refreshData(true);
      onMasterDataUpdated?.();
    }
  };

  const handleDeleteEkskul = (eks: Ekskul) => {
    if (confirm(`Hapus kegiatan ekstrakurikuler "${eks.nama_ekskul}"?`)) {
      const res = deleteEkskul(madrasahId, eks.id);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) {
        refreshData(true);
        onMasterDataUpdated?.();
      }
    }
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
    setMessage({ type: "success", text: "Pengaturan madrasah & periode aktif berhasil disimpan!" });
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
    if (confirm(`Apakah Anda yakin ingin menghapus tanda tangan digital Kepala ${config.jenjang}?`)) {
      setKamadTtdBase64("");
      const updatedCfg = saveKamadTtd(madrasahId, "");
      onConfigUpdated(updatedCfg);
      setMessage({ type: "success", text: `Tanda tangan Kepala ${config.jenjang} berhasil direset.` });
    }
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
        if (
          !confirm(
            `Pulihkan seluruh data ${config.jenjang} dari file "${file.name}"? Data lokal ${config.jenjang} saat ini akan diganti dengan isi backup.`
          )
        ) {
          return;
        }
        const res = importMadrasahBackup(madrasahId, parsed);
        setMessage({ type: res.success ? "success" : "error", text: res.message });
        if (res.success) {
          refreshData(true);
          onMasterDataUpdated?.();
        }
      } catch {
        setMessage({ type: "error", text: "File JSON tidak valid atau rusak!" });
      }
    };
    reader.readAsText(file);
  };

  const handleClearLogs = () => {
    if (confirm("Apakah Anda yakin ingin membersihkan seluruh riwayat log login?")) {
      clearLoginLogs(madrasahId);
      setLoginLogs([]);
      setLogsPage(1);
      setMessage({ type: "success", text: "Riwayat log login berhasil dibersihkan." });
    }
  };

  // ==================== HANDLERS: INTEGRASI SI-NUSA ====================
  const handleSaveIntegration = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = saveIntegrationConfig(madrasahId, {
      target_name: inputTargetName.trim(),
      endpoint_url: inputEndpointUrl.trim(),
      secret_token: inputSecretToken.trim(),
      is_active: inputIsActive,
    });
    setIntegrationConfig(updated);
    setMessage({ type: "success", text: "Konfigurasi target API SI-NUSA berhasil disimpan!" });
  };

  const handleTestConnection = async () => {
    setIsTestingConn(true);
    try {
      const res = await fetch("/api/admin/sync-to-si-nusa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          madrasah_id: madrasahId,
          endpoint_url: inputEndpointUrl.trim(),
          secret_token: inputSecretToken.trim(),
          is_test: true,
        }),
      });
      const data = await res.json();
      setMessage({
        type: data.success ? "success" : "error",
        text: data.message || (data.success ? "Endpoint terhubung dengan sukses!" : "Gagal menghubungi endpoint SI-NUSA."),
      });
    } catch (err: any) {
      setMessage({ type: "error", text: "Error tes koneksi: " + err.message });
    } finally {
      setIsTestingConn(false);
    }
  };

  const handleTriggerSync = async () => {
    if (!inputIsActive) {
      setMessage({
        type: "error",
        text: "Integrasi sedang Nonaktif! Aktifkan terlebih dahulu untuk mengirim sinkronisasi data.",
      });
      return;
    }

    const targetClass = syncScope === "class" ? selectedSyncClass || sortedKelas[0] : undefined;
    const payloads = buildSiNusaPayloads(
      madrasahId,
      effectiveActivePeriod.tahun,
      effectiveActivePeriod.semester,
      targetClass
    );

    if (payloads.length === 0) {
      setMessage({
        type: "error",
        text: `Belum ada nilai nyata yang terisi pada periode ${effectiveActivePeriod.label}${
          targetClass ? ` untuk Kelas ${targetClass}` : ""
        }. Input nilai siswa terlebih dahulu sebelum sinkronisasi.`,
      });
      return;
    }

    const targetLabel =
      syncScope === "all"
        ? `${payloads.length} siswa bernilai (semua rombel)`
        : `${payloads.length} siswa bernilai di KELAS ${targetClass}`;
    if (!confirm(`Kirim data nilai rapor nyata untuk ${targetLabel} ke SI-NUSA?`)) {
      return;
    }

    setIsSyncing(true);
    try {
      const res = await fetch("/api/admin/sync-to-si-nusa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          madrasah_id: madrasahId,
          endpoint_url: inputEndpointUrl.trim(),
          secret_token: inputSecretToken.trim(),
          payloads,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.logs) && data.logs.length > 0) {
        const updatedLogs = appendSyncLogs(madrasahId, data.logs);
        setSyncLogs(updatedLogs);
      }

      if (data.success) {
        setMessage({
          type: "success",
          text: `Sinkronisasi selesai! Berhasil: ${data.synced_count}, Gagal: ${data.failed_count} dari total ${data.total_processed} siswa.`,
        });
      } else {
        setMessage({
          type: "error",
          text: data.message || "Terjadi kesalahan saat memproses sinkronisasi data.",
        });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: "Gagal memproses sinkronisasi: " + err.message });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleClearSyncLogs = () => {
    if (confirm("Bersihkan seluruh riwayat log sinkronisasi SI-NUSA?")) {
      clearSyncLogs(madrasahId);
      setSyncLogs([]);
      setMessage({ type: "success", text: "Riwayat log sinkronisasi SI-NUSA berhasil dikosongkan." });
    }
  };

  const handleInspectSamplePayload = () => {
    const payloads = buildSiNusaPayloads(
      madrasahId,
      effectiveActivePeriod.tahun,
      effectiveActivePeriod.semester,
      syncScope === "class" && selectedSyncClass ? selectedSyncClass : undefined
    );
    if (payloads.length > 0) {
      setPreviewSamplePayload(payloads[0]);
    } else {
      setMessage({
        type: "error",
        text: `Belum ada data nilai siswa nyata pada periode ${effectiveActivePeriod.label} untuk dipratinjau.`,
      });
    }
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

  const handleCopySnippet = (codeText: string) => {
    navigator.clipboard.writeText(codeText);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  // ==================== FILTERING & PAGINATION ====================
  const filteredTeachers = useMemo(() => {
    const q = searchTeacher.trim().toLowerCase();
    const qNoAt = normalizeUsername(q);
    if (!q) return teachers;
    return teachers.filter(
      t =>
        t.nama_user.toLowerCase().includes(q) ||
        normalizeUsername(t.username).includes(qNoAt || q) ||
        (t.nip && t.nip.toLowerCase().includes(q)) ||
        (t.email && t.email.toLowerCase().includes(q)) ||
        (t.no_wa && t.no_wa.toLowerCase().includes(q))
    );
  }, [teachers, searchTeacher]);

  const totalTeacherPages = Math.ceil(filteredTeachers.length / TEACHERS_PER_PAGE) || 1;
  const paginatedTeachers = useMemo(() => {
    const safePage = Math.min(teacherPage, totalTeacherPages);
    const start = (safePage - 1) * TEACHERS_PER_PAGE;
    return filteredTeachers.slice(start, start + TEACHERS_PER_PAGE);
  }, [filteredTeachers, teacherPage, totalTeacherPages]);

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
    return list;
  }, [assignments, plotFilterKelas, plotSearch]);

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
  }, [loginLogs, logFilterRole, logFilterStatus, logSearchQuery]);

  const totalLogPages = Math.ceil(filteredLogs.length / LOGS_PER_PAGE) || 1;
  const paginatedLogs = useMemo(() => {
    const safePage = Math.min(logsPage, totalLogPages);
    const start = (safePage - 1) * LOGS_PER_PAGE;
    return filteredLogs.slice(start, start + LOGS_PER_PAGE);
  }, [filteredLogs, logsPage, totalLogPages]);

  const filteredSyncLogs = useMemo(() => {
    let list = syncLogs;
    if (syncLogFilterStatus !== "all") {
      list = list.filter(l => l.status === syncLogFilterStatus);
    }
    const q = syncLogSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        l =>
          l.student_name.toLowerCase().includes(q) ||
          l.student_nis.toLowerCase().includes(q) ||
          (l.student_nisn && l.student_nisn.toLowerCase().includes(q)) ||
          l.class_name.toLowerCase().includes(q) ||
          (l.response_message && l.response_message.toLowerCase().includes(q))
      );
    }
    return list;
  }, [syncLogs, syncLogFilterStatus, syncLogSearch]);

  // Token yang ditampilkan di snippet dokumentasi: disensor otomatis jika showToken === false
  const snippetTokenDisplay = showToken ? inputSecretToken : "<YOUR_SINUSA_SECRET_TOKEN>";

  const activeDocSnippet = useMemo(() => {
    if (activeApiDocTab === "laravel") {
      return `<?php

namespace App\\Http\\Controllers\\Api;

use App\\Http\\Controllers\\Controller;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\Log;

class SyncGradesController extends Controller
{
    public function syncGrades(Request $request)
    {
        // 1. Validasi Bearer Token
        $token = $request->bearerToken();
        $expectedToken = config('services.sinusa.api_secret', '${snippetTokenDisplay}');

        if (!$token || $token !== $expectedToken) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Token Bearer tidak valid.'
            ], 401);
        }

        // 2. Baca Payload Siswa & Nilai
        $academicYear = $request->input('academic_year');
        $semester     = $request->input('semester');
        $student      = $request->input('student');
        $grades       = $request->input('grades', []);

        if (!$student || empty($student['nisn'])) {
            return response()->json([
                'success' => false,
                'message' => 'NISN siswa wajib disertakan.'
            ], 422);
        }

        // 3. Simpan ke database SI-NUSA
        Log::info("Sinkronisasi rapor berhasil untuk {$student['name']}");

        return response()->json([
            'success' => true,
            'message' => "Data nilai siswa {$student['name']} berhasil diterima SI-NUSA.",
            'synced_at' => now()->toIso8601String(),
        ], 200);
    }
}`;
    }
    if (activeApiDocTab === "express") {
      return `const express = require('express');
const app = express();
app.use(express.json());

const SECRET_TOKEN = process.env.SINUSA_SECRET_TOKEN || '${snippetTokenDisplay}';

app.post('/api/v1/sync-grades', async (req, res) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token || token !== SECRET_TOKEN) {
    return res.status(401).json({ success: false, message: 'Unauthorized: Token Bearer tidak cocok!' });
  }

  const { academic_year, semester, student, grades } = req.body;
  if (!student || !student.nisn) {
    return res.status(400).json({ success: false, message: 'Payload tidak lengkap.' });
  }

  console.log(\`Sinkronisasi nilai \${student.name} (\${student.class_name}) - \${grades.length} mapel diterima.\`);
  return res.status(200).json({
    success: true,
    message: \`Data rapor siswa \${student.name} berhasil disimpan di SI-NUSA.\`
  });
});

app.listen(3000, () => console.log('SI-NUSA receiver running on port 3000'));`;
    }
    if (activeApiDocTab === "curl") {
      return `curl -X POST ${inputEndpointUrl} \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${snippetTokenDisplay}" \\
  -d '{
    "academic_year": "${effectiveActivePeriod.tahun}",
    "semester": "${effectiveActivePeriod.semester}",
    "student": {
      "nisn": "0081234567",
      "nis": "1234",
      "name": "Ahmad Siswa",
      "class_name": "${sortedKelas[0] || "VII A"}"
    },
    "grades": [
      {
        "subject_code": "MTK",
        "subject_name": "Matematika",
        "score_knowledge": 85,
        "score_skill": 88,
        "predicate": "B",
        "description": "Menunjukkan penguasaan baik pada materi."
      }
    ]
  }'`;
    }
    return `{
  "academic_year": "${effectiveActivePeriod.tahun}",
  "semester": "${effectiveActivePeriod.semester}",
  "student": {
    "nisn": "0081234567",
    "nis": "1234",
    "name": "Ahmad Siswa",
    "class_name": "${sortedKelas[0] || "VII A"}"
  },
  "grades": [
    {
      "subject_code": "MTK",
      "subject_name": "Matematika",
      "score_knowledge": 85,
      "score_skill": 88,
      "predicate": "B",
      "description": "Menunjukkan penguasaan baik pada materi."
    }
  ]
}`;
  }, [activeApiDocTab, snippetTokenDisplay, inputEndpointUrl, effectiveActivePeriod, sortedKelas]);

  // Grouping Hierarki Sidebar Operator/Admin
  const adminSidebarGroups: SidebarGroup[] = useMemo(() => [
    {
      title: "Monitoring & Progres",
      items: [
        {
          id: "visualisasi",
          label: "Dashboard Nilai",
          icon: BarChart3,
          badge: `${matriksOverview?.rata_rata_persen || 0}%`,
          badgeColor: "bg-emerald-100 text-emerald-800",
          isActive: activeTab === "visualisasi",
          onClick: () => setActiveTab("visualisasi"),
        },
        {
          id: "pembobotan",
          label: "Pembobotan & Rumus",
          icon: Sliders,
          badge: bobotAuditSummary.invalid > 0 ? `${bobotAuditSummary.invalid} Cek` : `${bobotAuditSummary.total}`,
          badgeColor: bobotAuditSummary.invalid > 0 ? "bg-red-100 text-red-800" : "bg-teal-100 text-teal-800",
          isActive: activeTab === "pembobotan",
          onClick: () => setActiveTab("pembobotan"),
        },
        {
          id: "logs",
          label: "Riwayat & Log Login",
          icon: Shield,
          badge: loginLogs.length,
          isActive: activeTab === "logs",
          onClick: () => setActiveTab("logs"),
        },
      ],
    },
    {
      title: "Data Madrasah",
      items: [
        {
          id: "guru",
          label: "Guru & Akun",
          icon: Users,
          badge: teachers.length,
          isActive: activeTab === "guru",
          onClick: () => setActiveTab("guru"),
        },
        {
          id: "plotting",
          label: "Plotting Mengajar",
          icon: ClipboardList,
          badge: assignments.length,
          isActive: activeTab === "plotting",
          onClick: () => setActiveTab("plotting"),
        },
        {
          id: "wali",
          label: "Penugasan Wali Kelas",
          icon: UserCheck,
          badge: `${homerooms.length}/${sortedKelas.length}`,
          isActive: activeTab === "wali",
          onClick: () => setActiveTab("wali"),
        },
        {
          id: "siswa",
          label: "Database Siswa",
          icon: GraduationCap,
          badge: allSiswa.length,
          isActive: activeTab === "siswa",
          onClick: () => setActiveTab("siswa"),
        },
        {
          id: "kurikulum",
          label: "Mapel & Ekskul",
          icon: Layers,
          badge: mapelList.length,
          isActive: activeTab === "kurikulum",
          onClick: () => setActiveTab("kurikulum"),
        },
      ],
    },
    {
      title: "Sistem & Integrasi",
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
          label: "Integrasi SI-NUSA",
          icon: CloudLightning,
          badge: syncLogs.length > 0 ? syncLogs.length : undefined,
          badgeColor: "bg-amber-100 text-amber-800",
          isActive: activeTab === "integrasi",
          onClick: () => setActiveTab("integrasi"),
        },
      ],
    },
  ], [activeTab, matriksOverview, bobotAuditSummary.invalid, bobotAuditSummary.total, loginLogs.length, teachers.length, assignments.length, homerooms.length, sortedKelas.length, allSiswa.length, mapelList.length, syncLogs.length]);

  const adminFooterActions = useMemo(() => [
    {
      label: isDownloadingBulk ? "Membuat Excel..." : "Unduh Seluruh Leger",
      icon: FileSpreadsheet,
      onClick: handleDownloadBulkLegger,
      variant: "brand" as const,
    },
    {
      label: "Cetak Data Akun Guru",
      icon: Printer,
      onClick: () => setIsCetakGuruModalOpen(true),
      variant: "default" as const,
    },
    ...(onSwitchMadrasah
      ? [
          {
            label: `Beralih ke ${madrasahId === "mts" ? "MA" : "MTs"}`,
            icon: ArrowLeftRight,
            onClick: () => onSwitchMadrasah(madrasahId === "mts" ? "ma" : "mts"),
            variant: "warning" as const,
          },
        ]
      : []),
  ], [isDownloadingBulk, handleDownloadBulkLegger, onSwitchMadrasah, madrasahId]);

  return (
    <div className="flex w-full min-h-[calc(100vh-4rem)] sm:min-h-[calc(100vh-4.5rem)]">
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
        footerActions={adminFooterActions}
        activePeriodLabel={effectiveActivePeriod.label}
      />

      {/* WORKSPACE AREA ADMIN */}
      <div className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 space-y-5 overflow-x-hidden">
        {/* Alert Notifikasi */}
      {message && (
        <div
          className={`p-3.5 rounded-xl border-2 border-retro-border text-xs font-black shadow-retro-sm flex items-center justify-between ${
            message.type === "success"
              ? "bg-brand-100 text-brand-900"
              : "bg-red-100 text-red-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-retro-black hover:text-red-700 font-black ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header Operator */}
      <div className="card-retro-lg bg-retro-cream p-5 sm:p-6 border-3 border-retro-border flex flex-wrap items-center justify-between gap-4 shadow-retro-lg">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-white p-1 border-2 border-retro-border shadow-retro-sm flex items-center justify-center overflow-hidden flex-shrink-0">
            <img
              src={config.id === "mts" ? "/logo-mts.png" : "/logo-ma.png"}
              alt={config.id === "mts" ? "Logo MTs" : "Logo MA"}
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="badge-retro bg-brand-500 text-white">
                {currentUser?.is_super_admin ? "ADMIN UTAMA" : "OPERATOR"} • {config.jenjang}
              </span>
              <span className="badge-retro bg-retro-yellow text-retro-black font-black">
                {effectiveActivePeriod.label}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black uppercase text-retro-black mt-1">
              PANEL ADMINISTRATOR MADRASAH
            </h2>
            <p className="text-xs text-slate-600 font-bold">{config.nama_madrasah}</p>
          </div>
        </div>

        {/* Quick Actions & Super Admin Switcher */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {onSwitchMadrasah && (
            <div className="flex items-center bg-white border-2 border-retro-border rounded-lg p-1 shadow-retro-sm gap-1">
              <span className="text-[9px] font-black uppercase text-slate-500 px-1 hidden sm:inline">Pindah:</span>
              <button
                type="button"
                onClick={() => onSwitchMadrasah("mts")}
                className={`px-2.5 py-1 rounded text-xs font-black uppercase transition ${
                  madrasahId === "mts"
                    ? "bg-brand-500 text-white shadow-retro-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
                title="Beralih ke Data MTs Ma'arif NU 2"
              >
                MTs
              </button>
              <button
                type="button"
                onClick={() => onSwitchMadrasah("ma")}
                className={`px-2.5 py-1 rounded text-xs font-black uppercase transition ${
                  madrasahId === "ma"
                    ? "bg-brand-500 text-white shadow-retro-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
                title="Beralih ke Data MA Ma'arif Nurus Salam"
              >
                MA
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleDownloadBulkLegger}
            disabled={isDownloadingBulk}
            className="btn-retro bg-emerald-600 hover:bg-emerald-500 text-white py-2 px-3 text-xs flex items-center gap-1.5 shadow-retro-sm disabled:opacity-50"
            title="Unduh seluruh legger nilai semua kelas dalam format Excel (.xlsx)"
          >
            {isDownloadingBulk ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>{isDownloadingBulk ? "Membuat Excel..." : "Unduh Seluruh Leger"}</span>
          </button>

          {onOpenLegger && (
            <button
              type="button"
              onClick={() => onOpenLegger(sortedKelas[0])}
              className="btn-retro-white py-2 px-3 text-xs flex items-center gap-1.5 shadow-retro-sm font-black"
              title={`Buka Legger semua kelas ${config.jenjang}`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-700" />
              <span>Legger</span>
            </button>
          )}

          {onOpenCetakRapor && (
            <button
              type="button"
              onClick={() => onOpenCetakRapor(sortedKelas[0])}
              className="btn-retro bg-brand-600 hover:bg-brand-700 text-white py-2 px-3 text-xs flex items-center gap-1.5 shadow-retro-sm font-black"
              title={`Buka Cetak Rapor seluruh siswa ${config.jenjang}`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Rapor</span>
            </button>
          )}

          {onOpenGuruAudit && (
            <button
              type="button"
              onClick={onOpenGuruAudit}
              className="btn-retro-white py-2 px-3 text-xs flex items-center gap-1.5 shadow-retro-sm font-black"
              title="Audit Ruang Guru Mapel & Bobot per Kelas"
            >
              <GraduationCap className="w-3.5 h-3.5 text-emerald-700" />
              <span>Audit Guru</span>
            </button>
          )}

          {onOpenWaliAudit && (
            <button
              type="button"
              onClick={onOpenWaliAudit}
              className="btn-retro-white py-2 px-3 text-xs flex items-center gap-1.5 shadow-retro-sm font-black"
              title="Audit Ruang Wali Kelas"
            >
              <UserCheck className="w-3.5 h-3.5 text-teal-700" />
              <span>Audit Wali</span>
            </button>
          )}

          <div className="bg-white border-2 border-retro-border px-3 py-1.5 rounded-lg shadow-retro-sm hidden md:block">
            <span className="text-slate-500 block text-[9px] font-black uppercase">Guru</span>
            <span className="font-black text-retro-black text-sm">{teachers.length}</span>
          </div>
          <div className="bg-retro-yellow border-2 border-retro-border px-3 py-1.5 rounded-lg shadow-retro-sm hidden md:block">
            <span className="text-retro-black block text-[9px] font-black uppercase">Rombel</span>
            <span className="font-black text-retro-black text-sm">{sortedKelas.length}</span>
          </div>
          <div className="bg-brand-500 text-white border-2 border-retro-border px-3 py-1.5 rounded-lg shadow-retro-sm">
            <span className="text-brand-100 block text-[9px] font-black uppercase">Progres</span>
            <span className="font-black text-sm">{matriksOverview?.rata_rata_persen || 0}%</span>
          </div>
        </div>
      </div>

      {/* Status Bagian Aktif (Terkoneksi dengan Sidebar) */}
      <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-bold hidden xs:inline">Bagian Aktif:</span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
            {activeTab === "visualisasi" && <><BarChart3 className="w-3.5 h-3.5 text-emerald-600" /> 1. Dashboard Nilai ({matriksOverview?.rata_rata_persen || 0}%)</>}
            {activeTab === "pembobotan" && <><Sliders className="w-3.5 h-3.5 text-emerald-600" /> 1B. Audit Pembobotan &amp; Rumus Nilai</>}
            {activeTab === "guru" && <><Users className="w-3.5 h-3.5 text-emerald-600" /> 2. Guru &amp; Akun ({teachers.length})</>}
            {activeTab === "plotting" && <><ClipboardList className="w-3.5 h-3.5 text-emerald-600" /> 3. Plotting Mengajar ({assignments.length})</>}
            {activeTab === "wali" && <><UserCheck className="w-3.5 h-3.5 text-emerald-600" /> 4. Wali Kelas ({homerooms.length}/{sortedKelas.length})</>}
            {activeTab === "siswa" && <><GraduationCap className="w-3.5 h-3.5 text-emerald-600" /> 5. Database Siswa ({allSiswa.length})</>}
            {activeTab === "kurikulum" && <><Layers className="w-3.5 h-3.5 text-emerald-600" /> 6. Mapel &amp; Ekskul ({mapelList.length})</>}
            {activeTab === "logs" && <><Shield className="w-3.5 h-3.5 text-emerald-600" /> 7. Riwayat Login ({loginLogs.length})</>}
            {activeTab === "pengaturan" && <><Settings className="w-3.5 h-3.5 text-emerald-600" /> 8. Pengaturan &amp; Backup</>}
            {activeTab === "integrasi" && <><CloudLightning className="w-3.5 h-3.5 text-amber-500" /> 9. Integrasi SI-NUSA</>}
          </span>
        </div>

        {onOpenMobileSidebar && (
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="md:hidden text-xs text-emerald-700 font-bold hover:bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200 transition flex items-center gap-1.5"
          >
            <span>☰ Menu Sidebar</span>
          </button>
        )}
      </div>

      {/* ================= TAB 1: VISUALISASI DATA PENILAIAN ================= */}
      {activeTab === "visualisasi" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <div className="card-retro p-4 bg-white space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-500 block">Total Rombongan Belajar</span>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-black text-retro-black">{matriksOverview?.total_kelas || 0}</span>
                <span className="text-xs font-bold text-slate-500">Kelas</span>
              </div>
              <p className="text-[10px] text-slate-500 font-bold">Terdaftar aktif di jenjang {config.jenjang}</p>
            </div>

            <div className="card-retro p-4 bg-retro-yellow space-y-1">
              <span className="text-[10px] font-black uppercase text-retro-black block">Progres Pengisian Madrasah</span>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-black text-retro-black">{matriksOverview?.rata_rata_persen || 0}%</span>
                <span className="text-xs font-black text-retro-black">Selesai</span>
              </div>
              <div className="w-full bg-white/70 h-2 rounded-full border border-retro-border overflow-hidden mt-1">
                <div
                  className="bg-brand-600 h-full transition-all duration-500"
                  style={{ width: `${matriksOverview?.rata_rata_persen || 0}%` }}
                />
              </div>
            </div>

            <div className="card-retro p-4 bg-white space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-500 block">Status Kelengkapan Kelas</span>
              <div className="flex items-center gap-2 pt-1 text-xs font-black">
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                  {matriksOverview?.kelas_lengkap || 0} Lengkap
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                  {matriksOverview?.kelas_sebagian || 0} Proses
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-bold mt-1">
                {matriksOverview?.kelas_kosong || 0} kelas belum ada nilai
              </p>
            </div>

            <div className="card-retro p-4 bg-white space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-500 block">Total Peserta Didik</span>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-black text-retro-black">{matriksOverview?.total_siswa || 0}</span>
                <span className="text-xs font-bold text-slate-500">Siswa</span>
              </div>
              <p className="text-[10px] text-brand-700 font-bold">
                {effectiveMapelHeaders.length} Mapel Aktif (KMA 1503)
              </p>
            </div>
          </div>

          {/* Toolbar Filter & View Switcher */}
          <div className="card-retro p-4 bg-retro-cream flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-black uppercase text-retro-black">Status:</span>
                <select
                  value={visFilterStatus}
                  onChange={e => setVisFilterStatus(e.target.value as any)}
                  className="text-xs py-1.5 px-2.5 rounded-lg border-2 border-retro-border bg-white font-black shadow-retro-sm"
                >
                  <option value="all">Semua Status</option>
                  <option value="lengkap">✓ Lengkap (100%)</option>
                  <option value="sebagian">⏳ Sedang Diisi</option>
                  <option value="kosong">✕ Belum Ada Nilai</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-black uppercase text-retro-black">Tingkat:</span>
                <select
                  value={visFilterTingkat}
                  onChange={e => setVisFilterTingkat(e.target.value)}
                  className="text-xs py-1.5 px-2.5 rounded-lg border-2 border-retro-border bg-white font-black shadow-retro-sm"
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
              </div>

              <div className="relative w-40 sm:w-48">
                <input
                  type="text"
                  value={visSearchKelas}
                  onChange={e => setVisSearchKelas(e.target.value)}
                  placeholder="Cari kelas..."
                  className="w-full text-xs py-1.5 pl-7 pr-2 rounded-lg border-2 border-retro-border bg-white font-black shadow-retro-sm"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase text-retro-black hidden sm:inline">Tampilan:</span>
              <div className="flex items-center bg-white rounded-lg border-2 border-retro-border p-0.5 shadow-retro-sm">
                <button
                  type="button"
                  onClick={() => setVisViewMode("grid")}
                  className={`px-2.5 py-1 rounded text-xs font-black flex items-center gap-1 transition ${
                    visViewMode === "grid" ? "bg-brand-500 text-white" : "text-slate-600 hover:text-retro-black"
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisViewMode("matrix")}
                  className={`px-2.5 py-1 rounded text-xs font-black flex items-center gap-1 transition ${
                    visViewMode === "matrix" ? "bg-brand-500 text-white" : "text-slate-600 hover:text-retro-black"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Matriks</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => refreshData(true)}
                className="btn-retro-white p-1.5 text-xs font-black"
                title="Segarkan Data (Bersihkan Cache)"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-700" />
              </button>
            </div>
          </div>

          {visViewMode === "grid" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredVisKelas.map(k => {
                let badgeClass = "bg-slate-100 text-slate-700 border-slate-300";
                let badgeText = "Belum Ada Nilai";
                let borderHighlight = "border-retro-border";

                if (k.persen_progres === 100) {
                  badgeClass = "bg-emerald-500 text-white border-emerald-700";
                  badgeText = "✓ Lengkap 100%";
                  borderHighlight = "border-emerald-600 shadow-retro-sm";
                } else if (k.persen_progres > 0 || k.mapel_sebagian > 0) {
                  badgeClass = "bg-amber-400 text-retro-black border-amber-600";
                  badgeText = `⏳ ${k.persen_progres}% Selesai`;
                  borderHighlight = "border-amber-500 shadow-retro-sm";
                }

                return (
                  <div
                    key={k.kelas}
                    className={`card-retro p-4 bg-white border-2 ${borderHighlight} space-y-3 hover:translate-y-[-2px] transition duration-150 flex flex-col justify-between`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 border-b-2 border-slate-100 pb-2">
                        <div>
                          <span className="text-[10px] font-black uppercase text-slate-400">Rombel</span>
                          <h4 className="text-base font-black text-retro-black">Kelas {k.kelas}</h4>
                        </div>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${badgeClass}`}>
                          {badgeText}
                        </span>
                      </div>

                      <div className="space-y-1 mt-3">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-600">Mapel Terisi:</span>
                          <span className="font-mono font-black text-retro-black">
                            {k.mapel_lengkap} / {k.total_mapel} Mapel
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 h-2.5 rounded-full border border-retro-border overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              k.persen_progres === 100
                                ? "bg-emerald-500"
                                : k.persen_progres > 0
                                ? "bg-amber-400"
                                : "bg-slate-300"
                            }`}
                            style={{ width: `${k.persen_progres}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-3 pt-2 border-t border-slate-100 text-[11px] font-bold">
                        <div>
                          <span className="text-slate-400 text-[9px] uppercase block">Jumlah Siswa:</span>
                          <span className="text-retro-black">{k.total_siswa} Peserta</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[9px] uppercase block">Belum Terisi:</span>
                          <span className="text-red-700 font-mono font-black">{k.mapel_kosong} Mapel</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedDetailKelas(k)}
                      className="w-full py-1.5 px-3 btn-retro-white text-xs font-black flex items-center justify-center gap-1.5 shadow-retro-sm mt-3"
                    >
                      <Eye className="w-3.5 h-3.5 text-brand-600" />
                      <span>Cek Status Seluruh Mapel</span>
                    </button>
                  </div>
                );
              })}
              {filteredVisKelas.length === 0 && (
                <div className="col-span-full card-retro p-8 text-center text-xs text-slate-500 font-bold">
                  Tidak ada kelas yang cocok dengan filter yang dipilih.
                </div>
              )}
            </div>
          )}

          {visViewMode === "matrix" && (
            <div className="card-retro p-4 bg-white space-y-3">
              <div>
                <h4 className="text-xs sm:text-sm font-black text-retro-black uppercase">
                  Matriks Pengisian Nilai (Kelas × Mata Pelajaran KMA 1503)
                </h4>
                <p className="text-[11px] text-slate-500 font-bold">
                  Hijau (✓) = Terisi Penuh / Terkirim • Kuning (⏳) = Terisi Sebagian • Abu (✕) = Belum Terisi
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm max-h-[600px] overflow-y-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-retro-yellow text-retro-black font-black uppercase sticky top-0 z-20 border-b-2 border-retro-border">
                    <tr>
                      <th className="py-2.5 px-3 w-28 bg-retro-yellow sticky left-0 z-30 border-r-2 border-retro-border">
                        Kelas
                      </th>
                      <th className="py-2.5 px-3 w-24 text-center border-r-2 border-retro-border">Progres</th>
                      {effectiveMapelHeaders.map(m => (
                        <th
                          key={m.kode}
                          title={`${m.kode} - ${m.nama}`}
                          className="py-2.5 px-2 text-center border-r border-slate-300 min-w-[70px]"
                        >
                          <span className="block text-[10px] font-mono">{m.kode}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y-2 divide-slate-100 font-bold">
                    {filteredVisKelas.map(k => (
                      <tr key={k.kelas} className="hover:bg-brand-50/30">
                        <td className="py-2 px-3 font-black text-retro-black sticky left-0 z-10 bg-white border-r-2 border-retro-border">
                          Kelas {k.kelas}
                        </td>
                        <td className="py-2 px-2 text-center border-r-2 border-retro-border font-mono font-black">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              k.persen_progres === 100
                                ? "bg-emerald-100 text-emerald-800"
                                : k.persen_progres > 0
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {k.persen_progres}%
                          </span>
                        </td>
                        {effectiveMapelHeaders.map(m => {
                          const item = k.details.find(d => d.kode_mapel.toLowerCase() === m.kode.toLowerCase());
                          const isFull = item?.status === "lengkap";
                          const isHalf = item?.status === "sebagian";

                          return (
                            <td
                              key={m.kode}
                              className="py-1.5 px-1 text-center border-r border-slate-200"
                              title={`${m.nama} di Kelas ${k.kelas}: ${
                                isFull
                                  ? `Terisi Lengkap (${item?.siswa_ternilai}/${item?.total_siswa} siswa) - Guru: ${item?.guru_pengampu}`
                                  : isHalf
                                  ? `Terisi Sebagian (${item?.siswa_ternilai}/${item?.total_siswa} siswa) - Guru: ${item?.guru_pengampu}`
                                  : `Belum Terisi - Guru: ${item?.guru_pengampu || "Belum Ditugaskan"}`
                              }`}
                            >
                              {isFull ? (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-emerald-500 text-white font-black text-xs shadow-retro-sm">
                                  ✓
                                </span>
                              ) : isHalf ? (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-amber-400 text-retro-black font-black text-xs shadow-retro-sm">
                                  ⏳
                                </span>
                              ) : (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-slate-100 text-slate-400 font-black text-xs">
                                  ✕
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MODAL DRILL-DOWN DETAIL MAPEL PER KELAS */}
          {selectedDetailKelas && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
              <div className="card-retro bg-white max-w-3xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b-2 border-retro-border pb-3">
                  <div>
                    <span className="badge-retro bg-brand-500 text-white text-[10px]">DETAIL STATUS NILAI</span>
                    <h3 className="text-base sm:text-lg font-black text-retro-black uppercase mt-1">
                      Kelas {selectedDetailKelas.kelas} ({selectedDetailKelas.total_siswa} Siswa)
                    </h3>
                    <p className="text-xs text-slate-600 font-bold">
                      Kelengkapan: {selectedDetailKelas.mapel_lengkap} dari {selectedDetailKelas.total_mapel} Mapel Terisi ({selectedDetailKelas.persen_progres}%)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDetailKelas(null)}
                    className="p-1.5 rounded-lg border-2 border-retro-border bg-slate-100 hover:bg-red-100 font-black text-retro-black"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-retro-yellow text-retro-black font-black uppercase border-b-2 border-retro-border">
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">No</th>
                        <th className="py-2.5 px-3 w-20">Kode</th>
                        <th className="py-2.5 px-3">Mata Pelajaran (KMA 1503)</th>
                        <th className="py-2.5 px-3">Guru Pengampu</th>
                        <th className="py-2.5 px-3 w-28 text-center">Siswa Ternilai</th>
                        <th className="py-2.5 px-3 w-28 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y-2 divide-slate-100 font-bold">
                      {selectedDetailKelas.details.map((m, idx) => (
                        <tr key={m.kode_mapel} className="hover:bg-brand-50/40">
                          <td className="py-2 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                          <td className="py-2 px-3 font-mono text-brand-800">{m.kode_mapel}</td>
                          <td className="py-2 px-3 text-retro-black">{m.nama_mapel}</td>
                          <td className="py-2 px-3 text-slate-700">{m.guru_pengampu}</td>
                          <td className="py-2 px-3 text-center font-mono">
                            {m.siswa_ternilai} / {m.total_siswa}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {m.status === "lengkap" ? (
                              <span className="badge-retro bg-emerald-500 text-white text-[10px]">✓ Terisi</span>
                            ) : m.status === "sebagian" ? (
                              <span className="badge-retro bg-amber-400 text-retro-black text-[10px]">⏳ Sebagian</span>
                            ) : (
                              <span className="badge-retro bg-slate-200 text-slate-600 text-[10px]">✕ Kosong</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDetailKelas(null)}
                    className="btn-retro-primary py-2 px-4 text-xs font-black uppercase"
                  >
                    Tutup Detail
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SEKSI INDIKATOR KETERHUBUNGAN & PENUGASAN GURU MENGAJAR */}
          <div className="card-retro p-5 bg-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-retro-border pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="badge-retro bg-emerald-600 text-white text-[10px]">
                    KETERHUBUNGAN GURU ({config.jenjang})
                  </span>
                  <span className="badge-retro bg-retro-yellow text-retro-black text-[10px]">
                    {effectiveActivePeriod.label}
                  </span>
                </div>
                <h4 className="text-sm sm:text-base font-black text-retro-black uppercase tracking-wider mt-1 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-700" />
                  <span>Indikator Keterhubungan &amp; Penugasan Guru Mengajar</span>
                </h4>
                <p className="text-[11px] text-slate-600 font-bold">
                  Pantau guru yang sudah terhubung memilih tugas kelas &amp; mapel beserta progres pengisian nilainya.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {teachersOverview.guru_terhubung > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAllAssignments}
                    className="btn-retro bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300 px-3 py-1.5 text-xs font-black flex items-center gap-1.5"
                    title="Reset seluruh pilihan mapel & kelas semua guru di madrasah ini (nilai siswa tetap aman)"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Semua Tugas Guru</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab("plotting")}
                  className="btn-retro-white px-3 py-1.5 text-xs font-black flex items-center gap-1.5"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Kelola Plotting</span>
                </button>
                <button
                  type="button"
                  onClick={() => refreshData(true)}
                  className="btn-retro-white p-1.5 text-xs"
                  title="Segarkan Data Keterhubungan Guru"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-700" />
                </button>
              </div>
            </div>

            {/* 3 Kartu KPI Keterhubungan Guru */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <span className="text-[10px] font-black uppercase text-emerald-800 block">Guru Terhubung</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-black text-emerald-950">
                    {teachersOverview.guru_terhubung} / {teachersOverview.total_guru}
                  </span>
                  <span className="text-xs font-bold text-emerald-700">
                    {teachersOverview.total_guru > 0
                      ? Math.round((teachersOverview.guru_terhubung / teachersOverview.total_guru) * 100)
                      : 0}%
                  </span>
                </div>
                <p className="text-[10px] text-emerald-700 font-semibold">
                  Sudah memiliki tugas kelas &amp; mata pelajaran aktif
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                <span className="text-[10px] font-black uppercase text-amber-800 block">Belum Memilih Tugas</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-black text-amber-950">
                    {teachersOverview.guru_belum_terhubung}
                  </span>
                  <span className="text-xs font-bold text-amber-700">Guru</span>
                </div>
                <p className="text-[10px] text-amber-700 font-semibold">
                  Belum memilih kelas &amp; mapel di sesi mengajar / plotting
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-[10px] font-black uppercase text-slate-600 block">Total Slot Kelas–Mapel Terampu</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-black text-slate-900">
                    {teachersOverview.total_slot_aktif}
                  </span>
                  <span className="text-xs font-bold text-slate-600">Slot</span>
                </div>
                <p className="text-[10px] text-slate-500 font-semibold">
                  Kombinasi aktif (Kelas × Mapel) terhubung di {config.jenjang}
                </p>
              </div>
            </div>

            {/* Filter & Pencarian Cepat Keterhubungan Guru */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-retro-cream p-3 rounded-xl border border-slate-200">
              <div className="relative flex-1 min-w-[200px]">
                <input
                  type="text"
                  value={overviewTeacherSearch}
                  onChange={e => setOverviewTeacherSearch(e.target.value)}
                  placeholder="Cari nama guru, username, mata pelajaran, atau kelas..."
                  className="w-full text-xs py-1.5 pl-8 pr-3 rounded-lg border border-slate-300 bg-white font-semibold"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: "all", label: `Semua (${teachersOverview.total_guru})` },
                    { id: "connected", label: `Sudah Terhubung (${teachersOverview.guru_terhubung})` },
                    { id: "unconnected", label: `Belum Memilih (${teachersOverview.guru_belum_terhubung})` },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOverviewTeacherFilter(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition border ${
                      overviewTeacherFilter === opt.id
                        ? "bg-emerald-600 text-white border-emerald-700 shadow-2xs"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Daftar / Tabel Keterhubungan Guru Mengajar */}
            <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm max-h-[520px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-retro-yellow text-retro-black font-black border-b-2 border-retro-border uppercase sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th className="py-2.5 px-3 min-w-[200px]">Guru &amp; Status Keterhubungan</th>
                    <th className="py-2.5 px-3 min-w-[280px]">Mata Pelajaran &amp; Kelas yang Diajar</th>
                    <th className="py-2.5 px-3 w-48 text-center">Ringkasan Progres</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-100 font-bold">
                  {filteredOverviewTeachers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500 italic">
                        Tidak ada guru yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredOverviewTeachers.map((t, idx) => (
                      <tr key={t.guru_id} className="hover:bg-brand-50/30 align-top">
                        <td className="py-2.5 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-black text-retro-black">{t.guru_nama}</div>
                          <div className="text-[10px] text-slate-500 font-mono mb-1.5">{formatUsernameHandle(t.username)}</div>
                          {t.is_connected ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                              ✓ Terhubung • {t.total_slots} Kelas–Mapel
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                              ○ Belum Memilih Tugas
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {t.mapel_groups.length === 0 ? (
                            <span className="text-[11px] text-slate-400 italic font-medium">
                              Belum ada kelas/mapel yang dipilih atau diplot.
                            </span>
                          ) : (
                            <div className="space-y-1.5">
                              {t.mapel_groups.map(mg => (
                                <div key={mg.kode_mapel} className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-black text-slate-800">
                                    {mg.nama_mapel}:
                                  </span>
                                  {mg.kelas_list.map(cls => {
                                    const pillCls =
                                      cls.status === "terkirim"
                                        ? "bg-emerald-600 text-white border-emerald-700"
                                        : cls.status === "lengkap"
                                        ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                                        : cls.status === "sebagian"
                                        ? "bg-amber-100 text-amber-900 border-amber-300"
                                        : "bg-slate-100 text-slate-600 border-slate-300";

                                    const statusSuffix =
                                      cls.status === "terkirim"
                                        ? " ✓"
                                        : cls.status === "lengkap"
                                        ? " ✓"
                                        : cls.status === "sebagian"
                                        ? ` (${cls.siswa_ternilai}/${cls.total_siswa})`
                                        : "";

                                    const statusTitle =
                                      cls.status === "terkirim"
                                        ? `Terkirim (${cls.siswa_ternilai}/${cls.total_siswa} siswa)`
                                        : cls.status === "lengkap"
                                        ? `Lengkap (${cls.siswa_ternilai}/${cls.total_siswa} siswa, belum kirim)`
                                        : cls.status === "sebagian"
                                        ? `Sebagian (${cls.siswa_ternilai}/${cls.total_siswa} siswa - ${cls.percent}%)`
                                        : `Belum diisi (0/${cls.total_siswa} siswa)`;

                                    return (
                                      <span
                                        key={`${mg.kode_mapel}-${cls.kelas}`}
                                        title={`${mg.nama_mapel} • Kelas ${cls.kelas}: ${statusTitle}`}
                                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${pillCls}`}
                                      >
                                        {cls.kelas}
                                        {statusSuffix}
                                      </span>
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {t.is_connected ? (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-center gap-1 text-[10px]">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold" title="Sudah dikirim ke Wali Kelas">
                                  {t.terkirim_slots} Kirim
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold" title="Nilai lengkap 100% (belum kirim)">
                                  {t.lengkap_slots} Lengkap
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 font-bold" title="Sebagian siswa terisi">
                                  {t.sebagian_slots} Proses
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 font-bold" title="Belum ada nilai">
                                  {t.belum_slots} Belum
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleResetTeacherAssignments(t.guru_id, t.guru_nama)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-50 hover:bg-rose-50 text-amber-900 hover:text-rose-800 border border-amber-300 hover:border-rose-300 transition"
                                title={`Reset pilihan mapel & kelas untuk ${t.guru_nama}`}
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset Mapel</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 1B: AUDIT REKAP PEMBOBOTAN & TRANSPARANSI LOGIKA NILAI ================= */}
      {activeTab === "pembobotan" && (
        <div className="space-y-5">
          {/* Header & Ringkasan Audit Pembobotan */}
          <div className="card-retro p-5 bg-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-retro-border pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="badge-retro bg-teal-600 text-white text-[10px]">
                    AUDIT PEMBOBOTAN ({config.jenjang})
                  </span>
                  <span className="badge-retro bg-retro-yellow text-retro-black text-[10px]">
                    {effectiveActivePeriod.label}
                  </span>
                </div>
                <h4 className="text-sm sm:text-base font-black text-retro-black uppercase tracking-wider mt-1 flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-emerald-700" />
                  <span>Rekap Pembobotan Guru Mapel &amp; Transparansi Rumus Nilai</span>
                </h4>
                <p className="text-[11px] text-slate-600 font-bold">
                  Periksa komposisi bobot (Formatif / STS / SAS) setiap kelas &amp; mapel, sekaligus lacak atau simulasikan perhitungan NA hingga Katrol RDM.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsLogikaModalOpen(true)}
                  className="btn-retro bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-black flex items-center gap-1.5 shadow-retro-sm"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>Buka Ringkasan Rumus (Modal)</span>
                </button>
                <button
                  type="button"
                  onClick={() => refreshData(true)}
                  className="btn-retro-white p-2 text-xs"
                  title="Segarkan Data Pembobotan"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-700" />
                </button>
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
            <div className="flex flex-wrap items-center gap-2.5 bg-retro-cream p-3 rounded-xl border border-slate-200">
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
            <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm max-h-[460px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-retro-yellow text-retro-black font-black border-b-2 border-retro-border uppercase sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th className="py-2.5 px-3">Mata Pelajaran</th>
                    <th className="py-2.5 px-3 w-28">Kelas / Rombel</th>
                    <th className="py-2.5 px-3">Guru Pengampu</th>
                    <th className="py-2.5 px-3 text-center">Bobot (Formatif / STS / SAS)</th>
                    <th className="py-2.5 px-3 w-20 text-center">Total</th>
                    <th className="py-2.5 px-3 w-32 text-center">Status Validitas</th>
                    <th className="py-2.5 px-3 w-28 text-center">Lacak Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-100 font-bold">
                  {filteredBobotAuditRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500 italic">
                        Tidak ada data pembobotan yang cocok dengan filter yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredBobotAuditRows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-brand-50/30">
                        <td className="py-2 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                        <td className="py-2 px-3">
                          <div className="font-black text-retro-black">{row.nama_mapel}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {row.kode_mapel} &bull; KKM {row.kkm}
                          </div>
                        </td>
                        <td className="py-2 px-3">
                          <span className="badge-retro bg-slate-100 text-slate-900 border border-slate-300 text-[10px]">
                            Kelas {row.kelas}
                          </span>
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
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleLoadRealToSimulator(row.kelas, row.kode_mapel)}
                            className="px-2 py-1 rounded bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-400 text-[10px] font-black text-emerald-800 transition inline-flex items-center gap-1"
                            title={`Lacak hitungan nilai siswa ${row.nama_mapel} Kelas ${row.kelas}`}
                          >
                            <Calculator className="w-3 h-3" />
                            <span>Lacak</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Panel Transparansi Logika & Alur Pengolahan Nilai + Simulasi Interaktif */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Kiri: Transparansi Rumus & Aturan Resmi */}
            <div className="lg:col-span-5 card-retro p-5 bg-white space-y-4">
              <div className="border-b-2 border-retro-border pb-3">
                <h4 className="text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-emerald-700" />
                  <span>Transparansi Logika &amp; Alur Nilai</span>
                </h4>
                <p className="text-[11px] text-slate-600 font-bold">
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
            </div>

            {/* Kanan: Simulasi / Lacak Hitungan Nilai Interaktif */}
            <div className="lg:col-span-7 card-retro p-5 bg-white space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-retro-border pb-3">
                <div>
                  <h4 className="text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                    <Calculator className="w-4 h-4 text-emerald-700" />
                    <span>Simulasi / Lacak Hitungan Nilai</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 font-bold">
                    Lacak proses nilai siswa asli atau uji simulasi angka secara bertahap.
                  </p>
                </div>
                <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setSimMode("real")}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                      simMode === "real" ? "bg-white text-emerald-800 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    Data Siswa Asli
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimMode("manual")}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                      simMode === "manual" ? "bg-white text-emerald-800 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    Simulasi Bebas
                  </button>
                </div>
              </div>

              {simMode === "real" ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-retro-cream p-3 rounded-xl border border-slate-200">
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
                <div className="space-y-3 bg-retro-cream p-3.5 rounded-xl border border-slate-200">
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
            </div>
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
          <div className="card-retro bg-white max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-2 border-retro-border pb-3">
              <div>
                <span className="badge-retro bg-emerald-600 text-white text-[10px]">
                  TRANSPARANSI ALGORITMA PENILAIAN
                </span>
                <h3 className="text-base font-black text-retro-black uppercase mt-1">
                  Alur &amp; Rumus Pengolahan Nilai Rapor &amp; RDM
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLogikaModalOpen(false)}
                className="p-1.5 rounded-lg border-2 border-retro-border bg-slate-100 hover:bg-red-100 font-black text-retro-black"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-black text-slate-900 mb-1">1. Nilai Akhir (NA) Terbobot</p>
                <p className="font-mono text-[11px] bg-white p-2 rounded border border-slate-200 mb-1">
                  NA = ((Rata PH × Bobot Formatif) + (STS × Bobot STS) + (SAS × Bobot SAS)) / 100
                </p>
                <p>Hanya menghitung slot PH1–PH6 yang sudah terisi nilai.</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-black text-slate-900 mb-1">2. Standar KKM Resmi</p>
                <p>
                  <strong>75</strong> untuk Matematika (MTK), IPA (IPA/Biologi/Fisika/Kimia), Bahasa Indonesia (BIN), dan Bahasa Inggris (BIG);{" "}
                  <strong>80</strong> untuk seluruh mata pelajaran lainnya.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-black text-slate-900 mb-1">3. Katrol RDM Proporsional Linear Di Atas KKM</p>
                <p className="font-mono text-[11px] bg-white p-2 rounded border border-slate-200 mb-1">
                  Katrol = KKM + ((Skor - MinKelas) / (MaxKelas - MinKelas)) × (98 - KKM)
                </p>
                <p>
                  Nilai di bawah KKM diangkat proporsional di atas KKM dengan batas maksimal 98/100 pada file .xlsx RDM, mempertahankan peringkat kelas, dan membiarkan siswa belum dinilai tetap kosong.
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsLogikaModalOpen(false)}
                className="btn-retro-primary py-2 px-4 text-xs font-black uppercase"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: MANAJEMEN GURU & AKUN ================= */}
      {activeTab === "guru" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Form Tambah Guru */}
          <div className="card-retro p-5 space-y-4 bg-retro-cream">
            <h4 className="text-xs font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5 border-b-2 border-retro-border pb-2">
              <Plus className="w-4 h-4 text-brand-600" />
              Tambah Guru / Pendidik
            </h4>
            <form onSubmit={handleAddTeacher} className="space-y-3">
              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Nama Lengkap &amp; Gelar:</label>
                <input
                  type="text"
                  required
                  value={newNama}
                  onChange={e => setNewNama(e.target.value)}
                  placeholder="Contoh: Siti Fatimah, S.Pd.I."
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white font-bold shadow-retro-sm focus:border-brand-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">NIK / NUPTK:</label>
                <input
                  type="text"
                  value={newNip}
                  onChange={e => setNewNip(e.target.value)}
                  placeholder="35051..."
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white font-mono font-bold shadow-retro-sm focus:border-brand-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Jenis Kelamin:</label>
                <select
                  value={newJk}
                  onChange={e => setNewJk(e.target.value as "L" | "P")}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white font-bold shadow-retro-sm focus:border-brand-500"
                >
                  <option value="L">Laki-Laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Username Login:</label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={e => setNewUsername(e.target.value.replace(/^@+/, ""))}
                  placeholder="Contoh: nusa188 (tanpa @)"
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white font-mono font-bold shadow-retro-sm focus:border-brand-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Kata Sandi Awal:</label>
                <input
                  type="text"
                  required
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white font-mono font-bold shadow-retro-sm focus:border-brand-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 btn-retro-primary text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-retro-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Akun Guru</span>
              </button>
            </form>
          </div>

          {/* Tabel Daftar Guru */}
          <div className="lg:col-span-2 card-retro p-5 space-y-4 bg-white">
            <div className="flex flex-wrap items-center justify-between border-b-2 border-retro-border pb-3 gap-3">
              <div>
                <h4 className="text-xs sm:text-sm font-black text-retro-black uppercase tracking-wider">
                  Daftar Pendidik ({teachers.length} Guru Terdaftar)
                </h4>
                <p className="text-[11px] text-slate-500 font-bold">
                  Seluruh guru aktif di {config.nama_madrasah} • Sandi default awal: Lodoyo2026
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCetakGuruModalOpen(true)}
                  className="btn-retro bg-brand-500 hover:bg-brand-600 text-white px-3 py-1.5 text-xs flex items-center gap-1.5 shadow-retro-sm font-black"
                  title="Cetak & Unduh Daftar Akun Guru Format PDF A4"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Unduh Akun Guru (PDF A4)</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetAllPasswords}
                  className="btn-retro bg-retro-orange hover:bg-orange-600 text-white px-2.5 py-1.5 text-xs flex items-center gap-1 shadow-retro-sm font-black"
                  title="Reset seluruh password guru ke default Lodoyo2026"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Semua Password</span>
                </button>

                <div className="relative w-full sm:w-52">
                  <input
                    type="text"
                    value={searchTeacher}
                    onChange={e => {
                      setSearchTeacher(e.target.value);
                      setTeacherPage(1);
                    }}
                    placeholder="Cari nama, username, email..."
                    className="w-full text-xs py-1.5 pl-7 pr-2.5 rounded-lg border-2 border-retro-border bg-retro-cream font-bold"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-2.5" />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm max-h-[500px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-retro-yellow text-retro-black font-black border-b-2 border-retro-border uppercase sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th className="py-2.5 px-3">Nama Lengkap &amp; Identitas</th>
                    <th className="py-2.5 px-3 w-28">Username (ID)</th>
                    <th className="py-2.5 px-3 w-36">Status Sandi</th>
                    <th className="py-2.5 px-3 w-28 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-100 font-bold">
                  {paginatedTeachers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 italic">
                        Tidak ada guru yang cocok dengan kata kunci &quot;{searchTeacher}&quot;.
                      </td>
                    </tr>
                  ) : (
                    paginatedTeachers.map((t, idx) => {
                      const isDefaultPass = !t.password || t.password === "Lodoyo2026";
                      const hasContact = Boolean(t.email?.trim() && t.no_wa?.trim());
                      const teacherOv = teacherOverviewMap.get(t.id);
                      return (
                        <tr key={t.id} className="hover:bg-brand-50/40">
                          <td className="py-2 px-3 text-center text-slate-500 font-mono">
                            {(Math.min(teacherPage, totalTeacherPages) - 1) * TEACHERS_PER_PAGE + idx + 1}
                          </td>
                          <td className="py-2 px-3 text-retro-black">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{t.nama_user}</span>
                              {hasContact ? (
                                <span className="px-1.5 py-0.5 rounded text-[9px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Kontak ✓
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[9px] bg-amber-50 text-amber-800 border border-amber-200">
                                  Belum isi WA/Email
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              NIK: {t.nip || "-"} • ({t.jenis_kelamin || "-"})
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {teacherOv?.is_connected ? (
                                <>
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    ✓ Terhubung ({teacherOv.total_slots} slot)
                                  </span>
                                  {teacherOv.mapel_groups.map(mg => (
                                    <span
                                      key={mg.kode_mapel}
                                      className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                                      title={`${mg.nama_mapel}: ${mg.kelas_list.map(c => c.kelas).join(", ")}`}
                                    >
                                      {mg.kode_mapel}: {mg.kelas_list.map(c => c.kelas).join(", ")}
                                    </span>
                                  ))}
                                </>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  ○ Belum memilih tugas
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono font-black text-brand-800">{formatUsernameHandle(t.username)}</td>
                          <td className="py-2 px-3 font-mono text-[11px] bg-slate-50">
                            {isDefaultPass ? (
                              <span className="text-slate-700">Default (Lodoyo2026)</span>
                            ) : (
                              <span className="text-emerald-700 font-semibold">•••••••• (Custom)</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {teacherOv?.is_connected && (
                                <button
                                  type="button"
                                  onClick={() => handleResetTeacherAssignments(t.id, t.nama_user)}
                                  className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-black"
                                  title="Reset Mapel & Kelas Mengajar"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleResetSinglePassword(t)}
                                className="p-1.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-400 font-black"
                                title="Reset Password ke default (Lodoyo2026)"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditTeacher(t)}
                                className="p-1.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-black"
                                title="Edit Data Guru"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTeacher(t.id, t.nama_user)}
                                className="p-1.5 rounded bg-red-100 hover:bg-red-200 text-red-900 border border-red-300 font-black"
                                title="Hapus Akun Guru"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalTeacherPages > 1 && (
              <div className="flex flex-wrap items-center justify-between p-3 bg-slate-50 rounded-xl border-2 border-retro-border text-xs font-bold gap-2">
                <span className="text-slate-600">
                  Menampilkan {(Math.min(teacherPage, totalTeacherPages) - 1) * TEACHERS_PER_PAGE + 1} -{" "}
                  {Math.min(Math.min(teacherPage, totalTeacherPages) * TEACHERS_PER_PAGE, filteredTeachers.length)} dari{" "}
                  {filteredTeachers.length} Guru
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={teacherPage <= 1}
                    onClick={() => setTeacherPage(prev => Math.max(1, prev - 1))}
                    className="btn-retro bg-white px-2.5 py-1 text-xs disabled:opacity-40"
                  >
                    « Prev
                  </button>
                  <span className="px-2 font-mono font-black text-slate-800">
                    {Math.min(teacherPage, totalTeacherPages)} / {totalTeacherPages}
                  </span>
                  <button
                    type="button"
                    disabled={teacherPage >= totalTeacherPages}
                    onClick={() => setTeacherPage(prev => Math.min(totalTeacherPages, prev + 1))}
                    className="btn-retro bg-white px-2.5 py-1 text-xs disabled:opacity-40"
                  >
                    Next »
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EDIT GURU MODAL */}
      {editingTeacher && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="card-retro bg-white max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b-2 border-retro-border pb-2">
              <h4 className="text-xs font-black text-retro-black uppercase">Edit Akun Guru</h4>
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                className="font-black text-slate-500 hover:text-retro-black"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveEditTeacher} className="space-y-3 font-bold">
              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Nama Lengkap &amp; Gelar:</label>
                <input
                  type="text"
                  required
                  value={editNama}
                  onChange={e => setEditNama(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">NIK / NUPTK:</label>
                <input
                  type="text"
                  value={editNip}
                  onChange={e => setEditNip(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Jenis Kelamin:</label>
                <select
                  value={editJk}
                  onChange={e => setEditJk(e.target.value as "L" | "P")}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream"
                >
                  <option value="L">Laki-Laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Username:</label>
                <input
                  type="text"
                  required
                  value={editUsername}
                  onChange={e => setEditUsername(e.target.value.replace(/^@+/, ""))}
                  placeholder="Contoh: nusa188 (tanpa @)"
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-black text-retro-black uppercase">Setel Ulang Kata Sandi (Opsional):</label>
                  <button
                    type="button"
                    onClick={() => setEditPassword("Lodoyo2026")}
                    className="text-[10px] text-brand-700 hover:text-brand-900 underline font-black"
                  >
                    Set ke Lodoyo2026
                  </button>
                </div>
                <input
                  type="text"
                  value={editPassword}
                  onChange={e => setEditPassword(e.target.value)}
                  placeholder="Biarkan kosong agar kata sandi lama tetap aman"
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream font-mono"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTeacher(null)}
                  className="w-1/2 py-2 btn-retro-white text-xs font-black uppercase"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2 btn-retro-primary text-xs font-black uppercase"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= TAB 3: PLOTTING GURU MENGAJAR (TEACHER ASSIGNMENTS) ================= */}
      {activeTab === "plotting" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          <div className="card-retro p-5 space-y-4 bg-retro-cream">
            <h4 className="text-xs font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5 border-b-2 border-retro-border pb-2">
              <ClipboardList className="w-4 h-4 text-brand-600" />
              Plot Guru Mengajar
            </h4>
            <form onSubmit={handleAddAssignment} className="space-y-3 font-bold">
              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Pilih Guru Pengampu:</label>
                <select
                  value={plotGuruId}
                  onChange={e => setPlotGuruId(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white shadow-retro-sm"
                >
                  <option value="">-- Pilih Guru --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.nama_user} ({formatUsernameHandle(t.username)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Mata Pelajaran:</label>
                <select
                  value={plotKodeMapel}
                  onChange={e => setPlotKodeMapel(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white shadow-retro-sm"
                >
                  {mapelList.map(m => (
                    <option key={m.id} value={m.kode_mapel}>
                      [{m.kode_mapel}] {m.nama_mapel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Rombel / Kelas:</label>
                <select
                  value={plotKelasTarget}
                  onChange={e => setPlotKelasTarget(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white shadow-retro-sm font-black"
                >
                  {sortedKelas.map(k => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 btn-retro-primary text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-retro-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Plotting Mengajar</span>
              </button>
            </form>
            <p className="text-[10px] text-slate-600 font-semibold leading-relaxed">
              Plotting ini menampilkan nama Guru Pengampu resmi pada Matriks Dashboard, Ruang Guru, dan Monitoring Wali Kelas.
            </p>
          </div>

          <div className="lg:col-span-2 card-retro p-5 space-y-4 bg-white">
            <div className="flex flex-wrap items-center justify-between border-b-2 border-retro-border pb-3 gap-3">
              <div>
                <h4 className="text-xs sm:text-sm font-black text-retro-black uppercase tracking-wider">
                  Daftar Plotting Guru Mengajar ({filteredAssignments.length})
                </h4>
                <p className="text-[11px] text-slate-500 font-bold">
                  Pemetaan Guru → Mata Pelajaran → Kelas pada {config.nama_madrasah}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={assignments.length === 0}
                  onClick={handleResetAllAssignments}
                  className="btn-retro bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300 px-2.5 py-1.5 text-xs flex items-center gap-1 font-black disabled:opacity-40"
                  title="Reset seluruh plotting mengajar di madrasah ini (nilai siswa tetap aman)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Semua Plotting ({assignments.length})</span>
                </button>
                <select
                  value={plotFilterKelas}
                  onChange={e => setPlotFilterKelas(e.target.value)}
                  className="text-xs py-1.5 px-2.5 rounded-lg border-2 border-retro-border bg-retro-cream font-bold"
                >
                  <option value="all">Semua Kelas</option>
                  {sortedKelas.map(k => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
                <div className="relative w-44">
                  <input
                    type="text"
                    value={plotSearch}
                    onChange={e => setPlotSearch(e.target.value)}
                    placeholder="Cari guru / mapel..."
                    className="w-full text-xs py-1.5 pl-7 pr-2 rounded-lg border-2 border-retro-border bg-retro-cream font-bold"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-2.5" />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm max-h-[500px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-retro-yellow text-retro-black font-black border-b-2 border-retro-border uppercase sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th className="py-2.5 px-3 w-24">Kelas</th>
                    <th className="py-2.5 px-3">Mata Pelajaran</th>
                    <th className="py-2.5 px-3">Guru Pengampu</th>
                    <th className="py-2.5 px-3 w-16 text-center">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-100 font-bold">
                  {filteredAssignments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 italic">
                        Belum ada plotting guru mengajar untuk filter ini. Tambahkan melalui formulir di samping.
                      </td>
                    </tr>
                  ) : (
                    filteredAssignments.map((a, idx) => (
                      <tr key={a.id} className="hover:bg-brand-50/40">
                        <td className="py-2 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                        <td className="py-2 px-3">
                          <span className="badge-retro bg-brand-500 text-white text-[10px]">{a.kelas}</span>
                        </td>
                        <td className="py-2 px-3">
                          <span className="font-mono text-brand-800 mr-1.5">[{a.kode_mapel}]</span>
                          <span className="text-retro-black">{a.nama_mapel}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-700">{a.guru_nama}</td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteAssignment(a)}
                            className="p-1.5 rounded bg-red-100 hover:bg-red-200 text-red-900 border border-red-300"
                            title="Hapus Plotting"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 4: PENUGASAN WALI KELAS ================= */}
      {activeTab === "wali" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          <div className="card-retro p-5 space-y-4 bg-retro-cream">
            <h4 className="text-xs font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5 border-b-2 border-retro-border pb-2">
              <UserCheck className="w-4 h-4 text-brand-600" />
              Atur Wali Kelas
            </h4>
            <form onSubmit={handleSetWali} className="space-y-3 font-bold">
              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Pilih Kelas / Rombel:</label>
                <select
                  value={waliKelasTarget}
                  onChange={e => setWaliKelasTarget(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white shadow-retro-sm font-black"
                >
                  {sortedKelas.map(k => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Pilih Guru Sebagai Wali Kelas:</label>
                <select
                  value={waliGuruTarget}
                  onChange={e => setWaliGuruTarget(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white shadow-retro-sm font-bold"
                >
                  <option value="">-- Kosongkan Wali Kelas --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.nama_user} ({formatUsernameHandle(t.username)})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 btn-retro-primary text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-retro-sm"
              >
                <Check className="w-4 h-4" />
                <span>Tetapkan Wali Kelas</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 card-retro p-5 space-y-4 bg-white">
            <div className="border-b-2 border-retro-border pb-3">
              <h4 className="text-xs sm:text-sm font-black text-retro-black uppercase tracking-wider">
                Daftar Wali Kelas Terdaftar ({homerooms.length} / {sortedKelas.length} Rombel)
              </h4>
              <p className="text-[11px] text-slate-500 font-bold">
                Wali kelas berwenang mengelola legger nilai, presensi, catatan, dan mencetak rapor.
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm max-h-[500px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-retro-yellow text-retro-black font-black border-b-2 border-retro-border uppercase sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th className="py-2.5 px-3 w-28">Kelas</th>
                    <th className="py-2.5 px-3">Nama Wali Kelas</th>
                    <th className="py-2.5 px-3 w-28 text-center">Status</th>
                    <th className="py-2.5 px-3 w-20 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-100 font-bold">
                  {sortedKelas.map((kelas, idx) => {
                    const h = homerooms.find(item => item.kelas === kelas);
                    return (
                      <tr key={kelas} className="hover:bg-brand-50/40">
                        <td className="py-2.5 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-black text-retro-black">Kelas {kelas}</td>
                        <td className="py-2.5 px-3">
                          {h?.wali_guru_nama ? (
                            <span className="text-brand-900">{h.wali_guru_nama}</span>
                          ) : (
                            <span className="text-slate-400 italic">Belum ditentukan</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {h?.wali_guru_nama ? (
                            <span className="badge-retro bg-brand-500 text-white text-[10px]">✓ Aktif</span>
                          ) : (
                            <span className="badge-retro bg-slate-200 text-slate-700 text-[10px]">Kosong</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setWaliKelasTarget(kelas)}
                              className="p-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300"
                              title={`Pilih Kelas ${kelas} di form`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {h?.wali_guru_nama && (
                              <button
                                type="button"
                                onClick={() => handleClearWaliRow(kelas)}
                                className="p-1 rounded bg-red-100 hover:bg-red-200 text-red-900 border border-red-300"
                                title={`Kosongkan Wali Kelas ${kelas}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          </div>
        </div>
      )}

      {/* ================= TAB 5: DATABASE SISWA (CRUD + PAGINATION) ================= */}
      {activeTab === "siswa" && (
        <div className="card-retro p-5 space-y-4 bg-white">
          <div className="flex flex-wrap items-center justify-between border-b-2 border-retro-border pb-3 gap-3">
            <div>
              <h4 className="text-xs sm:text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-brand-600" />
                Database Peserta Didik Madrasah ({allSiswa.length} Siswa)
              </h4>
              <p className="text-[11px] text-slate-500 font-bold">
                Kelola tambah, ubah, hapus, dan pencarian data siswa aktif per rombongan belajar.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openAddSiswaModal}
                className="btn-retro-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Siswa</span>
              </button>

              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-black text-retro-black uppercase">Rombel:</label>
                <select
                  value={filterSiswaKelas}
                  onChange={e => {
                    setFilterSiswaKelas(e.target.value);
                    setSiswaPage(1);
                  }}
                  className="text-xs py-1.5 px-2.5 rounded-lg border-2 border-retro-border bg-retro-cream font-bold shadow-retro-sm"
                >
                  <option value="all">Semua Rombel ({sortedKelas.length})</option>
                  {sortedKelas.map(k => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative w-full sm:w-56">
                <input
                  type="text"
                  value={searchSiswaQuery}
                  onChange={e => {
                    setSearchSiswaQuery(e.target.value);
                    setSiswaPage(1);
                  }}
                  placeholder="Cari nama, NIS, NISN..."
                  className="w-full text-xs py-1.5 pl-7 pr-2.5 rounded-lg border-2 border-retro-border bg-retro-cream font-bold"
                />
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-2.5" />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm max-h-[550px] overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-retro-yellow text-retro-black font-black border-b-2 border-retro-border uppercase sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 w-12 text-center">No</th>
                  <th className="py-2.5 px-3 w-28">NIS</th>
                  <th className="py-2.5 px-3 w-28">NISN</th>
                  <th className="py-2.5 px-3">Nama Lengkap Siswa</th>
                  <th className="py-2.5 px-3 w-16 text-center">L/P</th>
                  <th className="py-2.5 px-3 w-24 text-center">Rombel</th>
                  <th className="py-2.5 px-3 w-24 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-slate-100 font-bold">
                {paginatedSiswa.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 italic">
                      Tidak ada siswa yang cocok dengan kriteria pencarian.
                    </td>
                  </tr>
                ) : (
                  paginatedSiswa.map((s, idx) => (
                    <tr key={s.id || s.nis} className="hover:bg-brand-50/40">
                      <td className="py-2 px-3 text-center text-slate-500 font-mono">
                        {(Math.min(siswaPage, totalSiswaPages) - 1) * SISWA_PER_PAGE + idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700">{s.nis}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">{s.nisn || "-"}</td>
                      <td className="py-2 px-3 text-retro-black">{s.nama_siswa}</td>
                      <td className="py-2 px-3 text-center">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                            s.jenis_kelamin === "L" ? "bg-blue-100 text-blue-800" : "bg-pink-100 text-pink-800"
                          }`}
                        >
                          {s.jenis_kelamin || "-"}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className="badge-retro bg-brand-500 text-white text-[10px]">{s.kelas}</span>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditSiswaModal(s)}
                            className="p-1.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300"
                            title="Edit Data Siswa"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSiswa(s)}
                            className="p-1.5 rounded bg-red-100 hover:bg-red-200 text-red-900 border border-red-300"
                            title="Hapus Data Siswa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalSiswaPages > 1 && (
            <div className="flex flex-wrap items-center justify-between p-3 bg-slate-50 rounded-xl border-2 border-retro-border text-xs font-bold gap-2">
              <span className="text-slate-600">
                Menampilkan {(Math.min(siswaPage, totalSiswaPages) - 1) * SISWA_PER_PAGE + 1} -{" "}
                {Math.min(Math.min(siswaPage, totalSiswaPages) * SISWA_PER_PAGE, filteredSiswaList.length)} dari{" "}
                {filteredSiswaList.length} Siswa
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={siswaPage <= 1}
                  onClick={() => setSiswaPage(prev => Math.max(1, prev - 1))}
                  className="btn-retro bg-white px-2.5 py-1 text-xs disabled:opacity-40"
                >
                  « Prev
                </button>
                <span className="px-2 font-mono font-black text-slate-800">
                  {Math.min(siswaPage, totalSiswaPages)} / {totalSiswaPages}
                </span>
                <button
                  type="button"
                  disabled={siswaPage >= totalSiswaPages}
                  onClick={() => setSiswaPage(prev => Math.min(totalSiswaPages, prev + 1))}
                  className="btn-retro bg-white px-2.5 py-1 text-xs disabled:opacity-40"
                >
                  Next »
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL TAMBAH / EDIT SISWA */}
      {isSiswaModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="card-retro bg-white max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b-2 border-retro-border pb-2">
              <h4 className="text-xs font-black text-retro-black uppercase">
                {editingSiswa ? "Edit Data Siswa" : "Tambah Peserta Didik Baru"}
              </h4>
              <button
                type="button"
                onClick={() => setIsSiswaModalOpen(false)}
                className="font-black text-slate-500 hover:text-retro-black"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveSiswa} className="space-y-3 font-bold">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">NIS: *</label>
                  <input
                    type="text"
                    required
                    value={formSiswaNis}
                    onChange={e => setFormSiswaNis(e.target.value)}
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">NISN:</label>
                  <input
                    type="text"
                    value={formSiswaNisn}
                    onChange={e => setFormSiswaNisn(e.target.value)}
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Nama Lengkap Siswa: *</label>
                <input
                  type="text"
                  required
                  value={formSiswaNama}
                  onChange={e => setFormSiswaNama(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Jenis Kelamin:</label>
                  <select
                    value={formSiswaJk}
                    onChange={e => setFormSiswaJk(e.target.value as "L" | "P")}
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream"
                  >
                    <option value="L">Laki-Laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Rombel / Kelas: *</label>
                  <input
                    type="text"
                    required
                    list="rombel-options-list"
                    value={formSiswaKelas}
                    onChange={e => setFormSiswaKelas(e.target.value)}
                    placeholder="Misal: VII A / 10A"
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream"
                  />
                  <datalist id="rombel-options-list">
                    {sortedKelas.map(k => (
                      <option key={k} value={k} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Nama Orang Tua / Wali:</label>
                <input
                  type="text"
                  value={formSiswaOrtu}
                  onChange={e => setFormSiswaOrtu(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSiswaModalOpen(false)}
                  className="w-1/2 py-2 btn-retro-white text-xs font-black uppercase"
                >
                  Batal
                </button>
                <button type="submit" className="w-1/2 py-2 btn-retro-primary text-xs font-black uppercase">
                  Simpan Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= TAB 6: MANAJEMEN MAPEL / KKM & EKSTRAKURIKULER ================= */}
      {activeTab === "kurikulum" && (
        <div className="space-y-6">
          {/* Bagian A: Mata Pelajaran & KKM */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="card-retro p-5 space-y-4 bg-retro-cream">
              <h4 className="text-xs font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5 border-b-2 border-retro-border pb-2">
                <BookOpen className="w-4 h-4 text-brand-600" />
                Tambah Mata Pelajaran
              </h4>
              <form onSubmit={handleAddMapel} className="space-y-3 font-bold">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Kode Mapel: *</label>
                    <input
                      type="text"
                      required
                      value={newMapelKode}
                      onChange={e => setNewMapelKode(e.target.value.toUpperCase())}
                      placeholder="MTK / FIK"
                      className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-retro-black uppercase block mb-1">KKM / KKTP:</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      required
                      value={newMapelKkm}
                      onChange={e => setNewMapelKkm(Number(e.target.value))}
                      className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Nama Mata Pelajaran: *</label>
                  <input
                    type="text"
                    required
                    value={newMapelNama}
                    onChange={e => setNewMapelNama(e.target.value)}
                    placeholder="Contoh: Bahasa Inggris"
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Kelompok:</label>
                    <select
                      value={newMapelKelompok}
                      onChange={e => setNewMapelKelompok(e.target.value as "A" | "B" | "C")}
                      className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white"
                    >
                      <option value="A">A (PAI &amp; B. Arab)</option>
                      <option value="B">B (Umum)</option>
                      <option value="C">C (Pilihan / Mulok)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Fase:</label>
                    <select
                      value={newMapelFase}
                      onChange={e => setNewMapelFase(e.target.value as "D" | "E" | "F")}
                      className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white"
                    >
                      <option value="D">Fase D (MTs)</option>
                      <option value="E">Fase E (MA X)</option>
                      <option value="F">Fase F (MA XI-XII)</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 btn-retro-primary text-xs font-black uppercase flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Mata Pelajaran</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 card-retro p-5 space-y-4 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-retro-border pb-3">
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-retro-black uppercase tracking-wider">
                    Daftar Mata Pelajaran &amp; KKM ({mapelList.length} Mapel)
                  </h4>
                  <p className="text-[11px] text-slate-500 font-bold">
                    Perubahan KKM dan mapel otomatis tersinkronisasi ke Penilaian Guru, Legger, dan Rapor.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetMapelKurikulum}
                  className="btn-retro bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 px-3 py-1.5 text-xs font-black flex items-center gap-1.5"
                  title="Kembalikan daftar mata pelajaran ke standar resmi KMA 1503 (nilai siswa tetap aman)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Mapel ke Standar KMA 1503</span>
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border-2 border-retro-border max-h-[420px] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-retro-yellow text-retro-black font-black border-b-2 border-retro-border uppercase sticky top-0 z-10">
                    <tr>
                      <th className="py-2 px-3 w-12 text-center">No</th>
                      <th className="py-2 px-3 w-20">Kode</th>
                      <th className="py-2 px-3">Nama Mata Pelajaran</th>
                      <th className="py-2 px-3 w-16 text-center">Kel.</th>
                      <th className="py-2 px-3 w-16 text-center">KKM</th>
                      <th className="py-2 px-3 w-20 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y-2 divide-slate-100 font-bold">
                    {mapelList.map((m, idx) => (
                      <tr key={m.id} className="hover:bg-brand-50/40">
                        <td className="py-2 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                        <td className="py-2 px-3 font-mono text-brand-800">{m.kode_mapel}</td>
                        <td className="py-2 px-3 text-retro-black">{m.nama_mapel}</td>
                        <td className="py-2 px-3 text-center">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px]">
                            {m.kelompok}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-emerald-800">{m.kkm}</td>
                        <td className="py-2 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingMapel({ ...m })}
                              className="p-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300"
                              title="Edit Mapel & KKM"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMapel(m)}
                              className="p-1 rounded bg-red-100 hover:bg-red-200 text-red-900 border border-red-300"
                              title="Hapus Mapel"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Bagian B: Ekstrakurikuler */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="card-retro p-5 space-y-4 bg-retro-cream">
              <h4 className="text-xs font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5 border-b-2 border-retro-border pb-2">
                <Plus className="w-4 h-4 text-brand-600" />
                Tambah Ekstrakurikuler
              </h4>
              <form onSubmit={handleAddEkskul} className="space-y-3 font-bold">
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Nama Ekstrakurikuler: *</label>
                  <input
                    type="text"
                    required
                    value={newEkskulNama}
                    onChange={e => setNewEkskulNama(e.target.value)}
                    placeholder="Contoh: Paskibra / PMR"
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Pembina (Opsional):</label>
                  <input
                    type="text"
                    value={newEkskulPembina}
                    onChange={e => setNewEkskulPembina(e.target.value)}
                    placeholder="Nama guru pembina"
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 btn-retro-primary text-xs font-black uppercase flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Simpan Ekstrakurikuler</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 card-retro p-5 space-y-4 bg-white">
              <div className="border-b-2 border-retro-border pb-3">
                <h4 className="text-xs sm:text-sm font-black text-retro-black uppercase tracking-wider">
                  Daftar Ekstrakurikuler ({ekskulList.length})
                </h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ekskulList.map((eks, idx) => (
                  <div
                    key={eks.id}
                    className="p-3 rounded-xl border-2 border-retro-border bg-retro-cream flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="text-xs font-black text-retro-black block">
                        {idx + 1}. {eks.nama_ekskul}
                      </span>
                      <span className="text-[10px] text-slate-500 font-bold">
                        Pembina: {eks.pembina || "-"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteEkskul(eks)}
                      className="p-1.5 rounded bg-red-100 hover:bg-red-200 text-red-900 border border-red-300 shrink-0"
                      title="Hapus Ekskul"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT MAPEL */}
      {editingMapel && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="card-retro bg-white max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b-2 border-retro-border pb-2">
              <h4 className="text-xs font-black text-retro-black uppercase">Edit Mata Pelajaran &amp; KKM</h4>
              <button
                type="button"
                onClick={() => setEditingMapel(null)}
                className="font-black text-slate-500 hover:text-retro-black"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveEditMapel} className="space-y-3 font-bold">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Kode:</label>
                  <input
                    type="text"
                    required
                    value={editingMapel.kode_mapel}
                    onChange={e => setEditingMapel({ ...editingMapel, kode_mapel: e.target.value.toUpperCase() })}
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">KKM:</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={editingMapel.kkm}
                    onChange={e => setEditingMapel({ ...editingMapel, kkm: Number(e.target.value) })}
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Nama Mapel:</label>
                <input
                  type="text"
                  required
                  value={editingMapel.nama_mapel}
                  onChange={e => setEditingMapel({ ...editingMapel, nama_mapel: e.target.value })}
                  className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Kelompok:</label>
                  <select
                    value={editingMapel.kelompok}
                    onChange={e => setEditingMapel({ ...editingMapel, kelompok: e.target.value as "A" | "B" | "C" })}
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream"
                  >
                    <option value="A">A (PAI &amp; B. Arab)</option>
                    <option value="B">B (Umum)</option>
                    <option value="C">C (Pilihan / Mulok)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-black text-retro-black uppercase block mb-1">Urutan:</label>
                  <input
                    type="number"
                    min={1}
                    value={editingMapel.urutan ?? 1}
                    onChange={e => setEditingMapel({ ...editingMapel, urutan: Number(e.target.value) })}
                    className="w-full text-xs py-2 px-3 rounded-lg border-2 border-retro-border bg-retro-cream font-mono"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMapel(null)}
                  className="w-1/2 py-2 btn-retro-white text-xs font-black uppercase"
                >
                  Batal
                </button>
                <button type="submit" className="w-1/2 py-2 btn-retro-primary text-xs font-black uppercase">
                  Simpan Mapel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= TAB 7: RIWAYAT / LOG LOGIN SELURUH USER ================= */}
      {activeTab === "logs" && (
        <div className="card-retro p-5 space-y-4 bg-white">
          <div className="flex flex-wrap items-center justify-between border-b-2 border-retro-border pb-3 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="badge-retro bg-brand-500 text-white text-[10px]">AUDIT LOG KEAMANAN</span>
                <span className="badge-retro bg-retro-yellow text-retro-black text-[10px]">
                  {loginLogs.length} Riwayat Sesi
                </span>
              </div>
              <h4 className="text-xs sm:text-sm font-black text-retro-black uppercase tracking-wider mt-1">
                Log &amp; Riwayat Login Pengguna ({config.jenjang})
              </h4>
              <p className="text-[11px] text-slate-500 font-bold">
                Memantau seluruh aktivitas login guru, wali kelas, kepala madrasah, dan operator.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={logFilterRole}
                onChange={e => {
                  setLogFilterRole(e.target.value);
                  setLogsPage(1);
                }}
                className="text-xs py-1.5 px-2.5 rounded-lg border-2 border-retro-border bg-retro-cream font-bold shadow-retro-sm"
              >
                <option value="all">Semua Peran</option>
                <option value="admin">Operator (Admin)</option>
                <option value="kamad">Kepala Madrasah</option>
                <option value="guru_walikelas">Wali Kelas (Ganda)</option>
                <option value="wali_kelas">Wali Kelas</option>
                <option value="guru">Guru Mapel</option>
                <option value="unknown">Gagal Login (Akun Tidak Dikenal)</option>
              </select>

              <select
                value={logFilterStatus}
                onChange={e => {
                  setLogFilterStatus(e.target.value);
                  setLogsPage(1);
                }}
                className="text-xs py-1.5 px-2.5 rounded-lg border-2 border-retro-border bg-retro-cream font-bold shadow-retro-sm"
              >
                <option value="all">Semua Status</option>
                <option value="success">Berhasil</option>
                <option value="failed">Gagal</option>
              </select>

              <div className="relative w-40 sm:w-52">
                <input
                  type="text"
                  value={logSearchQuery}
                  onChange={e => {
                    setLogSearchQuery(e.target.value);
                    setLogsPage(1);
                  }}
                  placeholder="Cari user / perangkat..."
                  className="w-full text-xs py-1.5 pl-7 pr-2.5 rounded-lg border-2 border-retro-border bg-retro-cream font-bold"
                />
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-2.5" />
              </div>

              <button
                type="button"
                onClick={handleClearLogs}
                className="btn-retro bg-red-100 hover:bg-red-200 text-red-900 border-2 border-retro-border py-1.5 px-3 text-xs font-black uppercase flex items-center gap-1 shadow-retro-sm"
                title="Hapus Seluruh Riwayat"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Bersihkan Log</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border-2 border-retro-border shadow-retro-sm max-h-[550px] overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-retro-yellow text-retro-black font-black border-b-2 border-retro-border uppercase sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 w-10 text-center">No</th>
                  <th className="py-2.5 px-3 w-36">Waktu Login (WIB)</th>
                  <th className="py-2.5 px-3">Nama Pengguna</th>
                  <th className="py-2.5 px-3 w-28">Username</th>
                  <th className="py-2.5 px-3 w-36">Hak Akses</th>
                  <th className="py-2.5 px-3">Perangkat / Browser</th>
                  <th className="py-2.5 px-3 w-24 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-slate-100 font-bold">
                {paginatedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 italic">
                      Belum ada rekaman riwayat login yang cocok dengan kriteria.
                    </td>
                  </tr>
                ) : (
                  paginatedLogs.map((log, idx) => {
                    let roleBadgeCls = "bg-slate-100 text-slate-800 border border-slate-300";
                    let roleText = "GURU MAPEL";
                    if (log.role === "admin") {
                      roleBadgeCls = "bg-purple-100 text-purple-900 border border-purple-300";
                      roleText = "OPERATOR";
                    } else if (log.role === "kamad") {
                      roleBadgeCls = "bg-emerald-100 text-emerald-900 border border-emerald-300";
                      roleText = "KEPALA MADRASAH";
                    } else if (log.role === "guru_walikelas" || log.role === "wali_kelas") {
                      roleBadgeCls = "bg-blue-100 text-blue-900 border border-blue-300";
                      roleText = "WALI KELAS";
                    } else if (log.role === "unknown") {
                      roleBadgeCls = "bg-rose-100 text-rose-900 border border-rose-300";
                      roleText = "GAGAL LOGIN";
                    }

                    return (
                      <tr key={log.id} className="hover:bg-brand-50/40">
                        <td className="py-2 px-3 text-center text-slate-500 font-mono">
                          {(Math.min(logsPage, totalLogPages) - 1) * LOGS_PER_PAGE + idx + 1}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-700">{log.timestamp}</td>
                        <td className="py-2 px-3 text-retro-black">{log.nama_user}</td>
                        <td className="py-2 px-3 font-mono text-brand-800">{formatUsernameHandle(log.username)}</td>
                        <td className="py-2 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black ${roleBadgeCls}`}>
                            {roleText}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-600 font-mono text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <Laptop className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            <span>{log.browser_device}</span>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-center">
                          {log.status === "success" ? (
                            <span className="badge-retro bg-emerald-500 text-white text-[10px]">✓ Berhasil</span>
                          ) : (
                            <span className="badge-retro bg-red-500 text-white text-[10px]">✕ Gagal</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalLogPages > 1 && (
            <div className="flex flex-wrap items-center justify-between p-3 bg-slate-50 rounded-xl border-2 border-retro-border text-xs font-bold gap-2">
              <span className="text-slate-600">
                Menampilkan {(Math.min(logsPage, totalLogPages) - 1) * LOGS_PER_PAGE + 1} -{" "}
                {Math.min(Math.min(logsPage, totalLogPages) * LOGS_PER_PAGE, filteredLogs.length)} dari{" "}
                {filteredLogs.length} Riwayat Sesi
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={logsPage <= 1}
                  onClick={() => setLogsPage(prev => Math.max(1, prev - 1))}
                  className="btn-retro bg-white px-2.5 py-1 text-xs disabled:opacity-40"
                >
                  « Prev
                </button>
                <span className="px-2 font-mono font-black text-slate-800">
                  {Math.min(logsPage, totalLogPages)} / {totalLogPages}
                </span>
                <button
                  type="button"
                  disabled={logsPage >= totalLogPages}
                  onClick={() => setLogsPage(prev => Math.min(totalLogPages, prev + 1))}
                  className="btn-retro bg-white px-2.5 py-1 text-xs disabled:opacity-40"
                >
                  Next »
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 8: PENGATURAN SEMESTER, PROFIL, TTD & BACKUP JSON ================= */}
      {activeTab === "pengaturan" && (
        <div className="space-y-6 max-w-4xl mx-auto">
          {/* Box 1: Penetapan Tahun Ajaran & Semester Aktif */}
          <div className="card-retro p-5 sm:p-6 space-y-5 bg-retro-cream">
            <div className="border-b-2 border-retro-border pb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="badge-retro bg-brand-500 text-white text-[10px]">SINKRONISASI SISTEM</span>
                  <span className="badge-retro bg-retro-yellow text-retro-black text-[10px]">KMA 1503 TAHUN 2025</span>
                </div>
                <h4 className="text-sm sm:text-base font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5 mt-1">
                  <Clock className="w-4 h-4 text-brand-600" />
                  Pengaturan Semester &amp; Tahun Pelajaran Aktif
                </h4>
                <p className="text-[11px] text-slate-600 font-bold">
                  Perubahan langsung tersinkronisasi 2-arah dengan bilah navigasi atas, matriks, legger, dan rapor.
                </p>
              </div>

              <div className="bg-white border-2 border-retro-border p-2.5 rounded-xl shadow-retro-sm text-right">
                <span className="text-[9px] font-black uppercase text-slate-500 block">Sedang Aktif Saat Ini</span>
                <span className="text-sm font-black text-brand-700">{effectiveActivePeriod.label}</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black text-retro-black uppercase block">Pilih Periode Semester Aktif:</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {periods.map(p => {
                  const isActive = p.id === effectiveActivePeriod.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => handleSelectActivePeriod(p.id)}
                      className={`card-retro p-3.5 cursor-pointer transition flex items-center justify-between border-2 ${
                        isActive
                          ? "bg-brand-500 text-white border-retro-black shadow-retro-sm"
                          : "bg-white hover:bg-slate-50 border-retro-border"
                      }`}
                    >
                      <div>
                        <span className={`text-[10px] font-black uppercase block ${isActive ? "text-brand-100" : "text-slate-400"}`}>
                          Semester {p.semester === "1" ? "Gasal (1)" : "Genap (2)"}
                        </span>
                        <h5 className={`text-sm font-black ${isActive ? "text-white" : "text-retro-black"}`}>
                          {p.tahun}
                        </h5>
                      </div>
                      <div>
                        {isActive ? (
                          <span className="bg-retro-yellow text-retro-black text-[10px] font-black px-2 py-0.5 rounded shadow-xs">
                            ★ AKTIF
                          </span>
                        ) : (
                          <span className="text-[10px] font-black text-slate-500 border border-slate-300 px-2 py-0.5 rounded bg-slate-50">
                            Pilih
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t-2 border-dashed border-slate-300">
              <label className="text-xs font-black text-retro-black uppercase block mb-1.5">
                + Daftarkan Tahun Pelajaran Baru Berikutnya:
              </label>
              <form onSubmit={handleAddAcademicYear} className="flex flex-wrap items-center gap-3">
                <div className="flex items-center bg-white border-2 border-retro-border rounded-lg px-3 py-2 shadow-retro-sm">
                  <span className="text-xs font-mono font-black text-slate-500 mr-2">Tahun Awal:</span>
                  <input
                    type="number"
                    min={2024}
                    max={2060}
                    value={newYearInput}
                    onChange={e => setNewYearInput(Number(e.target.value))}
                    className="w-20 text-xs font-mono font-black text-retro-black outline-none"
                  />
                  <span className="text-xs font-mono font-black text-slate-500">/{newYearInput + 1}</span>
                </div>
                <button
                  type="submit"
                  className="btn-retro bg-retro-yellow text-retro-black hover:bg-amber-300 py-2.5 px-4 text-xs font-black uppercase flex items-center gap-1.5 shadow-retro-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Daftarkan Tahun Ajaran Baru</span>
                </button>
              </form>
              <p className="text-[10px] text-slate-500 mt-1.5 font-bold">
                Otomatis menghasilkan 2 periode semester: <strong>Gasal {newYearInput}/{newYearInput + 1}</strong> &amp;{" "}
                <strong>Genap {newYearInput}/{newYearInput + 1}</strong>.
              </p>
            </div>
          </div>

          {/* Box 2: Pengaturan Profil Lembaga & Titimangsa Rapor */}
          <div className="card-retro p-5 sm:p-6 space-y-4 bg-white">
            <div className="border-b-2 border-retro-border pb-3">
              <h4 className="text-sm font-black text-retro-black uppercase tracking-wider">
                Profil Pimpinan &amp; Titimangsa Rapor ({config.jenjang})
              </h4>
              <p className="text-[11px] text-slate-600 font-bold">
                Data ini dicetak resmi pada halaman cover, biodata, legger, dan rapor siswa.
              </p>
            </div>

            <form onSubmit={handleSaveConfig} className="space-y-4 font-bold">
              <div>
                <label className="text-xs font-black text-retro-black uppercase block mb-1">Nama Kepala Madrasah:</label>
                <input
                  type="text"
                  required
                  value={cfgNamaKamad}
                  onChange={e => setCfgNamaKamad(e.target.value)}
                  className="w-full text-xs py-2.5 px-3.5 rounded-lg border-2 border-retro-border bg-retro-cream shadow-retro-sm"
                />
              </div>

              <div>
                <label className="text-xs font-black text-retro-black uppercase block mb-1">NIP Kepala Madrasah (Jika Ada):</label>
                <input
                  type="text"
                  value={cfgNipKamad}
                  onChange={e => setCfgNipKamad(e.target.value)}
                  className="w-full text-xs py-2.5 px-3.5 rounded-lg border-2 border-retro-border bg-retro-cream font-mono shadow-retro-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-black text-retro-black uppercase block mb-1">Kota / Tempat Rapor:</label>
                  <input
                    type="text"
                    required
                    value={cfgKotaTgl}
                    onChange={e => setCfgKotaTgl(e.target.value)}
                    className="w-full text-xs py-2.5 px-3.5 rounded-lg border-2 border-retro-border bg-retro-cream shadow-retro-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-black text-retro-black uppercase block mb-1">Tanggal Titimangsa Rapor:</label>
                  <input
                    type="text"
                    required
                    value={cfgTglRapor}
                    onChange={e => setCfgTglRapor(e.target.value)}
                    className="w-full text-xs py-2.5 px-3.5 rounded-lg border-2 border-retro-border bg-retro-cream shadow-retro-sm"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3 btn-retro-primary text-xs font-black uppercase tracking-wider shadow-retro-sm"
                >
                  💾 Simpan Seluruh Pengaturan Madrasah
                </button>
              </div>
            </form>
          </div>

          {/* Box 3: Upload Tanda Tangan Resmi Kepala Madrasah (dengan kompresi Canvas) */}
          <div className="card-retro p-5 sm:p-6 space-y-4 bg-white">
            <div className="border-b-2 border-retro-border pb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                  <Edit3 className="w-4 h-4 text-brand-600" />
                  <span>Tanda Tangan Digital Kepala Madrasah ({config.jenjang})</span>
                </h4>
                <p className="text-[11px] text-slate-600 font-bold">
                  Gambar dikompres otomatis agar ringan di penyimpanan dan tetap tajam saat cetak rapor.
                </p>
              </div>
              <span className="badge-retro bg-retro-yellow text-retro-black text-[10px]">Jenjang {config.jenjang}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div className="bg-retro-cream p-4 rounded-xl border-2 border-retro-border text-center space-y-2">
                <span className="text-[10px] font-black uppercase text-slate-500 block">Pratinjau Tampilan Cetak Rapor:</span>
                <div className="relative h-20 bg-white border-2 border-dashed border-slate-300 rounded-lg flex items-center justify-center overflow-hidden max-w-xs mx-auto">
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-30 rotate-[-8deg] z-0">
                    <div className="w-14 h-14 rounded-full border-2 border-dashed border-[#006e14] flex flex-col items-center justify-center text-[5.5px] font-black text-[#006e14] leading-none p-0.5 text-center bg-emerald-50/40">
                      <span>MADRASAH</span>
                      <span className="my-0.5 text-[6px] text-amber-700">★ RESMI ★</span>
                      <span>{config.id === "mts" ? "MTSM NU 2" : "MA NURUS SALAM"}</span>
                    </div>
                  </div>

                  {kamadTtdBase64 ? (
                    <img
                      src={kamadTtdBase64}
                      alt="Tanda Tangan Kepala Madrasah"
                      className="max-h-16 max-w-[150px] object-contain relative z-10"
                    />
                  ) : (
                    <div className="relative z-10 font-serif text-slate-400 italic text-base font-bold tracking-widest select-none">
                      (Belum ada tanda tangan)
                    </div>
                  )}
                </div>

                <div className="text-xs font-bold text-retro-black">
                  <p className="font-black underline uppercase">{config.kepala_madrasah}</p>
                  <p className="text-[10px] text-slate-500 font-mono">NIP: {config.nip_kepala || "-"}</p>
                </div>
              </div>

              <div className="space-y-3 font-bold">
                <div>
                  <label className="text-xs font-black text-retro-black uppercase block mb-1.5">Unggah File Tanda Tangan:</label>
                  <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-retro-border bg-retro-cream hover:bg-brand-50 cursor-pointer shadow-retro-sm transition text-center">
                    <Upload className="w-6 h-6 text-brand-600 mb-1" />
                    <span className="text-xs font-black text-retro-black uppercase">
                      {kamadTtdBase64 ? "Ganti File Tanda Tangan" : "Pilih File Tanda Tangan (PNG / JPG)"}
                    </span>
                    <span className="text-[10px] text-slate-500 font-semibold mt-0.5">
                      Latar transparan / putih bersih (Maks. 3MB, otomatis di-resize)
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleUploadKamadTtd}
                      className="hidden"
                    />
                  </label>
                </div>

                {kamadTtdBase64 && (
                  <button
                    type="button"
                    onClick={handleRemoveKamadTtd}
                    className="w-full py-2 btn-retro bg-red-100 text-red-800 hover:bg-red-200 border-red-300 text-xs font-black uppercase flex items-center justify-center gap-1.5 shadow-retro-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-700" />
                    <span>Hapus Tanda Tangan Kepala Madrasah</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Box 4: Backup & Restore JSON Data Madrasah */}
          <div className="card-retro p-5 sm:p-6 space-y-4 bg-white">
            <div className="border-b-2 border-retro-border pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-brand-600" />
                  <span>Cadangan &amp; Pemulihan Database (Backup / Restore JSON)</span>
                </h4>
                <p className="text-[11px] text-slate-600 font-bold">
                  Ekspor seluruh nilai, akun guru, siswa, mapel, KKTP, plotting, dan pengaturan {config.jenjang} ke file JSON untuk arsip atau pindah perangkat.
                </p>
              </div>
              <span className="badge-retro bg-emerald-100 text-emerald-900 text-[10px]">
                Tenant {config.jenjang}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleExportBackupJson}
                className="btn-retro-primary py-3 px-4 text-xs font-black uppercase flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Backup JSON ({config.jenjang})</span>
              </button>

              <label className="btn-retro bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 py-3 px-4 text-xs font-black uppercase flex items-center justify-center gap-2 cursor-pointer">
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
          </div>
        </div>
      )}

      {/* ================= TAB 9: INTEGRASI REST API SI-NUSA.COM ================= */}
      {activeTab === "integrasi" && (
        <div className="space-y-6">
          <div className="card-retro-lg bg-gradient-to-r from-emerald-50 via-teal-50 to-white p-5 sm:p-6 border-3 border-retro-border shadow-retro-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center space-x-3.5">
              <div className="w-12 h-12 rounded-xl bg-retro-black text-amber-300 p-2 border-2 border-retro-border shadow-retro-sm flex items-center justify-center flex-shrink-0">
                <CloudLightning className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="badge-retro bg-brand-500 text-white font-black">REST API PUSH</span>
                  <span
                    className={`badge-retro font-black ${
                      inputIsActive ? "bg-emerald-400 text-emerald-950" : "bg-red-400 text-red-950"
                    }`}
                  >
                    {inputIsActive ? "● AKTIF & TERHUBUNG" : "○ NONAKTIF"}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black uppercase text-retro-black mt-1">
                  Sinkronisasi Data Rapor &amp; Nilai ke SI-NUSA ({config.jenjang})
                </h3>
                <p className="text-xs text-slate-600 font-bold">
                  Hanya mengirim data nilai siswa nyata pada periode aktif <strong>{effectiveActivePeriod.label}</strong> ke endpoint HTTPS tervalidasi.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-stretch md:self-auto justify-end">
              <button
                type="button"
                onClick={handleInspectSamplePayload}
                className="btn-retro-white text-xs font-black uppercase py-2.5 px-3.5 flex items-center gap-1.5 shadow-retro-sm"
              >
                <Code className="w-4 h-4 text-slate-600" />
                <span>Lihat Format JSON</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <div className="card-retro p-4 bg-white space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-500 block">Total Pengiriman</span>
              <span className="text-2xl font-black text-retro-black">{syncLogs.length}</span>
              <p className="text-[10px] text-slate-500 font-bold">Riwayat dispatch payload</p>
            </div>
            <div className="card-retro p-4 bg-emerald-100 space-y-1 border-emerald-400">
              <span className="text-[10px] font-black uppercase text-emerald-800 block">Sukses Diterima</span>
              <span className="text-2xl font-black text-emerald-900">
                {syncLogs.filter(l => l.status === "SUCCESS").length}
              </span>
              <p className="text-[10px] text-emerald-700 font-bold">Status 200 OK / 201 Created</p>
            </div>
            <div className="card-retro p-4 bg-red-100 space-y-1 border-red-400">
              <span className="text-[10px] font-black uppercase text-red-800 block">Gagal / Timeout</span>
              <span className="text-2xl font-black text-red-900">
                {syncLogs.filter(l => l.status === "FAILED").length}
              </span>
              <p className="text-[10px] text-red-700 font-bold">Respon non-200 / Timeout 10s</p>
            </div>
            <div className="card-retro p-4 bg-retro-yellow space-y-1">
              <span className="text-[10px] font-black uppercase text-retro-black block">Tingkat Keberhasilan</span>
              <span className="text-2xl font-black text-retro-black">
                {syncLogs.length > 0
                  ? Math.round((syncLogs.filter(l => l.status === "SUCCESS").length / syncLogs.length) * 100)
                  : 100}
                %
              </span>
              <p className="text-[10px] text-slate-600 font-bold">Target: {integrationConfig.target_name}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
            {/* Box 1: Form Target Configuration */}
            <div className="card-retro p-5 sm:p-6 bg-white space-y-4">
              <div className="border-b-2 border-retro-border pb-3">
                <h4 className="text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-brand-600" />
                  <span>Konfigurasi Endpoint &amp; Token Target</span>
                </h4>
                <p className="text-[11px] text-slate-600 font-bold">
                  Wajib HTTPS publik (localhost &amp; IP privat diblokir otomatis demi keamanan SSRF).
                </p>
              </div>

              <form onSubmit={handleSaveIntegration} className="space-y-4 font-bold">
                <div>
                  <label className="text-xs font-black text-retro-black uppercase block mb-1">Nama Target Integrasi:</label>
                  <input
                    type="text"
                    required
                    value={inputTargetName}
                    onChange={e => setInputTargetName(e.target.value)}
                    className="w-full text-xs py-2.5 px-3.5 rounded-lg border-2 border-retro-border bg-retro-cream shadow-retro-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-black text-retro-black uppercase block mb-1">
                    Endpoint URL Target SI-NUSA (HTTPS POST):
                  </label>
                  <input
                    type="url"
                    required
                    value={inputEndpointUrl}
                    onChange={e => setInputEndpointUrl(e.target.value)}
                    className="w-full text-xs py-2.5 px-3.5 rounded-lg border-2 border-retro-border bg-retro-cream font-mono shadow-retro-sm"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-black text-retro-black uppercase block">Secret Bearer Token:</label>
                    <button
                      type="button"
                      onClick={() => setShowToken(!showToken)}
                      className="text-[10px] text-brand-700 hover:text-brand-900 font-black flex items-center gap-1"
                    >
                      {showToken ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      <span>{showToken ? "Sembunyikan" : "Tampilkan Token"}</span>
                    </button>
                  </div>
                  <input
                    type={showToken ? "text" : "password"}
                    required
                    value={inputSecretToken}
                    onChange={e => setInputSecretToken(e.target.value)}
                    className="w-full text-xs py-2.5 px-3.5 rounded-lg border-2 border-retro-border bg-retro-cream font-mono shadow-retro-sm"
                  />
                </div>

                <div className="pt-1 flex items-center justify-between p-3 rounded-lg border-2 border-retro-border bg-retro-cream">
                  <div>
                    <span className="text-xs font-black text-retro-black block">Status Integrasi</span>
                    <span className="text-[10px] text-slate-500 font-bold">
                      Aktifkan untuk mengizinkan transmisi sinkronisasi data rapor.
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inputIsActive}
                      onChange={e => setInputIsActive(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                  </label>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center gap-2.5">
                  <button
                    type="submit"
                    className="w-full sm:flex-1 py-2.5 btn-retro-primary text-xs font-black uppercase tracking-wider shadow-retro-sm flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Simpan Konfigurasi</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={isTestingConn}
                    className="w-full sm:w-auto py-2.5 px-4 btn-retro bg-amber-400 text-retro-black hover:bg-amber-300 text-xs font-black uppercase tracking-wider shadow-retro-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {isTestingConn ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
                    <span>{isTestingConn ? "Menguji..." : "Uji Koneksi"}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Box 2: Manual Push Action */}
            <div className="card-retro p-5 sm:p-6 bg-retro-cream space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="border-b-2 border-retro-border pb-3">
                  <h4 className="text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                    <Send className="w-4 h-4 text-emerald-700" />
                    <span>Pusat Eksekusi Sinkronisasi Data (Push)</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 font-bold">
                    Payload nilai dibangun langsung dari data nyata di klien untuk periode {effectiveActivePeriod.label}.
                  </p>
                </div>

                <div className="space-y-2.5 font-bold">
                  <label className="text-xs font-black text-retro-black uppercase block">Cakupan Pengiriman:</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSyncScope("all")}
                      className={`p-3 rounded-lg border-2 text-left transition-all ${
                        syncScope === "all"
                          ? "bg-brand-500 text-white border-retro-border shadow-retro-sm"
                          : "bg-white text-retro-black border-retro-border hover:bg-slate-50"
                      }`}
                    >
                      <span className="text-xs font-black uppercase block">Semua Siswa</span>
                      <span className="text-[10px] opacity-90 block">
                        Seluruh {allSiswa.length} Siswa ({sortedKelas.length} Rombel)
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSyncScope("class")}
                      className={`p-3 rounded-lg border-2 text-left transition-all ${
                        syncScope === "class"
                          ? "bg-brand-500 text-white border-retro-border shadow-retro-sm"
                          : "bg-white text-retro-black border-retro-border hover:bg-slate-50"
                      }`}
                    >
                      <span className="text-xs font-black uppercase block">Per Rombel / Kelas</span>
                      <span className="text-[10px] opacity-90 block">Pilih 1 kelas tertentu</span>
                    </button>
                  </div>
                </div>

                {syncScope === "class" && (
                  <div className="bg-white p-3.5 rounded-lg border-2 border-retro-border space-y-1.5 shadow-retro-sm">
                    <label className="text-xs font-black text-retro-black uppercase block">Pilih Rombongan Belajar:</label>
                    <select
                      value={selectedSyncClass}
                      onChange={e => setSelectedSyncClass(e.target.value)}
                      className="w-full text-xs font-black py-2 px-3 rounded-md border-2 border-retro-border bg-retro-cream"
                    >
                      {sortedKelas.map(k => {
                        const count = allSiswa.filter(s => s.kelas.toUpperCase() === k.toUpperCase()).length;
                        return (
                          <option key={k} value={k}>
                            Kelas {k} ({count} Siswa)
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t-2 border-retro-border">
                <button
                  type="button"
                  onClick={handleTriggerSync}
                  disabled={isSyncing || !inputIsActive}
                  className="w-full py-3.5 btn-retro bg-emerald-600 text-white hover:bg-emerald-500 text-xs sm:text-sm font-black uppercase tracking-wider shadow-retro-md flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isSyncing ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      <span>Mengirimkan &amp; Menyinkronkan Data...</span>
                    </>
                  ) : (
                    <>
                      <CloudLightning className="w-5 h-5 text-amber-300" />
                      <span>
                        {syncScope === "all"
                          ? `Sinkronkan Semua Data Bernilai (${config.jenjang})`
                          : `Sinkronkan Kelas ${selectedSyncClass || sortedKelas[0]}`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Tabel Riwayat Sinkronisasi */}
          <div className="card-retro p-5 sm:p-6 bg-white space-y-4">
            <div className="border-b-2 border-retro-border pb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-brand-600" />
                  <span>Riwayat Pengiriman &amp; Log Status Sinkronisasi ({syncLogs.length})</span>
                </h4>
              </div>
              {syncLogs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSyncLogs}
                  className="btn-retro-white text-[11px] text-red-600 hover:text-red-800 font-black px-3 py-1.5 flex items-center gap-1 shadow-retro-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Bersihkan Riwayat Log</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 bg-retro-cream p-3 rounded-lg border-2 border-retro-border">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Cari NISN, nama siswa, kelas, respon..."
                  value={syncLogSearch}
                  onChange={e => setSyncLogSearch(e.target.value)}
                  className="w-full bg-white text-xs py-1.5 px-3 rounded-md border-2 border-retro-border font-bold outline-none shadow-retro-sm"
                />
              </div>

              <select
                value={syncLogFilterStatus}
                onChange={e => setSyncLogFilterStatus(e.target.value as any)}
                className="bg-white text-xs font-black py-1.5 px-2.5 rounded-md border-2 border-retro-border shadow-retro-sm"
              >
                <option value="all">Semua Status</option>
                <option value="SUCCESS">Hanya Sukses (SUCCESS)</option>
                <option value="FAILED">Hanya Gagal (FAILED)</option>
              </select>
            </div>

            <div className="overflow-x-auto border-2 border-retro-border rounded-xl shadow-retro-sm max-h-[420px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-retro-black text-white font-black uppercase text-[10px] sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3">Waktu Dispatch</th>
                    <th className="py-2.5 px-3">NISN / NIS</th>
                    <th className="py-2.5 px-3">Nama Siswa</th>
                    <th className="py-2.5 px-3">Kelas</th>
                    <th className="py-2.5 px-3 text-center">Jml Mapel</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3">Respon Server Target</th>
                    <th className="py-2.5 px-3 text-center">Snapshot</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-retro-border font-bold bg-white">
                  {filteredSyncLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                        {syncLogs.length === 0
                          ? "Belum ada riwayat pengiriman data ke SI-NUSA."
                          : "Tidak ada log yang cocok dengan filter pencarian."}
                      </td>
                    </tr>
                  ) : (
                    filteredSyncLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {log.created_at}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-retro-black whitespace-nowrap">
                          <div>{log.student_nisn || "-"}</div>
                          <div className="text-[10px] text-slate-500">NIS: {log.student_nis}</div>
                        </td>
                        <td className="py-2.5 px-3 text-retro-black uppercase whitespace-nowrap">{log.student_name}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="badge-retro bg-slate-100 text-retro-black text-[10px]">{log.class_name}</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">{log.total_grades} Mapel</td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`badge-retro text-[10px] font-black ${
                              log.status === "SUCCESS" ? "bg-emerald-500 text-white" : "bg-red-500 text-white"
                            }`}
                          >
                            {log.status === "SUCCESS" ? "✓ SUCCESS" : "✕ FAILED"}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-700 max-w-xs truncate">
                          {log.response_message}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <button
                            type="button"
                            disabled={!log.payload_snapshot}
                            onClick={() => log.payload_snapshot && setSelectedPayloadDetail(log.payload_snapshot)}
                            className="btn-retro-white text-[10px] font-black py-1 px-2.5 shadow-retro-sm flex items-center gap-1 mx-auto disabled:opacity-40"
                            title={log.payload_snapshot ? "Lihat JSON Payload" : "Snapshot payload tidak tersedia"}
                          >
                            <Code className="w-3 h-3 text-brand-700" />
                            <span>JSON</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Panduan Integrasi REST API (Token otomatis disensor bila showToken === false) */}
          <div className="card-retro p-5 sm:p-6 bg-white space-y-4">
            <div className="border-b-2 border-retro-border pb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-black text-retro-black uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-emerald-700" />
                  <span>Panduan &amp; Spesifikasi REST API SI-NUSA</span>
                </h4>
                <p className="text-[11px] text-slate-600 font-bold">
                  Token pada contoh kode disensor otomatis saat opsi &quot;Tampilkan Token&quot; nonaktif.
                </p>
              </div>
              <span className="badge-retro bg-brand-500 text-white text-[10px]">API v1 Spec</span>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5 border-b-2 border-retro-border pb-2">
                {(
                  [
                    { id: "laravel", label: "Laravel (PHP)" },
                    { id: "express", label: "Express.js (Node)" },
                    { id: "curl", label: "cURL Tester" },
                    { id: "json", label: "Skema JSON" },
                  ] as const
                ).map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveApiDocTab(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition ${
                      activeApiDocTab === t.id
                        ? "bg-brand-500 text-white shadow-retro-sm"
                        : "bg-slate-100 text-retro-black hover:bg-slate-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="relative rounded-xl overflow-hidden border-2 border-retro-border bg-slate-900 shadow-retro-sm text-xs font-mono">
                <div className="flex items-center justify-between px-4 py-2 bg-slate-800 border-b border-slate-700 text-slate-300">
                  <span className="text-[11px] font-bold">
                    {activeApiDocTab === "laravel" && "app/Http/Controllers/Api/SyncGradesController.php"}
                    {activeApiDocTab === "express" && "server.js (Node.js / Express)"}
                    {activeApiDocTab === "curl" && "Terminal / Command Prompt (Testing)"}
                    {activeApiDocTab === "json" && "Payload Specification (RFC 8259)"}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopySnippet(activeDocSnippet)}
                    className="flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 font-bold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedSnippet ? "Tersalin!" : "Salin Kode"}</span>
                  </button>
                </div>

                <div className="p-4 overflow-x-auto text-emerald-400 max-h-72">
                  <pre className="leading-relaxed">{activeDocSnippet}</pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL INSPECTOR JSON PAYLOAD */}
      {(selectedPayloadDetail || previewSamplePayload) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="card-retro bg-white max-w-3xl w-full max-h-[85vh] flex flex-col border-3 border-retro-border shadow-retro-xl">
            <div className="p-4 border-b-2 border-retro-border bg-retro-cream flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code className="w-5 h-5 text-brand-700" />
                <h3 className="font-black text-retro-black uppercase text-sm">
                  {selectedPayloadDetail
                    ? `Snapshot JSON Payload: ${selectedPayloadDetail.student.name} (${selectedPayloadDetail.student.class_name})`
                    : "Pratinjau Format Payload REST API SI-NUSA"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedPayloadDetail(null);
                  setPreviewSamplePayload(null);
                }}
                className="w-8 h-8 rounded-lg border-2 border-retro-border bg-white text-retro-black font-black hover:bg-red-500 hover:text-white flex items-center justify-center shadow-retro-sm transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-4 overflow-y-auto font-mono text-xs flex-1 bg-slate-900 text-emerald-400 rounded-b-lg">
              <pre className="whitespace-pre-wrap break-words leading-relaxed">
                {JSON.stringify(selectedPayloadDetail || previewSamplePayload, null, 2)}
              </pre>
            </div>

            <div className="p-3 border-t-2 border-retro-border bg-retro-cream flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600">
                Format standar integrasi sinkronisasi grades rapor madrasah ke SI-NUSA.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const text = JSON.stringify(selectedPayloadDetail || previewSamplePayload, null, 2);
                    navigator.clipboard.writeText(text);
                    setMessage({ type: "success", text: "JSON Payload berhasil disalin ke clipboard!" });
                  }}
                  className="btn-retro-primary text-xs font-black py-1.5 px-3 shadow-retro-sm"
                >
                  Salin JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPayloadDetail(null);
                    setPreviewSamplePayload(null);
                  }}
                  className="btn-retro-white text-xs font-black py-1.5 px-3 shadow-retro-sm"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
