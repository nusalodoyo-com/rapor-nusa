import type { SchoolConfig, Siswa } from "@/types";
import type { BulkHistoryGradesPayload } from "@/lib/storage";

async function downloadWorkbook(wb: import("exceljs").Workbook, fileName: string) {
  const buffer = await wb.xlsx.writeBuffer();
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
}

export async function downloadAlumniExcel(
  config: SchoolConfig,
  alumni: Siswa[],
  tahunFilter?: string
): Promise<string> {
  const ExcelJSMod = await import("exceljs");
  const ExcelJS = (ExcelJSMod as unknown as { default?: typeof ExcelJSMod }).default || ExcelJSMod;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Rapor Nusa";
  const ws = wb.addWorksheet("Data Alumni");

  ws.mergeCells("A1:K1");
  ws.getCell("A1").value = `DATA ALUMNI — ${config.nama_madrasah.toUpperCase()}`;
  ws.getCell("A1").font = { bold: true, size: 13, color: { argb: "FF0F5132" } };
  ws.getCell("A1").alignment = { horizontal: "left", vertical: "middle" };

  ws.mergeCells("A2:K2");
  ws.getCell("A2").value = `Jenjang: ${config.jenjang} • Filter Tahun Lulus: ${tahunFilter || "Semua Angkatan"} • Total: ${alumni.length} Alumni`;
  ws.getCell("A2").font = { italic: true, size: 10, color: { argb: "FF475569" } };
  ws.addRow([]);

  const header = ws.addRow([
    "No",
    "NIS",
    "NISN",
    "Nama Alumni",
    "L/P",
    "Rombel Terakhir",
    "Angkatan Masuk",
    "Tahun Lulus",
    "No. Ijazah",
    "Sekolah / Tujuan Lanjutan",
    "Alamat / Kontak",
  ]);
  header.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F5132" } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = {
      top: { style: "thin", color: { argb: "FF14532D" } },
      bottom: { style: "thin", color: { argb: "FF14532D" } },
      left: { style: "thin", color: { argb: "FF2F7D56" } },
      right: { style: "thin", color: { argb: "FF2F7D56" } },
    };
  });
  header.height = 24;

  const sorted = [...alumni].sort((a, b) =>
    (b.tahun_lulus || "").localeCompare(a.tahun_lulus || "") ||
    a.nama_siswa.localeCompare(b.nama_siswa, "id", { sensitivity: "base" })
  );

  sorted.forEach((s, idx) => {
    const r = ws.addRow([
      idx + 1,
      s.nis,
      s.nisn || "-",
      s.nama_siswa,
      s.jenis_kelamin,
      s.kelas_terakhir || s.kelas,
      s.angkatan_masuk || "-",
      s.tahun_lulus || "-",
      s.no_ijazah || "-",
      s.sekolah_tujuan || "-",
      s.alamat || "-",
    ]);
    const bg = idx % 2 === 1 ? "FFF7FAF8" : "FFFFFFFF";
    r.eachCell((c, col) => {
      c.font = { size: 9.5 };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      c.alignment = { horizontal: col === 4 || col >= 10 ? "left" : "center", vertical: "middle" };
      c.border = {
        top: { style: "thin", color: { argb: "FFB6C4BE" } },
        bottom: { style: "thin", color: { argb: "FFB6C4BE" } },
        left: { style: "thin", color: { argb: "FFB6C4BE" } },
        right: { style: "thin", color: { argb: "FFB6C4BE" } },
      };
    });
  });

  ws.columns = [
    { width: 5 }, { width: 12 }, { width: 14 }, { width: 30 }, { width: 6 },
    { width: 14 }, { width: 14 }, { width: 13 }, { width: 20 }, { width: 28 }, { width: 28 },
  ];

  const fileName = `DATA_ALUMNI_${config.jenjang.toUpperCase()}_${(tahunFilter || "SEMUA").replace(/[\\/]/g, "-")}.xlsx`;
  await downloadWorkbook(wb, fileName);
  return fileName;
}

