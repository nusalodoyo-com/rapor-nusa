"use client";

import React, { useState, useRef, useEffect } from "react";
import { User, SchoolConfig, AcademicPeriod, MadrasahId } from "@/types";
import {
  LogOut,
  ArrowLeftRight,
  Search,
  Calendar,
  Menu,
  GraduationCap,
  Users,
  Bell,
  ChevronDown,
  Settings,
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
  Sun,
  Moon,
  Compass,
} from "lucide-react";
import { PageHelpButton, type OnboardingRoleKey } from "@/components/ui";

export interface NavbarNotification {
  id: string;
  title: string;
  description?: string;
  tone?: "info" | "warning" | "success" | "danger";
  timeLabel?: string;
  onClick?: () => void;
}

interface Props {
  currentUser: User | null;
  currentConfig: SchoolConfig;
  activePeriod?: AcademicPeriod;
  academicPeriods?: AcademicPeriod[];
  onSelectPeriod?: (periodId: string) => void;
  onLogout: () => void;
  onSwitchMadrasah?: (targetMid?: MadrasahId) => void;
  canSwitchMadrasah?: boolean;
  onOpenSearch?: () => void;
  onOpenProfile?: () => void;
  dualRoleMode?: "guru" | "wali";
  onToggleDualRole?: (mode: "guru" | "wali") => void;
  kelasDiampu?: string;
  onToggleMobileMenu?: () => void;
  notifications?: NavbarNotification[];
  helpRole?: OnboardingRoleKey;
  onReplayOnboarding?: () => void;
}

