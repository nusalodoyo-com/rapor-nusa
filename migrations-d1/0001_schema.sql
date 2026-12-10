-- ====================================================================
-- SKEMA BASIS DATA MULTI-TENANT RAPOR MADRASAH (CLOUDFLARE D1 / SQLite)
-- Lembaga:
--   1. MTs Ma'arif NU 2 Sutojayan ('mts')
--   2. MA Ma'arif Nurus Salam ('ma')
-- Konversi dari migrasi PostgreSQL (20261107, 20261208, 20261209)
-- Aturan tipe SQLite/D1:
--   - UUID / VARCHAR / TIMESTAMPTZ / DATE / JSONB -> TEXT
--   - NUMERIC / DECIMAL -> REAL
--   - INT / BOOLEAN -> INTEGER (0/1 untuk boolean)
--   - SERIAL -> INTEGER PRIMARY KEY AUTOINCREMENT
--   - DEFAULT NOW() -> DEFAULT (datetime('now'))
-- ====================================================================

PRAGMA foreign_keys = ON;

-- 1. PROFIL LEMBAGA (SCHOOL_CONFIG)
CREATE TABLE IF NOT EXISTS school_config (
    id TEXT PRIMARY KEY, -- 'mts' atau 'ma'
    nama_yayasan TEXT NOT NULL,
    nomor_sk TEXT NOT NULL,
    nama_madrasah TEXT NOT NULL,
    jenjang TEXT NOT NULL, -- 'MTs' atau 'MA'
    nsm TEXT NOT NULL,
    npsn TEXT NOT NULL,
    akreditasi TEXT DEFAULT 'A',
    alamat TEXT NOT NULL,
    desa TEXT DEFAULT 'Kedungbunder',
    kecamatan TEXT DEFAULT 'Sutojayan',
    kabupaten TEXT DEFAULT 'Blitar',
    provinsi TEXT DEFAULT 'Jawa Timur',
    kepala_madrasah TEXT NOT NULL,
    nip_kepala TEXT DEFAULT '-',
    kota_tanggal TEXT DEFAULT 'Blitar',
    tanggal_rapor TEXT DEFAULT '24 Oktober 2026',
    tahun_ajaran_aktif TEXT DEFAULT '2026/2027',
    semester_aktif TEXT DEFAULT '1',
    telp TEXT DEFAULT '0856-5112-6412',
    email TEXT DEFAULT 'nusalodoyo@gmail.com',
    website TEXT DEFAULT 'www.nusalodoyo.com',
    logo_url TEXT,
    stempel_url TEXT,
    ttd_kamad_url TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. PROFIL PENGGUNA (PROFILES: GURU, WALI, KAMAD, ADMIN)
CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    password TEXT DEFAULT 'Lodoyo2026',
    nama_user TEXT NOT NULL,
    nip TEXT DEFAULT '-',
    jenis_kelamin TEXT DEFAULT 'L' CHECK (jenis_kelamin IN ('L', 'P')),
    role TEXT NOT NULL DEFAULT 'guru' CHECK (role IN ('admin', 'guru', 'wali_kelas', 'guru_walikelas', 'guru_ekstra', 'kamad')),
    kelas_diampu TEXT DEFAULT '-',
    ttd_url TEXT,
    is_super_admin INTEGER NOT NULL DEFAULT 0,
    gelar_depan TEXT,
    gelar_belakang TEXT,
    tempat_lahir TEXT DEFAULT 'Blitar',
    tanggal_lahir TEXT,
    alamat TEXT,
    no_wa TEXT,
    email TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, username)
);

CREATE INDEX IF NOT EXISTS idx_profiles_madrasah_role
ON profiles(madrasah_id, role);

CREATE INDEX IF NOT EXISTS idx_profiles_username
ON profiles(username);

CREATE INDEX IF NOT EXISTS idx_profiles_kelas_diampu
ON profiles(madrasah_id, kelas_diampu);

