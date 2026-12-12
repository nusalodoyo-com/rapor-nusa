"use client";

import React, { useEffect, useState } from "react";
import { X, ChevronLeft, ChevronRight, CheckCircle2, Sparkles } from "lucide-react";

export type OnboardingRoleKey = "admin" | "guru" | "wali" | "kamad";

interface OnboardingStep {
  title: string;
  description: string;
  tip: string;
}

const ROLE_STEPS: Record<OnboardingRoleKey, { heading: string; steps: OnboardingStep[] }> = {
  admin: {
    heading: "Panduan Cepat Admin Madrasah",
    steps: [
      {
        title: "1. Siapkan Data Dasar",
        description: "Pastikan data Siswa, Guru & Akun, serta Mapel & Ekskul pada menu Persiapan sudah terisi.",
        tip: "Gunakan tombol Impor Excel untuk memasukkan ratusan data sekaligus.",
      },
      {
        title: "2. Plotting Mengajar & Wali Kelas",
        description: "Tetapkan guru ke tiap kelas dan tunjuk wali kelas untuk seluruh rombel aktif.",
        tip: "Menu yang masih bertitik kuning berarti datanya belum lengkap.",
      },
      {
        title: "3. Pantau Dashboard Nilai",
        description: "Pantau progres pengisian nilai per kelas dalam tampilan Matriks, Grid, atau Daftar.",
        tip: "Klik sel atau kartu kelas untuk melihat rincian mapel yang belum diisi.",
      },
      {
        title: "4. Unduh Leger & Cetak Rapor",
        description: "Setelah nilai lengkap, unduh Leger kelas atau cetak Rapor siswa di menu Hasil.",
        tip: "Atur tanggal rapor dan tenggat input di menu Pengaturan & Backup.",
      },
    ],
  },
  guru: {
    heading: "Panduan Cepat Guru Mapel",
    steps: [
      {
        title: "1. Pilih Kelas & Mata Pelajaran",
        description: "Pilih kartu kelas pada bagian Lanjutkan Pekerjaan yang paling mendesak.",
        tip: "Jika merangkap Wali Kelas, gunakan tombol pemilih peran di bilah atas.",
      },
      {
        title: "2. Atur Bobot Penilaian",
        description: "Sesuaikan persentase bobot Harian, STS, dan SAS hingga total tepat 100%.",
        tip: "Nilai Akhir otomatis dihitung dan tidak perlu diedit manual.",
      },
      {
        title: "3. Isi atau Impor Nilai",
        description: "Ketik langsung dengan tombol Enter/Tab/Panah, tempel dari Excel, atau impor berkas di menu Lainnya.",
        tip: "Nilai otomatis tersimpan. Gunakan tombol Urungkan jika perlu membatalkan.",
      },
      {
        title: "4. Finalisasi & Unduh RDM",
        description: "Periksa siswa yang belum terisi lewat filter, lalu kirim nilai atau unduh template RDM siap unggah.",
        tip: "Gunakan tombol bantuan (?) di kanan atas kapan saja untuk melihat panduan.",
      },
    ],
  },
  wali: {
    heading: "Panduan Cepat Wali Kelas",
    steps: [
      {
        title: "1. Pantau Kelengkapan Mapel",
        description: "Periksa daftar mata pelajaran di kelas Anda dan ingatkan guru yang belum menuntaskan nilai.",
        tip: "Status hijau berarti seluruh siswa sudah ternilai.",
      },
      {
        title: "2. Isi Data Pendukung Siswa",
        description: "Lengkapi absensi (Sakit/Izin/Alpa), catatan wali kelas, ekstrakurikuler, dan prestasi.",
        tip: "Tersedia templat kalimat catatan agar pengisian lebih cepat.",
      },
      {
        title: "3. Pratinjau Rapor Per Siswa",
        description: "Tinjau tampilan rapor tiap siswa sebelum dicetak untuk memastikan tidak ada data kosong.",
        tip: "Gunakan tombol Sebelumnya/Berikutnya untuk berpindah siswa.",
      },
      {
        title: "4. Cetak Rapor & Leger Kelas",
        description: "Cetak rapor satu siswa atau seluruh kelas sekaligus dalam format siap bagi.",
        tip: "Anda selalu dapat membuka ulang panduan ini dari tombol (?) di bilah atas.",
      },
    ],
  },
  kamad: {
    heading: "Panduan Cepat Kepala Madrasah",
    steps: [
      {
        title: "1. Pantau Progres Madrasah",
        description: "Lihat ringkasan kelengkapan nilai seluruh rombel secara langsung pada semester aktif.",
        tip: "Gunakan pemilih periode di bilah atas untuk meninjau semester sebelumnya.",
      },
      {
        title: "2. Tinjau Rombel Tertinggal",
        description: "Cek kelas yang belum terisi melalui kartu ringkasan atau lonceng notifikasi tenggat.",
        tip: "Tanda kuning menandakan perlu perhatian, merah hanya untuk lewat tenggat.",
      },
      {
        title: "3. Akses Leger & Laporan",
        description: "Buka Leger atau cetak laporan akademik sebagai bahan evaluasi akhir semester.",
        tip: "Gunakan pencarian cepat (Ctrl/Cmd+K) untuk menemukan data siswa atau guru.",
      },
    ],
  },
};

