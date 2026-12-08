/**
 * SUITE UJI OTOMATIS: MESIN IMPOR NILAI INKREMENTAL (A9 - 12 Skenario)
 * Jalankan: node scripts/test-import-engine.mjs
 */

import assert from "node:assert/strict";

// Mock localStorage for Node environment
class MockLocalStorage {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return this.store[key] || null;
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
globalThis.window = {};

// Import modul yang diuji
const {
  extractExcelCellValue,
  normalizeNis,
  normalizeStudentName,
  parseCellValue,
  computeImportDiff,
  applyImportDiff,
  saveImportSnapshot,
  getImportHistory,
  rollbackImport,
} = await import("../src/lib/excel/importEngine.js").catch(async () => {
  // Jika import .js gagal di ESM/TS, kita load dengan path relatif transpilasi atau dynamic
  return await import("../src/lib/excel/importEngine.ts");
});

const {
  calculateNilaiMapel,
  calculateProportionalWeights,
  validateAndNormalizeBobot,
  generateCapaianKompetensi,
  evaluateKKTPScore,
  isLanguageDevMapel,
} = await import("../src/lib/grading.ts");

console.log("===============================================================");
console.log("🚀 MEMULAI PENGUJIAN OTOMATIS: 21 SKENARIO IMPOR, PH6, BOBOT & DESKRIPSI");
console.log("===============================================================\n");

let passedCount = 0;
let totalCount = 21;

function runTest(num, name, fn) {
  try {
    fn();
    console.log(`✅ [TEST ${num}/${totalCount} PASSED] ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`❌ [TEST ${num}/${totalCount} FAILED] ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// Data awal kelas VII-A (3 siswa)
const initialStudents = [
  {
    madrasah_id: "mts",
    tahun_ajaran: "2026/2027",
    semester: "1",
    kode_mapel: "matematika",
    nis: "16001",
    nama_siswa: "Ahmad Dahlan",
    materi_1: "Bilangan Bulat",
    nilai_harian_1: 0,
    nilai_harian_2: 0,
    nilai_harian_3: 0,
    nilai_harian_4: 0,
    nilai_uts: 0,
    nilai_uas: 0,
    nilai_akhir: 0,
    predikat: "D",
    catatan_mapel: "",
  },
  {
    madrasah_id: "mts",
    tahun_ajaran: "2026/2027",
    semester: "1",
    kode_mapel: "matematika",
    nis: "16002",
    nama_siswa: "Budi Santoso",
    materi_1: "Bilangan Bulat",
    nilai_harian_1: 0,
    nilai_harian_2: 0,
    nilai_harian_3: 0,
    nilai_harian_4: 0,
    nilai_uts: 0,
    nilai_uas: 0,
    nilai_akhir: 0,
    predikat: "D",
    catatan_mapel: "",
  },
  {
    madrasah_id: "mts",
    tahun_ajaran: "2026/2027",
    semester: "1",
    kode_mapel: "matematika",
    nis: "016003", // Dengan leading zero
    nama_siswa: "Citra Dewi Lestari",
    materi_1: "Bilangan Bulat",
    nilai_harian_1: 0,
    nilai_harian_2: 0,
    nilai_harian_3: 0,
    nilai_harian_4: 0,
    nilai_uts: 0,
    nilai_uas: 0,
    nilai_akhir: 0,
    predikat: "D",
    catatan_mapel: "",
  },
];

let state = JSON.parse(JSON.stringify(initialStudents));

// -------------------------------------------------------------
// SKENARIO 1: Impor materi 1–2 -> nilai tersimpan
// -------------------------------------------------------------
runTest(1, "Impor materi 1–2 -> nilai tersimpan dengan benar", () => {
  const incomingCycle1 = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_1: 85, nilai_harian_2: 90 },
    { nis: "16002", nama_siswa: "Budi Santoso", nilai_harian_1: 78, nilai_harian_2: 82 },
    { nis: "16003", nama_siswa: "Citra Dewi Lestari", nilai_harian_1: 92, nilai_harian_2: 88 },
  ];

  const diff = computeImportDiff(state, incomingCycle1, { fileName: "siklus_1_harian1_2.xlsx" });
  assert.equal(diff.summary.newCount, 6, "Harus ada 6 nilai baru (3 siswa x 2 nilai)");
  assert.equal(diff.summary.conflictCount, 0, "Tidak boleh ada konflik");

  const resolutions = {};
  diff.cellDiffs.forEach(d => (resolutions[d.id] = d.resolution));

  const applyRes = applyImportDiff(state, diff, resolutions);
  state = applyRes.mergedData;

  const s1 = state.find(s => s.nis === "16001");
  assert.equal(s1.nilai_harian_1, 85);
  assert.equal(s1.nilai_harian_2, 90);
  assert.equal(s1.nilai_harian_3, 0);
  assert.equal(s1.nilai_harian_4, 0);
});

// -------------------------------------------------------------
// SKENARIO 2: Impor materi 3–4 -> materi 1–2 tetap ada, 3–4 bertambah
// -------------------------------------------------------------
runTest(2, "Impor materi 3–4 berkala -> nilai 1–2 tetap aman, 3–4 bertambah", () => {
  const incomingCycle2 = [
    // File hanya berisi Harian 3 dan 4; kolom H1, H2, UTS, UAS kosong
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_3: 88, nilai_harian_4: 94 },
    { nis: "16002", nama_siswa: "Budi Santoso", nilai_harian_3: 75, nilai_harian_4: 80 },
    { nis: "16003", nama_siswa: "Citra Dewi Lestari", nilai_harian_3: 90, nilai_harian_4: 95 },
  ];

  const diff = computeImportDiff(state, incomingCycle2, { fileName: "siklus_2_harian3_4.xlsx" });
  assert.equal(diff.summary.newCount, 6, "Harus mendeteksi 6 nilai baru untuk H3 & H4");
  assert.equal(diff.summary.conflictCount, 0, "Tidak ada konflik karena H3 & H4 sebelumnya belum diisi");

  const resolutions = {};
  diff.cellDiffs.forEach(d => (resolutions[d.id] = d.resolution));

  const applyRes = applyImportDiff(state, diff, resolutions);
  state = applyRes.mergedData;

  const s1 = state.find(s => s.nis === "16001");
  assert.equal(s1.nilai_harian_1, 85, "Nilai H1 lama tidak boleh hilang!");
  assert.equal(s1.nilai_harian_2, 90, "Nilai H2 lama tidak boleh hilang!");
  assert.equal(s1.nilai_harian_3, 88, "Nilai H3 baru harus terisi!");
  assert.equal(s1.nilai_harian_4, 94, "Nilai H4 baru harus terisi!");
});

// -------------------------------------------------------------
// SKENARIO 3: Impor ulang file yang sama persis -> 0 perubahan, idempotent
// -------------------------------------------------------------
runTest(3, "Impor ulang file yang sama persis -> 0 perubahan, idempotent", () => {
  const incomingCycle2Repeat = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_3: 88, nilai_harian_4: 94 },
    { nis: "16002", nama_siswa: "Budi Santoso", nilai_harian_3: 75, nilai_harian_4: 80 },
    { nis: "16003", nama_siswa: "Citra Dewi Lestari", nilai_harian_3: 90, nilai_harian_4: 95 },
  ];

