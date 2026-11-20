"use client";

import React, { useState } from "react";
import { Lock, CheckCircle2, BookOpen, Layers, Sparkles, AlertCircle } from "lucide-react";
import { getStandardKKM } from "@/lib/storage";

interface Props {
  isOpen: boolean;
  onClose?: () => void;
  currentUser: { nama_user: string; role: string };
  allKelas: string[];
  allMapel: { kode: string; nama: string; kelompok?: string; kkm?: number }[];
  currentKelas: string;
  currentKodeMapel: string;
  onLockSession: (kodeMapel: string, kelas: string) => void;
  canDismiss?: boolean;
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
  canDismiss = false,
}: Props) {
  const [selectedMapel, setSelectedMapel] = useState(currentKodeMapel || (allMapel[0]?.kode || ""));
  const [selectedKelas, setSelectedKelas] = useState(currentKelas || (allKelas[0] || ""));

  if (!isOpen) return null;

  const activeMapelObj = allMapel.find(m => m.kode.toLowerCase() === selectedMapel.toLowerCase());
  const activeKKM = activeMapelObj ? getStandardKKM(activeMapelObj.kode, activeMapelObj.nama) : 80;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMapel || !selectedKelas) return;
    onLockSession(selectedMapel, selectedKelas);
    if (onClose) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-800 to-teal-900 text-white p-5 sm:p-6 text-center relative">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto mb-3 shadow-inner">
            <Lock className="w-6 h-6 text-emerald-300" />
          </div>
          <h3 className="text-lg font-black tracking-tight uppercase">
            Konfigurasi &amp; Kunci Sesi Mengajar
          </h3>
          <p className="text-xs text-emerald-100 font-medium mt-1 leading-snug">
            Selamat datang, <strong>{currentUser.nama_user}</strong>! Silakan pilih mata pelajaran dan kelas yang diampu untuk mengunci sesi kerja Anda.
          </p>
        </div>

        {/* Form Selection */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-800 uppercase flex items-center gap-1.5 mb-1.5">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <span>1. Mata Pelajaran yang Diampu:</span>
            </label>
            <select
              value={selectedMapel}
              onChange={e => setSelectedMapel(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 shadow-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-600 outline-none cursor-pointer"
            >
              {allMapel.map(m => {
                const kkm = getStandardKKM(m.kode, m.nama);
                return (
                  <option key={m.kode} value={m.kode}>
                    {m.nama} ({m.kode}) &bull; KKM: {kkm}
                  </option>
                );
              })}
            </select>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>Standar KKM Mapel Ini:</span>
              <span className="font-extrabold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                KKM {activeKKM}
              </span>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 uppercase flex items-center gap-1.5 mb-1.5">
              <Layers className="w-4 h-4 text-teal-700" />
              <span>2. Rombongan Belajar (Kelas):</span>
            </label>
            <select
              value={selectedKelas}
              onChange={e => setSelectedKelas(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 shadow-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-600 outline-none cursor-pointer"
            >
              {allKelas.map(k => (
                <option key={k} value={k}>
                  Kelas {k}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs text-slate-600">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Mengapa Sesi Ini Dikunci?</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Penguncian sesi menjamin seluruh template unduhan, olah nilai, dan impor nilai lokal terisolasi secara aman pada mata pelajaran dan kelas yang tepat tanpa risiko tertukar.
            </p>
          </div>

          <div className="pt-2 flex items-center gap-2">
            {canDismiss && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary flex-1 py-2.5 text-xs font-bold"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              className="btn-primary flex-1 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Kunci Sesi &amp; Mulai Mengisi</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
