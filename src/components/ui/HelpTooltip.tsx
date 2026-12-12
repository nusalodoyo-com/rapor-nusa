"use client";

import React, { useState, useRef, useEffect } from "react";
import { HelpCircle } from "lucide-react";

interface HelpTooltipProps {
  title?: string;
  content: React.ReactNode;
  position?: "top" | "bottom" | "left" | "right";
  className?: string;
}

export default function HelpTooltip({
  title,
  content,
  position = "top",
  className = "",
}: HelpTooltipProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const getPositionClasses = () => {
    switch (position) {
      case "bottom":
        return "top-full mt-1.5 left-1/2 -translate-x-1/2";
      case "left":
        return "right-full mr-1.5 top-1/2 -translate-y-1/2";
      case "right":
        return "left-full ml-1.5 top-1/2 -translate-y-1/2";
      case "top":
      default:
        return "bottom-full mb-1.5 left-1/2 -translate-x-1/2";
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={e => {
          e.stopPropagation();
          setIsOpen(prev => !prev);
        }}
        onMouseEnter={() => setIsOpen(true)}
        onMouseLeave={() => setIsOpen(false)}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        className="text-[var(--mcm-text-muted)] hover:text-[var(--mcm-primary)] focus:text-[var(--mcm-primary)] focus:outline-none p-1 rounded-[var(--mcm-radius-sm)] transition-colors"
        aria-label={title || "Bantuan"}
        title={title || "Klik untuk penjelasan"}
      >
        <HelpCircle className="w-4 h-4" />
      </button>

      {isOpen && (
        <div
          role="tooltip"
          className={`absolute z-50 w-64 p-3 bg-[var(--mcm-surface)] border border-[var(--mcm-border)] rounded-[var(--mcm-radius-md)] shadow-[var(--mcm-shadow-md)] text-[var(--mcm-text-secondary)] text-[13px] leading-relaxed pointer-events-auto ${getPositionClasses()}`}
          onClick={e => e.stopPropagation()}
        >
          {title && (
            <div className="font-semibold text-[var(--mcm-text)] border-b border-[var(--mcm-border)] pb-1.5 mb-1.5 flex items-center justify-between">
              <span>{title}</span>
              <span className="text-[11px] text-[var(--mcm-text-muted)]">Bantuan</span>
            </div>
          )}
          <div className="text-[13px] text-[var(--mcm-text-muted)] font-normal leading-relaxed">{content}</div>
        </div>
      )}
    </div>
  );
}
