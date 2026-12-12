"use client";

import React from "react";
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from "lucide-react";
import { BadgeTone } from "./Badge";

export interface ToastProps {
  tone?: BadgeTone;
  title: string;
  description?: string;
  onClose?: () => void;
  action?: React.ReactNode;
  className?: string;
}

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral:
    "bg-[var(--mcm-surface)] border-[var(--mcm-border)] text-[var(--mcm-text)]",
  info: "bg-[var(--mcm-info-bg)] border-[var(--mcm-info-border)] text-[var(--mcm-info-text)]",
  success:
    "bg-[var(--mcm-success-bg)] border-[var(--mcm-success-border)] text-[var(--mcm-success-text)]",
  warning:
    "bg-[var(--mcm-warning-bg)] border-[var(--mcm-warning-border)] text-[var(--mcm-warning-text)]",
  danger:
    "bg-[var(--mcm-danger-bg)] border-[var(--mcm-danger-border)] text-[var(--mcm-danger-text)]",
};

const TONE_ICONS: Record<BadgeTone, React.ReactNode> = {
  neutral: <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />,
  info: <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />,
  success: <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />,
  warning: <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />,
  danger: <XCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />,
};

export function Toast({
  tone = "info",
  title,
  description,
  onClose,
  action,
  className = "",
}: ToastProps) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`rounded-[var(--mcm-radius-md)] border px-4 py-3 shadow-[var(--mcm-shadow-sm)] flex items-start justify-between gap-3 ${TONE_STYLES[tone]} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {TONE_ICONS[tone]}
        <div className="min-w-0 space-y-0.5">
          <p className="text-[14px] font-semibold leading-snug">{title}</p>
          {description && (
            <p className="text-[13px] opacity-90 leading-relaxed">{description}</p>
          )}
          {action && <div className="pt-1.5">{action}</div>}
        </div>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pemberitahuan"
          className="min-w-[44px] min-h-[44px] -mr-2 -my-1.5 rounded-[var(--mcm-radius-sm)] flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-black/5 transition-colors shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default Toast;
