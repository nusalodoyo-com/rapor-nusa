"use client";

import React from "react";

export type CardVariant = "default" | "featured" | "cream" | "muted";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padded?: boolean;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default:
    "bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-xs)]",
  featured:
    "bg-[var(--mcm-surface)] border border-[var(--mcm-primary-border)] shadow-[var(--mcm-shadow-md)] ring-1 ring-[#14532d]/10",
  cream:
    "bg-[var(--mcm-cream)] border border-[var(--mcm-cream-border)] shadow-[var(--mcm-shadow-xs)]",
  muted:
    "bg-[var(--mcm-surface-muted)] border border-[var(--mcm-border)] shadow-none",
};

export function Card({
  variant = "default",
  padded = true,
  className = "",
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-[var(--mcm-radius-md)] ${VARIANT_CLASSES[variant]} ${
        padded ? "p-4 sm:p-5" : ""
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  action,
  className = "",
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0 space-y-0.5">
        <h3 className="text-[16px] font-semibold text-[var(--mcm-text)] leading-snug">
          {title}
        </h3>
        {description && (
          <p className="text-[13px] text-[var(--mcm-text-muted)] leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export default Card;
