/**
 * MESIN IMPOR NILAI INKREMENTAL (MERGE, BUKAN REPLACE)
 * -----------------------------------------------------------
 * Memastikan setiap unggahan file Excel menambah atau memperbarui
 * nilai per-sel tanpa menghapus nilai lama atau menimpa tanpa izin.
 */

import type { NilaiMapelItem, BobotNilai, MadrasahId } from "../../types/index.js";

export type ImportCellAction =
  | "NEW"        // Nilai lama kosong, file berisi nilai baru -> TAMBAH
  | "UPDATE"     // Nilai lama ada dan di-update via resolusi
  | "SAME"       // Nilai lama sama persis dengan di file -> LEWATI (idempotent)
  | "CONFLICT"   // Nilai lama ada dan beda dengan nilai di file -> KONFLIK
  | "DELETE"     // Sel berisi penanda hapus eksplisit -> HAPUS
  | "INVALID"    // Nilai di luar 0-100 atau bukan angka
  | "BLANK";     // Sel di file kosong -> TIDAK BERUBAH (nilai lama dipertahankan)

export interface CellDiffItem {
  id: string; // `${nis}_${field}`
  nis: string;
  namaSiswa: string;
  field:
    | "nilai_harian_1"
    | "nilai_harian_2"
    | "nilai_harian_3"
    | "nilai_harian_4"
    | "nilai_harian_5"
    | "nilai_harian_6"
    | "nilai_uts"
    | "nilai_uas"
    | "catatan_mapel";
  fieldLabel: string;
  oldValue: number | string | null;
  newValue: number | string | null;
  action: ImportCellAction;
  resolution: "use_new" | "use_old" | "delete" | "skip";
  errorMessage?: string;
}

export interface UnmatchedRowItem {
  rowNumber: number;
  rawNis: string;
  rawNama: string;
  reason: string;
  data: any;
}

export interface ImportDiffReport {
  fileName: string;
  isLocked: boolean;
  summary: {
    totalIncomingRows: number;
    matchedStudentsCount: number;
    unmatchedRowsCount: number;
    newCount: number;
    updatedCount: number;
    sameCount: number;
    conflictCount: number;
    deleteCount: number;
    invalidCount: number;
    unchangedCount: number;
  };
  cellDiffs: CellDiffItem[];
  unmatchedRows: UnmatchedRowItem[];
  studentDiffs: {
    nis: string;
    namaSiswa: string;
    diffs: CellDiffItem[];
  }[];
  detectedMaterials?: {
    materi_1?: string;
    materi_2?: string;
    materi_3?: string;
    materi_4?: string;
    materi_5?: string;
    materi_6?: string;
  };
  detectedSelfReports?: Record<
    string,
    Partial<
      Pick<
        NilaiMapelItem,
        | "self_report_1"
        | "self_report_2"
        | "self_report_3"
        | "self_report_4"
        | "self_report_5"
        | "self_report_6"
      >
    >
  >;
}

export interface ImportHistoryRecord {
  id: string;
  timestamp: string;
  madrasahId: MadrasahId;
  kodeMapel: string;
  kelas: string;
  tahun: string;
  semester: string;
  fileName: string;
  summaryText: string;
  previousSnapshot: NilaiMapelItem[];
  appliedSnapshot: NilaiMapelItem[];
  isUndone?: boolean;
}

// -------------------------------------------------------------
// EKSTRAKSI NILAI SEL EXCELJS (FORMULA, RICHTEXT, HYPERLINK, ERROR)
// -------------------------------------------------------------

export function extractExcelCellValue(val: any): string | number | boolean | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
    return val;
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === "object") {
    // Error cell: { error: "#DIV/0!" }
    if ("error" in val && val.error !== undefined) {
      return String(val.error);
    }
    // Formula / sharedFormula cell: { formula: "...", result: 85 }
    if ("formula" in val || "sharedFormula" in val) {
      if (val.result === undefined || val.result === null) return null;
      return extractExcelCellValue(val.result);
    }
    // RichText cell: { richText: [{ text: "..." }, ...] }
    if (Array.isArray(val.richText)) {
      return val.richText.map((part: any) => String(part?.text ?? "")).join("");
    }
    // Hyperlink cell: { text: "...", hyperlink: "..." }
    if ("text" in val) {
      return extractExcelCellValue(val.text);
    }
    // Generic result wrapper
    if ("result" in val) {
      return extractExcelCellValue(val.result);
    }
  }
  return String(val);
}

// -------------------------------------------------------------
// NORMALISASI & PENCOCOKAN SISWA (ATURAN A3)
// -------------------------------------------------------------

