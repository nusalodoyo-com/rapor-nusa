"use client";

import React, { useState, useEffect } from "react";
import { NilaiEkskulItem } from "@/types";
import { downloadExcelEkskul, parseExcelUpload } from "@/lib/excel/excelHandler";
import { FileSpreadsheet, Upload, CheckSquare, Square, Save, Lock } from "lucide-react";

interface Props {
  initialData: NilaiEkskulItem[];
  onSave: (data: NilaiEkskulItem[]) => void;
  isSaving: boolean;
  kelas?: string;
  namaEkskul?: string;
  readOnly?: boolean;
}

export default function NilaiEkskulTable({
  initialData,
  onSave,
  isSaving,
  kelas = "Kelas",
  namaEkskul = "Ekstrakurikuler",
  readOnly = false,
}: Props) {
  const [data, setData] = useState<NilaiEkskulItem[]>([]);
  const [selectAll, setSelectAll] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    setData(initialData);
    setSelectAll(initialData.length > 0 && initialData.every(d => Boolean(d.checked)));
    setIsDirty(false);
  }, [initialData]);

  const toggleSelectAll = (checked: boolean) => {
    if (readOnly) return;
    setSelectAll(checked);
    setIsDirty(true);
    setData(prev => prev.map(item => ({ ...item, checked })));
  };

  const handleRowChange = (
    nis: string,
    field: keyof NilaiEkskulItem,
    val: any
  ) => {
    if (readOnly) return;
    setIsDirty(true);
    setData(prev => {
      const next = prev.map(row => (row.nis === nis ? { ...row, [field]: val } : row));
      setSelectAll(next.length > 0 && next.every(d => Boolean(d.checked)));
      return next;
    });
  };

  const handleDownloadTemplate = async () => {
    const selected = data.filter(d => d.checked);
    if (selected.length === 0) {
      alert("Centang terlebih dahulu siswa yang mengikuti ekstrakurikuler ini sebelum mengunduh template Excel!");
      return;
    }
    await downloadExcelEkskul(kelas, namaEkskul, selected);
  };

  const handleUploadExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) {
      e.target.value = "";
      return;
    }
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const parsed = await parseExcelUpload(file, "ekskul");
      if (parsed.dataEkskul && parsed.dataEkskul.length > 0) {
        const byNis = new Map<string, Partial<NilaiEkskulItem>>();
        parsed.dataEkskul.forEach(p => {
          if (p.nis) byNis.set(p.nis.trim(), p);
        });

        let matchedCount = 0;
        const updated = data.map(row => {
          const found = byNis.get(row.nis.trim());
          if (found) {
            matchedCount++;
            return {
              ...row,
              predikat: found.predikat || row.predikat || "Baik",
              keterangan: found.keterangan !== undefined && found.keterangan !== "" ? found.keterangan : row.keterangan,
              checked: true,
            };
          }
          return row;
        });

        setData(updated);
        setSelectAll(updated.length > 0 && updated.every(d => Boolean(d.checked)));
        setIsDirty(matchedCount > 0);

        const unmatchedCount = parsed.dataEkskul.length - matchedCount;
        alert(
          matchedCount > 0
            ? `Berhasil mencocokkan nilai ekskul untuk ${matchedCount} dari ${parsed.dataEkskul.length} baris Excel${unmatchedCount > 0 ? ` (${unmatchedCount} baris tidak cocok dengan kelas ini)` : ""}! Tekan tombol 'Simpan Nilai Ekskul' untuk menyimpan.`
            : `Tidak ada NIS di file Excel yang cocok dengan daftar siswa kelas ${kelas}.`
        );
      } else {
        alert("File Excel tidak memuat data peserta ekstrakurikuler yang valid.");
      }
    } catch (err: any) {
      alert("Gagal membaca Excel: " + err.message);
    }
  };

  const handleSave = () => {
    if (readOnly) return;
    const selectedCountNow = data.filter(d => d.checked).length;
    if (selectedCountNow === 0) {
      const confirmEmpty = window.confirm(
        `Tidak ada siswa yang dicentang untuk ${namaEkskul} (Kelas ${kelas}).\n\nSimpan untuk mengosongkan daftar peserta ekstrakurikuler ini di kelas ini?`
      );
      if (!confirmEmpty) return;
    }
    // Kirim seluruh roster kelas (dengan flag checked: true/false) agar siswa yang di-uncheck dihapus di storage
    onSave(data);
    setIsDirty(false);
  };

  const selectedCount = data.filter(d => d.checked).length;

  return (
    <div className="space-y-4">
      {readOnly && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Mode baca saja: Penilaian ekstrakurikuler sedang dikunci.</span>
        </div>
      )}

      {/* Action Toolbar */}
      <div className="card-retro p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={readOnly}
            onClick={() => toggleSelectAll(true)}
            className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
            <span>Pilih Semua ({data.length})</span>
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => toggleSelectAll(false)}
            className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Square className="w-3.5 h-3.5 text-slate-400" />
            <span>Hapus Pilihan</span>
          </button>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            {selectedCount} Siswa Tercentang
          </span>
          {isDirty && !readOnly && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
              Perubahan belum disimpan
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5"
            title="Unduh Template Excel untuk siswa tercentang"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Unduh Excel</span>
          </button>

          <label className={`btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 ${readOnly ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
            <Upload className="w-3.5 h-3.5 text-slate-600" />
            <span>Unggah Excel</span>
            <input
              type="file"
              accept=".xlsx,.xls"
              disabled={readOnly}
              onChange={handleUploadExcel}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || readOnly}
            className="btn-primary text-xs px-4 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? "Menyimpan..." : "Simpan Nilai Ekskul"}</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm bg-white custom-scrollbar">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-800 font-bold uppercase border-b border-slate-200">
              <th className="py-3 px-3 text-center w-12">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={selectAll}
                  onChange={e => toggleSelectAll(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                  title="Pilih / Batalkan Semua"
                />
              </th>
              <th className="py-3 px-3 text-center w-28">NIS</th>
              <th className="py-3 px-3 min-w-[200px]">Nama Lengkap Siswa</th>
              <th className="py-3 px-3 w-40 text-center">Predikat Ekskul</th>
              <th className="py-3 px-3 min-w-[260px]">Keterangan / Capaian Kegiatan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {data.map((item) => (
              <tr
                key={item.nis}
                className={item.checked ? "bg-emerald-50/20 hover:bg-emerald-50/40" : "opacity-60 hover:opacity-100 hover:bg-slate-50"}
              >
                <td className="py-2.5 px-3 text-center">
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={item.checked || false}
                    onChange={e => handleRowChange(item.nis, "checked", e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                  />
                </td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-500 font-semibold">
                  {item.nis}
                </td>
                <td className="py-2.5 px-3 font-semibold text-slate-900">
                  {item.nama_siswa}
                </td>
                <td className="p-1.5 text-center">
                  <select
                    disabled={!item.checked || readOnly}
                    value={item.predikat || "Baik"}
                    onChange={e => handleRowChange(item.nis, "predikat", e.target.value)}
                    className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 font-semibold bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-emerald-600"
                  >
                    <option value="Sangat Baik">Sangat Baik</option>
                    <option value="Baik">Baik</option>
                    <option value="Cukup">Cukup</option>
                    <option value="Kurang">Kurang</option>
                  </select>
                </td>
                <td className="p-1.5">
                  <input
                    type="text"
                    disabled={!item.checked || readOnly}
                    value={item.keterangan || ""}
                    onChange={e => handleRowChange(item.nis, "keterangan", e.target.value)}
                    placeholder={item.checked ? "Aktif, disiplin, dan menunjukkan dedikasi..." : "Centang siswa untuk mengisi capaian..."}
                    className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 font-medium disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-emerald-600"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card-retro p-3.5 flex flex-wrap justify-between items-center gap-3 bg-white border border-slate-200 rounded-xl shadow-sm">
        <span className="text-xs text-slate-500 font-medium">
          Siswa yang <strong>tidak dicentang</strong> akan dihapus dari daftar ekstrakurikuler ini saat Anda menekan Simpan dan <strong>tidak akan muncul</strong> pada lembar rapor cetak.
        </span>
        <button
          onClick={handleSave}
          disabled={isSaving || readOnly}
          className="btn-primary px-5 py-2 text-xs disabled:opacity-50 flex items-center gap-1.5"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? "Menyimpan..." : "Simpan Nilai Ekskul"}</span>
        </button>
      </div>
    </div>
  );
}
