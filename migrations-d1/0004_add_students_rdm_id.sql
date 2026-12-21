-- ====================================================================
-- MIGRASI 0004: TAMBAH KOLOM RDM_ID PADA STUDENTS
-- Menyimpan token terenkripsi "ID Siswa" asli dari template RDM Kemenag
-- agar ekspor Unduh Template RDM (Sumatif/SAS/PH/PTS) otomatis terisi
-- ID Siswa asli dan 100% terbaca saat diunggah kembali ke RDM.
-- ====================================================================
ALTER TABLE students ADD COLUMN rdm_id TEXT;
