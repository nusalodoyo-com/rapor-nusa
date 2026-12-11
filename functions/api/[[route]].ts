// =====================================================================
// CLOUDFLARE PAGES FUNCTIONS CATCH-ALL API ROUTER (/api/*)
// Backend REST D1 untuk Rapor Madrasah (MTs & MA) — 100% Prepared Statements
// =====================================================================

// Lightweight local Cloudflare D1 & PagesFunction interfaces
// (Self-contained without @cloudflare/workers-types so Next.js tsc --noEmit passes)
export interface D1Meta {
  duration?: number;
  changes?: number;
  last_row_id?: number;
  rows_read?: number;
  rows_written?: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  error?: string;
  meta: D1Meta;
}

export interface D1ExecResult {
  count: number;
  duration: number;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  raw<T = unknown[]>(): Promise<T[]>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  dump(): Promise<ArrayBuffer>;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<D1ExecResult>;
}

export interface Env {
  DB: D1Database;
}

export interface EventContext<
  EnvType = Env,
  P extends string = string,
  Data = Record<string, unknown>,
> {
  request: Request;
  functionPath: string;
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
  next(input?: Request | string, init?: RequestInit): Promise<Response>;
  env: EnvType;
  params: Record<P, string | string[]>;
  data: Data;
}

export type PagesFunction<
  EnvType = Env,
  P extends string = string,
  Data = Record<string, unknown>,
> = (context: EventContext<EnvType, P, Data>) => Response | Promise<Response>;

type MadrasahId = "mts" | "ma";
type AnyRecord = Record<string, unknown>;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

function jsonResponse(
  payload: Record<string, unknown>,
  status: number = 200
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: CORS_HEADERS,
  });
}

function ok(data?: unknown, message?: string, extra?: AnyRecord): Response {
  return jsonResponse({ success: true, data, ...(message ? { message } : {}), ...extra }, 200);
}

function fail(message: string, status: number = 400, extra?: AnyRecord): Response {
  return jsonResponse({ success: false, message, ...extra }, status);
}

function asStr(v: unknown, fallback = ""): string {
  if (v === null || v === undefined) return fallback;
  return String(v);
}

function asNullableStr(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v);
  return s === "" ? null : s;
}

function asNum(v: unknown, fallback = 0): number {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function asNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function asBoolInt(v: unknown, defaultVal = 0): number {
  if (v === null || v === undefined) return defaultVal;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v !== 0 ? 1 : 0;
  const s = String(v).trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes" ? 1 : 0;
}

function toBool(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return s === "1" || s === "true" || s === "yes";
  }
  return false;
}

function parseJsonSafe<T>(v: unknown, fallback: T): T {
  if (v === null || v === undefined || v === "") return fallback;
  if (typeof v !== "string") return v as T;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

function stringifyJsonSafe(v: unknown, fallback = "[]"): string {
  if (v === null || v === undefined) return fallback;
  if (typeof v === "string") return v;
  try {
    return JSON.stringify(v);
  } catch {
    return fallback;
  }
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

function normalizeUsername(v: unknown): string {
  return asStr(v).trim().replace(/^@+/, "").trim().toLowerCase();
}

function normalizeKelas(kelas: string): string {
  let clean = (kelas || "").trim().replace(/\s+/g, " ").toUpperCase();
  clean = clean.replace(/^10[.\-_\s]?([A-Z0-9]+)$/, "X-$1");
  clean = clean.replace(/^11[.\-_\s]?([A-Z0-9]+)$/, "XI-$1");
  clean = clean.replace(/^12[.\-_\s]?([A-Z0-9]+)$/, "XII-$1");
  return clean;
}

function getTingkatFromKelas(kelas: string): number {
  const clean = normalizeKelas(kelas);
  const match = clean.match(/^(XII|XI|X|VIII|VII|IX|12|11|10|9|8|7)(?:$|[\s\-_.]|[A-Z])/);
  if (!match) return 7;
  const map: Record<string, number> = {
    VII: 7, "7": 7,
    VIII: 8, "8": 8,
    IX: 9, "9": 9,
    X: 10, "10": 10,
    XI: 11, "11": 11,
    XII: 12, "12": 12,
  };
  return map[match[1]] ?? 7;
}

function isValidMadrasahId(mid: string | null): mid is MadrasahId {
  return mid === "mts" || mid === "ma";
}

function requireMadrasahId(url: URL, body?: AnyRecord | null): MadrasahId | null {
  const q = url.searchParams.get("madrasah_id");
  const b = body && typeof body.madrasah_id === "string" ? body.madrasah_id : null;
  const candidate = (q || b || "").trim().toLowerCase();
  return isValidMadrasahId(candidate) ? candidate : null;
}

async function readJsonBody(request: Request): Promise<AnyRecord> {
  try {
    const text = await request.text();
    if (!text.trim()) return {};
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return { items: parsed };
    return (parsed && typeof parsed === "object" ? parsed : {}) as AnyRecord;
  } catch {
    return {};
  }
}

async function runBatchChunked(
  db: D1Database,
  statements: D1PreparedStatement[],
  chunkSize: number = 80
): Promise<void> {
  for (let i = 0; i < statements.length; i += chunkSize) {
    const slice = statements.slice(i, i + chunkSize);
    if (slice.length > 0) {
      await db.batch(slice);
    }
  }
}

// =====================================================================
// ROW MAPPERS (D1 SQLite Row <-> Frontend JSON Contract)
// =====================================================================

function mapSchoolConfigRow(row: AnyRecord) {
  return {
    id: asStr(row.id) as MadrasahId,
    nama_yayasan: asStr(row.nama_yayasan),
    nomor_sk: asStr(row.nomor_sk ?? row.nomor_sk_kemenkumham),
    nama_madrasah: asStr(row.nama_madrasah),
    jenjang: (asStr(row.jenjang, "MTs") === "MA" ? "MA" : "MTs") as "MTs" | "MA",
    nsm: asStr(row.nsm),
    npsn: asStr(row.npsn),
    akreditasi: asStr(row.akreditasi, "A"),
    alamat: asStr(row.alamat),
    desa: asStr(row.desa, "Kedungbunder"),
    kecamatan: asStr(row.kecamatan, "Sutojayan"),
    kabupaten: asStr(row.kabupaten, "Blitar"),
    provinsi: asStr(row.provinsi, "Jawa Timur"),
    kepala_madrasah: asStr(row.kepala_madrasah),
    nip_kepala: asStr(row.nip_kepala, "-"),
    kota_tanggal: asStr(row.kota_tanggal, "Blitar"),
    tanggal_rapor: asStr(row.tanggal_rapor),
    tahun_ajaran_aktif: asStr(row.tahun_ajaran_aktif, "2026/2027"),
    semester_aktif: (asStr(row.semester_aktif, "1") === "2" ? "2" : "1") as "1" | "2",
    logo_url: row.logo_url ? asStr(row.logo_url) : undefined,
    stempel_url: row.stempel_url ? asStr(row.stempel_url) : undefined,
    ttd_kamad_url: row.ttd_kamad_url ? asStr(row.ttd_kamad_url) : undefined,
    email: row.email ? asStr(row.email) : undefined,
    telp: row.telp ? asStr(row.telp) : row.telepon ? asStr(row.telepon) : undefined,
    website: row.website ? asStr(row.website) : undefined,
  };
}

function mapProfileRow(row: AnyRecord) {
  const rawUsername = asStr(row.username);
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    username: normalizeUsername(rawUsername) || rawUsername.trim(),
    password: row.password !== undefined && row.password !== null ? asStr(row.password) : undefined,
    nama_user: asStr(row.nama_user ?? row.nama_lengkap),
    nip: asStr(row.nip, "-"),
    jenis_kelamin: (asStr(row.jenis_kelamin) === "P" ? "P" : "L") as "L" | "P",
    role: asStr(row.role, "guru"),
    kelas_diampu: asStr(row.kelas_diampu, "-"),
    ttd_url: row.ttd_url ? asStr(row.ttd_url) : undefined,
    is_super_admin: toBool(row.is_super_admin),
    gelar_depan: row.gelar_depan ? asStr(row.gelar_depan) : undefined,
    gelar_belakang: row.gelar_belakang ? asStr(row.gelar_belakang) : undefined,
    tempat_lahir: row.tempat_lahir ? asStr(row.tempat_lahir) : undefined,
    tanggal_lahir: row.tanggal_lahir ? asStr(row.tanggal_lahir) : undefined,
    alamat: row.alamat ? asStr(row.alamat) : undefined,
    no_wa: row.no_wa ? asStr(row.no_wa) : undefined,
    email: row.email ? asStr(row.email) : undefined,
  };
}

function mapSiswaRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    nis: asStr(row.nis),
    nisn: asStr(row.nisn),
    nama_siswa: asStr(row.nama_siswa ?? row.nama_lengkap),
    kelas: asStr(row.kelas),
    jenis_kelamin: (asStr(row.jenis_kelamin, "L") === "P" ? "P" : "L") as "L" | "P",
    tempat_lahir: row.tempat_lahir ? asStr(row.tempat_lahir) : undefined,
    tanggal_lahir: row.tanggal_lahir ? asStr(row.tanggal_lahir) : undefined,
    nama_ortu: row.nama_ortu ? asStr(row.nama_ortu) : undefined,
    alamat: row.alamat ? asStr(row.alamat) : undefined,
  };
}

function mapSubjectRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    kode_mapel: asStr(row.kode_mapel),
    nama_mapel: asStr(row.nama_mapel),
    kelompok: (asStr(row.kelompok, "B") as "A" | "B" | "C"),
    kkm: asNum(row.kkm, 75),
    fase: (asStr(row.fase, "D") as "D" | "E" | "F"),
    urutan: asNum(row.urutan, 1),
  };
}

function mapAssignmentRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    guru_id: asStr(row.guru_id),
    guru_nama: asStr(row.guru_nama),
    kode_mapel: asStr(row.kode_mapel),
    nama_mapel: asStr(row.nama_mapel),
    kelas: asStr(row.kelas),
  };
}

function mapHomeroomRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    kelas: asStr(row.nama_kelas ?? row.kelas),
    wali_guru_id: asStr(row.wali_kelas_id ?? row.wali_guru_id),
    wali_guru_nama: asStr(row.wali_guru_nama),
  };
}

function mapBobotRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    guru_id: asStr(row.guru_id),
    kode_mapel: asStr(row.kode_mapel),
    kelas: asStr(row.kelas),
    tahun_ajaran: asStr(row.tahun_ajaran),
    semester: asStr(row.semester),
    bobot_formatif: asNum(row.bobot_formatif, 50),
    bobot_sts: asNum(row.bobot_sts, 25),
    bobot_sas: asNum(row.bobot_sas, 25),
  };
}

function mapStatusKirimRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    kode_mapel: asStr(row.kode_mapel),
    kelas: asStr(row.kelas),
    tahun_ajaran: asStr(row.tahun_ajaran),
    semester: asStr(row.semester),
    is_sent: toBool(row.is_sent),
    tanggal_kirim: row.tanggal_kirim ? asStr(row.tanggal_kirim) : undefined,
    guru_pengampu: row.guru_pengampu ? asStr(row.guru_pengampu) : undefined,
  };
}

function mapUploadLockRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    kode_mapel: asStr(row.kode_mapel),
    kelas: asStr(row.kelas),
    tahun_ajaran: asStr(row.tahun_ajaran),
    semester: asStr(row.semester),
    is_locked: toBool(row.is_locked),
    updated_at: row.updated_at ? asStr(row.updated_at) : undefined,
  };
}

function mapKktpRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    kode_mapel: asStr(row.kode_mapel),
    nama_mapel: row.nama_mapel ? asStr(row.nama_mapel) : undefined,
    kelas: asStr(row.kelas),
    tahun: asStr(row.tahun),
    semester: asStr(row.semester),
    tujuan_pembelajaran: asStr(row.tujuan_pembelajaran),
    pendekatan: asStr(row.pendekatan, "interval"),
    kriteria_list: parseJsonSafe(row.kriteria_list, []),
    min_kriteria_tuntas: asNum(row.min_kriteria_tuntas, 3),
    rubrik_level_min: asStr(row.rubrik_level_min, "Cakap"),
    rubrik_items: parseJsonSafe(row.rubrik_items, []),
    interval_items: parseJsonSafe(row.interval_items, []),
    nilai_tuntas_minimal: asNum(row.nilai_tuntas_minimal, 75),
    catatan_refleksi: row.catatan_refleksi ? asStr(row.catatan_refleksi) : undefined,
    updated_at: row.updated_at ? asStr(row.updated_at) : undefined,
  };
}

function mapNilaiRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    tahun_ajaran: asStr(row.tahun_ajaran),
    semester: asStr(row.semester),
    nis: asStr(row.nis),
    nisn: row.nisn ? asStr(row.nisn) : undefined,
    nama_siswa: asStr(row.nama_siswa),
    kode_mapel: asStr(row.kode_mapel),
    materi_1: asStr(row.materi_1),
    nilai_harian_1: asNum(row.nilai_harian_1, 0),
    self_report_1: asStr(row.self_report_1),
    materi_2: asStr(row.materi_2),
    nilai_harian_2: asNum(row.nilai_harian_2, 0),
    self_report_2: asStr(row.self_report_2),
    materi_3: asStr(row.materi_3),
    nilai_harian_3: asNum(row.nilai_harian_3, 0),
    self_report_3: asStr(row.self_report_3),
    materi_4: asStr(row.materi_4),
    nilai_harian_4: asNum(row.nilai_harian_4, 0),
    self_report_4: asStr(row.self_report_4),
    materi_5: asStr(row.materi_5),
    nilai_harian_5: asNullableNum(row.nilai_harian_5),
    self_report_5: asStr(row.self_report_5),
    materi_6: asStr(row.materi_6),
    nilai_harian_6: asNullableNum(row.nilai_harian_6),
    self_report_6: asStr(row.self_report_6),
    rata_harian_murni: asNullableNum(row.rata_harian_murni) ?? undefined,
    rata_harian_olahan: asNullableNum(row.rata_harian_olahan) ?? undefined,
    nilai_uts: asNum(row.nilai_uts, 0),
    nilai_uts_olahan: asNullableNum(row.nilai_uts_olahan) ?? undefined,
    nilai_uas: asNum(row.nilai_uas, 0),
    nilai_uas_olahan: asNullableNum(row.nilai_uas_olahan) ?? undefined,
    nilai_akhir_murni: asNullableNum(row.nilai_akhir_murni) ?? undefined,
    nilai_akhir: asNullableNum(row.nilai_akhir) ?? undefined,
    nilai_olahan: asNullableNum(row.nilai_olahan) ?? undefined,
    is_manual_na: toBool(row.is_manual_na),
    predikat: row.predikat ? asStr(row.predikat) : undefined,
    catatan_mapel: asStr(row.catatan_mapel),
    is_manual_catatan: toBool(row.is_manual_catatan),
    sub_skills: row.sub_skills ? parseJsonSafe(row.sub_skills, undefined) : undefined,
  };
}

function mapEkskulRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    nama_ekskul: asStr(row.nama_ekskul),
    pembina: row.pembina ? asStr(row.pembina) : undefined,
  };
}

function mapNilaiEkskulRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    tahun_ajaran: asStr(row.tahun_ajaran),
    semester: asStr(row.semester),
    nis: asStr(row.nis),
    nama_siswa: asStr(row.nama_siswa),
    kelas: row.kelas ? asStr(row.kelas) : undefined,
    nama_ekskul: asStr(row.nama_ekskul),
    predikat: asStr(row.predikat, "Baik"),
    keterangan: asStr(row.keterangan),
    checked: row.checked !== undefined && row.checked !== null ? toBool(row.checked) : true,
  };
}

function mapRaporRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    tahun_ajaran: asStr(row.tahun_ajaran),
    semester: asStr(row.semester),
    nis: asStr(row.nis),
    nama_siswa: asStr(row.nama_siswa),
    kelas: row.kelas ? asStr(row.kelas) : undefined,
    sakit: asNum(row.sakit, 0),
    izin: asNum(row.izin, 0),
    tanpa_keterangan: asNum(row.tanpa_keterangan, 0),
    catatan_wali: asStr(row.catatan_wali),
    keputusan: asStr(row.keputusan, "-"),
  };
}

function mapP5raRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    tahun_ajaran: asStr(row.tahun_ajaran),
    semester: asStr(row.semester),
    nis: asStr(row.nis),
    nama_siswa: asStr(row.nama_siswa),
    kelas: row.kelas ? asStr(row.kelas) : undefined,
    tema: asStr(row.tema),
    dimensi: asStr(row.dimensi, "Cinta Ilmu"),
    predikat: asStr(row.predikat, "BSB"),
    deskripsi: asStr(row.deskripsi),
  };
}

function mapPeriodRow(row: AnyRecord) {
  const mid = asStr(row.madrasah_id);
  const rawId = asStr(row.id);
  const prefix = mid ? `${mid}::` : "";
  const id = prefix && rawId.startsWith(prefix) ? rawId.slice(prefix.length) : rawId;
  const tahun = asStr(row.tahun);
  const semester = (asStr(row.semester, "1") === "2" ? "2" : "1") as "1" | "2";
  return {
    id,
    tahun,
    semester,
    label: asStr(row.label, `${semester === "1" ? "Gasal" : "Genap"} ${tahun}`),
    is_active: toBool(row.is_active),
  };
}

function mapLoginLogRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    user_id: asStr(row.user_id),
    nama_user: asStr(row.nama_user),
    username: asStr(row.username),
    role: asStr(row.role),
    timestamp: asStr(row.timestamp ?? row.created_at),
    browser_device: asStr(row.browser_device),
    status: (asStr(row.status) === "failed" ? "failed" : "success") as "success" | "failed",
    ip_address: row.ip_address ? asStr(row.ip_address) : undefined,
  };
}

function mapSyncLogRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    integration_id: row.integration_id ? asStr(row.integration_id) : undefined,
    madrasah_id: asStr(row.madrasah_id) as MadrasahId,
    student_nisn: asStr(row.student_nisn),
    student_nis: asStr(row.student_nis),
    student_name: asStr(row.student_name),
    class_name: asStr(row.class_name),
    academic_year: asStr(row.academic_year),
    semester: asStr(row.semester),
    total_grades: asNum(row.total_grades, 0),
    status: asStr(row.status, "PENDING"),
    http_status: asNullableNum(row.http_status) ?? undefined,
    response_message: row.response_message ? asStr(row.response_message) : undefined,
    payload_snapshot: row.payload_snapshot ? parseJsonSafe(row.payload_snapshot, undefined) : undefined,
    created_at: asStr(row.created_at),
  };
}

function mapApiIntegrationRow(row: AnyRecord) {
  return {
    id: asStr(row.id),
    madrasah_id: asStr(row.madrasah_id, "all"),
    target_name: asStr(row.target_name, "SI-NUSA Portal"),
    endpoint_url: asStr(row.endpoint_url),
    secret_token: asStr(row.secret_token),
    is_active: toBool(row.is_active),
    auto_sync_on_send: toBool(row.auto_sync_on_send),
    created_at: row.created_at ? asStr(row.created_at) : undefined,
    updated_at: row.updated_at ? asStr(row.updated_at) : undefined,
  };
}

// =====================================================================
// STATEMENT BUILDERS (UPSERT PREPARED STATEMENTS)
// =====================================================================

function buildUpsertSiswaStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const id = asStr(item.id) || makeId(`siswa-${madrasahId}`);
  const nis = asStr(item.nis).trim();
  const nisn = asStr(item.nisn).trim();
  const nama = asStr(item.nama_siswa ?? item.nama_lengkap).trim();
  const kelas = normalizeKelas(asStr(item.kelas));
  const jk = asStr(item.jenis_kelamin, "L").toUpperCase() === "P" ? "P" : "L";
  return db
    .prepare(
      `INSERT INTO students (id, madrasah_id, nis, nisn, nama_siswa, kelas, jenis_kelamin, tempat_lahir, tanggal_lahir, nama_ortu, alamat, status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif', datetime('now'))
       ON CONFLICT(madrasah_id, nis) DO UPDATE SET
         nisn = excluded.nisn,
         nama_siswa = excluded.nama_siswa,
         kelas = excluded.kelas,
         jenis_kelamin = excluded.jenis_kelamin,
         tempat_lahir = excluded.tempat_lahir,
         tanggal_lahir = excluded.tanggal_lahir,
         nama_ortu = excluded.nama_ortu,
         alamat = excluded.alamat,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      nis,
      nisn,
      nama,
      kelas,
      jk,
      asNullableStr(item.tempat_lahir),
      asNullableStr(item.tanggal_lahir),
      asNullableStr(item.nama_ortu),
      asNullableStr(item.alamat)
    );
}

function buildUpsertProfileStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const id = asStr(item.id) || makeId(`usr-${madrasahId}`);
  const username = normalizeUsername(item.username);
  const nama = asStr(item.nama_user ?? item.nama_lengkap).trim();
  const password = asStr(item.password, "Lodoyo2026");
  const nip = asStr(item.nip, "-");
  const jk = asStr(item.jenis_kelamin, "L").toUpperCase() === "P" ? "P" : "L";
  const rawRole = asStr(item.role, "guru");
  const validRoles = new Set(["admin", "guru", "wali_kelas", "guru_walikelas", "guru_ekstra", "kamad"]);
  const role = validRoles.has(rawRole) ? rawRole : "guru";
  const kelasDiampu = asStr(item.kelas_diampu, "-");
  const isSuperAdmin = asBoolInt(item.is_super_admin, 0);
  return db
    .prepare(
      `INSERT INTO profiles (
         id, madrasah_id, username, password, nama_user, nip, jenis_kelamin, role,
         kelas_diampu, ttd_url, is_super_admin, gelar_depan, gelar_belakang,
         tempat_lahir, tanggal_lahir, alamat, no_wa, email, is_active, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))
       ON CONFLICT(madrasah_id, username) DO UPDATE SET
         password = COALESCE(NULLIF(excluded.password, ''), profiles.password),
         nama_user = excluded.nama_user,
         nip = excluded.nip,
         jenis_kelamin = excluded.jenis_kelamin,
         role = excluded.role,
         kelas_diampu = excluded.kelas_diampu,
         ttd_url = excluded.ttd_url,
         is_super_admin = excluded.is_super_admin,
         gelar_depan = excluded.gelar_depan,
         gelar_belakang = excluded.gelar_belakang,
         tempat_lahir = excluded.tempat_lahir,
         tanggal_lahir = excluded.tanggal_lahir,
         alamat = excluded.alamat,
         no_wa = excluded.no_wa,
         email = excluded.email,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      username,
      password,
      nama,
      nip,
      jk,
      role,
      kelasDiampu,
      asNullableStr(item.ttd_url),
      isSuperAdmin,
      asNullableStr(item.gelar_depan),
      asNullableStr(item.gelar_belakang),
      asNullableStr(item.tempat_lahir),
      asNullableStr(item.tanggal_lahir),
      asNullableStr(item.alamat),
      asNullableStr(item.no_wa),
      asNullableStr(item.email)
    );
}

function buildUpsertAssignmentStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const id = asStr(item.id) || makeId("assign");
  return db
    .prepare(
      `INSERT INTO teacher_assignments (id, madrasah_id, guru_id, guru_nama, kode_mapel, nama_mapel, kelas)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(madrasah_id, guru_id, kode_mapel, kelas) DO UPDATE SET
         guru_nama = excluded.guru_nama,
         nama_mapel = excluded.nama_mapel`
    )
    .bind(
      id,
      madrasahId,
      asStr(item.guru_id),
      asStr(item.guru_nama),
      asStr(item.kode_mapel).trim().toUpperCase(),
      asStr(item.nama_mapel),
      normalizeKelas(asStr(item.kelas))
    );
}

function buildUpsertHomeroomStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const kelas = normalizeKelas(asStr(item.kelas ?? item.nama_kelas));
  const id = asStr(item.id) || `cls-${madrasahId}-${kelas.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const tingkat = getTingkatFromKelas(kelas);
  const waliId = asNullableStr(item.wali_guru_id ?? item.wali_kelas_id);
  const waliNama = asStr(item.wali_guru_nama);
  return db
    .prepare(
      `INSERT INTO classes (id, madrasah_id, nama_kelas, tingkat, wali_kelas_id, wali_guru_nama)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(madrasah_id, nama_kelas) DO UPDATE SET
         tingkat = excluded.tingkat,
         wali_kelas_id = excluded.wali_kelas_id,
         wali_guru_nama = excluded.wali_guru_nama`
    )
    .bind(id, madrasahId, kelas, tingkat, waliId, waliNama);
}

function buildUpsertBobotStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const kodeMapel = asStr(item.kode_mapel).trim().toUpperCase();
  const kelas = normalizeKelas(asStr(item.kelas));
  const tahun = asStr(item.tahun_ajaran, "2026/2027");
  const semester = asStr(item.semester, "1");
  const id = asStr(item.id) || `${madrasahId}::${kodeMapel}::${kelas}::${tahun}::${semester}`;
  return db
    .prepare(
      `INSERT INTO grade_weights (
         id, madrasah_id, guru_id, kode_mapel, kelas, tahun_ajaran, semester,
         bobot_formatif, bobot_sts, bobot_sas, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(madrasah_id, kode_mapel, kelas, tahun_ajaran, semester) DO UPDATE SET
         guru_id = excluded.guru_id,
         bobot_formatif = excluded.bobot_formatif,
         bobot_sts = excluded.bobot_sts,
         bobot_sas = excluded.bobot_sas,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      asNullableStr(item.guru_id),
      kodeMapel,
      kelas,
      tahun,
      semester,
      asNum(item.bobot_formatif, 50),
      asNum(item.bobot_sts, 25),
      asNum(item.bobot_sas, 25)
    );
}

function buildUpsertStatusKirimStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const kodeMapel = asStr(item.kode_mapel).trim().toUpperCase();
  const kelas = normalizeKelas(asStr(item.kelas));
  const tahun = asStr(item.tahun_ajaran, "2026/2027");
  const semester = asStr(item.semester, "1");
  const id = asStr(item.id) || `${madrasahId}::${kodeMapel}::${kelas}::${tahun}::${semester}`;
  return db
    .prepare(
      `INSERT INTO grade_submission_status (
         id, madrasah_id, kode_mapel, kelas, tahun_ajaran, semester,
         is_sent, tanggal_kirim, guru_pengampu, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(madrasah_id, kode_mapel, kelas, tahun_ajaran, semester) DO UPDATE SET
         is_sent = excluded.is_sent,
         tanggal_kirim = excluded.tanggal_kirim,
         guru_pengampu = excluded.guru_pengampu,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      kodeMapel,
      kelas,
      tahun,
      semester,
      asBoolInt(item.is_sent, 0),
      asNullableStr(item.tanggal_kirim),
      asNullableStr(item.guru_pengampu)
    );
}

function buildUpsertUploadLockStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const kodeMapel = asStr(item.kode_mapel).trim().toUpperCase();
  const kelas = normalizeKelas(asStr(item.kelas));
  const tahun = asStr(item.tahun_ajaran ?? item.tahun, "2026/2027");
  const semester = asStr(item.semester, "1");
  const id = asStr(item.id) || `${madrasahId}::${kodeMapel}::${kelas}::${tahun}::${semester}`;
  return db
    .prepare(
      `INSERT INTO upload_locks (
         id, madrasah_id, kode_mapel, kelas, tahun_ajaran, semester, is_locked, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(madrasah_id, kode_mapel, kelas, tahun_ajaran, semester) DO UPDATE SET
         is_locked = excluded.is_locked,
         updated_at = datetime('now')`
    )
    .bind(id, madrasahId, kodeMapel, kelas, tahun, semester, asBoolInt(item.is_locked, 0));
}

function buildUpsertKktpStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const kodeMapel = asStr(item.kode_mapel).trim().toUpperCase();
  const kelas = normalizeKelas(asStr(item.kelas));
  const tahun = asStr(item.tahun ?? item.tahun_ajaran, "2026/2027");
  const semester = asStr(item.semester, "1") === "2" ? "2" : "1";
  const id = asStr(item.id) || `${madrasahId}::${kodeMapel}::${kelas}::${tahun}::${semester}`;
  const rawPendekatan = asStr(item.pendekatan, "interval");
  const pendekatan =
    rawPendekatan === "deskripsi_kriteria" || rawPendekatan === "rubrik" || rawPendekatan === "interval"
      ? rawPendekatan
      : "interval";
  return db
    .prepare(
      `INSERT INTO kktp_configs (
         id, madrasah_id, kode_mapel, nama_mapel, kelas, tahun, semester,
         tujuan_pembelajaran, pendekatan, kriteria_list, min_kriteria_tuntas,
         rubrik_level_min, rubrik_items, interval_items, nilai_tuntas_minimal,
         catatan_refleksi, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(madrasah_id, kode_mapel, kelas, tahun, semester) DO UPDATE SET
         nama_mapel = excluded.nama_mapel,
         tujuan_pembelajaran = excluded.tujuan_pembelajaran,
         pendekatan = excluded.pendekatan,
         kriteria_list = excluded.kriteria_list,
         min_kriteria_tuntas = excluded.min_kriteria_tuntas,
         rubrik_level_min = excluded.rubrik_level_min,
         rubrik_items = excluded.rubrik_items,
         interval_items = excluded.interval_items,
         nilai_tuntas_minimal = excluded.nilai_tuntas_minimal,
         catatan_refleksi = excluded.catatan_refleksi,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      kodeMapel,
      asNullableStr(item.nama_mapel),
      kelas,
      tahun,
      semester,
      asStr(item.tujuan_pembelajaran),
      pendekatan,
      stringifyJsonSafe(item.kriteria_list, "[]"),
      asNum(item.min_kriteria_tuntas, 3),
      asStr(item.rubrik_level_min, "Cakap"),
      stringifyJsonSafe(item.rubrik_items, "[]"),
      stringifyJsonSafe(item.interval_items, "[]"),
      asNum(item.nilai_tuntas_minimal, 75),
      asNullableStr(item.catatan_refleksi)
    );
}

function buildUpsertNilaiStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const tahun = asStr(item.tahun_ajaran ?? item.tahun, "2026/2027");
  const semester = asStr(item.semester, "1") === "2" ? "2" : "1";
  const nis = asStr(item.nis).trim();
  const kodeMapel = asStr(item.kode_mapel).trim().toUpperCase();
  const id = asStr(item.id) || `${madrasahId}::${tahun}::${semester}::${nis}::${kodeMapel}`;
  const subSkillsJson = item.sub_skills ? stringifyJsonSafe(item.sub_skills, "{}") : null;
  const rawPred = asStr(item.predikat).trim().toUpperCase();
  const predikat = rawPred === "A" || rawPred === "B" || rawPred === "C" || rawPred === "D" ? rawPred : null;

  return db
    .prepare(
      `INSERT INTO subject_grades (
         id, madrasah_id, tahun_ajaran, semester, nis, nisn, nama_siswa, kode_mapel,
         materi_1, nilai_harian_1, self_report_1,
         materi_2, nilai_harian_2, self_report_2,
         materi_3, nilai_harian_3, self_report_3,
         materi_4, nilai_harian_4, self_report_4,
         materi_5, nilai_harian_5, self_report_5,
         materi_6, nilai_harian_6, self_report_6,
         rata_harian_murni, rata_harian_olahan,
         nilai_uts, nilai_uts_olahan,
         nilai_uas, nilai_uas_olahan,
         nilai_akhir_murni, nilai_akhir, nilai_olahan,
         predikat, catatan_mapel, is_manual_catatan, is_manual_na, sub_skills, updated_by, updated_at
       ) VALUES (
         ?, ?, ?, ?, ?, ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?,
         ?, ?,
         ?, ?,
         ?, ?, ?,
         ?, ?, ?, ?, ?, ?, datetime('now')
       )
       ON CONFLICT(madrasah_id, tahun_ajaran, semester, nis, kode_mapel) DO UPDATE SET
         nisn = COALESCE(excluded.nisn, subject_grades.nisn),
         nama_siswa = excluded.nama_siswa,
         materi_1 = excluded.materi_1,
         nilai_harian_1 = excluded.nilai_harian_1,
         self_report_1 = excluded.self_report_1,
         materi_2 = excluded.materi_2,
         nilai_harian_2 = excluded.nilai_harian_2,
         self_report_2 = excluded.self_report_2,
         materi_3 = excluded.materi_3,
         nilai_harian_3 = excluded.nilai_harian_3,
         self_report_3 = excluded.self_report_3,
         materi_4 = excluded.materi_4,
         nilai_harian_4 = excluded.nilai_harian_4,
         self_report_4 = excluded.self_report_4,
         materi_5 = excluded.materi_5,
         nilai_harian_5 = excluded.nilai_harian_5,
         self_report_5 = excluded.self_report_5,
         materi_6 = excluded.materi_6,
         nilai_harian_6 = excluded.nilai_harian_6,
         self_report_6 = excluded.self_report_6,
         rata_harian_murni = excluded.rata_harian_murni,
         rata_harian_olahan = excluded.rata_harian_olahan,
         nilai_uts = excluded.nilai_uts,
         nilai_uts_olahan = excluded.nilai_uts_olahan,
         nilai_uas = excluded.nilai_uas,
         nilai_uas_olahan = excluded.nilai_uas_olahan,
         nilai_akhir_murni = excluded.nilai_akhir_murni,
         nilai_akhir = excluded.nilai_akhir,
         nilai_olahan = excluded.nilai_olahan,
         predikat = excluded.predikat,
         catatan_mapel = excluded.catatan_mapel,
         is_manual_catatan = excluded.is_manual_catatan,
         is_manual_na = excluded.is_manual_na,
         sub_skills = excluded.sub_skills,
         updated_by = excluded.updated_by,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      tahun,
      semester,
      nis,
      asNullableStr(item.nisn),
      asStr(item.nama_siswa),
      kodeMapel,
      asStr(item.materi_1),
      asNum(item.nilai_harian_1, 0),
      asStr(item.self_report_1),
      asStr(item.materi_2),
      asNum(item.nilai_harian_2, 0),
      asStr(item.self_report_2),
      asStr(item.materi_3),
      asNum(item.nilai_harian_3, 0),
      asStr(item.self_report_3),
      asStr(item.materi_4),
      asNum(item.nilai_harian_4, 0),
      asStr(item.self_report_4),
      asStr(item.materi_5),
      asNullableNum(item.nilai_harian_5),
      asStr(item.self_report_5),
      asStr(item.materi_6),
      asNullableNum(item.nilai_harian_6),
      asStr(item.self_report_6),
      asNullableNum(item.rata_harian_murni),
      asNullableNum(item.rata_harian_olahan),
      asNum(item.nilai_uts, 0),
      asNullableNum(item.nilai_uts_olahan),
      asNum(item.nilai_uas, 0),
      asNullableNum(item.nilai_uas_olahan),
      asNullableNum(item.nilai_akhir_murni),
      asNullableNum(item.nilai_akhir),
      asNullableNum(item.nilai_olahan),
      predikat,
      asStr(item.catatan_mapel),
      asBoolInt(item.is_manual_catatan, 0),
      asBoolInt(item.is_manual_na, 0),
      subSkillsJson,
      asNullableStr(item.updated_by)
    );
}

function buildUpsertEkskulStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const namaEkskul = asStr(item.nama_ekskul).trim();
  const id = asStr(item.id) || makeId(`eks-${madrasahId}`);
  return db
    .prepare(
      `INSERT INTO extracurriculars (id, madrasah_id, nama_ekskul, pembina)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(madrasah_id, nama_ekskul) DO UPDATE SET
         pembina = excluded.pembina`
    )
    .bind(id, madrasahId, namaEkskul, asNullableStr(item.pembina));
}

function buildUpsertNilaiEkskulStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const tahun = asStr(item.tahun_ajaran ?? item.tahun, "2026/2027");
  const semester = asStr(item.semester, "1") === "2" ? "2" : "1";
  const nis = asStr(item.nis).trim();
  const namaEkskul = asStr(item.nama_ekskul).trim();
  const id = asStr(item.id) || `${madrasahId}::${tahun}::${semester}::${nis}::${namaEkskul}`;
  const validPreds = new Set(["Sangat Baik", "Baik", "Cukup", "Kurang"]);
  const rawPred = asStr(item.predikat, "Baik");
  const predikat = validPreds.has(rawPred) ? rawPred : "Baik";
  return db
    .prepare(
      `INSERT INTO extracurricular_grades (
         id, madrasah_id, tahun_ajaran, semester, nis, nama_siswa, kelas,
         nama_ekskul, predikat, keterangan, checked, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(madrasah_id, tahun_ajaran, semester, nis, nama_ekskul) DO UPDATE SET
         nama_siswa = excluded.nama_siswa,
         kelas = excluded.kelas,
         predikat = excluded.predikat,
         keterangan = excluded.keterangan,
         checked = excluded.checked,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      tahun,
      semester,
      nis,
      asStr(item.nama_siswa),
      asNullableStr(item.kelas ? normalizeKelas(asStr(item.kelas)) : null),
      namaEkskul,
      predikat,
      asStr(item.keterangan),
      asBoolInt(item.checked, 1)
    );
}

function buildUpsertRaporStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const tahun = asStr(item.tahun_ajaran ?? item.tahun, "2026/2027");
  const semester = asStr(item.semester, "1") === "2" ? "2" : "1";
  const nis = asStr(item.nis).trim();
  const id = asStr(item.id) || `${madrasahId}::${tahun}::${semester}::${nis}`;
  const validKep = new Set(["-", "Naik Kelas", "Tinggal Kelas", "Lulus", "Tidak Lulus"]);
  const rawKep = asStr(item.keputusan, "-");
  const keputusan = validKep.has(rawKep) ? rawKep : "-";
  return db
    .prepare(
      `INSERT INTO homeroom_reports (
         id, madrasah_id, tahun_ajaran, semester, nis, nama_siswa, kelas,
         sakit, izin, tanpa_keterangan, catatan_wali, keputusan, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(madrasah_id, tahun_ajaran, semester, nis) DO UPDATE SET
         nama_siswa = excluded.nama_siswa,
         kelas = excluded.kelas,
         sakit = excluded.sakit,
         izin = excluded.izin,
         tanpa_keterangan = excluded.tanpa_keterangan,
         catatan_wali = excluded.catatan_wali,
         keputusan = excluded.keputusan,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      tahun,
      semester,
      nis,
      asStr(item.nama_siswa),
      asNullableStr(item.kelas ? normalizeKelas(asStr(item.kelas)) : null),
      asNum(item.sakit, 0),
      asNum(item.izin, 0),
      asNum(item.tanpa_keterangan, 0),
      asStr(item.catatan_wali),
      keputusan
    );
}

function buildUpsertP5raStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const tahun = asStr(item.tahun_ajaran ?? item.tahun, "2026/2027");
  const semester = asStr(item.semester, "1") === "2" ? "2" : "1";
  const nis = asStr(item.nis).trim();
  const id = asStr(item.id) || `${madrasahId}::${tahun}::${semester}::${nis}`;
  const validPred = new Set(["MB", "BSh", "BSB", "SAB"]);
  const rawPred = asStr(item.predikat, "BSB");
  const predikat = validPred.has(rawPred) ? rawPred : "BSB";
  return db
    .prepare(
      `INSERT INTO p5ra_grades (
         id, madrasah_id, tahun_ajaran, semester, nis, nama_siswa, kelas,
         tema, dimensi, predikat, deskripsi, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(madrasah_id, tahun_ajaran, semester, nis) DO UPDATE SET
         nama_siswa = excluded.nama_siswa,
         kelas = excluded.kelas,
         tema = excluded.tema,
         dimensi = excluded.dimensi,
         predikat = excluded.predikat,
         deskripsi = excluded.deskripsi,
         updated_at = datetime('now')`
    )
    .bind(
      id,
      madrasahId,
      tahun,
      semester,
      nis,
      asStr(item.nama_siswa),
      asNullableStr(item.kelas ? normalizeKelas(asStr(item.kelas)) : null),
      asStr(item.tema),
      asStr(item.dimensi, "Cinta Ilmu"),
      predikat,
      asStr(item.deskripsi)
    );
}

function buildUpsertSubjectStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord, idx = 1): D1PreparedStatement {
  const kode = asStr(item.kode_mapel).trim().toUpperCase();
  const id = asStr(item.id) || `mapel-${madrasahId}-${kode.toLowerCase()}`;
  return db
    .prepare(
      `INSERT INTO subjects (id, madrasah_id, kode_mapel, nama_mapel, kelompok, kkm, fase, urutan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(madrasah_id, kode_mapel) DO UPDATE SET
         nama_mapel = excluded.nama_mapel,
         kelompok = excluded.kelompok,
         kkm = excluded.kkm,
         fase = excluded.fase,
         urutan = excluded.urutan`
    )
    .bind(
      id,
      madrasahId,
      kode,
      asStr(item.nama_mapel),
      asStr(item.kelompok, "B"),
      asNum(item.kkm, 75),
      asStr(item.fase, madrasahId === "ma" ? "E" : "D"),
      asNum(item.urutan, idx)
    );
}

function buildUpsertPeriodStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  const tahun = asStr(item.tahun);
  const semester = asStr(item.semester, "1") === "2" ? "2" : "1";
  const rawId = asStr(item.id).trim() || `${tahun}-${semester}`;
  const dbId = rawId.startsWith(`${madrasahId}::`) ? rawId : `${madrasahId}::${rawId}`;
  const label = asStr(item.label, `${semester === "1" ? "Gasal" : "Genap"} ${tahun}`);
  return db
    .prepare(
      `INSERT INTO academic_years (id, madrasah_id, tahun, semester, label, is_active)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(madrasah_id, tahun, semester) DO UPDATE SET
         label = excluded.label,
         is_active = excluded.is_active`
    )
    .bind(dbId, madrasahId, tahun, semester, label, asBoolInt(item.is_active, 0));
}

function buildUpsertSchoolConfigStmt(db: D1Database, madrasahId: MadrasahId, item: AnyRecord): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO school_config (
         id, nama_yayasan, nomor_sk, nama_madrasah, jenjang, nsm, npsn, akreditasi,
         alamat, desa, kecamatan, kabupaten, provinsi, kepala_madrasah, nip_kepala,
         kota_tanggal, tanggal_rapor, tahun_ajaran_aktif, semester_aktif,
         logo_url, stempel_url, ttd_kamad_url, email, telp, website, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         nama_yayasan = excluded.nama_yayasan,
         nomor_sk = excluded.nomor_sk,
         nama_madrasah = excluded.nama_madrasah,
         jenjang = excluded.jenjang,
         nsm = excluded.nsm,
         npsn = excluded.npsn,
         akreditasi = excluded.akreditasi,
         alamat = excluded.alamat,
         desa = excluded.desa,
         kecamatan = excluded.kecamatan,
         kabupaten = excluded.kabupaten,
         provinsi = excluded.provinsi,
         kepala_madrasah = excluded.kepala_madrasah,
         nip_kepala = excluded.nip_kepala,
         kota_tanggal = excluded.kota_tanggal,
         tanggal_rapor = excluded.tanggal_rapor,
         tahun_ajaran_aktif = excluded.tahun_ajaran_aktif,
         semester_aktif = excluded.semester_aktif,
         logo_url = excluded.logo_url,
         stempel_url = excluded.stempel_url,
         ttd_kamad_url = excluded.ttd_kamad_url,
         email = excluded.email,
         telp = excluded.telp,
         website = excluded.website,
         updated_at = datetime('now')`
    )
    .bind(
      madrasahId,
      asStr(item.nama_yayasan),
      asStr(item.nomor_sk ?? item.nomor_sk_kemenkumham),
      asStr(item.nama_madrasah),
      asStr(item.jenjang, madrasahId === "ma" ? "MA" : "MTs"),
      asStr(item.nsm),
      asStr(item.npsn),
      asStr(item.akreditasi, "A"),
      asStr(item.alamat),
      asStr(item.desa, "Kedungbunder"),
      asStr(item.kecamatan, "Sutojayan"),
      asStr(item.kabupaten, "Blitar"),
      asStr(item.provinsi, "Jawa Timur"),
      asStr(item.kepala_madrasah),
      asStr(item.nip_kepala, "-"),
      asStr(item.kota_tanggal, "Blitar"),
      asNullableStr(item.tanggal_rapor),
      asStr(item.tahun_ajaran_aktif, "2026/2027"),
      asStr(item.semester_aktif, "1"),
      asNullableStr(item.logo_url),
      asNullableStr(item.stempel_url),
      asNullableStr(item.ttd_kamad_url),
      asNullableStr(item.email),
      asNullableStr(item.telp ?? item.telepon),
      asNullableStr(item.website)
    );
}

// =====================================================================
// ROUTE HANDLERS
// =====================================================================

async function handleHealth(db: D1Database): Promise<Response> {
  const row = await db.prepare("SELECT 1 AS ok").first<{ ok: number }>();
  return ok({ ok: row?.ok === 1, database: "d1", timestamp: new Date().toISOString() });
}

async function handleBootstrap(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("Parameter madrasah_id ('mts' atau 'ma') wajib disertakan.");

    const results = await db.batch([
      db.prepare("SELECT * FROM school_config WHERE id = ? LIMIT 1").bind(mid),
      db.prepare("SELECT * FROM profiles WHERE madrasah_id = ? ORDER BY nama_user ASC").bind(mid),
      db.prepare("SELECT * FROM teacher_assignments WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM classes WHERE madrasah_id = ? ORDER BY tingkat ASC, nama_kelas ASC").bind(mid),
      db.prepare("SELECT * FROM grade_weights WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM grade_submission_status WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM upload_locks WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM kktp_configs WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM students WHERE madrasah_id = ? ORDER BY kelas ASC, nama_siswa ASC").bind(mid),
      db.prepare("SELECT * FROM subjects WHERE madrasah_id = ? ORDER BY urutan ASC, kode_mapel ASC").bind(mid),
      db.prepare("SELECT * FROM extracurriculars WHERE madrasah_id = ? ORDER BY nama_ekskul ASC").bind(mid),
      db.prepare("SELECT * FROM subject_grades WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM extracurricular_grades WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM homeroom_reports WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM p5ra_grades WHERE madrasah_id = ?").bind(mid),
      db.prepare("SELECT * FROM academic_years WHERE madrasah_id = ? ORDER BY tahun ASC, semester ASC").bind(mid),
      db.prepare("SELECT * FROM login_logs WHERE madrasah_id = ? ORDER BY created_at DESC LIMIT 200").bind(mid),
      db.prepare("SELECT * FROM sync_logs WHERE madrasah_id = ? ORDER BY created_at DESC LIMIT 200").bind(mid),
      db.prepare("SELECT * FROM api_integrations WHERE madrasah_id IN (?, 'all') ORDER BY updated_at DESC LIMIT 1").bind(mid),
    ]);

    const configRows = results[0].results.map(mapSchoolConfigRow);
    const integrationRows = results[18].results.map(mapApiIntegrationRow);

    return ok({
      madrasah_id: mid,
      config: configRows[0] || null,
      users: results[1].results.map(mapProfileRow),
      assignments: results[2].results.map(mapAssignmentRow),
      homerooms: results[3].results.map(mapHomeroomRow),
      bobot: results[4].results.map(mapBobotRow),
      status_kirim: results[5].results.map(mapStatusKirimRow),
      upload_locks: results[6].results.map(mapUploadLockRow),
      kktp: results[7].results.map(mapKktpRow),
      siswa: results[8].results.map(mapSiswaRow),
      mapel: results[9].results.map(mapSubjectRow),
      ekskul: results[10].results.map(mapEkskulRow),
      nilai: results[11].results.map(mapNilaiRow),
      nilai_ekskul: results[12].results.map(mapNilaiEkskulRow),
      rapor_wali: results[13].results.map(mapRaporRow),
      p5ra: results[14].results.map(mapP5raRow),
      periods: results[15].results.map(mapPeriodRow),
      login_logs: results[16].results.map(mapLoginLogRow),
      sync_logs: results[17].results.map(mapSyncLogRow),
      integration: integrationRows[0] || null,
    });
  }

  if (request.method === "POST") {
    const body = await readJsonBody(request);
    const mid = requireMadrasahId(url, body);
    if (!mid) return fail("Field/parameter madrasah_id ('mts' atau 'ma') wajib disertakan.");

    const mode = asStr(body.mode, "seed_if_empty");
    const forceReplace = mode === "replace";
    const stmts: D1PreparedStatement[] = [];

    if (forceReplace) {
      stmts.push(
        db.prepare("DELETE FROM teacher_assignments WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM grade_weights WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM grade_submission_status WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM upload_locks WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM kktp_configs WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM subject_grades WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM extracurricular_grades WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM homeroom_reports WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM p5ra_grades WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM students WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM subjects WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM extracurriculars WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM classes WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM academic_years WHERE madrasah_id = ?").bind(mid),
        db.prepare("DELETE FROM profiles WHERE madrasah_id = ?").bind(mid)
      );
    }

    // Jika mode = seed_if_empty, cek apakah sudah ada profiles/students/subjects
    let canSeedUsers = true;
    let canSeedSiswa = true;
    let canSeedMapel = true;
    let canSeedEkskul = true;
    let canSeedPeriods = true;
    let canSeedHomerooms = true;

    if (!forceReplace) {
      const counts = await db.batch([
        db.prepare("SELECT COUNT(*) AS cnt FROM profiles WHERE madrasah_id = ?").bind(mid),
        db.prepare("SELECT COUNT(*) AS cnt FROM students WHERE madrasah_id = ?").bind(mid),
        db.prepare("SELECT COUNT(*) AS cnt FROM subjects WHERE madrasah_id = ?").bind(mid),
        db.prepare("SELECT COUNT(*) AS cnt FROM extracurriculars WHERE madrasah_id = ?").bind(mid),
        db.prepare("SELECT COUNT(*) AS cnt FROM academic_years WHERE madrasah_id = ?").bind(mid),
        db.prepare("SELECT COUNT(*) AS cnt FROM classes WHERE madrasah_id = ?").bind(mid),
      ]);
      canSeedUsers = asNum(counts[0].results[0]?.cnt, 0) === 0;
      canSeedSiswa = asNum(counts[1].results[0]?.cnt, 0) === 0;
      canSeedMapel = asNum(counts[2].results[0]?.cnt, 0) === 0;
      canSeedEkskul = asNum(counts[3].results[0]?.cnt, 0) === 0;
      canSeedPeriods = asNum(counts[4].results[0]?.cnt, 0) === 0;
      canSeedHomerooms = asNum(counts[5].results[0]?.cnt, 0) === 0;
    }

    if (body.config && typeof body.config === "object") {
      if (forceReplace) {
        stmts.push(buildUpsertSchoolConfigStmt(db, mid, body.config as AnyRecord));
      } else {
        const existingCfg = await db
          .prepare("SELECT id FROM school_config WHERE id = ? LIMIT 1")
          .bind(mid)
          .first();
        if (!existingCfg) {
          stmts.push(buildUpsertSchoolConfigStmt(db, mid, body.config as AnyRecord));
        }
      }
    }

    if (canSeedUsers && Array.isArray(body.users)) {
      for (const u of body.users) stmts.push(buildUpsertProfileStmt(db, mid, u as AnyRecord));
    }
    if (canSeedMapel && Array.isArray(body.mapel)) {
      (body.mapel as AnyRecord[]).forEach((m, i) =>
        stmts.push(buildUpsertSubjectStmt(db, mid, m, i + 1))
      );
    }
    if (canSeedEkskul && Array.isArray(body.ekskul)) {
      for (const e of body.ekskul) stmts.push(buildUpsertEkskulStmt(db, mid, e as AnyRecord));
    }
    if (canSeedPeriods && Array.isArray(body.periods)) {
      for (const p of body.periods) stmts.push(buildUpsertPeriodStmt(db, mid, p as AnyRecord));
    }
    if (canSeedHomerooms && Array.isArray(body.homerooms)) {
      for (const h of body.homerooms) stmts.push(buildUpsertHomeroomStmt(db, mid, h as AnyRecord));
    }
    if (canSeedSiswa && Array.isArray(body.siswa)) {
      for (const s of body.siswa) stmts.push(buildUpsertSiswaStmt(db, mid, s as AnyRecord));
    }

    if (forceReplace) {
      if (Array.isArray(body.assignments)) {
        for (const a of body.assignments) stmts.push(buildUpsertAssignmentStmt(db, mid, a as AnyRecord));
      }
      if (Array.isArray(body.bobot)) {
        for (const b of body.bobot) stmts.push(buildUpsertBobotStmt(db, mid, b as AnyRecord));
      }
      if (Array.isArray(body.status_kirim)) {
        for (const sk of body.status_kirim) stmts.push(buildUpsertStatusKirimStmt(db, mid, sk as AnyRecord));
      }
      if (Array.isArray(body.upload_locks)) {
        for (const ul of body.upload_locks) stmts.push(buildUpsertUploadLockStmt(db, mid, ul as AnyRecord));
      }
      if (Array.isArray(body.kktp)) {
        for (const k of body.kktp) stmts.push(buildUpsertKktpStmt(db, mid, k as AnyRecord));
      }
      if (Array.isArray(body.nilai)) {
        for (const n of body.nilai) stmts.push(buildUpsertNilaiStmt(db, mid, n as AnyRecord));
      }
      if (Array.isArray(body.nilai_ekskul)) {
        for (const ne of body.nilai_ekskul) stmts.push(buildUpsertNilaiEkskulStmt(db, mid, ne as AnyRecord));
      }
      if (Array.isArray(body.rapor_wali)) {
        for (const r of body.rapor_wali) stmts.push(buildUpsertRaporStmt(db, mid, r as AnyRecord));
      }
      if (Array.isArray(body.p5ra)) {
        for (const p5 of body.p5ra) stmts.push(buildUpsertP5raStmt(db, mid, p5 as AnyRecord));
      }
    }

    if (stmts.length > 0) {
      await runBatchChunked(db, stmts);
    }

    return ok(
      { madrasah_id: mid, mode, statements_executed: stmts.length },
      `Bootstrap D1 untuk ${mid.toUpperCase()} selesai (${stmts.length} operasi).`
    );
  }

  return fail("Method tidak didukung pada /api/bootstrap", 405);
}

async function handleSiswa(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const kelas = url.searchParams.get("kelas");
    const nis = url.searchParams.get("nis");
    const q = url.searchParams.get("q");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (kelas && kelas !== "all" && kelas !== "Semua") {
      clauses.push("UPPER(REPLACE(REPLACE(kelas, ' ', ''), '-', '')) = ?");
      binds.push(normalizeKelas(kelas).replace(/[\s\-_.]+/g, ""));
    }
    if (nis) {
      clauses.push("nis = ?");
      binds.push(nis.trim());
    }
    if (q) {
      clauses.push("(LOWER(nama_siswa) LIKE ? OR nis LIKE ? OR nisn LIKE ?)");
      const like = `%${q.trim().toLowerCase()}%`;
      binds.push(like, like, like);
    }

    const res = await db
      .prepare(`SELECT * FROM students WHERE ${clauses.join(" AND ")} ORDER BY kelas ASC, nama_siswa ASC`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapSiswaRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.nis).trim() || !asStr(item.nama_siswa ?? item.nama_lengkap).trim()) continue;
      stmts.push(buildUpsertSiswaStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data siswa (nis & nama_siswa) tidak valid atau kosong.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, `${stmts.length} data siswa berhasil disimpan ke D1.`);
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    const nis = url.searchParams.get("nis") || asStr(body.nis);
    if (id) {
      await db.prepare("DELETE FROM students WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Siswa berhasil dihapus.");
    }
    if (nis) {
      await db.prepare("DELETE FROM students WHERE nis = ? AND madrasah_id = ?").bind(nis, mid).run();
      return ok({ deleted: nis }, "Siswa berhasil dihapus.");
    }
    return fail("Parameter id atau nis wajib diisi untuk menghapus siswa.");
  }

  return fail("Method tidak didukung pada /api/siswa", 405);
}

