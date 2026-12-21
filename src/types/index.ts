export type MadrasahId = 'mts' | 'ma';

export type UserRole = 'admin' | 'guru' | 'wali_kelas' | 'guru_walikelas' | 'kamad';

export interface User {
  id: string;
  madrasah_id: MadrasahId;
  username: string;
  password?: string;
  nama_user: string;
  nip?: string;
  jenis_kelamin?: 'L' | 'P';
  role: UserRole;
  kelas_diampu?: string; // Jika wali kelas
  ttd_url?: string;
  is_super_admin?: boolean;

  // Profil Guru & Identitas Lengkap
  gelar_depan?: string;
  gelar_belakang?: string;
  tempat_lahir?: string;
  tanggal_lahir?: string;
  alamat?: string;
  no_wa?: string;
  email?: string;
}

// Penugasan Guru Mengajar (Admin Setting)
export interface TeacherAssignment {
  id: string;
  madrasah_id: MadrasahId;
  guru_id: string;
  guru_nama: string;
  kode_mapel: string;
  nama_mapel: string;
  kelas: string;
}

// Penugasan Wali Kelas (Admin Setting)
export interface HomeroomAssignment {
  id: string;
  madrasah_id: MadrasahId;
  kelas: string;
  wali_guru_id: string;
  wali_guru_nama: string;
}

// Pengaturan Bobot Penilaian Guru
export interface BobotNilai {
  id: string;
  madrasah_id: MadrasahId;
  guru_id: string;
  kode_mapel: string;
  kelas: string;
  tahun_ajaran?: string;
  semester?: string;
  bobot_formatif: number; // default 50
  bobot_sts: number;      // default 25
  bobot_sas: number;      // default 25
}

// Status Kirim Nilai dari Guru Mapel ke Wali Kelas
export interface StatusKirimNilai {
  id: string;
  madrasah_id: MadrasahId;
  kode_mapel: string;
  kelas: string;
  tahun_ajaran?: string;
  semester?: string;
  is_sent: boolean;
  tanggal_kirim?: string;
  guru_pengampu?: string;
}

export type StudentStatus = 'aktif' | 'lulus' | 'mutasi_keluar' | 'terhapus';

export type StudentLifecycleEventType =
  | 'snapshot_awal'
  | 'masuk_baru'
  | 'pindah_kelas'
  | 'naik_kelas'
  | 'tinggal_kelas'
  | 'lulus'
  | 'mutasi_keluar'
  | 'hapus_lunak'
  | 'restore'
  | 'rollback';

export interface Siswa {
  id: string;
  madrasah_id: MadrasahId;
  nis: string;
  nisn: string;
  nama_siswa: string;
  kelas: string;
  jenis_kelamin: 'L' | 'P';
  tempat_lahir?: string;
  tanggal_lahir?: string;
  nama_ortu?: string;
  alamat?: string;
  rdm_id?: string;
  status?: StudentStatus;
  angkatan_masuk?: string;
  tahun_lulus?: string;
  tanggal_keluar?: string;
  alasan_keluar?: string;
  sekolah_tujuan?: string;
  no_ijazah?: string;
  kelas_terakhir?: string;
  deleted_at?: string;
  deleted_by?: string;
  updated_by?: string;
}

export interface StudentClassHistory {
  id: string;
  madrasah_id: MadrasahId;
  student_id: string;
  nis: string;
  tahun_ajaran: string;
  semester: string;
  kelas_asal?: string;
  kelas_tujuan?: string;
  tingkat?: number;
  status_sebelum?: string;
  status_sesudah: StudentStatus | string;
  event_type: StudentLifecycleEventType;
  alasan?: string;
  catatan?: string;
  batch_id?: string;
  created_by?: string;
  created_at?: string;
}

export interface StudentLifecycleBatch {
  id: string;
  madrasah_id: MadrasahId;
  action_type: 'naik_kelas' | 'lulus' | 'pindah_kelas_massal';
  source_tahun: string;
  source_semester: string;
  target_tahun: string;
  target_semester: string;
  affected_count: number;
  summary_json?: string;
  snapshot_json?: string;
  status: 'applied' | 'rolled_back';
  created_by?: string;
  created_at?: string;
  rolled_back_at?: string;
  rolled_back_by?: string;
}

export type StudentPromotionAction = 'naik_kelas' | 'tinggal_kelas' | 'lulus' | 'tidak_lulus';

