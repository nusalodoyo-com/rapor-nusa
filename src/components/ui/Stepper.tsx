"use client";

import React from "react";
import { Check, ChevronRight } from "lucide-react";

export interface StepItem {
  id: string | number;
  label: string;
  status: "done" | "current" | "pending";
}

export interface StepperProps {
  steps: StepItem[];
  onStepClick?: (stepId: string | number) => void;
  ariaLabel?: string;
  className?: string;
}

export function Stepper({
  steps,
  onStepClick,
  ariaLabel = "Langkah pengerjaan",
  className = "",
}: StepperProps) {
  return (
    <nav
      aria-label={ariaLabel}
      className={`rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] px-3 py-2 shadow-[var(--mcm-shadow-xs)] overflow-x-auto custom-scrollbar ${className}`}
    >
      <ol className="flex items-center gap-1.5 min-w-max">
        {steps.map((step, idx) => {
          const isCurrent = step.status === "current";
          const isDone = step.status === "done";

          return (
            <React.Fragment key={step.id}>
              <li>
                <button
                  type="button"
                  onClick={() => onStepClick?.(step.id)}
                  disabled={!onStepClick}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-[var(--mcm-radius-sm)] text-[13px] transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                    isCurrent
                      ? "bg-[var(--mcm-primary-soft)] text-[var(--mcm-primary)] font-semibold border border-[var(--mcm-primary-border)]"
                      : isDone
                      ? "text-[var(--mcm-text)] hover:bg-[var(--mcm-surface-muted)] font-medium border border-transparent"
                      : "text-[var(--mcm-text-muted)] hover:bg-[var(--mcm-surface-muted)] font-medium border border-transparent"
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-semibold tabular-nums shrink-0 ${
                      isCurrent
                        ? "bg-[var(--mcm-primary)] text-white"
                        : isDone
                        ? "bg-[var(--mcm-success-bg)] text-[var(--mcm-success-text)] border border-[var(--mcm-success-border)]"
                        : "bg-[var(--mcm-neutral-bg)] text-[var(--mcm-neutral-text)]"
                    }`}
                  >
                    {isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : idx + 1}
                  </span>
                  <span>{step.label}</span>
                  <span className="sr-only">
                    {isDone ? "(Selesai)" : isCurrent ? "(Aktif)" : "(Belum dimulai)"}
                  </span>
                </button>
              </li>
              {idx < steps.length - 1 && (
                <ChevronRight
                  className="w-4 h-4 text-[var(--mcm-border-strong)] shrink-0"
                  aria-hidden="true"
                />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

export default Stepper;