-- 3. TAHUN AJARAN & SEMESTER (ACADEMIC_YEARS)
CREATE TABLE IF NOT EXISTS academic_years (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    tahun TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    label TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 0,
    tanggal_rapor TEXT,
    tempat_penerbitan TEXT DEFAULT 'Blitar',
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, tahun, semester)
);

CREATE INDEX IF NOT EXISTS idx_academic_years_madrasah
ON academic_years(madrasah_id, is_active);

-- 4. KELAS & PENUGASAN WALI KELAS (CLASSES)
CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    nama_kelas TEXT NOT NULL,
    tingkat INTEGER NOT NULL, -- 7, 8, 9 (MTs) atau 10, 11, 12 (MA)
    wali_kelas_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    wali_guru_nama TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, nama_kelas)
);

CREATE INDEX IF NOT EXISTS idx_classes_madrasah_tingkat
ON classes(madrasah_id, tingkat);

CREATE INDEX IF NOT EXISTS idx_classes_wali
ON classes(madrasah_id, wali_kelas_id);

-- 5. DATA SISWA (STUDENTS)
CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    nis TEXT NOT NULL,
    nisn TEXT,
    nama_siswa TEXT NOT NULL,
    kelas TEXT NOT NULL,
    jenis_kelamin TEXT NOT NULL DEFAULT 'L' CHECK (jenis_kelamin IN ('L', 'P')),
    tempat_lahir TEXT,
    tanggal_lahir TEXT,
    nama_ortu TEXT,
    alamat TEXT,
    status TEXT DEFAULT 'aktif',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, nis)
);

CREATE INDEX IF NOT EXISTS idx_students_madrasah_kelas
ON students(madrasah_id, kelas);

CREATE INDEX IF NOT EXISTS idx_students_nis
ON students(nis);

CREATE INDEX IF NOT EXISTS idx_students_nisn
ON students(nisn);

CREATE INDEX IF NOT EXISTS idx_students_status
ON students(madrasah_id, status);

-- 6. MATA PELAJARAN (SUBJECTS - STANDAR KMA 1503 KELOMPOK A, B, C)
CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    kode_mapel TEXT NOT NULL,
    nama_mapel TEXT NOT NULL,
    kelompok TEXT NOT NULL DEFAULT 'B' CHECK (kelompok IN ('A', 'B', 'C')),
    kkm INTEGER NOT NULL DEFAULT 75,
    fase TEXT NOT NULL DEFAULT 'D' CHECK (fase IN ('D', 'E', 'F')),
    urutan INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, kode_mapel)
);

CREATE INDEX IF NOT EXISTS idx_subjects_madrasah_urutan
ON subjects(madrasah_id, urutan);

-- 7. PENUGASAN GURU MENGAJAR (TEACHER_ASSIGNMENTS)
CREATE TABLE IF NOT EXISTS teacher_assignments (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    guru_id TEXT NOT NULL,
    guru_nama TEXT NOT NULL,
    kode_mapel TEXT NOT NULL,
    nama_mapel TEXT NOT NULL,
    kelas TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, guru_id, kode_mapel, kelas)
);

CREATE INDEX IF NOT EXISTS idx_teacher_assignments_guru
ON teacher_assignments(madrasah_id, guru_id);

CREATE INDEX IF NOT EXISTS idx_teacher_assignments_kelas_mapel
ON teacher_assignments(madrasah_id, kelas, kode_mapel);

-- 8. DAFTAR EKSTRAKURIKULER (EXTRACURRICULARS)
CREATE TABLE IF NOT EXISTS extracurriculars (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    nama_ekskul TEXT NOT NULL,
    pembina TEXT,
    deskripsi TEXT,
    UNIQUE(madrasah_id, nama_ekskul)
);

