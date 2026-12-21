import type ExcelJS from "exceljs";
import type { SchoolConfig, Siswa } from "@/types";
import { normalizeKelasName } from "@/lib/grading";

export interface JurnalGuruExportParams {
  config: SchoolConfig;
  siswa: Siswa[];
  /** Daftar kelas berurutan (mis. hasil sortRombelList). Jika kosong, dihitung dari siswa aktif. */
  classes?: string[];
  tahun: string;
  semester: string;
  /** Optional PNG base64 logo (data URL atau base64 murni) untuk halaman cover. */
  logoBase64?: string | null;
}

const SHEET_COVER = "Cov. J Guru (UTAMA)";
const SHEET_MENGAJAR = "J. Mengajar";
const SHEET_SIKAP = "catatan Sikap";
const SHEET_HADIR = "D.HADIR";
const SHEET_NILAI = "Nilai KD";

// Palet cetak profesional "Modern Clean Madrasah"
const C = {
  primary: "FF0F5132",      // Hijau tua madrasah
  primaryMid: "FF166534",   // Hijau sub-header
  primaryLight: "FF1E7E4E", // Hijau sub-indeks
  tint: "FFE6F2EC",         // Hijau lembut (banner kelas, metadata)
  tintSoft: "FFF2F7F4",     // Hijau sangat lembut (zebra & card bg)
  zebra: "FFF7FAF8",        // Zebra baris tabel
  reserve: "FFFCFCFC",      // Baris cadangan mutasi
  gold: "FFC59B27",         // Garis aksen emas tipis
  white: "FFFFFFFF",
  ink: "FF0F172A",
  inkSub: "FF334155",
  inkMuted: "FF64748B",
  borderOuter: "FF14532D",
  borderInner: "FFB6C4BE",
  borderSoft: "FFD5DFDA",
  slateCard: "FFF8FAFC",
} as const;

const FONT_NAME = "Calibri";

const THIN_INNER: Partial<ExcelJS.Border> = { style: "thin", color: { argb: C.borderInner } };
const THIN_OUTER: Partial<ExcelJS.Border> = { style: "thin", color: { argb: C.borderOuter } };
const MED_OUTER: Partial<ExcelJS.Border> = { style: "medium", color: { argb: C.borderOuter } };
const THIN_SOFT: Partial<ExcelJS.Border> = { style: "thin", color: { argb: C.borderSoft } };
const THIN_WHITE: Partial<ExcelJS.Border> = { style: "thin", color: { argb: "FF2F7D56" } };

const GRID_CELL_BORDER: Partial<ExcelJS.Borders> = {
  top: THIN_INNER,
  left: THIN_INNER,
  bottom: THIN_INNER,
  right: THIN_INNER,
};

const HEADER_CELL_BORDER: Partial<ExcelJS.Borders> = {
  top: THIN_OUTER,
  left: THIN_WHITE,
  bottom: THIN_OUTER,
  right: THIN_WHITE,
};

const DOKUMEN_GURU_LIST = [
  "1. KALDIK",
  "2. RENCANA PEKAN EFEKTIF",
  "3. PROTA DAN PROMES",
  "4. JADWAL KBM",
  "5. JURNAL PEMBELAJARAN",
  "6. JURNAL PENILAIAN SIKAP",
  "7. DAFTAR HADIR SISWA",
  "8. DAFTAR NILAI SISWA",
];

const DOKUMEN_WALI_LIST = [
  "1. Struktur Kelas",
  "2. Jadwal Piket Kelas",
  "3. Daftar Inventaris Kelas",
  "4. Rekap Absen dan Prestasi",
  "5. Bimbingan dan Konseling Kelas",
  "6. Tgl Lahir dan Kesehatan Siswa",
  "7. Keuangan Kelas",
];

const RESERVE_ROWS_PER_CLASS = 4;
const DEFAULT_JOURNAL_ROWS = 22;

function getSemesterLabel(semester: string): string {
  const s = String(semester || "").trim().toLowerCase();
  if (s === "1" || s.includes("gasal") || s.includes("ganjil")) return "Gasal";
  return "Genap";
}

function getFullMadrasahName(config: SchoolConfig): string {
  const raw = (config.nama_madrasah || "").trim();
  if (/^mts\b/i.test(raw)) {
    return raw.replace(/^mts\b/i, "MADRASAH TSANAWIYAH").toUpperCase();
  }
  if (/^ma\b/i.test(raw)) {
    return raw.replace(/^ma\b/i, "MADRASAH ALIYAH").toUpperCase();
  }
  if (raw) return raw.toUpperCase();
  return config.jenjang === "MA" ? "MADRASAH ALIYAH" : "MADRASAH TSANAWIYAH";
}

function getVisiMisiText(config: SchoolConfig): string {
  if (config.jenjang === "MA") {
    return "Terwujudnya generasi muslim kaffah, berilmu amaliyah, beramal ilmiyah, berakhlakul karimah, serta peduli lingkungan";
  }
  return "Terwujudnya generasi muslim kaffah, alim, handal, serta peduli kebersihan dan lingkungan";
}

function getKota(config: SchoolConfig): string {
  return (config.kota_tanggal || "Blitar").trim() || "Blitar";
}

function formatTanggalCetakId(date = new Date()): string {
  const bulan = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ];
  return `${date.getDate()} ${bulan[date.getMonth()]} ${date.getFullYear()}`;
}

function compareKelasFallback(a: string, b: string): number {
  const rank = (k: string) => {
    const u = k.toUpperCase().trim();
    if (u.startsWith("XII")) return 12;
    if (u.startsWith("XI")) return 11;
    if (u.startsWith("X")) return 10;
    const num = parseInt(u, 10);
    return Number.isFinite(num) ? num : 99;
  };
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  return a.localeCompare(b, "id", { numeric: true, sensitivity: "base" });
}

interface ClassGroup {
  kelas: string;
  students: Siswa[];
}

function groupActiveStudentsByClass(siswa: Siswa[], orderedClasses?: string[]): ClassGroup[] {
  const byKelas = new Map<string, Siswa[]>();

  for (const s of siswa) {
    const status = String((s as Siswa & { status?: string }).status ?? "aktif")
      .trim()
      .toLowerCase();
    if (status && status !== "aktif") continue;
    const nama = (s.nama_siswa || "").trim();
    if (!nama) continue;

    const kelas = normalizeKelasName(s.kelas || "").trim();
    if (!kelas) continue;

    const key = kelas.toUpperCase();
    const bucket = byKelas.get(key) || [];
    bucket.push({ ...s, kelas, nama_siswa: nama });
    byKelas.set(key, bucket);
  }

  for (const list of byKelas.values()) {
    list.sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa, "id", { sensitivity: "base" }));
  }

  const seen = new Set<string>();
  const result: ClassGroup[] = [];

  if (orderedClasses && orderedClasses.length > 0) {
    for (const rawKelas of orderedClasses) {
      const normalized = normalizeKelasName(rawKelas || "").trim();
      const key = normalized.toUpperCase();
      if (!key || seen.has(key)) continue;
      const list = byKelas.get(key);
      if (list && list.length > 0) {
        seen.add(key);
        result.push({ kelas: normalized, students: list });
      }
    }
  }

  const remainingKeys = Array.from(byKelas.keys())
    .filter((k) => !seen.has(k))
    .sort((a, b) => compareKelasFallback(a, b));

  for (const key of remainingKeys) {
    const list = byKelas.get(key);
    if (list && list.length > 0) {
      result.push({ kelas: list[0].kelas, students: list });
    }
  }

  return result;
}

