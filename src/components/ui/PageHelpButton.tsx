"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { HelpCircle, BookOpen, ChevronDown, MessageCircleQuestion, ListChecks, X } from "lucide-react";
import type { OnboardingRoleKey } from "./RoleOnboardingModal";

interface FaqItem {
  question: string;
  answer: string;
}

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

const PAGE_HELP_FAQS: Record<OnboardingRoleKey, FaqItem[]> = {
  guru: [
    {
      question: "Kenapa setelah saya ubah KKTP jadi 70, KKM Standar tetap 80? Apakah nilai siswa berubah?",
      answer:
        "KKM Standar (75 untuk Matematika, IPA, B. Indonesia, B. Inggris; 80 untuk mapel lainnya) adalah acuan resmi madrasah untuk rapor dan katrol RDM, sehingga tetap tidak berubah. KKTP yang Anda ubah hanya mengatur batas Tuntas atau Remedial di kelas Anda, tanpa mengubah angka nilai murni siswa.",
    },
    {
      question: "Apa bedanya Nilai Murni dan Nilai Olahan?",
      answer:
        "Nilai Murni adalah hasil hitung langsung dari PH, STS, dan SAS sesuai bobot apa adanya. Nilai Olahan adalah nilai yang disesuaikan agar memenuhi KKM Standar saat seluruh komponen berbobot sudah terisi—dipakai untuk kebutuhan rapor/RDM sementara nilai asli siswa tetap tercatat di Nilai Murni.",
    },
    {
      question: "Apa bedanya status Draft dan Terkirim ke Wali Kelas?",
      answer:
        "Status Draft berarti nilai masih Anda kerjakan dan bebas diubah, namun belum ditandai selesai untuk Wali Kelas. Saat Anda menekan Kirim ke Wali Kelas, status berubah menjadi Terkirim dan tabel nilai dikunci agar aman ketika rapor dicetak.",
    },
    {
      question: "Kenapa deskripsi capaian kompetensi tidak berubah otomatis saat nilai diedit?",
      answer:
        "Jika deskripsi siswa sudah pernah Anda sunting secara manual, sistem sengaja menjaganya agar kalimat Anda tidak tertimpa saat angka nilai diubah. Untuk menyusun ulang deskripsi sesuai nilai terbaru, buka langkah Capaian lalu klik tombol Generate Ulang pada siswa terkait atau Generate Ulang Semua Deskripsi.",
    },
    {
      question: "Bagaimana cara kerja Unduh Template RDM (Katrol KKM)?",
      answer:
        "Saat Anda mengunduh template RDM dengan Katrol KKM, nilai kelas yang masih di bawah KKM Standar akan dinaikkan secara proporsional ke rentang KKM Standar hingga 98 langsung di dalam berkas Excel RDM. Nilai murni di aplikasi tetap aman dan tidak berubah.",
    },
    {
      question: "Di Excel Impor, apa bedanya sel kosong, angka 0, dan kata HAPUS?",
      answer:
        "Sel kosong artinya dilewati sehingga nilai lama yang sudah tersimpan tetap aman. Angka 0 dianggap sebagai nilai nol sungguhan dan ikut dihitung ke rata-rata. Kata HAPUS (atau [KOSONGKAN]) dipakai jika Anda memang ingin mengosongkan nilai yang terlanjur tersimpan.",
    },
    {
      question: "Kenapa tab Ekstrakurikuler tidak muncul atau tidak bisa saya isi?",
      answer:
        "Pengisian ekstrakurikuler hanya terbuka bagi guru yang sudah ditunjuk sebagai Pembina Ekskul oleh Admin MTs/MA di menu Mapel & Ekskul. Jika Anda pembina namun tab atau nama ekskulnya belum muncul, minta Admin menambahkan penugasan ekskul ke akun Anda.",
    },
  ],
  wali: [
    {
      question: "Kenapa masih ada mapel yang kosong di kelas saya?",
      answer:
        "Biasanya guru mata pelajaran belum selesai mengisi atau belum menekan Kirim ke Wali Kelas, atau mapel tersebut belum dihubungkan ke guru pengampu oleh Admin. Klik tombol Ingatkan pada mapel yang sudah ada gurunya, atau hubungi Admin jika statusnya Belum Ada Guru.",
    },
    {
      question: "Kenapa data Ekstrakurikuler di Ruang Wali bersifat baca-saja?",
      answer:
        "Nilai dan predikat ekstrakurikuler hanya diisi oleh Guru Pembina yang ditunjuk Admin MTs/MA melalui Ruang Guru. Di Ruang Wali, Anda dapat memantau ringkasannya dan datanya otomatis ikut tercetak di rapor siswa.",
    },
    {
      question: "Bagaimana aturan peringkat kelas di cetakan rapor?",
      answer:
        "Sesuai kebijakan madrasah, hanya Peringkat 1 sampai 10 yang ditampilkan di Leger maupun cetakan rapor. Siswa di luar 10 besar tetap dihitung nilai rata-ratanya, namun kolom peringkatnya ditampilkan tanda \"-\".",
    },
    {
      question: "Apakah data absensi, sikap, dan catatan wali tersimpan otomatis?",
      answer:
        "Ya. Setiap perubahan pada absensi, sikap (P5RA), maupun catatan wali akan tersimpan otomatis beberapa saat setelah Anda berhenti mengetik (perhatikan tanda Tersimpan otomatis). Anda juga tetap bisa menekan tombol Simpan kapan saja.",
    },
    {
      question: "Bisa cetak rapor satu siswa saja atau langsung seluruh kelas?",
      answer:
        "Keduanya bisa. Di langkah Cetak & Leger, pilih Cetak 1 Siswa untuk mencetak rapor per anak (termasuk sampul atau lembar P5RA), atau pilih Cetak Seluruh Kelas untuk mencetak seluruh rapor kelas sekaligus dalam format A4.",
    },
  ],
  admin: [
    {
      question: "Apa bedanya KKM Standar (75/80) dengan KKTP yang diatur Guru?",
      answer:
        "KKM Standar adalah batas resmi madrasah (75 untuk Matematika, IPA/Bio/Fis/Kim, B. Indonesia, B. Inggris; 80 untuk mapel lainnya) yang dipakai pada Leger, Rapor, dan Katrol RDM. KKTP Guru hanya dipakai guru sebagai batas Tuntas/Remedial internal di kelasnya tanpa mengubah KKM Standar atau nilai murni.",
    },
    {
      question: "Apa perbedaan hak akses Admin MTs, Admin MA, dan Admin Utama?",
      answer:
        "Admin MTs hanya mengelola data dan rapor jenjang MTs, sedangkan Admin MA hanya mengelola jenjang MA. Admin Utama memiliki akses penuh untuk berpindah antarjenjang MTs/MA, mengelola akun admin/pengguna, serta mengatur konfigurasi global madrasah.",
    },
    {
      question: "Bagaimana cara menunjuk Pembina Ekstrakurikuler?",
      answer:
        "Buka menu Persiapan > Mapel & Ekskul, lalu pilih daftar ekstrakurikuler dan tetapkan guru pembinanya. Setelah disimpan, guru tersebut otomatis melihat tab Ekstrakurikuler di Ruang Guru untuk menilai siswa.",
    },
    {
      question: "Dari mana asal data pada Leger dan Cetak Rapor?",
      answer:
        "Leger dan Rapor menggabungkan nilai mapel yang diisi/dikirim guru pengampu, nilai ekstrakurikuler dari pembina yang ditunjuk, serta data absensi, sikap (P5RA), catatan wali, dan keputusan kenaikan/kelulusan yang dilengkapi Wali Kelas.",
    },
  ],
  kamad: [
    {
      question: "Bagaimana cara membaca progres kelengkapan nilai madrasah?",
      answer:
        "Persentase pada kartu dan tabel menunjukkan perbandingan mata pelajaran yang sudah terisi dan terkirim terhadap total seluruh rombel aktif pada semester berjalan. Warna hijau menandakan tuntas, kuning berarti masih berjalan, dan merah hanya muncul bila melewati tenggat.",
    },
    {
      question: "Bagaimana cara melihat atau membandingkan data semester sebelumnya?",
      answer:
        "Gunakan pemilih Tahun Ajaran dan Semester di bilah atas halaman. Mengganti periode ke semester lalu akan menampilkan arsip progres, leger, dan laporan akademik periode tersebut tanpa mengubah data semester aktif.",
    },
    {
      question: "Apa arti notifikasi pada ikon lonceng tenggat?",
      answer:
        "Ikon lonceng merangkum daftar rombel atau mata pelajaran yang progresnya masih tertinggal mendekati maupun melewati tanggal batas input yang ditetapkan Admin, sehingga mudah ditindaklanjuti.",
    },
  ],
};

