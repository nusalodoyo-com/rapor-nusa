"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  CheckCircle2,
  BookOpen,
  Layers,
  Sparkles,
  AlertCircle,
  Search,
  Check,
  X,
  Trash2,
} from "lucide-react";
import { getStandardKKM } from "@/lib/storage";
import { getTingkatFromKelas, isSameKelas, normalizeKelasKey } from "@/lib/grading";

export interface TeachingAssignmentPair {
  kode_mapel: string;
  nama_mapel: string;
  kelas: string;
}

interface Props {
  isOpen: boolean;
  onClose?: () => void;
  currentUser: { nama_user: string; role: string };
  allKelas: string[];
  allMapel: { kode: string; nama: string; kelompok?: string; kkm?: number }[];
  // Backward-compatible optional props
  currentKelas?: string;
  currentKodeMapel?: string;
  onLockSession?: (kodeMapel: string, kelas: string) => void;
  // Multi-select assignment props
  initialAssignments?: Array<{ kode_mapel: string; nama_mapel?: string; kelas: string }>;
  onSaveAssignments?: (pairs: TeachingAssignmentPair[]) => void;
  canDismiss?: boolean;
}

const TINGKAT_ROMAN: Record<number, string> = {
  7: "VII",
  8: "VIII",
  9: "IX",
  10: "X",
  11: "XI",
  12: "XII",
};

function makePairKey(kodeMapel: string, kelas: string): string {
  return `${kodeMapel.trim().toLowerCase()}::${normalizeKelasKey(kelas)}`;
}