function fillRange(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  fillArgb: string
) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      ws.getCell(r, c).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: fillArgb },
      };
    }
  }
}

function applyBoxBorder(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  border: Partial<ExcelJS.Border> = THIN_OUTER
) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      const existing = cell.border || {};
      cell.border = {
        top: r === r1 ? border : existing.top,
        bottom: r === r2 ? border : existing.bottom,
        left: c === c1 ? border : existing.left,
        right: c === c2 ? border : existing.right,
      };
    }
  }
}

function applyPageSetupBase(
  ws: ExcelJS.Worksheet,
  opts: {
    orientation: "landscape" | "portrait";
    fitToHeight: number;
    margins?: Partial<ExcelJS.Margins>;
    printTitlesRow?: string;
    printArea?: string;
  }
) {
  ws.pageSetup = {
    paperSize: 14 as ExcelJS.PaperSize, // Folio / F4 (8.5 x 13 in)
    orientation: opts.orientation,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: opts.fitToHeight,
    horizontalCentered: true,
    verticalCentered: false,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.35,
      bottom: 0.35,
      header: 0.18,
      footer: 0.18,
      ...opts.margins,
    },
    ...(opts.printTitlesRow ? { printTitlesRow: opts.printTitlesRow } : {}),
    ...(opts.printArea ? { printArea: opts.printArea } : {}),
  };
}

function buildCoverSheet(
  wb: ExcelJS.Workbook,
  config: SchoolConfig,
  tahun: string,
  semLabel: string,
  groups: ClassGroup[],
  totalStudents: number,
  logoBase64?: string | null
) {
  const ws = wb.addWorksheet(SHEET_COVER, {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: C.primary } },
  });

  // 22 kolom (A..V) dengan margin kiri A sempit & area cetak B..V
  const colWidths = [
    2, // A margin
    6.2, 6.2, 6.2, 6.2, 6.2, 6.2, // B..G (Card 1: Dokumen Guru)
    2.5,                           // H gutter
    6.2, 6.2, 6.2, 6.2, 6.2, 6.2, // I..N (Card 2: Dokumen Wali Kelas)
    2.5,                           // O gutter
    6.2, 6.2, 2.2, 6.2, 6.2, 6.2, 6.2, // P..V (Card 3: Data Guru)
  ];
  ws.columns = colWidths.map((w) => ({ width: w }));

  // Latar bingkai putih bersih & aksen header atas
  fillRange(ws, 2, 2, 29, 22, C.white);
  fillRange(ws, 2, 2, 2, 22, C.primary);
  fillRange(ws, 3, 2, 3, 22, C.gold);
  ws.getRow(1).height = 10;
  ws.getRow(2).height = 12;
  ws.getRow(3).height = 4;

  // Area logo (opsional bila logo tersedia di browser)
  ws.getRow(4).height = 10;
  ws.getRow(5).height = 24;
  ws.getRow(6).height = 24;
  ws.getRow(7).height = 20;
  ws.getRow(8).height = 8;

  if (logoBase64 && /^data:image\/png;base64,/i.test(logoBase64)) {
    try {
      const imageId = wb.addImage({
        base64: logoBase64,
        extension: "png",
      });
      ws.addImage(imageId, {
        tl: { col: 10.7, row: 4.1 } as ExcelJS.Anchor,
        ext: { width: 82, height: 82 },
      });
    } catch {
      // Abaikan bila gambar tidak valid agar ekspor tetap berjalan
    }
  } else {
    // Emblem teks rapi bila logo tidak dimuat (mis. saat uji Node / offline)
    ws.mergeCells("K5:M7");
    const badge = ws.getCell("K5");
    badge.value = config.jenjang.toUpperCase();
    badge.font = { name: FONT_NAME, size: 18, bold: true, color: { argb: C.white } };
    badge.alignment = { vertical: "middle", horizontal: "center" };
    fillRange(ws, 5, 11, 7, 13, C.primary);
    applyBoxBorder(ws, 5, 11, 7, 13, { style: "medium", color: { argb: C.gold } });
  }

  // Yayasan
  ws.mergeCells("B9:V9");
  const yayasanCell = ws.getCell("B9");
  yayasanCell.value = (config.nama_yayasan || "LEMBAGA PENDIDIKAN MA'ARIF NU").toUpperCase();
  yayasanCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: C.inkMuted } };
  yayasanCell.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(9).height = 17;

  // Judul utama
  ws.mergeCells("B10:V10");
  const titleCell = ws.getCell("B10");
  titleCell.value = "JURNAL GURU DAN WALI KELAS";
  titleCell.font = { name: FONT_NAME, size: 22, bold: true, color: { argb: C.primary } };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(10).height = 34;

  // Nama madrasah
  ws.mergeCells("B11:V11");
  const schoolCell = ws.getCell("B11");
  schoolCell.value = (config.nama_madrasah || "").toUpperCase();
  schoolCell.font = { name: FONT_NAME, size: 15, bold: true, color: { argb: C.ink } };
  schoolCell.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(11).height = 24;

  // Pill Tahun Pelajaran & Semester
  ws.mergeCells("G12:Q12");
  const periodCell = ws.getCell("G12");
  periodCell.value = `TAHUN PELAJARAN ${tahun}   •   SEMESTER ${semLabel.toUpperCase()}`;
  periodCell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: C.primary } };
  periodCell.alignment = { vertical: "middle", horizontal: "center" };
  fillRange(ws, 12, 7, 12, 17, C.tint);
  applyBoxBorder(ws, 12, 7, 12, 17, THIN_OUTER);
  ws.getRow(12).height = 22;

  // Alamat & NSM/NPSN
  const addrParts = [
    config.alamat,
    config.nsm ? `NSM: ${config.nsm}` : "",
    config.npsn ? `NPSN: ${config.npsn}` : "",
  ].filter(Boolean);
  ws.mergeCells("B13:V13");
  const addrCell = ws.getCell("B13");
  addrCell.value = addrParts.join("   •   ");
  addrCell.font = { name: FONT_NAME, size: 9, color: { argb: C.inkMuted } };
  addrCell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  ws.getRow(13).height = 17;
  ws.getRow(14).height = 12;

  // Helper menggambar 3 kartu terstruktur tanpa floating textbox
  const drawCardHeader = (c1: number, c2: number, label: string) => {
    ws.mergeCells(15, c1, 15, c2);
    const hdr = ws.getCell(15, c1);
    hdr.value = label;
    hdr.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: C.white } };
    hdr.alignment = { vertical: "middle", horizontal: "center" };
    fillRange(ws, 15, c1, 15, c2, C.primary);
  };

  ws.getRow(15).height = 24;
  drawCardHeader(2, 7, "DOKUMEN GURU");
  drawCardHeader(9, 14, "DOKUMEN WALI KELAS");
  drawCardHeader(16, 22, "DATA GURU");

  // Card 1: DOKUMEN GURU (8 baris: 16..23)
  fillRange(ws, 16, 2, 23, 7, C.tintSoft);
  DOKUMEN_GURU_LIST.forEach((item, idx) => {
    const r = 16 + idx;
    ws.mergeCells(r, 2, r, 7);
    const cell = ws.getCell(r, 2);
    cell.value = item;
    cell.font = { name: FONT_NAME, size: 9.5, color: { argb: C.ink } };
    cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    if (idx < DOKUMEN_GURU_LIST.length - 1) {
      for (let c = 2; c <= 7; c++) {
        ws.getCell(r, c).border = { bottom: THIN_SOFT };
      }
    }
    ws.getRow(r).height = 22;
  });
  applyBoxBorder(ws, 15, 2, 23, 7, THIN_OUTER);

  // Card 2: DOKUMEN WALI KELAS (7 baris + 1 ringkasan aktif)
  fillRange(ws, 16, 9, 23, 14, C.tintSoft);
  DOKUMEN_WALI_LIST.forEach((item, idx) => {
    const r = 16 + idx;
    ws.mergeCells(r, 9, r, 14);
    const cell = ws.getCell(r, 9);
    cell.value = item;
    cell.font = { name: FONT_NAME, size: 9.5, color: { argb: C.ink } };
    cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    for (let c = 9; c <= 14; c++) {
      ws.getCell(r, c).border = { bottom: THIN_SOFT };
    }
  });
  ws.mergeCells(23, 9, 23, 14);
  const summaryCell = ws.getCell(23, 9);
  summaryCell.value = `Data Aktif: ${groups.length} Rombel • ${totalStudents} Siswa`;
  summaryCell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: C.primaryMid } };
  summaryCell.alignment = { vertical: "middle", horizontal: "center" };
  fillRange(ws, 23, 9, 23, 14, C.tint);
  applyBoxBorder(ws, 15, 9, 23, 14, THIN_OUTER);

  // Card 3: DATA GURU (baris 16..23)
  fillRange(ws, 16, 16, 23, 22, C.slateCard);
  const guruFields: Array<{ label: string; value: string; isFilled?: boolean }> = [
    { label: "PegID / NIP", value: "" },
    { label: "NAMA GURU", value: "" },
    { label: "MATA PELAJARAN", value: "" },
    { label: "KELAS AMPU", value: "" },
    { label: "SEMESTER", value: `${semLabel}`, isFilled: true },
    { label: "TAHUN PELAJARAN", value: tahun, isFilled: true },
    { label: "JENJANG", value: `${config.jenjang.toUpperCase()}`, isFilled: true },
  ];
  guruFields.forEach((f, idx) => {
    const r = 16 + idx;
    ws.mergeCells(r, 16, r, 17);
    const lCell = ws.getCell(r, 16);
    lCell.value = f.label;
    lCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: C.inkSub } };
    lCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    const sep = ws.getCell(r, 18);
    sep.value = ":";
    sep.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.inkSub } };
    sep.alignment = { vertical: "middle", horizontal: "center" };

    ws.mergeCells(r, 19, r, 22);
    const vCell = ws.getCell(r, 19);
    vCell.value = f.value;
    vCell.font = {
      name: FONT_NAME,
      size: 9.5,
      bold: Boolean(f.isFilled),
      color: { argb: f.isFilled ? C.primary : C.ink },
    };
    vCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    for (let c = 19; c <= 22; c++) {
      ws.getCell(r, c).border = {
        bottom: { style: f.isFilled ? "thin" : "dotted", color: { argb: C.borderInner } },
      };
    }
  });
  ws.mergeCells(23, 16, 23, 22);
  const noteGuru = ws.getCell(23, 16);
  noteGuru.value = "Harap diisi sesuai surat tugas mengajar semester berjalan";
  noteGuru.font = { name: FONT_NAME, size: 8, italic: true, color: { argb: C.inkMuted } };
  noteGuru.alignment = { vertical: "middle", horizontal: "center" };
  applyBoxBorder(ws, 15, 16, 23, 22, THIN_OUTER);

  ws.getRow(24).height = 14;

  // Bar Visi / Motto Madrasah
  ws.mergeCells("B25:V25");
  const visiLabel = ws.getCell("B25");
  visiLabel.value = "VISI MADRASAH";
  visiLabel.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: C.primary } };
  visiLabel.alignment = { vertical: "middle", horizontal: "center" };
  fillRange(ws, 25, 2, 25, 22, C.tint);
  ws.getRow(25).height = 16;

  ws.mergeCells("B26:V27");
  const visiText = ws.getCell("B26");
  visiText.value = `"${getVisiMisiText(config)}"`;
  visiText.font = { name: FONT_NAME, size: 10.5, italic: true, bold: true, color: { argb: C.ink } };
  visiText.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  fillRange(ws, 26, 2, 27, 22, C.tint);
  applyBoxBorder(ws, 25, 2, 27, 22, THIN_OUTER);
  ws.getRow(26).height = 18;
  ws.getRow(27).height = 18;

  ws.getRow(28).height = 8;

  // Footer dokumen
  ws.mergeCells("B29:V29");
  const foot = ws.getCell("B29");
  foot.value = `Diunduh dari Rapor Nusa  •  ${config.nama_madrasah}  •  ${formatTanggalCetakId()}`;
  foot.font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: C.inkMuted } };
  foot.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(29).height = 16;

  // Bingkai luar cover yang rapi & tegas
  applyBoxBorder(ws, 2, 2, 29, 22, MED_OUTER);

  applyPageSetupBase(ws, {
    orientation: "landscape",
    fitToHeight: 1,
    printArea: "B2:V29",
  });
}

