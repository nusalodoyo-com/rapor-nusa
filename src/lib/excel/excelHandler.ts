import type ExcelJS from "exceljs";
import { NilaiMapelItem, NilaiEkskulItem, RaporWaliItem, MadrasahId, SchoolConfig, LeggerResponse } from "@/types";
import { getLeggerDataByKelas, getWaliKelasByKelas } from "@/lib/storage";
import { calculateKatrolBatch, getStandardKKM } from "@/lib/grading";
import { extractExcelCellValue, normalizeStudentName } from "./importEngine";

const RDM_KATROL_MARKER = "RAPOR_NUSA_RDM_KATROL";
const RDM_ID_CACHE_KEY = "rapor_nusa_rdm_id_siswa_map_v1";
const RDM_ID_CACHE_PREFIX_V2 = "rapor_nusa_rdm_id_siswa_map_v2_";
const PLACEHOLDER_MATERI_RE = /^materi\s+ph\s*[1-6]$/i;

function loadCachedRdmIdMap(madrasahId?: MadrasahId): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const legacyRaw = window.localStorage.getItem(RDM_ID_CACHE_KEY);
    const legacyParsed = legacyRaw ? JSON.parse(legacyRaw) : {};
    const legacyMap = legacyParsed && typeof legacyParsed === "object" ? legacyParsed : {};
    if (!madrasahId) return legacyMap;
    const scopedRaw = window.localStorage.getItem(`${RDM_ID_CACHE_PREFIX_V2}${madrasahId}`);
    const scopedParsed = scopedRaw ? JSON.parse(scopedRaw) : {};
    const scopedMap = scopedParsed && typeof scopedParsed === "object" ? scopedParsed : {};
    return { ...legacyMap, ...scopedMap };
  } catch {
    return {};
  }
}

function saveCachedRdmIdEntries(entries: Record<string, string>, madrasahId?: MadrasahId): void {
  if (typeof window === "undefined") return;
  const keys = Object.keys(entries);
  if (keys.length === 0) return;
  try {
    const targetKey = madrasahId ? `${RDM_ID_CACHE_PREFIX_V2}${madrasahId}` : RDM_ID_CACHE_KEY;
    const raw = window.localStorage.getItem(targetKey);
    const parsed = raw ? JSON.parse(raw) : {};
    const current = parsed && typeof parsed === "object" ? parsed : {};
    const merged = { ...current, ...entries };
    window.localStorage.setItem(targetKey, JSON.stringify(merged));
  } catch {
    // Abaikan bila localStorage penuh atau tidak tersedia
  }
}

function escapeXmlText(val: string): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function decodeXmlEntities(val: string): string {
  return String(val ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, "&");
}

function parseSharedStringsXml(xml: string): string[] {
  const out: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml)) !== null) {
    const inner = m[1];
    const tRe = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
    let buf = "";
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(inner)) !== null) {
      buf += decodeXmlEntities(tm[1]);
    }
    out.push(buf);
  }
  return out;
}

function appendSharedString(
  state: { list: string[]; indexMap: Map<string, number>; totalCount: number; dirty: boolean },
  text: string
): number {
  state.totalCount += 1;
  state.dirty = true;
  const existing = state.indexMap.get(text);
  if (existing !== undefined) return existing;
  const idx = state.list.length;
  state.list.push(text);
  state.indexMap.set(text, idx);
  return idx;
}

function buildSharedStringsXml(list: string[], totalCount: number): string {
  const items = list
    .map((s) => {
      const needsPreserve = /^\s|\s$|\n|\t/.test(s);
      const attr = needsPreserve ? ' xml:space="preserve"' : "";
      return `<si><t${attr}>${escapeXmlText(s)}</t></si>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${totalCount}" uniqueCount="${list.length}">${items}</sst>`;
}

function setXmlCellValue(
  rowXml: string,
  cellRef: string,
  payload:
    | { kind: "empty" }
    | { kind: "number"; value: number }
    | { kind: "sharedString"; index: number }
): string {
  const cellRe = new RegExp(`<c\\b([^>]*\\br="${cellRef}"[^>]*?)(?:/>|>([\\s\\S]*?)</c>)`);
  const match = cellRe.exec(rowXml);

  const buildTag = (attrs: string): string => {
    const cleanAttrs = attrs
      .replace(/\s+t="[^"]*"/g, "")
      .replace(/\s+$/, "");
    if (payload.kind === "empty") {
      return `<c${cleanAttrs}/>`;
    }
    if (payload.kind === "number") {
      return `<c${cleanAttrs}><v>${payload.value}</v></c>`;
    }
    return `<c${cleanAttrs} t="s"><v>${payload.index}</v></c>`;
  };

  if (match) {
    return rowXml.replace(cellRe, buildTag(match[1]));
  }

  // Jika sel belum ada di dalam <row>, sisipkan tepat sebelum </row>
  const newCell = buildTag(` r="${cellRef}"`);
  return rowXml.replace(/<\/row>$/, `${newCell}</row>`);
}

function extractXmlCellPlainValue(cellXml: string, sharedStrings: string[]): string {
  const vMatch = /<v[^>]*>([\s\S]*?)<\/v>/.exec(cellXml);
  const tMatch = /\bt="([^"]*)"/.exec(cellXml);
  const cellType = tMatch ? tMatch[1] : "";
  if (cellType === "inlineStr") {
    const tRe = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
    let buf = "";
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(cellXml)) !== null) buf += decodeXmlEntities(tm[1]);
    return buf.trim();
  }
  if (!vMatch) return "";
  const raw = decodeXmlEntities(vMatch[1]);
  if (cellType === "s") {
    const idx = Number(raw);
    return Number.isFinite(idx) && idx >= 0 && idx < sharedStrings.length
      ? sharedStrings[idx].trim()
      : "";
  }
  return raw.trim();
}

/**
 * Post-processor JSZip agar file `.xlsx` buatan ExcelJS identik secara metadata,
 * sheetProtection (password legacy XOR "8619"), dimension A1:G107, dan baris tersembunyi
 * dengan template resmi RDM Kemenag MTs & MA.
 */
async function patchRdmWorkbookZip(
  rawBuffer: ArrayBuffer | Uint8Array,
  params: { hideMateriRows?: boolean; maxRow?: number } = {}
): Promise<Uint8Array> {
  const JSZipMod = await import("jszip");
  const JSZip = (JSZipMod.default || JSZipMod) as unknown as new () => {
    loadAsync: (data: ArrayBuffer | Uint8Array) => Promise<any>;
  };
  const zip = await new JSZip().loadAsync(rawBuffer);
  const targetMaxRow = Math.max(107, params.maxRow ?? 107);

  // 1. docProps/core.xml — samakan metadata creator/lastModifiedBy
  const corePath = "docProps/core.xml";
  if (zip.file(corePath)) {
    let coreXml: string = await zip.file(corePath).async("string");
    if (!/<dc:creator>/.test(coreXml)) {
      coreXml = coreXml.replace("</cp:coreProperties>", "<dc:creator>Windows User</dc:creator></cp:coreProperties>");
    } else {
      coreXml = coreXml.replace(/<dc:creator>[\s\S]*?<\/dc:creator>/, "<dc:creator>Windows User</dc:creator>");
    }
    if (!/<cp:lastModifiedBy>/.test(coreXml)) {
      coreXml = coreXml.replace("</cp:coreProperties>", "<cp:lastModifiedBy>Windows User</cp:lastModifiedBy></cp:coreProperties>");
    } else {
      coreXml = coreXml.replace(/<cp:lastModifiedBy>[\s\S]*?<\/cp:lastModifiedBy>/, "<cp:lastModifiedBy>Windows User</cp:lastModifiedBy>");
    }
    zip.file(corePath, coreXml);
  }

  // 2. docProps/app.xml — AppVersion 12.0000 seperti template asli RDM
  const appPath = "docProps/app.xml";
  if (zip.file(appPath)) {
    let appXml: string = await zip.file(appPath).async("string");
    appXml = appXml.replace(/<AppVersion>[^<]*<\/AppVersion>/, "<AppVersion>12.0000</AppVersion>");
    zip.file(appPath, appXml);
  }

  // 3. xl/workbook.xml — samakan fileVersion, workbookPr, definedNames, calcPr
  const wbPath = "xl/workbook.xml";
  if (zip.file(wbPath)) {
    let wbXml: string = await zip.file(wbPath).async("string");
    wbXml = wbXml.replace(
      /<fileVersion[^/]*\/>/,
      '<fileVersion appName="xl" lastEdited="4" lowestEdited="4" rupBuild="4505"/>'
    );
    wbXml = wbXml.replace(/<workbookPr[^/]*\/>/, '<workbookPr codeName="ThisWorkbook"/>');
    if (!/<definedNames/.test(wbXml)) {
      wbXml = wbXml.replace(/<calcPr/, "<definedNames/><calcPr");
    }
    wbXml = wbXml.replace(
      /<calcPr[^/]*\/>/,
      '<calcPr calcId="999999" calcMode="auto" calcCompleted="1" fullCalcOnLoad="0" forceFullCalc="0"/>'
    );
    zip.file(wbPath, wbXml);
  }

  // 4. Patch setiap worksheet XML
  const sheetFiles = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  for (const sheetPath of sheetFiles) {
    let xml: string = await zip.file(sheetPath).async("string");

    // 4a. sheetPr
    if (!/<sheetPr\b/.test(xml)) {
      xml = xml.replace(
        /<dimension\b/,
        '<sheetPr><outlinePr summaryBelow="1" summaryRight="1"/></sheetPr><dimension'
      );
    }

    // 4b. dimension selalu A1:G107 (atau lebih bila siswa > 101)
    xml = xml.replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:G${targetMaxRow}"/>`);

    // 4c. sheetFormatPr persis RDM
    xml = xml.replace(
      /<sheetFormatPr[^/]*\/>/,
      '<sheetFormatPr defaultRowHeight="14.4" zeroHeight="1" defaultColWidth="0" outlineLevelRow="0" outlineLevelCol="0"/>'
    );

    // 4d. Sembunyikan baris 3 & 4 pada template SAS / PTS
    if (params.hideMateriRows) {
      for (const hr of [3, 4]) {
        xml = xml.replace(new RegExp(`<row r="${hr}"([^>]*)>`), (full, attrs: string) => {
          if (/\bhidden=/.test(attrs)) return full;
          return `<row r="${hr}"${attrs} hidden="1">`;
        });
      }
    }

    // 4e. Pastikan baris 48..107 terisi sel kosong terformat abu-abu/kuning seperti template asli
    const sdMatch = /<sheetData>([\s\S]*?)<\/sheetData>/.exec(xml);
    if (sdMatch) {
      const sdInner = sdMatch[1];
      const greyStyleMatch = /<c r="A7" s="(\d+)"/.exec(sdInner);
      const yellowStyleMatch = /<c r="F7" s="(\d+)"/.exec(sdInner);
      const sGrey = greyStyleMatch ? greyStyleMatch[1] : "";
      const sYellow = yellowStyleMatch ? yellowStyleMatch[1] : "";
      const existingRowNums = new Set<number>();
      const rowNumRe = /<row r="(\d+)"/g;
      let rm: RegExpExecArray | null;
      while ((rm = rowNumRe.exec(sdInner)) !== null) {
        existingRowNums.add(Number(rm[1]));
      }
      let extraRows = "";
      for (let r = 7; r <= targetMaxRow; r++) {
        if (existingRowNums.has(r)) continue;
        const sg = sGrey ? ` s="${sGrey}"` : "";
        const sy = sYellow ? ` s="${sYellow}"` : "";
        extraRows += `<row r="${r}" spans="1:7"><c r="A${r}"${sg}/><c r="B${r}"${sg}/><c r="C${r}"${sg}/><c r="D${r}"${sg}/><c r="E${r}"${sg}/><c r="F${r}"${sy}/></row>`;
      }
      if (extraRows) {
        xml = xml.replace("</sheetData>", `${extraRows}</sheetData>`);
      }
    }

    // 4f. WAJIB: sheetProtection dengan hash password legacy Excel RDM ("8619")
    xml = xml.replace(/<sheetProtection[^/]*\/>/g, "");
    const protectionTag = '<sheetProtection password="8619" sheet="1"/>';
    if (/<mergeCells\b/.test(xml)) {
      xml = xml.replace(/<mergeCells\b/, `${protectionTag}<mergeCells`);
    } else if (/<dataValidations\b/.test(xml)) {
      xml = xml.replace(/<dataValidations\b/, `${protectionTag}<dataValidations`);
    } else {
      xml = xml.replace(/<\/worksheet>$/, `${protectionTag}</worksheet>`);
    }

    // 4g. printOptions, headerFooter, tableParts standar RDM
    if (!/<printOptions\b/.test(xml) && /<pageMargins\b/.test(xml)) {
      xml = xml.replace(/<pageMargins\b/, '<printOptions gridLines="false" gridLinesSet="true"/><pageMargins');
    }
    if (!/<headerFooter\b/.test(xml)) {
      xml = xml.replace(
        /<\/worksheet>$/,
        '<headerFooter differentOddEven="false" differentFirst="false" scaleWithDoc="true" alignWithMargins="true"><oddHeader></oddHeader><oddFooter></oddFooter><evenHeader></evenHeader><evenFooter></evenFooter><firstHeader></firstHeader><firstFooter></firstFooter></headerFooter></worksheet>'
      );
    }
    if (!/<tableParts\b/.test(xml)) {
      xml = xml.replace(/<\/worksheet>$/, '<tableParts count="0"/></worksheet>');
    }

    zip.file(sheetPath, xml);
  }

  const out: Uint8Array = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return out;
}

export function formatRdmKelas(kelas: string): string {
  return String(kelas || "")
    .trim()
    .replace(/^kelas\s+/i, "")
    .replace(/[\s\-]+/g, ".")
    .replace(/\.+/g, ".");
}

function formatRdmFileMapel(namaMapel: string): string {
  return (
    String(namaMapel || "Mapel")
      .trim()
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_") || "Mapel"
  );
}

let cachedExcelJS: typeof ExcelJS | null = null;
async function loadExcelJS(): Promise<typeof ExcelJS> {
  if (!cachedExcelJS) {
    const mod = await import("exceljs");
    cachedExcelJS = (mod.default || mod) as typeof ExcelJS;
  }
  return cachedExcelJS;
}

function escapeExcelFormula(val: string | undefined | null): string {
  const s = String(val ?? "");
  if (!s) return "";
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}

function cleanParsedMateri(val: unknown): string {
  const s = String(val ?? "").trim();
  return !s || PLACEHOLDER_MATERI_RE.test(s) ? "" : s;
}

function sortByNamaSiswaAZ<T extends { nama_siswa?: string; nama?: string; nis?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const nameA = (a.nama_siswa ?? a.nama ?? "").trim();
    const nameB = (b.nama_siswa ?? b.nama ?? "").trim();
    const cmp = nameA.localeCompare(nameB, "id", { sensitivity: "base" });
    if (cmp !== 0) return cmp;
    return (a.nis || "").localeCompare(b.nis || "", "id", { numeric: true });
  });
}

