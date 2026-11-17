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
  field: "nilai_harian_1" | "nilai_harian_2" | "nilai_harian_3" | "nilai_harian_4" | "nilai_uts" | "nilai_uas" | "catatan_mapel";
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
// NORMALISASI & PENCOCOKAN SISWA (ATURAN A3)
// -------------------------------------------------------------

export function normalizeNis(nis: any): string {
  if (nis === null || nis === undefined) return "";
  const s = String(nis).trim();
  // Hilangkan leading single quote ' atau spasi
  return s.replace(/^'+/, "").trim();
}

export function normalizeStudentName(name: any): string {
  if (!name) return "";
  return String(name)
    .toLowerCase()
    .replace(/[.,'"`\\/_-]/g, " ") // hapus tanda baca
    .replace(/\s+/g, " ")          // rapikan spasi berlebih
    .trim();
}

export function isDeleteToken(val: any): boolean {
  if (val === null || val === undefined) return false;
  const s = String(val).trim().toUpperCase();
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
  if (val === null || val === undefined) {
    return { isBlank: true, isDelete: false, isInvalid: false, numericValue: null, rawString: "" };
  }

  const str = String(val).trim();
  if (str === "") {
    return { isBlank: true, isDelete: false, isInvalid: false, numericValue: null, rawString: "" };
  }

  if (isDeleteToken(str)) {
    return { isBlank: false, isDelete: true, isInvalid: false, numericValue: null, rawString: str };
  }

  // Cek apakah angka
  const num = Number(str);
  if (isNaN(num)) {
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
  field: "nilai_harian_1" | "nilai_harian_2" | "nilai_harian_3" | "nilai_harian_4" | "nilai_uts" | "nilai_uas";
  label: string;
}> = [
  { field: "nilai_harian_1", label: "Harian 1 (Formatif/LM 1)" },
  { field: "nilai_harian_2", label: "Harian 2 (Formatif/LM 2)" },
  { field: "nilai_harian_3", label: "Harian 3 (Formatif/LM 3)" },
  { field: "nilai_harian_4", label: "Harian 4 (Formatif/LM 4)" },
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
    nilai_harian_1?: any;
    nilai_harian_2?: any;
    nilai_harian_3?: any;
    nilai_harian_4?: any;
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
  const unmatchedRows: UnmatchedRowItem[] = [];
  const matchedStudentNisSet = new Set<string>();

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
    const rawNama = String(row.nama_siswa || "").trim();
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
        cellDiffs.push({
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
        cellDiffs.push({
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
        cellDiffs.push({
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
        cellDiffs.push({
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
      cellDiffs.push({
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
    if (row.catatan_mapel !== undefined && String(row.catatan_mapel).trim() !== "") {
      const oldCatatan = matched.catatan_mapel || "";
      const newCatatan = String(row.catatan_mapel).trim();

      if (isDeleteToken(newCatatan)) {
        cellDiffs.push({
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
          cellDiffs.push({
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
          cellDiffs.push({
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
  };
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
      } else {
        (target as any)[diff.field] = Number(diff.newValue);
      }
      appliedCount++;
    } else if (res === "delete") {
      if (diff.field === "catatan_mapel") {
        target.catatan_mapel = "";
      } else {
        (target as any)[diff.field] = 0; // atau reset
      }
      appliedCount++;
    }
    // Jika res === "use_old" atau "skip", biarkan target tetap berisi nilai lama
  });

  // Perbarui materi jika disediakan di template
  if (incomingMaterials) {
    mergedMap.forEach(item => {
      if (incomingMaterials.materi_1 && !item.materi_1) item.materi_1 = incomingMaterials.materi_1;
      if (incomingMaterials.materi_2 && !item.materi_2) item.materi_2 = incomingMaterials.materi_2;
      if (incomingMaterials.materi_3 && !item.materi_3) item.materi_3 = incomingMaterials.materi_3;
      if (incomingMaterials.materi_4 && !item.materi_4) item.materi_4 = incomingMaterials.materi_4;
    });
  }

  // Hitung ulang Nilai Akhir (NA) dan Predikat untuk setiap siswa
  const result: NilaiMapelItem[] = Array.from(mergedMap.values()).map(item => {
    const h1 = Number(item.nilai_harian_1) || 0;
    const h2 = Number(item.nilai_harian_2) || 0;
    const h3 = Number(item.nilai_harian_3) || 0;
    const h4 = Number(item.nilai_harian_4) || 0;

    let tot = 0;
    let count = 0;
    if (item.materi_1 || h1 > 0) { tot += h1; count++; }
    if (item.materi_2 || h2 > 0) { tot += h2; count++; }
    if (item.materi_3 || h3 > 0) { tot += h3; count++; }
    if (item.materi_4 || h4 > 0) { tot += h4; count++; }

    const avg = count > 0 ? tot / count : (h1 + h2 + h3 + h4) / 4;
    const uts = Number(item.nilai_uts) || 0;
    const uas = Number(item.nilai_uas) || 0;

    const na = Math.round((avg * wFormatif) + (uts * wSts) + (uas * wSas));
    const predikat: "A" | "B" | "C" | "D" =
      na >= 90 ? "A" : na >= 80 ? "B" : na >= 70 ? "C" : "D";

    return {
      ...item,
      nilai_akhir: na,
      predikat: predikat,
    };
  });

  return {
    mergedData: result,
    appliedCount,
  };
}

// -------------------------------------------------------------
// SNAPSHOT & RIWAYAT IMPOR / UNDO (ATURAN A6)
// -------------------------------------------------------------

function getHistoryStorageKey(madrasahId: MadrasahId, kodeMapel: string, kelas: string): string {
  return `rapor_nusa_import_history_${madrasahId}_${kodeMapel.toLowerCase()}_${kelas.replace(/\s+/g, "_").toLowerCase()}`;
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
    const key = getHistoryStorageKey(madrasahId, kodeMapel, kelas);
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

    // Simpan maksimal 5 snapshot terakhir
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
  kelas: string
): ImportHistoryRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const key = getHistoryStorageKey(madrasahId, kodeMapel, kelas);
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function rollbackImport(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  historyId: string
): { success: boolean; message: string; restoredData?: NilaiMapelItem[] } {
  if (typeof window === "undefined") {
    return { success: false, message: "Storage tidak tersedia." };
  }

  try {
    const key = getHistoryStorageKey(madrasahId, kodeMapel, kelas);
    const raw = localStorage.getItem(key);
    if (!raw) return { success: false, message: "Riwayat impor tidak ditemukan." };

    const list: ImportHistoryRecord[] = JSON.parse(raw);
    const idx = list.findIndex(h => h.id === historyId);
    if (idx < 0) return { success: false, message: "Sesi impor tidak ditemukan." };

    const target = list[idx];
    if (target.isUndone) {
      return { success: false, message: "Sesi impor ini sudah pernah diurungkan sebelumnya." };
    }

    target.isUndone = true;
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