async function handleProfiles(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const role = url.searchParams.get("role");
    const username = url.searchParams.get("username");
    const id = url.searchParams.get("id");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (role) {
      clauses.push("role = ?");
      binds.push(role);
    }
    if (username) {
      clauses.push("LTRIM(LOWER(TRIM(username)), '@') = ?");
      binds.push(normalizeUsername(username));
    }
    if (id) {
      clauses.push("id = ?");
      binds.push(id);
    }

    const res = await db
      .prepare(`SELECT * FROM profiles WHERE ${clauses.join(" AND ")} ORDER BY nama_user ASC`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapProfileRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST") {
    if (body.mode === "reset_all_passwords") {
      const nextPw = asStr(body.password, "Lodoyo2026");
      await db
        .prepare("UPDATE profiles SET password = ?, updated_at = datetime('now') WHERE madrasah_id = ? AND role NOT IN ('admin', 'kamad')")
        .bind(nextPw, mid)
        .run();
      return ok({ reset: true }, "Seluruh kata sandi guru berhasil direset.");
    }

    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!normalizeUsername(item.username) || !asStr(item.nama_user ?? item.nama_lengkap).trim()) continue;
      stmts.push(buildUpsertProfileStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data profil/guru (username & nama_user) tidak lengkap.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, `${stmts.length} akun guru/profil berhasil disimpan.`);
  }

  if (request.method === "PUT" || request.method === "PATCH") {
    const id = asStr(body.id);
    const username = normalizeUsername(body.username);
    if (!id && !username) return fail("id atau username wajib diisi.");

    if (body.mode === "reset_password") {
      const nextPw = asStr(body.password, "Lodoyo2026");
      if (id) {
        await db
          .prepare("UPDATE profiles SET password = ?, updated_at = datetime('now') WHERE id = ? AND madrasah_id = ?")
          .bind(nextPw, id, mid)
          .run();
      } else {
        await db
          .prepare("UPDATE profiles SET password = ?, updated_at = datetime('now') WHERE LTRIM(LOWER(TRIM(username)), '@') = ? AND madrasah_id = ?")
          .bind(nextPw, username, mid)
          .run();
      }
      return ok({ updated: true }, "Kata sandi berhasil diperbarui.");
    }

    if (id) {
      // Update by ID first (allows username edit if needed)
      const existing = await db
        .prepare("SELECT * FROM profiles WHERE id = ? AND madrasah_id = ? LIMIT 1")
        .bind(id, mid)
        .first<AnyRecord>();
      if (existing) {
        const merged = { ...mapProfileRow(existing), ...body, id };
        const cleanUsername = normalizeUsername(merged.username) || normalizeUsername(existing.username);
        const cleanNama = asStr(merged.nama_user).trim() || asStr(existing.nama_user).trim();
        const updateStmts: D1PreparedStatement[] = [
          db
            .prepare(
              `UPDATE profiles SET
                 username = ?,
                 password = ?,
                 nama_user = ?,
                 nip = ?,
                 jenis_kelamin = ?,
                 role = ?,
                 kelas_diampu = ?,
                 ttd_url = ?,
                 is_super_admin = ?,
                 gelar_depan = ?,
                 gelar_belakang = ?,
                 tempat_lahir = ?,
                 tanggal_lahir = ?,
                 alamat = ?,
                 no_wa = ?,
                 email = ?,
                 updated_at = datetime('now')
               WHERE id = ? AND madrasah_id = ?`
            )
            .bind(
              cleanUsername,
              asStr(merged.password ?? existing.password ?? "Lodoyo2026"),
              cleanNama,
              asStr(merged.nip, "-"),
              asStr(merged.jenis_kelamin, "L"),
              asStr(merged.role, "guru"),
              asStr(merged.kelas_diampu, "-"),
              asNullableStr(merged.ttd_url),
              asBoolInt(merged.is_super_admin, 0),
              asNullableStr(merged.gelar_depan),
              asNullableStr(merged.gelar_belakang),
              asNullableStr(merged.tempat_lahir),
              asNullableStr(merged.tanggal_lahir),
              asNullableStr(merged.alamat),
              asNullableStr(merged.no_wa),
              asNullableStr(merged.email),
              id,
              mid
            ),
        ];

        // Sinkronkan nama guru pada classes & teacher_assignments bila nama_user berubah
        if (cleanNama && cleanNama !== asStr(existing.nama_user).trim()) {
          updateStmts.push(
            db
              .prepare("UPDATE classes SET wali_guru_nama = ?, updated_at = datetime('now') WHERE wali_kelas_id = ? AND madrasah_id = ?")
              .bind(cleanNama, id, mid),
            db
              .prepare("UPDATE teacher_assignments SET guru_nama = ? WHERE guru_id = ? AND madrasah_id = ?")
              .bind(cleanNama, id, mid)
          );
        }

        await runBatchChunked(db, updateStmts);
        return ok({ id, username: cleanUsername }, "Profil berhasil diperbarui.");
      }
    }

    await buildUpsertProfileStmt(db, mid, body).run();
    return ok({ saved: true }, "Profil berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    if (!id) return fail("Parameter id wajib diisi untuk menghapus guru.");
    await db.batch([
      db.prepare("DELETE FROM teacher_assignments WHERE guru_id = ? AND madrasah_id = ?").bind(id, mid),
      db.prepare("UPDATE classes SET wali_kelas_id = NULL, wali_guru_nama = '' WHERE wali_kelas_id = ? AND madrasah_id = ?").bind(id, mid),
      db.prepare("DELETE FROM profiles WHERE id = ? AND madrasah_id = ?").bind(id, mid),
    ]);
    return ok({ deleted: id }, "Akun guru beserta plotting terkait berhasil dihapus.");
  }

  return fail("Method tidak didukung pada /api/guru", 405);
}

