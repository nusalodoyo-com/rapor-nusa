"use client";

import React from "react";

export type ProgressTone = "primary" | "success" | "warning" | "danger" | "neutral";

export interface ProgressBarProps {
  /** 0 sampai 100 */
  value: number;
  label?: string;
  detail?: string;
  tone?: ProgressTone;
  size?: "sm" | "md";
  className?: string;
}

const FILL_CLASSES: Record<ProgressTone, string> = {
  primary: "bg-[var(--mcm-primary)]",
  success: "bg-[#15803d]",
  warning: "bg-[#d97706]",
  danger: "bg-[var(--mcm-danger-text)]",
  neutral: "bg-[#64748b]",
};

export function ProgressBar({
  value,
  label,
  detail,
  tone = "primary",
  size = "md",
  className = "",
}: ProgressBarProps) {
  const safeValue = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;
  const heightClass = size === "sm" ? "h-2" : "h-2.5";

  return (
    <div className={`space-y-1.5 ${className}`}>
      {(label || detail !== undefined) && (
        <div className="flex items-center justify-between gap-2 text-[13px]">
          <span className="font-medium text-[var(--mcm-text-secondary)] truncate">
            {label}
          </span>
          <span className="font-semibold text-[var(--mcm-text)] tabular-nums shrink-0">
            {detail ?? `${safeValue}%`}
          </span>
        </div>
      )}

      {/* Track tetap jelas terlihat bahkan pada 0% */}
      <div
        role="progressbar"
        aria-valuenow={safeValue}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || "Progres"}
        className={`w-full ${heightClass} rounded-full bg-[var(--mcm-neutral-bg)] border border-[var(--mcm-neutral-border)] overflow-hidden relative`}
      >
        {safeValue > 0 ? (
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${FILL_CLASSES[tone]}`}
            style={{ width: `${safeValue}%` }}
          />
        ) : (
          <div
            className="h-full w-2 rounded-full bg-[var(--mcm-border-strong)]"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}

export default ProgressBar;
