/**
 * SUITE UJI REGRESI: DIRTY-ROW DIFF, LOCAL DRAFT, RETRY IDEMPOTEN & PROTEKSI OVERWRITE
 * Jalankan: node scripts/test-storage-sync.mjs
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
      if (resolvedUrl) return { url: resolvedUrl, shortCircuit: true };
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file://")) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = path.resolve(parentDir, specifier);
      const resolvedUrl = resolveTsCandidate(target);
      if (resolvedUrl) return { url: resolvedUrl, shortCircuit: true };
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
      return { format: "module", source: transpiled.outputText, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

// 1. Setup Mock Browser Environment (localStorage + window + CustomEvent + fetch)
class MockStorage {
  constructor() {
    this.map = new Map();
  }
  get length() {
    return this.map.size;
  }
  key(index) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

const dispatchedEvents = [];
const mockLocalStorage = new MockStorage();
globalThis.localStorage = mockLocalStorage;
globalThis.sessionStorage = new MockStorage();
globalThis.window = {
  location: { origin: "https://rapor-madrasah.pages.dev" },
  dispatchEvent(ev) {
    dispatchedEvents.push(ev);
    return true;
  },
};
if (typeof globalThis.CustomEvent === "undefined") {
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
}

// Intercept fetch untuk mengukur jumlah request dan jumlah baris yang dikirim ke D1
const fetchCalls = [];
let mockFetchMode = "ok"; // "ok" | "d1_limit_500" | "network_error"

globalThis.fetch = async (url, init) => {
  const method = (init?.method || "GET").toUpperCase();
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  fetchCalls.push({ url: String(url), method, body });

  if (mockFetchMode === "network_error") {
    throw new Error("Failed to fetch (offline)");
  }
  if (mockFetchMode === "d1_limit_500") {
    return {
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      async json() {
        return {
          success: false,
          message: "D1 row write requests are temporarily blocked (daily limit reached).",
        };
      },
    };
  }
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    async json() {
      return { success: true, data: { count: Array.isArray(body?.items) ? body.items.length : 1 } };
    },
  };
};

// Dynamic import setelah global mock terpasang agar isD1Configured = true
const storage = await import("../src/lib/storage.ts");
const localDraft = await import("../src/lib/localDraft.ts");

const {
  simpanNilaiBatch,
  simpanRaporWaliBatch,
  getNilaiByKelasMapel,
  getRaporWaliByKelas,
  getAllSiswa,
  flushD1Writes,
} = storage;

const {
  buildNilaiDraftKey,
  buildWaliDraftKey,
  computeNilaiFingerprint,
  areNilaiBatchesEquivalent,
  saveLocalDraft,
  loadLocalDraft,
  clearLocalDraft,
  listPendingLocalDrafts,
} = localDraft;

console.log("=================================================================");
console.log("UJI REGRESI PENYIMPANAN D1, DIRTY-ROW DIFF, LOCAL DRAFT & RETRY");
console.log("=================================================================\n");

let passed = 0;
let failed = 0;

async function runAsyncTest(num, title, fn) {
  try {
    await fn();
    console.log(`✅ [PASS ${num}] ${title}`);
    passed++;
  } catch (err) {
    console.error(`❌ [FAIL ${num}] ${title}`);
    console.error(err);
    failed++;
    process.exitCode = 1;
  }
}

// Ambil 1 kelas nyata MTs (mis. 40+ siswa) dari seedData via storage
const mtsStudents = getAllSiswa("mts");
const sampleKelas = mtsStudents[0].kelas;
const classStudents = mtsStudents.filter((s) => s.kelas === sampleKelas);
assert.ok(classStudents.length >= 20, `Kelas ${sampleKelas} harus memiliki >= 20 siswa`);

const TAHUN = "2026/2027";
const SEM = "1";
const MAPEL = "MTK";

function buildBlankClassNilai() {
  return getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, MAPEL);
}

// TEST 1: Skip baris kosong & kirim hanya 2 siswa berubah dari seluruh kelas
await runAsyncTest(
  1,
  `Dirty-Row Diff: edit 2 siswa dari ${classStudents.length} siswa hanya mengirim 2 baris ke /api/nilai`,
  async () => {
    fetchCalls.length = 0;
    mockFetchMode = "ok";

    const rows = buildBlankClassNilai();
    assert.equal(rows.length, classStudents.length);

    rows[0] = { ...rows[0], materi_1: "Bilangan Bulat", nilai_harian_1: 82 };
    rows[1] = { ...rows[1], materi_1: "Bilangan Bulat", nilai_harian_1: 90 };

    const res = simpanNilaiBatch("mts", TAHUN, SEM, MAPEL, rows);
    assert.equal(res.success, true);
    assert.equal(res.changedCount, 2, "Harus tepat 2 baris berubah");
    assert.equal(res.skippedCount, rows.length - 2, "Baris kosong lain harus dilewati");

    const syncRes = await res.syncPromise;
    assert.equal(syncRes.ok, true);

    const nilaiPosts = fetchCalls.filter((c) => c.url.includes("/api/nilai"));
    assert.equal(nilaiPosts.length, 1, "Harus tepat 1 request POST /api/nilai");
    assert.equal(nilaiPosts[0].body.items.length, 2, "Payload D1 hanya berisi 2 siswa");
  }
);

// TEST 2: Data identik tidak mengirim request D1 sama sekali
await runAsyncTest(
  2,
  "Data Identik (Idempoten): simpan ulang batch yang sama mengirim 0 request ke /api/nilai",
  async () => {
    fetchCalls.length = 0;
    mockFetchMode = "ok";

    const currentRows = getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, MAPEL);
    const res = simpanNilaiBatch("mts", TAHUN, SEM, MAPEL, currentRows);
    assert.equal(res.success, true);
    assert.equal(res.changedCount, 0, "Tidak boleh ada baris berubah");

    const syncRes = await res.syncPromise;
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.skipped, true);

    const nilaiPosts = fetchCalls.filter((c) => c.url.includes("/api/nilai"));
    assert.equal(nilaiPosts.length, 0, "Harus 0 request ke D1 untuk data identik");
  }
);

// TEST 3: Perubahan 1 siswa saja dari seluruh kelas hanya mengirim 1 baris
await runAsyncTest(
  3,
  "Perubahan Sebagian: ubah 1 siswa (82 -> 86) hanya mengirim 1 baris ke /api/nilai",
  async () => {
    fetchCalls.length = 0;
    mockFetchMode = "ok";

    const rows = getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, MAPEL);
    rows[0] = { ...rows[0], nilai_harian_1: 86 };

    const res = simpanNilaiBatch("mts", TAHUN, SEM, MAPEL, rows);
    assert.equal(res.success, true);
    assert.equal(res.changedCount, 1);

    const syncRes = await res.syncPromise;
    assert.equal(syncRes.ok, true);

    const nilaiPosts = fetchCalls.filter((c) => c.url.includes("/api/nilai"));
    assert.equal(nilaiPosts.length, 1);
    assert.equal(nilaiPosts[0].body.items.length, 1);
    assert.equal(nilaiPosts[0].body.items[0].nis, rows[0].nis);
    assert.equal(nilaiPosts[0].body.items[0].nilai_harian_1, 86);
  }
);

// TEST 4: Mengosongkan nilai siswa yang sudah ada sebelumnya tetap terkirim ke D1
await runAsyncTest(
  4,
  "Penghapusan / Kosongkan Nilai (86 -> 0): tetap terdeteksi berubah & dikirim ke D1",
  async () => {
    fetchCalls.length = 0;
    mockFetchMode = "ok";

    const rows = getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, MAPEL);
    rows[0] = { ...rows[0], nilai_harian_1: 0, catatan_mapel: "", is_manual_catatan: true };

    const res = simpanNilaiBatch("mts", TAHUN, SEM, MAPEL, rows);
    assert.equal(res.success, true);
    assert.equal(res.changedCount, 1);

    const syncRes = await res.syncPromise;
    assert.equal(syncRes.ok, true);
    const nilaiPosts = fetchCalls.filter((c) => c.url.includes("/api/nilai"));
    assert.equal(nilaiPosts.length, 1);
    assert.equal(nilaiPosts[0].body.items[0].nilai_harian_1, 0);
  }
);

// TEST 5: Hanya mengisi judul Lingkup Materi (0 siswa bernilai) hanya menulis 1 baris (bukan 45)
await runAsyncTest(
  5,
  "Materi Header Saja (kelas baru belum ada nilai): hanya mengirim 1 baris ke /api/nilai",
  async () => {
    fetchCalls.length = 0;
    mockFetchMode = "ok";

    const rows = getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, "IPA");
    const withMateri = rows.map((r) => ({ ...r, materi_1: "Klasifikasi Makhluk Hidup" }));

    const res = simpanNilaiBatch("mts", TAHUN, SEM, "IPA", withMateri);
    assert.equal(res.success, true);
    assert.equal(res.changedCount, 1, "Hanya 1 baris pembawa judul materi yang boleh ditulis");
    const syncRes = await res.syncPromise;
    assert.equal(syncRes.ok, true);

    const nilaiPosts = fetchCalls.filter((c) => c.url.includes("/api/nilai"));
    assert.equal(nilaiPosts.length, 1);
    assert.equal(nilaiPosts[0].body.items.length, 1);
    assert.equal(nilaiPosts[0].body.items[0].materi_1, "Klasifikasi Makhluk Hidup");
  }
);

// TEST 6: Server gagal (D1 Limit 500) + Offline (status 0) + Retry Idempoten saat server pulih
await runAsyncTest(
  6,
  "Server Gagal (D1 Limit 500) -> Offline -> Pulih & Kirim Ulang (Idempoten, 0 kehilangan data)",
  async () => {
    fetchCalls.length = 0;
    dispatchedEvents.length = 0;

    // 6a. Edit siswa #3 saat server D1 limit (HTTP 500)
    mockFetchMode = "d1_limit_500";
    const rows = getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, MAPEL);
    rows[2] = { ...rows[2], nilai_harian_1: 77 };

    const res1 = simpanNilaiBatch("mts", TAHUN, SEM, MAPEL, rows);
    const sync1 = await res1.syncPromise;
    assert.equal(sync1.ok, false, "Sync harus melaporkan gagal saat D1 HTTP 500");
    assert.equal(sync1.status, 500);
    assert.ok(
      dispatchedEvents.some((e) => e.type === "rapor-d1-sync-error"),
      "Event rapor-d1-sync-error harus terpicu"
    );

    // 6b. Edit siswa #4 saat koneksi benar-benar offline (network error -> status 0)
    mockFetchMode = "network_error";
    const rows2 = getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, MAPEL);
    rows2[3] = { ...rows2[3], nilai_harian_1: 84 };

    const res2 = simpanNilaiBatch("mts", TAHUN, SEM, MAPEL, rows2);
    const sync2 = await res2.syncPromise;
    assert.equal(sync2.ok, false, "Sync harus melaporkan gagal saat offline");
    assert.equal(sync2.status, 0);

    // 6c. Server pulih -> Kirim Ulang! Harus mengirim KEDUA siswa tertunda (#3 & #4) saja, BUKAN 45 siswa
    fetchCalls.length = 0;
    dispatchedEvents.length = 0;
    mockFetchMode = "ok";

    const rowsRetry = getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, MAPEL);
    const resRetry = simpanNilaiBatch("mts", TAHUN, SEM, MAPEL, rowsRetry);
    assert.equal(resRetry.changedCount, 2, "Retry harus mengirim tepat 2 siswa yang sebelumnya gagal");
    const syncRetry = await resRetry.syncPromise;
    assert.equal(syncRetry.ok, true);
    assert.ok(
      dispatchedEvents.some((e) => e.type === "rapor-d1-sync-success"),
      "Event rapor-d1-sync-success harus terpicu saat pulih"
    );

    const retryPosts = fetchCalls.filter((c) => c.url.includes("/api/nilai"));
    assert.equal(retryPosts.length, 1);
    assert.equal(retryPosts[0].body.items.length, 2);

    // 6d. Klik Kirim Ulang lagi (idempoten) -> 0 request!
    fetchCalls.length = 0;
    const resAfter = simpanNilaiBatch("mts", TAHUN, SEM, MAPEL, rowsRetry);
    assert.equal(resAfter.changedCount, 0);
    await resAfter.syncPromise;
    assert.equal(fetchCalls.length, 0, "Retry setelah sukses harus 0 request (idempoten)");
  }
);

// TEST 7: Dirty-Row Diff pada simpanRaporWaliBatch (Presensi/Catatan Wali)
await runAsyncTest(
  7,
  "simpanRaporWaliBatch: hanya kirim siswa yang berubah, skip kosong/identik, & retry aman saat gagal",
  async () => {
    fetchCalls.length = 0;
    mockFetchMode = "ok";

    const waliRows = getRaporWaliByKelas("mts", TAHUN, SEM, sampleKelas);
    waliRows[0] = { ...waliRows[0], sakit: 2, catatan_wali: "Tingkatkan kedisiplinan." };

    const res1 = simpanRaporWaliBatch("mts", TAHUN, SEM, waliRows);
    assert.equal(res1.success, true);
    assert.equal(res1.changedCount, 1);
    const sync1 = await res1.syncPromise;
    assert.equal(sync1.ok, true);

    const raporPosts = fetchCalls.filter((c) => c.url.includes("/api/rapor"));
    assert.equal(raporPosts.length, 1);
    assert.equal(raporPosts[0].body.items.length, 1);

    // Simpan ulang identik -> 0 request
    fetchCalls.length = 0;
    const res2 = simpanRaporWaliBatch("mts", TAHUN, SEM, waliRows);
    assert.equal(res2.changedCount, 0);
    await res2.syncPromise;
    assert.equal(fetchCalls.length, 0);

    // Gagal saat D1 limit lalu retry
    mockFetchMode = "d1_limit_500";
    waliRows[1] = { ...waliRows[1], izin: 1 };
    const resFail = simpanRaporWaliBatch("mts", TAHUN, SEM, waliRows);
    const syncFail = await resFail.syncPromise;
    assert.equal(syncFail.ok, false);

    fetchCalls.length = 0;
    mockFetchMode = "ok";
    const resRecover = simpanRaporWaliBatch("mts", TAHUN, SEM, waliRows);
    assert.equal(resRecover.changedCount, 1);
    const syncRecover = await resRecover.syncPromise;
    assert.equal(syncRecover.ok, true);
    assert.equal(fetchCalls.filter((c) => c.url.includes("/api/rapor")).length, 1);
  }
);

// TEST 8: Local Draft Persistence, Reload Recovery & Deteksi Overwrite Data Server Lebih Baru
await runAsyncTest(
  8,
  "Local Draft (localStorage): persist, pulih setelah reload, & deteksi jika data server lebih baru",
  async () => {
    mockLocalStorage.clear();
    const key = buildNilaiDraftKey("mts", TAHUN, SEM, sampleKelas, MAPEL);
    const serverBefore = getNilaiByKelasMapel("mts", TAHUN, SEM, sampleKelas, MAPEL);
    const baseFp = computeNilaiFingerprint(serverBefore);

    const draftItems = serverBefore.map((r, idx) =>
      idx === 4 ? { ...r, nilai_harian_1: 95 } : r
    );

    const saved = saveLocalDraft({
      version: 1,
      kind: "nilai",
      contextKey: key,
      madrasahId: "mts",
      tahun: TAHUN,
      semester: SEM,
      kelas: sampleKelas,
      kodeMapel: MAPEL,
      savedAt: new Date().toISOString(),
      baseFingerprint: baseFp,
      syncState: "failed",
      lastSyncError: "D1 limit reached",
      items: draftItems,
    });
    assert.equal(saved, true);

    // Simulasi reload: baca kembali dari localStorage
    const loaded = loadLocalDraft(key);
    assert.ok(loaded, "Draf harus pulih setelah reload");
    assert.equal(loaded.items[4].nilai_harian_1, 95);
    assert.equal(areNilaiBatchesEquivalent(loaded.items, serverBefore), false);
    assert.equal(loaded.baseFingerprint === computeNilaiFingerprint(serverBefore), true);
    assert.equal(listPendingLocalDrafts("mts").length, 1);

    // Simulasi data server berubah di perangkat lain -> baseFingerprint tidak lagi cocok!
    const serverUpdated = serverBefore.map((r, idx) =>
      idx === 5 ? { ...r, nilai_harian_1: 88 } : r
    );
    const hasServerChanged = loaded.baseFingerprint !== computeNilaiFingerprint(serverUpdated);
    assert.equal(hasServerChanged, true, "Harus mendeteksi perubahan data server yang lebih baru");

    // Hapus draf setelah tersinkron
    clearLocalDraft(key);
    assert.equal(loadLocalDraft(key), null);
    assert.equal(listPendingLocalDrafts("mts").length, 0);

    // Cek key wali
    const waliKey = buildWaliDraftKey("mts", TAHUN, SEM, sampleKelas);
    assert.ok(waliKey.includes("::wali::mts::"));
  }
);

await flushD1Writes();

console.log("\n=================================================================");
console.log(`HASIL AKHIR: ${passed}/${passed + failed} TEST REGRESI PENYIMPANAN & SYNC LULUS!`);
console.log("=================================================================");