export async function downloadMutasiExcel(
  config: SchoolConfig,
  records: Siswa[]
): Promise<string> {
  const ExcelJSMod = await import("exceljs");
  const ExcelJS = (ExcelJSMod as unknown as { default?: typeof ExcelJSMod }).default || ExcelJSMod;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Rapor Nusa";
  const ws = wb.addWorksheet("Rekap Mutasi & Arsip");

  ws.mergeCells("A1:I1");
  ws.getCell("A1").value = `REKAP MUTASI KELUAR & ARSIP SISWA — ${config.nama_madrasah.toUpperCase()}`;
  ws.getCell("A1").font = { bold: true, size: 13, color: { argb: "FF0F5132" } };
  ws.addRow([]);

  const header = ws.addRow([
    "No",
    "NIS",
    "NISN",
    "Nama Siswa",
    "Status",
    "Kelas Terakhir",
    "Tanggal Keluar",
    "Sekolah Tujuan",
    "Alasan / Catatan",
  ]);
  header.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F5132" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
  });

  records.forEach((s, idx) => {
    ws.addRow([
      idx + 1,
      s.nis,
      s.nisn || "-",
      s.nama_siswa,
      s.status === "terhapus" ? "Arsip Terhapus" : "Mutasi Keluar",
      s.kelas_terakhir || s.kelas,
      s.tanggal_keluar || "-",
      s.sekolah_tujuan || "-",
      s.alasan_keluar || "-",
    ]);
  });

  ws.columns = [
    { width: 5 }, { width: 12 }, { width: 14 }, { width: 30 }, { width: 16 },
    { width: 14 }, { width: 15 }, { width: 26 }, { width: 34 },
  ];

  const fileName = `REKAP_MUTASI_KELUAR_${config.jenjang.toUpperCase()}.xlsx`;
  await downloadWorkbook(wb, fileName);
  return fileName;
}

function statusLabel(status?: string): string {
  if (status === "lulus") return "Alumni (Lulus)";
  if (status === "mutasi_keluar") return "Mutasi Keluar";
  if (status === "terhapus") return "Arsip Terhapus";
  return "Aktif";
}

function semLabel(sem?: string): string {
  return sem === "2" ? "Genap" : "Gasal";
}

