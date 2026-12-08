"use client";

import React from "react";
import { User, SchoolConfig, AcademicPeriod } from "@/types";
import {
  LogOut,
  ArrowLeftRight,
  BarChart3,
  Printer,
  Search,
  Calendar,
  Menu,
  GraduationCap,
  Users,
} from "lucide-react";

interface Props {
  currentUser: User | null;
  currentConfig: SchoolConfig;
  activePeriod?: AcademicPeriod;
  academicPeriods?: AcademicPeriod[];
  onSelectPeriod?: (periodId: string) => void;
  onLogout: () => void;
  onSwitchMadrasah: () => void;
  onOpenLegger?: () => void;
  onOpenCetakRapor?: () => void;
  onOpenSearch?: () => void;
  onOpenProfile?: () => void;
  isWali?: boolean;
  dualRoleMode?: "guru" | "wali";
  onToggleDualRole?: (mode: "guru" | "wali") => void;
  kelasDiampu?: string;
  onToggleMobileMenu?: () => void;
}

export default function Navbar({
  currentUser,
  currentConfig,
  activePeriod,
  academicPeriods,
  onSelectPeriod,
  onLogout,
  onSwitchMadrasah,
  onOpenLegger,
  onOpenCetakRapor,
  onOpenSearch,
  onOpenProfile,
  isWali,
  dualRoleMode,
  onToggleDualRole,
  kelasDiampu,
  onToggleMobileMenu,
}: Props) {
  const isMts = currentConfig.id === "mts";
  const logoSrc = isMts ? "/logo-mts.png" : "/logo-ma.png";

  const formatRoleLabel = (user: User) => {
    if (user.role === "admin") {
      return user.is_super_admin ? "Super Admin" : "Administrator";
    }
    if (user.role === "kamad") return "Kepala Madrasah";
    if (user.role === "guru_walikelas" || user.role === "wali_kelas") {
      const k = user.kelas_diampu && user.kelas_diampu !== "-" ? ` (${user.kelas_diampu})` : "";
      return `Wali Kelas${k}`;
    }
    return "Guru Mapel";
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 no-print shadow-xs">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-2">
        {/* Brand & Madrasah Badge */}
        <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
          {/* Hamburger Menu Toggle on Mobile */}
          {currentUser && onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 shadow-2xs shrink-0"
              title="Buka Menu Navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-50 p-1 border border-slate-200 shadow-xs flex items-center justify-center overflow-hidden shrink-0">
            <img src={logoSrc} alt={isMts ? "Logo MTs" : "Logo MA"} className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <span className="font-extrabold text-sm sm:text-base text-slate-900 tracking-tight uppercase">
                RAPOR NUSA
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                {currentConfig.jenjang}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium truncate max-w-[140px] sm:max-w-xs">
              {currentConfig.nama_madrasah}
            </p>
          </div>
        </div>

        {/* Center: Segmented Switcher Ruang Guru vs Ruang Wali Kelas */}
        {currentUser && onToggleDualRole && (
          <>
            <div className="hidden md:flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-xs">
              <button
                type="button"
                onClick={() => onToggleDualRole("guru")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                  dualRoleMode === "guru"
                    ? "bg-white text-emerald-800 shadow-xs border border-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <GraduationCap className="w-4 h-4 text-emerald-700" />
                <span>Nilai Mapel</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleDualRole("wali")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                  dualRoleMode === "wali"
                    ? "bg-white text-teal-800 shadow-xs border border-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Users className="w-4 h-4 text-teal-700" />
                <span>Kelas Binaan {kelasDiampu ? `(${kelasDiampu})` : ""}</span>
              </button>
            </div>

            {/* Mobile Switcher */}
            <div className="flex md:hidden items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => onToggleDualRole(dualRoleMode === "guru" ? "wali" : "guru")}
                className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition ${
                  dualRoleMode === "wali"
                    ? "bg-teal-700 text-white shadow-2xs"
                    : "bg-emerald-700 text-white shadow-2xs"
                }`}
                title="Ganti antara Nilai Mapel dan Kelas Binaan"
              >
                {dualRoleMode === "guru" ? (
                  <>
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Nilai Mapel</span>
                  </>
                ) : (
                  <>
                    <Users className="w-3.5 h-3.5" />
                    <span>Kelas Binaan</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {/* Right side controls */}
        {currentUser && (
          <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
            {/* Selector Tahun Ajaran & Semester Aktif */}
            {academicPeriods && activePeriod && onSelectPeriod && (
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 sm:px-2.5 py-1.5 shadow-xs">
                <Calendar className="w-3.5 h-3.5 text-emerald-600 hidden xs:inline shrink-0" />
                <select
                  value={activePeriod.id}
                  onChange={e => onSelectPeriod(e.target.value)}
                  className="text-xs font-semibold text-slate-700 bg-transparent outline-none cursor-pointer max-w-[125px] sm:max-w-none"
                  title="Pilih Tahun Ajaran & Semester Aktif"
                >
                  {academicPeriods.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Tombol Pencarian Siswa & Guru */}
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                className="btn-secondary px-2 sm:px-3 py-1.5 text-xs flex items-center gap-1.5"
                title="Pencarian Cepat Siswa & Guru (Ctrl+K)"
              >
                <Search className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline font-semibold">Cari</span>
              </button>
            )}

            {/* Tombol menu Wali Kelas / Admin / Kamad (Legger & Cetak Rapor) — tampil di semua ukuran layar */}
            {isWali && (
              <div className="flex items-center space-x-1 sm:space-x-1.5">
                {onOpenLegger && (
                  <button
                    type="button"
                    onClick={onOpenLegger}
                    className="btn-secondary px-2 lg:px-3 py-1.5 text-xs flex items-center gap-1.5"
                    title="Buka Buku Legger Kelas"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="hidden lg:inline">Legger</span>
                  </button>
                )}
                {onOpenCetakRapor && (
                  <button
                    type="button"
                    onClick={onOpenCetakRapor}
                    className="btn-secondary px-2 lg:px-3 py-1.5 text-xs flex items-center gap-1.5"
                    title="Buka Cetak Rapor Siswa"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-600" />
                    <span className="hidden lg:inline">Cetak Rapor</span>
                  </button>
                )}
              </div>
            )}

            {/* Profile badge (clickable untuk membuka Profil & Kata Sandi) */}
            <div className="flex items-center pl-1.5 sm:pl-3 border-l border-slate-200">
              {onOpenProfile ? (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="flex items-center space-x-2 p-1 rounded-lg hover:bg-emerald-50 transition text-left focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  title="Pengaturan Profil & Ubah Kata Sandi"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center border border-emerald-200 font-bold shrink-0 text-xs">
                    {currentUser.nama_user?.charAt(0) || "U"}
                  </div>
                  <div className="text-left hidden xl:block">
                    <p className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[130px]">
                      {currentUser.nama_user}
                    </p>
                    <div className="flex items-center space-x-1">
                      <span className="text-[10px] text-emerald-700 font-semibold">
                        {formatRoleLabel(currentUser)}
                      </span>
                    </div>
                  </div>
                </button>
              ) : (
                <div className="flex items-center space-x-2 p-1">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center border border-emerald-200 font-bold shrink-0 text-xs">
                    {currentUser.nama_user?.charAt(0) || "U"}
                  </div>
                  <div className="text-left hidden xl:block">
                    <p className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[130px]">
                      {currentUser.nama_user}
                    </p>
                    <div className="flex items-center space-x-1">
                      <span className="text-[10px] text-slate-500 font-medium">
                        {formatRoleLabel(currentUser)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Switch Madrasah Button — dibungkus arrow function agar SyntheticEvent tidak terkirim sebagai targetMid */}
            <button
              type="button"
              onClick={() => onSwitchMadrasah()}
              className="btn-secondary p-2 sm:px-2.5 sm:py-1.5 text-xs flex items-center gap-1 text-slate-600"
              title="Ganti Lembaga Madrasah"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ganti</span>
            </button>

            {/* Logout Button */}
            <button
              type="button"
              onClick={onLogout}
              className="btn-secondary hover:bg-red-50 hover:text-red-700 hover:border-red-200 p-2 sm:px-2.5 sm:py-1.5 text-xs flex items-center gap-1 text-slate-600 transition"
              title="Keluar / Logout"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
