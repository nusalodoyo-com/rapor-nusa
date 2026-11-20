"use client";

import React, { useState, useEffect } from "react";
import { LeggerResponse, SchoolConfig, User } from "@/types";
import { Printer, X, Upload, BookOpen, FileText } from "lucide-react";
import KopMadrasah from "./KopMadrasah";
import RaporMtsTemplate from "./rapor/RaporMtsTemplate";
import RaporMaTemplate from "./rapor/RaporMaTemplate";
import { saveUserTtd } from "@/lib/storage";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  leggerData: LeggerResponse | null;
  tahun: string;
  semester: string;
  kelas: string;
  config: SchoolConfig;
  currentUser: User | null;
}

export default function CetakRaporModal({
  isOpen,
  onClose,
  leggerData,
  tahun,
  semester,
  kelas,
  config,
  currentUser,
}: Props) {
  const [selectedNis, setSelectedNis] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"rapor" | "cover">("rapor");
  const [ttdBase64, setTtdBase64] = useState<string>(currentUser?.ttd_url || "");

  // Auto select siswa pertama jika belum ada yang terpilih
  useEffect(() => {
    if (leggerData && leggerData.siswa.length > 0 && !selectedNis) {
      setSelectedNis(leggerData.siswa[0].nis);
    }
  }, [leggerData, selectedNis]);

  if (!isOpen || !leggerData || !leggerData.success) return null;

  const currentSiswa = leggerData.siswa.find(s => s.nis === selectedNis) || leggerData.siswa[0];
  const totalSiswa = leggerData.siswa.length;

  // Nama file otomatis untuk download PDF / Save as PDF
  const semLabel = semester === "1" ? "Gasal" : "Genap";
  const cleanTahun = tahun.replace("/", "-");
  const autoFileName = currentSiswa
    ? `${currentSiswa.nama}_Kelas ${kelas}_${semLabel}_${cleanTahun}`
    : `Rapor Tengah Semester_Kelas ${kelas}_${semLabel}_${cleanTahun}`;

  const handleTtdUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      if (ev.target?.result) {
        const base64 = String(ev.target.result);
        setTtdBase64(base64);
        if (currentUser) {
          saveUserTtd(config.id, currentUser.id, base64);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  // Cetak & Unduh PDF Otomatis (ReLaXed Single Page A4 Standard)
  const handlePrint = () => {
    if (!currentSiswa) {
      alert("Pilih siswa terlebih dahulu!");
      return;
    }

    const originalTitle = document.title;
    // Set document.title agar dialog cetak / Save as PDF browser otomatis menamai file dengan nama siswa
    document.title = autoFileName;

    window.print();

    // Kembalikan document.title setelah selesai mencetak
    setTimeout(() => {
      document.title = originalTitle;
    }, 1200);
  };

  const isMts = config.id === "mts";

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:m-0 print:static print:bg-white print:overflow-visible print:block">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[96vh] flex flex-col overflow-hidden print:border-none print:shadow-none print:m-0 print:p-0 print:max-w-none print:max-h-none print:overflow-visible print:block animate-in fade-in zoom-in-95">
        {/* Modal Controls Bar (Hidden during print) */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-slate-50 no-print flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
            {/* Student Selector */}
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-bold text-slate-800 uppercase block mb-1">
                Pilih Siswa ({config.jenjang}):
              </label>
              <select
                value={selectedNis}
                onChange={e => setSelectedNis(e.target.value)}
                className="w-full text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 shadow-xs focus:outline-none focus:border-emerald-600"
              >
                {leggerData.siswa.map((s, idx) => (
                  <option key={s.nis} value={s.nis}>
                    {idx + 1}. {s.nama} (NIS: {s.nis}) — Ranking {s.ranking}
                  </option>
                ))}
              </select>
            </div>

            {/* Tab Nav: Lembar Rapor Tengah Semester vs Cover vs P5RA */}
            <div className="flex items-center gap-1.5 mt-2 sm:mt-4">
              <button
                type="button"
                onClick={() => setActiveTab("rapor")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition flex items-center gap-1 ${
                  activeTab === "rapor"
                    ? "btn-primary"
                    : "btn-secondary"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Rapor {config.jenjang} (1 Lembar A4)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("cover")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition flex items-center gap-1 ${
                  activeTab === "cover"
                    ? "btn-primary"
                    : "btn-secondary"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Cover</span>
              </button>
            </div>

            {/* Upload TTD Wali Kelas */}
            <div className="w-36 sm:w-44 mt-2 sm:mt-4">
              <label className="flex items-center justify-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-dashed border-slate-300 bg-white hover:bg-slate-50 cursor-pointer shadow-xs transition text-slate-700">
                <Upload className="w-3.5 h-3.5 mr-1 text-brand-600" />
                <span>{ttdBase64 ? "Ganti TTD" : "Upload TTD"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleTtdUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Action Buttons: Cetak / Simpan PDF Otomatis */}
          <div className="flex items-center gap-2">
            <div className="hidden md:flex flex-col text-right mr-1">
              <span className="text-[10px] font-black text-slate-500 uppercase">File Otomatis:</span>
              <span className="text-[11px] font-mono font-bold text-brand-800 truncate max-w-[220px]">
                {autoFileName}.pdf
              </span>
            </div>

            <button
              onClick={handlePrint}
              disabled={!currentSiswa}
              title={`Simpan PDF 1 Halaman: ${autoFileName}.pdf`}
              className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak 1 Halaman A4</span>
            </button>

            <button
              onClick={onClose}
              className="btn-secondary p-2 text-slate-500 hover:text-slate-800"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Printable Sheet (A4 Portrait Container) */}
        <div id="rapor-printable-area" className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-200/90 flex justify-center print:p-0 print:m-0 print:bg-white print:overflow-visible print:block">
          {activeTab === "cover" ? (
            /* ================= COVER RAPOR MADRASAH ================= */
            <div className="rapor-print-container bg-white shadow-xl border border-slate-300 p-12 w-full max-w-[210mm] min-h-[297mm] flex flex-col justify-between text-center text-slate-900 leading-normal">
              <div>
                <h2 className="text-xl font-black uppercase tracking-widest text-slate-800">
                  RAPOR TENGAH SEMESTER
                </h2>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600 mt-1">
                  MADRASAH {config.jenjang.toUpperCase()}
                </h3>
                <div className="w-24 h-1 bg-brand-600 mx-auto my-4"></div>
              </div>

              <div className="my-8 flex justify-center">
                <div className="w-36 h-36 border-4 border-[#006e14] p-3 rounded-2xl bg-white shadow-md flex items-center justify-center">
                  <img
                    src={isMts ? "/logo-mts.png" : "/logo-ma.png"}
                    alt={isMts ? "Logo MTs Ma'arif NU 2 Sutojayan" : "Logo MA Ma'arif Nurus Salam"}
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="space-y-4 max-w-md mx-auto my-6 text-left border-2 border-slate-800 p-6 rounded-lg bg-slate-50/50">
                <div className="text-center font-bold text-xs uppercase tracking-wider text-slate-600 mb-2 border-b border-slate-300 pb-2">
                  Identitas Peserta Didik
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 uppercase block font-semibold">Nama Siswa:</label>
                  <p className="text-sm font-black uppercase text-slate-900 border-b border-dotted border-slate-400 pb-1">
                    {currentSiswa.nama}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] text-slate-500 uppercase block font-semibold">NIS:</label>
                    <p className="text-xs font-mono font-bold text-slate-900 border-b border-dotted border-slate-400 pb-1">
                      {currentSiswa.nis}
                    </p>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 uppercase block font-semibold">NISN:</label>
                    <p className="text-xs font-mono font-bold text-slate-900 border-b border-dotted border-slate-400 pb-1">
                      {currentSiswa.nisn || "-"}
                    </p>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 uppercase block font-semibold">Rombongan Belajar (Kelas):</label>
                  <p className="text-xs font-bold text-slate-900 border-b border-dotted border-slate-400 pb-1">
                    Kelas {kelas}
                  </p>
                </div>
              </div>

              <div className="space-y-1 text-center pt-8">
                <h3 className="text-base font-black uppercase text-slate-900 tracking-wide">
                  {config.nama_madrasah}
                </h3>
                <p className="text-xs font-semibold text-slate-700">
                  NSM: {config.nsm} | NPSN: {config.npsn}
                </p>
                <p className="text-[11px] text-slate-600">
                  {config.alamat}, Kab. {config.kabupaten}, Jawa Timur
                </p>
                <p className="text-xs font-bold text-slate-800 pt-4 uppercase tracking-widest">
                  LEMBAGA PENDIDIKAN MA&apos;ARIF NU
                </p>
              </div>
            </div>
          ) : (
            /* ================= TEMPLATE TERPISAH: RAPOR MTS ATAU RAPOR MA (1 LEMBAR A4) ================= */
            <div className="flex justify-center w-full">
              {isMts ? (
                <RaporMtsTemplate
                  siswa={currentSiswa}
                  kelas={kelas}
                  semester={semester}
                  tahun={tahun}
                  config={config}
                  allMapel={leggerData.mapel}
                  totalSiswa={totalSiswa}
                  waliNama={currentUser?.nama_user}
                  waliNip={currentUser?.nip}
                  ttdBase64={ttdBase64}
                />
              ) : (
                <RaporMaTemplate
                  siswa={currentSiswa}
                  kelas={kelas}
                  semester={semester}
                  tahun={tahun}
                  config={config}
                  allMapel={leggerData.mapel}
                  totalSiswa={totalSiswa}
                  waliNama={currentUser?.nama_user}
                  waliNip={currentUser?.nip}
                  ttdBase64={ttdBase64}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
