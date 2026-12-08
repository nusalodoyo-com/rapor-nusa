# Overhaul Modul Pengelolaan Nilai dan Rapor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menata ulang modul penilaian, template upload, alur kerja guru 4 langkah, rapor cetak transparan (tanpa KKM/KKTP/P5RA), kekhususan LDP MA (EDP & ADP), serta pembatasan Leger dan kemudahan akses Ruang Wali Kelas.

**Architecture:** 
- **Data & Normalisasi:** Skema tipe `NilaiMapelItem` diperluas untuk nilai ganda (Murni vs Olahan) dan `self_report_1..4`. KKM distandarisasi lewat fungsi utilitas terpusat (75 untuk MTK, IPA, B.Indo, B.Inggris; 80 untuk lainnya). Seluruh rombel MA diubah menjadi angka Romawi (`X-A`, `X-B`, dst).
- **Akses & Sesi:** Segmented switch Ruang Guru / Ruang Wali diaktifkan untuk semua pendidik, dengan selector kelas fleksibel di Ruang Wali. Guru diwajibkan memilih Mapel & Kelas saat pertama kali masuk guna mengunci sesi kerja.
- **Workflow & Template:** Alur kerja guru disederhanakan menjadi 4 tahap: (1) Unduh Template (Single All-In-One & Modular), (2) Olah Nilai (Simpan Bertahap & Self Report wajib), (3) Upload Nilai Lokal (dengan Upload Lock), (4) Finalisasi & Simpan.
- **Rapor & Leger:** P5RA dihapus tuntas. Rapor menampilkan 4 nilai murni transparan tanpa KKTP dan tanpa KKM. EDP & ADP di MA dinilai per skill (Reading, Writing, Listening, Speaking untuk EDP; Qira'ah, Kitabah, Istima', Kalam untuk ADP), dan dikecualikan sepenuhnya dari Leger yang hanya menampung Nilai Akhir Olahan.

**Tech Stack:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, ExcelJS, Lucide React.

**Spec:** Dokumen spesifikasi teknis dan fungsional dari User Request (7 butir spesifikasi arsitektur + perbaikan akses Wali Kelas).

## Global Constraints

- Standar KKM: 75 untuk MTK, IPA, B.Indo, B.Inggris; 80 untuk semua mapel lainnya.
- Penamaan kelas: Menggunakan angka Romawi (VII, VIII, IX, X, XI, XII).
- Rapor cetak: Menampilkan 4 nilai murni (Rata-rata Harian, UTS, SAS, Nilai Akhir); KKTP tidak dimunculkan; KKM tidak ditampilkan di cetakan; Modul P5RA dihapus total.
- LDP (EDP & ADP): Penilaian per skill bahasa; EDP (Reading, Writing, Listening, Speaking), ADP (Qira'ah, Kitabah, Istima', Kalam); Dikecualikan dari Leger.
- Leger: Hanya memuat Nilai Akhir Olahan (>= KKM).
- Zero build break: Semua pengujian otomatis (`node scripts/test-import-engine.mjs`) dan `npm run build` wajib 100% PASS.

## Review Focus

1. **Aksesibilitas Switch Wali Kelas:** Guru tanpa penetapan kelas awal (`kelas_diampu: "-"`) tetap dapat beralih ke Ruang Wali Kelas dan memilih kelas yang ingin ditinjau/dikelola.
2. **Kondisi Nilai Olahan:** Siswa dengan nilai murni di bawah KKM otomatis terangkat/katrol di atas atau sama dengan KKM pada kolom Nilai Olahan dan Leger.
3. **Pengecualian Leger:** Mapel EDP dan ADP tidak boleh muncul di kolom matriks Leger maupun dalam kalkulasi total/rata-rata Leger.
4. **Upload Lock Guard:** Saat guru atau admin mengunci upload template pada mapel/kelas tertentu, pengunggahan nilai baru via modal impor dicegah dengan notifikasi yang jelas.
5. **Self Report Persisten:** Catatan proses/laporan mandiri per harian tersimpan dengan benar di local storage dan tidak hilang saat simpan bertahap.

---

### Task 1: Perbaikan Akses Ruang Wali Kelas & Kemudahan Navigasi

**Files:**
- Modify: `src/components/Navbar.tsx:90-120`
- Modify: `src/app/page.tsx:680-750`
- Modify: `src/components/guru/GuruDashboard.tsx:695-790`
- Modify: `src/components/wali/WaliDashboard.tsx:80-255`