function buildJurnalMengajarSheet(
  wb: ExcelJS.Workbook,
  config: SchoolConfig,
  tahun: string,
  semLabel: string
) {
  const ws = wb.addWorksheet(SHEET_MENGAJAR, {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: C.primaryMid } },
  });

  const widths = [5.5, 6.5, 13, 9, 6.5, 22, 22, 24, 18, 22];
  ws.columns = widths.map((w) => ({ width: w }));

  fillRange(ws, 1, 1, 1, 10, C.primary);
  ws.getRow(1).height = 6;

  ws.mergeCells("A2:J2");
  const title = ws.getCell("A2");
  title.value = "JURNAL MENGAJAR";
  title.font = { name: FONT_NAME, size: 15, bold: true, color: { argb: C.primary } };
  title.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(2).height = 24;

  ws.mergeCells("A3:J3");
  const sub = ws.getCell("A3");
  sub.value = getFullMadrasahName(config);
  sub.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: C.inkSub } };
  sub.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(3).height = 18;
  ws.getRow(4).height = 8;

  // Kotak metadata yang rapi
  fillRange(ws, 5, 1, 6, 10, C.tintSoft);
  ws.mergeCells("A5:B5");
  ws.getCell("A5").value = "MAPEL";
  ws.getCell("A5").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.primary } };
  ws.getCell("A5").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.mergeCells("C5:F5");
  ws.getCell("C5").value = ":  ____________________________________________";
  ws.getCell("C5").font = { name: FONT_NAME, size: 9.5, color: { argb: C.inkMuted } };
  ws.getCell("C5").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("G5:H5");
  ws.getCell("G5").value = "SEMESTER";
  ws.getCell("G5").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.primary } };
  ws.getCell("G5").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.mergeCells("I5:J5");
  ws.getCell("I5").value = `:  ${semLabel}`;
  ws.getCell("I5").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.ink } };
  ws.getCell("I5").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("A6:B6");
  ws.getCell("A6").value = "GURU MAPEL";
  ws.getCell("A6").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.primary } };
  ws.getCell("A6").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.mergeCells("C6:F6");
  ws.getCell("C6").value = ":  ____________________________________________";
  ws.getCell("C6").font = { name: FONT_NAME, size: 9.5, color: { argb: C.inkMuted } };
  ws.getCell("C6").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("G6:H6");
  ws.getCell("G6").value = "TAHUN";
  ws.getCell("G6").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.primary } };
  ws.getCell("G6").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.mergeCells("I6:J6");
  ws.getCell("I6").value = `:  ${tahun}`;
  ws.getCell("I6").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.ink } };
  ws.getCell("I6").alignment = { vertical: "middle", horizontal: "left" };

  ws.getRow(5).height = 20;
  ws.getRow(6).height = 20;
  applyBoxBorder(ws, 5, 1, 6, 10, THIN_OUTER);
  ws.getRow(7).height = 8;

  // Header tabel 2 baris
  ws.mergeCells("A8:B8");
  ws.getCell("A8").value = "NO";
  ws.getCell("A9").value = "Urt";
  ws.getCell("B9").value = "KD";

  const headers: Array<[string, string]> = [
    ["C", "Hari/Tgl"],
    ["D", "Kelas"],
    ["E", "JTM"],
    ["F", "Materi Inti/Bab"],
    ["G", "Indikator"],
    ["H", "Materi yang Tersampaikan"],
    ["I", "Evaluasi"],
    ["J", "Materi Pertemuan Mendatang"],
  ];
  for (const [col, label] of headers) {
    ws.mergeCells(`${col}8:${col}9`);
    ws.getCell(`${col}8`).value = label;
  }

  for (let r = 8; r <= 9; r++) {
    for (let c = 1; c <= 10; c++) {
      const cell = ws.getCell(r, c);
      cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.white } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: r === 9 && c <= 2 ? C.primaryMid : C.primary },
      };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = HEADER_CELL_BORDER;
    }
  }
  ws.getRow(8).height = 20;
  ws.getRow(9).height = 19;

  // Baris isian kosong yang lega untuk tulisan tangan maupun ketikan
  const firstDataRow = 10;
  for (let i = 0; i < DEFAULT_JOURNAL_ROWS; i++) {
    const r = firstDataRow + i;
    const bg = i % 2 === 1 ? C.zebra : C.white;
    for (let c = 1; c <= 10; c++) {
      const cell = ws.getCell(r, c);
      cell.border = GRID_CELL_BORDER;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.font = { name: FONT_NAME, size: 9.5, color: { argb: C.ink } };
      cell.alignment = {
        vertical: "middle",
        horizontal: c <= 5 ? "center" : "left",
        wrapText: true,
      };
    }
    ws.getRow(r).height = 22;
  }
  const lastDataRow = firstDataRow + DEFAULT_JOURNAL_ROWS - 1;
  applyBoxBorder(ws, 8, 1, lastDataRow, 10, THIN_OUTER);

  // Blok tanda tangan tunggal yang bersih (tanpa duplikasi textbox)
  const sigStart = lastDataRow + 2;
  ws.getRow(lastDataRow + 1).height = 12;
  ws.mergeCells(sigStart, 8, sigStart, 10);
  ws.getCell(sigStart, 8).value = `${getKota(config)}, _________________________`;
  ws.getCell(sigStart, 8).font = { name: FONT_NAME, size: 9.5, color: { argb: C.ink } };
  ws.getCell(sigStart, 8).alignment = { vertical: "middle", horizontal: "center" };

  ws.mergeCells(sigStart + 1, 8, sigStart + 1, 10);
  ws.getCell(sigStart + 1, 8).value = "Guru Mapel";
  ws.getCell(sigStart + 1, 8).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.ink } };
  ws.getCell(sigStart + 1, 8).alignment = { vertical: "middle", horizontal: "center" };

  ws.getRow(sigStart + 2).height = 18;
  ws.getRow(sigStart + 3).height = 18;
  ws.getRow(sigStart + 4).height = 14;

  ws.mergeCells(sigStart + 5, 8, sigStart + 5, 10);
  ws.getCell(sigStart + 5, 8).value = "( _____________________________ )";
  ws.getCell(sigStart + 5, 8).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.ink } };
  ws.getCell(sigStart + 5, 8).alignment = { vertical: "middle", horizontal: "center" };

  applyPageSetupBase(ws, {
    orientation: "landscape",
    fitToHeight: 1,
    printArea: `A1:J${sigStart + 5}`,
  });
}

