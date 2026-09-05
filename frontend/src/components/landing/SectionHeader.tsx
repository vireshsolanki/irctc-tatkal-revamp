import type { ReactNode } from "react";

export interface SectionHeaderProps {
  eyebrow: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  aside?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  lead,
  aside,
  compact = false,
  className = "",
}: SectionHeaderProps) {
  return (
    <header className={`grid gap-6 lg:grid-cols-12 lg:items-end ${className}`.trim()}>
      <div className={compact ? "lg:col-span-4" : "lg:col-span-7"}>
        <p
          className={`flex items-center gap-3 text-xs font-medium uppercase tracking-[.14em] text-muted ${
            compact ? "whitespace-nowrap" : ""
          }`.trim()}
        >
          <span className="h-px w-3 bg-saffron" aria-hidden="true" />
          <span className={compact ? "whitespace-nowrap" : undefined}>{eyebrow}</span>
        </p>
        <h2
          className={`mt-3 font-semibold tracking-[-0.02em] text-ink ${
            compact ? "text-2xl lg:text-[1.75rem] leading-tight" : "text-h2"
          }`}
        >
          {title}
        </h2>
        {!compact && lead ? (
          <p className="mt-3 max-w-[700px] text-lg text-muted">{lead}</p>
        ) : null}
      </div>
      {aside ? (
        <div className={compact ? "lg:col-span-8" : "lg:col-span-5 lg:justify-self-end"}>
          {aside}
        </div>
      ) : null}
    </header>
  );
}

export default SectionHeader;
