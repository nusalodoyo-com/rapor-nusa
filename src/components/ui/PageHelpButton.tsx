"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { HelpCircle, BookOpen, ChevronDown, MessageCircleQuestion, ListChecks, X } from "lucide-react";
import type { OnboardingRoleKey } from "./RoleOnboardingModal";

export type GuruFaqCategory =
  | "Input Nilai & Materi"
  | "Simpan & Server"
  | "KKM, KKTP & Bobot"
  | "Excel & RDM"
  | "Finalisasi & Ekskul";

export interface FaqItem {
  question: string;
  answer: string;
  category?: GuruFaqCategory;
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

export const PAGE_HELP_FAQS: Record<OnboardingRoleKey, FaqItem[]> = {
  guru: [
    {
      category: "Input Nilai & Materi",
      question: "Bagaimana cara memastikan saya tidak salah kelas, salah KKTP, atau salah bobot saat mengisi nilai?",
      answer:
        "Lihat bilah indikator yang selalu terkunci di bagian atas halaman (tepat di bawah topbar). Di sana selalu tampil Mata Pelajaran aktif, badge Kelas aktif, KKM Standar, KKTP Guru, Bobot aktif, dan progres pengisian kelas. Anda bisa klik langsung tombol Kelas, KKTP, atau Bobot di bilah atas tersebut kapan saja jika perlu menyesuaikannya sebelum mengetik nilai.",
    },
    {
      category: "Input Nilai & Materi",
      question: "Bagaimana cara mudah mengisi Lingkup Materi (PH1–PH6) agar otomatis muncul di kolom tabel dan deskripsi rapor?",
      answer:
        "Isi judul singkat pokok bahasan pada panel Lingkup Materi (PH1–PH6) di atas tabel (misalnya: 'Hukum Bacaan Mad'). Judul yang Anda isi akan langsung tampil di bawah header kolom PH1–PH6 agar Anda tidak tertukar saat mengetik nilai, sekaligus otomatis digunakan saat sistem menyusun narasi Capaian Kompetensi di Langkah 4. Panel materi juga bisa dilipat agar ruang tabel nilai lebih lega.",
    },
    {
      category: "Simpan & Server",
      question: "Bagaimana cara kerja auto-save, draf lokal, dan sinkronisasi ke server?",
      answer:
        "Setiap kali Anda mengetik nilai, aplikasi langsung menyimpan salinan aman di browser perangkat Anda (Draf Lokal) dalam sekejap. Setelah Anda berhenti mengetik selama 9 detik, menekan tombol Simpan Sekarang, atau berpindah halaman/kelas, barulah perubahan dikirim ke server pusat (database D1). Dengan cara ini, aplikasi lebih ringan, hemat kuota server, dan ketikan Anda tidak mudah hilang.",
    },
    {
      category: "Simpan & Server",
      question: "Apa bedanya status 'Draf Lokal', 'Tersimpan di Server', dan 'Menunggu Sinkron ke Server'?",
      answer:
        "• Draf Lokal (biru): nilai baru saja diamankan di browser perangkat ini dan sedang menunggu jeda 9 detik untuk dikirim ke server.\n• Tersimpan di Server (hijau): data sudah benar-benar masuk dan dikonfirmasi oleh server pusat.\n• Menunggu Sinkron ke Server (kuning): pengiriman ke server tertunda karena internet putus atau server sedang sibuk/limit, namun nilai Anda tetap aman di perangkat ini.",
    },
    {
      category: "Simpan & Server",
      question: "Mengapa hanya nilai siswa yang berubah yang dikirim ke server?",
      answer:
        "Agar proses simpan cepat dan server kuat dipakai puluhan guru secara bersamaan, sistem otomatis membandingkan data baru dengan data terakhir di server. Jika Anda hanya mengubah nilai 1–2 siswa dari 45 siswa, hanya 1–2 baris itu yang dikirim—baris yang tidak berubah atau masih kosong dilewati dengan aman.",
    },
    {
      category: "Simpan & Server",
      question: "Apa yang terjadi jika internet putus atau server sibuk saat saya input nilai?",
      answer:
        "Ketikan Anda tidak hilang karena langsung disimpan ke Draf Lokal di browser perangkat ini dan indikator berubah menjadi kuning 'Menunggu Sinkron ke Server'. Anda bisa langsung klik 'Ekspor Excel Cadangan' untuk menyimpan file backup di laptop/HP, lalu klik 'Kirim Ulang' saat internet atau server sudah normal kembali.",
    },
    {
      category: "Simpan & Server",
      question: "Bagaimana cara memulihkan draf jika halaman tidak sengaja tertutup atau di-reload?",
      answer:
        "Saat Anda membuka kembali kelas dan mata pelajaran yang sama di perangkat tersebut, akan muncul kotak peringatan 'Draf Lokal Ditemukan'. Klik 'Pulihkan Draf & Kirim Ulang' untuk mengembalikan nilai dan mengirimkannya ke server, klik 'Ekspor Draf ke Excel' jika ingin menyimpannya dulu sebagai cadangan, atau klik 'Gunakan Data Server' jika ingin memakai data terbaru dari server.",
    },
    {
      category: "Finalisasi & Ekskul",
      question: "Apa bedanya status 'Draf Lengkap' dan 'Terkirim' ke Wali Kelas?",
      answer:
        "Draf Lengkap artinya seluruh nilai siswa (100%) sudah terisi dan sudah bisa dilihat Wali Kelas di pratinjau rapor, tetapi tabel nilai masih terbuka (belum dikunci) sehingga rawan berubah. Status Terkirim artinya Anda sudah menyelesaikan Langkah 5 (Finalisasi & Kirim): nilai dikunci aman sehingga Wali Kelas dapat mencetak rapor resmi tanpa khawatir angka berubah. Alur yang benar: Isi/Impor Nilai → Cek Capaian → Klik Finalisasi & Kirim di Langkah 5.",
    },
    {
      category: "KKM, KKTP & Bobot",
      question: "Kenapa setelah saya ubah KKTP jadi 70, KKM Standar tetap 80? Apakah nilai siswa berubah?",
      answer:
        "KKM Standar (75 untuk Matematika, IPA, B. Indonesia, B. Inggris; 80 untuk mapel lainnya) adalah acuan resmi madrasah untuk rapor dan katrol RDM, sehingga tetap tidak berubah. KKTP yang Anda ubah hanya mengatur batas Tuntas atau Remedial di kelas Anda, tanpa mengubah angka nilai murni siswa.",
    },
    {
      category: "KKM, KKTP & Bobot",
      question: "Apa bedanya Nilai Murni dan Nilai Olahan?",
      answer:
        "Nilai Murni adalah hasil hitung langsung dari PH, STS, dan SAS sesuai bobot apa adanya. Nilai Olahan adalah nilai yang disesuaikan agar memenuhi KKM Standar saat seluruh komponen berbobot sudah terisi—dipakai untuk kebutuhan rapor/RDM sementara nilai asli siswa tetap tercatat di Nilai Murni.",
    },
    {
      category: "Input Nilai & Materi",
      question: "Kenapa deskripsi capaian kompetensi tidak berubah otomatis saat nilai diedit?",
      answer:
        "Jika deskripsi siswa sudah pernah Anda sunting secara manual, sistem sengaja menjaganya agar kalimat Anda tidak tertimpa saat angka nilai diubah. Untuk menyusun ulang deskripsi sesuai nilai terbaru, buka langkah Capaian lalu klik tombol Generate Ulang pada siswa terkait atau Generate Ulang Semua Deskripsi.",
    },
    {
      category: "Excel & RDM",
      question: "Bagaimana cara kerja Unduh Template RDM (Katrol KKM)?",
      answer:
        "Saat Anda mengunduh template RDM dengan Katrol KKM, nilai kelas yang masih di bawah KKM Standar akan dinaikkan secara proporsional ke rentang KKM Standar hingga 98 langsung di dalam berkas Excel RDM. Nilai murni di aplikasi tetap aman dan tidak berubah.",
    },
    {
      category: "Excel & RDM",
      question: "Di Excel Impor, apa bedanya sel kosong, angka 0, dan kata HAPUS?",
      answer:
        "Sel kosong artinya dilewati sehingga nilai lama yang sudah tersimpan tetap aman. Angka 0 dianggap sebagai nilai nol sungguhan dan ikut dihitung ke rata-rata. Kata HAPUS (atau [KOSONGKAN]) dipakai jika Anda memang ingin mengosongkan nilai yang terlanjur tersimpan.",
    },
    {
      category: "Finalisasi & Ekskul",
      question: "Kenapa tab Ekstrakurikuler tidak muncul atau tidak bisa saya isi?",
      answer:
        "Pengisian ekstrakurikuler hanya terbuka bagi guru yang sudah ditunjuk sebagai Pembina Ekskul oleh Admin MTs/MA di menu Mapel & Ekskul. Jika Anda pembina namun tab atau nama ekskulnya belum muncul, minta Admin menambahkan penugasan ekskul ke akun Anda.",
    },
  ],
  wali: [
    {
      question: "Harus 'Terkirim' atau cukup 'Draf Lengkap'? Kenapa nilai 'Draf Lengkap' sudah tampil di Cetak Rapor?",
      answer:
        "Untuk cetak rapor resmi, semua mata pelajaran wajib berstatus 'Terkirim'. Nilai berstatus 'Draf Lengkap' memang sudah 100% terisi sehingga otomatis muncul di pratinjau Cetak Rapor agar mudah diperiksa, tetapi guru mapel belum menekan tombol Kirim & Kunci di Langkah 5—artinya nilai masih bisa berubah sewaktu-waktu. Klik tombol 'Minta Finalisasi' pada mapel Draf Lengkap agar guru segera mengunci nilainya sebelum rapor dicetak resmi.",
    },
    {
      question: "Kenapa masih ada mapel yang kosong di kelas saya?",
      answer:
        "Biasanya guru mata pelajaran belum selesai mengisi atau belum menekan Kirim ke Wali Kelas, atau mapel tersebut belum dihubungkan ke guru pengampu oleh Admin. Klik tombol Ingatkan / Minta Finalisasi pada mapel yang sudah ada gurunya, atau hubungi Admin jika statusnya Belum Ada Guru.",
    },
    {
      question: "Bagaimana cara kerja simpan otomatis absensi & catatan wali jika koneksi terganggu?",
      answer:
        "Setiap perubahan langsung diamankan ke Draf Lokal di browser perangkat Anda dan dikirim ke server setelah jeda 9 detik (hanya baris siswa yang berubah saja yang dikirim). Jika internet/server bermasalah, status berubah menjadi kuning 'Menunggu Sinkron ke Server'—klik 'Ekspor Excel Cadangan' untuk menyimpan backup dan 'Kirim Ulang' saat koneksi pulih.",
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
      question: "Bisa cetak rapor satu siswa saja atau langsung seluruh kelas?",
      answer:
        "Keduanya bisa. Di langkah Cetak & Leger, pilih Cetak 1 Siswa untuk mencetak rapor per anak (termasuk sampul atau lembar P5RA), atau pilih Cetak Seluruh Kelas untuk mencetak seluruh rapor kelas sekaligus dalam format A4.",
    },
  ],
  admin: [
    {
      question: "Bagaimana mekanisme penyimpanan nilai, draf lokal, dan efisiensi kuota database D1?",
      answer:
        "Aplikasi memisahkan Draf Lokal (disimpan instan di browser guru/wali) dari pengiriman ke database D1 (dikirim setelah jeda 9 detik, klik Simpan Sekarang, atau pindah menu). Hanya baris siswa yang benar-benar berubah yang dikirim (dirty-row diff) dan baris kosong dilewati, sehingga beban penulisan D1 jauh lebih hemat dan aman dipakai input massal.",
    },
    {
      question: "Apa yang harus Admin lakukan jika terjadi gangguan jaringan atau batas kuota harian D1?",
      answer:
        "Data yang sudah masuk D1 tetap aman dan tidak hilang. Guru yang sedang mengetik akan melihat status kuning 'Menunggu Sinkron ke Server' karena nilainya diamankan di Draf Lokal perangkat masing-masing. Arahkan guru untuk klik 'Ekspor Excel Cadangan' sebelum menutup browser, lalu klik 'Kirim Ulang' (atau pulihkan draf saat membuka ulang) begitu layanan/kuota D1 pulih.",
    },
    {
      question: "Apa alur kerja resmi dari Guru Mapel → Wali Kelas → Admin sebelum cetak rapor?",
      answer:
        "1) Admin melengkapi data siswa, guru, mapel, plotting, wali kelas, dan tanggal cetak rapor. 2) Guru Mapel mengisi/mengimpor nilai lalu wajib menyelesaikan Langkah 5 (Finalisasi & Kirim) agar status berubah dari 'Draf Lengkap' menjadi 'Terkirim' (terkunci). 3) Wali Kelas melengkapi absensi, sikap, catatan wali, dan memastikan semua mapel berstatus Terkirim sebelum mencetak rapor resmi atau mengunduh Leger.",
    },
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
                          className="px-4 pb-3.5 pt-2 text-[12.5px] leading-relaxed whitespace-pre-line text-[var(--mcm-text-secondary)] bg-[var(--mcm-surface-muted)]/60 border-t border-[var(--mcm-border)]/70"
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
