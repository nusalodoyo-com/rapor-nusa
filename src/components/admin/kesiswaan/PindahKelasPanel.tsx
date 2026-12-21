"use client";

import React, { useMemo, useState, useEffect } from "react";
import { AcademicPeriod, MadrasahId, Siswa } from "@/types";
import { getAllSiswa, getTingkatFromKelas, pindahKelasSiswa } from "@/lib/storage";
import {
  Card,
  CardHeader,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Toast,
  getFormInputClass,
} from "@/components/ui";
import { ArrowRightLeft, CheckSquare, Square } from "lucide-react";

interface Props {
  madrasahId: MadrasahId;
  sortedKelas: string[];
  activePeriod: AcademicPeriod;
  preselectedStudent?: Siswa | null;
  refreshTick?: number;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export default function PindahKelasPanel({
  madrasahId,
  sortedKelas,
  activePeriod,
  preselectedStudent,
  refreshTick = 0,
  onSuccess,
  onError,
}: Props) {
  const [kelasAsal, setKelasAsal] = useState(sortedKelas[0] || "");
  const [kelasTujuan, setKelasTujuan] = useState(sortedKelas[1] || sortedKelas[0] || "");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [alasan, setAlasan] = useState("");
  const [carryGrades, setCarryGrades] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const allSiswa = useMemo(() => {
    void refreshTick;
    return getAllSiswa(madrasahId);
  }, [madrasahId, refreshTick]);

  useEffect(() => {
    if (preselectedStudent) {
      setKelasAsal(preselectedStudent.kelas);
      setSelectedIds([preselectedStudent.id]);
    }
  }, [preselectedStudent]);

  useEffect(() => {
    if (!kelasAsal && sortedKelas.length > 0) {
      setKelasAsal(sortedKelas[0]);
    }
  }, [sortedKelas, kelasAsal]);

  const siswaAsal = useMemo(() => {
    return allSiswa
      .filter((s) => s.kelas === kelasAsal)
      .sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa, "id", { sensitivity: "base" }));
  }, [allSiswa, kelasAsal]);

  const isCrossTingkat = useMemo(() => {
    const t1 = getTingkatFromKelas(kelasAsal);
    const t2 = getTingkatFromKelas(kelasTujuan);
    return t1 !== null && t2 !== null && t1 !== t2;
  }, [kelasAsal, kelasTujuan]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    if (selectedIds.length === siswaAsal.length) setSelectedIds([]);
    else setSelectedIds(siswaAsal.map((s) => s.id));
  };

  const canSubmit =
    selectedIds.length > 0 &&
    Boolean(kelasTujuan) &&
    kelasTujuan !== kelasAsal &&
    alasan.trim().length > 0;

  const handleConfirmMove = async () => {
    setSubmitting(true);
    try {
      const res = await pindahKelasSiswa(madrasahId, {
        student_ids: selectedIds,
        kelas_tujuan: kelasTujuan,
        alasan: alasan.trim(),
        carry_grades: carryGrades,
        tahun_ajaran: activePeriod.tahun,
        semester: activePeriod.semester,
      });
      if (!res.success) {
        onError(res.message);
        return;
      }
      setSelectedIds([]);
      setAlasan("");
      setConfirmOpen(false);
      onSuccess(res.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card variant="default">
        <CardHeader
          title="Pindah Kelas (Mutasi Antar Rombel)"
          description={`Pindahkan satu atau beberapa siswa antar rombel pada ${activePeriod.label}. Nilai semester berjalan otomatis terbawa dan riwayat kelas lama tetap tercatat.`}
        />

        <div className="mt-4 pt-4 border-t border-[var(--mcm-border)] grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormField id="pindah-asal" label="Kelas Asal">
            <select
              id="pindah-asal"
              value={kelasAsal}
              onChange={(e) => {
                setKelasAsal(e.target.value);
                setSelectedIds([]);
              }}
              className={getFormInputClass(false)}
            >
              {sortedKelas.map((k) => (
                <option key={k} value={k}>
                  Kelas {k} ({allSiswa.filter((s) => s.kelas === k).length} siswa)
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="pindah-tujuan" label="Kelas Tujuan">
            <select
              id="pindah-tujuan"
              value={kelasTujuan}
              onChange={(e) => setKelasTujuan(e.target.value)}
              className={getFormInputClass(kelasTujuan === kelasAsal)}
            >
              {sortedKelas.map((k) => (
                <option key={k} value={k}>
                  Kelas {k} ({allSiswa.filter((s) => s.kelas === k).length} siswa)
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="pindah-alasan" label="Alasan Pindah Kelas *">
            <input
              id="pindah-alasan"
              type="text"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Mis. pemerataan rombel / permohonan ortu"
              className={getFormInputClass(false)}
            />
          </FormField>
        </div>

        <label className="mt-4 flex items-start gap-2.5 text-[13px] text-[var(--mcm-text)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={carryGrades}
            onChange={(e) => setCarryGrades(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--mcm-primary)]"
          />
          <span>
            <strong>Bawa otomatis seluruh nilai semester berjalan</strong> ke kelas tujuan (direkomendasikan — nilai mapel, ekskul, & rapor wali tetap utuh melekat pada NIS siswa).
          </span>
        </label>

        {kelasTujuan === kelasAsal && (
          <div className="mt-3">
            <Toast tone="warning" title="Pilih Kelas Tujuan Berbeda" description="Kelas tujuan tidak boleh sama dengan kelas asal." />
          </div>
        )}

        {isCrossTingkat && kelasTujuan !== kelasAsal && (
          <div className="mt-3">
            <Toast
              tone="warning"
              title="Perhatian: Perpindahan Lintas Tingkat"
              description={`Anda memindahkan siswa dari ${kelasAsal} ke ${kelasTujuan}. Untuk kenaikan kelas tahunan massal, disarankan menggunakan menu Naik Kelas.`}
            />
          </div>
        )}
      </Card>

      <Card variant="featured" className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--mcm-border)] bg-[var(--mcm-surface-muted)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={toggleAll}>
              {selectedIds.length === siswaAsal.length && siswaAsal.length > 0 ? (
                <CheckSquare className="w-4 h-4 mr-1.5" />
              ) : (
                <Square className="w-4 h-4 mr-1.5" />
              )}
              Pilih Semua
            </Button>
            <Badge kind="count" tone="neutral">
              {selectedIds.length} dipilih dari {siswaAsal.length}
            </Badge>
          </div>
          <Button
            variant="primary"
            disabled={!canSubmit}
            onClick={() => setConfirmOpen(true)}
            leftIcon={<ArrowRightLeft className="w-4 h-4" />}
          >
            Pindahkan {selectedIds.length > 0 ? `${selectedIds.length} Siswa` : "Siswa"} ke {kelasTujuan || "-"}
          </Button>
        </div>

        <div className="max-h-[460px] overflow-y-auto divide-y divide-[var(--mcm-border)]">
          {siswaAsal.length === 0 ? (
            <div className="p-6">
              <EmptyState title="Tidak Ada Siswa Aktif" description={`Kelas ${kelasAsal || "-"} belum memiliki siswa aktif.`} />
            </div>
          ) : (
            siswaAsal.map((s) => {
              const checked = selectedIds.includes(s.id);
              return (
                <label
                  key={s.id}
                  className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors ${
                    checked ? "bg-[var(--mcm-primary-soft)]" : "hover:bg-[var(--mcm-surface-muted)]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleId(s.id)}
                    className="w-4 h-4 accent-[var(--mcm-primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-[var(--mcm-text)] truncate">{s.nama_siswa}</p>
                    <p className="text-[12px] text-[var(--mcm-text-muted)] tabular-nums">
                      NIS: {s.nis} • NISN: {s.nisn || "-"} • {s.jenis_kelamin === "P" ? "Perempuan" : "Laki-laki"}
                    </p>
                  </div>
                  <Badge kind="count" tone="neutral">
                    {s.kelas}
                  </Badge>
                </label>
              );
            })
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title="Konfirmasi Pindah Kelas"
        description={`Anda akan memindahkan ${selectedIds.length} siswa dari Kelas ${kelasAsal} ke Kelas ${kelasTujuan} (${alasan.trim()}). Nilai semester berjalan ${carryGrades ? "otomatis dibawa ke kelas tujuan" : "tidak diperbarui label kelasnya"} dan jejak riwayat dicatat otomatis.`}
        confirmLabel={`Ya, Pindahkan ke ${kelasTujuan}`}
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmMove}
      />
    </div>
  );
}
