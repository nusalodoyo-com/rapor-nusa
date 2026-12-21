import {
  MadrasahId,
  User,
  Siswa,
  Mapel,
  Ekskul,
  NilaiMapelItem,
  NilaiEkskulItem,
  RaporWaliItem,
  NilaiP5RAItem,
  TeacherAssignment,
  HomeroomAssignment,
  BobotNilai,
  StatusKirimNilai,
  LeggerResponse,
  SchoolConfig,
  SiswaLegger,
  AcademicPeriod,
  LoginLogItem,
  MatriksMapelItem,
  MatriksKelasProgress,
  MatriksOverviewMadrasah,
  KelasMapelProgressItem,
  TeacherTeachingMapelGroup,
  TeacherTeachingOverviewItem,
  MadrasahTeachersOverview,
  ClassMapelTeacherStatus,
  ClassConnectedTeachersReport,
  ApiIntegrationConfig,
  SiNusaGradeItem,
  SiNusaStudentPayload,
  SyncLogItem,
  KKTPConfig,
  MapelDetail,
  StudentStatus,
  StudentClassHistory,
  StudentLifecycleBatch,
  StudentPromotionItem,
  StudentStatusCounts,
} from "@/types";
import {
  SCHOOL_CONFIGS,
  DEFAULT_ACADEMIC_PERIODS,
  SEED_USERS_MTS,
  SEED_USERS_MA,
  SEED_SISWA_MTS,
  SEED_SISWA_MA,
  SEED_MAPEL_MTS,
  SEED_MAPEL_MA,
  SEED_EKSKUL_MTS,
  SEED_EKSKUL_MA,
  SEED_CLASSES_MTS,
  SEED_CLASSES_MA,
} from "./constants/seedData";
import { d1Client, isD1Configured } from "./supabase/client";
import {
  normalizeKelas,
  normalizeKelasName,
  normalizeKelasKey,
  isSameKelas,
  getTingkatFromKelas,
  getFaseFromKelas,
  getStandardKKM,
  isLanguageDevMapel,
  calculateProportionalWeights,
  validateAndNormalizeBobot,
  calculateNilaiMapel,
  calculatePredikat,
  generateCapaianKompetensi,
  evaluateKKTPScore,
  calculateKatrolBatch,
  katrolSingleScore,
  explainKatrolFormula,
  traceNilaiCalculation,
  type WeightComponentKey,
  type GenerateCapaianOptions,
  type StudentKKTPEvaluation,
  type KatrolFormulaExplanation,
  type NilaiCalculationTrace,
} from "./grading";
import {
  isNilaiRowEqual,
  isNilaiRowMeaningful,
  hasAnyCustomMateri,
  isRaporWaliRowEqual,
  isRaporWaliRowMeaningful,
} from "./localDraft";

// Re-export pure helpers agar konsumen existing & baru bisa impor dari storage maupun grading
export {
  normalizeKelas,
  normalizeKelasName,
  normalizeKelasKey,
  isSameKelas,
  getTingkatFromKelas,
  getFaseFromKelas,
  getStandardKKM,
  isLanguageDevMapel,
  calculateProportionalWeights,
  validateAndNormalizeBobot,
  calculateNilaiMapel,
  calculatePredikat,
  generateCapaianKompetensi,
  evaluateKKTPScore,
  calculateKatrolBatch,
  katrolSingleScore,
  explainKatrolFormula,
  traceNilaiCalculation,
};
export type {
  WeightComponentKey,
  GenerateCapaianOptions,
  StudentKKTPEvaluation,
  KatrolFormulaExplanation,
  NilaiCalculationTrace,
  KelasMapelProgressItem,
  TeacherTeachingMapelGroup,
  TeacherTeachingOverviewItem,
  MadrasahTeachersOverview,
  ClassMapelTeacherStatus,
  ClassConnectedTeachersReport,
};

const LEGACY_INTEGRATION_KEY = "rapor_nusa_api_integration_config_v1";

function getStorageKeys(madrasahId: MadrasahId) {
  return {
    USERS: `rapor_nusa_${madrasahId}_users_v4`,
    TEACHERS: `rapor_nusa_${madrasahId}_teachers_v2`,
    ASSIGNMENTS: `rapor_nusa_${madrasahId}_assignments_v2`,
    HOMEROOMS: `rapor_nusa_${madrasahId}_homerooms_v2`,
    BOBOT: `rapor_nusa_${madrasahId}_bobot_v2`,
    STATUS_KIRIM: `rapor_nusa_${madrasahId}_status_kirim_v2`,
    UPLOAD_LOCKS: `rapor_nusa_${madrasahId}_upload_locks_v2`,
    SISWA: `rapor_nusa_${madrasahId}_siswa_v2`,
    MAPEL: `rapor_nusa_${madrasahId}_mapel_v2`,
    EKSKUL: `rapor_nusa_${madrasahId}_ekskul_v2`,
    NILAI: `rapor_nusa_${madrasahId}_nilai_v2`,
    NILAI_EKSKUL: `rapor_nusa_${madrasahId}_nilai_ekskul_v2`,
    RAPOR_WALI: `rapor_nusa_${madrasahId}_rapor_wali_v2`,
    P5RA: `rapor_nusa_${madrasahId}_p5ra_v2`,
    CONFIG: `rapor_nusa_${madrasahId}_config_v2`,
    PERIODS: `rapor_nusa_${madrasahId}_periods_v2`,
    LOGIN_LOGS: `rapor_nusa_${madrasahId}_login_logs_v1`,
    LOGIN_LOGS_SEEDED: `rapor_nusa_${madrasahId}_login_logs_seeded_v1`,
    SYNC_LOGS: `rapor_nusa_${madrasahId}_sync_logs_v1`,
    SYNC_LOGS_SEEDED: `rapor_nusa_${madrasahId}_sync_logs_seeded_v1`,
    INTEGRATION: `rapor_nusa_${madrasahId}_api_integration_config_v2`,
    KKTP: `rapor_nusa_${madrasahId}_kktp_v1`,
    SISWA_LIFECYCLE: `rapor_nusa_${madrasahId}_siswa_lifecycle_v1`,
    STUDENT_HISTORY: `rapor_nusa_${madrasahId}_student_history_v1`,
    LIFECYCLE_BATCHES: `rapor_nusa_${madrasahId}_lifecycle_batches_v1`,
  };
}

export interface UploadLockRecord {
  id: string;
  madrasah_id: MadrasahId;
  kode_mapel: string;
  kelas: string;
  tahun_ajaran: string;
  semester: string;
  is_locked: boolean;
  updated_at?: string;
}

// =====================================================================
// IN-MEMORY STORE (HYDRATED FROM CLOUDFLARE D1, ZERO LOCALSTORAGE DATA)
// =====================================================================
const memoryStore = new Map<string, unknown>();
const d1HydratedMap = new Map<MadrasahId, boolean>();
const d1HydrateInFlight = new Map<MadrasahId, Promise<boolean>>();

function hasStoreKey(key: string): boolean {
  return memoryStore.has(key);
}

function getStoreData<T>(key: string, defaultVal: T): T {
  if (!memoryStore.has(key)) return defaultVal;
  const val = memoryStore.get(key);
  if (Array.isArray(val)) {
    return [...val] as unknown as T;
  }
  if (val !== null && typeof val === "object") {
    return { ...(val as Record<string, unknown>) } as unknown as T;
  }
  return val as T;
}

function setStoreData<T>(key: string, val: T): boolean {
  if (Array.isArray(val)) {
    memoryStore.set(key, [...val]);
  } else if (val !== null && typeof val === "object") {
    memoryStore.set(key, { ...(val as Record<string, unknown>) });
  } else {
    memoryStore.set(key, val);
  }
  return true;
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== "string") return raw as T;
  if (!raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toBool(v: unknown, defaultVal = false): boolean {
  if (v === undefined || v === null) return defaultVal;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") return v === "1" || v.toLowerCase() === "true";
  return Boolean(v);
}

export interface D1SyncResult {
  ok: boolean;
  skipped?: boolean;
  status?: number;
  message?: string;
  data?: unknown;
}

const d1ConfirmedNilaiByMadrasah = new Map<MadrasahId, Map<string, NilaiMapelItem>>();
const d1ConfirmedWaliByMadrasah = new Map<MadrasahId, Map<string, RaporWaliItem>>();
const d1PendingUnsyncedNilaiByMadrasah = new Map<MadrasahId, Set<string>>();
const d1PendingUnsyncedWaliByMadrasah = new Map<MadrasahId, Set<string>>();

function getConfirmedNilaiMap(madrasahId: MadrasahId): Map<string, NilaiMapelItem> {
  let map = d1ConfirmedNilaiByMadrasah.get(madrasahId);
  if (!map) {
    map = new Map<string, NilaiMapelItem>();
    d1ConfirmedNilaiByMadrasah.set(madrasahId, map);
  }
  return map;
}

function getConfirmedWaliMap(madrasahId: MadrasahId): Map<string, RaporWaliItem> {
  let map = d1ConfirmedWaliByMadrasah.get(madrasahId);
  if (!map) {
    map = new Map<string, RaporWaliItem>();
    d1ConfirmedWaliByMadrasah.set(madrasahId, map);
  }
  return map;
}

function getPendingUnsyncedNilaiSet(madrasahId: MadrasahId): Set<string> {
  let set = d1PendingUnsyncedNilaiByMadrasah.get(madrasahId);
  if (!set) {
    set = new Set<string>();
    d1PendingUnsyncedNilaiByMadrasah.set(madrasahId, set);
  }
  return set;
}

function getPendingUnsyncedWaliSet(madrasahId: MadrasahId): Set<string> {
  let set = d1PendingUnsyncedWaliByMadrasah.get(madrasahId);
  if (!set) {
    set = new Set<string>();
    d1PendingUnsyncedWaliByMadrasah.set(madrasahId, set);
  }
  return set;
}

function makeNilaiCompositeKey(tahun: string, semester: string, nis: string, kodeMapel: string): string {
  return `${tahun}::${semester}::${nis}::${kodeMapel.toLowerCase()}`;
}

function makeWaliCompositeKey(tahun: string, semester: string, nis: string): string {
  return `${tahun}::${semester}::${nis}`;
}

let d1WriteQueue: Promise<void> = Promise.resolve();
let pendingD1Writes = 0;

export function getPendingD1WriteCount(): number {
  return pendingD1Writes;
}

function enqueueD1Write<T>(task: () => Promise<T>): Promise<T> {
  if (!isD1Configured) {
    return task();
  }
  pendingD1Writes++;
  let resolveOuter!: (value: T) => void;
  let rejectOuter!: (reason?: unknown) => void;
  const resultPromise = new Promise<T>((res, rej) => {
    resolveOuter = res;
    rejectOuter = rej;
  });

  d1WriteQueue = d1WriteQueue
    .catch(() => {})
    .then(async () => {
      try {
        const out = await task();
        resolveOuter(out);
      } catch (err) {
        rejectOuter(err);
      }
    })
    .catch(() => {})
    .finally(() => {
      pendingD1Writes = Math.max(0, pendingD1Writes - 1);
    });

  return resultPromise;
}

export async function flushD1Writes(): Promise<void> {
  try {
    await d1WriteQueue;
  } catch {
    // Abaikan error agar pemanggil tetap melanjutkan
  }
}

function syncD1(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown
): Promise<D1SyncResult> {
  if (!isD1Configured) {
    return Promise.resolve({ ok: true, skipped: true });
  }
  return enqueueD1Write<D1SyncResult>(async () => {
    const req =
      method === "POST"
        ? d1Client.post(path, body)
        : method === "PUT"
          ? d1Client.put(path, body)
          : d1Client.del(path, body);
    const res = await req;
    if (!res.success) {
      const status = res.status ?? 0;
      const errMsg =
        res.message ||
        (status === 0
          ? "Koneksi internet terputus atau server tidak dapat dijangkau."
          : `Server mengembalikan status ${status}.`);
      console.warn(`D1 sync [${method} ${path}] failed (${status}):`, errMsg);
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(
          new CustomEvent("rapor-d1-sync-error", {
            detail: { method, path, status, message: errMsg },
          })
        );
      }
      return { ok: false, status, message: errMsg };
    }
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent("rapor-d1-sync-success", {
          detail: { method, path, status: res.status ?? 200 },
        })
      );
    }
    return { ok: true, status: res.status ?? 200, message: res.message, data: res.data };
  });
}

export async function fetchPublicSummary(): Promise<{
  mts: { config: SchoolConfig; siswaCount: number; kelasCount: number };
  ma: { config: SchoolConfig; siswaCount: number; kelasCount: number };
} | null> {
  if (!isD1Configured) return null;
  const res = await d1Client.get<{
    mts?: { config?: SchoolConfig | null; siswaCount?: number; kelasCount?: number };
    ma?: { config?: SchoolConfig | null; siswaCount?: number; kelasCount?: number };
  }>("/api/public/summary");
  if (!res.success || !res.data) return null;
  return {
    mts: {
      config: res.data.mts?.config || getSchoolConfig("mts"),
      siswaCount: res.data.mts?.siswaCount ?? getAllSiswa("mts").length,
      kelasCount: res.data.mts?.kelasCount ?? getDropdownOptions("mts").kelas.length,
    },
    ma: {
      config: res.data.ma?.config || getSchoolConfig("ma"),
      siswaCount: res.data.ma?.siswaCount ?? getAllSiswa("ma").length,
      kelasCount: res.data.ma?.kelasCount ?? getDropdownOptions("ma").kelas.length,
    },
  };
}

export async function fetchServerSession(): Promise<{
  authenticated: boolean;
  available: boolean;
  user?: User;
  madrasahId?: MadrasahId;
}> {
  if (!isD1Configured) return { authenticated: false, available: false };
  const res = await d1Client.get<{ user?: User; session?: { madrasahId?: MadrasahId } }>("/api/auth/me");
  if (res.status === 404 || res.status === 0) {
    return { authenticated: false, available: false };
  }
  if (!res.success || !res.data?.user) {
    return { authenticated: false, available: true };
  }
  return {
    authenticated: true,
    available: true,
    user: res.data.user,
    madrasahId: res.data.session?.madrasahId || res.data.user.madrasah_id,
  };
}

export async function logoutServerSession(): Promise<void> {
  if (!isD1Configured) return;
  try {
    await d1Client.post("/api/auth/logout", {});
  } catch {
    // Abaikan error jaringan saat logout
  }
}

// =====================================================================
// IN-MEMORY QUERY CACHE (EXPENSIVE COMPUTATIONS CACHING)
// =====================================================================
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}
const memoryCache = new Map<string, CacheEntry<any>>();
const CACHE_TTL_MS = 60 * 1000; // 60 detik

export function getCachedQuery<T>(key: string, computeFn: () => T, ttlMs: number = CACHE_TTL_MS): T {
  const cached = memoryCache.get(key);
  const now = Date.now();
  if (cached && now - cached.timestamp < ttlMs) {
    return cached.data;
  }
  const result = computeFn();
  memoryCache.set(key, { data: result, timestamp: now });
  return result;
}

export function invalidateQueryCache(prefixPattern?: string): void {
  if (!prefixPattern) {
    memoryCache.clear();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (
      key === prefixPattern ||
      key.startsWith(`${prefixPattern}:`) ||
      key.includes(`:${prefixPattern}:`) ||
      key.endsWith(`:${prefixPattern}`)
    ) {
      memoryCache.delete(key);
    }
  }
}

let legacySessionCleaned = false;

function ensureMemorySeed(mid: MadrasahId): void {
  const keys = getStorageKeys(mid);
  const seedUsers = mid === "mts" ? SEED_USERS_MTS : SEED_USERS_MA;
  const seedSiswa = mid === "mts" ? SEED_SISWA_MTS : SEED_SISWA_MA;
  const seedMapel = mid === "mts" ? SEED_MAPEL_MTS : SEED_MAPEL_MA;
  const seedEkskul = mid === "mts" ? SEED_EKSKUL_MTS : SEED_EKSKUL_MA;
  const seedConfig = SCHOOL_CONFIGS[mid];

  if (!hasStoreKey(keys.CONFIG)) setStoreData(keys.CONFIG, { ...seedConfig });
  if (!hasStoreKey(keys.USERS)) setStoreData(keys.USERS, seedUsers.map((u) => ({ ...u })));
  if (!hasStoreKey(keys.SISWA)) setStoreData(keys.SISWA, seedSiswa.map((s) => ({ ...s })));
  if (!hasStoreKey(keys.MAPEL)) setStoreData(keys.MAPEL, seedMapel.map((m) => ({ ...m })));
  if (!hasStoreKey(keys.EKSKUL)) setStoreData(keys.EKSKUL, seedEkskul.map((e) => ({ ...e })));
  if (!hasStoreKey(keys.PERIODS)) setStoreData(keys.PERIODS, DEFAULT_ACADEMIC_PERIODS.map((p) => ({ ...p })));
  if (!hasStoreKey(keys.ASSIGNMENTS)) setStoreData(keys.ASSIGNMENTS, []);
  if (!hasStoreKey(keys.HOMEROOMS)) setStoreData(keys.HOMEROOMS, []);
  if (!hasStoreKey(keys.BOBOT)) setStoreData(keys.BOBOT, []);
  if (!hasStoreKey(keys.STATUS_KIRIM)) setStoreData(keys.STATUS_KIRIM, []);
  if (!hasStoreKey(keys.UPLOAD_LOCKS)) setStoreData(keys.UPLOAD_LOCKS, []);
  if (!hasStoreKey(keys.NILAI)) setStoreData(keys.NILAI, []);
  if (!hasStoreKey(keys.NILAI_EKSKUL)) setStoreData(keys.NILAI_EKSKUL, []);
  if (!hasStoreKey(keys.RAPOR_WALI)) setStoreData(keys.RAPOR_WALI, []);
  if (!hasStoreKey(keys.P5RA)) setStoreData(keys.P5RA, []);
  if (!hasStoreKey(keys.KKTP)) setStoreData(keys.KKTP, []);
}

function applyBootstrapPayloadToMemory(mid: MadrasahId, rawPayload: Record<string, any>): void {
  const keys = getStorageKeys(mid);

  const cfg = rawPayload.school_config || rawPayload.config;
  if (cfg && typeof cfg === "object") {
    setStoreData(keys.CONFIG, { ...SCHOOL_CONFIGS[mid], ...cfg, id: mid });
  }

  const users = rawPayload.profiles || rawPayload.users;
  if (Array.isArray(users) && users.length > 0) {
    setStoreData(
      keys.USERS,
      users.map((u: any) => ({
        ...u,
        madrasah_id: mid,
        username: normalizeUsername(u.username || "") || String(u.username || "").trim(),
        is_super_admin: toBool(u.is_super_admin, false),
      }))
    );
  }

  const periods = rawPayload.academic_years || rawPayload.periods;
  if (Array.isArray(periods) && periods.length > 0) {
    setStoreData(
      keys.PERIODS,
      periods.map((p: any) => ({
        ...p,
        is_active: toBool(p.is_active, false),
      }))
    );
  }

  const homeroomsRaw = rawPayload.homerooms || rawPayload.classes;
  if (Array.isArray(homeroomsRaw)) {
    const normalizedHomerooms: HomeroomAssignment[] = homeroomsRaw
      .filter((h: any) => h.wali_guru_id || h.wali_kelas_id)
      .map((h: any) => ({
        id: h.id || `wali-${normalizeKelas(h.kelas || h.nama_kelas || "")}`,
        madrasah_id: mid,
        kelas: normalizeKelas(h.kelas || h.nama_kelas || ""),
        wali_guru_id: String(h.wali_guru_id || h.wali_kelas_id || ""),
        wali_guru_nama: String(h.wali_guru_nama || ""),
      }));
    setStoreData(keys.HOMEROOMS, normalizedHomerooms);
  }

  const siswaRaw = rawPayload.students || rawPayload.siswa;
  if (Array.isArray(siswaRaw) && siswaRaw.length > 0) {
    const mapped = siswaRaw.map((s: any) => ({
      ...s,
      madrasah_id: mid,
      kelas: normalizeKelasName(s.kelas || ""),
      status: (s.status || "aktif") as StudentStatus,
      kelas_terakhir: s.kelas_terakhir ? normalizeKelasName(s.kelas_terakhir) : normalizeKelasName(s.kelas || ""),
    }));
    const activeOnly = mapped.filter((s: Siswa) => !s.status || s.status === "aktif");
    const nonActive = mapped.filter((s: Siswa) => s.status && s.status !== "aktif");
    setStoreData(keys.SISWA, activeOnly);
    if (Array.isArray(rawPayload.siswa_lifecycle)) {
      const serverNonActive = rawPayload.siswa_lifecycle.map((s: any) => ({
        ...s,
        madrasah_id: mid,
        kelas: normalizeKelasName(s.kelas || ""),
        kelas_terakhir: s.kelas_terakhir ? normalizeKelasName(s.kelas_terakhir) : normalizeKelasName(s.kelas || ""),
      }));
      setStoreData(keys.SISWA_LIFECYCLE, serverNonActive);
    } else if (nonActive.length > 0) {
      setStoreData(keys.SISWA_LIFECYCLE, nonActive);
    } else {
      setStoreData(keys.SISWA_LIFECYCLE, []);
    }
  } else if (Array.isArray(rawPayload.siswa_lifecycle)) {
    setStoreData(
      keys.SISWA_LIFECYCLE,
      rawPayload.siswa_lifecycle.map((s: any) => ({
        ...s,
        madrasah_id: mid,
        kelas: normalizeKelasName(s.kelas || ""),
        kelas_terakhir: s.kelas_terakhir ? normalizeKelasName(s.kelas_terakhir) : normalizeKelasName(s.kelas || ""),
      }))
    );
  }

  const mapelRaw = rawPayload.subjects || rawPayload.mapel;
  if (Array.isArray(mapelRaw) && mapelRaw.length > 0) {
    setStoreData(
      keys.MAPEL,
      mapelRaw.map((m: any) => ({
        ...m,
        madrasah_id: mid,
        kkm: Number(m.kkm) || 75,
        urutan: m.urutan !== undefined ? Number(m.urutan) : undefined,
      }))
    );
  }

  const ekskulRaw = rawPayload.extracurriculars || rawPayload.ekskul;
  if (Array.isArray(ekskulRaw) && ekskulRaw.length > 0) {
    setStoreData(keys.EKSKUL, ekskulRaw);
  }

  const assignsRaw = rawPayload.teacher_assignments || rawPayload.assignments;
  if (Array.isArray(assignsRaw)) {
    setStoreData(
      keys.ASSIGNMENTS,
      assignsRaw.map((a: any) => ({
        ...a,
        madrasah_id: mid,
        kelas: normalizeKelas(a.kelas || ""),
      }))
    );
  }

  const bobotRaw = rawPayload.grade_weights || rawPayload.bobot;
  if (Array.isArray(bobotRaw)) {
    setStoreData(
      keys.BOBOT,
      bobotRaw.map((b: any) => ({
        ...b,
        madrasah_id: mid,
        kelas: normalizeKelas(b.kelas || ""),
        bobot_formatif: Number(b.bobot_formatif ?? 50),
        bobot_sts: Number(b.bobot_sts ?? 25),
        bobot_sas: Number(b.bobot_sas ?? 25),
      }))
    );
  }

  const statusRaw = rawPayload.grade_submission_status || rawPayload.status_kirim;
  if (Array.isArray(statusRaw)) {
    setStoreData(
      keys.STATUS_KIRIM,
      statusRaw.map((s: any) => ({
        ...s,
        madrasah_id: mid,
        kelas: normalizeKelas(s.kelas || ""),
        is_sent: toBool(s.is_sent, false),
      }))
    );
  }

  const locksRaw = rawPayload.upload_locks;
  if (Array.isArray(locksRaw)) {
    setStoreData(
      keys.UPLOAD_LOCKS,
      locksRaw.map((l: any) => ({
        ...l,
        madrasah_id: mid,
        kelas: normalizeKelas(l.kelas || ""),
        is_locked: toBool(l.is_locked, false),
      }))
    );
  }

  const nilaiRaw = rawPayload.subject_grades || rawPayload.nilai;
  if (Array.isArray(nilaiRaw)) {
    const normalizedNilai: NilaiMapelItem[] = nilaiRaw.map((n: any) => ({
      ...n,
      madrasah_id: mid,
      nilai_harian_1: Number(n.nilai_harian_1) || 0,
      nilai_harian_2: Number(n.nilai_harian_2) || 0,
      nilai_harian_3: Number(n.nilai_harian_3) || 0,
      nilai_harian_4: Number(n.nilai_harian_4) || 0,
      nilai_harian_5:
        n.nilai_harian_5 === null || n.nilai_harian_5 === undefined
          ? null
          : Number(n.nilai_harian_5),
      nilai_harian_6:
        n.nilai_harian_6 === null || n.nilai_harian_6 === undefined
          ? null
          : Number(n.nilai_harian_6),
      nilai_uts: Number(n.nilai_uts) || 0,
      nilai_uas: Number(n.nilai_uas) || 0,
      nilai_akhir: Number(n.nilai_akhir) || 0,
      nilai_akhir_murni:
        n.nilai_akhir_murni !== undefined && n.nilai_akhir_murni !== null
          ? Number(n.nilai_akhir_murni)
          : undefined,
      nilai_olahan:
        n.nilai_olahan !== undefined && n.nilai_olahan !== null
          ? Number(n.nilai_olahan)
          : undefined,
      rata_harian_murni:
        n.rata_harian_murni !== undefined && n.rata_harian_murni !== null
          ? Number(n.rata_harian_murni)
          : undefined,
      rata_harian_olahan:
        n.rata_harian_olahan !== undefined && n.rata_harian_olahan !== null
          ? Number(n.rata_harian_olahan)
          : undefined,
      nilai_uts_olahan:
        n.nilai_uts_olahan !== undefined && n.nilai_uts_olahan !== null
          ? Number(n.nilai_uts_olahan)
          : undefined,
      nilai_uas_olahan:
        n.nilai_uas_olahan !== undefined && n.nilai_uas_olahan !== null
          ? Number(n.nilai_uas_olahan)
          : undefined,
      is_manual_catatan: toBool(n.is_manual_catatan, false),
      is_manual_na: toBool(n.is_manual_na, false),
      sub_skills: safeParseJson(n.sub_skills, undefined),
    }));
    setStoreData(keys.NILAI, normalizedNilai);
    const confirmedMap = new Map<string, NilaiMapelItem>();
    for (const row of normalizedNilai) {
      confirmedMap.set(
        makeNilaiCompositeKey(row.tahun_ajaran, row.semester, row.nis, row.kode_mapel),
        { ...row }
      );
    }
    d1ConfirmedNilaiByMadrasah.set(mid, confirmedMap);
    getPendingUnsyncedNilaiSet(mid).clear();
  }

  const eksGradesRaw = rawPayload.extracurricular_grades || rawPayload.nilai_ekskul;
  if (Array.isArray(eksGradesRaw)) {
    setStoreData(
      keys.NILAI_EKSKUL,
      eksGradesRaw.map((e: any) => ({
        ...e,
        madrasah_id: mid,
        checked: toBool(e.checked, true),
      }))
    );
  }

  const raporWaliRaw = rawPayload.homeroom_reports || rawPayload.rapor_wali;
  if (Array.isArray(raporWaliRaw)) {
    const normalizedWali: RaporWaliItem[] = raporWaliRaw.map((r: any) => ({
      ...r,
      madrasah_id: mid,
      sakit: Number(r.sakit) || 0,
      izin: Number(r.izin) || 0,
      tanpa_keterangan: Number(r.tanpa_keterangan) || 0,
    }));
    setStoreData(keys.RAPOR_WALI, normalizedWali);
    const confirmedWali = new Map<string, RaporWaliItem>();
    for (const row of normalizedWali) {
      confirmedWali.set(makeWaliCompositeKey(row.tahun_ajaran, row.semester, row.nis), { ...row });
    }
    d1ConfirmedWaliByMadrasah.set(mid, confirmedWali);
    getPendingUnsyncedWaliSet(mid).clear();
  }

  const p5raRaw = rawPayload.p5ra_grades || rawPayload.p5ra;
  if (Array.isArray(p5raRaw)) {
    setStoreData(keys.P5RA, p5raRaw);
  }

  const kktpRaw = rawPayload.kktp_configs || rawPayload.kktp;
  if (Array.isArray(kktpRaw)) {
    setStoreData(
      keys.KKTP,
      kktpRaw.map((k: any) => ({
        ...k,
        madrasah_id: mid,
        kelas: normalizeKelas(k.kelas || ""),
        kriteria_list: safeParseJson(k.kriteria_list, []),
        rubrik_items: safeParseJson(k.rubrik_items, []),
        interval_items: safeParseJson(k.interval_items, []),
        min_kriteria_tuntas: Number(k.min_kriteria_tuntas ?? 3),
        nilai_tuntas_minimal: Number(k.nilai_tuntas_minimal ?? 75),
      }))
    );
  }

  const loginLogsRaw = rawPayload.login_logs;
  if (Array.isArray(loginLogsRaw)) {
    setStoreData(keys.LOGIN_LOGS, loginLogsRaw);
    setStoreData(keys.LOGIN_LOGS_SEEDED, true);
  }

  const syncLogsRaw = rawPayload.sync_logs;
  if (Array.isArray(syncLogsRaw)) {
    setStoreData(
      keys.SYNC_LOGS,
      syncLogsRaw.map((s: any) => ({
        ...s,
        payload_snapshot: safeParseJson(s.payload_snapshot, undefined),
      }))
    );
    setStoreData(keys.SYNC_LOGS_SEEDED, true);
  }

  const integrationRaw = rawPayload.api_integrations || rawPayload.integration;
  if (Array.isArray(integrationRaw) && integrationRaw.length > 0) {
    const item = integrationRaw[0];
    setStoreData(keys.INTEGRATION, {
      ...DEFAULT_SINUSA_CONFIG,
      ...item,
      madrasah_id: mid,
      is_active: toBool(item.is_active, true),
      auto_sync_on_send: toBool(item.auto_sync_on_send, false),
    });
  } else if (integrationRaw && typeof integrationRaw === "object" && !Array.isArray(integrationRaw)) {
    setStoreData(keys.INTEGRATION, {
      ...DEFAULT_SINUSA_CONFIG,
      ...integrationRaw,
      madrasah_id: mid,
      is_active: toBool((integrationRaw as any).is_active, true),
      auto_sync_on_send: toBool((integrationRaw as any).auto_sync_on_send, false),
    });
  }
}