**Interfaces:**
- Consumes: `currentUser: User`, `dualRoleMode: "guru" | "wali"`, `allKelas: string[]`.
- Produces: `onToggleDualRole` dapat diakses oleh seluruh guru; Ruang Wali menyediakan class selector dropdown; tombol beralih hadir di Navbar, GuruDashboard, dan WaliDashboard.

- [ ] **Step 1: Modifikasi Navbar.tsx untuk menampilkan toggle Ruang Guru / Wali bagi semua guru**
Izinkan toggle Ruang Guru vs Ruang Wali Kelas tampil pada layar desktop dan mobile jika `onToggleDualRole` tersedia, tanpa syarat kaku peran ganda.

- [ ] **Step 2: Modifikasi src/app/page.tsx untuk mengizinkan pergantian mode guru/wali secara bebas**
Ubah penentuan `canSwitchRole`: guru dengan peran `guru`, `wali_kelas`, atau `guru_walikelas` dapat beralih antara `guru` dan `wali`. Saat berada di mode wali, jika guru belum memiliki kelas binaan, otomatis arahkan ke kelas pertama yang tersedia (`allKelas[0]`).

- [ ] **Step 3: Modifikasi GuruDashboard.tsx untuk menampilkan tombol pintas ke Ruang Wali**
Hapus pembatasan `currentUser.kelas_diampu && currentUser.kelas_diampu !== "-"` pada sidebar dan banner, sehingga tombol "📋 Pindah ke Ruang Wali Kelas" selalu aktif jika `onSwitchToWali` diteruskan.

- [ ] **Step 4: Tambahkan Class Selector Dropdown & tombol kembali di WaliDashboard.tsx**
Tambahkan elemen `<select>` kelas binaan di banner atas `WaliDashboard.tsx` agar pengguna dapat memilih kelas mana saja dari `allKelas`, serta pastikan tombol "👨‍🏫 Ke Guru Mapel" aktif memanggil `onSwitchToGuru`.

- [ ] **Step 5: Verifikasi interaksi pergantian mode**
Jalankan `npm run build` untuk memastikan tidak ada kesalahan tipe props atau interface.

---

### Task 2: Standardisasi Penamaan Kelas Angka Romawi (X-A, X-B, dst.)

**Files:**
- Modify: `src/lib/constants/maStudents.ts:1-1450`
- Modify: `src/lib/storage.ts:200-280` (fungsi `sortRombelList` & helper normalisasi kelas)

**Interfaces:**
- Consumes: Daftar kelas MA (`10A`, `10B`, `10C`, `10D`).
- Produces: `SEED_CLASSES_MA = ["X-A", "X-B", "X-C", "X-D"]` dan data siswa dengan `kelas: "X-A"`, `"X-B"`, `"X-C"`, `"X-D"`.
- Normalizer: Mengonversi format lama (`10A`, `10-A`, `10.A`) ke `X-A`, serta mengurutkan Romawi (`VII` -> `VIII` -> `IX` -> `X` -> `XI` -> `XII`).

- [ ] **Step 1: Perbarui data konstanta di `maStudents.ts`**
Ganti `SEED_CLASSES_MA` menjadi `["X-A", "X-B", "X-C", "X-D"]`. Lakukan find & replace terstruktur pada `maStudents.ts`:
  - `"kelas": "10A"` -> `"kelas": "X-A"`
  - `"kelas": "10B"` -> `"kelas": "X-B"`
  - `"kelas": "10C"` -> `"kelas": "X-C"`
  - `"kelas": "10D"` -> `"kelas": "X-D"`

- [ ] **Step 2: Perbarui fungsi `sortRombelList` di `src/lib/storage.ts`**
Pastikan parser urutan rombel mendukung Romawi: VII (7), VIII (8), IX (9), X (10), XI (11), XII (12), dan mengurutkan abjad subkelas (A, B, C, D).

- [ ] **Step 3: Tambahkan migrasi kompatibilitas rombel di `src/lib/storage.ts`**
Pada inisialisasi atau pembacaan siswa/rombel MA di storage, jika ditemukan data lama bernilai `"10A"`, petakan ke `"X-A"`.

- [ ] **Step 4: Jalankan tes impor dan build**
Jalankan `node scripts/test-import-engine.mjs` dan `npm run build` untuk memvalidasi kompatibilitas.

---

### Task 3: Standar KKM Baru & Arsitektur Nilai Ganda (Murni vs Olahan)

**Files:**
- Modify: `src/types/index.ts:110-135`
- Modify: `src/lib/constants/seedData.ts:140-190`
- Modify: `src/lib/storage.ts:500-650` (fungsi perhitungan nilai & simpan batch)