export interface RoleOnboardingModalProps {
  open: boolean;
  role: OnboardingRoleKey;
  onClose: () => void;
  onComplete: () => void;
}

export function RoleOnboardingModal({
  open,
  role,
  onClose,
  onComplete,
}: RoleOnboardingModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const config = ROLE_STEPS[role] || ROLE_STEPS.guru;
  const totalSteps = config.steps.length;
  const currentStep = config.steps[stepIndex] || config.steps[0];
  const isLast = stepIndex >= totalSteps - 1;

  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open, role]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-md rounded-[var(--mcm-radius-lg)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[var(--mcm-cream)] border-b border-[var(--mcm-cream-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] border border-[var(--mcm-primary-border)] inline-flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="onboarding-title" className="text-[15px] font-bold text-[var(--mcm-text)] truncate">
                {config.heading}
              </h2>
              <p className="text-[12px] text-[var(--mcm-text-muted)] tabular-nums">
                Langkah {stepIndex + 1} dari {totalSteps}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] transition-colors"
            aria-label="Tutup panduan awal"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step Content */}
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {config.steps.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  idx <= stepIndex ? "bg-[var(--mcm-primary)]" : "bg-[var(--mcm-border)]"
                }`}
              />
            ))}
          </div>

          <div className="space-y-2">
            <h3 className="text-[16px] font-bold text-[var(--mcm-text)] leading-snug">
              {currentStep.title}
            </h3>
            <p className="text-[14px] text-[var(--mcm-text-secondary)] leading-relaxed">
              {currentStep.description}
            </p>
          </div>

          <div className="rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary-soft)] border border-[var(--mcm-primary-border)] px-3.5 py-2.5 text-[13px] text-[var(--mcm-success-text)] leading-relaxed">
            <strong className="font-semibold">Tips: </strong>
            {currentStep.tip}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/60 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3 rounded-[var(--mcm-radius-sm)] text-[13px] font-medium text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface)] transition-colors"
          >
            Lewati
          </button>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex(i => Math.max(0, i - 1))}
                className="min-h-[44px] px-3.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[13px] font-semibold text-[var(--mcm-text-secondary)] inline-flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>Kembali</span>
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="min-h-[44px] px-4 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary)] hover:bg-[var(--mcm-primary-hover)] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Mulai Bekerja</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex(i => Math.min(totalSteps - 1, i + 1))}
                className="min-h-[44px] px-4 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary)] hover:bg-[var(--mcm-primary-hover)] text-white text-[13px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <span>Lanjut</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
