"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  MadrasahId,
  User,
  SchoolConfig,
  RaporWaliItem,
  NilaiP5RAItem,
  NilaiEkskulItem,
  StatusKirimNilai,
} from "@/types";
import {
  getRaporWaliByKelas,
  simpanRaporWaliBatch,
  getNilaiP5RA,
  saveNilaiP5RABatch,
  getNilaiEkskulByKelas,
  simpanNilaiEkskulBatch,
  getStatusKirimNilai,
  getTeacherAssignments,
  sortRombelList,
} from "@/lib/storage";
import NilaiEkskulTable from "@/components/NilaiEkskulTable";
import {
  ClipboardCheck,
  Award,
  Heart,
  Users,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  Printer,
  BarChart3,
  Calendar,
  Sparkles,
  BookOpen,
  ArrowRight,
  UserCheck,
  Check,
  ChevronRight,
  Save,
  HelpCircle,
  Info,
} from "lucide-react";
import HelpTooltip from "@/components/ui/HelpTooltip";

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

  // Tentukan kelas yang diampu wali
  const defaultKelas =
    currentUser.kelas_diampu && currentUser.kelas_diampu !== "-"
      ? currentUser.kelas_diampu.split(",")[0].trim()
      : sortedKelas[0] || "VII.A";

  const [activeKelas, setActiveKelas] = useState(defaultKelas);
  const [activeTab, setActiveTab] = useState<"monitoring" | "presensi" | "catatan" | "p5ra" | "ekskul">("monitoring");

  const tahun = propTahun || "2026/2027";
  const semester = propSemester || "1";

  // Tab 1: Monitoring Status Kirim
  const [rekapKirim, setRekapKirim] = useState<
    { kode: string; nama: string; kelompok: string; guru: string; status: StatusKirimNilai }[]
  >([]);

  // Tab 2 & 3: Presensi & Catatan Wali
  const [dataWali, setDataWali] = useState<RaporWaliItem[]>([]);

  // Tab 4: P5RA (KBC)
  const [dataP5RA, setDataP5RA] = useState<NilaiP5RAItem[]>([]);

  // Tab 5: Ekstrakurikuler
  const [selectedEkskul, setSelectedEkskul] = useState(allEkskul[0] || "Sholawat & Banjari");
  const [dataEkskul, setDataEkskul] = useState<NilaiEkskulItem[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Load data saat activeKelas berubah
  useEffect(() => {
    // 1. Rekap status kirim
    const assignments = getTeacherAssignments(madrasahId);
    const rekap = allMapel.map(m => {
      const assign = assignments.find(
        a => a.kode_mapel.toLowerCase() === m.kode.toLowerCase() && a.kelas === activeKelas
      );
      const st = getStatusKirimNilai(madrasahId, m.kode, activeKelas);
      return {
        kode: m.kode,
        nama: m.nama,
        kelompok: m.kelompok || "Umum",
        guru: assign ? assign.guru_nama : "Belum Ditugaskan",
        status: st,
      };
    });
    setRekapKirim(rekap);

    // 2. Data Presensi & Catatan Wali
    const rw = getRaporWaliByKelas(madrasahId, tahun, semester, activeKelas);
    setDataWali(rw);

    // 3. Data P5RA
    const p5 = getNilaiP5RA(madrasahId, activeKelas);
    setDataP5RA(p5);

    // 4. Data Ekskul
    if (selectedEkskul) {
      const eks = getNilaiEkskulByKelas(madrasahId, tahun, semester, activeKelas, selectedEkskul);
      setDataEkskul(eks);
    }
  }, [madrasahId, activeKelas, tahun, semester, allMapel, selectedEkskul]);

  // Simpan Presensi & Catatan Wali
  const handleSaveWali = () => {
    setIsSaving(true);
    const res = simpanRaporWaliBatch(madrasahId, tahun, semester, dataWali);
    setIsSaving(false);
    if (res.success) {
      setNotification({ type: "success", message: res.message });
    } else {
      setNotification({ type: "error", message: res.message });
    }
  };

  // Simpan P5RA (KBC)
  const handleSaveP5RA = () => {
    setIsSaving(true);
    const res = saveNilaiP5RABatch(madrasahId, dataP5RA);
    setIsSaving(false);
    if (res.success) {
      setNotification({ type: "success", message: res.message });
    } else {
      setNotification({ type: "error", message: res.message });
    }
  };

  // Simpan Ekskul
  const handleSaveEkskul = (selectedItems?: NilaiEkskulItem[]) => {
    setIsSaving(true);
    const payload = selectedItems || dataEkskul.filter(d => d.checked);
    const res = simpanNilaiEkskulBatch(madrasahId, tahun, semester, selectedEkskul, payload);
    setIsSaving(false);
    if (res.success) {
      setNotification({ type: "success", message: res.message });
      const updated = getNilaiEkskulByKelas(madrasahId, tahun, semester, activeKelas, selectedEkskul);
      setDataEkskul(updated);
    } else {
      setNotification({ type: "error", message: res.message });
    }
  };

  // Hitung persentase nilai mapel masuk
  const totalMapel = rekapKirim.length;
  const mapelTerkirim = rekapKirim.filter(r => r.status.is_sent).length;
  const persenTerkirim = totalMapel > 0 ? Math.round((mapelTerkirim / totalMapel) * 100) : 0;
  const mapelBelumKirim = rekapKirim.filter(r => !r.status.is_sent);

  // Hitung kelengkapan catatan wali
  const catatanFilledCount = dataWali.filter(d => Boolean(d.catatan_wali?.trim())).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Banner Wali Kelas — Modern Clean Style */}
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
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-800">
                Wali Kelas &bull; {config.jenjang}
              </span>
              <div className="inline-flex items-center gap-1.5 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                <span className="text-[11px] font-bold text-slate-600">Pilih Kelas:</span>
                <select
                  value={activeKelas}
                  onChange={e => setActiveKelas(e.target.value)}
                  className="text-xs font-bold text-teal-900 bg-white border border-slate-200 rounded px-1.5 py-0.5 outline-none cursor-pointer shadow-2xs"
                  title="Pilih Kelas yang Ingin Dikelola"
                >
                  {sortedKelas.map(k => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
              </div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200">
                📅 {activePeriodLabel || `${semester === "1" ? "Gasal" : "Genap"} ${tahun}`}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {currentUser.nama_user}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              {config.nama_madrasah} &bull; Membina {dataWali.length} Peserta Didik (Kelas {activeKelas})
            </p>
          </div>
        </div>

        {/* Action Buttons: Legger, Cetak Rapor, Switch to Guru */}
        <div className="flex flex-wrap items-center gap-2">
          {onSwitchToGuru && (
            <button
              onClick={onSwitchToGuru}
              className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-2xs transition"
              title="Kembali ke Ruang Guru Mapel"
            >
              <span>👨‍🏫 Buka Ruang Guru (Nilai Mapel)</span>
            </button>
          )}

          <button
            onClick={() => onOpenLegger(activeKelas)}
            className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5"
          >
            <BarChart3 className="w-4 h-4 text-emerald-600" />
            <span>Legger &amp; Ranking</span>
          </button>

          <button
            onClick={() => onOpenCetakRapor(activeKelas)}
            className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Rapor Digital</span>
          </button>
        </div>
      </div>

      {/* CHECKLIST PERSIAPAN RAPOR BERURUTAN */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              Checklist Kesiapan Pembagian Rapor Kelas {activeKelas}
            </h3>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {mapelTerkirim === totalMapel && catatanFilledCount === dataWali.length
              ? "✓ Rapor Siap Dicetak Lengkap"
              : `${mapelTerkirim}/${totalMapel} Mapel Masuk`}
          </span>
        </div>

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
                <span className="text-[10px] font-bold text-slate-400 uppercase">Langkah 1</span>
                {mapelTerkirim === totalMapel ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-500" />
                )}
              </div>
              <h4 className="text-xs font-bold text-slate-900">Rekap Nilai Mapel</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {mapelTerkirim} dari {totalMapel} mapel terkirim ({persenTerkirim}%)
              </p>
            </div>
            <span className="text-[10px] text-emerald-700 font-semibold mt-2 inline-flex items-center gap-0.5">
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
                <span className="text-[10px] font-bold text-slate-400 uppercase">Langkah 2</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <h4 className="text-xs font-bold text-slate-900">Presensi Siswa</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {dataWali.length} siswa siap diinput (Sakit, Izin, Alpha)
              </p>
            </div>
            <span className="text-[10px] text-emerald-700 font-semibold mt-2 inline-flex items-center gap-0.5">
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
                <span className="text-[10px] font-bold text-slate-400 uppercase">Langkah 3</span>
                {catatanFilledCount === dataWali.length && dataWali.length > 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-500" />
                )}
              </div>
              <h4 className="text-xs font-bold text-slate-900">Catatan Wali Kelas</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {catatanFilledCount} dari {dataWali.length} catatan terisi
              </p>
            </div>
            <span className="text-[10px] text-emerald-700 font-semibold mt-2 inline-flex items-center gap-0.5">
              <span>Tulis Catatan</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>

          {/* Item 4: Cetak Rapor */}
          <div
            onClick={() => onOpenCetakRapor(activeKelas)}
            className="p-3 rounded-lg border border-slate-200 hover:border-emerald-300 bg-emerald-50/30 transition cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold text-emerald-800 uppercase">Langkah 4</span>
                <Printer className="w-4 h-4 text-emerald-700" />
              </div>
              <h4 className="text-xs font-bold text-emerald-950">Cetak Rapor &amp; Legger</h4>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                Format resmi A4 portrait KMA 1503 Tahun 2025
              </p>
            </div>
            <span className="text-[10px] text-emerald-700 font-semibold mt-2 inline-flex items-center gap-0.5">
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
              <span className="font-bold">Perhatian:</span> Masih ada {mapelBelumKirim.length} mata pelajaran yang belum dikirim oleh guru pengampu:{" "}
              <strong>{mapelBelumKirim.slice(0, 3).map(m => m.nama).join(", ")}{mapelBelumKirim.length > 3 ? `, dan ${mapelBelumKirim.length - 3} lainnya` : ""}</strong>. Anda dapat mengingatkan guru bersangkutan agar nilai segera lengkap.
            </div>
          </div>
        )}
      </div>

      {/* Nav Tabs Wali Kelas — Modern Clean Style */}
      <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200 overflow-x-auto">
        <button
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
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-slate-700 font-bold ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* TAB 1: STATUS MASUKNYA NILAI MAPEL */}
      {activeTab === "monitoring" && (
        <div className="card-retro p-5 space-y-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                Status Pengiriman Nilai Mata Pelajaran (KMA 1503 Tahun 2025)
              </h3>
              <p className="text-xs text-slate-500 font-normal">
                Nilai yang sudah dikirim oleh Guru Mapel secara otomatis masuk ke Legger dan Rapor Kelas {activeKelas}.
              </p>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {mapelTerkirim} dari {totalMapel} Mapel Terkirim
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-800 font-bold border-b border-slate-200 uppercase">
                <tr>
                  <th className="py-3 px-3 w-10 text-center">No</th>
                  <th className="py-3 px-3 w-24">Kelompok</th>
                  <th className="py-3 px-3">Mata Pelajaran</th>
                  <th className="py-3 px-3">Guru Pengampu</th>
                  <th className="py-3 px-3 text-center w-36">Status Nilai</th>
                  <th className="py-3 px-3 text-center w-44">Waktu Pengiriman</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {rekapKirim.map((row, idx) => (
                  <tr key={row.kode} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Kel. {row.kelompok}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {row.nama} ({row.kode})
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {row.guru}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {row.status.is_sent ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <Check className="w-3 h-3 text-emerald-700" />
                          <span>Terkirim</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          <Clock className="w-3 h-3 text-amber-700" />
                          <span>Menunggu Guru</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center text-xs text-slate-500 font-mono">
                      {row.status.tanggal_kirim || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PRESENSI SISWA (S/I/A) */}
      {activeTab === "presensi" && (
        <div className="card-retro p-5 space-y-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                Rekap Kehadiran Siswa Semester Ini
              </h3>
              <p className="text-xs text-slate-500 font-normal">
                Input akumulasi hari Sakit (S), Izin (I), dan Alpha (A) untuk Kelas {activeKelas}.
              </p>
            </div>
            <button
              onClick={handleSaveWali}
              disabled={isSaving}
              className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Menyimpan..." : "Simpan Presensi"}</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-800 font-bold border-b border-slate-200 uppercase">
                <tr>
                  <th className="py-3 px-3 text-center w-24">NIS</th>
                  <th className="py-3 px-3">Nama Lengkap Siswa</th>
                  <th className="py-3 px-2 text-center w-28 bg-emerald-50 text-emerald-950">Sakit (S)</th>
                  <th className="py-3 px-2 text-center w-28 bg-teal-50 text-teal-950">Izin (I)</th>
                  <th className="py-3 px-2 text-center w-28 bg-rose-50 text-rose-950">Alpha (A)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {dataWali.map((row) => (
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
                        value={row.sakit || ""}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setDataWali(prev =>
                            prev.map(r => (r.nis === row.nis ? { ...r, sakit: val } : r))
                          );
                        }}
                        className="w-16 text-center font-bold py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                      />
                    </td>
                    <td className="p-1.5 text-center bg-teal-50/20">
                      <input
                        type="number"
                        min={0}
                        value={row.izin || ""}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setDataWali(prev =>
                            prev.map(r => (r.nis === row.nis ? { ...r, izin: val } : r))
                          );
                        }}
                        className="w-16 text-center font-bold py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                      />
                    </td>
                    <td className="p-1.5 text-center bg-rose-50/20">
                      <input
                        type="number"
                        min={0}
                        value={row.tanpa_keterangan || ""}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setDataWali(prev =>
                            prev.map(r => (r.nis === row.nis ? { ...r, tanpa_keterangan: val } : r))
                          );
                        }}
                        className="w-16 text-center font-bold py-1.5 rounded-lg border border-rose-200 bg-white text-rose-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-600"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CATATAN WALI KELAS & KEPUTUSAN */}
      {activeTab === "catatan" && (
        <div className="card-retro p-5 space-y-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                Catatan Perkembangan Karakter &amp; Keputusan Kenaikan
              </h3>
              <p className="text-xs text-slate-500 font-normal">
                Dicetak pada lembar Evaluasi Belajar Rapor Siswa.
              </p>
            </div>
            <button
              onClick={handleSaveWali}
              disabled={isSaving}
              className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Menyimpan..." : "Simpan Catatan"}</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-800 font-bold border-b border-slate-200 uppercase">
                <tr>
                  <th className="py-3 px-3 text-center w-24">NIS</th>
                  <th className="py-3 px-3 w-48">Nama Lengkap Siswa</th>
                  <th className="py-3 px-3">Catatan Perkembangan Karakter &amp; Motivasi</th>
                  <th className="py-3 px-3 text-center w-40">Keputusan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {dataWali.map((row) => (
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
                        onChange={e => {
                          const val = e.target.value;
                          setDataWali(prev =>
                            prev.map(r => (r.nis === row.nis ? { ...r, catatan_wali: val } : r))
                          );
                        }}
                        placeholder="Ananda menunjukkan ketekunan dan kesopanan yang baik..."
                        className="w-full text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-white font-medium shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                      />
                    </td>
                    <td className="p-1.5 text-center">
                      <select
                        value={row.keputusan || "-"}
                        onChange={e => {
                          const val = e.target.value as any;
                          setDataWali(prev =>
                            prev.map(r => (r.nis === row.nis ? { ...r, keputusan: val } : r))
                          );
                        }}
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 shadow-xs focus:outline-none focus:border-emerald-600"
                      >
                        <option value="-">-</option>
                        <option value="Naik Kelas">Naik Kelas</option>
                        <option value="Tinggal Kelas">Tinggal Kelas</option>
                        <option value="Lulus">Lulus</option>
                        <option value="Tidak Lulus">Tidak Lulus</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: KOKURIKULER P5RA (KBC - PANCA CINTA KMA 1503/2025) */}
      {activeTab === "p5ra" && (
        <div className="card-retro p-5 space-y-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Heart className="w-5 h-5 text-red-600" />
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                  Kokurikuler P5RA Terintegrasi KBC (Kurikulum Berbasis Cinta)
                </h3>
              </div>
              <p className="text-xs text-slate-500 font-normal">
                Sesuai KMA Nomor 1503 Tahun 2025, dimensi projek berlandaskan <strong>Panca Cinta</strong>.
              </p>
            </div>
            <button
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
                {dataP5RA.map(row => (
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
                        onChange={e => {
                          const val = e.target.value;
                          setDataP5RA(prev =>
                            prev.map(p => (p.nis === row.nis ? { ...p, tema: val } : p))
                          );
                        }}
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-white shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                      />
                    </td>
                    <td className="p-1.5">
                      <select
                        value={row.dimensi}
                        onChange={e => {
                          const val = e.target.value as any;
                          setDataP5RA(prev =>
                            prev.map(p => (p.nis === row.nis ? { ...p, dimensi: val } : p))
                          );
                        }}
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-white font-semibold shadow-xs focus:outline-none focus:border-emerald-600"
                      >
                        <option value="Cinta Allah & Rasul">Cinta Allah & Rasul</option>
                        <option value="Cinta Ilmu">Cinta Ilmu</option>
                        <option value="Cinta Lingkungan">Cinta Lingkungan</option>
                        <option value="Cinta Sesama">Cinta Sesama</option>
                        <option value="Cinta Tanah Air">Cinta Tanah Air</option>
                      </select>
                    </td>
                    <td className="p-1.5 text-center">
                      <select
                        value={row.predikat}
                        onChange={e => {
                          const val = e.target.value as any;
                          setDataP5RA(prev =>
                            prev.map(p => (p.nis === row.nis ? { ...p, predikat: val } : p))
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
                        onChange={e => {
                          const val = e.target.value;
                          setDataP5RA(prev =>
                            prev.map(p => (p.nis === row.nis ? { ...p, deskripsi: val } : p))
                          );
                        }}
                        className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-white shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: EKSTRAKURIKULER (SELEKSI SISWA & EXCEL) */}
      {activeTab === "ekskul" && (
        <div className="card-retro p-5 space-y-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-3">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                Penilaian Kegiatan Ekstrakurikuler
              </h3>
              <p className="text-xs text-slate-500 font-normal">
                Centang siswa peserta ekskul. Siswa yang tidak dicentang otomatis tidak muncul di Rapor Cetak.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-800 uppercase">Ekstrakurikuler:</label>
              <select
                value={selectedEkskul}
                onChange={e => setSelectedEkskul(e.target.value)}
                className="text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-800 shadow-xs focus:border-emerald-500 focus:outline-none"
              >
                {allEkskul.map(e => (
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