  const diff = computeImportDiff(state, incomingCycle2Repeat, { fileName: "siklus_2_harian3_4.xlsx" });
  assert.equal(diff.summary.sameCount, 6, "Semua 6 nilai harus terdeteksi SAME");
  assert.equal(diff.summary.newCount, 0, "Tidak boleh ada nilai NEW");
  assert.equal(diff.summary.conflictCount, 0, "Tidak boleh ada konflik");

  const resolutions = {};
  diff.cellDiffs.forEach(d => (resolutions[d.id] = d.resolution));

  const applyRes = applyImportDiff(state, diff, resolutions);
  assert.equal(applyRes.appliedCount, 0, "Jumlah perubahan yang diterapkan harus 0 (idempotent)");
});

// -------------------------------------------------------------
// SKENARIO 4: Impor file dengan nilai berbeda -> deteksi konflik & hormati pilihan guru
// -------------------------------------------------------------
runTest(4, "Impor file dengan nilai berbeda -> muncul konflik, pilihan guru dihormati", () => {
  const incomingConflict = [
    // Ahmad Dahlan H1 lama = 85, file baru = 95
    // Budi Santoso H1 lama = 78, file baru = 88
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_1: 95 },
    { nis: "16002", nama_siswa: "Budi Santoso", nilai_harian_1: 88 },
  ];

  const diff = computeImportDiff(state, incomingConflict);
  assert.equal(diff.summary.conflictCount, 2, "Harus ada 2 konflik terdeteksi");

  // Kasus 4a: Guru memilih 'use_old' (pertahankan nilai lama) untuk Ahmad Dahlan,
  // dan 'use_new' (pakai nilai baru) untuk Budi Santoso
  const resolutions = {
    "16001_nilai_harian_1": "use_old",
    "16002_nilai_harian_1": "use_new",
  };

  const applyRes = applyImportDiff(state, diff, resolutions);
  const updatedState = applyRes.mergedData;

  const s1 = updatedState.find(s => s.nis === "16001");
  const s2 = updatedState.find(s => s.nis === "16002");

  assert.equal(s1.nilai_harian_1, 85, "Ahmad Dahlan harus tetap 85 sesuai opsi 'use_old'");
  assert.equal(s2.nilai_harian_1, 88, "Budi Santoso harus terupdate ke 88 sesuai opsi 'use_new'");

  state = updatedState;
});

// -------------------------------------------------------------
// SKENARIO 5: Impor file dengan sel kosong di tengah -> nilai lama TIDAK hilang
// -------------------------------------------------------------
runTest(5, "Impor file dengan sel kosong di tengah -> nilai lama di sel tersebut TIDAK hilang", () => {
  const incomingPartial = [
    // H1 diisi 85, H2 dikosongkan/null, H3 null, H4 diisi 99
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_1: 85, nilai_harian_2: "", nilai_harian_3: null, nilai_harian_4: 99 },
  ];

  const diff = computeImportDiff(state, incomingPartial);
  const resolutions = {};
  diff.cellDiffs.forEach(d => (resolutions[d.id] = d.resolution));

  // H4 beda (lama 94, baru 99) -> update ke 99
  resolutions["16001_nilai_harian_4"] = "use_new";

  const applyRes = applyImportDiff(state, diff, resolutions);
  const s1 = applyRes.mergedData.find(s => s.nis === "16001");

  assert.equal(s1.nilai_harian_1, 85, "H1 aman");
  assert.equal(s1.nilai_harian_2, 90, "H2 lama (90) TIDAK boleh terhapus karena sel di file kosong!");
  assert.equal(s1.nilai_harian_3, 88, "H3 lama (88) TIDAK boleh terhapus karena sel di file null!");
  assert.equal(s1.nilai_harian_4, 99, "H4 terupdate ke 99");

  state = applyRes.mergedData;
});