-- 9. NILAI MATA PELAJARAN INTRAKURIKULER (SUBJECT_GRADES - PH1..PH6 & DUAL GRADING)
CREATE TABLE IF NOT EXISTS subject_grades (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    nis TEXT NOT NULL,
    nisn TEXT,
    nama_siswa TEXT NOT NULL,
    kode_mapel TEXT NOT NULL,

    materi_1 TEXT,
    nilai_harian_1 REAL DEFAULT 0,
    self_report_1 TEXT,
    materi_2 TEXT,
    nilai_harian_2 REAL DEFAULT 0,
    self_report_2 TEXT,
    materi_3 TEXT,
    nilai_harian_3 REAL DEFAULT 0,
    self_report_3 TEXT,
    materi_4 TEXT,
    nilai_harian_4 REAL DEFAULT 0,
    self_report_4 TEXT,
    materi_5 TEXT,
    nilai_harian_5 REAL,
    self_report_5 TEXT,
    materi_6 TEXT,
    nilai_harian_6 REAL,
    self_report_6 TEXT,

    rata_harian_murni REAL DEFAULT 0,
    rata_harian_olahan REAL,

    nilai_uts REAL DEFAULT 0,
    nilai_uts_olahan REAL,
    nilai_uas REAL DEFAULT 0,
    nilai_uas_olahan REAL,

    nilai_akhir_murni REAL DEFAULT 0,
    nilai_akhir REAL DEFAULT 0,
    nilai_olahan REAL DEFAULT 0,
    predikat TEXT CHECK (predikat IN ('A', 'B', 'C', 'D')),
    catatan_mapel TEXT,
    is_manual_catatan INTEGER NOT NULL DEFAULT 0,
    is_manual_na INTEGER NOT NULL DEFAULT 0,
    sub_skills TEXT, -- JSON string SubSkillsLanguage (EDP/ADP)

    updated_by TEXT,
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, tahun_ajaran, semester, nis, kode_mapel)
);

CREATE INDEX IF NOT EXISTS idx_subject_grades_composite
ON subject_grades(madrasah_id, tahun_ajaran, semester, kode_mapel);

CREATE INDEX IF NOT EXISTS idx_subject_grades_student
ON subject_grades(madrasah_id, nis, tahun_ajaran, semester);

CREATE INDEX IF NOT EXISTS idx_subject_grades_updated_at
ON subject_grades(updated_at DESC);

-- 10. NILAI EKSTRAKURIKULER (EXTRACURRICULAR_GRADES)
CREATE TABLE IF NOT EXISTS extracurricular_grades (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    nis TEXT NOT NULL,
    nama_siswa TEXT NOT NULL,
    kelas TEXT,
    nama_ekskul TEXT NOT NULL,
    predikat TEXT NOT NULL DEFAULT 'Baik' CHECK (predikat IN ('Sangat Baik', 'Baik', 'Cukup', 'Kurang')),
    keterangan TEXT,
    checked INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, tahun_ajaran, semester, nis, nama_ekskul)
);

CREATE INDEX IF NOT EXISTS idx_extracurricular_grades_lookup
ON extracurricular_grades(madrasah_id, tahun_ajaran, semester, nis);

CREATE INDEX IF NOT EXISTS idx_extracurricular_grades_ekskul
ON extracurricular_grades(madrasah_id, tahun_ajaran, semester, nama_ekskul);

-- 11. RAPOR WALI KELAS (HOMEROOM_REPORTS - PRESENSI, CATATAN & KEPUTUSAN)
CREATE TABLE IF NOT EXISTS homeroom_reports (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    nis TEXT NOT NULL,
    nama_siswa TEXT NOT NULL,
    kelas TEXT,
    sakit INTEGER NOT NULL DEFAULT 0,
    izin INTEGER NOT NULL DEFAULT 0,
    tanpa_keterangan INTEGER NOT NULL DEFAULT 0,
    catatan_wali TEXT,
    keputusan TEXT NOT NULL DEFAULT '-' CHECK (keputusan IN ('-', 'Naik Kelas', 'Tinggal Kelas', 'Lulus', 'Tidak Lulus')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, tahun_ajaran, semester, nis)
);

CREATE INDEX IF NOT EXISTS idx_homeroom_reports_lookup
ON homeroom_reports(madrasah_id, tahun_ajaran, semester, nis);