**Interfaces:**
- Consumes: `NilaiMapelItem`, `BobotNilai`.
- Produces:
  - `getStandardKKM(kodeMapel: string, namaMapel?: string): number`
  - Perhitungan dual-grade:
    - Rata-rata Harian Murni: rerata dari tugas harian 1..4 yang terisi.
    - STS Murni & SAS Murni berdiri sendiri.
    - Nilai Akhir Murni = `(rata_harian_murni * bF + sts * bSTS + sas * bSAS) / 100`.
    - Nilai Akhir Olahan = jika nilai akhir murni < KKM maka dikatrol mencapai/melampaui KKM (`Math.max(kkm, na_murni)`).
  - Kolom `self_report_1..4` di `NilaiMapelItem`.

- [ ] **Step 1: Perbarui tipe `NilaiMapelItem` di `src/types/index.ts`**
Tambahkan properti:
  - `self_report_1?: string`, `self_report_2?: string`, `self_report_3?: string`, `self_report_4?: string`
  - `rata_harian_murni?: number`, `rata_harian_olahan?: number`
  - `nilai_uts_olahan?: number`, `nilai_uas_olahan?: number`
  - `nilai_akhir_murni?: number`, `nilai_olahan?: number`

- [ ] **Step 2: Implementasikan `getStandardKKM` di `src/lib/storage.ts`**
KKM = 75 khusus untuk Matematika, IPA, Bahasa Indonesia, dan Bahasa Inggris. KKM = 80 untuk seluruh mata pelajaran lainnya.
Perbarui `SEED_MAPEL_MTS` dan `SEED_MAPEL_MA` di `src/lib/constants/seedData.ts` agar nilai `kkm` default-nya sesuai formula ini.

- [ ] **Step 3: Implementasikan logika kalkulasi ganda di `storage.ts`**
Di fungsi `hitungNilaiAkhir` atau `simpanNilaiBatch`, hitung:
  1. `rata_harian_murni`: rata-rata murni berapapun nilai harian yang diisi.
  2. `nilai_akhir_murni`: pembobotan murni.
  3. `nilai_akhir` (Olahan): dikondisikan di atas/setara KKM jika ada nilai masuk.

- [ ] **Step 4: Verifikasi logika KKM & dual-grade**
Uji skenario perhitungan dengan unit test sederhana di Node/test script.

---

### Task 4: Sesi Terkunci Guru & Alur Kerja 4 Langkah (Workflow Intuisi)

**Files:**
- Create: `src/components/guru/SessionLockModal.tsx`
- Modify: `src/components/guru/GuruDashboard.tsx`
- Modify: `src/components/NilaiMapelTable.tsx`

**Interfaces:**
- Consumes: Sesi login guru, daftar kelas & mapel.
- Produces:
  - Dialog wajib pemilihan Mapel & Kelas saat pertama masuk, mengunci data sesi guru.
  - Stepper 4 langkah intuitif:
    1. Unduh Template
    2. Olah Nilai
    3. Upload Nilai Lokal
    4. Finalisasi / Simpan
  - Kolom *Self Report* wajib pada setiap tugas harian di tabel penilaian.
  - Opsi Simpan Bertahap (Save Draft) tanpa harus menyelesaikan seluruh kelas sekaligus.

- [ ] **Step 1: Buat komponen `SessionLockModal.tsx`**
Dialog modal yang muncul otomatis jika guru belum memilih atau mengunci sesi Mapel dan Kelas. Guru memilih Mapel yang diampu dan Kelas yang dituju, lalu menekan "Kunci Sesi & Mulai Menilai". Menyimpan pilihan ke `localStorage` (`rapor_nusa_locked_session_${guruId}`). Tombol "Ganti Mapel / Kelas" tersedia di bilah atas untuk membuka kunci bila diperlukan.

- [ ] **Step 2: Restrukturisasi alur 4 langkah di `GuruDashboard.tsx`**
Ubah stepper menjadi:
  - Langkah 1: **Unduh Template** (Single Terintegrasi vs Format Bertahap RDM)
  - Langkah 2: **Olah Nilai** (Tabel Nilai Siswa interaktif dengan Nilai Murni, Nilai Olahan, Self Report harian, dan Simpan Bertahap)
  - Langkah 3: **Upload Nilai Lokal** (Impor Excel dengan fitur auto-detect format)
  - Langkah 4: **Finalisasi & Simpan** (Ringkasan, Validasi, Kirim Nilai ke Wali Kelas, Kunci Upload)

