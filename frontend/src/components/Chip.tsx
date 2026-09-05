"use client";

import type { ButtonHTMLAttributes } from "react";

export type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean };

export function Chip({ selected = false, className = "", children, ...props }: ChipProps) {
  return (
    <button
      aria-pressed={selected}
      className={`relative inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-[background-color,border-color,color,box-shadow] duration-150 ease-out-quint focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron sm:min-h-0 sm:h-9 disabled:cursor-not-allowed disabled:opacity-60 before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] ${selected ? "border-rail bg-rail text-chrome shadow-level-1" : "border-hairline bg-surface text-ink hover:border-rail hover:bg-canvas"} ${className}`}
      {...props}
    >
      {children}{selected ? " ×" : ""}
    </button>
  );
}