-- 12. BOBOT PENILAIAN TERISOLASI PER PERIODE (GRADE_WEIGHTS)
CREATE TABLE IF NOT EXISTS grade_weights (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    guru_id TEXT,
    kode_mapel TEXT NOT NULL,
    kelas TEXT NOT NULL,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    bobot_formatif REAL NOT NULL DEFAULT 50 CHECK (bobot_formatif >= 0 AND bobot_formatif <= 100),
    bobot_sts REAL NOT NULL DEFAULT 25 CHECK (bobot_sts >= 0 AND bobot_sts <= 100),
    bobot_sas REAL NOT NULL DEFAULT 25 CHECK (bobot_sas >= 0 AND bobot_sas <= 100),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, kode_mapel, kelas, tahun_ajaran, semester)
);

CREATE INDEX IF NOT EXISTS idx_grade_weights_lookup
ON grade_weights(madrasah_id, tahun_ajaran, semester, kelas);

-- 13. STATUS KIRIM NILAI TERISOLASI PER PERIODE (GRADE_SUBMISSION_STATUS)
CREATE TABLE IF NOT EXISTS grade_submission_status (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    kode_mapel TEXT NOT NULL,
    kelas TEXT NOT NULL,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    is_sent INTEGER NOT NULL DEFAULT 0,
    tanggal_kirim TEXT,
    guru_pengampu TEXT,
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, kode_mapel, kelas, tahun_ajaran, semester)
);

CREATE INDEX IF NOT EXISTS idx_grade_submission_lookup
ON grade_submission_status(madrasah_id, tahun_ajaran, semester, kelas);

-- 14. KUNCI UPLOAD TEMPLATE PER PERIODE (UPLOAD_LOCKS)
CREATE TABLE IF NOT EXISTS upload_locks (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    kode_mapel TEXT NOT NULL,
    kelas TEXT NOT NULL,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    is_locked INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, kode_mapel, kelas, tahun_ajaran, semester)
);

CREATE INDEX IF NOT EXISTS idx_upload_locks_lookup
ON upload_locks(madrasah_id, tahun_ajaran, semester, kelas);

-- 15. KONFIGURASI KKTP KURIKULUM MERDEKA (KKTP_CONFIGS)
CREATE TABLE IF NOT EXISTS kktp_configs (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    kode_mapel TEXT NOT NULL,
    nama_mapel TEXT,
    kelas TEXT NOT NULL,
    tahun TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    tujuan_pembelajaran TEXT,
    pendekatan TEXT NOT NULL DEFAULT 'interval' CHECK (pendekatan IN ('deskripsi_kriteria', 'rubrik', 'interval')),
    kriteria_list TEXT NOT NULL DEFAULT '[]', -- JSON string KKTPKriteriaItem[]
    min_kriteria_tuntas INTEGER NOT NULL DEFAULT 3,
    rubrik_level_min TEXT NOT NULL DEFAULT 'Cakap',
    rubrik_items TEXT NOT NULL DEFAULT '[]', -- JSON string KKTPRubrikItem[]
    interval_items TEXT NOT NULL DEFAULT '[]', -- JSON string KKTPIntervalItem[]
    nilai_tuntas_minimal REAL NOT NULL DEFAULT 75,
    catatan_refleksi TEXT,
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, kode_mapel, kelas, tahun, semester)
);

CREATE INDEX IF NOT EXISTS idx_kktp_configs_lookup
ON kktp_configs(madrasah_id, tahun, semester, kelas, kode_mapel);

-- 16. KOKURIKULER P5RA & KBC (P5RA_GRADES)
CREATE TABLE IF NOT EXISTS p5ra_grades (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    nis TEXT NOT NULL,
    nama_siswa TEXT,
    kelas TEXT,
    tema TEXT,
    dimensi TEXT,
    predikat TEXT NOT NULL DEFAULT 'BSB' CHECK (predikat IN ('MB', 'BSh', 'BSB', 'SAB')),
    deskripsi TEXT,
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(madrasah_id, tahun_ajaran, semester, nis)
);

CREATE INDEX IF NOT EXISTS idx_p5ra_grades_lookup
ON p5ra_grades(madrasah_id, tahun_ajaran, semester, nis);