// -------------------------------------------------------------
// SKENARIO 6: Impor file dengan token 'HAPUS' -> nilai lama terhapus
// -------------------------------------------------------------
runTest(6, "Impor file dengan token 'HAPUS' -> nilai lama terhapus setelah dikonfirmasi", () => {
  const incomingDelete = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_4: "HAPUS" },
    { nis: "16002", nama_siswa: "Budi Santoso", nilai_harian_4: "[KOSONGKAN]" },
  ];

  const diff = computeImportDiff(state, incomingDelete);
  assert.equal(diff.summary.deleteCount, 2, "Harus mendeteksi 2 token delete");

  const resolutions = {};
  diff.cellDiffs.forEach(d => (resolutions[d.id] = d.resolution));

  const applyRes = applyImportDiff(state, diff, resolutions);
  const s1 = applyRes.mergedData.find(s => s.nis === "16001");
  const s2 = applyRes.mergedData.find(s => s.nis === "16002");

  assert.equal(s1.nilai_harian_4, 0, "H4 Ahmad Dahlan harus berhasil direset/dihapus");
  assert.equal(s2.nilai_harian_4, 0, "H4 Budi Santoso harus berhasil direset/dihapus");

  state = applyRes.mergedData;
});

// -------------------------------------------------------------
// SKENARIO 7: Nilai 0 di file diperlakukan sebagai nilai sah 0, BUKAN sel kosong
// -------------------------------------------------------------
runTest(7, "Nilai 0 di file diperlakukan sebagai nilai sah 0, BUKAN sebagai sel kosong", () => {
  const parsedZero = parseCellValue(0);
  assert.equal(parsedZero.isBlank, false, "0 bukan blank");
  assert.equal(parsedZero.numericValue, 0, "Harus bernilai 0");

  const parsedZeroStr = parseCellValue("0");
  assert.equal(parsedZeroStr.isBlank, false, "'0' bukan blank");
  assert.equal(parsedZeroStr.numericValue, 0, "Harus bernilai 0");

  // Siswa mendapat nilai 0 pada UTS
  const incomingZero = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_uts: 0 },
  ];

  const diff = computeImportDiff(state, incomingZero);
  const utsDiff = diff.cellDiffs.find(d => d.field === "nilai_uts");
  assert.ok(utsDiff, "Diff UTS harus ada");
  assert.equal(utsDiff.newValue, 0, "Nilai baru harus 0");

  const resolutions = { [utsDiff.id]: "use_new" };
  const applyRes = applyImportDiff(state, diff, resolutions);
  const s1 = applyRes.mergedData.find(s => s.nis === "16001");
  assert.equal(s1.nilai_uts, 0, "Nilai UTS 0 sah tersimpan");
});

// -------------------------------------------------------------
// SKENARIO 8: Siswa dengan nama sedikit berbeda tetap cocok lewat normalisasi
// -------------------------------------------------------------
runTest(8, "Siswa dengan variasi penulisan nama / spasi tetap cocok via normalisasi", () => {
  const incomingVariations = [
    // Ahmad Dahlan ditulis dengan spasi berlebih dan huruf kapital acak tanpa NIS
    { nama_siswa: "  AHMAD   DAHLAN  ", nilai_uts: 85 },
    // Citra Dewi Lestari dengan NIS tanpa leading zero ('16003' vs '016003')
    { nis: "16003", nama_siswa: "citra dewi lestari.", nilai_uts: 90 },
  ];

  const diff = computeImportDiff(state, incomingVariations);
  assert.equal(diff.summary.matchedStudentsCount, 2, "Kedua siswa harus cocok");
  assert.equal(diff.summary.unmatchedRowsCount, 0, "Tidak boleh ada unmatched rows");

  const resolutions = {};
  diff.cellDiffs.forEach(d => (resolutions[d.id] = "use_new"));
  const applyRes = applyImportDiff(state, diff, resolutions);
  state = applyRes.mergedData;

  const s1 = state.find(s => s.nis === "16001");
  const s3 = state.find(s => s.nis === "016003");
  assert.equal(s1.nilai_uts, 85, "Ahmad Dahlan cocok dan terupdate");
  assert.equal(s3.nilai_uts, 90, "Citra Dewi Lestari cocok via NIS stripped leading zero");
});

