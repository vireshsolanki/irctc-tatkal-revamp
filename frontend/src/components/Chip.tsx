"use client";
import type { ButtonHTMLAttributes } from "react";
type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean };
export function Chip({ selected = false, className = "", children, ...props }: ChipProps) {
  return <button aria-pressed={selected} className={`min-h-11 rounded-full px-4 text-sm font-medium ${selected ? "bg-rail text-chrome" : "bg-canvas text-ink"} ${className}`} {...props}>{children}{selected ? " ×" : ""}</button>;
}
