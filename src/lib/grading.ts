import type {
  BobotNilai,
  KKTPConfig,
  MadrasahId,
  NilaiMapelItem,
  SubSkillsLanguage,
} from "@/types";

// =====================================================================
// SINGLE SOURCE OF TRUTH: NORMALISASI KELAS, TINGKAT, FASE, KKM, NILAI,
// BOBOT PROPORSIONAL, CAPAIAN KOMPETENSI & KKTP
// Pure module — aman diimpor oleh Browser maupun Node.js (tanpa DOM/localStorage)
// =====================================================================

/**
 * Standarisasi nama kelas MA angka (10A/11A/12A) ke Romawi (X-A/XI-A/XII-A)
 * sekaligus trim & uppercase konsisten untuk MTs & MA.
 */
export function normalizeKelasName(kelas: string): string {
  let clean = (kelas || "").trim().replace(/\s+/g, " ").toUpperCase();
  clean = clean.replace(/^10[.\-_\s]?([A-Z0-9]+)$/, "X-$1");
  clean = clean.replace(/^11[.\-_\s]?([A-Z0-9]+)$/, "XI-$1");
  clean = clean.replace(/^12[.\-_\s]?([A-Z0-9]+)$/, "XII-$1");
  return clean;
}

/**
 * Alias utama normalisasi nama kelas/rombel.
 * Contoh: " vii-a " -> "VII-A", "10a" -> "X-A".
 */
export function normalizeKelas(kelas: string): string {
  return normalizeKelasName(kelas);
}

/**
 * Kunci perbandingan longgar kelas (mengabaikan perbedaan spasi/strip/titik & 10A vs X-A)
 * sehingga "VII-A" == "VII A" dan "10A" == "X-A".
 */
