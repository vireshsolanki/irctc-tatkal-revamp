import type { ButtonHTMLAttributes } from "react";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "primary" | "race" | "secondary";
  size?: "sm" | "md" | "lg";
  pill?: boolean;
};

export function Button({ tone = "primary", size = "md", pill = false, className = "", ...props }: ButtonProps) {
  const toneClass = tone === "race"
    ? "bg-saffron text-rail hover:bg-saffron-hover shadow-level-1"
    : tone === "secondary"
      ? "border border-hairline bg-surface text-ink hover:border-rail hover:bg-canvas"
      : "bg-rail text-chrome hover:bg-rail-control shadow-level-1";
  const sizeClass = size === "sm"
    ? "min-h-9 px-3.5 py-1.5 text-xs"
    : size === "lg"
      ? "min-h-12 px-6 py-3.5 text-base"
      : "min-h-11 px-5 py-3 text-sm";
  const shapeClass = pill ? "rounded-full" : "rounded-control";

  return <button className={`${sizeClass} ${shapeClass} font-bold transition-[background-color,box-shadow,transform] duration-150 ease-out-quint active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron ${toneClass} ${className}`} {...props} />;
}