export interface D1HydrateErrorInfo {
  madrasahId: MadrasahId;
  status: number;
  message: string;
  isQuotaLimit: boolean;
  timestamp: string;
}

let lastD1HydrateError: D1HydrateErrorInfo | null = null;

export function getLastD1HydrateError(): D1HydrateErrorInfo | null {
  return lastD1HydrateError;
}

export function isD1Hydrated(madrasahId: MadrasahId): boolean {
  return Boolean(d1HydratedMap.get(madrasahId));
}

function reportD1HydrateError(info: D1HydrateErrorInfo | null): void {
  lastD1HydrateError = info;
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("rapor-d1-error", { detail: info }));
    } catch {
      // Abaikan
    }
  }
}

export async function hydrateFromD1(
  madrasahId?: MadrasahId,
  options?: { force?: boolean; tahun?: string; semester?: string }
): Promise<boolean> {
  if (!isD1Configured) return false;
  const targets: MadrasahId[] = madrasahId ? [madrasahId] : ["mts", "ma"];
  const results = await Promise.all(
    targets.map(async (mid) => {
      if (!options?.force && d1HydratedMap.get(mid)) return true;
      if (!options?.force && d1HydrateInFlight.has(mid)) {
        return d1HydrateInFlight.get(mid)!;
      }

      const promise = (async () => {
        try {
          ensureMemorySeed(mid);
          if (options?.force) {
            await flushD1Writes();
          }
          const res = await d1Client.get<Record<string, any>>("/api/bootstrap", {
            madrasah_id: mid,
            ...(options?.tahun ? { tahun: options.tahun } : {}),
            ...(options?.semester ? { semester: options.semester } : {}),
          });
          if (!res.success || !res.data) {
            const msg = res.message || `Gagal memuat data dari server (HTTP ${res.status || 0}).`;
            const isQuota = res.status === 503 || /exceeded d1|kuota harian|row read|row write|7500/i.test(msg);
            if (res.status !== 401 && res.status !== 404) {
              reportD1HydrateError({
                madrasahId: mid,
                status: res.status || 500,
                message: msg,
                isQuotaLimit: isQuota,
                timestamp: new Date().toISOString(),
              });
            }
            return false;
          }

          reportD1HydrateError(null);
          const payload = res.data;
          const usersArr = payload.profiles || payload.users;
          const studentsArr = payload.students || payload.siswa;
          const isEmptyDb =
            (!Array.isArray(usersArr) || usersArr.length === 0) &&
            (!Array.isArray(studentsArr) || studentsArr.length === 0);

          if (isEmptyDb) {
            const seedRes = await d1Client.post("/api/bootstrap", {
              mode: "seed_if_empty",
              madrasah_id: mid,
              config: SCHOOL_CONFIGS[mid],
              periods: DEFAULT_ACADEMIC_PERIODS,
              users: mid === "mts" ? SEED_USERS_MTS : SEED_USERS_MA,
              siswa: mid === "mts" ? SEED_SISWA_MTS : SEED_SISWA_MA,
              mapel: mid === "mts" ? SEED_MAPEL_MTS : SEED_MAPEL_MA,
              ekskul: mid === "mts" ? SEED_EKSKUL_MTS : SEED_EKSKUL_MA,
              homerooms: [],
            });
            if (!seedRes.success) {
              return false;
            }
          } else {
            applyBootstrapPayloadToMemory(mid, payload);
          }

          d1HydratedMap.set(mid, true);
          invalidateQueryCache(mid);
          if (typeof window !== "undefined") {
            try {
              window.dispatchEvent(
                new CustomEvent("rapor-d1-hydrated", { detail: { madrasahId: mid } })
              );
            } catch {
              // Abaikan bila environment tidak mendukung CustomEvent
            }
          }
          return true;
        } catch {
          return false;
        } finally {
          d1HydrateInFlight.delete(mid);
        }
      })();

      d1HydrateInFlight.set(mid, promise);
      return promise;
    })
  );

  return results.every(Boolean);
}

export async function refreshFromD1(madrasahId: MadrasahId): Promise<boolean> {
  return hydrateFromD1(madrasahId, { force: true });
}

// Inisialisasi awal non-destruktif untuk kedua madrasah:
// Mengisi in-memory store bila belum ada lalu menyinkronkan snapshot dari Cloudflare D1.
export function initializeLocalStorage(): void {
  (["mts", "ma"] as MadrasahId[]).forEach((mid) => {
    if (!d1HydratedMap.get(mid)) {
      ensureMemorySeed(mid);
    }
  });

  // Pembersihan kunci legacy UI/session lokal tanpa menyentuh data plotting D1
  if (!legacySessionCleaned) {
    if (typeof window !== "undefined") {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("rapor_nusa_locked_session_guru-mts-001");
          localStorage.removeItem("rapor_nusa_locked_session_nusa101");
          localStorage.removeItem("rapor_nusa_guru_last_step_mts_guru-mts-001");
        }
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.removeItem("rapor_nusa_skip_assign_modal_mts_guru-mts-001");
        }
      } catch {
        // Abaikan error storage bila diblokir
      }
    }
    legacySessionCleaned = true;
  }

  // JANGAN memanggil hydrateFromD1("mts") & hydrateFromD1("ma") di sini:
  // Selain boros 2x kuota baca D1 pada setiap muat halaman, pengguna belum login pun akan memicu request.
  // Hidrasi dijalankan tepat 1x di page.tsx hanya untuk madrasah aktif setelah sesi terverifikasi.
}

// Helper deteksi perangkat user
export function getBrowserDeviceInfo(): string {
  if (typeof window === "undefined") return "Server / System";
  const ua = navigator.userAgent;
  let browser = "Browser";
  if (ua.includes("Firefox")) browser = "Firefox";
  else if (ua.includes("Edg")) browser = "Edge";
  else if (ua.includes("Chrome")) browser = "Chrome";
  else if (ua.includes("Safari")) browser = "Safari";

  let os = "Desktop";
  if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Macintosh/i.test(ua)) os = "MacOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return `${browser} (${os})`;
}

export function recordLoginLog(
  madrasahId: MadrasahId,
  user: { id?: string; nama_user: string; username: string; role: string },
  status: "success" | "failed"
): void {
  const keys = getStorageKeys(madrasahId);
  const now = new Date();
  const timestamp = now.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const cleanLogUsername = normalizeUsername(user.username) || user.username.trim();
  const newLog: LoginLogItem = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    madrasah_id: madrasahId,
    user_id: user.id || "guest",
    nama_user: user.nama_user || cleanLogUsername,
    username: cleanLogUsername,
    role: user.role || "guru",
    timestamp,
    browser_device: getBrowserDeviceInfo(),
    status,
  };

  const logs = getStoreData<LoginLogItem[]>(keys.LOGIN_LOGS, []);
  const updated = [newLog, ...logs].slice(0, 150);
  setStoreData(keys.LOGIN_LOGS, updated);
  setStoreData(keys.LOGIN_LOGS_SEEDED, true);

  // Sync login log ke Cloudflare D1
  syncD1("POST", "/api/login-logs", newLog);
}

export function getLoginLogs(madrasahId: MadrasahId): LoginLogItem[] {
  const keys = getStorageKeys(madrasahId);
  if (hasStoreKey(keys.LOGIN_LOGS) || getStoreData<boolean>(keys.LOGIN_LOGS_SEEDED, false)) {
    return getStoreData<LoginLogItem[]>(keys.LOGIN_LOGS, []);
  }

  // Sediakan seed log awal sekali saja jika belum pernah diinisialisasi
  const seedLogs: LoginLogItem[] = [
    {
      id: "log_seed_1",
      madrasah_id: madrasahId,
      user_id: madrasahId === "mts" ? "admin-mts-root" : "admin-ma-root",
      nama_user: madrasahId === "mts" ? "Operator MTs Ma'arif NU 2" : "Operator MA Ma'arif Nurus Salam",
      username: madrasahId === "mts" ? "admin_mts" : "admin_ma",
      role: "admin",
      timestamp: new Date(Date.now() - 12 * 60 * 1000).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      browser_device: "Chrome (Windows)",
      status: "success",
    },
    {
      id: "log_seed_2",
      madrasah_id: madrasahId,
      user_id: madrasahId === "mts" ? "kamad-mts-root" : "kamad-ma-root",
      nama_user: madrasahId === "mts" ? "Ahmad Ulil Amin, Lc., M.S.I." : "M. Zen Pamuji, S.Pd.",
      username: madrasahId === "mts" ? "kamad_mts" : "kamad_ma",
      role: "kamad",
      timestamp: new Date(Date.now() - 48 * 60 * 1000).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      browser_device: "Safari (iOS)",
      status: "success",
    },
  ];
  setStoreData(keys.LOGIN_LOGS, seedLogs);
  setStoreData(keys.LOGIN_LOGS_SEEDED, true);
  return seedLogs;
}

export function clearLoginLogs(madrasahId: MadrasahId): void {
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.LOGIN_LOGS, []);
  setStoreData(keys.LOGIN_LOGS_SEEDED, true);
  syncD1("DELETE", "/api/login-logs", { madrasah_id: madrasahId, clear_all: true });
}

// =====================================================================
// 1. OTENTIKASI PENGGUNA BERDASARKAN KREDENSIAL ASLI
// =====================================================================
export function normalizeUsername(raw: string): string {
  return (raw || "").trim().replace(/^@+/, "").trim().toLowerCase();
}

export function normalizePhoneNumber(phone: string): string {
  if (!phone) return "";
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("62")) {
    digits = "0" + digits.slice(2);
  }
  return digits;
}

export function isAdminUser(user?: Partial<User> | null): boolean {
  if (!user) return false;
  if (user.is_super_admin) return true;
  if (String(user.role || "").trim().toLowerCase() === "admin") return true;
  const uname = normalizeUsername(user.username || "");
  if (
    uname === "admin" ||
    uname === "superadmin" ||
    uname === "admin_nusa" ||
    uname === "admin_mts" ||
    uname === "admin_ma"
  ) {
    return true;
  }
  const uid = String(user.id || "").trim();
  return uid === "super-admin-nusa" || uid === "admin-mts-root" || uid === "admin-ma-root";
}

export function hasAdminAccessForMadrasah(
  user: Partial<User> | null | undefined,
  madrasahId: MadrasahId
): boolean {
  if (!user) return false;
  if (user.is_super_admin) return true;
  if (!isAdminUser(user)) return false;
  return !user.madrasah_id || user.madrasah_id === madrasahId;
}

function enrichUserWithHomeroom(madrasahId: MadrasahId, user: User): User {
  const normalizedUsername = normalizeUsername(user.username) || user.username.trim();
  const resolvedRole: User["role"] =
    normalizedUsername === "admin_mts" || normalizedUsername === "admin_ma"
      ? "admin"
      : user.role;
  const baseUser: User = { ...user, username: normalizedUsername, role: resolvedRole };

  // Jaga role admin dan kamad agar tidak pernah tertimpa oleh homeroom
  if (isAdminUser(baseUser) || baseUser.role === "kamad") {
    return {
      ...baseUser,
      role: isAdminUser(baseUser) ? "admin" : baseUser.role,
    };
  }

  const homerooms = getHomeroomAssignments(madrasahId);
  const myHomerooms = homerooms.filter((h) => h.wali_guru_id === baseUser.id);

  if (myHomerooms.length > 0) {
    return {
      ...baseUser,
      role: "guru_walikelas",
      kelas_diampu: myHomerooms.map((h) => normalizeKelas(h.kelas)).join(", "),
    };
  }

  return {
    ...baseUser,
    role: baseUser.role === "guru_walikelas" ? "guru" : baseUser.role,
    kelas_diampu: baseUser.role === "guru_walikelas" ? "-" : baseUser.kelas_diampu,
  };
}

export async function loginUser(
  madrasahId: MadrasahId,
  username: string,
  pass: string
): Promise<{
  success: boolean;
  message?: string;
  user?: User;
  isGuru?: boolean;
  isWali?: boolean;
  isAdmin?: boolean;
  isKamad?: boolean;
}> {
  const uInput = normalizeUsername(username);
  const pInput = pass.trim();

  // 1. Prioritaskan autentikasi server-side (/api/auth/login -> HttpOnly cookie)
  if (isD1Configured) {
    await flushD1Writes();
    const authRes = await d1Client.post<{ user?: User }>("/api/auth/login", {
      madrasah_id: madrasahId,
      username: username.trim(),
      password: pInput,
    });

    // Jika endpoint /api/auth/login aktif (bukan 404/offline local dev)
    if (authRes.status !== 404 && authRes.status !== 0) {
      if (!authRes.success || !authRes.data?.user) {
        recordLoginLog(madrasahId, { nama_user: uInput || "Pengguna", username: uInput, role: "guru" }, "failed");
        return { success: false, message: authRes.message || "Username atau kata sandi salah!" };
      }

      // Hidrasi data madrasah setelah cookie sesi sah terpasang
      await hydrateFromD1(madrasahId, { force: true });
      const serverUser = authRes.data.user;
      const enrichedUser = serverUser.is_super_admin
        ? serverUser
        : enrichUserWithHomeroom(madrasahId, serverUser);
      recordLoginLog(madrasahId, enrichedUser, "success");

      const isAdm = isAdminUser(enrichedUser);
      const isKmd = enrichedUser.role === "kamad";
      const isWl = isAdm || enrichedUser.role === "wali_kelas" || enrichedUser.role === "guru_walikelas";
      const isGr = isAdm || enrichedUser.role === "guru" || enrichedUser.role === "guru_walikelas";

      return {
        success: true,
        user: enrichedUser,
        isGuru: isGr,
        isWali: isWl,
        isAdmin: isAdm,
        isKamad: isKmd,
      };
    }
  }

  // Fallback lokal (hanya saat `next dev` tanpa Cloudflare Pages Functions /api/auth/login)
  const isSuperAdminAlias =
    uInput === "admin" ||
    uInput === "superadmin" ||
    uInput === "admin_nusa";

  if (isSuperAdminAlias) {
    if (pInput === "123" || pInput === "123456" || pInput === "Matsamuda22") {
      const superAdminUser: User = {
        id: "super-admin-nusa",
        madrasah_id: madrasahId,
        username: uInput,
        nama_user: "Administrator Utama (MTs & MA)",
        role: "admin",
        kelas_diampu: "Semua",
        is_super_admin: true,
      };
      recordLoginLog(madrasahId, superAdminUser, "success");
      return {
        success: true,
        user: superAdminUser,
        isGuru: true,
        isWali: true,
        isAdmin: true,
        isKamad: false,
      };
    } else {
      recordLoginLog(madrasahId, { nama_user: "Admin Utama", username: uInput, role: "admin" }, "failed");
      return { success: false, message: "Kata sandi Administrator salah!" };
    }
  }

  if (isD1Configured) {
    if (!d1HydratedMap.get(madrasahId)) {
      await hydrateFromD1(madrasahId);
    }
  }

  const keys = getStorageKeys(madrasahId);
  const defUsers = madrasahId === "mts" ? SEED_USERS_MTS : SEED_USERS_MA;
  const normalizedInputWa = normalizePhoneNumber(uInput);

  const findMatchingUser = (list: User[]): User | undefined =>
    list.find((u) => {
      if (normalizeUsername(u.username) === uInput) return true;
      if (u.email && u.email.trim().toLowerCase() === uInput) return true;
      if (u.no_wa && normalizedInputWa.length >= 9) {
        const userWa = normalizePhoneNumber(u.no_wa);
        if (userWa && userWa === normalizedInputWa) return true;
      }
      return false;
    });

  let users = getStoreData<User[]>(keys.USERS, defUsers);
  let found = findMatchingUser(users);

  // Jika belum ditemukan di cache lokal (mis. akun baru dibuat operator di perangkat/sesi lain),
  // lakukan sinkronisasi paksa dari D1 sebelum menolak login.
  if (!found && isD1Configured) {
    const refreshed = await refreshFromD1(madrasahId);
    if (refreshed) {
      users = getStoreData<User[]>(keys.USERS, defUsers);
      found = findMatchingUser(users);
    }
  }

  if (!found) {
    const schoolName = madrasahId === "mts" ? "MTs Ma'arif NU 2" : "MA Ma'arif Nurus Salam";
    recordLoginLog(madrasahId, { nama_user: username, username: uInput || username, role: "unknown" }, "failed");
    return {
      success: false,
      message: `Akun "${username}" (Username / Email / No. WhatsApp) tidak terdaftar di ${schoolName}! Jika belum mengisi Email/WA di profil, silakan login dengan Username Anda.`,
    };
  }

  // Verifikasi Password secara ketat terhadap password tersimpan user
  // Fallback 'Lodoyo2026' hanya berlaku bila field password belum diset sama sekali
  let expectedPassword = found.password || "Lodoyo2026";
  if (pInput !== expectedPassword && isD1Configured) {
    // Cek ulang dari D1 barangkali operator baru saja mereset/mengubah sandi guru ini
    const refreshed = await refreshFromD1(madrasahId);
    if (refreshed) {
      users = getStoreData<User[]>(keys.USERS, defUsers);
      const freshUser = findMatchingUser(users);
      if (freshUser) {
        found = freshUser;
        expectedPassword = found.password || "Lodoyo2026";
      }
    }
  }

  if (pInput !== expectedPassword) {
    recordLoginLog(madrasahId, found, "failed");
    return { success: false, message: "Kata sandi salah! Periksa kembali kata sandi Anda." };
  }

  const enrichedUser = enrichUserWithHomeroom(madrasahId, found);
  const effectiveRole = enrichedUser.role;

  const isAdmin = effectiveRole === "admin";
  const isKamad = effectiveRole === "kamad";
  const isWali = effectiveRole === "wali_kelas" || effectiveRole === "guru_walikelas" || isAdmin;
  const isGuru = effectiveRole === "guru" || effectiveRole === "guru_walikelas" || isAdmin;

  recordLoginLog(madrasahId, enrichedUser, "success");

  return {
    success: true,
    user: enrichedUser,
    isGuru,
    isWali,
    isAdmin,
    isKamad,
  };
}

// =====================================================================
// 2. MANAJEMEN GURU & PENGGUNA OLEH OPERATOR
// =====================================================================
export function getTeachers(madrasahId: MadrasahId): User[] {
  const keys = getStorageKeys(madrasahId);
  const defUsers = madrasahId === "mts" ? SEED_USERS_MTS : SEED_USERS_MA;
  const users = getStoreData<User[]>(keys.USERS, defUsers);
  return users.filter((u) => u.role !== "admin" && u.role !== "kamad");
}

export function getAllUsers(madrasahId: MadrasahId): User[] {
  const keys = getStorageKeys(madrasahId);
  const defUsers = madrasahId === "mts" ? SEED_USERS_MTS : SEED_USERS_MA;
  return getStoreData<User[]>(keys.USERS, defUsers);
}

export function addTeacher(
  madrasahId: MadrasahId,
  teacher: {
    nama_user: string;
    nip?: string;
    jenis_kelamin?: "L" | "P";
    username: string;
    password?: string;
  }
): { success: boolean; message: string; user?: User } {
  const keys = getStorageKeys(madrasahId);
  const all = getAllUsers(madrasahId);

  const cleanUser = normalizeUsername(teacher.username);
  if (!cleanUser) {
    return { success: false, message: "Username tidak boleh kosong!" };
  }
  if (all.some((u) => normalizeUsername(u.username) === cleanUser)) {
    return { success: false, message: `Username "${cleanUser}" sudah digunakan!` };
  }

  const newUser: User = {
    id: `guru-${madrasahId}-${Date.now()}`,
    madrasah_id: madrasahId,
    username: cleanUser,
    password: teacher.password?.trim() || "Lodoyo2026",
    nama_user: teacher.nama_user.trim(),
    nip: teacher.nip?.trim() || "-",
    jenis_kelamin: teacher.jenis_kelamin || "L",
    role: "guru",
    kelas_diampu: "-",
  };

  all.push(newUser);
  setStoreData(keys.USERS, all);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/guru", newUser);
  return { success: true, message: `Guru ${newUser.nama_user} berhasil ditambahkan!`, user: newUser };
}

export function updateTeacher(
  madrasahId: MadrasahId,
  teacher: User
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  const all = getAllUsers(madrasahId);
  const idx = all.findIndex((u) => u.id === teacher.id);
  if (idx < 0) return { success: false, message: "Guru tidak ditemukan!" };

  const cleanUsername = normalizeUsername(teacher.username ?? all[idx].username);
  if (!cleanUsername) {
    return { success: false, message: "Username tidak boleh kosong!" };
  }
  const dupUsername = all.find(
    (u, i) => i !== idx && normalizeUsername(u.username) === cleanUsername
  );
  if (dupUsername) {
    return { success: false, message: `Username "${cleanUsername}" sudah digunakan oleh ${dupUsername.nama_user}!` };
  }

  const updatedUser: User = {
    ...all[idx],
    ...teacher,
    username: cleanUsername,
    nama_user: (teacher.nama_user ?? all[idx].nama_user).trim(),
  };
  all[idx] = updatedUser;
  setStoreData(keys.USERS, all);

  // Sinkronkan nama wali kelas di homerooms & nama guru di assignments
  const homerooms = getHomeroomAssignments(madrasahId);
  let homeroomChanged = false;
  const updatedHomerooms = homerooms.map((h) => {
    if (h.wali_guru_id === updatedUser.id && h.wali_guru_nama !== updatedUser.nama_user) {
      homeroomChanged = true;
      return { ...h, wali_guru_nama: updatedUser.nama_user };
    }
    return h;
  });
  if (homeroomChanged) {
    setStoreData(keys.HOMEROOMS, updatedHomerooms);
  }

  const assignments = getTeacherAssignments(madrasahId);
  let assignChanged = false;
  const updatedAssignments = assignments.map((a) => {
    if (a.guru_id === updatedUser.id && a.guru_nama !== updatedUser.nama_user) {
      assignChanged = true;
      return { ...a, guru_nama: updatedUser.nama_user };
    }
    return a;
  });
  if (assignChanged) {
    setStoreData(keys.ASSIGNMENTS, updatedAssignments);
  }

  invalidateQueryCache(madrasahId);
  syncD1("PUT", "/api/guru", updatedUser);
  return { success: true, message: `Data guru ${updatedUser.nama_user} berhasil diperbarui!` };
}

export function deleteTeacher(
  madrasahId: MadrasahId,
  teacherId: string
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  let all = getAllUsers(madrasahId);
  all = all.filter((u) => u.id !== teacherId);
  setStoreData(keys.USERS, all);

  const assignments = getTeacherAssignments(madrasahId).filter((a) => a.guru_id !== teacherId);
  setStoreData(keys.ASSIGNMENTS, assignments);

  const homerooms = getHomeroomAssignments(madrasahId).filter((h) => h.wali_guru_id !== teacherId);
  setStoreData(keys.HOMEROOMS, homerooms);

  invalidateQueryCache(madrasahId);
  syncD1("DELETE", "/api/guru", { madrasah_id: madrasahId, id: teacherId });
  return { success: true, message: "Guru berhasil dihapus dari sistem." };
}

export function resetTeacherPassword(
  madrasahId: MadrasahId,
  teacherId: string
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  const all = getAllUsers(madrasahId);
  const idx = all.findIndex((u) => u.id === teacherId);
  if (idx < 0) return { success: false, message: "Guru tidak ditemukan!" };

  all[idx] = { ...all[idx], password: "Lodoyo2026" };
  setStoreData(keys.USERS, all);
  invalidateQueryCache(madrasahId);

  const cleanUname = normalizeUsername(all[idx].username) || all[idx].username;
  syncD1("PUT", "/api/profiles", {
    mode: "reset_password",
    madrasah_id: madrasahId,
    id: all[idx].id,
    username: cleanUname,
    password: "Lodoyo2026",
  });

  return { success: true, message: `Password @${cleanUname} (${all[idx].nama_user}) berhasil direset ke "Lodoyo2026"!` };
}

export function resetAllTeachersPassword(
  madrasahId: MadrasahId
): { success: boolean; message: string; count: number } {
  const keys = getStorageKeys(madrasahId);
  const all = getAllUsers(madrasahId);
  let count = 0;
  const updatedUsers = all.map((u) => {
    if (u.role !== "admin" && u.role !== "kamad") {
      count++;
      return { ...u, password: "Lodoyo2026" };
    }
    return u;
  });
  setStoreData(keys.USERS, updatedUsers);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/guru", {
    mode: "reset_all_passwords",
    madrasah_id: madrasahId,
    password: "Lodoyo2026",
  });
  return { success: true, message: `Seluruh password (${count} guru) berhasil direset ke default "Lodoyo2026"!`, count };
}

export function updateUserProfile(
  madrasahId: MadrasahId,
  userId: string,
  profile: Partial<User>,
  options?: { skipSyncD1?: boolean }
): { success: boolean; message: string; user?: User } {
  const keys = getStorageKeys(madrasahId);
  const all = getAllUsers(madrasahId);
  const normProfileUser = profile.username ? normalizeUsername(profile.username) : "";
  const idx = all.findIndex(
    (u) => u.id === userId || (normProfileUser && normalizeUsername(u.username) === normProfileUser)
  );
  if (idx < 0) return { success: false, message: "Pengguna tidak ditemukan!" };

  const hasEmailField = profile.email !== undefined;
  const cleanEmail = hasEmailField ? (profile.email || "").trim().toLowerCase() : undefined;
  if (cleanEmail) {
    const dupEmail = all.find(
      (u, i) => i !== idx && u.email && u.email.trim().toLowerCase() === cleanEmail
    );
    if (dupEmail) {
      return { success: false, message: `Email "${cleanEmail}" sudah digunakan oleh akun guru lain!` };
    }
  }

  const normWa = profile.no_wa ? normalizePhoneNumber(profile.no_wa) : "";
  if (normWa && normWa.length >= 9) {
    const dupWa = all.find(
      (u, i) => i !== idx && u.no_wa && normalizePhoneNumber(u.no_wa) === normWa
    );
    if (dupWa) {
      return { success: false, message: `Nomor WhatsApp "${profile.no_wa}" sudah terdaftar pada akun guru lain!` };
    }
  }

  const resolvedJk: "L" | "P" =
    profile.jenis_kelamin === "P" || profile.jenis_kelamin === "L"
      ? profile.jenis_kelamin
      : all[idx].jenis_kelamin === "P"
        ? "P"
        : "L";

  const nextUser: User = {
    ...all[idx],
    ...profile,
    jenis_kelamin: resolvedJk,
    ...(hasEmailField ? { email: cleanEmail } : {}),
  };

  all[idx] = nextUser;
  setStoreData(keys.USERS, all);

  if (profile.nama_user && profile.nama_user.trim()) {
    const cleanName = profile.nama_user.trim();
    const targetUid = all[idx].id;
    const homerooms = getHomeroomAssignments(madrasahId);
    let hChanged = false;
    const updatedHomerooms = homerooms.map((h) => {
      if (h.wali_guru_id === targetUid && h.wali_guru_nama !== cleanName) {
        hChanged = true;
        return { ...h, wali_guru_nama: cleanName };
      }
      return h;
    });
    if (hChanged) setStoreData(keys.HOMEROOMS, updatedHomerooms);

    const assignments = getTeacherAssignments(madrasahId);
    let aChanged = false;
    const updatedAssignments = assignments.map((a) => {
      if (a.guru_id === targetUid && a.guru_nama !== cleanName) {
        aChanged = true;
        return { ...a, guru_nama: cleanName };
      }
      return a;
    });
    if (aChanged) setStoreData(keys.ASSIGNMENTS, updatedAssignments);
  }

  invalidateQueryCache(madrasahId);

  if (!options?.skipSyncD1) {
    const { password: _omitPw, ...safeProfilePayload } = all[idx];
    void _omitPw;
    syncD1("PUT", "/api/profiles", {
      ...safeProfilePayload,
      madrasah_id: madrasahId,
    });
  }

  // Re-enrich dengan homerooms agar simpan profil tidak pernah mencabut peran Wali Kelas
  const enriched = enrichUserWithHomeroom(madrasahId, all[idx]);
  return { success: true, message: "Identitas profil berhasil diperbarui!", user: enriched };
}