export interface StudentPromotionItem {
  student_id: string;
  nis: string;
  nama_siswa: string;
  kelas_asal: string;
  kelas_tujuan: string;
  action: StudentPromotionAction;
  keputusan_wali?: string;
  alasan?: string;
}

export interface StudentStatusCounts {
  aktif: number;
  lulus: number;
  mutasi_keluar: number;
  terhapus: number;
}

// Struktur Mata Pelajaran KMA 1503 Tahun 2025
export interface Mapel {
  id: string;
  madrasah_id: MadrasahId;
  kode_mapel: string;
  nama_mapel: string;
  kelompok: 'A' | 'B' | 'C'; // A: PAI & B. Arab, B: Umum, C: Pilihan / Mulok KMA 1503
  kkm: number;
  fase: 'D' | 'E' | 'F'; // D: MTs, E: MA Kelas X, F: MA Kelas XI-XII
  urutan?: number;
}

export interface Ekskul {
  id: string;
  madrasah_id: MadrasahId;
  nama_ekskul: string;
  pembina?: string;
}

export interface SubSkillsLanguage {
  reading?: number;
  speaking?: number;
  listening?: number;
  writing?: number;
}

export interface NilaiMapelItem {
  id?: string;
  madrasah_id: MadrasahId;
  tahun_ajaran: string;
  semester: string;
  nis: string;
  nisn?: string;
  nama_siswa: string;
  kode_mapel: string;

  // Nilai Harian (PH) Murni & Self Report Catatan Proses
  materi_1?: string;
  nilai_harian_1: number;
  self_report_1?: string;
  materi_2?: string;
  nilai_harian_2: number;
  self_report_2?: string;
  materi_3?: string;
  nilai_harian_3: number;
  self_report_3?: string;
  materi_4?: string;
  nilai_harian_4: number;
  self_report_4?: string;
  materi_5?: string;
  nilai_harian_5?: number | null;
  self_report_5?: string;
  materi_6?: string;
  nilai_harian_6?: number | null;
  self_report_6?: string;

  // Agregat Harian
  rata_harian_murni?: number;
  rata_harian_olahan?: number;

  // STS & SAS
  nilai_uts: number; // STS (Murni)
  nilai_uts_olahan?: number;
  nilai_uas: number; // SAS (Murni)
  nilai_uas_olahan?: number;

  // Nilai Akhir
  nilai_akhir_murni?: number;
  nilai_akhir?: number; // Nilai Akhir Olahan (standarnya >= KKM)
  nilai_olahan?: number; // Alias eksplisit
  is_manual_na?: boolean; // True jika diisi manual via Mode Ringkas

  predikat?: 'A' | 'B' | 'C' | 'D';
  catatan_mapel?: string;
  is_manual_catatan?: boolean;
  sub_skills?: SubSkillsLanguage;
}

export interface NilaiEkskulItem {
  id?: string;
  madrasah_id: MadrasahId;
  tahun_ajaran: string;
  semester: string;
  nis: string;
  nama_siswa: string;
  nama_ekskul: string;
  predikat: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Kurang';
  keterangan: string;
  checked?: boolean;
}

export interface RaporWaliItem {
  id?: string;
  madrasah_id: MadrasahId;
  tahun_ajaran: string;
  semester: string;
  nis: string;
  nama_siswa: string;
  sakit: number;
  izin: number;
  tanpa_keterangan: number;
  catatan_wali: string;
  prestasi?: string;
  keputusan: '-' | 'Naik Kelas' | 'Tinggal Kelas' | 'Lulus' | 'Tidak Lulus';
}

// Kokurikuler P5RA & KBC (Kurikulum Berbasis Cinta - Panca Cinta) KMA 1503/2025
export interface NilaiP5RAItem {
  id?: string;
  madrasah_id: MadrasahId;
  tahun_ajaran: string;
  semester: string;
  nis: string;
  nama_siswa: string;
  tema: string;
  dimensi: 'Cinta Allah & Rasul' | 'Cinta Ilmu' | 'Cinta Lingkungan' | 'Cinta Sesama' | 'Cinta Tanah Air';
  predikat: 'MB' | 'BSh' | 'BSB' | 'SAB'; // Mulai Berkembang, Berkembang Sesuai Harapan, Berkembang Sangat Baik, Sangat Amat Berkembang
  deskripsi: string;
}