const LOCKED_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF3F4F6" }, // light grey
};

const LOCKED_FONT: Partial<ExcelJS.Font> = {
  color: { argb: "FF4B5563" },
  bold: true,
};

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF166534" }, // Madrasah green
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  color: { argb: "FFFFFFFF" },
  bold: true,
};

// Styling Spesifik Mengacu Standar Template Resmi RDM Kemenag (MTs & MA)
const BORDER_THIN: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FF595959" } },
  left: { style: "thin", color: { argb: "FF595959" } },
  bottom: { style: "thin", color: { argb: "FF595959" } },
  right: { style: "thin", color: { argb: "FF595959" } },
};

const BORDER_RDM_THIN: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FF000000" } },
  left: { style: "thin", color: { argb: "FF000000" } },
  bottom: { style: "thin", color: { argb: "FF000000" } },
  right: { style: "thin", color: { argb: "FF000000" } },
};

const BORDER_RDM_BOTTOM: Partial<ExcelJS.Borders> = {
  bottom: { style: "thin", color: { argb: "FF000000" } },
};

const FILL_RDM_GREY_HEADER: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF808080" },
};

const FILL_RDM_GREY_CELL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFBFBFBF" },
};

const FILL_RDM_YELLOW: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFFFF00" },
};

export interface RdmTemplateOptions {
  madrasahId?: MadrasahId;
  kelas: string;
  kodeMapel: string;
  namaMapel: string;
  semester: string;
  tahun: string;
  kkm?: number;
  dataNilai: NilaiMapelItem[];
  allSiswaMap?: Record<string, string>; // nis -> nisn
  rdmIdMap?: Record<string, string>; // nis / nisn -> encrypted RDM ID Siswa
  applyKatrol?: boolean;
  targetMax?: number;
}

export interface RdmSiapUnggahOptions extends RdmTemplateOptions {
  applyKatrol?: boolean;
  targetMax?: number;
  format?: "sumatif" | "sas" | "pas" | "rekap_lm" | "pts" | "harian";
  useStandardKkm?: boolean;
}

function cleanFilename(str: string): string {
  return (str || "file").replace(/[^a-zA-Z0-9_\-]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "") || "file";
}

