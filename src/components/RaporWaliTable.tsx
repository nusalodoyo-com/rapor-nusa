"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { RaporWaliItem } from "@/types";
import { getTingkatFromKelas } from "@/lib/grading";
import { Button, Badge, EmptyState } from "@/components/ui";
import {
  Save,
  Sparkles,
  CheckCircle2,
  Clock,
  Loader2,
  AlertTriangle,
  Users,
  ClipboardPaste,
} from "lucide-react";

export type RaporWaliTableMode = "all" | "absensi" | "catatan";
export type AutoSaveStatus =
  | "idle"
  | "dirty"
  | "local_saved"
  | "saving"
  | "saved"
  | "pending_sync"
  | "error";

export const CATATAN_WALI_TEMPLATES: { label: string; text: string }[] = [
  {
    label: "Berprestasi & Santun",
    text: "Alhamdulillah, ananda menunjukkan prestasi belajar yang sangat baik dan akhlak mulia. Pertahankan semangat belajar serta terus menjadi teladan bagi teman-teman.",
  },
  {
    label: "Berkembang Baik",
    text: "Ananda menunjukkan perkembangan positif dalam belajar dan ibadah. Terus tingkatkan ketekunan dan kemandirian agar meraih hasil yang lebih optimal.",
  },
  {
    label: "Tingkatkan Kedisiplinan",
    text: "Ananda memiliki potensi belajar yang baik. Perlu meningkatkan kedisiplinan kehadiran dan ketepatan pengumpulan tugas agar prestasi semakin meningkat.",
  },
  {
    label: "Perlu Pendampingan",
    text: "Ananda perlu pendampingan lebih intensif dalam belajar di rumah serta pembiasaan disiplin harian. Sinergi orang tua dan madrasah sangat diharapkan.",
  },
];

interface Props {
  initialData: RaporWaliItem[];
  onSave: (data: RaporWaliItem[]) => void;
  isSaving: boolean;
  semester?: string;
  kelas?: string;
  mode?: RaporWaliTableMode;
  onChangeData?: (data: RaporWaliItem[]) => void;
  onAutoSave?: (data: RaporWaliItem[]) => void;
  onRetrySync?: (data: RaporWaliItem[]) => void;
  onExportBackup?: (data: RaporWaliItem[]) => void;
  autoSaveStatus?: AutoSaveStatus;
  lastSavedAt?: string | null;
  syncErrorMessage?: string;
  onToast?: (
    tone: "success" | "info" | "warning" | "danger",
    title: string,
    description?: string
  ) => void;
}

function clampNonNegativeInt(raw: string): number {
  const cleaned = raw.replace(/[^\d-]/g, "");
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.floor(parsed);
}