export interface MapelDetail {
  lm: number; // rata-rata formatif (harian)
  sts: number;
  sas: number;
  lingkup_materi: string;
  catatan_mapel?: string;
  kkm_efektif?: number;
  na_murni?: number;
  nilai_akhir: number;
  predikat?: string;
  sub_skills?: SubSkillsLanguage;
}

export interface SiswaLegger {
  nis: string;
  nisn?: string;
  nama: string;
  nama_ortu?: string;
  jenis_kelamin?: 'L' | 'P';
  no_absen?: number;
  scores: Record<string, number>; // kode_mapel -> nilai_akhir
  mapelDetails: Record<string, MapelDetail>;
  totalScore: number;
  averageScore: number;
  ranking: number;
  ekskul: { nama: string; nilai: string; materi: string }[];
  sakit: number;
  izin: number;
  alpha: number;
  catatan: string;
  prestasi?: string;
  keputusan: string;
}

export interface LeggerResponse {
  success: boolean;
  message?: string;
  mapel: Mapel[];
  siswa: SiswaLegger[];
  classAverageMapel?: Record<string, number>;
  totalClassAverage?: number;
}

// =====================================================================
// KKTP (KRITERIA KETERCAPAIAN TUJUAN PEMBELAJARAN) KURIKULUM MERDEKA
// =====================================================================
export type KKTPPendekatan = 'deskripsi_kriteria' | 'rubrik' | 'interval';

export interface KKTPKriteriaItem {
  id: string;
  deskripsi: string;
}

export interface KKTPRubrikItem {
  id: string;
  aspek: string;
  baru_berkembang: string;
  layak: string;
  cakap: string;
  mahir: string;
}

export interface KKTPIntervalItem {
  min: number;
  max: number;
  kategori: 'Remedial Total' | 'Remedial Sebagian' | 'Tuntas' | 'Pengayaan';
  keterangan: string;
  tindak_lanjut: string;
}

export interface KKTPConfig {
  id: string;
  madrasah_id: MadrasahId;
  kode_mapel: string;
  nama_mapel?: string;
  kelas: string;
  tahun: string;
  semester: string;
  tujuan_pembelajaran: string;
  pendekatan: KKTPPendekatan;
  // Pendekatan 1: Deskripsi Kriteria
  kriteria_list: KKTPKriteriaItem[];
  min_kriteria_tuntas: number; // e.g. 3 dari 4
  // Pendekatan 2: Rubrik Penilaian
  rubrik_level_min: 'Baru Berkembang' | 'Layak' | 'Cakap' | 'Mahir'; // Default: 'Cakap'
  rubrik_items: KKTPRubrikItem[];
  // Pendekatan 3: Interval Nilai
  interval_items: KKTPIntervalItem[];
  // Nilai ambang tuntas numerik (KKTP / KKM ekuivalen)
  nilai_tuntas_minimal: number; // default 75
  catatan_refleksi?: string;
  updated_at?: string;
}

export interface AcademicPeriod {
  id: string; // misal "2026/2027-1"
  tahun: string; // "2026/2027"
  semester: "1" | "2"; // 1 = Gasal, 2 = Genap
  label: string; // "Gasal 2026/2027"
  is_active?: boolean;
}

// Log & Riwayat Aktivitas Login Seluruh Pengguna
export interface LoginLogItem {
  id: string;
  madrasah_id: MadrasahId;
  user_id: string;
  nama_user: string;
  username: string;
  role: string;
  timestamp: string;
  browser_device: string;
  status: 'success' | 'failed';
  ip_address?: string;
}

// Matriks Visualisasi Pengisian Nilai Per Kelas & Mapel
export interface MatriksMapelItem {
  kode_mapel: string;
  nama_mapel: string;
  guru_pengampu: string;
  total_siswa: number;
  siswa_ternilai: number;
  status: 'lengkap' | 'sebagian' | 'kosong';
  is_sent: boolean;
  tanggal_kirim?: string;
}

export interface MatriksKelasProgress {
  kelas: string;
  total_siswa: number;
  total_mapel: number;
  mapel_lengkap: number;
  mapel_sebagian: number;
  mapel_kosong: number;
  persen_progres: number;
  status_kelas: 'lengkap' | 'sebagian' | 'kosong';
  details: MatriksMapelItem[];
}

export interface MatriksOverviewMadrasah {
  tahun: string;
  semester: string;
  label_periode: string;
  total_kelas: number;
  total_mapel: number;
  total_siswa: number;
  rata_rata_persen: number;
  kelas_lengkap: number;
  kelas_sebagian: number;
  kelas_kosong: number;
  list_kelas: MatriksKelasProgress[];
}

