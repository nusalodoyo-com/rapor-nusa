-- ====================================================================
-- MIGRASI 0002: OPTIMASI EFISIENSI PENULISAN (ROWS WRITTEN) CLOUDFLARE D1
-- Aman, idempoten, TIDAK menghapus data, TIDAK menghapus PRIMARY KEY
-- atau constraint UNIQUE yang dibutuhkan integritas aplikasi.
-- ====================================================================

-- 1. Hapus indeks komposit redundan pada subject_grades:
--    Prefix (madrasah_id, tahun_ajaran, semester) sudah tercakup oleh
--    UNIQUE(madrasah_id, tahun_ajaran, semester, nis, kode_mapel),
--    sedangkan filter kode_mapel di API memakai UPPER(g.kode_mapel) yang
--    tidak menggunakan indeks ini. Menghapusnya menghemat 1 row written
--    pada setiap INSERT/UPDATE subject_grades.
DROP INDEX IF EXISTS idx_subject_grades_composite;

-- 2. Hapus indeks updated_at yang tidak dipakai oleh query manapun pada
--    subject_grades, namun memicu +1 row written pada setiap UPSERT nilai
--    karena kolom updated_at selalu berubah.
DROP INDEX IF EXISTS idx_subject_grades_updated_at;

-- 3. Hapus indeks duplikat 100% identik dengan constraint UNIQUE pada
--    homeroom_reports dan p5ra_grades (keduanya sudah memiliki
--    UNIQUE(madrasah_id, tahun_ajaran, semester, nis)).
DROP INDEX IF EXISTS idx_homeroom_reports_lookup;
DROP INDEX IF EXISTS idx_p5ra_grades_lookup;