export async function updateUserProfileAsync(
  madrasahId: MadrasahId,
  userId: string,
  profile: Partial<User>
): Promise<{ success: boolean; message: string; user?: User }> {
  const localRes = updateUserProfile(madrasahId, userId, profile, { skipSyncD1: true });
  if (!localRes.success || !localRes.user) return localRes;
  if (!isD1Configured) return localRes;

  const { password: _omitPw, ...safePayload } = localRes.user;
  void _omitPw;
  const res = await d1Client.put("/api/profiles", {
    ...safePayload,
    madrasah_id: madrasahId,
  });
  if (!res.success && res.status && res.status !== 404 && res.status !== 0) {
    return {
      success: false,
      message: res.message || `Gagal menyimpan profil ke server (HTTP ${res.status}).`,
    };
  }
  return localRes;
}

export function changeUserPassword(
  madrasahId: MadrasahId,
  userId: string,
  oldPass: string,
  newPass: string
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  const all = getAllUsers(madrasahId);
  const idx = all.findIndex((u) => u.id === userId);
  if (idx < 0) return { success: false, message: "Pengguna tidak ditemukan!" };

  const currentPass = all[idx].password || "Lodoyo2026";
  if (oldPass.trim() !== currentPass) {
    return { success: false, message: "Kata sandi lama yang Anda masukkan salah!" };
  }

  const trimmedNew = (newPass || "").trim();
  if (trimmedNew.length < 4) {
    return { success: false, message: "Kata sandi baru minimal 4 karakter!" };
  }

  all[idx] = { ...all[idx], password: trimmedNew };
  setStoreData(keys.USERS, all);

  syncD1("PUT", "/api/profiles", {
    mode: "reset_password",
    madrasah_id: madrasahId,
    id: all[idx].id,
    username: all[idx].username,
    password: trimmedNew,
  });

  return { success: true, message: "Kata sandi berhasil diubah!" };
}

// =====================================================================
// 3. PENUGASAN GURU MENGAJAR (TEACHER ASSIGNMENTS)
// =====================================================================
export function getTeacherAssignments(madrasahId: MadrasahId): TeacherAssignment[] {
  const keys = getStorageKeys(madrasahId);
  return getStoreData<TeacherAssignment[]>(keys.ASSIGNMENTS, []).map((a) => ({
    ...a,
    kelas: normalizeKelas(a.kelas),
  }));
}

export function saveTeacherAssignments(
  madrasahId: MadrasahId,
  assignments: TeacherAssignment[]
): void {
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.ASSIGNMENTS, assignments);
  invalidateQueryCache(madrasahId);
  if (assignments.length === 0) {
    syncD1("DELETE", "/api/plotting", {
      madrasah_id: madrasahId,
      all: true,
    });
  } else {
    // Atomik 1 request replace_all (hindari jendela data kosong antara DELETE dan POST)
    syncD1("PUT", "/api/plotting", {
      madrasah_id: madrasahId,
      mode: "replace_all",
      items: assignments,
    });
  }
}

export function addTeacherAssignment(
  madrasahId: MadrasahId,
  assignment: Omit<TeacherAssignment, "id" | "madrasah_id">
): { success: boolean; message: string } {
  const list = getTeacherAssignments(madrasahId);
  const normKelas = normalizeKelas(assignment.kelas);
  const exist = list.find(
    (a) =>
      a.kode_mapel.toLowerCase() === assignment.kode_mapel.toLowerCase() &&
      isSameKelas(a.kelas, normKelas)
  );
  if (exist) {
    return {
      success: false,
      message: `Mata pelajaran ${assignment.nama_mapel} di kelas ${normKelas} sudah diampu oleh ${exist.guru_nama}!`,
    };
  }

  const newItem: TeacherAssignment = {
    ...assignment,
    kelas: normKelas,
    id: `assign-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    madrasah_id: madrasahId,
  };
  list.push(newItem);
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.ASSIGNMENTS, list);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/plotting", newItem);
  return { success: true, message: `Berhasil menugaskan ${assignment.guru_nama} untuk ${assignment.nama_mapel} di ${normKelas}!` };
}

export function deleteTeacherAssignment(madrasahId: MadrasahId, id: string): void {
  const list = getTeacherAssignments(madrasahId).filter((a) => a.id !== id);
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.ASSIGNMENTS, list);
  invalidateQueryCache(madrasahId);
  syncD1("DELETE", "/api/plotting", { madrasah_id: madrasahId, id });
}

/**
 * Mengembalikan seluruh penugasan mengajar milik satu guru tertentu (kelas ternormalisasi).
 */
export function getGuruAssignmentsByGuru(
  madrasahId: MadrasahId,
  guruId: string
): TeacherAssignment[] {
  if (!guruId) return [];
  // Admin (admin_mts, admin_ma, super admin) tidak pernah dikunci oleh daftar penugasan guru
  if (
    guruId === "super-admin-nusa" ||
    guruId === "admin-mts-root" ||
    guruId === "admin-ma-root"
  ) {
    return [];
  }
  const matchedUser = getAllUsers(madrasahId).find((u) => u.id === guruId);
  if (matchedUser && isAdminUser(matchedUser)) {
    return [];
  }
  return getTeacherAssignments(madrasahId).filter((a) => a.guru_id === guruId);
}

/**
 * Menyimpan self-assignment (multi-kelas & multi-mapel) oleh guru dari modal Konfigurasi & Kunci Sesi.
 * - Normalisasi kelas & deduplikasi berdasarkan (kode_mapel, kelasKey).
 * - HANYA mengganti entri milik `guruId` tersebut; penugasan guru lain TIDAK PERNAH tersentuh.
 */
export function saveGuruSelfAssignments(
  madrasahId: MadrasahId,
  guruId: string,
  guruNama: string,
  pairs: Array<{ kode_mapel: string; nama_mapel: string; kelas: string }>
): { success: boolean; count: number; assignments: TeacherAssignment[] } {
  const matchedUser = getAllUsers(madrasahId).find((u) => u.id === guruId);
  if (
    guruId === "super-admin-nusa" ||
    guruId === "admin-mts-root" ||
    guruId === "admin-ma-root" ||
    (matchedUser && isAdminUser(matchedUser))
  ) {
    return { success: true, count: 0, assignments: [] };
  }
  const keys = getStorageKeys(madrasahId);
  const existing = getTeacherAssignments(madrasahId);

  // Pertahankan penugasan milik guru lain secara utuh
  const otherTeachersAssignments = existing.filter((a) => a.guru_id !== guruId);

  // Deduplikasi pasangan milik guru ini berdasarkan (kode_mapel.toLowerCase(), normalizeKelasKey(kelas))
  const seenKeys = new Set<string>();
  const newMine: TeacherAssignment[] = [];

  for (const p of pairs) {
    const cleanKode = (p.kode_mapel || "").trim();
    const normKelas = normalizeKelas(p.kelas);
    if (!cleanKode || !normKelas) continue;

    const kelasKey = normalizeKelasKey(normKelas);
    const dedupKey = `${cleanKode.toLowerCase()}::${kelasKey}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    newMine.push({
      id: `assign_${guruId}_${cleanKode}_${kelasKey}`,
      madrasah_id: madrasahId,
      guru_id: guruId,
      guru_nama: (guruNama || "").trim(),
      kode_mapel: cleanKode,
      nama_mapel: (p.nama_mapel || cleanKode).trim(),
      kelas: normKelas,
    });
  }

  const combined = [...otherTeachersAssignments, ...newMine];
  setStoreData(keys.ASSIGNMENTS, combined);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/plotting", {
    mode: "replace_guru",
    madrasah_id: madrasahId,
    guru_id: guruId,
    guru_nama: (guruNama || "").trim(),
    items: newMine,
  });

  return {
    success: true,
    count: newMine.length,
    assignments: newMine,
  };
}

/**
 * Menghapus seluruh penugasan mapel & kelas milik satu guru (berdasarkan ID atau username),
 * beserta sisa state UI/sesi lokalnya. Nilai siswa di keys.NILAI TIDAK disentuh.
 */
export function resetGuruAssignments(
  madrasahId: MadrasahId,
  guruIdOrUsername: string
): { success: boolean; removedCount: number; message: string } {
  const query = (guruIdOrUsername || "").trim();
  if (!query) {
    return { success: false, removedCount: 0, message: "ID atau username guru tidak valid!" };
  }

  const queryLower = normalizeUsername(query);
  const allUsers = getAllUsers(madrasahId);
  const matchedUser = allUsers.find(
    (u) => u.id === query || normalizeUsername(u.username) === queryLower
  );

  const targetId = matchedUser?.id || query;
  const targetUsername = matchedUser ? normalizeUsername(matchedUser.username) : undefined;
  const displayName = matchedUser?.nama_user || targetId;

  const existing = getTeacherAssignments(madrasahId);
  const remaining = existing.filter((a) => {
    if (a.guru_id === targetId) return false;
    if (targetUsername && a.guru_id.toLowerCase() === targetUsername) return false;
    return true;
  });
  const removedCount = existing.length - remaining.length;

  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.ASSIGNMENTS, remaining);
  syncD1("DELETE", "/api/plotting", {
    madrasah_id: madrasahId,
    guru_id: targetId,
    username: targetUsername,
  });

  if (typeof window !== "undefined") {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(`rapor_nusa_guru_last_step_${madrasahId}_${targetId}`);
        localStorage.removeItem(`rapor_nusa_locked_session_${targetId}_${madrasahId}`);
        localStorage.removeItem(`rapor_nusa_locked_session_${targetId}`);
        if (targetUsername) {
          localStorage.removeItem(`rapor_nusa_locked_session_${targetUsername}`);
        }
      }
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem(`rapor_nusa_skip_assign_modal_${madrasahId}_${targetId}`);
        if (targetUsername) {
          sessionStorage.removeItem(`rapor_nusa_skip_assign_modal_${madrasahId}_${targetUsername}`);
        }
      }
    } catch {
      // Abaikan error bila storage dibatasi
    }
  }

  invalidateQueryCache(madrasahId);

  return {
    success: true,
    removedCount,
    message:
      removedCount > 0
        ? `Pengaturan mapel & kelas untuk ${displayName} berhasil direset (${removedCount} tugas dihapus). Nilai siswa tetap aman.`
        : `Pengaturan mapel & kelas untuk ${displayName} sudah kosong (0 tugas dihapus). Nilai siswa tetap aman.`,
  };
}

/**
 * Mengosongkan seluruh penugasan mengajar (mapel & kelas) seluruh guru pada madrasahId,
 * tanpa menghapus nilai siswa maupun daftar wali kelas.
 */
export function resetAllGuruAssignments(
  madrasahId: MadrasahId
): { success: boolean; removedCount: number; message: string } {
  const existing = getTeacherAssignments(madrasahId);
  const removedCount = existing.length;

  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.ASSIGNMENTS, []);
  syncD1("DELETE", "/api/plotting", {
    madrasah_id: madrasahId,
    all: true,
  });

  if (typeof window !== "undefined") {
    try {
      if (typeof sessionStorage !== "undefined") {
        const ssRemove: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(`rapor_nusa_skip_assign_modal_${madrasahId}_`)) {
            ssRemove.push(k);
          }
        }
        ssRemove.forEach((k) => sessionStorage.removeItem(k));
      }
    } catch {
      // Abaikan error bila storage dibatasi
    }
  }

  invalidateQueryCache(madrasahId);

  return {
    success: true,
    removedCount,
    message: `Seluruh pengaturan mapel & kelas (${removedCount} tugas) berhasil direset. Nilai siswa tetap aman.`,
  };
}

// Alias kompatibilitas bila ada caller memakai nama TeacherAssignments
export const resetTeacherAssignments = resetGuruAssignments;
export const resetAllTeacherAssignments = resetAllGuruAssignments;

// =====================================================================
// 4. PENUGASAN WALI KELAS (HOMEROOM ASSIGNMENTS)
// =====================================================================
export function getHomeroomAssignments(madrasahId: MadrasahId): HomeroomAssignment[] {
  const keys = getStorageKeys(madrasahId);
  return getStoreData<HomeroomAssignment[]>(keys.HOMEROOMS, []).map((h) => ({
    ...h,
    kelas: normalizeKelas(h.kelas),
  }));
}

export function saveHomeroomAssignments(
  madrasahId: MadrasahId,
  assignments: HomeroomAssignment[]
): void {
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.HOMEROOMS, assignments);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/homerooms", {
    madrasah_id: madrasahId,
    items: assignments,
  });
}

export function setHomeroomAssignment(
  madrasahId: MadrasahId,
  kelas: string,
  waliGuruId: string,
  waliGuruNama: string
): { success: boolean; message: string } {
  const normKelas = normalizeKelas(kelas);
  const list = getHomeroomAssignments(madrasahId);
  const idx = list.findIndex((h) => isSameKelas(h.kelas, normKelas));
  const prevWaliId = idx >= 0 ? list[idx].wali_guru_id : undefined;

  if (waliGuruId === "") {
    if (idx >= 0) list.splice(idx, 1);
  } else {
    const newItem: HomeroomAssignment = {
      id: `wali-${normKelas}`,
      madrasah_id: madrasahId,
      kelas: normKelas,
      wali_guru_id: waliGuruId,
      wali_guru_nama: waliGuruNama,
    };
    if (idx >= 0) list[idx] = newItem;
    else list.push(newItem);
  }

  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.HOMEROOMS, list);

  // Sinkronkan users[].kelas_diampu
  const allUsers = getAllUsers(madrasahId);
  let usersChanged = false;

  if (prevWaliId && prevWaliId !== waliGuruId) {
    const prevIdx = allUsers.findIndex((u) => u.id === prevWaliId);
    if (prevIdx >= 0 && allUsers[prevIdx].role !== "admin" && allUsers[prevIdx].role !== "kamad") {
      const otherHomeroom = list.find((h) => h.wali_guru_id === prevWaliId);
      allUsers[prevIdx] = {
        ...allUsers[prevIdx],
        kelas_diampu: otherHomeroom ? normalizeKelas(otherHomeroom.kelas) : "-",
      };
      usersChanged = true;
    }
  }

  if (waliGuruId) {
    const newIdx = allUsers.findIndex((u) => u.id === waliGuruId);
    if (newIdx >= 0 && allUsers[newIdx].role !== "admin" && allUsers[newIdx].role !== "kamad") {
      allUsers[newIdx] = {
        ...allUsers[newIdx],
        kelas_diampu: normKelas,
      };
      usersChanged = true;
    }
  }

  if (usersChanged) {
    setStoreData(keys.USERS, allUsers);
  }

  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/homerooms", {
    madrasah_id: madrasahId,
    kelas: normKelas,
    wali_guru_id: waliGuruId || null,
    wali_guru_nama: waliGuruId ? waliGuruNama : "",
  });
  return { success: true, message: `Wali kelas ${normKelas} berhasil diperbarui!` };
}

export interface WaliKelasInfo {
  user?: User;
  assignment?: HomeroomAssignment;
  nama: string;
  nip: string;
  ttd_url?: string;
}

export function getWaliKelasByKelas(
  madrasahId: MadrasahId,
  kelas: string
): WaliKelasInfo | null {
  const normKelas = normalizeKelas(kelas);
  if (!normKelas) return null;

  const homerooms = getHomeroomAssignments(madrasahId);
  const allUsers = getAllUsers(madrasahId);
  const assignment = homerooms.find((h) => isSameKelas(h.kelas, normKelas));

  if (assignment) {
    const user = allUsers.find((u) => u.id === assignment.wali_guru_id);
    const gelarDepan = user?.gelar_depan ? `${user.gelar_depan.trim()} ` : "";
    const gelarBelakang = user?.gelar_belakang ? `, ${user.gelar_belakang.trim()}` : "";
    const baseName = user?.nama_user || assignment.wali_guru_nama;
    const formattedName =
      user && (user.gelar_depan || user.gelar_belakang) && !baseName.includes(user.gelar_belakang || "___")
        ? `${gelarDepan}${baseName}${gelarBelakang}`.trim()
        : baseName;

    return {
      user,
      assignment,
      nama: formattedName,
      nip: user?.nip || "-",
      ttd_url: user?.ttd_url,
    };
  }

  const fallbackUser = allUsers.find(
    (u) => u.role !== "admin" && u.role !== "kamad" && isSameKelas(u.kelas_diampu, normKelas)
  );
  if (fallbackUser) {
    return {
      user: fallbackUser,
      nama: fallbackUser.nama_user,
      nip: fallbackUser.nip || "-",
      ttd_url: fallbackUser.ttd_url,
    };
  }

  return null;
}

// =====================================================================
// 5. BOBOT PENILAIAN GURU (TERISOLASI PER PERIODE, MULTI-KELAS & BOBOT 0%)
// =====================================================================
function hasStoredGradesForClassMapel(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kelas: string,
  kodeMapel: string
): boolean {
  const siswaList = getSiswaByKelas(madrasahId, kelas);
  if (siswaList.length === 0) return false;
  const nisSet = new Set(siswaList.map((s) => s.nis));
  const keys = getStorageKeys(madrasahId);
  const allNilai = getStoreData<NilaiMapelItem[]>(keys.NILAI, []);
  const kodeLower = kodeMapel.toLowerCase();
  return allNilai.some(
    (n) =>
      n.tahun_ajaran === tahun &&
      n.semester === semester &&
      n.kode_mapel.toLowerCase() === kodeLower &&
      nisSet.has(n.nis)
  );
}

export function getBobotNilai(
  madrasahId: MadrasahId,
  guruId: string,
  kodeMapel: string,
  kelas: string,
  tahun?: string,
  semester?: string
): BobotNilai {
  const active = getActivePeriod(madrasahId);
  const targetTahun = tahun || active.tahun;
  const targetSem = semester || active.semester;
  const normKelas = normalizeKelas(kelas);

  const keys = getStorageKeys(madrasahId);
  const allBobot = getStoreData<BobotNilai[]>(keys.BOBOT, []);

  let found = allBobot.find(
    (b) =>
      b.kode_mapel.toLowerCase() === kodeMapel.toLowerCase() &&
      isSameKelas(b.kelas, normKelas) &&
      b.tahun_ajaran === targetTahun &&
      b.semester === targetSem
  );

  // Fallback data legacy tanpa tahun_ajaran/semester HANYA untuk periode aktif
  if (!found && targetTahun === active.tahun && targetSem === active.semester) {
    found = allBobot.find(
      (b) =>
        b.kode_mapel.toLowerCase() === kodeMapel.toLowerCase() &&
        isSameKelas(b.kelas, normKelas) &&
        !b.tahun_ajaran &&
        !b.semester
    );
  }

  if (found) {
    const checked = validateAndNormalizeBobot(
      Number(found.bobot_formatif),
      Number(found.bobot_sts),
      Number(found.bobot_sas)
    );
    return {
      ...found,
      kelas: normKelas,
      tahun_ajaran: found.tahun_ajaran || targetTahun,
      semester: found.semester || targetSem,
      bobot_formatif: checked.valid ? checked.bobot_formatif : 50,
      bobot_sts: checked.valid ? checked.bobot_sts : 25,
      bobot_sas: checked.valid ? checked.bobot_sas : 25,
    };
  }

  return {
    id: `bobot-${kodeMapel}-${normKelas}-${targetTahun}-${targetSem}`,
    madrasah_id: madrasahId,
    guru_id: guruId,
    kode_mapel: kodeMapel,
    kelas: normKelas,
    tahun_ajaran: targetTahun,
    semester: targetSem,
    bobot_formatif: 50,
    bobot_sts: 25,
    bobot_sas: 25,
  };
}

export function saveBobotNilai(
  madrasahId: MadrasahId,
  bobot: BobotNilai,
  tahun?: string,
  semester?: string
): { success: boolean; message: string } {
  const rawF = bobot.bobot_formatif;
  const rawSts = bobot.bobot_sts;
  const rawSas = bobot.bobot_sas;
  const isMissingAny =
    rawF === null ||
    rawF === undefined ||
    (rawF as unknown) === "" ||
    rawSts === null ||
    rawSts === undefined ||
    (rawSts as unknown) === "" ||
    rawSas === null ||
    rawSas === undefined ||
    (rawSas as unknown) === "";

  const checked = isMissingAny
    ? { valid: false, bobot_formatif: 0, bobot_sts: 0, bobot_sas: 0, total: 0 }
    : validateAndNormalizeBobot(Number(rawF), Number(rawSts), Number(rawSas));

  if (!checked.valid) {
    return {
      success: false,
      message: "Total bobot penilaian (Formatif + STS + SAS) harus tepat 100% dan tidak boleh negatif atau kosong!",
    };
  }

  const active = getActivePeriod(madrasahId);
  const targetTahun = bobot.tahun_ajaran || tahun || active.tahun;
  const targetSem = bobot.semester || semester || active.semester;
  const normKelas = normalizeKelas(bobot.kelas);

  const normalizedBobot: BobotNilai = {
    ...bobot,
    id: `bobot-${bobot.kode_mapel}-${normKelas}-${targetTahun}-${targetSem}`,
    madrasah_id: madrasahId,
    kelas: normKelas,
    tahun_ajaran: targetTahun,
    semester: targetSem,
    bobot_formatif: checked.bobot_formatif,
    bobot_sts: checked.bobot_sts,
    bobot_sas: checked.bobot_sas,
  };

  const keys = getStorageKeys(madrasahId);
  const allBobot = getStoreData<BobotNilai[]>(keys.BOBOT, []);
  const idx = allBobot.findIndex(
    (b) =>
      b.kode_mapel.toLowerCase() === normalizedBobot.kode_mapel.toLowerCase() &&
      isSameKelas(b.kelas, normKelas) &&
      b.tahun_ajaran === targetTahun &&
      b.semester === targetSem
  );

  if (idx >= 0) allBobot[idx] = normalizedBobot;
  else allBobot.push(normalizedBobot);

  setStoreData(keys.BOBOT, allBobot);
  invalidateQueryCache(madrasahId);

  // Hitung ulang NA pada nilai yang sudah tersimpan untuk kelas & mapel terkait
  if (hasStoredGradesForClassMapel(madrasahId, targetTahun, targetSem, normKelas, normalizedBobot.kode_mapel)) {
    const grades = getNilaiByKelasMapel(
      madrasahId,
      targetTahun,
      targetSem,
      normKelas,
      normalizedBobot.kode_mapel
    );
    if (grades.length > 0) {
      simpanNilaiBatch(madrasahId, targetTahun, targetSem, normalizedBobot.kode_mapel, grades, normalizedBobot);
    }
  }

  syncD1("POST", "/api/bobot", normalizedBobot);
  return { success: true, message: "Bobot penilaian berhasil disimpan!" };
}

export function saveBobotNilaiMultiKelas(
  madrasahId: MadrasahId,
  baseBobot: BobotNilai,
  targetKelasList: string[],
  tahun?: string,
  semester?: string
): { success: boolean; message: string; updatedCount: number; skippedLocked: string[] } {
  const rawF = baseBobot.bobot_formatif;
  const rawSts = baseBobot.bobot_sts;
  const rawSas = baseBobot.bobot_sas;
  const isMissingAny =
    rawF === null ||
    rawF === undefined ||
    (rawF as unknown) === "" ||
    rawSts === null ||
    rawSts === undefined ||
    (rawSts as unknown) === "" ||
    rawSas === null ||
    rawSas === undefined ||
    (rawSas as unknown) === "";

  const checked = isMissingAny
    ? { valid: false, bobot_formatif: 0, bobot_sts: 0, bobot_sas: 0, total: 0 }
    : validateAndNormalizeBobot(Number(rawF), Number(rawSts), Number(rawSas));

  if (!checked.valid) {
    return {
      success: false,
      message: "Total bobot penilaian (Formatif + STS + SAS) harus tepat 100% dan tidak boleh negatif atau kosong!",
      updatedCount: 0,
      skippedLocked: [],
    };
  }

  const active = getActivePeriod(madrasahId);
  const targetTahun = baseBobot.tahun_ajaran || tahun || active.tahun;
  const targetSem = baseBobot.semester || semester || active.semester;
  const keys = getStorageKeys(madrasahId);
  const allBobot = getStoreData<BobotNilai[]>(keys.BOBOT, []);
  const updatedBatch: BobotNilai[] = [];

  let updatedCount = 0;
  const skippedLocked: string[] = [];

  for (const rawKelas of targetKelasList) {
    const k = normalizeKelas(rawKelas);
    const status = getStatusKirimNilai(madrasahId, baseBobot.kode_mapel, k, targetTahun, targetSem);
    if (status.is_sent) {
      skippedLocked.push(k);
      continue;
    }

    const updated: BobotNilai = {
      ...baseBobot,
      id: `bobot-${baseBobot.kode_mapel}-${k}-${targetTahun}-${targetSem}`,
      madrasah_id: madrasahId,
      kelas: k,
      tahun_ajaran: targetTahun,
      semester: targetSem,
      bobot_formatif: checked.bobot_formatif,
      bobot_sts: checked.bobot_sts,
      bobot_sas: checked.bobot_sas,
    };

    const idx = allBobot.findIndex(
      (b) =>
        b.kode_mapel.toLowerCase() === updated.kode_mapel.toLowerCase() &&
        isSameKelas(b.kelas, k) &&
        b.tahun_ajaran === targetTahun &&
        b.semester === targetSem
    );
    if (idx >= 0) allBobot[idx] = updated;
    else allBobot.push(updated);
    updatedBatch.push(updated);
    updatedCount++;

    // Otomatis hitung ulang NA siswa di kelas yang sudah memiliki nilai & tidak terkunci
    if (hasStoredGradesForClassMapel(madrasahId, targetTahun, targetSem, k, baseBobot.kode_mapel)) {
      const grades = getNilaiByKelasMapel(madrasahId, targetTahun, targetSem, k, baseBobot.kode_mapel);
      if (grades.length > 0) {
        simpanNilaiBatch(madrasahId, targetTahun, targetSem, baseBobot.kode_mapel, grades, updated);
      }
    }
  }

  setStoreData(keys.BOBOT, allBobot);
  invalidateQueryCache(madrasahId);
  if (updatedBatch.length > 0) {
    syncD1("POST", "/api/bobot", { madrasah_id: madrasahId, items: updatedBatch });
  }

  const skipMsg =
    skippedLocked.length > 0
      ? ` (${skippedLocked.length} kelas dilewati karena sudah terkirim/terkunci: ${skippedLocked.join(", ")})`
      : "";
  return {
    success: updatedCount > 0,
    message: `Bobot berhasil diterapkan ke ${updatedCount} kelas${skipMsg}.`,
    updatedCount,
    skippedLocked,
  };
}

export interface BobotAuditRow {
  id: string;
  kode_mapel: string;
  nama_mapel: string;
  kelas: string;
  guru_id: string;
  guru_nama: string;
  bobot_formatif: number;
  bobot_sts: number;
  bobot_sas: number;
  total_bobot: number;
  is_valid: boolean;
  is_custom: boolean;
  kkm: number;
}

/**
 * Menghasilkan rekap audit pembobotan per mapel, kelas, dan guru pengampu
 * untuk Dashboard Admin (admin_mts, admin_ma, dan Admin Utama).
 */
