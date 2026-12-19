"use client";

import React, { useState, useEffect, useMemo } from "react";
import { LeggerResponse, SchoolConfig, User, SiswaLegger, NilaiP5RAItem } from "@/types";
import { Printer, X, Upload, BookOpen, FileText, Heart, Layers, Info } from "lucide-react";
import KopMadrasah from "./KopMadrasah";
import RaporMtsTemplate from "./rapor/RaporMtsTemplate";
import RaporMaTemplate from "./rapor/RaporMaTemplate";
import {
  getNilaiP5RA,
  saveUserTtd,
  getWaliKelasByKelas,
  getRekapKirimNilaiKelas,
} from "@/lib/storage";
import { getFaseFromKelas, isSameKelas } from "@/lib/grading";

function getTopTenRanking(ranking: unknown): number | null {
  if (typeof ranking !== "number" || !Number.isFinite(ranking)) return null;
  const rankInt = Math.trunc(ranking);
  return rankInt >= 1 && rankInt <= 10 ? rankInt : null;
}

function hasValidStudentScore(s: SiswaLegger): boolean {
  const hasTotal = typeof s.totalScore === "number" && Number.isFinite(s.totalScore) && s.totalScore > 0;
  const hasAvg = typeof s.averageScore === "number" && Number.isFinite(s.averageScore) && s.averageScore > 0;
  return hasTotal || hasAvg;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  leggerData: LeggerResponse | null;
  tahun: string;
  semester: string;
  kelas: string;
  config: SchoolConfig;
  currentUser: User | null;
  initialNis?: string;
  allKelas?: string[];
  onChangeKelas?: (kelas: string) => void;
}

const PANCA_CINTA_DIMENSI = [
  "Cinta Allah & Rasul",
  "Cinta Ilmu",
  "Cinta Lingkungan",
  "Cinta Sesama",
  "Cinta Tanah Air",
] as const;