async function handlePlotting(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const guruId = url.searchParams.get("guru_id");
    const kelas = url.searchParams.get("kelas");
    const kodeMapel = url.searchParams.get("kode_mapel");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (guruId) {
      clauses.push("guru_id = ?");
      binds.push(guruId);
    }
    if (kelas) {
      clauses.push("UPPER(kelas) = ?");
      binds.push(normalizeKelas(kelas));
    }
    if (kodeMapel) {
      clauses.push("UPPER(kode_mapel) = ?");
      binds.push(kodeMapel.trim().toUpperCase());
    }

    const res = await db
      .prepare(`SELECT * FROM teacher_assignments WHERE ${clauses.join(" AND ")} ORDER BY guru_nama ASC, kode_mapel ASC, kelas ASC`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapAssignmentRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    if (body.mode === "replace_guru") {
      const guruId = asStr(body.guru_id).trim();
      if (!guruId) return fail("guru_id wajib diisi pada mode replace_guru");
      const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [];
      const stmts: D1PreparedStatement[] = [
        db.prepare("DELETE FROM teacher_assignments WHERE madrasah_id = ? AND guru_id = ?").bind(mid, guruId),
      ];
      for (const item of items) {
        if (!asStr(item.kode_mapel).trim() || !asStr(item.kelas).trim()) continue;
        stmts.push(
          buildUpsertAssignmentStmt(db, mid, {
            ...item,
            guru_id: guruId,
            guru_nama: asStr(item.guru_nama ?? body.guru_nama),
          })
        );
      }
      await runBatchChunked(db, stmts);
      return ok({ count: stmts.length - 1 }, "Tugas mengajar guru berhasil diperbarui.");
    }

    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.guru_id).trim() || !asStr(item.kode_mapel).trim() || !asStr(item.kelas).trim()) continue;
      stmts.push(buildUpsertAssignmentStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data plotting mengajar tidak lengkap.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Plotting mengajar berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    const guruId = url.searchParams.get("guru_id") || asStr(body.guru_id);
    const all = url.searchParams.get("all") === "true" || body.all === true;

    if (all) {
      await db.prepare("DELETE FROM teacher_assignments WHERE madrasah_id = ?").bind(mid).run();
      return ok({ reset_all: true }, "Seluruh plotting mengajar pada madrasah berhasil direset.");
    }
    if (guruId) {
      await db
        .prepare("DELETE FROM teacher_assignments WHERE madrasah_id = ? AND guru_id = ?")
        .bind(mid, guruId)
        .run();
      return ok({ reset_guru: guruId }, "Plotting mengajar guru berhasil direset.");
    }
    if (id) {
      await db.prepare("DELETE FROM teacher_assignments WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Plotting mengajar berhasil dihapus.");
    }
    return fail("Parameter id, guru_id, atau all=true wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/plotting", 405);
}

