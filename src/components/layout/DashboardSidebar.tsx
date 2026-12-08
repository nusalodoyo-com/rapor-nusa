"use client";

import React, { useState, useEffect } from "react";
import { User, SchoolConfig } from "@/types";
import {
  ChevronLeft,
  ChevronRight,
  X,
  Sparkles,
  School,
  ArrowLeftRight,
  LogOut,
  Shield,
  Layers,
} from "lucide-react";

export interface SidebarItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  badgeColor?: string;
  onClick: () => void;
  isActive?: boolean;
  description?: string;
}

export interface SidebarGroup {
  title: string;
  items: SidebarItem[];
}

interface DashboardSidebarProps {
  roleTitle: string;
  config: SchoolConfig;
  currentUser: User;
  groups: SidebarGroup[];
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  footerActions?: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    variant?: "default" | "warning" | "danger" | "brand";
  }[];
  activePeriodLabel?: string;
}

export default function DashboardSidebar({
  roleTitle,
  config,
  currentUser,
  groups,
  isMobileOpen,
  onCloseMobile,
  footerActions,
  activePeriodLabel,
}: DashboardSidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Baca preferensi collapse dari localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("rapor_sidebar_collapsed");
      if (saved === "true") {
        setIsCollapsed(true);
      }
    }
  }, []);

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("rapor_sidebar_collapsed", String(next));
      }
      return next;
    });
  };

  const isMts = config.id === "mts";
  const logoSrc = isMts ? "/logo-mts.png" : "/logo-ma.png";

  const renderContent = (isMobileView: boolean) => (
    <div className="flex flex-col h-full bg-white text-slate-800 select-none">
      {/* 1. Header Sidebar */}
      <div className="p-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70">
        <div className={`flex items-center gap-2.5 min-w-0 ${!isMobileView && isCollapsed ? "justify-center w-full" : ""}`}>
          <div className="w-9 h-9 rounded-xl bg-white p-1 border border-slate-200 shadow-xs flex items-center justify-center shrink-0">
            <img src={logoSrc} alt="Logo Madrasah" className="w-full h-full object-contain" />
          </div>
          {(isMobileView || !isCollapsed) && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-xs text-slate-900 tracking-tight uppercase truncate">
                  {roleTitle}
                </span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase">
                  {config.jenjang}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-medium truncate max-w-[170px]">
                {config.nama_madrasah}
              </p>
            </div>
          )}
        </div>

        {/* Mobile Close Button */}
        {isMobileView && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
            title="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* 2. User Info Card (Compact) */}
      {(isMobileView || !isCollapsed) && (
        <div className="px-3 py-2.5 bg-gradient-to-r from-emerald-50/60 to-teal-50/40 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-xs">
              {currentUser.nama_user?.charAt(0) || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 truncate">
                {currentUser.nama_user}
              </p>
              <div className="flex items-center gap-1 text-[10px] text-slate-500 font-medium truncate">
                <span className="capitalize">{currentUser.role.replace(/_/g, " ")}</span>
                {currentUser.kelas_diampu && currentUser.kelas_diampu !== "-" && (
                  <span>• Kls {currentUser.kelas_diampu}</span>
                )}
                {activePeriodLabel && (
                  <span className="text-emerald-700 font-semibold">• {activePeriodLabel}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Navigation Groups (Scrollable) */}
      <div className="flex-1 overflow-y-auto py-3 px-2 space-y-4 scrollbar-thin">
        {groups.map((group, gIdx) => (
          <div key={gIdx} className="space-y-1">
            {/* Group Title */}
            {(isMobileView || !isCollapsed) ? (
              <div className="px-2.5 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
            ) : (
              <div className="w-full border-t border-slate-200 my-2" />
            )}

            {/* Group Items */}
            <div className="space-y-0.5">
              {group.items.map(item => {
                const Icon = item.icon;
                const active = item.isActive;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.onClick();
                      if (isMobileView) onCloseMobile();
                    }}
                    title={!isMobileView && isCollapsed ? `${item.label}${item.badge !== undefined ? ` (${item.badge})` : ""}` : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition duration-150 text-left relative group ${
                      active
                        ? "bg-emerald-600 text-white shadow-xs font-black"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                    } ${!isMobileView && isCollapsed ? "justify-center px-1" : ""}`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 transition ${
                      active ? "text-white" : "text-slate-500 group-hover:text-emerald-600"
                    }`} />

                    {(isMobileView || !isCollapsed) && (
                      <>
                        <span className="truncate flex-1">{item.label}</span>
                        {item.badge !== undefined && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                              active
                                ? "bg-white/20 text-white"
                                : item.badgeColor || "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}

                    {/* Desktop Collapsed Tooltip Indicator */}
                    {!isMobileView && isCollapsed && active && (
                      <span className="absolute right-1 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* 4. Footer Actions & Collapse Toggle */}
      <div className="p-2 border-t border-slate-200 shrink-0 bg-slate-50/70 space-y-1">
        {footerActions && footerActions.map((action, aIdx) => {
          const ActionIcon = action.icon;
          const isDanger = action.variant === "danger";
          const isWarning = action.variant === "warning";
          const isBrand = action.variant === "brand";

          return (
            <button
              key={aIdx}
              type="button"
              onClick={() => {
                action.onClick();
                if (isMobileView) onCloseMobile();
              }}
              title={!isMobileView && isCollapsed ? action.label : undefined}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                isDanger
                  ? "text-red-600 hover:bg-red-50 hover:text-red-700"
                  : isWarning
                  ? "text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                  : isBrand
                  ? "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                  : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
              } ${!isMobileView && isCollapsed ? "justify-center px-1" : ""}`}
            >
              <ActionIcon className="w-3.5 h-3.5 shrink-0" />
              {(isMobileView || !isCollapsed) && (
                <span className="truncate">{action.label}</span>
              )}
            </button>
          );
        })}

        {/* Desktop Collapse / Expand Toggle Button */}
        {!isMobileView && (
          <button
            type="button"
            onClick={toggleCollapse}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 mt-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 text-[11px] font-bold transition"
            title={isCollapsed ? "Perluas Sidebar" : "Perkecil Sidebar"}
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span>Kecilkan Sidebar</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* DESKTOP SIDEBAR */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-slate-200 sticky top-16 sm:top-18 h-[calc(100vh-4rem)] sm:h-[calc(100vh-4.5rem)] transition-all duration-200 z-20 ${
          isCollapsed ? "w-16" : "w-64"
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* MOBILE DRAWER OVERLAY */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-200"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          {/* Drawer Body */}
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
