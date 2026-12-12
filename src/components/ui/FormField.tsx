"use client";

import React from "react";
import { AlertCircle } from "lucide-react";

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  helper?: string;
  /** Galat inline wajib berisi penyebab + solusi singkat */
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  required = false,
  helper,
  error,
  children,
  className = "",
}: FormFieldProps) {
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={id}
        className="block text-[14px] font-medium text-[var(--mcm-text)] leading-snug"
      >
        <span>{label}</span>
        {required && (
          <span className="text-[var(--mcm-danger-text)] ml-1" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {children}

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-[13px] text-[var(--mcm-danger-text)] leading-snug"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helper ? (
        <p id={helperId} className="text-[13px] text-[var(--mcm-text-muted)] leading-snug">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

export const FORM_INPUT_BASE =
  "w-full min-h-[44px] px-3.5 rounded-[var(--mcm-radius-sm)] border bg-[var(--mcm-surface)] text-[15px] text-[var(--mcm-text)] placeholder:text-[var(--mcm-text-muted)]/70 transition-colors focus:outline-none disabled:bg-[var(--mcm-surface-muted)] disabled:text-[var(--mcm-text-muted)]";

export function getFormInputClass(hasError?: boolean, extra = ""): string {
  return `${FORM_INPUT_BASE} ${
    hasError
      ? "border-[var(--mcm-danger-text)] bg-[var(--mcm-danger-bg)]/30"
      : "border-[var(--mcm-border)] hover:border-[var(--mcm-border-strong)] focus:border-[var(--mcm-primary)]"
  } ${extra}`;
}

export default FormField;
