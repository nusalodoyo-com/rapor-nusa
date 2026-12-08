"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  History,
  RotateCcw,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Lock
} from "lucide-react";
import { NilaiMapelItem, MadrasahId } from "@/types";
import {
  getImportHistory,
  rollbackImport,
  ImportHistoryRecord
} from "@/lib/excel/importEngine";

interface RiwayatImporModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRestore: (restoredData: NilaiMapelItem[], message: string) => boolean | void;
  madrasahId: MadrasahId;
  kodeMapel: string;
  namaMapel: string;
  kelas: string;
  tahun: string;
  semester: string;
  isLocked?: boolean;
}

export default function RiwayatImporModal({
  isOpen,
  onClose,
  onRestore,
  madrasahId,
  kodeMapel,
  namaMapel,
  kelas,
  tahun,
  semester,
  isLocked = false,
}: RiwayatImporModalProps) {
  const [historyList, setHistoryList] = useState<ImportHistoryRecord[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<ImportHistoryRecord | null>(null);
  const [isConfirmingUndo, setIsConfirmingUndo] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadHistory();
      setSelectedRecord(null);
      setIsConfirmingUndo(false);
      setActionMsg(null);
    }
  }, [isOpen, madrasahId, kodeMapel, kelas, tahun, semester]);

  const loadHistory = () => {
    const list = getImportHistory(madrasahId, kodeMapel, kelas, tahun, semester);
    setHistoryList(list);
  };

  if (!isOpen) return null;

  const handleExecuteRollback = (record: ImportHistoryRecord) => {
    if (isLocked) {
      alert("Tidak dapat mengurungkan impor: Nilai kelas ini sudah terkunci / terkirim ke wali kelas.");
      return;
    }

    const res = rollbackImport(madrasahId, kodeMapel, kelas, record.id, tahun, semester, isLocked);
    if (res.success && res.restoredData) {
      const restored = onRestore(res.restoredData, res.message);
      if (restored === false) {
        return;
      }
      loadHistory();
      setIsConfirmingUndo(false);
      setSelectedRecord(null);
      setActionMsg(res.message);
    } else {
      alert("Gagal mengurungkan impor: " + res.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden text-slate-800">
        
        {/* Header Modal */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Riwayat Impor & Fitur Urungkan (Undo)
              </h3>
              <p className="text-xs sm:text-sm text-slate-500">
                {namaMapel} • Kelas {kelas} • {tahun} (Sem. {semester})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {isLocked && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Nilai kelas ini sedang <strong>terkunci / terkirim</strong> ke Wali Kelas. Fitur Urungkan (Undo) dinonaktifkan sampai kunci dibuka.
              </span>
            </div>
          )}

          {actionMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionMsg}</span>
            </div>
          )}

          {/* Konfirmasi Undo */}
          {isConfirmingUndo && selectedRecord && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3 animate-fade-in">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-amber-900 space-y-1">
                  <p className="font-bold">Konfirmasi Urungkan Impor:</p>
                  <p className="leading-relaxed">
                    Apakah Anda yakin ingin membatalkan hasil impor file{" "}
                    <strong>&quot;{selectedRecord.fileName}&quot;</strong>? Seluruh nilai akan dikembalikan ke kondisi tepat sebelum file ini diunggah.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsConfirmingUndo(false)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => handleExecuteRollback(selectedRecord)}
                  className="px-3 py-1.5 text-xs font-bold rounded-lg bg-rose-600 text-white hover:bg-rose-700 flex items-center gap-1.5 shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ya, Kembalikan Nilai Lama</span>
                </button>
              </div>
            </div>
          )}

          {/* Daftar Riwayat */}
          {historyList.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <History className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">Belum Ada Riwayat Impor</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Setiap kali Anda mengunggah berkas Excel nilai, sistem akan otomatis mencatat snapshot cadangan di sini.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 font-medium">
                Menyimpan hingga 5 sesi impor terakhir untuk kelas ini:
              </p>

              {historyList.map(item => {
                const dateStr = new Date(item.timestamp).toLocaleString("id-ID", {
                  dateStyle: "medium",
                  timeStyle: "short",
                });

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                      item.isUndone
                        ? "bg-slate-50 border-slate-200 opacity-60"
                        : "bg-white border-slate-200 hover:border-emerald-300 hover:shadow-xs"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        item.isUndone ? "bg-slate-200 text-slate-500" : "bg-emerald-50 text-emerald-700"
                      }`}>
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            {item.fileName}
                          </span>
                          {item.isUndone ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-700">
                              Sudah Diurungkan
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                              Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{item.summaryText}</p>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 pt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>{dateStr}</span>
                        </div>
                      </div>
                    </div>

                    {!item.isUndone && (
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => {
                          if (isLocked) return;
                          setSelectedRecord(item);
                          setIsConfirmingUndo(true);
                        }}
                        className="w-full sm:w-auto px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:border-rose-400 hover:text-rose-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-xs flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Urungkan (Undo)</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-slate-200/80 text-slate-700 hover:bg-slate-300 transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
