"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  MadrasahId,
  User,
  SchoolConfig,
  RaporWaliItem,
  NilaiP5RAItem,
  NilaiEkskulItem,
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
import { downloadExcelWali, parseExcelUpload } from "@/lib/excel/excelHandler";
import NilaiEkskulTable from "@/components/NilaiEkskulTable";
import {
  ClipboardCheck,
  Award,
  Heart,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  Printer,
  BarChart3,
  Calendar,
  Check,
  ChevronRight,
  Save,
  FileSpreadsheet,
  Upload,
  Info,
  GraduationCap,
  Users,
  Phone,
  RefreshCw,
  AlertTriangle,
  Link2,
  Trophy,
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

function clampNonNegativeInt(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function safeNonNegNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function formatTopTenRank(rank?: number | null): string {
  const n = Number(rank);
  return Number.isFinite(n) && n >= 1 && n <= 10 ? String(Math.floor(n)) : "-";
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
  onSwitchToGuru,
}: Props) {
  const sortedKelas = useMemo(() => sortRombelList(allKelas), [allKelas]);

  // Resolusi kelas binaan utama (termasuk dukungan X-A..X-D dan fallback normalisasi)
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

  // Daftar kelas yang bisa dipilih di Ruang Wali Kelas (mendukung akses fleksibel + kelas binaan)
  const selectableClasses = useMemo(() => {
    if (sortedKelas.length > 0) return sortedKelas;
    return preferredKelas ? [preferredKelas] : [];
  }, [sortedKelas, preferredKelas]);

  const [activeKelas, setActiveKelas] = useState(preferredKelas);
  const [activeTab, setActiveTab] = useState<
    "monitoring" | "presensi" | "catatan" | "p5ra" | "ekskul"
  >("monitoring");

  const tahun = propTahun || "2026/2027";
  const semester = propSemester || "1";
  const isSemesterGenap = semester === "2";
  const tingkatKelas = getTingkatFromKelas(activeKelas);
  const isTingkatAkhir = tingkatKelas === 9 || tingkatKelas === 12;

  // Tab 1: Monitoring Status Kirim + Progres Siswa Ternilai + Keterhubungan Guru
  const [rekapKirim, setRekapKirim] = useState<MonitoringRow[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [monitoringFilter, setMonitoringFilter] = useState<
    "all" | "connected" | "unconnected"
  >("all");

  // Tab 2 & 3: Presensi & Catatan Wali
  const [dataWali, setDataWali] = useState<RaporWaliItem[]>([]);
  const [presensiReviewed, setPresensiReviewed] = useState(false);

  // Tab 4: P5RA (KBC)
  const [dataP5RA, setDataP5RA] = useState<NilaiP5RAItem[]>([]);

  // Tab 5: Ekstrakurikuler
  const [selectedEkskul, setSelectedEkskul] = useState(allEkskul[0] || "");
  const [dataEkskul, setDataEkskul] = useState<NilaiEkskulItem[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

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
    if (!activeKelas) {
      setRekapKirim([]);
      setDataWali([]);
      setDataP5RA([]);
      setDataEkskul([]);
      return;
    }

    // 1. Rekap status kirim (terisolasi periode) + progres siswa ternilai dari Matriks
    const rekapRaw = getRekapKirimNilaiKelas(madrasahId, activeKelas, tahun, semester);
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

    // 2. Data Presensi & Catatan Wali
    const rw = getRaporWaliByKelas(madrasahId, tahun, semester, activeKelas);
    setDataWali(rw);
    const hasAnyPresensiOrCatatan = rw.some(
      (r) =>
        r.sakit > 0 ||
        r.izin > 0 ||
        r.tanpa_keterangan > 0 ||
        Boolean(r.catatan_wali?.trim()) ||
        (r.keputusan && r.keputusan !== "-")
    );
    setPresensiReviewed(hasAnyPresensiOrCatatan);

    // 3. Data P5RA (terisolasi periode)
    const p5 = getNilaiP5RA(madrasahId, activeKelas, tahun, semester);
    setDataP5RA(p5);
  }, [madrasahId, activeKelas, tahun, semester, allMapel, refreshTick]);

  // Laporan keterhubungan guru pengampu untuk kelas aktif (sinkron saat ganti kelas / periode / refresh)
  const connectedTeachersReport = useMemo<ClassConnectedTeachersReport | null>(() => {
    if (!activeKelas) return null;
    return getClassConnectedTeachers(madrasahId, activeKelas, tahun, semester);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, activeKelas, tahun, semester, refreshTick]);

  // Pratinjau Peringkat Kelas (khusus Top 1–10; di luar 10 besar ditampilkan "-")
  const classRankingPreview = useMemo(() => {
    if (!activeKelas) return [];
    const legger = getLeggerDataByKelas(madrasahId, tahun, semester, activeKelas);
    if (!legger.success || !Array.isArray(legger.siswa)) return [];
    return [...legger.siswa]
      .filter((s) => Number.isFinite(Number(s.averageScore)) && Number(s.averageScore) > 0)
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId, activeKelas, tahun, semester, refreshTick]);

  const handleRefreshMonitoring = () => {
    invalidateQueryCache(madrasahId);
    setRefreshTick((t) => t + 1);
  };

  const filteredConnectedItems = useMemo(() => {
    const items = connectedTeachersReport?.items || [];
    if (monitoringFilter === "connected") return items.filter((i) => i.is_connected);
    if (monitoringFilter === "unconnected") return items.filter((i) => !i.is_connected);
    return items;
  }, [connectedTeachersReport, monitoringFilter]);

  // Muat data Ekskul secara terpisah agar pergantian ekskul tidak mereset draf Presensi/Catatan/P5RA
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

  // Simpan Presensi & Catatan Wali
  const handleSaveWali = () => {
    setIsSaving(true);
    const sanitized: RaporWaliItem[] = dataWali.map((row) => ({
      ...row,
      sakit: Math.max(0, Math.floor(Number(row.sakit) || 0)),
      izin: Math.max(0, Math.floor(Number(row.izin) || 0)),
      tanpa_keterangan: Math.max(0, Math.floor(Number(row.tanpa_keterangan) || 0)),
      keputusan: isSemesterGenap
        ? normalizeKeputusan(row.keputusan, true, isTingkatAkhir)
        : "-",
    }));
    const res = simpanRaporWaliBatch(madrasahId, tahun, semester, sanitized);
    setIsSaving(false);
    if (res.success) {
      setDataWali(sanitized);
      setPresensiReviewed(true);
      setNotification({ type: "success", message: res.message });
    } else {
      setNotification({ type: "error", message: res.message });
    }
  };

  // Unduh Template Excel Wali (Presensi, Catatan & Keputusan)
  const handleDownloadExcelWali = async () => {
    if (!activeKelas || dataWali.length === 0) {
      setNotification({
        type: "error",
        message: "Data siswa kelas belum tersedia untuk diunduh.",
      });
      return;
    }
    try {
      await downloadExcelWali(activeKelas, dataWali);
    } catch (err: any) {
      setNotification({
        type: "error",
        message: "Gagal membuat template Excel Wali: " + (err?.message || String(err)),
      });
    }
  };

  // Unggah Excel Wali (Presensi, Catatan & Keputusan)
  const handleUploadExcelWali = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const parsed = await parseExcelUpload(file, "wali");
      const imported = parsed.dataWali || [];
      if (imported.length === 0) {
        setNotification({
          type: "error",
          message: "File Excel tidak berisi baris data siswa yang valid.",
        });
        return;
      }

      const byNis = new Map(imported.map((item) => [String(item.nis || "").trim(), item]));
      let matchedCount = 0;

      setDataWali((prev) =>
        prev.map((row) => {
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
              found.catatan_wali !== undefined ? found.catatan_wali : row.catatan_wali,
            keputusan: isSemesterGenap
              ? normalizeKeputusan(found.keputusan, true, isTingkatAkhir)
              : row.keputusan,
          };
        })
      );

      setNotification({
        type: "success",
        message: `Berhasil memuat data Excel untuk ${matchedCount} siswa! Klik tombol Simpan untuk menyimpan permanen.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: "Gagal membaca file Excel Wali: " + (err?.message || String(err)),
      });
    }
  };

  // Terapkan Keputusan Massal (Khusus Semester Genap)
  const handleBulkKeputusan = (val: RaporWaliItem["keputusan"]) => {
    if (!isSemesterGenap) return;
    setDataWali((prev) => prev.map((r) => ({ ...r, keputusan: val })));
    setNotification({
      type: "success",
      message: `Keputusan "${val}" diterapkan ke ${dataWali.length} siswa. Klik "Simpan Catatan" untuk menyimpan.`,
    });
  };

  // Simpan P5RA (KBC) terisolasi periode
  const handleSaveP5RA = () => {
    setIsSaving(true);
    const res = saveNilaiP5RABatch(madrasahId, dataP5RA, tahun, semester);
    setIsSaving(false);
    if (res.success) {
      setNotification({ type: "success", message: res.message });
    } else {
      setNotification({ type: "error", message: res.message });
    }
  };

  // Simpan Ekskul: kirim seluruh roster + activeKelas agar uncheck benar-benar terhapus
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
      setNotification({ type: "success", message: res.message });
      const updated = getNilaiEkskulByKelas(
        madrasahId,
        tahun,
        semester,
        activeKelas,
        selectedEkskul
      );
      setDataEkskul(updated);
    } else {
      setNotification({ type: "error", message: res.message });
    }
  };

  // Statistik kesiapan rapor
  const totalMapel = rekapKirim.length;
  const mapelTerkirim = rekapKirim.filter((r) => r.is_sent).length;
  const persenTerkirim =
    totalMapel > 0 ? Math.round((mapelTerkirim / totalMapel) * 100) : 0;
  const mapelBelumKirim = rekapKirim.filter((r) => !r.is_sent);

  const catatanFilledCount = dataWali.filter((d) =>
    Boolean(d.catatan_wali?.trim())
  ).length;
  const totalSakit = dataWali.reduce((acc, d) => acc + safeNonNegNum(d.sakit), 0);
  const totalIzin = dataWali.reduce((acc, d) => acc + safeNonNegNum(d.izin), 0);
  const totalAlpha = dataWali.reduce((acc, d) => acc + safeNonNegNum(d.tanpa_keterangan), 0);

  const isMapelReady = totalMapel > 0 && mapelTerkirim === totalMapel;
  const isCatatanReady = dataWali.length > 0 && catatanFilledCount === dataWali.length;
  const isRaporSiapLengkap = isMapelReady && isCatatanReady && presensiReviewed;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Banner Wali Kelas — Modern Clean Style + Class Selector */}
      <div className="ui-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-slate-50 p-1.5 border border-slate-200 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
            <img
              src={config.logo_url || (config.id === "mts" ? "/logo-mts.png" : "/logo-ma.png")}
              alt={config.id === "mts" ? "Logo MTs" : "Logo MA"}
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-800">
                Wali Kelas &bull; {config.jenjang}
              </span>
              <div className="inline-flex items-center gap-1.5 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                <span className="text-[11px] font-bold text-slate-600">Pilih Kelas:</span>
                <select
                  value={activeKelas}
                  onChange={(e) => setActiveKelas(e.target.value)}
                  className="text-xs font-bold text-teal-900 bg-white border border-slate-200 rounded px-1.5 py-0.5 outline-none cursor-pointer shadow-2xs focus:border-emerald-600"
                  title="Pilih Kelas yang Ingin Dikelola"
                >
                  {selectableClasses.map((k) => (
                    <option key={k} value={k}>
                      Kelas {k}
                      {preferredKelas && isSameKelas(k, preferredKelas) && currentUser.kelas_diampu && currentUser.kelas_diampu !== "-" && currentUser.kelas_diampu !== "Semua"
                        ? " (Binaan)"
                        : ""}
                    </option>
                  ))}
                </select>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {activePeriodLabel || `${semester === "1" ? "Gasal" : "Genap"} ${tahun}`}
                </span>
              </span>
              {connectedTeachersReport && (
                <button
                  type="button"
                  onClick={() => setActiveTab("monitoring")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                    connectedTeachersReport.mapel_belum_terhubung === 0 &&
                    connectedTeachersReport.total_mapel > 0
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                      : "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100"
                  }`}
                  title="Klik untuk melihat daftar guru yang terhubung & mengajar di kelas ini"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    {connectedTeachersReport.unique_teachers.length} Guru Terhubung &bull;{" "}
                    {connectedTeachersReport.mapel_terhubung}/{connectedTeachersReport.total_mapel}{" "}
                    Mapel Terampu
                  </span>
                </button>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {currentUser.nama_user}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              {config.nama_madrasah} &bull; Membina {dataWali.length} Peserta Didik (Kelas{" "}
              {activeKelas || "-"})
            </p>
          </div>
        </div>

        {/* Action Buttons: Legger, Cetak Rapor, Switch to Guru */}
        <div className="flex flex-wrap items-center gap-2">
          {onSwitchToGuru && (
            <button
              type="button"
              onClick={onSwitchToGuru}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-2xs transition"
              title="Kembali ke Ruang Guru Mapel"
            >
              <GraduationCap className="w-4 h-4 text-emerald-700" />
              <span>Buka Ruang Guru</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => activeKelas && onOpenLegger(activeKelas)}
            disabled={!activeKelas}
            className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5"
          >
            <BarChart3 className="w-4 h-4 text-emerald-600" />
            <span>Legger &amp; Ranking</span>
          </button>

          <button
            type="button"
            onClick={() => activeKelas && onOpenCetakRapor(activeKelas)}
            disabled={!activeKelas}
            className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Rapor Digital</span>
          </button>
        </div>
      </div>

      {/* CHECKLIST PERSIAPAN RAPOR BERURUTAN */}
      <div className="ui-card p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Checklist Kesiapan Rapor Kelas {activeKelas || "-"}
            </h3>
          </div>
          <span
            className={`text-xs font-semibold tabular-nums ${
              isRaporSiapLengkap ? "text-emerald-700" : "text-slate-500"
            }`}
          >
            {isRaporSiapLengkap
              ? "✓ Rapor Siap Dicetak Lengkap"
              : `${mapelTerkirim}/${totalMapel} Mapel Terkirim`}
          </span>
        </div>

        {/* Info singkat 1-baris alur data rapor otomatis */}
        <p className="text-[11px] text-slate-600 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>
            Data Legger &amp; Rapor otomatis ditarik dari nilai guru mapel ditambah presensi, catatan, P5RA, dan ekskul wali kelas. Peringkat kelas hanya ditampilkan untuk Peringkat 1–10 (di luar 10 besar tampil &ldquo;-&rdquo;).
          </span>
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Item 1: Rekap Nilai Mapel */}
          <div
            onClick={() => setActiveTab("monitoring")}
            className={`p-3 rounded-lg border transition cursor-pointer flex flex-col justify-between ${
              activeTab === "monitoring"
                ? "border-emerald-300 bg-emerald-50/50 shadow-xs"
                : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium text-slate-500">Langkah 1</span>
                {isMapelReady ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-500" />
                )}
              </div>
              <h4 className="text-xs font-semibold text-slate-900">Rekap Nilai Mapel</h4>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {mapelTerkirim} dari {totalMapel} mapel terkirim ({persenTerkirim}%)
              </p>
            </div>
            <span className="text-[11px] text-emerald-700 font-semibold mt-2 inline-flex items-center gap-0.5">
              <span>Buka Status</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>

          {/* Item 2: Presensi Siswa */}
          <div
            onClick={() => setActiveTab("presensi")}
            className={`p-3 rounded-lg border transition cursor-pointer flex flex-col justify-between ${
              activeTab === "presensi"
                ? "border-emerald-300 bg-emerald-50/50 shadow-xs"
                : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium text-slate-500">Langkah 2</span>
                {presensiReviewed && dataWali.length > 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-500" />
                )}
              </div>
              <h4 className="text-xs font-semibold text-slate-900">Presensi Siswa</h4>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {presensiReviewed
                  ? `Tersimpan (S:${totalSakit} • I:${totalIzin} • A:${totalAlpha})`
                  : `${dataWali.length} siswa menunggu verifikasi S/I/A`}
              </p>
            </div>
            <span className="text-[11px] text-emerald-700 font-semibold mt-2 inline-flex items-center gap-0.5">
              <span>Isi Presensi</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>

          {/* Item 3: Catatan Karakter */}
          <div
            onClick={() => setActiveTab("catatan")}
            className={`p-3 rounded-lg border transition cursor-pointer flex flex-col justify-between ${
              activeTab === "catatan"
                ? "border-emerald-300 bg-emerald-50/50 shadow-xs"
                : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium text-slate-500">Langkah 3</span>
                {isCatatanReady ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-500" />
                )}
              </div>
              <h4 className="text-xs font-semibold text-slate-900">Catatan Wali Kelas</h4>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {catatanFilledCount} dari {dataWali.length} catatan terisi
              </p>
            </div>
            <span className="text-[11px] text-emerald-700 font-semibold mt-2 inline-flex items-center gap-0.5">
              <span>Tulis Catatan</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>

          {/* Item 4: Cetak Rapor */}
          <div
            onClick={() => activeKelas && onOpenCetakRapor(activeKelas)}
            className="p-3 rounded-lg border border-slate-200 hover:border-emerald-300 bg-emerald-50/30 transition cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-emerald-700">Langkah 4</span>
                <Printer className="w-4 h-4 text-emerald-700" />
              </div>
              <h4 className="text-xs font-semibold text-emerald-950">Cetak Rapor &amp; Legger</h4>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                Format resmi A4 KMA 1503/2025 (Individu &amp; Batch)
              </p>
            </div>
            <span className="text-[11px] text-emerald-700 font-semibold mt-2 inline-flex items-center gap-0.5">
              <span>Buka Menu Cetak</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>
        </div>

        {/* Warning jika masih ada mata pelajaran belum kirim */}
        {mapelBelumKirim.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Perhatian:</span> Masih ada {mapelBelumKirim.length} mata
              pelajaran yang belum dikirim oleh guru pengampu pada periode{" "}
              <strong>
                {semester === "1" ? "Gasal" : "Genap"} {tahun}
              </strong>
              :{" "}
              <strong>
                {mapelBelumKirim
                  .slice(0, 3)
                  .map((m) => m.nama)
                  .join(", ")}
                {mapelBelumKirim.length > 3 ? `, dan ${mapelBelumKirim.length - 3} lainnya` : ""}
              </strong>
              .
            </div>
          </div>
        )}
      </div>

      {/* Nav Tabs Wali Kelas */}
      <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("monitoring")}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "monitoring"
              ? "bg-white text-emerald-800 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          <span>1. Status Nilai Mapel</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("presensi")}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "presensi"
              ? "bg-white text-emerald-800 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5 text-slate-500" />
          <span>2. Presensi Siswa (S/I/A)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("catatan")}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "catatan"
              ? "bg-white text-emerald-800 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FileText className="w-3.5 h-3.5 text-slate-500" />
          <span>3. Catatan Karakter &amp; Keputusan</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("p5ra")}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "p5ra"
              ? "bg-white text-emerald-800 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Heart className="w-3.5 h-3.5 text-red-600" />
          <span>4. Kokurikuler P5RA (KBC)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ekskul")}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "ekskul"
              ? "bg-white text-emerald-800 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Award className="w-3.5 h-3.5 text-amber-600" />
          <span>5. Ekstrakurikuler</span>
        </button>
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
            className="text-slate-400 hover:text-slate-700 font-bold ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* TAB 1: STATUS MASUKNYA NILAI MAPEL & GURU TERHUBUNG */}
      {activeTab === "monitoring" && (
        <div className="space-y-4">
          {/* PANEL KHUSUS: GURU TERHUBUNG & MENGAJAR DI KELAS */}
          <div className="ui-card p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                  <Link2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Guru Terhubung &amp; Mengajar di Kelas {activeKelas || "-"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Daftar guru pengampu di kelas ini untuk koordinasi cepat.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {connectedTeachersReport && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      {connectedTeachersReport.unique_teachers.length} Guru &bull;{" "}
                      {connectedTeachersReport.mapel_terhubung}/{connectedTeachersReport.total_mapel}{" "}
                      Mapel Terampu
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleRefreshMonitoring}
                  className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                  title="Muat ulang status keterhubungan guru dan progres nilai"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                  <span>Segarkan</span>
                </button>
              </div>
            </div>

            {connectedTeachersReport && connectedTeachersReport.unique_teachers.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {connectedTeachersReport.unique_teachers.map((guru) => {
                  const waDigits = (guru.no_wa || "").replace(/\D/g, "");
                  const waLink =
                    waDigits.length >= 9
                      ? `https://wa.me/${waDigits.startsWith("0") ? "62" + waDigits.slice(1) : waDigits}`
                      : null;

                  return (
                    <div
                      key={guru.guru_id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-emerald-300 hover:bg-emerald-50/20 transition flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                            <h4 className="text-xs font-bold text-slate-900 truncate">
                              {guru.guru_nama}
                            </h4>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {guru.mapel_list.map((nm) => (
                              <span
                                key={nm}
                                className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white text-emerald-900 border border-emerald-200"
                              >
                                {nm}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {guru.no_wa && (
                        <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 inline-flex items-center gap-1 font-mono">
                            <Phone className="w-3 h-3 text-emerald-600" />
                            <span>{guru.no_wa}</span>
                          </span>
                          {waLink && (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-700 hover:text-emerald-900 font-bold underline"
                            >
                              Hubungi WA
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Belum ada guru mapel yang terhubung</span> di Kelas{" "}
                  <strong>{activeKelas}</strong>. Guru dapat memilih kelas &amp; mapel ajarnya
                  secara mandiri di Ruang Guru atau melalui Plotting Admin.
                </div>
              </div>
            )}
          </div>

          {/* TABEL MONITORING MAPEL, GURU PENGAMPU & PROGRES NILAI */}
          <div className="ui-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Status Pengiriman &amp; Progres Nilai Mata Pelajaran (KMA 1503/2025)
                </h3>
                <p className="text-xs text-slate-500 font-normal">
                  Pantau guru pengampu, progres siswa ternilai, dan status pengiriman untuk Kelas {activeKelas} ({semester === "1" ? "Gasal" : "Genap"} {tahun}).
                </p>
              </div>
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold tabular-nums bg-emerald-100 text-emerald-800 border border-emerald-200">
                {mapelTerkirim} dari {totalMapel} Mapel Terkirim
              </span>
            </div>

            {/* Filter Cepat Status Keterhubungan Guru */}
            {connectedTeachersReport && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMonitoringFilter("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    monitoringFilter === "all"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Semua Mapel ({connectedTeachersReport.total_mapel})
                </button>
                <button
                  type="button"
                  onClick={() => setMonitoringFilter("connected")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    monitoringFilter === "connected"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50"
                  }`}
                >
                  ✓ Sudah Ada Guru ({connectedTeachersReport.mapel_terhubung})
                </button>
                <button
                  type="button"
                  onClick={() => setMonitoringFilter("unconnected")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    monitoringFilter === "unconnected"
                      ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                      : "bg-white text-amber-800 border-amber-200 hover:bg-amber-50"
                  }`}
                >
                  ⚠ Belum Ada Guru ({connectedTeachersReport.mapel_belum_terhubung})
                </button>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-800 font-bold border-b border-slate-200 uppercase">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">No</th>
                    <th className="py-3 px-3 w-20">Kel.</th>
                    <th className="py-3 px-3">Mata Pelajaran</th>
                    <th className="py-3 px-3 min-w-[220px]">
                      Guru Pengampu &amp; Status Keterhubungan
                    </th>
                    <th className="py-3 px-3 text-center w-36">Progres Siswa</th>
                    <th className="py-3 px-3 text-center w-36">Status Nilai</th>
                    <th className="py-3 px-3 text-center w-36">Waktu Kirim</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredConnectedItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-6 px-4 text-center text-xs text-slate-500 italic"
                      >
                        Tidak ada mata pelajaran pada kategori filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredConnectedItems.map((row, idx) => (
                      <tr
                        key={row.kode_mapel}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            Kel. {row.kelompok}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {row.nama_mapel}{" "}
                          <span className="text-slate-400 font-mono">({row.kode_mapel})</span>
                        </td>
                        <td className="py-2.5 px-3">
                          {row.is_connected ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <Check className="w-2.5 h-2.5" />
                                <span>Terhubung</span>
                              </span>
                              <div className="space-y-0.5">
                                {row.teachers.map((t) => (
                                  <div
                                    key={t.guru_id}
                                    className="flex flex-wrap items-center gap-1.5 text-xs text-slate-800"
                                  >
                                    <span className="font-semibold">{t.guru_nama}</span>
                                    {t.no_wa && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 font-mono bg-slate-100 px-1.5 py-0.2 rounded">
                                        <Phone className="w-2.5 h-2.5 text-emerald-600" />
                                        {t.no_wa}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>Belum Ada Guru Terhubung</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col items-center gap-1">
                            <span className="text-[11px] font-mono font-bold text-slate-700">
                              {safeNonNegNum(row.siswa_ternilai)}/{safeNonNegNum(row.total_siswa)} ({safeNonNegNum(row.percent)}%)
                            </span>
                            <div className="w-24 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  safeNonNegNum(row.percent) === 100
                                    ? "bg-emerald-500"
                                    : safeNonNegNum(row.percent) > 0
                                      ? "bg-amber-500"
                                      : "bg-slate-300"
                                }`}
                                style={{ width: `${Math.min(100, safeNonNegNum(row.percent))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {row.is_sent ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <Check className="w-3 h-3 text-emerald-700" />
                              <span>Terkirim</span>
                            </span>
                          ) : row.status === "lengkap" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-800 border border-teal-200">
                              <CheckCircle2 className="w-3 h-3 text-teal-700" />
                              <span>Lengkap (Draf)</span>
                            </span>
                          ) : row.status === "sebagian" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                              <Clock className="w-3 h-3 text-blue-700" />
                              <span>Sebagian</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              <Clock className="w-3 h-3 text-amber-700" />
                              <span>Menunggu Guru</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center text-xs text-slate-500 font-mono">
                          {row.tanggal_kirim || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* PANEL RINGKASAN PERINGKAT KELAS (HANYA PERINGKAT 1–10) */}
          <div className="ui-card p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Pratinjau Peringkat Kelas {activeKelas || "-"} (Peringkat 1–10)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Hanya Peringkat 1–10 yang ditampilkan di Legger &amp; Rapor; siswa di luar 10 besar tampil &ldquo;-&rdquo;.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => activeKelas && onOpenLegger(activeKelas)}
                disabled={!activeKelas}
                className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
              >
                <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Lihat Legger Lengkap</span>
              </button>
            </div>

            {classRankingPreview.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                Belum ada nilai siswa yang masuk untuk menghitung peringkat kelas.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase">
                    <tr>
                      <th className="py-2.5 px-3 w-20 text-center">Peringkat</th>
                      <th className="py-2.5 px-3 w-24 text-center">NIS</th>
                      <th className="py-2.5 px-3">Nama Siswa</th>
                      <th className="py-2.5 px-3 w-28 text-center">Jumlah Nilai</th>
                      <th className="py-2.5 px-3 w-28 text-center">Rata-Rata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium tabular-nums">
                    {classRankingPreview.slice(0, 12).map((s) => {
                      const rankLabel = formatTopTenRank(s.ranking);
                      const isTop10 = rankLabel !== "-";
                      const totalScore = safeNonNegNum(s.totalScore);
                      const avgScore = safeNonNegNum(s.averageScore);
                      return (
                        <tr key={s.nis} className="hover:bg-slate-50/80">
                          <td className="py-2 px-3 text-center">
                            {isTop10 ? (
                              <span className="inline-flex items-center justify-center min-w-[26px] px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                                {rankLabel}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-semibold">-</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-slate-500">{s.nis}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900">{s.nama}</td>
                          <td className="py-2 px-3 text-center font-mono font-bold text-slate-700">
                            {totalScore > 0 ? totalScore : "-"}
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-bold text-emerald-800">
                            {avgScore > 0 ? avgScore.toFixed(1) : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PRESENSI SISWA (S/I/A) */}
      {activeTab === "presensi" && (
        <div className="ui-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Rekap Kehadiran Siswa Semester Ini
              </h3>
              <p className="text-xs text-slate-500 font-normal">
                Input akumulasi hari Sakit (S), Izin (I), dan Alpha (A) untuk Kelas {activeKelas}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadExcelWali}
                className="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5"
                title="Unduh template Excel Presensi, Catatan & Keputusan Wali"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Unduh Excel</span>
              </button>
              <label className="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-slate-600" />
                <span>Unggah Excel</span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleUploadExcelWali}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleSaveWali}
                disabled={isSaving}
                className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? "Menyimpan..." : "Simpan Presensi"}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-800 font-bold border-b border-slate-200 uppercase">
                <tr>
                  <th className="py-3 px-3 text-center w-24">NIS</th>
                  <th className="py-3 px-3">Nama Lengkap Siswa</th>
                  <th className="py-3 px-2 text-center w-28 bg-emerald-50 text-emerald-950">
                    Sakit (S)
                  </th>
                  <th className="py-3 px-2 text-center w-28 bg-teal-50 text-teal-950">
                    Izin (I)
                  </th>
                  <th className="py-3 px-2 text-center w-28 bg-rose-50 text-rose-950">
                    Alpha (A)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium tabular-nums">
                {dataWali.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-xs text-slate-500">
                      Belum ada data peserta didik pada Kelas {activeKelas || "-"}.
                    </td>
                  </tr>
                ) : (
                  dataWali.map((row) => (
                  <tr key={row.nis} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                      {row.nis}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {row.nama_siswa}
                    </td>
                    <td className="p-1.5 text-center bg-emerald-50/20">
                      <input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={safeNonNegNum(row.sakit) > 0 ? safeNonNegNum(row.sakit) : ""}
                        onChange={(e) => {
                          const val = clampNonNegativeInt(e.target.value);
                          setDataWali((prev) =>
                            prev.map((r) => (r.nis === row.nis ? { ...r, sakit: val } : r))
                          );
                        }}
                        className="w-16 text-center font-semibold py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                      />
                    </td>
                    <td className="p-1.5 text-center bg-teal-50/20">
                      <input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={safeNonNegNum(row.izin) > 0 ? safeNonNegNum(row.izin) : ""}
                        onChange={(e) => {
                          const val = clampNonNegativeInt(e.target.value);
                          setDataWali((prev) =>
                            prev.map((r) => (r.nis === row.nis ? { ...r, izin: val } : r))
                          );
                        }}
                        className="w-16 text-center font-semibold py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                      />
                    </td>
                    <td className="p-1.5 text-center bg-rose-50/20">
                      <input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={safeNonNegNum(row.tanpa_keterangan) > 0 ? safeNonNegNum(row.tanpa_keterangan) : ""}
                        onChange={(e) => {
                          const val = clampNonNegativeInt(e.target.value);
                          setDataWali((prev) =>
                            prev.map((r) =>
                              r.nis === row.nis ? { ...r, tanpa_keterangan: val } : r
                            )
                          );
                        }}
                        className="w-16 text-center font-semibold py-1.5 rounded-lg border border-rose-200 bg-white text-rose-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-600"
                      />
                    </td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CATATAN WALI KELAS & KEPUTUSAN */}
      {activeTab === "catatan" && (
        <div className="ui-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Catatan Perkembangan Karakter &amp;{" "}
                {isTingkatAkhir ? "Keputusan Kelulusan" : "Keputusan Kenaikan Kelas"}
              </h3>
              <p className="text-xs text-slate-500 font-normal">
                Dicetak pada lembar Rapor Siswa Kelas {activeKelas}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isSemesterGenap && (
                <button
                  type="button"
                  onClick={() =>
                    handleBulkKeputusan(isTingkatAkhir ? "Lulus" : "Naik Kelas")
                  }
                  className="btn-secondary px-3 py-2 text-xs text-emerald-800 border-emerald-200 hover:bg-emerald-50"
                >
                  ✓ Set Semua {isTingkatAkhir ? "Lulus" : "Naik Kelas"}
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadExcelWali}
                className="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Unduh Excel</span>
              </button>
              <label className="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-slate-600" />
                <span>Unggah Excel</span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleUploadExcelWali}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleSaveWali}
                disabled={isSaving}
                className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? "Menyimpan..." : "Simpan Catatan"}</span>
              </button>
            </div>
          </div>

          {!isSemesterGenap && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-xs flex items-start gap-2">
              <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Periode aktif saat ini adalah <strong>Semester Gasal (1)</strong>. Kolom Keputusan
                Kenaikan Kelas / Kelulusan hanya aktif dan dicetak pada{" "}
                <strong>Semester Genap (2)</strong>.
              </span>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-800 font-bold border-b border-slate-200 uppercase">
                <tr>
                  <th className="py-3 px-3 text-center w-24">NIS</th>
                  <th className="py-3 px-3 w-48">Nama Lengkap Siswa</th>
                  <th className="py-3 px-3">Catatan Perkembangan Karakter &amp; Motivasi</th>
                  <th className="py-3 px-3 text-center w-44">
                    {isTingkatAkhir ? "Keputusan Kelulusan" : "Keputusan Kenaikan"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {dataWali.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-xs text-slate-500">
                      Belum ada data peserta didik pada Kelas {activeKelas || "-"}.
                    </td>
                  </tr>
                ) : (
                  dataWali.map((row) => (
                  <tr key={row.nis} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                      {row.nis}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {row.nama_siswa}
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={row.catatan_wali || ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDataWali((prev) =>
                            prev.map((r) =>
                              r.nis === row.nis ? { ...r, catatan_wali: val } : r
                            )
                          );
                        }}
                        placeholder="Tuliskan catatan perkembangan karakter & motivasi siswa..."
                        className="w-full text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-white font-medium shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                      />
                    </td>
                    <td className="p-1.5 text-center">
                      <select
                        disabled={!isSemesterGenap}
                        value={isSemesterGenap ? row.keputusan || "-" : "-"}
                        onChange={(e) => {
                          const val = e.target.value as RaporWaliItem["keputusan"];
                          setDataWali((prev) =>
                            prev.map((r) =>
                              r.nis === row.nis ? { ...r, keputusan: val } : r
                            )
                          );
                        }}
                        title={
                          isSemesterGenap
                            ? "Pilih keputusan akhir tahun"
                            : "Hanya aktif di Semester Genap (2)"
                        }
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:border-emerald-600"
                      >
                        <option value="-">-</option>
                        {isTingkatAkhir ? (
                          <>
                            <option value="Lulus">Lulus</option>
                            <option value="Tidak Lulus">Tidak Lulus</option>
                          </>
                        ) : (
                          <>
                            <option value="Naik Kelas">Naik Kelas</option>
                            <option value="Tinggal Kelas">Tinggal Kelas</option>
                          </>
                        )}
                      </select>
                    </td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: KOKURIKULER P5RA (KBC - PANCA CINTA KMA 1503/2025) */}
      {activeTab === "p5ra" && (
        <div className="ui-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 text-red-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Kokurikuler P5RA Terintegrasi KBC (Kurikulum Berbasis Cinta)
                </h3>
              </div>
              <p className="text-xs text-slate-500 font-normal">
                Sesuai KMA Nomor 1503 Tahun 2025 untuk periode{" "}
                <strong>
                  {semester === "1" ? "Gasal" : "Genap"} {tahun}
                </strong>
                .
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveP5RA}
              disabled={isSaving}
              className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Menyimpan..." : "Simpan P5RA / KBC"}</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-800 font-bold border-b border-slate-200 uppercase">
                <tr>
                  <th className="py-3 px-3 text-center w-24">NIS</th>
                  <th className="py-3 px-3 w-44">Nama Lengkap Siswa</th>
                  <th className="py-3 px-3 w-44">Tema Projek</th>
                  <th className="py-3 px-3 w-44">Dimensi Panca Cinta</th>
                  <th className="py-3 px-3 text-center w-36">Predikat</th>
                  <th className="py-3 px-3">Catatan Deskripsi Projek</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {dataP5RA.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-xs text-slate-500">
                      Belum ada data peserta didik P5RA pada Kelas {activeKelas || "-"}.
                    </td>
                  </tr>
                ) : (
                  dataP5RA.map((row) => (
                  <tr key={row.nis} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                      {row.nis}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {row.nama_siswa}
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={row.tema}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDataP5RA((prev) =>
                            prev.map((p) => (p.nis === row.nis ? { ...p, tema: val } : p))
                          );
                        }}
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-white shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                      />
                    </td>
                    <td className="p-1.5">
                      <select
                        value={row.dimensi}
                        onChange={(e) => {
                          const val = e.target.value as NilaiP5RAItem["dimensi"];
                          setDataP5RA((prev) =>
                            prev.map((p) => (p.nis === row.nis ? { ...p, dimensi: val } : p))
                          );
                        }}
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-white font-semibold shadow-xs focus:outline-none focus:border-emerald-600"
                      >
                        <option value="Cinta Allah & Rasul">Cinta Allah &amp; Rasul</option>
                        <option value="Cinta Ilmu">Cinta Ilmu</option>
                        <option value="Cinta Lingkungan">Cinta Lingkungan</option>
                        <option value="Cinta Sesama">Cinta Sesama</option>
                        <option value="Cinta Tanah Air">Cinta Tanah Air</option>
                      </select>
                    </td>
                    <td className="p-1.5 text-center">
                      <select
                        value={row.predikat}
                        onChange={(e) => {
                          const val = e.target.value as NilaiP5RAItem["predikat"];
                          setDataP5RA((prev) =>
                            prev.map((p) => (p.nis === row.nis ? { ...p, predikat: val } : p))
                          );
                        }}
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-slate-50 font-bold text-center shadow-xs focus:outline-none focus:border-emerald-600"
                      >
                        <option value="MB">MB (Mulai Berkembang)</option>
                        <option value="BSh">BSh (Berkembang Sesuai Harapan)</option>
                        <option value="BSB">BSB (Berkembang Sangat Baik)</option>
                        <option value="SAB">SAB (Sangat Amat Berkembang)</option>
                      </select>
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={row.deskripsi}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDataP5RA((prev) =>
                            prev.map((p) =>
                              p.nis === row.nis ? { ...p, deskripsi: val } : p
                            )
                          );
                        }}
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-white shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                      />
                    </td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: EKSTRAKURIKULER (SELEKSI SISWA & EXCEL) */}
      {activeTab === "ekskul" && (
        <div className="ui-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Penilaian Kegiatan Ekstrakurikuler
              </h3>
              <p className="text-xs text-slate-500 font-normal">
                Centang siswa peserta ekskul. Menghapus centang lalu menyimpan akan mengeluarkan
                siswa tersebut dari daftar ekskul di Rapor Cetak.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Ekstrakurikuler:
              </label>
              <select
                value={selectedEkskul}
                onChange={(e) => setSelectedEkskul(e.target.value)}
                className="text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-800 shadow-xs focus:border-emerald-500 focus:outline-none"
              >
                {allEkskul.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <NilaiEkskulTable
            initialData={dataEkskul}
            onSave={handleSaveEkskul}
            isSaving={isSaving}
            kelas={activeKelas}
            namaEkskul={selectedEkskul}
          />
        </div>
      )}
    </div>
  );
}
