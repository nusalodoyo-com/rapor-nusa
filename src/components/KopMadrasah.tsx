"use client";

import React from "react";
import { SchoolConfig } from "@/types";

interface Props {
  config: SchoolConfig;
  compact?: boolean;
}

export default function KopMadrasah({ config, compact = false }: Props) {
  const isMts = config.id === "mts";

  const namaYayasan = config.nama_yayasan || "LEMBAGA PENDIDIKAN MA'ARIF NU";
  const nomorSk =
    config.nomor_sk ||
    "SK Menteri Hukum dan Hak Asasi Manusia No. AHU-119.AH.01.08. Tahun 2013";
  const namaMadrasah =
    config.nama_madrasah ||
    (isMts ? "MTs MA'ARIF NU 2 SUTOJAYAN" : "MA MA'ARIF NURUS SALAM");

  const nsm = config.nsm || "-";
  const npsn = config.npsn || "-";
  const akreditasi = config.akreditasi || "-";
  const email = config.email || "-";
  const telp = config.telp ? `Telp. ${config.telp}` : "";
  const alamatParts = [
    config.alamat,
    telp,
    config.kabupaten && !config.alamat?.toLowerCase().includes(config.kabupaten.toLowerCase())
      ? `Kab. ${config.kabupaten}`
      : "",
    config.provinsi && !config.alamat?.toLowerCase().includes(config.provinsi.toLowerCase())
      ? config.provinsi
      : "",
  ].filter(Boolean);
  const alamatLengkap = alamatParts.join(" • ");

  const logoJenjang = config.logo_url || (isMts ? "/logo-mts.png" : "/logo-ma.png");
  const logoSizeClass = compact ? "w-[17mm] h-[17mm]" : "w-16 h-16";

  return (
    <div className={`w-full text-center ${compact ? "pb-1" : "pb-1 mb-2"}`}>
      {/* Header Baris Utama Logo & Teks Kop */}
      <div className={`flex items-center justify-between ${compact ? "px-1 mb-1 gap-3" : "px-2 mb-1.5 gap-3"}`}>
        {/* Logo Ma'arif NU Pusat (Kiri) */}
        <div className={`${logoSizeClass} flex items-center justify-center flex-shrink-0`}>
          <img
            src="/logo.png"
            alt="Logo LP Ma'arif NU"
            width={68}
            height={68}
            loading="eager"
            decoding="sync"
            className="w-full h-full object-contain"
          />
        </div>

        {/* Teks Lembaga & Identitas Madrasah */}
        <div className="flex-1 text-center px-1">
          <h4 className={`${compact ? "text-[8.5pt]" : "text-[10px]"} font-bold tracking-wider text-slate-900 uppercase leading-none font-serif`}>
            {namaYayasan}
          </h4>
          <h3 className={`${compact ? "text-[10pt]" : "text-[11.5px]"} font-black tracking-wide text-slate-900 uppercase leading-tight font-serif mt-0.5`}>
            BADAN HUKUM PERKUMPULAN NAHDLATUL ULAMA&apos;
          </h3>
          <p className={`${compact ? "text-[7pt]" : "text-[7.5px]"} text-slate-600 font-medium leading-none mt-0.5`}>
            ({nomorSk})
          </p>
          <h2 className={`${compact ? "text-[12.5pt] sm:text-[13.5pt]" : "text-sm sm:text-base"} font-black text-[#006e14] tracking-wide uppercase leading-tight mt-0.5 font-serif`}>
            {namaMadrasah}
          </h2>
          {alamatLengkap && (
            <p className={`${compact ? "text-[7.5pt]" : "text-[8.5px]"} text-slate-700 leading-tight mt-0.5`}>
              {alamatLengkap}
            </p>
          )}
        </div>

        {/* Logo Resmi Madrasah Sesuai Jenjang (Kanan: MTs atau MA) */}
        <div className={`${logoSizeClass} flex items-center justify-center flex-shrink-0`}>
          <img
            src={logoJenjang}
            alt={`Logo ${namaMadrasah}`}
            width={68}
            height={68}
            loading="eager"
            decoding="sync"
            className="w-full h-full object-contain"
          />
        </div>
      </div>

      {/* Bar Pita Hijau (NSM / NPSN / AKREDITASI / Email) */}
      <div className={`w-full bg-[#006e14] text-white py-1 px-3 flex flex-wrap items-center justify-between gap-1 ${compact ? "text-[7.5pt]" : "text-[8px]"} font-sans font-medium tracking-normal leading-none rounded-xs`}>
        <span><strong>NSM :</strong> {nsm}</span>
        <span>/</span>
        <span><strong>NPSN :</strong> {npsn}</span>
        <span>/</span>
        <span><strong>{isMts ? "AKREDITASI" : "STATUS"} :</strong> {akreditasi}</span>
        <span>/</span>
        <span><strong>Email :</strong> {email}</span>
      </div>

      {/* Garis Ganda Pemisah Bawah (Tebal + Tipis) */}
      <div className="w-full border-b-2 border-emerald-950 mt-1"></div>
      <div className="w-full border-b border-emerald-950 mt-[1.5px]"></div>
    </div>
  );
}