async function handleHomerooms(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const kelas = url.searchParams.get("kelas");
    if (kelas) {
      const res = await db
        .prepare("SELECT * FROM classes WHERE madrasah_id = ? AND UPPER(nama_kelas) = ?")
        .bind(mid, normalizeKelas(kelas))
        .all();
      return ok(res.results.map(mapHomeroomRow));
    }
    const res = await db
      .prepare("SELECT * FROM classes WHERE madrasah_id = ? ORDER BY tingkat ASC, nama_kelas ASC")
      .bind(mid)
      .all();
    return ok(res.results.map(mapHomeroomRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    if (Array.isArray(body.items) && body.items.length === 0) {
      await db.batch([
        db.prepare("UPDATE classes SET wali_kelas_id = NULL, wali_guru_nama = NULL WHERE madrasah_id = ?").bind(mid),
        db
          .prepare("UPDATE profiles SET kelas_diampu = '-', updated_at = datetime('now') WHERE madrasah_id = ? AND role NOT IN ('admin', 'kamad')")
          .bind(mid),
      ]);
      return ok({ count: 0, cleared_all: true }, "Seluruh penugasan wali kelas dikosongkan.");
    }
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    const affectedTeacherIds = new Set<string>();

    for (const item of items) {
      const k = asStr(item.kelas ?? item.nama_kelas).trim();
      if (!k) continue;
      const normK = normalizeKelas(k);
      const prevRow = await db
        .prepare("SELECT wali_kelas_id FROM classes WHERE madrasah_id = ? AND UPPER(nama_kelas) = ? LIMIT 1")
        .bind(mid, normK)
        .first<{ wali_kelas_id?: string | null }>();
      if (prevRow?.wali_kelas_id) affectedTeacherIds.add(asStr(prevRow.wali_kelas_id));
      const nextWaliId = asNullableStr(item.wali_guru_id ?? item.wali_kelas_id);
      if (nextWaliId) affectedTeacherIds.add(nextWaliId);
      stmts.push(buildUpsertHomeroomStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data kelas/wali kelas (kelas) wajib diisi.");
    await runBatchChunked(db, stmts);

    // Sinkronkan profiles.kelas_diampu untuk guru yang terdampak agar konsisten dengan tabel classes
    if (affectedTeacherIds.size > 0) {
      const profileSyncStmts: D1PreparedStatement[] = [];
      for (const guruId of affectedTeacherIds) {
        const assignedClasses = await db
          .prepare("SELECT nama_kelas FROM classes WHERE madrasah_id = ? AND wali_kelas_id = ? ORDER BY tingkat ASC, nama_kelas ASC")
          .bind(mid, guruId)
          .all<{ nama_kelas: string }>();
        const kelasJoined =
          assignedClasses.results.length > 0
            ? assignedClasses.results.map((r) => normalizeKelas(asStr(r.nama_kelas))).join(", ")
            : "-";
        profileSyncStmts.push(
          db
            .prepare("UPDATE profiles SET kelas_diampu = ?, updated_at = datetime('now') WHERE id = ? AND madrasah_id = ? AND role NOT IN ('admin', 'kamad')")
            .bind(kelasJoined, guruId, mid)
        );
      }
      if (profileSyncStmts.length > 0) {
        await runBatchChunked(db, profileSyncStmts);
      }
    }

    return ok({ count: stmts.length }, "Penugasan wali kelas berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    const kelas = url.searchParams.get("kelas") || asStr(body.kelas);
    if (id) {
      await db
        .prepare("UPDATE classes SET wali_kelas_id = NULL, wali_guru_nama = '' WHERE id = ? AND madrasah_id = ?")
        .bind(id, mid)
        .run();
      return ok({ cleared: id }, "Wali kelas berhasil dikosongkan.");
    }
    if (kelas) {
      await db
        .prepare("UPDATE classes SET wali_kelas_id = NULL, wali_guru_nama = '' WHERE UPPER(nama_kelas) = ? AND madrasah_id = ?")
        .bind(normalizeKelas(kelas), mid)
        .run();
      return ok({ cleared: kelas }, "Wali kelas berhasil dikosongkan.");
    }
    return fail("Parameter id atau kelas wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/homerooms", 405);
}

async function handleBobot(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const tahun = url.searchParams.get("tahun_ajaran") || url.searchParams.get("tahun");
    const semester = url.searchParams.get("semester");
    const kelas = url.searchParams.get("kelas");
    const kodeMapel = url.searchParams.get("kode_mapel");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (tahun) {
      clauses.push("tahun_ajaran = ?");
      binds.push(tahun);
    }
    if (semester) {
      clauses.push("semester = ?");
      binds.push(semester);
    }
    if (kelas) {
      clauses.push("UPPER(kelas) = ?");
      binds.push(normalizeKelas(kelas));
    }
    if (kodeMapel) {
      clauses.push("UPPER(kode_mapel) = ?");
      binds.push(kodeMapel.trim().toUpperCase());
    }

    const res = await db
      .prepare(`SELECT * FROM grade_weights WHERE ${clauses.join(" AND ")}`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapBobotRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.kode_mapel).trim() || !asStr(item.kelas).trim()) continue;
      stmts.push(buildUpsertBobotStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data bobot nilai tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Bobot penilaian berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    if (id) {
      await db.prepare("DELETE FROM grade_weights WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Bobot penilaian dihapus.");
    }
    return fail("Parameter id wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/bobot", 405);
}

async function handleStatusKirim(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const tahun = url.searchParams.get("tahun_ajaran") || url.searchParams.get("tahun");
    const semester = url.searchParams.get("semester");
    const kelas = url.searchParams.get("kelas");
    const kodeMapel = url.searchParams.get("kode_mapel");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (tahun) {
      clauses.push("tahun_ajaran = ?");
      binds.push(tahun);
    }
    if (semester) {
      clauses.push("semester = ?");
      binds.push(semester);
    }
    if (kelas) {
      clauses.push("UPPER(kelas) = ?");
      binds.push(normalizeKelas(kelas));
    }
    if (kodeMapel) {
      clauses.push("UPPER(kode_mapel) = ?");
      binds.push(kodeMapel.trim().toUpperCase());
    }

    const res = await db
      .prepare(`SELECT * FROM grade_submission_status WHERE ${clauses.join(" AND ")}`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapStatusKirimRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.kode_mapel).trim() || !asStr(item.kelas).trim()) continue;
      stmts.push(buildUpsertStatusKirimStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data status kirim tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Status pengiriman nilai berhasil diperbarui.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    if (id) {
      await db.prepare("DELETE FROM grade_submission_status WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Status kirim dihapus.");
    }
    return fail("Parameter id wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/status-kirim", 405);
}

async function handleUploadLocks(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const tahun = url.searchParams.get("tahun_ajaran") || url.searchParams.get("tahun");
    const semester = url.searchParams.get("semester");
    const kelas = url.searchParams.get("kelas");
    const kodeMapel = url.searchParams.get("kode_mapel");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (tahun) {
      clauses.push("tahun_ajaran = ?");
      binds.push(tahun);
    }
    if (semester) {
      clauses.push("semester = ?");
      binds.push(semester);
    }
    if (kelas) {
      clauses.push("UPPER(kelas) = ?");
      binds.push(normalizeKelas(kelas));
    }
    if (kodeMapel) {
      clauses.push("UPPER(kode_mapel) = ?");
      binds.push(kodeMapel.trim().toUpperCase());
    }

    const res = await db
      .prepare(`SELECT * FROM upload_locks WHERE ${clauses.join(" AND ")}`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapUploadLockRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.kode_mapel).trim() || !asStr(item.kelas).trim()) continue;
      stmts.push(buildUpsertUploadLockStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data kunci upload tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Status kunci upload nilai diperbarui.");
  }

  return fail("Method tidak didukung pada /api/upload-locks", 405);
}

async function handleKktp(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const tahun = url.searchParams.get("tahun") || url.searchParams.get("tahun_ajaran");
    const semester = url.searchParams.get("semester");
    const kelas = url.searchParams.get("kelas");
    const kodeMapel = url.searchParams.get("kode_mapel");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (tahun) {
      clauses.push("tahun = ?");
      binds.push(tahun);
    }
    if (semester) {
      clauses.push("semester = ?");
      binds.push(semester);
    }
    if (kelas) {
      clauses.push("UPPER(kelas) = ?");
      binds.push(normalizeKelas(kelas));
    }
    if (kodeMapel) {
      clauses.push("UPPER(kode_mapel) = ?");
      binds.push(kodeMapel.trim().toUpperCase());
    }

    const res = await db
      .prepare(`SELECT * FROM kktp_configs WHERE ${clauses.join(" AND ")}`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapKktpRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.kode_mapel).trim() || !asStr(item.kelas).trim()) continue;
      stmts.push(buildUpsertKktpStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data KKTP tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Konfigurasi KKTP berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    if (id) {
      await db.prepare("DELETE FROM kktp_configs WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Konfigurasi KKTP dihapus.");
    }
    return fail("Parameter id wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/kktp", 405);
}

async function handleNilai(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const tahun = url.searchParams.get("tahun_ajaran") || url.searchParams.get("tahun");
    const semester = url.searchParams.get("semester");
    const kodeMapel = url.searchParams.get("kode_mapel");
    const nis = url.searchParams.get("nis");
    const kelas = url.searchParams.get("kelas");

    const clauses = ["g.madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (tahun) {
      clauses.push("g.tahun_ajaran = ?");
      binds.push(tahun);
    }
    if (semester) {
      clauses.push("g.semester = ?");
      binds.push(semester);
    }
    if (kodeMapel) {
      clauses.push("UPPER(g.kode_mapel) = ?");
      binds.push(kodeMapel.trim().toUpperCase());
    }
    if (nis) {
      clauses.push("g.nis = ?");
      binds.push(nis.trim());
    }

    let query = `SELECT g.* FROM subject_grades g`;
    if (kelas) {
      query += ` INNER JOIN students s ON s.madrasah_id = g.madrasah_id AND s.nis = g.nis`;
      clauses.push("UPPER(REPLACE(REPLACE(s.kelas, ' ', ''), '-', '')) = ?");
      binds.push(normalizeKelas(kelas).replace(/[\s\-_.]+/g, ""));
    }
    query += ` WHERE ${clauses.join(" AND ")}`;

    const res = await db.prepare(query).bind(...binds).all();
    return ok(res.results.map(mapNilaiRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.nis).trim() || !asStr(item.kode_mapel).trim()) continue;
      stmts.push(buildUpsertNilaiStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data nilai mata pelajaran (nis & kode_mapel) kosong/tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, `Berhasil menyimpan nilai ${stmts.length} siswa ke D1.`);
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    if (id) {
      await db.prepare("DELETE FROM subject_grades WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Nilai siswa dihapus.");
    }
    const nis = url.searchParams.get("nis") || asStr(body.nis);
    const kodeMapel = url.searchParams.get("kode_mapel") || asStr(body.kode_mapel);
    const tahun = url.searchParams.get("tahun_ajaran") || asStr(body.tahun_ajaran);
    const semester = url.searchParams.get("semester") || asStr(body.semester);
    if (nis && kodeMapel && tahun && semester) {
      await db
        .prepare(
          "DELETE FROM subject_grades WHERE madrasah_id = ? AND tahun_ajaran = ? AND semester = ? AND nis = ? AND UPPER(kode_mapel) = ?"
        )
        .bind(mid, tahun, semester, nis, kodeMapel.trim().toUpperCase())
        .run();
      return ok({ deleted: `${nis}:${kodeMapel}` }, "Nilai siswa dihapus.");
    }
    return fail("Parameter id atau kunci komposit (nis, kode_mapel, tahun_ajaran, semester) wajib diisi.");
  }

  return fail("Method tidak didukung pada /api/nilai", 405);
}

async function handleEkskul(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const res = await db
      .prepare("SELECT * FROM extracurriculars WHERE madrasah_id = ? ORDER BY nama_ekskul ASC")
      .bind(mid)
      .all();
    return ok(res.results.map(mapEkskulRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.nama_ekskul).trim()) continue;
      stmts.push(buildUpsertEkskulStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Nama ekstrakurikuler wajib diisi.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Ekstrakurikuler berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    const nama = url.searchParams.get("nama_ekskul") || asStr(body.nama_ekskul);
    if (id) {
      await db.prepare("DELETE FROM extracurriculars WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Ekstrakurikuler dihapus.");
    }
    if (nama) {
      await db
        .prepare("DELETE FROM extracurriculars WHERE madrasah_id = ? AND LOWER(nama_ekskul) = ?")
        .bind(mid, nama.trim().toLowerCase())
        .run();
      return ok({ deleted: nama }, "Ekstrakurikuler dihapus.");
    }
    return fail("Parameter id atau nama_ekskul wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/ekskul", 405);
}

async function handleNilaiEkskul(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const tahun = url.searchParams.get("tahun_ajaran") || url.searchParams.get("tahun");
    const semester = url.searchParams.get("semester");
    const namaEkskul = url.searchParams.get("nama_ekskul");
    const kelas = url.searchParams.get("kelas");
    const nis = url.searchParams.get("nis");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (tahun) {
      clauses.push("tahun_ajaran = ?");
      binds.push(tahun);
    }
    if (semester) {
      clauses.push("semester = ?");
      binds.push(semester);
    }
    if (namaEkskul) {
      clauses.push("LOWER(nama_ekskul) = ?");
      binds.push(namaEkskul.trim().toLowerCase());
    }
    if (kelas) {
      clauses.push("UPPER(kelas) = ?");
      binds.push(normalizeKelas(kelas));
    }
    if (nis) {
      clauses.push("nis = ?");
      binds.push(nis.trim());
    }

    const res = await db
      .prepare(`SELECT * FROM extracurricular_grades WHERE ${clauses.join(" AND ")}`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapNilaiEkskulRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [];
    const uncheckedNis = Array.isArray(body.unchecked_nis) ? (body.unchecked_nis as string[]) : [];
    const tahun = asStr(body.tahun_ajaran ?? body.tahun);
    const semester = asStr(body.semester);
    const namaEkskul = asStr(body.nama_ekskul);

    const stmts: D1PreparedStatement[] = [];

    // Hapus entri siswa yang di-uncheck di kelas/ekskul terkait
    if (tahun && semester && namaEkskul && uncheckedNis.length > 0) {
      for (const uNis of uncheckedNis) {
        if (!uNis) continue;
        stmts.push(
          db
            .prepare(
              `DELETE FROM extracurricular_grades
               WHERE madrasah_id = ? AND tahun_ajaran = ? AND semester = ? AND nis = ? AND LOWER(nama_ekskul) = ?`
            )
            .bind(mid, tahun, semester, String(uNis).trim(), namaEkskul.trim().toLowerCase())
        );
      }
    }

    const rowsToProcess = items.length > 0 ? items : body.nis ? [body] : [];
    for (const item of rowsToProcess) {
      if (!asStr(item.nis).trim() || !asStr(item.nama_ekskul ?? namaEkskul).trim()) continue;
      if (item.checked === false) {
        stmts.push(
          db
            .prepare(
              `DELETE FROM extracurricular_grades
               WHERE madrasah_id = ? AND tahun_ajaran = ? AND semester = ? AND nis = ? AND LOWER(nama_ekskul) = ?`
            )
            .bind(
              mid,
              asStr(item.tahun_ajaran ?? tahun, "2026/2027"),
              asStr(item.semester ?? semester, "1"),
              asStr(item.nis).trim(),
              asStr(item.nama_ekskul ?? namaEkskul).trim().toLowerCase()
            )
        );
      } else {
        stmts.push(
          buildUpsertNilaiEkskulStmt(db, mid, {
            ...item,
            tahun_ajaran: item.tahun_ajaran ?? tahun,
            semester: item.semester ?? semester,
            nama_ekskul: item.nama_ekskul ?? namaEkskul,
            kelas: item.kelas ?? body.kelas,
          })
        );
      }
    }

    if (stmts.length > 0) {
      await runBatchChunked(db, stmts);
    }
    return ok({ count: stmts.length }, "Nilai ekstrakurikuler berhasil diperbarui.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    if (id) {
      await db.prepare("DELETE FROM extracurricular_grades WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Nilai ekstrakurikuler dihapus.");
    }
    return fail("Parameter id wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/nilai-ekskul", 405);
}

async function handleRapor(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const tahun = url.searchParams.get("tahun_ajaran") || url.searchParams.get("tahun");
    const semester = url.searchParams.get("semester");
    const kelas = url.searchParams.get("kelas");
    const nis = url.searchParams.get("nis");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (tahun) {
      clauses.push("tahun_ajaran = ?");
      binds.push(tahun);
    }
    if (semester) {
      clauses.push("semester = ?");
      binds.push(semester);
    }
    if (kelas) {
      clauses.push("UPPER(kelas) = ?");
      binds.push(normalizeKelas(kelas));
    }
    if (nis) {
      clauses.push("nis = ?");
      binds.push(nis.trim());
    }

    const res = await db
      .prepare(`SELECT * FROM homeroom_reports WHERE ${clauses.join(" AND ")}`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapRaporRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.nis).trim()) continue;
      stmts.push(buildUpsertRaporStmt(db, mid, { ...item, kelas: item.kelas ?? body.kelas }));
    }
    if (stmts.length === 0) return fail("Data catatan/absensi wali kelas tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Data absensi & catatan wali kelas berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    if (id) {
      await db.prepare("DELETE FROM homeroom_reports WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Data rapor wali kelas dihapus.");
    }
    return fail("Parameter id wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/rapor", 405);
}

async function handleP5ra(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const tahun = url.searchParams.get("tahun_ajaran") || url.searchParams.get("tahun");
    const semester = url.searchParams.get("semester");
    const kelas = url.searchParams.get("kelas");
    const nis = url.searchParams.get("nis");

    const clauses = ["madrasah_id = ?"];
    const binds: unknown[] = [mid];
    if (tahun) {
      clauses.push("tahun_ajaran = ?");
      binds.push(tahun);
    }
    if (semester) {
      clauses.push("semester = ?");
      binds.push(semester);
    }
    if (kelas) {
      clauses.push("UPPER(kelas) = ?");
      binds.push(normalizeKelas(kelas));
    }
    if (nis) {
      clauses.push("nis = ?");
      binds.push(nis.trim());
    }

    const res = await db
      .prepare(`SELECT * FROM p5ra_grades WHERE ${clauses.join(" AND ")}`)
      .bind(...binds)
      .all();
    return ok(res.results.map(mapP5raRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.nis).trim()) continue;
      stmts.push(buildUpsertP5raStmt(db, mid, { ...item, kelas: item.kelas ?? body.kelas }));
    }
    if (stmts.length === 0) return fail("Data P5RA tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Nilai P5RA & KBC berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    if (id) {
      await db.prepare("DELETE FROM p5ra_grades WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Data P5RA dihapus.");
    }
    return fail("Parameter id wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/p5ra", 405);
}

function isLanguageDevSubject(kode: string, nama: string): boolean {
  const c = kode.trim().toUpperCase();
  const n = nama.trim().toUpperCase();
  return c === "EDP" || c === "ADP" || n.includes("ENGLISH DEVELOPMENT") || n.includes("ARABIC DEVELOPMENT");
}

function calcPredikat(na: number): "A" | "B" | "C" | "D" {
  if (na >= 90) return "A";
  if (na >= 80) return "B";
  if (na >= 70) return "C";
  return "D";
}

async function handleLegger(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method !== "GET") {
    return fail("Method tidak didukung pada /api/legger", 405);
  }
  const mid = requireMadrasahId(url);
  if (!mid) return fail("madrasah_id wajib diisi");
  const kelas = normalizeKelas(url.searchParams.get("kelas") || "");
  const tahun = url.searchParams.get("tahun") || url.searchParams.get("tahun_ajaran") || "2026/2027";
  const semester = url.searchParams.get("semester") || "1";
  if (!kelas) return fail("Parameter kelas wajib diisi");

  const kelasKey = kelas.replace(/[\s\-_.]+/g, "");
  const [siswaRes, mapelRes, nilaiRes, waliRes, ekskulRes, kktpRes] = await db.batch([
    db
      .prepare(
        `SELECT * FROM students WHERE madrasah_id = ? AND UPPER(REPLACE(REPLACE(kelas, ' ', ''), '-', '')) = ? ORDER BY nama_siswa ASC`
      )
      .bind(mid, kelasKey),
    db.prepare("SELECT * FROM subjects WHERE madrasah_id = ? ORDER BY urutan ASC, kode_mapel ASC").bind(mid),
    db
      .prepare("SELECT * FROM subject_grades WHERE madrasah_id = ? AND tahun_ajaran = ? AND semester = ?")
      .bind(mid, tahun, semester),
    db
      .prepare("SELECT * FROM homeroom_reports WHERE madrasah_id = ? AND tahun_ajaran = ? AND semester = ?")
      .bind(mid, tahun, semester),
    db
      .prepare("SELECT * FROM extracurricular_grades WHERE madrasah_id = ? AND tahun_ajaran = ? AND semester = ?")
      .bind(mid, tahun, semester),
    db
      .prepare(
        "SELECT * FROM kktp_configs WHERE madrasah_id = ? AND UPPER(kelas) = ? AND tahun = ? AND semester = ?"
      )
      .bind(mid, kelas, tahun, semester),
  ]);

  const siswaList = siswaRes.results.map(mapSiswaRow);
  const mapelList = mapelRes.results.map(mapSubjectRow);
  const legerMapelList = mapelList.filter((m) => !isLanguageDevSubject(m.kode_mapel, m.nama_mapel));

  if (siswaList.length === 0) {
    return ok({
      success: false,
      message: "Data siswa di kelas ini tidak ditemukan.",
      mapel: [],
      siswa: [],
    });
  }

  const nisSet = new Set(siswaList.map((s) => s.nis));
  const nilaiMap = new Map<string, ReturnType<typeof mapNilaiRow>>();
  for (const row of nilaiRes.results) {
    const n = mapNilaiRow(row);
    if (nisSet.has(n.nis)) {
      nilaiMap.set(`${n.nis}::${n.kode_mapel.toLowerCase()}`, n);
    }
  }

  const waliMap = new Map<string, ReturnType<typeof mapRaporRow>>();
  for (const row of waliRes.results) {
    const w = mapRaporRow(row);
    if (nisSet.has(w.nis)) waliMap.set(w.nis, w);
  }

  const ekskulByNis = new Map<string, { nama: string; nilai: string; materi: string }[]>();
  for (const row of ekskulRes.results) {
    const e = mapNilaiEkskulRow(row);
    if (nisSet.has(e.nis) && e.nama_ekskul && e.predikat) {
      const arr = ekskulByNis.get(e.nis) || [];
      arr.push({ nama: e.nama_ekskul, nilai: e.predikat, materi: e.keterangan || "-" });
      ekskulByNis.set(e.nis, arr);
    }
  }

  const kkmByMapel = new Map<string, number>();
  for (const row of kktpRes.results) {
    const k = mapKktpRow(row);
    kkmByMapel.set(k.kode_mapel.toLowerCase(), k.nilai_tuntas_minimal);
  }

  const rawSiswa = siswaList.map((siswa, idx) => {
    const mapelDetails: Record<string, AnyRecord> = {};
    const scores: Record<string, number> = {};
    let totalScore = 0;
    let mapelCount = 0;

    for (const m of mapelList) {
      const kodeLower = m.kode_mapel.toLowerCase();
      const isLdp = isLanguageDevSubject(m.kode_mapel, m.nama_mapel);
      const rec = nilaiMap.get(`${siswa.nis}::${kodeLower}`);
      const kkmEfektif = kkmByMapel.get(kodeLower) ?? m.kkm ?? 75;

      const mat: string[] = [];
      if (rec?.materi_1) mat.push(rec.materi_1);
      if (rec?.materi_2) mat.push(rec.materi_2);
      if (rec?.materi_3) mat.push(rec.materi_3);
      if (rec?.materi_4) mat.push(rec.materi_4);
      if (rec?.materi_5) mat.push(rec.materi_5);
      if (rec?.materi_6) mat.push(rec.materi_6);

      const na = rec?.nilai_akhir ? Math.round(rec.nilai_akhir) : 0;
      const naMurni = rec?.nilai_akhir_murni ? Math.round(rec.nilai_akhir_murni) : na;
      const hasScore = Boolean(na > 0 || (rec && (rec.nilai_harian_1 > 0 || rec.nilai_uts > 0 || rec.nilai_uas > 0)));
      const lm = rec?.rata_harian_murni ?? 0;

      mapelDetails[m.kode_mapel] = {
        lm,
        sts: rec?.nilai_uts ?? 0,
        sas: rec?.nilai_uas ?? 0,
        na_murni: naMurni,
        lingkup_materi: mat.join("; ") || "-",
        catatan_mapel: rec?.catatan_mapel || "",
        kkm_efektif: kkmEfektif,
        nilai_akhir: na,
        predikat: hasScore ? rec?.predikat || calcPredikat(na) : undefined,
        sub_skills: isLdp ? rec?.sub_skills : undefined,
      };
      scores[m.kode_mapel] = na;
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
      sakit: rw?.sakit ?? 0,
      izin: rw?.izin ?? 0,
      alpha: rw?.tanpa_keterangan ?? 0,
      catatan: rw?.catatan_wali ?? "",
      keputusan: rw?.keputusan ?? "-",
      _mapelCount: mapelCount,
      _exactAvg: exactAvg,
    };
  });

  const gradedSorted = [...rawSiswa]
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
    if (!isTied) currentRank = i + 1;
    rankByNis.set(cur.nis, currentRank);
  }

  const dataSiswa = rawSiswa.map(({ _mapelCount, _exactAvg, ...rest }) => ({
    ...rest,
    ranking: _mapelCount > 0 ? (rankByNis.get(rest.nis) ?? 0) : 0,
  }));

  const classAverageMapel: Record<string, number> = {};
  for (const m of legerMapelList) {
    let sum = 0;
    let cnt = 0;
    for (const s of dataSiswa) {
      const val = s.scores[m.kode_mapel] || 0;
      if (val > 0) {
        sum += val;
        cnt++;
      }
    }
    classAverageMapel[m.kode_mapel] = cnt > 0 ? Math.round((sum / cnt) * 10) / 10 : 0;
  }

  const gradedAvgs = dataSiswa.filter((s) => s.averageScore > 0);
  const totalClassAverage =
    gradedAvgs.length > 0
      ? Math.round((gradedAvgs.reduce((acc, s) => acc + s.averageScore, 0) / gradedAvgs.length) * 10) / 10
      : 0;

  return ok({
    success: true,
    mapel: legerMapelList,
    siswa: dataSiswa,
    classAverageMapel,
    totalClassAverage,
  });
}

