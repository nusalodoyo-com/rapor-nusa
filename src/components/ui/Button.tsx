"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "cream" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--mcm-primary)] text-white border border-transparent hover:bg-[var(--mcm-primary-hover)] active:bg-[var(--mcm-primary-active)] shadow-[var(--mcm-shadow-xs)]",
  secondary:
    "bg-[var(--mcm-surface)] text-[var(--mcm-text)] border border-[var(--mcm-border)] hover:bg-[var(--mcm-surface-muted)] hover:border-[var(--mcm-border-strong)] shadow-[var(--mcm-shadow-xs)]",
  cream:
    "bg-[var(--mcm-cream)] text-[var(--mcm-primary)] border border-[var(--mcm-cream-border)] hover:bg-[var(--mcm-cream-strong)]",
  ghost:
    "bg-transparent text-[var(--mcm-text-secondary)] border border-transparent hover:bg-[var(--mcm-surface-muted)] hover:text-[var(--mcm-text)]",
  danger:
    "bg-[var(--mcm-danger-solid)] text-white border border-transparent hover:bg-[#991b1b] shadow-[var(--mcm-shadow-xs)]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[44px] sm:min-h-[36px] px-3 text-[13px] gap-1.5 rounded-[var(--mcm-radius-sm)]",
  md: "min-h-[44px] px-4 text-[14px] gap-2 rounded-[var(--mcm-radius-sm)]",
  lg: "min-h-[48px] px-5 text-[15px] gap-2 rounded-[var(--mcm-radius-md)]",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-colors duration-150 select-none disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!loading && rightIcon && <span className="shrink-0 inline-flex">{rightIcon}</span>}
    </button>
  );
}

export default Button;