export interface KelasMapelProgressItem {
  kelas: string;
  kodeMapel: string;
  namaMapel: string;
  totalSiswa: number;
  siswaTernilai: number;
  percent: number;
  isSent: boolean;
  status: "lengkap" | "sebagian" | "belum";
}

export interface TeacherTeachingMapelGroup {
  kode_mapel: string;
  nama_mapel: string;
  kelas_list: Array<{
    kelas: string;
    siswa_ternilai: number;
    total_siswa: number;
    percent: number;
    is_sent: boolean;
    status: "terkirim" | "lengkap" | "sebagian" | "belum";
  }>;
}

export interface TeacherTeachingOverviewItem {
  guru_id: string;
  guru_nama: string;
  username: string;
  no_wa?: string;
  email?: string;
  is_connected: boolean;
  total_slots: number;
  terkirim_slots: number;
  lengkap_slots: number;
  sebagian_slots: number;
  belum_slots: number;
  mapel_groups: TeacherTeachingMapelGroup[];
}

export interface MadrasahTeachersOverview {
  total_guru: number;
  guru_terhubung: number;
  guru_belum_terhubung: number;
  total_slot_aktif: number;
  teachers: TeacherTeachingOverviewItem[];
}

export interface ClassMapelTeacherStatus {
  kode_mapel: string;
  nama_mapel: string;
  kelompok: string;
  teachers: Array<{
    guru_id: string;
    guru_nama: string;
    username?: string;
    no_wa?: string;
    email?: string;
  }>;
  is_connected: boolean;
  siswa_ternilai: number;
  total_siswa: number;
  percent: number;
  is_sent: boolean;
  tanggal_kirim?: string;
  status: "terkirim" | "lengkap" | "sebagian" | "belum";
}

export interface ClassConnectedTeachersReport {
  kelas: string;
  total_mapel: number;
  mapel_terhubung: number;
  mapel_belum_terhubung: number;
  unique_teachers: Array<{
    guru_id: string;
    guru_nama: string;
    no_wa?: string;
    email?: string;
    mapel_list: string[];
  }>;
  items: ClassMapelTeacherStatus[];
}

export interface SchoolConfig {
  id: MadrasahId;
  nama_yayasan: string;
  nomor_sk: string;
  nama_madrasah: string;
  jenjang: 'MTs' | 'MA';
  nsm: string;
  npsn: string;
  akreditasi: string;
  alamat: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  kepala_madrasah: string;
  nip_kepala: string;
  kota_tanggal: string;
  tanggal_rapor: string;
  tahun_ajaran_aktif?: string;
  semester_aktif?: "1" | "2";
  logo_url?: string;
  stempel_url?: string;
  ttd_kamad_url?: string;
  email?: string;
  telp?: string;
  website?: string;
}

// =====================================================================
// PENGATURAN INTEGRASI API KE SI-NUSA.COM & OUTBOUND SYNC LOGS
// =====================================================================
export interface ApiIntegrationConfig {
  id: string;
  madrasah_id: MadrasahId | 'all';
  target_name: string;
  endpoint_url: string;
  secret_token: string;
  is_active: boolean;
  auto_sync_on_send?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface SiNusaGradeItem {
  subject_code: string;
  subject_name: string;
  score_knowledge: number; // nilai_uts / harian
  score_skill: number;     // nilai_uas / praktik
  predicate: string;       // 'A' | 'B' | 'C' | 'D'
  description: string;     // catatan atau lingkup materi
}

export interface SiNusaStudentPayload {
  academic_year: string;
  semester: string;
  student: {
    nisn: string;
    nis: string;
    name: string;
    class_name: string;
  };
  grades: SiNusaGradeItem[];
}

export interface SyncLogItem {
  id: string;
  integration_id?: string;
  madrasah_id: MadrasahId;
  student_nisn: string;
  student_nis: string;
  student_name: string;
  class_name: string;
  academic_year: string;
  semester: string;
  total_grades: number;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  http_status?: number;
  response_message?: string;
  payload_snapshot?: SiNusaStudentPayload;
  created_at: string;
}

export interface SyncBatchResult {
  success: boolean;
  message: string;
  total_processed: number;
  synced_count: number;
  failed_count: number;
  logs: SyncLogItem[];
}