export async function downloadRiwayatNilaiExcel(
  config: SchoolConfig,
  payload: BulkHistoryGradesPayload,
  labelSlug = "RIWAYAT_SISWA"
): Promise<string> {
  const ExcelJSMod = await import("exceljs");
  const ExcelJS = (ExcelJSMod as unknown as { default?: typeof ExcelJSMod }).default || ExcelJSMod;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Rapor Nusa";
  wb.company = config.nama_madrasah;
  wb.created = new Date();

  const headerBorder = {
    top: { style: "thin" as const, color: { argb: "FF14532D" } },
    bottom: { style: "thin" as const, color: { argb: "FF14532D" } },
    left: { style: "thin" as const, color: { argb: "FF2F7D56" } },
    right: { style: "thin" as const, color: { argb: "FF2F7D56" } },
  };
  const cellBorder = {
    top: { style: "thin" as const, color: { argb: "FFB6C4BE" } },
    bottom: { style: "thin" as const, color: { argb: "FFB6C4BE" } },
    left: { style: "thin" as const, color: { argb: "FFB6C4BE" } },
    right: { style: "thin" as const, color: { argb: "FFB6C4BE" } },
  };

  const studentByNis = new Map<string, Siswa>();
  for (const s of payload.students) {
    studentByNis.set(s.nis, s);
  }

  // SHEET 1: Ringkasan Siswa
  const wsSum = wb.addWorksheet("Ringkasan Siswa", { views: [{ showGridLines: true }] });
  wsSum.mergeCells("A1:M1");
  wsSum.getCell("A1").value = `ARSIP NILAI RIWAYAT SISWA — ${config.nama_madrasah.toUpperCase()}`;
  wsSum.getCell("A1").font = { bold: true, size: 13, color: { argb: "FF0F5132" } };
  wsSum.mergeCells("A2:M2");
  wsSum.getCell("A2").value = `Jenjang: ${config.jenjang} • Total Siswa: ${payload.students.length} • Total Baris Nilai Mapel: ${payload.grades.length}`;
  wsSum.getCell("A2").font = { italic: true, size: 10, color: { argb: "FF475569" } };
  wsSum.addRow([]);

  const sumHeader = wsSum.addRow([
    "No", "NIS", "NISN", "Nama Siswa", "L/P", "Status", "Kelas Terakhir",
    "Jml Mapel", "Rata-rata NA", "S", "I", "A", "Catatan / Alasan Status",
  ]);
  sumHeader.height = 24;
  sumHeader.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9.5 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F5132" } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = headerBorder;
  });

  payload.students.forEach((s, idx) => {
    const gList = payload.grades.filter((g) => g.nis === s.nis);
    const validNa = gList.map((g) => Number(g.nilai_akhir ?? 0)).filter((v) => v > 0);
    const avgNa = validNa.length > 0 ? Math.round((validNa.reduce((a, b) => a + b, 0) / validNa.length) * 10) / 10 : "-";
    const rList = payload.rapor_records.filter((r) => r.nis === s.nis);
    const totS = rList.reduce((acc, r) => acc + (r.sakit || 0), 0);
    const totI = rList.reduce((acc, r) => acc + (r.izin || 0), 0);
    const totA = rList.reduce((acc, r) => acc + (r.tanpa_keterangan || 0), 0);

    const row = wsSum.addRow([
      idx + 1,
      s.nis,
      s.nisn || "-",
      s.nama_siswa,
      s.jenis_kelamin,
      statusLabel(s.status),
      s.kelas_terakhir || s.kelas,
      gList.length,
      avgNa,
      totS,
      totI,
      totA,
      s.alasan_keluar || "-",
    ]);
    const bg = idx % 2 === 1 ? "FFF7FAF8" : "FFFFFFFF";
    row.eachCell((c, col) => {
      c.font = { size: 9.5 };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      c.alignment = { horizontal: col === 4 || col === 13 ? "left" : "center", vertical: "middle", wrapText: col === 13 };
      c.border = cellBorder;
    });
  });
  wsSum.columns = [
    { width: 5 }, { width: 11 }, { width: 13 }, { width: 30 }, { width: 5 },
    { width: 15 }, { width: 13 }, { width: 10 }, { width: 12 }, { width: 5 }, { width: 5 }, { width: 5 }, { width: 36 },
  ];
  wsSum.pageSetup = { paperSize: 14 as import("exceljs").PaperSize, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // SHEET 2: Detail Nilai Mapel
  const wsDet = wb.addWorksheet("Detail Nilai Mapel", { views: [{ showGridLines: true, state: "frozen", ySplit: 4 }] });
  wsDet.mergeCells("A1:U1");
  wsDet.getCell("A1").value = `RINCIAN NILAI MATA PELAJARAN — ${config.nama_madrasah.toUpperCase()}`;
  wsDet.getCell("A1").font = { bold: true, size: 13, color: { argb: "FF0F5132" } };
  wsDet.mergeCells("A2:U2");
  wsDet.getCell("A2").value = `Termasuk seluruh nilai tersimpan (PH1–PH6, Rata Harian, STS, SAS, Nilai Akhir, Predikat & Catatan)`;
  wsDet.getCell("A2").font = { italic: true, size: 9.5, color: { argb: "FF475569" } };
  wsDet.addRow([]);

  const detHeader = wsDet.addRow([
    "No", "Tahun Ajaran", "Semester", "NIS", "Nama Siswa", "Kelas", "Status",
    "Kode Mapel", "Nama Mata Pelajaran",
    "PH1", "PH2", "PH3", "PH4", "PH5", "PH6",
    "Rata Harian", "STS", "SAS", "Nilai Akhir", "Predikat", "Catatan / Capaian Kompetensi",
  ]);
  detHeader.height = 24;
  detHeader.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F5132" } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = headerBorder;
  });

  const numOrDash = (val: number | null | undefined) =>
    val !== null && val !== undefined && !Number.isNaN(Number(val)) && Number(val) > 0 ? Number(val) : "-";

  payload.grades.forEach((g, idx) => {
    const s = studentByNis.get(g.nis);
    const row = wsDet.addRow([
      idx + 1,
      g.tahun_ajaran || "-",
      semLabel(g.semester),
      g.nis,
      s?.nama_siswa || g.nama_siswa || "-",
      s?.kelas_terakhir || s?.kelas || "-",
      statusLabel(s?.status),
      g.kode_mapel,
      g.nama_mapel || g.kode_mapel,
      numOrDash(g.nilai_harian_1),
      numOrDash(g.nilai_harian_2),
      numOrDash(g.nilai_harian_3),
      numOrDash(g.nilai_harian_4),
      numOrDash(g.nilai_harian_5),
      numOrDash(g.nilai_harian_6),
      numOrDash(g.rata_harian_murni),
      numOrDash(g.nilai_uts),
      numOrDash(g.nilai_uas),
      numOrDash(g.nilai_akhir),
      g.predikat || "-",
      g.catatan_mapel || "-",
    ]);
    const bg = idx % 2 === 1 ? "FFF7FAF8" : "FFFFFFFF";
    row.eachCell((c, col) => {
      c.font = { size: 9, bold: col === 19 };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      c.alignment = {
        horizontal: col === 5 || col === 9 || col === 21 ? "left" : "center",
        vertical: "middle",
        wrapText: col === 21,
      };
      c.border = cellBorder;
    });
  });

  wsDet.columns = [
    { width: 5 }, { width: 12 }, { width: 9 }, { width: 10 }, { width: 28 }, { width: 9 }, { width: 14 },
    { width: 10 }, { width: 26 },
    { width: 5.5 }, { width: 5.5 }, { width: 5.5 }, { width: 5.5 }, { width: 5.5 }, { width: 5.5 },
    { width: 9.5 }, { width: 6 }, { width: 6 }, { width: 9.5 }, { width: 8 }, { width: 42 },
  ];
  wsDet.pageSetup = { paperSize: 14 as import("exceljs").PaperSize, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // SHEET 3: Ekskul & Kehadiran Wali
  const wsWali = wb.addWorksheet("Ekskul & Absensi", { views: [{ showGridLines: true }] });
  wsWali.mergeCells("A1:J1");
  wsWali.getCell("A1").value = `ARSIP KEHADIRAN, KEPUTUSAN WALI & EKSTRAKURIKULER — ${config.nama_madrasah.toUpperCase()}`;
  wsWali.getCell("A1").font = { bold: true, size: 12, color: { argb: "FF0F5132" } };
  wsWali.addRow([]);

  const waliHeader = wsWali.addRow([
    "Jenis", "Tahun Ajaran", "Semester", "NIS", "Nama Siswa", "Kelas",
    "Sakit / Ekskul", "Izin / Predikat", "Alpa / Keterangan", "Keputusan / Catatan Wali",
  ]);
  waliHeader.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9.5 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F5132" } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = headerBorder;
  });

  payload.rapor_records.forEach((r) => {
    const s = studentByNis.get(r.nis);
    const row = wsWali.addRow([
      "Rapor Wali",
      r.tahun_ajaran,
      semLabel(r.semester),
      r.nis,
      s?.nama_siswa || "-",
      r.kelas || s?.kelas_terakhir || s?.kelas || "-",
      r.sakit,
      r.izin,
      r.tanpa_keterangan,
      `${r.keputusan}${r.catatan_wali ? ` — ${r.catatan_wali}` : ""}`,
    ]);
    row.eachCell((c, col) => {
      c.font = { size: 9 };
      c.alignment = { horizontal: col === 5 || col === 10 ? "left" : "center", vertical: "middle", wrapText: col === 10 };
      c.border = cellBorder;
    });
  });

  payload.ekskul_records.forEach((e) => {
    const s = e.nis ? studentByNis.get(e.nis) : undefined;
    const row = wsWali.addRow([
      "Ekskul",
      e.tahun_ajaran,
      semLabel(e.semester),
      e.nis || "-",
      s?.nama_siswa || "-",
      e.kelas || s?.kelas_terakhir || s?.kelas || "-",
      e.nama_ekskul,
      e.predikat,
      e.keterangan || "-",
      "-",
    ]);
    row.eachCell((c, col) => {
      c.font = { size: 9 };
      c.alignment = { horizontal: col === 5 || col >= 7 ? "left" : "center", vertical: "middle" };
      c.border = cellBorder;
    });
  });

  wsWali.columns = [
    { width: 12 }, { width: 12 }, { width: 9 }, { width: 11 }, { width: 28 }, { width: 10 },
    { width: 18 }, { width: 14 }, { width: 26 }, { width: 34 },
  ];

  const cleanSlug = labelSlug.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "RIWAYAT_SISWA";
  const fileName = `NILAI_${cleanSlug}_${config.jenjang.toUpperCase()}.xlsx`;
  await downloadWorkbook(wb, fileName);
  return fileName;
}
