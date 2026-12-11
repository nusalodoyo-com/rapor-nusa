"use client";

import React, { useState, useEffect } from "react";
import { User, SchoolConfig } from "@/types";
import {
  ChevronLeft,
  ChevronRight,
  X,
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
  const logoSrc = config.logo_url || (isMts ? "/logo-mts.png" : "/logo-ma.png");

  const renderContent = (isMobileView: boolean) => {
    const expanded = isMobileView || !isCollapsed;

    return (
      <div className="flex flex-col h-full bg-white text-slate-800 select-none">
        {/* 1. Compact Identity Header */}
        <div className="px-3 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <div className={`flex items-center gap-2.5 min-w-0 ${!expanded ? "justify-center w-full" : ""}`}>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-800 font-semibold flex items-center justify-center text-xs shrink-0 border border-emerald-200/70">
              {currentUser.nama_user?.charAt(0)?.toUpperCase() || "U"}
            </div>
            {expanded && (
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-[13px] font-semibold text-slate-900 truncate">
                  {currentUser.nama_user}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 truncate">
                  <span className="font-medium text-emerald-700">{roleTitle}</span>
                  {activePeriodLabel && (
                    <>
                      <span className="text-slate-300">&bull;</span>
                      <span className="truncate">{activePeriodLabel}</span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {isMobileView && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              aria-label="Tutup menu navigasi"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* 2. Navigation Groups (Scrollable) */}
        <nav aria-label="Menu utama" className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5 scrollbar-thin">
          {groups.map((group, gIdx) => (
            <div key={gIdx} className="space-y-1">
              {expanded ? (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </div>
              ) : (
                gIdx > 0 && <div className="mx-2 border-t border-slate-100 my-2" />
              )}

              <div className="space-y-0.5">
                {group.items.map(item => {
                  const Icon = item.icon;
                  const active = Boolean(item.isActive);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        item.onClick();
                        if (isMobileView) onCloseMobile();
                      }}
                      aria-current={active ? "page" : undefined}
                      aria-label={!expanded ? item.label : undefined}
                      title={
                        !expanded
                          ? `${item.label}${item.badge !== undefined ? ` (${item.badge})` : ""}`
                          : undefined
                      }
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors duration-150 text-left relative group ${
                        active
                          ? "bg-emerald-50/90 text-emerald-900 font-semibold before:content-[''] before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r-full before:bg-emerald-600"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium"
                      } ${!expanded ? "justify-center px-0" : ""}`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          active
                            ? "text-emerald-700"
                            : "text-slate-400 group-hover:text-slate-700"
                        }`}
                      />

                      {expanded && (
                        <>
                          <span className="truncate flex-1">{item.label}</span>
                          {item.badge !== undefined && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium tabular-nums shrink-0 ${
                                active
                                  ? "bg-emerald-100/90 text-emerald-800"
                                  : item.badgeColor || "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}

                      {!expanded && active && (
                        <span className="absolute right-1.5 top-1.5 w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* 3. Footer Actions & Collapse Toggle */}
        <div className="p-2.5 border-t border-slate-100 shrink-0 bg-slate-50/40 space-y-1">
          {footerActions &&
            footerActions.map((action, aIdx) => {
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
                  aria-label={!expanded ? action.label : undefined}
                  title={!expanded ? action.label : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    isDanger
                      ? "text-slate-600 hover:bg-red-50 hover:text-red-700"
                      : isWarning
                      ? "text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                      : isBrand
                      ? "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  } ${!expanded ? "justify-center px-0" : ""}`}
                >
                  <ActionIcon className="w-4 h-4 shrink-0" />
                  {expanded && <span className="truncate">{action.label}</span>}
                </button>
              );
            })}

          {expanded && (
            <div className="flex items-center gap-2 px-2.5 pt-2 mt-1 border-t border-slate-100">
              <img
                src={logoSrc}
                alt={`Logo ${config.jenjang}`}
                className="w-4 h-4 object-contain opacity-80 shrink-0"
              />
              <span className="text-[11px] text-slate-400 truncate">
                {config.nama_madrasah}
              </span>
            </div>
          )}

          {!isMobileView && (
            <button
              type="button"
              onClick={toggleCollapse}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 mt-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 text-[11px] font-medium transition-colors"
              aria-label={isCollapsed ? "Perluas sidebar" : "Kecilkan sidebar"}
              title={isCollapsed ? "Perluas Sidebar" : "Kecilkan Sidebar"}
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              ) : (
                <>
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Kecilkan Menu</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-slate-200/80 sticky top-14 h-[calc(100vh-3.5rem)] transition-[width] duration-200 ease-out z-20 bg-white ${
          isCollapsed ? "w-[68px]" : "w-60"
        }`}
      >
        {renderContent(false)}
      </aside>

      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity duration-200"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[82vw] h-full shadow-2xl flex flex-col z-10">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
