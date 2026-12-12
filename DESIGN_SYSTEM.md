# DESIGN_SYSTEM.md — Modern Clean Madrasah (Rapor Nusa)

Sumber token tunggal: `src/styles/tokens.css` (diimpor oleh `src/app/globals.css`).
Showcase interaktif seluruh komponen: route `/dev/ui`.

## 1. Token Inti
- **Warna Primer & Sekunder**: `--mcm-primary` (`#14532d` hijau tua madrasah), `--mcm-primary-hover` (`#166534`), `--mcm-cream` (`#faf7f0` krem hangat sekunder), `--mcm-bg` (`#f8f7f4` kanvas), `--mcm-surface` (`#ffffff`).
- **Warna Semantik**:
  - `neutral` (`#f1f5f9` / `#475569`): belum dimulai atau hitungan netral.
  - `info` (`#eff6ff` / `#1d4ed8`): informasi netral/kontekstual.
  - `success` (`#ecfdf5` / `#14532d`): selesai, valid, atau tuntas.
  - `warning` (`#fffbeb` / `#92400e`): amber = peringatan lembut / draf berjalan.
  - `danger` (`#fef2f2` / `#991b1b`): merah **HANYA** untuk galat nyata atau lewat tenggat.
- **Tipografi**: Sans-serif `Inter` / `Plus Jakarta Sans`, dasar `15px` (`--mcm-text-base`), rasio kontras minimal WCAG AA (`>= 4.5:1`), gunakan `tabular-nums` untuk semua nilai, NIS, bobot, dan statistik.
- **Bentuk, Spasi & Elevasi**: Tanpa neo-brutalism (dilarang border tebal `>=2px` hitam atau bayangan keras). Radius `10–14px` (`--mcm-radius-sm/md/lg`), spasi skala `4/8px` (`--mcm-space-1..8`), bayangan halus (`--mcm-shadow-xs..lg`).

## 2. Hierarki Visual
- Setiap layar memiliki **satu elemen paling menonjol** (`Card variant="featured"` atau satu CTA `Button variant="primary"`).
- Jangan beri bobot visual sama pada semua kartu: bedakan `featured`, `default`, `cream`, dan `muted`.
- Data padat (35 rombel, 86 guru, 1.280 siswa, 17 mapel) harus tetap lega dengan padding konsisten dan pembatas tipis `1px`.

## 3. Komponen Reusable (`src/components/ui`)
Impor dari `@/components/ui`:
- `Button`: `primary | secondary | cream | ghost | danger`; `sm | md | lg`; `loading`; target sentuh `>=44px`.
- `Badge`: `tone="neutral|info|success|warning|danger"`; `kind="status"` (ikon + teks) atau `kind="count"` (angka netral).
- `Card` & `CardHeader`: `variant="default|featured|cream|muted"`.
- `StatCard`: KPI ringkas `tabular-nums` dengan opsi `featured`.
- `ProgressBar`: track & penanda selalu terlihat jelas walau `0%`.
- `EmptyState`: ikon + judul + penjelasan 1 kalimat + aksi opsional.
- `Toast`: umpan balik aksi non-blokir (`role="status"`/`"alert"`).
- `ConfirmDialog`: dialog wajib untuk aksi hapus atau timpa data.
- `Skeleton` (`TableSkeleton`, `StatsCardSkeleton`): pemuatan tanpa lonjakan tata letak.
- `Tabs`, `Breadcrumb`, `Stepper`: navigasi horizontal responsif.
- `DataTable`: header & kolom pertama sticky, `role="region"` dapat di-scroll keyboard.
- `FormField` + `getFormInputClass`: label jelas, bantuan singkat, galat inline.
- `HelpTooltip`: penjelasan tambahan on-demand.

## 4. Aturan Pakai
- Gunakan variabel CSS `--mcm-*` atau komponen `@/components/ui`; hindari warna hex acak atau kelas `retro-*` baru.
- Jangan ubah logika bisnis, impor nilai (merge/pratinjau/rollback), skema DB, atau API saat merapikan UI.