function buildCatatanSikapSheet(
  wb: ExcelJS.Workbook,
  config: SchoolConfig,
  tahun: string,
  semLabel: string
) {
  const ws = wb.addWorksheet(SHEET_SIKAP, {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: C.primaryMid } },
  });

  const widths = [5.5, 12, 9, 26, 30, 18, 17, 25];
  ws.columns = widths.map((w) => ({ width: w }));

  fillRange(ws, 1, 1, 1, 8, C.primary);
  ws.getRow(1).height = 6;

  ws.mergeCells("A2:H2");
  const title = ws.getCell("A2");
  title.value = "JURNAL PENILAIAN SIKAP";
  title.font = { name: FONT_NAME, size: 15, bold: true, color: { argb: C.primary } };
  title.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(2).height = 24;

  ws.mergeCells("A3:H3");
  const sub = ws.getCell("A3");
  sub.value = `${getFullMadrasahName(config)}  •  TAHUN AJARAN ${tahun}`;
  sub.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: C.inkSub } };
  sub.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(3).height = 18;
  ws.getRow(4).height = 8;

  // Kotak metadata
  fillRange(ws, 5, 1, 6, 8, C.tintSoft);
  ws.mergeCells("A5:B5");
  ws.getCell("A5").value = "Mata Pelajaran";
  ws.getCell("A5").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.primary } };
  ws.getCell("A5").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.mergeCells("C5:E5");
  ws.getCell("C5").value = ":  ____________________________________________";
  ws.getCell("C5").font = { name: FONT_NAME, size: 9.5, color: { argb: C.inkMuted } };
  ws.getCell("C5").alignment = { vertical: "middle", horizontal: "left" };

  ws.getCell("F5").value = "Semester";
  ws.getCell("F5").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.primary } };
  ws.getCell("F5").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.mergeCells("G5:H5");
  ws.getCell("G5").value = `:  ${semLabel}`;
  ws.getCell("G5").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.ink } };
  ws.getCell("G5").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("A6:B6");
  ws.getCell("A6").value = "Guru Mapel";
  ws.getCell("A6").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.primary } };
  ws.getCell("A6").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.mergeCells("C6:E6");
  ws.getCell("C6").value = ":  ____________________________________________";
  ws.getCell("C6").font = { name: FONT_NAME, size: 9.5, color: { argb: C.inkMuted } };
  ws.getCell("C6").alignment = { vertical: "middle", horizontal: "left" };

  ws.getCell("F6").value = "Tahun Ajaran";
  ws.getCell("F6").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.primary } };
  ws.getCell("F6").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.mergeCells("G6:H6");
  ws.getCell("G6").value = `:  ${tahun}`;
  ws.getCell("G6").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.ink } };
  ws.getCell("G6").alignment = { vertical: "middle", horizontal: "left" };

  ws.getRow(5).height = 20;
  ws.getRow(6).height = 20;
  applyBoxBorder(ws, 5, 1, 6, 8, THIN_OUTER);
  ws.getRow(7).height = 8;

  const cols = [
    "NO",
    "Tanggal",
    "Kelas",
    "NAMA SISWA/I",
    "CATATAN PERILAKU",
    "BUTIR SIKAP",
    "Positif (+) /\nNegatif (-)",
    "TINDAK LANJUT",
  ];
  cols.forEach((label, idx) => {
    const colNum = idx + 1;
    ws.mergeCells(8, colNum, 9, colNum);
    const cell = ws.getCell(8, colNum);
    cell.value = label;
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.white } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.primary } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = HEADER_CELL_BORDER;
    ws.getCell(9, colNum).border = HEADER_CELL_BORDER;
  });
  ws.getRow(8).height = 19;
  ws.getRow(9).height = 19;

  const firstDataRow = 10;
  for (let i = 0; i < DEFAULT_JOURNAL_ROWS; i++) {
    const r = firstDataRow + i;
    const bg = i % 2 === 1 ? C.zebra : C.white;
    for (let c = 1; c <= 8; c++) {
      const cell = ws.getCell(r, c);
      cell.border = GRID_CELL_BORDER;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.font = { name: FONT_NAME, size: 9.5, color: { argb: C.ink } };
      cell.alignment = {
        vertical: "middle",
        horizontal: c <= 3 || c === 7 ? "center" : "left",
        wrapText: true,
      };
    }
    ws.getRow(r).height = 22;
  }
  const lastDataRow = firstDataRow + DEFAULT_JOURNAL_ROWS - 1;
  applyBoxBorder(ws, 8, 1, lastDataRow, 8, THIN_OUTER);

  // Keterangan kecil di kiri + tanda tangan tunggal di kanan
  const sigStart = lastDataRow + 2;
  ws.getRow(lastDataRow + 1).height = 12;

  ws.mergeCells(sigStart, 1, sigStart, 5);
  ws.getCell(sigStart, 1).value = "Catatan: Isilah kejadian perilaku menonjol (positif maupun yang perlu pembinaan).";
  ws.getCell(sigStart, 1).font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: C.inkMuted } };
  ws.getCell(sigStart, 1).alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells(sigStart, 6, sigStart, 8);
  ws.getCell(sigStart, 6).value = `${getKota(config)}, _________________________`;
  ws.getCell(sigStart, 6).font = { name: FONT_NAME, size: 9.5, color: { argb: C.ink } };
  ws.getCell(sigStart, 6).alignment = { vertical: "middle", horizontal: "center" };

  ws.mergeCells(sigStart + 1, 6, sigStart + 1, 8);
  ws.getCell(sigStart + 1, 6).value = "Guru Mapel";
  ws.getCell(sigStart + 1, 6).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.ink } };
  ws.getCell(sigStart + 1, 6).alignment = { vertical: "middle", horizontal: "center" };

  ws.getRow(sigStart + 2).height = 18;
  ws.getRow(sigStart + 3).height = 18;
  ws.getRow(sigStart + 4).height = 14;

  ws.mergeCells(sigStart + 5, 6, sigStart + 5, 8);
  ws.getCell(sigStart + 5, 6).value = "( _____________________________ )";
  ws.getCell(sigStart + 5, 6).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.ink } };
  ws.getCell(sigStart + 5, 6).alignment = { vertical: "middle", horizontal: "center" };

  applyPageSetupBase(ws, {
    orientation: "landscape",
    fitToHeight: 1,
    printArea: `A1:H${sigStart + 5}`,
  });
}

