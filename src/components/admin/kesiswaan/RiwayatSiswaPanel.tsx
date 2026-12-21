"use client";

import React, { useMemo, useState, useEffect } from "react";
import { MadrasahId, Siswa, StudentStatus } from "@/types";
import {
  fetchStudentHistory,
  getAllSiswaIncludingLifecycle,
  type StudentHistoryPayload,
} from "@/lib/storage";
import {
  Card,
  CardHeader,
  Badge,
  Button,
  EmptyState,
  FormField,
  Skeleton,
  getFormInputClass,
} from "@/components/ui";
import {
  Search,
  History,
  ArrowRight,
  GraduationCap,
  RotateCcw,
  BookOpen,
  UserX,
} from "lucide-react";

interface Props {
  madrasahId: MadrasahId;
  initialStudentId?: string | null;
  refreshTick?: number;
  onJumpToPindah?: (student: Siswa) => void;
  onJumpToRestore?: (student: Siswa) => void;
}

const EVENT_LABELS: Record<string, { label: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }> = {
  snapshot_awal: { label: "Snapshot Awal", tone: "neutral" },
  masuk_baru: { label: "Siswa Baru", tone: "info" },
  pindah_kelas: { label: "Pindah Kelas", tone: "warning" },
  naik_kelas: { label: "Naik Kelas", tone: "success" },
  tinggal_kelas: { label: "Tinggal Kelas", tone: "warning" },
  lulus: { label: "Lulus / Alumni", tone: "success" },
  mutasi_keluar: { label: "Mutasi Keluar", tone: "danger" },
  hapus_lunak: { label: "Diarsipkan (Hapus)", tone: "danger" },
  restore: { label: "Dipulihkan", tone: "info" },
  rollback: { label: "Pembatalan Batch", tone: "warning" },
};

const STATUS_BADGE: Record<StudentStatus, { label: string; tone: "success" | "info" | "warning" | "danger" }> = {
  aktif: { label: "Aktif", tone: "success" },
  lulus: { label: "Alumni", tone: "info" },
  mutasi_keluar: { label: "Mutasi Keluar", tone: "warning" },
  terhapus: { label: "Terhapus", tone: "danger" },
};

