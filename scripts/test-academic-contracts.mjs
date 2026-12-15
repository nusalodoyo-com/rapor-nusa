/**
 * SUITE UJI KONTRAK AKADEMIK & EKSPOR RDM (RAPOR NUSA)
 * Jalankan: node scripts/test-academic-contracts.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const srcRoot = path.join(repoRoot, "src");

// Resolve TypeScript path aliases (@/* -> src/*) and extensionless TS imports for Node ESM
function resolveTsCandidate(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.mts`,
    `${basePath}.js`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(srcRoot, specifier.slice(2));
      const resolvedUrl = resolveTsCandidate(target);
      if (resolvedUrl) {
        return { url: resolvedUrl, shortCircuit: true };
      }
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file://")) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = path.resolve(parentDir, specifier);
      const resolvedUrl = resolveTsCandidate(target);
      if (resolvedUrl) {
        return { url: resolvedUrl, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file://") && (url.endsWith(".ts") || url.endsWith(".tsx"))) {
      const filePath = fileURLToPath(url);
      const source = fs.readFileSync(filePath, "utf8");
      const transpiled = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      });
      return {
        format: "module",
        source: transpiled.outputText,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

// Mock localStorage & window for Node environment
class MockLocalStorage {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

globalThis.localStorage = new MockLocalStorage();
globalThis.window = { localStorage: globalThis.localStorage };

const {
  getStandardKKM,
  isLanguageDevMapel,
  calculateProportionalWeights,
  validateAndNormalizeBobot,
  calculateNilaiMapel,
  generateCapaianKompetensi,
  evaluateKKTPScore,
  calculateKatrolBatch,
} = await import("../src/lib/grading.ts");

const {
  formatRdmKelas,
  buildRdmSiapUnggahWorkbook,
} = await import("../src/lib/excel/excelHandler.ts");

const {
  computeImportDiff,
  applyImportDiff,
} = await import("../src/lib/excel/importEngine.ts");

const {
  isUserAppointedPembina,
  simpanNilaiBatch,
  getNilaiByKelasMapel,
  getSiswaByKelas,
} = await import("../src/lib/storage.ts");

console.log("=================================================================");
console.log("UJI KONTRAK AKADEMIK, KATROL, KKTP, RDM EXPORT & PEMBINA EKSKUL");
console.log("=================================================================\n");

let passedCount = 0;
let totalCount = 0;
const results = [];

async function runTest(name, fn) {
  totalCount++;
  const num = totalCount;
  try {
    await fn();
    console.log(`✅ [PASS ${num}] ${name}`);
    passedCount++;
    results.push({ num, name, ok: true });
  } catch (err) {
    console.error(`❌ [FAIL ${num}] ${name}`);
    console.error(err);
    process.exitCode = 1;
    results.push({ num, name, ok: false, err });
  }
}

function assertNoNaNInWorkbook(wb) {
  for (const ws of wb.worksheets) {
    ws.eachRow({ includeEmpty: false }, (row, rowNum) => {
      row.eachCell({ includeEmpty: false }, (cell, colNum) => {
        const val = cell.value;
        if (typeof val === "number") {
          assert.equal(
            Number.isNaN(val),
            false,
            `Sel ${ws.name}!R${rowNum}C${colNum} bernilai NaN`
          );
        } else if (typeof val === "string") {
          assert.equal(
            val.includes("NaN"),
            false,
            `Sel ${ws.name}!R${rowNum}C${colNum} mengandung string NaN: ${val}`
          );
        } else if (val && typeof val === "object" && "result" in val && typeof val.result === "number") {
          assert.equal(
            Number.isNaN(val.result),
            false,
            `Hasil formula ${ws.name}!R${rowNum}C${colNum} bernilai NaN`
          );
        }
      });
    });
  }
}

// =========================================================================
// 1. KONTRAK getStandardKKM
// =========================================================================
await runTest("getStandardKKM: 75 untuk MTK/IPA/B.Indo/B.Ing (kode & nama) & 80 untuk mapel lain", () => {
  // KKM 75 (kode & nama)
  assert.equal(getStandardKKM("MTK"), 75);
  assert.equal(getStandardKKM("MAT"), 75);
  assert.equal(getStandardKKM("X01", "Matematika"), 75);
  assert.equal(getStandardKKM("MTK-P", "Matematika Peminatan"), 75);

  assert.equal(getStandardKKM("IPA"), 75);
  assert.equal(getStandardKKM("BIO"), 75);
  assert.equal(getStandardKKM("FIS"), 75);
  assert.equal(getStandardKKM("KIM"), 75);
  assert.equal(getStandardKKM("SCI", "Ilmu Pengetahuan Alam"), 75);
  assert.equal(getStandardKKM("X02", "Biologi"), 75);
  assert.equal(getStandardKKM("X03", "Fisika"), 75);
  assert.equal(getStandardKKM("X04", "Kimia"), 75);

  assert.equal(getStandardKKM("BIN"), 75);
  assert.equal(getStandardKKM("BINDO"), 75);
  assert.equal(getStandardKKM("BIND"), 75);
  assert.equal(getStandardKKM("ID", "Bahasa Indonesia"), 75);

  assert.equal(getStandardKKM("BIG"), 75);
  assert.equal(getStandardKKM("BING"), 75);
  assert.equal(getStandardKKM("BINGG"), 75);
  assert.equal(getStandardKKM("EN", "Bahasa Inggris"), 75);

  // KKM 80 (PAI, Bahasa Arab, PJOK, Informatika, dll.)
  assert.equal(getStandardKKM("QH", "Al-Qur'an Hadis"), 80);
  assert.equal(getStandardKKM("FK", "Fikih"), 80);
  assert.equal(getStandardKKM("AA", "Akidah Akhlak"), 80);
  assert.equal(getStandardKKM("SKI", "Sejarah Kebudayaan Islam"), 80);
  assert.equal(getStandardKKM("ARB", "Bahasa Arab"), 80);
  assert.equal(getStandardKKM("PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan"), 80);
  assert.equal(getStandardKKM("INF", "Informatika"), 80);
  assert.equal(getStandardKKM("IPS", "Ilmu Pengetahuan Sosial"), 80);
  assert.equal(getStandardKKM("PKN", "Pendidikan Pancasila"), 80);
  assert.equal(getStandardKKM("EDP", "English Development Program"), 80);
  assert.equal(getStandardKKM("ADP", "Arabic Development Program"), 80);
});

// =========================================================================
// 2. KONTRAK calculateNilaiMapel
// =========================================================================
await runTest("calculateNilaiMapel: standar 50/25/25 & bobot kustom 60/0/40 serta 70/0/30", () => {
  // Standar 50/25/25: avgF=80, STS=84, SAS=88 => 40 + 21 + 22 = 83
  const stdRes = calculateNilaiMapel({
    nilai_harian_1: 76,
    nilai_harian_2: 84,
    nilai_uts: 84,
    nilai_uas: 88,
  });
  assert.equal(stdRes.avgFormatif, 80);
  assert.equal(stdRes.nilaiAkhirMurni, 83);
  assert.equal(stdRes.nilaiAkhir, 83);

  // Custom 60/0/40: avgF=80, STS=50 (bobot 0% diabaikan!), SAS=90 => 48 + 0 + 36 = 84
  const w60 = calculateNilaiMapel(
    { nilai_harian_1: 80, nilai_uts: 50, nilai_uas: 90 },
    { bobot_formatif: 60, bobot_sts: 0, bobot_sas: 40 }
  );
  assert.equal(w60.nilaiAkhirMurni, 84);
  assert.equal(w60.nilaiAkhir, 84);

  // Custom 70/0/30: avgF=70, STS=99 (bobot 0%), SAS=90 => 49 + 27 = 76
  const w70 = calculateNilaiMapel(
    { nilai_harian_1: 70, nilai_uts: 99, nilai_uas: 90 },
    { bobot_formatif: 70, bobot_sts: 0, bobot_sas: 30 }
  );
  assert.equal(w70.nilaiAkhirMurni, 76);
});

await runTest("calculateNilaiMapel: bobot proporsional 1/2/3 komponen aktif", () => {
  const w1 = calculateProportionalWeights(["formatif"]);
  assert.deepEqual(w1, { bobot_formatif: 100, bobot_sts: 0, bobot_sas: 0 });
  const r1 = calculateNilaiMapel({ nilai_harian_1: 82, nilai_harian_2: 86, nilai_uts: 40 }, w1);
  assert.equal(r1.nilaiAkhirMurni, 84);

  const w2 = calculateProportionalWeights(["formatif", "sas"]);
  assert.deepEqual(w2, { bobot_formatif: 50, bobot_sts: 0, bobot_sas: 50 });
  const r2 = calculateNilaiMapel({ nilai_harian_1: 80, nilai_uts: 30, nilai_uas: 90 }, w2);
  assert.equal(r2.nilaiAkhirMurni, 85);

  const w3 = calculateProportionalWeights(["formatif", "sts", "sas"]);
  assert.deepEqual(w3, { bobot_formatif: 33.33, bobot_sts: 33.33, bobot_sas: 33.34 });
  const norm = validateAndNormalizeBobot(w3.bobot_formatif, w3.bobot_sts, w3.bobot_sas);
  assert.equal(norm.valid, true);
  assert.equal(norm.total, 100);
  const r3 = calculateNilaiMapel({ nilai_harian_1: 81, nilai_uts: 84, nilai_uas: 90 }, w3);
  assert.equal(r3.nilaiAkhirMurni, 85);
});

await runTest("calculateNilaiMapel: Murni vs Olahan, penjagaan komponen parsial & Mode Ringkas manual NA", () => {
  // Semua komponen berbobot > 0 terisi, namun NA Murni < KKM (80):
  // avgF=70, STS=72, SAS=74 => 35 + 18 + 18.5 = 71.5 -> 72
  const inputFull = { nilai_harian_1: 70, nilai_uts: 72, nilai_uas: 74 };
  const murniRes = calculateNilaiMapel(inputFull, { bobot_formatif: 50, bobot_sts: 25, bobot_sas: 25 }, { kkm: 80, useOlahan: false });
  const olahanRes = calculateNilaiMapel(inputFull, { bobot_formatif: 50, bobot_sts: 25, bobot_sas: 25 }, { kkm: 80, useOlahan: true });
  assert.equal(murniRes.nilaiAkhirMurni, 72);
  assert.equal(murniRes.nilaiAkhir, 72);
  assert.equal(murniRes.nilaiAkhirOlahan, 80);
  assert.equal(olahanRes.nilaiAkhir, 80);
  assert.equal(olahanRes.nilaiAkhirMurni, 72);

  // Penjagaan anti-inflasi parsial: hanya PH1=80, STS & SAS belum diisi -> tidak boleh langsung diolah jadi KKM 80
  const partialRes = calculateNilaiMapel(
    { nilai_harian_1: 80, nilai_uts: 0, nilai_uas: 0 },
    { bobot_formatif: 50, bobot_sts: 25, bobot_sas: 25 },
    { kkm: 80, useOlahan: true }
  );
  assert.equal(partialRes.nilaiAkhirMurni, 40);
  assert.equal(partialRes.nilaiAkhirOlahan, 40);

  // Mode Ringkas manual NA eksplisit & implisit
  const explicitManual = calculateNilaiMapel(
    { nilai_harian_1: 0, nilai_uts: 0, nilai_uas: 0, nilai_akhir: 89, is_manual_na: true },
    undefined,
    { kkm: 80, useOlahan: true }
  );
  assert.equal(explicitManual.isManualNa, true);
  assert.equal(explicitManual.nilaiAkhirMurni, 89);
  assert.equal(explicitManual.nilaiAkhir, 89);

  const implicitManual = calculateNilaiMapel({
    nilai_harian_1: 0,
    nilai_uts: 0,
    nilai_uas: 0,
    nilai_akhir: 86,
  });
  assert.equal(implicitManual.isManualNa, true);
  assert.equal(implicitManual.nilaiAkhir, 86);
});

await runTest("calculateNilaiMapel: rata-rata 4 keterampilan EDP/ADP & baris kosong/null/0 bebas NaN", () => {
  assert.equal(isLanguageDevMapel("EDP", "English Development Program"), true);
  assert.equal(isLanguageDevMapel("ADP", "Arabic Development Program"), true);

  // 4 keterampilan: Reading=82, Speaking=86, Listening=88, Writing=90 -> avg = 86.5 -> 87
  const edp4 = calculateNilaiMapel(
    {
      nilai_harian_1: 82,
      nilai_harian_2: 86,
      nilai_harian_3: 88,
      nilai_harian_4: 90,
      sub_skills: { reading: 82, speaking: 86, listening: 88, writing: 90 },
    },
    { bobot_formatif: 100, bobot_sts: 0, bobot_sas: 0 },
    { kkm: 80, useOlahan: false }
  );
  assert.equal(edp4.filledFormatifCount, 4);
  assert.equal(edp4.avgFormatif, 86.5);
  assert.equal(edp4.avgFormatifRounded, 87);
  assert.equal(edp4.nilaiAkhirMurni, 87);

  // Baris kosong / null / 0 / NaN -> 0 NaN pada seluruh field numerik
  const dirtyRows = [
    {},
    { nilai_harian_1: null, nilai_harian_2: undefined, nilai_harian_5: null, nilai_uts: 0, nilai_uas: 0 },
    { nilai_harian_1: Number.NaN, nilai_uts: Number.NaN, nilai_uas: Number.NaN, nilai_akhir: Number.NaN },
  ];
  for (const row of dirtyRows) {
    const r = calculateNilaiMapel(row, undefined, { kkm: 75, useOlahan: true });
    assert.equal(r.hasScore, false);
    assert.equal(r.predikat, undefined);
    for (const key of [
      "avgFormatif",
      "avgFormatifRounded",
      "filledFormatifCount",
      "rataHarianMurni",
      "rataHarianOlahan",
      "sts",
      "stsOlahan",
      "sas",
      "sasOlahan",
      "nilaiAkhirMurni",
      "nilaiAkhirOlahan",
      "nilaiAkhir",
    ]) {
      assert.equal(Number.isNaN(r[key]), false, `${key} tidak boleh NaN`);
      assert.equal(r[key], 0, `${key} harus 0 pada baris kosong`);
    }
  }
});

// =========================================================================
// 3. KONTRAK calculateKatrolBatch
// =========================================================================
await runTest("calculateKatrolBatch: katrol linear [KKM..98] jaga peringkat, >=KKM <=100, kosong tetap null", () => {
  // Campuran nilai di bawah KKM 75 dan nilai kosong/null/0
  const raw75 = [40, 60, 72, 85, null, undefined, 0, Number.NaN];
  const out75 = calculateKatrolBatch(raw75, 75, 98);
  assert.equal(out75[0], 75, "Nilai terendah harus dipetakan tepat ke KKM 75");
  assert.equal(out75[3], 98, "Nilai tertinggi (<=98) harus dipetakan ke 98");
  assert.ok(out75[0] <= out75[1] && out75[1] <= out75[2] && out75[2] <= out75[3], "Urutan peringkat harus terjaga");
  for (let i = 0; i < 4; i++) {
    assert.ok(out75[i] >= 75 && out75[i] <= 98, `Skor katrol #${i} harus dalam [75..98]`);
  }
  assert.equal(out75[4], null);
  assert.equal(out75[5], null);
  assert.equal(out75[6], null);
  assert.equal(out75[7], null);

  // KKM 80
  const out80 = calculateKatrolBatch([55, 70, 90], 80, 98);
  assert.equal(out80[0], 80);
  assert.equal(out80[2], 98);
  assert.ok(out80[0] < out80[1] && out80[1] < out80[2]);

  // Jika semua nilai terisi >= KKM, tidak diubah (hanya dibulatkan) & <= 100
  const allPass = calculateKatrolBatch([80, 88, 99.4, 100, null], 80, 98);
  assert.deepEqual(allPass, [80, 88, 99, 100, null]);

  // Jika seluruh nilai sama di bawah KKM -> semuanya dipetakan ke KKM
  const allEqualLow = calculateKatrolBatch([62, 62, null], 75, 98);
  assert.deepEqual(allEqualLow, [75, 75, null]);
});

// =========================================================================
// 4. KONTRAK evaluateKKTPScore
// =========================================================================
await runTest("evaluateKKTPScore: Deskripsi Kriteria, Rubrik & Interval pada ambang 70 vs 80", () => {
  const baseCfg = {
    id: "kktp-1",
    madrasah_id: "mts",
    kode_mapel: "MTK",
    kelas: "VII-A",
    tahun: "2026/2027",
    semester: "1",
    tujuan_pembelajaran: "Menguasai operasi bilangan",
    kriteria_list: ["K1", "K2", "K3", "K4"],
    min_kriteria_tuntas: 3,
    rubrik_level_min: "Cakap",
    rubrik_items: [],
    interval_items: [],
  };

  // 1. Deskripsi Kriteria (ambang 70 vs 80)
  const dk70 = { ...baseCfg, pendekatan: "deskripsi_kriteria", nilai_tuntas_minimal: 70 };
  const dk80 = { ...baseCfg, pendekatan: "deskripsi_kriteria", nilai_tuntas_minimal: 80 };
  assert.equal(evaluateKKTPScore(75, dk70).isTuntas, true);
  assert.equal(evaluateKKTPScore(75, dk70).status, "Tuntas");
  assert.equal(evaluateKKTPScore(75, dk80).isTuntas, false);
  assert.equal(evaluateKKTPScore(75, dk80).status, "Remedial Sebagian");
  assert.equal(evaluateKKTPScore(96, dk80).status, "Pengayaan");
  assert.equal(evaluateKKTPScore(40, dk80).status, "Remedial Total");

  // 2. Rubrik (ambang 70 vs 80 + rubrik_level_min Cakap vs Mahir)
  const rub70 = { ...baseCfg, pendekatan: "rubrik", rubrik_level_min: "Cakap", nilai_tuntas_minimal: 70 };
  const rub80 = { ...baseCfg, pendekatan: "rubrik", rubrik_level_min: "Cakap", nilai_tuntas_minimal: 80 };
  const rubMahir = { ...baseCfg, pendekatan: "rubrik", rubrik_level_min: "Mahir", nilai_tuntas_minimal: 85 };
  assert.equal(evaluateKKTPScore(75, rub70).isTuntas, true);
  assert.equal(evaluateKKTPScore(75, rub80).isTuntas, false);
  assert.equal(evaluateKKTPScore(80, rubMahir).isTuntas, false, "Skor 80 belum Mahir jika nilai_tuntas_minimal Mahir = 85");
  assert.equal(evaluateKKTPScore(86, rubMahir).isTuntas, true);

  // 3. Interval default (70 vs 80) & interval_items kustom
  const int70 = { ...baseCfg, pendekatan: "interval", nilai_tuntas_minimal: 70 };
  const int80 = { ...baseCfg, pendekatan: "interval", nilai_tuntas_minimal: 80 };
  assert.equal(evaluateKKTPScore(75, int70).isTuntas, true);
  assert.equal(evaluateKKTPScore(75, int80).isTuntas, false);

  const customInt = {
    ...baseCfg,
    pendekatan: "interval",
    nilai_tuntas_minimal: 80,
    interval_items: [
      { min: 0, max: 59, kategori: "Remedial Total", keterangan: "", tindak_lanjut: "Rem Total" },
      { min: 60, max: 79, kategori: "Remedial Sebagian", keterangan: "", tindak_lanjut: "Rem Sebagian" },
      { min: 80, max: 92, kategori: "Tuntas", keterangan: "", tindak_lanjut: "Tuntas" },
      { min: 93, max: 100, kategori: "Pengayaan", keterangan: "", tindak_lanjut: "Pengayaan" },
    ],
  };
  assert.equal(evaluateKKTPScore(79, customInt).isTuntas, false);
  assert.equal(evaluateKKTPScore(80, customInt).isTuntas, true);
  assert.equal(evaluateKKTPScore(93, customInt).status, "Pengayaan");
});

// =========================================================================
// 5. KONTRAK generateCapaianKompetensi (PH1-PH6, anti-placeholder, EDP/ADP)
// =========================================================================
await runTest("generateCapaianKompetensi: PH1–PH6, bebas placeholder 'Materi PH 5/6', & dukungan EDP/ADP", () => {
  // PH1-PH6 dengan PH6 tertinggi dan PH5 terendah tanpa teks materi eksplisit (tidak boleh bocor "Materi PH 5/6")
  const noPlaceholderLeak = generateCapaianKompetensi(
    {
      kode_mapel: "MTK",
      materi_1: "Aljabar",
      nilai_harian_1: 82,
      nilai_harian_5: 62,
      nilai_harian_6: 95,
    },
    { kkm: 75, namaMapel: "Matematika" }
  );
  assert.equal(/materi ph\s*[1-6]/i.test(noPlaceholderLeak), false, "Tidak boleh membocorkan teks placeholder Materi PH 1-6");
  assert.ok(noPlaceholderLeak.includes("materi Lingkup 6"));
  assert.ok(noPlaceholderLeak.includes("materi Lingkup 5"));

  // Pastikan simpanNilaiBatch juga membersihkan placeholder "Materi PH 5" / "Materi PH 6"
  localStorage.clear();
  const sampleStudent = getSiswaByKelas("mts", "VII-A")[0];
  assert.ok(sampleStudent, "Seed siswa VII-A harus tersedia");
  simpanNilaiBatch("mts", "2026/2027", "1", "MTK", [
    {
      madrasah_id: "mts",
      tahun_ajaran: "2026/2027",
      semester: "1",
      kode_mapel: "MTK",
      nis: sampleStudent.nis,
      nama_siswa: sampleStudent.nama_siswa,
      materi_1: "Bilangan Bulat",
      nilai_harian_1: 85,
      materi_5: "Materi PH 5",
      nilai_harian_5: 65,
      materi_6: "Materi PH 6",
      nilai_harian_6: 92,
      nilai_uts: 80,
      nilai_uas: 84,
    },
  ]);
  const storedMtk = getNilaiByKelasMapel("mts", "2026/2027", "1", "VII-A", "MTK");
  const savedItem = storedMtk.find((s) => s.nis === sampleStudent.nis);
  assert.ok(savedItem, "Item tersimpan harus ditemukan kembali");
  assert.equal(savedItem.materi_5, "");
  assert.equal(savedItem.materi_6, "");
  assert.equal(/materi ph\s*[56]/i.test(savedItem.catatan_mapel), false);

  // EDP (default label keterampilan Reading/Speaking/Listening/Writing)
  const edpDesc = generateCapaianKompetensi(
    {
      kode_mapel: "EDP",
      nilai_harian_1: 92,
      nilai_harian_2: 72,
      nilai_harian_3: 84,
      nilai_harian_4: 86,
    },
    { kkm: 80, namaMapel: "English Development Program" }
  );
  assert.ok(edpDesc.includes("keterampilan Reading"));
  assert.ok(edpDesc.includes("keterampilan Speaking"));

  // ADP (fallback sub_skills saat PH1-PH6 kosong)
  const adpFallback = generateCapaianKompetensi(
    {
      kode_mapel: "ADP",
      sub_skills: { reading: 90, speaking: 90, listening: 92, writing: 92 },
    },
    { kkm: 80, namaMapel: "Arabic Development Program" }
  );
  assert.ok(adpFallback.includes("Arabic Development Program"));
  assert.ok(adpFallback.toLowerCase().includes("sangat baik"));
});

// =========================================================================
// 6. KONTRAK OFFICIAL RDM EXPORT (excelHandler.ts)
// =========================================================================
await runTest("Kontrak Ekspor RDM Resmi: SUM 1..15, SAS 1, kelas bertitik (VII.D / X.1), katrol KKM 75/80 max 98, 0 NaN", async () => {
  assert.equal(formatRdmKelas("VII-D"), "VII.D");
  assert.equal(formatRdmKelas("VII D"), "VII.D");
  assert.equal(formatRdmKelas("Kelas X-1"), "X.1");
  assert.equal(formatRdmKelas("X 1"), "X.1");

  const sampleMtk = [
    {
      madrasah_id: "mts",
      tahun_ajaran: "2026/2027",
      semester: "1",
      kode_mapel: "MTK",
      nis: "1001",
      nisn: "001001",
      nama_siswa: "Budi",
      materi_1: "Aljabar",
      nilai_harian_1: 50,
      nilai_harian_2: 0,
      nilai_uts: 60,
      nilai_uas: 55,
      nilai_akhir: 54,
    },
    {
      madrasah_id: "mts",
      tahun_ajaran: "2026/2027",
      semester: "1",
      kode_mapel: "MTK",
      nis: "1002",
      nisn: "001002",
      nama_siswa: "Ani",
      materi_1: "Aljabar",
      nilai_harian_1: 80,
      nilai_harian_2: null,
      nilai_uts: 82,
      nilai_uas: 85,
      nilai_akhir: 82,
    },
    {
      madrasah_id: "mts",
      tahun_ajaran: "2026/2027",
      semester: "1",
      kode_mapel: "MTK",
      nis: "1003",
      nisn: "001003",
      nama_siswa: "Citra",
      materi_1: "Aljabar",
      nilai_harian_1: 0,
      nilai_uts: 0,
      nilai_uas: 0,
      nilai_akhir: 0,
    },
  ];

  // A. Sumatif 15 sheet (SUM 1 .. SUM 15), kelas VII-D -> VII.D, KKM 75 (Matematika)
  const wbSum = await buildRdmSiapUnggahWorkbook({
    kelas: "VII-D",
    kodeMapel: "MTK",
    namaMapel: "Matematika",
    semester: "1",
    tahun: "2026/2027",
    dataNilai: sampleMtk,
    format: "sumatif",
    applyKatrol: true,
    useStandardKkm: true,
  });

  assert.equal(wbSum.worksheets.length, 15, "Ekspor Sumatif RDM wajib memiliki tepat 15 sheet");
  assert.deepEqual(
    wbSum.worksheets.map((w) => w.name),
    Array.from({ length: 15 }, (_, i) => `SUM ${i + 1}`)
  );

  const sum1 = wbSum.getWorksheet("SUM 1");
  assert.equal(sum1.getCell("E2").value, "VII.D/Matematika");
  assert.equal(sum1.getCell("C5").value, 75, "KKTP/KKM standar Matematika di SUM 1 harus 75");
  // Sorted A-Z: Ani (80->98), Budi (50->75), Citra (0->null)
  assert.equal(sum1.getCell("E7").value, "ANI");
  assert.equal(sum1.getCell("F7").value, 98);
  assert.equal(sum1.getCell("E8").value, "BUDI");
  assert.equal(sum1.getCell("F8").value, 75);
  assert.equal(sum1.getCell("E9").value, "CITRA");
  assert.equal(sum1.getCell("F9").value, null);
  assertNoNaNInWorkbook(wbSum);

  // B. SAS 1 sheet untuk MA (kelas X-1 -> X.1, Fikih KKM standar = 80, katrol <= 98)
  const sampleFikih = [
    {
      madrasah_id: "ma",
      tahun_ajaran: "2026/2027",
      semester: "1",
      kode_mapel: "FK",
      nis: "2001",
      nama_siswa: "Zaki",
      nilai_uas: 60,
      nilai_akhir: 60,
    },
    {
      madrasah_id: "ma",
      tahun_ajaran: "2026/2027",
      semester: "1",
      kode_mapel: "FK",
      nis: "2002",
      nama_siswa: "Alya",
      nilai_uas: 88,
      nilai_akhir: 88,
    },
  ];
  const wbSas = await buildRdmSiapUnggahWorkbook({
    kelas: "X-1",
    kodeMapel: "FK",
    namaMapel: "Fikih",
    semester: "1",
    tahun: "2026/2027",
    dataNilai: sampleFikih,
    format: "sas",
    applyKatrol: true,
    useStandardKkm: true,
  });
  assert.equal(wbSas.worksheets.length, 1);
  assert.equal(wbSas.worksheets[0].name, "SAS 1");
  const sas1 = wbSas.getWorksheet("SAS 1");
  assert.equal(sas1.getCell("E2").value, "X.1/Fikih");
  assert.equal(sas1.getCell("E7").value, "ALYA");
  assert.equal(sas1.getCell("F7").value, 98);
  assert.equal(sas1.getCell("E8").value, "ZAKI");
  assert.equal(sas1.getCell("F8").value, 80);
  assertNoNaNInWorkbook(wbSas);
});

// =========================================================================
// 7. KONTRAK HAK AKSES PEMBINA EKSKUL (isUserAppointedPembina)
// =========================================================================
await runTest("isUserAppointedPembina: cocokkan nama/@username, beri akses admin, tolak non-pembina", () => {
  const adminUser = { id: "u-adm", username: "admin.mts", nama_user: "Admin MTs", role: "admin", madrasah_id: "mts" };
  const superAdmin = { id: "u-sup", username: "super", nama_user: "Super", role: "guru", is_super_admin: true, madrasah_id: "mts" };
  const pembinaGuru = { id: "u-g1", username: "ust.farhan", nama_user: "Farhan Hakim", role: "guru", madrasah_id: "mts" };
  const otherGuru = { id: "u-g2", username: "ibu.siti", nama_user: "Siti Aminah", role: "guru", madrasah_id: "mts" };
  const waliUser = { id: "u-w1", username: "wali.7a", nama_user: "Ahmad Fauzi", role: "wali_kelas", madrasah_id: "mts" };

  assert.equal(isUserAppointedPembina(adminUser, "Pembina Lain"), true);
  assert.equal(isUserAppointedPembina(superAdmin, ""), true);

  // Pencocokan berdasarkan nama lengkap, @username, dan multi-pembina
  assert.equal(isUserAppointedPembina(pembinaGuru, "Farhan Hakim"), true);
  assert.equal(isUserAppointedPembina(pembinaGuru, "@ust.farhan"), true);
  assert.equal(isUserAppointedPembina(pembinaGuru, "Ibu Rina, Farhan Hakim (@ust.farhan)"), true);
  assert.equal(isUserAppointedPembina(pembinaGuru, "Pak Budi; ust.farhan"), true);

  // Penolakan non-pembina / kosong / null
  assert.equal(isUserAppointedPembina(otherGuru, "Farhan Hakim (@ust.farhan)"), false);
  assert.equal(isUserAppointedPembina(waliUser, "Farhan Hakim"), false);
  assert.equal(isUserAppointedPembina(pembinaGuru, ""), false);
  assert.equal(isUserAppointedPembina(pembinaGuru, undefined), false);
  assert.equal(isUserAppointedPembina(null, "@ust.farhan"), false);
});

// =========================================================================
// 8. KOMPATIBILITAS DATA TERSIMPAN LEGACY (NilaiMapelItem lawas tanpa field opsional)
// =========================================================================
await runTest("Kompatibilitas data tersimpan legacy: NilaiMapelItem lama tanpa PH5/PH6/field opsional bebas crash & NaN", async () => {
  const legacyRecord = {
    id: "legacy-1",
    madrasah_id: "mts",
    tahun_ajaran: "2025/2026",
    semester: "1",
    kode_mapel: "IPA",
    nis: "15009",
    nama_siswa: "Dewi Sartika",
    materi_1: "Pengukuran",
    nilai_harian_1: 78,
    materi_2: "Zat dan Wujudnya",
    nilai_harian_2: 84,
    materi_3: "",
    nilai_harian_3: 0,
    materi_4: "",
    nilai_harian_4: 0,
    nilai_uts: 80,
    nilai_uas: 82,
    nilai_akhir: 81,
    catatan_mapel: "",
  };

  const calc = calculateNilaiMapel(legacyRecord, { bobot_formatif: 50, bobot_sts: 25, bobot_sas: 25 }, { kkm: 75, useOlahan: true });
  assert.equal(calc.filledFormatifCount, 2);
  assert.equal(calc.avgFormatif, 81);
  assert.equal(calc.nilaiAkhirMurni, 81);
  assert.equal(calc.nilaiAkhirOlahan, 81);
  assert.equal(Number.isNaN(calc.nilaiAkhir), false);

  const desc = generateCapaianKompetensi(legacyRecord, { kkm: 75, namaMapel: "Ilmu Pengetahuan Alam" });
  assert.ok(desc.includes("Zat dan Wujudnya"));
  assert.ok(desc.includes("Pengukuran"));

  const diff = computeImportDiff([legacyRecord], [{ nis: "15009", nama_siswa: "Dewi Sartika", nilai_harian_3: 86 }]);
  const res = {};
  diff.cellDiffs.forEach((d) => (res[d.id] = d.resolution));
  const merged = applyImportDiff([legacyRecord], diff, res).mergedData;
  assert.equal(merged[0].nilai_harian_3, 86);
  assert.equal(Number.isNaN(merged[0].nilai_akhir), false);

  localStorage.clear();
  const saveRes = simpanNilaiBatch("mts", "2025/2026", "1", "IPA", [legacyRecord]);
  assert.equal(saveRes.success, true);

  const wb = await buildRdmSiapUnggahWorkbook({
    kelas: "VII-A",
    kodeMapel: "IPA",
    namaMapel: "Ilmu Pengetahuan Alam",
    semester: "1",
    tahun: "2025/2026",
    dataNilai: [legacyRecord],
    format: "sumatif",
    applyKatrol: true,
    useStandardKkm: true,
  });
  assert.equal(wb.worksheets.length, 15);
  assertNoNaNInWorkbook(wb);
});

console.log("\n=================================================================");
console.log(`HASIL AKHIR: ${passedCount}/${totalCount} TEST KONTRAK AKADEMIK LULUS!`);
console.log("=================================================================");