interface HadirRowMap {
  kelas: string;
  studentRows: number[];
  reserveRows: number[];
}

function buildDaftarHadirSheet(
  wb: ExcelJS.Workbook,
  config: SchoolConfig,
  tahun: string,
  semLabel: string,
  groups: ClassGroup[]
): HadirRowMap[] {
  const ws = wb.addWorksheet(SHEET_HADIR, {
    views: [{ showGridLines: false, state: "frozen", ySplit: 6 }],
    properties: { tabColor: { argb: C.primary } },
  });

  // 34 kolom (A..AH)
  const colWidths = [
    4.6,  // A: No
    9.5,  // B: NIS
    7.0,  // C: Kelas
    30.0, // D: Nama Siswa
    ...Array.from({ length: 22 }, () => 3.3), // E..Z: Pertemuan 1..22
    3.6, 3.6, // AA..AB: DPL
    3.6, 3.6, // AC..AD: PC
    3.8, 3.8, 3.8, 3.8, // AE..AH: Cttn Sikap
  ];
  ws.columns = colWidths.map((w) => ({ width: w }));

  // Header berulang (baris 1..6) untuk cetak
  ws.mergeCells("A1:AH1");
  ws.getCell("A1").value = "DAFTAR HADIR & PENILAIAN KOKURIKULER";
  ws.getCell("A1").font = { name: FONT_NAME, size: 14, bold: true, color: { argb: C.primary } };
  ws.getCell("A1").alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(1).height = 22;

  ws.mergeCells("A2:AH2");
  ws.getCell("A2").value = getFullMadrasahName(config);
  ws.getCell("A2").font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: C.inkSub } };
  ws.getCell("A2").alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(2).height = 17;

  ws.mergeCells("A3:AH3");
  ws.getCell("A3").value = `TAHUN AJARAN ${tahun}   •   SEMESTER ${semLabel.toUpperCase()}`;
  ws.getCell("A3").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.inkMuted } };
  ws.getCell("A3").alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(3).height = 16;
  ws.getRow(4).height = 6;

  // Baris 5-6 header tabel
  ws.mergeCells("A5:A6");
  ws.getCell("A5").value = "No";
  ws.mergeCells("B5:B6");
  ws.getCell("B5").value = "NIS";
  ws.mergeCells("C5:C6");
  ws.getCell("C5").value = "Kelas";
  ws.mergeCells("D5:D6");
  ws.getCell("D5").value = "Nama Siswa";
  ws.mergeCells("E5:Z5");
  ws.getCell("E5").value = "Pertemuan Ke-";
  ws.mergeCells("AA5:AD5");
  ws.getCell("AA5").value = "Nilai";
  ws.mergeCells("AE5:AH6");
  ws.getCell("AE5").value = "Cttn Sikap";

  for (let i = 1; i <= 22; i++) {
    ws.getCell(6, 4 + i).value = i;
  }
  ws.mergeCells("AA6:AB6");
  ws.getCell("AA6").value = "DPL";
  ws.mergeCells("AC6:AD6");
  ws.getCell("AC6").value = "PC";

  for (let r = 5; r <= 6; r++) {
    for (let c = 1; c <= 34; c++) {
      const cell = ws.getCell(r, c);
      cell.font = {
        name: FONT_NAME,
        size: r === 6 && c >= 5 && c <= 26 ? 8 : 9,
        bold: true,
        color: { argb: C.white },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: r === 6 && c >= 5 && c <= 30 ? C.primaryMid : C.primary },
      };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = HEADER_CELL_BORDER;
    }
  }
  ws.getRow(5).height = 18;
  ws.getRow(6).height = 17;

  const rowMaps: HadirRowMap[] = [];
  let cursor = 7;

  groups.forEach((group, groupIdx) => {
    const blockStart = cursor;
    // Banner kelas
    ws.mergeCells(cursor, 1, cursor, 34);
    const banner = ws.getCell(cursor, 1);
    banner.value = `KELAS ${group.kelas}   •   ${group.students.length} Siswa Aktif`;
    banner.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: C.primary } };
    banner.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    fillRange(ws, cursor, 1, cursor, 34, C.tint);
    for (let c = 1; c <= 34; c++) {
      ws.getCell(cursor, c).border = {
        top: THIN_OUTER,
        bottom: THIN_OUTER,
        left: c === 1 ? THIN_OUTER : undefined,
        right: c === 34 ? THIN_OUTER : undefined,
      };
    }
    ws.getRow(cursor).height = 19;
    cursor++;

    const studentRows: number[] = [];
    group.students.forEach((s, idx) => {
      const r = cursor;
      studentRows.push(r);
      const bg = idx % 2 === 1 ? C.zebra : C.white;

      const cNo = ws.getCell(r, 1);
      cNo.value = idx + 1;
      cNo.numFmt = "0";
      cNo.alignment = { vertical: "middle", horizontal: "center" };

      const cNis = ws.getCell(r, 2);
      cNis.value = (s.nis || s.nisn || "").trim();
      cNis.numFmt = "@";
      cNis.alignment = { vertical: "middle", horizontal: "center" };

      const cKls = ws.getCell(r, 3);
      cKls.value = group.kelas;
      cKls.alignment = { vertical: "middle", horizontal: "center" };

      const cNama = ws.getCell(r, 4);
      cNama.value = s.nama_siswa;
      cNama.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

      ws.mergeCells(r, 27, r, 28); // DPL
      ws.mergeCells(r, 29, r, 30); // PC
      ws.mergeCells(r, 31, r, 34); // Cttn Sikap

      for (let c = 1; c <= 34; c++) {
        const cell = ws.getCell(r, c);
        cell.font = {
          name: FONT_NAME,
          size: c === 4 ? 9 : 8.5,
          color: { argb: C.ink },
        };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        cell.border = GRID_CELL_BORDER;
        if (c >= 5) cell.alignment = { vertical: "middle", horizontal: "center" };
      }
      ws.getRow(r).height = 16.5;
      cursor++;
    });

    // Baris cadangan mutasi masuk (4 baris)
    const reserveRows: number[] = [];
    for (let i = 0; i < RESERVE_ROWS_PER_CLASS; i++) {
      const r = cursor;
      reserveRows.push(r);
      ws.mergeCells(r, 27, r, 28);
      ws.mergeCells(r, 29, r, 30);
      ws.mergeCells(r, 31, r, 34);
      for (let c = 1; c <= 34; c++) {
        const cell = ws.getCell(r, c);
        cell.font = { name: FONT_NAME, size: 8.5, color: { argb: C.ink } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.reserve } };
        cell.border = GRID_CELL_BORDER;
        cell.alignment = { vertical: "middle", horizontal: c === 4 ? "left" : "center" };
      }
      ws.getRow(r).height = 16;
      cursor++;
    }

    // Baris TANGGAL (2 baris digabung di A:D)
    const tglRow = cursor;
    ws.mergeCells(tglRow, 1, tglRow + 1, 4);
    const tglCell = ws.getCell(tglRow, 1);
    tglCell.value = "TANGGAL";
    tglCell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: C.primary } };
    tglCell.alignment = { vertical: "middle", horizontal: "center" };
    fillRange(ws, tglRow, 1, tglRow + 1, 4, C.tint);
    for (let rr = tglRow; rr <= tglRow + 1; rr++) {
      ws.mergeCells(rr, 27, rr, 28);
      ws.mergeCells(rr, 29, rr, 30);
      ws.mergeCells(rr, 31, rr, 34);
      for (let c = 1; c <= 34; c++) {
        const cell = ws.getCell(rr, c);
        cell.border = GRID_CELL_BORDER;
        if (c >= 5) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.tintSoft } };
          cell.font = { name: FONT_NAME, size: 7.5, color: { argb: C.inkMuted } };
          cell.alignment = { vertical: "middle", horizontal: "center" };
        }
      }
      ws.getRow(rr).height = 14.5;
    }
    applyBoxBorder(ws, blockStart, 1, tglRow + 1, 34, THIN_OUTER);
    cursor += 2;

    // Spacer
    ws.getRow(cursor).height = 7;
    cursor++;

    // Keterangan (kiri) + Tanda tangan (kanan)
    const footStart = cursor;
    fillRange(ws, footStart, 1, footStart + 3, 18, C.slateCard);
    ws.mergeCells(footStart, 1, footStart, 18);
    ws.getCell(footStart, 1).value = "Keterangan:";
    ws.getCell(footStart, 1).font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: C.primary } };
    ws.getCell(footStart, 1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    ws.mergeCells(footStart + 1, 1, footStart + 1, 18);
    ws.getCell(footStart + 1, 1).value = "DPL  : Dimensi Profil Lulusan    |    PC  : Panca Cinta";
    ws.getCell(footStart + 1, 1).font = { name: FONT_NAME, size: 8, color: { argb: C.inkSub } };
    ws.getCell(footStart + 1, 1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    ws.mergeCells(footStart + 2, 1, footStart + 2, 18);
    ws.getCell(footStart + 2, 1).value = "DPL & PC menggunakan skala nilai 1–4  (4 : Sangat Baik  •  3 : Baik  •  2 : Cukup  •  1 : Kurang)";
    ws.getCell(footStart + 2, 1).font = { name: FONT_NAME, size: 8, color: { argb: C.inkSub } };
    ws.getCell(footStart + 2, 1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    ws.mergeCells(footStart + 3, 1, footStart + 3, 18);
    ws.getCell(footStart + 3, 1).value = "Kode kehadiran  :   H = Hadir   •   S = Sakit   •   I = Izin   •   A = Alpa";
    ws.getCell(footStart + 3, 1).font = { name: FONT_NAME, size: 8, italic: true, color: { argb: C.inkMuted } };
    ws.getCell(footStart + 3, 1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    applyBoxBorder(ws, footStart, 1, footStart + 3, 18, THIN_SOFT);

    // Tanda tangan kanan
    ws.mergeCells(footStart, 25, footStart, 34);
    ws.getCell(footStart, 25).value = `${getKota(config)}, ____________________`;
    ws.getCell(footStart, 25).font = { name: FONT_NAME, size: 8.5, color: { argb: C.ink } };
    ws.getCell(footStart, 25).alignment = { vertical: "middle", horizontal: "center" };

    ws.mergeCells(footStart + 1, 25, footStart + 1, 34);
    ws.getCell(footStart + 1, 25).value = "Guru Mapel";
    ws.getCell(footStart + 1, 25).font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: C.ink } };
    ws.getCell(footStart + 1, 25).alignment = { vertical: "middle", horizontal: "center" };

    ws.mergeCells(footStart + 4, 25, footStart + 4, 34);
    ws.getCell(footStart + 4, 25).value = "( ________________________ )";
    ws.getCell(footStart + 4, 25).font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: C.ink } };
    ws.getCell(footStart + 4, 25).alignment = { vertical: "middle", horizontal: "center" };

    ws.getRow(footStart).height = 14;
    ws.getRow(footStart + 1).height = 14;
    ws.getRow(footStart + 2).height = 14;
    ws.getRow(footStart + 3).height = 14;
    ws.getRow(footStart + 4).height = 15;

    rowMaps.push({ kelas: group.kelas, studentRows, reserveRows });
    cursor = footStart + 5;

    // Pemisah halaman per kelas agar saat dicetak 1 kelas = 1 lembar rapi
    if (groupIdx < groups.length - 1) {
      ws.getRow(cursor - 1).addPageBreak();
    }
  });

  if (groups.length === 0) {
    ws.mergeCells("A7:AH8");
    const empty = ws.getCell("A7");
    empty.value = "Belum ada data siswa aktif untuk madrasah ini.";
    empty.font = { name: FONT_NAME, size: 10, italic: true, color: { argb: C.inkMuted } };
    empty.alignment = { vertical: "middle", horizontal: "center" };
    cursor = 9;
  }

  applyPageSetupBase(ws, {
    orientation: "landscape",
    fitToHeight: 0,
    printTitlesRow: "1:6",
    printArea: `A1:AH${Math.max(cursor - 1, 8)}`,
  });

  return rowMaps;
}