function sanitizeSheetName(str: string, fallback = "Sheet1"): string {
  const cleaned = (str || fallback)
    .replace(/[\\/*?:[\]]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31)
    .trim();
  return cleaned || fallback;
}

function findWorksheetCaseInsensitive(wb: ExcelJS.Workbook, candidates: string[]): ExcelJS.Worksheet | undefined {
  const targetSet = new Set(candidates.map(c => c.trim().toUpperCase()));
  return wb.worksheets.find(w => targetSet.has(w.name.trim().toUpperCase()));
}

function extractFirstMateriMap(dataNilai: NilaiMapelItem[]): Record<number, string> {
  return {
    1: dataNilai.find(d => d.materi_1 && d.materi_1.trim())?.materi_1?.trim() || "",
    2: dataNilai.find(d => d.materi_2 && d.materi_2.trim())?.materi_2?.trim() || "",
    3: dataNilai.find(d => d.materi_3 && d.materi_3.trim())?.materi_3?.trim() || "",
    4: dataNilai.find(d => d.materi_4 && d.materi_4.trim())?.materi_4?.trim() || "",
    5: dataNilai.find(d => d.materi_5 && d.materi_5.trim())?.materi_5?.trim() || "",
    6: dataNilai.find(d => d.materi_6 && d.materi_6.trim())?.materi_6?.trim() || "",
  };
}

function normalizeEkskulPredikat(raw: any): "Sangat Baik" | "Baik" | "Cukup" | "Kurang" {
  const s = String(extractExcelCellValue(raw) ?? "").trim().toLowerCase();
  if (s === "sangat baik" || s === "sb" || s === "a" || s.includes("sangat")) return "Sangat Baik";
  if (s === "baik" || s === "b") return "Baik";
  if (s === "cukup" || s === "c") return "Cukup";
  if (s === "kurang" || s === "k" || s === "d") return "Kurang";
  return "Baik";
}

// =====================================================================
// SHARED RDM TEMPLATE BUILDERS (Kemenag Official Format + Optional Katrol)
// =====================================================================
function toPositiveRdmScore(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(100, Math.round(n + 1e-9));
}

function resolveRdmKkm(options: RdmTemplateOptions): number {
  if (options.kkm !== undefined && Number.isFinite(options.kkm) && options.kkm > 0) {
    return Math.min(100, Math.round(options.kkm));
  }
  return getStandardKKM(options.kodeMapel, options.namaMapel);
}

function applyOfficialRdmWorkbookMetadata(wb: ExcelJS.Workbook): void {
  wb.creator = "Windows User";
  wb.lastModifiedBy = "Windows User";
  wb.title = "";
  wb.subject = "";
  wb.description = "";
  wb.keywords = "";
  wb.category = "";
}

function setupRdmColumns(ws: ExcelJS.Worksheet): void {
  // Lebar & visibilitas kolom persis mengacu template asli RDM MTs & MA
  ws.getColumn(1).width = 9.140625;    // A: No / Label
  ws.getColumn(2).width = 19.28515625; // B: ID Siswa (Hidden)
  ws.getColumn(2).hidden = true;
  ws.getColumn(3).width = 12;          // C: NIS
  ws.getColumn(4).width = 16.140625;   // D: Nisn
  ws.getColumn(5).width = 47.5703125;  // E: Nama
  ws.getColumn(6).width = 9.85546875;  // F: Nilai
  ws.getColumn(7).width = 9.140625;    // G: Spacer (Hidden)
  ws.getColumn(7).hidden = true;

  ws.views = [{ state: "normal", showGridLines: true, zoomScale: 100, activeCell: "C5" }];
  ws.pageSetup = {
    paperSize: 1 as unknown as ExcelJS.PaperSize,
    orientation: "portrait",
    scale: 100,
    fitToWidth: 1,
    fitToHeight: 1,
    margins: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
  };
}

function applyRdmHeaderBlock(
  ws: ExcelJS.Worksheet,
  params: {
    title: string;
    namaLabel: string | null;
    kelasMapel: string;
    materi: string | null;
    showKktpRow: boolean;
    kktpValue?: number | null;
    namaListFormula: string;
    studentCount: number;
  }
): void {
  // 5 Merge standar persis template asli RDM MTs & MA
  ws.mergeCells("A1:F1");
  ws.mergeCells("B2:C2");
  ws.mergeCells("E2:F2");
  ws.mergeCells("A3:A4");
  ws.mergeCells("B3:F4");

  // Row 1: Judul Template
  const cA1 = ws.getCell("A1");
  cA1.value = params.title;
  cA1.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FF000000" } };
  cA1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 25.5;

  // Row 2: Nama | [B2:C2] | Kelas/Mapel: | [E2:F2]
  const cA2 = ws.getCell("A2");
  cA2.value = "Nama";
  cA2.fill = FILL_RDM_GREY_HEADER;
  cA2.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  cA2.border = BORDER_RDM_THIN;

  const cB2 = ws.getCell("B2");
  cB2.value = params.namaLabel;
  cB2.fill = FILL_RDM_YELLOW;
  cB2.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
  cB2.alignment = { horizontal: "left", vertical: "top" };
  cB2.border = {
    left: { style: "thin", color: { argb: "FF000000" } },
    top: { style: "thin", color: { argb: "FF000000" } },
    bottom: { style: "thin", color: { argb: "FF000000" } },
  };
  cB2.protection = { locked: false };

  const cC2 = ws.getCell("C2");
  cC2.fill = FILL_RDM_YELLOW;
  cC2.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
  cC2.alignment = { horizontal: "left", vertical: "top" };
  cC2.border = {
    right: { style: "thin", color: { argb: "FF000000" } },
    top: { style: "thin", color: { argb: "FF000000" } },
    bottom: { style: "thin", color: { argb: "FF000000" } },
  };
  cC2.protection = { locked: false };

  const cD2 = ws.getCell("D2");
  cD2.value = "Kelas/Mapel:";
  cD2.fill = FILL_RDM_GREY_HEADER;
  cD2.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  cD2.alignment = { horizontal: "right", vertical: "bottom" };
  cD2.border = BORDER_RDM_THIN;

  const cE2 = ws.getCell("E2");
  cE2.value = params.kelasMapel;
  cE2.fill = FILL_RDM_YELLOW;
  cE2.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
  cE2.alignment = { horizontal: "left", vertical: "middle" };
  cE2.border = {
    left: { style: "thin", color: { argb: "FF000000" } },
    top: { style: "thin", color: { argb: "FF000000" } },
    bottom: { style: "thin", color: { argb: "FF000000" } },
  };

  const cF2 = ws.getCell("F2");
  cF2.fill = FILL_RDM_YELLOW;
  cF2.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
  cF2.alignment = { horizontal: "left", vertical: "middle" };
  cF2.border = {
    right: { style: "thin", color: { argb: "FF000000" } },
    top: { style: "thin", color: { argb: "FF000000" } },
    bottom: { style: "thin", color: { argb: "FF000000" } },
  };

  // Row 3-4: Materi (A3:A4) | Isi Materi (B3:F4)
  const cA3 = ws.getCell("A3");
  cA3.value = "Materi";
  cA3.fill = FILL_RDM_GREY_HEADER;
  cA3.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  cA3.alignment = { horizontal: "left", vertical: "middle" };
  cA3.border = BORDER_RDM_THIN;

  const cA4 = ws.getCell("A4");
  cA4.fill = FILL_RDM_GREY_HEADER;
  cA4.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  cA4.alignment = { horizontal: "left", vertical: "middle" };
  cA4.border = BORDER_RDM_THIN;

  const materiCols = ["B", "C", "D", "E", "F"] as const;
  for (const r of [3, 4] as const) {
    for (const col of materiCols) {
      const cell = ws.getCell(`${col}${r}`);
      if (col === "B" && r === 3) {
        cell.value = params.materi;
      }
      cell.fill = FILL_RDM_YELLOW;
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
      cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      cell.protection = { locked: false };
      cell.border = {
        ...(col === "B" ? { left: { style: "thin", color: { argb: "FF000000" } } } : {}),
        ...(col === "F" ? { right: { style: "thin", color: { argb: "FF000000" } } } : {}),
        ...(r === 3 ? { top: { style: "thin", color: { argb: "FF000000" } } } : {}),
        ...(r === 4 ? { bottom: { style: "thin", color: { argb: "FF000000" } } } : {}),
      };
    }
  }

  // Row 5: Sumatif memiliki KKTP di A5 + nilai di C5 (kuning); SAS kosong tanpa KKTP
  if (params.showKktpRow) {
    const cA5 = ws.getCell("A5");
    cA5.value = "KKTP";
    cA5.fill = FILL_RDM_GREY_HEADER;
    cA5.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cA5.border = BORDER_RDM_THIN;

    for (const col of ["B", "D", "E", "F"] as const) {
      const c = ws.getCell(`${col}5`);
      c.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
      c.alignment = { vertical: "top", wrapText: true };
      c.border = BORDER_RDM_BOTTOM;
    }

    const cC5 = ws.getCell("C5");
    cC5.value = params.kktpValue ?? null;
    cC5.fill = FILL_RDM_YELLOW;
    cC5.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
    cC5.alignment = { horizontal: "left", vertical: "top" };
    cC5.border = {
      right: { style: "thin", color: { argb: "FF000000" } },
      top: { style: "thin", color: { argb: "FF000000" } },
      bottom: { style: "thin", color: { argb: "FF000000" } },
    };
    cC5.protection = { locked: false };
  } else {
    for (const col of ["B", "C", "D", "E", "F"] as const) {
      const c = ws.getCell(`${col}5`);
      c.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
      c.alignment = { vertical: "top", wrapText: true };
      c.border = BORDER_RDM_BOTTOM;
    }
  }

  // Validasi Data standar RDM pada B2:C2 dan F7:F{maxRow}
  const dv = (ws as unknown as { dataValidations?: { add: (ref: string, rule: ExcelJS.DataValidation) => void } }).dataValidations;
  dv?.add("B2:C2", {
    type: "list",
    allowBlank: true,
    showInputMessage: true,
    showErrorMessage: true,
    promptTitle: "Petunjuk!",
    prompt: "Isi dengan Nama Singkat, Misalnya PH 1, PH 2 atau UH 1, UH 2",
    formulae: [params.namaListFormula],
  });

  const maxValidationRow = Math.max(107, 6 + params.studentCount);
  dv?.add(`F7:F${maxValidationRow}`, {
    type: "whole",
    operator: "between",
    allowBlank: true,
    showInputMessage: true,
    showErrorMessage: true,
    promptTitle: "Harus Nomor",
    prompt: "Isi dengan angka dari 0 sampai 100",
    errorTitle: "Error",
    error: "Nilai yang dimasukkan harus berupa angka bulat dari 0 sampai 100",
    formulae: [0, 100],
  });
}

function writeRdmTableHeaders(ws: ExcelJS.Worksheet): void {
  const headers = [
    { col: "A", val: "No" },
    { col: "B", val: "ID Siswa" },
    { col: "C", val: "NIS" },
    { col: "D", val: "Nisn" },
    { col: "E", val: "Nama" },
    { col: "F", val: "Nilai" },
  ];
  headers.forEach((h) => {
    const cell = ws.getCell(`${h.col}6`);
    cell.value = h.val;
    cell.fill = FILL_RDM_GREY_HEADER;
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "bottom" };
    cell.border = BORDER_RDM_THIN;
  });
}

function writeRdmStudentRows(
  ws: ExcelJS.Worksheet,
  dataNilai: NilaiMapelItem[],
  scores: Array<number | null>,
  allSiswaMap: Record<string, string>,
  rdmIdMap: Record<string, string> = {},
  madrasahId?: MadrasahId
): void {
  const cachedIds = loadCachedRdmIdMap(madrasahId);
  dataNilai.forEach((siswa, idx) => {
    const r = 7 + idx;
    const score = scores[idx];
    const valNilai: number | null =
      score !== null && score !== undefined && Number.isFinite(score) && score > 0 ? Math.round(score) : null;
    const nisStr = String(siswa.nis ?? "").trim();
    const nisnVal = String(allSiswaMap[nisStr] || siswa.nisn || "").trim();
    const namaStr = escapeExcelFormula(String(siswa.nama_siswa || "").toUpperCase());
    const rdmIdVal = rdmIdMap[nisStr] || rdmIdMap[nisnVal] || cachedIds[nisStr] || cachedIds[nisnVal] || "";

    const cA = ws.getCell(`A${r}`);
    cA.value = idx + 1;
    cA.numFmt = "@";
    cA.fill = FILL_RDM_GREY_CELL;
    cA.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
    cA.border = BORDER_RDM_THIN;

    const cB = ws.getCell(`B${r}`);
    cB.value = rdmIdVal;
    cB.numFmt = "@";
    cB.fill = FILL_RDM_GREY_CELL;
    cB.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
    cB.border = BORDER_RDM_THIN;

    const cC = ws.getCell(`C${r}`);
    cC.value = /^\d+$/.test(nisStr) && !nisStr.startsWith("0") ? Number(nisStr) : nisStr;
    cC.numFmt = "@";
    cC.fill = FILL_RDM_GREY_CELL;
    cC.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
    cC.border = BORDER_RDM_THIN;

    const cD = ws.getCell(`D${r}`);
    cD.value = nisnVal;
    cD.numFmt = "@";
    cD.fill = FILL_RDM_GREY_CELL;
    cD.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
    cD.border = BORDER_RDM_THIN;

    const cE = ws.getCell(`E${r}`);
    cE.value = namaStr;
    cE.numFmt = "@";
    cE.fill = FILL_RDM_GREY_CELL;
    cE.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
    cE.border = BORDER_RDM_THIN;

    const cF = ws.getCell(`F${r}`);
    cF.value = valNilai;
    cF.numFmt = "0";
    cF.fill = FILL_RDM_YELLOW;
    cF.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
    cF.border = BORDER_RDM_THIN;
    cF.protection = { locked: false };
  });
}

function resolveBatchScores(
  rawScores: Array<number | null>,
  kkm: number,
  applyKatrol?: boolean,
  targetMax: number = 98
): Array<number | null> {
  if (applyKatrol) {
    return calculateKatrolBatch(rawScores, kkm, targetMax);
  }
  return rawScores.map(toPositiveRdmScore);
}

async function buildRdmHarianWorkbook(options: RdmTemplateOptions): Promise<ExcelJS.Workbook> {
  const ExcelJS = await loadExcelJS();
  const { kelas, namaMapel, dataNilai: rawDataNilai, allSiswaMap = {}, rdmIdMap = {}, applyKatrol = false, targetMax = 98 } = options;
  const dataNilai = sortByNamaSiswaAZ(rawDataNilai);
  const kkm = resolveRdmKkm(options);
  const wb = new ExcelJS.Workbook();
  applyOfficialRdmWorkbookMetadata(wb);

  const kelasMapel = `${formatRdmKelas(kelas)}/${namaMapel}`;
  const materiMap = extractFirstMateriMap(dataNilai);
  const phFields: Array<keyof NilaiMapelItem> = [
    "nilai_harian_1",
    "nilai_harian_2",
    "nilai_harian_3",
    "nilai_harian_4",
    "nilai_harian_5",
    "nilai_harian_6",
  ];
  const phListFormula = `"${Array.from({ length: 15 }, (_, i) => `PH ${i + 1}`).join(",")}"`;

  // 15 sheet standar RDM Kemenag (PH 1 s.d. PH 15)
  for (let ph = 1; ph <= 15; ph++) {
    const ws = wb.addWorksheet(`PH ${ph}`);
    setupRdmColumns(ws);

    const field = ph <= 6 ? phFields[ph - 1] : null;
    const rawScores = dataNilai.map((s) => (field ? toPositiveRdmScore(s[field]) : null));
    const finalScores = field ? resolveBatchScores(rawScores, kkm, applyKatrol, targetMax) : rawScores;
    const cleanMateri = cleanParsedMateri(materiMap[ph]);
    const hasData = Boolean(cleanMateri) || finalScores.some((v) => v !== null && v > 0);

    applyRdmHeaderBlock(ws, {
      title: "Template Nilai Harian",
      namaLabel: hasData ? `PH ${ph}` : null,
      kelasMapel,
      materi: cleanMateri || null,
      showKktpRow: true,
      kktpValue: hasData ? kkm : null,
      namaListFormula: phListFormula,
      studentCount: dataNilai.length,
    });
    writeRdmTableHeaders(ws);
    writeRdmStudentRows(ws, dataNilai, finalScores, allSiswaMap, rdmIdMap, options.madrasahId);
  }

  return wb;
}

async function buildRdmSumatifWorkbook(options: RdmTemplateOptions): Promise<ExcelJS.Workbook> {
  const ExcelJS = await loadExcelJS();
  const { kelas, namaMapel, dataNilai: rawDataNilai, allSiswaMap = {}, rdmIdMap = {}, applyKatrol = false, targetMax = 98 } = options;
  const dataNilai = sortByNamaSiswaAZ(rawDataNilai);
  const kkm = resolveRdmKkm(options);
  const wb = new ExcelJS.Workbook();
  applyOfficialRdmWorkbookMetadata(wb);

  const kelasMapel = `${formatRdmKelas(kelas)}/${namaMapel}`;
  const materiMap = extractFirstMateriMap(dataNilai);
  const sumFields: Array<keyof NilaiMapelItem> = [
    "nilai_harian_1",
    "nilai_harian_2",
    "nilai_harian_3",
    "nilai_harian_4",
    "nilai_harian_5",
    "nilai_harian_6",
  ];
  const sumListFormula = `"${Array.from({ length: 15 }, (_, i) => `SUM ${i + 1}`).join(",")}"`;

  // 15 sheet persis template asli RDM MTs & MA (SUM 1 s.d. SUM 15)
  for (let s = 1; s <= 15; s++) {
    const ws = wb.addWorksheet(`SUM ${s}`);
    setupRdmColumns(ws);

    const field = s <= 6 ? sumFields[s - 1] : null;
    const rawScores = dataNilai.map((row) => (field ? toPositiveRdmScore(row[field]) : null));
    const finalScores = field ? resolveBatchScores(rawScores, kkm, applyKatrol, targetMax) : rawScores;
    const cleanMateri = cleanParsedMateri(materiMap[s]);
    const hasData = Boolean(cleanMateri) || finalScores.some((v) => v !== null && v > 0);

    applyRdmHeaderBlock(ws, {
      title: "Template Nilai Sumatif",
      namaLabel: hasData ? `SUM ${s}` : null,
      kelasMapel,
      materi: cleanMateri || null,
      showKktpRow: true,
      kktpValue: hasData ? kkm : null,
      namaListFormula: sumListFormula,
      studentCount: dataNilai.length,
    });
    writeRdmTableHeaders(ws);
    writeRdmStudentRows(ws, dataNilai, finalScores, allSiswaMap, rdmIdMap, options.madrasahId);
  }

  return wb;
}

async function buildRdmSingleSheetWorkbook(
  sheetType: "PAS" | "SAS" | "PTS",
  options: RdmTemplateOptions
): Promise<ExcelJS.Workbook> {
  const ExcelJS = await loadExcelJS();
  const { kelas, namaMapel, dataNilai: rawDataNilai, allSiswaMap = {}, rdmIdMap = {}, applyKatrol = false, targetMax = 98 } = options;
  const dataNilai = sortByNamaSiswaAZ(rawDataNilai);
  const kkm = resolveRdmKkm(options);
  const wb = new ExcelJS.Workbook();
  applyOfficialRdmWorkbookMetadata(wb);

  const isPts = sheetType === "PTS";
  const sheetName = isPts ? "PTS 1" : "SAS 1";
  const title = isPts ? "Template PTS" : "Template SAS";
  const kelasMapel = `${formatRdmKelas(kelas)}/${namaMapel}`;

  const ws = wb.addWorksheet(sheetName);
  setupRdmColumns(ws);

  const hasAnyUas = !isPts && dataNilai.some((s) => toPositiveRdmScore(s.nilai_uas) !== null);
  const rawScores = dataNilai.map((s) => {
    if (isPts) {
      return toPositiveRdmScore(s.nilai_uts);
    }
    const uas = toPositiveRdmScore(s.nilai_uas);
    if (uas !== null) return uas;
    // Jika kelas memakai Mode Ringkas (hanya NA manual tanpa SAS), pakai NA murni/akhir
    if (!hasAnyUas && s.is_manual_na) {
      return toPositiveRdmScore(s.nilai_akhir_murni ?? s.nilai_akhir);
    }
    return null;
  });

  const finalScores = resolveBatchScores(rawScores, kkm, applyKatrol, targetMax);
  const hasAnyScore = finalScores.some((v) => v !== null && v > 0);
  const materiMap = extractFirstMateriMap(dataNilai);
  const activeMateris = [1, 2, 3, 4, 5, 6]
    .map((idx) => cleanParsedMateri(materiMap[idx]))
    .filter(Boolean);
  const materiSummary = activeMateris.length > 0 ? activeMateris.join("; ") : null;

  applyRdmHeaderBlock(ws, {
    title,
    namaLabel: hasAnyScore ? sheetName : null,
    kelasMapel,
    materi: hasAnyScore ? materiSummary : null,
    showKktpRow: false,
    namaListFormula: `"${sheetName}"`,
    studentCount: dataNilai.length,
  });
  writeRdmTableHeaders(ws);
  writeRdmStudentRows(ws, dataNilai, finalScores, allSiswaMap, rdmIdMap, options.madrasahId);

  return wb;
}

/**
 * Suntikkan nilai (beserta katrol KKM Standar, label sheet, materi, & KKTP)
 * langsung ke dalam file Template Asli RDM (.xlsx) menggunakan JSZip.
 * Seluruh metadata asli, styles, printerSettings, sheetProtection password="8619",
 * dataValidations, dan seluruh token terenkripsi ID Siswa di kolom B tetap 100% UTUH!
 */
export async function injectScoresIntoOfficialRdmTemplate(
  templateBuffer: ArrayBuffer | Uint8Array,
  options: RdmSiapUnggahOptions
): Promise<{
  buffer: Uint8Array;
  fileName: string;
  discoveredRdmIds: Record<string, string>;
  matchedStudents: number;
  totalTemplateStudents: number;
  filledSheets: number;
}> {
  const JSZipMod = await import("jszip");
  const JSZip = (JSZipMod.default || JSZipMod) as unknown as new () => {
    loadAsync: (data: ArrayBuffer | Uint8Array) => Promise<any>;
  };
  const zip = await new JSZip().loadAsync(templateBuffer);

  // 1. Parse workbook.xml & workbook.xml.rels untuk memetakan nama sheet -> path XML
  const wbXml: string = await zip.file("xl/workbook.xml").async("string");
  const relsXml: string = await zip.file("xl/_rels/workbook.xml.rels").async("string");
  const ridToTarget = new Map<string, string>();
  const relRe = /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"[^>]*\/?>/g;
  let relMatch: RegExpExecArray | null;
  while ((relMatch = relRe.exec(relsXml)) !== null) {
    const target = relMatch[2].replace(/^\/?xl\//, "").replace(/^\/+/, "");
    ridToTarget.set(relMatch[1], `xl/${target}`);
  }
  const sheetEntries: Array<{ name: string; path: string }> = [];
  const sheetRe = /<sheet\b([^>]*)\/?>/g;
  let sm: RegExpExecArray | null;
  while ((sm = sheetRe.exec(wbXml)) !== null) {
    const attrs = sm[1];
    const nameM = /\bname="([^"]+)"/.exec(attrs);
    const ridM = /\br:id="([^"]+)"/.exec(attrs);
    if (nameM && ridM) {
      const targetPath = ridToTarget.get(ridM[1]);
      if (targetPath && zip.file(targetPath)) {
        sheetEntries.push({ name: decodeXmlEntities(nameM[1]), path: targetPath });
      }
    }
  }

  // 2. Parse sharedStrings.xml
  const ssPath = "xl/sharedStrings.xml";
  const ssList = zip.file(ssPath)
    ? parseSharedStringsXml(await zip.file(ssPath).async("string"))
    : [];
  const ssCountMatch = zip.file(ssPath)
    ? /\bcount="(\d+)"/.exec(await zip.file(ssPath).async("string"))
    : null;
  const ssState = {
    list: ssList,
    indexMap: new Map<string, number>(),
    totalCount: ssCountMatch ? Number(ssCountMatch[1]) : ssList.length,
    dirty: false,
  };
  ssList.forEach((s, idx) => {
    if (!ssState.indexMap.has(s)) ssState.indexMap.set(s, idx);
  });

  // 3. Siapkan indeks nilai siswa dari Rapor Nusa (terkatrol KKM Standar bila aktif)
  const useStd = options.useStandardKkm !== false;
  const kkm = useStd ? getStandardKKM(options.kodeMapel, options.namaMapel) : resolveRdmKkm(options);
  const applyKatrol = options.applyKatrol !== false;
  const targetMax = options.targetMax ?? 98;
  const dataNilai = sortByNamaSiswaAZ(options.dataNilai);
  const allSiswaMap = options.allSiswaMap || {};
  const materiMap = extractFirstMateriMap(dataNilai);

  const phFields: Array<keyof NilaiMapelItem> = [
    "nilai_harian_1",
    "nilai_harian_2",
    "nilai_harian_3",
    "nilai_harian_4",
    "nilai_harian_5",
    "nilai_harian_6",
  ];

  // Hitung skor batch per kolom agar interpolasi katrol proporsional terhadap seluruh kelas
  const sumScoresBySlot: Record<number, Array<number | null>> = {};
  for (let i = 1; i <= 6; i++) {
    const field = phFields[i - 1];
    const rawArr = dataNilai.map((s) => toPositiveRdmScore(s[field]));
    sumScoresBySlot[i] = resolveBatchScores(rawArr, kkm, applyKatrol, targetMax);
  }
  const hasAnyUas = dataNilai.some((s) => toPositiveRdmScore(s.nilai_uas) !== null);
  const rawSasArr = dataNilai.map((s) => {
    const uas = toPositiveRdmScore(s.nilai_uas);
    if (uas !== null) return uas;
    if (!hasAnyUas && s.is_manual_na) return toPositiveRdmScore(s.nilai_akhir_murni ?? s.nilai_akhir);
    return null;
  });
  const sasScores = resolveBatchScores(rawSasArr, kkm, applyKatrol, targetMax);
  const ptsScores = resolveBatchScores(
    dataNilai.map((s) => toPositiveRdmScore(s.nilai_uts)),
    kkm,
    applyKatrol,
    targetMax
  );

  // Bangun indeks pencarian siswa cepat (NIS, NISN, Nama ternormalisasi)
  const idxByNis = new Map<string, number>();
  const idxByNisn = new Map<string, number>();
  const idxByNama = new Map<string, number>();
  dataNilai.forEach((s, idx) => {
    const nis = String(s.nis ?? "").trim();
    const nisn = String(allSiswaMap[nis] || s.nisn || "").trim();
    const normNama = normalizeStudentName(s.nama_siswa || "");
    if (nis) idxByNis.set(nis, idx);
    if (nisn) idxByNisn.set(nisn, idx);
    if (normNama) idxByNama.set(normNama, idx);
  });

  const discoveredRdmIds: Record<string, string> = {};
  let matchedStudents = 0;
  let totalTemplateStudents = 0;
  let filledSheets = 0;
  let isFirstSheetCounted = false;

  const rdmKelas = formatRdmKelas(options.kelas);
  const rdmMapel = formatRdmFileMapel(options.namaMapel);
  let detectedFileName = `Template_Nilai_Sumatif-${rdmKelas}-${rdmMapel}.xlsx`;

  for (const sheet of sheetEntries) {
    const upperName = sheet.name.trim().toUpperCase();
    const sumMatch = /^(SUM|PH)\s*(\d+)$/.exec(upperName);
    const isSas = /^(SAS|PAS)(\s*\d*)?$/.test(upperName);
    const isPts = /^(PTS|STS)(\s*\d*)?$/.test(upperName);
    if (!sumMatch && !isSas && !isPts) continue;

    if (isSas) detectedFileName = `Template_SAS-${rdmKelas}-${rdmMapel}.xlsx`;
    else if (isPts) detectedFileName = `Template_PTS-${rdmKelas}-${rdmMapel}.xlsx`;
    else if (sumMatch && sumMatch[1] === "PH") {
      detectedFileName = `Template_Nilai_Harian-${rdmKelas}-${rdmMapel}.xlsx`;
    }

    const slot = sumMatch ? Number(sumMatch[2]) : 0;
    const isMultiSlot = Boolean(sumMatch);
    const scoreArray = isSas
      ? sasScores
      : isPts
        ? ptsScores
        : slot >= 1 && slot <= 6
          ? sumScoresBySlot[slot]
          : null;

    let xml: string = await zip.file(sheet.path).async("string");
    const rowRe = /<row\b[^>]*\br="(\d+)"[^>]*>[\s\S]*?<\/row>/g;

    let sheetHasScore = false;
    const matchesInSheet: Array<{ rowNum: number; studentIdx: number }> = [];

    // Pass 1: Baca siswa & ekstrak ID Siswa asli RDM (kolom B)
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(xml)) !== null) {
      const rowNum = Number(rm[1]);
      if (rowNum < 7) continue;
      const rowXml = rm[0];
      const getCellStr = (col: string): string => {
        const cm = new RegExp(`<c\\b[^>]*\\br="${col}${rowNum}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`).exec(rowXml);
        return cm ? extractXmlCellPlainValue(cm[0], ssState.list) : "";
      };

      const rdmId = getCellStr("B");
      const nis = getCellStr("C");
      const nisn = getCellStr("D");
      const nama = getCellStr("E");
      if (!nis && !nisn && !nama && !rdmId) continue;

      if (rdmId) {
        if (nis) discoveredRdmIds[nis] = rdmId;
        if (nisn) discoveredRdmIds[nisn] = rdmId;
      }

      if (!isFirstSheetCounted) totalTemplateStudents += 1;
      const foundIdx =
        (nis && idxByNis.has(nis) ? idxByNis.get(nis) : undefined) ??
        (nisn && idxByNisn.has(nisn) ? idxByNisn.get(nisn) : undefined) ??
        (nama && idxByNama.has(normalizeStudentName(nama))
          ? idxByNama.get(normalizeStudentName(nama))
          : undefined);
      if (foundIdx !== undefined) {
        matchesInSheet.push({ rowNum, studentIdx: foundIdx });
        if (!isFirstSheetCounted) matchedStudents += 1;
      }
    }
    if (!isFirstSheetCounted && totalTemplateStudents > 0) isFirstSheetCounted = true;

    const scoreByRow = new Map<number, number>();
    if (scoreArray) {
      for (const { rowNum, studentIdx } of matchesInSheet) {
        const val = scoreArray[studentIdx];
        if (val !== null && val !== undefined && Number.isFinite(val) && val > 0) {
          scoreByRow.set(rowNum, Math.min(100, Math.round(val)));
          sheetHasScore = true;
        }
      }
    }

    const cleanMateri = isMultiSlot && slot >= 1 && slot <= 6 ? cleanParsedMateri(materiMap[slot]) : "";
    const shouldLabelSheet = sheetHasScore || Boolean(cleanMateri);
    if (sheetHasScore) filledSheets += 1;

    // Pass 2: Suntikkan nilai & header ke XML asli TANPA menyentuh kolom A–E, proteksi, maupun ID Siswa!
    if (shouldLabelSheet) {
      xml = xml.replace(/<row\b[^>]*\br="(\d+)"[^>]*>[\s\S]*?<\/row>/g, (rowXml, rStr: string) => {
        const rowNum = Number(rStr);
        if (rowNum === 2) {
          const labelIdx = appendSharedString(ssState, sheet.name);
          return setXmlCellValue(rowXml, "B2", { kind: "sharedString", index: labelIdx });
        }
        if (rowNum === 3 && isMultiSlot && cleanMateri) {
          const matIdx = appendSharedString(ssState, cleanMateri);
          return setXmlCellValue(rowXml, "B3", { kind: "sharedString", index: matIdx });
        }
        if (rowNum === 5 && isMultiSlot) {
          return setXmlCellValue(rowXml, "C5", { kind: "number", value: kkm });
        }
        if (rowNum >= 7 && scoreByRow.has(rowNum)) {
          return setXmlCellValue(rowXml, `F${rowNum}`, {
            kind: "number",
            value: scoreByRow.get(rowNum)!,
          });
        }
        return rowXml;
      });
      zip.file(sheet.path, xml);
    }
  }

  if (ssState.dirty) {
    zip.file(ssPath, buildSharedStringsXml(ssState.list, ssState.totalCount));
  }

  if (Object.keys(discoveredRdmIds).length > 0) {
    saveCachedRdmIdEntries(discoveredRdmIds, options.madrasahId);
  }

  const outBuffer: Uint8Array = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return {
    buffer: outBuffer,
    fileName: detectedFileName,
    discoveredRdmIds,
    matchedStudents,
    totalTemplateStudents,
    filledSheets,
  };
}