-- 17. LOG RIWAYAT LOGIN PENGGUNA (LOGIN_LOGS)
CREATE TABLE IF NOT EXISTS login_logs (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL,
    user_id TEXT,
    nama_user TEXT NOT NULL,
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed')),
    browser_device TEXT,
    ip_address TEXT,
    timestamp TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_login_logs_madrasah_created_at
ON login_logs(madrasah_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_login_logs_username
ON login_logs(username);

-- 18. PENGATURAN INTEGRASI API SI-NUSA (API_INTEGRATIONS)
CREATE TABLE IF NOT EXISTS api_integrations (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL DEFAULT 'all',
    target_name TEXT NOT NULL DEFAULT 'SI-NUSA Portal (Pusat)',
    endpoint_url TEXT NOT NULL DEFAULT 'https://si-nusa.com/api/v1/sync-grades',
    secret_token TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    auto_sync_on_send INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_api_integrations_madrasah
ON api_integrations(madrasah_id);

-- 19. LOG RIWAYAT SINKRONISASI SI-NUSA (SYNC_LOGS)
CREATE TABLE IF NOT EXISTS sync_logs (
    id TEXT PRIMARY KEY,
    integration_id TEXT REFERENCES api_integrations(id) ON DELETE SET NULL,
    madrasah_id TEXT NOT NULL,
    student_nisn TEXT,
    student_nis TEXT NOT NULL,
    student_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    semester TEXT NOT NULL,
    total_grades INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'FAILED', 'PENDING')),
    http_status INTEGER,
    response_message TEXT,
    payload_snapshot TEXT, -- JSON string SiNusaStudentPayload
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_madrasah
ON sync_logs(madrasah_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sync_logs_status
ON sync_logs(status);

CREATE INDEX IF NOT EXISTS idx_sync_logs_student_nis
ON sync_logs(student_nis);

-- 20. SEED AWAL DUA LEMBAGA (SCHOOL_CONFIG)
INSERT OR IGNORE INTO school_config (
    id,
    nama_yayasan,
    nomor_sk,
    nama_madrasah,
    jenjang,
    nsm,
    npsn,
    akreditasi,
    alamat,
    desa,
    kecamatan,
    kabupaten,
    provinsi,
    kepala_madrasah,
    nip_kepala,
    kota_tanggal,
    tanggal_rapor,
    tahun_ajaran_aktif,
    semester_aktif,
    telp,
    email,
    website,
    logo_url
)
VALUES
(
    'mts',
    'LEMBAGA PENDIDIKAN MA''ARIF NU',
    'Kemenkumham RI No. AHU-119.AH.01.08. Tahun 2013',
    'MTs MA''ARIF NU 2 SUTOJAYAN',
    'MTs',
    '121235050045',
    '20584989',
    'A',
    'Jl. Diponegoro No. 105 Kedungbunder, Sutojayan',
    'Kedungbunder',
    'Sutojayan',
    'Blitar',
    'Jawa Timur',
    'Ahmad Ulil Amin, Lc., M.S.I.',
    '-',
    'Blitar',
    '24 Oktober 2026',
    '2026/2027',
    '1',
    '0342-443278',
    'matsamnu2_stj@yahoo.co.id',
    'www.nusalodoyo.com',
    '/logo-mts.png'
),
(
    'ma',
    'YAYASAN NURUL ULUM BLITAR / LP MA''ARIF NU',
    'Kemenkumham RI No. AHU-119.AH.01.08. Tahun 2013',
    'MA MA''ARIF NURUS SALAM',
    'MA',
    '131235050062',
    '75727401',
    'Terdaftar Kemenag',
    'Jl. Diponegoro No. 105 Kedungbunder, Sutojayan',
    'Kedungbunder',
    'Sutojayan',
    'Blitar',
    'Jawa Timur',
    'M. Zen Pamuji, S.Pd.',
    '-',
    'Blitar',
    '24 Oktober 2026',
    '2026/2027',
    '1',
    '0856-5112-6412',
    'nusalodoyo@gmail.com',
    'www.nusalodoyo.com',
    '/logo-ma.png'
);