function buildNilaiKdSheet(
  wb: ExcelJS.Workbook,
  config: SchoolConfig,
  tahun: string,
  semLabel: string,
  groups: ClassGroup[],
  hadirRowMaps: HadirRowMap[]
) {
  const ws = wb.addWorksheet(SHEET_NILAI, {
    views: [{ showGridLines: false, state: "frozen", ySplit: 7 }],
    properties: { tabColor: { argb: C.primary } },
  });

  // 22 kolom (A..V)
  const colWidths = [
    4.8,  // A: No
    10.0, // B: NIS
    7.5,  // C: Kelas
    33.0, // D: Nama Siswa
    ...Array.from({ length: 16 }, () => 4.6), // E..T: 4 LM × 4 kolom
    5.8,  // U: STS
    5.8,  // V: SAS
  ];
  ws.columns = colWidths.map((w) => ({ width: w }));

  // Header berulang baris 1..7
  ws.mergeCells("A1:N1");
  ws.getCell("A1").value = "DAFTAR NILAI SUMATIF";
  ws.getCell("A1").font = { name: FONT_NAME, size: 14, bold: true, color: { argb: C.primary } };
  ws.getCell("A1").alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  ws.mergeCells("O1:Q1");
  ws.getCell("O1").value = "Guru Mapel";
  ws.getCell("O1").font = { name: FONT_NAME, size: 9, bold: true, color: { argb: C.primary } };
  ws.getCell("O1").alignment = { vertical: "middle", horizontal: "left" };
  ws.mergeCells("R1:V1");
  ws.getCell("R1").value = ":  _____________________";
  ws.getCell("R1").font = { name: FONT_NAME, size: 9, color: { argb: C.inkMuted } };
  ws.getCell("R1").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("A2:N2");
  ws.getCell("A2").value = getFullMadrasahName(config);
  ws.getCell("A2").font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: C.inkSub } };
  ws.getCell("A2").alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  ws.mergeCells("O2:Q2");
  ws.getCell("O2").value = "MAPEL";
  ws.getCell("O2").font = { name: FONT_NAME, size: 9, bold: true, color: { argb: C.primary } };
  ws.getCell("O2").alignment = { vertical: "middle", horizontal: "left" };
  ws.mergeCells("R2:V2");
  ws.getCell("R2").value = ":  _____________________";
  ws.getCell("R2").font = { name: FONT_NAME, size: 9, color: { argb: C.inkMuted } };
  ws.getCell("R2").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("A3:N3");
  ws.getCell("A3").value = `TAHUN AJARAN ${tahun}   •   SEMESTER ${semLabel.toUpperCase()}`;
  ws.getCell("A3").font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C.inkMuted } };
  ws.getCell("A3").alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  ws.mergeCells("O3:Q3");
  ws.getCell("O3").value = "KKM / KKTP";
  ws.getCell("O3").font = { name: FONT_NAME, size: 9, bold: true, color: { argb: C.primary } };
  ws.getCell("O3").alignment = { vertical: "middle", horizontal: "left" };
  ws.mergeCells("R3:V3");
  ws.getCell("R3").value = ":  ____________";
  ws.getCell("R3").font = { name: FONT_NAME, size: 9, color: { argb: C.inkMuted } };
  ws.getCell("R3").alignment = { vertical: "middle", horizontal: "left" };

  ws.getRow(1).height = 20;
  ws.getRow(2).height = 17;
  ws.getRow(3).height = 16;
  ws.getRow(4).height = 6;

  // Header tabel baris 5..7
  ws.mergeCells("A5:A7");
  ws.getCell("A5").value = "NO";
  ws.mergeCells("B5:B7");
  ws.getCell("B5").value = "NIS";
  ws.mergeCells("C5:C7");
  ws.getCell("C5").value = "Kelas";
  ws.mergeCells("D5:D7");
  ws.getCell("D5").value = "NAMA SISWA";
  ws.mergeCells("E5:V5");
  ws.getCell("E5").value = "PENILAIAN SUMATIF";

  const lmLabels = [
    { startCol: 5, label: "LM 1 : .........." },
    { startCol: 9, label: "LM 2 : .........." },
    { startCol: 13, label: "LM 3 : .........." },
    { startCol: 17, label: "LM 4 : .........." },
  ];
  lmLabels.forEach(({ startCol, label }) => {
    ws.mergeCells(6, startCol, 6, startCol + 3);
    ws.getCell(6, startCol).value = label;
    for (let i = 0; i < 4; i++) {
      ws.getCell(7, startCol + i).value = i + 1;
    }
  });

  ws.mergeCells("U6:U7");
  ws.getCell("U6").value = "STS";
  ws.mergeCells("V6:V7");
  ws.getCell("V6").value = "SAS";

  for (let r = 5; r <= 7; r++) {
    for (let c = 1; c <= 22; c++) {
      const cell = ws.getCell(r, c);
      cell.font = {
        name: FONT_NAME,
        size: r === 7 && c >= 5 && c <= 20 ? 8 : 9,
        bold: true,
        color: { argb: C.white },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb:
            r === 7 && c >= 5 && c <= 20
              ? C.primaryLight
              : r >= 6 && c >= 5
              ? C.primaryMid
              : C.primary,
        },
      };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = HEADER_CELL_BORDER;
    }
  }
  ws.getRow(5).height = 18;
  ws.getRow(6).height = 18;
  ws.getRow(7).height = 15;

  let cursor = 8;

  groups.forEach((group, groupIdx) => {
    const rowMap = hadirRowMaps[groupIdx];
    const blockStart = cursor;

    // Banner kelas
    ws.mergeCells(cursor, 1, cursor, 22);
    const banner = ws.getCell(cursor, 1);
    banner.value = `KELAS ${group.kelas}   •   ${group.students.length} Siswa Aktif`;
    banner.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: C.primary } };
    banner.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    fillRange(ws, cursor, 1, cursor, 22, C.tint);
    for (let c = 1; c <= 22; c++) {
      ws.getCell(cursor, c).border = {
        top: THIN_OUTER,
        bottom: THIN_OUTER,
        left: c === 1 ? THIN_OUTER : undefined,
        right: c === 22 ? THIN_OUTER : undefined,
      };
    }
    ws.getRow(cursor).height = 19;
    cursor++;

    // Baris siswa terhubung rumus dinamis ke D.HADIR (plus cached result agar pratinjau langsung tampil)
    group.students.forEach((s, idx) => {
      const r = cursor;
      const dhRow = rowMap.studentRows[idx];
      const bg = idx % 2 === 1 ? C.zebra : C.white;

      const cNo = ws.getCell(r, 1);
      cNo.value = { formula: `'${SHEET_HADIR}'!A${dhRow}`, result: idx + 1 };
      cNo.numFmt = "0";
      cNo.alignment = { vertical: "middle", horizontal: "center" };

      const nisStr = (s.nis || s.nisn || "").trim();
      const cNis = ws.getCell(r, 2);
      cNis.value = { formula: `'${SHEET_HADIR}'!B${dhRow}`, result: nisStr };
      cNis.numFmt = "@";
      cNis.alignment = { vertical: "middle", horizontal: "center" };

      const cKls = ws.getCell(r, 3);
      cKls.value = { formula: `'${SHEET_HADIR}'!C${dhRow}`, result: group.kelas };
      cKls.alignment = { vertical: "middle", horizontal: "center" };

      const cNama = ws.getCell(r, 4);
      cNama.value = { formula: `'${SHEET_HADIR}'!D${dhRow}`, result: s.nama_siswa };
      cNama.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

      for (let c = 1; c <= 22; c++) {
        const cell = ws.getCell(r, c);
        cell.font = {
          name: FONT_NAME,
          size: c === 4 ? 9 : 8.5,
          color: { argb: C.ink },
        };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        cell.border = GRID_CELL_BORDER;
        if (c >= 5) cell.alignment = { vertical: "middle", horizontal: "center" };
      }
      ws.getRow(r).height = 16.5;
      cursor++;
    });

    // Baris cadangan mutasi masuk (pakai IF agar tidak muncul angka 0!)
    rowMap.reserveRows.forEach((dhRow) => {
      const r = cursor;
      ws.getCell(r, 1).value = {
        formula: `IF('${SHEET_HADIR}'!D${dhRow}="","",'${SHEET_HADIR}'!A${dhRow})`,
        result: "",
      };
      ws.getCell(r, 2).value = {
        formula: `IF('${SHEET_HADIR}'!D${dhRow}="","",'${SHEET_HADIR}'!B${dhRow})`,
        result: "",
      };
      ws.getCell(r, 3).value = {
        formula: `IF('${SHEET_HADIR}'!D${dhRow}="","",'${SHEET_HADIR}'!C${dhRow})`,
        result: "",
      };
      ws.getCell(r, 4).value = {
        formula: `IF('${SHEET_HADIR}'!D${dhRow}="","",'${SHEET_HADIR}'!D${dhRow})`,
        result: "",
      };

      for (let c = 1; c <= 22; c++) {
        const cell = ws.getCell(r, c);
        cell.font = { name: FONT_NAME, size: 8.5, color: { argb: C.ink } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.reserve } };
        cell.border = GRID_CELL_BORDER;
        cell.alignment = {
          vertical: "middle",
          horizontal: c === 4 ? "left" : "center",
          ...(c === 4 ? { indent: 1 } : {}),
        };
      }
      ws.getRow(r).height = 16;
      cursor++;
    });

    // Baris TANGGAL
    const tglRow = cursor;
    ws.mergeCells(tglRow, 1, tglRow + 1, 4);
    const tglCell = ws.getCell(tglRow, 1);
    tglCell.value = "TANGGAL";
    tglCell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: C.primary } };
    tglCell.alignment = { vertical: "middle", horizontal: "center" };
    fillRange(ws, tglRow, 1, tglRow + 1, 4, C.tint);
    for (let rr = tglRow; rr <= tglRow + 1; rr++) {
      for (let c = 1; c <= 22; c++) {
        const cell = ws.getCell(rr, c);
        cell.border = GRID_CELL_BORDER;
        if (c >= 5) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.tintSoft } };
          cell.font = { name: FONT_NAME, size: 7.5, color: { argb: C.inkMuted } };
          cell.alignment = { vertical: "middle", horizontal: "center" };
        }
      }
      ws.getRow(rr).height = 14.5;
    }
    applyBoxBorder(ws, blockStart, 1, tglRow + 1, 22, THIN_OUTER);
    cursor += 2;

    ws.getRow(cursor).height = 8;
    cursor++;

    // Tanda tangan kanan
    const sigStart = cursor;
    ws.mergeCells(sigStart, 15, sigStart, 22);
    ws.getCell(sigStart, 15).value = `${getKota(config)}, ____________________`;
    ws.getCell(sigStart, 15).font = { name: FONT_NAME, size: 9, color: { argb: C.ink } };
    ws.getCell(sigStart, 15).alignment = { vertical: "middle", horizontal: "center" };

    ws.mergeCells(sigStart + 1, 15, sigStart + 1, 22);
    ws.getCell(sigStart + 1, 15).value = "Guru Mapel";
    ws.getCell(sigStart + 1, 15).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: C.ink } };
    ws.getCell(sigStart + 1, 15).alignment = { vertical: "middle", horizontal: "center" };

    ws.mergeCells(sigStart + 4, 15, sigStart + 4, 22);
    ws.getCell(sigStart + 4, 15).value = "( ________________________ )";
    ws.getCell(sigStart + 4, 15).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: C.ink } };
    ws.getCell(sigStart + 4, 15).alignment = { vertical: "middle", horizontal: "center" };

    ws.getRow(sigStart).height = 14;
    ws.getRow(sigStart + 1).height = 14;
    ws.getRow(sigStart + 2).height = 16;
    ws.getRow(sigStart + 3).height = 16;
    ws.getRow(sigStart + 4).height = 15;

    cursor = sigStart + 5;

    if (groupIdx < groups.length - 1) {
      ws.getRow(cursor - 1).addPageBreak();
    }
  });

  if (groups.length === 0) {
    ws.mergeCells("A8:V9");
    const empty = ws.getCell("A8");
    empty.value = "Belum ada data siswa aktif untuk madrasah ini.";
    empty.font = { name: FONT_NAME, size: 10, italic: true, color: { argb: C.inkMuted } };
    empty.alignment = { vertical: "middle", horizontal: "center" };
    cursor = 10;
  }

  applyPageSetupBase(ws, {
    orientation: "landscape",
    fitToHeight: 0,
    printTitlesRow: "1:7",
    printArea: `A1:V${Math.max(cursor - 1, 9)}`,
  });
}

