"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
  History,
  ShieldCheck,
  AlertCircle,
  BookOpen,
  ChevronDown,
} from "lucide-react";
import { NilaiMapelItem, BobotNilai, MadrasahId } from "@/types";
import TemplateGuideVisual from "./TemplateGuideVisual";
import { parseExcelUpload } from "@/lib/excel/excelHandler";
import { saveRdmIdsToServer } from "@/lib/storage";
import {
  computeImportDiff,
  applyImportDiff,
  saveImportSnapshot,
  ImportDiffReport,
} from "@/lib/excel/importEngine";

interface ImportNilaiModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (mergedData: NilaiMapelItem[], message: string) => boolean | void;
  existingData: NilaiMapelItem[];
  madrasahId: MadrasahId;
  kodeMapel: string;
  namaMapel: string;
  kelas: string;
  tahun: string;
  semester: string;
  bobot?: BobotNilai;
  isLocked?: boolean;
  onOpenHistory?: () => void;
  onDownloadTemplate?: () => void;
}

type PreviewTab = "all" | "conflict" | "new" | "delete" | "invalid" | "same" | "unmatched";

export default function ImportNilaiModal({
  isOpen,
  onClose,
  onSave,
  existingData,
  madrasahId,
  kodeMapel,
  namaMapel,
  kelas,
  tahun,
  semester,
  bobot,
  isLocked = false,
  onOpenHistory,
  onDownloadTemplate,
}: ImportNilaiModalProps) {
  const [step, setStep] = useState<"upload" | "preview" | "success">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [diffReport, setDiffReport] = useState<ImportDiffReport | null>(null);
  const [incomingMaterials, setIncomingMaterials] = useState<any>(null);
  const [resolutions, setResolutions] = useState<Record<string, "use_new" | "use_old" | "delete" | "skip">>({});
  const [activeTab, setActiveTab] = useState<PreviewTab>("all");
  const [appliedCount, setAppliedCount] = useState(0);
  const [showTemplateGuide, setShowTemplateGuide] = useState(false);

  // Reset seluruh state saat modal dibuka/ditutup atau konteks kelas/mapel/periode berubah
  useEffect(() => {
    setStep("upload");
    setFile(null);
    setLoading(false);
    setErrorMsg(null);
    setParseWarnings([]);
    setDiffReport(null);
    setIncomingMaterials(null);
    setResolutions({});
    setActiveTab("all");
    setAppliedCount(0);
  }, [isOpen, madrasahId, kodeMapel, kelas, tahun, semester]);

  if (!isOpen) return null;

  // Handle Drag & Drop / File Selection
  const handleFileChange = async (selectedFile: File) => {
    if (!selectedFile) return;
    setFile(selectedFile);
    setErrorMsg(null);
    setParseWarnings([]);
    setLoading(true);

    try {
      const res = await parseExcelUpload(selectedFile, "mapel", madrasahId);
      const parsedRows = res.dataMapel || [];
      if (res.discoveredRdmIds && Object.keys(res.discoveredRdmIds).length > 0) {
        void saveRdmIdsToServer(madrasahId, res.discoveredRdmIds);
      }

      if (parsedRows.length === 0) {
        throw new Error("File Excel tidak memuat baris data siswa yang valid.");
      }

      if (res.warnings && res.warnings.length > 0) {
        setParseWarnings(res.warnings);
      }

      // Simpan materi jika terdeteksi di template (termasuk PH 5 & PH 6)
      if (res.materis) {
        setIncomingMaterials({
          materi_1: res.materis[0] || undefined,
          materi_2: res.materis[1] || undefined,
          materi_3: res.materis[2] || undefined,
          materi_4: res.materis[3] || undefined,
          materi_5: res.materis[4] || undefined,
          materi_6: res.materis[5] || undefined,
        });
      } else {
        setIncomingMaterials(null);
      }

      // Hitung perbandingan per sel (Diff)
      const report = computeImportDiff(existingData, parsedRows, {
        fileName: selectedFile.name,
        isLocked,
      });

      setDiffReport(report);

      // Inisialisasi resolusi: Konflik default ke 'use_old' (aman), yang lain sesuai tindakan
      const initRes: Record<string, "use_new" | "use_old" | "delete" | "skip"> = {};
      report.cellDiffs.forEach(d => {
        initRes[d.id] = d.resolution;
      });
      setResolutions(initRes);

      // Otomatis buka tab prioritas bila ada konflik / invalid / hapus / unmatched
      if (report.summary.conflictCount > 0) {
        setActiveTab("conflict");
      } else if (report.summary.invalidCount > 0) {
        setActiveTab("invalid");
      } else if (report.summary.deleteCount > 0) {
        setActiveTab("delete");
      } else if (report.summary.unmatchedRowsCount > 0) {
        setActiveTab("unmatched");
      } else {
        setActiveTab("all");
      }

      setStep("preview");
    } catch (err: any) {
      setErrorMsg(err.message || "Gagal memproses file Excel.");
    } finally {
      setLoading(false);
    }
  };

  // Bulk Resolution Handlers
  const handleResolveAllConflicts = (choice: "use_new" | "use_old") => {
    if (!diffReport) return;
    setResolutions(prev => {
      const updated = { ...prev };
      diffReport.cellDiffs.forEach(d => {
        if (d.action === "CONFLICT") {
          updated[d.id] = choice;
        }
      });
      return updated;
    });
  };

  // Single cell resolution toggle (untuk CONFLICT & DELETE)
  const handleToggleCellResolution = (cellId: string, choice: "use_new" | "use_old" | "delete" | "skip") => {
    setResolutions(prev => ({
      ...prev,
      [cellId]: choice,
    }));
  };

  // Commit and Apply Merge
  const handleApplyCommit = () => {
    if (!diffReport) return;
    if (isLocked) {
      alert("Tidak dapat menyimpan: Status nilai kelas ini sudah terkunci / terkirim ke wali kelas.");
      return;
    }

    try {
      const { mergedData, appliedCount: count } = applyImportDiff(
        existingData,
        diffReport,
        resolutions,
        bobot,
        incomingMaterials
      );

      const saveResult = onSave(
        mergedData,
        `Berhasil menerapkan ${count} perubahan nilai dari ${diffReport.fileName}!`
      );
      if (saveResult === false) {
        return;
      }

      // Simpan snapshot untuk riwayat & fitur Undo (terisolasi per tahun & semester)
      const summaryText = `Impor ${count} perubahan nilai dari ${diffReport.fileName}`;
      saveImportSnapshot(
        madrasahId,
        kodeMapel,
        kelas,
        tahun,
        semester,
        diffReport.fileName,
        existingData,
        mergedData,
        summaryText
      );

      setAppliedCount(count);
      setStep("success");
    } catch (err: any) {
      alert("Gagal menerapkan impor nilai: " + err.message);
    }
  };

  // Filtered diff list
  const filteredDiffs = (diffReport?.cellDiffs || []).filter(d => {
    if (activeTab === "all") return true;
    if (activeTab === "conflict") return d.action === "CONFLICT";
    if (activeTab === "new") return d.action === "NEW";
    if (activeTab === "delete") return d.action === "DELETE";
    if (activeTab === "invalid") return d.action === "INVALID";
    if (activeTab === "same") return d.action === "SAME";
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800">
        
        {/* Header Modal */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Impor Nilai Inkremental Excel
                </h3>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Merge Aman
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500">
                {namaMapel} &bull; Kelas {kelas} &bull; {semester === "1" ? "Gasal" : "Genap"} {tahun}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">

          {/* STEP 1: UPLOAD FILE */}
          {step === "upload" && (
            <div className="space-y-6">
              {/* Alert Penenang */}
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-emerald-900 space-y-1">
                  <p className="font-semibold">Keamanan Nilai Terjamin:</p>
                  <p className="text-emerald-800 leading-relaxed">
                    Sistem menggunakan metode penggabungan per-sel (merge). Nilai yang sudah ada sebelumnya
                    <strong> tidak akan terhapus</strong> oleh sel kosong. Jika terdapat perbedaan nilai lama dan baru, Anda akan diminta persetujuan terlebih dahulu.
                  </p>
                </div>
              </div>

              {isLocked && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-amber-900">
                    <p className="font-semibold">Nilai Terkunci</p>
                    <p className="text-amber-800">
                      Nilai kelas ini telah dikirim ke wali kelas. Anda hanya dapat melihat pratinjau, namun tidak dapat menyimpan perubahan baru.
                    </p>
                  </div>
                </div>
              )}

              {/* Tombol & Panel Lipat Pedoman Visual Pengisian Template (SVG Animasi) */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowTemplateGuide(prev => !prev)}
                  aria-expanded={showTemplateGuide}
                  className="w-full px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-950 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-left">
                    <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span>
                      Pedoman &amp; Contoh Pengisian Template Excel (Visual Benar vs Salah)
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-emerald-700 shrink-0 transition-transform duration-200 ${
                      showTemplateGuide ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {showTemplateGuide && <TemplateGuideVisual />}
              </div>

              {/* Area Drag & Drop */}
              <label
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) handleFileChange(e.dataTransfer.files[0]);
                }}
                className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center flex flex-col items-center justify-center cursor-pointer transition-all ${
                  loading
                    ? "border-slate-300 bg-slate-50 cursor-not-allowed opacity-60"
                    : "border-emerald-300 hover:border-emerald-500 bg-emerald-50/20 hover:bg-emerald-50/40"
                }`}
              >
                <input
                  type="file"
                  accept=".xlsx"
                  disabled={loading}
                  onChange={e => {
                    const selected = e.target.files?.[0];
                    e.target.value = "";
                    if (selected) handleFileChange(selected);
                  }}
                  className="hidden"
                />

                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3 shadow-xs">
                  <Upload className="w-7 h-7" />
                </div>
                <h4 className="text-base font-bold text-slate-800 mb-1">
                  Pilih atau Tarik File Excel ke Sini
                </h4>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md">
                  Mendukung template resmi Rapor Nusa (PH 1–6), template RDM Sumatif (SUM 1–15), RDM PTS/STS, dan RDM SAS/PAS (.xlsx).
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <span className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-emerald-700 shadow-xs hover:border-emerald-300">
                    Telusuri Berkas Komputer
                  </span>
                  {onDownloadTemplate && (
                    <button
                      type="button"
                      onClick={e => {
                        e.preventDefault();
                        e.stopPropagation();
                        onDownloadTemplate();
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Unduh Template Excel</span>
                    </button>
                  )}
                </div>
              </label>

              {/* Error Message */}
              {errorMsg && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Bantuan Siklus & Token Hapus */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <p className="font-semibold text-slate-800 mb-1">💡 Pengisian Berkala (Inkremental):</p>
                  <p className="leading-relaxed">
                    Anda bisa mengunggah Materi 1 hari ini, lalu mengunggah file baru berisi Materi 2 minggu depan. Semua nilai akan otomatis terakumulasi.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-800 mb-1">🗑️ Cara Menghapus Nilai:</p>
                  <p className="leading-relaxed">
                    Ketik kata <code className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-rose-600 font-semibold">HAPUS</code> atau <code className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-rose-600 font-semibold">[KOSONGKAN]</code> di sel Excel jika ingin mengosongkan nilai yang pernah diisi.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: PRATINJAU DIFF & PENYELESAIAN KONFLIK */}
          {step === "preview" && diffReport && (
            <div className="space-y-5">
              {/* Peringatan Parsing (mis. sheet PH 5..15 berisi data) */}
              {parseWarnings.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Catatan Pembacaan Berkas ({file?.name}):</span>
                  </div>
                  {parseWarnings.map((w, i) => (
                    <p key={i} className="leading-relaxed pl-5">• {w}</p>
                  ))}
                </div>
              )}

              {/* Kartu Metrik Ringkasan Lengkap (termasuk Hapus & Invalid) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center">
                <button
                  type="button"
                  onClick={() => setActiveTab("new")}
                  className={`p-2.5 rounded-xl border transition-all ${
                    activeTab === "new"
                      ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-base font-bold text-emerald-700">
                    ✚ {diffReport.summary.newCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 mt-0.5">Nilai Baru</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("conflict")}
                  className={`p-2.5 rounded-xl border transition-all ${
                    activeTab === "conflict"
                      ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-base font-bold text-amber-700">
                    ⚠ {diffReport.summary.conflictCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 mt-0.5">Konflik</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("delete")}
                  className={`p-2.5 rounded-xl border transition-all ${
                    activeTab === "delete"
                      ? "bg-rose-50 border-rose-400 ring-2 ring-rose-200"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-base font-bold text-rose-700">
                    🗑 {diffReport.summary.deleteCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 mt-0.5">Hapus</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("invalid")}
                  className={`p-2.5 rounded-xl border transition-all ${
                    activeTab === "invalid"
                      ? "bg-red-50 border-red-400 ring-2 ring-red-200"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-base font-bold text-red-700">
                    ! {diffReport.summary.invalidCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 mt-0.5">Invalid</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("same")}
                  className={`p-2.5 rounded-xl border transition-all ${
                    activeTab === "same"
                      ? "bg-slate-100 border-slate-400 ring-2 ring-slate-200"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-base font-bold text-slate-600">
                    = {diffReport.summary.sameCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 mt-0.5">Sama</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("unmatched")}
                  className={`p-2.5 rounded-xl border transition-all ${
                    activeTab === "unmatched"
                      ? "bg-rose-50 border-rose-400 ring-2 ring-rose-200"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-base font-bold text-rose-700">
                    ✖ {diffReport.summary.unmatchedRowsCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 mt-0.5">Tak Cocok</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className={`p-2.5 rounded-xl border transition-all ${
                    activeTab === "all"
                      ? "bg-blue-50 border-blue-400 ring-2 ring-blue-200"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-base font-bold text-blue-700">
                    {diffReport.cellDiffs.length}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 mt-0.5">Semua</div>
                </button>
              </div>

              {/* Bar Tindakan Konflik Massal (Hanya jika ada konflik) */}
              {diffReport.summary.conflictCount > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Ditemukan <strong>{diffReport.summary.conflictCount} perbedaan nilai lama vs file baru</strong>.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => handleResolveAllConflicts("use_old")}
                      className="flex-1 sm:flex-none px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 transition-colors shadow-xs"
                    >
                      Pertahankan Semua Nilai Lama
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveAllConflicts("use_new")}
                      className="flex-1 sm:flex-none px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs"
                    >
                      Gunakan Semua Nilai Baru
                    </button>
                  </div>
                </div>
              )}

              {/* TAB KONTEN: Baris Bermasalah */}
              {activeTab === "unmatched" ? (
                <div className="space-y-3">
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-900">
                    <p className="font-semibold mb-0.5">Daftar Baris Tidak Dikenal di File Excel:</p>
                    <p className="text-rose-800">
                      Baris berikut tidak cocok dengan siswa kelas {kelas}. Data ini <strong>tidak akan dimasukkan</strong> dan tidak akan merusak data siswa lain.
                    </p>
                  </div>

                  {diffReport.unmatchedRows.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-xs">
                      Tidak ada baris bermasalah. Semua siswa cocok dengan database!
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                          <tr>
                            <th className="py-2.5 px-3">No. Baris</th>
                            <th className="py-2.5 px-3">NIS di File</th>
                            <th className="py-2.5 px-3">Nama di File</th>
                            <th className="py-2.5 px-3">Alasan Masalah</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {diffReport.unmatchedRows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-rose-50/30">
                              <td className="py-2.5 px-3 font-mono font-medium text-slate-500">#{row.rowNumber}</td>
                              <td className="py-2.5 px-3 font-mono">{row.rawNis || "-"}</td>
                              <td className="py-2.5 px-3 font-semibold text-slate-800">{row.rawNama || "(Kosong)"}</td>
                              <td className="py-2.5 px-3 text-rose-700 font-medium">{row.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                /* TAB KONTEN: Tabel Perbandingan Sel (Diff) */
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                    <span>Menampilkan {filteredDiffs.length} komponen nilai</span>
                    <span className="italic">* Nilai kosong di file Excel otomatis diabaikan & nilai lama dipertahankan</span>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs max-h-[42vh] overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-700 font-semibold z-10">
                        <tr>
                          <th className="py-2.5 px-3">Nama Siswa</th>
                          <th className="py-2.5 px-3">Komponen</th>
                          <th className="py-2.5 px-3 text-center">Nilai Lama</th>
                          <th className="py-2.5 px-3 text-center">Nilai di File</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                          <th className="py-2.5 px-3 text-center">Keputusan Anda</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredDiffs.map(diff => {
                          const currentRes = resolutions[diff.id] || diff.resolution;
                          const isConflict = diff.action === "CONFLICT";

                          return (
                            <tr
                              key={diff.id}
                              className={`transition-colors ${
                                isConflict
                                  ? "bg-amber-50/40 hover:bg-amber-50/70"
                                  : diff.action === "NEW"
                                  ? "bg-emerald-50/20 hover:bg-emerald-50/40"
                                  : diff.action === "DELETE"
                                  ? "bg-rose-50/20 hover:bg-rose-50/40"
                                  : "hover:bg-slate-50/60"
                              }`}
                            >
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-800">{diff.namaSiswa}</div>
                                <div className="text-[11px] text-slate-400 font-mono">{diff.nis}</div>
                              </td>

                              <td className="py-2.5 px-3 font-medium text-slate-700">
                                {diff.fieldLabel}
                              </td>

                              {/* Nilai Lama */}
                              <td className="py-2.5 px-3 text-center font-mono font-medium">
                                {diff.oldValue !== null && diff.oldValue !== undefined && diff.oldValue !== "" && (diff.oldValue !== 0 || diff.action === "SAME") ? (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                    {diff.oldValue}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic text-[11px]">Belum diisi</span>
                                )}
                              </td>

                              {/* Nilai Baru */}
                              <td className="py-2.5 px-3 text-center font-mono font-bold">
                                {diff.action === "DELETE" ? (
                                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[11px]">
                                    HAPUS
                                  </span>
                                ) : diff.action === "INVALID" ? (
                                  <div className="flex flex-col items-center gap-0.5">
                                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[11px]" title={diff.errorMessage}>
                                      {diff.newValue} (Invalid)
                                    </span>
                                    {diff.errorMessage && (
                                      <span className="text-[10px] font-normal text-rose-600 font-sans">
                                        {diff.errorMessage}
                                      </span>
                                    )}
                                  </div>
                                ) : diff.newValue !== null && diff.newValue !== undefined ? (
                                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                    {diff.newValue}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic text-[11px]">-</span>
                                )}
                              </td>

                              {/* Status Badge */}
                              <td className="py-2.5 px-3 text-center">
                                {diff.action === "NEW" && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    ✚ Baru
                                  </span>
                                )}
                                {diff.action === "CONFLICT" && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                    ⚠ Beda
                                  </span>
                                )}
                                {diff.action === "SAME" && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600">
                                    = Sama
                                  </span>
                                )}
                                {diff.action === "DELETE" && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                    🗑 Hapus
                                  </span>
                                )}
                                {diff.action === "INVALID" && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                                    ✖ Gagal
                                  </span>
                                )}
                              </td>

                              {/* Pilihan Resolusi */}
                              <td className="py-2.5 px-3 text-center">
                                {isConflict ? (
                                  <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-white text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleCellResolution(diff.id, "use_old")}
                                      className={`px-2 py-1 rounded font-medium transition-colors ${
                                        currentRes === "use_old"
                                          ? "bg-amber-600 text-white"
                                          : "text-slate-600 hover:text-slate-900"
                                      }`}
                                    >
                                      Lama ({diff.oldValue})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleCellResolution(diff.id, "use_new")}
                                      className={`px-2 py-1 rounded font-medium transition-colors ${
                                        currentRes === "use_new"
                                          ? "bg-emerald-600 text-white"
                                          : "text-slate-600 hover:text-slate-900"
                                      }`}
                                    >
                                      Baru ({diff.newValue})
                                    </button>
                                  </div>
                                ) : diff.action === "NEW" ? (
                                  <span className="text-[11px] text-emerald-700 font-semibold">
                                    Akan Ditambahkan
                                  </span>
                                ) : diff.action === "DELETE" ? (
                                  <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-white text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleCellResolution(diff.id, "use_old")}
                                      className={`px-2 py-1 rounded font-medium transition-colors ${
                                        currentRes === "use_old" || currentRes === "skip"
                                          ? "bg-amber-600 text-white"
                                          : "text-slate-600 hover:text-slate-900"
                                      }`}
                                    >
                                      Pertahankan
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleCellResolution(diff.id, "delete")}
                                      className={`px-2 py-1 rounded font-medium transition-colors ${
                                        currentRes === "delete"
                                          ? "bg-rose-600 text-white"
                                          : "text-slate-600 hover:text-slate-900"
                                      }`}
                                    >
                                      Hapus
                                    </button>
                                  </div>
                                ) : diff.action === "INVALID" ? (
                                  <span className="text-[11px] text-rose-600 font-semibold">
                                    Ditolak (Dilewati)
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-slate-400">
                                    Dilewati
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: SUKSES & OPSI UNDO */}
          {step === "success" && (
            <div className="py-8 text-center space-y-5 animate-scale-up">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg sm:text-xl font-bold text-slate-900">
                  Impor Nilai Berhasil Diterapkan!
                </h4>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  Sebanyak <strong>{appliedCount} nilai</strong> berhasil diperbarui dan disimpan secara aman. Nilai lama yang tidak disentuh tetap utuh.
                </p>
              </div>

              {/* Box Info Snapshot Riwayat & Tombol Undo */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl max-w-lg mx-auto text-xs sm:text-sm text-slate-700 space-y-3">
                <div className="flex items-center justify-center gap-2 font-medium text-slate-800">
                  <History className="w-4 h-4 text-emerald-600" />
                  <span>Snapshot cadangan tersimpan di riwayat impor.</span>
                </div>
                <p className="text-slate-500 text-xs">
                  Bila Anda merasa salah memilih berkas atau ingin membatalkan, Anda dapat langsung mengurungkan impor ini.
                </p>
                {onOpenHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenHistory();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Buka Riwayat & Urungkan Impor Sesi Ini</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/70">
          {step === "upload" && (
            <>
              {onOpenHistory ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenHistory();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
                >
                  <History className="w-4 h-4" />
                  <span>Lihat Riwayat & Undo</span>
                </button>
              ) : <div />}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                Batal
              </button>
            </>
          )}

          {step === "preview" && (
            <>
              <button
                type="button"
                onClick={() => setStep("upload")}
                className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                Pilih File Lain
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl text-slate-600 hover:bg-slate-200/60 transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={handleApplyCommit}
                  className="px-5 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-colors flex items-center gap-1.5"
                >
                  <span>Terapkan & Simpan Nilai</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}

          {step === "success" && (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs transition-colors"
              >
                Selesai & Kembali ke Tabel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