export default function RiwayatSiswaPanel({
  madrasahId,
  initialStudentId,
  refreshTick = 0,
  onJumpToPindah,
  onJumpToRestore,
}: Props) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | StudentStatus>("all");
  const [selectedId, setSelectedId] = useState<string | null>(initialStudentId || null);
  const [detail, setDetail] = useState<StudentHistoryPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const allRecords = useMemo(() => {
    void refreshTick;
    return getAllSiswaIncludingLifecycle(madrasahId);
  }, [madrasahId, refreshTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRecords
      .filter((s) => {
        const st: StudentStatus = s.status || "aktif";
        if (statusFilter !== "all" && st !== statusFilter) return false;
        if (!q) return true;
        return (
          s.nama_siswa.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          (s.nisn || "").toLowerCase().includes(q) ||
          (s.kelas_terakhir || s.kelas || "").toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [allRecords, query, statusFilter]);

  useEffect(() => {
    if (initialStudentId) setSelectedId(initialStudentId);
  }, [initialStudentId]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoading(true);
    void fetchStudentHistory(madrasahId, selectedId).then((res) => {
      if (!active) return;
      setDetail(res.success && res.data ? res.data : null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [madrasahId, selectedId, refreshTick]);

  const selectedStatus: StudentStatus = detail?.student.status || "aktif";

  return (
    <div className="space-y-5">
      <Card variant="default">
        <CardHeader
          title="Riwayat Siswa & Jejak Kelas"
          description="Cari siswa lintas status (aktif, alumni, mutasi keluar, arsip terhapus) untuk melihat perpindahan kelas dan ringkasan nilai per semester."
          action={
            <Badge kind="count" tone="neutral">
              {allRecords.length} total rekam didik
            </Badge>
          }
        />
        <div className="mt-4 pt-4 border-t border-[var(--mcm-border)] grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div className="md:col-span-2">
            <FormField id="riwayat-search" label="Cari Nama, NIS, NISN, atau Kelas">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--mcm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="riwayat-search"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ketik nama siswa, NIS, atau kelas..."
                  className={`${getFormInputClass(false)} pl-9`}
                />
              </div>
            </FormField>
          </div>
          <FormField id="riwayat-status" label="Filter Status">
            <select
              id="riwayat-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | StudentStatus)}
              className={getFormInputClass(false)}
            >
              <option value="all">Semua Status ({allRecords.length})</option>
              <option value="aktif">Siswa Aktif</option>
              <option value="lulus">Alumni (Lulus)</option>
              <option value="mutasi_keluar">Mutasi Keluar</option>
              <option value="terhapus">Arsip Terhapus</option>
            </select>
          </FormField>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daftar hasil pencarian */}
        <Card variant="default" className="lg:col-span-5 p-0 overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[var(--mcm-text)]">
              Hasil Pencarian ({filtered.length}{filtered.length === 60 ? "+" : ""})
            </span>
          </div>
          <div className="max-h-[540px] overflow-y-auto divide-y divide-[var(--mcm-border)]">
            {filtered.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Siswa Tidak Ditemukan"
                  description="Coba kata kunci nama, NIS, atau ubah filter status di atas."
                />
              </div>
            ) : (
              filtered.map((s) => {
                const st: StudentStatus = s.status || "aktif";
                const b = STATUS_BADGE[st];
                const isSelected = selectedId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-2 ${
                      isSelected
                        ? "bg-[var(--mcm-primary-soft)] border-l-4 border-[var(--mcm-primary)]"
                        : "hover:bg-[var(--mcm-surface-muted)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[var(--mcm-text)] truncate">
                        {s.nama_siswa}
                      </p>
                      <p className="text-[12px] text-[var(--mcm-text-muted)] tabular-nums">
                        NIS: {s.nis} • Kelas {s.kelas_terakhir || s.kelas || "-"}
                      </p>
                    </div>
                    <Badge kind="status" tone={b.tone}>
                      {b.label}
                    </Badge>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Detail & Timeline */}
        <Card variant="featured" className="lg:col-span-7 space-y-5">
          {!selectedId ? (
            <EmptyState
              icon={<History className="w-6 h-6" />}
              title="Pilih Siswa untuk Melihat Riwayat"
              description="Klik salah satu nama siswa di sebelah kiri untuk menampilkan linimasa kelas, perubahan status, serta ringkasan nilai per semester."
            />
          ) : loading ? (
            <div className="space-y-3 py-4">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : !detail ? (
            <EmptyState
              title="Riwayat Tidak Dapat Dimuat"
              description="Pastikan koneksi server aktif lalu coba klik kembali nama siswa."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--mcm-border)]">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[17px] font-bold text-[var(--mcm-text)]">
                      {detail.student.nama_siswa}
                    </h3>
                    <Badge kind="status" tone={STATUS_BADGE[selectedStatus].tone}>
                      {STATUS_BADGE[selectedStatus].label}
                    </Badge>
                  </div>
                  <p className="text-[13px] text-[var(--mcm-text-muted)] tabular-nums">
                    NIS {detail.student.nis} • NISN {detail.student.nisn || "-"} • Kelas {detail.student.kelas_terakhir || detail.student.kelas}
                  </p>
                  {detail.student.alasan_keluar && (
                    <p className="text-[12px] text-[var(--mcm-text-muted)]">
                      Catatan status: {detail.student.alasan_keluar}
                      {detail.student.sekolah_tujuan ? ` (${detail.student.sekolah_tujuan})` : ""}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedStatus === "aktif" && onJumpToPindah && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onJumpToPindah(detail.student)}
                      leftIcon={<ArrowRight className="w-4 h-4" />}
                    >
                      Pindah Kelas
                    </Button>
                  )}
                  {selectedStatus !== "aktif" && onJumpToRestore && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => onJumpToRestore(detail.student)}
                      leftIcon={<RotateCcw className="w-4 h-4" />}
                    >
                      Pulihkan Siswa
                    </Button>
                  )}
                </div>
              </div>

              {/* Ringkasan Nilai per Semester */}
              <div className="space-y-2.5">
                <h4 className="text-[14px] font-semibold text-[var(--mcm-text)] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[var(--mcm-primary)]" />
                  Ringkasan Nilai Tersimpan per Periode
                </h4>
                {detail.period_summaries.length === 0 ? (
                  <p className="text-[13px] text-[var(--mcm-text-muted)] bg-[var(--mcm-surface-muted)] rounded-[var(--mcm-radius-sm)] px-3.5 py-3">
                    Belum ada nilai mapel tersimpan untuk siswa ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {detail.period_summaries.map((p) => {
                      const rapor = detail.rapor_records.find(
                        (r) => r.tahun_ajaran === p.tahun_ajaran && r.semester === p.semester
                      );
                      return (
                        <div
                          key={`${p.tahun_ajaran}-${p.semester}`}
                          className="p-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[var(--mcm-text)]">
                              {p.tahun_ajaran} • Sem {p.semester === "1" ? "Gasal" : "Genap"}
                            </span>
                            {rapor?.kelas && (
                              <Badge kind="count" tone="neutral">
                                {rapor.kelas}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[12px] text-[var(--mcm-text-muted)] tabular-nums">
                            {p.mapel_count} mapel • Rata NA: <strong>{p.rata_na ?? "-"}</strong>
                          </p>
                          {rapor && (
                            <p className="text-[12px] text-[var(--mcm-text-muted)] tabular-nums">
                              S/I/A: {rapor.sakit}/{rapor.izin}/{rapor.tanpa_keterangan} • Keputusan: <strong>{rapor.keputusan}</strong>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Linimasa Riwayat Kelas */}
              <div className="space-y-2.5">
                <h4 className="text-[14px] font-semibold text-[var(--mcm-text)] flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[var(--mcm-primary)]" />
                  Linimasa Perubahan Kelas & Status
                </h4>
                {detail.history.length === 0 ? (
                  <div className="flex items-center gap-2 text-[13px] text-[var(--mcm-text-muted)] bg-[var(--mcm-surface-muted)] rounded-[var(--mcm-radius-sm)] px-3.5 py-3">
                    <UserX className="w-4 h-4 shrink-0" />
                    Belum ada catatan perubahan tercatat. Snapshot otomatis dibuat saat migrasi atau mutasi berikutnya.
                  </div>
                ) : (
                  <ol className="relative border-l-2 border-[var(--mcm-border)] ml-2 pl-4 space-y-4">
                    {detail.history.map((h) => {
                      const ev = EVENT_LABELS[h.event_type] || { label: h.event_type, tone: "neutral" as const };
                      return (
                        <li key={h.id} className="relative">
                          <span className="w-2.5 h-2.5 rounded-full bg-[var(--mcm-primary)] absolute -left-[22px] top-1.5 ring-4 ring-[var(--mcm-surface)]" />
                          <div className="p-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Badge kind="status" tone={ev.tone}>
                                {ev.label}
                              </Badge>
                              <span className="text-[11px] text-[var(--mcm-text-muted)] tabular-nums">
                                {h.tahun_ajaran} • Sem {h.semester === "1" ? "Gasal" : "Genap"}
                              </span>
                            </div>
                            <p className="text-[13px] font-medium text-[var(--mcm-text)]">
                              {h.kelas_asal ? `Kelas ${h.kelas_asal} → ` : ""}
                              {h.kelas_tujuan ? `Kelas ${h.kelas_tujuan}` : h.status_sesudah}
                            </p>
                            {h.alasan && (
                              <p className="text-[12px] text-[var(--mcm-text-muted)]">{h.alasan}</p>
                            )}
                            {h.catatan && (
                              <p className="text-[12px] text-[var(--mcm-text-muted)] italic">{h.catatan}</p>
                            )}
                            <p className="text-[11px] text-[var(--mcm-text-muted)]">
                              Oleh: {h.created_by || "system"} {h.created_at ? `• ${h.created_at.slice(0, 16).replace("T", " ")}` : ""}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