export default function SessionLockModal({
  isOpen,
  onClose,
  currentUser,
  allKelas,
  allMapel,
  currentKelas,
  currentKodeMapel,
  onLockSession,
  initialAssignments,
  onSaveAssignments,
  canDismiss = false,
}: Props) {
  const [activeKodeMapel, setActiveKodeMapel] = useState<string>(
    currentKodeMapel || allMapel[0]?.kode || ""
  );
  const [selectedPairs, setSelectedPairs] = useState<TeachingAssignmentPair[]>([]);
  const [mapelSearch, setMapelSearch] = useState("");
  const [kelasSearch, setKelasSearch] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync state setiap kali modal dibuka dari initialAssignments
  useEffect(() => {
    if (!isOpen) return;

    const dedup = new Map<string, TeachingAssignmentPair>();
    const source = initialAssignments || [];

    for (const item of source) {
      if (!item.kode_mapel || !item.kelas) continue;
      const mapelMatch = allMapel.find(
        (m) => m.kode.toLowerCase() === item.kode_mapel.trim().toLowerCase()
      );
      const kelasMatch = allKelas.find((k) => isSameKelas(k, item.kelas));
      const kode = mapelMatch?.kode || item.kode_mapel.trim();
      const nama = mapelMatch?.nama || item.nama_mapel?.trim() || kode;
      const kelas = kelasMatch || item.kelas.trim();
      const key = makePairKey(kode, kelas);
      if (!dedup.has(key)) {
        dedup.set(key, { kode_mapel: kode, nama_mapel: nama, kelas });
      }
    }

    const synced = Array.from(dedup.values());
    setSelectedPairs(synced);
    setMapelSearch("");
    setKelasSearch("");
    setErrorMsg(null);

    if (
      currentKodeMapel &&
      allMapel.some((m) => m.kode.toLowerCase() === currentKodeMapel.toLowerCase())
    ) {
      const exact = allMapel.find(
        (m) => m.kode.toLowerCase() === currentKodeMapel.toLowerCase()
      );
      setActiveKodeMapel(exact?.kode || allMapel[0]?.kode || "");
    } else if (synced.length > 0) {
      setActiveKodeMapel(synced[0].kode_mapel);
    } else {
      setActiveKodeMapel(allMapel[0]?.kode || "");
    }
  }, [isOpen, initialAssignments, currentKodeMapel, allMapel, allKelas]);

  const activeMapelObj = useMemo(
    () =>
      allMapel.find((m) => m.kode.toLowerCase() === activeKodeMapel.toLowerCase()) ||
      allMapel[0],
    [allMapel, activeKodeMapel]
  );

  const selectedKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const p of selectedPairs) {
      set.add(makePairKey(p.kode_mapel, p.kelas));
    }
    return set;
  }, [selectedPairs]);

  // Jumlah kelas terpilih per kode_mapel (lowercase)
  const countByMapel = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of selectedPairs) {
      const key = p.kode_mapel.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [selectedPairs]);

  // Kelompokkan tingkat yang tersedia dari allKelas (mis. VII, VIII, IX atau X, XI, XII)
  const tingkatGroups = useMemo(() => {
    const groups = new Map<number, string[]>();
    for (const k of allKelas) {
      const t = getTingkatFromKelas(k);
      if (t !== null) {
        const list = groups.get(t) || [];
        list.push(k);
        groups.set(t, list);
      }
    }
    return Array.from(groups.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([tingkat, classes]) => ({
        tingkat,
        label: TINGKAT_ROMAN[tingkat] || String(tingkat),
        classes,
      }));
  }, [allKelas]);

  const filteredMapel = useMemo(() => {
    const q = mapelSearch.trim().toLowerCase();
    if (!q) return allMapel;
    return allMapel.filter(
      (m) =>
        m.nama.toLowerCase().includes(q) ||
        m.kode.toLowerCase().includes(q) ||
        (m.kelompok || "").toLowerCase().includes(q)
    );
  }, [allMapel, mapelSearch]);

  const filteredKelas = useMemo(() => {
    const q = kelasSearch.trim().toLowerCase();
    if (!q) return allKelas;
    return allKelas.filter((k) => k.toLowerCase().includes(q));
  }, [allKelas, kelasSearch]);

  // Ringkasan terpilih dikelompokkan per Mapel
  const groupedSelected = useMemo(() => {
    const map = new Map<
      string,
      { kode_mapel: string; nama_mapel: string; items: TeachingAssignmentPair[] }
    >();
    for (const p of selectedPairs) {
      const key = p.kode_mapel.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          kode_mapel: p.kode_mapel,
          nama_mapel: p.nama_mapel,
          items: [],
        });
      }
      map.get(key)!.items.push(p);
    }
    return Array.from(map.values());
  }, [selectedPairs]);

  // Tutup modal saat menekan tombol Escape bila onClose tersedia
  useEffect(() => {
    if (!isOpen || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeKKM = activeMapelObj
    ? activeMapelObj.kkm || getStandardKKM(activeMapelObj.kode, activeMapelObj.nama)
    : 75;

  const activeMapelSelectedCount = activeMapelObj
    ? countByMapel.get(activeMapelObj.kode.toLowerCase()) || 0
    : 0;

  const toggleKelasForActiveMapel = (kelas: string) => {
    if (!activeMapelObj) return;
    setErrorMsg(null);
    const targetKey = makePairKey(activeMapelObj.kode, kelas);
    setSelectedPairs((prev) => {
      const exists = prev.some((p) => makePairKey(p.kode_mapel, p.kelas) === targetKey);
      if (exists) {
        return prev.filter((p) => makePairKey(p.kode_mapel, p.kelas) !== targetKey);
      }
      return [
        ...prev,
        {
          kode_mapel: activeMapelObj.kode,
          nama_mapel: activeMapelObj.nama,
          kelas,
        },
      ];
    });
  };

  const toggleKelasBatchForActiveMapel = (kelasList: string[]) => {
    if (!activeMapelObj || kelasList.length === 0) return;
    setErrorMsg(null);
    const allAlreadySelected = kelasList.every((k) =>
      selectedKeySet.has(makePairKey(activeMapelObj.kode, k))
    );

    setSelectedPairs((prev) => {
      if (allAlreadySelected) {
        const removeKeys = new Set(kelasList.map((k) => makePairKey(activeMapelObj.kode, k)));
        return prev.filter((p) => !removeKeys.has(makePairKey(p.kode_mapel, p.kelas)));
      }
      const next = [...prev];
      const existing = new Set(prev.map((p) => makePairKey(p.kode_mapel, p.kelas)));
      for (const k of kelasList) {
        const key = makePairKey(activeMapelObj.kode, k);
        if (!existing.has(key)) {
          existing.add(key);
          next.push({
            kode_mapel: activeMapelObj.kode,
            nama_mapel: activeMapelObj.nama,
            kelas: k,
          });
        }
      }
      return next;
    });
  };

  const clearActiveMapel = () => {
    if (!activeMapelObj) return;
    const targetCode = activeMapelObj.kode.toLowerCase();
    setSelectedPairs((prev) => prev.filter((p) => p.kode_mapel.toLowerCase() !== targetCode));
  };

  const removeSinglePair = (kodeMapel: string, kelas: string) => {
    const key = makePairKey(kodeMapel, kelas);
    setSelectedPairs((prev) => prev.filter((p) => makePairKey(p.kode_mapel, p.kelas) !== key));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPairs.length === 0) {
      setErrorMsg("Pilih minimal 1 pasangan Mata Pelajaran dan Kelas terlebih dahulu.");
      return;
    }

    if (onSaveAssignments) {
      onSaveAssignments(selectedPairs);
    } else if (onLockSession) {
      const first = selectedPairs[0];
      onLockSession(first.kode_mapel, first.kelas);
    }
    if (onClose) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-800 to-teal-900 text-white px-5 py-4 sm:px-6 sm:py-5 relative shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0 shadow-inner">
                <Layers className="w-5 h-5 text-emerald-200" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold tracking-tight">
                  Pilih Tugas Mengajar (Mapel &amp; Kelas)
                </h3>
                <p className="text-xs text-emerald-100 font-medium mt-0.5 leading-snug">
                  Halo, <strong>{currentUser.nama_user}</strong>! Klik mata pelajaran di kiri, lalu
                  centang semua kelas yang Anda ajar di kanan. Bisa pilih lebih dari satu mapel &amp;
                  kelas.
                </p>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dan lewati pemilihan mapel"
                title="Tutup / Lewati pemilihan mapel"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Grid 2 Panel: Mapel (Kiri) & Kelas Multi-Select (Kanan) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Panel 1: Pilih Mata Pelajaran */}
              <div className="md:col-span-5 flex flex-col border border-slate-200 rounded-xl bg-slate-50/60 overflow-hidden">
                <div className="p-3 border-b border-slate-200 bg-white space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-emerald-700" />
                      <span>1. Pilih Mata Pelajaran</span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                      {allMapel.length} mapel
                    </span>
                  </div>
                  {allMapel.length > 6 && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={mapelSearch}
                        onChange={(e) => setMapelSearch(e.target.value)}
                        placeholder="Cari mata pelajaran..."
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}
                </div>

                <div className="p-2 space-y-1.5 max-h-64 md:max-h-72 overflow-y-auto">
                  {filteredMapel.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Mata pelajaran tidak ditemukan.
                    </div>
                  ) : (
                    filteredMapel.map((m) => {
                      const isActive =
                        activeMapelObj?.kode.toLowerCase() === m.kode.toLowerCase();
                      const count = countByMapel.get(m.kode.toLowerCase()) || 0;
                      const kkm = m.kkm && m.kkm >= 60 ? m.kkm : getStandardKKM(m.kode, m.nama);

                      return (
                        <button
                          key={m.kode}
                          type="button"
                          onClick={() => setActiveKodeMapel(m.kode)}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition flex items-center justify-between gap-2 ${
                            isActive
                              ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                              : count > 0
                                ? "bg-emerald-50/70 text-slate-900 border-emerald-200 hover:border-emerald-400"
                                : "bg-white text-slate-800 border-slate-200 hover:border-emerald-300 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{m.nama}</div>
                            <div
                              className={`text-[10px] font-mono ${
                                isActive ? "text-emerald-100" : "text-slate-500"
                              }`}
                            >
                              {m.kode} &bull; KKM {kkm}
                            </div>
                          </div>
                          {count > 0 && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                                isActive
                                  ? "bg-white text-emerald-800"
                                  : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              }`}
                            >
                              {count} kelas
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Panel 2: Pilih Beberapa Kelas untuk Mapel Aktif */}
              <div className="md:col-span-7 flex flex-col border border-slate-200 rounded-xl bg-white overflow-hidden">
                <div className="p-3 border-b border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-teal-700 shrink-0" />
                        <span className="truncate">
                          2. Pilih Kelas untuk{" "}
                          <span className="text-emerald-800">
                            {activeMapelObj?.nama || "-"}
                          </span>
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-500 block mt-0.5 tabular-nums">
                        KKM {activeKKM} &bull; {activeMapelSelectedCount} kelas terpilih untuk mapel
                        ini
                      </span>
                    </div>

                    <div className="relative w-full sm:w-44">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={kelasSearch}
                        onChange={(e) => setKelasSearch(e.target.value)}
                        placeholder="Cari kelas..."
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Tombol Cepat per Tingkat + Pilih Semua + Bersihkan */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {tingkatGroups.map((grp) => {
                      const allInTingkatSelected =
                        Boolean(activeMapelObj) &&
                        grp.classes.every((k) =>
                          selectedKeySet.has(makePairKey(activeMapelObj!.kode, k))
                        );
                      return (
                        <button
                          key={grp.tingkat}
                          type="button"
                          onClick={() => toggleKelasBatchForActiveMapel(grp.classes)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition ${
                            allInTingkatSelected
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50"
                          }`}
                        >
                          {allInTingkatSelected ? "✓ " : "+ "}Semua {grp.label} ({grp.classes.length})
                        </button>
                      );
                    })}
                    {(() => {
                      const allClassesSelected =
                        Boolean(activeMapelObj) &&
                        allKelas.length > 0 &&
                        allKelas.every((k) =>
                          selectedKeySet.has(makePairKey(activeMapelObj!.kode, k))
                        );
                      return (
                        <button
                          type="button"
                          onClick={() => toggleKelasBatchForActiveMapel(allKelas)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition ${
                            allClassesSelected
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100"
                          }`}
                        >
                          {allClassesSelected
                            ? `✓ Semua Terpilih (${allKelas.length})`
                            : `Pilih Semua (${allKelas.length})`}
                        </button>
                      );
                    })()}
                    {activeMapelSelectedCount > 0 && (
                      <button
                        type="button"
                        onClick={clearActiveMapel}
                        className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition"
                      >
                        Bersihkan Mapel Ini
                      </button>
                    )}
                  </div>
                </div>

                {/* Grid Checkbox/Pill Kelas */}
                <div className="p-3 max-h-60 md:max-h-64 overflow-y-auto">
                  {filteredKelas.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Kelas tidak ditemukan.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {filteredKelas.map((k) => {
                        const isChecked =
                          Boolean(activeMapelObj) &&
                          selectedKeySet.has(makePairKey(activeMapelObj!.kode, k));

                        return (
                          <button
                            key={k}
                            type="button"
                            title={`Kelas ${k}`}
                            onClick={() => toggleKelasForActiveMapel(k)}
                            className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-bold transition flex items-center justify-between gap-2 ${
                              isChecked
                                ? "bg-emerald-50 text-emerald-950 border-emerald-500 ring-1 ring-emerald-500/30 shadow-2xs"
                                : "bg-white text-slate-800 border-slate-200 hover:border-emerald-300 hover:bg-slate-50"
                            }`}
                          >
                            <span className="whitespace-nowrap">Kelas {k}</span>
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                isChecked
                                  ? "bg-emerald-600 border-emerald-600 text-white"
                                  : "bg-white border-slate-300"
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Ringkasan Langsung Daftar Tugas Mengajar Terpilih */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>
                    Daftar Tugas Mengajar Terpilih ({selectedPairs.length} Kelas–Mapel)
                  </span>
                </div>
                {selectedPairs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedPairs([])}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Hapus Semua</span>
                  </button>
                )}
              </div>

              {groupedSelected.length === 0 ? (
                <div className="p-3 rounded-lg border border-dashed border-slate-300 bg-white text-center text-xs text-slate-500">
                  Belum ada kelas &amp; mata pelajaran yang dipilih. Klik Mata Pelajaran di sebelah
                  kiri lalu centang satu atau lebih Kelas di sebelah kanan.
                </div>
              ) : (
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {groupedSelected.map((grp) => (
                    <div
                      key={grp.kode_mapel}
                      className="flex flex-wrap items-center gap-1.5 bg-white px-3 py-2 rounded-lg border border-slate-200"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveKodeMapel(grp.kode_mapel)}
                        className="text-xs font-extrabold text-emerald-900 hover:underline mr-1"
                      >
                        {grp.nama_mapel}:
                      </button>
                      {grp.items.map((pair) => (
                        <span
                          key={makePairKey(pair.kode_mapel, pair.kelas)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-200"
                        >
                          <span>{pair.kelas}</span>
                          <button
                            type="button"
                            onClick={() => removeSinglePair(pair.kode_mapel, pair.kelas)}
                            className="hover:text-rose-700 transition"
                            title={`Hapus ${pair.nama_mapel} — Kelas ${pair.kelas}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-snug">
                Daftar ini menyaring tampilan kelas &amp; mapel Anda dan otomatis terhubung ke Wali
                Kelas. Bisa diubah kapan saja.
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold text-slate-600">
              {selectedPairs.length > 0
                ? `${groupedSelected.length} Mata Pelajaran • ${selectedPairs.length} Kelas–Mapel siap disimpan`
                : "Minimal pilih 1 pasangan Mata Pelajaran & Kelas"}
            </span>
            <div className="flex items-center gap-2">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary px-4 py-2 text-xs font-bold"
                >
                  {(initialAssignments?.length || 0) === 0 ? "Lewati / Pilih Nanti" : "Batal"}
                </button>
              )}
              <button
                type="submit"
                disabled={selectedPairs.length === 0}
                className="btn-primary px-5 py-2 text-xs font-bold flex items-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Simpan Tugas Mengajar &amp; Mulai Mengisi</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