type HelpTab = "tips" | "faq";

export interface PageHelpButtonProps {
  role: OnboardingRoleKey;
  onReplayOnboarding?: () => void;
  /** Gunakan gaya terang di atas topbar gelap (MTs biru tua / MA abu-abu / Admin hitam) */
  inverted?: boolean;
}

export function PageHelpButton({ role, onReplayOnboarding, inverted = false }: PageHelpButtonProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<HelpTab>("tips");
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const idPrefix = useId();
  const help = PAGE_HELP_TIPS[role] || PAGE_HELP_TIPS.guru;
  const faqs = PAGE_HELP_FAQS[role] || PAGE_HELP_FAQS.guru;

  useEffect(() => {
    setExpandedFaqIndex(0);
  }, [role]);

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
        className={
          inverted
            ? "min-h-[44px] min-w-[44px] rounded-[var(--mcm-radius-sm)] border border-white/20 bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
            : "min-h-[44px] min-w-[44px] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] inline-flex items-center justify-center transition-colors cursor-pointer"
        }
        aria-label="Bantuan halaman ini"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Bantuan & Tanya Jawab (FAQ)"
      >
        <HelpCircle className="w-4 h-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={help.title}
          className="absolute right-0 mt-2 w-[22rem] sm:w-[24rem] max-w-[calc(100vw-1.5rem)] rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] overflow-hidden z-50 text-[var(--mcm-text)]"
        >
          {/* Header Dialog */}
          <div className="px-4 py-3 border-b border-[var(--mcm-border)] bg-[var(--mcm-cream)] flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[var(--mcm-text)] truncate">{help.title}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-w-[36px] min-h-[36px] -mr-1.5 inline-flex items-center justify-center rounded-md text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] transition-colors cursor-pointer shrink-0"
              aria-label="Tutup bantuan"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Tab Switcher: Panduan Cepat | Tanya Jawab (FAQ) */}
          <div
            role="tablist"
            aria-label="Pilih jenis bantuan"
            className="grid grid-cols-2 gap-1 p-1.5 bg-[var(--mcm-surface-muted)] border-b border-[var(--mcm-border)]"
          >
            <button
              type="button"
              role="tab"
              id={`${idPrefix}-tab-tips`}
              aria-selected={activeTab === "tips"}
              aria-controls={`${idPrefix}-panel-tips`}
              onClick={() => setActiveTab("tips")}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-[var(--mcm-radius-sm)] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === "tips"
                  ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-xs)]"
                  : "text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] border border-transparent"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Panduan Cepat</span>
            </button>
            <button
              type="button"
              role="tab"
              id={`${idPrefix}-tab-faq`}
              aria-selected={activeTab === "faq"}
              aria-controls={`${idPrefix}-panel-faq`}
              onClick={() => setActiveTab("faq")}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-[var(--mcm-radius-sm)] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === "faq"
                  ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-xs)]"
                  : "text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] border border-transparent"
              }`}
            >
              <MessageCircleQuestion className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Tanya Jawab (FAQ)</span>
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="max-h-[65vh] overflow-y-auto custom-scrollbar">
            {activeTab === "tips" ? (
              <div
                role="tabpanel"
                id={`${idPrefix}-panel-tips`}
                aria-labelledby={`${idPrefix}-tab-tips`}
              >
                <ul className="px-4 py-3.5 space-y-2.5 text-[13px] text-[var(--mcm-text-secondary)] leading-relaxed list-disc pl-8">
                  {help.items.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div
                role="tabpanel"
                id={`${idPrefix}-panel-faq`}
                aria-labelledby={`${idPrefix}-tab-faq`}
                className="divide-y divide-[var(--mcm-border)]"
              >
                {faqs.map((faq, idx) => {
                  const isExpanded = expandedFaqIndex === idx;
                  const btnId = `${idPrefix}-faq-btn-${idx}`;
                  const panelId = `${idPrefix}-faq-ans-${idx}`;

                  return (
                    <div key={idx} className="bg-[var(--mcm-surface)]">
                      <button
                        type="button"
                        id={btnId}
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        onClick={() => setExpandedFaqIndex(isExpanded ? null : idx)}
                        className="w-full min-h-[44px] px-4 py-3 text-left flex items-start justify-between gap-2.5 hover:bg-[var(--mcm-surface-muted)]/70 transition-colors cursor-pointer"
                      >
                        <span
                          className={`text-[13px] leading-snug font-semibold ${
                            isExpanded ? "text-[var(--mcm-primary)]" : "text-[var(--mcm-text)]"
                          }`}
                        >
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 mt-0.5 text-[var(--mcm-text-muted)] transition-transform duration-150 ${
                            isExpanded ? "rotate-180 text-[var(--mcm-primary)]" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isExpanded && (
                        <div
                          id={panelId}
                          role="region"
                          aria-labelledby={btnId}
                          className="px-4 pb-3.5 pt-2 text-[12.5px] leading-relaxed text-[var(--mcm-text-secondary)] bg-[var(--mcm-surface-muted)]/60 border-t border-[var(--mcm-border)]/70"
                        >
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {onReplayOnboarding && (
            <div className="px-4 py-2.5 border-t border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]/60">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onReplayOnboarding();
                }}
                className="w-full min-h-[44px] px-3 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-primary-soft)] hover:bg-[var(--mcm-primary-border)]/40 text-[var(--mcm-success-text)] border border-[var(--mcm-primary-border)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
