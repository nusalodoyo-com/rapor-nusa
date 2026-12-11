"use client";

import React from "react";
import { SiswaLegger, SchoolConfig, Mapel, MapelDetail, SubSkillsLanguage } from "@/types";
import {
  getFaseFromKelas,
  getStandardKKM,
  getTingkatFromKelas,
  isLanguageDevMapel,
} from "@/lib/grading";
import KopMadrasah from "@/components/KopMadrasah";

interface Props {
  siswa: SiswaLegger;
  kelas: string;
  semester: string;
  tahun: string;
  config: SchoolConfig;
  allMapel: Mapel[];
  totalSiswa: number;
  mode?: "sas" | "sts";
  waliNama?: string;
  waliNip?: string;
  ttdBase64?: string;
}

function formatCapaianKompetensi(det?: MapelDetail): string {
  const catatan = det?.catatan_mapel?.trim() || "";
  const materi =
    det?.lingkup_materi && det.lingkup_materi !== "-" ? det.lingkup_materi.trim() : "";
  if (catatan && materi) {
    if (catatan.toLowerCase().includes(materi.toLowerCase())) return catatan;
    return `${catatan} (Materi: ${materi})`;
  }
  if (catatan) return catatan;
  if (materi) return `Materi: ${materi}`;
  return "-";
}

function getKeputusanText(keputusan: string, tingkat: number | null): string {
  const isAkhir = tingkat === 12;
  if (keputusan === "Naik Kelas") {
    const nextTingkat =
      tingkat === 10 ? "XI (Sebelas)" : tingkat === 11 ? "XII (Dua Belas)" : "berikutnya";
    return `NAIK KE KELAS ${nextTingkat}`;
  }
  if (keputusan === "Tinggal Kelas") {
    return "TINGGAL DI KELAS SEMULA";
  }
  if (keputusan === "Lulus") {
    return "LULUS DARI SATUAN PENDIDIKAN";
  }
  if (keputusan === "Tidak Lulus") {
    return "TIDAK LULUS";
  }
  return isAkhir
    ? "Belum ditetapkan (Keputusan Kelulusan)"
    : "Belum ditetapkan (Keputusan Kenaikan Kelas)";
}

/**
 * Hitung ringkasan LDP (EDP/ADP) HANYA dari nilai sub_skills yang benar-benar ada
 * (TANPA memalsukan angka default 80/82/85 atau mengambil nilai LM/STS/SAS).
 */
function summarizeLdpSkills(sub?: SubSkillsLanguage): {
  reading: number | "-";
  writing: number | "-";
  listening: number | "-";
  speaking: number | "-";
  predikat: string;
} {
  const pick = (v?: number): number | "-" =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : "-";

  const reading = pick(sub?.reading);
  const writing = pick(sub?.writing);
  const listening = pick(sub?.listening);
  const speaking = pick(sub?.speaking);

  const filled = [reading, writing, listening, speaking].filter(
    (v): v is number => typeof v === "number"
  );

  if (filled.length === 0) {
    return { reading, writing, listening, speaking, predikat: "-" };
  }

  const avg = Math.round(filled.reduce((sum, v) => sum + v, 0) / filled.length);
  const predikat =
    avg >= 90
      ? "A (Sangat Baik)"
      : avg >= 80
      ? "B (Baik)"
      : avg >= 70
      ? "C (Cukup)"
      : "D (Berkembang)";

  return { reading, writing, listening, speaking, predikat };
}