export default function RaporWaliTable({
  initialData,
  onSave,
  isSaving,
  semester = "2",
  kelas = "",
  mode = "all",
  onChangeData,
  onAutoSave,
  onRetrySync,
  onExportBackup,
  autoSaveStatus = "idle",
  lastSavedAt = null,
  syncErrorMessage = "",
  onToast,
}: Props) {
  const [data, setData] = useState<RaporWaliItem[]>(initialData);
  const [focusedRowIdx, setFocusedRowIdx] = useState<number>(0);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFlushRef = useRef<RaporWaliItem[] | null>(null);
  const onAutoSaveRef = useRef(onAutoSave);
  onAutoSaveRef.current = onAutoSave;

  useEffect(() => {
    // Batalkan auto-save timer basi saat berganti kelas/semester agar tidak menimpa kelas baru
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    pendingFlushRef.current = null;
    setData(initialData);
  }, [initialData, kelas, semester]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      if (pendingFlushRef.current && onAutoSaveRef.current) {
        onAutoSaveRef.current(pendingFlushRef.current);
        pendingFlushRef.current = null;
      }
    };
  }, []);

  const isSemesterGenap = semester === "2";
  const tingkat = getTingkatFromKelas(kelas);
  const isTingkatAkhir = tingkat === 9 || tingkat === 12;

  const showAbsensi = mode === "all" || mode === "absensi";
  const showCatatan = mode === "all" || mode === "catatan";

  const commitChange = useCallback(
    (next: RaporWaliItem[]) => {
      setData(next);
      pendingFlushRef.current = next;
      onChangeData?.(next);
      if (onAutoSave) {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = setTimeout(() => {
          pendingFlushRef.current = null;
          onAutoSave(next);
        }, 9000);
      }
    },
    [onChangeData, onAutoSave]
  );

  const handleRowChange = <K extends keyof RaporWaliItem>(
    nis: string,
    field: K,
    val: RaporWaliItem[K]
  ) => {
    const next = data.map((row) =>
      row.nis === nis ? { ...row, [field]: val } : row
    );
    commitChange(next);
  };

  const focusCell = (rowIdx: number, colIdx: number) => {
    const clampedRow = Math.max(0, Math.min(data.length - 1, rowIdx));
    const el = tableRef.current?.querySelector<HTMLElement>(
      `[data-grid-row="${clampedRow}"][data-grid-col="${colIdx}"]`
    );
    if (el) {
      el.focus();
      if (el instanceof HTMLInputElement && el.type !== "checkbox") {
        el.select();
      }
      setFocusedRowIdx(clampedRow);
    }
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    rowIdx: number,
    colIdx: number,
    totalCols: number,
    isTextInput = false
  ) => {
    if (e.key === "Enter") {
      e.preventDefault();
      focusCell(e.shiftKey ? rowIdx - 1 : rowIdx + 1, colIdx);
    } else if (e.key === "ArrowDown") {
      if (e.currentTarget instanceof HTMLSelectElement) return;
      e.preventDefault();
      focusCell(rowIdx + 1, colIdx);
    } else if (e.key === "ArrowUp") {
      if (e.currentTarget instanceof HTMLSelectElement) return;
      e.preventDefault();
      focusCell(rowIdx - 1, colIdx);
    } else if (!isTextInput && e.key === "ArrowRight" && colIdx + 1 < totalCols) {
      e.preventDefault();
      focusCell(rowIdx, colIdx + 1);
    } else if (!isTextInput && e.key === "ArrowLeft" && colIdx > 0) {
      e.preventDefault();
      focusCell(rowIdx, colIdx - 1);
    }
  };

  // Excel paste support (multi-row / multi-column TSV)
  const handleGridPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    startRowIdx: number,
    startField: "sakit" | "izin" | "tanpa_keterangan" | "catatan_wali"
  ) => {
    const raw = e.clipboardData.getData("text");
    if (!raw || (!raw.includes("\t") && !raw.includes("\n"))) {
      return; // Biarkan tempel standar untuk 1 sel tunggal
    }
    e.preventDefault();

    const lines = raw
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter((line, idx, arr) => !(idx === arr.length - 1 && line === ""));

    if (lines.length === 0) return;

    const absensiCols: ("sakit" | "izin" | "tanpa_keterangan")[] = [
      "sakit",
      "izin",
      "tanpa_keterangan",
    ];
    const startColIndex =
      startField === "catatan_wali" ? -1 : absensiCols.indexOf(startField);

    const next = [...data];
    let updatedRows = 0;

    lines.forEach((line, rOffset) => {
      const targetRowIdx = startRowIdx + rOffset;
      if (targetRowIdx >= next.length) return;
      const cells = line.split("\t");
      const current = { ...next[targetRowIdx] };

      if (startField === "catatan_wali") {
        current.catatan_wali = (cells[0] ?? "").trim();
      } else if (startColIndex >= 0) {
        cells.forEach((cellVal, cOffset) => {
          const targetCol = absensiCols[startColIndex + cOffset];
          if (targetCol) {
            current[targetCol] = clampNonNegativeInt(cellVal);
          }
        });
      }

      next[targetRowIdx] = current;
      updatedRows++;
    });

    commitChange(next);
    onToast?.(
      "success",
      `Data tempel Excel diterapkan ke ${updatedRows} siswa`,
      "Perubahan disimpan otomatis dan siap dicek kembali."
    );
  };

  const applyTemplateToFocused = (templateText: string) => {
    if (data.length === 0) return;
    const idx = Math.max(0, Math.min(data.length - 1, focusedRowIdx));
    const target = data[idx];
    if (!target) return;
    const next = data.map((row, i) =>
      i === idx ? { ...row, catatan_wali: templateText } : row
    );
    commitChange(next);
    onToast?.(
      "info",
      `Template diterapkan untuk ${target.nama_siswa}`,
      "Anda dapat menyesuaikan kalimat catatan sesuai kebutuhan."
    );
  };

  const applyTemplateToEmpty = (templateText: string) => {
    let filled = 0;
    const next = data.map((row) => {
      if (!row.catatan_wali?.trim()) {
        filled++;
        return { ...row, catatan_wali: templateText };
      }
      return row;
    });
    if (filled === 0) {
      onToast?.(
        "info",
        "Semua catatan siswa sudah terisi",
        "Klik salah satu baris siswa terlebih dahulu untuk mengganti catatannya."
      );
      return;
    }
    commitChange(next);
    onToast?.(
      "success",
      `Template diterapkan ke ${filled} siswa yang masih kosong`,
      "Catatan yang sudah terisi sebelumnya tidak diubah."
    );
  };

  const handleSaveClick = () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    pendingFlushRef.current = null;
    onSave(data);
  };

  if (data.length === 0) {
    return (
      <EmptyState
        icon={<Users className="w-5 h-5" />}
        title={`Belum ada peserta didik di Kelas ${kelas || "-"}`}
        description="Pastikan daftar siswa sudah diimpor atau ditetapkan ke kelas ini oleh Admin Madrasah."
      />
    );
  }

  const totalCols =
    (showAbsensi ? 3 : 0) + (showCatatan ? (isSemesterGenap ? 2 : 1) : 0);

  const focusedStudent = data[focusedRowIdx];

  return (
    <div className="space-y-3">
      {/* Bar bantuan keyboard/tempel & indikator simpan otomatis */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--mcm-text-muted)]">
        <div className="inline-flex items-center gap-1.5 flex-wrap">
          <ClipboardPaste className="w-3.5 h-3.5 text-[var(--mcm-primary)] shrink-0" aria-hidden="true" />
          <span>
            Navigasi cepat: <kbd className="px-1.5 py-0.5 rounded bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] font-mono text-[11px]">Enter</kbd> /{" "}
            <kbd className="px-1.5 py-0.5 rounded bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] font-mono text-[11px]">Tab</kbd> /{" "}
            <kbd className="px-1.5 py-0.5 rounded bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] font-mono text-[11px]">Panah</kbd>{" "}
            &bull; Dukung tempel langsung dari Excel.
          </span>
        </div>

        <div className="shrink-0">
          {autoSaveStatus === "saving" || isSaving ? (
            <Badge
              tone="info"
              icon={<Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />}
            >
              Menyinkronkan ke server...
            </Badge>
          ) : autoSaveStatus === "saved" ? (
            <Badge
              tone="success"
              icon={<CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            >
              {lastSavedAt ? `Tersimpan di server (${lastSavedAt})` : "Tersimpan di server"}
            </Badge>
          ) : autoSaveStatus === "local_saved" || autoSaveStatus === "dirty" ? (
            <Badge
              tone="info"
              icon={<Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            >
              Draf lokal tersimpan &bull; Menunggu sinkron
            </Badge>
          ) : autoSaveStatus === "pending_sync" || autoSaveStatus === "error" ? (
            <Badge
              tone="warning"
              icon={<AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            >
              Menunggu Sinkron ke Server
            </Badge>
          ) : null}
        </div>
      </div>

      {(autoSaveStatus === "pending_sync" || autoSaveStatus === "error") && (
        <div
          role="alert"
          className="rounded-[var(--mcm-radius-md)] border border-[var(--mcm-warning-border)] bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-[12px]"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Menunggu Sinkron ke Server:</strong>{" "}
              {syncErrorMessage ? `${syncErrorMessage}. ` : ""}
              Perubahan tetap aman di draf lokal browser ini.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={() => (onRetrySync ? onRetrySync(data) : handleSaveClick())}
            >
              Kirim Ulang
            </Button>
            {onExportBackup && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onExportBackup(data)}
              >
                Ekspor Excel Cadangan
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Template Kalimat 1-Klik untuk Catatan Wali */}
      {showCatatan && (
        <div className="rounded-[var(--mcm-radius-md)] border border-[var(--mcm-cream-border)] bg-[var(--mcm-cream)] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--mcm-primary)]">
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Template Cepat Catatan Wali</span>
              {focusedStudent && (
                <span className="font-normal text-[var(--mcm-text-muted)]">
                  &bull; Target baris aktif: <strong className="text-[var(--mcm-text)]">{focusedStudent.nama_siswa}</strong>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => applyTemplateToEmpty(CATATAN_WALI_TEMPLATES[1].text)}
              className="min-h-[36px] px-2.5 text-[12px] font-semibold text-[var(--mcm-primary)] hover:underline rounded-[var(--mcm-radius-sm)]"
            >
              Isi semua yang kosong
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATATAN_WALI_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => applyTemplateToFocused(tpl.text)}
                title={tpl.text}
                className="min-h-[44px] sm:min-h-[36px] px-3 py-1 rounded-full text-[12px] font-medium bg-[var(--mcm-surface)] text-[var(--mcm-text)] border border-[var(--mcm-border)] hover:border-[var(--mcm-primary-border)] hover:bg-[var(--mcm-primary-soft)] hover:text-[var(--mcm-primary)] transition-colors"
              >
                + {tpl.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Tabel Sticky Header + Kolom Pertama */}
      <div
        role="region"
        aria-label={
          mode === "absensi"
            ? `Tabel absensi siswa Kelas ${kelas}`
            : mode === "catatan"
            ? `Tabel catatan wali Kelas ${kelas}`
            : `Tabel data wali Kelas ${kelas}`
        }
        tabIndex={0}
        className="w-full overflow-x-auto max-h-[60vh] overflow-y-auto rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] shadow-[var(--mcm-shadow-xs)] custom-scrollbar"
      >
        <table ref={tableRef} className="w-full text-[13px] text-left border-collapse">
          <thead>
            <tr className="bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
              <th
                scope="col"
                className="sticky top-0 left-0 z-20 bg-[var(--mcm-surface-muted)] py-3 px-3 font-semibold min-w-[170px] border-r border-[var(--mcm-border)] shadow-[1px_0_0_var(--mcm-border)]"
              >
                Nama Siswa
              </th>
              <th
                scope="col"
                className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 text-center w-24 font-semibold"
              >
                NIS
              </th>
              {showAbsensi && (
                <>
                  <th
                    scope="col"
                    className="sticky top-0 z-10 bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)] py-3 px-2 text-center w-24 font-semibold"
                  >
                    Sakit (S)
                  </th>
                  <th
                    scope="col"
                    className="sticky top-0 z-10 bg-[var(--mcm-info-bg)] text-[var(--mcm-info-text)] py-3 px-2 text-center w-24 font-semibold"
                  >
                    Izin (I)
                  </th>
                  <th
                    scope="col"
                    className="sticky top-0 z-10 bg-[var(--mcm-danger-bg)] text-[var(--mcm-danger-text)] py-3 px-2 text-center w-24 font-semibold"
                  >
                    Alpha (A)
                  </th>
                </>
              )}
              {showCatatan && (
                <>
                  <th
                    scope="col"
                    className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 min-w-[280px] font-semibold"
                  >
                    Catatan Wali Kelas
                  </th>
                  <th
                    scope="col"
                    className="sticky top-0 z-10 bg-[var(--mcm-surface-muted)] py-3 px-3 w-44 text-center font-semibold"
                  >
                    {isTingkatAkhir ? "Keputusan Kelulusan" : "Keputusan Kenaikan"}
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--mcm-border)] tabular-nums">
            {data.map((item, rowIdx) => {
              const isFocused = rowIdx === focusedRowIdx;
              let colCursor = 0;

              return (
                <tr
                  key={item.nis}
                  onClick={() => setFocusedRowIdx(rowIdx)}
                  className={`transition-colors ${
                    isFocused
                      ? "bg-[var(--mcm-primary-soft)]/40"
                      : "hover:bg-[var(--mcm-cream)]/60"
                  }`}
                >
                  <td
                    className={`sticky left-0 z-10 py-2.5 px-3 font-semibold text-[var(--mcm-text)] border-r border-[var(--mcm-border)] shadow-[1px_0_0_var(--mcm-border)] ${
                      isFocused
                        ? "bg-[var(--mcm-primary-soft)]"
                        : "bg-[var(--mcm-surface)]"
                    }`}
                  >
                    <div className="truncate max-w-[200px]" title={item.nama_siswa}>
                      {item.nama_siswa}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-[12px] text-[var(--mcm-text-muted)]">
                    {item.nis}
                  </td>

                  {showAbsensi && (() => {
                    const sCol = colCursor++;
                    const iCol = colCursor++;
                    const aCol = colCursor++;
                    return (
                      <>
                        <td className="p-1.5 text-center">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={`Sakit untuk ${item.nama_siswa}`}
                            placeholder="0"
                            data-grid-row={rowIdx}
                            data-grid-col={sCol}
                            value={item.sakit > 0 ? item.sakit : ""}
                            onFocus={() => setFocusedRowIdx(rowIdx)}
                            onKeyDown={(e) =>
                              handleCellKeyDown(e, rowIdx, sCol, totalCols, false)
                            }
                            onPaste={(e) => handleGridPaste(e, rowIdx, "sakit")}
                            onChange={(e) =>
                              handleRowChange(
                                item.nis,
                                "sakit",
                                clampNonNegativeInt(e.target.value)
                              )
                            }
                            className="w-16 min-h-[44px] sm:min-h-[38px] text-center font-semibold rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)] focus:ring-2 focus:ring-[#14532d]/20"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={`Izin untuk ${item.nama_siswa}`}
                            placeholder="0"
                            data-grid-row={rowIdx}
                            data-grid-col={iCol}
                            value={item.izin > 0 ? item.izin : ""}
                            onFocus={() => setFocusedRowIdx(rowIdx)}
                            onKeyDown={(e) =>
                              handleCellKeyDown(e, rowIdx, iCol, totalCols, false)
                            }
                            onPaste={(e) => handleGridPaste(e, rowIdx, "izin")}
                            onChange={(e) =>
                              handleRowChange(
                                item.nis,
                                "izin",
                                clampNonNegativeInt(e.target.value)
                              )
                            }
                            className="w-16 min-h-[44px] sm:min-h-[38px] text-center font-semibold rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)] focus:ring-2 focus:ring-[#14532d]/20"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={`Alpha untuk ${item.nama_siswa}`}
                            placeholder="0"
                            data-grid-row={rowIdx}
                            data-grid-col={aCol}
                            value={item.tanpa_keterangan > 0 ? item.tanpa_keterangan : ""}
                            onFocus={() => setFocusedRowIdx(rowIdx)}
                            onKeyDown={(e) =>
                              handleCellKeyDown(e, rowIdx, aCol, totalCols, false)
                            }
                            onPaste={(e) =>
                              handleGridPaste(e, rowIdx, "tanpa_keterangan")
                            }
                            onChange={(e) =>
                              handleRowChange(
                                item.nis,
                                "tanpa_keterangan",
                                clampNonNegativeInt(e.target.value)
                              )
                            }
                            className="w-16 min-h-[44px] sm:min-h-[38px] text-center font-semibold rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-danger-border)] bg-[var(--mcm-danger-bg)]/40 text-[var(--mcm-danger-text)] focus:outline-none focus:border-[var(--mcm-danger-text)] focus:ring-2 focus:ring-[#991b1b]/20"
                          />
                        </td>
                      </>
                    );
                  })()}

                  {showCatatan && (() => {
                    const catatanCol = colCursor++;
                    const kepCol = colCursor++;
                    return (
                      <>
                        <td className="p-1.5">
                          <input
                            type="text"
                            aria-label={`Catatan wali untuk ${item.nama_siswa}`}
                            data-grid-row={rowIdx}
                            data-grid-col={catatanCol}
                            value={item.catatan_wali || ""}
                            onFocus={() => setFocusedRowIdx(rowIdx)}
                            onKeyDown={(e) =>
                              handleCellKeyDown(e, rowIdx, catatanCol, totalCols, true)
                            }
                            onPaste={(e) => handleGridPaste(e, rowIdx, "catatan_wali")}
                            onChange={(e) =>
                              handleRowChange(item.nis, "catatan_wali", e.target.value)
                            }
                            placeholder="Tuliskan catatan perkembangan karakter & motivasi..."
                            className="w-full min-h-[44px] sm:min-h-[38px] text-[13px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] focus:outline-none focus:border-[var(--mcm-primary)] focus:ring-2 focus:ring-[#14532d]/20"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <select
                            disabled={!isSemesterGenap}
                            aria-label={`Keputusan untuk ${item.nama_siswa}`}
                            data-grid-row={rowIdx}
                            data-grid-col={kepCol}
                            value={isSemesterGenap ? item.keputusan || "-" : "-"}
                            onFocus={() => setFocusedRowIdx(rowIdx)}
                            onKeyDown={(e) =>
                              handleCellKeyDown(e, rowIdx, kepCol, totalCols, false)
                            }
                            onChange={(e) =>
                              handleRowChange(
                                item.nis,
                                "keputusan",
                                e.target.value as RaporWaliItem["keputusan"]
                              )
                            }
                            title={
                              isSemesterGenap
                                ? "Pilih keputusan akhir tahun"
                                : "Keputusan kenaikan/kelulusan hanya aktif di Semester Genap (2)"
                            }
                            className="w-full min-h-[44px] sm:min-h-[38px] text-[13px] px-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] font-semibold text-[var(--mcm-text)] disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:border-[var(--mcm-primary)]"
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
                      </>
                    );
                  })()}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Ringkas + Tombol Simpan Manual */}
      <div className="rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] px-4 py-3 flex flex-wrap justify-between items-center gap-3">
        <span className="text-[13px] text-[var(--mcm-text-secondary)] tabular-nums">
          Total Peserta Didik: <strong className="text-[var(--mcm-text)]">{data.length}</strong> siswa
        </span>
        <Button
          variant="primary"
          size="md"
          onClick={handleSaveClick}
          loading={isSaving}
          leftIcon={<Save className="w-4 h-4" />}
        >
          {mode === "absensi"
            ? "Simpan Absensi"
            : mode === "catatan"
            ? "Simpan Catatan Wali"
            : "Simpan Data Wali"}
        </Button>
      </div>
    </div>
  );
}
