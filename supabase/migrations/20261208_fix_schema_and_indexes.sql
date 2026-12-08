-- ====================================================================
-- MIGRASI PERBAIKAN SKEMA, INDEKS & ISOLASI MULTI-PERIODE RAPOR NUSA
-- Bersifat aditif & idempoten (aman dijalankan ulang di Supabase/PostgreSQL)
-- Dibuat: 8 Desember 2026
-- ====================================================================

-- 1. PERBAIKI KONFLIK INDEKS & KOLOM LOGIN_LOGS
-- Migrasi 20261108 membuat kolom created_at, sedangkan 20261109 mencoba mengindeks kolom timestamp.
ALTER TABLE public.login_logs
ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_login_logs_madrasah_created_at
ON public.login_logs(madrasah_id, created_at DESC);

-- 2. PERBAIKI FOREIGN KEY & TIPE ID API_INTEGRATIONS <-> SYNC_LOGS
-- Pastikan madrasah_id = 'all' valid dan id mendukung format string maupun UUID.
ALTER TABLE IF EXISTS public.api_integrations
DROP CONSTRAINT IF EXISTS api_integrations_madrasah_id_fkey;

ALTER TABLE IF EXISTS public.sync_logs
DROP CONSTRAINT IF EXISTS sync_logs_integration_id_fkey;

DO $$
BEGIN
    ALTER TABLE public.api_integrations ALTER COLUMN id TYPE VARCHAR(100) USING id::text;
EXCEPTION
    WHEN OTHERS THEN null;
END $$;

DO $$
BEGIN
    ALTER TABLE public.sync_logs ALTER COLUMN integration_id TYPE VARCHAR(100) USING integration_id::text;
EXCEPTION
    WHEN OTHERS THEN null;
END $$;

DO $$
BEGIN
    ALTER TABLE public.sync_logs
    ADD CONSTRAINT sync_logs_integration_id_fkey
    FOREIGN KEY (integration_id) REFERENCES public.api_integrations(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. LENGKAPI KOLOM SCHOOL_CONFIG AGAR SELARAS DENGAN TIPE APLIKASI
ALTER TABLE public.school_config
ADD COLUMN IF NOT EXISTS tanggal_rapor VARCHAR(100),
ADD COLUMN IF NOT EXISTS tahun_ajaran_aktif VARCHAR(20) DEFAULT '2026/2027',
ADD COLUMN IF NOT EXISTS semester_aktif VARCHAR(5) DEFAULT '1',
ADD COLUMN IF NOT EXISTS website VARCHAR(150),
ADD COLUMN IF NOT EXISTS logo_url TEXT;

-- 4. LENGKAPI KOLOM SUBJECT_GRADES (SUB_SKILLS EDP/ADP & MODE RINGKAS)
ALTER TABLE public.subject_grades
ADD COLUMN IF NOT EXISTS sub_skills JSONB,
ADD COLUMN IF NOT EXISTS is_manual_na BOOLEAN DEFAULT FALSE;

-- 5. TABEL BOBOT PENILAIAN TERISOLASI PER PERIODE
CREATE TABLE IF NOT EXISTS public.grade_weights (
    id VARCHAR(150) PRIMARY KEY,
    madrasah_id VARCHAR(50) NOT NULL REFERENCES public.school_config(id) ON DELETE CASCADE,
    guru_id VARCHAR(100),
    kode_mapel VARCHAR(50) NOT NULL,
    kelas VARCHAR(50) NOT NULL,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester VARCHAR(5) NOT NULL,
    bobot_formatif INT NOT NULL DEFAULT 50 CHECK (bobot_formatif >= 0 AND bobot_formatif <= 100),
    bobot_sts INT NOT NULL DEFAULT 25 CHECK (bobot_sts >= 0 AND bobot_sts <= 100),
    bobot_sas INT NOT NULL DEFAULT 25 CHECK (bobot_sas >= 0 AND bobot_sas <= 100),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(madrasah_id, kode_mapel, kelas, tahun_ajaran, semester)
);

CREATE INDEX IF NOT EXISTS idx_grade_weights_lookup
ON public.grade_weights(madrasah_id, tahun_ajaran, semester, kelas);

-- 6. TABEL STATUS KIRIM NILAI TERISOLASI PER PERIODE
CREATE TABLE IF NOT EXISTS public.grade_submission_status (
    id VARCHAR(150) PRIMARY KEY,
    madrasah_id VARCHAR(50) NOT NULL REFERENCES public.school_config(id) ON DELETE CASCADE,
    kode_mapel VARCHAR(50) NOT NULL,
    kelas VARCHAR(50) NOT NULL,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester VARCHAR(5) NOT NULL,
    is_sent BOOLEAN NOT NULL DEFAULT FALSE,
    tanggal_kirim VARCHAR(100),
    guru_pengampu VARCHAR(150),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(madrasah_id, kode_mapel, kelas, tahun_ajaran, semester)
);

CREATE INDEX IF NOT EXISTS idx_grade_submission_lookup
ON public.grade_submission_status(madrasah_id, tahun_ajaran, semester, kelas);

-- 7. TABEL KONFIGURASI KKTP TERISOLASI PER MAPEL, KELAS & PERIODE
CREATE TABLE IF NOT EXISTS public.kktp_configs (
    id VARCHAR(150) PRIMARY KEY,
    madrasah_id VARCHAR(50) NOT NULL REFERENCES public.school_config(id) ON DELETE CASCADE,
    kode_mapel VARCHAR(50) NOT NULL,
    nama_mapel VARCHAR(150),
    kelas VARCHAR(50) NOT NULL,
    tahun VARCHAR(20) NOT NULL,
    semester VARCHAR(5) NOT NULL,
    tujuan_pembelajaran TEXT,
    pendekatan VARCHAR(30) NOT NULL DEFAULT 'interval',
    kriteria_list JSONB DEFAULT '[]'::jsonb,
    min_kriteria_tuntas INT DEFAULT 3,
    rubrik_level_min VARCHAR(30) DEFAULT 'Cakap',
    rubrik_items JSONB DEFAULT '[]'::jsonb,
    interval_items JSONB DEFAULT '[]'::jsonb,
    nilai_tuntas_minimal INT DEFAULT 75,
    catatan_refleksi TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(madrasah_id, kode_mapel, kelas, tahun, semester)
);

-- 8. TABEL KOKURIKULER P5RA & KBC TERISOLASI PER PERIODE
CREATE TABLE IF NOT EXISTS public.p5ra_grades (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    madrasah_id VARCHAR(50) NOT NULL REFERENCES public.school_config(id) ON DELETE CASCADE,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester VARCHAR(5) NOT NULL,
    nis VARCHAR(50) NOT NULL,
    nama_siswa VARCHAR(150),
    tema VARCHAR(200),
    dimensi VARCHAR(100),
    predikat VARCHAR(10) DEFAULT 'BSB',
    deskripsi TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(madrasah_id, tahun_ajaran, semester, nis)
);

-- 9. PERBAIKI TINGKAT KELAS VIII PADA SEED MTS (SEBELUMNYA TERTULIS 7)
UPDATE public.classes
SET tingkat = 8
WHERE madrasah_id = 'mts'
  AND UPPER(nama_kelas) LIKE 'VIII%'
  AND tingkat = 7;

-- 10. PERBAIKI DUPLIKASI ROLE KAMAD LINTAS MADRASAH DI PROFILES
UPDATE public.profiles
SET role = 'guru'
WHERE (madrasah_id = 'mts' AND username = 'nusa142' AND role = 'kamad')
   OR (madrasah_id = 'ma' AND username = 'nusa207' AND role = 'kamad');
