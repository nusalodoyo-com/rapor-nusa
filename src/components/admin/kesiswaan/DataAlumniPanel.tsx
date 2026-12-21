"use client";

import React, { useMemo, useState } from "react";
import { MadrasahId, SchoolConfig, Siswa } from "@/types";
import { getSiswaLifecycle, restoreSiswa, updateAlumniInfo } from "@/lib/storage";
import { downloadAlumniExcel } from "@/lib/excel/alumniExcel";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  FormField,
  getFormInputClass,
} from "@/components/ui";
import { FileSpreadsheet, History, Pencil, RotateCcw, Search } from "lucide-react";

interface Props {
  madrasahId: MadrasahId;
  config: SchoolConfig;
  refreshTick?: number;
  onViewHistory: (student: Siswa) => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export default function DataAlumniPanel({
  madrasahId,
  config,
  refreshTick = 0,
  onViewHistory,
  onSuccess,
  onError,
}: Props) {
  const [query, setQuery] = useState("");
  const [tahunFilter, setTahunFilter] = useState("all");
  const [editing, setEditing] = useState<Siswa | null>(null);
  const [noIjazah, setNoIjazah] = useState("");
  const [sekolahTujuan, setSekolahTujuan] = useState("");
  const [tahunLulus, setTahunLulus] = useState("");
  const [angkatanMasuk, setAngkatanMasuk] = useState("");
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<Siswa | null>(null);
  const [restoring, setRestoring] = useState(false);

  const alumniList = useMemo(() => {
    void refreshTick;
    return getSiswaLifecycle(madrasahId).filter((s) => s.status === "lulus");
  }, [madrasahId, refreshTick]);

  const tahunOptions = useMemo(() => {
    const s = new Set<string>();
    alumniList.forEach((a) => {
      if (a.tahun_lulus) s.add(a.tahun_lulus);
    });
    return Array.from(s).sort().reverse();
  }, [alumniList]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alumniList.filter((s) => {
      if (tahunFilter !== "all" && s.tahun_lulus !== tahunFilter) return false;
      if (!q) return true;
      return (
        s.nama_siswa.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        (s.nisn || "").toLowerCase().includes(q) ||
        (s.no_ijazah || "").toLowerCase().includes(q) ||
        (s.sekolah_tujuan || "").toLowerCase().includes(q)
      );
    });
  }, [alumniList, query, tahunFilter]);

