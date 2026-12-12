"use client";

import React, { useState } from "react";
import {
  BookOpen,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Plus,
  Save,
  Trash2,
  Users,
} from "lucide-react";
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  DataTable,
  DataTableColumn,
  EmptyState,
  FormField,
  getFormInputClass,
  HelpTooltip,
  ProgressBar,
  Skeleton,
  StatCard,
  StatsCardSkeleton,
  Stepper,
  StepItem,
  TableSkeleton,
  Tabs,
  Toast,
} from "@/components/ui";

interface SampleNilaiRow {
  nis: string;
  nama: string;
  kelas: string;
  ph1: number;
  ph2: number;
  sas: number;
  na: number;
  status: "selesai" | "sebagian" | "belum";
}

const SAMPLE_ROWS: SampleNilaiRow[] = [
  { nis: "261001", nama: "Ahmad Fauzi", kelas: "VII-A", ph1: 86, ph2: 88, sas: 90, na: 88, status: "selesai" },
  { nis: "261002", nama: "Aisyah Rahmawati", kelas: "VII-A", ph1: 92, ph2: 90, sas: 94, na: 92, status: "selesai" },
  { nis: "261003", nama: "Budi Santoso", kelas: "VII-A", ph1: 72, ph2: 74, sas: 0, na: 75, status: "sebagian" },
  { nis: "261004", nama: "Citra Dewi Lestari", kelas: "VII-A", ph1: 0, ph2: 0, sas: 0, na: 0, status: "belum" },
];

