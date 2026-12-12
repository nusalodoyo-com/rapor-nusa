"use client";

import React, { useState, useEffect, useMemo } from "react";
import { BobotNilai, MadrasahId } from "@/types";
import {
  calculateProportionalWeights,
  validateAndNormalizeBobot,
  WeightComponentKey,
} from "@/lib/grading";
import {
  Sliders,
  X,
  CheckCircle2,
  RotateCcw,
  Scale,
  Lock,
  Info,
  AlertCircle,
} from "lucide-react";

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

interface FixedPresetOption {
  id: string;
  title: string;
  description: string;
  formatif: number;
  sts: number;
  sas: number;
  badge?: string;
}

const FIXED_PRESETS: FixedPresetOption[] = [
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
    title: "Prioritas Formatif",
    description: "Penekanan pada asesmen proses & harian (Kurikulum Merdeka)",
    formatif: 60,
    sts: 20,
    sas: 20,
    badge: "Kurikulum Merdeka",
  },
];

const COMPONENT_META: Array<{
  key: WeightComponentKey;
  shortLabel: string;
  label: string;
  dotClass: string;
  accentClass: string;
  focusClass: string;
}> = [
  {
    key: "formatif",
    shortLabel: "PH",
    label: "Formatif / Rata Harian (PH 1–6)",
    dotClass: "bg-emerald-600",
    accentClass: "accent-emerald-600",
    focusClass: "focus:border-emerald-500",
  },
  {
    key: "sts",
    shortLabel: "STS",
    label: "Sumatif Tengah Semester (PTS / STS)",
    dotClass: "bg-sky-500",
    accentClass: "accent-sky-500",
    focusClass: "focus:border-sky-500",
  },
  {
    key: "sas",
    shortLabel: "SAS",
    label: "Sumatif Akhir Semester (PAS / SAS)",
    dotClass: "bg-amber-500",
    accentClass: "accent-amber-500",
    focusClass: "focus:border-amber-500",
  },
];

function formatWeight(val: number): string {
  if (!Number.isFinite(val)) return "0";
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, "");
}

function formatWeightId(val: number): string {
  return formatWeight(val).replace(".", ",");
}

function approxEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= 0.02;
}

function deriveActiveComponents(bF: number, bSts: number, bSas: number): Record<WeightComponentKey, boolean> {
  const f = bF > 0;
  const s = bSts > 0;
  const a = bSas > 0;
  if (!f && !s && !a) {
    return { formatif: true, sts: true, sas: true };
  }
  return { formatif: f, sts: s, sas: a };
}

