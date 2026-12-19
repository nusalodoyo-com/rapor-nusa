/**
 * LOCAL DRAFT PERSISTENCE & DIRTY-ROW DIFF ENGINE
 * ---------------------------------------------------------------------------
 * Memisahkan penyimpanan draf instan di browser (localStorage) dari
 * sinkronisasi ke Cloudflare D1, menyediakan deteksi baris berubah
 * (dirty-row diff), skip baris kosong, serta proteksi overwrite data server
 * yang lebih baru saat pemulihan draf setelah reload/offline.
 */

import type { MadrasahId, NilaiMapelItem, RaporWaliItem } from "@/types";
import { normalizeKelas } from "./grading";

export type LocalDraftKind = "nilai" | "wali";
export type LocalDraftSyncState = "local_only" | "syncing" | "synced" | "failed";

export interface LocalDraftEnvelope<T> {
  version: 1;
  kind: LocalDraftKind;
  contextKey: string;
  madrasahId: MadrasahId;
  tahun: string;
  semester: string;
  kelas: string;
  kodeMapel?: string;
  savedAt: string;
  baseFingerprint: string;
  syncState: LocalDraftSyncState;
  lastSyncError?: string;
  items: T[];
}

const DRAFT_PREFIX = "rapor_nusa_draft_v1::";

function normStr(val?: string | null): string {
  return (val ?? "").trim();
}

function cleanMateriValue(val?: string | null): string {
  const s = normStr(val);
  return /^materi\s+ph\s*[1-6]$/i.test(s) ? "" : s;
}

function normNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function normOptNum(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function normSubSkills(sub?: NilaiMapelItem["sub_skills"]): string {
  if (!sub) return "";
  const r = normNum(sub.reading);
  const sp = normNum(sub.speaking);
  const l = normNum(sub.listening);
  const w = normNum(sub.writing);
  if (r <= 0 && sp <= 0 && l <= 0 && w <= 0) return "";
  return `${r}|${sp}|${l}|${w}`;
}

/**
 * Apakah baris nilai siswa memiliki data nyata (skor valid, catatan, atau self-report)?
 * Baris kosong murni (belum pernah diisi dan tidak punya nilai/catatan) tidak perlu
 * membebani penulisan Cloudflare D1.
 */
export function isNilaiRowMeaningful(item: NilaiMapelItem): boolean {
  if (normNum(item.nilai_harian_1) > 0) return true;
  if (normNum(item.nilai_harian_2) > 0) return true;
  if (normNum(item.nilai_harian_3) > 0) return true;
  if (normNum(item.nilai_harian_4) > 0) return true;
  if ((normOptNum(item.nilai_harian_5) ?? 0) > 0) return true;
  if ((normOptNum(item.nilai_harian_6) ?? 0) > 0) return true;
  if (normNum(item.nilai_uts) > 0) return true;
  if (normNum(item.nilai_uas) > 0) return true;
  if (normNum(item.nilai_akhir) > 0) return true;
  if (normNum(item.nilai_akhir_murni) > 0) return true;
  if (normNum(item.nilai_olahan) > 0) return true;
  if (normSubSkills(item.sub_skills) !== "") return true;
  if (normStr(item.catatan_mapel) !== "") return true;
  if (normStr(item.self_report_1) !== "") return true;
  if (normStr(item.self_report_2) !== "") return true;
  if (normStr(item.self_report_3) !== "") return true;
  if (normStr(item.self_report_4) !== "") return true;
  if (normStr(item.self_report_5) !== "") return true;
  if (normStr(item.self_report_6) !== "") return true;
  return false;
}

export function hasAnyCustomMateri(item: NilaiMapelItem): boolean {
  return (
    cleanMateriValue(item.materi_1) !== "" ||
    cleanMateriValue(item.materi_2) !== "" ||
    cleanMateriValue(item.materi_3) !== "" ||
    cleanMateriValue(item.materi_4) !== "" ||
    cleanMateriValue(item.materi_5) !== "" ||
    cleanMateriValue(item.materi_6) !== ""
  );
}

/**
 * Perbandingan mendalam seluruh kolom yang dipersist ke `subject_grades`.
 * Menghasilkan true jika tidak ada perubahan nyata sehingga UPSERT D1 dapat dilewati.
 */
export function isNilaiRowEqual(a: NilaiMapelItem, b: NilaiMapelItem): boolean {
  return (
    normStr(a.nis) === normStr(b.nis) &&
    normStr(a.nisn) === normStr(b.nisn) &&
    normStr(a.nama_siswa) === normStr(b.nama_siswa) &&
    cleanMateriValue(a.materi_1) === cleanMateriValue(b.materi_1) &&
    normNum(a.nilai_harian_1) === normNum(b.nilai_harian_1) &&
    normStr(a.self_report_1) === normStr(b.self_report_1) &&
    cleanMateriValue(a.materi_2) === cleanMateriValue(b.materi_2) &&
    normNum(a.nilai_harian_2) === normNum(b.nilai_harian_2) &&
    normStr(a.self_report_2) === normStr(b.self_report_2) &&
    cleanMateriValue(a.materi_3) === cleanMateriValue(b.materi_3) &&
    normNum(a.nilai_harian_3) === normNum(b.nilai_harian_3) &&
    normStr(a.self_report_3) === normStr(b.self_report_3) &&
    cleanMateriValue(a.materi_4) === cleanMateriValue(b.materi_4) &&
    normNum(a.nilai_harian_4) === normNum(b.nilai_harian_4) &&
    normStr(a.self_report_4) === normStr(b.self_report_4) &&
    cleanMateriValue(a.materi_5) === cleanMateriValue(b.materi_5) &&
    normOptNum(a.nilai_harian_5) === normOptNum(b.nilai_harian_5) &&
    normStr(a.self_report_5) === normStr(b.self_report_5) &&
    cleanMateriValue(a.materi_6) === cleanMateriValue(b.materi_6) &&
    normOptNum(a.nilai_harian_6) === normOptNum(b.nilai_harian_6) &&
    normStr(a.self_report_6) === normStr(b.self_report_6) &&
    normOptNum(a.rata_harian_murni) === normOptNum(b.rata_harian_murni) &&
    normOptNum(a.rata_harian_olahan) === normOptNum(b.rata_harian_olahan) &&
    normNum(a.nilai_uts) === normNum(b.nilai_uts) &&
    normOptNum(a.nilai_uts_olahan) === normOptNum(b.nilai_uts_olahan) &&
    normNum(a.nilai_uas) === normNum(b.nilai_uas) &&
    normOptNum(a.nilai_uas_olahan) === normOptNum(b.nilai_uas_olahan) &&
    normOptNum(a.nilai_akhir_murni) === normOptNum(b.nilai_akhir_murni) &&
    normNum(a.nilai_akhir) === normNum(b.nilai_akhir) &&
    normOptNum(a.nilai_olahan) === normOptNum(b.nilai_olahan) &&
    normStr(a.predikat) === normStr(b.predikat) &&
    normStr(a.catatan_mapel) === normStr(b.catatan_mapel) &&
    Boolean(a.is_manual_catatan) === Boolean(b.is_manual_catatan) &&
    Boolean(a.is_manual_na) === Boolean(b.is_manual_na) &&
    normSubSkills(a.sub_skills) === normSubSkills(b.sub_skills)
  );
}

/**
 * Apakah baris rapor wali kelas memiliki data absensi, catatan, atau keputusan nyata?
 */
export function isRaporWaliRowMeaningful(item: RaporWaliItem): boolean {
  if (Math.max(0, Math.floor(normNum(item.sakit))) > 0) return true;
  if (Math.max(0, Math.floor(normNum(item.izin))) > 0) return true;
  if (Math.max(0, Math.floor(normNum(item.tanpa_keterangan))) > 0) return true;
  if (normStr(item.catatan_wali) !== "") return true;
  if (normStr(item.prestasi) !== "") return true;
  const kep = normStr(item.keputusan);
  if (kep !== "" && kep !== "-") return true;
  return false;
}

/**
 * Perbandingan mendalam seluruh kolom yang dipersist ke `homeroom_reports`.
 */
export function isRaporWaliRowEqual(a: RaporWaliItem, b: RaporWaliItem): boolean {
  return (
    normStr(a.nis) === normStr(b.nis) &&
    normStr(a.nama_siswa) === normStr(b.nama_siswa) &&
    Math.max(0, Math.floor(normNum(a.sakit))) === Math.max(0, Math.floor(normNum(b.sakit))) &&
    Math.max(0, Math.floor(normNum(a.izin))) === Math.max(0, Math.floor(normNum(b.izin))) &&
    Math.max(0, Math.floor(normNum(a.tanpa_keterangan))) ===
      Math.max(0, Math.floor(normNum(b.tanpa_keterangan))) &&
    normStr(a.catatan_wali) === normStr(b.catatan_wali) &&
    normStr(a.prestasi) === normStr(b.prestasi) &&
    (normStr(a.keputusan) || "-") === (normStr(b.keputusan) || "-")
  );
}

function serializeNilaiRowCanonical(item: NilaiMapelItem): string {
  return [
    normStr(item.nis),
    cleanMateriValue(item.materi_1),
    normNum(item.nilai_harian_1),
    normStr(item.self_report_1),
    cleanMateriValue(item.materi_2),
    normNum(item.nilai_harian_2),
    normStr(item.self_report_2),
    cleanMateriValue(item.materi_3),
    normNum(item.nilai_harian_3),
    normStr(item.self_report_3),
    cleanMateriValue(item.materi_4),
    normNum(item.nilai_harian_4),
    normStr(item.self_report_4),
    cleanMateriValue(item.materi_5),
    normOptNum(item.nilai_harian_5) ?? "",
    normStr(item.self_report_5),
    cleanMateriValue(item.materi_6),
    normOptNum(item.nilai_harian_6) ?? "",
    normStr(item.self_report_6),
    normNum(item.nilai_uts),
    normNum(item.nilai_uas),
    normNum(item.nilai_akhir),
    normStr(item.catatan_mapel),
    item.is_manual_catatan ? "1" : "0",
    item.is_manual_na ? "1" : "0",
    normSubSkills(item.sub_skills),
  ].join("\u241f");
}

function serializeWaliRowCanonical(item: RaporWaliItem): string {
  return [
    normStr(item.nis),
    Math.max(0, Math.floor(normNum(item.sakit))),
    Math.max(0, Math.floor(normNum(item.izin))),
    Math.max(0, Math.floor(normNum(item.tanpa_keterangan))),
    normStr(item.catatan_wali),
    normStr(item.prestasi),
    normStr(item.keputusan) || "-",
  ].join("\u241f");
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Sidik jari deterministik seluruh nilai kelas (termasuk materi header bila ada)
 * untuk mendeteksi apakah data server berubah sejak draf lokal dibuat.
 */
export function computeNilaiFingerprint(items: NilaiMapelItem[]): string {
  const sorted = [...items].sort((a, b) => normStr(a.nis).localeCompare(normStr(b.nis)));
  const meaningful = sorted.filter((r) => isNilaiRowMeaningful(r) || hasAnyCustomMateri(r));
  const payload = meaningful.map(serializeNilaiRowCanonical).join("\u241e");
  return `${meaningful.length}:${simpleHash(payload)}`;
}

export function computeWaliFingerprint(items: RaporWaliItem[]): string {
  const sorted = [...items].sort((a, b) => normStr(a.nis).localeCompare(normStr(b.nis)));
  const meaningful = sorted.filter(isRaporWaliRowMeaningful);
  const payload = meaningful.map(serializeWaliRowCanonical).join("\u241e");
  return `${meaningful.length}:${simpleHash(payload)}`;
}

export function areNilaiBatchesEquivalent(a: NilaiMapelItem[], b: NilaiMapelItem[]): boolean {
  return computeNilaiFingerprint(a) === computeNilaiFingerprint(b);
}

export function areWaliBatchesEquivalent(a: RaporWaliItem[], b: RaporWaliItem[]): boolean {
  return computeWaliFingerprint(a) === computeWaliFingerprint(b);
}

export function buildNilaiDraftKey(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kelas: string,
  kodeMapel: string
): string {
  return `${DRAFT_PREFIX}nilai::${madrasahId}::${tahun}::${semester}::${normalizeKelas(kelas)}::${kodeMapel
    .trim()
    .toLowerCase()}`;
}

export function buildWaliDraftKey(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kelas: string
): string {
  return `${DRAFT_PREFIX}wali::${madrasahId}::${tahun}::${semester}::${normalizeKelas(kelas)}`;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof localStorage !== "undefined" && localStorage) {
      return localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function saveLocalDraft<T>(envelope: LocalDraftEnvelope<T>): boolean {
  const ls = getSafeStorage();
  if (!ls) return false;
  try {
    ls.setItem(envelope.contextKey, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

export function loadLocalDraft<T>(contextKey: string): LocalDraftEnvelope<T> | null {
  const ls = getSafeStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(contextKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalDraftEnvelope<T>>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.items) ||
      typeof parsed.contextKey !== "string"
    ) {
      return null;
    }
    return parsed as LocalDraftEnvelope<T>;
  } catch {
    return null;
  }
}

export function updateLocalDraftSyncState(
  contextKey: string,
  syncState: LocalDraftSyncState,
  lastSyncError?: string
): boolean {
  const existing = loadLocalDraft<unknown>(contextKey);
  if (!existing) return false;
  return saveLocalDraft({
    ...existing,
    syncState,
    lastSyncError,
  });
}

export function clearLocalDraft(contextKey: string): void {
  const ls = getSafeStorage();
  if (!ls) return;
  try {
    ls.removeItem(contextKey);
  } catch {
    // Abaikan jika storage diblokir
  }
}

export function listPendingLocalDrafts(madrasahId?: MadrasahId): LocalDraftEnvelope<unknown>[] {
  const ls = getSafeStorage();
  if (!ls) return [];
  const results: LocalDraftEnvelope<unknown>[] = [];
  try {
    for (let i = 0; i < ls.length; i++) {
      const key = ls.key(i);
      if (!key || !key.startsWith(DRAFT_PREFIX)) continue;
      const env = loadLocalDraft<unknown>(key);
      if (!env || env.syncState === "synced") continue;
      if (madrasahId && env.madrasahId !== madrasahId) continue;
      results.push(env);
    }
  } catch {
    return results;
  }
  return results.sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || ""));
}