export function getBobotAuditRekap(
  madrasahId: MadrasahId,
  tahun?: string,
  semester?: string
): BobotAuditRow[] {
  const active = getActivePeriod(madrasahId);
  const targetTahun = tahun || active.tahun;
  const targetSem = semester || active.semester;
  const isTargetActive = targetTahun === active.tahun && targetSem === active.semester;

  const keys = getStorageKeys(madrasahId);
  const allMapel = getMapelList(madrasahId);
  const assignments = getTeacherAssignments(madrasahId);
  const teachers = getTeachers(madrasahId);
  const allBobot = getStoreData<BobotNilai[]>(keys.BOBOT, []);

  const mapelByLower = new Map<string, Mapel>();
  for (const m of allMapel) {
    mapelByLower.set(m.kode_mapel.toLowerCase(), m);
  }

  const teacherNameById = new Map<string, string>();
  for (const t of teachers) {
    teacherNameById.set(t.id, t.nama_user);
  }

  const bobotByCell = new Map<string, BobotNilai>();
  for (const b of allBobot) {
    const kKey = normalizeKelasKey(b.kelas);
    const cellKey = `${kKey}::${b.kode_mapel.toLowerCase()}`;
    if (b.tahun_ajaran === targetTahun && b.semester === targetSem) {
      bobotByCell.set(cellKey, b);
    } else if (isTargetActive && !b.tahun_ajaran && !b.semester && !bobotByCell.has(cellKey)) {
      bobotByCell.set(cellKey, b);
    }
  }

  const rowMap = new Map<string, BobotAuditRow>();

  const buildRow = (
    kodeMapel: string,
    kelas: string,
    guruId: string,
    guruNama: string,
    matchedBobot?: BobotNilai
  ): BobotAuditRow => {
    const normKelas = normalizeKelas(kelas);
    const mapelObj = mapelByLower.get(kodeMapel.toLowerCase());
    const resolvedNamaMapel = mapelObj?.nama_mapel || kodeMapel;
    const kktpCfg = getKKTPConfig(madrasahId, kodeMapel, normKelas, targetTahun, targetSem, resolvedNamaMapel);
    const kkm = kktpCfg.nilai_tuntas_minimal ?? mapelObj?.kkm ?? getStandardKKM(kodeMapel, resolvedNamaMapel);

    const rawF = matchedBobot ? Number(matchedBobot.bobot_formatif) : 50;
    const rawSts = matchedBobot ? Number(matchedBobot.bobot_sts) : 25;
    const rawSas = matchedBobot ? Number(matchedBobot.bobot_sas) : 25;

    const f = Number.isFinite(rawF) ? rawF : 0;
    const sts = Number.isFinite(rawSts) ? rawSts : 0;
    const sas = Number.isFinite(rawSas) ? rawSas : 0;
    const total = Math.round((f + sts + sas) * 100) / 100;
    const checked = validateAndNormalizeBobot(rawF, rawSts, rawSas);

    return {
      id: matchedBobot?.id || `audit-${kodeMapel}-${normKelas}-${targetTahun}-${targetSem}`,
      kode_mapel: mapelObj?.kode_mapel || kodeMapel,
      nama_mapel: resolvedNamaMapel,
      kelas: normKelas,
      guru_id: guruId,
      guru_nama: guruNama,
      bobot_formatif: f,
      bobot_sts: sts,
      bobot_sas: sas,
      total_bobot: total,
      is_valid: checked.valid,
      is_custom: Boolean(matchedBobot),
      kkm,
    };
  };

  for (const a of assignments) {
    const normKelas = normalizeKelas(a.kelas);
    const kKey = normalizeKelasKey(normKelas);
    const cellKey = `${kKey}::${a.kode_mapel.toLowerCase()}`;
    if (rowMap.has(cellKey)) continue;

    const matchedBobot = bobotByCell.get(cellKey);
    const resolvedGuruNama = teacherNameById.get(a.guru_id) || a.guru_nama || "-";
    rowMap.set(cellKey, buildRow(a.kode_mapel, normKelas, a.guru_id, resolvedGuruNama, matchedBobot));
  }

  for (const [cellKey, b] of bobotByCell.entries()) {
    if (rowMap.has(cellKey)) continue;
    const normKelas = normalizeKelas(b.kelas);
    const resolvedGuruNama = (b.guru_id && teacherNameById.get(b.guru_id)) || "-";
    rowMap.set(cellKey, buildRow(b.kode_mapel, normKelas, b.guru_id || "", resolvedGuruNama, b));
  }

  return Array.from(rowMap.values()).sort((a, b) => {
    const clsCmp = compareRombel(a.kelas, b.kelas);
    if (clsCmp !== 0) return clsCmp;
    const mA = mapelByLower.get(a.kode_mapel.toLowerCase())?.urutan ?? 999;
    const mB = mapelByLower.get(b.kode_mapel.toLowerCase())?.urutan ?? 999;
    if (mA !== mB) return mA - mB;
    return a.nama_mapel.localeCompare(b.nama_mapel, "id");
  });
}

// =====================================================================
// KUNCI UPLOAD TEMPLATE (UPLOAD LOCK — TERISOLASI PER PERIODE, D1 + RAM)
// =====================================================================
export function isUploadLocked(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  tahun?: string,
  semester?: string
): boolean {
  const active = getActivePeriod(madrasahId);
  const t = tahun || active.tahun;
  const s = semester || active.semester;
  const normKelas = normalizeKelas(kelas);
  const kodeLower = (kodeMapel || "").toLowerCase();

  const keys = getStorageKeys(madrasahId);
  const locks = getStoreData<UploadLockRecord[]>(keys.UPLOAD_LOCKS, []);

  const scoped = locks.find(
    (l) =>
      l.kode_mapel.toLowerCase() === kodeLower &&
      isSameKelas(l.kelas, normKelas) &&
      l.tahun_ajaran === t &&
      l.semester === s
  );
  if (scoped) return Boolean(scoped.is_locked);

  // Fallback entri tanpa periode HANYA pada periode aktif
  if (t === active.tahun && s === active.semester) {
    const legacy = locks.find(
      (l) =>
        l.kode_mapel.toLowerCase() === kodeLower &&
        isSameKelas(l.kelas, normKelas) &&
        !l.tahun_ajaran &&
        !l.semester
    );
    if (legacy) return Boolean(legacy.is_locked);
  }
  return false;
}

export function setUploadLocked(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  isLocked: boolean,
  tahun?: string,
  semester?: string
): void {
  const active = getActivePeriod(madrasahId);
  const t = tahun || active.tahun;
  const s = semester || active.semester;
  const normKelas = normalizeKelas(kelas);
  const kKey = normalizeKelasKey(normKelas).toLowerCase();
  const kodeLower = (kodeMapel || "").toLowerCase();

  const keys = getStorageKeys(madrasahId);
  const locks = getStoreData<UploadLockRecord[]>(keys.UPLOAD_LOCKS, []);
  const lockId = `lock-${madrasahId}-${kodeLower}-${kKey}-${t}-${s}`;
  const record: UploadLockRecord = {
    id: lockId,
    madrasah_id: madrasahId,
    kode_mapel: kodeMapel,
    kelas: normKelas,
    tahun_ajaran: t,
    semester: s,
    is_locked: Boolean(isLocked),
    updated_at: new Date().toISOString(),
  };

  const idx = locks.findIndex(
    (l) =>
      l.kode_mapel.toLowerCase() === kodeLower &&
      isSameKelas(l.kelas, normKelas) &&
      l.tahun_ajaran === t &&
      l.semester === s
  );
  if (idx >= 0) locks[idx] = record;
  else locks.push(record);

  setStoreData(keys.UPLOAD_LOCKS, locks);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/upload-locks", record);
}

// =====================================================================
// 6. STATUS KIRIM NILAI KE WALI KELAS (TERISOLASI PER PERIODE)
// =====================================================================
export function getStatusKirimNilai(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  tahun?: string,
  semester?: string
): StatusKirimNilai {
  const active = getActivePeriod(madrasahId);
  const targetTahun = tahun || active.tahun;
  const targetSem = semester || active.semester;
  const normKelas = normalizeKelas(kelas);

  const keys = getStorageKeys(madrasahId);
  const allStatus = getStoreData<StatusKirimNilai[]>(keys.STATUS_KIRIM, []);

  let found = allStatus.find(
    (s) =>
      s.kode_mapel.toLowerCase() === kodeMapel.toLowerCase() &&
      isSameKelas(s.kelas, normKelas) &&
      s.tahun_ajaran === targetTahun &&
      s.semester === targetSem
  );

  // Fallback legacy tanpa periode HANYA bila periode yang diminta adalah periode aktif
  if (!found && targetTahun === active.tahun && targetSem === active.semester) {
    found = allStatus.find(
      (s) =>
        s.kode_mapel.toLowerCase() === kodeMapel.toLowerCase() &&
        isSameKelas(s.kelas, normKelas) &&
        !s.tahun_ajaran &&
        !s.semester
    );
  }

  return (
    found || {
      id: `status-${kodeMapel}-${normKelas}-${targetTahun}-${targetSem}`,
      madrasah_id: madrasahId,
      kode_mapel: kodeMapel,
      kelas: normKelas,
      tahun_ajaran: targetTahun,
      semester: targetSem,
      is_sent: false,
    }
  );
}

export function kirimNilaiKeWali(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  guruNama: string,
  tahun?: string,
  semester?: string
): { success: boolean; message: string; syncPromise?: Promise<D1SyncResult> } {
  const active = getActivePeriod(madrasahId);
  const targetTahun = tahun || active.tahun;
  const targetSem = semester || active.semester;
  const normKelas = normalizeKelas(kelas);

  const keys = getStorageKeys(madrasahId);
  const allStatus = getStoreData<StatusKirimNilai[]>(keys.STATUS_KIRIM, []);
  const idx = allStatus.findIndex(
    (s) =>
      s.kode_mapel.toLowerCase() === kodeMapel.toLowerCase() &&
      isSameKelas(s.kelas, normKelas) &&
      s.tahun_ajaran === targetTahun &&
      s.semester === targetSem
  );

  const payload: StatusKirimNilai = {
    id: `status-${kodeMapel}-${normKelas}-${targetTahun}-${targetSem}`,
    madrasah_id: madrasahId,
    kode_mapel: kodeMapel,
    kelas: normKelas,
    tahun_ajaran: targetTahun,
    semester: targetSem,
    is_sent: true,
    tanggal_kirim: new Date().toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }),
    guru_pengampu: guruNama,
  };

  if (idx >= 0) allStatus[idx] = payload;
  else allStatus.push(payload);

  setStoreData(keys.STATUS_KIRIM, allStatus);
  invalidateQueryCache(madrasahId);
  const syncPromise = syncD1("POST", "/api/status-kirim", payload);
  return {
    success: true,
    message: `Nilai ${kodeMapel} kelas ${normKelas} berhasil DIKIRIM ke Wali Kelas!`,
    syncPromise,
  };
}

export function batalKirimNilai(
  madrasahId: MadrasahId,
  kodeMapel: string,
  kelas: string,
  tahun?: string,
  semester?: string
): { success: boolean; message: string; syncPromise?: Promise<D1SyncResult> } {
  const active = getActivePeriod(madrasahId);
  const targetTahun = tahun || active.tahun;
  const targetSem = semester || active.semester;
  const normKelas = normalizeKelas(kelas);

  const keys = getStorageKeys(madrasahId);
  const allStatus = getStoreData<StatusKirimNilai[]>(keys.STATUS_KIRIM, []);
  let idx = allStatus.findIndex(
    (s) =>
      s.kode_mapel.toLowerCase() === kodeMapel.toLowerCase() &&
      isSameKelas(s.kelas, normKelas) &&
      s.tahun_ajaran === targetTahun &&
      s.semester === targetSem
  );

  if (idx < 0 && targetTahun === active.tahun && targetSem === active.semester) {
    idx = allStatus.findIndex(
      (s) =>
        s.kode_mapel.toLowerCase() === kodeMapel.toLowerCase() &&
        isSameKelas(s.kelas, normKelas) &&
        !s.tahun_ajaran &&
        !s.semester
    );
  }

  let updatedPayload: StatusKirimNilai | undefined;
  if (idx >= 0) {
    updatedPayload = {
      ...allStatus[idx],
      is_sent: false,
      tanggal_kirim: undefined,
      tahun_ajaran: targetTahun,
      semester: targetSem,
    };
    allStatus[idx] = updatedPayload;
    setStoreData(keys.STATUS_KIRIM, allStatus);
  }
  invalidateQueryCache(madrasahId);
  const syncPromise = updatedPayload
    ? syncD1("PUT", "/api/status-kirim", updatedPayload)
    : undefined;
  return {
    success: true,
    message: `Pengiriman nilai ${kodeMapel} kelas ${normKelas} berhasil DIBATALKAN untuk diedit kembali.`,
    syncPromise,
  };
}

export function getRekapKirimNilaiKelas(
  madrasahId: MadrasahId,
  kelas: string,
  tahun?: string,
  semester?: string
): { mapel: Mapel; guru_nama: string; is_sent: boolean; tanggal_kirim?: string }[] {
  const active = getActivePeriod(madrasahId);
  const targetTahun = tahun || active.tahun;
  const targetSem = semester || active.semester;
  const normKelas = normalizeKelas(kelas);

  const mapelList = getMapelList(madrasahId);
  const assignments = getTeacherAssignments(madrasahId).filter((a) => isSameKelas(a.kelas, normKelas));
  const keys = getStorageKeys(madrasahId);
  const allStatus = getStoreData<StatusKirimNilai[]>(keys.STATUS_KIRIM, []);

  return mapelList.map((m) => {
    const assign = assignments.find((a) => a.kode_mapel.toLowerCase() === m.kode_mapel.toLowerCase());
    let stat = allStatus.find(
      (s) =>
        s.kode_mapel.toLowerCase() === m.kode_mapel.toLowerCase() &&
        isSameKelas(s.kelas, normKelas) &&
        s.tahun_ajaran === targetTahun &&
        s.semester === targetSem
    );
    if (!stat && targetTahun === active.tahun && targetSem === active.semester) {
      stat = allStatus.find(
        (s) =>
          s.kode_mapel.toLowerCase() === m.kode_mapel.toLowerCase() &&
          isSameKelas(s.kelas, normKelas) &&
          !s.tahun_ajaran &&
          !s.semester
      );
    }

    return {
      mapel: m,
      guru_nama: stat?.guru_pengampu || (assign ? assign.guru_nama : "Menunggu Pengisian"),
      is_sent: Boolean(stat?.is_sent),
      tanggal_kirim: stat?.tanggal_kirim,
    };
  });
}

// =====================================================================
// 7. DROPDOWNS, MAPEL, EKSKUL & SISWA (CRUD + ROMBEL SORTING X-A..X-D)
// =====================================================================
export function compareRombel(a: string, b: string): number {
  const parseRombel = (name: string) => {
    const clean = normalizeKelasName(name);
    const grade = getTingkatFromKelas(clean) ?? 99;
    const match = clean.match(/^(XII|XI|X|VIII|VII|IX|12|11|10|9|8|7)[.\s\-_]*(.*)$/i);
    const suffix = match ? match[2] || "" : clean;
    return { grade, suffix };
  };

  const pa = parseRombel(a);
  const pb = parseRombel(b);

  if (pa.grade !== pb.grade) {
    return pa.grade - pb.grade;
  }
  return pa.suffix.localeCompare(pb.suffix, undefined, { numeric: true, sensitivity: "base" });
}

export function sortRombelList(classes: string[]): string[] {
  const normalized = classes.map((c) => normalizeKelasName(c));
  return Array.from(new Set(normalized)).sort(compareRombel);
}

export function getMapelList(madrasahId: MadrasahId): Mapel[] {
  const keys = getStorageKeys(madrasahId);
  const defMapel = madrasahId === "mts" ? SEED_MAPEL_MTS : SEED_MAPEL_MA;
  const list = getStoreData<Mapel[]>(keys.MAPEL, defMapel);
  return [...list]
    .map((m) => ({
      ...m,
      kkm: Number(m.kkm) > 0 ? Number(m.kkm) : getStandardKKM(m.kode_mapel, m.nama_mapel),
    }))
    .sort((a, b) => (a.urutan ?? 999) - (b.urutan ?? 999));
}

export function addMapel(
  madrasahId: MadrasahId,
  mapel: Omit<Mapel, "id" | "madrasah_id">
): { success: boolean; message: string; mapel?: Mapel } {
  const keys = getStorageKeys(madrasahId);
  const list = getMapelList(madrasahId);
  const cleanKode = mapel.kode_mapel.trim().toUpperCase();
  if (!cleanKode || !mapel.nama_mapel.trim()) {
    return { success: false, message: "Kode dan nama mata pelajaran wajib diisi!" };
  }
  if (list.some((m) => m.kode_mapel.toLowerCase() === cleanKode.toLowerCase())) {
    return { success: false, message: `Kode mapel "${cleanKode}" sudah terdaftar!` };
  }
  const newItem: Mapel = {
    ...mapel,
    id: `${madrasahId}-m-${Date.now()}`,
    madrasah_id: madrasahId,
    kode_mapel: cleanKode,
    nama_mapel: mapel.nama_mapel.trim(),
    kkm: Number(mapel.kkm) || getStandardKKM(cleanKode, mapel.nama_mapel),
    urutan: mapel.urutan ?? list.length + 1,
  };
  list.push(newItem);
  setStoreData(keys.MAPEL, list);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/mapel", newItem);
  return { success: true, message: `Mata pelajaran ${newItem.nama_mapel} berhasil ditambahkan!`, mapel: newItem };
}

export function updateMapel(
  madrasahId: MadrasahId,
  mapel: Mapel
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  const list = getMapelList(madrasahId);
  const idx = list.findIndex((m) => m.id === mapel.id);
  if (idx < 0) return { success: false, message: "Mata pelajaran tidak ditemukan!" };

  const cleanKode = mapel.kode_mapel.trim().toUpperCase();
  const dup = list.find((m, i) => i !== idx && m.kode_mapel.toLowerCase() === cleanKode.toLowerCase());
  if (dup) {
    return { success: false, message: `Kode mapel "${cleanKode}" sudah digunakan oleh ${dup.nama_mapel}!` };
  }

  list[idx] = {
    ...list[idx],
    ...mapel,
    kode_mapel: cleanKode,
    nama_mapel: mapel.nama_mapel.trim(),
    kkm: Number(mapel.kkm) || getStandardKKM(cleanKode, mapel.nama_mapel),
  };
  setStoreData(keys.MAPEL, list);
  invalidateQueryCache(madrasahId);
  syncD1("PUT", "/api/mapel", list[idx]);
  return { success: true, message: `Mata pelajaran ${list[idx].nama_mapel} berhasil diperbarui!` };
}

export function deleteMapel(
  madrasahId: MadrasahId,
  mapelId: string
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  const list = getMapelList(madrasahId);
  const next = list.filter((m) => m.id !== mapelId);
  if (next.length === list.length) {
    return { success: false, message: "Mata pelajaran tidak ditemukan!" };
  }
  setStoreData(keys.MAPEL, next);
  invalidateQueryCache(madrasahId);
  syncD1("DELETE", "/api/mapel", { madrasah_id: madrasahId, id: mapelId });
  return { success: true, message: "Mata pelajaran berhasil dihapus." };
}

/**
 * Memulihkan daftar mata pelajaran ke daftar bawaan resmi KMA 1503 (SEED_MAPEL_MTS / SEED_MAPEL_MA)
 * tanpa menghapus data nilai siswa yang sudah tersimpan.
 */
export function resetMapelToDefault(
  madrasahId: MadrasahId
): { success: boolean; count: number; message: string } {
  const keys = getStorageKeys(madrasahId);
  const seed = madrasahId === "mts" ? SEED_MAPEL_MTS : SEED_MAPEL_MA;
  const freshCopy = seed.map((m) => ({ ...m }));
  setStoreData(keys.MAPEL, freshCopy);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/mapel", {
    mode: "reset",
    madrasah_id: madrasahId,
    items: freshCopy,
  });
  return {
    success: true,
    count: freshCopy.length,
    message: `Daftar mata pelajaran berhasil dikembalikan ke bawaan KMA 1503 (${freshCopy.length} mapel). Nilai siswa tetap aman.`,
  };
}

export function getEkskulList(madrasahId: MadrasahId): Ekskul[] {
  const keys = getStorageKeys(madrasahId);
  const defEkskul = madrasahId === "mts" ? SEED_EKSKUL_MTS : SEED_EKSKUL_MA;
  return getStoreData<Ekskul[]>(keys.EKSKUL, defEkskul);
}

export function addEkskul(
  madrasahId: MadrasahId,
  ekskul: Omit<Ekskul, "id" | "madrasah_id">
): { success: boolean; message: string; ekskul?: Ekskul } {
  const keys = getStorageKeys(madrasahId);
  const list = getEkskulList(madrasahId);
  const cleanName = ekskul.nama_ekskul.trim();
  if (!cleanName) {
    return { success: false, message: "Nama ekstrakurikuler wajib diisi!" };
  }
  if (list.some((e) => e.nama_ekskul.trim().toLowerCase() === cleanName.toLowerCase())) {
    return { success: false, message: `Ekstrakurikuler "${cleanName}" sudah terdaftar!` };
  }
  const newItem: Ekskul = {
    id: `${madrasahId}-e-${Date.now()}`,
    madrasah_id: madrasahId,
    nama_ekskul: cleanName,
    pembina: ekskul.pembina?.trim() || undefined,
  };
  list.push(newItem);
  setStoreData(keys.EKSKUL, list);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/ekskul", newItem);
  return { success: true, message: `Ekstrakurikuler ${cleanName} berhasil ditambahkan!`, ekskul: newItem };
}

export function updateEkskulPembina(
  madrasahId: MadrasahId,
  ekskulId: string,
  pembina: string
): { success: boolean; message: string; ekskul?: Ekskul } {
  const keys = getStorageKeys(madrasahId);
  const list = getEkskulList(madrasahId);
  const idx = list.findIndex((e) => e.id === ekskulId);
  if (idx === -1) {
    return { success: false, message: "Ekstrakurikuler tidak ditemukan!" };
  }
  const updated: Ekskul = {
    ...list[idx],
    pembina: pembina.trim() || undefined,
  };
  list[idx] = updated;
  setStoreData(keys.EKSKUL, list);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/ekskul", updated);
  return {
    success: true,
    message: updated.pembina
      ? `Pembina ${updated.nama_ekskul} diperbarui ke ${updated.pembina}.`
      : `Pembina ${updated.nama_ekskul} dikosongkan.`,
    ekskul: updated,
  };
}

export function isUserAppointedPembina(user: User | null | undefined, pembina?: string): boolean {
  if (!user) return false;
  if (user.role === "admin" || user.is_super_admin) return true;
  if (!pembina || !pembina.trim()) return false;

  const norm = (s: string) => s.trim().toLowerCase().replace(/^@+/, "").replace(/\s+/g, " ");
  const uName = norm(user.username || "");
  const fullName = norm(user.nama_user || "");

  const tokens = pembina
    .split(/[,;/|]+/)
    .map((t) => norm(t))
    .filter(Boolean);

  for (const tok of tokens) {
    if (uName && (tok === uName || tok.includes(`(${uName})`) || tok.includes(`@${uName}`))) {
      return true;
    }
    if (fullName && (tok === fullName || tok.startsWith(`${fullName} (`))) {
      return true;
    }
  }
  return false;
}

export function deleteEkskul(
  madrasahId: MadrasahId,
  ekskulId: string
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  const list = getEkskulList(madrasahId);
  const next = list.filter((e) => e.id !== ekskulId);
  if (next.length === list.length) {
    return { success: false, message: "Ekstrakurikuler tidak ditemukan!" };
  }
  setStoreData(keys.EKSKUL, next);
  invalidateQueryCache(madrasahId);
  syncD1("DELETE", "/api/ekskul", { madrasah_id: madrasahId, id: ekskulId });
  return { success: true, message: "Ekstrakurikuler berhasil dihapus." };
}

export function getDropdownOptions(madrasahId: MadrasahId) {
  const defClasses = madrasahId === "mts" ? SEED_CLASSES_MTS : SEED_CLASSES_MA;
  const siswa = getAllSiswa(madrasahId);
  const mapel = getMapelList(madrasahId);
  const ekskul = getEkskulList(madrasahId);

  const rawList = Array.from(new Set(siswa.map((s) => normalizeKelasName(s.kelas))));
  const kelasList = sortRombelList(rawList.length > 0 ? rawList : defClasses);

  return {
    kelas: kelasList,
    mapel: mapel.map((m) => ({
      kode: m.kode_mapel,
      nama: m.nama_mapel,
      kelompok: m.kelompok,
      kkm: m.kkm || getStandardKKM(m.kode_mapel, m.nama_mapel),
    })),
    ekskul: ekskul.map((e) => e.nama_ekskul),
  };
}

function getLifecycleStatusLabel(status?: StudentStatus): string {
  if (status === "lulus") return "Alumni (Lulus)";
  if (status === "mutasi_keluar") return "Mutasi Keluar";
  if (status === "terhapus") return "Arsip Terhapus";
  return "Aktif";
}

function getAllActiveRaw(madrasahId: MadrasahId): Siswa[] {
  const keys = getStorageKeys(madrasahId);
  const defSiswa = madrasahId === "mts" ? SEED_SISWA_MTS : SEED_SISWA_MA;
  const list = getStoreData<Siswa[]>(keys.SISWA, defSiswa);
  return list
    .filter((s) => !s.status || s.status === "aktif")
    .map((s) => ({
      ...s,
      kelas: normalizeKelasName(s.kelas),
      status: "aktif" as StudentStatus,
      kelas_terakhir: s.kelas_terakhir ? normalizeKelasName(s.kelas_terakhir) : normalizeKelasName(s.kelas),
    }));
}

export function getAllSiswa(madrasahId: MadrasahId): Siswa[] {
  return getAllActiveRaw(madrasahId);
}

export function getSiswaLifecycle(madrasahId: MadrasahId): Siswa[] {
  const keys = getStorageKeys(madrasahId);
  const list = getStoreData<Siswa[]>(keys.SISWA_LIFECYCLE, []);
  return list
    .filter((s) => s.status && s.status !== "aktif")
    .map((s) => ({
      ...s,
      kelas: normalizeKelasName(s.kelas || s.kelas_terakhir || ""),
      kelas_terakhir: normalizeKelasName(s.kelas_terakhir || s.kelas || ""),
    }));
}

export function getAllSiswaIncludingLifecycle(madrasahId: MadrasahId): Siswa[] {
  return [...getAllActiveRaw(madrasahId), ...getSiswaLifecycle(madrasahId)];
}

export function getSiswaStatusCounts(madrasahId: MadrasahId): StudentStatusCounts {
  const aktif = getAllActiveRaw(madrasahId).length;
  const lc = getSiswaLifecycle(madrasahId);
  return {
    aktif,
    lulus: lc.filter((s) => s.status === "lulus").length,
    mutasi_keluar: lc.filter((s) => s.status === "mutasi_keluar").length,
    terhapus: lc.filter((s) => s.status === "terhapus").length,
  };
}