// -------------------------------------------------------------
// SKENARIO 9: Baris dengan nama tidak dikenal masuk 'Baris bermasalah'
// -------------------------------------------------------------
runTest(9, "Baris tidak dikenal masuk daftar 'Baris bermasalah', tidak membuat siswa liar", () => {
  const incomingUnknown = [
    { nis: "99999", nama_siswa: "Siswa Hantu dari Kelas Lain", nilai_harian_1: 100 },
    { nama_siswa: "Orang Asing Tanpa NIS", nilai_harian_1: 80 },
  ];

  const diff = computeImportDiff(state, incomingUnknown);
  assert.equal(diff.summary.unmatchedRowsCount, 2, "Harus ada 2 baris bermasalah");
  assert.equal(diff.unmatchedRows[0].rawNis, "99999");
  assert.ok(diff.unmatchedRows[0].reason.includes("tidak terdaftar"));

  // Verifikasi siswa asli tidak bertambah
  assert.equal(state.length, 3, "Jumlah siswa tetap 3, tidak membuat siswa baru secara liar");
});

// -------------------------------------------------------------
// SKENARIO 10: Nilai tidak valid (>100, negatif, teks salah) ditolak dengan pesan error
// -------------------------------------------------------------
runTest(10, "Nilai tidak valid (angka > 100, negatif, teks bukan angka) ditolak dengan pesan error", () => {
  const incomingInvalid = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_uas: 150 }, // > 100
    { nis: "16002", nama_siswa: "Budi Santoso", nilai_uas: -10 }, // negatif
    { nis: "016003", nama_siswa: "Citra Dewi Lestari", nilai_uas: "Lulus" }, // bukan angka & bukan token hapus
  ];

  const diff = computeImportDiff(state, incomingInvalid);
  assert.equal(diff.summary.invalidCount, 3, "Harus ada 3 nilai tidak valid terdeteksi");

  const err1 = diff.cellDiffs.find(d => d.nis === "16001" && d.field === "nilai_uas");
  assert.ok(err1.errorMessage.includes("0 - 100"));

  const err3 = diff.cellDiffs.find(d => d.nis === "016003" && d.field === "nilai_uas");
  assert.ok(err3.errorMessage.includes("bukan angka"));

  // Saat diterapkan, nilai invalid dilewati otomatis
  const applyRes = applyImportDiff(state, diff, {});
  const s1 = applyRes.mergedData.find(s => s.nis === "16001");
  assert.equal(s1.nilai_uas, 0, "Nilai UAS invalid tidak diterapkan ke data");
});

// -------------------------------------------------------------
// SKENARIO 11: Fitur Urungkan Impor (Undo) -> kembali ke snapshot sebelumnya
// -------------------------------------------------------------
runTest(11, "Jalankan 'Urungkan impor ini' -> seluruh data kembali persis ke snapshot sebelumnya", () => {
  const previousSnapshot = JSON.parse(JSON.stringify(state));

  // Lakukan impor UAS
  const incomingUas = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_uas: 88 },
    { nis: "16002", nama_siswa: "Budi Santoso", nilai_uas: 79 },
    { nis: "016003", nama_siswa: "Citra Dewi Lestari", nilai_uas: 92 },
  ];

  const diff = computeImportDiff(state, incomingUas, { fileName: "uas_semester_1.xlsx" });
  const resolutions = {};
  diff.cellDiffs.forEach(d => (resolutions[d.id] = "use_new"));
  const applyRes = applyImportDiff(state, diff, resolutions);
  const appliedSnapshot = applyRes.mergedData;

  // Simpan snapshot
  const savedRecord = saveImportSnapshot(
    "mts",
    "matematika",
    "VII A",
    "2026/2027",
    "1",
    "uas_semester_1.xlsx",
    previousSnapshot,
    appliedSnapshot,
    "Impor 3 Nilai UAS"
  );

  assert.ok(savedRecord, "Snapshot harus tersimpan");
  const history = getImportHistory("mts", "matematika", "VII A", "2026/2027", "1");
  assert.equal(history.length, 1, "Riwayat impor harus bertambah 1");

  // Sekarang lakukan Rollback (Undo)
  const rollbackRes = rollbackImport("mts", "matematika", "VII A", savedRecord.id, "2026/2027", "1", false);
  assert.equal(rollbackRes.success, true, "Rollback harus sukses");
  assert.deepEqual(rollbackRes.restoredData, previousSnapshot, "Data hasil restore harus identik dengan snapshot lama");

  state = rollbackRes.restoredData;
  const s1 = state.find(s => s.nis === "16001");
  assert.equal(s1.nilai_uas, 0, "Nilai UAS kembali ke 0 (kondisi sebelum impor UAS)");
});

