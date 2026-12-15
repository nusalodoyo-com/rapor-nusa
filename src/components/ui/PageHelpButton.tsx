"use client";

import React, { useEffect, useRef, useState } from "react";
import { HelpCircle, BookOpen, X } from "lucide-react";
import type { OnboardingRoleKey } from "./RoleOnboardingModal";

const PAGE_HELP_TIPS: Record<OnboardingRoleKey, { title: string; items: string[] }> = {
  admin: {
    title: "Bantuan Halaman Admin",
    items: [
      "Gunakan menu Persiapan untuk melengkapi Siswa, Guru, Mapel, Plotting, dan Wali Kelas.",
      "Klik kartu atau sel di Dashboard Nilai untuk mengecek mapel yang belum terisi.",
      "Tekan Ctrl/Cmd+K untuk mencari siswa atau guru secara instan.",
      "Gunakan menu Hasil untuk mengunduh Leger dan mencetak Rapor kelas.",
    ],
  },
  guru: {
    title: "Bantuan Halaman Guru Mapel",
    items: [
      "Pastikan total bobot Formatif, STS, dan SAS tepat 100% sebelum mengisi nilai.",
      "Gunakan tombol Enter, Tab, atau Panah untuk berpindah sel seperti spreadsheet.",
      "Anda dapat menempel (Ctrl+V) kolom angka langsung dari Excel atau klik tombol Unduh Template & Impor Nilai di bilah atas tabel.",
      "Semua perubahan tersimpan otomatis; cek status simpan di bilah atas tabel.",
    ],
  },
  wali: {
    title: "Bantuan Halaman Wali Kelas",
    items: [
      "Pantau kelengkapan nilai tiap mapel pada langkah 1, lalu klik Ingatkan pada mapel yang sudah ada gurunya bila masih kosong.",
      "Lengkapi absensi, sikap, catatan wali, dan prestasi pada langkah 2 (simpan otomatis), serta pantau ringkasan ekskul.",
      "Periksa pratinjau rapor tiap siswa di langkah 3 sebelum mencetak massal dan mengunduh Leger di langkah 4.",
    ],
  },
  kamad: {
    title: "Bantuan Kepala Madrasah",
    items: [
      "Pantau persentase kelengkapan nilai per tingkat dan rombel pada semester aktif.",
      "Gunakan pemilih periode di bilah atas untuk membandingkan semester sebelumnya.",
      "Buka lonceng notifikasi untuk melihat pengingat tenggat dan kelas yang belum selesai.",
    ],
  },
};

export interface PageHelpButtonProps {
  role: OnboardingRoleKey;
  onReplayOnboarding?: () => void;
}

export function PageHelpButton({ role, onReplayOnboarding }: PageHelpButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const help = PAGE_HELP_TIPS[role] || PAGE_HELP_TIPS.guru;

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="min-h-[44px] min-w-[44px] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] inline-flex items-center justify-center transition-colors cursor-pointer"
        aria-label="Bantuan halaman ini"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Bantuan halaman ini"
      >
        <HelpCircle className="w-4 h-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={help.title}
          className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] overflow-hidden z-50"
        >
          <div className="px-4 py-3 border-b border-[var(--mcm-border)] bg-[var(--mcm-cream)] flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[var(--mcm-text)]">{help.title}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-w-[36px] min-h-[36px] -mr-1.5 inline-flex items-center justify-center rounded-md text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)]"
              aria-label="Tutup bantuan"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <ul className="px-4 py-3 space-y-2.5 text-[13px] text-[var(--mcm-text-secondary)] leading-relaxed list-disc pl-8">
            {help.items.map((tip, idx) => (
              <li key={idx}>{tip}</li>
            ))}
          </ul>

          {onReplayOnboarding && (
            <div className="px-4 py-2.5 border-t border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/60">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onReplayOnboarding();
                }}
                className="w-full min-h-[44px] px-3 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary-soft)] hover:bg-[var(--mcm-primary-border)]/40 text-[var(--mcm-success-text)] border border-[var(--mcm-primary-border)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>
                  {role === "guru" || role === "wali"
                    ? "Mulai Tur Interaktif"
                    : "Ulangi Panduan Awal"}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
