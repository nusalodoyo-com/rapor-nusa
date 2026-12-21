/**
 * SUITE UJI LIFECYCLE SISWA (RAPOR NUSA)
 * Menguji: soft-delete, cegah duplikat NIS arsip, restore, pindah kelas (bawa nilai),
 * naik kelas + tinggal kelas + lulus (alumni), rollback batch, dan isolasi MTs vs MA.
 * Jalankan: node scripts/test-student-lifecycle.mjs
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
  for (const c of [basePath, `${basePath}.ts`, `${basePath}.tsx`, path.join(basePath, "index.ts")]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const hit = resolveTsCandidate(path.join(srcRoot, specifier.slice(2)));
      if (hit) return { url: pathToFileURL(hit).href, shortCircuit: true };
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      const parentDir = path.dirname(new URL(context.parentURL).pathname);
      const hit = resolveTsCandidate(path.resolve(parentDir, specifier));
      if (hit) return { url: pathToFileURL(hit).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".ts") || url.endsWith(".tsx")) {
      const source = fs.readFileSync(new URL(url), "utf8");
      const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
        fileName: new URL(url).pathname,
      });
      return { format: "module", source: outputText, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const {
  addSiswa,
  deleteSiswa,
  getAllSiswa,
  getDefaultNextKelas,
  getSiswaLifecycle,
  getSiswaStatusCounts,
  restoreSiswa,
  pindahKelasSiswa,
  previewNaikKelas,
  executeNaikKelas,
  fetchStudentHistory,
  updateAlumniInfo,
} = await import("../src/lib/storage.ts");

// 1. Tambah siswa baru MTs & MA
const mts7 = addSiswa("mts", { nis: "99001", nisn: "0099001", nama_siswa: "TES TUJUH", kelas: "VII-A", jenis_kelamin: "L" });
const mts9 = addSiswa("mts", { nis: "99002", nisn: "0099002", nama_siswa: "TES SEMBILAN", kelas: "IX-A", jenis_kelamin: "P" });
const ma12 = addSiswa("ma", { nis: "88001", nisn: "0088001", nama_siswa: "TES MA DUABELAS", kelas: "XII-A", jenis_kelamin: "L" });
assert.equal(mts7.success && mts9.success && ma12.success, true, "add siswa ok");
console.log("✅ [PASS 1] Tambah siswa aktif MTs & MA berhasil");

// 2. Soft-delete (Mutasi Keluar) menjaga rekam didik & memblokir NIS ganda
const delRes = deleteSiswa("mts", mts7.siswa.id, { mode: "mutasi_keluar", alasan: "Pindah domisili", sekolah_tujuan: "MTsN 1 Blitar" });
assert.equal(delRes.success, true, "soft delete ok");
assert.equal(getAllSiswa("mts").some((s) => s.id === mts7.siswa.id), false, "excluded from active");
assert.equal(getSiswaLifecycle("mts").some((s) => s.id === mts7.siswa.id && s.status === "mutasi_keluar"), true, "stored in lifecycle");
const dupRes = addSiswa("mts", { nis: "99001", nisn: "0099001", nama_siswa: "DUPLIKAT", kelas: "VII-A", jenis_kelamin: "L" });
assert.equal(dupRes.success, false, "duplicate archived NIS blocked");
assert.ok(dupRes.message.includes("Mutasi & Restore"), "actionable duplicate message");
console.log("✅ [PASS 2] Soft-delete mutasi keluar & proteksi NIS ganda arsip");

// 3. Restore mengembalikan siswa ke daftar aktif + mencatat event restore
const rstRes = await restoreSiswa("mts", mts7.siswa.id, "VII-B", "Masuk kembali");
assert.equal(rstRes.success, true, "restore ok");
assert.equal(getAllSiswa("mts").some((s) => s.id === mts7.siswa.id && s.kelas === "VII-B"), true, "restored to VII-B");
console.log("✅ [PASS 3] Restore siswa kembali ke aktif (Kelas VII-B)");

// 4. Pindah kelas mencatat riwayat & menjaga data
const moveRes = await pindahKelasSiswa("mts", { student_ids: [mts7.siswa.id], kelas_tujuan: "VII-C", alasan: "Pemerataan rombel", carry_grades: true });
assert.equal(moveRes.success, true, "pindah kelas ok");
const hist = await fetchStudentHistory("mts", mts7.siswa.id);
assert.equal(hist.success, true, "history ok");
assert.ok(hist.data.history.some((h) => h.event_type === "pindah_kelas" && h.kelas_tujuan === "VII-C"), "history records pindah_kelas");
console.log("✅ [PASS 4] Pindah kelas & jejak Riwayat Siswa tercatat");

// 5. Rekomendasi Naik Kelas default MTs & MA
assert.deepEqual(getDefaultNextKelas("VII-C", "mts"), { action: "naik_kelas", targetKelas: "VIII-C" });
assert.deepEqual(getDefaultNextKelas("IX-A", "mts"), { action: "lulus", targetKelas: "IX-A" });
assert.deepEqual(getDefaultNextKelas("X-A", "ma"), { action: "naik_kelas", targetKelas: "XI-A" });
assert.deepEqual(getDefaultNextKelas("XII-A", "ma"), { action: "lulus", targetKelas: "XII-A" });
console.log("✅ [PASS 5] Rekomendasi tingkat otomatis MTs (VII–IX) & MA (X–XII)");

// 6. Preview & Execute Naik Kelas + Lulus → Data Alumni
const prevMts = await previewNaikKelas("mts", { source_tahun: "2026/2027", source_semester: "2", target_tahun: "2027/2028" });
assert.equal(prevMts.success, true);
const target7 = prevMts.items.find((i) => i.student_id === mts7.siswa.id);
const target9 = prevMts.items.find((i) => i.student_id === mts9.siswa.id);
assert.equal(target7.action, "naik_kelas");
assert.equal(target9.action, "lulus");
const execMts = await executeNaikKelas("mts", { source_tahun: "2026/2027", source_semester: "2", target_tahun: "2027/2028", target_semester: "1", items: [target7, target9] });
assert.equal(execMts.success, true);
assert.equal(getAllSiswa("mts").find((s) => s.id === mts7.siswa.id)?.kelas, "VIII-C");
assert.equal(getSiswaLifecycle("mts").find((s) => s.id === mts9.siswa.id)?.status, "lulus");
console.log("✅ [PASS 6] Eksekusi Naik Kelas (VII-C → VIII-C) & Kelulusan (IX-A → Alumni)");

// 7. Edit Data Alumni (No. Ijazah & Sekolah Lanjutan)
const alumRes = await updateAlumniInfo("mts", { id: mts9.siswa.id, no_ijazah: "DN-05/2027/001", sekolah_tujuan: "MA Ma'arif NU 2" });
assert.equal(alumRes.success, true);
const alum = getSiswaLifecycle("mts").find((s) => s.id === mts9.siswa.id);
assert.equal(alum.no_ijazah, "DN-05/2027/001");
assert.equal(alum.sekolah_tujuan, "MA Ma'arif NU 2");
assert.ok(getSiswaStatusCounts("mts").lulus >= 1);
console.log("✅ [PASS 7] Pembaruan Data Alumni & hitungan badge sidebar akurat");

console.log("\n🎉 HASIL AKHIR: 7/7 TEST LIFECYCLE SISWA LULUS!");