export async function downloadRdmInjectedIntoOfficialTemplate(
  templateFile: File,
  options: RdmSiapUnggahOptions
): Promise<{
  discoveredRdmIds: Record<string, string>;
  matchedStudents: number;
  totalTemplateStudents: number;
  filledSheets: number;
  fileName: string;
}> {
  const buf = await templateFile.arrayBuffer();
  const result = await injectScoresIntoOfficialRdmTemplate(buf, options);
  await triggerBytesDownload(result.buffer, result.fileName);
  return {
    discoveredRdmIds: result.discoveredRdmIds,
    matchedStudents: result.matchedStudents,
    totalTemplateStudents: result.totalTemplateStudents,
    filledSheets: result.filledSheets,
    fileName: result.fileName,
  };
}

/**
 * Ekstraksi massal token ID Siswa terenkripsi dari:
 * - Satu atau banyak template resmi RDM (.xlsx)
 * - File JSON ({ nis: rdm_id } atau [{ nis, nisn, rdm_id }])
 * - File CSV (header: nis, nisn, rdm_id / id_siswa)
 */
export interface RdmIdFileSummary {
  name: string;
  label: string;
  studentCount: number;
  idCount: number;
  status: "ok" | "warning" | "error";
  note?: string;
}

export async function extractRdmIdsFromBuffers(
  inputs: Array<{ name: string; buffer: ArrayBuffer | Uint8Array }>
): Promise<{
  entries: Record<string, string>;
  uniqueStudents: number;
  filesProcessed: number;
  fileSummaries: RdmIdFileSummary[];
  errors: string[];
}> {
  const JSZipMod = await import("jszip");
  const JSZip = (JSZipMod.default || JSZipMod) as unknown as new () => {
    loadAsync: (data: ArrayBuffer | Uint8Array) => Promise<any>;
  };

  const entries: Record<string, string> = {};
  const uniqueTokens = new Set<string>();
  const fileSummaries: RdmIdFileSummary[] = [];
  const errors: string[] = [];
  let filesProcessed = 0;

  const decoder = new TextDecoder("utf-8");

  for (const input of inputs) {
    const lower = input.name.toLowerCase();
    try {
      if (lower.endsWith(".json")) {
        const text = decoder.decode(input.buffer instanceof Uint8Array ? input.buffer : new Uint8Array(input.buffer));
        const parsed = JSON.parse(text);
        let rowCount = 0;
        let idCount = 0;
        if (Array.isArray(parsed)) {
          for (const row of parsed) {
            if (!row || typeof row !== "object") continue;
            rowCount++;
            const idVal = String(row.rdm_id ?? row.id_siswa ?? row.ID ?? "").trim();
            if (!idVal) continue;
            const nis = String(row.nis ?? row.NIS ?? "").trim();
            const nisn = String(row.nisn ?? row.NISN ?? row.Nisn ?? "").trim();
            if (nis) entries[nis] = idVal;
            if (nisn) entries[nisn] = idVal;
            if (nis || nisn) {
              uniqueTokens.add(idVal);
              idCount++;
            }
          }
        } else if (parsed && typeof parsed === "object") {
          for (const [k, v] of Object.entries(parsed)) {
            rowCount++;
            const ck = k.trim();
            const cv = String(v ?? "").trim();
            if (ck && cv) {
              entries[ck] = cv;
              uniqueTokens.add(cv);
              idCount++;
            }
          }
        }
        filesProcessed++;
        fileSummaries.push({
          name: input.name,
          label: "JSON",
          studentCount: rowCount,
          idCount,
          status: idCount > 0 ? (idCount < rowCount ? "warning" : "ok") : "error",
          note: idCount === 0 ? "Tidak ada pasangan nis/nisn & rdm_id valid." : undefined,
        });
        continue;
      }

      if (lower.endsWith(".csv")) {
        const text = decoder.decode(input.buffer instanceof Uint8Array ? input.buffer : new Uint8Array(input.buffer));
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (lines.length === 0) {
          fileSummaries.push({
            name: input.name,
            label: "CSV",
            studentCount: 0,
            idCount: 0,
            status: "error",
            note: "File CSV kosong.",
          });
          continue;
        }
        const delim = lines[0].includes(";") ? ";" : ",";
        const splitCsv = (line: string) =>
          line.split(delim).map((c) => c.trim().replace(/^"|"$/g, ""));
        const headers = splitCsv(lines[0]).map((h) => h.toLowerCase());
        const idxNis = headers.findIndex((h) => h === "nis" || h === "siswa_nis");
        const idxNisn = headers.findIndex((h) => h === "nisn" || h === "siswa_nisn");
        const idxId = headers.findIndex((h) =>
          ["rdm_id", "id_siswa", "id", "token", "encrypted_id"].includes(h)
        );
        if (idxId < 0 || (idxNis < 0 && idxNisn < 0)) {
          const msg = "Header CSV harus memuat kolom nis/nisn dan rdm_id (atau id_siswa).";
          errors.push(`${input.name}: ${msg}`);
          fileSummaries.push({ name: input.name, label: "CSV", studentCount: 0, idCount: 0, status: "error", note: msg });
          continue;
        }
        let rowCount = 0;
        let idCount = 0;
        for (let i = 1; i < lines.length; i++) {
          const cols = splitCsv(lines[i]);
          if (cols.every((c) => !c)) continue;
          rowCount++;
          const idVal = (cols[idxId] || "").trim();
          if (!idVal) continue;
          const nis = idxNis >= 0 ? (cols[idxNis] || "").trim() : "";
          const nisn = idxNisn >= 0 ? (cols[idxNisn] || "").trim() : "";
          if (nis) entries[nis] = idVal;
          if (nisn) entries[nisn] = idVal;
          if (nis || nisn) {
            uniqueTokens.add(idVal);
            idCount++;
          }
        }
        filesProcessed++;
        fileSummaries.push({
          name: input.name,
          label: "CSV",
          studentCount: rowCount,
          idCount,
          status: idCount > 0 ? (idCount < rowCount ? "warning" : "ok") : "error",
          note: idCount === 0 ? "Tidak ada token ID Siswa terbaca." : undefined,
        });
        continue;
      }

      if (lower.endsWith(".xlsx")) {
        const zip = await new JSZip().loadAsync(input.buffer);
        const ssPath = "xl/sharedStrings.xml";
        const ssList = zip.file(ssPath)
          ? parseSharedStringsXml(await zip.file(ssPath).async("string"))
          : [];
        const sheetFiles = Object.keys(zip.files)
          .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
          .sort((a, b) => {
            const na = Number(a.match(/sheet(\d+)\.xml$/)?.[1] || 0);
            const nb = Number(b.match(/sheet(\d+)\.xml$/)?.[1] || 0);
            return na - nb;
          });
        if (sheetFiles.length === 0) {
          const msg = "Tidak ditemukan worksheet di dalam file .xlsx.";
          errors.push(`${input.name}: ${msg}`);
          fileSummaries.push({ name: input.name, label: "-", studentCount: 0, idCount: 0, status: "error", note: msg });
          continue;
        }
        // Baca sheet pertama (ID Siswa identik di seluruh sheet SUM/PH/SAS dalam 1 file)
        const xml: string = await zip.file(sheetFiles[0]).async("string");
        let fileLabel = input.name.replace(/\.xlsx$/i, "");
        let studentCount = 0;
        let foundInFile = 0;
        const rowRe = /<row\b[^>]*\br="(\d+)"[^>]*>[\s\S]*?<\/row>/g;
        let rm: RegExpExecArray | null;
        while ((rm = rowRe.exec(xml)) !== null) {
          const rowNum = Number(rm[1]);
          const rowXml = rm[0];
          const getCellStr = (col: string): string => {
            const cm = new RegExp(`<c\\b[^>]*\\br="${col}${rowNum}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`).exec(rowXml);
            return cm ? extractXmlCellPlainValue(cm[0], ssList) : "";
          };
          if (rowNum === 2) {
            const km = getCellStr("E").trim();
            if (km) fileLabel = km;
            continue;
          }
          if (rowNum < 7) continue;
          const rdmId = getCellStr("B").trim();
          const nis = getCellStr("C").trim();
          const nisn = getCellStr("D").trim();
          const nama = getCellStr("E").trim();
          if (!rdmId && !nis && !nisn && !nama) continue;
          studentCount++;
          if (!rdmId) continue;
          if (nis) entries[nis] = rdmId;
          if (nisn) entries[nisn] = rdmId;
          if (nis || nisn) {
            uniqueTokens.add(rdmId);
            foundInFile++;
          }
        }
        if (foundInFile === 0) {
          const msg = "Kolom B (ID Siswa) kosong — pastikan ini file template asli yang diunduh dari RDM.";
          errors.push(`${input.name}: ${msg}`);
          fileSummaries.push({
            name: input.name,
            label: fileLabel,
            studentCount,
            idCount: 0,
            status: "error",
            note: msg,
          });
        } else {
          filesProcessed++;
          fileSummaries.push({
            name: input.name,
            label: fileLabel,
            studentCount,
            idCount: foundInFile,
            status: foundInFile < studentCount ? "warning" : "ok",
            note: foundInFile < studentCount ? `${studentCount - foundInFile} baris belum memiliki ID Siswa.` : undefined,
          });
        }
        continue;
      }

      const msg = "Format tidak didukung (gunakan .xlsx, .csv, atau .json).";
      errors.push(`${input.name}: ${msg}`);
      fileSummaries.push({ name: input.name, label: "-", studentCount: 0, idCount: 0, status: "error", note: msg });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${input.name}: ${msg}`);
      fileSummaries.push({ name: input.name, label: "-", studentCount: 0, idCount: 0, status: "error", note: msg });
    }
  }

  return {
    entries,
    uniqueStudents: uniqueTokens.size,
    filesProcessed,
    fileSummaries,
    errors,
  };
}

export async function extractRdmIdsFromFiles(
  files: File[],
  madrasahId?: MadrasahId
): Promise<{
  entries: Record<string, string>;
  uniqueStudents: number;
  filesProcessed: number;
  fileSummaries: RdmIdFileSummary[];
  errors: string[];
}> {
  const inputs: Array<{ name: string; buffer: ArrayBuffer }> = [];
  for (const f of files) {
    inputs.push({ name: f.name, buffer: await f.arrayBuffer() });
  }
  const result = await extractRdmIdsFromBuffers(inputs);
  if (Object.keys(result.entries).length > 0) {
    saveCachedRdmIdEntries(result.entries, madrasahId);
  }
  return result;
}

async function triggerBytesDownload(bytes: Uint8Array, filename: string): Promise<void> {
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

// =====================================================================
// 1. TEMPLATE RDM RESMI: NILAI HARIAN / PH (15 SHEETS: PH 1 - PH 15)
// =====================================================================
export async function downloadTemplateRdmHarian(options: RdmTemplateOptions): Promise<void> {
  const wb = await buildRdmHarianWorkbook(options);
  const raw = await wb.xlsx.writeBuffer();
  const patched = await patchRdmWorkbookZip(raw, {
    hideMateriRows: false,
    maxRow: Math.max(107, 6 + options.dataNilai.length),
  });
  await triggerBytesDownload(
    patched,
    `Template_Nilai_Harian-${formatRdmKelas(options.kelas)}-${formatRdmFileMapel(options.namaMapel)}.xlsx`
  );
}

// =====================================================================
// 2. TEMPLATE RDM RESMI: NILAI SUMATIF (15 SHEETS: SUM 1 - SUM 15)
// =====================================================================
export async function downloadTemplateRdmSumatif(options: RdmTemplateOptions): Promise<void> {
  const wb = await buildRdmSumatifWorkbook(options);
  const raw = await wb.xlsx.writeBuffer();
  const patched = await patchRdmWorkbookZip(raw, {
    hideMateriRows: false,
    maxRow: Math.max(107, 6 + options.dataNilai.length),
  });
  await triggerBytesDownload(
    patched,
    `Template_Nilai_Sumatif-${formatRdmKelas(options.kelas)}-${formatRdmFileMapel(options.namaMapel)}.xlsx`
  );
}

// =====================================================================
// 3. TEMPLATE RDM RESMI: SUMATIF AKHIR SEMESTER (SHEET: SAS 1)
// =====================================================================
export async function downloadTemplateRdmPAS(options: RdmTemplateOptions): Promise<void> {
  const wb = await buildRdmSingleSheetWorkbook("SAS", options);
  const raw = await wb.xlsx.writeBuffer();
  const patched = await patchRdmWorkbookZip(raw, {
    hideMateriRows: true,
    maxRow: Math.max(107, 6 + options.dataNilai.length),
  });
  await triggerBytesDownload(
    patched,
    `Template_SAS-${formatRdmKelas(options.kelas)}-${formatRdmFileMapel(options.namaMapel)}.xlsx`
  );
}

// =====================================================================
// 4. TEMPLATE RDM RESMI: PENILAIAN TENGAH SEMESTER (SHEET: PTS 1)
// =====================================================================
export async function downloadTemplateRdmPTS(options: RdmTemplateOptions): Promise<void> {
  const wb = await buildRdmSingleSheetWorkbook("PTS", options);
  const raw = await wb.xlsx.writeBuffer();
  const patched = await patchRdmWorkbookZip(raw, {
    hideMateriRows: true,
    maxRow: Math.max(107, 6 + options.dataNilai.length),
  });
  await triggerBytesDownload(
    patched,
    `Template_PTS-${formatRdmKelas(options.kelas)}-${formatRdmFileMapel(options.namaMapel)}.xlsx`
  );
}

// =====================================================================
// 4A. REKAP 1 FILE MULTI-KOLOM LINGKUP MATERI + OLAHAN KKM STANDAR
// =====================================================================
async function buildRdmRekapLingkupMateriWorkbook(
  options: RdmSiapUnggahOptions
): Promise<ExcelJS.Workbook> {
  const ExcelJS = await loadExcelJS();
  const { kelas, namaMapel, semester, tahun, dataNilai: rawDataNilai, allSiswaMap = {}, applyKatrol = true, targetMax = 98 } = options;
  const dataNilai = sortByNamaSiswaAZ(rawDataNilai);
  const kkm = options.useStandardKkm === false ? resolveRdmKkm(options) : getStandardKKM(options.kodeMapel, namaMapel);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Rapor Nusa — Rekap Lingkup Materi RDM";
  if (applyKatrol) wb.subject = RDM_KATROL_MARKER;

  const ws = wb.addWorksheet(sanitizeSheetName(`Rekap_LM_${options.kodeMapel}`, "Rekap_LM"));
  const materiMap = extractFirstMateriMap(dataNilai);
  const semLabel = semester === "1" ? `Gasal ${tahun}` : `Genap ${tahun}`;

  const phFields: Array<keyof NilaiMapelItem> = [
    "nilai_harian_1",
    "nilai_harian_2",
    "nilai_harian_3",
    "nilai_harian_4",
    "nilai_harian_5",
    "nilai_harian_6",
  ];

  // Hitung kolom per PH dengan katrol proporsional KKM Standar bila diaktifkan
  const katrolCols: Array<Array<number | null>> = phFields.map((field) => {
    const raw = dataNilai.map((s) => toPositiveRdmScore(s[field]));
    return resolveBatchScores(raw, kkm, applyKatrol, targetMax);
  });
  const stsCol = resolveBatchScores(
    dataNilai.map((s) => toPositiveRdmScore(s.nilai_uts)),
    kkm,
    applyKatrol,
    targetMax
  );
  const sasCol = resolveBatchScores(
    dataNilai.map((s) => toPositiveRdmScore(s.nilai_uas)),
    kkm,
    applyKatrol,
    targetMax
  );
  const naCol = resolveBatchScores(
    dataNilai.map((s) => toPositiveRdmScore(s.nilai_akhir_murni ?? s.nilai_akhir)),
    kkm,
    applyKatrol,
    targetMax
  );

  // Tentukan slot PH aktif (punya materi atau nilai > 0); minimal tampilkan PH 1..4 atau yang aktif
  const activePhIndices: number[] = [];
  for (let i = 0; i < 6; i++) {
    const hasTitle = Boolean(cleanParsedMateri(materiMap[i + 1]));
    const hasScore = katrolCols[i].some((v) => v !== null && v > 0);
    if (hasTitle || hasScore) activePhIndices.push(i);
  }
  if (activePhIndices.length === 0) activePhIndices.push(0, 1, 2, 3);

  const totalCols = 4 + activePhIndices.length + 3; // No, NIS, NISN, Nama + LM... + STS + SAS + NA Olahan

  ws.mergeCells(1, 1, 1, totalCols);
  const c1 = ws.getCell(1, 1);
  c1.value = `REKAP NILAI LINGKUP MATERI SIAP RDM — ${namaMapel.toUpperCase()} (${kelas})`;
  c1.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  c1.fill = HEADER_FILL;
  c1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 26;

  ws.mergeCells(2, 1, 2, totalCols);
  const c2 = ws.getCell(2, 1);
  c2.value = `Semester: ${semLabel}  |  KKM Standar: ${kkm}  |  Mode: ${applyKatrol ? `Nilai Olahan (Katrol KKM ${kkm}–${targetMax})` : "Nilai Murni"}`;
  c2.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF14532D" } };
  c2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } };
  c2.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 20;

  const headers = [
    "No",
    "NIS",
    "NISN",
    "Nama Siswa",
    ...activePhIndices.map((idx) => {
      const mTitle = cleanParsedMateri(materiMap[idx + 1]);
      return mTitle ? `LM ${idx + 1}: ${mTitle}` : `LM ${idx + 1} (PH ${idx + 1})`;
    }),
    "STS / PTS",
    "SAS / PAS",
    "Nilai Akhir Olahan",
  ];
  const headerRow = ws.addRow(headers);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = BORDER_THIN;
  });

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 14;
  ws.getColumn(3).width = 16;
  ws.getColumn(4).width = 32;
  for (let c = 5; c <= totalCols; c++) {
    ws.getColumn(c).width = c === totalCols ? 16 : 18;
  }

  dataNilai.forEach((s, idx) => {
    const nisStr = String(s.nis ?? "");
    const nisnVal = allSiswaMap[nisStr] || s.nisn || "";
    const rowVals: Array<string | number> = [
      idx + 1,
      nisStr,
      nisnVal,
      escapeExcelFormula(String(s.nama_siswa || "").toUpperCase()),
      ...activePhIndices.map((phIdx) => katrolCols[phIdx][idx] ?? ""),
      stsCol[idx] ?? "",
      sasCol[idx] ?? "",
      naCol[idx] ?? "",
    ];
    const row = ws.addRow(rowVals);
    row.eachCell((cell, colNum) => {
      cell.border = BORDER_THIN;
      cell.font = { name: "Calibri", size: 10, bold: colNum === totalCols };
      cell.alignment = { horizontal: colNum === 4 ? "left" : "center", vertical: "middle" };
      if (colNum <= 4) cell.fill = LOCKED_FILL;
      if (colNum === totalCols) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
      }
    });
  });

  return wb;
}

// =====================================================================
// 4B. TEMPLATE RDM SIAP UNGGAH DENGAN KATROL OTOMATIS DI ATAS KKM
// =====================================================================
export async function buildRdmSiapUnggahWorkbook(
  options: RdmSiapUnggahOptions
): Promise<ExcelJS.Workbook> {
  const applyKatrol = options.applyKatrol !== false;
  const targetMax = options.targetMax ?? 98;
  const format = options.format ?? "sumatif";
  const stdKkm = options.useStandardKkm === false ? resolveRdmKkm(options) : getStandardKKM(options.kodeMapel, options.namaMapel);
  const normalizedOpts: RdmTemplateOptions = {
    ...options,
    kkm: stdKkm,
    applyKatrol,
    targetMax,
  };

  if (format === "rekap_lm") return buildRdmRekapLingkupMateriWorkbook({ ...options, kkm: stdKkm, applyKatrol, targetMax });
  if (format === "harian") return buildRdmHarianWorkbook(normalizedOpts);
  if (format === "sumatif") return buildRdmSumatifWorkbook(normalizedOpts);
  if (format === "pts") return buildRdmSingleSheetWorkbook("PTS", normalizedOpts);
  return buildRdmSingleSheetWorkbook("SAS", normalizedOpts);
}

export async function downloadTemplateRdmSiapUnggah(
  options: RdmSiapUnggahOptions
): Promise<void> {
  const format = options.format ?? "sumatif";
  const wb = await buildRdmSiapUnggahWorkbook(options);
  const rdmKelas = formatRdmKelas(options.kelas);
  const rdmMapel = formatRdmFileMapel(options.namaMapel);

  let fileName: string;
  if (format === "sumatif") {
    fileName = `Template_Nilai_Sumatif-${rdmKelas}-${rdmMapel}.xlsx`;
  } else if (format === "sas" || format === "pas") {
    fileName = `Template_SAS-${rdmKelas}-${rdmMapel}.xlsx`;
  } else if (format === "harian") {
    fileName = `Template_Nilai_Harian-${rdmKelas}-${rdmMapel}.xlsx`;
  } else if (format === "pts") {
    fileName = `Template_PTS-${rdmKelas}-${rdmMapel}.xlsx`;
  } else {
    const katrolTag = options.applyKatrol !== false ? "_Katrol_KKM" : "";
    fileName = `RDM_SiapUnggah_Rekap_LingkupMateri${katrolTag}_${cleanFilename(options.namaMapel)}_Kelas_${cleanFilename(options.kelas)}.xlsx`;
  }

  if (format === "rekap_lm") {
    await triggerDownload(wb, fileName);
    return;
  }

  const raw = await wb.xlsx.writeBuffer();
  const patched = await patchRdmWorkbookZip(raw, {
    hideMateriRows: format === "sas" || format === "pas" || format === "pts",
    maxRow: Math.max(107, 6 + options.dataNilai.length),
  });
  await triggerBytesDownload(patched, fileName);
}

export async function downloadExcelMapel(
  kelas: string,
  kodeMapel: string,
  namaMapel: string,
  data: NilaiMapelItem[],
  options?: { includeExistingScores?: boolean }
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sanitizeSheetName(`Nilai_${kodeMapel}`, "Nilai_Mapel"));

  const includeScores = Boolean(options?.includeExistingScores);

  ws.getColumn(1).width = 16;  // NIS
  ws.getColumn(2).width = 32;  // Nama Siswa
  ws.getColumn(3).width = 12;  // Harian 1
  ws.getColumn(4).width = 12;  // Harian 2
  ws.getColumn(5).width = 12;  // Harian 3
  ws.getColumn(6).width = 12;  // Harian 4
  ws.getColumn(7).width = 12;  // Harian 5
  ws.getColumn(8).width = 12;  // Harian 6
  ws.getColumn(9).width = 12;  // STS (UTS)
  ws.getColumn(10).width = 12; // SAS (UAS)
  ws.getColumn(11).width = 32; // Catatan Mapel

  const materiMap = extractFirstMateriMap(data);

  // Baris 1: Header Judul Materi (PH 1 - PH 6)
  const row1 = ws.addRow([
    "JANGAN UBAH NIS & NAMA",
    "",
    "Materi 1",
    "Materi 2",
    "Materi 3",
    "Materi 4",
    "Materi 5",
    "Materi 6",
    "",
    "",
    "",
  ]);
  row1.getCell(1).font = { bold: true, color: { argb: "FFDC2626" } };
  for (let c = 3; c <= 8; c++) {
    row1.getCell(c).font = { bold: true };
  }

  // Baris 2: Input Judul Materi
  const row2 = ws.addRow([
    "",
    "",
    materiMap[1],
    materiMap[2],
    materiMap[3],
    materiMap[4],
    materiMap[5],
    materiMap[6],
    "",
    "",
    "",
  ]);
  for (let c = 3; c <= 8; c++) {
    row2.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF08A" } }; // yellow highlight
    row2.getCell(c).font = { bold: true, color: { argb: "FF854D0E" } };
  }

  // Baris 3: Header Kolom Nilai
  const row3 = ws.addRow([
    "NIS",
    "Nama Siswa",
    "Harian 1",
    "Harian 2",
    "Harian 3",
    "Harian 4",
    "Harian 5",
    "Harian 6",
    "STS (UTS)",
    "SAS (UAS)",
    "Catatan Mapel",
  ]);
  row3.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  // Baris 4+: Data Siswa
  sortByNamaSiswaAZ(data).forEach((s) => {
    const r = ws.addRow([
      s.nis,
      s.nama_siswa,
      includeScores ? (s.nilai_harian_1 || "") : "",
      includeScores ? (s.nilai_harian_2 || "") : "",
      includeScores ? (s.nilai_harian_3 || "") : "",
      includeScores ? (s.nilai_harian_4 || "") : "",
      includeScores ? (s.nilai_harian_5 || "") : "",
      includeScores ? (s.nilai_harian_6 || "") : "",
      includeScores ? (s.nilai_uts || "") : "",
      includeScores ? (s.nilai_uas || "") : "",
      includeScores ? (s.catatan_mapel || "") : "",
    ]);

    r.getCell(1).fill = LOCKED_FILL;
    r.getCell(1).font = LOCKED_FONT;
    r.getCell(1).alignment = { horizontal: "center" };

    r.getCell(2).fill = LOCKED_FILL;
    r.getCell(2).font = LOCKED_FONT;

    for (let i = 3; i <= 10; i++) {
      r.getCell(i).alignment = { horizontal: "center" };
    }
  });

  const prefix = includeScores ? "Template_Berisi_Nilai" : "Template_Kosong";
  await triggerDownload(wb, `${prefix}_${cleanFilename(namaMapel)}_Kelas_${cleanFilename(kelas)}.xlsx`);
}

// =====================================================================
// 2B. TEMPLATE TERINTEGRASI (ALL-IN-ONE: HARIAN 1-6, SELF REPORT, STS, SAS)
// =====================================================================
export async function downloadTemplateTerintegrasi(
  kelas: string,
  kodeMapel: string,
  namaMapel: string,
  data: NilaiMapelItem[],
  options?: { includeExistingScores?: boolean }
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sanitizeSheetName(`Terintegrasi_${kodeMapel}`, "Terintegrasi"));

  const includeScores = Boolean(options?.includeExistingScores);

  ws.getColumn(1).width = 16;  // A: NIS
  ws.getColumn(2).width = 30;  // B: Nama Siswa
  ws.getColumn(3).width = 11;  // C: PH 1
  ws.getColumn(4).width = 24;  // D: Self Report 1
  ws.getColumn(5).width = 11;  // E: PH 2
  ws.getColumn(6).width = 24;  // F: Self Report 2
  ws.getColumn(7).width = 11;  // G: PH 3
  ws.getColumn(8).width = 24;  // H: Self Report 3
  ws.getColumn(9).width = 11;  // I: PH 4
  ws.getColumn(10).width = 24; // J: Self Report 4
  ws.getColumn(11).width = 11; // K: PH 5
  ws.getColumn(12).width = 24; // L: Self Report 5
  ws.getColumn(13).width = 11; // M: PH 6
  ws.getColumn(14).width = 24; // N: Self Report 6
  ws.getColumn(15).width = 12; // O: STS (UTS)
  ws.getColumn(16).width = 12; // P: SAS (UAS)
  ws.getColumn(17).width = 32; // Q: Catatan Mapel

  const materiMap = extractFirstMateriMap(data);

  // Baris 1: Peringatan & Judul Materi (PH 1 - PH 6)
  const row1 = ws.addRow([
    "JANGAN UBAH NIS & NAMA", "",
    "Materi 1", "",
    "Materi 2", "",
    "Materi 3", "",
    "Materi 4", "",
    "Materi 5", "",
    "Materi 6", "",
    "", "", ""
  ]);
  row1.getCell(1).font = { bold: true, color: { argb: "FFDC2626" } };
  [3, 5, 7, 9, 11, 13].forEach(c => {
    row1.getCell(c).font = { bold: true };
  });

  // Baris 2: Input Judul Materi (biarkan kosong jika belum diisi, JANGAN sisipkan placeholder "Materi PH 1..6")
  const row2 = ws.addRow([
    "", "",
    cleanParsedMateri(materiMap[1]), "",
    cleanParsedMateri(materiMap[2]), "",
    cleanParsedMateri(materiMap[3]), "",
    cleanParsedMateri(materiMap[4]), "",
    cleanParsedMateri(materiMap[5]), "",
    cleanParsedMateri(materiMap[6]), "",
    "", "", ""
  ]);
  [3, 5, 7, 9, 11, 13].forEach(c => {
    row2.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF08A" } };
    row2.getCell(c).font = { bold: true, color: { argb: "FF854D0E" } };
  });

  // Baris 3: Header Kolom Nilai & Self Report
  const row3 = ws.addRow([
    "NIS", "Nama Siswa",
    "Harian 1", "Self Report 1",
    "Harian 2", "Self Report 2",
    "Harian 3", "Self Report 3",
    "Harian 4", "Self Report 4",
    "Harian 5", "Self Report 5",
    "Harian 6", "Self Report 6",
    "STS (UTS)", "SAS (UAS)", "Catatan Mapel"
  ]);
  row3.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  // Baris 4+: Data Siswa
  sortByNamaSiswaAZ(data).forEach((s) => {
    const r = ws.addRow([
      s.nis,
      s.nama_siswa,
      includeScores ? (s.nilai_harian_1 || "") : "",
      includeScores ? (s.self_report_1 || "") : "",
      includeScores ? (s.nilai_harian_2 || "") : "",
      includeScores ? (s.self_report_2 || "") : "",
      includeScores ? (s.nilai_harian_3 || "") : "",
      includeScores ? (s.self_report_3 || "") : "",
      includeScores ? (s.nilai_harian_4 || "") : "",
      includeScores ? (s.self_report_4 || "") : "",
      includeScores ? (s.nilai_harian_5 || "") : "",
      includeScores ? (s.self_report_5 || "") : "",
      includeScores ? (s.nilai_harian_6 || "") : "",
      includeScores ? (s.self_report_6 || "") : "",
      includeScores ? (s.nilai_uts || "") : "",
      includeScores ? (s.nilai_uas || "") : "",
      includeScores ? (s.catatan_mapel || "") : "",
    ]);

    r.getCell(1).fill = LOCKED_FILL;
    r.getCell(1).font = LOCKED_FONT;
    r.getCell(1).alignment = { horizontal: "center" };

    r.getCell(2).fill = LOCKED_FILL;
    r.getCell(2).font = LOCKED_FONT;

    [3, 5, 7, 9, 11, 13, 15, 16].forEach(col => {
      r.getCell(col).alignment = { horizontal: "center" };
    });
  });

  const prefix = includeScores ? "Template_Terintegrasi_Isi" : "Template_Terintegrasi_Kosong";
  await triggerDownload(wb, `${prefix}_${cleanFilename(namaMapel)}_Kelas_${cleanFilename(kelas)}.xlsx`);
}

export async function downloadExcelEkskul(
  kelas: string,
  namaEkskul: string,
  data: NilaiEkskulItem[]
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sanitizeSheetName(`Ekskul_${namaEkskul}`, "Nilai_Ekskul"));

  ws.getColumn(1).width = 16;
  ws.getColumn(2).width = 32;
  ws.getColumn(3).width = 20;
  ws.getColumn(4).width = 40;

  const header = ws.addRow(["NIS", "Nama Siswa", "Predikat (Sangat Baik/Baik/Cukup/Kurang)", "Keterangan Capaian"]);
  header.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  sortByNamaSiswaAZ(data).forEach((s) => {
    const r = ws.addRow([s.nis, s.nama_siswa, s.predikat || "Baik", s.keterangan || ""]);
    r.getCell(1).fill = LOCKED_FILL;
    r.getCell(1).font = LOCKED_FONT;
    r.getCell(1).alignment = { horizontal: "center" };
    r.getCell(2).fill = LOCKED_FILL;
    r.getCell(2).font = LOCKED_FONT;
    r.getCell(3).alignment = { horizontal: "center" };
  });

  await triggerDownload(wb, `Template_Ekskul_${cleanFilename(namaEkskul)}_Kelas_${cleanFilename(kelas)}.xlsx`);
}

export async function downloadExcelWali(
  kelas: string,
  data: RaporWaliItem[]
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sanitizeSheetName(`Rapor_Wali_${kelas}`, "Rapor_Wali"));

  ws.getColumn(1).width = 16;
  ws.getColumn(2).width = 32;
  ws.getColumn(3).width = 12;
  ws.getColumn(4).width = 12;
  ws.getColumn(5).width = 12;
  ws.getColumn(6).width = 40;
  ws.getColumn(7).width = 20;

  const header = ws.addRow(["NIS", "Nama Siswa", "Sakit", "Izin", "Alpha", "Catatan Wali Kelas", "Keputusan (Naik Kelas / Lulus / -)"]);
  header.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  sortByNamaSiswaAZ(data).forEach((s) => {
    const r = ws.addRow([
      s.nis,
      s.nama_siswa,
      s.sakit || 0,
      s.izin || 0,
      s.tanpa_keterangan || 0,
      s.catatan_wali || "",
      s.keputusan || "-",
    ]);
    r.getCell(1).fill = LOCKED_FILL;
    r.getCell(1).font = LOCKED_FONT;
    r.getCell(1).alignment = { horizontal: "center" };
    r.getCell(2).fill = LOCKED_FILL;
    r.getCell(2).font = LOCKED_FONT;
    r.getCell(3).alignment = { horizontal: "center" };
    r.getCell(4).alignment = { horizontal: "center" };
    r.getCell(5).alignment = { horizontal: "center" };
    r.getCell(7).alignment = { horizontal: "center" };
  });

  await triggerDownload(wb, `Template_RaporWali_Kelas_${cleanFilename(kelas)}.xlsx`);
}

async function triggerDownload(wb: ExcelJS.Workbook, filename: string): Promise<void> {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

// =====================================================================
// 5. PARSE EXCEL UPLOAD (CERDAS: MENDUKUNG TEMPLATE RDM MAUPUN STANDAR)
// =====================================================================
export async function parseExcelUpload(
  file: File,
  tipe: "mapel" | "ekskul" | "wali",
  madrasahId?: MadrasahId
): Promise<{
  materis?: string[];
  dataMapel?: Partial<NilaiMapelItem>[];
  dataEkskul?: Partial<NilaiEkskulItem>[];
  dataWali?: Partial<RaporWaliItem>[];
  discoveredRdmIds?: Record<string, string>;
  warnings?: string[];
}> {
  const ExcelJS = await loadExcelJS();
  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);

  const warnings: string[] = [];

  if (tipe === "mapel") {
    // Cegah re-impor file RDM hasil katrol kembali ke nilai murni (penyebab nilai SAS asli tertimpa 98)
    if (String(wb.subject || "").includes(RDM_KATROL_MARKER)) {
      throw new Error(
        "File ini adalah hasil ekspor RDM Katrol (Nilai Olahan untuk diunggah ke aplikasi RDM Kemenag), bukan template input nilai murni. Gunakan Template Nilai Standar/Terintegrasi atau file nilai murni agar nilai asli tidak tertimpa nilai katrol."
      );
    }

    const sheetNames = wb.worksheets.map(w => w.name.toUpperCase().trim());

    // Cek apakah ini template RDM Multi-Sheet (PH 1..15, SUM 1..15, SAS 1/PAS, PTS 1/STS)
    const isRdmPH = sheetNames.some(s => /^PH\s*\d+$/.test(s));
    const isRdmSUM = sheetNames.some(s => /^SUM\s*\d+$/.test(s));
    const isRdmPAS = sheetNames.some(s => /^(PAS|SAS)(\s*\d+)?$/.test(s));
    const isRdmPTS = sheetNames.some(s => /^(PTS|STS)(\s*\d+)?$/.test(s));

    if (isRdmPH || isRdmSUM || isRdmPAS || isRdmPTS) {
      const materis: string[] = ["", "", "", "", "", ""];
      const studentMap = new Map<string, Partial<NilaiMapelItem>>();
      const discoveredRdmIds: Record<string, string> = {};

      const captureRdmId = (row: ExcelJS.Row, nis: string) => {
        const rdmId = String(extractExcelCellValue(row.getCell(2).value) ?? "").trim();
        const nisn = String(extractExcelCellValue(row.getCell(4).value) ?? "").trim();
        if (rdmId) {
          if (nis) discoveredRdmIds[nis] = rdmId;
          if (nisn) discoveredRdmIds[nisn] = rdmId;
        }
      };

      const upsertStudent = (nis: string, nama: string): Partial<NilaiMapelItem> => {
        const mapKey = nis || `__nama__${normalizeStudentName(nama)}`;
        if (!studentMap.has(mapKey)) {
          studentMap.set(mapKey, { nis, nama_siswa: nama });
        }
        const item = studentMap.get(mapKey)!;
        if (nama && !item.nama_siswa) item.nama_siswa = nama;
        if (nis && !item.nis) item.nis = nis;
        return item;
      };

      if (isRdmPH || isRdmSUM) {
        const prefix = isRdmPH ? "PH" : "SUM";
        const maxSheet = 15;

        for (let i = 1; i <= 6; i++) {
          const ws = findWorksheetCaseInsensitive(wb, [`${prefix} ${i}`, `${prefix}${i}`]);
          if (!ws) continue;

          // Format resmi RDM menaruh Materi di B3 (merged B3:F4); dukung juga C4/D4 legacy
          const rawB3 = extractExcelCellValue(ws.getCell("B3").value);
          const rawC4 = extractExcelCellValue(ws.getCell("C4").value);
          const rawD4 = extractExcelCellValue(ws.getCell("D4").value);
          const mVal = cleanParsedMateri(rawB3 ?? rawC4 ?? rawD4);
          if (mVal) materis[i - 1] = mVal;

          ws.eachRow((row, rowNum) => {
            if (rowNum >= 7) {
              const nis = String(extractExcelCellValue(row.getCell(3).value) ?? "").trim();
              const nama = String(extractExcelCellValue(row.getCell(5).value) ?? "").trim();
              const rawVal = extractExcelCellValue(row.getCell(6).value);
              if (!nis && !nama) return;
              captureRdmId(row, nis);

              const item = upsertStudent(nis, nama);
              if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== "") {
                if (i === 1) item.nilai_harian_1 = rawVal as any;
                else if (i === 2) item.nilai_harian_2 = rawVal as any;
                else if (i === 3) item.nilai_harian_3 = rawVal as any;
                else if (i === 4) item.nilai_harian_4 = rawVal as any;
                else if (i === 5) item.nilai_harian_5 = rawVal as any;
                else if (i === 6) item.nilai_harian_6 = rawVal as any;
              }
            }
          });
        }

        const extraFilledSheets: string[] = [];
        for (let i = 7; i <= maxSheet; i++) {
          const ws = findWorksheetCaseInsensitive(wb, [`${prefix} ${i}`, `${prefix}${i}`]);
          if (!ws) continue;
          let hasExtraVal = false;
          ws.eachRow((row, rowNum) => {
            if (rowNum >= 7 && !hasExtraVal) {
              const v = extractExcelCellValue(row.getCell(6).value);
              if (v !== null && v !== undefined && String(v).trim() !== "") {
                hasExtraVal = true;
              }
            }
          });
          if (hasExtraVal) extraFilledSheets.push(`${prefix} ${i}`);
        }
        if (extraFilledSheets.length > 0) {
          warnings.push(
            `Sheet tambahan (${extraFilledSheets.join(", ")}) berisi nilai, namun sistem saat ini hanya mengimpor ${prefix} 1 sampai ${prefix} 6 (6 lingkup materi formatif).`
          );
        }
      }

      // Gabungkan juga sheet SAS 1/PAS dan PTS 1/STS bila ada dalam workbook yang sama
      if (isRdmPAS) {
        const ws = findWorksheetCaseInsensitive(wb, ["SAS 1", "SAS1", "SAS", "PAS", "PAS 1"]);
        ws?.eachRow((row, rowNum) => {
          if (rowNum >= 7) {
            const nis = String(extractExcelCellValue(row.getCell(3).value) ?? "").trim();
            const nama = String(extractExcelCellValue(row.getCell(5).value) ?? "").trim();
            const rawVal = extractExcelCellValue(row.getCell(6).value);
            if (!nis && !nama) return;
            captureRdmId(row, nis);
            const item = upsertStudent(nis, nama);
            if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== "") {
              item.nilai_uas = rawVal as any;
            }
          }
        });
      }

      if (isRdmPTS) {
        const ws = findWorksheetCaseInsensitive(wb, ["PTS 1", "PTS1", "PTS", "STS", "STS 1"]);
        ws?.eachRow((row, rowNum) => {
          if (rowNum >= 7) {
            const nis = String(extractExcelCellValue(row.getCell(3).value) ?? "").trim();
            const nama = String(extractExcelCellValue(row.getCell(5).value) ?? "").trim();
            const rawVal = extractExcelCellValue(row.getCell(6).value);
            if (!nis && !nama) return;
            captureRdmId(row, nis);
            const item = upsertStudent(nis, nama);
            if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== "") {
              item.nilai_uts = rawVal as any;
            }
          }
        });
      }

      saveCachedRdmIdEntries(discoveredRdmIds, madrasahId);

      if (isRdmPH || isRdmSUM) {
        studentMap.forEach((item) => {
          if (materis[0]) item.materi_1 = materis[0];
          if (materis[1]) item.materi_2 = materis[1];
          if (materis[2]) item.materi_3 = materis[2];
          if (materis[3]) item.materi_4 = materis[3];
          if (materis[4]) item.materi_5 = materis[4];
          if (materis[5]) item.materi_6 = materis[5];
        });
      }

      return {
        ...(isRdmPH || isRdmSUM ? { materis } : {}),
        dataMapel: Array.from(studentMap.values()),
        ...(Object.keys(discoveredRdmIds).length > 0 ? { discoveredRdmIds } : {}),
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    }

    // Format Default / Standar Single Worksheet (Mendukung Template 6-PH & Legacy 4-PH, Standar & Terintegrasi)
    const ws = wb.worksheets[0];
    if (!ws) return { dataMapel: [] };

    const row3 = ws.getRow(3);
    const headerCols = Array.from({ length: 18 }, (_, i) =>
      String(extractExcelCellValue(row3.getCell(i + 1).value) ?? "").toLowerCase().trim()
    );
    const isIntegrated = headerCols.some(h => h.includes("self report"));
    const hasPh56 = headerCols.some(
      h =>
        h.includes("harian 5") ||
        h.includes("ph 5") ||
        h.includes("harian 6") ||
        h.includes("ph 6")
    );

    const row2 = ws.getRow(2);
    const m1 = cleanParsedMateri(extractExcelCellValue(row2.getCell(3).value));
    const m2 = cleanParsedMateri(extractExcelCellValue(row2.getCell(isIntegrated ? 5 : 4).value));
    const m3 = cleanParsedMateri(extractExcelCellValue(row2.getCell(isIntegrated ? 7 : 5).value));
    const m4 = cleanParsedMateri(extractExcelCellValue(row2.getCell(isIntegrated ? 9 : 6).value));
    const m5 = hasPh56
      ? cleanParsedMateri(extractExcelCellValue(row2.getCell(isIntegrated ? 11 : 7).value))
      : "";
    const m6 = hasPh56
      ? cleanParsedMateri(extractExcelCellValue(row2.getCell(isIntegrated ? 13 : 8).value))
      : "";

    const dataMapel: Partial<NilaiMapelItem>[] = [];

    ws.eachRow((row, rowNum) => {
      if (rowNum >= 4) {
        const nis = String(extractExcelCellValue(row.getCell(1).value) ?? "").trim();
        const nama = String(extractExcelCellValue(row.getCell(2).value) ?? "").trim();
        if (!nis && !nama) return;

        let rawH1: any, rawSR1: any, rawH2: any, rawSR2: any, rawH3: any, rawSR3: any, rawH4: any, rawSR4: any, rawH5: any, rawSR5: any, rawH6: any, rawSR6: any, rawUts: any, rawUas: any, rawCat: any;

        if (isIntegrated && hasPh56) {
          // Template Terintegrasi 6-PH (17 kolom)
          rawH1 = extractExcelCellValue(row.getCell(3).value);
          rawSR1 = extractExcelCellValue(row.getCell(4).value);
          rawH2 = extractExcelCellValue(row.getCell(5).value);
          rawSR2 = extractExcelCellValue(row.getCell(6).value);
          rawH3 = extractExcelCellValue(row.getCell(7).value);
          rawSR3 = extractExcelCellValue(row.getCell(8).value);
          rawH4 = extractExcelCellValue(row.getCell(9).value);
          rawSR4 = extractExcelCellValue(row.getCell(10).value);
          rawH5 = extractExcelCellValue(row.getCell(11).value);
          rawSR5 = extractExcelCellValue(row.getCell(12).value);
          rawH6 = extractExcelCellValue(row.getCell(13).value);
          rawSR6 = extractExcelCellValue(row.getCell(14).value);
          rawUts = extractExcelCellValue(row.getCell(15).value);
          rawUas = extractExcelCellValue(row.getCell(16).value);
          rawCat = extractExcelCellValue(row.getCell(17).value);
        } else if (isIntegrated) {
          // Template Terintegrasi Legacy 4-PH (13 kolom)
          rawH1 = extractExcelCellValue(row.getCell(3).value);
          rawSR1 = extractExcelCellValue(row.getCell(4).value);
          rawH2 = extractExcelCellValue(row.getCell(5).value);
          rawSR2 = extractExcelCellValue(row.getCell(6).value);
          rawH3 = extractExcelCellValue(row.getCell(7).value);
          rawSR3 = extractExcelCellValue(row.getCell(8).value);
          rawH4 = extractExcelCellValue(row.getCell(9).value);
          rawSR4 = extractExcelCellValue(row.getCell(10).value);
          rawUts = extractExcelCellValue(row.getCell(11).value);
          rawUas = extractExcelCellValue(row.getCell(12).value);
          rawCat = extractExcelCellValue(row.getCell(13).value);
        } else if (hasPh56) {
          // Template Standar 6-PH (11 kolom)
          rawH1 = extractExcelCellValue(row.getCell(3).value);
          rawH2 = extractExcelCellValue(row.getCell(4).value);
          rawH3 = extractExcelCellValue(row.getCell(5).value);
          rawH4 = extractExcelCellValue(row.getCell(6).value);
          rawH5 = extractExcelCellValue(row.getCell(7).value);
          rawH6 = extractExcelCellValue(row.getCell(8).value);
          rawUts = extractExcelCellValue(row.getCell(9).value);
          rawUas = extractExcelCellValue(row.getCell(10).value);
          rawCat = extractExcelCellValue(row.getCell(11).value);
        } else {
          // Template Standar Legacy 4-PH (9 kolom)
          rawH1 = extractExcelCellValue(row.getCell(3).value);
          rawH2 = extractExcelCellValue(row.getCell(4).value);
          rawH3 = extractExcelCellValue(row.getCell(5).value);
          rawH4 = extractExcelCellValue(row.getCell(6).value);
          rawUts = extractExcelCellValue(row.getCell(7).value);
          rawUas = extractExcelCellValue(row.getCell(8).value);
          rawCat = extractExcelCellValue(row.getCell(9).value);
        }

        const rowItem: any = {
          nis,
          nama_siswa: nama,
          materi_1: m1,
          materi_2: m2,
          materi_3: m3,
          materi_4: m4,
        };
        if (m5) rowItem.materi_5 = m5;
        if (m6) rowItem.materi_6 = m6;

        if (rawH1 !== null && rawH1 !== undefined && String(rawH1).trim() !== "") rowItem.nilai_harian_1 = rawH1;
        if (rawSR1 !== null && rawSR1 !== undefined && String(rawSR1).trim() !== "") rowItem.self_report_1 = String(rawSR1).trim();
        if (rawH2 !== null && rawH2 !== undefined && String(rawH2).trim() !== "") rowItem.nilai_harian_2 = rawH2;
        if (rawSR2 !== null && rawSR2 !== undefined && String(rawSR2).trim() !== "") rowItem.self_report_2 = String(rawSR2).trim();
        if (rawH3 !== null && rawH3 !== undefined && String(rawH3).trim() !== "") rowItem.nilai_harian_3 = rawH3;
        if (rawSR3 !== null && rawSR3 !== undefined && String(rawSR3).trim() !== "") rowItem.self_report_3 = String(rawSR3).trim();
        if (rawH4 !== null && rawH4 !== undefined && String(rawH4).trim() !== "") rowItem.nilai_harian_4 = rawH4;
        if (rawSR4 !== null && rawSR4 !== undefined && String(rawSR4).trim() !== "") rowItem.self_report_4 = String(rawSR4).trim();
        if (rawH5 !== null && rawH5 !== undefined && String(rawH5).trim() !== "") rowItem.nilai_harian_5 = rawH5;
        if (rawSR5 !== null && rawSR5 !== undefined && String(rawSR5).trim() !== "") rowItem.self_report_5 = String(rawSR5).trim();
        if (rawH6 !== null && rawH6 !== undefined && String(rawH6).trim() !== "") rowItem.nilai_harian_6 = rawH6;
        if (rawSR6 !== null && rawSR6 !== undefined && String(rawSR6).trim() !== "") rowItem.self_report_6 = String(rawSR6).trim();
        if (rawUts !== null && rawUts !== undefined && String(rawUts).trim() !== "") rowItem.nilai_uts = rawUts;
        if (rawUas !== null && rawUas !== undefined && String(rawUas).trim() !== "") rowItem.nilai_uas = rawUas;
        if (rawCat !== null && rawCat !== undefined && String(rawCat).trim() !== "") rowItem.catatan_mapel = String(rawCat).trim();

        dataMapel.push(rowItem);
      }
    });

    return { materis: [m1, m2, m3, m4, m5, m6], dataMapel };
  } else if (tipe === "ekskul") {
    const ws = wb.worksheets[0];
    if (!ws) return { dataEkskul: [] };
    const dataEkskul: Partial<NilaiEkskulItem>[] = [];

    ws.eachRow((row, rowNum) => {
      if (rowNum >= 2) {
        const nis = String(extractExcelCellValue(row.getCell(1).value) ?? "").trim();
        const nama = String(extractExcelCellValue(row.getCell(2).value) ?? "").trim();
        const pred = normalizeEkskulPredikat(row.getCell(3).value);
        const ket = String(extractExcelCellValue(row.getCell(4).value) ?? "").trim();
        if (!nis) return;

        dataEkskul.push({
          nis,
          nama_siswa: nama,
          predikat: pred,
          keterangan: ket,
          checked: true,
        });
      }
    });

    return { dataEkskul };
  } else {
    const ws = wb.worksheets[0];
    if (!ws) return { dataWali: [] };
    const dataWali: Partial<RaporWaliItem>[] = [];

    ws.eachRow((row, rowNum) => {
      if (rowNum >= 2) {
        const nis = String(extractExcelCellValue(row.getCell(1).value) ?? "").trim();
        const nama = String(extractExcelCellValue(row.getCell(2).value) ?? "").trim();
        if (!nis) return;

        const sakitVal = Number(extractExcelCellValue(row.getCell(3).value));
        const izinVal = Number(extractExcelCellValue(row.getCell(4).value));
        const alphaVal = Number(extractExcelCellValue(row.getCell(5).value));

        dataWali.push({
          nis,
          nama_siswa: nama,
          sakit: Number.isFinite(sakitVal) && sakitVal >= 0 ? Math.round(sakitVal) : 0,
          izin: Number.isFinite(izinVal) && izinVal >= 0 ? Math.round(izinVal) : 0,
          tanpa_keterangan: Number.isFinite(alphaVal) && alphaVal >= 0 ? Math.round(alphaVal) : 0,
          catatan_wali: String(extractExcelCellValue(row.getCell(6).value) ?? "").trim(),
          keputusan: String(extractExcelCellValue(row.getCell(7).value) ?? "-").trim() as any,
        });
      }
    });

    return { dataWali };
  }
}

// =====================================================================
// 7. UNDUH MASSAL SELURUH LEGER NILAI (MULTI-SHEET PER KELAS .XLSX)
// =====================================================================
export async function downloadBulkLeggerExcel(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  classes: string[],
  config: SchoolConfig
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = "Rapor Madrasah Digital";
  wb.created = new Date();

  const semLabel = semester === "1" ? "Gasal" : "Genap";
  const cleanTahun = tahun.replace("/", "-");

  for (const kelas of classes) {
    const leggerData = getLeggerDataByKelas(madrasahId, tahun, semester, kelas);
    if (!leggerData.siswa || leggerData.siswa.length === 0) continue;

    // Excel worksheet name max 31 chars
    const sheetName = sanitizeSheetName(`Kelas ${kelas}`, "Kelas");
    const ws = wb.addWorksheet(sheetName, {
      views: [{ showGridLines: true }],
    });

    // 1. Title Block
    ws.addRow([`LEGER HASIL BELAJAR PESERTA DIDIK - ${config.nama_madrasah}`]);
    ws.addRow([`Jenjang: ${config.jenjang} | Semester: ${semLabel} | Tahun Pelajaran: ${tahun}`]);
    ws.addRow([`Kelas: ${kelas} | Total Siswa: ${leggerData.siswa.length} | Titimangsa: ${config.kota_tanggal || "Blitar"}, ${config.tanggal_rapor || "24 Oktober 2026"}`]);
    ws.addRow([]); // Blank line

    ws.getRow(1).font = { bold: true, size: 13, color: { argb: "FF064E3B" } };
    ws.getRow(2).font = { bold: true, size: 10, color: { argb: "FF374151" } };
    ws.getRow(3).font = { size: 9, italic: true, color: { argb: "FF4B5563" } };

    // 2. Table Header
    const row5Values = ["No", "NIS", "NISN", "Nama Siswa", "L/P"];
    const row6Values = ["", "", "", "", ""];

    leggerData.mapel.forEach(m => {
      row5Values.push(m.nama_mapel, "", "", "");
      row6Values.push("LM", "STS", "SAS", "NA");
    });

    row5Values.push("Total", "Rata-Rata", "Ranking", "Presensi", "", "", "Catatan Wali Kelas");
    row6Values.push("", "", "", "S", "I", "A", "");

    const headerRow1 = ws.addRow(row5Values);
    const headerRow2 = ws.addRow(row6Values);

    headerRow1.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
    headerRow2.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };

    headerRow1.eachCell(cell => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF15803D" },
      };
      cell.border = BORDER_THIN;
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    });

    headerRow2.eachCell(cell => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF166534" },
      };
      cell.border = BORDER_THIN;
      cell.alignment = { vertical: "middle", horizontal: "center" };
    });

    // Merge multi-column cells in header
    ws.mergeCells(5, 1, 6, 1);
    ws.mergeCells(5, 2, 6, 2);
    ws.mergeCells(5, 3, 6, 3);
    ws.mergeCells(5, 4, 6, 4);
    ws.mergeCells(5, 5, 6, 5);

    let colIdx = 6;
    leggerData.mapel.forEach(() => {
      ws.mergeCells(5, colIdx, 5, colIdx + 3);
      colIdx += 4;
    });

    ws.mergeCells(5, colIdx, 6, colIdx);     // Total
    ws.mergeCells(5, colIdx + 1, 6, colIdx + 1); // Rata-Rata
    ws.mergeCells(5, colIdx + 2, 6, colIdx + 2); // Ranking
    ws.mergeCells(5, colIdx + 3, 5, colIdx + 5); // Ketidakhadiran (S, I, A)
    ws.mergeCells(5, colIdx + 6, 6, colIdx + 6); // Catatan Wali

    // 3. Data Rows
    sortByNamaSiswaAZ(leggerData.siswa).forEach((s, idx) => {
      const dataRowValues: any[] = [
        idx + 1,
        s.nis,
        s.nisn || "-",
        s.nama,
        s.jenis_kelamin || "L",
      ];

      leggerData.mapel.forEach(m => {
        const det = s.mapelDetails[m.kode_mapel];
        const score = (s.scores[m.kode_mapel] || 0) > 0 ? s.scores[m.kode_mapel] : "-";
        const lm = (det?.lm || 0) > 0 ? det.lm : "-";
        const sts = (det?.sts || 0) > 0 ? det.sts : "-";
        const sas = (det?.sas || 0) > 0 ? det.sas : "-";
        dataRowValues.push(lm, sts, sas, score);
      });

      dataRowValues.push(
        s.totalScore ?? 0,
        s.averageScore ?? 0,
        s.ranking && s.ranking >= 1 && s.ranking <= 10 ? s.ranking : "-",
        s.sakit || 0,
        s.izin || 0,
        s.alpha || 0,
        s.catatan || "-"
      );

      const dRow = ws.addRow(dataRowValues);
      dRow.font = { size: 9 };

      const isEven = idx % 2 === 0;
      dRow.eachCell((cell, colNumber) => {
        cell.border = BORDER_THIN;
        cell.alignment = {
          vertical: "middle",
          horizontal: colNumber === 4 || colNumber === dRow.cellCount ? "left" : "center",
        };
        if (!isEven) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF9FAFB" },
          };
        }
      });
    });

    // Set column widths
    ws.columns.forEach((col, i) => {
      if (i === 3) col.width = 28; // Nama siswa
      else if (i === 1 || i === 2) col.width = 15; // NIS / NISN
      else if (i === 0 || i === 4) col.width = 6;
      else if (i >= ws.columns.length - 1) col.width = 35; // Catatan
      else col.width = 7.5;
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `BACKUP_LEGER_${config.jenjang.toUpperCase()}_${cleanTahun}_Sem${semester}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =====================================================================
// 8. UNDUH LEGER NILAI PER KELAS (.XLSX) DARI MODAL CETAK LEGGER
// =====================================================================
export async function downloadLeggerExcel(
  leggerData: LeggerResponse,
  tahun: string,
  semester: string,
  kelas: string,
  config: SchoolConfig
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = "Portal Rapor Internal Nusalodoyo";
  wb.created = new Date();

  const semLabel = semester === "1" ? "Gasal (1)" : "Genap (2)";
  const cleanTahun = tahun.replace("/", "-");

  // ---------------------------------------------------------------------
  // SHEET 1: LEGER NILAI AKHIR & PERINGKAT KELAS
  // ---------------------------------------------------------------------
  const ws = wb.addWorksheet("Legger Nilai Akhir", {
    views: [{ state: "frozen", xSplit: 4, ySplit: 7, showGridLines: true }],
  });

  // Kop / Judul Formal
  ws.addRow([config.nama_yayasan || "LEMBAGA PENDIDIKAN MA'ARIF NU"]);
  ws.addRow([`LEGER NILAI HASIL BELAJAR PESERTA DIDIK - ${config.nama_madrasah}`]);
  ws.addRow([`NSM: ${config.nsm} | NPSN: ${config.npsn} | Akreditasi: ${config.akreditasi}`]);
  ws.addRow([`Kelas: ${kelas} | Semester: ${semLabel} | Tahun Pelajaran: ${tahun}`]);
  ws.addRow([]); // Baris kosong pemisah

  ws.getRow(1).font = { bold: true, size: 11, color: { argb: "FF374151" } };
  ws.getRow(2).font = { bold: true, size: 14, color: { argb: "FF064E3B" } };
  ws.getRow(3).font = { size: 9, color: { argb: "FF4B5563" } };
  ws.getRow(4).font = { bold: true, size: 10, color: { argb: "FF1F2937" } };

  const mapels = leggerData.mapel || [];
  const totalMapel = mapels.length;

  // Header Tabel (Baris 6 & 7)
  const h1Values: any[] = ["No", "NIS", "NISN", "Nama Siswa", "Nilai Capaian Hasil Belajar (Nilai Akhir)"];
  for (let i = 1; i < totalMapel; i++) h1Values.push("");
  h1Values.push("Jml", "Rata", "Pkr", "Presensi", "", "", "Keputusan / Catatan Wali Kelas");

  const h2Values: any[] = ["", "", "", ""];
  mapels.forEach(m => h2Values.push(m.kode_mapel));
  h2Values.push("", "", "", "S", "I", "A", "");

  const headerRow1 = ws.addRow(h1Values);
  const headerRow2 = ws.addRow(h2Values);

  headerRow1.height = 24;
  headerRow2.height = 22;

  headerRow1.eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF006E14" } };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.border = BORDER_THIN;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });

  headerRow2.eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF15803D" } };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
    cell.border = BORDER_THIN;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });

  // Merge header cells
  ws.mergeCells(6, 1, 7, 1); // No
  ws.mergeCells(6, 2, 7, 2); // NIS
  ws.mergeCells(6, 3, 7, 3); // NISN
  ws.mergeCells(6, 4, 7, 4); // Nama
  if (totalMapel > 0) {
    ws.mergeCells(6, 5, 6, 4 + totalMapel); // Nilai Mapel
  }
  const jmlCol = 5 + totalMapel;
  ws.mergeCells(6, jmlCol, 7, jmlCol);         // Jml
  ws.mergeCells(6, jmlCol + 1, 7, jmlCol + 1); // Rata
  ws.mergeCells(6, jmlCol + 2, 7, jmlCol + 2); // Pkr (Ranking)
  ws.mergeCells(6, jmlCol + 3, 6, jmlCol + 5); // Presensi (S, I, A)
  ws.mergeCells(6, jmlCol + 6, 7, jmlCol + 6); // Keputusan / Catatan

  // Data Siswa
  const sortedLeggerSiswa = sortByNamaSiswaAZ(leggerData.siswa);
  sortedLeggerSiswa.forEach((s, idx) => {
    const rowVals: any[] = [
      idx + 1,
      s.nis,
      s.nisn || "-",
      s.nama,
    ];

    mapels.forEach(m => {
      const score = s.scores[m.kode_mapel] || 0;
      rowVals.push(score > 0 ? score : "-");
    });

    const ketKeputusan =
      s.keputusan && s.keputusan !== "-"
        ? (s.catatan ? `${s.keputusan} — ${s.catatan}` : s.keputusan)
        : (s.catatan || "-");

    rowVals.push(
      s.totalScore || 0,
      s.averageScore || 0,
      s.ranking && s.ranking >= 1 && s.ranking <= 10 ? s.ranking : "-",
      s.sakit || 0,
      s.izin || 0,
      s.alpha || 0,
      ketKeputusan
    );

    const row = ws.addRow(rowVals);
    row.height = 20;
    const isEven = idx % 2 === 0;

    row.eachCell((cell, colNum) => {
      cell.border = BORDER_THIN;
      cell.font = { size: 9.5 };
      cell.alignment = {
        vertical: "middle",
        horizontal: colNum === 4 || colNum === jmlCol + 6 ? "left" : "center",
      };

      if (!isEven) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }

      // Highlight nilai di bawah KKTP / KKM efektif
      if (colNum >= 5 && colNum < 5 + totalMapel) {
        const m = mapels[colNum - 5];
        const det = s.mapelDetails?.[m.kode_mapel];
        const kkmTarget = det?.kkm_efektif ?? m.kkm ?? 75;
        const val = Number(cell.value);
        if (!isNaN(val) && val > 0 && val < kkmTarget) {
          cell.font = { size: 9.5, bold: true, color: { argb: "FFDC2626" } };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF2F2" } };
        }
      }

      // Highlight Ranking & Total
      if (colNum === jmlCol || colNum === jmlCol + 1) {
        cell.font = { size: 9.5, bold: true, color: { argb: "FF581C87" } };
      } else if (colNum === jmlCol + 2) {
        cell.font = { size: 10, bold: true, color: { argb: "FF065F46" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
      }
    });
  });

  // Baris Rata-Rata Kelas (letakkan label di kolom 1 sebelum merge A:D agar tidak terhapus)
  const avgRowVals: any[] = ["RATA-RATA KELAS", "", "", ""];
  mapels.forEach(m => {
    const avg = leggerData.classAverageMapel?.[m.kode_mapel];
    avgRowVals.push(avg || "-");
  });
  avgRowVals.push(
    "-",
    leggerData.totalClassAverage || "-",
    "-",
    "-",
    "-",
    "-",
    ""
  );
  const avgRow = ws.addRow(avgRowVals);
  avgRow.height = 22;
  avgRow.eachCell((cell, colNum) => {
    cell.border = BORDER_THIN;
    cell.font = { bold: true, size: 9.5, color: { argb: "FF064E3B" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } };
    cell.alignment = {
      vertical: "middle",
      horizontal: colNum === 1 ? "right" : "center",
    };
  });
  ws.mergeCells(avgRow.number, 1, avgRow.number, 4);

  // Keterangan & Tanda Tangan di bawah tabel (posisi dinamis dekat tepi kanan + Wali Kelas asli)
  const waliInfo = getWaliKelasByKelas(config.id, kelas);
  const waliNama = waliInfo?.nama || "____________________________";
  const waliNip = waliInfo?.nip || "-";
  const rightSigCol = Math.max(8, jmlCol + 2);
  const buildSigRow = (leftText: string, rightText: string) => {
    const arr = new Array(Math.max(rightSigCol, 10)).fill("");
    arr[3] = leftText; // Kolom D (Nama Siswa)
    arr[rightSigCol - 1] = rightText;
    return arr;
  };

  ws.addRow([]);
  const sigRow1 = ws.addRow(
    buildSigRow("Mengetahui,", `${config.kota_tanggal || "Blitar"}, ${config.tanggal_rapor || "24 Oktober 2026"}`)
  );
  const sigRow2 = ws.addRow(
    buildSigRow(`Kepala ${config.nama_madrasah}`, `Wali Kelas ${kelas}`)
  );
  ws.addRow([]);
  ws.addRow([]);
  ws.addRow([]);
  const sigRow3 = ws.addRow(
    buildSigRow(config.kepala_madrasah || "Kepala Madrasah", waliNama)
  );
  const sigRow4 = ws.addRow(
    buildSigRow(`NIP. ${config.nip_kepala || "-"}`, `NIP. ${waliNip}`)
  );

  [sigRow1, sigRow2, sigRow3, sigRow4].forEach((r, i) => {
    r.font = { size: 9.5, bold: i >= 1 && i <= 2 };
  });

  // Pengaturan Lebar Kolom Proporsional
  ws.columns.forEach((col, i) => {
    if (i === 0) col.width = 5;
    else if (i === 1) col.width = 12;
    else if (i === 2) col.width = 14;
    else if (i === 3) col.width = 30;
    else if (i >= 4 && i < 4 + totalMapel) col.width = 7.5;
    else if (i === jmlCol - 1 || i === jmlCol || i === jmlCol + 1) col.width = 8;
    else if (i >= jmlCol + 2 && i <= jmlCol + 4) col.width = 5.5;
    else if (i === jmlCol + 5) col.width = 32;
    else col.width = 10;
  });

  // ---------------------------------------------------------------------
  // SHEET 2: RINCIAN KOMPONEN NILAI (LM, STS, SAS, NA)
  // ---------------------------------------------------------------------
  const ws2 = wb.addWorksheet("Rincian LM-STS-SAS", {
    views: [{ state: "frozen", xSplit: 3, ySplit: 5, showGridLines: true }],
  });

  ws2.addRow([`RINCIAN KOMPONEN NILAI (LM, STS, SAS, NA) - KELAS ${kelas}`]);
  ws2.addRow([`${config.nama_madrasah} | Semester ${semLabel} | Tahun Pelajaran ${tahun}`]);
  ws2.addRow([]);
  ws2.getRow(1).font = { bold: true, size: 12, color: { argb: "FF064E3B" } };
  ws2.getRow(2).font = { size: 9.5, color: { argb: "FF4B5563" } };

  const r5Vals: any[] = ["No", "NIS", "Nama Siswa"];
  const r6Vals: any[] = ["", "", ""];
  mapels.forEach(m => {
    r5Vals.push(m.nama_mapel, "", "", "");
    r6Vals.push("LM", "STS", "SAS", "NA");
  });

  const h2Row1 = ws2.addRow(r5Vals);
  const h2Row2 = ws2.addRow(r6Vals);

  h2Row1.eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF006E14" } };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
    cell.border = BORDER_THIN;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  h2Row2.eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF15803D" } };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 8.5 };
    cell.border = BORDER_THIN;
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  ws2.mergeCells(4, 1, 5, 1);
  ws2.mergeCells(4, 2, 5, 2);
  ws2.mergeCells(4, 3, 5, 3);
  let cIdx = 4;
  mapels.forEach(() => {
    ws2.mergeCells(4, cIdx, 4, cIdx + 3);
    cIdx += 4;
  });

  sortedLeggerSiswa.forEach((s, idx) => {
    const vals: any[] = [idx + 1, s.nis, s.nama];
    mapels.forEach(m => {
      const det = s.mapelDetails[m.kode_mapel];
      const na = s.scores[m.kode_mapel] || 0;
      vals.push(det?.lm || "-", det?.sts || "-", det?.sas || "-", na || "-");
    });
    const r = ws2.addRow(vals);
    r.eachCell((cell, colNum) => {
      cell.border = BORDER_THIN;
      cell.font = { size: 9 };
      cell.alignment = { vertical: "middle", horizontal: colNum === 3 ? "left" : "center" };
    });
  });

  ws2.columns.forEach((col, i) => {
    if (i === 0) col.width = 5;
    else if (i === 1) col.width = 12;
    else if (i === 2) col.width = 28;
    else col.width = 6;
  });

  // Generate & Trigger Download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Legger_${cleanFilename(config.jenjang)}_Kelas_${cleanFilename(kelas)}_${cleanFilename(cleanTahun)}_Sem${cleanFilename(semester)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