// -------------------------------------------------------------
// SKENARIO 12: Impor 3 format template RDM bergantian -> terakumulasi tanpa saling menimpa
// -------------------------------------------------------------
runTest(12, "Impor 3 format template RDM (Formatif, PTS, PAS) bergantian -> semua terakumulasi", () => {
  // Reset kelas baru
  let rdmState = JSON.parse(JSON.stringify(initialStudents));

  // 1. Unggah Template RDM Formatif (PH 1 & PH 2)
  const rdmPH = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_1: 80, nilai_harian_2: 85 },
  ];
  const diffPH = computeImportDiff(rdmState, rdmPH, { fileName: "RDM_Formatif_PH.xlsx" });
  const resPH = {};
  diffPH.cellDiffs.forEach(d => (resPH[d.id] = "use_new"));
  rdmState = applyImportDiff(rdmState, diffPH, resPH).mergedData;

  // 2. Unggah Template RDM PTS (Hanya UTS)
  const rdmPTS = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_uts: 90 },
  ];
  const diffPTS = computeImportDiff(rdmState, rdmPTS, { fileName: "RDM_PTS_STS.xlsx" });
  const resPTS = {};
  diffPTS.cellDiffs.forEach(d => (resPTS[d.id] = "use_new"));
  rdmState = applyImportDiff(rdmState, diffPTS, resPTS).mergedData;

  // 3. Unggah Template RDM PAS (Hanya UAS)
  const rdmPAS = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_uas: 92 },
  ];
  const diffPAS = computeImportDiff(rdmState, rdmPAS, { fileName: "RDM_PAS_SAS.xlsx" });
  const resPAS = {};
  diffPAS.cellDiffs.forEach(d => (resPAS[d.id] = "use_new"));
  rdmState = applyImportDiff(rdmState, diffPAS, resPAS).mergedData;

  // Verifikasi akumulasi akhir
  const finalS1 = rdmState.find(s => s.nis === "16001");
  assert.equal(finalS1.nilai_harian_1, 80, "Harian 1 dari RDM PH tetap ada");
  assert.equal(finalS1.nilai_harian_2, 85, "Harian 2 dari RDM PH tetap ada");
  assert.equal(finalS1.nilai_uts, 90, "UTS dari RDM PTS tetap ada");
  assert.equal(finalS1.nilai_uas, 92, "UAS dari RDM PAS tetap ada");
  assert.ok(finalS1.nilai_akhir > 0, "Nilai akhir terhitung dengan benar");
});

// -------------------------------------------------------------
// SKENARIO 13: Unwrap objek sel ExcelJS (formula, richText, error, desimal koma)
// -------------------------------------------------------------
runTest(13, "Unwrap sel ExcelJS ({ formula, result }, { richText }, { error }, desimal koma)", () => {
  assert.equal(extractExcelCellValue({ formula: "AVERAGE(B7:E7)", result: 88 }), 88);
  assert.equal(extractExcelCellValue({ richText: [{ text: "9" }, { text: "2" }] }), "92");
  assert.equal(extractExcelCellValue({ text: "Ahmad", hyperlink: "mailto:a@b.com" }), "Ahmad");

  const parsedFormula = parseCellValue({ formula: "ROUND(87.6,0)", result: 88 });
  assert.equal(parsedFormula.isInvalid, false);
  assert.equal(parsedFormula.numericValue, 88);

  const parsedComma = parseCellValue("85,5");
  assert.equal(parsedComma.isInvalid, false);
  assert.equal(parsedComma.numericValue, 85.5);

  const parsedErr = parseCellValue({ formula: "1/0", result: { error: "#DIV/0!" } });
  assert.equal(parsedErr.isInvalid, true, "Sel error Excel harus ditolak sebagai INVALID");
});

// -------------------------------------------------------------
// SKENARIO 14: Isolasi periode (tahun/semester) & proteksi lock pada Riwayat Impor/Undo
// -------------------------------------------------------------
runTest(14, "Riwayat Impor terisolasi per tahun/semester & Rollback ditolak saat terkunci", () => {
  localStorage.clear();
  const snap1 = saveImportSnapshot(
    "mts",
    "matematika",
    "VII-A",
    "2026/2027",
    "1",
    "sem1.xlsx",
    initialStudents,
    initialStudents,
    "Impor Sem 1"
  );
  assert.ok(snap1);

  const histSem1 = getImportHistory("mts", "matematika", "VII A", "2026/2027", "1");
  const histSem2 = getImportHistory("mts", "matematika", "VII-A", "2026/2027", "2");
  assert.equal(histSem1.length, 1, "Sem 1 harus memiliki 1 riwayat (normalisasi kelas VII-A vs VII A)");
  assert.equal(histSem2.length, 0, "Sem 2 TIDAK boleh melihat riwayat impor Sem 1");

  const blockedRes = rollbackImport("mts", "matematika", "VII-A", snap1.id, "2026/2027", "1", true);
  assert.equal(blockedRes.success, false, "Rollback harus ditolak ketika status nilai terkunci (isLocked=true)");
});

// -------------------------------------------------------------
// SKENARIO 15: Deduplikasi baris siswa ganda & pembatalan DELETE (use_old)
// -------------------------------------------------------------
runTest(15, "Deduplikasi baris siswa ganda & opsi Pertahankan pada sel DELETE", () => {
  const base = JSON.parse(JSON.stringify(initialStudents));
  base[0].nilai_harian_1 = 80;
  base[0].nilai_harian_2 = 90;

  const incomingDup = [
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_1: 85, nilai_harian_2: "HAPUS" },
    { nis: "16001", nama_siswa: "Ahmad Dahlan", nilai_harian_1: 95 },
  ];

  const diff = computeImportDiff(base, incomingDup);
  const h1Diffs = diff.cellDiffs.filter(d => d.id === "16001_nilai_harian_1");
  assert.equal(h1Diffs.length, 1, "Tidak boleh ada duplikasi diff.id untuk siswa & field yang sama");
  assert.equal(h1Diffs[0].newValue, 95, "Baris terakhir yang non-kosong harus menang");

  // Guru menolak hapus H2 (pilih 'use_old') dan menerima H1 baru (95)
  const applyRes = applyImportDiff(base, diff, {
    "16001_nilai_harian_1": "use_new",
    "16001_nilai_harian_2": "use_old",
  });
  const s1 = applyRes.mergedData.find(s => s.nis === "16001");
  assert.equal(s1.nilai_harian_1, 95);
  assert.equal(s1.nilai_harian_2, 90, "H2 harus dipertahankan saat guru menolak DELETE");
});

