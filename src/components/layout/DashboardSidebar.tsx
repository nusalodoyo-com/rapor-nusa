"use client";

import React, { useState, useEffect } from "react";
import { User, SchoolConfig } from "@/types";
import { Badge, type BadgeTone } from "@/components/ui";
import {
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";

export interface SidebarItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  /** Jenis badge sidebar sesuai UX_RULES: "count" (hitungan netral) atau "status" (ikon + teks) */
  badgeKind?: "count" | "status";
  /** Nada semantik badge */
  badgeTone?: BadgeTone;
  /** Kompatibilitas lama untuk warna badge; gunakan badgeTone untuk kode baru */
  badgeColor?: string;
  /** Titik indikator item belum selesai (mis. Plotting 0, Wali 0/35) */
  dotTone?: "amber" | "danger";
  onClick: () => void;
  isActive?: boolean;
  description?: string;
}

export interface SidebarGroup {
  title: string;
  items: SidebarItem[];
}

export interface MobileBottomNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  isActive?: boolean;
  badge?: string | number;
  dotTone?: "amber" | "danger";
}

interface DashboardSidebarProps {
  roleTitle: string;
  roleSubtitle?: string;
  workspaceTone?: "guru" | "wali" | "admin";
  tourId?: string;
  config: SchoolConfig;
  currentUser?: User;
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

function inferBadgeTone(badgeTone?: BadgeTone, badgeColor?: string): BadgeTone {
  if (badgeTone) return badgeTone;
  if (!badgeColor) return "neutral";
  const lower = badgeColor.toLowerCase();
  if (lower.includes("red") || lower.includes("rose") || lower.includes("danger")) return "danger";
  if (lower.includes("amber") || lower.includes("yellow") || lower.includes("warn")) return "warning";
  if (lower.includes("emerald") || lower.includes("green") || lower.includes("teal") || lower.includes("success")) {
    return "success";
  }
  if (lower.includes("blue") || lower.includes("sky") || lower.includes("info")) return "info";
  return "neutral";
}

export default function DashboardSidebar({
  roleTitle,
  roleSubtitle,
  workspaceTone = "guru",
  tourId,
  groups,
  isMobileOpen,
  onCloseMobile,
  footerActions,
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

  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("rapor_sidebar_collapsed", String(next));
      }
      return next;
    });
  };

  const renderContent = (isMobileView: boolean) => {
    const expanded = isMobileView || !isCollapsed;

    return (
      <div className="flex flex-col h-full bg-[var(--mcm-surface)] text-[var(--mcm-text)] select-none">
        {/* 1. Compact Workspace Header (identitas ruang kerja jelas tanpa duplikasi topbar) */}
        <div
          className={`px-3.5 py-3 border-b border-[var(--mcm-border)] flex items-center gap-2 shrink-0 ${
            expanded ? "justify-between" : "justify-center"
          } ${
            workspaceTone === "wali"
              ? "bg-teal-50/70 dark:bg-teal-950/30"
              : workspaceTone === "admin"
              ? "bg-slate-50/80 dark:bg-slate-900/40"
              : "bg-[var(--mcm-primary-soft)]/40"
          }`}
        >
          {expanded && (
            <div className="min-w-0 flex-1 pl-0.5">
              <p
                className={`text-[11px] font-bold uppercase tracking-wider leading-tight ${
                  workspaceTone === "wali"
                    ? "text-teal-800 dark:text-teal-300"
                    : "text-[var(--mcm-primary)]"
                }`}
              >
                {roleTitle}
              </p>
              {roleSubtitle && (
                <p className="text-[12px] font-medium text-[var(--mcm-text-secondary)] mt-0.5 leading-tight">
                  {roleSubtitle}
                </p>
              )}
            </div>
          )}

          {isMobileView ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] transition-colors"
              aria-label="Tutup menu navigasi"
              title="Tutup Menu Navigasi"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleCollapse}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] transition-colors shrink-0"
              aria-label={isCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              aria-expanded={!isCollapsed}
              title={isCollapsed ? "Perluas Menu" : "Ciutkan Menu"}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {/* 2. Navigation Groups (Scrollable) */}
        <nav aria-label="Menu utama" className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5 scrollbar-thin">
          {groups.map((group, gIdx) => (
            <div key={gIdx} className="space-y-1">
              {expanded ? (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--mcm-text-muted)]">
                  {group.title}
                </div>
              ) : (
                gIdx > 0 && <div className="mx-2 border-t border-[var(--mcm-border)] my-2" />
              )}

              <div className="space-y-1">
                {group.items.map(item => {
                  const Icon = item.icon;
                  const active = Boolean(item.isActive);
                  const badgeKind = item.badgeKind ?? "count";
                  const badgeTone = inferBadgeTone(item.badgeTone, item.badgeColor);
                  const dotLabel =
                    item.dotTone === "danger"
                      ? "Perlu tindakan segera"
                      : item.dotTone === "amber"
                      ? "Belum lengkap"
                      : undefined;

                  const badgeText = item.badge !== undefined ? String(item.badge) : "";
                  const isLongBadge = badgeText.length > 7;
                  const fullTooltip = `${item.label}${badgeText ? ` (${badgeText})` : ""}${
                    dotLabel ? ` • ${dotLabel}` : ""
                  }`;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        item.onClick();
                        if (isMobileView) onCloseMobile();
                      }}
                      aria-current={active ? "page" : undefined}
                      aria-label={!expanded ? fullTooltip : undefined}
                      title={fullTooltip}
                      className={`w-full min-h-[44px] flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--mcm-radius-sm)] text-[13.5px] transition-colors duration-150 text-left relative group ${
                        active
                          ? "bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] font-semibold before:content-[''] before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-full before:bg-[var(--mcm-primary)]"
                          : "text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] font-medium"
                      } ${!expanded ? "justify-center px-0" : ""}`}
                    >
                      <span className="relative shrink-0 inline-flex items-center justify-center self-start mt-0.5">
                        <Icon
                          className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                            active
                              ? "text-[var(--mcm-primary)]"
                              : "text-[var(--mcm-text-muted)] group-hover:text-[var(--mcm-text)]"
                          }`}
                        />
                        {!expanded && item.dotTone && (
                          <span
                            className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--mcm-surface)] ${
                              item.dotTone === "danger" ? "bg-red-600" : "bg-amber-500"
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </span>

                      {expanded && (
                        <>
                          <span className="flex-1 min-w-0 flex flex-col items-start gap-0.5">
                            <span className="flex items-center gap-1.5 w-full">
                              <span className="whitespace-normal leading-snug break-words">
                                {item.label}
                              </span>
                              {item.dotTone && (
                                <span
                                  className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                                    item.dotTone === "danger"
                                      ? "bg-red-600 ring-2 ring-[var(--mcm-surface)]"
                                      : "bg-amber-500 ring-2 ring-[var(--mcm-surface)]"
                                  }`}
                                  title={dotLabel}
                                  aria-label={dotLabel}
                                />
                              )}
                            </span>
                            {item.badge !== undefined && isLongBadge && (
                              <Badge
                                kind={badgeKind}
                                tone={badgeTone}
                                className="text-[10.5px] leading-4 mt-0.5"
                              >
                                {item.badge}
                              </Badge>
                            )}
                          </span>

                          {item.badge !== undefined && !isLongBadge && (
                            <Badge
                              kind={badgeKind}
                              tone={badgeTone}
                              className="shrink-0 text-[11px] leading-4"
                            >
                              {item.badge}
                            </Badge>
                          )}
                        </>
                      )}

                      {!expanded && active && !item.dotTone && (
                        <span
                          className="absolute right-1.5 top-1.5 w-1.5 h-1.5 rounded-full bg-[var(--mcm-primary)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* 3. Footer Actions (opsional) */}
        {footerActions && footerActions.length > 0 && (
          <div className="p-2.5 border-t border-[var(--mcm-border)] shrink-0 bg-[var(--mcm-surface-muted)]/50 space-y-1">
            {footerActions.map((action, aIdx) => {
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
                  className={`w-full min-h-[44px] flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--mcm-radius-sm)] text-[13px] font-medium transition-colors ${
                    isDanger
                      ? "text-[var(--mcm-danger-text)] hover:bg-[var(--mcm-danger-bg)]"
                      : isWarning
                      ? "text-[var(--mcm-warning-text)] hover:bg-[var(--mcm-warning-bg)]"
                      : isBrand
                      ? "text-[var(--mcm-primary)] hover:bg-[var(--mcm-primary-soft)]"
                      : "text-[var(--mcm-text-secondary)] hover:bg-[var(--mcm-surface-muted)] hover:text-[var(--mcm-text)]"
                  } ${!expanded ? "justify-center px-0" : ""}`}
                >
                  <ActionIcon className="w-4 h-4 shrink-0" />
                  {expanded && <span className="whitespace-normal leading-snug">{action.label}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <aside
        data-tour={tourId}
        className={`hidden lg:flex flex-col shrink-0 border-r border-[var(--mcm-border)] sticky top-16 h-[calc(100vh-4rem)] transition-[width] duration-200 ease-out z-20 bg-[var(--mcm-surface)] ${
          isCollapsed ? "w-[72px]" : "w-72"
        }`}
      >
        {renderContent(false)}
      </aside>

      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity duration-200"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-[var(--mcm-shadow-lg)] flex flex-col z-10">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}

export function MobileBottomNav({
  items,
  ariaLabel = "Navigasi bawah",
}: {
  items: MobileBottomNavItem[];
  ariaLabel?: string;
}) {
  if (!items.length) return null;

  return (
    <nav
      aria-label={ariaLabel}
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--mcm-surface)]/95 backdrop-blur-xs border-t border-[var(--mcm-border)] shadow-[var(--mcm-shadow-md)] pb-[env(safe-area-inset-bottom)] no-print"
    >
      <div
        className="grid items-stretch"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(item => {
          const Icon = item.icon;
          const active = Boolean(item.isActive);
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={active ? "page" : undefined}
              className={`min-h-[56px] min-w-[44px] px-1.5 py-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors relative ${
                active
                  ? "text-[var(--mcm-primary)]"
                  : "text-[var(--mcm-text-muted)] hover:text-[var(--mcm-text)]"
              }`}
            >
              {active && (
                <span
                  className="absolute top-0 left-3 right-3 h-[2.5px] rounded-b-full bg-[var(--mcm-primary)]"
                  aria-hidden="true"
                />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon className="w-5 h-5" aria-hidden="true" />
                {item.dotTone && (
                  <span
                    className={`absolute -top-0.5 -right-1 w-2 h-2 rounded-full ring-2 ring-[var(--mcm-surface)] ${
                      item.dotTone === "danger" ? "bg-red-600" : "bg-amber-500"
                    }`}
                    aria-hidden="true"
                  />
                )}
              </span>
              <span className="truncate max-w-full leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
