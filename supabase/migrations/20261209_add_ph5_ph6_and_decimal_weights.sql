-- ====================================================================
-- MIGRASI ADITIF: DUKUNGAN PH5–PH6, CATATAN MANUAL & BOBOT DESIMAL
-- 100% Self-Contained, Defensif & Idempoten (aman dijalankan berulang)
-- Dibuat: 9 Desember 2026
-- ====================================================================

-- 1. TAMBAH KOLOM PH5–PH6, SELF REPORT & FLAG CATATAN MANUAL PADA SUBJECT_GRADES
ALTER TABLE IF EXISTS public.subject_grades
ADD COLUMN IF NOT EXISTS self_report_1 TEXT,
ADD COLUMN IF NOT EXISTS self_report_2 TEXT,
ADD COLUMN IF NOT EXISTS self_report_3 TEXT,
ADD COLUMN IF NOT EXISTS self_report_4 TEXT,
ADD COLUMN IF NOT EXISTS materi_5 VARCHAR(255),
ADD COLUMN IF NOT EXISTS nilai_harian_5 NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS self_report_5 TEXT,
ADD COLUMN IF NOT EXISTS materi_6 VARCHAR(255),
ADD COLUMN IF NOT EXISTS nilai_harian_6 NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS self_report_6 TEXT,
ADD COLUMN IF NOT EXISTS is_manual_catatan BOOLEAN DEFAULT FALSE;

-- 2. UBAH TIPE KOLOM BOBOT PADA GRADE_WEIGHTS MENJADI NUMERIC(5,2)
-- Mendukung bobot proporsional berimbang (mis. 33.33, 33.33, 33.34 = 100.00)
DO $$
BEGIN
    IF to_regclass('public.grade_weights') IS NOT NULL THEN
        ALTER TABLE public.grade_weights
            ALTER COLUMN bobot_formatif TYPE NUMERIC(5,2) USING bobot_formatif::numeric(5,2),
            ALTER COLUMN bobot_sts TYPE NUMERIC(5,2) USING bobot_sts::numeric(5,2),
            ALTER COLUMN bobot_sas TYPE NUMERIC(5,2) USING bobot_sas::numeric(5,2);
    END IF;
EXCEPTION
    WHEN OTHERS THEN null;
END $$;
