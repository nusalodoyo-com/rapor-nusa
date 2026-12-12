"use client";

import React from "react";

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-[var(--mcm-neutral-bg)] rounded-[var(--mcm-radius-sm)] ${className}`}
    />
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat data tabel"
      className="rounded-[var(--mcm-radius-md)] bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-xs)] p-4 space-y-4 overflow-hidden"
    >
      <div className="flex justify-between items-center pb-3 border-b border-[var(--mcm-border)]">
        <Skeleton className="h-5 w-44" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>

      <div className="space-y-2">
        <div
          className="grid gap-3 px-3 py-2.5 bg-[var(--mcm-surface-muted)] rounded-[var(--mcm-radius-sm)]"
          style={{ gridTemplateColumns: `repeat(${Math.min(cols, 8)}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: Math.min(cols, 8) }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>

        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="grid gap-3 px-3 py-3 bg-[var(--mcm-surface)] rounded-[var(--mcm-radius-sm)] border border-[var(--mcm-border)]/70 items-center"
            style={{ gridTemplateColumns: `repeat(${Math.min(cols, 8)}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: Math.min(cols, 8) }).map((_, cIdx) => (
              <Skeleton key={cIdx} className={cIdx === 1 ? "h-5 w-4/5" : "h-5 w-full"} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StatsCardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat ringkasan statistik"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-[var(--mcm-radius-md)] p-4 sm:p-5 bg-[var(--mcm-surface)] border border-[var(--mcm-border)] shadow-[var(--mcm-shadow-xs)] space-y-3"
        >
          <div className="flex justify-between items-center">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-9" />
          </div>
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-4 w-32" />
        </div>
      ))}
    </div>
  );
}

export default Skeleton;
