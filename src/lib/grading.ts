import type {
  BobotNilai,
  KKTPConfig,
  MadrasahId,
  SubSkillsLanguage,
} from "@/types";

// =====================================================================
// SINGLE SOURCE OF TRUTH: NORMALISASI KELAS, TINGKAT, FASE, NILAI & KKTP
// Pure module — aman diimpor oleh Browser maupun Node.js (tanpa DOM/localStorage)
// =====================================================================

/**
 * Menormalisasi nama kelas/rombel untuk konsistensi tampilan & perbandingan.
 * Contoh: " vii-a " -> "VII-A", "10a" -> "10A".
 */
export function normalizeKelas(kelas: string): string {
  return (kelas || "").trim().replace(/\s+/g, " ").toUpperCase();
}

/**
 * Kunci perbandingan longgar kelas (mengabaikan perbedaan spasi/strip/titik)
 * sehingga "VII-A" dan "VII A" tetap dikenali sebagai kelas yang sama.
 */
export function normalizeKelasKey(kelas: string): string {
  return normalizeKelas(kelas).replace(/[\s\-_.]+/g, "");
}

export function isSameKelas(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  return normalizeKelasKey(a) === normalizeKelasKey(b);
}

/**
 * Mengekstrak tingkat numerik (7..12) dari nama rombel secara presisi.
 * Membedakan persis VII vs VIII vs IX, serta X vs XI vs XII (termasuk "VII-I" vs "VIII-I").
 */
export function getTingkatFromKelas(kelas: string): number | null {
  const clean = normalizeKelas(kelas);
  if (!clean) return null;

  // Urutan dari pola terpanjang agar VIII tidak tertukar VII, XII/XI tidak tertukar X
  const match = clean.match(/^(XII|XI|X|VIII|VII|IX|12|11|10|9|8|7)(?:$|[\s\-_.]|[A-Z])/);
  if (!match) return null;

  const gradeMap: Record<string, number> = {
    VII: 7,
    "7": 7,
    VIII: 8,
    "8": 8,
    IX: 9,
    "9": 9,
    X: 10,
    "10": 10,
    XI: 11,
    "11": 11,
    XII: 12,
    "12": 12,
  };

  return gradeMap[match[1]] ?? null;
}

/**
 * Menentukan Fase Kurikulum Merdeka (KMA 1503/2025) berdasarkan jenjang & kelas.
 * MTs (7-9) -> Fase D | MA Kelas 10/X -> Fase E | MA Kelas 11-12/XI-XII -> Fase F
 */
export function getFaseFromKelas(
  madrasahId: MadrasahId,
  kelas: string
): "D" | "E" | "F" {
  if (madrasahId === "mts") return "D";
  const tingkat = getTingkatFromKelas(kelas);
  if (tingkat === 11 || tingkat === 12) return "F";
  return "E";
}

/**
 * Memeriksa apakah kode mapel adalah program pengembangan bahasa (EDP / ADP)
 * yang menggunakan sub_skills (reading, speaking, listening, writing).
 */
export function isLanguageDevMapel(kodeMapel?: string): boolean {
  const code = (kodeMapel || "").trim().toUpperCase();
  return code === "EDP" || code === "ADP";
}