export default function DevUiShowcasePage() {
  const [activeTab, setActiveTab] = useState("komponen");
  const [activeStep, setActiveStep] = useState<number>(2);
  const [tableState, setTableState] = useState<"data" | "loading" | "empty">("data");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toastVisible, setToastVisible] = useState(true);
  const [bobotInput, setBobotInput] = useState("90");

  const steps: StepItem[] = [
    { id: 1, label: "Pilih Kelas", status: activeStep > 1 ? "done" : activeStep === 1 ? "current" : "pending" },
    { id: 2, label: "Atur Bobot", status: activeStep > 2 ? "done" : activeStep === 2 ? "current" : "pending" },
    { id: 3, label: "Isi Nilai", status: activeStep > 3 ? "done" : activeStep === 3 ? "current" : "pending" },
    { id: 4, label: "Kirim ke Wali", status: activeStep === 4 ? "current" : "pending" },
  ];

  const columns: DataTableColumn<SampleNilaiRow>[] = [
    {
      key: "nama",
      header: "Nama Siswa",
      widthClass: "min-w-[200px]",
      render: row => (
        <div>
          <div className="font-semibold text-[var(--mcm-text)]">{row.nama}</div>
          <div className="text-[12px] text-[var(--mcm-text-muted)] tabular-nums">
            NIS {row.nis} &bull; {row.kelas}
          </div>
        </div>
      ),
    },
    { key: "ph1", header: "PH 1", align: "center", tabular: true, render: r => (r.ph1 > 0 ? r.ph1 : "-") },
    { key: "ph2", header: "PH 2", align: "center", tabular: true, render: r => (r.ph2 > 0 ? r.ph2 : "-") },
    { key: "sas", header: "SAS", align: "center", tabular: true, render: r => (r.sas > 0 ? r.sas : "-") },
    {
      key: "na",
      header: "Nilai Akhir",
      align: "center",
      tabular: true,
      render: r => (
        <span className="font-semibold text-[var(--mcm-primary)]">
          {r.na > 0 ? r.na : "-"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "left",
      render: r =>
        r.status === "selesai" ? (
          <Badge tone="success">Selesai</Badge>
        ) : r.status === "sebagian" ? (
          <Badge tone="warning">Sebagian</Badge>
        ) : (
          <Badge tone="neutral">Belum Dimulai</Badge>
        ),
    },
  ];

  const bobotNum = Number(bobotInput);
  const bobotError =
    !Number.isFinite(bobotNum) || bobotNum !== 100
      ? `Total bobot saat ini ${bobotInput || 0}%. Sesuaikan hingga tepat 100% agar nilai dapat disimpan.`
      : undefined;

  return (
    <main className="min-h-screen bg-[var(--mcm-bg)] text-[var(--mcm-text)] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header Showcase */}
        <div className="space-y-3">
          <Breadcrumb
            items={[
              { label: "Rapor Nusa", href: "/" },
              { label: "Dev", href: "/dev/ui" },
              { label: "Design System — Modern Clean Madrasah" },
            ]}
          />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-[var(--mcm-text)]">
                Modern Clean Madrasah UI Kit
              </h1>
              <p className="text-[14px] text-[var(--mcm-text-muted)] max-w-2xl">
                Rujukan visual dan seluruh komponen reusable Rapor Nusa. Satu elemen fokus per
                layar, kontras WCAG AA, angka tabular, dan target sentuh minimal 44px.
              </p>
            </div>
            <Button variant="primary" leftIcon={<Download className="w-4 h-4" />}>
              Unduh Template Nilai
            </Button>
          </div>
        </div>

        {/* 1. Token Warna */}
        <Card>
          <CardHeader
            title="1. Palet Warna & Token"
            description="Hijau tua primer, krem sekunder, amber peringatan lembut, merah khusus galat nyata, abu netral belum dimulai."
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4">
            {[
              { name: "Primer", hex: "#14532d", cls: "bg-[var(--mcm-primary)] text-white" },
              { name: "Krem Sekunder", hex: "#faf7f0", cls: "bg-[var(--mcm-cream)] text-[var(--mcm-text)] border border-[var(--mcm-cream-border)]" },
              { name: "Sukses", hex: "#ecfdf5", cls: "bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)] border border-[var(--mcm-success-border)]" },
              { name: "Amber Lembut", hex: "#fffbeb", cls: "bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border border-[var(--mcm-warning-border)]" },
              { name: "Galat Nyata", hex: "#fef2f2", cls: "bg-[var(--mcm-danger-bg)] text-[var(--mcm-danger-text)] border border-[var(--mcm-danger-border)]" },
              { name: "Abu Netral", hex: "#f1f5f9", cls: "bg-[var(--mcm-neutral-bg)] text-[var(--mcm-neutral-text)] border border-[var(--mcm-neutral-border)]" },
            ].map(swatch => (
              <div
                key={swatch.name}
                className={`rounded-[var(--mcm-radius-sm)] p-3.5 space-y-1 ${swatch.cls}`}
              >
                <div className="text-[13px] font-semibold">{swatch.name}</div>
                <div className="text-[12px] opacity-80 font-mono">{swatch.hex}</div>
              </div>
            ))}
          </div>
        </Card>

        {/* 2. Hierarki Kartu & StatCard */}
        <section className="space-y-3">
          <h2 className="text-[18px] font-semibold text-[var(--mcm-text)]">
            2. Hierarki Kartu &amp; StatCard (Satu Elemen Menonjol)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              featured
              label="Progres Penilaian MTs"
              value="68%"
              helper="24 dari 35 rombel selesai"
              icon={<BookOpen className="w-5 h-5" />}
              statusLabel="Aktif"
              statusTone="success"
            />
            <StatCard
              label="Total Siswa"
              value="1.280"
              helper="35 rombel aktif"
              icon={<GraduationCap className="w-5 h-5" />}
            />
            <StatCard
              label="Guru Mapel"
              value="86"
              helper="17 mapel KMA 1503"
              icon={<Users className="w-5 h-5" />}
            />
            <StatCard
              label="Perlu Tindak Lanjut"
              value="11"
              helper="Rombel belum dikirim"
              icon={<FileSpreadsheet className="w-5 h-5" />}
              statusLabel="Draf"
              statusTone="warning"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <Card variant="featured">
              <CardHeader title="Card Featured" description="Fokus utama layar." />
            </Card>
            <Card variant="cream">
              <CardHeader title="Card Cream" description="Panel konteks / ringkasan hangat." />
            </Card>
            <Card variant="muted">
              <CardHeader title="Card Muted" description="Informasi pendukung berbobot rendah." />
            </Card>
          </div>
        </section>

        {/* 3. Button & Badge */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-4">
            <CardHeader
              title="3. Button"
              description="Kata kerja jelas, target sentuh >=44px."
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="primary" leftIcon={<Save className="w-4 h-4" />}>
                Simpan Nilai
              </Button>
              <Button variant="secondary" leftIcon={<FileSpreadsheet className="w-4 h-4" />}>
                Buka Leger
              </Button>
              <Button variant="cream" leftIcon={<Plus className="w-4 h-4" />}>
                Tambah Siswa
              </Button>
              <Button variant="ghost">Batalkan</Button>
              <Button
                variant="danger"
                leftIcon={<Trash2 className="w-4 h-4" />}
                onClick={() => setConfirmOpen(true)}
              >
                Hapus Data
              </Button>
              <Button variant="primary" loading>
                Menyimpan
              </Button>
            </div>
          </Card>

          <Card className="space-y-4">
            <CardHeader
              title="4. Badge Status & Sidebar Count"
              description="Status selalu menggabungkan ikon + teks; hitungan netral tanpa warna mencolok."
            />
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">Belum Dimulai</Badge>
                <Badge tone="info">Draf Tersimpan</Badge>
                <Badge tone="success">Terkirim</Badge>
                <Badge tone="warning">Mendekati Tenggat</Badge>
                <Badge tone="danger">Gagal Simpan</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--mcm-border)]">
                <span className="text-[13px] text-[var(--mcm-text-muted)] mr-1">
                  Badge hitungan sidebar:
                </span>
                <Badge kind="count" tone="neutral">35</Badge>
                <Badge kind="count" tone="neutral">86</Badge>
                <Badge kind="count" tone="neutral">1280</Badge>
                <Badge kind="count" tone="warning">0/45</Badge>
              </div>
            </div>
          </Card>
        </div>

        {/* 5. ProgressBar (termasuk 0%) & Stepper */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-4">
            <CardHeader
              title="5. ProgressBar"
              description="Track dan penanda tetap terlihat jelas walau progres masih 0%."
            />
            <div className="space-y-3.5">
              <ProgressBar value={0} label="Kelas VII-A (Belum Dimulai)" detail="0 / 38 siswa (0%)" tone="neutral" />
              <ProgressBar value={45} label="Kelas VII-B (Sedang Diisi)" detail="17 / 38 siswa (45%)" tone="warning" />
              <ProgressBar value={100} label="Kelas VII-C (Selesai)" detail="38 / 38 siswa (100%)" tone="success" />
            </div>
          </Card>

          <Card className="space-y-4">
            <CardHeader
              title="6. Stepper & Tabs"
              description="Navigasi langkah kerja dan tab responsif."
            />
            <Stepper
              steps={steps}
              onStepClick={id => setActiveStep(Number(id))}
            />
            <Tabs
              activeId={activeTab}
              onChange={setActiveTab}
              items={[
                { id: "komponen", label: "Daftar Nilai", badge: 35 },
                { id: "leger", label: "Leger Kelas", badge: "Baru", badgeTone: "info" },
                { id: "rekap", label: "Belum Lengkap", badge: 4, badgeTone: "warning" },
              ]}
            />
          </Card>
        </div>

        {/* 7. FormField & Toast */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-4">
            <CardHeader
              title="7. FormField (Galat Inline)"
              description="Pesan galat menyebutkan penyebab dan solusi secara singkat."
              action={
                <HelpTooltip
                  title="Aturan Bobot"
                  content="Gabungan Formatif, STS, dan SAS wajib berjumlah tepat 100%."
                />
              }
            />
            <FormField
              id="demo-bobot"
              label="Total Bobot Penilaian (%)"
              required
              helper="Ubah ke 100 untuk melihat kondisi valid."
              error={bobotError}
            >
              <input
                id="demo-bobot"
                type="number"
                value={bobotInput}
                onChange={e => setBobotInput(e.target.value)}
                aria-invalid={Boolean(bobotError)}
                className={getFormInputClass(Boolean(bobotError), "tabular-nums")}
              />
            </FormField>
          </Card>

          <Card className="space-y-3">
            <CardHeader
              title="8. Toast & ConfirmDialog"
              description="Umpan balik aksi non-blokir dan konfirmasi untuk hapus/timpa."
            />
            {toastVisible ? (
              <Toast
                tone="success"
                title="Nilai Kelas VII-A berhasil disimpan"
                description="38 nilai siswa telah diperbarui dan siap dilihat di Leger."
                onClose={() => setToastVisible(false)}
              />
            ) : (
              <Button variant="secondary" onClick={() => setToastVisible(true)}>
                Tampilkan Toast Lagi
              </Button>
            )}
            <Toast
              tone="danger"
              title="Gagal mengirim nilai ke Wali Kelas"
              description="3 siswa belum memiliki nilai SAS. Lengkapi nilai yang kosong lalu coba kirim ulang."
            />
          </Card>
        </div>

        {/* 9. DataTable (Header & Kolom Pertama Sticky) + EmptyState + Skeleton */}
        <Card className="space-y-4">
          <CardHeader
            title="9. DataTable (Sticky Header & Kolom Pertama)"
            description="Coba ganti status tampilan untuk melihat Data, Skeleton, dan EmptyState."
            action={
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={tableState === "data" ? "primary" : "secondary"}
                  onClick={() => setTableState("data")}
                >
                  Tampilkan Data
                </Button>
                <Button
                  size="sm"
                  variant={tableState === "loading" ? "primary" : "secondary"}
                  onClick={() => setTableState("loading")}
                >
                  Lihat Skeleton
                </Button>
                <Button
                  size="sm"
                  variant={tableState === "empty" ? "primary" : "secondary"}
                  onClick={() => setTableState("empty")}
                >
                  Lihat Kosong
                </Button>
              </div>
            }
          />
          <DataTable
            caption="Contoh tabel nilai siswa kelas VII-A"
            columns={columns}
            data={tableState === "empty" ? [] : SAMPLE_ROWS}
            rowKey={row => row.nis}
            loading={tableState === "loading"}
            emptyTitle="Belum ada nilai siswa"
            emptyDescription="Mulai isi nilai secara langsung atau unggah template Excel untuk kelas ini."
            emptyAction={
              <Button variant="primary" onClick={() => setTableState("data")}>
                Muat Data Contoh
              </Button>
            }
          />
        </Card>

        {/* 10. Skeleton & EmptyState Mandiri */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-3">
            <CardHeader title="10. Skeleton Primitives" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-10 w-full" />
            </div>
            <StatsCardSkeleton count={2} />
            <TableSkeleton rows={2} cols={4} />
          </Card>

          <Card className="space-y-3">
            <CardHeader title="11. EmptyState Mandiri" />
            <EmptyState
              title="Belum ada Leger yang dipilih"
              description="Pilih rombel pada daftar kelas di atas untuk melihat rekap nilai siswa."
              action={<Button variant="secondary">Pilih Rombel</Button>}
            />
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Hapus data nilai ini?"
        description="Tindakan ini akan menghapus seluruh nilai siswa pada kelas terpilih dan tidak dapat dibatalkan."
        confirmLabel="Hapus Nilai"
        cancelLabel="Batal"
        tone="danger"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          setToastVisible(true);
        }}
      />
    </main>
  );
}