export default function Navbar({
  currentUser,
  currentConfig,
  activePeriod,
  academicPeriods,
  onSelectPeriod,
  onLogout,
  onSwitchMadrasah,
  canSwitchMadrasah = false,
  onOpenSearch,
  onOpenProfile,
  dualRoleMode,
  onToggleDualRole,
  kelasDiampu,
  onToggleMobileMenu,
  notifications = [],
  helpRole,
  onReplayOnboarding,
}: Props) {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsDark(document.documentElement.dataset.theme === "dark");
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.dataset.theme = "dark";
      try {
        localStorage.setItem("rapor_nusa_theme", "dark");
      } catch {
        // ignore
      }
    } else {
      delete document.documentElement.dataset.theme;
      try {
        localStorage.setItem("rapor_nusa_theme", "light");
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (!isNotifOpen && !isProfileOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (isNotifOpen && notifRef.current && !notifRef.current.contains(target)) {
        setIsNotifOpen(false);
      }
      if (isProfileOpen && profileRef.current && !profileRef.current.contains(target)) {
        setIsProfileOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsNotifOpen(false);
        setIsProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isNotifOpen, isProfileOpen]);

  const isMts = currentConfig.id === "mts";
  const logoSrc = currentConfig.logo_url || (isMts ? "/logo-mts.png" : "/logo-ma.png");
  const alertCount = notifications.filter(n => n.tone === "warning" || n.tone === "danger").length;
  const hasDangerAlert = notifications.some(n => n.tone === "danger");

  const formatRoleLabel = (user: User) => {
    if (user.role === "admin") {
      return user.is_super_admin ? "Super Admin" : "Operator Madrasah";
    }
    if (user.role === "kamad") return "Kepala Madrasah";
    if (onToggleDualRole && dualRoleMode === "guru") {
      return "Guru Mapel";
    }
    if (user.role === "guru_walikelas" || user.role === "wali_kelas" || dualRoleMode === "wali") {
      const k = user.kelas_diampu && user.kelas_diampu !== "-" ? ` (${user.kelas_diampu})` : "";
      return `Wali Kelas${k}`;
    }
    return "Guru Mapel";
  };

  const renderNotifIcon = (tone: NavbarNotification["tone"]) => {
    if (tone === "danger") {
      return <XCircle className="w-4 h-4 text-[var(--mcm-danger-text)] shrink-0 mt-0.5" aria-hidden="true" />;
    }
    if (tone === "warning") {
      return <AlertTriangle className="w-4 h-4 text-[var(--mcm-warning-text)] shrink-0 mt-0.5" aria-hidden="true" />;
    }
    if (tone === "success") {
      return <CheckCircle2 className="w-4 h-4 text-[var(--mcm-success-text)] shrink-0 mt-0.5" aria-hidden="true" />;
    }
    return <Info className="w-4 h-4 text-[var(--mcm-info-text)] shrink-0 mt-0.5" aria-hidden="true" />;
  };

  const handleSelectMadrasahTab = (target: MadrasahId) => {
    if (!onSwitchMadrasah || currentConfig.id === target) return;
    onSwitchMadrasah(target);
    setIsProfileOpen(false);
  };

  return (
    <header className="bg-[var(--mcm-surface)]/95 backdrop-blur-xs border-b border-[var(--mcm-border)] shadow-[var(--mcm-shadow-xs)] sticky top-0 z-40 no-print">
      <div className="w-full px-3 sm:px-5 h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Mobile Drawer Trigger + Brand Identity + Single MTs/MA Switcher (admin with access) */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {currentUser && onToggleMobileMenu && (
            <button
              type="button"
              data-tour="navbar-mobile-menu"
              onClick={onToggleMobileMenu}
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] transition-colors shrink-0 relative z-10"
              aria-label="Buka menu navigasi"
              title="Buka Menu Navigasi"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          )}

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-[var(--mcm-radius-sm)] bg-[var(--mcm-cream)] p-1 border border-[var(--mcm-cream-border)] flex items-center justify-center overflow-hidden shrink-0">
              <img
                src={logoSrc}
                alt={`Logo ${currentConfig.jenjang}`}
                width={32}
                height={32}
                className="w-full h-full object-contain"
              />
            </div>

            <div className={`${currentUser ? "hidden sm:block" : "block"} min-w-0 leading-tight`}>
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="font-bold text-[14px] sm:text-[15px] text-[var(--mcm-text)] tracking-tight truncate">
                  Rapor Nusa
                </span>
                {!canSwitchMadrasah && (
                  <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] border border-[var(--mcm-primary-border)] shrink-0">
                    {currentConfig.jenjang}
                  </span>
                )}
              </div>
              <p className="hidden xl:block text-[12px] text-[var(--mcm-text-muted)] font-normal truncate max-w-[220px]">
                {currentConfig.nama_madrasah}
              </p>
            </div>
          </div>

          {/* Single MTs / MA Switcher (HANYA di topbar, khusus admin dengan akses lintas lembaga) */}
          {currentUser && canSwitchMadrasah && onSwitchMadrasah && (
            <div
              role="group"
              aria-label="Pilih lembaga madrasah"
              className="hidden md:inline-flex items-center bg-[var(--mcm-surface-muted)] p-0.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] shrink-0"
            >
              {(["mts", "ma"] as MadrasahId[]).map(mid => {
                const active = currentConfig.id === mid;
                return (
                  <button
                    key={mid}
                    type="button"
                    onClick={() => handleSelectMadrasahTab(mid)}
                    aria-pressed={active}
                    className={`min-h-[40px] min-w-[48px] px-3 rounded-[8px] text-[13px] font-semibold transition-all cursor-pointer ${
                      active
                        ? "bg-[var(--mcm-primary)] text-white shadow-[var(--mcm-shadow-xs)]"
                        : "text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)]"
                    }`}
                  >
                    {mid.toUpperCase()}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Center: Dual-Role Segmented Switcher ("Guru Mapel | Wali Kelas") */}
        {currentUser && onToggleDualRole && (
          <nav aria-label="Beralih peran kerja" data-tour="navbar-role-switcher" className="shrink-0">
            <div className="hidden md:inline-flex items-center bg-[var(--mcm-surface-muted)] p-0.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)]">
              <button
                type="button"
                onClick={() => onToggleDualRole("guru")}
                aria-pressed={dualRoleMode === "guru"}
                className={`min-h-[40px] px-3.5 rounded-[8px] text-[13px] font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                  dualRoleMode === "guru"
                    ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] font-semibold shadow-[var(--mcm-shadow-xs)] ring-1 ring-[var(--mcm-border)]"
                    : "text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)]"
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Guru Mapel</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleDualRole("wali")}
                aria-pressed={dualRoleMode === "wali"}
                className={`min-h-[40px] px-3.5 rounded-[8px] text-[13px] font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                  dualRoleMode === "wali"
                    ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] font-semibold shadow-[var(--mcm-shadow-xs)] ring-1 ring-[var(--mcm-border)]"
                    : "text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)]"
                }`}
              >
                <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Wali Kelas
                  {kelasDiampu ? <span className="hidden xl:inline"> ({kelasDiampu})</span> : null}
                </span>
              </button>
            </div>

            {/* Mobile compact dual-role switcher */}
            <button
              type="button"
              onClick={() => onToggleDualRole(dualRoleMode === "guru" ? "wali" : "guru")}
              className="md:hidden min-h-[40px] px-2.5 rounded-[var(--mcm-radius-sm)] text-[12px] font-semibold flex items-center gap-1.5 bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] border border-[var(--mcm-primary-border)] transition-colors whitespace-nowrap shrink-0"
              aria-label="Ganti peran antara Guru Mapel dan Wali Kelas"
              title="Ganti peran antara Guru Mapel dan Wali Kelas"
            >
              {dualRoleMode === "guru" ? (
                <>
                  <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Guru Mapel</span>
                </>
              ) : (
                <>
                  <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Wali Kelas</span>
                </>
              )}
            </button>
          </nav>
        )}

        {/* Right: Prominent Period Selector, Search Ctrl/Cmd+K, Notification Bell, Profile Dropdown */}
        {currentUser && (
          <div data-tour="navbar-controls" className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Prominent Academic Period Selector */}
            {academicPeriods && activePeriod && onSelectPeriod && (
              <div className="hidden sm:flex items-center gap-2 min-h-[44px] bg-[var(--mcm-cream)] hover:bg-[var(--mcm-cream-strong)] border border-[var(--mcm-cream-border)] rounded-[var(--mcm-radius-sm)] px-3 transition-colors">
                <Calendar className="w-4 h-4 text-[var(--mcm-primary)] shrink-0" aria-hidden="true" />
                <select
                  value={activePeriod.id}
                  onChange={e => onSelectPeriod(e.target.value)}
                  aria-label="Pilih Tahun Ajaran dan Semester Aktif"
                  className="text-[13px] font-semibold text-[var(--mcm-text)] bg-transparent outline-none cursor-pointer pr-1 tabular-nums"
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

            {/* Quick Search (Ctrl/Cmd+K) */}
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                className="hidden sm:inline-flex min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] text-[13px] font-medium items-center justify-center gap-2 transition-colors cursor-pointer"
                aria-label="Pencarian cepat siswa dan guru"
                title="Pencarian Cepat (Ctrl/Cmd+K)"
              >
                <Search className="w-4 h-4 text-[var(--mcm-text-muted)] shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Cari</span>
                <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--mcm-surface-muted)] text-[11px] font-mono text-[var(--mcm-text-muted)] border border-[var(--mcm-border)]">
                  ⌘K
                </kbd>
              </button>
            )}

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden sm:inline-flex min-h-[44px] min-w-[44px] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] items-center justify-center transition-colors cursor-pointer"
              aria-label={isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
              title={isDark ? "Mode Terang" : "Mode Gelap"}
            >
              {isDark ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {/* Contextual Page Help (?) */}
            {helpRole && (
              <div data-tour="navbar-help" className="hidden sm:block">
                <PageHelpButton
                  role={helpRole}
                  onReplayOnboarding={onReplayOnboarding}
                />
              </div>
            )}

            {/* Notification Bell + Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setIsNotifOpen(prev => !prev);
                  setIsProfileOpen(false);
                }}
                className="min-h-[44px] min-w-[44px] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] hover:bg-[var(--mcm-surface-muted)] text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] inline-flex items-center justify-center relative transition-colors cursor-pointer"
                aria-label="Buka notifikasi"
                aria-expanded={isNotifOpen}
                aria-haspopup="dialog"
                title="Notifikasi"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {alertCount > 0 && (
                  <span
                    className={`absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[10px] font-bold leading-4 tabular-nums inline-flex items-center justify-center ${
                      hasDangerAlert ? "bg-red-600" : "bg-amber-500"
                    }`}
                  >
                    {alertCount > 9 ? "9+" : alertCount}
                  </span>
                )}
              </button>

              {isNotifOpen && (
                <div
                  role="dialog"
                  aria-label="Daftar notifikasi"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] overflow-hidden z-50"
                >
                  <div className="px-4 py-3 border-b border-[var(--mcm-border)] bg-[var(--mcm-cream)]/60 flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-[var(--mcm-text)]">Notifikasi</span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--mcm-neutral-bg)] text-[var(--mcm-neutral-text)] tabular-nums">
                      {notifications.length} info
                    </span>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--mcm-border)]">
                    {notifications.length > 0 ? (
                      notifications.map(item => (
                        <div
                          key={item.id}
                          onClick={() => {
                            if (item.onClick) {
                              item.onClick();
                              setIsNotifOpen(false);
                            }
                          }}
                          className={`px-4 py-3 flex items-start gap-2.5 text-left ${
                            item.onClick
                              ? "cursor-pointer hover:bg-[var(--mcm-surface-muted)] transition-colors"
                              : ""
                          }`}
                        >
                          {renderNotifIcon(item.tone)}
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-semibold text-[var(--mcm-text)] leading-snug">
                              {item.title}
                            </p>
                            {item.description && (
                              <p className="text-[12px] text-[var(--mcm-text-muted)] mt-0.5 leading-relaxed">
                                {item.description}
                              </p>
                            )}
                            {item.timeLabel && (
                              <p className="text-[11px] text-[var(--mcm-text-muted)] mt-1 tabular-nums">
                                {item.timeLabel}
                              </p>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="px-4 py-6 text-center space-y-1">
                        <CheckCircle2
                          className="w-6 h-6 text-[var(--mcm-primary)] mx-auto opacity-80"
                          aria-hidden="true"
                        />
                        <p className="text-[13px] font-semibold text-[var(--mcm-text)]">
                          Tidak ada notifikasi mendesak
                        </p>
                        <p className="text-[12px] text-[var(--mcm-text-muted)]">
                          {activePeriod
                            ? `Periode aktif: ${activePeriod.label}.`
                            : "Semua sistem penilaian berjalan normal."}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Menu Dropdown (Nama pengguna & peran tampil SEKALI di sini) */}
            <div data-tour="navbar-profile" className="relative pl-1 sm:pl-2 border-l border-[var(--mcm-border)]" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setIsProfileOpen(prev => !prev);
                  setIsNotifOpen(false);
                }}
                aria-expanded={isProfileOpen}
                aria-haspopup="menu"
                aria-label="Buka menu profil akun"
                className="min-h-[44px] min-w-[44px] px-1.5 sm:px-2.5 rounded-[var(--mcm-radius-sm)] hover:bg-[var(--mcm-surface-muted)] transition-colors inline-flex items-center gap-2 text-left cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] border border-[var(--mcm-primary-border)] flex items-center justify-center font-bold text-[13px] shrink-0">
                  {currentUser.nama_user?.charAt(0)?.toUpperCase() || "U"}
                </div>
                <div className="hidden lg:block leading-tight min-w-0">
                  <p className="text-[13px] font-semibold text-[var(--mcm-text)] truncate max-w-[140px]">
                    {currentUser.nama_user}
                  </p>
                  <p className="text-[11px] text-[var(--mcm-primary)] font-medium truncate max-w-[140px]">
                    {formatRoleLabel(currentUser)}
                  </p>
                </div>
                <ChevronDown
                  className={`hidden sm:block w-4 h-4 text-[var(--mcm-text-muted)] transition-transform ${
                    isProfileOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isProfileOpen && (
                <div
                  role="menu"
                  aria-label="Menu akun pengguna"
                  className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] overflow-hidden z-50"
                >
                  {/* Ringkasan Akun */}
                  <div className="px-4 py-3 border-b border-[var(--mcm-border)] bg-[var(--mcm-cream)]/60">
                    <p className="text-[13px] font-bold text-[var(--mcm-text)] truncate">
                      {currentUser.nama_user}
                    </p>
                    <p className="text-[12px] font-medium text-[var(--mcm-primary)] truncate">
                      {formatRoleLabel(currentUser)}
                    </p>
                    <p className="text-[11px] text-[var(--mcm-text-muted)] truncate mt-0.5">
                      {currentConfig.nama_madrasah}
                    </p>
                  </div>

                  {/* Mobile-only Period Selector */}
                  {academicPeriods && activePeriod && onSelectPeriod && (
                    <div className="sm:hidden px-3 py-2.5 border-b border-[var(--mcm-border)]">
                      <label className="block text-[11px] font-semibold text-[var(--mcm-text-muted)] mb-1">
                        Semester Aktif
                      </label>
                      <select
                        value={activePeriod.id}
                        onChange={e => {
                          onSelectPeriod(e.target.value);
                          setIsProfileOpen(false);
                        }}
                        aria-label="Pilih Tahun Ajaran dan Semester Aktif"
                        className="w-full min-h-[44px] px-2.5 rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-cream-border)] bg-[var(--mcm-cream)] text-[13px] font-semibold text-[var(--mcm-text)] tabular-nums"
                      >
                        {academicPeriods.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Mobile-only MTs / MA Switcher (khusus admin dengan akses) */}
                  {canSwitchMadrasah && onSwitchMadrasah && (
                    <div className="md:hidden px-3 py-2.5 border-b border-[var(--mcm-border)]">
                      <span className="block text-[11px] font-semibold text-[var(--mcm-text-muted)] mb-1.5">
                        Lembaga Madrasah
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(["mts", "ma"] as MadrasahId[]).map(mid => {
                          const active = currentConfig.id === mid;
                          return (
                            <button
                              key={mid}
                              type="button"
                              onClick={() => handleSelectMadrasahTab(mid)}
                              aria-pressed={active}
                              className={`min-h-[44px] rounded-[var(--mcm-radius-sm)] text-[13px] font-semibold border transition-colors ${
                                active
                                  ? "bg-[var(--mcm-primary)] text-white border-[var(--mcm-primary)]"
                                  : "bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] border-[var(--mcm-border)]"
                              }`}
                            >
                              {mid.toUpperCase()}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Menu Aksi */}
                  <div className="p-1.5 space-y-0.5">
                    {onOpenProfile && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileOpen(false);
                          onOpenProfile();
                        }}
                        className="w-full min-h-[44px] px-3 rounded-[var(--mcm-radius-sm)] text-[13px] font-medium text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Settings className="w-4 h-4 text-[var(--mcm-text-muted)] shrink-0" aria-hidden="true" />
                        <span>Pengaturan Akun</span>
                      </button>
                    )}

                    {onReplayOnboarding && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileOpen(false);
                          onReplayOnboarding();
                        }}
                        className="w-full min-h-[44px] px-3 rounded-[var(--mcm-radius-sm)] text-[13px] font-medium text-[var(--mcm-primary)] hover:bg-[var(--mcm-primary-soft)] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {helpRole === "guru" || helpRole === "wali"
                            ? "Ulangi Tur Interaktif"
                            : "Ulangi Panduan Awal"}
                        </span>
                      </button>
                    )}

                    {!canSwitchMadrasah && onSwitchMadrasah && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileOpen(false);
                          onSwitchMadrasah();
                        }}
                        className="w-full min-h-[44px] px-3 rounded-[var(--mcm-radius-sm)] text-[13px] font-medium text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeftRight className="w-4 h-4 text-[var(--mcm-text-muted)] shrink-0" aria-hidden="true" />
                        <span>Ganti Lembaga</span>
                      </button>
                    )}

                    <div className="my-1 border-t border-[var(--mcm-border)]" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsProfileOpen(false);
                        onLogout();
                      }}
                      className="w-full min-h-[44px] px-3 rounded-[var(--mcm-radius-sm)] text-[13px] font-semibold text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
