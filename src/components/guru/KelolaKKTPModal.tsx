"use client";

import React, { useState, useEffect } from "react";
import { KKTPConfig, KKTPPendekatan, MadrasahId } from "@/types";
import {
  X,
  Target,
  CheckCircle2,
  ListFilter,
  SlidersHorizontal,
  Percent,
  BookOpen,
  Sparkles,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  AlertCircle,
  GraduationCap,
  Lock,
  Info
} from "lucide-react";

function cloneKKTPConfig(cfg: KKTPConfig): KKTPConfig {
  return JSON.parse(JSON.stringify(cfg));
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  config: KKTPConfig;
  onSave: (config: KKTPConfig) => void;
  onResetDefault: () => void;
  madrasahId: MadrasahId;
  namaMapel: string;
  kelas: string;
  tahun: string;
  semester: string;
  readOnly?: boolean;
}

export default function KelolaKKTPModal({
  isOpen,
  onClose,
  config: initialConfig,
  onSave,
  onResetDefault,
  madrasahId,
  namaMapel,
  kelas,
  tahun,
  semester,
  readOnly = false,
}: Props) {
  const [config, setConfig] = useState<KKTPConfig>(() => cloneKKTPConfig(initialConfig));
  const [activeTab, setActiveTab] = useState<KKTPPendekatan>(initialConfig.pendekatan || "interval");

  // Sinkronisasi (deep clone) setiap kali modal dibuka atau initialConfig berubah
  useEffect(() => {
    if (isOpen) {
      setConfig(cloneKKTPConfig(initialConfig));
      setActiveTab(initialConfig.pendekatan || "interval");
    }
  }, [initialConfig, isOpen]);

  if (!isOpen) return null;

  const handleApproachChange = (approach: KKTPPendekatan) => {
    if (readOnly) return;
    setActiveTab(approach);
    setConfig(prev => ({
      ...prev,
      pendekatan: approach,
    }));
  };

  const handleMinTuntasChange = (rawVal: number) => {
    if (readOnly) return;
    const clamped = Math.max(0, Math.min(100, Number.isFinite(rawVal) ? Math.round(rawVal) : 75));
    setConfig(prev => {
      // Sinkronkan batas "Tuntas" dan "Remedial Sebagian" pada interval_items agar konsisten
      const nextIntervals = (prev.interval_items || []).map(item => {
        if (item.kategori === "Tuntas") {
          return {
            ...item,
            min: clamped,
            max: Math.max(clamped, item.max),
            keterangan: `${clamped}% – ${Math.max(clamped, item.max)}%: Telah mencapai KKTP`,
          };
        }
        if (item.kategori === "Remedial Sebagian") {
          const newMax = Math.max(item.min, clamped - 1);
          return {
            ...item,
            max: newMax,
            keterangan: `${item.min}% – ${newMax}%: Belum mencapai ketuntasan sebagian`,
          };
        }
        return item;
      });
      return {
        ...prev,
        nilai_tuntas_minimal: clamped,
        interval_items: nextIntervals,
      };
    });
  };

  const handleIntervalChange = (
    idx: number,
    field: "min" | "max" | "tindak_lanjut",
    value: number | string
  ) => {
    if (readOnly) return;
    setConfig(prev => {
      const nextIntervals = (prev.interval_items || []).map((item, i) => {
        if (i !== idx) return item;
        if (field === "tindak_lanjut") {
          return { ...item, tindak_lanjut: String(value) };
        }
        const num = Math.max(0, Math.min(100, Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0));
        const nextMin = field === "min" ? num : item.min;
        const nextMax = field === "max" ? num : item.max;
        return {
          ...item,
          min: nextMin,
          max: nextMax,
          keterangan: `${nextMin}% – ${nextMax}%: ${item.kategori}`,
        };
      });

      const tuntasItem = nextIntervals.find(it => it.kategori === "Tuntas");
      return {
        ...prev,
        interval_items: nextIntervals,
        nilai_tuntas_minimal: tuntasItem ? tuntasItem.min : prev.nilai_tuntas_minimal,
      };
    });
  };

  const handleRubrikItemChange = (
    idx: number,
    field: "aspek" | "baru_berkembang" | "layak" | "cakap" | "mahir",
    value: string
  ) => {
    if (readOnly) return;
    setConfig(prev => ({
      ...prev,
      rubrik_items: prev.rubrik_items.map((item, i) =>
        i === idx ? { ...item, [field]: value } : item
      ),
    }));
  };

  const handleAddKriteria = () => {
    if (readOnly) return;
    const newId = `k-${Date.now()}`;
    setConfig(prev => ({
      ...prev,
      kriteria_list: [
        ...prev.kriteria_list,
        { id: newId, deskripsi: "Kriteria ketercapaian baru..." },
      ],
    }));
  };

  const handleRemoveKriteria = (id: string) => {
    if (readOnly) return;
    setConfig(prev => {
      const updated = prev.kriteria_list.filter(k => k.id !== id);
      return {
        ...prev,
        kriteria_list: updated,
        min_kriteria_tuntas: Math.min(prev.min_kriteria_tuntas, Math.max(1, updated.length)),
      };
    });
  };

  const handleKriteriaChange = (id: string, text: string) => {
    if (readOnly) return;
    setConfig(prev => ({
      ...prev,
      kriteria_list: prev.kriteria_list.map(k => (k.id === id ? { ...k, deskripsi: text } : k)),
    }));
  };

  const handleResetConfirm = () => {
    if (readOnly) return;
    const confirmed = window.confirm(
      `Pulihkan pengaturan KKTP ${namaMapel} (Kelas ${kelas}) ke template bawaan?\n\nPerubahan kustom Anda pada kelas & mapel ini akan diganti dengan pengaturan standar.`
    );
    if (!confirmed) return;
    onResetDefault();
  };

  const handleSave = () => {
    if (readOnly) return;
    const maxKriteria = Math.max(1, config.kriteria_list.length);
    const sanitizedMinKriteria = Math.max(1, Math.min(maxKriteria, Number(config.min_kriteria_tuntas) || 1));
    onSave({
      ...cloneKKTPConfig(config),
      pendekatan: activeTab,
      min_kriteria_tuntas: sanitizedMinKriteria,
      nilai_tuntas_minimal: Math.max(0, Math.min(100, Number(config.nilai_tuntas_minimal) || 75)),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-[var(--mcm-surface)] text-[var(--mcm-text)] border border-[var(--mcm-border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
        
        {/* ================= HEADER CLEAN MADRASAH ================= */}
        <div className="bg-emerald-800 dark:bg-emerald-950 text-white p-4 sm:p-5 border-b border-emerald-700 dark:border-emerald-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-700 dark:bg-emerald-900 text-white border border-emerald-600 dark:border-emerald-700 flex items-center justify-center shadow-sm">
              <Target className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold tracking-wide uppercase">
                  PENGATURAN KKTP KURIKULUM MERDEKA
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-200 border border-emerald-700 uppercase">
                  {madrasahId.toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-emerald-100 font-medium">
                Kriteria Ketercapaian Tujuan Pembelajaran &bull; <strong className="text-white">{namaMapel}</strong> (Kelas {kelas} &bull; {semester === "1" ? "Gasal" : "Genap"} {tahun})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan KKTP"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ================= CONTENT CONTAINER ================= */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 custom-scrollbar bg-[var(--mcm-bg)]">
          {readOnly && (
            <div className="p-3.5 rounded-xl bg-[var(--mcm-warning-bg)] border border-[var(--mcm-warning-border)] text-[var(--mcm-warning-text)] text-xs font-semibold flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Mode Baca Saja: Nilai kelas ini telah dikirim &amp; terkunci. Buka kunci nilai terlebih dahulu untuk mengubah pengaturan KKTP.
              </span>
            </div>
          )}

          {/* Callout Penjelasan KKTP Guru vs KKM Standar Madrasah */}
          <div className="p-3.5 rounded-xl bg-[var(--mcm-info-bg)] border border-[var(--mcm-info-border)] text-[var(--mcm-info-text)] text-xs space-y-1.5">
            <div className="flex items-start gap-2.5">
              <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 leading-relaxed">
                <p>
                  <strong>KKTP Guru (Batas Nilai Tuntas):</strong> Mengatur status{" "}
                  <strong>Tuntas / Remedial</strong> di Tabel Nilai &amp; Leger kelas ini sesuai
                  kebutuhan pembelajaran Anda.
                </p>
                <p>
                  <strong>KKM Standar Madrasah:</strong> Tetap{" "}
                  <strong>75</strong> (Matematika, IPA, B. Indonesia, B. Inggris) dan{" "}
                  <strong>80</strong> (mapel lainnya), dipakai sebagai acuan katrol RDM &amp; standar
                  rapor.
                </p>
                <p className="font-semibold">
                  Mengubah KKTP tidak mengubah angka nilai murni siswa yang sudah Anda input.
                </p>
              </div>
            </div>
          </div>

          {/* Section: Tujuan Pembelajaran (TP) */}
          <div className="bg-[var(--mcm-surface)] p-4 rounded-xl border border-[var(--mcm-border)] shadow-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase text-[var(--mcm-text)] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Tujuan Pembelajaran (TP) yang Diukur
              </label>
              <span className="text-[10px] text-[var(--mcm-text-muted)] font-medium">Acuan asesmen harian &amp; sumatif</span>
            </div>
            <textarea
              rows={2}
              disabled={readOnly}
              value={config.tujuan_pembelajaran}
              onChange={e => setConfig(prev => ({ ...prev, tujuan_pembelajaran: e.target.value }))}
              placeholder="Tuliskan tujuan pembelajaran yang hendak dicapai peserta didik..."
              className="w-full text-xs p-3 rounded-lg border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] font-medium text-[var(--mcm-text)] placeholder:text-[var(--mcm-text-muted)] focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 focus:bg-[var(--mcm-surface)] transition disabled:opacity-70 disabled:text-[var(--mcm-text-muted)]"
            />
          </div>

          {/* Section: 3 Pendekatan Utama Tab Switcher */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase text-[var(--mcm-text)] flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Pilih 1 dari 3 Pendekatan Utama KKTP
              </span>
              <span className="text-[10px] text-[var(--mcm-warning-text)] font-medium bg-[var(--mcm-warning-bg)] border border-[var(--mcm-warning-border)] px-2 py-0.5 rounded">
                Panduan Resmi BSKAP Kemendikbudristek / Kemenag
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {/* Tab 1: Deskripsi Kriteria */}
              <button
                type="button"
                onClick={() => handleApproachChange("deskripsi_kriteria")}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  activeTab === "deskripsi_kriteria"
                    ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 dark:border-emerald-500 shadow-sm ring-1 ring-emerald-500"
                    : "bg-[var(--mcm-surface)] border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)]"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <ListFilter className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-bold text-[var(--mcm-text)]">1. Deskripsi Kriteria</span>
                  </div>
                  {activeTab === "deskripsi_kriteria" && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                </div>
                <p className="text-[11px] text-[var(--mcm-text-secondary)] font-normal leading-relaxed">
                  Daftar kriteria nyata yang harus ditunjukkan siswa beserta syarat minimal kriteria tercapai.
                </p>
              </button>

              {/* Tab 2: Rubrik Penilaian */}
              <button
                type="button"
                onClick={() => handleApproachChange("rubrik")}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  activeTab === "rubrik"
                    ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 dark:border-blue-500 shadow-sm ring-1 ring-blue-500"
                    : "bg-[var(--mcm-surface)] border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)]"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-bold text-[var(--mcm-text)]">2. Rubrik Penilaian</span>
                  </div>
                  {activeTab === "rubrik" && (
                    <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  )}
                </div>
                <p className="text-[11px] text-[var(--mcm-text-secondary)] font-normal leading-relaxed">
                  Menilai tingkatan kinerja: <em>Baru Berkembang</em>, <em>Layak</em>, <em>Cakap</em>, <em>Mahir</em> dengan batas level tuntas.
                </p>
              </button>

              {/* Tab 3: Interval Nilai */}
              <button
                type="button"
                onClick={() => handleApproachChange("interval")}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  activeTab === "interval"
                    ? "bg-purple-50 dark:bg-purple-950/60 border-purple-500 dark:border-purple-500 shadow-sm ring-1 ring-purple-500"
                    : "bg-[var(--mcm-surface)] border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)]"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <Percent className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span className="text-xs font-bold text-[var(--mcm-text)]">3. Interval Nilai (Skala)</span>
                  </div>
                  {activeTab === "interval" && (
                    <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  )}
                </div>
                <p className="text-[11px] text-[var(--mcm-text-secondary)] font-normal leading-relaxed">
                  Rentang skor (0%–100%) dengan catatan tindak lanjut: Remedial Total, Remedial Sebagian, Tuntas, Pengayaan.
                </p>
              </button>
            </div>
          </div>

          {/* ================= DETAIL SESUAI PENDEKATAN AKTIF ================= */}
          
          {/* 1. DETAIL PENDEKATAN: DESKRIPSI KRITERIA */}
          {activeTab === "deskripsi_kriteria" && (
            <div className="bg-[var(--mcm-surface)] p-4 sm:p-5 rounded-xl border border-[var(--mcm-border)] shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-[var(--mcm-border)]">
                <div>
                  <h4 className="text-xs font-bold text-[var(--mcm-text)] uppercase">
                    Daftar Kriteria Ketercapaian
                  </h4>
                  <p className="text-[11px] text-[var(--mcm-text-muted)]">
                    Siswa dinyatakan tuntas jika memenuhi syarat minimal jumlah kriteria yang ditentukan.
                  </p>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={handleAddKriteria}
                    className="btn-secondary text-[11px] px-3 py-1.5 flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 min-h-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Kriteria</span>
                  </button>
                )}
              </div>

              {/* Syarat Minimal Kriteria & Ambang Skor Tuntas */}
              <div className="p-3 bg-[var(--mcm-warning-bg)] rounded-lg border border-[var(--mcm-warning-border)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-xs font-bold text-[var(--mcm-text)]">
                    Syarat Minimal Kriteria &amp; Batas Skor Tuntas:
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      disabled={readOnly}
                      min={1}
                      max={Math.max(1, config.kriteria_list.length)}
                      value={config.min_kriteria_tuntas}
                      onChange={e => {
                        const maxK = Math.max(1, config.kriteria_list.length);
                        const nextVal = Math.max(1, Math.min(maxK, Number(e.target.value) || 1));
                        setConfig(prev => ({ ...prev, min_kriteria_tuntas: nextVal }));
                      }}
                      className="w-16 text-center font-bold py-1 px-2 border border-[var(--mcm-border-strong)] rounded bg-[var(--mcm-surface)] text-[var(--mcm-text)] text-xs disabled:opacity-60"
                    />
                    <span className="text-xs font-bold text-[var(--mcm-text-secondary)]">
                      dari {config.kriteria_list.length} kriteria
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 border-l border-[var(--mcm-warning-border)] pl-3">
                    <span className="text-xs font-bold text-[var(--mcm-text-secondary)]">Skor Tuntas &ge;</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      min={0}
                      max={100}
                      value={config.nilai_tuntas_minimal ?? 75}
                      onChange={e => handleMinTuntasChange(Number(e.target.value))}
                      className="w-16 text-center font-bold py-1 px-2 border border-[var(--mcm-border-strong)] rounded bg-[var(--mcm-surface)] text-[var(--mcm-text)] text-xs disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>

              {/* List Input Kriteria */}
              <div className="space-y-2">
                {config.kriteria_list.map((kriteria, idx) => (
                  <div key={kriteria.id} className="flex items-center gap-2">
                    <span className="w-6 text-center text-xs font-bold text-[var(--mcm-text-muted)]">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={kriteria.deskripsi}
                      onChange={e => handleKriteriaChange(kriteria.id, e.target.value)}
                      placeholder={`Kriteria ${idx + 1}...`}
                      className="flex-1 text-xs px-3 py-2 border border-[var(--mcm-border)] rounded-lg font-medium text-[var(--mcm-text)] bg-[var(--mcm-surface-muted)] focus:border-emerald-600 focus:bg-[var(--mcm-surface)] focus:outline-none disabled:opacity-70"
                    />
                    {!readOnly && config.kriteria_list.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveKriteria(kriteria.id)}
                        className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg"
                        title="Hapus kriteria"
                        aria-label={`Hapus kriteria ${idx + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="text-[11px] text-[var(--mcm-text-secondary)] bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] p-2.5 rounded-lg">
                <strong>Contoh:</strong> Jika ada 4 kriteria dan syarat minimal adalah 3, siswa yang memenuhi minimal 3 kriteria dinyatakan sudah tuntas.
              </div>
            </div>
          )}

          {/* 2. DETAIL PENDEKATAN: RUBRIK PENILAIAN */}
          {activeTab === "rubrik" && (
            <div className="bg-[var(--mcm-surface)] p-4 sm:p-5 rounded-xl border border-[var(--mcm-border)] shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-[var(--mcm-border)]">
                <div>
                  <h4 className="text-xs font-bold text-[var(--mcm-text)] uppercase">
                    Tingkatan Level Kinerja Peserta Didik
                  </h4>
                  <p className="text-[11px] text-[var(--mcm-text-muted)]">
                    Menilai capaian berdasarkan 4 tahapan perkembangan belajar.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--mcm-text-secondary)]">Level Minimum Tuntas:</span>
                    <select
                      disabled={readOnly}
                      value={config.rubrik_level_min}
                      onChange={e => setConfig(prev => ({ ...prev, rubrik_level_min: e.target.value as any }))}
                      className="text-xs font-bold py-1 px-3 border border-[var(--mcm-border-strong)] rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-950 dark:text-blue-100 disabled:opacity-70"
                    >
                      <option value="Baru Berkembang">Baru Berkembang</option>
                      <option value="Layak">Layak</option>
                      <option value="Cakap">Cakap (Rekomendasi)</option>
                      <option value="Mahir">Mahir</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[var(--mcm-text-secondary)]">Skor Tuntas &ge;</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      min={0}
                      max={100}
                      value={config.nilai_tuntas_minimal ?? 75}
                      onChange={e => handleMinTuntasChange(Number(e.target.value))}
                      className="w-16 text-center font-bold py-1 px-2 border border-[var(--mcm-border-strong)] rounded bg-[var(--mcm-surface)] text-[var(--mcm-text)] text-xs disabled:opacity-70"
                    />
                  </div>
                </div>
              </div>

              {/* Tabel Deskripsi Rubrik 4 Level */}
              <div className="overflow-x-auto rounded-lg border border-[var(--mcm-border)]">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--mcm-surface-muted)] font-bold border-b border-[var(--mcm-border)] text-[var(--mcm-text)]">
                      <th className="p-2.5 w-32">Aspek / Kriteria</th>
                      <th className="p-2.5 bg-rose-50/70 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200">Baru Berkembang</th>
                      <th className="p-2.5 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">Layak</th>
                      <th className="p-2.5 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200">Cakap (Tuntas)</th>
                      <th className="p-2.5 bg-purple-50/70 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200">Mahir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--mcm-border)]">
                    {config.rubrik_items.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-[var(--mcm-surface-muted)]/60">
                        <td className="p-2.5 font-bold text-[var(--mcm-text)] bg-[var(--mcm-surface-muted)] align-top">
                          <input
                            type="text"
                            disabled={readOnly}
                            value={item.aspek}
                            onChange={e => handleRubrikItemChange(idx, "aspek", e.target.value)}
                            className="w-full font-bold bg-transparent text-[var(--mcm-text)] border-b border-dashed border-[var(--mcm-border-strong)] focus:border-emerald-500 focus:outline-hidden disabled:opacity-70"
                          />
                        </td>
                        <td className="p-2 align-top bg-rose-50/30 dark:bg-rose-950/20">
                          <textarea
                            rows={2}
                            disabled={readOnly}
                            value={item.baru_berkembang}
                            onChange={e => handleRubrikItemChange(idx, "baru_berkembang", e.target.value)}
                            className="w-full text-[11px] p-1.5 rounded border border-rose-200 dark:border-rose-800/70 bg-[var(--mcm-surface)] text-[var(--mcm-text)] disabled:opacity-70"
                          />
                        </td>
                        <td className="p-2 align-top bg-amber-50/30 dark:bg-amber-950/20">
                          <textarea
                            rows={2}
                            disabled={readOnly}
                            value={item.layak}
                            onChange={e => handleRubrikItemChange(idx, "layak", e.target.value)}
                            className="w-full text-[11px] p-1.5 rounded border border-amber-200 dark:border-amber-800/70 bg-[var(--mcm-surface)] text-[var(--mcm-text)] disabled:opacity-70"
                          />
                        </td>
                        <td className="p-2 align-top bg-emerald-50/30 dark:bg-emerald-950/20">
                          <textarea
                            rows={2}
                            disabled={readOnly}
                            value={item.cakap}
                            onChange={e => handleRubrikItemChange(idx, "cakap", e.target.value)}
                            className="w-full text-[11px] p-1.5 rounded border border-emerald-200 dark:border-emerald-800/70 bg-[var(--mcm-surface)] text-[var(--mcm-text)] disabled:opacity-70"
                          />
                        </td>
                        <td className="p-2 align-top bg-purple-50/30 dark:bg-purple-950/20">
                          <textarea
                            rows={2}
                            disabled={readOnly}
                            value={item.mahir}
                            onChange={e => handleRubrikItemChange(idx, "mahir", e.target.value)}
                            className="w-full text-[11px] p-1.5 rounded border border-purple-200 dark:border-purple-800/70 bg-[var(--mcm-surface)] text-[var(--mcm-text)] disabled:opacity-70"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="text-[11px] text-[var(--mcm-info-text)] bg-[var(--mcm-info-bg)] p-2.5 rounded-lg border border-[var(--mcm-info-border)]">
                <strong>Ketentuan:</strong> Siswa dianggap tuntas tujuan pembelajaran jika mayoritas kriteria minimal mencapai level <strong>&quot;{config.rubrik_level_min}&quot;</strong>.
              </div>
            </div>
          )}

          {/* 3. DETAIL PENDEKATAN: INTERVAL NILAI (DINAMIS & DAPAT DIEDIT) */}
          {activeTab === "interval" && (
            <div className="bg-[var(--mcm-surface)] p-4 sm:p-5 rounded-xl border border-[var(--mcm-border)] shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-[var(--mcm-border)]">
                <div>
                  <h4 className="text-xs font-bold text-[var(--mcm-text)] uppercase">
                    Rentang Interval Nilai (Skala 0% – 100%)
                  </h4>
                  <p className="text-[11px] text-[var(--mcm-text-muted)]">
                    Sesuaikan batas skor &amp; catatan tindak lanjut. Perubahan langsung memperbarui status Tuntas/Remedial di Tabel Nilai &amp; Leger.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[var(--mcm-text-secondary)]">Batas Nilai Tuntas (KKTP Guru) &ge;</span>
                  <input
                    type="number"
                    disabled={readOnly}
                    min={0}
                    max={100}
                    value={config.nilai_tuntas_minimal ?? 75}
                    onChange={e => handleMinTuntasChange(Number(e.target.value))}
                    className="w-16 text-center font-mono font-bold py-1 px-2 border-2 border-emerald-500 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 text-xs disabled:opacity-70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(config.interval_items || []).map((interval, idx) => {
                  const styleMap: Record<string, { box: string; badge: string; label: string }> = {
                    "Remedial Total": {
                      box: "border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30",
                      badge: "bg-rose-200 text-rose-950",
                      label: "text-rose-700 dark:text-rose-300",
                    },
                    "Remedial Sebagian": {
                      box: "border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30",
                      badge: "bg-amber-200 text-amber-950",
                      label: "text-amber-700 dark:text-amber-300",
                    },
                    Tuntas: {
                      box: "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30",
                      badge: "bg-emerald-200 text-emerald-950",
                      label: "text-emerald-700 dark:text-emerald-300",
                    },
                    Pengayaan: {
                      box: "border-purple-300 dark:border-purple-800 bg-purple-50/70 dark:bg-purple-950/30",
                      badge: "bg-purple-200 text-purple-950",
                      label: "text-purple-700 dark:text-purple-300",
                    },
                  };
                  const st = styleMap[interval.kategori] || styleMap["Tuntas"];

                  return (
                    <div key={`${interval.kategori}-${idx}`} className={`p-3.5 rounded-xl border space-y-2 ${st.box}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            disabled={readOnly}
                            min={0}
                            max={100}
                            value={interval.min}
                            onChange={e => handleIntervalChange(idx, "min", Number(e.target.value))}
                            className="w-14 text-center font-mono font-bold text-xs py-0.5 px-1 rounded border border-[var(--mcm-border-strong)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] disabled:opacity-70"
                            aria-label={`Batas bawah ${interval.kategori}`}
                          />
                          <span className="font-bold text-xs text-[var(--mcm-text-secondary)]">–</span>
                          <input
                            type="number"
                            disabled={readOnly}
                            min={0}
                            max={100}
                            value={interval.max}
                            onChange={e => handleIntervalChange(idx, "max", Number(e.target.value))}
                            className="w-14 text-center font-mono font-bold text-xs py-0.5 px-1 rounded border border-[var(--mcm-border-strong)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] disabled:opacity-70"
                            aria-label={`Batas atas ${interval.kategori}`}
                          />
                        </div>
                        <span className={`text-[11px] font-bold uppercase ${st.label}`}>
                          {interval.kategori}
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        disabled={readOnly}
                        value={interval.tindak_lanjut}
                        onChange={e => handleIntervalChange(idx, "tindak_lanjut", e.target.value)}
                        className="w-full text-[11px] p-2 rounded border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)] leading-snug disabled:opacity-70"
                        placeholder="Deskripsi tindak lanjut..."
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= 3 FUNGSI KKTP BAGI GURU MAPEL ================= */}
          <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 space-y-2.5">
            <h4 className="text-xs font-bold uppercase text-[var(--mcm-text)] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              3 Fungsi Pokok KKTP bagi Guru Mata Pelajaran
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <div className="bg-[var(--mcm-surface)] p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/60">
                <span className="font-bold text-emerald-800 dark:text-emerald-300 block mb-0.5">1. Alat Ukur Penilaian</span>
                <p className="text-[11px] text-[var(--mcm-text-secondary)]">
                  Menjadi acuan menyusun soal, kuis, atau rubrik penilaian harian agar sesuai dengan TP.
                </p>
              </div>
              <div className="bg-[var(--mcm-surface)] p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/60">
                <span className="font-bold text-blue-800 dark:text-blue-300 block mb-0.5">2. Evaluasi Pembelajaran</span>
                <p className="text-[11px] text-[var(--mcm-text-secondary)]">
                  Membantu melihat materi mana yang belum dipahami siswa di kelas ini.
                </p>
              </div>
              <div className="bg-[var(--mcm-surface)] p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/60">
                <span className="font-bold text-purple-800 dark:text-purple-300 block mb-0.5">3. Dasar Tindak Lanjut</span>
                <p className="text-[11px] text-[var(--mcm-text-secondary)]">
                  Menentukan siswa yang perlu bimbingan remedial atau materi pengayaan.
                </p>
              </div>
            </div>
          </div>

          {/* Catatan Refleksi Guru */}
          <div className="bg-[var(--mcm-surface)] p-4 rounded-xl border border-[var(--mcm-border)] shadow-xs space-y-1.5">
            <label className="text-xs font-bold uppercase text-[var(--mcm-text)] flex items-center gap-1.5">
              Catatan Evaluasi Guru Mapel:
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={config.catatan_refleksi || ""}
              onChange={e => setConfig(prev => ({ ...prev, catatan_refleksi: e.target.value }))}
              placeholder="Catatan perkembangan pembelajaran kelas ini..."
              className="w-full text-xs p-2.5 rounded-lg border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] font-medium text-[var(--mcm-text)] placeholder:text-[var(--mcm-text-muted)] focus:bg-[var(--mcm-surface)] focus:outline-none focus:border-emerald-600 disabled:opacity-70"
            />
          </div>

        </div>

        {/* ================= FOOTER ACTIONS ================= */}
        <div className="p-4 bg-[var(--mcm-surface)] border-t border-[var(--mcm-border)] flex flex-wrap items-center justify-between gap-3">
          {!readOnly ? (
            <button
              type="button"
              onClick={handleResetConfirm}
              className="btn-secondary text-xs px-3.5 py-2 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[var(--mcm-text-muted)]" />
              <span>Pulihkan Template Bawaan</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary text-xs px-4 py-2"
            >
              {readOnly ? "Tutup" : "Batal"}
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={handleSave}
                className="btn-primary px-5 py-2 text-xs flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Pengaturan KKTP</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