// -------------------------------------------------------------
// SKENARIO 16: Kontrak grading.ts (Bobot 0%, materi tanpa skor, Mode Ringkas, EDP/ADP sub_skills)
// -------------------------------------------------------------
runTest(16, "Kontrak grading.ts: bobot 0%, materi tanpa skor, Mode Ringkas & EDP/ADP sub_skills", () => {
  // Bobot STS = 0% (Formatif 60%, STS 0%, SAS 40%)
  const resZeroSts = calculateNilaiMapel(
    {
      materi_1: "M1",
      materi_2: "M2",
      materi_3: "M3",
      materi_4: "M4",
      nilai_harian_1: 80,
      nilai_harian_2: 0,
      nilai_harian_3: 0,
      nilai_harian_4: 0,
      nilai_uts: 0,
      nilai_uas: 90,
    },
    { bobot_formatif: 60, bobot_sts: 0, bobot_sas: 40 }
  );
  // Formatif avg harus 80 (bukan 80/4 = 20!), NA = 80*0.6 + 0*0 + 90*0.4 = 48 + 36 = 84
  assert.equal(resZeroSts.avgFormatif, 80, "Materi terisi tanpa skor tidak boleh menurunkan rata-rata formatif");
  assert.equal(resZeroSts.nilaiAkhir, 84, "Bobot 0% pada STS harus dihitung sebagai 0, bukan fallback 25%");

  // Mode Ringkas manual NA
  const resManual = calculateNilaiMapel({
    nilai_harian_1: 0,
    nilai_harian_2: 0,
    nilai_harian_3: 0,
    nilai_harian_4: 0,
    nilai_uts: 0,
    nilai_uas: 0,
    nilai_akhir: 87,
    is_manual_na: true,
  });
  assert.equal(resManual.nilaiAkhir, 87, "Nilai akhir manual Mode Ringkas tidak boleh tertimpa 0");
  assert.equal(resManual.predikat, "B");
  assert.equal(resManual.isManualNa, true);

  // EDP/ADP sub_skills hanya untuk EDP/ADP saat applyImportDiff
  assert.equal(isLanguageDevMapel("EDP"), true);
  assert.equal(isLanguageDevMapel("PJOK"), false);

  const edpStudent = [{ ...initialStudents[0], kode_mapel: "EDP", nilai_harian_1: 0 }];
  const edpDiff = computeImportDiff(edpStudent, [{ nis: "16001", nilai_harian_1: 88, nilai_harian_2: 84 }]);
  const edpMerged = applyImportDiff(edpStudent, edpDiff, {
    "16001_nilai_harian_1": "use_new",
    "16001_nilai_harian_2": "use_new",
  }).mergedData[0];
  assert.deepEqual(edpMerged.sub_skills, { reading: 88, speaking: 84, listening: 0, writing: 0 });

  const mtkMerged = applyImportDiff(initialStudents, computeImportDiff(initialStudents, [{ nis: "16001", nilai_harian_1: 88 }]), {
    "16001_nilai_harian_1": "use_new",
  }).mergedData[0];
  assert.equal(mtkMerged.sub_skills, undefined, "Mapel non-EDP/ADP tidak boleh memiliki sub_skills");
});

// -------------------------------------------------------------
// SKENARIO 17: evaluateKKTPScore membaca interval kustom & rubrik_level_min secara nyata
// -------------------------------------------------------------
runTest(17, "evaluateKKTPScore membaca interval_items kustom & rubrik_level_min", () => {
  const customIntervalCfg = {
    id: "k1",
    madrasah_id: "ma",
    kode_mapel: "MTK",
    kelas: "10A",
    tahun: "2026/2027",
    semester: "1",
    tujuan_pembelajaran: "TP",
    pendekatan: "interval",
    kriteria_list: [],
    min_kriteria_tuntas: 3,
    rubrik_level_min: "Cakap",
    rubrik_items: [],
    interval_items: [
      { min: 0, max: 49, kategori: "Remedial Total", keterangan: "", tindak_lanjut: "Rem Total" },
      { min: 50, max: 79, kategori: "Remedial Sebagian", keterangan: "", tindak_lanjut: "Rem Sebagian" },
      { min: 80, max: 94, kategori: "Tuntas", keterangan: "", tindak_lanjut: "Tuntas" },
      { min: 95, max: 100, kategori: "Pengayaan", keterangan: "", tindak_lanjut: "Pengayaan" },
    ],
    nilai_tuntas_minimal: 80,
  };
  assert.equal(evaluateKKTPScore(78, customIntervalCfg).isTuntas, false, "Skor 78 harus belum tuntas saat interval Tuntas >= 80");
  assert.equal(evaluateKKTPScore(82, customIntervalCfg).isTuntas, true, "Skor 82 harus tuntas saat interval Tuntas >= 80");

  const rubrikMahirCfg = { ...customIntervalCfg, pendekatan: "rubrik", rubrik_level_min: "Mahir", nilai_tuntas_minimal: 85 };
  assert.equal(evaluateKKTPScore(76, rubrikMahirCfg).isTuntas, false, "Skor 76 harus belum tuntas saat rubrik_level_min = Mahir");
});

