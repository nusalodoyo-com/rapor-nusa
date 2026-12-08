"use client";

import React, { useState, useEffect } from "react";
import { BobotNilai, MadrasahId } from "@/types";
import {
  Sliders,
  X,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  BookOpen,
  Layers,
  HelpCircle,
  RotateCcw,
} from "lucide-react";
import HelpTooltip from "@/components/ui/HelpTooltip";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  bobot: BobotNilai;
  onSave: (
    updatedBobot: BobotNilai,
    applyToAllClasses: boolean,
    selectedClasses: string[]
  ) => void;
  madrasahId: MadrasahId;
  kodeMapel: string;
  namaMapel: string;
  currentKelas: string;
  allKelas?: string[];
  tahun?: string;
  semester?: string;
  readOnly?: boolean;
}

interface PresetOption {
  id: string;
  title: string;
  description: string;
  formatif: number;
  sts: number;
  sas: number;
  badge?: string;
}

const PRESETS: PresetOption[] = [
  {
    id: "rdm_standard",
    title: "Standar RDM Kemenag",
    description: "Format resmi aplikasi RDM Kemenag RI",
    formatif: 50,
    sts: 25,
    sas: 25,
    badge: "Rekomendasi",
  },
  {
    id: "fokus_formatif",
    title: "Prioritas Formatif (Kurikulum Merdeka)",
    description: "Penekanan pada asesmen proses & portofolio harian",
    formatif: 60,
    sts: 20,
    sas: 20,
    badge: "Kurikulum Merdeka",
  },
  {
    id: "berimbang",
    title: "Proporsional Berimbang",
    description: "Distribusi evaluasi merata formatif dan sumatif",
    formatif: 40,
    sts: 30,
    sas: 30,
  },
];