/**
 * Membangun Workbook Excel Jurnal Guru 5 sheet (murni tanpa DOM agar dapat diuji di Node).
 */
export async function buildJurnalGuruWorkbook(
  params: JurnalGuruExportParams
): Promise<{ workbook: ExcelJS.Workbook; classCount: number; studentCount: number; fileName: string }> {
  const ExcelJSMod = await import("exceljs");
  const ExcelJS = (ExcelJSMod as unknown as { default?: typeof ExcelJSMod }).default || ExcelJSMod;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Rapor Nusa";
  wb.company = params.config.nama_madrasah;
  wb.created = new Date();
  wb.modified = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const semLabel = getSemesterLabel(params.semester);
  const groups = groupActiveStudentsByClass(params.siswa, params.classes);
  const totalStudents = groups.reduce((acc, g) => acc + g.students.length, 0);

  buildCoverSheet(wb, params.config, params.tahun, semLabel, groups, totalStudents, params.logoBase64);
  buildJurnalMengajarSheet(wb, params.config, params.tahun, semLabel);
  buildCatatanSikapSheet(wb, params.config, params.tahun, semLabel);
  const hadirRowMaps = buildDaftarHadirSheet(wb, params.config, params.tahun, semLabel, groups);
  buildNilaiKdSheet(wb, params.config, params.tahun, semLabel, groups, hadirRowMaps);

  const cleanTahun = params.tahun.replace(/[\\/]/g, "-").trim();
  const jenjang = (params.config.jenjang || "MTs").toUpperCase();
  const fileName = `JURNAL_GURU_${jenjang}_${cleanTahun}_${semLabel.toUpperCase()}.xlsx`;

  return { workbook: wb, classCount: groups.length, studentCount: totalStudents, fileName };
}

/**
 * Mengambil & memperkecil logo madrasah di browser agar ukuran file .xlsx tetap ringan (<100 KB).
 */
async function loadResizedLogoDataUrl(config: SchoolConfig): Promise<string | null> {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  const logoPath =
    config.logo_url && /^data:image\//i.test(config.logo_url)
      ? config.logo_url
      : config.jenjang === "MA"
      ? "/logo-ma.png"
      : "/logo-mts.png";

  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Logo gagal dimuat"));
      img.src = logoPath;
    });
    const maxDim = 160;
    const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/**
 * Unduh file Excel Jurnal Guru siap cetak untuk panel Admin MTs / MA.
 */
export async function downloadJurnalGuruExcel(
  params: Omit<JurnalGuruExportParams, "logoBase64">
): Promise<{ classCount: number; studentCount: number; fileName: string }> {
  const logoBase64 = await loadResizedLogoDataUrl(params.config);
  const { workbook, classCount, studentCount, fileName } = await buildJurnalGuruWorkbook({
    ...params,
    logoBase64,
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { classCount, studentCount, fileName };
}
