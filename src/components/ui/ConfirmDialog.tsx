"use client";

import React, { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "./Button";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Ya, Lanjutkan",
  cancelLabel = "Batal",
  tone = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const iconToneClass =
    tone === "danger"
      ? "bg-[var(--mcm-danger-bg)] text-[var(--mcm-danger-text)] border-[var(--mcm-danger-border)]"
      : tone === "warning"
      ? "bg-[var(--mcm-warning-bg)] text-[var(--mcm-warning-text)] border-[var(--mcm-warning-border)]"
      : "bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] border-[var(--mcm-primary-border)]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcm-confirm-title"
      aria-describedby="mcm-confirm-desc"
      onClick={() => !loading && onCancel()}
    >
      <div
        className="w-full max-w-md rounded-[var(--mcm-radius-lg)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-lg)] p-5 space-y-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-[var(--mcm-radius-sm)] border flex items-center justify-center shrink-0 ${iconToneClass}`}
              aria-hidden="true"
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3
                id="mcm-confirm-title"
                className="text-[16px] font-semibold text-[var(--mcm-text)] leading-snug"
              >
                {title}
              </h3>
              <p
                id="mcm-confirm-desc"
                className="text-[14px] text-[var(--mcm-text-muted)] leading-relaxed"
              >
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Tutup dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-[var(--mcm-radius-sm)] flex items-center justify-center text-[var(--mcm-text-muted)] hover:bg-[var(--mcm-surface-muted)] hover:text-[var(--mcm-text)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[var(--mcm-border)]">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