export default function KelolaBobotModal({
  isOpen,
  onClose,
  bobot: initialBobot,
  onSave,
  madrasahId,
  kodeMapel,
  namaMapel,
  currentKelas,
  allKelas = [],
  tahun,
  semester,
  readOnly = false,
}: Props) {
  const [formatif, setFormatif] = useState<number>(initialBobot.bobot_formatif ?? 50);
  const [sts, setSts] = useState<number>(initialBobot.bobot_sts ?? 25);
  const [sas, setSas] = useState<number>(initialBobot.bobot_sas ?? 25);

  const [applyToMultiple, setApplyToMultiple] = useState(false);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([currentKelas]);

  // Sinkronkan state saat modal dibuka atau bobot berubah (dukung 0% lewat ??)
  useEffect(() => {
    if (isOpen) {
      setFormatif(initialBobot.bobot_formatif ?? 50);
      setSts(initialBobot.bobot_sts ?? 25);
      setSas(initialBobot.bobot_sas ?? 25);
      setSelectedClasses([currentKelas]);
      setApplyToMultiple(false);
    }
  }, [isOpen, initialBobot, currentKelas]);

  if (!isOpen) return null;

  const total = Number(formatif) + Number(sts) + Number(sas);
  const isValid = total === 100;

  const handleApplyPreset = (preset: PresetOption) => {
    setFormatif(preset.formatif);
    setSts(preset.sts);
    setSas(preset.sas);
  };

  const handleToggleClass = (k: string) => {
    if (selectedClasses.includes(k)) {
      if (selectedClasses.length > 1) {
        setSelectedClasses(selectedClasses.filter(c => c !== k));
      }
    } else {
      setSelectedClasses([...selectedClasses, k]);
    }
  };

  const handleSelectAllClasses = () => {
    if (selectedClasses.length === allKelas.length) {
      setSelectedClasses([currentKelas]);
    } else {
      setSelectedClasses([...allKelas]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || readOnly) return;

    const updated: BobotNilai = {
      ...initialBobot,
      madrasah_id: madrasahId,
      kode_mapel: kodeMapel,
      kelas: currentKelas,
      tahun_ajaran: tahun || initialBobot.tahun_ajaran,
      semester: semester || initialBobot.semester,
      bobot_formatif: Number(formatif),
      bobot_sts: Number(sts),
      bobot_sas: Number(sas),
    };

    onSave(updated, applyToMultiple, selectedClasses);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div className="relative bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-150 z-10 text-slate-800">
        {/* Header Modal */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-emerald-50/80 to-teal-50/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                  Atur Bobot Penilaian
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Kelas {currentKelas}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium truncate max-w-xs sm:max-w-md">
                {namaMapel || kodeMapel} &bull; {madrasahId === "mts" ? "MTs Ma'arif NU 2" : "MA Ma'arif Nurus Salam"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Modal Form */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5">
          {/* 1. Quick Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black uppercase text-slate-500 tracking-wider">
                Pilih Preset Cepat Standar
              </label>
              <span className="text-[11px] text-slate-400 font-medium">
                Klik kartu untuk menerapkan
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PRESETS.map(p => {
                const isSelected =
                  formatif === p.formatif && sts === p.sts && sas === p.sas;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
                    className={`p-3 rounded-xl border text-left transition duration-150 relative ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-50/70 shadow-xs ring-1 ring-emerald-500"
                        : "border-slate-200 bg-slate-50/60 hover:bg-slate-100 hover:border-slate-300"
                    }`}
                  >
                    {p.badge && (
                      <span className="inline-block px-1.5 py-0.2 rounded text-[9px] font-black bg-emerald-100 text-emerald-800 mb-1">
                        {p.badge}
                      </span>
                    )}
                    <div className="text-xs font-bold text-slate-900 leading-snug">
                      {p.title}
                    </div>
                    <div className="text-[11px] font-black text-emerald-700 mt-1">
                      F: {p.formatif}% &bull; STS: {p.sts}% &bull; SAS: {p.sas}%
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Visual Segmented Bar */}
          <div className="space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">Komposisi Bobot Nilai:</span>
              <span
                className={`font-black px-2 py-0.5 rounded text-xs ${
                  isValid
                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                    : "bg-red-100 text-red-800 border border-red-300 animate-pulse"
                }`}
              >
                Total: {total}% {isValid ? "✓ (Tepat 100%)" : `(Selisih ${total > 100 ? `+${total - 100}` : total - 100}%)`}
              </span>
            </div>

            {/* Segmented Progress Bar */}
            <div className="w-full h-3.5 bg-slate-200 rounded-full overflow-hidden flex shadow-inner">
              <div
                style={{ width: `${Math.min(100, Math.max(0, formatif))}%` }}
                className="bg-emerald-600 transition-all duration-200"
                title={`Formatif: ${formatif}%`}
              />
              <div
                style={{ width: `${Math.min(100 - formatif, Math.max(0, sts))}%` }}
                className="bg-sky-500 transition-all duration-200"
                title={`STS: ${sts}%`}
              />
              <div
                style={{ width: `${Math.min(100 - formatif - sts, Math.max(0, sas))}%` }}
                className="bg-amber-500 transition-all duration-200"
                title={`SAS: ${sas}%`}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600 font-semibold pt-1">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                Formatif ({formatif}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
                STS ({sts}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                SAS ({sas}%)
              </span>
            </div>
          </div>

          {/* 3. Sliders & Input Controls */}
          <div className="space-y-4">
            {/* Formatif */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  Formatif / Rata Harian (LM 1–4):
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={formatif}
                    onChange={e => setFormatif(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                    className="w-16 py-1 px-2 text-right text-xs font-black text-slate-900 border border-slate-300 rounded-lg bg-white shadow-2xs focus:border-emerald-500 focus:outline-none"
                  />
                  <span className="text-xs font-bold text-slate-600">%</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={formatif}
                onChange={e => setFormatif(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            {/* STS */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                  Sumatif Tengah Semester (STS):
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={sts}
                    onChange={e => setSts(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                    className="w-16 py-1 px-2 text-right text-xs font-black text-slate-900 border border-slate-300 rounded-lg bg-white shadow-2xs focus:border-sky-500 focus:outline-none"
                  />
                  <span className="text-xs font-bold text-slate-600">%</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={sts}
                onChange={e => setSts(Number(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>

            {/* SAS */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Sumatif Akhir Semester (SAS):
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={sas}
                    onChange={e => setSas(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                    className="w-16 py-1 px-2 text-right text-xs font-black text-slate-900 border border-slate-300 rounded-lg bg-white shadow-2xs focus:border-amber-500 focus:outline-none"
                  />
                  <span className="text-xs font-bold text-slate-600">%</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={sas}
                onChange={e => setSas(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>

          {/* 4. Multi-class Sync Option */}
          {allKelas.length > 1 && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyToMultiple}
                  onChange={e => setApplyToMultiple(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-800">
                  Terapkan bobot ini ke kelas lain yang diampu
                </span>
              </label>

              {applyToMultiple && (
                <div className="space-y-2 pt-1 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500 font-semibold">
                      Pilih rombel target ({selectedClasses.length}/{allKelas.length}):
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectAllClasses}
                      className="text-[11px] font-bold text-emerald-700 hover:underline"
                    >
                      {selectedClasses.length === allKelas.length ? "Reset Pilihan" : "Pilih Semua"}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1 bg-white rounded-lg border border-slate-200">
                    {allKelas.map(k => {
                      const isChecked = selectedClasses.includes(k);
                      const isCurrent = k === currentKelas;

                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleToggleClass(k)}
                          className={`px-2.5 py-1 rounded-md text-xs font-bold transition flex items-center gap-1 ${
                            isChecked
                              ? "bg-emerald-600 text-white shadow-2xs"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          <span>Kelas {k}</span>
                          {isCurrent && <span className="text-[10px] opacity-80">(Aktif)</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. Footer Buttons */}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleApplyPreset(PRESETS[0])}
              className="text-xs text-slate-500 hover:text-slate-800 font-bold flex items-center gap-1"
              title="Reset ke Standar 50/25/25%"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Standar</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary px-4 py-2 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!isValid}
                className="btn-primary px-5 py-2 text-xs font-bold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Simpan Bobot</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