// -------------------------------------------------------------
// SKENARIO 18: Rata-rata PH1-PH6 & backward compatibility 4-PH lama (anti NaN / div-by-zero)
// -------------------------------------------------------------
runTest(18, "Rata-rata PH1–PH6 & kompatibilitas data lama 4-PH (nilai_harian_5/6 null/undefined)", () => {
  // 6 PH terisi semua: (80+82+84+86+88+90)/6 = 510/6 = 85
  const full6 = calculateNilaiMapel(
    {
      nilai_harian_1: 80,
      nilai_harian_2: 82,
      nilai_harian_3: 84,
      nilai_harian_4: 86,
      nilai_harian_5: 88,
      nilai_harian_6: 90,
      nilai_uts: 85,
      nilai_uas: 85,
    },
    { bobot_formatif: 50, bobot_sts: 25, bobot_sas: 25 }
  );
  assert.equal(full6.filledFormatifCount, 6);
  assert.equal(full6.avgFormatif, 85);
  assert.equal(full6.nilaiAkhir, 85);

  // Backward-compatible 4-PH lama (nilai_harian_5: null, nilai_harian_6: undefined)
  const legacy4 = calculateNilaiMapel(
    {
      nilai_harian_1: 80,
      nilai_harian_2: 90,
      nilai_harian_3: 85,
      nilai_harian_4: 85,
      nilai_harian_5: null,
      nilai_harian_6: undefined,
      nilai_uts: 80,
      nilai_uas: 90,
    },
    { bobot_formatif: 50, bobot_sts: 25, bobot_sas: 25 }
  );
  assert.equal(legacy4.filledFormatifCount, 4);
  assert.equal(legacy4.avgFormatif, 85);
  assert.equal(legacy4.nilaiAkhir, 85);
  assert.equal(Number.isNaN(legacy4.nilaiAkhir), false);

  // Semua kosong/null tidak boleh NaN atau divide-by-zero
  const emptyAll = calculateNilaiMapel({
    nilai_harian_1: 0,
    nilai_harian_2: 0,
    nilai_harian_3: 0,
    nilai_harian_4: 0,
    nilai_harian_5: null,
    nilai_harian_6: undefined,
    nilai_uts: 0,
    nilai_uas: 0,
  });
  assert.equal(emptyAll.hasScore, false);
  assert.equal(emptyAll.avgFormatif, 0);
  assert.equal(emptyAll.nilaiAkhir, 0);
  assert.equal(Number.isNaN(emptyAll.avgFormatif), false);
});

// -------------------------------------------------------------
// SKENARIO 19: Bobot proporsional otomatis (1, 2, 3 komponen) & validasi desimal
// -------------------------------------------------------------
runTest(19, "calculateProportionalWeights (1, 2, 3 komponen) & validateAndNormalizeBobot desimal", () => {
  const w3 = calculateProportionalWeights(["formatif", "sts", "sas"]);
  assert.deepEqual(w3, { bobot_formatif: 33.33, bobot_sts: 33.33, bobot_sas: 33.34 });
  assert.equal(Number((w3.bobot_formatif + w3.bobot_sts + w3.bobot_sas).toFixed(2)), 100);

  const w2 = calculateProportionalWeights(["formatif", "sas"]);
  assert.deepEqual(w2, { bobot_formatif: 50, bobot_sts: 0, bobot_sas: 50 });

  const w1 = calculateProportionalWeights(["formatif"]);
  assert.deepEqual(w1, { bobot_formatif: 100, bobot_sts: 0, bobot_sas: 0 });

  // Validasi desimal (33.33 + 33.33 + 33.33 = 99.99 dalam toleransi <= 0.05 -> dinormalisasi ke 100)
  const norm = validateAndNormalizeBobot(33.33, 33.33, 33.33);
  assert.equal(norm.valid, true);
  assert.equal(Number((norm.bobot_formatif + norm.bobot_sts + norm.bobot_sas).toFixed(2)), 100);

  // Kalkulasi NA dengan bobot 33.33 / 33.33 / 33.34
  const calc3 = calculateNilaiMapel(
    { nilai_harian_1: 90, nilai_uts: 90, nilai_uas: 90 },
    w3
  );
  assert.equal(calc3.nilaiAkhir, 90);
});

