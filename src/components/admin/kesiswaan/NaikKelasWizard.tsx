"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AcademicPeriod,
  MadrasahId,
  StudentLifecycleBatch,
  StudentPromotionAction,
  StudentPromotionItem,
} from "@/types";
import {
  executeNaikKelas,
  fetchLifecycleBatches,
  getDefaultNextKelas,
  previewNaikKelas,
  rollbackLifecycleBatch,
} from "@/lib/storage";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  FormField,
  Stepper,
  Toast,
  getFormInputClass,
} from "@/components/ui";
import { ArrowUpCircle, History, RotateCcw, Search } from "lucide-react";

interface Props {
  madrasahId: MadrasahId;
  sortedKelas: string[];
  activePeriod: AcademicPeriod;
  academicPeriods: AcademicPeriod[];
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export default function NaikKelasWizard({
  madrasahId,
  sortedKelas,
  activePeriod,
  academicPeriods,
  onSuccess,
  onError,
}: Props) {
  const [step, setStep] = useState(0);
  const [sourceTahun, setSourceTahun] = useState(activePeriod.tahun);
  const [sourceSemester, setSourceSemester] = useState("2");
  const [targetTahun, setTargetTahun] = useState(() => {
    const m = activePeriod.tahun.match(/^(\d{4})\/(\d{4})$/);
    return m ? `${Number(m[1]) + 1}/${Number(m[2]) + 1}` : "2027/2028";
  });
  const [classMapping, setClassMapping] = useState<Record<string, string>>({});
  const [items, setItems] = useState<StudentPromotionItem[]>([]);
  const [alreadyApplied, setAlreadyApplied] = useState<{ id: string; created_at?: string; affected_count?: number } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [filterKelas, setFilterKelas] = useState("all");
  const [batches, setBatches] = useState<StudentLifecycleBatch[]>([]);
  const [rollbackTarget, setRollbackTarget] = useState<StudentLifecycleBatch | null>(null);
  const [rollingBack, setRollingBack] = useState(false);

  const uniqueYears = useMemo(() => {
    const s = new Set<string>([activePeriod.tahun]);
    academicPeriods.forEach((p) => s.add(p.tahun));
    return Array.from(s).sort();
  }, [activePeriod.tahun, academicPeriods]);

  useEffect(() => {
    const nextMap: Record<string, string> = {};
    for (const k of sortedKelas) {
      nextMap[k] = getDefaultNextKelas(k, madrasahId).targetKelas;
    }
    setClassMapping(nextMap);
  }, [sortedKelas, madrasahId]);

  const loadBatches = async () => {
    const list = await fetchLifecycleBatches(madrasahId);
    setBatches(list);
  };

  useEffect(() => {
    void loadBatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [madrasahId]);

  const handlePreview = async () => {
    setLoadingPreview(true);
    try {
      const res = await previewNaikKelas(madrasahId, {
        source_tahun: sourceTahun,
        source_semester: sourceSemester,
        target_tahun: targetTahun,
        class_mapping: classMapping,
      });
      if (!res.success) {
        onError(res.message || "Gagal memuat pratinjau kenaikan kelas.");
        return;
      }
      setItems(res.items);
      setAlreadyApplied(res.already_applied || null);
      setStep(1);
    } finally {
      setLoadingPreview(false);
    }
  };

  const updateItemAction = (studentId: string, action: StudentPromotionAction) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.student_id !== studentId) return item;
        const nextKelas =
          action === "naik_kelas"
            ? classMapping[item.kelas_asal] || getDefaultNextKelas(item.kelas_asal, madrasahId).targetKelas
            : item.kelas_asal;
        return { ...item, action, kelas_tujuan: nextKelas };
      })
    );
  };

  const updateItemTarget = (studentId: string, kelasTujuan: string) => {
    setItems((prev) =>
      prev.map((item) => (item.student_id === studentId ? { ...item, kelas_tujuan: kelasTujuan } : item))
    );
  };

  const summary = useMemo(
    () => ({
      naik: items.filter((i) => i.action === "naik_kelas").length,
      lulus: items.filter((i) => i.action === "lulus").length,
      tinggal: items.filter((i) => i.action === "tinggal_kelas" || i.action === "tidak_lulus").length,
    }),
    [items]
  );

  const visibleItems = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return items.filter((i) => {
      if (filterKelas !== "all" && i.kelas_asal !== filterKelas) return false;
      if (!q) return true;
      return i.nama_siswa.toLowerCase().includes(q) || i.nis.toLowerCase().includes(q) || i.kelas_asal.toLowerCase().includes(q);
    });
  }, [items, filterQuery, filterKelas]);

  const handleExecute = async () => {
    setExecuting(true);
    try {
      const res = await executeNaikKelas(madrasahId, {
        source_tahun: sourceTahun,
        source_semester: sourceSemester,
        target_tahun: targetTahun,
        target_semester: "1",
        items,
      });
      if (!res.success) {
        onError(res.message);
        return;
      }
      setConfirmOpen(false);
      setStep(2);
      onSuccess(res.message);
      await loadBatches();
    } finally {
      setExecuting(false);
    }
  };

  const handleRollback = async () => {
    if (!rollbackTarget) return;
    setRollingBack(true);
    try {
      const res = await rollbackLifecycleBatch(madrasahId, rollbackTarget.id);
      if (!res.success) {
        onError(res.message);
        return;
      }
      setRollbackTarget(null);
      onSuccess(res.message);
      await loadBatches();
    } finally {
      setRollingBack(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card variant="default" className="space-y-4">
        <CardHeader
          title="Naik Kelas & Kelulusan Massal"
          description={
            madrasahId === "mts"
              ? "Promosi tahunan MTs: VII → VIII, VIII → IX, dan IX otomatis Lulus (Data Alumni) kecuali ditandai Tidak Lulus."
              : "Promosi tahunan MA: X → XI, XI → XII, dan XII otomatis Lulus (Data Alumni) kecuali ditandai Tidak Lulus."
          }
        />
        <Stepper
          steps={[
            { id: "map", label: "Periode & Pemetaan", status: step === 0 ? "current" : "done" },
            { id: "preview", label: "Pratinjau & Pengecualian", status: step === 1 ? "current" : step > 1 ? "done" : "pending" },
            { id: "done", label: "Selesai & Audit Batch", status: step === 2 ? "done" : "pending" },
          ]}
        />
      </Card>

      {step === 0 && (
        <Card variant="featured" className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField id="nk-src-tahun" label="Tahun Pelajaran Asal">
              <select
                id="nk-src-tahun"
                value={sourceTahun}
                onChange={(e) => setSourceTahun(e.target.value)}
                className={getFormInputClass(false)}
              >
                {uniqueYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </FormField>
            <FormField id="nk-src-sem" label="Acuan Keputusan Wali">
              <select
                id="nk-src-sem"
                value={sourceSemester}
                onChange={(e) => setSourceSemester(e.target.value)}
                className={getFormInputClass(false)}
              >
                <option value="2">Semester Genap</option>
                <option value="1">Semester Gasal</option>
              </select>
            </FormField>
            <FormField id="nk-dst-tahun" label="Tahun Pelajaran Tujuan">
              <input
                id="nk-dst-tahun"
                type="text"
                value={targetTahun}
                onChange={(e) => setTargetTahun(e.target.value)}
                placeholder="2027/2028"
                className={getFormInputClass(false)}
              />
            </FormField>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[var(--mcm-border)]">
            <h4 className="text-[14px] font-semibold text-[var(--mcm-text)]">
              Pemetaan Rombel Asal → Rombel Tujuan
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {sortedKelas.map((k) => {
                const rec = getDefaultNextKelas(k, madrasahId);
                return (
                  <div
                    key={k}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)]"
                  >
                    <span className="text-[13px] font-semibold text-[var(--mcm-text)]">
                      {k}
                    </span>
                    <span className="text-[var(--mcm-text-muted)]">→</span>
                    {rec.action === "lulus" ? (
                      <Badge kind="status" tone="info">Lulus (Alumni)</Badge>
                    ) : (
                      <input
                        type="text"
                        value={classMapping[k] || rec.targetKelas}
                        onChange={(e) => setClassMapping((prev) => ({ ...prev, [k]: e.target.value }))}
                        className="w-24 px-2 py-1 text-[13px] rounded border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text)]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              variant="primary"
              loading={loadingPreview}
              onClick={handlePreview}
              leftIcon={<ArrowUpCircle className="w-4 h-4" />}
            >
              Buat Pratinjau Kenaikan Kelas
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {alreadyApplied && (
            <Toast
              tone="warning"
              title="Promosi Periode Ini Pernah Dijalankan"
              description={`Batch ${alreadyApplied.id} (${alreadyApplied.affected_count || 0} siswa) sudah berstatus diterapkan. Batalkan batch lama di bawah bila ingin mengulang.`}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card variant="default" className="p-4">
              <span className="text-[12px] text-[var(--mcm-text-muted)]">Naik Kelas</span>
              <p className="text-[22px] font-bold text-[var(--mcm-primary)] tabular-nums">{summary.naik} Siswa</p>
            </Card>
            <Card variant="default" className="p-4">
              <span className="text-[12px] text-[var(--mcm-text-muted)]">Lulus → Data Alumni</span>
              <p className="text-[22px] font-bold text-[var(--mcm-info-text,#0369a1)] tabular-nums">{summary.lulus} Siswa</p>
            </Card>
            <Card variant="default" className="p-4">
              <span className="text-[12px] text-[var(--mcm-text-muted)]">Tinggal Kelas / Tidak Lulus</span>
              <p className="text-[22px] font-bold text-[var(--mcm-warning-text,#b45309)] tabular-nums">{summary.tinggal} Siswa</p>
            </Card>
          </div>

          <Card variant="featured" className="p-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] flex flex-wrap gap-3 items-center justify-between">
              <div className="flex flex-wrap gap-2 items-center">
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder="Cari siswa..."
                    className="pl-8 pr-3 py-1.5 text-[13px] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)]"
                  />
                </div>
                <select
                  value={filterKelas}
                  onChange={(e) => setFilterKelas(e.target.value)}
                  className="px-2.5 py-1.5 text-[13px] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)]"
                >
                  <option value="all">Semua Rombel</option>
                  {sortedKelas.map((k) => (
                    <option key={k} value={k}>Kelas {k}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setStep(0)}>
                  Kembali
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={items.length === 0 || Boolean(alreadyApplied)}
                  onClick={() => setConfirmOpen(true)}
                >
                  Jalankan Naik Kelas ({items.length})
                </Button>
              </div>
            </div>

            <div className="max-h-[460px] overflow-auto">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 bg-[var(--mcm-surface-muted)] border-b border-[var(--mcm-border)] text-left">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Siswa</th>
                    <th className="px-3 py-2.5 font-semibold">Asal</th>
                    <th className="px-3 py-2.5 font-semibold">Aksi</th>
                    <th className="px-3 py-2.5 font-semibold">Kelas Tujuan</th>
                    <th className="px-3 py-2.5 font-semibold">Keputusan Wali</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mcm-border)]">
                  {visibleItems.map((item) => (
                    <tr key={item.student_id} className="hover:bg-[var(--mcm-surface-muted)]/60">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-[var(--mcm-text)]">{item.nama_siswa}</p>
                        <p className="text-[11px] text-[var(--mcm-text-muted)] tabular-nums">NIS {item.nis}</p>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">{item.kelas_asal}</td>
                      <td className="px-3 py-2.5">
                        <select
                          value={item.action}
                          onChange={(e) => updateItemAction(item.student_id, e.target.value as StudentPromotionAction)}
                          className="px-2 py-1 rounded border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[12px]"
                        >
                          <option value="naik_kelas">Naik Kelas</option>
                          <option value="tinggal_kelas">Tinggal Kelas</option>
                          <option value="lulus">Lulus (Alumni)</option>
                          <option value="tidak_lulus">Tidak Lulus</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        {item.action === "lulus" ? (
                          <Badge kind="status" tone="info">Data Alumni</Badge>
                        ) : item.action === "naik_kelas" ? (
                          <input
                            type="text"
                            value={item.kelas_tujuan}
                            onChange={(e) => updateItemTarget(item.student_id, e.target.value)}
                            className="w-24 px-2 py-1 rounded border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[12px]"
                          />
                        ) : (
                          <span className="text-[12px] text-[var(--mcm-text-muted)]">Tetap {item.kelas_asal}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[12px] text-[var(--mcm-text-muted)]">
                        {item.keputusan_wali || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {step === 2 && (
        <Card variant="featured" className="space-y-3">
          <h4 className="text-[16px] font-bold text-[var(--mcm-primary)]">
            Proses Naik Kelas & Kelulusan Selesai
          </h4>
          <p className="text-[13px] text-[var(--mcm-text-muted)]">
            Seluruh perubahan telah dicatat ke riwayat kelas siswa dan dapat diaudit atau dibatalkan melalui tabel riwayat batch di bawah.
          </p>
          <div>
            <Button variant="secondary" size="sm" onClick={() => setStep(0)}>
              Kembali ke Awal Wizard
            </Button>
          </div>
        </Card>
      )}

      {/* Riwayat Batch & Undo */}
      <Card variant="default" className="space-y-3">
        <CardHeader
          title="Riwayat Batch Naik Kelas & Pembatalan"
          description="Bila terjadi kekeliruan pemetaan massal, Anda dapat membatalkan (rollback) batch terakhir secara aman."
        />
        {batches.length === 0 ? (
          <EmptyState
            icon={<History className="w-5 h-5" />}
            title="Belum Ada Riwayat Batch"
            description="Batch promosi tahunan atau pindah kelas massal akan tampil di sini."
          />
        ) : (
          <div className="divide-y divide-[var(--mcm-border)] border border-[var(--mcm-border)] rounded-[var(--mcm-radius-sm)] overflow-hidden">
            {batches.map((b) => (
              <div key={b.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[var(--mcm-surface)]">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-semibold text-[var(--mcm-text)]">
                      {b.source_tahun} → {b.target_tahun}
                    </span>
                    <Badge kind="status" tone={b.status === "applied" ? "success" : "neutral"}>
                      {b.status === "applied" ? "Aktif" : "Dibatalkan"}
                    </Badge>
                    <Badge kind="count" tone="neutral">{b.affected_count} siswa</Badge>
                  </div>
                  <p className="text-[12px] text-[var(--mcm-text-muted)]">
                    Batch {b.id} • Oleh {b.created_by || "admin"} {b.created_at ? `• ${b.created_at.slice(0, 16).replace("T", " ")}` : ""}
                  </p>
                </div>
                {b.status === "applied" && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setRollbackTarget(b)}
                    leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  >
                    Batalkan Batch
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title="Konfirmasi Eksekusi Naik Kelas"
        description={`Akan memproses ${items.length} siswa dari ${sourceTahun} ke ${targetTahun}: ${summary.naik} Naik Kelas, ${summary.lulus} Lulus (Data Alumni), dan ${summary.tinggal} Tinggal Kelas. Data nilai lama tetap tersimpan utuh per periode.`}
        confirmLabel="Ya, Jalankan Sekarang"
        loading={executing}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleExecute}
      />

      <ConfirmDialog
        open={Boolean(rollbackTarget)}
        title="Batalkan Batch Kenaikan Kelas?"
        description={`Mengembalikan seluruh ${rollbackTarget?.affected_count || 0} siswa dalam batch ${rollbackTarget?.id || ""} ke kelas dan status sebelum proses dijalankan.`}
        confirmLabel="Ya, Batalkan Batch"
        tone="danger"
        loading={rollingBack}
        onCancel={() => setRollbackTarget(null)}
        onConfirm={handleRollback}
      />
    </div>
  );
}