async function handleSchoolConfig(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const row = await db.prepare("SELECT * FROM school_config WHERE id = ? LIMIT 1").bind(mid).first();
    if (!row) return fail("Konfigurasi madrasah tidak ditemukan", 404);
    return ok(mapSchoolConfigRow(row));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "PUT" || request.method === "POST") {
    const existing = await db.prepare("SELECT * FROM school_config WHERE id = ? LIMIT 1").bind(mid).first();
    const merged = existing ? { ...mapSchoolConfigRow(existing), ...body, id: mid } : { ...body, id: mid };
    await buildUpsertSchoolConfigStmt(db, mid, merged).run();
    return ok(merged, "Konfigurasi madrasah berhasil diperbarui.");
  }

  return fail("Method tidak didukung pada /api/school-config", 405);
}

async function handlePeriods(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const res = await db
      .prepare("SELECT * FROM academic_years WHERE madrasah_id = ? ORDER BY tahun ASC, semester ASC")
      .bind(mid)
      .all();
    return ok(res.results.map(mapPeriodRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST" || request.method === "PUT") {
    if (body.mode === "set_active") {
      const rawId = asStr(body.id).trim();
      if (!rawId) return fail("id periode wajib diisi untuk mode set_active.");
      const prefixedId = rawId.startsWith(`${mid}::`) ? rawId : `${mid}::${rawId}`;
      const targetRow = await db
        .prepare("SELECT * FROM academic_years WHERE (id = ? OR id = ?) AND madrasah_id = ? LIMIT 1")
        .bind(rawId, prefixedId, mid)
        .first();
      if (!targetRow) return fail("Periode akademik tidak ditemukan.", 404);

      const dbTargetId = asStr(targetRow.id);
      const clientTargetId = dbTargetId.startsWith(`${mid}::`)
        ? dbTargetId.slice(`${mid}::`.length)
        : dbTargetId;
      const tahun = asStr(targetRow.tahun);
      const semester = asStr(targetRow.semester, "1");
      await db.batch([
        db.prepare("UPDATE academic_years SET is_active = 0 WHERE madrasah_id = ?").bind(mid),
        db.prepare("UPDATE academic_years SET is_active = 1 WHERE id = ? AND madrasah_id = ?").bind(dbTargetId, mid),
        db
          .prepare("UPDATE school_config SET tahun_ajaran_aktif = ?, semester_aktif = ? WHERE id = ?")
          .bind(tahun, semester, mid),
      ]);
      return ok({ id: clientTargetId, tahun, semester }, `Periode aktif diubah ke ${asStr(targetRow.label)}.`);
    }

    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    for (const item of items) {
      if (!asStr(item.tahun).trim()) continue;
      stmts.push(buildUpsertPeriodStmt(db, mid, item));
    }
    if (stmts.length === 0) return fail("Data tahun ajaran & semester tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Periode akademik berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const rawId = (url.searchParams.get("id") || asStr(body.id)).trim();
    if (!rawId) return fail("Parameter id wajib disertakan.");
    const prefixedId = rawId.startsWith(`${mid}::`) ? rawId : `${mid}::${rawId}`;
    await db
      .prepare("DELETE FROM academic_years WHERE (id = ? OR id = ?) AND madrasah_id = ?")
      .bind(rawId, prefixedId, mid)
      .run();
    return ok({ deleted: rawId }, "Periode akademik dihapus.");
  }

  return fail("Method tidak didukung pada /api/periods", 405);
}

async function handleMapel(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const res = await db
      .prepare("SELECT * FROM subjects WHERE madrasah_id = ? ORDER BY urutan ASC, kode_mapel ASC")
      .bind(mid)
      .all();
    return ok(res.results.map(mapSubjectRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    const stmts: D1PreparedStatement[] = [];
    if (body.mode === "reset") {
      stmts.push(db.prepare("DELETE FROM subjects WHERE madrasah_id = ?").bind(mid));
    }
    items.forEach((item, idx) => {
      if (!asStr(item.kode_mapel).trim() || !asStr(item.nama_mapel).trim()) return;
      stmts.push(buildUpsertSubjectStmt(db, mid, item, idx + 1));
    });
    if (stmts.length === 0) return fail("Data mata pelajaran tidak valid.");
    await runBatchChunked(db, stmts);
    return ok({ count: items.length }, "Daftar mata pelajaran berhasil disimpan.");
  }

  if (request.method === "PUT") {
    const id = asStr(body.id);
    if (id) {
      await db
        .prepare(
          `UPDATE subjects SET
             kode_mapel = ?,
             nama_mapel = ?,
             kelompok = ?,
             kkm = ?,
             fase = ?,
             urutan = ?
           WHERE id = ? AND madrasah_id = ?`
        )
        .bind(
          asStr(body.kode_mapel).trim().toUpperCase(),
          asStr(body.nama_mapel).trim(),
          asStr(body.kelompok, "B"),
          asNum(body.kkm, 75),
          asStr(body.fase, mid === "ma" ? "E" : "D"),
          asNum(body.urutan, 1),
          id,
          mid
        )
        .run();
      return ok({ id }, "Mata pelajaran berhasil diperbarui.");
    }
    await buildUpsertSubjectStmt(db, mid, body).run();
    return ok({ saved: true }, "Mata pelajaran berhasil disimpan.");
  }

  if (request.method === "DELETE") {
    const id = url.searchParams.get("id") || asStr(body.id);
    const kode = url.searchParams.get("kode_mapel") || asStr(body.kode_mapel);
    if (id) {
      await db.prepare("DELETE FROM subjects WHERE id = ? AND madrasah_id = ?").bind(id, mid).run();
      return ok({ deleted: id }, "Mata pelajaran dihapus.");
    }
    if (kode) {
      await db
        .prepare("DELETE FROM subjects WHERE madrasah_id = ? AND UPPER(kode_mapel) = ?")
        .bind(mid, kode.trim().toUpperCase())
        .run();
      return ok({ deleted: kode }, "Mata pelajaran dihapus.");
    }
    return fail("Parameter id atau kode_mapel wajib disertakan.");
  }

  return fail("Method tidak didukung pada /api/mapel", 405);
}

async function handleLoginLogs(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const limit = Math.min(Math.max(asNum(url.searchParams.get("limit"), 200), 1), 1000);
    const res = await db
      .prepare("SELECT * FROM login_logs WHERE madrasah_id = ? ORDER BY created_at DESC LIMIT ?")
      .bind(mid, limit)
      .all();
    return ok(res.results.map(mapLoginLogRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST") {
    const id = asStr(body.id) || makeId("log");
    const ts = asStr(body.timestamp, new Date().toISOString());
    await db
      .prepare(
        `INSERT INTO login_logs (id, madrasah_id, user_id, nama_user, username, role, status, browser_device, ip_address, timestamp, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        mid,
        asNullableStr(body.user_id),
        asStr(body.nama_user, "Pengguna"),
        asStr(body.username),
        asStr(body.role, "guru"),
        asStr(body.status) === "failed" ? "failed" : "success",
        asStr(body.browser_device),
        asNullableStr(body.ip_address),
        ts,
        ts
      )
      .run();
    return ok({ id }, "Log login dicatat.");
  }

  if (request.method === "DELETE") {
    await db.prepare("DELETE FROM login_logs WHERE madrasah_id = ?").bind(mid).run();
    return ok({ cleared: true }, "Seluruh riwayat login dibersihkan.");
  }

  return fail("Method tidak didukung pada /api/login-logs", 405);
}

async function handleSyncLogs(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const limit = Math.min(Math.max(asNum(url.searchParams.get("limit"), 200), 1), 1000);
    const res = await db
      .prepare("SELECT * FROM sync_logs WHERE madrasah_id = ? ORDER BY created_at DESC LIMIT ?")
      .bind(mid, limit)
      .all();
    return ok(res.results.map(mapSyncLogRow));
  }

  const body = await readJsonBody(request);
  const mid = requireMadrasahId(url, body);
  if (!mid) return fail("madrasah_id wajib diisi");

  if (request.method === "POST") {
    const items = Array.isArray(body.items) ? (body.items as AnyRecord[]) : [body];
    // Pastikan integration_id valid terhadap FK api_integrations(id) atau gunakan NULL
    const existingInt = await db.prepare("SELECT id FROM api_integrations").all<{ id: string }>();
    const validIntegrationIds = new Set(existingInt.results.map((r) => asStr(r.id)));

    const stmts = items.map((item) => {
      const id = asStr(item.id) || makeId("sync");
      const reqIntId = asNullableStr(item.integration_id);
      const safeIntId = reqIntId && validIntegrationIds.has(reqIntId) ? reqIntId : null;
      return db
        .prepare(
          `INSERT INTO sync_logs (
             id, integration_id, madrasah_id, student_nisn, student_nis, student_name,
             class_name, academic_year, semester, total_grades, status, http_status,
             response_message, payload_snapshot, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          safeIntId,
          mid,
          asNullableStr(item.student_nisn),
          asStr(item.student_nis),
          asStr(item.student_name),
          asStr(item.class_name),
          asStr(item.academic_year),
          asStr(item.semester),
          asNum(item.total_grades, 0),
          asStr(item.status, "PENDING"),
          asNullableNum(item.http_status),
          asNullableStr(item.response_message),
          item.payload_snapshot ? stringifyJsonSafe(item.payload_snapshot, "{}") : null,
          asStr(item.created_at, new Date().toISOString())
        );
    });
    await runBatchChunked(db, stmts);
    return ok({ count: stmts.length }, "Log sinkronisasi dicatat.");
  }

  if (request.method === "DELETE") {
    await db.prepare("DELETE FROM sync_logs WHERE madrasah_id = ?").bind(mid).run();
    return ok({ cleared: true }, "Riwayat sinkronisasi dibersihkan.");
  }

  return fail("Method tidak didukung pada /api/sync-logs", 405);
}

async function handleApiIntegrations(request: Request, db: D1Database, url: URL): Promise<Response> {
  if (request.method === "GET") {
    const mid = requireMadrasahId(url);
    if (!mid) return fail("madrasah_id wajib diisi");
    const row = await db
      .prepare("SELECT * FROM api_integrations WHERE madrasah_id IN (?, 'all') ORDER BY CASE WHEN madrasah_id = ? THEN 0 ELSE 1 END, updated_at DESC LIMIT 1")
      .bind(mid, mid)
      .first();
    return ok(row ? mapApiIntegrationRow(row) : null);
  }

  const body = await readJsonBody(request);
  const rawMid = asStr(url.searchParams.get("madrasah_id") ?? body.madrasah_id, "all").trim().toLowerCase();
  const mid = rawMid === "mts" || rawMid === "ma" || rawMid === "all" ? rawMid : "all";

  if (request.method === "POST" || request.method === "PUT") {
    const id = asStr(body.id) || `sinusa-portal-${mid}`;
    await db
      .prepare(
        `INSERT INTO api_integrations (
           id, madrasah_id, target_name, endpoint_url, secret_token, is_active, auto_sync_on_send, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
           madrasah_id = excluded.madrasah_id,
           target_name = excluded.target_name,
           endpoint_url = excluded.endpoint_url,
           secret_token = excluded.secret_token,
           is_active = excluded.is_active,
           auto_sync_on_send = excluded.auto_sync_on_send,
           updated_at = datetime('now')`
      )
      .bind(
        id,
        mid,
        asStr(body.target_name, "SI-NUSA Portal"),
        asStr(body.endpoint_url, "https://si-nusa.com/api/v1/sync-grades"),
        asStr(body.secret_token),
        asBoolInt(body.is_active, 1),
        asBoolInt(body.auto_sync_on_send, 0)
      )
      .run();
    return ok({ id, madrasah_id: mid }, "Pengaturan integrasi API SI-NUSA disimpan.");
  }

  return fail("Method tidak didukung pada /api/api-integrations", 405);
}

// =====================================================================
// OUTBOUND SYNC KE SI-NUSA.COM (/api/admin/sync-to-si-nusa)
// =====================================================================

const SINUSA_MAX_CONCURRENCY = 5;
const SINUSA_REQUEST_TIMEOUT_MS = 10000;
const SINUSA_TEST_TIMEOUT_MS = 8000;

function validateSyncEndpointUrl(urlStr: string): { valid: boolean; reason?: string } {
  if (!urlStr || typeof urlStr !== "string") {
    return { valid: false, reason: "URL endpoint target SI-NUSA belum dikonfigurasi!" };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlStr.trim());
  } catch {
    return { valid: false, reason: "Format URL endpoint tidak valid!" };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "URL endpoint SI-NUSA wajib menggunakan protokol HTTPS yang aman!" };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return { valid: false, reason: "Host lokal/internal tidak diizinkan untuk sinkronisasi outbound!" };
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    const isPrivate =
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168);
    if (isPrivate) {
      return { valid: false, reason: "Alamat IP privat/metadata tidak diizinkan untuk sinkronisasi outbound!" };
    }
  }

  if (host.includes(":") && /^(fe80|fc|fd)/i.test(host)) {
    return { valid: false, reason: "Alamat IPv6 privat/lokal tidak diizinkan!" };
  }

  return { valid: true };
}

