"use client";

import React from "react";
import { Badge, BadgeTone } from "./Badge";

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  badgeTone?: BadgeTone;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function Tabs({
  items,
  activeId,
  onChange,
  ariaLabel = "Navigasi tab",
  className = "",
}: TabsProps) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 rounded-[var(--mcm-radius-md)] bg-[var(--mcm-cream)] border border-[var(--mcm-cream-border)] ${className}`}
    >
      {items.map(item => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`min-h-[44px] sm:min-h-[38px] px-3.5 rounded-[var(--mcm-radius-sm)] text-[14px] transition-colors whitespace-nowrap inline-flex items-center gap-2 shrink-0 ${
              isActive
                ? "bg-[var(--mcm-surface)] text-[var(--mcm-primary)] font-semibold shadow-[var(--mcm-shadow-xs)] border border-[var(--mcm-border)]"
                : "text-[var(--mcm-text-secondary)] hover:text-[var(--mcm-text)] hover:bg-[var(--mcm-surface)]/60 font-medium border border-transparent"
            }`}
          >
            {item.icon && <span className="shrink-0 inline-flex" aria-hidden="true">{item.icon}</span>}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <Badge kind="count" tone={item.badgeTone ?? (isActive ? "success" : "neutral")}>
                {item.badge}
              </Badge>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default Tabs;