- [ ] **Step 3: Tambahkan kolom Self Report dan Nilai Ganda di `NilaiMapelTable.tsx`**
  - Tampilkan kolom input "Self Report / Laporan Mandiri" pada setiap komponen Harian (Harian 1, 2, 3, 4).
  - Tampilkan komparasi transparan Nilai Murni dan Nilai Olahan.
  - Tambahkan tombol "Simpan Bertahap (Draft)" yang memberikan konfirmasi cepat bahwa progres tersimpan.

- [ ] **Step 4: Jalankan verifikasi build**
Pastikan tidak ada regression di `GuruDashboard.tsx` dan `NilaiMapelTable.tsx`.

---

### Task 5: Template Terintegrasi (All-In-One), Modular, & Kunci Upload

**Files:**
- Modify: `src/lib/excel/excelHandler.ts`
- Modify: `src/lib/excel/importEngine.ts`
- Modify: `src/lib/storage.ts`
- Modify: `src/components/ImportNilaiModal.tsx`

**Interfaces:**
- Consumes: `NilaiMapelItem[]`, `isUploadLocked`.
- Produces:
  - Fungsi `downloadTemplateTerintegrasi`: 1 berkas Excel menampung seluruh komponen nilai (PH1-4 beserta Self Report, UTS, SAS, Catatan Mapel).
  - Opsi download bertahap yang tetap tersedia (PH, Sumatif/STS, SAS).
  - Fitur Kunci Upload: `isUploadLocked(madrasahId, kodeMapel, kelas)` & `setUploadLocked(madrasahId, kodeMapel, kelas, boolean)`.
  - Penolakan upload pada berkas jika status terkunci.
  - Pembersihan bug parsing nilai (whitespace, tipe data number/string, string kosong vs nol).

- [ ] **Step 1: Implementasikan `downloadTemplateTerintegrasi` di `excelHandler.ts`**
Buat fungsi template terintegrasi Excel yang memuat kolom:
`["NIS", "Nama Siswa", "Harian 1", "Self Report 1", "Harian 2", "Self Report 2", "Harian 3", "Self Report 3", "Harian 4", "Self Report 4", "STS (UTS)", "SAS (UAS)", "Catatan Mapel"]`.
Desain header rapi, sel terkunci untuk NIS & Nama, dan baris judul materi.

- [ ] **Step 2: Tambahkan state Kunci Upload di `src/lib/storage.ts`**
Implementasikan fungsi `isUploadLocked` dan `setUploadLocked` dengan penyimpanan di localStorage (`rapor_nusa_upload_lock_${mid}_${mapel}_${kelas}`).

- [ ] **Step 3: Perkuat parser di `importEngine.ts` & cegah upload jika terkunci**
  - Pada `ImportNilaiModal.tsx`, sebelum membuka file atau memproses, cek status `isUploadLocked`. Jika terkunci, tampilkan banner merah peringatan dan nonaktifkan tombol submit.
  - Parser mengenali kolom Self Report dari template terintegrasi dan memasukannya ke `self_report_1..4`.

- [ ] **Step 4: Jalankan test suite import**
Jalankan `node scripts/test-import-engine.mjs` untuk memverifikasi seluruh 12 skenario tetap lulus 100%.

---

### Task 6: Penghapusan Tuntas Modul P5RA & Rapor Bersih Transparan

**Files:**
- Modify: `src/components/wali/WaliDashboard.tsx` (hapus tab p5ra)
- Modify: `src/components/CetakRaporModal.tsx` (hapus tab p5ra)
- Modify: `src/components/rapor/RaporMtsTemplate.tsx`
- Modify: `src/components/rapor/RaporMaTemplate.tsx`
- Modify: `src/lib/storage.ts`

**Interfaces:**
- Consumes: Data nilai siswa, cetak rapor.
- Produces:
  - Tab P5RA dan fungsi penyimpanannya dihilangkan dari dashboard dan modal cetak.
  - Lembar Rapor MTs & MA menampilkan 4 nilai murni transparan:
    1. Rata-rata Harian Murni (PH)
    2. Nilai UTS (STS)
    3. Nilai SAS
    4. Nilai Akhir
  - KKTP dan KKM **tidak ditampilkan** pada lembar cetakan rapor.

- [ ] **Step 1: Hapus tab dan render P5RA dari `WaliDashboard.tsx`**
Hapus opsi `"p5ra"` dari state `activeTab`, hilangkan tombol tab ke-4, dan buang seluruh blok antarmuka pengisian P5RA.

- [ ] **Step 2: Hapus tab dan render P5RA dari `CetakRaporModal.tsx`**
Hapus tab P5RA dari modal cetak rapor sehingga navigasi cetak hanya berfokus pada Lembar Rapor Hasil Belajar dan Cover Rapor.

