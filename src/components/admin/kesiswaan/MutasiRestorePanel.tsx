"use client";

import React, { useMemo, useState, useEffect } from "react";
import { MadrasahId, SchoolConfig, Siswa } from "@/types";
import { getSiswaLifecycle, restoreSiswa } from "@/lib/storage";
import { downloadMutasiExcel } from "@/lib/excel/alumniExcel";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  FormField,
  Tabs,
  getFormInputClass,
} from "@/components/ui";
import { FileSpreadsheet, History, RotateCcw, Search } from "lucide-react";

interface Props {
  madrasahId: MadrasahId;
  config: SchoolConfig;
  sortedKelas: string[];
  preselectedStudent?: Siswa | null;
  refreshTick?: number;
  onViewHistory: (student: Siswa) => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export default function MutasiRestorePanel({
  madrasahId,
  config,
  sortedKelas,
  preselectedStudent,
  refreshTick = 0,
  onViewHistory,
  onSuccess,
  onError,
}: Props) {
  const [tab, setTab] = useState<"mutasi_keluar" | "terhapus">("mutasi_keluar");
  const [query, setQuery] = useState("");
  const [restoreTarget, setRestoreTarget] = useState<Siswa | null>(null);
  const [restoreKelas, setRestoreKelas] = useState("");
  const [restoreAlasan, setRestoreAlasan] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [exporting, setExporting] = useState(false);

  const archived = useMemo(() => {
    void refreshTick;
    return getSiswaLifecycle(madrasahId).filter(
      (s) => s.status === "mutasi_keluar" || s.status === "terhapus"
    );
  }, [madrasahId, refreshTick]);

  const mutasiCount = archived.filter((s) => s.status === "mutasi_keluar").length;
  const trashCount = archived.filter((s) => s.status === "terhapus").length;

  useEffect(() => {
    if (preselectedStudent && (preselectedStudent.status === "mutasi_keluar" || preselectedStudent.status === "terhapus")) {
      setTab(preselectedStudent.status);
      setRestoreTarget(preselectedStudent);
      setRestoreKelas(preselectedStudent.kelas_terakhir || preselectedStudent.kelas || sortedKelas[0] || "");
      setRestoreAlasan("");
    }
  }, [preselectedStudent, sortedKelas]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return archived.filter((s) => {
      if (s.status !== tab) return false;
      if (!q) return true;
      return (
        s.nama_siswa.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        (s.kelas_terakhir || s.kelas || "").toLowerCase().includes(q) ||
        (s.alasan_keluar || "").toLowerCase().includes(q)
      );
    });
  }, [archived, tab, query]);

  const openRestore = (s: Siswa) => {
    setRestoreTarget(s);
    setRestoreKelas(s.kelas_terakhir || s.kelas || sortedKelas[0] || "");
    setRestoreAlasan("");
  };