export default function RaporMaTemplate({
  siswa,
  kelas,
  semester,
  tahun,
  config,
  allMapel,
  totalSiswa,
  mode = "sas",
  waliNama,
  waliNip,
  ttdBase64,
}: Props) {
  const semLabel = semester === "1" ? "Gasal" : "Genap";
  const isGenap = semester === "2";
  const fase = getFaseFromKelas(config.id, kelas);
  const tingkat = getTingkatFromKelas(kelas);
  const isTingkatAkhir = tingkat === 12;

  // Urutkan mapel berdasarkan urutan KMA 1503 & kecualikan LDP (EDP/ADP) dari tabel A
  // karena LDP ditampilkan pada bagian khusus D. Layanan Pengembangan Bahasa (LDP)
  const nonLdpMapel = [...allMapel]
    .filter((m) => !isLanguageDevMapel(m.kode_mapel, m.nama_mapel))
    .sort((a, b) => (a.urutan ?? 999) - (b.urutan ?? 999));

  // Deteksi 4 rumpun PAI dalam Kelompok A
  const isPai = (m: Mapel) => {
    const k = (m.kode_mapel || "").toUpperCase();
    return k === "QH" || k === "AA" || k === "FIK" || k === "SKI";
  };

  // Pengelompokan resmi KMA 1503/2025 sesuai m.kelompok (A, B, C)
  const kelompokA = nonLdpMapel.filter((m) => m.kelompok === "A");
  const paiMapel = kelompokA.filter(isPai);
  const mapelANonPai = kelompokA.filter((m) => !isPai(m));
  const kelompokB = nonLdpMapel.filter((m) => m.kelompok === "B");
  const kelompokC = nonLdpMapel.filter((m) => m.kelompok !== "A" && m.kelompok !== "B");

  // Data LDP riil dari siswa.mapelDetails (tanpa nilai palsu)
  const edpDet = siswa.mapelDetails["EDP"] || siswa.mapelDetails["edp"];
  const adpDet = siswa.mapelDetails["ADP"] || siswa.mapelDetails["adp"];
  const edpSummary = summarizeLdpSkills(edpDet?.sub_skills);
  const adpSummary = summarizeLdpSkills(adpDet?.sub_skills);

  const renderScoreCells = (m: Mapel) => {
    const det = siswa.mapelDetails[m.kode_mapel];
    const lmVal = det && det.lm > 0 ? det.lm : "-";
    const stsVal = det && det.sts > 0 ? det.sts : "-";
    const sasVal = det && det.sas > 0 ? det.sas : "-";
    const rawNaMurni = det?.na_murni ?? 0;
    const naMurniVal = rawNaMurni > 0 ? rawNaMurni : "-";
    const rawNa = det?.nilai_akhir ?? siswa.scores[m.kode_mapel] ?? 0;
    const naVal = rawNa > 0 ? rawNa : "-";
    const predVal = rawNa > 0 ? det?.predikat || "-" : "-";
    const kkm = det?.kkm_efektif ?? m.kkm ?? getStandardKKM(m.kode_mapel, m.nama_mapel);
    const isUnderKkm = rawNa > 0 && rawNa < kkm;
    const capaian = formatCapaianKompetensi(det);

    return (
      <>
        <td className="border border-slate-900 py-0.5 text-center font-mono">{lmVal}</td>
        <td className="border border-slate-900 py-0.5 text-center font-mono">{stsVal}</td>
        <td className="border border-slate-900 py-0.5 text-center font-mono">{sasVal}</td>
        <td className="border border-slate-900 py-0.5 text-center font-mono text-slate-700 bg-slate-50/70">
          {naMurniVal}
        </td>
        <td
          className={`border border-slate-900 py-0.5 text-center font-mono font-bold ${
            isUnderKkm ? "text-rose-700 bg-rose-50/40" : "text-emerald-950 bg-emerald-50/40"
          }`}
        >
          {naVal}
        </td>
        <td className="border border-slate-900 py-0.5 text-center font-mono font-bold">
          {predVal}
        </td>
        <td className="border border-slate-900 py-0.5 px-1.5 text-[7.5pt] leading-snug text-slate-700 break-words">
          {capaian}
        </td>
      </>
    );
  };

  return (
    <div className="rapor-page rapor-single-page bg-white text-slate-900 mx-auto select-text font-sans p-4 sm:p-5 print:p-0 leading-tight w-full max-w-[210mm] shadow-lg border border-slate-300 print:shadow-none print:border-none">
      {/* ================= 1. KOP DINAMIS MADRASAH ================= */}
      <KopMadrasah config={config} compact />

      {/* ================= 2. JUDUL DOKUMEN ================= */}
      <div className="text-center my-1.5">
        <div className="border-t border-b border-slate-900 py-1 w-full bg-slate-50/60">
          <h3 className="text-[11.5pt] sm:text-[12.5pt] font-black uppercase tracking-widest text-slate-900 leading-none">
            {mode === "sts"
              ? "LAPORAN HASIL BELAJAR TENGAH SEMESTER"
              : "LAPORAN HASIL BELAJAR (RAPOR SEMESTER)"}
          </h3>
        </div>
      </div>

      {/* ================= 3. IDENTITAS SISWA ================= */}
      <div className="grid grid-cols-2 text-[8.5pt] text-slate-900 my-1.5 pb-1.5 border-b border-slate-900 leading-normal gap-6">
        <div className="space-y-0.5">
          <div className="flex items-center">
            <span className="w-28 flex-shrink-0 text-slate-700">Nama Peserta Didik</span>
            <span className="w-3 text-center">:</span>
            <span className="font-black uppercase text-slate-950 text-[9pt]">{siswa.nama}</span>
          </div>
          <div className="flex items-center">
            <span className="w-28 flex-shrink-0 text-slate-700">NIS / NISN</span>
            <span className="w-3 text-center">:</span>
            <span className="font-bold font-mono text-slate-950">
              {siswa.nis} / {siswa.nisn || "-"}
            </span>
          </div>
          <div className="flex items-center">
            <span className="w-28 flex-shrink-0 text-slate-700">No. Absen</span>
            <span className="w-3 text-center">:</span>
            <span className="font-bold font-mono text-slate-950">{siswa.no_absen || "-"}</span>
          </div>
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center">
            <span className="w-28 flex-shrink-0 text-slate-700">Kelas / Fase</span>
            <span className="w-3 text-center">:</span>
            <span className="font-bold text-slate-950">
              {kelas} / Fase {fase}
            </span>
          </div>
          <div className="flex items-center">
            <span className="w-28 flex-shrink-0 text-slate-700">Semester</span>
            <span className="w-3 text-center">:</span>
            <span className="font-bold text-slate-950">
              {semester} ({semLabel})
            </span>
          </div>
          <div className="flex items-center">
            <span className="w-28 flex-shrink-0 text-slate-700">Tahun Pelajaran</span>
            <span className="w-3 text-center">:</span>
            <span className="font-bold font-mono text-slate-950">{tahun}</span>
          </div>
        </div>
      </div>

      {/* ================= 4. A. CAPAIAN HASIL BELAJAR (KMA 1503/2025 + DUAL-GRADING) ================= */}
      <div className="mb-2">
        <h4 className="text-[9pt] font-black text-slate-900 mb-1 uppercase tracking-wide">
          A. CAPAIAN HASIL BELAJAR
        </h4>

        <table className="w-full text-[8pt] border border-slate-900 border-collapse table-fixed leading-tight">
          <colgroup>
            <col style={{ width: "6.5mm" }} />
            <col style={{ width: "41mm" }} />
            <col style={{ width: "9mm" }} />
            <col style={{ width: "9mm" }} />
            <col style={{ width: "9mm" }} />
            <col style={{ width: "11.5mm" }} />
            <col style={{ width: "9.5mm" }} />
            <col style={{ width: "9.5mm" }} />
            <col />
          </colgroup>
          <thead>
            <tr className="bg-emerald-50/80 text-slate-900 border-b border-slate-900 font-bold text-center">
              <th className="border border-slate-900 py-1 px-1 whitespace-nowrap" rowSpan={2}>
                No
              </th>
              <th className="border border-slate-900 py-1 px-2 text-left" rowSpan={2}>
                Mata Pelajaran
              </th>
              <th
                className="border border-slate-900 py-0.5 px-1 text-center whitespace-nowrap"
                colSpan={6}
              >
                Capaian Nilai
              </th>
              <th className="border border-slate-900 py-1 px-2 text-left" rowSpan={2}>
                Capaian Kompetensi
              </th>
            </tr>
            <tr className="bg-emerald-50/80 text-slate-900 border-b border-slate-900 font-bold text-center text-[7pt]">
              <th className="border border-slate-900 py-0.5 px-0.5 whitespace-nowrap">LM</th>
              <th className="border border-slate-900 py-0.5 px-0.5 whitespace-nowrap">STS</th>
              <th className="border border-slate-900 py-0.5 px-0.5 whitespace-nowrap">SAS</th>
              <th className="border border-slate-900 py-0.5 px-0.5 bg-slate-100 whitespace-nowrap">
                Murni
              </th>
              <th className="border border-slate-900 py-0.5 px-0.5 bg-emerald-100/80 whitespace-nowrap">
                NA
              </th>
              <th className="border border-slate-900 py-0.5 px-0.5 whitespace-nowrap">Pred</th>
            </tr>
          </thead>
          <tbody>
            {/* KELOMPOK A: PAI & BAHASA ARAB */}
            {kelompokA.length > 0 && (
              <>
                <tr className="bg-slate-100 font-bold text-slate-900">
                  <td colSpan={9} className="border border-slate-900 py-0.5 px-2 text-[8pt]">
                    Kelompok A (Pendidikan Agama Islam &amp; Bahasa Arab)
                  </td>
                </tr>

                {paiMapel.length > 0 && (
                  <>
                    <tr>
                      <td
                        className="border border-slate-900 py-0.5 text-center font-mono font-bold align-top"
                        rowSpan={paiMapel.length + 1}
                      >
                        1
                      </td>
                      <td
                        colSpan={8}
                        className="border border-slate-900 py-0.5 px-2 font-bold text-slate-900 bg-slate-50 text-[8pt]"
                      >
                        Pendidikan Agama Islam
                      </td>
                    </tr>
                    {paiMapel.map((m, idx) => (
                      <tr key={m.kode_mapel} className="border-b border-slate-900">
                        <td className="border border-slate-900 py-0.5 px-2 pl-4 text-slate-800">
                          {String.fromCharCode(97 + idx)}. {m.nama_mapel}
                        </td>
                        {renderScoreCells(m)}
                      </tr>
                    ))}
                  </>
                )}

                {mapelANonPai.map((m, idx) => {
                  const rowNum = (paiMapel.length > 0 ? 2 : 1) + idx;
                  return (
                    <tr key={m.kode_mapel} className="border-b border-slate-900">
                      <td className="border border-slate-900 py-0.5 text-center font-mono font-bold">
                        {rowNum}
                      </td>
                      <td className="border border-slate-900 py-0.5 px-2 text-slate-900 font-medium">
                        {m.nama_mapel}
                      </td>
                      {renderScoreCells(m)}
                    </tr>
                  );
                })}
              </>
            )}

            {/* KELOMPOK B: MATA PELAJARAN UMUM */}
            {kelompokB.length > 0 && (
              <>
                <tr className="bg-slate-100 font-bold text-slate-900">
                  <td colSpan={9} className="border border-slate-900 py-0.5 px-2 text-[8pt]">
                    Kelompok B (Mata Pelajaran Umum)
                  </td>
                </tr>
                {kelompokB.map((m, idx) => (
                  <tr key={m.kode_mapel} className="border-b border-slate-900">
                    <td className="border border-slate-900 py-0.5 text-center font-mono font-bold">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-900 py-0.5 px-2 text-slate-900 font-medium">
                      {m.nama_mapel}
                    </td>
                    {renderScoreCells(m)}
                  </tr>
                ))}
              </>
            )}

            {/* KELOMPOK C: PEMINATAN, PILIHAN & MUATAN LOKAL (NON-LDP) */}
            {kelompokC.length > 0 && (
              <>
                <tr className="bg-slate-100 font-bold text-slate-900">
                  <td colSpan={9} className="border border-slate-900 py-0.5 px-2 text-[8pt]">
                    Kelompok C (Peminatan, Pilihan &amp; Muatan Lokal KMA 1503/2025)
                  </td>
                </tr>
                {kelompokC.map((m, idx) => (
                  <tr key={m.kode_mapel} className="border-b border-slate-900">
                    <td className="border border-slate-900 py-0.5 text-center font-mono font-bold">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-900 py-0.5 px-2 text-slate-900 font-medium">
                      {m.nama_mapel}
                    </td>
                    {renderScoreCells(m)}
                  </tr>
                ))}
              </>
            )}

            {/* RINGKASAN JUMLAH, RATA-RATA & PERINGKAT */}
            <tr className="bg-emerald-50/60 font-bold border-t-2 border-slate-900">
              <td colSpan={2} className="border border-slate-900 py-1 px-2 text-left uppercase text-[8pt]">
                Jumlah / Rata-Rata Nilai
              </td>
              <td colSpan={3} className="border border-slate-900 py-1 px-1.5 text-center font-mono text-[8pt]">
                Jml: <strong>{siswa.totalScore > 0 ? siswa.totalScore : "-"}</strong>
              </td>
              <td colSpan={3} className="border border-slate-900 py-1 px-1.5 text-center font-mono text-[8pt]">
                Rata: <strong>{siswa.averageScore > 0 ? siswa.averageScore : "-"}</strong>
              </td>
              <td className="border border-slate-900 py-1 px-2 text-left font-mono text-[8pt]">
                Peringkat Kelas:{" "}
                <strong className="text-emerald-950">
                  {siswa.ranking > 0 ? `${siswa.ranking} dari ${totalSiswa} Siswa` : "-"}
                </strong>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Keterangan Kolom Nilai */}
        <div className="mt-1.5 border border-slate-300 bg-slate-50/70 px-2.5 py-1.5 text-[7pt] text-slate-700 leading-snug break-inside-avoid">
          <div className="font-bold text-slate-900 mb-0.5">Keterangan Kolom Nilai:</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
            <span>
              &bull; <strong>LM</strong> = Rata-rata Nilai Harian (PH1–PH6)
            </span>
            <span>
              &bull; <strong>Murni</strong> = Nilai akhir asli hasil bobot sebelum penyesuaian KKM
            </span>
            <span>
              &bull; <strong>STS</strong> = Sumatif Tengah Semester (UTS)
            </span>
            <span>
              &bull; <strong>NA</strong> = Nilai Akhir Rapor (setelah penyesuaian KKM bila diperlukan)
            </span>
            <span>
              &bull; <strong>SAS</strong> = Sumatif Akhir Semester (UAS)
            </span>
            <span>
              &bull; <strong>Pred</strong> = Predikat capaian nilai (A, B, C, D)
            </span>
          </div>
        </div>
      </div>

      {/* ================= 5. B, C, D (KETIDAKHADIRAN, EKSKUL, LDP) & E (CATATAN WALI) ================= */}
      <div className="grid grid-cols-12 gap-3 my-2 items-stretch">
        {/* Kolom Kiri (7 cols): Presensi, Ekstrakurikuler & LDP */}
        <div className="col-span-7 flex flex-col justify-between space-y-2">
          {/* B. Ketidakhadiran */}
          <div className="break-inside-avoid">
            <h5 className="text-[8.5pt] font-black text-slate-900 uppercase tracking-wide leading-none mb-1">
              B. KETIDAKHADIRAN
            </h5>
            <table className="w-full text-[8pt] border border-slate-900 border-collapse table-fixed leading-snug">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                  <th className="border border-slate-900 py-0.5 w-7">No</th>
                  <th className="border border-slate-900 py-0.5 px-1.5 text-left">Keterangan</th>
                  <th className="border border-slate-900 py-0.5 w-12 text-center">JML</th>
                  <th className="border border-slate-900 py-0.5 w-14 text-center">Satuan</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-900 py-0.5 text-center font-mono">1</td>
                  <td className="border border-slate-900 py-0.5 px-1.5">Sakit</td>
                  <td className="border border-slate-900 py-0.5 text-center font-mono font-bold">
                    {siswa.sakit > 0 ? siswa.sakit : "-"}
                  </td>
                  <td className="border border-slate-900 py-0.5 text-center">Hari</td>
                </tr>
                <tr>
                  <td className="border border-slate-900 py-0.5 text-center font-mono">2</td>
                  <td className="border border-slate-900 py-0.5 px-1.5">Izin</td>
                  <td className="border border-slate-900 py-0.5 text-center font-mono font-bold">
                    {siswa.izin > 0 ? siswa.izin : "-"}
                  </td>
                  <td className="border border-slate-900 py-0.5 text-center">Hari</td>
                </tr>
                <tr>
                  <td className="border border-slate-900 py-0.5 text-center font-mono">3</td>
                  <td className="border border-slate-900 py-0.5 px-1.5">Tanpa Keterangan</td>
                  <td className="border border-slate-900 py-0.5 text-center font-mono font-bold">
                    {siswa.alpha > 0 ? siswa.alpha : "-"}
                  </td>
                  <td className="border border-slate-900 py-0.5 text-center">Hari</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* C. Ekstrakurikuler */}
          <div className="break-inside-avoid">
            <h5 className="text-[8.5pt] font-black text-slate-900 uppercase tracking-wide leading-none mb-1">
              C. KEGIATAN EKSTRAKURIKULER
            </h5>
            <table className="w-full text-[8pt] border border-slate-900 border-collapse table-fixed leading-snug">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                  <th className="border border-slate-900 py-0.5 w-7">No</th>
                  <th className="border border-slate-900 py-0.5 px-1.5 text-left w-28">
                    Kegiatan Ekskul
                  </th>
                  <th className="border border-slate-900 py-0.5 w-16 text-center">Predikat</th>
                  <th className="border border-slate-900 py-0.5 px-1.5 text-left">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {siswa.ekskul && siswa.ekskul.length > 0 ? (
                  siswa.ekskul.map((e, idx) => (
                    <tr key={`${e.nama}-${idx}`}>
                      <td className="border border-slate-900 py-0.5 text-center font-mono">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-900 py-0.5 px-1.5 font-medium">
                        {e.nama}
                      </td>
                      <td className="border border-slate-900 py-0.5 text-center font-bold">
                        {e.nilai}
                      </td>
                      <td className="border border-slate-900 py-0.5 px-1.5 text-[7.5pt]">
                        {e.materi}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="h-5">
                    <td className="border border-slate-900 py-0.5 text-center font-mono">1</td>
                    <td className="border border-slate-900 py-0.5 px-1.5 text-slate-400 italic">
                      -
                    </td>
                    <td className="border border-slate-900 py-0.5 text-center text-slate-400">-</td>
                    <td className="border border-slate-900 py-0.5 px-1.5 text-slate-400">-</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* D. Layanan Pengembangan Bahasa (LDP: EDP & ADP) */}
          <div className="break-inside-avoid">
            <h5 className="text-[8.5pt] font-black text-slate-900 uppercase tracking-wide leading-none mb-1 flex items-center justify-between gap-2">
              <span>D. LAYANAN PENGEMBANGAN BAHASA (LDP)</span>
              <span className="text-[7pt] text-slate-500 font-normal lowercase italic">
                (penilaian per keterampilan)
              </span>
            </h5>
            <table className="w-full text-[8pt] border border-slate-900 border-collapse table-fixed leading-snug">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                  <th className="border border-slate-900 py-0.5 w-6">No</th>
                  <th className="border border-slate-900 py-0.5 px-1.5 text-left w-32">
                    Program Bahasa
                  </th>
                  <th className="border border-slate-900 py-0.5 px-1.5 text-left">
                    Penilaian Aspek Keterampilan (Skills)
                  </th>
                  <th className="border border-slate-900 py-0.5 w-20 text-center">Predikat</th>
                </tr>
              </thead>
              <tbody>
                {/* 1. English Development Program (EDP) */}
                <tr>
                  <td className="border border-slate-900 py-0.5 text-center font-mono align-top">
                    1
                  </td>
                  <td className="border border-slate-900 py-0.5 px-1.5 font-bold text-slate-900 align-top">
                    English Dev. Program (EDP)
                  </td>
                  <td className="border border-slate-900 py-0.5 px-1.5 align-top text-[7.5pt]">
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono">
                      <span>
                        &bull; Reading:{" "}
                        <strong className="text-slate-950">{edpSummary.reading}</strong>
                      </span>
                      <span>
                        &bull; Writing:{" "}
                        <strong className="text-slate-950">{edpSummary.writing}</strong>
                      </span>
                      <span>
                        &bull; Listening:{" "}
                        <strong className="text-slate-950">{edpSummary.listening}</strong>
                      </span>
                      <span>
                        &bull; Speaking:{" "}
                        <strong className="text-slate-950">{edpSummary.speaking}</strong>
                      </span>
                    </div>
                  </td>
                  <td className="border border-slate-900 py-0.5 text-center font-bold font-mono align-middle text-emerald-900 text-[7.5pt]">
                    {edpSummary.predikat}
                  </td>
                </tr>

                {/* 2. Arabic Development Program (ADP) */}
                <tr>
                  <td className="border border-slate-900 py-0.5 text-center font-mono align-top">
                    2
                  </td>
                  <td className="border border-slate-900 py-0.5 px-1.5 font-bold text-slate-900 align-top">
                    Arabic Dev. Program (ADP)
                  </td>
                  <td className="border border-slate-900 py-0.5 px-1.5 align-top text-[7.5pt]">
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono">
                      <span>
                        &bull; Qira&apos;ah:{" "}
                        <strong className="text-slate-950">{adpSummary.reading}</strong>
                      </span>
                      <span>
                        &bull; Kitabah:{" "}
                        <strong className="text-slate-950">{adpSummary.writing}</strong>
                      </span>
                      <span>
                        &bull; Istima&apos;:{" "}
                        <strong className="text-slate-950">{adpSummary.listening}</strong>
                      </span>
                      <span>
                        &bull; Kalam:{" "}
                        <strong className="text-slate-950">{adpSummary.speaking}</strong>
                      </span>
                    </div>
                  </td>
                  <td className="border border-slate-900 py-0.5 text-center font-bold font-mono align-middle text-emerald-900 text-[7.5pt]">
                    {adpSummary.predikat}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Kolom Kanan (5 cols): Catatan Wali Kelas */}
        <div className="col-span-5 flex flex-col justify-between break-inside-avoid">
          <div className="h-full flex flex-col">
            <h5 className="text-[8.5pt] font-black text-slate-900 uppercase tracking-wide leading-none mb-1">
              E. CATATAN WALI KELAS
            </h5>
            <div className="border border-slate-900 p-2.5 text-[8pt] text-slate-800 bg-white leading-relaxed flex-1 flex items-start rounded-xs">
              {siswa.catatan && siswa.catatan.trim() ? (
                <span>{siswa.catatan.trim()}</span>
              ) : (
                <span className="text-slate-400 italic">-</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ================= 6. F. KEPUTUSAN KENAIKAN / KELULUSAN (KHUSUS SEMESTER GENAP SAS) ================= */}
      {isGenap && mode !== "sts" && (
        <div className="my-2 break-inside-avoid">
          <h5 className="text-[8.5pt] font-black text-slate-900 uppercase tracking-wide leading-none mb-1">
            F. {isTingkatAkhir ? "KEPUTUSAN KELULUSAN" : "KEPUTUSAN KENAIKAN KELAS"}
          </h5>
          <div className="border border-slate-900 p-2 text-[8pt] bg-slate-50/50 rounded-xs">
            <p className="text-slate-700">
              Berdasarkan pencapaian seluruh kompetensi peserta didik pada Semester Gasal dan Genap
              Tahun Pelajaran {tahun}, maka peserta didik dinyatakan:
            </p>
            <p className="font-black text-[9pt] text-emerald-950 uppercase mt-1 tracking-wide">
              {getKeputusanText(siswa.keputusan, tingkat)}
            </p>
          </div>
        </div>
      )}

      {/* ================= 7. TANDA TANGAN RESMI TIGA PIHAK ================= */}
      <div className="border-t border-slate-900 pt-2 mt-2 signature-block break-inside-avoid">
        <div className="grid grid-cols-3 text-center text-[8.5pt] text-slate-900 leading-normal">
          {/* 1. Orang Tua */}
          <div className="flex flex-col justify-between min-h-[30mm]">
            <div>
              <p>Mengetahui,</p>
              <p className="font-bold">Orang Tua / Wali</p>
            </div>
            <div className="h-12"></div>
            <div>
              <p className="font-bold underline uppercase text-slate-950">
                {siswa.nama_ortu || "(....................................)"}
              </p>
              <p className="text-[7.5pt] text-transparent select-none">-</p>
            </div>
          </div>

          {/* 2. Kepala Madrasah */}
          <div className="flex flex-col justify-between min-h-[30mm] relative">
            <div>
              <p>Mengetahui,</p>
              <p className="font-bold">Kepala {config.nama_madrasah}</p>
            </div>

            <div className="relative h-14 flex items-center justify-center my-0.5">
              {/* Stempel Layer Transparan */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-30 rotate-[-8deg] z-0">
                <div className="w-14 h-14 rounded-full border-2 border-dashed border-[#006e14] flex flex-col items-center justify-center text-[5.5px] font-black text-[#006e14] leading-none p-0.5 text-center bg-emerald-50/40">
                  <span>MADRASAH</span>
                  <span className="my-0.5 text-[6px] text-amber-700">★ RESMI ★</span>
                  <span className="truncate max-w-[44px]">{config.jenjang}</span>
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
              <p className="font-bold underline uppercase text-slate-950 text-[8.5pt]">
                {config.kepala_madrasah || "(....................................)"}
              </p>
              <p className="text-[7.5pt] text-slate-600 font-mono">
                NIP: {config.nip_kepala && config.nip_kepala !== "-" ? config.nip_kepala : "-"}
              </p>
            </div>
          </div>

          {/* 3. Wali Kelas */}
          <div className="flex flex-col justify-between min-h-[30mm]">
            <div>
              <p>
                {config.kota_tanggal || "Blitar"}, {config.tanggal_rapor || "-"}
              </p>
              <p className="font-bold">Wali Kelas {kelas}</p>
            </div>

            <div className="h-14 flex items-center justify-center my-0.5">
              {ttdBase64 ? (
                <img
                  src={ttdBase64}
                  alt="TTD Wali Kelas"
                  className="max-h-13 max-w-[120px] object-contain"
                />
              ) : (
                <div className="h-12"></div>
              )}
            </div>

            <div>
              <p className="font-bold underline uppercase text-slate-950 text-[8.5pt]">
                {waliNama || "(....................................)"}
              </p>
              <p className="text-[7.5pt] text-slate-600 font-mono">
                NIP: {waliNip && waliNip !== "-" ? waliNip : "-"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