// -------------------------------------------------------------
// SKENARIO 20: generateCapaianKompetensi (rentang >=90, >=KKM, <KKM, PH1–PH6, siswa kosong)
// -------------------------------------------------------------
runTest(20, "generateCapaianKompetensi mencakup PH1–PH6, rentang >=90 / >=KKM / <KKM, dan kosong", () => {
  // Siswa belum punya nilai -> ""
  const emptyDesc = generateCapaianKompetensi({
    kode_mapel: "MTK",
    nilai_harian_1: 0,
    nilai_harian_5: null,
    nilai_uts: 0,
    nilai_uas: 0,
  });
  assert.equal(emptyDesc, "", "Siswa tanpa nilai harus menghasilkan deskripsi kosong");

  // PH6 tertinggi (>=90) & PH5 terendah (<KKM 75)
  const mixedDesc = generateCapaianKompetensi(
    {
      kode_mapel: "MTK",
      materi_1: "Bilangan Bulat",
      materi_5: "Trigonometri Dasar",
      materi_6: "Statistika Lanjutan",
      nilai_harian_1: 82,
      nilai_harian_5: 65,
      nilai_harian_6: 94,
    },
    { kkm: 75, namaMapel: "Matematika" }
  );
  assert.ok(mixedDesc.includes("Statistika Lanjutan"), "Harus menyebut materi PH6 tertinggi");
  assert.ok(mixedDesc.includes("Trigonometri Dasar"), "Harus menyebut materi PH5 terendah");
  assert.ok(mixedDesc.toLowerCase().includes("sangat baik"), "Nilai >=90 harus bernuansa sangat baik");
  assert.ok(mixedDesc.toLowerCase().includes("bimbingan"), "Nilai <KKM harus menyebut perlu bimbingan");

  // Rentang >= KKM (<90)
  const goodDesc = generateCapaianKompetensi(
    {
      kode_mapel: "IPA",
      materi_1: "Ekosistem",
      nilai_harian_1: 82,
    },
    { kkm: 75, namaMapel: "IPA" }
  );
  assert.ok(goodDesc.includes("Ekosistem"));
  assert.ok(goodDesc.toLowerCase().includes("baik"));
});

// -------------------------------------------------------------
// SKENARIO 21: Impor Excel inkremental PH5 & PH6 + proteksi is_manual_catatan
// -------------------------------------------------------------
runTest(21, "Impor inkremental PH5 & PH6 menjaga PH1–PH4, menyimpan materi 5–6, & hormati is_manual_catatan", () => {
  const base = JSON.parse(JSON.stringify(initialStudents));
  base[0].nilai_harian_1 = 84;
  base[0].nilai_harian_4 = 88;
  base[0].materi_1 = "Bilangan Bulat";
  base[0].materi_4 = "Persamaan Linear";
  base[0].catatan_mapel = "";
  base[0].is_manual_catatan = false;

  // Siswa ke-2 sudah diedit manual deskripsinya -> TIDAK boleh ditimpa auto-generator
  base[1].nilai_harian_1 = 80;
  base[1].catatan_mapel = "Catatan khusus guru wali yang disunting manual.";
  base[1].is_manual_catatan = true;

  const incomingPh56 = [
    {
      nis: "16001",
      nama_siswa: "Ahmad Dahlan",
      materi_5: "Bangun Ruang",
      materi_6: "Peluang Kejadian",
      nilai_harian_5: 70,
      nilai_harian_6: 96,
    },
    {
      nis: "16002",
      nama_siswa: "Budi Santoso",
      materi_5: "Bangun Ruang",
      materi_6: "Peluang Kejadian",
      nilai_harian_5: 85,
      nilai_harian_6: 90,
    },
  ];

  const diff = computeImportDiff(base, incomingPh56, { fileName: "ph5_ph6_update.xlsx" });
  assert.equal(diff.summary.newCount, 4, "Harus mendeteksi 4 nilai baru (PH5 & PH6 x 2 siswa)");
  assert.equal(diff.detectedMaterials?.materi_5, "Bangun Ruang");
  assert.equal(diff.detectedMaterials?.materi_6, "Peluang Kejadian");

  const resolutions = {};
  diff.cellDiffs.forEach(d => (resolutions[d.id] = d.resolution));

  // Simulasikan pemanggil lama (ImportNilaiModal) yang hanya meneruskan materi_1..4
  const applied = applyImportDiff(base, diff, resolutions, undefined, { materi_1: "Bilangan Bulat" });
  const s1 = applied.mergedData.find(s => s.nis === "16001");
  const s2 = applied.mergedData.find(s => s.nis === "16002");

  // PH1 & PH4 aman, PH5 & PH6 masuk, materi_5 & materi_6 masuk via detectedMaterials
  assert.equal(s1.nilai_harian_1, 84);
  assert.equal(s1.nilai_harian_4, 88);
  assert.equal(s1.nilai_harian_5, 70);
  assert.equal(s1.nilai_harian_6, 96);
  assert.equal(s1.materi_5, "Bangun Ruang");
  assert.equal(s1.materi_6, "Peluang Kejadian");
  assert.ok(s1.catatan_mapel.includes("Peluang Kejadian"), "Deskripsi otomatis s1 harus menyebut PH6 tertinggi");
  assert.ok(s1.catatan_mapel.includes("Bangun Ruang"), "Deskripsi otomatis s1 harus menyebut PH5 terendah");

  // s2 manual catatan tetap terjaga!
  assert.equal(s2.nilai_harian_5, 85);
  assert.equal(s2.nilai_harian_6, 90);
  assert.equal(
    s2.catatan_mapel,
    "Catatan khusus guru wali yang disunting manual.",
    "Catatan manual (is_manual_catatan: true) TIDAK boleh ditimpa oleh auto-generator saat impor"
  );
});

console.log("\n===============================================================");
console.log(`🎉 HASIL PENGUJIAN: ${passedCount}/${totalCount} SKENARIO LULUS BERSIH!`);
console.log("===============================================================");
