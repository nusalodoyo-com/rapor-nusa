"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Sparkles,
  Compass,
  MousePointerClick,
  LayoutList,
  HelpCircle,
  Mail,
  RotateCcw,
} from "lucide-react";
import type { User, SchoolConfig } from "@/types";
import TemplateGuideVisual from "@/components/guru/TemplateGuideVisual";

export type InteractiveTourRole = "guru" | "wali";

interface TourStepConfig {
  id: string;
  category: "Alur Kerja Utama" | "Navigasi & Interaksi" | "Fungsi Menu" | "Bantuan";
  title: string;
  description: string;
  actionHint: string;
  /** CSS selector target yang disorot spotlight. Kosong = kartu pengantar di tengah layar. */
  targetSelector?: string;
  /** Fallback selector bila target utama tersembunyi (mis. sidebar di mobile). */
  fallbackSelector?: string;
  /** Daftar langkah ringkas khusus slide pengantar */
  workflowSteps?: string[];
  /** Tampilkan ilustrasi SVG animasi pedoman pengisian template Excel */
  showTemplateGuide?: boolean;
}

function getTourSteps(
  role: InteractiveTourRole,
  displayName: string,
  kelasDiampu: string,
  namaMadrasah: string
): TourStepConfig[] {
  const safeName = displayName || "Bapak/Ibu Guru";
  const safeMadrasah = namaMadrasah || "Madrasah";
  const kelasInfo =
    kelasDiampu && kelasDiampu !== "-" && kelasDiampu !== "Semua"
      ? ` (Kelas ${kelasDiampu})`
      : "";

  if (role === "wali") {
    return [
      {
        id: "wali-welcome",
        category: "Alur Kerja Utama",
        title: `Selamat Datang di Ruang Wali Kelas${kelasInfo}`,
        description: `Halo ${safeName}! Panduan singkat ini akan menunjukkan urutan kerja Wali Kelas di ${safeMadrasah} beserta letak tombol-tombol pentingnya.`,
        actionHint: "Klik Lanjut untuk melihat lokasi setiap menu langsung di layar, atau klik Lewati jika sudah paham.",
        workflowSteps: [
          "1. Pantau kelengkapan nilai dari seluruh guru mapel",
          "2. Lengkapi data pendukung (absensi, sikap, catatan wali & prestasi)",
          "3. Periksa pratinjau rapor tiap siswa sebelum dicetak",
          "4. Cetak rapor siswa & unduh Leger kelas",
        ],
      },
      {
        id: "wali-sidebar",
        category: "Fungsi Menu",
        title: "Menu Navigasi Khusus Wali Kelas",
        description:
          "Di sisi kiri tersedia seluruh menu tugas Wali Kelas: 4 tahap utama penyelesaian rapor serta pintasan cepat ke Absensi, Sikap, Ringkasan Ekskul (baca-saja), Catatan Wali, dan Prestasi.",
        actionHint: "Klik nama menu mana saja untuk langsung berpindah. Di layar HP, buka lewat tombol garis tiga (☰) di kiri atas.",
        targetSelector: '[data-tour="wali-sidebar"]',
        fallbackSelector: '[data-tour="navbar-mobile-menu"]',
      },
      {
        id: "wali-header",
        category: "Navigasi & Interaksi",
        title: "Identitas Kelas Binaan & Segarkan Data",
        description:
          "Area ini menampilkan kelas binaan aktif, periode semester, jumlah siswa, dan tombol Segarkan Data untuk mengambil nilai terbaru yang baru saja dikirim guru mapel.",
        actionHint: "Klik tombol Segarkan Data kapan saja jika ada guru mapel yang baru mengirim nilai.",
        targetSelector: '[data-tour="wali-header"]',
      },
      {
        id: "wali-stepper",
        category: "Alur Kerja Utama",
        title: "4 Tahap Penyelesaian Rapor",
        description:
          "Ikuti urutan langkah dari kiri ke kanan: Pantau Kelengkapan (klik Ingatkan pada mapel yang belum dikirim), isi Data Pendukung (tersimpan otomatis), cek Pratinjau Rapor, lalu Cetak & Leger.",
        actionHint: "Klik nomor langkah di bilah ini atau tombol Lanjut di bawah halaman untuk maju ke tahap berikutnya.",
        targetSelector: '[data-tour="wali-stepper"]',
      },
      {
        id: "wali-switcher",
        category: "Navigasi & Interaksi",
        title: "Bilah Atas: Ganti Peran, Semester & Profil",
        description:
          "Jika Anda juga mengajar mata pelajaran, gunakan pemilih peran di bilah atas untuk berpindah antara Ruang Wali Kelas dan Ruang Guru Mapel. Di sini juga terdapat pemilih semester, pencarian cepat, notifikasi, dan profil akun.",
        actionHint: "Klik tab Guru Mapel di bilah atas saat ingin mengisi nilai mata pelajaran yang Anda ampu.",
        targetSelector: '[data-tour="navbar-role-switcher"]',
        fallbackSelector: '[data-tour="navbar-controls"]',
      },
      {
        id: "wali-help",
        category: "Bantuan",
        title: "Butuh Bantuan atau Ingin Mengulang Tur?",
        description:
          "Anda sudah siap mengelola rapor kelas binaan! Jika suatu saat lupa letak tombol atau fungsi menu, buka tombol Bantuan (?) di pojok kanan atas atau menu Profil akun Anda.",
        actionHint: "Klik tombol ? lalu pilih Mulai Tur Interaktif untuk mengulang panduan ini kapan saja.",
        targetSelector: '[data-tour="navbar-help"]',
        fallbackSelector: '[data-tour="navbar-profile"]',
      },
    ];
  }

  return [
    {
      id: "guru-welcome",
      category: "Alur Kerja Utama",
      title: `Selamat Datang, ${safeName}!`,
      description: `Mari kenali alur pengisian nilai di ${safeMadrasah} dalam 1 menit. Tur interaktif ini akan menyorot langsung letak menu dan tombol penting di layar Anda.`,
      actionHint: "Klik Lanjut untuk memulai tur bertahap, atau klik Lewati bila ingin langsung bekerja.",
      workflowSteps: [
        "1. Pilih tugas mengajar (mata pelajaran & kelas yang diampu)",
        "2. Periksa bobot nilai Formatif, STS, dan SAS (total 100%)",
        "3. Isi nilai langsung di tabel atau unggah lewat Impor Excel",
        "4. Tinjau deskripsi Capaian Kompetensi otomatis",
        "5. Finalisasi & kirim nilai ke Wali Kelas",
      ],
    },
    {
      id: "guru-sidebar",
      category: "Fungsi Menu",
      title: "Menu Utama Ruang Guru Mapel",
      description:
        "Menu di sisi kiri dikelompokkan agar mudah dicari: Penilaian Akademik (5 langkah kerja), Tugas Mengajar (atur kelas/mapel & ekskul bagi pembina), serta Data & Impor (KKTP, Impor Excel, Riwayat Impor).",
      actionHint: "Klik salah satu menu di sisi kiri untuk berpindah halaman. Di HP/tablet, buka lewat tombol ☰ di kiri atas.",
      targetSelector: '[data-tour="guru-sidebar"]',
      fallbackSelector: '[data-tour="navbar-mobile-menu"]',
    },
    {
      id: "guru-stepper",
      category: "Alur Kerja Utama",
      title: "Penunjuk 5 Langkah Penilaian",
      description:
        "Bilah langkah ini menunjukkan posisi kerja Anda saat ini (Langkah 1 sampai 5). Anda dapat mengerjakan nilai secara bertahap — progres otomatis tersimpan meski belum selesai dalam sekali duduk.",
      actionHint: "Gunakan tombol Kembali dan Lanjut, atau klik langsung nomor langkah yang ingin dibuka.",
      targetSelector: '[data-tour="guru-stepper"]',
    },
    {
      id: "guru-context-excel",
      category: "Navigasi & Interaksi",
      title: "Pilih Kelas/Mapel & Tombol Impor Excel",
      description:
        "Di bar ini Anda bisa berpindah kelas dan mata pelajaran, melihat bobot aktif, serta langsung mengklik Unduh Template atau Impor Nilai tanpa perlu mencari di menu tersembunyi.",
      actionHint: "Ingin kerja di Excel? Klik Unduh Template → isi nilai di komputer → klik Impor Nilai (pratinjau aman sebelum disimpan).",
      targetSelector: '[data-tour="guru-excel-actions"]',
      fallbackSelector: '[data-tour="guru-context-bar"]',
    },
    {
      id: "guru-template-guide",
      category: "Alur Kerja Utama",
      title: "Cara Mengisi Template Excel Tanpa Salah",
      description:
        "Perhatikan contoh di bawah: jangan ubah kolom abu-abu (No, NIS, Nama). Cukup isi angka 0–100 pada kolom PH1–PH6, STS, atau SAS. Anda bisa mengisi secara bertahap tanpa takut nilai lama hilang.",
      actionHint: "Pedoman lengkap (beserta alur 3 langkah & cara hapus nilai) juga selalu bisa dibuka langsung di dalam jendela Impor Nilai.",
      showTemplateGuide: true,
    },
    {
      id: "guru-navbar",
      category: "Navigasi & Interaksi",
      title: "Bilah Atas: Semester, Peran, Cari & Profil",
      description:
        "Gunakan bilah atas untuk memilih Semester aktif, berpindah ke Ruang Wali Kelas (bila merangkap), mencari siswa/guru (⌘K), mengubah tampilan gelap/terang, cek notifikasi, atau mengubah kata sandi di menu Profil.",
      actionHint: "Klik nama/inisial Anda di pojok kanan atas untuk Pengaturan Akun, ubah sandi, atau keluar.",
      targetSelector: '[data-tour="navbar-controls"]',
      fallbackSelector: '[data-tour="navbar-profile"]',
    },
    {
      id: "guru-help",
      category: "Bantuan",
      title: "Siap Mulai! Cara Mengulang Panduan",
      description:
        "Selesai! Setelah menutup tur ini, Anda bisa langsung memilih Tugas Mengajar atau mengisi nilai siswa. Semua perubahan nilai disimpan otomatis oleh sistem.",
      actionHint: "Kapan pun butuh panduan ulang, klik ikon ? di kanan atas (atau menu Profil di HP) lalu pilih Mulai Tur Interaktif.",
      targetSelector: '[data-tour="navbar-help"]',
      fallbackSelector: '[data-tour="navbar-profile"]',
    },
  ];
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface InteractiveOnboardingTourProps {
  open: boolean;
  role: InteractiveTourRole;
  currentUser: User;
  config: SchoolConfig;
  onClose: () => void;
  onComplete: () => void;
  onOpenProfile?: () => void;
}

export default function InteractiveOnboardingTour({
  open,
  role,
  currentUser,
  config,
  onClose,
  onComplete,
  onOpenProfile,
}: InteractiveOnboardingTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const userName = currentUser?.nama_user || "Bapak/Ibu Guru";
  const userKelas = currentUser?.kelas_diampu || "";
  const madrasahName = config?.nama_madrasah || "Madrasah";

  const steps = useMemo(
    () => getTourSteps(role, userName, userKelas, madrasahName),
    [role, userName, userKelas, madrasahName]
  );
  const totalSteps = steps.length;
  const safeIndex = Math.min(Math.max(0, stepIndex), Math.max(0, totalSteps - 1));
  const currentStep = steps[safeIndex] || steps[0];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex >= totalSteps - 1;
  const isMissingContact =
    !currentUser?.is_super_admin &&
    currentUser?.role !== "admin" &&
    (!currentUser?.email?.trim() || !currentUser?.no_wa?.trim());

  const targetSelector = currentStep?.targetSelector || "";
  const fallbackSelector = currentStep?.fallbackSelector || "";

  // Reset langkah ke awal tiap kali tur dibuka atau peran berganti
  useEffect(() => {
    if (open) {
      setStepIndex(0);
      setTargetRect(null);
      setCardPos(null);
    }
  }, [open, role]);

  const resolveVisibleTarget = useCallback((): HTMLElement | null => {
    if (typeof document === "undefined" || typeof window === "undefined") return null;
    const candidates = [targetSelector, fallbackSelector].filter(Boolean);
    for (const sel of candidates) {
      try {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        if (rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none") {
          return el;
        }
      } catch {
        // Abaikan selector tidak valid
      }
    }
    return null;
  }, [targetSelector, fallbackSelector]);

  const updatePosition = useCallback(() => {
    if (!open || typeof window === "undefined") return;

    try {
      const el = resolveVisibleTarget();
      if (!el) {
        setTargetRect((prev) => (prev === null ? prev : null));
        setCardPos((prev) => (prev === null ? prev : null));
        return;
      }

      const r = el.getBoundingClientRect();
      const pad = 6;
      const clampedTop = Math.round(Math.max(4, r.top - pad));
      const clampedLeft = Math.round(Math.max(4, r.left - pad));
      const clampedWidth = Math.round(
        Math.max(24, Math.min(window.innerWidth - clampedLeft - 4, r.width + pad * 2))
      );
      const clampedHeight = Math.round(
        Math.max(24, Math.min(window.innerHeight - clampedTop - 4, r.height + pad * 2))
      );

      const nextRect: TargetRect = {
        top: clampedTop,
        left: clampedLeft,
        width: clampedWidth,
        height: clampedHeight,
      };
      setTargetRect((prev) =>
        prev &&
        prev.top === nextRect.top &&
        prev.left === nextRect.left &&
        prev.width === nextRect.width &&
        prev.height === nextRect.height
          ? prev
          : nextRect
      );

      // Hitung posisi kartu panduan agar tidak menutupi target & tidak keluar layar
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cardW = Math.min(400, vw - 24);
      const cardH = cardRef.current?.offsetHeight || 310;
      const gap = 14;

      let left = nextRect.left;
      let top = nextRect.top + nextRect.height + gap;

      // Jika target adalah sidebar tinggi di sisi kiri (desktop), tempatkan kartu di sebelah kanannya
      const isTallLeftTarget = nextRect.left < 80 && nextRect.height > vh * 0.5 && vw >= 768;
      if (isTallLeftTarget && nextRect.left + nextRect.width + gap + cardW <= vw - 12) {
        left = nextRect.left + nextRect.width + gap;
        top = Math.min(Math.max(84, nextRect.top + 32), vh - cardH - 16);
      } else if (top + cardH > vh - 12) {
        const aboveTop = nextRect.top - cardH - gap;
        if (aboveTop >= 12) {
          top = aboveTop;
        } else {
          top = Math.max(12, vh - cardH - 16);
        }
      }

      if (left + cardW > vw - 12) {
        left = vw - cardW - 12;
      }
      if (left < 12) {
        left = 12;
      }

      const nextPos = { top: Math.round(top), left: Math.round(left) };
      setCardPos((prev) =>
        prev && prev.top === nextPos.top && prev.left === nextPos.left ? prev : nextPos
      );
    } catch {
      setTargetRect((prev) => (prev === null ? prev : null));
      setCardPos((prev) => (prev === null ? prev : null));
    }
  }, [open, resolveVisibleTarget]);

  // Scroll target ke tampilan saat langkah berubah, lalu ukur ulang posisi
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    try {
      const el = resolveVisibleTarget();
      if (el) {
        const r = el.getBoundingClientRect();
        const inView = r.top >= 64 && r.bottom <= window.innerHeight - 24;
        if (!inView && r.height < window.innerHeight * 0.85) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    } catch {
      // Abaikan bila scrollIntoView gagal
    }

    const rafId = window.requestAnimationFrame(updatePosition);
    const t1 = window.setTimeout(updatePosition, 200);
    const t2 = window.setTimeout(updatePosition, 450);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, safeIndex, targetSelector, fallbackSelector, resolveVisibleTarget, updatePosition]);

  // Navigasi keyboard (Esc, panah kanan/kiri)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isLast) onComplete();
        else setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isLast, totalSteps, onClose, onComplete]);

  if (!open) return null;

  const CategoryIcon =
    currentStep.category === "Alur Kerja Utama"
      ? Compass
      : currentStep.category === "Navigasi & Interaksi"
        ? MousePointerClick
        : currentStep.category === "Fungsi Menu"
          ? LayoutList
          : HelpCircle;

  const isCentered = !targetRect || !cardPos;

  return (
    <div
      className="fixed inset-0 z-[70] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="interactive-tour-title"
    >
      {/* Backdrop redup + spotlight cutout saat menyorot elemen nyata */}
      {targetRect ? (
        <>
          {/* Click-blocker transparan agar pengguna tidak salah klik elemen di belakang saat tur */}
          <div
            className="fixed inset-0 bg-transparent"
            onClick={onClose}
            aria-hidden="true"
          />
          <div
            className="fixed rounded-[var(--mcm-radius-md)] pointer-events-none transition-all duration-200 ease-out"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.58), 0 0 0 3px var(--mcm-primary)",
            }}
            aria-hidden="true"
          />
        </>
      ) : (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px]"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Kartu Panduan Tur Interaktif */}
      <div
        ref={cardRef}
        style={
          isCentered
            ? undefined
            : {
                position: "fixed",
                top: cardPos.top,
                left: cardPos.left,
                width: "min(400px, calc(100vw - 24px))",
              }
        }
        className={`${
          isCentered
            ? "fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(460px,calc(100vw-24px))]"
            : ""
        } max-h-[calc(100vh-24px)] flex flex-col rounded-[var(--mcm-radius-lg)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] overflow-hidden transition-all duration-200`}
      >
        {/* Header Ringkas */}
        <div className="px-4 sm:px-5 py-3.5 bg-[var(--mcm-cream)] border-b border-[var(--mcm-cream-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] border border-[var(--mcm-primary-border)] inline-flex items-center justify-center shrink-0">
              {isFirst ? (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              ) : (
                <CategoryIcon className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--mcm-primary)]">
                  {currentStep.category}
                </span>
                <span className="text-[11px] text-[var(--mcm-text-muted)] tabular-nums">
                  &bull; Langkah {safeIndex + 1} dari {totalSteps}
                </span>
              </div>
              <p className="text-[12px] font-medium text-[var(--mcm-text-secondary)] truncate">
                Tur Interaktif {role === "wali" ? "Wali Kelas" : "Guru Mapel"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -mr-1.5 inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] transition-colors shrink-0"
            aria-label="Lewati dan tutup tur interaktif"
            title="Lewati Tur (Esc)"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Progress Bar Langkah */}
        <div className="px-4 sm:px-5 pt-3 flex items-center gap-1 shrink-0" aria-hidden="true">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              tabIndex={-1}
              className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                idx <= safeIndex ? "bg-[var(--mcm-primary)]" : "bg-[var(--mcm-border)]"
              }`}
              title={`Ke langkah ${idx + 1}: ${s.title}`}
            />
          ))}
        </div>

        {/* Isi Langkah */}
        <div className="px-4 sm:px-5 py-4 space-y-3.5 overflow-y-auto">
          <div className="space-y-1.5">
            <h2
              id="interactive-tour-title"
              className="text-[16px] font-bold text-[var(--mcm-text)] leading-snug"
            >
              {currentStep.title}
            </h2>
            <p className="text-[13.5px] text-[var(--mcm-text-secondary)] leading-relaxed">
              {currentStep.description}
            </p>
          </div>

          {/* Peta Alur Kerja Utama pada Langkah 1 */}
          {currentStep.workflowSteps && currentStep.workflowSteps.length > 0 && (
            <div className="rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-surface-muted)]/70 border border-[var(--mcm-border)] p-3 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--mcm-text-muted)]">
                Urutan Tugas Utama
              </p>
              <ul className="space-y-1 text-[13px] text-[var(--mcm-text)]">
                {currentStep.workflowSteps.map((ws, i) => (
                  <li key={i} className="leading-snug font-medium">
                    {ws}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Ilustrasi SVG Animasi Pedoman Pengisian Template Excel */}
          {currentStep.showTemplateGuide && <TemplateGuideVisual compact />}

          {/* Pengingat Ringan Kontak Profil (Hanya di Langkah 1 bila email/WA kosong) */}
          {isFirst && isMissingContact && onOpenProfile && (
            <div className="rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-warning-bg)] border border-[var(--mcm-warning-border)] px-3 py-2 flex items-center justify-between gap-2 text-[12px] text-[var(--mcm-warning-text)]">
              <span className="leading-snug">
                Email / No. WhatsApp profil belum diisi (berguna untuk login &amp; pemulihan).
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="shrink-0 px-2.5 py-1 rounded-md bg-white/80 hover:bg-white border border-[var(--mcm-warning-border)] font-semibold inline-flex items-center gap-1 text-[11.5px]"
              >
                <Mail className="w-3 h-3" aria-hidden="true" />
                <span>Isi</span>
              </button>
            </div>
          )}

          {/* Kotak Instruksi Klik / Tips Praktis */}
          <div className="rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary-soft)] border border-[var(--mcm-primary-border)] px-3.5 py-2.5 text-[12.5px] text-[var(--mcm-success-text)] leading-relaxed">
            <strong className="font-semibold">Aksi / Tips: </strong>
            {currentStep.actionHint}
          </div>
        </div>

        {/* Footer Kontrol Tur */}
        <div className="px-4 sm:px-5 py-3 border-t border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-2.5 rounded-[var(--mcm-radius-sm)] text-[13px] font-medium text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface)] transition-colors"
            >
              Lewati Tur
            </button>
            {isLast && (
              <button
                type="button"
                onClick={() => setStepIndex(0)}
                className="min-h-[40px] px-2.5 rounded-[var(--mcm-radius-sm)] text-[12.5px] font-medium text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-primary)] hover:bg-[var(--mcm-surface)] inline-flex items-center gap-1 transition-colors"
                title="Ulangi dari langkah pertama"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Ulangi</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {safeIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="min-h-[40px] px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[13px] font-semibold text-[var(--mcm-text-secondary)] inline-flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>Kembali</span>
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="min-h-[40px] px-4 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary)] hover:bg-[var(--mcm-primary-hover)] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Mulai Bekerja</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(totalSteps - 1, i + 1))}
                className="min-h-[40px] px-4 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary)] hover:bg-[var(--mcm-primary-hover)] text-white text-[13px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <span>{isFirst ? "Mulai Tur" : "Lanjut"}</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
