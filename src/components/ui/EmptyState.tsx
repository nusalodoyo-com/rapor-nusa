"use client";

import React from "react";
import { Inbox } from "lucide-react";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`rounded-[var(--mcm-radius-md)] border border-dashed border-[var(--mcm-border-strong)] bg-[var(--mcm-cream)]/60 px-6 py-10 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <div
        className="w-12 h-12 rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] text-[var(--mcm-text-muted)] flex items-center justify-center shadow-[var(--mcm-shadow-xs)]"
        aria-hidden="true"
      >
        {icon ?? <Inbox className="w-5 h-5" />}
      </div>
      <div className="max-w-sm space-y-1">
        <h4 className="text-[15px] font-semibold text-[var(--mcm-text)]">{title}</h4>
        <p className="text-[13px] text-[var(--mcm-text-muted)] leading-relaxed">
          {description}
        </p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export default EmptyState;
