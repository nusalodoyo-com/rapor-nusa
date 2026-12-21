import type { SchoolConfig, Siswa } from "@/types";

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
