-- ====================================================================
-- MIGRASI 0003: TAMBAH KOLOM PRESTASI SANTRI PADA HOMEROOM_REPORTS
-- Aman, TIDAK menghapus data apapun, nilai default NULL untuk baris lama.
-- Kolom ini diisi oleh Wali Kelas dan dicetak pada output rapor F4.
-- ====================================================================
ALTER TABLE homeroom_reports ADD COLUMN prestasi TEXT;