function getActiveList(map: Record<WeightComponentKey, boolean>): WeightComponentKey[] {
  const order: WeightComponentKey[] = ["formatif", "sts", "sas"];
  return order.filter(k => map[k]);
}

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
  const initF = initialBobot.bobot_formatif ?? 50;
  const initSts = initialBobot.bobot_sts ?? 25;
  const initSas = initialBobot.bobot_sas ?? 25;

  const [formatif, setFormatif] = useState<number>(initF);
  const [sts, setSts] = useState<number>(initSts);
  const [sas, setSas] = useState<number>(initSas);
  const [rawInputs, setRawInputs] = useState<Record<WeightComponentKey, string>>({
    formatif: formatWeight(initF),
    sts: formatWeight(initSts),
    sas: formatWeight(initSas),
  });
  const [activeMap, setActiveMap] = useState<Record<WeightComponentKey, boolean>>(() =>
    deriveActiveComponents(initF, initSts, initSas)
  );
  const [isProportionalMode, setIsProportionalMode] = useState<boolean>(false);

  const [applyToMultiple, setApplyToMultiple] = useState(false);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([currentKelas]);

  // Sinkronkan state saat modal dibuka atau bobot berubah (dukung 0% & desimal lewat ??)
  useEffect(() => {
    if (isOpen) {
      const f = initialBobot.bobot_formatif ?? 50;
      const s = initialBobot.bobot_sts ?? 25;
      const a = initialBobot.bobot_sas ?? 25;
      const nextActive = deriveActiveComponents(f, s, a);
      const propMatch = calculateProportionalWeights(getActiveList(nextActive));
      const matchesProp =
        approxEqual(f, propMatch.bobot_formatif) &&
        approxEqual(s, propMatch.bobot_sts) &&
        approxEqual(a, propMatch.bobot_sas);

      setFormatif(f);
      setSts(s);
      setSas(a);
      setRawInputs({
        formatif: formatWeight(f),
        sts: formatWeight(s),
        sas: formatWeight(a),
      });
      setActiveMap(nextActive);
      setIsProportionalMode(matchesProp);
      setSelectedClasses([currentKelas]);
      setApplyToMultiple(false);
    }
  }, [isOpen, initialBobot, currentKelas]);

  const activeList = useMemo(() => getActiveList(activeMap), [activeMap]);
  const proportionalPreview = useMemo(
    () => calculateProportionalWeights(activeList),
    [activeList]
  );

  // Validasi ketat per-komponen & total tepat 100.00% (bebas floating-point drift / NaN / negatif / kosong)
  const fieldErrors = useMemo(() => {
    const errors: Partial<Record<WeightComponentKey, string>> = {};
    const keys: WeightComponentKey[] = ["formatif", "sts", "sas"];
    for (const k of keys) {
      if (!activeMap[k]) continue;
      const raw = rawInputs[k].trim();
      if (raw === "") {
        errors[k] = "Bobot komponen aktif tidak boleh kosong.";
        continue;
      }
      const parsed = Number(raw.replace(",", "."));
      if (!Number.isFinite(parsed)) {
        errors[k] = "Masukkan angka bobot yang valid.";
      } else if (parsed < 0) {
        errors[k] = "Bobot tidak boleh bernilai negatif.";
      } else if (parsed > 100) {
        errors[k] = "Bobot tidak boleh melebihi 100%.";
      }
    }
    return errors;
  }, [activeMap, rawInputs]);

  const hasFieldError = Object.keys(fieldErrors).length > 0;

  const parseSafeWeight = (key: WeightComponentKey): number => {
    if (!activeMap[key]) return 0;
    const raw = rawInputs[key].trim();
    if (raw === "") return NaN;
    return Number(raw.replace(",", "."));
  };

  const fNum = parseSafeWeight("formatif");
  const stsNum = parseSafeWeight("sts");
  const sasNum = parseSafeWeight("sas");

  const validation = useMemo(() => {
    if (hasFieldError || !Number.isFinite(fNum) || !Number.isFinite(stsNum) || !Number.isFinite(sasNum)) {
      return { valid: false, bobot_formatif: 0, bobot_sts: 0, bobot_sas: 0, total: 0 };
    }
    return validateAndNormalizeBobot(fNum, stsNum, sasNum);
  }, [hasFieldError, fNum, stsNum, sasNum]);

  // Tutup modal saat menekan tombol Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const safeF = Number.isFinite(fNum) && fNum >= 0 ? Math.round(fNum * 100) / 100 : 0;
  const safeSts = Number.isFinite(stsNum) && stsNum >= 0 ? Math.round(stsNum * 100) / 100 : 0;
  const safeSas = Number.isFinite(sasNum) && sasNum >= 0 ? Math.round(sasNum * 100) / 100 : 0;

  const totalCents = Math.round(safeF * 100) + Math.round(safeSts * 100) + Math.round(safeSas * 100);
  const totalRounded = totalCents / 100;
  const diffRounded = (totalCents - 10000) / 100;
  const isExact100 = !hasFieldError && totalCents === 10000 && validation.valid;
  const isValid = isExact100;

  const isProportionalSelected =
    approxEqual(formatif, proportionalPreview.bobot_formatif) &&
    approxEqual(sts, proportionalPreview.bobot_sts) &&
    approxEqual(sas, proportionalPreview.bobot_sas);

  const setAllWeights = (fVal: number, sVal: number, aVal: number, proportional: boolean) => {
    setIsProportionalMode(proportional);
    setFormatif(fVal);
    setSts(sVal);
    setSas(aVal);
    setRawInputs({
      formatif: formatWeight(fVal),
      sts: formatWeight(sVal),
      sas: formatWeight(aVal),
    });
  };

  const handleApplyFixedPreset = (preset: FixedPresetOption) => {
    if (readOnly) return;
    setAllWeights(preset.formatif, preset.sts, preset.sas, false);
    setActiveMap(deriveActiveComponents(preset.formatif, preset.sts, preset.sas));
  };

  const handleApplyProportional = (overrideActive?: WeightComponentKey[]) => {
    if (readOnly) return;
    const keysToUse = overrideActive && overrideActive.length > 0 ? overrideActive : activeList;
    const weights = calculateProportionalWeights(keysToUse);
    setAllWeights(weights.bobot_formatif, weights.bobot_sts, weights.bobot_sas, true);
  };

  const handleToggleComponent = (key: WeightComponentKey) => {
    if (readOnly) return;
    const currentlyActive = activeMap[key];
    // Minimal 1 komponen harus selalu aktif
    if (currentlyActive && activeList.length <= 1) return;

    const nextMap: Record<WeightComponentKey, boolean> = {
      ...activeMap,
      [key]: !currentlyActive,
    };
    const nextList = getActiveList(nextMap);
    setActiveMap(nextMap);

    if (isProportionalMode || isProportionalSelected) {
      const weights = calculateProportionalWeights(nextList);
      setAllWeights(weights.bobot_formatif, weights.bobot_sts, weights.bobot_sas, true);
    } else if (currentlyActive) {
      // Komponen dinonaktifkan saat mode kustom → set bobotnya menjadi 0
      if (key === "formatif") setFormatif(0);
      else if (key === "sts") setSts(0);
      else setSas(0);
      setRawInputs(prev => ({ ...prev, [key]: "0" }));
    }
  };

  const handleManualInputTextChange = (key: WeightComponentKey, rawText: string) => {
    if (readOnly) return;
    setIsProportionalMode(false);
    setRawInputs(prev => ({ ...prev, [key]: rawText }));
    const trimmed = rawText.trim();
    if (trimmed === "") return;
    const parsed = Number(trimmed.replace(",", "."));
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
      const rounded = Math.round(parsed * 100) / 100;
      if (key === "formatif") setFormatif(rounded);
      else if (key === "sts") setSts(rounded);
      else setSas(rounded);
    }
  };

  const handleManualSliderChange = (key: WeightComponentKey, rawValue: number) => {
    if (readOnly) return;
    const clamped = Math.max(0, Math.min(100, Math.round((Number.isFinite(rawValue) ? rawValue : 0) * 100) / 100));
    setIsProportionalMode(false);
    setRawInputs(prev => ({ ...prev, [key]: formatWeight(clamped) }));
    if (key === "formatif") setFormatif(clamped);
    else if (key === "sts") setSts(clamped);
    else setSas(clamped);
  };

  const handleToggleClass = (k: string) => {
    if (readOnly) return;
    if (selectedClasses.includes(k)) {
      if (selectedClasses.length > 1) {
        setSelectedClasses(selectedClasses.filter(c => c !== k));
      }
    } else {
      setSelectedClasses([...selectedClasses, k]);
    }
  };

  const handleSelectAllClasses = () => {
    if (readOnly) return;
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
      bobot_formatif: validation.bobot_formatif,
      bobot_sts: validation.bobot_sts,
      bobot_sas: validation.bobot_sas,
    };

    onSave(updated, applyToMultiple, selectedClasses);
  };

  // Narasi rumus dinamis Proporsional Berimbang
  const activeNamesLabel = activeList
    .map(k => COMPONENT_META.find(m => m.key === k)?.shortLabel || k)
    .join(", ");
  const activeShareSummary = activeList
    .map(k => {
      const val =
        k === "formatif"
          ? proportionalPreview.bobot_formatif
          : k === "sts"
          ? proportionalPreview.bobot_sts
          : proportionalPreview.bobot_sas;
      return `${formatWeightId(val)}%`;
    })
    .join(" / ");

  const getComponentValue = (key: WeightComponentKey) =>
    key === "formatif" ? formatif : key === "sts" ? sts : sas;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div className="relative bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-150 z-10 text-slate-800 max-h-[94vh] flex flex-col">
        {/* Header Modal */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-emerald-50/80 to-teal-50/50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                  Atur Bobot Penilaian
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Kelas {currentKelas}
                </span>
                {readOnly && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    <Lock className="w-3 h-3" />
                    Terkunci
                  </span>
                )}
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
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {readOnly ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-medium flex items-start gap-2">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Nilai pada kelas ini sedang terkunci / sudah dikirim ke Wali Kelas. Pengaturan bobot hanya dapat ditinjau (mode baca).
              </span>
            </div>
          ) : (
            <p className="text-xs text-slate-600 leading-snug">
              Tentukan porsi tiap penilaian hingga total tepat <strong>100%</strong>. Nilai Akhir (NA) siswa otomatis dihitung ulang setelah disimpan.
            </p>
          )}

          {/* 1. Quick Presets (termasuk Proporsional Berimbang Dinamis) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                Pilih Pola Bobot Cepat
              </label>
              <span className="text-[11px] text-slate-400 font-medium">
                Klik kartu untuk menerapkan
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {FIXED_PRESETS.map(p => {
                const isSelected =
                  !isProportionalMode &&
                  approxEqual(formatif, p.formatif) &&
                  approxEqual(sts, p.sts) &&
                  approxEqual(sas, p.sas);

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={readOnly}
                    onClick={() => handleApplyFixedPreset(p)}
                    className={`p-3 rounded-xl border text-left transition duration-150 relative disabled:opacity-60 disabled:cursor-not-allowed ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-50/70 shadow-xs ring-1 ring-emerald-500"
                        : "border-slate-200 bg-slate-50/60 hover:bg-slate-100 hover:border-slate-300"
                    }`}
                  >
                    {p.badge && (
                      <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-800 mb-1">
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

              {/* Preset Dinamis: Proporsional Berimbang */}
              <button
                type="button"
                disabled={readOnly}
                onClick={() => handleApplyProportional()}
                className={`p-3 rounded-xl border text-left transition duration-150 relative disabled:opacity-60 disabled:cursor-not-allowed ${
                  isProportionalMode || isProportionalSelected
                    ? "border-teal-600 bg-teal-50/80 shadow-xs ring-1 ring-teal-500"
                    : "border-slate-200 bg-slate-50/60 hover:bg-teal-50/40 hover:border-teal-300"
                }`}
              >
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black bg-teal-100 text-teal-900 mb-1">
                  <Scale className="w-2.5 h-2.5" />
                  Dinamis ({activeList.length} Aktif)
                </span>
                <div className="text-xs font-bold text-slate-900 leading-snug">
                  Proporsional Berimbang
                </div>
                <div className="text-[11px] font-black text-teal-700 mt-1">
                  F: {formatWeight(proportionalPreview.bobot_formatif)}% &bull; STS: {formatWeight(proportionalPreview.bobot_sts)}% &bull; SAS: {formatWeight(proportionalPreview.bobot_sas)}%
                </div>
              </button>
            </div>

            {/* Info Rumus Proporsional Berimbang */}
            <div className="p-2.5 rounded-xl bg-teal-50/70 border border-teal-200 text-[11px] text-teal-950 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Bagi Rata Otomatis:</strong>{" "}
                <span className="font-mono font-bold tabular-nums">
                  100% &divide; {activeList.length} komponen ({activeNamesLabel}) = {activeShareSummary}
                </span>
                . Hapus centang komponen di bawah jika tidak dipakai (misal tanpa STS).
              </div>
            </div>
          </div>

          {/* 2. Visual Segmented Bar */}
          <div className="space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-700">Komposisi Bobot Nilai:</span>
              <div className="flex items-center gap-1.5">
                {!isValid && !readOnly && (
                  <button
                    type="button"
                    onClick={() => handleApplyProportional()}
                    className="px-2 py-0.5 rounded bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold transition"
                    title="Bagi rata 100% ke komponen yang aktif"
                  >
                    Bagi Rata Otomatis
                  </button>
                )}
                <span
                  className={`font-black px-2 py-0.5 rounded text-xs ${
                    isValid
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : "bg-red-100 text-red-800 border border-red-300 animate-pulse"
                  }`}
                >
                  Total: {formatWeight(totalRounded)}%{" "}
                  {isValid
                    ? "✓ (Tepat 100%)"
                    : `(Selisih ${diffRounded > 0 ? `+${formatWeight(diffRounded)}` : formatWeight(diffRounded)}%)`}
                </span>
              </div>
            </div>

            {/* Segmented Progress Bar */}
            <div className="w-full h-3.5 bg-slate-200 rounded-full overflow-hidden flex shadow-inner">
              <div
                style={{ width: `${Math.min(100, Math.max(0, formatif))}%` }}
                className="bg-emerald-600 transition-all duration-200"
                title={`Formatif: ${formatWeight(formatif)}%`}
              />
              <div
                style={{ width: `${Math.min(Math.max(0, 100 - formatif), Math.max(0, sts))}%` }}
                className="bg-sky-500 transition-all duration-200"
                title={`STS: ${formatWeight(sts)}%`}
              />
              <div
                style={{ width: `${Math.min(Math.max(0, 100 - formatif - sts), Math.max(0, sas))}%` }}
                className="bg-amber-500 transition-all duration-200"
                title={`SAS: ${formatWeight(sas)}%`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 font-semibold pt-1">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                Formatif ({formatWeight(safeF)}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
                STS ({formatWeight(safeSts)}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                SAS ({formatWeight(safeSas)}%)
              </span>
            </div>

            {!isValid && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-[11px] font-semibold flex items-start gap-2"
              >
                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                <span>
                  {hasFieldError
                    ? "Periksa kembali isian bobot yang bertanda merah (tidak boleh kosong, negatif, atau lebih dari 100%)."
                    : `Total bobot harus tepat 100%. Saat ini ${formatWeight(totalRounded)}% (${
                        diffRounded > 0
                          ? `kelebihan +${formatWeight(diffRounded)}%`
                          : `kurang ${formatWeight(Math.abs(diffRounded))}%`
                      }).`}
                </span>
              </div>
            )}

            {/* Pratinjau Hitungan NA Langsung */}
            <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Pratinjau NA</strong> (misal Rata PH 80, STS 76, SAS 84):
              </span>
              <span className="font-mono font-bold text-emerald-800 tabular-nums">
                {(() => {
                  if (hasFieldError || totalCents !== 10000) return "-";
                  const sim = Math.round((80 * safeF + 76 * safeSts + 84 * safeSas) / 100);
                  return `NA = ${Number.isFinite(sim) ? sim : "-"}`;
                })()}
              </span>
            </div>
          </div>

          {/* 3. Component Toggles + Decimal Sliders & Inputs */}
          <div className="space-y-3.5">
            {COMPONENT_META.map(comp => {
              const isActive = activeMap[comp.key];
              const isOnlyActive = isActive && activeList.length <= 1;
              const val = getComponentValue(comp.key);
              const fieldErr = fieldErrors[comp.key];

              return (
                <div
                  key={comp.key}
                  className={`p-3 rounded-xl border transition space-y-1.5 ${
                    fieldErr
                      ? "bg-red-50/40 border-red-300"
                      : isActive
                        ? "bg-white border-slate-200"
                        : "bg-slate-50/70 border-slate-200/70 opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      className={`text-xs font-bold flex items-center gap-2 select-none ${
                        readOnly || isOnlyActive ? "cursor-not-allowed" : "cursor-pointer"
                      }`}
                      title={
                        isOnlyActive
                          ? "Minimal 1 komponen penilaian harus aktif"
                          : `Aktifkan / nonaktifkan ${comp.shortLabel}`
                      }
                    >
                      <input
                        type="checkbox"
                        checked={isActive}
                        disabled={readOnly || isOnlyActive}
                        onChange={() => handleToggleComponent(comp.key)}
                        className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 disabled:opacity-50"
                      />
                      <span className={`w-2.5 h-2.5 rounded-full ${comp.dotClass} shrink-0`} />
                      <span className={isActive ? "text-slate-800" : "text-slate-400 line-through"}>
                        {comp.label}
                      </span>
                    </label>

                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        disabled={readOnly || !isActive}
                        value={isActive ? rawInputs[comp.key] : "0"}
                        onFocus={e => e.target.select()}
                        onChange={e => handleManualInputTextChange(comp.key, e.target.value)}
                        className={`w-20 py-1 px-2 text-right text-xs font-bold tabular-nums text-slate-900 border rounded-lg bg-white shadow-2xs focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 ${
                          fieldErr ? "border-red-400 text-red-900 focus:border-red-500" : `border-slate-300 ${comp.focusClass}`
                        }`}
                      />
                      <span className="text-xs font-bold text-slate-600">%</span>
                    </div>
                  </div>

                  {fieldErr && (
                    <p className="text-[11px] font-semibold text-red-700">{fieldErr}</p>
                  )}

                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    disabled={readOnly || !isActive}
                    value={Number.isFinite(val) ? val : 0}
                    onChange={e => handleManualSliderChange(comp.key, parseFloat(e.target.value))}
                    className={`w-full ${comp.accentClass} cursor-pointer disabled:cursor-not-allowed`}
                  />
                </div>
              );
            })}
          </div>

          {/* 4. Multi-class Sync Option */}
          {allKelas.length > 1 && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
              <label className={`flex items-center gap-2 select-none ${readOnly ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={applyToMultiple}
                  onChange={e => setApplyToMultiple(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                />
                <span className="text-xs font-bold text-slate-800">
                  Terapkan bobot ini ke kelas lain yang diampu
                </span>
              </label>

              {applyToMultiple && !readOnly && (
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
              disabled={readOnly}
              onClick={() => handleApplyFixedPreset(FIXED_PRESETS[0])}
              className="text-xs text-slate-500 hover:text-slate-800 font-bold flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Reset ke Standar RDM 50/25/25%"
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
                {readOnly ? "Tutup" : "Batal"}
              </button>
              {!readOnly && (
                <button
                  type="submit"
                  disabled={!isValid}
                  className="btn-primary px-5 py-2 text-xs font-bold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan Bobot</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