interface SiNusaStudentPayloadShape {
  academic_year: string;
  semester: string;
  student: {
    nisn: string;
    nis: string;
    name: string;
    class_name: string;
  };
  grades: unknown[];
}

function isValidStudentPayload(item: unknown): item is SiNusaStudentPayloadShape {
  if (!item || typeof item !== "object") return false;
  const p = item as Partial<SiNusaStudentPayloadShape>;
  return Boolean(
    typeof p.academic_year === "string" &&
      typeof p.semester === "string" &&
      p.student &&
      typeof p.student.nis === "string" &&
      typeof p.student.name === "string" &&
      typeof p.student.class_name === "string" &&
      Array.isArray(p.grades) &&
      p.grades.length > 0
  );
}

async function fetchD1IntegrationConfig(db: D1Database, madrasahId: MadrasahId) {
  const row = await db
    .prepare(
      "SELECT * FROM api_integrations WHERE madrasah_id IN (?, 'all') ORDER BY CASE WHEN madrasah_id = ? THEN 0 ELSE 1 END, updated_at DESC LIMIT 1"
    )
    .bind(madrasahId, madrasahId)
    .first();

  if (row) {
    return mapApiIntegrationRow(row);
  }

  return {
    id: `sinusa-portal-${madrasahId}`,
    madrasah_id: madrasahId,
    target_name: "SI-NUSA Portal (Pusat)",
    endpoint_url: "https://si-nusa.com/api/v1/sync-grades",
    secret_token: "sinusa_sec_token_live_9f83a4c2e1",
    is_active: true,
    auto_sync_on_send: false,
  };
}

async function processWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

async function handleSyncToSiNusa(request: Request, db: D1Database, url: URL): Promise<Response> {
  const secHeaders: Record<string, string> = {
    ...CORS_HEADERS,
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "X-Content-Type-Options": "nosniff",
  };

  if (request.method === "GET") {
    const mid: MadrasahId = url.searchParams.get("madrasah_id") === "ma" ? "ma" : "mts";
    const config = await fetchD1IntegrationConfig(db, mid);
    const token = typeof config.secret_token === "string" ? config.secret_token : "";

    return new Response(
      JSON.stringify({
        success: true,
        config: {
          id: config.id,
          madrasah_id: config.madrasah_id,
          target_name: config.target_name,
          endpoint_url: config.endpoint_url,
          is_active: config.is_active,
          auto_sync_on_send: config.auto_sync_on_send,
          has_secret_token: Boolean(token),
          secret_token_preview: token ? `${token.slice(0, 4)}••••••••` : "",
        },
      }),
      { status: 200, headers: secHeaders }
    );
  }

  if (request.method === "POST") {
    const body = await readJsonBody(request);
    const madrasahId: MadrasahId = body.madrasah_id === "ma" ? "ma" : "mts";
    const isTestConnection = Boolean(body.is_test);

    const serverConfig = await fetchD1IntegrationConfig(db, madrasahId);
    const endpointUrl = asStr(body.endpoint_url || serverConfig.endpoint_url).trim();
    const secretToken = asStr(body.secret_token || serverConfig.secret_token).trim();

    const urlCheck = validateSyncEndpointUrl(endpointUrl);
    if (!urlCheck.valid) {
      return new Response(
        JSON.stringify({ success: false, message: urlCheck.reason }),
        { status: 400, headers: secHeaders }
      );
    }

    if (isTestConnection) {
      try {
        const pingPayload = {
          ping: true,
          source: "rapor-nusa",
          madrasah_id: madrasahId,
          timestamp: new Date().toISOString(),
        };

        const res = await fetch(endpointUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(secretToken ? { Authorization: `Bearer ${secretToken}` } : {}),
            "User-Agent": "RaporNusa-SyncBot/1.0",
          },
          body: JSON.stringify(pingPayload),
          signal: AbortSignal.timeout(SINUSA_TEST_TIMEOUT_MS),
        });

        const statusText = res.ok ? "Koneksi Berhasil!" : `HTTP ${res.status}: ${res.statusText}`;
        return new Response(
          JSON.stringify({
            success: res.ok,
            message: res.ok
              ? `Koneksi ke endpoint ${endpointUrl} BERHASIL terhubung!`
              : `Endpoint merespon dengan status ${statusText}.`,
            status_code: res.status,
          }),
          { status: 200, headers: secHeaders }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isNetworkErr =
          (err instanceof Error && err.name === "TimeoutError") || msg.includes("fetch failed");
        return new Response(
          JSON.stringify({
            success: false,
            message: `Gagal menjangkau endpoint SI-NUSA: ${msg || "Network error"}`,
            is_network_error: isNetworkErr,
          }),
          { status: 200, headers: secHeaders }
        );
      }
    }

    const rawPayloads: unknown[] = Array.isArray(body.payloads) ? body.payloads : [];
    const payloads = rawPayloads.filter(isValidStudentPayload);

    if (payloads.length === 0) {
      return new Response(
        JSON.stringify({
          success: false,
          message:
            "Tidak ada data nilai nyata untuk disinkronkan. Pastikan nilai siswa telah diinput dan dikirim dari aplikasi klien.",
          total_processed: 0,
          synced_count: 0,
          failed_count: 0,
          logs: [],
        }),
        { status: 400, headers: secHeaders }
      );
    }

    const logs = await processWithConcurrency(
      payloads,
      SINUSA_MAX_CONCURRENCY,
      async (item) => {
        const nowStr = new Date().toLocaleString("id-ID", {
          dateStyle: "medium",
          timeStyle: "short",
        });
        const logId = `sync_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        try {
          const res = await fetch(endpointUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(secretToken ? { Authorization: `Bearer ${secretToken}` } : {}),
              "User-Agent": "RaporNusa-SyncBot/1.0",
            },
            body: JSON.stringify(item),
            signal: AbortSignal.timeout(SINUSA_REQUEST_TIMEOUT_MS),
          });

          const resJson = (await res.json().catch(() => null)) as AnyRecord | null;
          const isSuccess = res.ok || res.status === 200 || res.status === 201;

          const responseMsg = isSuccess
            ? asStr(resJson?.message, "Data rapor siswa berhasil diterima dan diproses oleh SI-NUSA.")
            : `Gagal: HTTP ${res.status} ${res.statusText} - ${asStr(resJson?.message, "Unknown error")}`;

          return {
            id: logId,
            integration_id: serverConfig.id,
            madrasah_id: madrasahId,
            student_nisn: item.student.nisn || item.student.nis,
            student_nis: item.student.nis,
            student_name: item.student.name,
            class_name: item.student.class_name,
            academic_year: item.academic_year,
            semester: item.semester,
            total_grades: item.grades.length,
            status: (isSuccess ? "SUCCESS" : "FAILED") as "SUCCESS" | "FAILED",
            http_status: res.status,
            response_message: responseMsg,
            payload_snapshot: item,
            created_at: nowStr,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const errorMsg =
            err instanceof Error && err.name === "TimeoutError"
              ? "Koneksi timeout setelah 10 detik."
              : `Gagal mengirim payload: ${msg || "Network error"}`;

          return {
            id: logId,
            integration_id: serverConfig.id,
            madrasah_id: madrasahId,
            student_nisn: item.student.nisn || item.student.nis,
            student_nis: item.student.nis,
            student_name: item.student.name,
            class_name: item.student.class_name,
            academic_year: item.academic_year,
            semester: item.semester,
            total_grades: item.grades.length,
            status: "FAILED" as const,
            http_status: 504,
            response_message: errorMsg,
            payload_snapshot: item,
            created_at: nowStr,
          };
        }
      }
    );

    const syncedCount = logs.filter((l) => l.status === "SUCCESS").length;
    const failedCount = logs.length - syncedCount;

    // Simpan log riwayat sinkronisasi langsung ke D1 (validasi FK integration_id)
    if (logs.length > 0) {
      try {
        const existingInt = await db.prepare("SELECT id FROM api_integrations").all<{ id: string }>();
        const validIntIds = new Set(existingInt.results.map((r) => asStr(r.id)));
        const logStmts = logs.map((l) => {
          const safeIntId = l.integration_id && validIntIds.has(l.integration_id) ? l.integration_id : null;
          return db
            .prepare(
              `INSERT INTO sync_logs (
                 id, integration_id, madrasah_id, student_nisn, student_nis, student_name,
                 class_name, academic_year, semester, total_grades, status, http_status,
                 response_message, payload_snapshot, created_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              l.id,
              safeIntId,
              l.madrasah_id,
              l.student_nisn || null,
              l.student_nis,
              l.student_name,
              l.class_name,
              l.academic_year,
              l.semester,
              l.total_grades,
              l.status,
              l.http_status,
              l.response_message,
              stringifyJsonSafe(l.payload_snapshot, "{}"),
              l.created_at
            );
        });
        await runBatchChunked(db, logStmts);
      } catch {
        // Jangan gagalkan respons utama sinkronisasi jika penulisan log D1 bermasalah
      }
    }

    return new Response(
      JSON.stringify({
        success: syncedCount > 0,
        message: `Proses sinkronisasi selesai: ${syncedCount} siswa berhasil disinkronkan, ${failedCount} gagal.`,
        total_processed: payloads.length,
        synced_count: syncedCount,
        failed_count: failedCount,
        logs,
      }),
      { status: 200, headers: secHeaders }
    );
  }

  return fail("Method tidak didukung pada /api/admin/sync-to-si-nusa", 405);
}

// =====================================================================
// CLOUDFLARE PAGES ENTRYPOINT
// =====================================================================

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (!env || !env.DB) {
    return fail(
      "Binding Cloudflare D1 (env.DB) belum tersedia pada lingkungan eksekusi ini.",
      500
    );
  }

  const url = new URL(request.url);
  const route = url.pathname
    .replace(/^\/api\/?/, "")
    .replace(/\/+$/, "")
    .toLowerCase();

  try {
    switch (route) {
      case "":
      case "health":
        return await handleHealth(env.DB);
      case "bootstrap":
        return await handleBootstrap(request, env.DB, url);
      case "siswa":
        return await handleSiswa(request, env.DB, url);
      case "guru":
      case "profiles":
        return await handleProfiles(request, env.DB, url);
      case "plotting":
        return await handlePlotting(request, env.DB, url);
      case "homerooms":
        return await handleHomerooms(request, env.DB, url);
      case "bobot":
        return await handleBobot(request, env.DB, url);
      case "status-kirim":
        return await handleStatusKirim(request, env.DB, url);
      case "upload-locks":
        return await handleUploadLocks(request, env.DB, url);
      case "kktp":
        return await handleKktp(request, env.DB, url);
      case "nilai":
        return await handleNilai(request, env.DB, url);
      case "ekskul":
        return await handleEkskul(request, env.DB, url);
      case "nilai-ekskul":
        return await handleNilaiEkskul(request, env.DB, url);
      case "rapor":
        return await handleRapor(request, env.DB, url);
      case "p5ra":
        return await handleP5ra(request, env.DB, url);
      case "legger":
        return await handleLegger(request, env.DB, url);
      case "school-config":
        return await handleSchoolConfig(request, env.DB, url);
      case "periods":
        return await handlePeriods(request, env.DB, url);
      case "mapel":
        return await handleMapel(request, env.DB, url);
      case "login-logs":
        return await handleLoginLogs(request, env.DB, url);
      case "sync-logs":
        return await handleSyncLogs(request, env.DB, url);
      case "api-integrations":
        return await handleApiIntegrations(request, env.DB, url);
      case "admin/sync-to-si-nusa":
        return await handleSyncToSiNusa(request, env.DB, url);
      default:
        return fail(`Endpoint /api/${route} tidak ditemukan.`, 404);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Kesalahan internal server D1: ${message}`, 500);
  }
};
