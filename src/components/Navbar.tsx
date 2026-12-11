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
  const logoSrc = currentConfig.logo_url || (isMts ? "/logo-mts.png" : "/logo-ma.png");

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
    <header className="bg-white/95 backdrop-blur-xs border-b border-slate-200/80 sticky top-0 z-30 no-print">
      <div className="w-full px-3 sm:px-5 h-14 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Mobile Drawer Trigger + Brand Identity */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {currentUser && onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition shrink-0"
              aria-label="Buka menu navigasi"
              title="Buka Menu Navigasi"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          )}

          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-50 p-1 border border-slate-200/80 flex items-center justify-center overflow-hidden shrink-0">
            <img
              src={logoSrc}
              alt={`Logo ${currentConfig.jenjang}`}
              className="w-full h-full object-contain"
            />
          </div>

          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-bold text-[13px] sm:text-sm text-slate-900 tracking-tight whitespace-nowrap">
                Rapor Nusa
              </span>
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
                {currentConfig.jenjang}
              </span>
            </div>
            <p className="hidden sm:block text-[11px] text-slate-500 font-normal truncate max-w-[220px]">
              {currentConfig.nama_madrasah}
            </p>
          </div>
        </div>

        {/* Center: Clean Segmented Role Switcher */}
        {currentUser && onToggleDualRole && (
          <nav aria-label="Beralih ruang kerja" className="shrink-0">
            <div className="hidden md:flex items-center bg-slate-100/90 p-0.5 rounded-lg border border-slate-200/70">
              <button
                type="button"
                onClick={() => onToggleDualRole("guru")}
                aria-pressed={dualRoleMode === "guru"}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 ${
                  dualRoleMode === "guru"
                    ? "bg-white text-emerald-800 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Nilai Mapel</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleDualRole("wali")}
                aria-pressed={dualRoleMode === "wali"}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 ${
                  dualRoleMode === "wali"
                    ? "bg-white text-teal-800 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Users className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                <span>Kelas Binaan{kelasDiampu ? ` (${kelasDiampu})` : ""}</span>
              </button>
            </div>

            {/* Mobile compact switcher */}
            <button
              type="button"
              onClick={() => onToggleDualRole(dualRoleMode === "guru" ? "wali" : "guru")}
              className="md:hidden px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200/80 transition"
              title="Ganti ruang kerja antara Nilai Mapel dan Kelas Binaan"
            >
              {dualRoleMode === "guru" ? (
                <>
                  <GraduationCap className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Mapel</span>
                </>
              ) : (
                <>
                  <Users className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  <span>Wali</span>
                </>
              )}
            </button>
          </nav>
        )}

        {/* Right: Period Selector, Search, Quick Actions, User & Account */}
        {currentUser && (
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Academic Period Selector */}
            {academicPeriods && activePeriod && onSelectPeriod && (
              <div className="hidden sm:flex items-center gap-1.5 h-8 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 rounded-lg px-2.5 transition-colors">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <select
                  value={activePeriod.id}
                  onChange={e => onSelectPeriod(e.target.value)}
                  aria-label="Pilih Tahun Ajaran dan Semester Aktif"
                  className="text-xs font-medium text-slate-700 bg-transparent outline-none cursor-pointer pr-1"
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

            {/* Quick Search */}
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                className="h-8 px-2.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-xs font-medium flex items-center gap-1.5 transition-colors"
                aria-label="Pencarian cepat siswa dan guru"
                title="Pencarian Cepat Siswa & Guru (Ctrl+K)"
              >
                <Search className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span className="hidden lg:inline">Cari</span>
                <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.2 rounded bg-slate-100 text-[10px] font-mono text-slate-400 border border-slate-200/80">
                  ⌘K
                </kbd>
              </button>
            )}

            {/* Quick Actions (Wali Kelas / Admin / Kamad) */}
            {isWali && (onOpenLegger || onOpenCetakRapor) && (
              <div className="hidden lg:flex items-center gap-1 pl-1 border-l border-slate-200/80">
                {onOpenLegger && (
                  <button
                    type="button"
                    onClick={onOpenLegger}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center gap-1.5 transition-colors"
                    title="Buka Buku Legger Kelas"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Legger</span>
                  </button>
                )}
                {onOpenCetakRapor && (
                  <button
                    type="button"
                    onClick={onOpenCetakRapor}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center gap-1.5 transition-colors"
                    title="Buka Cetak Rapor Siswa"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    <span>Cetak</span>
                  </button>
                )}
              </div>
            )}

            {/* User Profile Chip (clickable if onOpenProfile) */}
            <div className="hidden xl:flex items-center pl-2 border-l border-slate-200/80">
              {onOpenProfile ? (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="flex items-center gap-2 p-1 rounded-lg hover:bg-slate-50 transition text-left"
                  title="Pengaturan Profil & Kata Sandi"
                >
                  <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-semibold text-xs shrink-0">
                    {currentUser.nama_user?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                  <div className="text-left leading-tight">
                    <p className="text-xs font-semibold text-slate-900 truncate max-w-[125px]">
                      {currentUser.nama_user}
                    </p>
                    <p className="text-[10px] text-emerald-700 font-medium truncate max-w-[125px]">
                      {formatRoleLabel(currentUser)}
                    </p>
                  </div>
                </button>
              ) : (
                <div className="flex items-center gap-2 p-1">
                  <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-semibold text-xs shrink-0">
                    {currentUser.nama_user?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                  <div className="text-left leading-tight">
                    <p className="text-xs font-semibold text-slate-900 truncate max-w-[125px]">
                      {currentUser.nama_user}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate max-w-[125px]">
                      {formatRoleLabel(currentUser)}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Account Actions: Switch Madrasah & Logout */}
            <div className="flex items-center gap-1 pl-1 sm:pl-2 border-l border-slate-200/80">
              <button
                type="button"
                onClick={onSwitchMadrasah}
                className="hidden sm:flex h-8 px-2.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 text-xs font-medium items-center justify-center gap-1.5 transition-colors"
                aria-label="Ganti lembaga madrasah"
                title="Ganti Lembaga Madrasah"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lembaga</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="h-8 w-8 sm:w-auto sm:px-2.5 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                aria-label="Keluar dari akun"
                title="Keluar"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