export function clampScore(val: number): number {
  if (!Number.isFinite(val)) return 0;
  if (val < 0) return 0;
  if (val > 100) return 100;
  return val;
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

function parseOptionalScore(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return null;
  return clampScore(n);
}

export interface NilaiCalculationInput {
  nilai_harian_1?: number | null;
  nilai_harian_2?: number | null;
  nilai_harian_3?: number | null;
  nilai_harian_4?: number | null;
  nilai_uts?: number | null;
  nilai_uas?: number | null;
  nilai_akhir?: number | null;
  is_manual_na?: boolean;
  materi_1?: string;
  materi_2?: string;
  materi_3?: string;
  materi_4?: string;
  sub_skills?: SubSkillsLanguage;
}

export interface NilaiCalculationOptions {
  /** Ambang tuntas KKM/KKTP untuk menentukan predikat C/D (opsional, default 70 sesuai skala standar Rapor Nusa) */
  kkm?: number;
  /** Jika true, nilai numerik eksplisit 0 dianggap terisi (membedakan null/undefined vs 0). */
  allowZeroAsFilled?: boolean;
}

export interface NilaiCalculationResult {
  avgFormatif: number;
  avgFormatifRounded: number;
  filledFormatifCount: number;
  sts: number;
  sas: number;
  nilaiAkhir: number;
  predikat?: "A" | "B" | "C" | "D";
  hasScore: boolean;
  isManualNa: boolean;
}

/**
 * Menghitung predikat (A/B/C/D) dari Nilai Akhir.
 * Rentang standar: A (>=90), B (>=80), C (>= minC, default 70 atau kkm jika diset secara eksplisit), D (< minC).
 */
export function calculatePredikat(
  na: number,
  kkm?: number
): "A" | "B" | "C" | "D" {
  const score = clampScore(na);
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  const minC = isFiniteNumber(kkm) && kkm > 0 && kkm < 80 ? kkm : 70;
  if (score >= minC) return "C";
  return "D";
}

/**
 * Single Source of Truth perhitungan Nilai Akhir (NA), Rata-Rata Formatif, & Predikat.
 * - Menggunakan `??` untuk bobot sehingga bobot 0% (mis. STS=0%, Formatif=60%, SAS=40%) sah.
 * - Rata-rata formatif HANYA membagi slot H1..H4 yang benar-benar terisi nilai
 *   (TIDAK terpengaruh oleh string `materi_1..4` yang terisi tanpa skor).
 * - Mempertahankan `nilai_akhir` manual Mode Ringkas (`is_manual_na === true` atau
 *   semua komponen H1..H4/STS/SAS kosong/0 sementara `nilai_akhir > 0`).
 */
export function calculateNilaiMapel(
  item: NilaiCalculationInput,
  bobot?: Partial<Pick<BobotNilai, "bobot_formatif" | "bobot_sts" | "bobot_sas">>,
  options?: NilaiCalculationOptions
): NilaiCalculationResult {
  const allowZero = Boolean(options?.allowZeroAsFilled);

  const wFormatif = (bobot?.bobot_formatif ?? 50) / 100;
  const wSts = (bobot?.bobot_sts ?? 25) / 100;
  const wSas = (bobot?.bobot_sas ?? 25) / 100;

  const rawH = [
    parseOptionalScore(item.nilai_harian_1),
    parseOptionalScore(item.nilai_harian_2),
    parseOptionalScore(item.nilai_harian_3),
    parseOptionalScore(item.nilai_harian_4),
  ];

  let totFormatif = 0;
  let filledFormatifCount = 0;
  for (const h of rawH) {
    if (h !== null && (allowZero || h > 0)) {
      totFormatif += h;
      filledFormatifCount++;
    }
  }

  const avgFormatif = filledFormatifCount > 0 ? totFormatif / filledFormatifCount : 0;
  const avgFormatifRounded = filledFormatifCount > 0 ? Math.round(avgFormatif) : 0;

  const parsedSts = parseOptionalScore(item.nilai_uts);
  const parsedSas = parseOptionalScore(item.nilai_uas);
  const hasSts = parsedSts !== null && (allowZero || parsedSts > 0);
  const hasSas = parsedSas !== null && (allowZero || parsedSas > 0);
  const sts = parsedSts ?? 0;
  const sas = parsedSas ?? 0;

  const hasComponentScore = filledFormatifCount > 0 || hasSts || hasSas;
  const parsedManualNa = parseOptionalScore(item.nilai_akhir);
  const manualNa = parsedManualNa !== null ? Math.round(parsedManualNa) : 0;

  // Mode Ringkas: pertahankan nilai_akhir manual jika ditandai eksplisit atau tidak ada komponen detail
  if (item.is_manual_na === true && !hasComponentScore) {
    const hasScore = allowZero ? parsedManualNa !== null : manualNa > 0;
    return {
      avgFormatif: 0,
      avgFormatifRounded: 0,
      filledFormatifCount: 0,
      sts: 0,
      sas: 0,
      nilaiAkhir: hasScore ? manualNa : 0,
      predikat: hasScore ? calculatePredikat(manualNa, options?.kkm) : undefined,
      hasScore,
      isManualNa: true,
    };
  }

  if (!hasComponentScore && manualNa > 0) {
    return {
      avgFormatif: 0,
      avgFormatifRounded: 0,
      filledFormatifCount: 0,
      sts: 0,
      sas: 0,
      nilaiAkhir: manualNa,
      predikat: calculatePredikat(manualNa, options?.kkm),
      hasScore: true,
      isManualNa: true,
    };
  }

  if (hasComponentScore) {
    const rawNa = avgFormatif * wFormatif + sts * wSts + sas * wSas;
    const nilaiAkhir = Math.round(clampScore(rawNa));
    return {
      avgFormatif,
      avgFormatifRounded,
      filledFormatifCount,
      sts,
      sas,
      nilaiAkhir,
      predikat: calculatePredikat(nilaiAkhir, options?.kkm),
      hasScore: true,
      isManualNa: false,
    };
  }

  // Belum ada nilai sama sekali
  return {
    avgFormatif: 0,
    avgFormatifRounded: 0,
    filledFormatifCount: 0,
    sts: 0,
    sas: 0,
    nilaiAkhir: 0,
    predikat: undefined,
    hasScore: false,
    isManualNa: false,
  };
}

export interface StudentKKTPEvaluation {
  status: "Tuntas" | "Pengayaan" | "Remedial Sebagian" | "Remedial Total";
  tindakLanjut: string;
  badgeClass: string;
  isTuntas: boolean;
  score: number;
}

const KKTP_BADGE_MAP: Record<StudentKKTPEvaluation["status"], string> = {
  Pengayaan: "bg-purple-100 text-purple-900 border-purple-300",
  Tuntas: "bg-emerald-100 text-emerald-900 border-emerald-300",
  "Remedial Sebagian": "bg-amber-100 text-amber-900 border-amber-300",
  "Remedial Total": "bg-red-100 text-red-900 border-red-300",
};

const RUBRIK_LEVELS: Array<KKTPConfig["rubrik_level_min"]> = [
  "Baru Berkembang",
  "Layak",
  "Cakap",
  "Mahir",
];

/**
 * Mengevaluasi ketuntasan KKTP siswa secara dinamis berdasarkan KKTPConfig guru:
 * - Pendekatan "interval": membaca `config.interval_items` secara nyata.
 * - Pendekatan "rubrik": membaca `config.rubrik_level_min` dan `config.nilai_tuntas_minimal`.
 * - Pendekatan "deskripsi_kriteria": membaca `config.nilai_tuntas_minimal`, `min_kriteria_tuntas`, `kriteria_list`.
 */
export function evaluateKKTPScore(
  score: number,
  config?: KKTPConfig
): StudentKKTPEvaluation {
  const numScore = clampScore(Number(score) || 0);
  const minTuntas =
    config && isFiniteNumber(config.nilai_tuntas_minimal)
      ? clampScore(config.nilai_tuntas_minimal)
      : 75;

  // 1. Pendekatan Interval Nilai
  if (!config || config.pendekatan === "interval") {
    const intervals =
      config?.interval_items && config.interval_items.length > 0
        ? [...config.interval_items].sort((a, b) => a.min - b.min)
        : [
            {
              min: 0,
              max: 40,
              kategori: "Remedial Total" as const,
              keterangan: "0% – 40%: Belum mencapai ketuntasan",
              tindak_lanjut: "Perlu bimbingan intensif dan remedial di seluruh bagian materi.",
            },
            {
              min: 41,
              max: Math.max(41, minTuntas - 1),
              kategori: "Remedial Sebagian" as const,
              keterangan: `41% – ${Math.max(41, minTuntas - 1)}%: Belum mencapai ketuntasan sebagian`,
              tindak_lanjut: "Perlu bimbingan remedial khusus pada indikator materi tertentu.",
            },
            {
              min: minTuntas,
              max: 89,
              kategori: "Tuntas" as const,
              keterangan: `${minTuntas}% – 89%: Telah mencapai KKTP`,
              tindak_lanjut: "Capaian KKTP tercapai tanpa perlu remedial.",
            },
            {
              min: 90,
              max: 100,
              kategori: "Pengayaan" as const,
              keterangan: "90% – 100%: Melampaui KKTP",
              tindak_lanjut: "Diberikan tantangan materi eksploratif & tutor sebaya.",
            },
          ];

    let matched = intervals.find((it) => numScore >= it.min && numScore <= it.max);
    if (!matched) {
      // Fallback bila ada celah rentang kustom guru: pilih interval dengan min <= numScore tertinggi, atau paling awal
      const lower = intervals.filter((it) => numScore >= it.min);
      matched = lower.length > 0 ? lower[lower.length - 1] : intervals[0];
    }

    const status = matched.kategori;
    const isTuntas = status === "Tuntas" || status === "Pengayaan";
    return {
      status,
      tindakLanjut: `${status} (${matched.min}–${matched.max}): ${matched.tindak_lanjut || matched.keterangan}`,
      badgeClass: KKTP_BADGE_MAP[status],
      isTuntas,
      score: numScore,
    };
  }

  // 2. Pendekatan Rubrik Penilaian (menghormati config.rubrik_level_min)
  if (config.pendekatan === "rubrik") {
    const minLevel = config.rubrik_level_min || "Cakap";
    const minLevelIdx = Math.max(0, RUBRIK_LEVELS.indexOf(minLevel));

    // Pemetaan ambang skor tiap level rubrik berdasarkan minTuntas & minLevel
    const pengayaanCut = Math.min(100, Math.max(88, minTuntas + 12));
    const cakapCut = minLevel === "Cakap" ? minTuntas : Math.min(pengayaanCut - 1, Math.max(70, minTuntas));
    const layakCut = minLevel === "Layak" ? minTuntas : Math.max(45, cakapCut - 15);
    const mahirCut = minLevel === "Mahir" ? minTuntas : pengayaanCut;

    let studentLevelIdx = 0;
    if (numScore >= mahirCut) studentLevelIdx = 3;
    else if (numScore >= cakapCut) studentLevelIdx = 2;
    else if (numScore >= layakCut) studentLevelIdx = 1;
    else studentLevelIdx = 0;

    const studentLevelName = RUBRIK_LEVELS[studentLevelIdx];

    let status: StudentKKTPEvaluation["status"];
    let tindakLanjut: string;

    if (studentLevelIdx > minLevelIdx || (studentLevelIdx === 3 && numScore >= 90)) {
      status = "Pengayaan";
      tindakLanjut = `Level ${studentLevelName}: Melampaui standar minimal '${minLevel}'. Berhak pengayaan.`;
    } else if (studentLevelIdx >= minLevelIdx) {
      status = "Tuntas";
      tindakLanjut = `Level ${studentLevelName}: Memenuhi standar minimal '${minLevel}' (KKTP).`;
    } else if (studentLevelIdx === minLevelIdx - 1) {
      status = "Remedial Sebagian";
      tindakLanjut = `Level ${studentLevelName}: Di bawah standar minimal '${minLevel}'. Perlu bimbingan latihan terbimbing.`;
    } else {
      status = "Remedial Total";
      tindakLanjut = `Level ${studentLevelName}: Jauh di bawah standar minimal '${minLevel}'. Perlu bimbingan dasar intensif.`;
    }

    return {
      status,
      tindakLanjut,
      badgeClass: KKTP_BADGE_MAP[status],
      isTuntas: status === "Tuntas" || status === "Pengayaan",
      score: numScore,
    };
  }

  // 3. Pendekatan Deskripsi Kriteria
  const totalKriteria = config.kriteria_list?.length || 4;
  const minKriteria = Math.min(totalKriteria, Math.max(1, config.min_kriteria_tuntas ?? 3));
  const pengayaanScore = Math.min(100, Math.max(90, minTuntas + 15));
  const remedialTotalCut = Math.max(0, minTuntas - 25);

  if (numScore >= pengayaanScore) {
    return {
      status: "Pengayaan",
      tindakLanjut: `Pengayaan: Melampaui seluruh ${totalKriteria} kriteria ketercapaian (skor ≥ ${pengayaanScore}).`,
      badgeClass: KKTP_BADGE_MAP["Pengayaan"],
      isTuntas: true,
      score: numScore,
    };
  }
  if (numScore >= minTuntas) {
    return {
      status: "Tuntas",
      tindakLanjut: `Tuntas: Memenuhi minimal ${minKriteria} dari ${totalKriteria} kriteria konkret (KKTP ≥ ${minTuntas}).`,
      badgeClass: KKTP_BADGE_MAP["Tuntas"],
      isTuntas: true,
      score: numScore,
    };
  }
  if (numScore >= remedialTotalCut) {
    return {
      status: "Remedial Sebagian",
      tindakLanjut: `Belum Tuntas: Belum mencapai syarat minimal ${minKriteria} dari ${totalKriteria} kriteria (KKTP ${minTuntas}).`,
      badgeClass: KKTP_BADGE_MAP["Remedial Sebagian"],
      isTuntas: false,
      score: numScore,
    };
  }
  return {
    status: "Remedial Total",
    tindakLanjut: `Remedial Total: Capaian masih jauh di bawah batas ${minKriteria} kriteria (KKTP ${minTuntas}).`,
    badgeClass: KKTP_BADGE_MAP["Remedial Total"],
    isTuntas: false,
    score: numScore,
  };
}
