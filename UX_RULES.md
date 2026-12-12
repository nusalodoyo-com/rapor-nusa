# UX_RULES.md — Panduan UX & Copywriting Rapor Nusa

## 1. Istilah & Bahasa (Copywriting)
- Tulis **"Leger"** (bukan *Legger*).
- Label tombol wajib berupa **kata kerja jelas** (contoh: *Simpan Nilai*, *Unduh Template*, *Hapus Data*, bukan *OK* atau *Proses*).
- Pesan galat wajib memuat **penyebab + solusi** (contoh: *"Total bobot 90%. Sesuaikan hingga tepat 100% sebelum menyimpan."*).
- Hindari jargon teknis (*cache*, *payload*, *hydrate*, *diff*) di antarmuka guru/wali; pakai istilah sekolah yang lugas.

## 2. Tata Letak & Anti-Duplikasi
- **Pemilih lembaga (MTs / MA)** hanya berada di **topbar** — jangan diulang di sidebar atau badan halaman.
- **Nama pengguna** tampil **sekali** di menu/chip profil topbar — jangan diulang sebagai banner besar di atas setiap halaman.
- **Tidak ada tombol/aksi duplikat** pada layar yang sama (misal dua tombol *Cetak Rapor* atau dua tombol *Pengaturan* berdekatan).
- Satu aksi primer (`Button variant="primary"`) per tampilan; aksi lainnya gunakan `secondary`, `cream`, atau `ghost`.

## 3. Badge Sidebar (Tepat Dua Jenis)
1. **Hitungan netral** (`Badge kind="count" tone="neutral"`): jumlah rombel, guru, siswa, atau mapel.
2. **Progres / peringatan** (`Badge kind="status" tone="success|warning|danger"`): status selesai, draf berjalan, atau perlu tindakan.

## 4. Aksesibilitas & Status
- **Status tidak boleh hanya warna**: selalu padukan ikon + teks singkat (contoh ikon centang + *Selesai*, ikon peringatan + *Belum Lengkap*).
- **Target sentuh minimal `44×44px`** untuk seluruh tombol, tab, input, dan kontrol interaktif terutama di perangkat sentuh.
- Kontras teks memenuhi **WCAG AA** (`>= 4.5:1`); semua angka tabel dan metrik memakai `tabular-nums`.
- Hormati `prefers-reduced-motion`: tanpa animasi berlebihan yang mengganggu pemindaian data.

## 5. Responsivitas (360px / 768px / 1280px)
- **360px (Mobile)**: tidak ada overflow horizontal halaman; form tersusun vertikal; navigasi berupa drawer; tabel dalam wadah scroll terkendali.
- **768px (Tablet)**: sidebar dapat diciutkan; toolbar ringkas tanpa terpotong.
- **1280px (Desktop)**: ruang utama luas untuk tabel nilai dengan header & kolom pertama sticky.

## 6. Kelengkapan Status Setiap Halaman
Setiap halaman fungsional wajib menyediakan 5 kondisi standar:
1. **Skeleton** saat memuat data (`Skeleton` / `TableSkeleton`).
2. **EmptyState** saat data kosong atau hasil pencarian nihil.
3. **Galat** dengan penyebab + solusi (`Toast tone="danger"` / `FormField error`).
4. **Toast aksi** untuk konfirmasi simpan, impor, atau kirim data.
5. **ConfirmDialog** sebelum setiap aksi **hapus** atau **timpa** data.