function appendLocalStudentHistory(madrasahId: MadrasahId, entry: Omit<StudentClassHistory, "id" | "madrasah_id" | "created_at">): void {
  const keys = getStorageKeys(madrasahId);
  const hist = getStoreData<StudentClassHistory[]>(keys.STUDENT_HISTORY, []);
  hist.unshift({
    ...entry,
    id: `sch-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    madrasah_id: madrasahId,
    created_at: new Date().toISOString(),
  });
  setStoreData(keys.STUDENT_HISTORY, hist);
}

export function addSiswa(
  madrasahId: MadrasahId,
  siswa: Omit<Siswa, "id" | "madrasah_id">
): { success: boolean; message: string; siswa?: Siswa } {
  const keys = getStorageKeys(madrasahId);
  const list = getAllActiveRaw(madrasahId);
  const cleanNis = siswa.nis.trim();
  if (!cleanNis || !siswa.nama_siswa.trim() || !siswa.kelas.trim()) {
    return { success: false, message: "NIS, Nama Siswa, dan Kelas wajib diisi!" };
  }
  if (list.some((s) => s.nis.trim() === cleanNis)) {
    return { success: false, message: `NIS "${cleanNis}" sudah terdaftar pada siswa aktif!` };
  }
  const existingArchived = getSiswaLifecycle(madrasahId).find((s) => s.nis.trim() === cleanNis);
  if (existingArchived) {
    return {
      success: false,
      message: `NIS "${cleanNis}" milik ${existingArchived.nama_siswa} (${getLifecycleStatusLabel(existingArchived.status)}). Gunakan menu Mutasi & Restore atau Data Alumni untuk memulihkan.`,
    };
  }
  const normalizedKelas = normalizeKelasName(siswa.kelas);
  const newSiswa: Siswa = {
    ...siswa,
    id: `${madrasahId}-s-${cleanNis}-${Date.now()}`,
    madrasah_id: madrasahId,
    nis: cleanNis,
    nisn: (siswa.nisn || "").trim(),
    nama_siswa: siswa.nama_siswa.trim().toUpperCase(),
    kelas: normalizedKelas,
    kelas_terakhir: normalizedKelas,
    jenis_kelamin: siswa.jenis_kelamin || "L",
    status: "aktif",
  };
  list.push(newSiswa);
  setStoreData(keys.SISWA, list);
  const activePeriod = getActivePeriod(madrasahId);
  appendLocalStudentHistory(madrasahId, {
    student_id: newSiswa.id,
    nis: newSiswa.nis,
    tahun_ajaran: activePeriod.tahun,
    semester: activePeriod.semester,
    kelas_tujuan: normalizedKelas,
    status_sesudah: "aktif",
    event_type: "masuk_baru",
    alasan: "Penambahan siswa baru",
  });
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/siswa", newSiswa);
  return { success: true, message: `Siswa ${newSiswa.nama_siswa} berhasil ditambahkan!`, siswa: newSiswa };
}

export function updateSiswa(
  madrasahId: MadrasahId,
  siswa: Siswa
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  const list = getAllActiveRaw(madrasahId);
  const idx = list.findIndex((s) => s.id === siswa.id);
  if (idx < 0) return { success: false, message: "Siswa tidak ditemukan!" };

  const cleanNis = siswa.nis.trim();
  if (list.some((s, i) => i !== idx && s.nis.trim() === cleanNis)) {
    return { success: false, message: `NIS "${cleanNis}" sudah digunakan oleh siswa lain!` };
  }

  const normalizedKelas = normalizeKelasName(siswa.kelas);
  list[idx] = {
    ...list[idx],
    ...siswa,
    nis: cleanNis,
    nama_siswa: siswa.nama_siswa.trim(),
    kelas: normalizedKelas,
    kelas_terakhir: normalizedKelas,
    status: "aktif",
  };
  setStoreData(keys.SISWA, list);
  invalidateQueryCache(madrasahId);
  syncD1("PUT", "/api/siswa", list[idx]);
  return { success: true, message: `Data siswa ${list[idx].nama_siswa} berhasil diperbarui!` };
}

export interface SoftDeleteSiswaOptions {
  mode?: "mutasi_keluar" | "terhapus";
  alasan?: string;
  tanggal_keluar?: string;
  sekolah_tujuan?: string;
}

export function deleteSiswa(
  madrasahId: MadrasahId,
  siswaId: string,
  options?: SoftDeleteSiswaOptions
): { success: boolean; message: string } {
  const keys = getStorageKeys(madrasahId);
  const list = getAllActiveRaw(madrasahId);
  const target = list.find((s) => s.id === siswaId);
  if (!target) {
    return { success: false, message: "Siswa tidak ditemukan!" };
  }

  const mode = options?.mode === "terhapus" ? "terhapus" : "mutasi_keluar";
  const tanggalKeluar = options?.tanggal_keluar?.trim() || new Date().toISOString().slice(0, 10);
  const alasan =
    options?.alasan?.trim() ||
    (mode === "terhapus" ? "Dihapus dari daftar aktif (dapat dipulihkan)" : "Mutasi keluar");
  const sekolahTujuan = options?.sekolah_tujuan?.trim() || undefined;

  const archived: Siswa = {
    ...target,
    status: mode,
    kelas_terakhir: target.kelas,
    tanggal_keluar: tanggalKeluar,
    alasan_keluar: alasan,
    sekolah_tujuan: sekolahTujuan,
    deleted_at: new Date().toISOString(),
  };

  setStoreData(keys.SISWA, list.filter((s) => s.id !== siswaId));
  const lc = getSiswaLifecycle(madrasahId).filter((s) => s.id !== siswaId);
  lc.unshift(archived);
  setStoreData(keys.SISWA_LIFECYCLE, lc);

  const activePeriod = getActivePeriod(madrasahId);
  appendLocalStudentHistory(madrasahId, {
    student_id: target.id,
    nis: target.nis,
    tahun_ajaran: activePeriod.tahun,
    semester: activePeriod.semester,
    kelas_asal: target.kelas,
    kelas_tujuan: target.kelas,
    status_sebelum: "aktif",
    status_sesudah: mode,
    event_type: mode === "terhapus" ? "hapus_lunak" : "mutasi_keluar",
    alasan,
    catatan: sekolahTujuan ? `Sekolah tujuan: ${sekolahTujuan}` : undefined,
  });

  invalidateQueryCache(madrasahId);
  syncD1("DELETE", "/api/siswa", {
    madrasah_id: madrasahId,
    id: siswaId,
    mode,
    alasan,
    tanggal_keluar: tanggalKeluar,
    sekolah_tujuan: sekolahTujuan,
  });

  return {
    success: true,
    message:
      mode === "terhapus"
        ? `Siswa ${target.nama_siswa} dipindahkan ke arsip Terhapus dan dapat dipulihkan kapan saja.`
        : `Siswa ${target.nama_siswa} dicatat sebagai Mutasi Keluar. Seluruh nilai & rapor tetap tersimpan.`,
  };
}

export async function restoreSiswa(
  madrasahId: MadrasahId,
  siswaId: string,
  kelasTujuan?: string,
  alasan?: string
): Promise<{ success: boolean; message: string }> {
  const keys = getStorageKeys(madrasahId);
  const lc = getSiswaLifecycle(madrasahId);
  const target = lc.find((s) => s.id === siswaId);
  if (!target) {
    return { success: false, message: "Data siswa arsip tidak ditemukan!" };
  }
  const finalKelas = normalizeKelasName(kelasTujuan || target.kelas_terakhir || target.kelas);
  const finalAlasan = alasan?.trim() || "Pemulihan data siswa ke daftar aktif";

  if (isD1Configured) {
    const res = await d1Client.post("/api/siswa/restore", {
      madrasah_id: madrasahId,
      id: siswaId,
      kelas_tujuan: finalKelas,
      alasan: finalAlasan,
    });
    if (!res.success) {
      return { success: false, message: res.message || "Gagal memulihkan siswa di server." };
    }
  }

  const restored: Siswa = {
    ...target,
    status: "aktif",
    kelas: finalKelas,
    kelas_terakhir: finalKelas,
    deleted_at: undefined,
    deleted_by: undefined,
    alasan_keluar: undefined,
    tanggal_keluar: undefined,
  };
  const active = getAllActiveRaw(madrasahId).filter((s) => s.id !== siswaId);
  active.push(restored);
  setStoreData(keys.SISWA, active);
  setStoreData(keys.SISWA_LIFECYCLE, lc.filter((s) => s.id !== siswaId));

  const activePeriod = getActivePeriod(madrasahId);
  appendLocalStudentHistory(madrasahId, {
    student_id: target.id,
    nis: target.nis,
    tahun_ajaran: activePeriod.tahun,
    semester: activePeriod.semester,
    kelas_asal: target.kelas_terakhir || target.kelas,
    kelas_tujuan: finalKelas,
    status_sebelum: target.status,
    status_sesudah: "aktif",
    event_type: "restore",
    alasan: finalAlasan,
  });

  invalidateQueryCache(madrasahId);
  return { success: true, message: `Siswa ${target.nama_siswa} berhasil dipulihkan ke Kelas ${finalKelas}.` };
}

export interface StudentHistoryGradeDetail extends NilaiMapelItem {
  nama_mapel?: string;
}

export interface StudentHistoryEkskulRecord {
  tahun_ajaran: string;
  semester: string;
  nis?: string;
  kelas?: string;
  nama_ekskul: string;
  predikat: string;
  keterangan?: string;
}

export interface StudentHistoryPayload {
  student: Siswa;
  history: StudentClassHistory[];
  period_summaries: Array<{ tahun_ajaran: string; semester: string; mapel_count: number; rata_na: number | null }>;
  rapor_records: Array<{ tahun_ajaran: string; semester: string; nis?: string; kelas?: string; sakit: number; izin: number; tanpa_keterangan: number; keputusan: string; catatan_wali?: string }>;
  grade_details?: StudentHistoryGradeDetail[];
  ekskul_records?: StudentHistoryEkskulRecord[];
}

export interface BulkHistoryGradesPayload {
  students: Siswa[];
  grades: StudentHistoryGradeDetail[];
  rapor_records: Array<{ tahun_ajaran: string; semester: string; nis: string; kelas?: string; sakit: number; izin: number; tanpa_keterangan: number; keputusan: string; catatan_wali?: string }>;
  ekskul_records: StudentHistoryEkskulRecord[];
}

export async function fetchStudentHistory(
  madrasahId: MadrasahId,
  studentId: string
): Promise<{ success: boolean; data?: StudentHistoryPayload; message?: string }> {
  if (isD1Configured) {
    const res = await d1Client.get<StudentHistoryPayload>("/api/siswa/history", {
      madrasah_id: madrasahId,
      student_id: studentId,
    });
    if (res.success && res.data) {
      return { success: true, data: res.data };
    }
  }
  const student = getAllSiswaIncludingLifecycle(madrasahId).find((s) => s.id === studentId || s.nis === studentId);
  if (!student) return { success: false, message: "Data siswa tidak ditemukan." };
  const keys = getStorageKeys(madrasahId);
  const localHist = getStoreData<StudentClassHistory[]>(keys.STUDENT_HISTORY, [])
    .filter((h) => h.student_id === student.id || h.nis === student.nis);
  const allNilai = getStoreData<NilaiMapelItem[]>(keys.NILAI, []).filter((n) => n.nis === student.nis);
  const byPeriod = new Map<string, { tahun_ajaran: string; semester: string; scores: number[]; count: number }>();
  for (const n of allNilai) {
    const ta = n.tahun_ajaran || getActivePeriod(madrasahId).tahun;
    const sem = n.semester || getActivePeriod(madrasahId).semester;
    const pk = `${ta}::${sem}`;
    const b = byPeriod.get(pk) || { tahun_ajaran: ta, semester: sem, scores: [], count: 0 };
    b.count++;
    if (n.nilai_akhir && n.nilai_akhir > 0) b.scores.push(n.nilai_akhir);
    byPeriod.set(pk, b);
  }
  const raporAll = getStoreData<RaporWaliItem[]>(keys.RAPOR_WALI, [])
    .filter((r) => r.nis === student.nis)
    .map((r) => ({
      tahun_ajaran: r.tahun_ajaran || getActivePeriod(madrasahId).tahun,
      semester: r.semester || getActivePeriod(madrasahId).semester,
      kelas: (r as RaporWaliItem & { kelas?: string }).kelas,
      sakit: r.sakit,
      izin: r.izin,
      tanpa_keterangan: r.tanpa_keterangan,
      keputusan: r.keputusan,
      catatan_wali: r.catatan_wali,
    }));
  const mapelNameMap = new Map(getMapelList(madrasahId).map((m) => [m.kode_mapel.toUpperCase(), m.nama_mapel]));
  const ekskulAll = getStoreData<NilaiEkskulItem[]>(keys.NILAI_EKSKUL, [])
    .filter((e) => e.nis === student.nis)
    .map((e) => ({
      tahun_ajaran: e.tahun_ajaran || getActivePeriod(madrasahId).tahun,
      semester: e.semester || getActivePeriod(madrasahId).semester,
      nis: e.nis,
      kelas: (e as NilaiEkskulItem & { kelas?: string }).kelas,
      nama_ekskul: e.nama_ekskul,
      predikat: e.predikat,
      keterangan: e.keterangan,
    }));
  return {
    success: true,
    data: {
      student,
      history: localHist,
      period_summaries: Array.from(byPeriod.values()).map((p) => ({
        tahun_ajaran: p.tahun_ajaran,
        semester: p.semester,
        mapel_count: p.count,
        rata_na: p.scores.length > 0 ? Math.round((p.scores.reduce((a, b) => a + b, 0) / p.scores.length) * 10) / 10 : null,
      })),
      rapor_records: raporAll,
      grade_details: allNilai.map((n) => ({
        ...n,
        nama_mapel: mapelNameMap.get(n.kode_mapel.toUpperCase()) || n.kode_mapel,
      })),
      ekskul_records: ekskulAll,
    },
  };
}

export async function fetchStudentsHistoryGrades(
  madrasahId: MadrasahId,
  params: { student_ids?: string[]; status?: string }
): Promise<{ success: boolean; data?: BulkHistoryGradesPayload; message?: string }> {
  if (isD1Configured) {
    const res = await d1Client.post<BulkHistoryGradesPayload>("/api/siswa/history/grades", {
      madrasah_id: madrasahId,
      ...params,
    });
    if (res.success && res.data) {
      return { success: true, data: res.data };
    }
    if (!res.success && res.status !== 0) {
      return { success: false, message: res.message || "Gagal mengambil data nilai riwayat siswa dari server." };
    }
  }
  const all = getAllSiswaIncludingLifecycle(madrasahId);
  const idSet = params.student_ids && params.student_ids.length > 0 ? new Set(params.student_ids) : null;
  const students = all.filter((s) => {
    if (idSet) return idSet.has(s.id);
    const st = s.status || "aktif";
    if (!params.status || params.status === "all") return true;
    if (params.status === "nonaktif" || params.status === "arsip") return st !== "aktif";
    return st === params.status;
  });
  const nisSet = new Set(students.map((s) => s.nis));
  const keys = getStorageKeys(madrasahId);
  const mapelNameMap = new Map(getMapelList(madrasahId).map((m) => [m.kode_mapel.toUpperCase(), m.nama_mapel]));
  const grades = getStoreData<NilaiMapelItem[]>(keys.NILAI, [])
    .filter((n) => nisSet.has(n.nis))
    .map((n) => ({
      ...n,
      nama_mapel: mapelNameMap.get(n.kode_mapel.toUpperCase()) || n.kode_mapel,
    }));
  const rapor_records = getStoreData<RaporWaliItem[]>(keys.RAPOR_WALI, [])
    .filter((r) => nisSet.has(r.nis))
    .map((r) => ({
      tahun_ajaran: r.tahun_ajaran || getActivePeriod(madrasahId).tahun,
      semester: r.semester || getActivePeriod(madrasahId).semester,
      nis: r.nis,
      kelas: (r as RaporWaliItem & { kelas?: string }).kelas,
      sakit: r.sakit,
      izin: r.izin,
      tanpa_keterangan: r.tanpa_keterangan,
      keputusan: r.keputusan,
      catatan_wali: r.catatan_wali,
    }));
  const ekskul_records = getStoreData<NilaiEkskulItem[]>(keys.NILAI_EKSKUL, [])
    .filter((e) => nisSet.has(e.nis))
    .map((e) => ({
      tahun_ajaran: e.tahun_ajaran || getActivePeriod(madrasahId).tahun,
      semester: e.semester || getActivePeriod(madrasahId).semester,
      nis: e.nis,
      kelas: (e as NilaiEkskulItem & { kelas?: string }).kelas,
      nama_ekskul: e.nama_ekskul,
      predikat: e.predikat,
      keterangan: e.keterangan,
    }));
  return { success: true, data: { students, grades, rapor_records, ekskul_records } };
}

export async function pindahKelasSiswa(
  madrasahId: MadrasahId,
  params: {
    student_ids: string[];
    kelas_tujuan: string;
    alasan: string;
    carry_grades?: boolean;
    tahun_ajaran?: string;
    semester?: string;
  }
): Promise<{ success: boolean; message: string; moved?: number }> {
  const kelasTujuan = normalizeKelasName(params.kelas_tujuan);
  const carryGrades = params.carry_grades !== false;
  const activePeriod = getActivePeriod(madrasahId);
  const tahun = params.tahun_ajaran || activePeriod.tahun;
  const semester = params.semester || activePeriod.semester;

  if (isD1Configured) {
    const res = await d1Client.post<{ moved?: number }>("/api/siswa/pindah-kelas", {
      madrasah_id: madrasahId,
      student_ids: params.student_ids,
      kelas_tujuan: kelasTujuan,
      alasan: params.alasan,
      carry_grades: carryGrades,
      tahun_ajaran: tahun,
      semester,
    });
    if (!res.success) {
      return { success: false, message: res.message || "Gagal memindahkan siswa di server." };
    }
  }

  const keys = getStorageKeys(madrasahId);
  const active = getAllActiveRaw(madrasahId);
  const idSet = new Set(params.student_ids);
  const movedNis = new Set<string>();
  let moved = 0;

  const updated = active.map((s) => {
    if (!idSet.has(s.id) || isSameKelas(s.kelas, kelasTujuan)) return s;
    moved++;
    movedNis.add(s.nis);
    appendLocalStudentHistory(madrasahId, {
      student_id: s.id,
      nis: s.nis,
      tahun_ajaran: tahun,
      semester,
      kelas_asal: s.kelas,
      kelas_tujuan: kelasTujuan,
      status_sebelum: "aktif",
      status_sesudah: "aktif",
      event_type: "pindah_kelas",
      alasan: params.alasan,
    });
    return { ...s, kelas: kelasTujuan, kelas_terakhir: kelasTujuan };
  });
  setStoreData(keys.SISWA, updated);

  if (carryGrades && movedNis.size > 0) {
    const rapor = getStoreData<RaporWaliItem[]>(keys.RAPOR_WALI, []);
    setStoreData(
      keys.RAPOR_WALI,
      rapor.map((r) =>
        movedNis.has(r.nis) && (r.tahun_ajaran || tahun) === tahun && (r.semester || semester) === semester
          ? { ...r, kelas: kelasTujuan }
          : r
      )
    );
    const ekskul = getStoreData<NilaiEkskulItem[]>(keys.NILAI_EKSKUL, []);
    setStoreData(
      keys.NILAI_EKSKUL,
      ekskul.map((e) =>
        movedNis.has(e.nis) && (e.tahun_ajaran || tahun) === tahun && (e.semester || semester) === semester
          ? { ...e, kelas: kelasTujuan }
          : e
      )
    );
  }

  invalidateQueryCache(madrasahId);
  return { success: true, moved, message: `${moved} siswa berhasil dipindahkan ke Kelas ${kelasTujuan}.` };
}

export function getDefaultNextKelas(kelas: string, madrasahId: MadrasahId): { action: "naik_kelas" | "lulus"; targetKelas: string } {
  const norm = normalizeKelasName(kelas);
  const tingkat = getTingkatFromKelas(norm);
  if (madrasahId === "mts") {
    if (tingkat === 7) return { action: "naik_kelas", targetKelas: norm.replace(/^VII\b/i, "VIII").replace(/^7/, "VIII-") };
    if (tingkat === 8) return { action: "naik_kelas", targetKelas: norm.replace(/^VIII\b/i, "IX").replace(/^8/, "IX-") };
    if (tingkat === 9) return { action: "lulus", targetKelas: norm };
  } else {
    if (tingkat === 10) return { action: "naik_kelas", targetKelas: norm.replace(/^X\b/i, "XI") };
    if (tingkat === 11) return { action: "naik_kelas", targetKelas: norm.replace(/^XI\b/i, "XII") };
    if (tingkat === 12) return { action: "lulus", targetKelas: norm };
  }
  return { action: "naik_kelas", targetKelas: norm };
}

export async function previewNaikKelas(
  madrasahId: MadrasahId,
  params: { source_tahun: string; source_semester: string; target_tahun: string; class_mapping?: Record<string, string> }
): Promise<{
  success: boolean;
  items: StudentPromotionItem[];
  already_applied?: { id: string; created_at?: string; affected_count?: number } | null;
  message?: string;
}> {
  if (isD1Configured) {
    const res = await d1Client.post<{
      items: StudentPromotionItem[];
      already_applied?: { id: string; created_at?: string; affected_count?: number } | null;
    }>("/api/siswa/naik-kelas/preview", {
      madrasah_id: madrasahId,
      ...params,
    });
    if (res.success && res.data && Array.isArray(res.data.items)) {
      return { success: true, items: res.data.items, already_applied: res.data.already_applied || null };
    }
  }
  const active = getAllActiveRaw(madrasahId);
  const keys = getStorageKeys(madrasahId);
  const rapor = getStoreData<RaporWaliItem[]>(keys.RAPOR_WALI, []);
  const keputusanMap = new Map<string, string>();
  for (const r of rapor) {
    if (r.tahun_ajaran === params.source_tahun && r.semester === params.source_semester) {
      keputusanMap.set(r.nis, r.keputusan);
    }
  }
  const items: StudentPromotionItem[] = active.map((s) => {
    const rec = getDefaultNextKelas(s.kelas, madrasahId);
    const keputusan = keputusanMap.get(s.nis) || "-";
    let action: StudentPromotionItem["action"] = rec.action;
    let target = (params.class_mapping && params.class_mapping[s.kelas]) || rec.targetKelas;
    if (keputusan === "Tinggal Kelas") {
      action = "tinggal_kelas";
      target = s.kelas;
    } else if (keputusan === "Tidak Lulus") {
      action = "tidak_lulus";
      target = s.kelas;
    } else if (rec.action === "lulus") {
      action = "lulus";
      target = s.kelas;
    }
    return {
      student_id: s.id,
      nis: s.nis,
      nama_siswa: s.nama_siswa,
      kelas_asal: s.kelas,
      kelas_tujuan: normalizeKelasName(target),
      action,
      keputusan_wali: keputusan,
    };
  });
  return { success: true, items, already_applied: null };
}

export async function executeNaikKelas(
  madrasahId: MadrasahId,
  params: {
    source_tahun: string;
    source_semester: string;
    target_tahun: string;
    target_semester: string;
    items: StudentPromotionItem[];
  }
): Promise<{ success: boolean; message: string; batch_id?: string }> {
  let batchId = `batch-nk-${Date.now()}`;
  if (isD1Configured) {
    const res = await d1Client.post<{ batch_id?: string; summary?: Record<string, number> }>("/api/siswa/naik-kelas/execute", {
      madrasah_id: madrasahId,
      ...params,
    });
    if (!res.success) {
      return { success: false, message: res.message || "Gagal menjalankan proses Naik Kelas." };
    }
    if (res.data?.batch_id) batchId = res.data.batch_id;
  }

  const keys = getStorageKeys(madrasahId);
  const active = getAllActiveRaw(madrasahId);
  const lc = getSiswaLifecycle(madrasahId);
  const itemMap = new Map(params.items.map((i) => [i.student_id, i]));
  const nextActive: Siswa[] = [];
  const nextLc = [...lc];
  const counts = { naik_kelas: 0, tinggal_kelas: 0, lulus: 0, tidak_lulus: 0 };
  const snapshot: Array<{ id: string; nis: string; kelas: string; kelas_terakhir: string; status: StudentStatus; tahun_lulus?: string }> = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const s of active) {
    const item = itemMap.get(s.id);
    if (!item) {
      nextActive.push(s);
      continue;
    }
    snapshot.push({ id: s.id, nis: s.nis, kelas: s.kelas, kelas_terakhir: s.kelas_terakhir || s.kelas, status: "aktif", tahun_lulus: s.tahun_lulus });
    if (item.action === "lulus") {
      counts.lulus++;
      nextLc.unshift({
        ...s,
        status: "lulus",
        kelas_terakhir: s.kelas,
        tahun_lulus: params.source_tahun,
        tanggal_keluar: today,
        alasan_keluar: item.alasan || `Lulus Tahun Pelajaran ${params.source_tahun}`,
      });
    } else if (item.action === "naik_kelas") {
      counts.naik_kelas++;
      const dest = normalizeKelasName(item.kelas_tujuan || s.kelas);
      nextActive.push({ ...s, kelas: dest, kelas_terakhir: dest });
    } else {
      if (item.action === "tidak_lulus") counts.tidak_lulus++;
      else counts.tinggal_kelas++;
      nextActive.push(s);
    }
  }

  setStoreData(keys.SISWA, nextActive);
  setStoreData(keys.SISWA_LIFECYCLE, nextLc);
  const batches = getStoreData<StudentLifecycleBatch[]>(keys.LIFECYCLE_BATCHES, []);
  batches.unshift({
    id: batchId,
    madrasah_id: madrasahId,
    action_type: "naik_kelas",
    source_tahun: params.source_tahun,
    source_semester: params.source_semester,
    target_tahun: params.target_tahun,
    target_semester: params.target_semester,
    affected_count: snapshot.length,
    summary_json: JSON.stringify(counts),
    snapshot_json: JSON.stringify(snapshot),
    status: "applied",
    created_at: new Date().toISOString(),
  });
  setStoreData(keys.LIFECYCLE_BATCHES, batches);
  invalidateQueryCache(madrasahId);

  return {
    success: true,
    batch_id: batchId,
    message: `Berhasil memproses ${snapshot.length} siswa: ${counts.naik_kelas} naik kelas, ${counts.lulus} lulus (Data Alumni), ${counts.tinggal_kelas + counts.tidak_lulus} tinggal kelas.`,
  };
}

export async function fetchLifecycleBatches(madrasahId: MadrasahId): Promise<StudentLifecycleBatch[]> {
  if (isD1Configured) {
    const res = await d1Client.get<StudentLifecycleBatch[]>("/api/siswa/naik-kelas/batches", { madrasah_id: madrasahId });
    if (res.success && Array.isArray(res.data)) {
      return res.data;
    }
  }
  const keys = getStorageKeys(madrasahId);
  return getStoreData<StudentLifecycleBatch[]>(keys.LIFECYCLE_BATCHES, []);
}

export async function rollbackLifecycleBatch(
  madrasahId: MadrasahId,
  batchId: string
): Promise<{ success: boolean; message: string }> {
  if (isD1Configured) {
    const res = await d1Client.post("/api/siswa/naik-kelas/rollback", { madrasah_id: madrasahId, batch_id: batchId });
    if (!res.success) {
      return { success: false, message: res.message || "Gagal membatalkan batch di server." };
    }
    // Muat ulang data agar konsisten dengan D1
    await hydrateFromD1(madrasahId);
    invalidateQueryCache(madrasahId);
    return { success: true, message: res.message || "Batch berhasil dibatalkan dan data siswa dipulihkan." };
  }
  const keys = getStorageKeys(madrasahId);
  const batches = getStoreData<StudentLifecycleBatch[]>(keys.LIFECYCLE_BATCHES, []);
  const idx = batches.findIndex((b) => b.id === batchId);
  if (idx < 0 || !batches[idx].snapshot_json) return { success: false, message: "Batch tidak ditemukan." };
  batches[idx] = { ...batches[idx], status: "rolled_back", rolled_back_at: new Date().toISOString() };
  setStoreData(keys.LIFECYCLE_BATCHES, batches);
  invalidateQueryCache(madrasahId);
  return { success: true, message: "Batch berhasil dibatalkan." };
}

export async function updateAlumniInfo(
  madrasahId: MadrasahId,
  payload: { id: string; no_ijazah?: string; sekolah_tujuan?: string; tahun_lulus?: string; angkatan_masuk?: string }
): Promise<{ success: boolean; message: string }> {
  if (isD1Configured) {
    const res = await d1Client.patch("/api/siswa/alumni", { madrasah_id: madrasahId, ...payload });
    if (!res.success) {
      return { success: false, message: res.message || "Gagal memperbarui data alumni." };
    }
  }
  const keys = getStorageKeys(madrasahId);
  const lc = getSiswaLifecycle(madrasahId);
  const next = lc.map((s) => (s.id === payload.id ? { ...s, ...payload } : s));
  setStoreData(keys.SISWA_LIFECYCLE, next);
  invalidateQueryCache(madrasahId);
  return { success: true, message: "Data alumni berhasil diperbarui." };
}

export function searchSiswa(madrasahId: MadrasahId, query: string): Siswa[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const list = getAllSiswa(madrasahId);
  return list.filter(
    (s) =>
      s.nama_siswa.toLowerCase().includes(q) ||
      s.nis.toLowerCase().includes(q) ||
      (s.nisn && s.nisn.toLowerCase().includes(q)) ||
      s.kelas.toLowerCase().includes(q)
  );
}

function compareSiswaNamaAZ(a: { nama_siswa?: string; nis?: string }, b: { nama_siswa?: string; nis?: string }): number {
  const nameA = (a.nama_siswa || "").trim();
  const nameB = (b.nama_siswa || "").trim();
  const cmp = nameA.localeCompare(nameB, "id", { sensitivity: "base" });
  if (cmp !== 0) return cmp;
  return (a.nis || "").localeCompare(b.nis || "", "id", { numeric: true });
}

export function getSiswaByKelas(madrasahId: MadrasahId, kelas: string): Siswa[] {
  const siswa = getAllSiswa(madrasahId);
  return siswa
    .filter((s) => isSameKelas(s.kelas, kelas))
    .sort(compareSiswaNamaAZ);
}

// =====================================================================
// 8. NILAI MAPEL (DUAL-GRADING MURNI vs OLAHAN + BOBOT + MODE RINGKAS)
// =====================================================================
export function getNilaiByKelasMapel(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kelas: string,
  kodeMapel: string
): NilaiMapelItem[] {
  const siswaList = getSiswaByKelas(madrasahId, kelas);
  const siswaNisSet = new Set(siswaList.map((s) => s.nis));
  const keys = getStorageKeys(madrasahId);
  const allNilai = getStoreData<NilaiMapelItem[]>(keys.NILAI, []);
  const kodeLower = kodeMapel.toLowerCase();
  const isLangDev = isLanguageDevMapel(kodeMapel);
  const mapelObj = getMapelList(madrasahId).find((m) => m.kode_mapel.toLowerCase() === kodeLower);
  const kkm = mapelObj?.kkm || getStandardKKM(kodeMapel, mapelObj?.nama_mapel);
  const activeBobot = getBobotNilai(madrasahId, "", kodeMapel, kelas, tahun, semester);

  // Indeks O(N) hanya untuk periode, mapel, dan siswa DI KELAS YANG SAMA
  const nilaiByNis = new Map<string, NilaiMapelItem>();
  let existingClassMapel: NilaiMapelItem | undefined;

  for (const n of allNilai) {
    if (
      n.tahun_ajaran === tahun &&
      n.semester === semester &&
      n.kode_mapel.toLowerCase() === kodeLower &&
      siswaNisSet.has(n.nis)
    ) {
      nilaiByNis.set(n.nis, n);
      if (
        !existingClassMapel &&
        (n.materi_1 || n.materi_2 || n.materi_3 || n.materi_4 || n.materi_5 || n.materi_6)
      ) {
        existingClassMapel = n;
      }
    }
  }

  return siswaList.map((siswa) => {
    const rec = nilaiByNis.get(siswa.nis);
    const calc = rec ? calculateNilaiMapel(rec, activeBobot, { kkm, useOlahan: true }) : null;

    return {
      madrasah_id: madrasahId,
      tahun_ajaran: tahun,
      semester: semester,
      nis: siswa.nis,
      nisn: siswa.nisn || rec?.nisn || "",
      nama_siswa: siswa.nama_siswa,
      kode_mapel: kodeMapel,
      materi_1: rec?.materi_1 ?? existingClassMapel?.materi_1 ?? "",
      nilai_harian_1: Number(rec?.nilai_harian_1) || 0,
      self_report_1: rec?.self_report_1 || "",
      materi_2: rec?.materi_2 ?? existingClassMapel?.materi_2 ?? "",
      nilai_harian_2: Number(rec?.nilai_harian_2) || 0,
      self_report_2: rec?.self_report_2 || "",
      materi_3: rec?.materi_3 ?? existingClassMapel?.materi_3 ?? "",
      nilai_harian_3: Number(rec?.nilai_harian_3) || 0,
      self_report_3: rec?.self_report_3 || "",
      materi_4: rec?.materi_4 ?? existingClassMapel?.materi_4 ?? "",
      nilai_harian_4: Number(rec?.nilai_harian_4) || 0,
      self_report_4: rec?.self_report_4 || "",
      materi_5: rec?.materi_5 ?? existingClassMapel?.materi_5 ?? "",
      nilai_harian_5: rec?.nilai_harian_5 ?? null,
      self_report_5: rec?.self_report_5 || "",
      materi_6: rec?.materi_6 ?? existingClassMapel?.materi_6 ?? "",
      nilai_harian_6: rec?.nilai_harian_6 ?? null,
      self_report_6: rec?.self_report_6 || "",
      rata_harian_murni: rec?.rata_harian_murni ?? (calc?.rataHarianMurni ?? 0),
      rata_harian_olahan: rec?.rata_harian_olahan ?? (calc?.rataHarianOlahan || undefined),
      nilai_uts: Number(rec?.nilai_uts) || 0,
      nilai_uts_olahan: rec?.nilai_uts_olahan ?? (calc?.stsOlahan || undefined),
      nilai_uas: Number(rec?.nilai_uas) || 0,
      nilai_uas_olahan: rec?.nilai_uas_olahan ?? (calc?.sasOlahan || undefined),
      nilai_akhir_murni: rec?.nilai_akhir_murni ?? (calc?.hasScore ? calc.nilaiAkhirMurni : undefined),
      nilai_akhir: Number(rec?.nilai_akhir) || 0,
      nilai_olahan: rec?.nilai_olahan ?? (Number(rec?.nilai_akhir) || 0),
      is_manual_na: rec?.is_manual_na,
      predikat: rec?.predikat,
      catatan_mapel: rec?.catatan_mapel || "",
      is_manual_catatan: rec?.is_manual_catatan,
      sub_skills: isLangDev ? rec?.sub_skills : undefined,
    };
  });
}

export function simpanNilaiBatch(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kodeMapel: string,
  dataNilai: NilaiMapelItem[],
  bobot?: BobotNilai
): {
  success: boolean;
  message: string;
  changedCount?: number;
  skippedCount?: number;
  syncPromise?: Promise<D1SyncResult>;
} {
  try {
    const keys = getStorageKeys(madrasahId);
    const allNilai = getStoreData<NilaiMapelItem[]>(keys.NILAI, []);
    const kodeLower = kodeMapel.toLowerCase();
    const isLangDev = isLanguageDevMapel(kodeMapel);
    const mapelObj = getMapelList(madrasahId).find((m) => m.kode_mapel.toLowerCase() === kodeLower);
    const sampleNis = dataNilai[0]?.nis;
    const sampleSiswa = sampleNis ? getAllSiswa(madrasahId).find((s) => s.nis === sampleNis) : undefined;
    const sampleKelas = sampleSiswa?.kelas ? normalizeKelas(sampleSiswa.kelas) : "";
    const kktpCfg = sampleKelas
      ? getKKTPConfig(madrasahId, kodeMapel, sampleKelas, tahun, semester, mapelObj?.nama_mapel)
      : undefined;
    const kkm = kktpCfg?.nilai_tuntas_minimal ?? mapelObj?.kkm ?? getStandardKKM(kodeMapel, mapelObj?.nama_mapel);

    let effectiveBobot: Partial<BobotNilai> | undefined = bobot;
    if (!effectiveBobot && sampleKelas) {
      effectiveBobot = getBobotNilai(madrasahId, "", kodeMapel, sampleKelas, tahun, semester);
    }

    const cleanMateri = (val?: string): string => {
      const s = (val || "").trim();
      return /^materi\s+ph\s*[1-6]$/i.test(s) ? "" : s;
    };

    const indexByKey = new Map<string, number>();
    for (let i = 0; i < allNilai.length; i++) {
      const n = allNilai[i];
      indexByKey.set(makeNilaiCompositeKey(n.tahun_ajaran, n.semester, n.nis, n.kode_mapel), i);
    }

    const confirmedMap = getConfirmedNilaiMap(madrasahId);
    const pendingSet = getPendingUnsyncedNilaiSet(madrasahId);
    const isHydrated = Boolean(d1HydratedMap.get(madrasahId));

    const enrichedCandidates: {
      lookupKey: string;
      enriched: NilaiMapelItem;
      existingMem?: NilaiMapelItem;
      existingMemIdx?: number;
      existingServer?: NilaiMapelItem;
      meaningful: boolean;
    }[] = [];

    for (const item of dataNilai) {
      const calc = calculateNilaiMapel(item, effectiveBobot, { kkm, useOlahan: true });

      const nh5 =
        item.nilai_harian_5 === null || item.nilai_harian_5 === undefined
          ? null
          : Number.isFinite(Number(item.nilai_harian_5))
            ? Number(item.nilai_harian_5)
            : null;
      const nh6 =
        item.nilai_harian_6 === null || item.nilai_harian_6 === undefined
          ? null
          : Number.isFinite(Number(item.nilai_harian_6))
            ? Number(item.nilai_harian_6)
            : null;

      const draftItem: NilaiMapelItem = {
        ...item,
        id: item.id || `nilai-${madrasahId}-${tahun}-${semester}-${item.nis}-${kodeLower}`,
        madrasah_id: madrasahId,
        tahun_ajaran: tahun,
        semester: semester,
        kode_mapel: kodeMapel,
        materi_1: cleanMateri(item.materi_1),
        nilai_harian_1: Number(item.nilai_harian_1) || 0,
        self_report_1: item.self_report_1 || "",
        materi_2: cleanMateri(item.materi_2),
        nilai_harian_2: Number(item.nilai_harian_2) || 0,
        self_report_2: item.self_report_2 || "",
        materi_3: cleanMateri(item.materi_3),
        nilai_harian_3: Number(item.nilai_harian_3) || 0,
        self_report_3: item.self_report_3 || "",
        materi_4: cleanMateri(item.materi_4),
        nilai_harian_4: Number(item.nilai_harian_4) || 0,
        self_report_4: item.self_report_4 || "",
        materi_5: cleanMateri(item.materi_5),
        nilai_harian_5: nh5,
        self_report_5: item.self_report_5 || "",
        materi_6: cleanMateri(item.materi_6),
        nilai_harian_6: nh6,
        self_report_6: item.self_report_6 || "",
        rata_harian_murni: calc.rataHarianMurni,
        rata_harian_olahan: calc.rataHarianOlahan,
        nilai_uts: Number(item.nilai_uts) || 0,
        nilai_uts_olahan: calc.stsOlahan,
        nilai_uas: Number(item.nilai_uas) || 0,
        nilai_uas_olahan: calc.sasOlahan,
        nilai_akhir_murni: calc.nilaiAkhirMurni,
        nilai_akhir: calc.nilaiAkhirOlahan,
        nilai_olahan: calc.nilaiAkhirOlahan,
        is_manual_na: calc.isManualNa,
        predikat: calc.predikat,
        is_manual_catatan: Boolean(item.is_manual_catatan),
        sub_skills: isLangDev ? item.sub_skills : undefined,
      };

      const existingManualCatatan = (item.catatan_mapel || "").trim();
      const autoCatatan =
        !draftItem.is_manual_catatan && (calc.hasScore || !existingManualCatatan)
          ? generateCapaianKompetensi(draftItem, {
              kkm,
              namaMapel: mapelObj?.nama_mapel,
              isLanguageDev: isLangDev,
            })
          : existingManualCatatan;

      const enriched: NilaiMapelItem = {
        ...draftItem,
        catatan_mapel: autoCatatan,
      };

      const lookupKey = makeNilaiCompositeKey(tahun, semester, item.nis, kodeLower);
      const existingMemIdx = indexByKey.get(lookupKey);
      const existingMem = existingMemIdx !== undefined ? allNilai[existingMemIdx] : undefined;
      const existingServer = isHydrated
        ? confirmedMap.get(lookupKey)
        : confirmedMap.get(lookupKey) ?? existingMem;
      const meaningful = isNilaiRowMeaningful(enriched);

      enrichedCandidates.push({
        lookupKey,
        enriched,
        existingMem,
        existingMemIdx,
        existingServer,
        meaningful,
      });
    }

    // Jika guru baru mengisi judul Lingkup Materi (materi_1..6) sementara belum ada satupun siswa bernilai,
    // cukup simpan pada baris pertama (1 baris) agar judul materi tidak hilang saat reload tanpa menulis 45 baris kosong.
    const anyMeaningfulOrExisting = enrichedCandidates.some(
      (c) => c.meaningful || Boolean(c.existingMem) || Boolean(c.existingServer)
    );
    const keepFirstRowForMateri =
      !anyMeaningfulOrExisting &&
      enrichedCandidates.length > 0 &&
      hasAnyCustomMateri(enrichedCandidates[0].enriched);

    const changedForD1: NilaiMapelItem[] = [];
    let skippedCount = 0;
    let memoryMutated = false;

    enrichedCandidates.forEach((cand, pos) => {
      const allowRow =
        cand.meaningful ||
        Boolean(cand.existingMem) ||
        Boolean(cand.existingServer) ||
        pendingSet.has(cand.lookupKey) ||
        (keepFirstRowForMateri && pos === 0);
      if (!allowRow) {
        skippedCount++;
        return;
      }

      if (cand.existingMemIdx !== undefined) {
        if (!cand.existingMem || !isNilaiRowEqual(cand.existingMem, cand.enriched)) {
          allNilai[cand.existingMemIdx] = cand.enriched;
          memoryMutated = true;
        }
      } else {
        indexByKey.set(cand.lookupKey, allNilai.length);
        allNilai.push(cand.enriched);
        memoryMutated = true;
      }

      const serverChanged =
        pendingSet.has(cand.lookupKey) ||
        !cand.existingServer ||
        !isNilaiRowEqual(cand.existingServer, cand.enriched);
      if (serverChanged) {
        changedForD1.push(cand.enriched);
      } else {
        skippedCount++;
      }
    });

    if (memoryMutated) {
      setStoreData(keys.NILAI, allNilai);
      invalidateQueryCache(madrasahId);
    }

    let syncPromise: Promise<D1SyncResult> = Promise.resolve({ ok: true, skipped: true });
    if (changedForD1.length > 0) {
      const sentSnapshot = changedForD1.map((row) => ({ ...row }));
      const sentKeys = sentSnapshot.map((row) =>
        makeNilaiCompositeKey(row.tahun_ajaran, row.semester, row.nis, row.kode_mapel)
      );
      if (isD1Configured) {
        for (const k of sentKeys) pendingSet.add(k);
      }
      syncPromise = syncD1("POST", "/api/nilai", {
        madrasah_id: madrasahId,
        tahun_ajaran: tahun,
        semester,
        kelas: sampleKelas || undefined,
        kode_mapel: kodeMapel,
        items: sentSnapshot,
      }).then((syncRes) => {
        if (syncRes.ok) {
          const targetMap = getConfirmedNilaiMap(madrasahId);
          for (let i = 0; i < sentSnapshot.length; i++) {
            targetMap.set(sentKeys[i], sentSnapshot[i]);
            pendingSet.delete(sentKeys[i]);
          }
        }
        return syncRes;
      });
    }

    const msg =
      changedForD1.length > 0
        ? `Berhasil menyimpan ${changedForD1.length} perubahan nilai siswa${
            skippedCount > 0 ? ` (${skippedCount} baris tidak berubah/kosong dilewati)` : ""
          }.`
        : "Tidak ada perubahan nilai baru untuk dikirim ke server.";

    return {
      success: true,
      message: msg,
      changedCount: changedForD1.length,
      skippedCount,
      syncPromise,
    };
  } catch (err: any) {
    return {
      success: false,
      message: "Gagal menyimpan: " + err.toString(),
      changedCount: 0,
      skippedCount: 0,
      syncPromise: Promise.resolve({ ok: false, message: String(err) }),
    };
  }
}

// =====================================================================
// 9. NILAI EKSTRAKURIKULER
// =====================================================================
export function getNilaiEkskulByKelas(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kelas: string,
  namaEkskul: string
): NilaiEkskulItem[] {
  const siswaList = getSiswaByKelas(madrasahId, kelas);
  const keys = getStorageKeys(madrasahId);
  const allEkskul = getStoreData<NilaiEkskulItem[]>(keys.NILAI_EKSKUL, []);
  const eksLower = namaEkskul.toLowerCase();

  const byNis = new Map<string, NilaiEkskulItem>();
  for (const e of allEkskul) {
    if (e.tahun_ajaran === tahun && e.semester === semester && e.nama_ekskul.toLowerCase() === eksLower) {
      byNis.set(e.nis, e);
    }
  }

  return siswaList.map((siswa) => {
    const rec = byNis.get(siswa.nis);

    return {
      madrasah_id: madrasahId,
      tahun_ajaran: tahun,
      semester: semester,
      nis: siswa.nis,
      nama_siswa: siswa.nama_siswa,
      nama_ekskul: namaEkskul,
      predikat: rec?.predikat || "Baik",
      keterangan: rec?.keterangan || "",
      checked: Boolean(rec && rec.predikat),
    };
  });
}

export function simpanNilaiEkskulBatch(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  namaEkskul: string,
  dataNilai: NilaiEkskulItem[],
  kelas?: string
): { success: boolean; message: string } {
  try {
    const keys = getStorageKeys(madrasahId);
    let allEkskul = getStoreData<NilaiEkskulItem[]>(keys.NILAI_EKSKUL, []);
    const eksLower = namaEkskul.toLowerCase();

    const checkedItems = dataNilai.filter((item) => item.checked !== false);
    const checkedNisSet = new Set(checkedItems.map((item) => item.nis));
    const explicitUncheckedNisSet = new Set(
      dataNilai.filter((item) => item.checked === false).map((item) => item.nis)
    );

    const classNisSet = kelas
      ? new Set(getSiswaByKelas(madrasahId, kelas).map((s) => s.nis))
      : null;

    const removedNis: string[] = [];
    allEkskul = allEkskul.filter((e) => {
      if (e.tahun_ajaran !== tahun || e.semester !== semester || e.nama_ekskul.toLowerCase() !== eksLower) {
        return true;
      }
      if (explicitUncheckedNisSet.has(e.nis)) {
        removedNis.push(e.nis);
        return false;
      }
      if (classNisSet && classNisSet.has(e.nis) && !checkedNisSet.has(e.nis)) {
        removedNis.push(e.nis);
        return false;
      }
      return true;
    });

    const syncedItems: Array<NilaiEkskulItem & { kelas?: string }> = [];
    for (const item of checkedItems) {
      const idx = allEkskul.findIndex(
        (e) =>
          e.tahun_ajaran === tahun &&
          e.semester === semester &&
          e.nis === item.nis &&
          e.nama_ekskul.toLowerCase() === eksLower
      );

      const payload: NilaiEkskulItem = {
        id: item.id || `ekskul-${madrasahId}-${tahun}-${semester}-${item.nis}-${eksLower}`,
        madrasah_id: madrasahId,
        tahun_ajaran: tahun,
        semester: semester,
        nis: item.nis,
        nama_siswa: item.nama_siswa,
        nama_ekskul: namaEkskul,
        predikat: item.predikat || "Baik",
        keterangan: item.keterangan || "",
        checked: true,
      };

      if (idx >= 0) allEkskul[idx] = payload;
      else allEkskul.push(payload);
      syncedItems.push({ ...payload, kelas });
    }

    setStoreData(keys.NILAI_EKSKUL, allEkskul);
    invalidateQueryCache(madrasahId);
    syncD1("POST", "/api/nilai-ekskul", {
      madrasah_id: madrasahId,
      tahun_ajaran: tahun,
      semester,
      nama_ekskul: namaEkskul,
      kelas,
      items: syncedItems,
      unchecked_nis: Array.from(new Set([...Array.from(explicitUncheckedNisSet), ...removedNis])),
    });
    const msg =
      checkedItems.length > 0
        ? `Nilai ekskul ${namaEkskul} untuk ${checkedItems.length} siswa peserta berhasil disimpan!`
        : `Daftar peserta ekskul ${namaEkskul} berhasil diperbarui (0 peserta).`;
    return { success: true, message: msg };
  } catch (err: any) {
    return { success: false, message: "Gagal: " + err.toString() };
  }
}

// =====================================================================
// 10. RAPOR WALI KELAS (PRESENSI & KEPUTUSAN)
// =====================================================================
export function getRaporWaliByKelas(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kelas: string
): RaporWaliItem[] {
  const siswaList = getSiswaByKelas(madrasahId, kelas);
  const keys = getStorageKeys(madrasahId);
  const allWali = getStoreData<RaporWaliItem[]>(keys.RAPOR_WALI, []);

  const byNis = new Map<string, RaporWaliItem>();
  for (const w of allWali) {
    if (w.tahun_ajaran === tahun && w.semester === semester) {
      byNis.set(w.nis, w);
    }
  }

  return siswaList.map((siswa) => {
    const rec = byNis.get(siswa.nis);
    return {
      madrasah_id: madrasahId,
      tahun_ajaran: tahun,
      semester: semester,
      nis: siswa.nis,
      nama_siswa: siswa.nama_siswa,
      sakit: Math.max(0, Number(rec?.sakit) || 0),
      izin: Math.max(0, Number(rec?.izin) || 0),
      tanpa_keterangan: Math.max(0, Number(rec?.tanpa_keterangan) || 0),
      catatan_wali: rec?.catatan_wali || "",
      prestasi: rec?.prestasi || "",
      keputusan: rec?.keputusan || "-",
    };
  });
}

export function simpanRaporWaliBatch(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  dataWali: RaporWaliItem[]
): {
  success: boolean;
  message: string;
  changedCount?: number;
  skippedCount?: number;
  syncPromise?: Promise<D1SyncResult>;
} {
  try {
    const keys = getStorageKeys(madrasahId);
    const allWali = getStoreData<RaporWaliItem[]>(keys.RAPOR_WALI, []);

    const indexByKey = new Map<string, number>();
    for (let i = 0; i < allWali.length; i++) {
      const w = allWali[i];
      indexByKey.set(makeWaliCompositeKey(w.tahun_ajaran, w.semester, w.nis), i);
    }

    const kelasByNis = new Map<string, string>();
    for (const s of getAllSiswa(madrasahId)) {
      kelasByNis.set(s.nis, normalizeKelas(s.kelas));
    }

    const confirmedMap = getConfirmedWaliMap(madrasahId);
    const pendingSet = getPendingUnsyncedWaliSet(madrasahId);
    const isHydrated = Boolean(d1HydratedMap.get(madrasahId));

    const changedForD1: Array<RaporWaliItem & { kelas?: string }> = [];
    let skippedCount = 0;
    let memoryMutated = false;

    for (const item of dataWali) {
      const payload: RaporWaliItem = {
        id: item.id || `rapor-${madrasahId}-${tahun}-${semester}-${item.nis}`,
        madrasah_id: madrasahId,
        tahun_ajaran: tahun,
        semester: semester,
        nis: item.nis,
        nama_siswa: item.nama_siswa,
        sakit: Math.max(0, Number(item.sakit) || 0),
        izin: Math.max(0, Number(item.izin) || 0),
        tanpa_keterangan: Math.max(0, Number(item.tanpa_keterangan) || 0),
        catatan_wali: item.catatan_wali || "",
        prestasi: item.prestasi || "",
        keputusan: item.keputusan || "-",
      };

      const key = makeWaliCompositeKey(tahun, semester, item.nis);
      const existingMemIdx = indexByKey.get(key);
      const existingMem = existingMemIdx !== undefined ? allWali[existingMemIdx] : undefined;
      const existingServer = isHydrated
        ? confirmedMap.get(key)
        : confirmedMap.get(key) ?? existingMem;
      const meaningful = isRaporWaliRowMeaningful(payload);

      if (!meaningful && !existingMem && !existingServer && !pendingSet.has(key)) {
        skippedCount++;
        continue;
      }

      if (existingMemIdx !== undefined) {
        if (!existingMem || !isRaporWaliRowEqual(existingMem, payload)) {
          allWali[existingMemIdx] = payload;
          memoryMutated = true;
        }
      } else {
        indexByKey.set(key, allWali.length);
        allWali.push(payload);
        memoryMutated = true;
      }

      const serverChanged =
        pendingSet.has(key) || !existingServer || !isRaporWaliRowEqual(existingServer, payload);
      if (serverChanged) {
        changedForD1.push({ ...payload, kelas: kelasByNis.get(item.nis) });
      } else {
        skippedCount++;
      }
    }

    if (memoryMutated) {
      setStoreData(keys.RAPOR_WALI, allWali);
      invalidateQueryCache(madrasahId);
    }

    let syncPromise: Promise<D1SyncResult> = Promise.resolve({ ok: true, skipped: true });
    if (changedForD1.length > 0) {
      const sentSnapshot = changedForD1.map((row) => ({ ...row }));
      const sentKeys = sentSnapshot.map((row) =>
        makeWaliCompositeKey(row.tahun_ajaran, row.semester, row.nis)
      );
      if (isD1Configured) {
        for (const k of sentKeys) pendingSet.add(k);
      }
      syncPromise = syncD1("POST", "/api/rapor", {
        madrasah_id: madrasahId,
        tahun_ajaran: tahun,
        semester,
        items: sentSnapshot,
      }).then((syncRes) => {
        if (syncRes.ok) {
          const targetMap = getConfirmedWaliMap(madrasahId);
          for (let i = 0; i < sentSnapshot.length; i++) {
            targetMap.set(sentKeys[i], sentSnapshot[i]);
            pendingSet.delete(sentKeys[i]);
          }
        }
        return syncRes;
      });
    }

    const msg =
      changedForD1.length > 0
        ? `Data rapor wali disimpan untuk ${changedForD1.length} siswa yang berubah${
            skippedCount > 0 ? ` (${skippedCount} baris tidak berubah/kosong dilewati)` : ""
          }.`
        : "Tidak ada perubahan data wali kelas baru untuk dikirim ke server.";

    return {
      success: true,
      message: msg,
      changedCount: changedForD1.length,
      skippedCount,
      syncPromise,
    };
  } catch (err: any) {
    return {
      success: false,
      message: "Gagal: " + err.toString(),
      changedCount: 0,
      skippedCount: 0,
      syncPromise: Promise.resolve({ ok: false, message: String(err) }),
    };
  }
}

// =====================================================================
// 11. KOKURIKULER P5RA & KBC (TERISOLASI PER PERIODE)
// =====================================================================
export function getNilaiP5RA(
  madrasahId: MadrasahId,
  kelas: string,
  tahun?: string,
  semester?: string
): NilaiP5RAItem[] {
  const active = getActivePeriod(madrasahId);
  const targetTahun = tahun || active.tahun;
  const targetSem = semester || active.semester;

  const siswaList = getSiswaByKelas(madrasahId, kelas);
  const keys = getStorageKeys(madrasahId);
  const allP5 = getStoreData<NilaiP5RAItem[]>(keys.P5RA, []);

  const byNis = new Map<string, NilaiP5RAItem>();
  for (const p of allP5) {
    if (p.tahun_ajaran === targetTahun && p.semester === targetSem) {
      byNis.set(p.nis, p);
    }
  }

  return siswaList.map((siswa) => {
    const rec = byNis.get(siswa.nis);
    return {
      madrasah_id: madrasahId,
      tahun_ajaran: targetTahun,
      semester: targetSem,
      nis: siswa.nis,
      nama_siswa: siswa.nama_siswa,
      tema: rec?.tema || "Kearifan Lokal & Moderasi Beragama",
      dimensi: rec?.dimensi || "Cinta Allah & Rasul",
      predikat: rec?.predikat || "BSB",
      deskripsi: rec?.deskripsi || "Menunjukkan pembiasaan akhlak terpuji dan kepedulian lingkungan yang sangat baik.",
    };
  });
}

export function saveNilaiP5RABatch(
  madrasahId: MadrasahId,
  data: NilaiP5RAItem[],
  tahun?: string,
  semester?: string
): { success: boolean; message: string } {
  const active = getActivePeriod(madrasahId);
  const keys = getStorageKeys(madrasahId);
  const allP5 = getStoreData<NilaiP5RAItem[]>(keys.P5RA, []);

  const indexByKey = new Map<string, number>();
  for (let i = 0; i < allP5.length; i++) {
    const p = allP5[i];
    indexByKey.set(`${p.tahun_ajaran}::${p.semester}::${p.nis}`, i);
  }

  const kelasByNisP5 = new Map<string, string>();
  for (const s of getAllSiswa(madrasahId)) {
    kelasByNisP5.set(s.nis, normalizeKelas(s.kelas));
  }

  const syncedItems: Array<NilaiP5RAItem & { kelas?: string }> = [];
  for (const item of data) {
    const t = tahun || item.tahun_ajaran || active.tahun;
    const s = semester || item.semester || active.semester;
    const payload: NilaiP5RAItem = {
      ...item,
      id: item.id || `p5ra-${madrasahId}-${t}-${s}-${item.nis}`,
      madrasah_id: madrasahId,
      tahun_ajaran: t,
      semester: s,
    };
    const key = `${t}::${s}::${item.nis}`;
    const idx = indexByKey.get(key);
    if (idx !== undefined) allP5[idx] = payload;
    else {
      indexByKey.set(key, allP5.length);
      allP5.push(payload);
    }
    syncedItems.push({ ...payload, kelas: kelasByNisP5.get(item.nis) });
  }

  setStoreData(keys.P5RA, allP5);
  invalidateQueryCache(madrasahId);
  if (syncedItems.length > 0) {
    syncD1("POST", "/api/p5ra", {
      madrasah_id: madrasahId,
      items: syncedItems,
    });
  }
  return { success: true, message: `Penilaian Kokurikuler P5RA (KBC) ${data.length} siswa tersimpan!` };
}

// =====================================================================
// 12. LEGGER KELAS (RANKING KOMPETISI STANDAR, DUAL-GRADING & LDP EXCLUDED)
// =====================================================================
export function getLeggerDataByKelas(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kelas: string
): LeggerResponse {
  const normKelas = normalizeKelas(kelas);
  const cacheKey = `legger:${madrasahId}:${normalizeKelasKey(normKelas)}:${tahun}:${semester}`;

  return getCachedQuery(cacheKey, () => {
    const siswaList = getSiswaByKelas(madrasahId, normKelas);
    if (!siswaList.length) {
      return { success: false, message: "Data siswa di kelas ini tidak ditemukan.", mapel: [], siswa: [] };
    }

    const keys = getStorageKeys(madrasahId);
    const mapelList = getMapelList(madrasahId);
    // Filter mapel Leger: EDP & ADP dikecualikan dari tabel/peringkat Leger utama,
    // namun detailnya tetap disimpan di `mapelDetails` agar Rapor MA dapat merender kartu EDP/ADP.
    const legerMapelList = mapelList.filter((m) => !isLanguageDevMapel(m.kode_mapel, m.nama_mapel));

    const allNilai = getStoreData<NilaiMapelItem[]>(keys.NILAI, []);
    const allWali = getStoreData<RaporWaliItem[]>(keys.RAPOR_WALI, []);
    const allEkskul = getStoreData<NilaiEkskulItem[]>(keys.NILAI_EKSKUL, []);

    const siswaNisSet = new Set(siswaList.map((s) => s.nis));

    const nilaiMap = new Map<string, NilaiMapelItem>();
    for (const n of allNilai) {
      if (n.tahun_ajaran === tahun && n.semester === semester && siswaNisSet.has(n.nis)) {
        nilaiMap.set(`${n.nis}::${n.kode_mapel.toLowerCase()}`, n);
      }
    }

    const waliMap = new Map<string, RaporWaliItem>();
    for (const w of allWali) {
      if (w.tahun_ajaran === tahun && w.semester === semester && siswaNisSet.has(w.nis)) {
        waliMap.set(w.nis, w);
      }
    }

    const ekskulByNis = new Map<string, { nama: string; nilai: string; materi: string }[]>();
    for (const e of allEkskul) {
      if (
        e.tahun_ajaran === tahun &&
        e.semester === semester &&
        siswaNisSet.has(e.nis) &&
        e.nama_ekskul &&
        e.predikat &&
        e.checked !== false
      ) {
        const arr = ekskulByNis.get(e.nis) || [];
        arr.push({
          nama: e.nama_ekskul,
          nilai: e.predikat,
          materi: e.keterangan || "-",
        });
        ekskulByNis.set(e.nis, arr);
      }
    }

    const kkmEfektifByMapel = new Map<string, number>();
    const bobotByMapel = new Map<string, BobotNilai>();
    for (const m of mapelList) {
      const kktpCfg = getKKTPConfig(madrasahId, m.kode_mapel, normKelas, tahun, semester, m.nama_mapel);
      const stdKkm = m.kkm || getStandardKKM(m.kode_mapel, m.nama_mapel);
      kkmEfektifByMapel.set(m.kode_mapel.toLowerCase(), kktpCfg.nilai_tuntas_minimal ?? stdKkm);
      bobotByMapel.set(
        m.kode_mapel.toLowerCase(),
        getBobotNilai(madrasahId, "", m.kode_mapel, normKelas, tahun, semester)
      );
    }

    interface RawSiswaLegger extends Omit<SiswaLegger, "ranking"> {
      _mapelCount: number;
      _exactAvg: number;
    }

    const rawSiswa: RawSiswaLegger[] = siswaList.map((siswa, idx) => {
      const mapelDetails: Record<string, MapelDetail> = {};
      const scores: Record<string, number> = {};
      let totalScore = 0;
      let mapelCount = 0;

      for (const m of mapelList) {
        const kodeLower = m.kode_mapel.toLowerCase();
        const isLdp = isLanguageDevMapel(m.kode_mapel, m.nama_mapel);
        const rec = nilaiMap.get(`${siswa.nis}::${kodeLower}`);
        const kkmEfektif = kkmEfektifByMapel.get(kodeLower) ?? getStandardKKM(m.kode_mapel, m.nama_mapel);

        // Hanya tampilkan lingkup materi yang benar-benar dinilai (skor > 0) dan bukan teks placeholder default
        const mat: string[] = [];
        const phMateriPairs: Array<{ score: number; materi?: string }> = [
          { score: Number(rec?.nilai_harian_1) || 0, materi: rec?.materi_1 },
          { score: Number(rec?.nilai_harian_2) || 0, materi: rec?.materi_2 },
          { score: Number(rec?.nilai_harian_3) || 0, materi: rec?.materi_3 },
          { score: Number(rec?.nilai_harian_4) || 0, materi: rec?.materi_4 },
          { score: Number(rec?.nilai_harian_5) || 0, materi: rec?.materi_5 },
          { score: Number(rec?.nilai_harian_6) || 0, materi: rec?.materi_6 },
        ];
        for (const pair of phMateriPairs) {
          const cleanM = (pair.materi || "").trim();
          if (pair.score > 0 && cleanM && !/^materi\s+ph\s*[1-6]$/i.test(cleanM)) {
            mat.push(cleanM);
          }
        }

        const calc = rec
          ? calculateNilaiMapel(rec, bobotByMapel.get(kodeLower), { kkm: kkmEfektif, useOlahan: true })
          : null;
        // Prioritaskan kalkulasi live dari bobot & komponen aktif (hindari nilai_akhir basi)
        const na = calc?.hasScore
          ? calc.nilaiAkhirOlahan
          : rec && rec.nilai_akhir !== undefined && rec.nilai_akhir > 0
            ? Math.round(Number(rec.nilai_akhir))
            : 0;
        const naMurni = calc?.hasScore
          ? calc.nilaiAkhirMurni
          : rec && rec.nilai_akhir_murni !== undefined && rec.nilai_akhir_murni > 0
            ? Math.round(Number(rec.nilai_akhir_murni))
            : 0;
        const hasScore = Boolean(calc?.hasScore || na > 0);
        const predikat = hasScore ? calculatePredikat(na, kkmEfektif) : undefined;
        const resolvedCatatan =
          (rec?.catatan_mapel || "").trim() ||
          (rec && hasScore
            ? generateCapaianKompetensi(rec, {
                kkm: kkmEfektif,
                namaMapel: m.nama_mapel,
                isLanguageDev: isLdp,
              })
            : "");

        mapelDetails[m.kode_mapel] = {
          lm: calc?.rataHarianMurni ?? 0,
          sts: Number(rec?.nilai_uts) || 0,
          sas: Number(rec?.nilai_uas) || 0,
          na_murni: naMurni,
          lingkup_materi: mat.join("; ") || "-",
          catatan_mapel: resolvedCatatan,
          kkm_efektif: kkmEfektif,
          nilai_akhir: na,
          predikat,
          sub_skills: isLdp ? rec?.sub_skills : undefined,
        };

        scores[m.kode_mapel] = na;
        // Pengecualian Leger: EDP & ADP tidak masuk totalScore & averageScore Leger
        if (!isLdp && hasScore) {
          totalScore += na;
          mapelCount++;
        }
      }

      const exactAvg = mapelCount > 0 ? totalScore / mapelCount : 0;
      const averageScore = mapelCount > 0 ? Math.round(exactAvg) : 0;
      const rw = waliMap.get(siswa.nis);

      return {
        nis: siswa.nis,
        nisn: siswa.nisn || "",
        nama: siswa.nama_siswa,
        nama_ortu: siswa.nama_ortu || "",
        jenis_kelamin: siswa.jenis_kelamin,
        no_absen: idx + 1,
        scores,
        mapelDetails,
        totalScore,
        averageScore,
        ekskul: ekskulByNis.get(siswa.nis) || [],
        sakit: rw?.sakit || 0,
        izin: rw?.izin || 0,
        alpha: rw?.tanpa_keterangan || 0,
        catatan: rw?.catatan_wali || "",
        prestasi: rw?.prestasi || "",
        keputusan: rw?.keputusan || "-",
        _mapelCount: mapelCount,
        _exactAvg: exactAvg,
      };
    });

    // Standard Competition Ranking (1, 1, 3) berbasis averageScore (tie-break totalScore)
    const gradedSorted = rawSiswa
      .filter((s) => s._mapelCount > 0)
      .sort((a, b) => {
        if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
        if (b._exactAvg !== a._exactAvg) return b._exactAvg - a._exactAvg;
        return b.totalScore - a.totalScore;
      });

    const rankByNis = new Map<string, number>();
    let currentRank = 0;
    for (let i = 0; i < gradedSorted.length; i++) {
      const cur = gradedSorted[i];
      const prev = i > 0 ? gradedSorted[i - 1] : null;
      const isTied =
        prev !== null &&
        cur.averageScore === prev.averageScore &&
        Math.abs(cur._exactAvg - prev._exactAvg) < 1e-6 &&
        cur.totalScore === prev.totalScore;
      if (!isTied) {
        currentRank = i + 1;
      }
      rankByNis.set(cur.nis, currentRank);
    }

    const dataSiswa: SiswaLegger[] = rawSiswa.map(({ _mapelCount, _exactAvg, ...rest }) => {
      const rawRank = _mapelCount > 0 ? (rankByNis.get(rest.nis) ?? 0) : 0;
      // Pembatasan peringkat hanya untuk Top 1–10; di luar 10 besar bernilai 0 (tampil "-")
      const cappedRank = rawRank >= 1 && rawRank <= 10 ? rawRank : 0;
      return {
        ...rest,
        ranking: cappedRank,
      };
    });

    // Rata-rata Kelas per Mata Pelajaran (Hanya Leger Non-LDP)
    const classAverageMapel: Record<string, number> = {};
    for (const m of legerMapelList) {
      let sum = 0;
      let count = 0;
      for (const s of dataSiswa) {
        const val = s.scores[m.kode_mapel];
        const det = s.mapelDetails[m.kode_mapel];
        if (val > 0 || (det && det.predikat !== undefined)) {
          sum += val;
          count++;
        }
      }
      classAverageMapel[m.kode_mapel] = count > 0 ? Math.round(sum / count) : 0;
    }

    let totalAvgSum = 0;
    let totalAvgCount = 0;
    Object.values(classAverageMapel).forEach((v) => {
      if (v > 0) {
        totalAvgSum += v;
        totalAvgCount++;
      }
    });
    const totalClassAverage = totalAvgCount > 0 ? Math.round(totalAvgSum / totalAvgCount) : 0;

    return {
      success: true,
      mapel: legerMapelList,
      siswa: dataSiswa,
      classAverageMapel,
      totalClassAverage,
    };
  });
}

export function getSchoolConfig(madrasahId: MadrasahId): SchoolConfig {
  const keys = getStorageKeys(madrasahId);
  return getStoreData<SchoolConfig>(keys.CONFIG, SCHOOL_CONFIGS[madrasahId]);
}

export function updateSchoolConfig(madrasahId: MadrasahId, config: SchoolConfig): void {
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.CONFIG, config);
  invalidateQueryCache(madrasahId);

  syncD1("PUT", "/api/school-config", {
    ...config,
    id: madrasahId,
    madrasah_id: madrasahId,
  });
}

export function saveKamadTtd(madrasahId: MadrasahId, ttdBase64: string): SchoolConfig {
  const current = getSchoolConfig(madrasahId);
  const updated: SchoolConfig = {
    ...current,
    ttd_kamad_url: ttdBase64,
  };
  updateSchoolConfig(madrasahId, updated);
  return updated;
}

export function saveUserTtd(madrasahId: MadrasahId, userId: string, ttdBase64: string): void {
  const keys = getStorageKeys(madrasahId);
  const defUsers = madrasahId === "mts" ? SEED_USERS_MTS : SEED_USERS_MA;
  const users = getStoreData<User[]>(keys.USERS, defUsers);
  const idx = users.findIndex((u) => u.id === userId);
  if (idx >= 0) {
    users[idx] = { ...users[idx], ttd_url: ttdBase64 };
    setStoreData(keys.USERS, users);
    invalidateQueryCache(madrasahId);
    syncD1("PUT", "/api/profiles", {
      madrasah_id: madrasahId,
      id: users[idx].id,
      username: users[idx].username,
      ttd_url: ttdBase64,
    });
  }
}

// =====================================================================
// 13. TAHUN AJARAN & SEMESTER (GASAL 2026-2027, GENAP 2026-2027, DST)
// =====================================================================
export function getAcademicPeriods(madrasahId: MadrasahId): AcademicPeriod[] {
  const keys = getStorageKeys(madrasahId);
  const stored = getStoreData<AcademicPeriod[]>(keys.PERIODS, DEFAULT_ACADEMIC_PERIODS);
  return stored && stored.length > 0 ? stored : DEFAULT_ACADEMIC_PERIODS;
}

export function getActivePeriod(madrasahId: MadrasahId): AcademicPeriod {
  const cfg = getSchoolConfig(madrasahId);
  const periods = getAcademicPeriods(madrasahId);

  if (cfg.tahun_ajaran_aktif && cfg.semester_aktif) {
    const found = periods.find(
      (p) => p.tahun === cfg.tahun_ajaran_aktif && p.semester === cfg.semester_aktif
    );
    if (found) return found;
  }

  const activeOne = periods.find((p) => p.is_active);
  return (
    activeOne ||
    periods.find((p) => p.id === "2026/2027-1") ||
    periods[0] || {
      id: "2026/2027-1",
      tahun: "2026/2027",
      semester: "1",
      label: "Gasal 2026/2027",
      is_active: true,
    }
  );
}

export function setActivePeriod(
  madrasahId: MadrasahId,
  periodId: string
): { success: boolean; message: string; period: AcademicPeriod } {
  const periods = getAcademicPeriods(madrasahId);
  const target = periods.find((p) => p.id === periodId);
  if (!target) {
    return {
      success: false,
      message: "Periode tahun ajaran tidak valid!",
      period: getActivePeriod(madrasahId),
    };
  }

  const updated = periods.map((p) => ({
    ...p,
    is_active: p.id === periodId,
  }));
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.PERIODS, updated);

  const cfg = getSchoolConfig(madrasahId);
  const updatedCfg: SchoolConfig = {
    ...cfg,
    tahun_ajaran_aktif: target.tahun,
    semester_aktif: target.semester,
  };
  updateSchoolConfig(madrasahId, updatedCfg);
  syncD1("PUT", "/api/periods", {
    mode: "set_active",
    madrasah_id: madrasahId,
    id: periodId,
  });
  invalidateQueryCache(madrasahId);

  return {
    success: true,
    message: `Semester & tahun ajaran aktif diubah ke: ${target.label}!`,
    period: target,
  };
}

export function addAcademicYear(
  madrasahId: MadrasahId,
  startYear: number
): { success: boolean; message: string; periods: AcademicPeriod[] } {
  const tahunStr = `${startYear}/${startYear + 1}`;
  const periods = getAcademicPeriods(madrasahId);

  if (periods.some((p) => p.tahun === tahunStr)) {
    return {
      success: false,
      message: `Tahun ajaran ${tahunStr} sudah terdaftar!`,
      periods,
    };
  }

  const newGasal: AcademicPeriod = {
    id: `${tahunStr}-1`,
    tahun: tahunStr,
    semester: "1",
    label: `Gasal ${tahunStr}`,
  };

  const newGenap: AcademicPeriod = {
    id: `${tahunStr}-2`,
    tahun: tahunStr,
    semester: "2",
    label: `Genap ${tahunStr}`,
  };

  const updated = [...periods, newGasal, newGenap];
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.PERIODS, updated);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/periods", {
    madrasah_id: madrasahId,
    items: [newGasal, newGenap],
  });

  return {
    success: true,
    message: `Tahun ajaran ${tahunStr} (Gasal & Genap) berhasil ditambahkan!`,
    periods: updated,
  };
}

// =====================================================================
// 14. MATRIKS VISUALISASI PENGISIAN NILAI MADRASAH (O(N) MAP INDEXED)
// =====================================================================
export function getMatriksNilaiMadrasah(
  madrasahId: MadrasahId,
  tahun?: string,
  semester?: string
): MatriksOverviewMadrasah {
  const curPeriod = getActivePeriod(madrasahId);
  const activeTahun = tahun || curPeriod.tahun;
  const activeSem = semester || curPeriod.semester;
  const cacheKey = `matriks:${madrasahId}:${activeTahun}:${activeSem}`;

  return getCachedQuery(cacheKey, () => {
    const keys = getStorageKeys(madrasahId);
    const defClasses = madrasahId === "mts" ? SEED_CLASSES_MTS : SEED_CLASSES_MA;

    const siswaList = getAllSiswa(madrasahId);
    const mapelList = getMapelList(madrasahId);
    const allNilai = getStoreData<NilaiMapelItem[]>(keys.NILAI, []);
    const allStatus = getStoreData<StatusKirimNilai[]>(keys.STATUS_KIRIM, []);
    const assignments = getTeacherAssignments(madrasahId);

    const siswaByKelasKey = new Map<string, Siswa[]>();
    const kelasDisplayByKey = new Map<string, string>();
    const nisToKelasKey = new Map<string, string>();

    for (const s of siswaList) {
      const disp = normalizeKelasName(s.kelas);
      const kKey = normalizeKelasKey(disp);
      if (!kelasDisplayByKey.has(kKey)) kelasDisplayByKey.set(kKey, disp);
      const arr = siswaByKelasKey.get(kKey) || [];
      arr.push(s);
      siswaByKelasKey.set(kKey, arr);
      nisToKelasKey.set(s.nis, kKey);
    }

    const rawClasses = Array.from(kelasDisplayByKey.values());
    const sortedClasses = sortRombelList(rawClasses.length > 0 ? rawClasses : defClasses);

    const assignMap = new Map<string, TeacherAssignment>();
    for (const a of assignments) {
      assignMap.set(`${normalizeKelasKey(a.kelas)}::${a.kode_mapel.toLowerCase()}`, a);
    }

    const isTargetActive = activeTahun === curPeriod.tahun && activeSem === curPeriod.semester;
    const statusMap = new Map<string, StatusKirimNilai>();
    for (const st of allStatus) {
      const stKey = `${normalizeKelasKey(st.kelas)}::${st.kode_mapel.toLowerCase()}`;
      if (st.tahun_ajaran === activeTahun && st.semester === activeSem) {
        statusMap.set(stKey, st);
      } else if (isTargetActive && !st.tahun_ajaran && !st.semester && !statusMap.has(stKey)) {
        statusMap.set(stKey, st);
      }
    }

    const gradedNisMap = new Map<string, Set<string>>();
    for (const n of allNilai) {
      if (n.tahun_ajaran !== activeTahun || n.semester !== activeSem) continue;
      const kKey = nisToKelasKey.get(n.nis);
      if (!kKey) continue;

      const hasSubSkills = Boolean(
        n.sub_skills &&
          (Number(n.sub_skills.reading) > 0 ||
            Number(n.sub_skills.speaking) > 0 ||
            Number(n.sub_skills.listening) > 0 ||
            Number(n.sub_skills.writing) > 0)
      );
      const hasAnyGrade =
        Number(n.nilai_harian_1) > 0 ||
        Number(n.nilai_harian_2) > 0 ||
        Number(n.nilai_harian_3) > 0 ||
        Number(n.nilai_harian_4) > 0 ||
        Number(n.nilai_harian_5) > 0 ||
        Number(n.nilai_harian_6) > 0 ||
        Number(n.nilai_uts) > 0 ||
        Number(n.nilai_uas) > 0 ||
        Number(n.nilai_akhir) > 0 ||
        hasSubSkills;

      if (hasAnyGrade) {
        const cellKey = `${kKey}::${n.kode_mapel.toLowerCase()}`;
        let set = gradedNisMap.get(cellKey);
        if (!set) {
          set = new Set<string>();
          gradedNisMap.set(cellKey, set);
        }
        set.add(n.nis);
      }
    }

    let totalSiswaMadrasah = 0;
    let totalPersenSum = 0;
    let kelasLengkapCount = 0;
    let kelasSebagianCount = 0;
    let kelasKosongCount = 0;

    const listKelas: MatriksKelasProgress[] = sortedClasses.map((kelas) => {
      const kKey = normalizeKelasKey(kelas);
      const siswaDiKelas = siswaByKelasKey.get(kKey) || [];
      const totalSiswaKelas = siswaDiKelas.length;
      totalSiswaMadrasah += totalSiswaKelas;

      let mapelLengkap = 0;
      let mapelSebagian = 0;
      let mapelKosong = 0;

      const details: MatriksMapelItem[] = mapelList.map((m) => {
        const cellKey = `${kKey}::${m.kode_mapel.toLowerCase()}`;
        const assign = assignMap.get(cellKey);
        const stat = statusMap.get(cellKey);
        const isSent = Boolean(stat?.is_sent);
        const siswaTernilai = gradedNisMap.get(cellKey)?.size ?? 0;

        let statusItem: "lengkap" | "sebagian" | "kosong" = "kosong";
        const isFullyGraded = totalSiswaKelas > 0 && siswaTernilai >= totalSiswaKelas;
        if (isFullyGraded || (isSent && siswaTernilai > 0)) {
          statusItem = "lengkap";
          mapelLengkap++;
        } else if (siswaTernilai > 0) {
          statusItem = "sebagian";
          mapelSebagian++;
        } else {
          statusItem = "kosong";
          mapelKosong++;
        }

        return {
          kode_mapel: m.kode_mapel,
          nama_mapel: m.nama_mapel,
          guru_pengampu: stat?.guru_pengampu || (assign ? assign.guru_nama : "Menunggu Pengisian"),
          total_siswa: totalSiswaKelas,
          siswa_ternilai: siswaTernilai,
          status: statusItem,
          is_sent: isSent,
          tanggal_kirim: stat?.tanggal_kirim,
        };
      });

      const totalMapel = mapelList.length;
      const weightedMapelSum = details.reduce((acc, d) => {
        if (d.status === "lengkap") return acc + 1;
        if (d.total_siswa > 0 && d.siswa_ternilai > 0) {
          return acc + Math.min(0.99, d.siswa_ternilai / d.total_siswa);
        }
        return acc;
      }, 0);
      const persenProgres = totalMapel > 0 ? Math.round((weightedMapelSum / totalMapel) * 100) : 0;
      totalPersenSum += persenProgres;

      let statusKelas: "lengkap" | "sebagian" | "kosong" = "kosong";
      if (persenProgres === 100) {
        statusKelas = "lengkap";
        kelasLengkapCount++;
      } else if (mapelLengkap > 0 || mapelSebagian > 0) {
        statusKelas = "sebagian";
        kelasSebagianCount++;
      } else {
        statusKelas = "kosong";
        kelasKosongCount++;
      }

      return {
        kelas,
        total_siswa: totalSiswaKelas,
        total_mapel: totalMapel,
        mapel_lengkap: mapelLengkap,
        mapel_sebagian: mapelSebagian,
        mapel_kosong: mapelKosong,
        persen_progres: persenProgres,
        status_kelas: statusKelas,
        details,
      };
    });

    const rataRata = sortedClasses.length > 0 ? Math.round(totalPersenSum / sortedClasses.length) : 0;

    return {
      tahun: activeTahun,
      semester: activeSem,
      label_periode: `${activeSem === "1" ? "Gasal" : "Genap"} ${activeTahun}`,
      total_kelas: sortedClasses.length,
      total_mapel: mapelList.length,
      total_siswa: totalSiswaMadrasah,
      rata_rata_persen: rataRata,
      kelas_lengkap: kelasLengkapCount,
      kelas_sebagian: kelasSebagianCount,
      kelas_kosong: kelasKosongCount,
      list_kelas: listKelas,
    };
  });
}

function buildPeriodGradeIndexes(
  madrasahId: MadrasahId,
  tahun?: string,
  semester?: string
) {
  const keys = getStorageKeys(madrasahId);
  const curPeriod = getActivePeriod(madrasahId);
  const activeTahun = tahun || curPeriod.tahun;
  const activeSem = semester || curPeriod.semester;
  const isTargetActive = activeTahun === curPeriod.tahun && activeSem === curPeriod.semester;

  const siswaList = getAllSiswa(madrasahId);
  const allNilai = getStoreData<NilaiMapelItem[]>(keys.NILAI, []);
  const allStatus = getStoreData<StatusKirimNilai[]>(keys.STATUS_KIRIM, []);

  const totalSiswaByKelasKey = new Map<string, number>();
  const nisToKelasKey = new Map<string, string>();
  for (const s of siswaList) {
    const kKey = normalizeKelasKey(s.kelas);
    totalSiswaByKelasKey.set(kKey, (totalSiswaByKelasKey.get(kKey) ?? 0) + 1);
    nisToKelasKey.set(s.nis, kKey);
  }

  const statusObjByCell = new Map<string, StatusKirimNilai>();
  for (const st of allStatus) {
    const cellKey = `${normalizeKelasKey(st.kelas)}::${st.kode_mapel.toLowerCase()}`;
    if (st.tahun_ajaran === activeTahun && st.semester === activeSem) {
      statusObjByCell.set(cellKey, st);
    } else if (isTargetActive && !st.tahun_ajaran && !st.semester && !statusObjByCell.has(cellKey)) {
      statusObjByCell.set(cellKey, st);
    }
  }

  const gradedByCell = new Map<string, Set<string>>();
  for (const n of allNilai) {
    if (n.tahun_ajaran !== activeTahun || n.semester !== activeSem) continue;
    const kKey = nisToKelasKey.get(n.nis);
    if (!kKey) continue;

    const hasSubSkills = Boolean(
      n.sub_skills &&
        (Number(n.sub_skills.reading) > 0 ||
          Number(n.sub_skills.speaking) > 0 ||
          Number(n.sub_skills.listening) > 0 ||
          Number(n.sub_skills.writing) > 0)
    );
    const hasAnyGrade =
      Number(n.nilai_harian_1) > 0 ||
      Number(n.nilai_harian_2) > 0 ||
      Number(n.nilai_harian_3) > 0 ||
      Number(n.nilai_harian_4) > 0 ||
      Number(n.nilai_harian_5) > 0 ||
      Number(n.nilai_harian_6) > 0 ||
      Number(n.nilai_uts) > 0 ||
      Number(n.nilai_uas) > 0 ||
      Number(n.nilai_akhir) > 0 ||
      hasSubSkills;

    if (hasAnyGrade) {
      const cellKey = `${kKey}::${n.kode_mapel.toLowerCase()}`;
      let set = gradedByCell.get(cellKey);
      if (!set) {
        set = new Set<string>();
        gradedByCell.set(cellKey, set);
      }
      set.add(n.nis);
    }
  }

  return {
    activeTahun,
    activeSem,
    totalSiswaByKelasKey,
    statusObjByCell,
    gradedByCell,
  };
}

/**
 * Helper cepat O(N) untuk indikator progres pengisian nilai per kombinasi (kelas, kodeMapel)
 * bagi GuruDashboard (dropdown kelas/mapel, panel ringkasan, dan badge status).
 */
export function getGuruKelasMapelProgress(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  kelasList: string[],
  mapelList: Array<{ kode: string; nama: string }>
): KelasMapelProgressItem[] {
  const { totalSiswaByKelasKey, statusObjByCell, gradedByCell } = buildPeriodGradeIndexes(
    madrasahId,
    tahun,
    semester
  );

  const results: KelasMapelProgressItem[] = [];
  for (const rawKelas of kelasList) {
    const kelas = normalizeKelas(rawKelas);
    const kKey = normalizeKelasKey(kelas);
    const totalSiswa = totalSiswaByKelasKey.get(kKey) ?? 0;

    for (const m of mapelList) {
      const cellKey = `${kKey}::${m.kode.toLowerCase()}`;
      const isSent = Boolean(statusObjByCell.get(cellKey)?.is_sent);
      const siswaTernilai = gradedByCell.get(cellKey)?.size ?? 0;
      const isFullyGraded = totalSiswa > 0 && siswaTernilai >= totalSiswa;
      const percent =
        isFullyGraded || (isSent && siswaTernilai > 0)
          ? 100
          : totalSiswa > 0
            ? Math.min(100, Math.round((siswaTernilai / totalSiswa) * 100))
            : 0;

      const status: KelasMapelProgressItem["status"] =
        isFullyGraded || (isSent && siswaTernilai > 0)
          ? "lengkap"
          : siswaTernilai > 0
            ? "sebagian"
            : "belum";

      results.push({
        kelas,
        kodeMapel: m.kode,
        namaMapel: m.nama,
        totalSiswa,
        siswaTernilai,
        percent,
        isSent,
        status,
      });
    }
  }

  return results;
}

/**
 * Menghitung progres pengisian nilai HANYA untuk pasangan eksak (kelas, kodeMapel)
 * yang ditugaskan kepada guru (bukan Cartesian product semuaKelas × semuaMapel).
 */
export function getGuruAssignedPairsProgress(
  madrasahId: MadrasahId,
  tahun: string,
  semester: string,
  pairs: Array<{ kelas: string; kodeMapel: string; namaMapel?: string }>
): KelasMapelProgressItem[] {
  if (!pairs || pairs.length === 0) return [];

  const { totalSiswaByKelasKey, statusObjByCell, gradedByCell } = buildPeriodGradeIndexes(
    madrasahId,
    tahun,
    semester
  );
  const mapelNameMap = new Map<string, string>();
  for (const m of getMapelList(madrasahId)) {
    mapelNameMap.set(m.kode_mapel.toLowerCase(), m.nama_mapel);
  }

  const seen = new Set<string>();
  const results: KelasMapelProgressItem[] = [];

  for (const p of pairs) {
    const kelas = normalizeKelas(p.kelas);
    const kode = (p.kodeMapel || "").trim();
    if (!kelas || !kode) continue;

    const kKey = normalizeKelasKey(kelas);
    const cellKey = `${kKey}::${kode.toLowerCase()}`;
    if (seen.has(cellKey)) continue;
    seen.add(cellKey);

    const totalSiswa = totalSiswaByKelasKey.get(kKey) ?? 0;
    const isSent = Boolean(statusObjByCell.get(cellKey)?.is_sent);
    const siswaTernilai = gradedByCell.get(cellKey)?.size ?? 0;
    const isFullyGraded = totalSiswa > 0 && siswaTernilai >= totalSiswa;
    const percent =
      isFullyGraded || (isSent && siswaTernilai > 0)
        ? 100
        : totalSiswa > 0
          ? Math.min(100, Math.round((siswaTernilai / totalSiswa) * 100))
          : 0;

    const status: KelasMapelProgressItem["status"] =
      isFullyGraded || (isSent && siswaTernilai > 0)
        ? "lengkap"
        : siswaTernilai > 0
          ? "sebagian"
          : "belum";

    results.push({
      kelas,
      kodeMapel: kode,
      namaMapel: p.namaMapel || mapelNameMap.get(kode.toLowerCase()) || kode,
      totalSiswa,
      siswaTernilai,
      percent,
      isSent,
      status,
    });
  }

  return results;
}

/**
 * Ringkasan keterhubungan & progres seluruh guru madrasah untuk Panel Admin (admin_mts & admin_ma).
 */
export function getAllTeachersTeachingOverview(
  madrasahId: MadrasahId,
  tahun?: string,
  semester?: string
): MadrasahTeachersOverview {
  const { totalSiswaByKelasKey, statusObjByCell, gradedByCell } = buildPeriodGradeIndexes(
    madrasahId,
    tahun,
    semester
  );

  const allTeachers = getTeachers(madrasahId);
  const assignments = getTeacherAssignments(madrasahId);
  const mapelNameMap = new Map<string, string>();
  for (const m of getMapelList(madrasahId)) {
    mapelNameMap.set(m.kode_mapel.toLowerCase(), m.nama_mapel);
  }

  const assignsByGuru = new Map<string, TeacherAssignment[]>();
  for (const a of assignments) {
    const arr = assignsByGuru.get(a.guru_id) || [];
    arr.push(a);
    assignsByGuru.set(a.guru_id, arr);
  }

  let guruTerhubung = 0;
  let totalSlotAktif = 0;

  const teacherItems: TeacherTeachingOverviewItem[] = allTeachers.map((guru) => {
    const myAssigns = assignsByGuru.get(guru.id) || [];

    // Kelompokkan per mapel & deduplikasi kelas
    const byMapel = new Map<
      string,
      { kode_mapel: string; nama_mapel: string; kelasMap: Map<string, string> }
    >();

    for (const a of myAssigns) {
      const mLower = a.kode_mapel.toLowerCase();
      const normKelas = normalizeKelas(a.kelas);
      const kKey = normalizeKelasKey(normKelas);
      if (!mLower || !kKey) continue;

      let grp = byMapel.get(mLower);
      if (!grp) {
        grp = {
          kode_mapel: a.kode_mapel,
          nama_mapel: a.nama_mapel || mapelNameMap.get(mLower) || a.kode_mapel,
          kelasMap: new Map<string, string>(),
        };
        byMapel.set(mLower, grp);
      }
      if (!grp.kelasMap.has(kKey)) {
        grp.kelasMap.set(kKey, normKelas);
      }
    }

    let terkirimSlots = 0;
    let lengkapSlots = 0;
    let sebagianSlots = 0;
    let belumSlots = 0;

    const mapelGroups: TeacherTeachingMapelGroup[] = Array.from(byMapel.values()).map((grp) => {
      const sortedKelas = Array.from(grp.kelasMap.values()).sort(compareRombel);
      const kelasList = sortedKelas.map((kelas) => {
        const kKey = normalizeKelasKey(kelas);
        const cellKey = `${kKey}::${grp.kode_mapel.toLowerCase()}`;
        const totalSiswa = totalSiswaByKelasKey.get(kKey) ?? 0;
        const isSent = Boolean(statusObjByCell.get(cellKey)?.is_sent);
        const siswaTernilai = gradedByCell.get(cellKey)?.size ?? 0;
        const percent = isSent
          ? 100
          : totalSiswa > 0
            ? Math.min(100, Math.round((siswaTernilai / totalSiswa) * 100))
            : 0;

        let status: "terkirim" | "lengkap" | "sebagian" | "belum";
        if (isSent) {
          status = "terkirim";
          terkirimSlots++;
        } else if (totalSiswa > 0 && siswaTernilai >= totalSiswa) {
          status = "lengkap";
          lengkapSlots++;
        } else if (siswaTernilai > 0) {
          status = "sebagian";
          sebagianSlots++;
        } else {
          status = "belum";
          belumSlots++;
        }

        return {
          kelas,
          siswa_ternilai: siswaTernilai,
          total_siswa: totalSiswa,
          percent,
          is_sent: isSent,
          status,
        };
      });

      return {
        kode_mapel: grp.kode_mapel,
        nama_mapel: grp.nama_mapel,
        kelas_list: kelasList,
      };
    });

    const totalSlots = terkirimSlots + lengkapSlots + sebagianSlots + belumSlots;
    const isConnected = totalSlots > 0;
    if (isConnected) guruTerhubung++;
    totalSlotAktif += totalSlots;

    return {
      guru_id: guru.id,
      guru_nama: guru.nama_user,
      username: guru.username,
      no_wa: guru.no_wa,
      email: guru.email,
      is_connected: isConnected,
      total_slots: totalSlots,
      terkirim_slots: terkirimSlots,
      lengkap_slots: lengkapSlots,
      sebagian_slots: sebagianSlots,
      belum_slots: belumSlots,
      mapel_groups: mapelGroups,
    };
  });

  // Urutkan: guru terhubung lebih dulu, lalu alfabetis berdasarkan nama
  teacherItems.sort((a, b) => {
    if (a.is_connected !== b.is_connected) return a.is_connected ? -1 : 1;
    return a.guru_nama.localeCompare(b.guru_nama, "id");
  });

  return {
    total_guru: allTeachers.length,
    guru_terhubung: guruTerhubung,
    guru_belum_terhubung: allTeachers.length - guruTerhubung,
    total_slot_aktif: totalSlotAktif,
    teachers: teacherItems,
  };
}

/**
 * Laporan keterhubungan guru pengampu per mata pelajaran pada satu kelas (untuk Wali Kelas).
 */
export function getClassConnectedTeachers(
  madrasahId: MadrasahId,
  kelas: string,
  tahun?: string,
  semester?: string
): ClassConnectedTeachersReport {
  const normKelas = normalizeKelas(kelas);
  const targetKelasKey = normalizeKelasKey(normKelas);

  const { totalSiswaByKelasKey, statusObjByCell, gradedByCell } = buildPeriodGradeIndexes(
    madrasahId,
    tahun,
    semester
  );
  const totalSiswa = totalSiswaByKelasKey.get(targetKelasKey) ?? 0;

  const mapelList = getMapelList(madrasahId);
  const allUsers = getAllUsers(madrasahId);
  const userById = new Map<string, User>();
  for (const u of allUsers) {
    userById.set(u.id, u);
  }

  const classAssignments = getTeacherAssignments(madrasahId).filter(
    (a) => normalizeKelasKey(a.kelas) === targetKelasKey
  );

  // Kelompokkan penugasan kelas ini per kode_mapel (case-insensitive)
  const assignsByMapel = new Map<string, TeacherAssignment[]>();
  for (const a of classAssignments) {
    const mLower = a.kode_mapel.toLowerCase();
    const arr = assignsByMapel.get(mLower) || [];
    arr.push(a);
    assignsByMapel.set(mLower, arr);
  }

  const uniqueTeachersMap = new Map<
    string,
    { guru_id: string; guru_nama: string; no_wa?: string; email?: string; mapelSet: Set<string> }
  >();

  let mapelTerhubung = 0;

  const items: ClassMapelTeacherStatus[] = mapelList.map((m) => {
    const mLower = m.kode_mapel.toLowerCase();
    const matchedAssigns = assignsByMapel.get(mLower) || [];

    const seenGuru = new Set<string>();
    const teachers: ClassMapelTeacherStatus["teachers"] = [];

    for (const a of matchedAssigns) {
      if (seenGuru.has(a.guru_id)) continue;
      seenGuru.add(a.guru_id);
      const user = userById.get(a.guru_id);
      const guruNama = user?.nama_user || a.guru_nama;

      teachers.push({
        guru_id: a.guru_id,
        guru_nama: guruNama,
        username: user?.username,
        no_wa: user?.no_wa,
        email: user?.email,
      });

      let ut = uniqueTeachersMap.get(a.guru_id);
      if (!ut) {
        ut = {
          guru_id: a.guru_id,
          guru_nama: guruNama,
          no_wa: user?.no_wa,
          email: user?.email,
          mapelSet: new Set<string>(),
        };
        uniqueTeachersMap.set(a.guru_id, ut);
      }
      ut.mapelSet.add(m.nama_mapel);
    }

    const isConnected = teachers.length > 0;
    if (isConnected) mapelTerhubung++;

    const cellKey = `${targetKelasKey}::${mLower}`;
    const stat = statusObjByCell.get(cellKey);
    const isSent = Boolean(stat?.is_sent);
    const siswaTernilai = gradedByCell.get(cellKey)?.size ?? 0;
    const percent = isSent
      ? 100
      : totalSiswa > 0
        ? Math.min(100, Math.round((siswaTernilai / totalSiswa) * 100))
        : 0;

    let status: ClassMapelTeacherStatus["status"];
    if (isSent) status = "terkirim";
    else if (totalSiswa > 0 && siswaTernilai >= totalSiswa) status = "lengkap";
    else if (siswaTernilai > 0) status = "sebagian";
    else status = "belum";

    return {
      kode_mapel: m.kode_mapel,
      nama_mapel: m.nama_mapel,
      kelompok: m.kelompok,
      teachers,
      is_connected: isConnected,
      siswa_ternilai: siswaTernilai,
      total_siswa: totalSiswa,
      percent,
      is_sent: isSent,
      tanggal_kirim: stat?.tanggal_kirim,
      status,
    };
  });

  const unique_teachers = Array.from(uniqueTeachersMap.values())
    .map((ut) => ({
      guru_id: ut.guru_id,
      guru_nama: ut.guru_nama,
      no_wa: ut.no_wa,
      email: ut.email,
      mapel_list: Array.from(ut.mapelSet),
    }))
    .sort((a, b) => a.guru_nama.localeCompare(b.guru_nama, "id"));

  return {
    kelas: normKelas,
    total_mapel: mapelList.length,
    mapel_terhubung: mapelTerhubung,
    mapel_belum_terhubung: mapelList.length - mapelTerhubung,
    unique_teachers,
    items,
  };
}

// =====================================================================
// 15. PENGATURAN INTEGRASI API KE SI-NUSA.COM & OUTBOUND SYNC LOGS
// =====================================================================
export const DEFAULT_SINUSA_CONFIG: ApiIntegrationConfig = {
  id: "sinusa-portal-integration",
  madrasah_id: "all",
  target_name: "SI-NUSA Portal (Pusat)",
  endpoint_url: "https://si-nusa.com/api/v1/sync-grades",
  secret_token: "",
  is_active: true,
  auto_sync_on_send: false,
};

export function getIntegrationConfig(madrasahId: MadrasahId = "mts"): ApiIntegrationConfig {
  const keys = getStorageKeys(madrasahId);
  if (hasStoreKey(keys.INTEGRATION)) {
    return getStoreData<ApiIntegrationConfig>(keys.INTEGRATION, {
      ...DEFAULT_SINUSA_CONFIG,
      id: `sinusa-portal-${madrasahId}`,
      madrasah_id: madrasahId,
    });
  }
  if (hasStoreKey(LEGACY_INTEGRATION_KEY)) {
    const legacy = getStoreData<ApiIntegrationConfig>(LEGACY_INTEGRATION_KEY, DEFAULT_SINUSA_CONFIG);
    return {
      ...legacy,
      madrasah_id: madrasahId,
    };
  }
  return {
    ...DEFAULT_SINUSA_CONFIG,
    id: `sinusa-portal-${madrasahId}`,
    madrasah_id: madrasahId,
  };
}

export function saveIntegrationConfig(
  madrasahId: MadrasahId = "mts",
  cfg: Partial<ApiIntegrationConfig>
): ApiIntegrationConfig {
  const current = getIntegrationConfig(madrasahId);
  const updated: ApiIntegrationConfig = {
    ...current,
    ...cfg,
    madrasah_id: madrasahId,
    updated_at: new Date().toISOString(),
  };

  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.INTEGRATION, updated);
  syncD1("PUT", "/api/api-integrations", updated);

  return updated;
}

export function getSyncLogs(madrasahId: MadrasahId): SyncLogItem[] {
  const keys = getStorageKeys(madrasahId);
  if (hasStoreKey(keys.SYNC_LOGS) || getStoreData<boolean>(keys.SYNC_LOGS_SEEDED, false)) {
    return getStoreData<SyncLogItem[]>(keys.SYNC_LOGS, []);
  }
  setStoreData(keys.SYNC_LOGS, []);
  setStoreData(keys.SYNC_LOGS_SEEDED, true);
  return [];
}

export function appendSyncLogs(madrasahId: MadrasahId, newLogs: SyncLogItem[]): SyncLogItem[] {
  const keys = getStorageKeys(madrasahId);
  const current = getStoreData<SyncLogItem[]>(keys.SYNC_LOGS, []);
  const updated = [...newLogs, ...current].slice(0, 150);
  setStoreData(keys.SYNC_LOGS, updated);
  setStoreData(keys.SYNC_LOGS_SEEDED, true);
  if (newLogs.length > 0) {
    syncD1("POST", "/api/sync-logs", { madrasah_id: madrasahId, items: newLogs });
  }
  return updated;
}

export function recordSyncLog(madrasahId: MadrasahId, log: Omit<SyncLogItem, "id">): SyncLogItem {
  const keys = getStorageKeys(madrasahId);
  const newLog: SyncLogItem = {
    ...log,
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  };

  const current = getStoreData<SyncLogItem[]>(keys.SYNC_LOGS, []);
  const updated = [newLog, ...current].slice(0, 150);
  setStoreData(keys.SYNC_LOGS, updated);
  setStoreData(keys.SYNC_LOGS_SEEDED, true);
  syncD1("POST", "/api/sync-logs", newLog);

  return newLog;
}

export function clearSyncLogs(madrasahId: MadrasahId): void {
  const keys = getStorageKeys(madrasahId);
  setStoreData(keys.SYNC_LOGS, []);
  setStoreData(keys.SYNC_LOGS_SEEDED, true);
  syncD1("DELETE", "/api/sync-logs", { madrasah_id: madrasahId, clear_all: true });
}

// Builder Payload JSON Si-Nusa sesuai Format Resmi Kebutuhan
// HANYA mengirim nilai nyata yang sudah diinput — TIDAK PERNAH memalsukan nilai fallback 75/78!
export function buildSiNusaPayloads(
  madrasahId: MadrasahId,
  tahun?: string,
  semester?: string,
  filterKelas?: string,
  filterNis?: string
): SiNusaStudentPayload[] {
  const curPeriod = getActivePeriod(madrasahId);
  const activeTahun = tahun || curPeriod.tahun;
  const activeSem = semester || curPeriod.semester;

  const keys = getStorageKeys(madrasahId);
  const siswaList = getAllSiswa(madrasahId);
  const mapelList = getMapelList(madrasahId);
  const allNilai = getStoreData<NilaiMapelItem[]>(keys.NILAI, []);

  let targetStudents = siswaList;
  if (filterKelas && filterKelas !== "all") {
    targetStudents = targetStudents.filter((s) => isSameKelas(s.kelas, filterKelas));
  }
  if (filterNis) {
    targetStudents = targetStudents.filter((s) => s.nis === filterNis);
  }

  const nilaiMap = new Map<string, NilaiMapelItem>();
  for (const n of allNilai) {
    if (n.tahun_ajaran === activeTahun && n.semester === activeSem) {
      nilaiMap.set(`${n.nis}::${n.kode_mapel.toLowerCase()}`, n);
    }
  }

  const payloads: SiNusaStudentPayload[] = [];

  for (const student of targetStudents) {
    const grades: SiNusaGradeItem[] = [];

    for (const mapel of mapelList) {
      const rec = nilaiMap.get(`${student.nis}::${mapel.kode_mapel.toLowerCase()}`);
      if (!rec) continue;

      const kkm = mapel.kkm || getStandardKKM(mapel.kode_mapel, mapel.nama_mapel);
      const calc = calculateNilaiMapel(rec, undefined, { kkm, useOlahan: true });
      const na = rec.nilai_akhir && rec.nilai_akhir > 0 ? Math.round(rec.nilai_akhir) : calc.nilaiAkhirOlahan;
      if (!calc.hasScore && na <= 0) continue;

      const scoreKnowledge = calc.sts > 0 ? Math.round(calc.sts) : calc.rataHarianMurni > 0 ? calc.rataHarianMurni : na;
      const scoreSkill = calc.sas > 0 ? Math.round(calc.sas) : na;
      const pred = rec.predikat || calc.predikat || calculatePredikat(na);

      const deskripsiList = [
        rec.materi_1,
        rec.materi_2,
        rec.materi_3,
        rec.materi_4,
        rec.materi_5,
        rec.materi_6,
      ]
        .filter(Boolean)
        .join("; ");
      const description =
        rec.catatan_mapel ||
        (deskripsiList
          ? `Menunjukkan penguasaan pada materi: ${deskripsiList}`
          : `Capaian pembelajaran ${mapel.nama_mapel}.`);

      grades.push({
        subject_code: mapel.kode_mapel,
        subject_name: mapel.nama_mapel,
        score_knowledge: scoreKnowledge,
        score_skill: scoreSkill,
        predicate: pred,
        description,
      });
    }

    if (grades.length > 0) {
      payloads.push({
        academic_year: activeTahun,
        semester: activeSem,
        student: {
          nisn: student.nisn || student.nis,
          nis: student.nis,
          name: student.nama_siswa,
          class_name: normalizeKelasName(student.kelas),
        },
        grades,
      });
    }
  }

  return payloads;
}

// =====================================================================
// 16. BACKUP & RESTORE JSON PER MADRASAH
// =====================================================================
export interface MadrasahBackupPayload {
  version: number;
  madrasah_id: MadrasahId;
  exported_at: string;
  data: Record<string, unknown>;
}

export function exportMadrasahBackup(madrasahId: MadrasahId): MadrasahBackupPayload {
  const keys = getStorageKeys(madrasahId);
  const data: Record<string, unknown> = {
    config: getSchoolConfig(madrasahId),
    periods: getAcademicPeriods(madrasahId),
    users: getAllUsers(madrasahId),
    siswa: getAllSiswa(madrasahId),
    mapel: getMapelList(madrasahId),
    ekskul: getEkskulList(madrasahId),
    assignments: getTeacherAssignments(madrasahId),
    homerooms: getHomeroomAssignments(madrasahId),
    bobot: getStoreData<BobotNilai[]>(keys.BOBOT, []),
    status_kirim: getStoreData<StatusKirimNilai[]>(keys.STATUS_KIRIM, []),
    nilai: getStoreData<NilaiMapelItem[]>(keys.NILAI, []),
    nilai_ekskul: getStoreData<NilaiEkskulItem[]>(keys.NILAI_EKSKUL, []),
    rapor_wali: getStoreData<RaporWaliItem[]>(keys.RAPOR_WALI, []),
    p5ra: getStoreData<NilaiP5RAItem[]>(keys.P5RA, []),
    kktp: getAllKKTPConfigs(madrasahId),
    integration: getIntegrationConfig(madrasahId),
  };

  return {
    version: 1,
    madrasah_id: madrasahId,
    exported_at: new Date().toISOString(),
    data,
  };
}

export function importMadrasahBackup(
  madrasahId: MadrasahId,
  backup: unknown
): { success: boolean; message: string } {
  if (!backup || typeof backup !== "object") {
    return { success: false, message: "Format file backup tidak valid!" };
  }
  const b = backup as Partial<MadrasahBackupPayload>;
  if (b.madrasah_id && b.madrasah_id !== madrasahId) {
    return {
      success: false,
      message: `File backup ini untuk lembaga "${b.madrasah_id.toUpperCase()}", bukan "${madrasahId.toUpperCase()}"!`,
    };
  }
  if (!b.data || typeof b.data !== "object") {
    return { success: false, message: "Konten data backup tidak ditemukan!" };
  }

  const keys = getStorageKeys(madrasahId);
  const d = b.data as Record<string, unknown>;

  if (d.config) setStoreData(keys.CONFIG, d.config);
  if (Array.isArray(d.periods)) setStoreData(keys.PERIODS, d.periods);
  if (Array.isArray(d.users)) setStoreData(keys.USERS, d.users);
  if (Array.isArray(d.siswa)) setStoreData(keys.SISWA, d.siswa);
  if (Array.isArray(d.mapel)) setStoreData(keys.MAPEL, d.mapel);
  if (Array.isArray(d.ekskul)) setStoreData(keys.EKSKUL, d.ekskul);
  if (Array.isArray(d.assignments)) setStoreData(keys.ASSIGNMENTS, d.assignments);
  if (Array.isArray(d.homerooms)) setStoreData(keys.HOMEROOMS, d.homerooms);
  if (Array.isArray(d.bobot)) setStoreData(keys.BOBOT, d.bobot);
  if (Array.isArray(d.status_kirim)) setStoreData(keys.STATUS_KIRIM, d.status_kirim);
  if (Array.isArray(d.nilai)) setStoreData(keys.NILAI, d.nilai);
  if (Array.isArray(d.nilai_ekskul)) setStoreData(keys.NILAI_EKSKUL, d.nilai_ekskul);
  if (Array.isArray(d.rapor_wali)) setStoreData(keys.RAPOR_WALI, d.rapor_wali);
  if (Array.isArray(d.p5ra)) setStoreData(keys.P5RA, d.p5ra);
  if (Array.isArray(d.kktp)) setStoreData(keys.KKTP, d.kktp);
  if (d.integration) setStoreData(keys.INTEGRATION, d.integration);

  invalidateQueryCache(madrasahId);
  d1ConfirmedNilaiByMadrasah.delete(madrasahId);
  d1ConfirmedWaliByMadrasah.delete(madrasahId);
  d1PendingUnsyncedNilaiByMadrasah.delete(madrasahId);
  d1PendingUnsyncedWaliByMadrasah.delete(madrasahId);
  syncD1("POST", "/api/bootstrap", {
    madrasah_id: madrasahId,
    mode: "replace",
    config: d.config,
    periods: d.periods,
    users: d.users,
    siswa: d.siswa,
    mapel: d.mapel,
    ekskul: d.ekskul,
    assignments: d.assignments,
    homerooms: d.homerooms,
    bobot: d.bobot,
    status_kirim: d.status_kirim,
    nilai: d.nilai,
    nilai_ekskul: d.nilai_ekskul,
    rapor_wali: d.rapor_wali,
    p5ra: d.p5ra,
    kktp: d.kktp,
  });
  if (d.integration) {
    syncD1("PUT", "/api/api-integrations", d.integration);
  }
  return { success: true, message: `Backup data ${madrasahId.toUpperCase()} berhasil dipulihkan!` };
}

// =====================================================================
// 17. PENGELOLAAN KKTP (SELARAS STANDAR KKM 75 / 80 KMA 1503)
// =====================================================================
export function getDefaultKKTPConfig(
  madrasahId: MadrasahId,
  kode_mapel: string,
  kelas: string,
  tahun: string,
  semester: string,
  nama_mapel?: string
): KKTPConfig {
  const mapelTitle = nama_mapel || kode_mapel;
  const normKelas = normalizeKelas(kelas);
  const mapelObj = getMapelList(madrasahId).find(
    (m) => m.kode_mapel.toLowerCase() === kode_mapel.toLowerCase()
  );
  // Satu sumber KKM: warisi mapel.kkm bila ada dan valid (>= 60), lalu fallback ke standar KMA 1503 (75/80)
  const rawMapelKkm = mapelObj?.kkm && mapelObj.kkm >= 60 ? mapelObj.kkm : undefined;
  const stdKkm = rawMapelKkm ?? getStandardKKM(kode_mapel, nama_mapel || mapelObj?.nama_mapel);

  return {
    id: `kktp-${madrasahId}-${kode_mapel}-${normKelas}-${tahun.replace("/", "-")}-${semester}`,
    madrasah_id: madrasahId,
    kode_mapel,
    nama_mapel: mapelTitle,
    kelas: normKelas,
    tahun,
    semester,
    tujuan_pembelajaran: `Peserta didik mampu memahami konsep esensial, menganalisis struktur materi, serta mengaplikasikan pemahaman capaian pembelajaran ${mapelTitle} dalam konteks nyata dan pemecahan masalah.`,
    pendekatan: "interval",
    kriteria_list: [
      { id: "k-1", deskripsi: "Mampu menjelaskan konsep dasar dan fakta penting materi." },
      { id: "k-2", deskripsi: "Mampu mengidentifikasi hubungan sebab-akibat atau kaidah pembelajaran." },
      { id: "k-3", deskripsi: "Mampu menyelesaikan persoalan/studi kasus kontekstual secara mandiri." },
      { id: "k-4", deskripsi: "Mampu mengomunikasikan dan menyimpulkan hasil telaah materi dengan runtut." },
    ],
    min_kriteria_tuntas: 3,
    rubrik_level_min: "Cakap",
    rubrik_items: [
      {
        id: "r-1",
        aspek: "Pemahaman Konsep & Teori",
        baru_berkembang: "Belum mampu menjelaskan konsep esensial materi.",
        layak: "Mampu menjelaskan konsep dasar dengan arahan dan bimbingan guru.",
        cakap: "Mampu menjelaskan konsep esensial secara mandiri dengan tepat.",
        mahir: "Mampu menguraikan konsep secara mendalam dan mengaitkan dengan materi lain.",
      },
      {
        id: "r-2",
        aspek: "Penerapan & Pemecahan Masalah",
        baru_berkembang: "Kesulitan menerapkan kaidah/rumus pada latihan soal.",
        layak: "Mampu menyelesaikan soal terstruktur standar.",
        cakap: "Mampu menganalisis dan menyelesaikan masalah studi kasus mandiri.",
        mahir: "Mampu menciptakan solusi inovatif dan berpikir kritis tingkat tinggi (HOTS).",
      },
      {
        id: "r-3",
        aspek: "Komunikasi & Sikap Ilmiah",
        baru_berkembang: "Kurang percaya diri dalam menyampaikan pendapat atau karya.",
        layak: "Cukup aktif menyampaikan hasil kerja kelompok.",
        cakap: "Aktif, santun, dan sistematis dalam mempresentasikan hasil pemikiran.",
        mahir: "Mampu memimpin diskusi, memberi sanggahan ilmiah, dan solutif.",
      },
    ],
    interval_items: [
      {
        min: 0,
        max: 40,
        kategori: "Remedial Total",
        keterangan: "0% – 40%: Belum mencapai ketuntasan",
        tindak_lanjut: "Perlu bimbingan intensif dan remedial di seluruh bagian materi.",
      },
      {
        min: 41,
        max: stdKkm - 1,
        kategori: "Remedial Sebagian",
        keterangan: `41% – ${stdKkm - 1}%: Belum mencapai ketuntasan sebagian`,
        tindak_lanjut: "Perlu bimbingan remedial khusus pada bagian/indikator materi tertentu.",
      },
      {
        min: stdKkm,
        max: 89,
        kategori: "Tuntas",
        keterangan: `${stdKkm}% – 89%: Telah mencapai KKTP`,
        tindak_lanjut: "Tuntas, tidak perlu remedial; dipersiapkan untuk asesmen lanjutan.",
      },
      {
        min: 90,
        max: 100,
        kategori: "Pengayaan",
        keterangan: "90% – 100%: Melampaui KKTP",
        tindak_lanjut: "Diberikan program pengayaan, penugasan eksplorasi mandiri, atau tutor sebaya.",
      },
    ],
    nilai_tuntas_minimal: stdKkm,
    catatan_refleksi: "Sebagian besar siswa telah mencapai ketuntasan KKTP. Kegiatan remedial dipusatkan pada penguatan literasi konsep.",
    updated_at: new Date().toISOString(),
  };
}

export function getAllKKTPConfigs(madrasahId: MadrasahId): KKTPConfig[] {
  const keys = getStorageKeys(madrasahId);
  return getStoreData<KKTPConfig[]>(keys.KKTP, []);
}

export function getKKTPConfig(
  madrasahId: MadrasahId,
  kode_mapel: string,
  kelas: string,
  tahun: string,
  semester: string,
  nama_mapel?: string
): KKTPConfig {
  const all = getAllKKTPConfigs(madrasahId);
  const found = all.find(
    (c) =>
      c.kode_mapel.toLowerCase() === kode_mapel.toLowerCase() &&
      isSameKelas(c.kelas, kelas) &&
      c.tahun === tahun &&
      c.semester === semester
  );
  if (found) return found;
  return getDefaultKKTPConfig(madrasahId, kode_mapel, kelas, tahun, semester, nama_mapel);
}

export function saveKKTPConfig(madrasahId: MadrasahId, config: KKTPConfig): void {
  const keys = getStorageKeys(madrasahId);
  const all = getAllKKTPConfigs(madrasahId);
  const normKelas = normalizeKelas(config.kelas);
  const idx = all.findIndex(
    (c) =>
      c.kode_mapel.toLowerCase() === config.kode_mapel.toLowerCase() &&
      isSameKelas(c.kelas, normKelas) &&
      c.tahun === config.tahun &&
      c.semester === config.semester
  );

  const updatedConfig: KKTPConfig = {
    ...config,
    kelas: normKelas,
    updated_at: new Date().toISOString(),
  };

  if (idx >= 0) {
    all[idx] = updatedConfig;
  } else {
    all.push(updatedConfig);
  }

  setStoreData(keys.KKTP, all);
  invalidateQueryCache(madrasahId);
  syncD1("POST", "/api/kktp", updatedConfig);
}

export function evaluateStudentKKTP(
  score: number,
  config?: KKTPConfig
): StudentKKTPEvaluation {
  return evaluateKKTPScore(score, config);
}

/**
 * Ambil peta NIS/NISN -> ID Siswa RDM terenkripsi dari data siswa madrasah (hasil hidrasi D1).
 */
export function getRdmIdMapByMadrasah(madrasahId: MadrasahId): Record<string, string> {
  const map: Record<string, string> = {};
  const siswaList = getAllSiswa(madrasahId);
  for (const s of siswaList) {
    const idVal = (s.rdm_id || "").trim();
    if (!idVal) continue;
    const nis = (s.nis || "").trim();
    const nisn = (s.nisn || "").trim();
    if (nis) map[nis] = idVal;
    if (nisn) map[nisn] = idVal;
  }
  return map;
}

/**
 * Simpan token ID Siswa RDM ke memoryStore + Cloudflare D1 (/api/rdm-ids) secara aman & idempoten.
 * Hanya mengirim entri yang benar-benar baru / berubah.
 */
export function saveRdmIdsToServer(
  madrasahId: MadrasahId,
  entries: Record<string, string>
): Promise<D1SyncResult> {
  const keys = getStorageKeys(madrasahId);
  const siswaList = getAllSiswa(madrasahId);
  const changed: Record<string, string> = {};
  const matchedInputKeys = new Set<string>();
  let mutated = false;

  const updated = siswaList.map((s) => {
    const nis = (s.nis || "").trim();
    const nisn = (s.nisn || "").trim();
    if (nis && entries[nis]) matchedInputKeys.add(nis);
    if (nisn && entries[nisn]) matchedInputKeys.add(nisn);
    const nextId = (entries[nis] || entries[nisn] || "").trim();
    if (nextId && nextId !== (s.rdm_id || "").trim()) {
      mutated = true;
      // Kirim 1 kunci per siswa (NIS prioritas, fallback NISN) agar payload ringkas
      const primaryKey = nis || nisn;
      if (primaryKey) changed[primaryKey] = nextId;
      return { ...s, rdm_id: nextId };
    }
    return s;
  });

  if (mutated) {
    setStoreData(keys.SISWA, updated);
    invalidateQueryCache(madrasahId);
  }

  // Sertakan kunci yang belum ada di cache lokal agar server tetap bisa mencocokkan bila baru disinkronkan
  for (const [k, v] of Object.entries(entries)) {
    const ck = k.trim();
    const cv = v.trim();
    if (ck && cv && !matchedInputKeys.has(ck) && !changed[ck]) {
      changed[ck] = cv;
    }
  }

  if (Object.keys(changed).length === 0) {
    return Promise.resolve({ ok: true, skipped: true });
  }

  return syncD1("POST", "/api/rdm-ids", {
    madrasah_id: madrasahId,
    entries: changed,
  });
}