export function normalizeKelasKey(kelas: string): string {
  return normalizeKelasName(kelas).replace(/[\s\-_.]+/g, "");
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
  const clean = normalizeKelasName(kelas);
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
 * Standar KKM resmi KMA 1503 / 2025 Rapor Nusa:
 * - KKM = 75 untuk Matematika, IPA (termasuk Biologi/Fisika/Kimia), Bahasa Indonesia, Bahasa Inggris
 * - KKM = 80 untuk seluruh mata pelajaran lainnya
 */
export function getStandardKKM(kodeMapel: string, namaMapel: string = ""): number {
  const code = (kodeMapel || "").trim().toUpperCase();
  const name = (namaMapel || "").trim().toUpperCase();

  const isMtk = code === "MTK" || code === "MAT" || name.includes("MATEMATIKA");
  const isIpa =
    code === "IPA" ||
    code === "BIO" ||
    code === "FIS" ||
    code === "KIM" ||
    name.includes("ILMU PENGETAHUAN ALAM") ||
    name.includes("BIOLOGI") ||
    name.includes("FISIKA") ||
    name.includes("KIMIA");
  const isBIndo =
    code === "BIN" ||
    code === "BINDO" ||
    code === "BIND" ||
    name.includes("BAHASA INDONESIA");
  const isBIng =
    code === "BIG" ||
    code === "BING" ||
    code === "BINGG" ||
    name.includes("BAHASA INGGRIS");

  if (isMtk || isIpa || isBIndo || isBIng) {
    return 75;
  }
  return 80;
}

/**
 * Memeriksa apakah mapel adalah program pengembangan bahasa (EDP / ADP)
 * yang menggunakan sub_skills (reading, speaking, listening, writing)
 * dan dikecualikan dari rata-rata/peringkat Leger utama.
 */
export function isLanguageDevMapel(kodeMapel?: string, namaMapel?: string): boolean {
  const code = (kodeMapel || "").trim().toUpperCase();
  const name = (namaMapel || "").trim().toUpperCase();
  return (
    code === "EDP" ||
    code === "ADP" ||
    name.includes("ENGLISH DEVELOPMENT") ||
    name.includes("ARABIC DEVELOPMENT")
  );
}

// =====================================================================
// BOBOT PROPORSIONAL BERIMBANG (DINAMIS 100 / N KOMPONEN AKTIF)
// =====================================================================
export type WeightComponentKey = "formatif" | "sts" | "sas";

/**
 * Menghitung komposisi bobot "Proporsional Berimbang" berdasarkan komponen aktif:
 * - 3 aktif: 33.33, 33.33, 33.34 (total tepat 100)
 * - 2 aktif: 50, 50 (komponen nonaktif 0, total tepat 100)
 * - 1 aktif: 100 (lainnya 0, total tepat 100)
 * - 0 aktif (kosong): fallback ke 3 komponen aktif (33.33, 33.33, 33.34)
 */
export function calculateProportionalWeights(activeComponents: WeightComponentKey[]): {
  bobot_formatif: number;
  bobot_sts: number;
  bobot_sas: number;
} {
  const canonicalOrder: WeightComponentKey[] = ["formatif", "sts", "sas"];
  const uniqueActive = canonicalOrder.filter((k) => activeComponents.includes(k));
  const effectiveActive = uniqueActive.length > 0 ? uniqueActive : canonicalOrder;

  const result = {
    bobot_formatif: 0,
    bobot_sts: 0,
    bobot_sas: 0,
  };

  if (effectiveActive.length === 3) {
    return {
      bobot_formatif: 33.33,
      bobot_sts: 33.33,
      bobot_sas: 33.34,
    };
  }

  const baseShare = Math.floor((100 / effectiveActive.length) * 100) / 100;
  let assignedTotal = 0;

  effectiveActive.forEach((key, index) => {
    const isLast = index === effectiveActive.length - 1;
    const share = isLast
      ? Math.round((100 - assignedTotal) * 100) / 100
      : baseShare;
    assignedTotal = Math.round((assignedTotal + share) * 100) / 100;

    if (key === "formatif") result.bobot_formatif = share;
    else if (key === "sts") result.bobot_sts = share;
    else if (key === "sas") result.bobot_sas = share;
  });

  return result;
}

/**
 * Validasi & normalisasi bobot desimal (toleransi floating-point <= 0.05)
 * agar total yang tersimpan selalu tepat 100.00.
 */
export function validateAndNormalizeBobot(
  bF: number,
  bSts: number,
  bSas: number
): { valid: boolean; bobot_formatif: number; bobot_sts: number; bobot_sas: number; total: number } {
  if (
    !Number.isFinite(bF) ||
    !Number.isFinite(bSts) ||
    !Number.isFinite(bSas) ||
    bF < 0 ||
    bSts < 0 ||
    bSas < 0
  ) {
    return { valid: false, bobot_formatif: 0, bobot_sts: 0, bobot_sas: 0, total: 0 };
  }

  const rF = Math.round(bF * 100) / 100;
  const rSts = Math.round(bSts * 100) / 100;
  const rSas = Math.round(bSas * 100) / 100;
  const total = Math.round((rF + rSts + rSas) * 100) / 100;

  if (Math.abs(total - 100) > 0.05) {
    return { valid: false, bobot_formatif: rF, bobot_sts: rSts, bobot_sas: rSas, total };
  }

  // Sesuaikan residual floating-point <= 0.05 pada komponen terakhir yang > 0 agar jumlah tepat 100
  const diff = Math.round((100 - total) * 100) / 100;
  let normF = rF;
  let normSts = rSts;
  let normSas = rSas;

  if (diff !== 0) {
    if (normSas > 0) normSas = Math.round((normSas + diff) * 100) / 100;
    else if (normSts > 0) normSts = Math.round((normSts + diff) * 100) / 100;
    else normF = Math.round((normF + diff) * 100) / 100;
  }

  return {
    valid: true,
    bobot_formatif: normF,
    bobot_sts: normSts,
    bobot_sas: normSas,
    total: 100,
  };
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
  nilai_harian_5?: number | null;
  nilai_harian_6?: number | null;
  nilai_uts?: number | null;
  nilai_uas?: number | null;
  nilai_akhir?: number | null;
  nilai_akhir_murni?: number | null;
  is_manual_na?: boolean;
  materi_1?: string;
  materi_2?: string;
  materi_3?: string;
  materi_4?: string;
  materi_5?: string;
  materi_6?: string;
  self_report_1?: string;
  self_report_2?: string;
  self_report_3?: string;
  self_report_4?: string;
  self_report_5?: string;
  self_report_6?: string;
  sub_skills?: SubSkillsLanguage;
}

export interface NilaiCalculationOptions {
  /** Ambang tuntas KKM/KKTP untuk nilai olahan & predikat (default 75) */
  kkm?: number;
  /** Jika true, nilai numerik eksplisit 0 dianggap terisi (membedakan null/undefined vs 0). */
  allowZeroAsFilled?: boolean;
  /** Jika true, `nilaiAkhir` mengembalikan nilai olahan (>= KKM untuk siswa bernilai), default false (murni). */
  useOlahan?: boolean;
}

export interface NilaiCalculationResult {
  avgFormatif: number;
  avgFormatifRounded: number;
  filledFormatifCount: number;
  rataHarianMurni: number;
  rataHarianOlahan: number;
  sts: number;
  stsOlahan: number;
  sas: number;
  sasOlahan: number;
  nilaiAkhirMurni: number;
  nilaiAkhirOlahan: number;
  nilaiAkhir: number;
  predikat?: "A" | "B" | "C" | "D";
  hasScore: boolean;
  isManualNa: boolean;
}

/**
 * Menghitung predikat (A/B/C/D) dari Nilai Akhir.
 * Rentang standar: A (>=90), B (>=80), C (>= minC, default 70 atau kkm jika < 80), D (< minC).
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
 * Single Source of Truth perhitungan Nilai Akhir (Murni & Olahan), Rata-Rata Formatif (PH1–PH6), & Predikat.
 * - Mendukung hingga 6 kolom PH (PH1–PH6) dan tetap 100% backward-compatible dengan data lama PH1–PH4.
 * - Menggunakan `??` untuk bobot sehingga bobot 0% maupun bobot desimal (33.33/33.33/33.34) sah.
 * - Rata-rata formatif HANYA membagi slot PH1..PH6 yang benar-benar terisi nilai
 *   (TIDAK terpengaruh oleh string `materi_1..6` yang terisi tanpa skor).
 * - Mempertahankan `nilai_akhir` manual Mode Ringkas (`is_manual_na === true` atau
 *   semua komponen PH1..PH6/STS/SAS kosong/0 sementara `nilai_akhir > 0`).
 * - Mendukung dual-grading (murni vs olahan >= KKM).
 */
export function calculateNilaiMapel(
  item: NilaiCalculationInput,
  bobot?: Partial<Pick<BobotNilai, "bobot_formatif" | "bobot_sts" | "bobot_sas">>,
  options?: NilaiCalculationOptions
): NilaiCalculationResult {
  const allowZero = Boolean(options?.allowZeroAsFilled);
  const effectiveKkm = isFiniteNumber(options?.kkm) && options.kkm > 0 ? clampScore(options.kkm) : 75;
  const useOlahan = Boolean(options?.useOlahan);

  const wFormatif = (bobot?.bobot_formatif ?? 50) / 100;
  const wSts = (bobot?.bobot_sts ?? 25) / 100;
  const wSas = (bobot?.bobot_sas ?? 25) / 100;

  const rawH = [
    parseOptionalScore(item.nilai_harian_1),
    parseOptionalScore(item.nilai_harian_2),
    parseOptionalScore(item.nilai_harian_3),
    parseOptionalScore(item.nilai_harian_4),
    parseOptionalScore(item.nilai_harian_5),
    parseOptionalScore(item.nilai_harian_6),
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
  const rataHarianMurni = avgFormatifRounded;
  const rataHarianOlahan = rataHarianMurni > 0 ? Math.max(effectiveKkm, rataHarianMurni) : 0;

  const parsedSts = parseOptionalScore(item.nilai_uts);
  const parsedSas = parseOptionalScore(item.nilai_uas);
  const hasSts = parsedSts !== null && (allowZero || parsedSts > 0);
  const hasSas = parsedSas !== null && (allowZero || parsedSas > 0);
  const sts = parsedSts ?? 0;
  const sas = parsedSas ?? 0;
  const stsOlahan = sts > 0 ? Math.max(effectiveKkm, Math.round(sts)) : 0;
  const sasOlahan = sas > 0 ? Math.max(effectiveKkm, Math.round(sas)) : 0;

  const hasComponentScore = filledFormatifCount > 0 || hasSts || hasSas;
  const parsedManualNa = parseOptionalScore(item.nilai_akhir);
  const manualNa = parsedManualNa !== null ? Math.round(parsedManualNa) : 0;

  // Mode Ringkas: pertahankan nilai_akhir manual jika ditandai eksplisit atau tidak ada komponen detail
  if (item.is_manual_na === true && !hasComponentScore) {
    const hasScore = allowZero ? parsedManualNa !== null : manualNa > 0;
    const naVal = hasScore ? manualNa : 0;
    return {
      avgFormatif: 0,
      avgFormatifRounded: 0,
      filledFormatifCount: 0,
      rataHarianMurni: 0,
      rataHarianOlahan: 0,
      sts: 0,
      stsOlahan: 0,
      sas: 0,
      sasOlahan: 0,
      nilaiAkhirMurni: naVal,
      nilaiAkhirOlahan: naVal,
      nilaiAkhir: naVal,
      predikat: hasScore ? calculatePredikat(naVal, options?.kkm) : undefined,
      hasScore,
      isManualNa: true,
    };
  }

  if (!hasComponentScore && manualNa > 0) {
    return {
      avgFormatif: 0,
      avgFormatifRounded: 0,
      filledFormatifCount: 0,
      rataHarianMurni: 0,
      rataHarianOlahan: 0,
      sts: 0,
      stsOlahan: 0,
      sas: 0,
      sasOlahan: 0,
      nilaiAkhirMurni: manualNa,
      nilaiAkhirOlahan: manualNa,
      nilaiAkhir: manualNa,
      predikat: calculatePredikat(manualNa, options?.kkm),
      hasScore: true,
      isManualNa: true,
    };
  }

  if (hasComponentScore) {
    const rawNaMurni = avgFormatif * wFormatif + sts * wSts + sas * wSas;
    const nilaiAkhirMurni = Math.round(clampScore(rawNaMurni));
    const nilaiAkhirOlahan = nilaiAkhirMurni > 0 ? Math.max(effectiveKkm, nilaiAkhirMurni) : nilaiAkhirMurni;
    const nilaiAkhir = useOlahan ? nilaiAkhirOlahan : nilaiAkhirMurni;
    return {
      avgFormatif,
      avgFormatifRounded,
      filledFormatifCount,
      rataHarianMurni,
      rataHarianOlahan,
      sts,
      stsOlahan,
      sas,
      sasOlahan,
      nilaiAkhirMurni,
      nilaiAkhirOlahan,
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
    rataHarianMurni: 0,
    rataHarianOlahan: 0,
    sts: 0,
    stsOlahan: 0,
    sas: 0,
    sasOlahan: 0,
    nilaiAkhirMurni: 0,
    nilaiAkhirOlahan: 0,
    nilaiAkhir: 0,
    predikat: undefined,
    hasScore: false,
    isManualNa: false,
  };
}

// =====================================================================
// GENERATOR DESKRIPSI CAPAIAN KOMPETENSI OTOMATIS (KMA 1503 / KURMER)
// =====================================================================
export interface GenerateCapaianOptions {
  kkm?: number;
  namaMapel?: string;
  isLanguageDev?: boolean;
  materis?: string[];
}

/**
 * Menyusun deskripsi Capaian Kompetensi Bahasa Indonesia secara otomatis, natural,
 * dan spesifik berdasarkan seluruh PH1–PH6 yang terisi nilai (atau fallback STS/SAS/NA).
 * Mengembalikan "" jika siswa belum memiliki nilai sama sekali.
 */
export function generateCapaianKompetensi(
  item: Partial<NilaiMapelItem>,
  options?: GenerateCapaianOptions
): string {
  const kkm =
    options?.kkm && Number.isFinite(options.kkm) && options.kkm > 0
      ? clampScore(options.kkm)
      : getStandardKKM(item.kode_mapel || "", options?.namaMapel || "");

  const kodeUpper = (item.kode_mapel || "").trim().toUpperCase();
  const isLangDev = Boolean(
    options?.isLanguageDev ?? isLanguageDevMapel(item.kode_mapel, options?.namaMapel)
  );
  const namaMapel = (options?.namaMapel || item.kode_mapel || "mata pelajaran ini").trim();

  const defaultLdpLabels =
    kodeUpper === "ADP" || namaMapel.toUpperCase().includes("ARAB")
      ? ["keterampilan Qira'ah (Membaca)", "keterampilan Kalam (Berbicara)", "keterampilan Istima' (Menyimak)", "keterampilan Kitabah (Menulis)"]
      : ["keterampilan Reading", "keterampilan Speaking", "keterampilan Listening", "keterampilan Writing"];

  const rawSlots: Array<{ score: number | null; materi?: string; index: number }> = [
    { score: parseOptionalScore(item.nilai_harian_1), materi: options?.materis?.[0] || item.materi_1, index: 1 },
    { score: parseOptionalScore(item.nilai_harian_2), materi: options?.materis?.[1] || item.materi_2, index: 2 },
    { score: parseOptionalScore(item.nilai_harian_3), materi: options?.materis?.[2] || item.materi_3, index: 3 },
    { score: parseOptionalScore(item.nilai_harian_4), materi: options?.materis?.[3] || item.materi_4, index: 4 },
    { score: parseOptionalScore(item.nilai_harian_5), materi: options?.materis?.[4] || item.materi_5, index: 5 },
    { score: parseOptionalScore(item.nilai_harian_6), materi: options?.materis?.[5] || item.materi_6, index: 6 },
  ];

  const filledSlots = rawSlots
    .filter((s): s is { score: number; materi?: string; index: number } => s.score !== null && s.score > 0)
    .map((s) => {
      const cleanMateri = (s.materi || "").trim();
      const label = cleanMateri
        ? cleanMateri
        : isLangDev && s.index <= 4
          ? defaultLdpLabels[s.index - 1]
          : `materi Lingkup ${s.index}`;
      return { score: s.score, label, index: s.index };
    });

  // Kasus A: >= 2 PH terisi nilai -> sebutkan kompetensi tertinggi & area peningkatan/konsistensi
  if (filledSlots.length >= 2) {
    const sorted = [...filledSlots].sort((a, b) => b.score - a.score);
    const highest = sorted[0];
    const lowest = sorted[sorted.length - 1];

    if (highest.score === lowest.score) {
      if (highest.score >= 90) {
        return `Menunjukkan penguasaan sangat mahir dan konsisten pada seluruh kompetensi yang dinilai, termasuk ${highest.label} dan ${lowest.label}.`;
      }
      if (highest.score >= kkm) {
        return `Menunjukkan penguasaan baik dan konsisten dalam ${highest.label} serta ${lowest.label} sesuai KKTP.`;
      }
      return `Masih memerlukan bimbingan dan penguatan lebih lanjut dalam ${highest.label} serta ${lowest.label} agar mencapai ketuntasan KKTP.`;
    }

    let kalimatKekuatan: string;
    if (highest.score >= 90) {
      kalimatKekuatan = `Menunjukkan penguasaan sangat baik dalam ${highest.label}.`;
    } else if (highest.score >= kkm) {
      kalimatKekuatan = `Menunjukkan penguasaan baik dalam ${highest.label}.`;
    } else {
      kalimatKekuatan = `Menunjukkan capaian cukup dalam ${highest.label}, namun tetap membutuhkan pendampingan.`;
    }

    let kalimatPeningkatan: string;
    if (lowest.score < kkm) {
      kalimatPeningkatan = `Perlu bimbingan dan penguatan lebih lanjut dalam ${lowest.label} agar mencapai ketuntasan KKTP.`;
    } else if (lowest.score >= 90) {
      kalimatPeningkatan = `Secara keseluruhan konsisten sangat mahir dan melampaui KKTP, termasuk dalam ${lowest.label}.`;
    } else {
      kalimatPeningkatan = `Perlu peningkatan dan latihan berkelanjutan dalam ${lowest.label} untuk mencapai hasil yang lebih optimal.`;
    }

    return `${kalimatKekuatan} ${kalimatPeningkatan}`;
  }

  // Kasus B: tepat 1 PH terisi nilai
  if (filledSlots.length === 1) {
    const only = filledSlots[0];
    if (only.score >= 90) {
      return `Menunjukkan penguasaan sangat baik dan melampaui KKTP dalam ${only.label}.`;
    }
    if (only.score >= kkm) {
      return `Menunjukkan penguasaan baik dan telah mencapai kompetensi KKTP dalam ${only.label}.`;
    }
    return `Masih memerlukan bimbingan dan penguatan lebih lanjut dalam ${only.label} agar mencapai ketuntasan KKTP.`;
  }

  // Kasus C: tidak ada PH terisi -> fallback ke STS / SAS / Nilai Akhir (atau sub_skills EDP/ADP)
  const calc = calculateNilaiMapel(item, undefined, { kkm, useOlahan: false });
  const subSkillScores = item.sub_skills
    ? [
        parseOptionalScore(item.sub_skills.reading),
        parseOptionalScore(item.sub_skills.speaking),
        parseOptionalScore(item.sub_skills.listening),
        parseOptionalScore(item.sub_skills.writing),
      ].filter((v): v is number => v !== null && v > 0)
    : [];

  const subSkillAvg =
    subSkillScores.length > 0
      ? Math.round(subSkillScores.reduce((a, b) => a + b, 0) / subSkillScores.length)
      : 0;

  const fallbackScore = calc.hasScore
    ? calc.nilaiAkhirMurni || calc.nilaiAkhir
    : parseOptionalScore(item.nilai_akhir) || subSkillAvg;

  if (!fallbackScore || fallbackScore <= 0) {
    return "";
  }

  if (fallbackScore >= 90) {
    return `Menunjukkan penguasaan sangat baik dan melampaui KKTP pada capaian pembelajaran ${namaMapel}.`;
  }
  if (fallbackScore >= kkm) {
    return `Menunjukkan penguasaan baik dan telah mencapai ketuntasan pada capaian pembelajaran ${namaMapel}.`;
  }
  return `Masih memerlukan bimbingan dan penguatan pada capaian pembelajaran ${namaMapel} agar mencapai ketuntasan KKTP.`;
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
