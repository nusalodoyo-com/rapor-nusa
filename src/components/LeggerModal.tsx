"use client";

import React, { useMemo, useRef, useState } from "react";
import { LeggerResponse, SchoolConfig } from "@/types";
import { downloadLeggerExcel } from "@/lib/excel/excelHandler";
import { getWaliKelasByKelas } from "@/lib/storage";
import { FileSpreadsheet, Loader2, Printer, X } from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  leggerData: LeggerResponse | null;
  tahun: string;
  semester: string;
  kelas: string;
  config: SchoolConfig;
}

export default function LeggerModal({
  isOpen,
  onClose,
  leggerData,
  tahun,
  semester,
  kelas,
  config,
}: Props) {
  const printAreaRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const waliInfo = useMemo(() => {
    if (!isOpen || !kelas) return null;
    return getWaliKelasByKelas(config.id, kelas);
  }, [isOpen, config.id, kelas]);

  if (!isOpen || !leggerData || !leggerData.success) return null;

  const semLabel = semester === "1" ? "Gasal" : "Genap";
  const cleanTahun = tahun.replace("/", "-");
  const tanggalTtd =
    config.tanggal_rapor ||
    new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  const handleDownloadExcel = async () => {
    setIsDownloading(true);
    try {
      await downloadLeggerExcel(leggerData, tahun, semester, kelas, config);
    } catch (err) {
      console.error("Gagal mengunduh file Excel Legger:", err);
      alert("Terjadi kesalahan saat membuat file Excel Legger.");
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePrintLegger = () => {
    const originalTitle = document.title;
    document.title = `Legger_${config.jenjang}_Kelas_${kelas}_${semLabel}_${cleanTahun}`;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:m-0 print:static print:bg-white print:overflow-visible print:block">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-7xl max-h-[96vh] flex flex-col overflow-hidden print:border-none print:shadow-none print:m-0 print:p-0 print:max-w-none print:max-h-none print:overflow-visible print:block animate-in fade-in zoom-in-95">
        {/* Modal Header Clean */}
        <div className="flex flex-wrap items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50 no-print gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex flex-wrap items-center gap-2 uppercase">
              <span>📊 Legger Nilai &amp; Peringkat Siswa:</span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                Kelas {kelas} ({config.jenjang})
              </span>
            </h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {config.nama_madrasah} &bull; Tahun {tahun} &bull; Semester{" "}
              {semester === "1" ? "Gasal (1)" : "Genap (2)"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintLegger}
              className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
              title="Cetak Legger dalam orientasi Landscape A4"
            >
              <Printer className="w-4 h-4 text-emerald-600" />
              <span>Cetak Legger (Landscape)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={isDownloading}
              className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50"
              title="Unduh file Legger dalam format Microsoft Excel (.xlsx)"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>{isDownloading ? "Menyiapkan Excel..." : "Download Excel (.xlsx)"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary p-2 text-slate-500 hover:text-slate-800"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body / Legger Printable Area */}
        <div
          id="legger-printable-area"
          className="p-6 overflow-auto flex-1 custom-scrollbar print:p-0 print:overflow-visible"
          ref={printAreaRef}
        >
          <div className="legger-print-container">
            {/* Header Cetak Formal */}
            <div className="text-center mb-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                {config.nama_yayasan}
              </h4>
              <h2 className="text-sm md:text-base font-black text-emerald-950 tracking-wide uppercase">
                LEGER NILAI HASIL BELAJAR PESERTA DIDIK - {config.nama_madrasah}
              </h2>
              <p className="text-[10px] text-slate-600">
                NSM: {config.nsm} | NPSN: {config.npsn} | Akreditasi: {config.akreditasi}
              </p>
              <div className="flex justify-center items-center gap-4 text-[11px] text-slate-700 mt-1 font-semibold">
                <span>
                  <strong>Kelas:</strong> {kelas}
                </span>
                <span>•</span>
                <span>
                  <strong>Semester:</strong> {semester === "1" ? "Gasal (1)" : "Genap (2)"}
                </span>
                <span>•</span>
                <span>
                  <strong>Tahun Ajaran:</strong> {tahun}
                </span>
              </div>
            </div>

            {/* Tabel Matriks Nilai & Ranking */}
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-[9px] border border-slate-900 border-collapse text-center">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                    <th rowSpan={2} className="border border-slate-900 py-1.5 px-1 w-6">
                      No
                    </th>
                    <th rowSpan={2} className="border border-slate-900 py-1.5 px-1 w-14">
                      NIS
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 py-1.5 px-2 min-w-[130px] text-left"
                    >
                      Nama Siswa
                    </th>
                    <th
                      colSpan={leggerData.mapel.length}
                      className="border border-slate-900 py-1 px-1 bg-emerald-50 text-emerald-950 font-extrabold"
                    >
                      Nilai Capaian Hasil Belajar (Nilai Akhir)
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 py-1.5 px-1 w-10 bg-purple-50 text-purple-950"
                    >
                      Jml
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 py-1.5 px-1 w-10 bg-purple-50 text-purple-950"
                    >
                      Rata
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 py-1.5 px-1 w-8 bg-amber-50 text-amber-950 font-bold"
                    >
                      Pkr
                    </th>
                    <th colSpan={3} className="border border-slate-900 py-1 px-1 bg-slate-100">
                      Presensi
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 py-1.5 px-2 min-w-[140px] text-left"
                    >
                      Keputusan &amp; Catatan
                    </th>
                  </tr>
                  <tr className="bg-slate-50 border-b border-slate-900 font-bold">
                    {leggerData.mapel.map((m) => (
                      <th
                        key={m.kode_mapel}
                        className="border border-slate-900 py-1 px-0.5 w-8 text-[8px]"
                        title={`${m.nama_mapel} (KKM: ${m.kkm})`}
                      >
                        {m.kode_mapel}
                      </th>
                    ))}
                    <th className="border border-slate-900 py-1 px-1 w-5 bg-amber-50">S</th>
                    <th className="border border-slate-900 py-1 px-1 w-5 bg-blue-50">I</th>
                    <th className="border border-slate-900 py-1 px-1 w-5 bg-rose-50">A</th>
                  </tr>
                </thead>
                <tbody>
                  {leggerData.siswa.map((s, idx) => {
                    const hasKeputusan = Boolean(s.keputusan && s.keputusan !== "-");
                    const hasCatatan = Boolean(s.catatan && s.catatan.trim());
                    return (
                      <tr key={s.nis} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"}>
                        <td className="border border-slate-900 py-1 px-1 font-mono">{idx + 1}</td>
                        <td className="border border-slate-900 py-1 px-1 font-mono font-medium">
                          {s.nis}
                        </td>
                        <td className="border border-slate-900 py-1 px-2 text-left font-semibold text-slate-800">
                          {s.nama}
                        </td>
                        {leggerData.mapel.map((m) => {
                          const score = s.scores[m.kode_mapel] || 0;
                          const det = s.mapelDetails[m.kode_mapel];
                          const kkmEfektif = det?.kkm_efektif ?? m.kkm ?? 75;
                          const isUnderKkm = score > 0 && score < kkmEfektif;
                          return (
                            <td
                              key={m.kode_mapel}
                              className={`border border-slate-900 py-1 px-0.5 font-mono ${
                                isUnderKkm
                                  ? "text-rose-600 bg-rose-50/40 font-bold"
                                  : "text-slate-800"
                              }`}
                              title={`${m.nama_mapel}: ${score || "-"} (KKTP/KKM: ${kkmEfektif})`}
                            >
                              {score > 0 ? score : "-"}
                            </td>
                          );
                        })}
                        <td className="border border-slate-900 py-1 px-1 font-mono font-bold bg-purple-50/30">
                          {s.totalScore > 0 ? s.totalScore : "-"}
                        </td>
                        <td className="border border-slate-900 py-1 px-1 font-mono font-bold bg-purple-50/30">
                          {s.averageScore > 0 ? s.averageScore : "-"}
                        </td>
                        <td className="border border-slate-900 py-1 px-1 font-mono font-bold text-emerald-800 bg-amber-50/40">
                          {s.ranking > 0 ? s.ranking : "-"}
                        </td>
                        <td className="border border-slate-900 py-1 px-1 font-mono">
                          {s.sakit || 0}
                        </td>
                        <td className="border border-slate-900 py-1 px-1 font-mono">
                          {s.izin || 0}
                        </td>
                        <td className="border border-slate-900 py-1 px-1 font-mono text-rose-600">
                          {s.alpha || 0}
                        </td>
                        <td className="border border-slate-900 py-1 px-1.5 text-left text-[8px] leading-tight">
                          {hasKeputusan && (
                            <div className="font-bold text-emerald-900">{s.keputusan}</div>
                          )}
                          {hasCatatan && (
                            <div className="text-slate-700">{s.catatan.trim()}</div>
                          )}
                          {!hasKeputusan && !hasCatatan && (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Baris Rata-Rata Kelas */}
                  <tr className="bg-emerald-50/60 font-bold border-t-2 border-slate-900 text-slate-900">
                    <td
                      colSpan={3}
                      className="border border-slate-900 py-1.5 px-2 text-center uppercase"
                    >
                      Rata-Rata Nilai Kelas
                    </td>
                    {leggerData.mapel.map((m) => {
                      const avg = leggerData.classAverageMapel?.[m.kode_mapel] || 0;
                      return (
                        <td key={m.kode_mapel} className="border border-slate-900 py-1 px-0.5 font-mono">
                          {avg > 0 ? avg : "-"}
                        </td>
                      );
                    })}
                    <td colSpan={2} className="border border-slate-900 py-1 px-1 font-mono text-center">
                      {leggerData.totalClassAverage && leggerData.totalClassAverage > 0
                        ? leggerData.totalClassAverage
                        : "-"}
                    </td>
                    <td colSpan={5} className="border border-slate-900 py-1 px-1 bg-slate-100"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Kolom Tanda Tangan Dinamis */}
            <div className="grid grid-cols-2 mt-8 text-[11px] text-center signature-block break-inside-avoid">
              <div>
                <p className="mb-14">
                  Mengetahui,
                  <br />
                  <strong>Kepala {config.nama_madrasah}</strong>
                </p>
                <p className="font-bold underline uppercase">
                  {config.kepala_madrasah || "(..................................................)"}
                </p>
                <p className="text-[10px] text-slate-600 font-mono">
                  NIP: {config.nip_kepala && config.nip_kepala !== "-" ? config.nip_kepala : "-"}
                </p>
              </div>
              <div>
                <p className="mb-14">
                  {config.kota_tanggal || "Blitar"}, {tanggalTtd}
                  <br />
                  <strong>Wali Kelas {kelas}</strong>
                </p>
                <p className="font-bold underline uppercase">
                  {waliInfo?.nama || "(..................................................)"}
                </p>
                <p className="text-[10px] text-slate-600 font-mono">
                  NIP: {waliInfo?.nip && waliInfo.nip !== "-" ? waliInfo.nip : "-"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