export default function CetakRaporModal({
  isOpen,
  onClose,
  leggerData,
  tahun,
  semester,
  kelas,
  config,
  currentUser,
  initialNis,
  allKelas,
  onChangeKelas,
}: Props) {
  const [selectedNis, setSelectedNis] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"rapor" | "cover" | "p5ra">("rapor");
  const [raporMode, setRaporMode] = useState<"sas" | "sts">("sas");
  const [isBatchPrinting, setIsBatchPrinting] = useState(false);
  const [ttdVersion, setTtdVersion] = useState(0);
  const [ttdBase64, setTtdBase64] = useState<string>("");

  const allSiswa = useMemo(
    () => (Array.isArray(leggerData?.siswa) ? leggerData.siswa : []),
    [leggerData]
  );
  const allMapel = useMemo(
    () => (Array.isArray(leggerData?.mapel) ? leggerData.mapel : []),
    [leggerData]
  );

  // Deteksi mapel yang sudah ada nilainya namun masih berstatus Draf (belum difinalisasi/dikunci guru)
  const unfinalizedDraftMapels = useMemo(() => {
    if (!isOpen || !kelas || !config?.id) return [];
    const rekap = getRekapKirimNilaiKelas(config.id, kelas, tahun, semester);
    return rekap.filter((r) => !r.is_sent).map((r) => r.mapel.nama_mapel);
  }, [isOpen, config?.id, kelas, tahun, semester]);

  // Reset selectedNis saat modal dibuka, ganti kelas, ganti leggerData, atau menerima initialNis
  useEffect(() => {
    if (!isOpen || allSiswa.length === 0) return;

    if (initialNis && allSiswa.some((s) => s.nis === initialNis)) {
      setSelectedNis(initialNis);
      return;
    }

    setSelectedNis((prev) => {
      if (prev && allSiswa.some((s) => s.nis === prev)) {
        return prev;
      }
      return allSiswa[0].nis;
    });
  }, [isOpen, kelas, allSiswa, initialNis]);

  // Resolve Wali Kelas asli untuk kelas ini (tidak pernah memakai nama Admin Utama / admin_mts / admin_ma / Kamad)
  const waliInfo = useMemo(() => {
    if (!isOpen || !kelas) return null;
    return getWaliKelasByKelas(config.id, kelas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.id, kelas, isOpen, ttdVersion]);

  const isPrivilegedObserver =
    !currentUser ||
    currentUser.role === "admin" ||
    currentUser.role === "kamad" ||
    currentUser.role === "guru" ||
    Boolean(currentUser.is_super_admin);

  const fallbackWaliUser =
    !isPrivilegedObserver &&
    (!currentUser.kelas_diampu ||
      currentUser.kelas_diampu
        .split(",")
        .some((k) => isSameKelas(k.trim(), kelas)))
      ? currentUser
      : null;

  const waliNama = waliInfo?.nama || fallbackWaliUser?.nama_user || "";
  const waliNip = waliInfo?.nip || fallbackWaliUser?.nip || "-";
  const waliUserId = waliInfo?.user?.id || fallbackWaliUser?.id || "";

  // Sinkronkan TTD Wali Kelas saat modal dibuka / ganti kelas / ganti user
  useEffect(() => {
    if (!isOpen) return;
    setTtdBase64(waliInfo?.ttd_url || fallbackWaliUser?.ttd_url || "");
  }, [isOpen, waliInfo?.ttd_url, fallbackWaliUser?.ttd_url]);

  // Muat data P5RA terisolasi per periode dalam useMemo (bukan side-effect di render)
  const p5List = useMemo<NilaiP5RAItem[]>(() => {
    if (!isOpen || !kelas) return [];
    return getNilaiP5RA(config.id, kelas, tahun, semester);
  }, [isOpen, config.id, kelas, tahun, semester]);

  const p5ByNis = useMemo(() => {
    const map = new Map<string, NilaiP5RAItem>();
    for (const item of p5List) {
      map.set(item.nis, item);
    }
    return map;
  }, [p5List]);

  // Hitung jumlah mapel yang sudah memiliki nilai di kelas terpilih untuk info transparansi sumber data
  const { gradedMapelCount, totalMapelCount } = useMemo(() => {
    if (!leggerData || !leggerData.success) {
      return { gradedMapelCount: 0, totalMapelCount: 0 };
    }
    const isPos = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;
    let graded = 0;
    for (const m of allMapel) {
      const hasAny = allSiswa.some((s) => {
        const det = s.mapelDetails?.[m.kode_mapel];
        return (
          isPos(s.scores?.[m.kode_mapel]) ||
          isPos(det?.nilai_akhir) ||
          isPos(det?.lm) ||
          isPos(det?.sts) ||
          isPos(det?.sas)
        );
      });
      if (hasAny) graded++;
    }
    return { gradedMapelCount: graded, totalMapelCount: allMapel.length };
  }, [leggerData, allMapel, allSiswa]);

  // Pulihkan state setelah batch print selesai
  useEffect(() => {
    if (!isBatchPrinting) return;
    const handleAfterPrint = () => {
      setIsBatchPrinting(false);
    };
    window.addEventListener("afterprint", handleAfterPrint);
    return () => window.removeEventListener("afterprint", handleAfterPrint);
  }, [isBatchPrinting]);

  if (!isOpen) return null;

  const selectableKelas = Array.isArray(allKelas)
    ? kelas && !allKelas.includes(kelas)
      ? [kelas, ...allKelas]
      : allKelas
    : [];
  const canSwitchKelas = Boolean(selectableKelas.length > 0 && onChangeKelas);
  const hasLegger = Boolean(leggerData && leggerData.success && allSiswa.length > 0);

  if (!hasLegger || !leggerData) {
    const semEmptyLabel = semester === "1" ? "Gasal" : "Genap";
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Cetak Rapor ({config.jenjang} &bull; Kelas {kelas || "-"})
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary p-1.5 text-slate-500 hover:text-slate-800"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {canSwitchKelas && onChangeKelas && (
            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                Pilih Kelas:
              </label>
              <select
                value={kelas}
                onChange={(e) => onChangeKelas(e.target.value)}
                className="w-full text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 focus:outline-none focus:border-emerald-600"
              >
                {selectableKelas.map((k) => (
                  <option key={k} value={k}>
                    Kelas {k}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            {leggerData?.message ||
              `Belum ada data siswa pada kelas ${kelas || "-"} untuk periode ${semEmptyLabel} ${tahun}.`}
          </div>
        </div>
      </div>
    );
  }

  const currentSiswa =
    allSiswa.find((s) => s.nis === selectedNis) || allSiswa[0];
  const totalSiswa = allSiswa.length;
  const currentTopRank = currentSiswa ? getTopTenRanking(currentSiswa.ranking) : null;
  const currentHasScore = currentSiswa ? hasValidStudentScore(currentSiswa) : false;
  const isMts = config.id === "mts";
  const semLabel = semester === "1" ? "Gasal" : "Genap";
  const cleanTahun = tahun.replace("/", "-");
  const fase = getFaseFromKelas(config.id, kelas);
  const jenjangLengkap = isMts ? "MADRASAH TSANAWIYAH" : "MADRASAH ALIYAH";
  const logoSrc = config.logo_url || (isMts ? "/logo-mts.png" : "/logo-ma.png");

  const modeFileTag = raporMode === "sts" ? "RTS" : "Rapor";
  const autoFileName = currentSiswa
    ? `${modeFileTag}_${currentSiswa.nama}_Kelas_${kelas}_${semLabel}_${cleanTahun}`
    : `${modeFileTag}_Kelas_${kelas}_${semLabel}_${cleanTahun}`;

  const handleTtdUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        const base64 = String(ev.target.result);
        setTtdBase64(base64);
        if (waliUserId) {
          saveUserTtd(config.id, waliUserId, base64);
          setTtdVersion((v) => v + 1);
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Cetak 1 Siswa Aktif
  const handlePrintSingle = () => {
    if (!currentSiswa) {
      alert("Pilih siswa terlebih dahulu!");
      return;
    }
    setIsBatchPrinting(false);
    const originalTitle = document.title;
    document.title = autoFileName;

    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.title = originalTitle;
      }, 1200);
    }, 60);
  };

  // Cetak Semua Siswa 1 Kelas (Batch Print)
  const handlePrintBatch = () => {
    if (allSiswa.length === 0) return;
    const originalTitle = document.title;
    document.title = `${modeFileTag}_Semua_Siswa_Kelas_${kelas}_${semLabel}_${cleanTahun}`;
    setIsBatchPrinting(true);

    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.title = originalTitle;
        setIsBatchPrinting(false);
      }, 1500);
    }, 180);
  };

  const renderCoverSheet = (siswa: SiswaLegger) => (
    <div className="rapor-print-container bg-white shadow-xl border border-slate-300 p-8 sm:px-[14mm] sm:py-[14mm] w-full max-w-[215mm] min-h-[302mm] flex flex-col justify-between text-center text-slate-900 leading-normal mx-auto">
      <div>
        <h2 className="text-xl font-black uppercase tracking-widest text-slate-800">
          {raporMode === "sts" ? "RAPOR TENGAH SEMESTER" : "LAPORAN HASIL BELAJAR"}
        </h2>
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600 mt-1">
          {jenjangLengkap}
        </h3>
        <div className="w-24 h-1 bg-brand-600 mx-auto my-4"></div>
      </div>

      <div className="my-6 flex justify-center">
        <div className="w-36 h-36 border-4 border-[#006e14] p-3 rounded-2xl bg-white shadow-md flex items-center justify-center">
          <img
            src={logoSrc}
            alt={`Logo ${config.nama_madrasah}`}
            loading="eager"
            decoding="sync"
            className="w-full h-full object-contain"
          />
        </div>
      </div>

      <div className="space-y-4 max-w-md w-full mx-auto my-4 text-left border-2 border-slate-800 p-6 rounded-lg bg-slate-50/50">
        <div className="text-center font-bold text-xs uppercase tracking-wider text-slate-600 mb-2 border-b border-slate-300 pb-2">
          Identitas Peserta Didik
        </div>
        <div>
          <label className="text-[10px] text-slate-500 uppercase block font-semibold">
            Nama Peserta Didik:
          </label>
          <p className="text-sm font-black uppercase text-slate-900 border-b border-dotted border-slate-400 pb-1">
            {siswa.nama}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-[10px] text-slate-500 uppercase block font-semibold">NIS:</label>
            <p className="text-xs font-mono font-bold text-slate-900 border-b border-dotted border-slate-400 pb-1">
              {siswa.nis}
            </p>
          </div>
          <div>
            <label className="text-[10px] text-slate-500 uppercase block font-semibold">NISN:</label>
            <p className="text-xs font-mono font-bold text-slate-900 border-b border-dotted border-slate-400 pb-1">
              {siswa.nisn || "-"}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-[10px] text-slate-500 uppercase block font-semibold">
              Kelas / Fase:
            </label>
            <p className="text-xs font-bold text-slate-900 border-b border-dotted border-slate-400 pb-1">
              Kelas {kelas} (Fase {fase})
            </p>
          </div>
          <div>
            <label className="text-[10px] text-slate-500 uppercase block font-semibold">
              Tahun Pelajaran:
            </label>
            <p className="text-xs font-mono font-bold text-slate-900 border-b border-dotted border-slate-400 pb-1">
              {tahun} ({semLabel})
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-1 text-center pt-6">
        <h3 className="text-base font-black uppercase text-slate-900 tracking-wide">
          {config.nama_madrasah}
        </h3>
        <p className="text-xs font-semibold text-slate-700">
          NSM: {config.nsm || "-"} | NPSN: {config.npsn || "-"}
        </p>
        <p className="text-[11px] text-slate-600">
          {[config.alamat, config.kabupaten ? `Kab. ${config.kabupaten}` : "", config.provinsi]
            .filter(Boolean)
            .join(", ")}
        </p>
        <p className="text-xs font-bold text-slate-800 pt-3 uppercase tracking-widest">
          {config.nama_yayasan || "LEMBAGA PENDIDIKAN MA'ARIF NU"}
        </p>
      </div>
    </div>
  );

  const renderP5RASheet = (siswa: SiswaLegger) => {
    const p5 = p5ByNis.get(siswa.nis);

    return (
      <div className="rapor-print-container bg-white shadow-xl border border-slate-300 p-6 sm:px-[14mm] sm:py-[12mm] w-full max-w-[215mm] min-h-[302mm] text-slate-900 leading-normal flex flex-col justify-between mx-auto">
        <div>
          <KopMadrasah config={config} compact />

          <div className="text-center my-3 border-b-2 border-slate-900 pb-2">
            <h4 className="font-black text-xs uppercase tracking-wider text-slate-900">
              LAPORAN HASIL KOKURIKULER P5RA &amp; KURIKULUM BERBASIS CINTA (KBC)
            </h4>
            <p className="text-[10px] text-slate-600 font-medium">
              Standar Keputusan Menteri Agama (KMA) Nomor 1503 Tahun 2025
            </p>
          </div>

          {/* Identitas Siswa */}
          <div className="grid grid-cols-2 text-[10px] text-slate-800 mb-4 bg-slate-50 p-2.5 border border-slate-300 rounded">
            <div className="space-y-0.5">
              <p>
                Nama Peserta Didik : <strong>{siswa.nama}</strong>
              </p>
              <p>
                NIS / NISN :{" "}
                <strong className="font-mono">
                  {siswa.nis} / {siswa.nisn || "-"}
                </strong>
              </p>
            </div>
            <div className="space-y-0.5 text-right">
              <p>
                Kelas / Fase :{" "}
                <strong>
                  {kelas} / Fase {fase}
                </strong>
              </p>
              <p>
                Semester / Tahun :{" "}
                <strong>
                  {semester} ({semLabel}) / {tahun}
                </strong>
              </p>
            </div>
          </div>

          {/* Tema & Capaian Riil Panca Cinta */}
          <div className="mb-4 space-y-3">
            <div className="border border-slate-800 p-3 rounded bg-white">
              <span className="text-[10px] font-bold uppercase text-slate-700 block mb-0.5">
                Tema Projek Penguatan Profil:
              </span>
              <p className="text-xs font-black text-emerald-950">
                {p5?.tema?.trim() || "-"}
              </p>
            </div>

            <h5 className="text-[10px] font-bold uppercase tracking-wide text-slate-900">
              Capaian Dimensi Panca Cinta (Kurikulum Berbasis Cinta):
            </h5>

            <table className="w-full text-[9.5px] border border-slate-800 border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-900 border-b border-slate-800 font-bold text-center">
                  <th className="border border-slate-800 py-1.5 px-2 w-8">No</th>
                  <th className="border border-slate-800 py-1.5 px-3 text-left w-48">
                    Dimensi Panca Cinta
                  </th>
                  <th className="border border-slate-800 py-1.5 px-2 w-20">Predikat</th>
                  <th className="border border-slate-800 py-1.5 px-3 text-left">
                    Deskripsi Capaian Projek Siswa
                  </th>
                </tr>
              </thead>
              <tbody>
                {p5 ? (
                  <tr>
                    <td className="border border-slate-800 py-2 text-center font-mono align-top">
                      1
                    </td>
                    <td className="border border-slate-800 py-2 px-3 font-bold align-top">
                      {p5.dimensi}
                    </td>
                    <td className="border border-slate-800 py-2 text-center font-black text-emerald-800 align-top">
                      {p5.predikat}
                    </td>
                    <td className="border border-slate-800 py-2 px-3 align-top leading-relaxed">
                      {p5.deskripsi?.trim() || "-"}
                    </td>
                  </tr>
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="border border-slate-800 py-4 px-3 text-center text-slate-500 italic"
                    >
                      Belum ada data penilaian P5RA (KBC) untuk periode {semLabel} {tahun}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Referensi 5 Dimensi Panca Cinta */}
            <div className="border border-slate-300 bg-slate-50/70 rounded p-2.5 text-[8.5px] text-slate-700 space-y-1">
              <p className="font-bold text-slate-900 uppercase">
                Fokus 5 Dimensi Panca Cinta KMA 1503/2025:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PANCA_CINTA_DIMENSI.map((dim) => {
                  const isFocused = p5?.dimensi === dim;
                  return (
                    <span
                      key={dim}
                      className={`px-2 py-0.5 rounded border text-[8px] font-semibold ${
                        isFocused
                          ? "bg-emerald-100 text-emerald-950 border-emerald-500 font-bold"
                          : "bg-white text-slate-500 border-slate-200"
                      }`}
                    >
                      {isFocused ? `✓ ${dim}` : dim}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="text-[8.5px] text-slate-600 mb-6 italic">
            * Keterangan Predikat: <strong>MB</strong> = Mulai Berkembang |{" "}
            <strong>BSh</strong> = Berkembang Sesuai Harapan | <strong>BSB</strong> = Berkembang
            Sangat Baik | <strong>SAB</strong> = Sangat Amat Berkembang
          </div>
        </div>

        {/* Tanda Tangan Dinamis */}
        <div className="grid grid-cols-3 text-center text-[10px] text-slate-900 signature-block break-inside-avoid border-t border-slate-900 pt-3">
          <div className="flex flex-col justify-between min-h-[30mm]">
            <p>
              Mengetahui,
              <br />
              <strong>Orang Tua / Wali</strong>
            </p>
            <div className="h-12"></div>
            <div>
              <p className="font-bold underline uppercase">
                {siswa.nama_ortu || "(....................................)"}
              </p>
              <p className="text-[9px] text-transparent select-none">-</p>
            </div>
          </div>

          <div className="flex flex-col justify-between min-h-[30mm] relative">
            <p>
              Mengetahui,
              <br />
              <strong>Kepala {config.nama_madrasah}</strong>
            </p>
            <div className="relative h-14 flex items-center justify-center my-0.5">
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-30 rotate-[-12deg] z-0">
                <div className="w-14 h-14 rounded-full border-2 border-dashed border-[#006e14] flex flex-col items-center justify-center text-[5.5px] font-black text-[#006e14] leading-none p-1 text-center bg-emerald-50/40">
                  <span>MADRASAH</span>
                  <span className="my-0.5 text-[6px] text-amber-700">★ RESMI ★</span>
                  <span>{config.jenjang}</span>
                </div>
              </div>
              {config.ttd_kamad_url ? (
                <img
                  src={config.ttd_kamad_url}
                  alt="Tanda Tangan Kepala Madrasah"
                  className="max-h-13 max-w-[140px] object-contain relative z-10"
                />
              ) : (
                <div className="h-12"></div>
              )}
            </div>
            <div>
              <p className="font-bold underline uppercase relative z-10">
                {config.kepala_madrasah || "(....................................)"}
              </p>
              <p className="text-[9px] text-slate-600 relative z-10 font-mono">
                NIP: {config.nip_kepala && config.nip_kepala !== "-" ? config.nip_kepala : "-"}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between min-h-[30mm]">
            <p>
              {config.kota_tanggal || "Blitar"}, {config.tanggal_rapor || "-"}
              <br />
              <strong>Wali Kelas {kelas}</strong>
            </p>
            <div className="h-14 flex items-center justify-center">
              {ttdBase64 ? (
                <img
                  src={ttdBase64}
                  alt="Tanda Tangan Wali Kelas"
                  className="max-h-12 max-w-[120px] object-contain"
                />
              ) : (
                <div className="h-12"></div>
              )}
            </div>
            <div>
              <p className="font-bold underline uppercase">
                {waliNama || "(....................................)"}
              </p>
              <p className="text-[9px] text-slate-600 font-mono">
                NIP: {waliNip && waliNip !== "-" ? waliNip : "-"}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderRaporSheet = (siswa: SiswaLegger) =>
    isMts ? (
      <RaporMtsTemplate
        siswa={siswa}
        kelas={kelas}
        semester={semester}
        tahun={tahun}
        config={config}
        allMapel={allMapel}
        totalSiswa={totalSiswa}
        mode={raporMode}
        waliNama={waliNama}
        waliNip={waliNip}
        ttdBase64={ttdBase64}
      />
    ) : (
      <RaporMaTemplate
        siswa={siswa}
        kelas={kelas}
        semester={semester}
        tahun={tahun}
        config={config}
        allMapel={allMapel}
        totalSiswa={totalSiswa}
        mode={raporMode}
        waliNama={waliNama}
        waliNip={waliNip}
        ttdBase64={ttdBase64}
      />
    );

  const renderActiveSheetForStudent = (siswa: SiswaLegger) => {
    if (activeTab === "cover") return renderCoverSheet(siswa);
    if (activeTab === "p5ra") return renderP5RASheet(siswa);
    return renderRaporSheet(siswa);
  };

  const studentsToRender = isBatchPrinting ? allSiswa : currentSiswa ? [currentSiswa] : [];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:m-0 print:static print:bg-white print:overflow-visible print:block">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[96vh] flex flex-col overflow-hidden print:border-none print:shadow-none print:m-0 print:p-0 print:max-w-none print:max-h-none print:overflow-visible print:block animate-in fade-in zoom-in-95">
        {/* Modal Controls Bar (Hidden during print) */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-slate-50 no-print space-y-2.5">
          {/* 1-Line Data Source Info Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50/80 border border-emerald-200/80 text-[11px] text-emerald-950">
            <div className="flex items-center gap-1.5 min-w-0">
              <Info className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
              <span>
                Data rapor ditarik otomatis dari{" "}
                <strong>nilai mapel tersimpan/terkirim guru</strong> +{" "}
                <strong>presensi, catatan &amp; prestasi wali kelas</strong> ({semLabel} {tahun}).{" "}
                <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-white/80 border border-emerald-300 font-semibold text-emerald-900">
                  Kertas: Folio / F4 (215 &times; 330 mm)
                </span>
              </span>
            </div>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold flex-shrink-0 border tabular-nums ${
                gradedMapelCount === 0
                  ? "bg-amber-50 text-amber-800 border-amber-300"
                  : gradedMapelCount < totalMapelCount
                  ? "bg-white text-slate-700 border-slate-300"
                  : "bg-emerald-100 text-emerald-900 border-emerald-300"
              }`}
            >
              {gradedMapelCount === 0
                ? `0 / ${totalMapelCount} mapel bernilai (tampil "-" bila guru belum input)`
                : `${gradedMapelCount} / ${totalMapelCount} mapel sudah bernilai`}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Class & Student Selector */}
            <div className="flex flex-wrap items-end gap-2.5 flex-1 min-w-[220px]">
              {canSwitchKelas && onChangeKelas && (
                <div className="w-36 flex-shrink-0">
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Kelas:
                  </label>
                  <select
                    value={kelas}
                    onChange={(e) => onChangeKelas(e.target.value)}
                    className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 shadow-xs focus:outline-none focus:border-emerald-600"
                  >
                    {selectableKelas.map((k) => (
                      <option key={k} value={k}>
                        Kelas {k}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex-1 min-w-[200px] max-w-md">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-bold text-slate-700 uppercase block">
                    Pilih Siswa ({config.jenjang} &bull; Kelas {kelas}):
                  </label>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      currentTopRank !== null
                        ? "bg-amber-50 text-amber-900 border-amber-300"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                    title="Peringkat kelas ditampilkan khusus untuk Peringkat 1–10"
                  >
                    {currentTopRank !== null
                      ? `Ranking ${currentTopRank}`
                      : currentHasScore
                        ? "Peringkat: -"
                        : "Belum Bernilai"}
                  </span>
                </div>
                <select
                  value={currentSiswa?.nis || ""}
                  onChange={(e) => setSelectedNis(e.target.value)}
                  className="w-full text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 shadow-xs focus:outline-none focus:border-emerald-600"
                >
                  {allSiswa.map((s, idx) => {
                    const rank10 = getTopTenRanking(s.ranking);
                    const rankText =
                      rank10 !== null
                        ? `Ranking ${rank10}`
                        : hasValidStudentScore(s)
                          ? "-"
                          : "Belum Bernilai";
                    return (
                      <option key={s.nis} value={s.nis}>
                        {idx + 1}. {s.nama} (NIS: {s.nis}) — {rankText}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Action Buttons: Cetak 1 Siswa & Batch Print */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden xl:flex flex-col text-right mr-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase">
                  Nama File PDF:
                </span>
                <span className="text-[11px] font-mono font-bold text-emerald-800 truncate max-w-[240px]">
                  {autoFileName}.pdf
                </span>
              </div>

              <button
                type="button"
                onClick={handlePrintSingle}
                disabled={!currentSiswa}
                title={`Cetak / Simpan PDF: ${autoFileName}.pdf`}
                className="btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Siswa Ini</span>
              </button>

              <button
                type="button"
                onClick={handlePrintBatch}
                disabled={totalSiswa === 0}
                title={`Cetak massal seluruh ${totalSiswa} siswa di kelas ${kelas}`}
                className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
              >
                <Layers className="w-4 h-4 text-emerald-600" />
                <span>Cetak Semua ({totalSiswa})</span>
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

          {/* Second Control Row: Tab Lembar, Mode SAS/STS, & Upload TTD */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("rapor")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 border ${
                  activeTab === "rapor"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Rapor {config.jenjang}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("cover")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 border ${
                  activeTab === "cover"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Cover</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("p5ra")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 border ${
                  activeTab === "p5ra"
                    ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    activeTab === "p5ra" ? "text-white" : "text-rose-500"
                  }`}
                />
                <span>P5RA (KBC)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Mode Rapor Akhir Semester (SAS) vs Tengah Semester (STS) */}
              <div className="inline-flex items-center bg-slate-200/70 p-0.5 rounded-lg border border-slate-300/70">
                <button
                  type="button"
                  onClick={() => setRaporMode("sas")}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                    raporMode === "sas"
                      ? "bg-white text-emerald-800 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Rapor Akhir (SAS)
                </button>
                <button
                  type="button"
                  onClick={() => setRaporMode("sts")}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                    raporMode === "sts"
                      ? "bg-white text-emerald-800 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Tengah Semester (STS)
                </button>
              </div>

              {/* Upload TTD Wali Kelas */}
              <label className="flex items-center justify-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-dashed border-slate-300 bg-white hover:bg-slate-50 cursor-pointer shadow-xs transition text-slate-700">
                <Upload className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                <span>{ttdBase64 ? "Ganti TTD Wali" : "Upload TTD Wali"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleTtdUpload}
                  className="hidden"
                />
              </label>

              {waliNama && (
                <span className="text-[11px] text-slate-500 font-medium hidden md:inline">
                  Wali: <strong className="text-slate-800">{waliNama}</strong>
                </span>
              )}
            </div>
          </div>

          {unfinalizedDraftMapels.length > 0 && (
            <div className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-[11px] flex items-start gap-2">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
              <span>
                <strong>Catatan Pratinjau ({unfinalizedDraftMapels.length} mapel belum dikunci):</strong>{" "}
                Nilai berstatus <em>Draf Lengkap</em> memang sudah tampil di pratinjau rapor ini agar mudah diperiksa, tetapi masih dapat berubah jika guru mengedit ulang. Pastikan semua guru menekan <strong>Kirim ke Wali Kelas</strong> (status <em>Terkirim</em>) sebelum mencetak rapor resmi.
              </span>
            </div>
          )}
        </div>

        {/* Modal Printable Sheet */}
        <div
          id="rapor-printable-area"
          className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-200/90 flex flex-col items-center gap-6 print:p-0 print:m-0 print:bg-white print:overflow-visible print:block print:gap-0"
        >
          {studentsToRender.map((siswa) => (
            <div
              key={siswa.nis}
              className={`w-full flex justify-center print:block ${
                isBatchPrinting ? "rapor-batch-page" : ""
              }`}
            >
              {renderActiveSheetForStudent(siswa)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