  const openEdit = (s: Siswa) => {
    setEditing(s);
    setNoIjazah(s.no_ijazah || "");
    setSekolahTujuan(s.sekolah_tujuan || "");
    setTahunLulus(s.tahun_lulus || "");
    setAngkatanMasuk(s.angkatan_masuk || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await updateAlumniInfo(madrasahId, {
        id: editing.id,
        no_ijazah: noIjazah.trim(),
        sekolah_tujuan: sekolahTujuan.trim(),
        tahun_lulus: tahunLulus.trim(),
        angkatan_masuk: angkatanMasuk.trim(),
      });
      if (!res.success) {
        onError(res.message);
        return;
      }
      setEditing(null);
      onSuccess(res.message);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const fileName = await downloadAlumniExcel(
        config,
        filtered,
        tahunFilter === "all" ? undefined : tahunFilter
      );
      onSuccess(`Berhasil mengunduh ${fileName} (${filtered.length} alumni).`);
    } catch (err: any) {
      onError("Gagal mengekspor Excel alumni: " + (err?.message || String(err)));
    } finally {
      setExporting(false);
    }
  };

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const res = await restoreSiswa(
        madrasahId,
        restoreTarget.id,
        restoreTarget.kelas_terakhir || restoreTarget.kelas,
        "Pembatalan status lulus / dikembalikan ke siswa aktif"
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

  return (
    <div className="space-y-5">
      <Card variant="default">
        <CardHeader
          title={`Data Alumni — ${config.nama_madrasah}`}
          description="Master data siswa yang telah lulus. Seluruh nomor ijazah dan sekolah lanjutan bersifat opsional dan dapat dilengkapi bertahap."
          action={
            <Button
              variant="secondary"
              size="sm"
              loading={exporting}
              disabled={filtered.length === 0}
              onClick={handleExport}
              leftIcon={<FileSpreadsheet className="w-4 h-4" />}
            >
              Unduh Excel ({filtered.length})
            </Button>
          }
        />

        <div className="mt-4 pt-4 border-t border-[var(--mcm-border)] grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div className="md:col-span-2">
            <FormField id="alumni-search" label="Cari Nama, NIS, No. Ijazah, atau Sekolah Lanjutan">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="alumni-search"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari data alumni..."
                  className={`${getFormInputClass(false)} pl-9`}
                />
              </div>
            </FormField>
          </div>
          <FormField id="alumni-tahun" label="Tahun Lulus">
            <select
              id="alumni-tahun"
              value={tahunFilter}
              onChange={(e) => setTahunFilter(e.target.value)}
              className={getFormInputClass(false)}
            >
              <option value="all">Semua Tahun Lulus ({alumniList.length})</option>
              {tahunOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </FormField>
        </div>
      </Card>

      <Card variant="featured" className="p-0 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="Belum Ada Data Alumni"
              description="Siswa kelas akhir (IX MTs / XII MA) yang diproses lulus melalui menu Naik Kelas akan otomatis masuk ke sini."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-[var(--mcm-surface-muted)] border-b border-[var(--mcm-border)] text-left">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nama Alumni</th>
                  <th className="px-3 py-3 font-semibold">Rombel Akhir</th>
                  <th className="px-3 py-3 font-semibold">Tahun Lulus</th>
                  <th className="px-3 py-3 font-semibold">No. Ijazah</th>
                  <th className="px-3 py-3 font-semibold">Sekolah Lanjutan</th>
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
                    <td className="px-3 py-3"><Badge kind="count" tone="neutral">{s.kelas_terakhir || s.kelas}</Badge></td>
                    <td className="px-3 py-3 tabular-nums">{s.tahun_lulus || "-"}</td>
                    <td className="px-3 py-3 tabular-nums">{s.no_ijazah || "-"}</td>
                    <td className="px-3 py-3">{s.sekolah_tujuan || "-"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => onViewHistory(s)} leftIcon={<History className="w-3.5 h-3.5" />}>
                          Riwayat
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => openEdit(s)} leftIcon={<Pencil className="w-3.5 h-3.5" />}>
                          Edit
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setRestoreTarget(s)} leftIcon={<RotateCcw className="w-3.5 h-3.5" />}>
                          Aktifkan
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

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-[var(--mcm-radius-lg)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] p-5 space-y-4"
          >
            <div>
              <h4 className="text-[16px] font-bold text-[var(--mcm-text)]">Edit Data Alumni</h4>
              <p className="text-[13px] text-[var(--mcm-text-muted)]">{editing.nama_siswa} • NIS {editing.nis}</p>
            </div>
            <FormField id="edit-ijazah" label="No. Ijazah (Opsional)">
              <input id="edit-ijazah" value={noIjazah} onChange={(e) => setNoIjazah(e.target.value)} className={getFormInputClass(false)} placeholder="Mis. DN-05/M-MTs/27/..." />
            </FormField>
            <FormField id="edit-tujuan" label="Sekolah / Kampus Lanjutan (Opsional)">
              <input id="edit-tujuan" value={sekolahTujuan} onChange={(e) => setSekolahTujuan(e.target.value)} className={getFormInputClass(false)} placeholder="Mis. MA Ma'arif / SMAN 1" />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField id="edit-angkatan" label="Angkatan Masuk">
                <input id="edit-angkatan" value={angkatanMasuk} onChange={(e) => setAngkatanMasuk(e.target.value)} className={getFormInputClass(false)} placeholder="2024" />
              </FormField>
              <FormField id="edit-lulus" label="Tahun Lulus">
                <input id="edit-lulus" value={tahunLulus} onChange={(e) => setTahunLulus(e.target.value)} className={getFormInputClass(false)} placeholder="2026/2027" />
              </FormField>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Batal</Button>
              <Button type="submit" variant="primary" loading={saving}>Simpan Alumni</Button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Kembalikan Alumni ke Siswa Aktif?"
        description={`${restoreTarget?.nama_siswa || ""} akan dikembalikan ke status Aktif di kelas ${restoreTarget?.kelas_terakhir || restoreTarget?.kelas || "-"}. Riwayat perubahan akan dicatat otomatis.`}
        confirmLabel="Ya, Aktifkan Kembali"
        loading={restoring}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={handleRestore}
      />
    </div>
  );
}
