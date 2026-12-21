-- ====================================================================
-- MIGRASI 0005: LIFECYCLE SISWA, RIWAYAT KELAS, ALUMNI & SOFT-DELETE
-- Non-destructive: menjaga seluruh data siswa, nilai, ekskul, & rapor.
-- ====================================================================

-- 1. Tambah kolom lifecycle pada tabel students (nullable/aman utk data lama)
ALTER TABLE students ADD COLUMN angkatan_masuk TEXT;
ALTER TABLE students ADD COLUMN tahun_lulus TEXT;
ALTER TABLE students ADD COLUMN tanggal_keluar TEXT;
ALTER TABLE students ADD COLUMN alasan_keluar TEXT;
ALTER TABLE students ADD COLUMN sekolah_tujuan TEXT;
ALTER TABLE students ADD COLUMN no_ijazah TEXT;
ALTER TABLE students ADD COLUMN kelas_terakhir TEXT;
ALTER TABLE students ADD COLUMN deleted_at TEXT;
ALTER TABLE students ADD COLUMN deleted_by TEXT;
ALTER TABLE students ADD COLUMN updated_by TEXT;

-- 2. Normalkan data siswa lama
UPDATE students
SET status = 'aktif'
WHERE status IS NULL OR TRIM(status) = '';

UPDATE students
SET kelas_terakhir = kelas
WHERE kelas_terakhir IS NULL OR TRIM(kelas_terakhir) = '';

-- 3. Tabel riwayat kelas & perubahan status siswa (lintas tahun ajaran & semester)
CREATE TABLE IF NOT EXISTS student_class_history (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    nis TEXT NOT NULL,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL CHECK (semester IN ('1', '2')),
    kelas_asal TEXT,
    kelas_tujuan TEXT,
    tingkat INTEGER,
    status_sebelum TEXT,
    status_sesudah TEXT NOT NULL,
    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'snapshot_awal',
            'masuk_baru',
            'pindah_kelas',
            'naik_kelas',
            'tinggal_kelas',
            'lulus',
            'mutasi_keluar',
            'hapus_lunak',
            'restore',
            'rollback'
        )
    ),
    alasan TEXT,
    catatan TEXT,
    batch_id TEXT,
    created_by TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sch_student_time
ON student_class_history(madrasah_id, student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sch_period_kelas
ON student_class_history(madrasah_id, tahun_ajaran, semester, kelas_tujuan);

CREATE INDEX IF NOT EXISTS idx_sch_batch
ON student_class_history(madrasah_id, batch_id);

-- 4. Tabel audit & rollback batch aksi massal (Naik Kelas, Kelulusan, Pindah Kolektif)
CREATE TABLE IF NOT EXISTS student_lifecycle_batches (
    id TEXT PRIMARY KEY,
    madrasah_id TEXT NOT NULL REFERENCES school_config(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL CHECK (action_type IN ('naik_kelas', 'lulus', 'pindah_kelas_massal')),
    source_tahun TEXT NOT NULL,
    source_semester TEXT NOT NULL CHECK (source_semester IN ('1', '2')),
    target_tahun TEXT NOT NULL,
    target_semester TEXT NOT NULL CHECK (target_semester IN ('1', '2')),
    affected_count INTEGER NOT NULL DEFAULT 0,
    summary_json TEXT,
    snapshot_json TEXT,
    status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'rolled_back')),
    created_by TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    rolled_back_at TEXT,
    rolled_back_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_slb_madrasah_time
ON student_lifecycle_batches(madrasah_id, created_at DESC);

-- 5. Backfill snapshot awal kelas aktif saat migrasi (idempoten)
INSERT OR IGNORE INTO student_class_history (
    id, madrasah_id, student_id, nis, tahun_ajaran, semester,
    kelas_asal, kelas_tujuan, tingkat, status_sebelum, status_sesudah,
    event_type, alasan, created_by
)
SELECT
    'sch-init-' || s.id,
    s.madrasah_id,
    s.id,
    s.nis,
    COALESCE(NULLIF(TRIM(sc.tahun_ajaran_aktif), ''), '2026/2027'),
    CASE WHEN TRIM(COALESCE(sc.semester_aktif, '1')) IN ('1', '2') THEN TRIM(sc.semester_aktif) ELSE '1' END,
    NULL,
    s.kelas,
    CASE
        WHEN UPPER(s.kelas) LIKE 'XII%' THEN 12
        WHEN UPPER(s.kelas) LIKE 'XI%' THEN 11
        WHEN UPPER(s.kelas) LIKE 'X%' THEN 10
        WHEN UPPER(s.kelas) LIKE 'IX%' OR s.kelas LIKE '9%' THEN 9
        WHEN UPPER(s.kelas) LIKE 'VIII%' OR s.kelas LIKE '8%' THEN 8
        WHEN UPPER(s.kelas) LIKE 'VII%' OR s.kelas LIKE '7%' THEN 7
        ELSE NULL
    END,
    NULL,
    COALESCE(NULLIF(TRIM(s.status), ''), 'aktif'),
    'snapshot_awal',
    'Snapshot awal otomatis saat aktivasi modul Kesiswaan',
    'system'
FROM students s
LEFT JOIN school_config sc ON sc.id = s.madrasah_id;

-- 6. Backfill jejak historis periode lampau yang tercatat di homeroom_reports (bila ada)
INSERT OR IGNORE INTO student_class_history (
    id, madrasah_id, student_id, nis, tahun_ajaran, semester,
    kelas_asal, kelas_tujuan, tingkat, status_sebelum, status_sesudah,
    event_type, alasan, created_by
)
SELECT
    'sch-hr-' || hr.madrasah_id || '-' || hr.tahun_ajaran || '-' || hr.semester || '-' || hr.nis,
    hr.madrasah_id,
    s.id,
    hr.nis,
    hr.tahun_ajaran,
    hr.semester,
    NULL,
    hr.kelas,
    CASE
        WHEN UPPER(hr.kelas) LIKE 'XII%' THEN 12
        WHEN UPPER(hr.kelas) LIKE 'XI%' THEN 11
        WHEN UPPER(hr.kelas) LIKE 'X%' THEN 10
        WHEN UPPER(hr.kelas) LIKE 'IX%' OR hr.kelas LIKE '9%' THEN 9
        WHEN UPPER(hr.kelas) LIKE 'VIII%' OR hr.kelas LIKE '8%' THEN 8
        WHEN UPPER(hr.kelas) LIKE 'VII%' OR hr.kelas LIKE '7%' THEN 7
        ELSE NULL
    END,
    NULL,
    CASE WHEN hr.keputusan = 'Lulus' THEN 'lulus' ELSE 'aktif' END,
    'snapshot_awal',
    'Arsip periode dari catatan rapor wali kelas',
    'system'
FROM homeroom_reports hr
JOIN students s ON s.madrasah_id = hr.madrasah_id AND s.nis = hr.nis
WHERE hr.kelas IS NOT NULL AND TRIM(hr.kelas) != '';
