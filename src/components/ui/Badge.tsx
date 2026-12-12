"use client";

import React from "react";
import { CheckCircle2, Info, AlertTriangle, XCircle, CircleDashed } from "lucide-react";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface BadgeProps {
  tone?: BadgeTone;
  /** "status" menampilkan ikon + teks (tidak hanya warna); "count" untuk angka netral di sidebar */
  kind?: "status" | "count";
  icon?: React.ReactNode;
  hideDefaultIcon?: boolean;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    "bg-[var(--mcm-neutral-bg)] text-[var(--mcm-neutral-text)] border-[var(--mcm-neutral-border)]",
  info: "bg-[var(--mcm-info-bg)] text-[var(--mcm-info-text)] border-[var(--mcm-info-border)]",
  success:
    "bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)] border-[var(--mcm-success-border)]",
  warning:
    "bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border-[var(--mcm-warning-border)]",
  danger:
    "bg-[var(--mcm-danger-bg)] text-[var(--mcm-danger-text)] border-[var(--mcm-danger-border)]",
};

const DEFAULT_ICONS: Record<BadgeTone, React.ReactNode> = {
  neutral: <CircleDashed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  info: <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  success: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  warning: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  danger: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
};

export function Badge({
  tone = "neutral",
  kind = "status",
  icon,
  hideDefaultIcon = false,
  children,
  className = "",
}: BadgeProps) {
  if (kind === "count") {
    return (
      <span
        className={`inline-flex items-center justify-center px-2 py-0.5 min-w-[24px] rounded-full text-[12px] font-semibold tabular-nums border ${TONE_CLASSES[tone]} ${className}`}
      >
        {children}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold leading-5 border tabular-nums ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon ?? (!hideDefaultIcon ? DEFAULT_ICONS[tone] : null)}
      <span>{children}</span>
    </span>
  );
}

export default Badge;