  const handleConfirmRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const res = await restoreSiswa(
        madrasahId,
        restoreTarget.id,
        restoreKelas,
        restoreAlasan.trim() || "Pemulihan siswa ke daftar aktif"
      );
      if (!res.success) {
        onError(res.message);
        return;
      }
      setRestoreTarget(null);
      onSuccess(res.message);
    } finally {
      setRestoring(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const fileName = await downloadMutasiExcel(config, archived);
      onSuccess(`Berhasil mengunduh ${fileName} (${archived.length} data).`);
    } catch (err: any) {
      onError("Gagal mengekspor rekap mutasi: " + (err?.message || String(err)));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card variant="default" className="space-y-4">
        <CardHeader
          title="Mutasi Keluar & Restore Siswa"
          description="Seluruh siswa yang dihapus karena mutasi keluar atau salah hapus tetap tersimpan di database agar nilai & rapornya tidak pernah hilang. Pulihkan kapan saja dalam satu klik."
          action={
            <Button
              variant="secondary"
              size="sm"
              loading={exporting}
              disabled={archived.length === 0}
              onClick={handleExport}
              leftIcon={<FileSpreadsheet className="w-4 h-4" />}
            >
              Unduh Rekap (.xlsx)
            </Button>
          }
        />
        <div className="flex flex-wrap gap-3 items-center justify-between pt-3 border-t border-[var(--mcm-border)]">
          <Tabs
            ariaLabel="Filter jenis arsip siswa"
            activeId={tab}
            onChange={(id) => setTab(id as "mutasi_keluar" | "terhapus")}
            items={[
              { id: "mutasi_keluar", label: "Mutasi Keluar", badge: mutasiCount },
              { id: "terhapus", label: "Arsip Terhapus (Restore)", badge: trashCount },
            ]}
          />
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, NIS, alasan..."
              className={`${getFormInputClass(false)} pl-9`}
            />
          </div>
        </div>
      </Card>

      <Card variant="featured" className="p-0 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title={tab === "mutasi_keluar" ? "Belum Ada Siswa Mutasi Keluar" : "Arsip Terhapus Kosong"}
              description="Setiap siswa yang dinonaktifkan dari menu Database Siswa akan muncul aman di sini dan dapat dipulihkan."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-[var(--mcm-surface-muted)] border-b border-[var(--mcm-border)] text-left">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nama Siswa</th>
                  <th className="px-3 py-3 font-semibold">Kelas Terakhir</th>
                  <th className="px-3 py-3 font-semibold">Tanggal</th>
                  <th className="px-3 py-3 font-semibold">Alasan & Tujuan</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mcm-border)]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--mcm-surface-muted)]/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[var(--mcm-text)]">{s.nama_siswa}</p>
                      <p className="text-[11px] text-[var(--mcm-text-muted)] tabular-nums">NIS {s.nis} • NISN {s.nisn || "-"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge kind="count" tone="neutral">{s.kelas_terakhir || s.kelas}</Badge>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-[12px] text-[var(--mcm-text-muted)]">
                      {s.tanggal_keluar || (s.deleted_at ? s.deleted_at.slice(0, 10) : "-")}
                    </td>
                    <td className="px-3 py-3 text-[12px] text-[var(--mcm-text-muted)]">
                      <p>{s.alasan_keluar || "-"}</p>
                      {s.sekolah_tujuan && <p className="italic">Tujuan: {s.sekolah_tujuan}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => onViewHistory(s)} leftIcon={<History className="w-3.5 h-3.5" />}>
                          Riwayat
                        </Button>
                        <Button variant="primary" size="sm" onClick={() => openRestore(s)} leftIcon={<RotateCcw className="w-3.5 h-3.5" />}>
                          Pulihkan
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {restoreTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleConfirmRestore}
            className="w-full max-w-md rounded-[var(--mcm-radius-lg)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] p-5 space-y-4"
          >
            <div>
              <h4 className="text-[16px] font-bold text-[var(--mcm-text)]">Pulihkan Data Siswa</h4>
              <p className="text-[13px] text-[var(--mcm-text-muted)]">
                {restoreTarget.nama_siswa} • NIS {restoreTarget.nis}. Seluruh nilai & rapor lama akan terhubung kembali secara otomatis.
              </p>
            </div>
            <FormField id="restore-kelas" label="Masukkan Kembali ke Kelas">
              <select
                id="restore-kelas"
                value={restoreKelas}
                onChange={(e) => setRestoreKelas(e.target.value)}
                className={getFormInputClass(false)}
              >
                {sortedKelas.map((k) => (
                  <option key={k} value={k}>Kelas {k}</option>
                ))}
              </select>
            </FormField>
            <FormField id="restore-alasan" label="Catatan Pemulihan (Opsional)">
              <input
                id="restore-alasan"
                value={restoreAlasan}
                onChange={(e) => setRestoreAlasan(e.target.value)}
                placeholder="Mis. salah hapus / mutasi masuk kembali"
                className={getFormInputClass(false)}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
              <Button type="button" variant="secondary" onClick={() => setRestoreTarget(null)}>Batal</Button>
              <Button type="submit" variant="primary" loading={restoring}>Ya, Pulihkan Siswa</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
