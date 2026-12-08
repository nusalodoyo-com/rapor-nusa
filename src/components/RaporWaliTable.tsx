"use client";

import React, { useState, useEffect } from "react";
import { RaporWaliItem } from "@/types";
import { getTingkatFromKelas } from "@/lib/grading";
import { Save } from "lucide-react";

interface Props {
  initialData: RaporWaliItem[];
  onSave: (data: RaporWaliItem[]) => void;
  isSaving: boolean;
  semester?: string;
  kelas?: string;
}

export default function RaporWaliTable({
  initialData,
  onSave,
  isSaving,
  semester = "2",
  kelas = "",
}: Props) {
  const [data, setData] = useState<RaporWaliItem[]>([]);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const isSemesterGenap = semester === "2";
  const tingkat = getTingkatFromKelas(kelas);
  const isTingkatAkhir = tingkat === 9 || tingkat === 12;

  const handleRowChange = <K extends keyof RaporWaliItem>(
    nis: string,
    field: K,
    val: RaporWaliItem[K]
  ) => {
    setData((prev) =>
      prev.map((row) => (row.nis === nis ? { ...row, [field]: val } : row))
    );
  };

  const clampNonNegativeInt = (raw: string): number => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.floor(parsed);
  };

  const handleSave = () => {
    onSave(data);
  };

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm bg-white custom-scrollbar">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-800 font-bold uppercase border-b border-slate-200">
              <th className="py-2.5 px-3 text-center w-24">NIS</th>
              <th className="py-2.5 px-3 min-w-[180px]">Nama Siswa</th>
              <th className="py-2.5 px-2 text-center w-20 bg-emerald-50 text-emerald-950">
                Sakit (S)
              </th>
              <th className="py-2.5 px-2 text-center w-20 bg-teal-50 text-teal-950">
                Izin (I)
              </th>
              <th className="py-2.5 px-2 text-center w-20 bg-rose-50 text-rose-950">
                Alpha (A)
              </th>
              <th className="py-2.5 px-3 min-w-[260px]">Catatan Wali Kelas</th>
              <th className="py-2.5 px-3 w-40 text-center">Keputusan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {data.map((item) => (
              <tr key={item.nis} className="hover:bg-slate-50/70">
                <td className="py-2 px-3 text-center font-mono font-semibold text-slate-600 bg-slate-50/60">
                  {item.nis}
                </td>
                <td className="py-2 px-3 font-semibold text-slate-900">
                  {item.nama_siswa}
                </td>
                <td className="p-1.5 text-center bg-emerald-50/20">
                  <input
                    type="number"
                    min={0}
                    value={item.sakit || ""}
                    onChange={(e) =>
                      handleRowChange(item.nis, "sakit", clampNonNegativeInt(e.target.value))
                    }
                    className="w-14 text-center font-bold py-1 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-emerald-600"
                  />
                </td>
                <td className="p-1.5 text-center bg-teal-50/20">
                  <input
                    type="number"
                    min={0}
                    value={item.izin || ""}
                    onChange={(e) =>
                      handleRowChange(item.nis, "izin", clampNonNegativeInt(e.target.value))
                    }
                    className="w-14 text-center font-bold py-1 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-teal-600"
                  />
                </td>
                <td className="p-1.5 text-center bg-rose-50/20">
                  <input
                    type="number"
                    min={0}
                    value={item.tanpa_keterangan || ""}
                    onChange={(e) =>
                      handleRowChange(
                        item.nis,
                        "tanpa_keterangan",
                        clampNonNegativeInt(e.target.value)
                      )
                    }
                    className="w-14 text-center font-bold py-1 rounded-lg border border-rose-200 bg-rose-50/40 text-rose-900 focus:outline-none focus:border-rose-600"
                  />
                </td>
                <td className="p-1.5">
                  <input
                    type="text"
                    value={item.catatan_wali || ""}
                    onChange={(e) =>
                      handleRowChange(item.nis, "catatan_wali", e.target.value)
                    }
                    placeholder="Tuliskan catatan perkembangan karakter & motivasi..."
                    className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-medium focus:outline-none focus:border-emerald-600"
                  />
                </td>
                <td className="p-1.5 text-center">
                  <select
                    disabled={!isSemesterGenap}
                    value={isSemesterGenap ? item.keputusan || "-" : "-"}
                    onChange={(e) =>
                      handleRowChange(
                        item.nis,
                        "keputusan",
                        e.target.value as RaporWaliItem["keputusan"]
                      )
                    }
                    title={
                      isSemesterGenap
                        ? "Pilih keputusan akhir tahun"
                        : "Keputusan kenaikan/kelulusan hanya aktif di Semester Genap (2)"
                    }
                    className="w-full text-xs py-1.5 px-2 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:border-emerald-600"
                  >
                    <option value="-">-</option>
                    {isTingkatAkhir ? (
                      <>
                        <option value="Lulus">Lulus</option>
                        <option value="Tidak Lulus">Tidak Lulus</option>
                      </>
                    ) : (
                      <>
                        <option value="Naik Kelas">Naik Kelas</option>
                        <option value="Tinggal Kelas">Tinggal Kelas</option>
                      </>
                    )}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card-retro p-3.5 flex flex-wrap justify-between items-center gap-3 bg-white">
        <span className="text-xs font-semibold text-slate-700">
          Total Siswa: <strong>{data.length}</strong> Anak
        </span>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="btn-primary px-5 py-2 text-xs flex items-center gap-1.5"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? "Menyimpan..." : "Simpan Presensi & Catatan"}</span>
        </button>
      </div>
    </div>
  );
}
