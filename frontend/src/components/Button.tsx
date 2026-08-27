import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "race" | "secondary" };
export function Button({ tone = "primary", className = "", ...props }: ButtonProps) {
  const toneClass = tone === "race" ? "bg-saffron text-chrome" : tone === "secondary" ? "bg-canvas text-ink" : "bg-rail text-chrome";
  return <button className={`min-h-11 rounded-xl px-5 py-3 text-sm font-bold transition-transform active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 ${toneClass} ${className}`} {...props} />;
}