- [ ] **Step 3: Tata ulang tabel Capaian Nilai di `RaporMtsTemplate.tsx`**
Tampilkan 4 kolom nilai murni secara transparan:
  - Rata-rata Harian Murni
  - UTS (STS)
  - SAS
  - Nilai Akhir
Pastikan tidak ada kolom atau keterangan KKTP dan KKM di lembar rapor.

- [ ] **Step 4: Tata ulang tabel Capaian Nilai di `RaporMaTemplate.tsx`**
Terapkan 4 kolom nilai murni yang sama pada mapel umum dan keagamaan MA.

- [ ] **Step 5: Verifikasi tampilan rapor cetak**
Pastikan tidak ada error sintaks dan layout halaman tunggal tetap pas saat dicetak.

---

### Task 7: Penilaian LDP (EDP & ADP) Khusus MA & Aturan Leger

**Files:**
- Modify: `src/components/rapor/RaporMaTemplate.tsx`
- Modify: `src/components/NilaiMapelTable.tsx`
- Modify: `src/lib/storage.ts` (fungsi `getLeggerDataByKelas`)
- Modify: `src/components/LeggerModal.tsx`

**Interfaces:**
- Consumes: Mapel EDP & ADP, sub-skills bahasa.
- Produces:
  - Rapor LDP di MA diposisikan terpisah layaknya ekstrakurikuler/keterampilan bahasa:
    - EDP: Reading, Writing, Listening, Speaking.
    - ADP: Qira'ah, Kitabah, Istima', Kalam.
    - Tidak berupa satu nilai angka tunggal.
  - Pengecualian Leger: EDP dan ADP dikecualikan total dari Leger (tidak masuk kolom dan tidak masuk kalkulasi total/rata-rata).
  - Nilai di Leger: Hanya Nilai Akhir Olahan (>= KKM).

- [ ] **Step 1: Pisahkan penilaian EDP & ADP di `RaporMaTemplate.tsx`**
Keluarkan EDP dan ADP dari tabel utama mata pelajaran akademik. Tampilkan bagian tersendiri: "LAYANAN PENGEMBANGAN BAHASA (LDP)" dengan tabel 4 skill berbahasa:
  - EDP: Reading, Writing, Listening, Speaking
  - ADP: Qira'ah (قراءة), Kitabah (كتابة), Istima' (استماع), Kalam (كلام)
Tampilkan predikat capaian per sub-skill tanpa mereduksinya menjadi satu angka tunggal di tabel akademik utama.

- [ ] **Step 2: Sesuaikan input sub-skill di `NilaiMapelTable.tsx`**
Untuk mapel EDP, labeli 4 kolom sub-skill: Reading, Writing, Listening, Speaking.
Untuk mapel ADP, labeli 4 kolom sub-skill: Qira'ah, Kitabah, Istima', Kalam.

- [ ] **Step 3: Filter Leger di `getLeggerDataByKelas` (`src/lib/storage.ts`)**
Keluarkan mata pelajaran EDP dan ADP dari pemetaan Leger:
```ts
const mapelList = rawMapelList.filter(m => {
  const code = (m.kode_mapel || "").toUpperCase();
  return code !== "EDP" && code !== "ADP";
});
```
Pastikan nilai yang disajikan di setiap sel dan ranking adalah Nilai Akhir Olahan.

- [ ] **Step 4: Sesuaikan judul dan tampilan kolom di `LeggerModal.tsx`**
Pastikan header menegaskan bahwa nilai capaian adalah Nilai Akhir Olahan, dan mapel EDP/ADP tidak tercantum.

---

### Task 8: Verifikasi Komprehensif, Build Uji & Penyelesaian

**Files:**
- Test: `scripts/test-import-engine.mjs`
- Build: Next.js Production Build (`npm run build`)

- [ ] **Step 1: Jalankan pengujian otomatis impor**
Jalankan `node scripts/test-import-engine.mjs` dan pastikan 12/12 skenario lulus.

- [ ] **Step 2: Jalankan `npm run build`**
Pastikan build Next.js lokal sukses 100% tanpa error TypeScript atau kompilasi.

- [ ] **Step 3: Uji fungsionalitas end-to-end**
Verifikasi alur: Login Guru -> Penguncian Sesi -> Unduh Template Terintegrasi -> Olah Nilai (Self Report & Dual Grade) -> Upload -> Finalisasi -> Switch Ruang Wali -> Cek Leger (tanpa EDP/ADP) -> Cetak Rapor (transparan 4 nilai murni, tanpa KKM/KKTP/P5RA).
