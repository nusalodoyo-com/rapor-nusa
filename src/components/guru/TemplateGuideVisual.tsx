"use client";

import React, { useState } from "react";
import { CheckCircle2, XCircle, Lock, FileSpreadsheet, Sparkles } from "lucide-react";

export interface TemplateGuideVisualProps {
  /** Mode ringkas untuk kartu Tur Interaktif; mode penuh (3 tab) untuk Modal Impor Excel */
  compact?: boolean;
}

/**
 * Ilustrasi SVG animasi pedoman pengisian Template Nilai Excel (.xlsx)
 * Ramah guru awam, tanpa dependensi tambahan, dan menghormati prefers-reduced-motion.
 */
export default function TemplateGuideVisual({ compact = false }: TemplateGuideVisualProps) {
  const [activeTab, setActiveTab] = useState<"contoh" | "alur" | "aturan">("contoh");

  if (compact) {
    return (
      <div className="rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/60 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--mcm-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--mcm-primary)]" aria-hidden="true" />
            <span>Contoh Pengisian Template Excel</span>
          </span>
          <span className="text-[10px] font-medium text-[var(--mcm-text-muted)]">Angka 0–100</span>
        </div>

        <SpreadsheetExampleSvg compact />

        <div className="grid grid-cols-2 gap-1.5 text-[11px] leading-snug">
          <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-1.5 text-emerald-900 dark:text-emerald-200 flex items-start gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Benar:</strong> isi angka <code>0–100</code>; sel kosong tidak menghapus nilai lama.
            </span>
          </div>
          <div className="rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-2 py-1.5 text-rose-900 dark:text-rose-200 flex items-start gap-1.5">
            <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Hindari:</strong> ubah NIS/Nama, ketik huruf (<code>&quot;A+&quot;</code>), atau angka <code>&gt;100</code>.
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-emerald-200/90 bg-white overflow-hidden shadow-xs">
      {/* Header & Tabs */}
      <div className="px-4 py-2.5 bg-emerald-50/70 border-b border-emerald-200/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span className="text-xs font-bold text-emerald-950">
            Pedoman Visual Pengisian Template Nilai (.xlsx)
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Bagian pedoman template nilai"
          className="inline-flex rounded-lg bg-white/90 p-0.5 border border-emerald-200 text-[11px]"
        >
          {[
            { id: "contoh" as const, label: "Contoh Benar & Salah" },
            { id: "alur" as const, label: "Alur 3 Langkah" },
            { id: "aturan" as const, label: "Aturan Penting" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Panel Isi */}
      <div className="p-4">
        {activeTab === "contoh" && (
          <div className="space-y-3">
            <SpreadsheetExampleSvg />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2">
                <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold text-slate-800">Kolom Abu-Abu (Terkunci)</p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    <strong>No, NIS, NISN, &amp; Nama</strong> jangan dihapus, diubah, atau diacak urutannya agar sistem mencocokkan siswa dengan akurat.
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold text-emerald-950">Cara Isi yang Benar</p>
                  <p className="text-[11px] text-emerald-900 mt-0.5 leading-snug">
                    Ketik angka bulat <strong>0–100</strong> pada kolom PH1–PH6, STS, atau SAS. Biarkan kosong jika belum ada ujian.
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-rose-50/80 border border-rose-200 flex items-start gap-2">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold text-rose-950">Kesalahan yang Ditolak</p>
                  <p className="text-[11px] text-rose-900 mt-0.5 leading-snug">
                    Angka <strong>&gt; 100</strong> (mis. 105), angka minus, atau teks huruf (<code>&quot;Baik&quot;</code>, <code>&quot;A+&quot;</code>) akan ditandai merah otomatis saat pratinjau.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "alur" && (
          <div className="space-y-3">
            <WorkflowFlowSvg />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="font-bold text-emerald-900">1. Unduh Template Resmi</p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                  Klik <strong>Unduh Template</strong> agar nama siswa, NIS, dan urutan abjad A–Z otomatis sesuai kelas aktif.
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="font-bold text-emerald-900">2. Isi Nilai di Excel</p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                  Isi judul materi di baris atas lalu ketik nilai siswa (0–100). Boleh dikerjakan bertahap (mis. PH1 dulu).
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="font-bold text-emerald-900">3. Unggah &amp; Cek Pratinjau</p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                  Tarik file <code>.xlsx</code> ke kotak unggah. Sistem menampilkan perbandingan nilai lama vs baru sebelum diterapkan.
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === "aturan" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                AMAN BERTAHAP
              </span>
              <p className="font-bold text-slate-900">Sel Kosong = Tidak Menimpa</p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Jika Anda hanya mengisi kolom <strong>PH2</strong> lalu kolom <strong>PH1</strong> dibiarkan kosong, nilai PH1 yang sudah tersimpan di aplikasi tetap aman.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                ANGKA NOL SAH
              </span>
              <p className="font-bold text-slate-900">Bedakan &ldquo;0&rdquo; dan Kosong</p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Mengetik angka <strong>0</strong> dibaca sebagai nilai nol yang sah. Jika siswa belum ikut ujian, <strong>biarkan sel kosong</strong>.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-rose-50/70 border border-rose-200 space-y-1">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                HAPUS NILAI
              </span>
              <p className="font-bold text-slate-900">Gunakan Kata &ldquo;HAPUS&rdquo;</p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Untuk menghapus nilai yang terlanjur tersimpan, ketik <code className="px-1 py-0.5 rounded bg-white border border-rose-200 font-mono text-rose-700 font-semibold">HAPUS</code> di sel tersebut. Anda tetap dapat membatalkan lewat <strong>Riwayat Impor</strong>.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * SVG animasi tabel contoh Excel: kolom terkunci (abu-abu), sel aktif berdenyut, contoh benar (hijau) & salah (merah)
 */
function SpreadsheetExampleSvg({ compact = false }: { compact?: boolean }) {
  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox="0 0 640 208"
        role="img"
        aria-label="Ilustrasi contoh pengisian template Excel nilai siswa: kolom NIS dan Nama terkunci abu-abu, kolom PH1 sampai SAS diisi angka 0 sampai 100"
        className={`w-full h-auto block rounded-lg border border-slate-200 bg-white ${
          compact ? "min-w-[300px]" : "min-w-[460px]"
        }`}
      >
        <style>{`
          .rn-pulse-cell {
            animation: rnCellPulse 2.4s ease-in-out infinite;
          }
          .rn-check-pop {
            animation: rnPop 2.4s ease-in-out infinite;
          }
          @keyframes rnCellPulse {
            0%, 100% { stroke-width: 2; stroke: #059669; }
            50% { stroke-width: 3; stroke: #10b981; }
          }
          @keyframes rnPop {
            0%, 100% { opacity: 0.85; }
            50% { opacity: 1; }
          }
          @media (prefers-reduced-motion: reduce) {
            .rn-pulse-cell, .rn-check-pop { animation: none !important; }
          }
        `}</style>

        {/* Excel Window Top Chrome */}
        <rect x="0" y="0" width="640" height="26" fill="#166534" />
        <circle cx="14" cy="13" r="4" fill="#86efac" opacity="0.85" />
        <circle cx="28" cy="13" r="4" fill="#fde047" opacity="0.85" />
        <circle cx="42" cy="13" r="4" fill="#fca5a5" opacity="0.85" />
        <text x="58" y="17" fill="#ffffff" fontSize="10.5" fontWeight="700" fontFamily="system-ui, sans-serif">
          Template_Nilai_Terintegrasi.xlsx — Contoh Isi Benar vs Salah
        </text>

        {/* Column Header Row (Row 3) */}
        <g fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700">
          {/* Locked headers */}
          <rect x="0" y="26" width="38" height="28" fill="#64748b" stroke="#475569" strokeWidth="0.8" />
          <text x="19" y="44" textAnchor="middle" fill="#ffffff">No</text>

          <rect x="38" y="26" width="76" height="28" fill="#64748b" stroke="#475569" strokeWidth="0.8" />
          <text x="76" y="44" textAnchor="middle" fill="#ffffff">🔒 NIS</text>

          <rect x="114" y="26" width="166" height="28" fill="#64748b" stroke="#475569" strokeWidth="0.8" />
          <text x="197" y="44" textAnchor="middle" fill="#ffffff">🔒 Nama Siswa (A–Z)</text>

          {/* Editable score headers */}
          <rect x="280" y="26" width="88" height="28" fill="#15803d" stroke="#166534" strokeWidth="0.8" />
          <text x="324" y="44" textAnchor="middle" fill="#ffffff">PH 1 (0–100)</text>

          <rect x="368" y="26" width="88" height="28" fill="#15803d" stroke="#166534" strokeWidth="0.8" />
          <text x="412" y="44" textAnchor="middle" fill="#ffffff">PH 2 (0–100)</text>

          <rect x="456" y="26" width="90" height="28" fill="#b45309" stroke="#92400e" strokeWidth="0.8" />
          <text x="501" y="44" textAnchor="middle" fill="#ffffff">STS (0–100)</text>

          <rect x="546" y="26" width="94" height="28" fill="#1d4ed8" stroke="#1e40af" strokeWidth="0.8" />
          <text x="593" y="44" textAnchor="middle" fill="#ffffff">SAS (0–100)</text>
        </g>

        {/* Row 1: BENAR (Lengkap & Angka Valid) */}
        <g fontFamily="system-ui, sans-serif" fontSize="10.5">
          <rect x="0" y="54" width="38" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="19" y="76" textAnchor="middle" fill="#475569" fontWeight="600">1</text>

          <rect x="38" y="54" width="76" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="76" y="76" textAnchor="middle" fill="#334155">261001</text>

          <rect x="114" y="54" width="166" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="124" y="76" fill="#1e293b" fontWeight="600">ABDUL AZIS</text>

          {/* Animated active valid cell */}
          <rect x="281" y="55" width="86" height="34" fill="#ecfdf5" className="rn-pulse-cell" rx="2" />
          <text x="324" y="76" textAnchor="middle" fill="#065f46" fontWeight="700">85  ✓</text>

          <rect x="368" y="54" width="88" height="36" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="412" y="76" textAnchor="middle" fill="#065f46" fontWeight="700">88  ✓</text>

          <rect x="456" y="54" width="90" height="36" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="501" y="76" textAnchor="middle" fill="#065f46" fontWeight="700">82  ✓</text>

          <rect x="546" y="54" width="94" height="36" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="593" y="76" textAnchor="middle" fill="#065f46" fontWeight="700">90  ✓</text>
        </g>

        {/* Row 2: BENAR (Bertahap — sebagian kosong aman) */}
        <g fontFamily="system-ui, sans-serif" fontSize="10.5">
          <rect x="0" y="90" width="38" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="19" y="112" textAnchor="middle" fill="#475569" fontWeight="600">2</text>

          <rect x="38" y="90" width="76" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="76" y="112" textAnchor="middle" fill="#334155">261002</text>

          <rect x="114" y="90" width="166" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="124" y="112" fill="#1e293b" fontWeight="600">AISYAH RAHMA</text>

          <rect x="280" y="90" width="88" height="36" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="324" y="112" textAnchor="middle" fill="#065f46" fontWeight="700">78  ✓</text>

          <rect x="368" y="90" width="88" height="36" fill="#fefce8" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="412" y="111" textAnchor="middle" fill="#854d0e" fontSize="9.5" fontStyle="italic">(kosong = aman)</text>

          <rect x="456" y="90" width="90" height="36" fill="#fefce8" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="501" y="111" textAnchor="middle" fill="#854d0e" fontSize="9.5" fontStyle="italic">(isi nanti)</text>

          <rect x="546" y="90" width="94" height="36" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="593" y="112" textAnchor="middle" fill="#065f46" fontWeight="700">84  ✓</text>
        </g>

        {/* Row 3: SALAH (Contoh yang Ditolak Sistem) */}
        <g fontFamily="system-ui, sans-serif" fontSize="10.5">
          <rect x="0" y="126" width="38" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="19" y="148" textAnchor="middle" fill="#475569" fontWeight="600">3</text>

          <rect x="38" y="126" width="76" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="76" y="148" textAnchor="middle" fill="#334155">261003</text>

          <rect x="114" y="126" width="166" height="36" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="124" y="148" fill="#1e293b" fontWeight="600">BUDI SANTOSO</text>

          <rect x="280" y="126" width="88" height="36" fill="#fff1f2" stroke="#fda4af" strokeWidth="1.2" />
          <text x="324" y="148" textAnchor="middle" fill="#be123c" fontWeight="700">105  ✕</text>

          <rect x="368" y="126" width="88" height="36" fill="#fff1f2" stroke="#fda4af" strokeWidth="1.2" />
          <text x="412" y="148" textAnchor="middle" fill="#be123c" fontWeight="700">&quot;A+&quot;  ✕</text>

          <rect x="456" y="126" width="90" height="36" fill="#fff1f2" stroke="#fda4af" strokeWidth="1.2" />
          <text x="501" y="148" textAnchor="middle" fill="#be123c" fontWeight="700">-10  ✕</text>

          <rect x="546" y="126" width="94" height="36" fill="#ecfdf5" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="593" y="148" textAnchor="middle" fill="#065f46" fontWeight="700">80  ✓</text>
        </g>

        {/* Legend Footer Strip */}
        <rect x="0" y="162" width="640" height="46" fill="#f8fafc" />
        <line x1="0" y1="162" x2="640" y2="162" stroke="#e2e8f0" strokeWidth="1" />

        <g fontFamily="system-ui, sans-serif" fontSize="10" className="rn-check-pop">
          <rect x="14" y="174" width="12" height="12" rx="3" fill="#e2e8f0" stroke="#94a3b8" />
          <text x="32" y="184" fill="#334155" fontWeight="600">Abu-abu: Jangan diubah</text>

          <rect x="174" y="174" width="12" height="12" rx="3" fill="#ecfdf5" stroke="#059669" />
          <text x="192" y="184" fill="#065f46" fontWeight="600">Hijau (✓): Angka 0–100 sah</text>

          <rect x="358" y="174" width="12" height="12" rx="3" fill="#fefce8" stroke="#ca8a04" />
          <text x="376" y="184" fill="#854d0e" fontWeight="600">Kosong: Nilai lama aman</text>

          <rect x="514" y="174" width="12" height="12" rx="3" fill="#fff1f2" stroke="#e11d48" />
          <text x="532" y="184" fill="#be123c" fontWeight="600">Merah (✕): Ditolak</text>
        </g>
      </svg>
    </div>
  );
}

/**
 * SVG animasi alur 3 langkah: Unduh Template -> Isi di Excel -> Impor & Pratinjau Aman
 */
function WorkflowFlowSvg() {
  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox="0 0 640 120"
        role="img"
        aria-label="Alur 3 langkah: Unduh Template Excel, Isi nilai angka 0 sampai 100 di Excel, lalu Impor dan cek pratinjau aman"
        className="w-full h-auto block min-w-[440px] rounded-lg border border-slate-200 bg-slate-50/70"
      >
        <style>{`
          .rn-flow-line {
            stroke-dasharray: 6 6;
            animation: rnDashFlow 1.6s linear infinite;
          }
          @keyframes rnDashFlow {
            to { stroke-dashoffset: -24; }
          }
          @media (prefers-reduced-motion: reduce) {
            .rn-flow-line { animation: none !important; }
          }
        `}</style>

        {/* Connectors */}
        <line x1="196" y1="60" x2="232" y2="60" stroke="#059669" strokeWidth="2.5" className="rn-flow-line" />
        <polygon points="232,55 242,60 232,65" fill="#059669" />

        <line x1="408" y1="60" x2="444" y2="60" stroke="#059669" strokeWidth="2.5" className="rn-flow-line" />
        <polygon points="444,55 454,60 444,65" fill="#059669" />

        {/* Step 1 Box */}
        <g fontFamily="system-ui, sans-serif">
          <rect x="20" y="20" width="176" height="80" rx="12" fill="#ffffff" stroke="#a7f3d0" strokeWidth="1.5" />
          <circle cx="46" cy="44" r="13" fill="#ecfdf5" stroke="#059669" strokeWidth="1.5" />
          <text x="46" y="48" textAnchor="middle" fill="#065f46" fontSize="11" fontWeight="800">1</text>
          <text x="68" y="43" fill="#0f172a" fontSize="11.5" fontWeight="700">Unduh Template</text>
          <text x="68" y="57" fill="#475569" fontSize="9.5">Daftar siswa &amp; NIS</text>
          <text x="34" y="84" fill="#059669" fontSize="9.5" fontWeight="600">↓ File .xlsx otomatis rapi</text>
        </g>

        {/* Step 2 Box */}
        <g fontFamily="system-ui, sans-serif">
          <rect x="242" y="20" width="166" height="80" rx="12" fill="#ffffff" stroke="#fde68a" strokeWidth="1.5" />
          <circle cx="268" cy="44" r="13" fill="#fefce8" stroke="#d97706" strokeWidth="1.5" />
          <text x="268" y="48" textAnchor="middle" fill="#92400e" fontSize="11" fontWeight="800">2</text>
          <text x="290" y="43" fill="#0f172a" fontSize="11.5" fontWeight="700">Isi di Excel</text>
          <text x="290" y="57" fill="#475569" fontSize="9.5">Ketik angka 0–100</text>
          <text x="256" y="84" fill="#b45309" fontSize="9.5" fontWeight="600">✎ Jangan ubah NIS/Nama</text>
        </g>

        {/* Step 3 Box */}
        <g fontFamily="system-ui, sans-serif">
          <rect x="454" y="20" width="166" height="80" rx="12" fill="#ffffff" stroke="#a7f3d0" strokeWidth="1.5" />
          <circle cx="480" cy="44" r="13" fill="#059669" />
          <text x="480" y="48" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="800">3</text>
          <text x="502" y="43" fill="#0f172a" fontSize="11.5" fontWeight="700">Impor Aman</text>
          <text x="502" y="57" fill="#475569" fontSize="9.5">Cek pratinjau dulu</text>
          <text x="468" y="84" fill="#065f46" fontSize="9.5" fontWeight="600">✓ Nilai lama tetap terjaga</text>
        </g>
      </svg>
    </div>
  );
}
