"use client";

import React from "react";
import { EmptyState } from "./EmptyState";
import { TableSkeleton } from "./Skeleton";

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  align?: "left" | "center" | "right";
  widthClass?: string;
  tabular?: boolean;
  render: (row: T, index: number) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T, index: number) => string;
  caption: string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  maxHeightClass?: string;
  className?: string;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  caption,
  loading = false,
  emptyTitle = "Belum ada data",
  emptyDescription = "Data akan tampil di sini setelah tersedia.",
  emptyAction,
  maxHeightClass = "max-h-[420px]",
  className = "",
}: DataTableProps<T>) {
  if (loading) {
    return <TableSkeleton rows={5} cols={Math.max(4, columns.length)} />;
  }

  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  const alignClass = (align?: "left" | "center" | "right") =>
    align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";

  return (
    <div
      role="region"
      tabIndex={0}
      aria-label={caption}
      className={`overflow-auto rounded-[var(--mcm-radius-md)] border border-[var(--mcm-border)] bg-[var(--mcm-surface)] shadow-[var(--mcm-shadow-xs)] custom-scrollbar ${maxHeightClass} ${className}`}
    >
      <table className="w-full border-collapse text-[14px]">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-20 bg-[var(--mcm-cream)] text-[var(--mcm-text-secondary)] border-b border-[var(--mcm-border)]">
          <tr>
            {columns.map((col, idx) => (
              <th
                key={col.key}
                scope="col"
                className={`py-3 px-3.5 text-[12px] font-semibold uppercase tracking-wide whitespace-nowrap ${alignClass(
                  col.align
                )} ${col.widthClass ?? ""} ${
                  idx === 0
                    ? "sticky left-0 z-30 bg-[var(--mcm-cream)] border-r border-[var(--mcm-border)] shadow-[4px_0_8px_-4px_rgba(15,23,42,0.08)]"
                    : ""
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--mcm-border)]/70 text-[var(--mcm-text)]">
          {data.map((row, rowIndex) => (
            <tr
              key={rowKey(row, rowIndex)}
              className="hover:bg-[var(--mcm-cream)]/50 transition-colors group"
            >
              {columns.map((col, colIdx) => {
                const isFirst = colIdx === 0;
                const cellClass = `py-3 px-3.5 ${alignClass(col.align)} ${
                  col.tabular ? "tabular-nums" : ""
                } ${
                  isFirst
                    ? "sticky left-0 z-10 bg-[var(--mcm-surface)] group-hover:bg-[var(--mcm-surface-muted)] font-medium border-r border-[var(--mcm-border)] shadow-[4px_0_8px_-4px_rgba(15,23,42,0.06)] whitespace-nowrap"
                    : ""
                }`;

                if (isFirst) {
                  return (
                    <th key={col.key} scope="row" className={cellClass}>
                      {col.render(row, rowIndex)}
                    </th>
                  );
                }
                return (
                  <td key={col.key} className={cellClass}>
                    {col.render(row, rowIndex)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default DataTable;
