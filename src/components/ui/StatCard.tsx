"use client";

import React from "react";
import { Card } from "./Card";
import { Badge, BadgeTone } from "./Badge";

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  helper?: string;
  icon?: React.ReactNode;
  statusLabel?: string;
  statusTone?: BadgeTone;
  featured?: boolean;
  className?: string;
}

export function StatCard({
  label,
  value,
  helper,
  icon,
  statusLabel,
  statusTone = "neutral",
  featured = false,
  className = "",
}: StatCardProps) {
  return (
    <Card
      variant={featured ? "featured" : "default"}
      className={`flex flex-col justify-between gap-3 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[var(--mcm-text-muted)]">
          {label}
        </span>
        {icon && (
          <span
            className={`w-9 h-9 rounded-[var(--mcm-radius-sm)] flex items-center justify-center shrink-0 ${
              featured
                ? "bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)]"
                : "bg-[var(--mcm-cream)] text-[var(--mcm-text-secondary)]"
            }`}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="text-[26px] font-bold tracking-tight text-[var(--mcm-text)] tabular-nums leading-none">
          {value}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {helper && (
            <span className="text-[13px] text-[var(--mcm-text-muted)]">{helper}</span>
          )}
          {statusLabel && <Badge tone={statusTone}>{statusLabel}</Badge>}
        </div>
      </div>
    </Card>
  );
}

export default StatCard;