export function normalizeNis(nis: any): string {
  const unwrapped = extractExcelCellValue(nis);
  if (unwrapped === null || unwrapped === undefined) return "";
  const s = String(unwrapped).trim();
  // Hilangkan leading single quote ' atau spasi
  return s.replace(/^'+/, "").trim();
}

export function normalizeStudentName(name: any): string {
  const unwrapped = extractExcelCellValue(name);
  if (!unwrapped) return "";
  return String(unwrapped)
    .toLowerCase()
    .replace(/[.,'"`\\/_-]/g, " ") // hapus tanda baca
    .replace(/\s+/g, " ")          // rapikan spasi berlebih
    .trim();
}

export function isDeleteToken(val: any): boolean {
  const unwrapped = extractExcelCellValue(val);
  if (unwrapped === null || unwrapped === undefined) return false;
  const s = String(unwrapped).trim().toUpperCase();
  return (
    s === "HAPUS" ||
    s === "[HAPUS]" ||
    s === "KOSONGKAN" ||
    s === "[KOSONGKAN]" ||
    s === "DELETE" ||
    s === "CLEAR" ||
    s === "RESET"
  );
}

export interface ParsedCellValue {
  isBlank: boolean;
  isDelete: boolean;
  isInvalid: boolean;
  numericValue: number | null;
  rawString: string;
  errorMessage?: string;
}

export function parseCellValue(val: any): ParsedCellValue {
  const unwrapped = extractExcelCellValue(val);
  if (unwrapped === null || unwrapped === undefined) {
    return { isBlank: true, isDelete: false, isInvalid: false, numericValue: null, rawString: "" };
  }

  const str = String(unwrapped).trim();
  if (str === "") {
    return { isBlank: true, isDelete: false, isInvalid: false, numericValue: null, rawString: "" };
  }

  if (isDeleteToken(str)) {
    return { isBlank: false, isDelete: true, isInvalid: false, numericValue: null, rawString: str };
  }

  // Tolak format ribuan Indonesia (mis. "1.000") agar tidak keliru dibaca sebagai 1
  if (/^-?\d{1,3}(\.\d{3})+$/.test(str)) {
    const thousandsVal = Number(str.replace(/\./g, ""));
    return {
      isBlank: false,
      isDelete: false,
      isInvalid: true,
      numericValue: thousandsVal,
      rawString: str,
      errorMessage: `Nilai ${str} (${thousandsVal}) di luar rentang sah (0 - 100)`,
    };
  }

  // Dukungan desimal koma Indonesia (mis. "85,5" -> 85.5)
  const normalizedNumStr = /^-?\d+,\d+$/.test(str) ? str.replace(",", ".") : str;

  // Cek apakah angka
  const num = Number(normalizedNumStr);
  if (isNaN(num) || !Number.isFinite(num)) {
    return {
      isBlank: false,
      isDelete: false,
      isInvalid: true,
      numericValue: null,
      rawString: str,
      errorMessage: `"${str}" bukan angka nilai yang valid`,
    };
  }

  if (num < 0 || num > 100) {
    return {
      isBlank: false,
      isDelete: false,
      isInvalid: true,
      numericValue: num,
      rawString: str,
      errorMessage: `Nilai ${num} di luar rentang sah (0 - 100)`,
    };
  }

  return {
    isBlank: false,
    isDelete: false,
    isInvalid: false,
    numericValue: num,
    rawString: str,
  };
}

// -------------------------------------------------------------
// KOMPARASI PER SEL & PERHITUNGAN DIFF (ATURAN A1, A2, A5)
// -------------------------------------------------------------

const COMPONENT_FIELDS: Array<{
  field:
    | "nilai_harian_1"
    | "nilai_harian_2"
    | "nilai_harian_3"
    | "nilai_harian_4"
    | "nilai_harian_5"
    | "nilai_harian_6"
    | "nilai_uts"
    | "nilai_uas";
  label: string;
}> = [
  { field: "nilai_harian_1", label: "Harian 1 (Formatif/LM 1)" },
  { field: "nilai_harian_2", label: "Harian 2 (Formatif/LM 2)" },
  { field: "nilai_harian_3", label: "Harian 3 (Formatif/LM 3)" },
  { field: "nilai_harian_4", label: "Harian 4 (Formatif/LM 4)" },
  { field: "nilai_harian_5", label: "Harian 5 (Formatif/LM 5)" },
  { field: "nilai_harian_6", label: "Harian 6 (Formatif/LM 6)" },
  { field: "nilai_uts", label: "STS / UTS" },
  { field: "nilai_uas", label: "SAS / UAS" },
];

export function computeImportDiff(
  existingList: NilaiMapelItem[],
  incomingRows: Array<{
    nis?: any;
    nama_siswa?: any;
    materi_1?: any;
    materi_2?: any;
    materi_3?: any;
    materi_4?: any;
    materi_5?: any;
    materi_6?: any;
    nilai_harian_1?: any;
    nilai_harian_2?: any;
    nilai_harian_3?: any;
    nilai_harian_4?: any;
    nilai_harian_5?: any;
    nilai_harian_6?: any;
    self_report_1?: any;
    self_report_2?: any;
    self_report_3?: any;
    self_report_4?: any;
    self_report_5?: any;
    self_report_6?: any;
    nilai_uts?: any;
    nilai_uas?: any;
    catatan_mapel?: any;
    [key: string]: any;
  }>,
  options: {
    fileName?: string;
    isLocked?: boolean;
  } = {}
): ImportDiffReport {
  const fileName = options.fileName || "impor_nilai.xlsx";
  const isLocked = Boolean(options.isLocked);

  const cellDiffs: CellDiffItem[] = [];
  const cellDiffIndexMap = new Map<string, number>();
  const unmatchedRows: UnmatchedRowItem[] = [];
  const matchedStudentNisSet = new Set<string>();
  const detectedMaterials: NonNullable<ImportDiffReport["detectedMaterials"]> = {};
  const detectedSelfReports: NonNullable<ImportDiffReport["detectedSelfReports"]> = {};

  // Helper deduplikasi: bila baris siswa muncul ganda di file Excel, update entri diff yang sama
  const upsertCellDiff = (item: CellDiffItem) => {
    const existingIdx = cellDiffIndexMap.get(item.id);
    if (existingIdx !== undefined) {
      cellDiffs[existingIdx] = item;
    } else {
      cellDiffIndexMap.set(item.id, cellDiffs.length);
      cellDiffs.push(item);
    }
  };

  // Map siswa existing untuk pencarian cepat
  const existingByNis = new Map<string, NilaiMapelItem>();
  const existingByNameNorm = new Map<string, NilaiMapelItem[]>();

  existingList.forEach(item => {
    const normNis = normalizeNis(item.nis);
    if (normNis) existingByNis.set(normNis, item);

    // Tanpa leading zeros untuk pencocokan toleran
    const strippedNis = normNis.replace(/^0+/, "");
    if (strippedNis && strippedNis !== normNis) {
      existingByNis.set(strippedNis, item);
    }

    const normName = normalizeStudentName(item.nama_siswa);
    if (normName) {
      const arr = existingByNameNorm.get(normName) || [];
      arr.push(item);
      existingByNameNorm.set(normName, arr);
    }
  });

  // Proses setiap baris yang masuk dari Excel
  incomingRows.forEach((row, idx) => {
    const rawNis = normalizeNis(row.nis);
    const unwrappedNama = extractExcelCellValue(row.nama_siswa);
    const rawNama = String(unwrappedNama ?? "").trim();
    const rowNum = idx + 1; // atau baris excel

    // 1. Cari siswa yang cocok
    let matched: NilaiMapelItem | undefined;

    // Prioritas 1: NIS eksak atau NIS stripped leading zeros
    if (rawNis) {
      matched = existingByNis.get(rawNis) || existingByNis.get(rawNis.replace(/^0+/, ""));
    }

    // Prioritas 2: Nama dinormalkan jika NIS tidak cocok
    if (!matched && rawNama) {
      const candidates = existingByNameNorm.get(normalizeStudentName(rawNama));
      if (candidates && candidates.length === 1) {
        matched = candidates[0];
      } else if (candidates && candidates.length > 1) {
        // Ambiguitas: ada nama kembar
        unmatchedRows.push({
          rowNumber: rowNum,
          rawNis,
          rawNama,
          reason: `Nama siswa ambigu (ditemukan ${candidates.length} siswa dengan nama serupa). Perlu dicocokkan dengan NIS.`,
          data: row,
        });
        return;
      }
    }

    // Jika tidak ditemukan sama sekali -> Catat ke baris bermasalah (TIDAK DIBUANG DIAM-DIAM)
    if (!matched) {
      unmatchedRows.push({
        rowNumber: rowNum,
        rawNis,
        rawNama,
        reason: rawNis
          ? `NIS "${rawNis}" (${rawNama || "Tanpa Nama"}) tidak terdaftar di kelas ini.`
          : `Nama "${rawNama}" tidak ditemukan dan kolom NIS kosong.`,
        data: row,
      });
      return;
    }

    matchedStudentNisSet.add(matched.nis);

    // Tangkap materi_1..materi_6 jika tersedia pada baris Excel
    for (const mKey of ["materi_1", "materi_2", "materi_3", "materi_4", "materi_5", "materi_6"] as const) {
      if (!detectedMaterials[mKey]) {
        const mVal = String(extractExcelCellValue(row[mKey]) ?? "").trim();
        if (mVal) detectedMaterials[mKey] = mVal;
      }
    }

    // Tangkap self_report_1..self_report_6 bila tersedia pada template terintegrasi
    for (const srKey of [
      "self_report_1",
      "self_report_2",
      "self_report_3",
      "self_report_4",
      "self_report_5",
      "self_report_6",
    ] as const) {
      const srVal = String(extractExcelCellValue(row[srKey]) ?? "").trim();
      if (srVal) {
        if (!detectedSelfReports[matched.nis]) detectedSelfReports[matched.nis] = {};
        detectedSelfReports[matched.nis][srKey] = srVal;
      }
    }

    // 2. Evaluasi setiap komponen nilai
    for (const comp of COMPONENT_FIELDS) {
      const field = comp.field;
      const rawIncomingVal = row[field];
      const parsed = parseCellValue(rawIncomingVal);

      const oldNum = matched[field] !== undefined && matched[field] !== null
        ? Number(matched[field])
        : null;

      // Aturan Penggabungan Sel (A2):
      // Kasus A: Sel di file kosong -> TIDAK ADA PERUBAHAN (nilai lama dipertahankan)
      if (parsed.isBlank) {
        // Abaikan atau catat jika diperlukan untuk audit
        continue;
      }

      // Kasus B: Nilai tidak valid (di luar 0-100 atau bukan angka)
      if (parsed.isInvalid) {
        upsertCellDiff({
          id: `${matched.nis}_${field}`,
          nis: matched.nis,
          namaSiswa: matched.nama_siswa,
          field,
          fieldLabel: comp.label,
          oldValue: oldNum,
          newValue: parsed.rawString,
          action: "INVALID",
          resolution: "skip",
          errorMessage: parsed.errorMessage,
        });
        continue;
      }

      // Kasus C: Penanda Hapus Eksplisit (HAPUS / [KOSONGKAN])
      if (parsed.isDelete) {
        upsertCellDiff({
          id: `${matched.nis}_${field}`,
          nis: matched.nis,
          namaSiswa: matched.nama_siswa,
          field,
          fieldLabel: comp.label,
          oldValue: oldNum,
          newValue: null,
          action: "DELETE",
          resolution: "delete",
        });
        continue;
      }

      const newNum = parsed.numericValue!;

      // Kasus D: Nilai sama persis -> LEWATI (idempotent)
      if (oldNum !== null && oldNum === newNum) {
        upsertCellDiff({
          id: `${matched.nis}_${field}`,
          nis: matched.nis,
          namaSiswa: matched.nama_siswa,
          field,
          fieldLabel: comp.label,
          oldValue: oldNum,
          newValue: newNum,
          action: "SAME",
          resolution: "skip",
        });
        continue;
      }

      // Kasus E: Nilai lama belum ada / kosong (0) -> TAMBAH (Nilai Baru)
      if (oldNum === null || oldNum === undefined || oldNum === 0) {
        upsertCellDiff({
          id: `${matched.nis}_${field}`,
          nis: matched.nis,
          namaSiswa: matched.nama_siswa,
          field,
          fieldLabel: comp.label,
          oldValue: oldNum ?? 0,
          newValue: newNum,
          action: "NEW",
          resolution: "use_new",
        });
        continue;
      }

      // Kasus F: Nilai lama ada (> 0) dan BEDA dengan nilai baru -> KONFLIK
      upsertCellDiff({
        id: `${matched.nis}_${field}`,
        nis: matched.nis,
        namaSiswa: matched.nama_siswa,
        field,
        fieldLabel: comp.label,
        oldValue: oldNum,
        newValue: newNum,
        action: "CONFLICT",
        resolution: "use_old", // default aman: pertahankan nilai lama sampai guru memilih
      });
    }

    // Evaluasi Catatan Mapel jika ada di file
    const rawCatatanUnwrapped = extractExcelCellValue(row.catatan_mapel);
    if (rawCatatanUnwrapped !== null && String(rawCatatanUnwrapped).trim() !== "") {
      const oldCatatan = matched.catatan_mapel || "";
      const newCatatan = String(rawCatatanUnwrapped).trim();

      if (isDeleteToken(newCatatan)) {
        upsertCellDiff({
          id: `${matched.nis}_catatan_mapel`,
          nis: matched.nis,
          namaSiswa: matched.nama_siswa,
          field: "catatan_mapel",
          fieldLabel: "Catatan Mapel",
          oldValue: oldCatatan,
          newValue: "",
          action: "DELETE",
          resolution: "delete",
        });
      } else if (oldCatatan !== newCatatan) {
        if (!oldCatatan) {
          upsertCellDiff({
            id: `${matched.nis}_catatan_mapel`,
            nis: matched.nis,
            namaSiswa: matched.nama_siswa,
            field: "catatan_mapel",
            fieldLabel: "Catatan Mapel",
            oldValue: "",
            newValue: newCatatan,
            action: "NEW",
            resolution: "use_new",
          });
        } else {
          upsertCellDiff({
            id: `${matched.nis}_catatan_mapel`,
            nis: matched.nis,
            namaSiswa: matched.nama_siswa,
            field: "catatan_mapel",
            fieldLabel: "Catatan Mapel",
            oldValue: oldCatatan,
            newValue: newCatatan,
            action: "CONFLICT",
            resolution: "use_old",
          });
        }
      } else {
        upsertCellDiff({
          id: `${matched.nis}_catatan_mapel`,
          nis: matched.nis,
          namaSiswa: matched.nama_siswa,
          field: "catatan_mapel",
          fieldLabel: "Catatan Mapel",
          oldValue: oldCatatan,
          newValue: newCatatan,
          action: "SAME",
          resolution: "skip",
        });
      }
    }
  });

  // Susun rekap studentDiffs
  const studentDiffMap = new Map<string, { nis: string; namaSiswa: string; diffs: CellDiffItem[] }>();
  cellDiffs.forEach(diff => {
    if (!studentDiffMap.has(diff.nis)) {
      studentDiffMap.set(diff.nis, {
        nis: diff.nis,
        namaSiswa: diff.namaSiswa,
        diffs: [],
      });
    }
    studentDiffMap.get(diff.nis)!.diffs.push(diff);
  });

  // Hitung ringkasan metrik
  let newCount = 0;
  let updatedCount = 0;
  let sameCount = 0;
  let conflictCount = 0;
  let deleteCount = 0;
  let invalidCount = 0;

  cellDiffs.forEach(d => {
    if (d.action === "NEW") newCount++;
    else if (d.action === "UPDATE") updatedCount++;
    else if (d.action === "SAME") sameCount++;
    else if (d.action === "CONFLICT") conflictCount++;
    else if (d.action === "DELETE") deleteCount++;
    else if (d.action === "INVALID") invalidCount++;
  });

  return {
    fileName,
    isLocked,
    summary: {
      totalIncomingRows: incomingRows.length,
      matchedStudentsCount: matchedStudentNisSet.size,
      unmatchedRowsCount: unmatchedRows.length,
      newCount,
      updatedCount,
      sameCount,
      conflictCount,
      deleteCount,
      invalidCount,
      unchangedCount: sameCount,
    },
    cellDiffs,
    unmatchedRows,
    studentDiffs: Array.from(studentDiffMap.values()),
    detectedMaterials: Object.keys(detectedMaterials).length > 0 ? detectedMaterials : undefined,
    detectedSelfReports: Object.keys(detectedSelfReports).length > 0 ? detectedSelfReports : undefined,
  };
}

function buildAutoCapaianDeskripsi(item: NilaiMapelItem, kkm = 75): string {
  const kodeUpper = (item.kode_mapel || "").trim().toUpperCase();
  const isLangDev = kodeUpper === "EDP" || kodeUpper === "ADP";
  const defaultLdpLabels =
    kodeUpper === "ADP"
      ? ["keterampilan Qira'ah (Membaca)", "keterampilan Kalam (Berbicara)", "keterampilan Istima' (Menyimak)", "keterampilan Kitabah (Menulis)"]
      : ["keterampilan Reading", "keterampilan Speaking", "keterampilan Listening", "keterampilan Writing"];

  const rawSlots: Array<{ score: number; materi?: string; index: number }> = [
    { score: Number(item.nilai_harian_1) || 0, materi: item.materi_1, index: 1 },
    { score: Number(item.nilai_harian_2) || 0, materi: item.materi_2, index: 2 },
    { score: Number(item.nilai_harian_3) || 0, materi: item.materi_3, index: 3 },
    { score: Number(item.nilai_harian_4) || 0, materi: item.materi_4, index: 4 },
    { score: Number(item.nilai_harian_5) || 0, materi: item.materi_5, index: 5 },
    { score: Number(item.nilai_harian_6) || 0, materi: item.materi_6, index: 6 },
  ];

  const filledSlots = rawSlots
    .filter(s => Number.isFinite(s.score) && s.score > 0)
    .map(s => {
      const cleanMateri = (s.materi || "").trim();
      const label = cleanMateri
        ? cleanMateri
        : isLangDev && s.index <= 4
          ? defaultLdpLabels[s.index - 1]
          : `materi Lingkup ${s.index}`;
      return { score: s.score, label, index: s.index };
    });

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

    const kalimatKekuatan =
      highest.score >= 90
        ? `Menunjukkan penguasaan sangat baik dalam ${highest.label}.`
        : highest.score >= kkm
          ? `Menunjukkan penguasaan baik dalam ${highest.label}.`
          : `Menunjukkan capaian cukup dalam ${highest.label}, namun tetap membutuhkan pendampingan.`;

    const kalimatPeningkatan =
      lowest.score < kkm
        ? `Perlu bimbingan dan penguatan lebih lanjut dalam ${lowest.label} agar mencapai ketuntasan KKTP.`
        : lowest.score >= 90
          ? `Secara keseluruhan konsisten sangat mahir dan melampaui KKTP, termasuk dalam ${lowest.label}.`
          : `Perlu peningkatan dan latihan berkelanjutan dalam ${lowest.label} untuk mencapai hasil yang lebih optimal.`;

    return `${kalimatKekuatan} ${kalimatPeningkatan}`;
  }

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

  const fallbackScore = Number(item.nilai_akhir_murni ?? item.nilai_akhir) || 0;
  if (fallbackScore <= 0) return "";
  const labelMapel = (item.kode_mapel || "mata pelajaran ini").trim();
  if (fallbackScore >= 90) {
    return `Menunjukkan penguasaan sangat baik dan melampaui KKTP pada capaian pembelajaran ${labelMapel}.`;
  }
  if (fallbackScore >= kkm) {
    return `Menunjukkan penguasaan baik dan telah mencapai ketuntasan pada capaian pembelajaran ${labelMapel}.`;
  }
  return `Masih memerlukan bimbingan dan penguatan pada capaian pembelajaran ${labelMapel} agar mencapai ketuntasan KKTP.`;
}

// -------------------------------------------------------------
// APLIKASI DIFF & PENGGABUNGAN DATA (MERGE COMMIT)
// -------------------------------------------------------------

export function applyImportDiff(
  existingList: NilaiMapelItem[],
  diffReport: ImportDiffReport,
  resolutions: Record<string, "use_new" | "use_old" | "delete" | "skip">,
  bobot?: BobotNilai,
  incomingMaterials?: {
    materi_1?: string;
    materi_2?: string;
    materi_3?: string;
    materi_4?: string;
    materi_5?: string;
    materi_6?: string;
  }
): {
  mergedData: NilaiMapelItem[];
  appliedCount: number;
} {
  if (diffReport.isLocked) {
    throw new Error("Gagal menyimpan: Status nilai kelas ini sudah terkunci/terkirim ke wali kelas.");
  }

  const wFormatif = (bobot?.bobot_formatif ?? 50) / 100;
  const wSts = (bobot?.bobot_sts ?? 25) / 100;
  const wSas = (bobot?.bobot_sas ?? 25) / 100;

  let appliedCount = 0;

  // Clone data lama agar immutable
  const mergedMap = new Map<string, NilaiMapelItem>();
  existingList.forEach(item => {
    mergedMap.set(item.nis, { ...item });
  });

  // Terapkan setiap diff sesuai resolusi
  diffReport.cellDiffs.forEach(diff => {
    if (diff.action === "INVALID" || diff.action === "SAME") {
      return;
    }

    const res = resolutions[diff.id] || diff.resolution;
    const target = mergedMap.get(diff.nis);
    if (!target) return;

    if (res === "use_new" && diff.newValue !== null) {
      if (diff.field === "catatan_mapel") {
        target.catatan_mapel = String(diff.newValue);
        target.is_manual_catatan = true;
      } else {
        (target as any)[diff.field] = Number(diff.newValue);
        target.is_manual_na = false;
      }
      appliedCount++;
    } else if (res === "delete") {
      if (diff.field === "catatan_mapel") {
        target.catatan_mapel = "";
        target.is_manual_catatan = false;
      } else {
        // Reset komponen ke 0 (tidak dihitung ke rata-rata formatif oleh rumus terpusat)
        (target as any)[diff.field] = 0;
        target.is_manual_na = false;
      }
      appliedCount++;
    }
    // Jika res === "use_old" atau "skip", biarkan target tetap berisi nilai lama
  });

  // Terapkan self_report_1..6 jika tersedia pada template terintegrasi
  if (diffReport.detectedSelfReports) {
    Object.entries(diffReport.detectedSelfReports).forEach(([nis, srMap]) => {
      const target = mergedMap.get(nis);
      if (!target) return;
      for (const srKey of [
        "self_report_1",
        "self_report_2",
        "self_report_3",
        "self_report_4",
        "self_report_5",
        "self_report_6",
      ] as const) {
        if (srMap[srKey]) {
          target[srKey] = srMap[srKey];
        }
      }
    });
  }

  // Perbarui materi 1..6 jika disediakan (non-kosong) baik via incomingMaterials maupun detectedMaterials
  const mergedMaterials = {
    materi_1: incomingMaterials?.materi_1?.trim() || diffReport.detectedMaterials?.materi_1?.trim() || "",
    materi_2: incomingMaterials?.materi_2?.trim() || diffReport.detectedMaterials?.materi_2?.trim() || "",
    materi_3: incomingMaterials?.materi_3?.trim() || diffReport.detectedMaterials?.materi_3?.trim() || "",
    materi_4: incomingMaterials?.materi_4?.trim() || diffReport.detectedMaterials?.materi_4?.trim() || "",
    materi_5: incomingMaterials?.materi_5?.trim() || diffReport.detectedMaterials?.materi_5?.trim() || "",
    materi_6: incomingMaterials?.materi_6?.trim() || diffReport.detectedMaterials?.materi_6?.trim() || "",
  };
  if (
    mergedMaterials.materi_1 ||
    mergedMaterials.materi_2 ||
    mergedMaterials.materi_3 ||
    mergedMaterials.materi_4 ||
    mergedMaterials.materi_5 ||
    mergedMaterials.materi_6
  ) {
    mergedMap.forEach(item => {
      if (mergedMaterials.materi_1) item.materi_1 = mergedMaterials.materi_1;
      if (mergedMaterials.materi_2) item.materi_2 = mergedMaterials.materi_2;
      if (mergedMaterials.materi_3) item.materi_3 = mergedMaterials.materi_3;
      if (mergedMaterials.materi_4) item.materi_4 = mergedMaterials.materi_4;
      if (mergedMaterials.materi_5) item.materi_5 = mergedMaterials.materi_5;
      if (mergedMaterials.materi_6) item.materi_6 = mergedMaterials.materi_6;
    });
  }

  // Hitung ulang Nilai Akhir (NA), Predikat, Deskripsi Otomatis & sub_skills (selaras src/lib/grading.ts)
  const result: NilaiMapelItem[] = Array.from(mergedMap.values()).map(item => {
    const h1 = Number(item.nilai_harian_1) || 0;
    const h2 = Number(item.nilai_harian_2) || 0;
    const h3 = Number(item.nilai_harian_3) || 0;
    const h4 = Number(item.nilai_harian_4) || 0;
    const h5 = Number(item.nilai_harian_5) || 0;
    const h6 = Number(item.nilai_harian_6) || 0;

    // Rata-rata formatif HANYA membagi komponen H1..H6 yang terisi (> 0), tidak terpengaruh teks materi
    let tot = 0;
    let count = 0;
    if (h1 > 0) { tot += h1; count++; }
    if (h2 > 0) { tot += h2; count++; }
    if (h3 > 0) { tot += h3; count++; }
    if (h4 > 0) { tot += h4; count++; }
    if (h5 > 0) { tot += h5; count++; }
    if (h6 > 0) { tot += h6; count++; }

    const avg = count > 0 ? tot / count : 0;
    const rataHarianMurni = count > 0 ? Math.round(avg + 1e-9) : 0;
    const uts = Number(item.nilai_uts) || 0;
    const uas = Number(item.nilai_uas) || 0;
    const hasComponentScore = count > 0 || uts > 0 || uas > 0;

    let na = 0;
    let predikat: "A" | "B" | "C" | "D" | undefined = undefined;
    let isManualNa = false;

    if (hasComponentScore) {
      na = Math.round(Math.min(100, Math.max(0, (avg * wFormatif) + (uts * wSts) + (uas * wSas))) + 1e-9);
      predikat = na >= 90 ? "A" : na >= 80 ? "B" : na >= 70 ? "C" : "D";
      isManualNa = false;
    } else if ((item.is_manual_na || (Number(item.nilai_akhir) || 0) > 0) && (Number(item.nilai_akhir) || 0) > 0) {
      na = Math.round(Math.min(100, Math.max(0, Number(item.nilai_akhir) || 0)) + 1e-9);
      predikat = na >= 90 ? "A" : na >= 80 ? "B" : na >= 70 ? "C" : "D";
      isManualNa = true;
    }

    const kodeUpper = (item.kode_mapel || "").trim().toUpperCase();
    const isLangDev = kodeUpper === "EDP" || kodeUpper === "ADP";

    const updatedItem: NilaiMapelItem = {
      ...item,
      rata_harian_murni: rataHarianMurni,
      nilai_akhir_murni: na,
      nilai_akhir: na,
      is_manual_na: isManualNa,
      predikat,
      sub_skills: isLangDev
        ? {
            reading: h1,
            speaking: h2,
            listening: h3,
            writing: h4,
          }
        : undefined,
    };

    if (!updatedItem.is_manual_catatan && (hasComponentScore || isManualNa)) {
      updatedItem.catatan_mapel = buildAutoCapaianDeskripsi(updatedItem);
    }

    return updatedItem;
  });

  return {
    mergedData: result,
    appliedCount,
  };
}

// -------------------------------------------------------------
// SNAPSHOT & RIWAYAT IMPOR / UNDO (TERISOLASI PER PERIODE)
// -------------------------------------------------------------

export function getHistoryStorageKey(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  tahun?: string,
  semester?: string
): string {
  const normKelas = kelas.trim().replace(/[\s\-_.]+/g, "_").toLowerCase();
  const base = `rapor_nusa_import_history_${madrasahId}_${kodeMapel.trim().toLowerCase()}_${normKelas}`;
  if (tahun && semester) {
    const cleanTahun = tahun.trim().replace(/[^a-zA-Z0-9]+/g, "-");
    return `${base}_${cleanTahun}_s${semester.trim()}`;
  }
  return base;
}

export function saveImportSnapshot(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  tahun: string,
  semester: string,
  fileName: string,
  previousSnapshot: NilaiMapelItem[],
  appliedSnapshot: NilaiMapelItem[],
  summaryText: string
): ImportHistoryRecord | null {
  if (typeof window === "undefined") return null;

  try {
    const key = getHistoryStorageKey(madrasahId, kodeMapel, kelas, tahun, semester);
    const raw = localStorage.getItem(key);
    const existingHistory: ImportHistoryRecord[] = raw ? JSON.parse(raw) : [];

    const record: ImportHistoryRecord = {
      id: `history_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      madrasahId,
      kodeMapel,
      kelas,
      tahun,
      semester,
      fileName,
      summaryText,
      previousSnapshot: JSON.parse(JSON.stringify(previousSnapshot)),
      appliedSnapshot: JSON.parse(JSON.stringify(appliedSnapshot)),
      isUndone: false,
    };

    // Simpan maksimal 5 snapshot terakhir per (madrasah, mapel, kelas, tahun, semester)
    const updated = [record, ...existingHistory].slice(0, 5);
    localStorage.setItem(key, JSON.stringify(updated));
    return record;
  } catch (err) {
    console.error("Gagal menyimpan snapshot riwayat impor:", err);
    return null;
  }
}

export function getImportHistory(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  tahun?: string,
  semester?: string
): ImportHistoryRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const key = getHistoryStorageKey(madrasahId, kodeMapel, kelas, tahun, semester);
    const raw = localStorage.getItem(key);
    const list: ImportHistoryRecord[] = raw ? JSON.parse(raw) : [];
    if (tahun && semester) {
      return list.filter(h => h.tahun === tahun && h.semester === semester);
    }
    return list;
  } catch {
    return [];
  }
}

export function rollbackImport(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  historyId: string,
  tahun?: string,
  semester?: string,
  isLocked?: boolean
): { success: boolean; message: string; restoredData?: NilaiMapelItem[] } {
  if (typeof window === "undefined") {
    return { success: false, message: "Storage tidak tersedia." };
  }
  if (isLocked) {
    return {
      success: false,
      message: "Tidak dapat mengurungkan impor: Status nilai kelas ini sudah terkunci/terkirim ke wali kelas.",
    };
  }

  try {
    const key = getHistoryStorageKey(madrasahId, kodeMapel, kelas, tahun, semester);
    const raw = localStorage.getItem(key);
    if (!raw) return { success: false, message: "Riwayat impor tidak ditemukan." };

    const list: ImportHistoryRecord[] = JSON.parse(raw);
    const idx = list.findIndex(h => h.id === historyId);
    if (idx < 0) return { success: false, message: "Sesi impor tidak ditemukan." };

    const target = list[idx];
    if (tahun && semester && (target.tahun !== tahun || target.semester !== semester)) {
      return { success: false, message: "Sesi impor bukan milik periode tahun/semester aktif." };
    }
    if (target.isUndone) {
      return { success: false, message: "Sesi impor ini sudah pernah diurungkan sebelumnya." };
    }

    // Tandai sesi target (dan sesi lebih baru di atasnya yg ikut ter-rollback) sebagai sudah diurungkan
    for (let i = 0; i <= idx; i++) {
      list[i].isUndone = true;
    }
    localStorage.setItem(key, JSON.stringify(list));

    return {
      success: true,
      message: `Impor dari file "${target.fileName}" berhasil diurungkan. Nilai dikembalikan ke kondisi sebelumnya.`,
      restoredData: target.previousSnapshot,
    };
  } catch (err: any) {
    return { success: false, message: "Gagal mengurungkan impor: " + err.message };
  }
}
