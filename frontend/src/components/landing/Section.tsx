import type { ReactNode } from "react";

export interface SectionProps {
  id?: string;
  ariaLabel?: string;
  "aria-label"?: string;
  className?: string;
  children: ReactNode;
}

export function Section({
  id,
  ariaLabel,
  "aria-label": ariaLabelAttr,
  className = "",
  children,
}: SectionProps) {
  const label = ariaLabel ?? ariaLabelAttr;
  const classes = `border-t border-hairline py-16 sm:py-24 ${className}`.trim();

  return (
    <section id={id} {...(label ? { "aria-label": label } : {})} className={classes}>
      {children}
    </section>
  );
}

export default Section;
