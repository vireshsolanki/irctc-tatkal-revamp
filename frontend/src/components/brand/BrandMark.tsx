import Link from "next/link";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Platform 10 home"
      className="group inline-flex min-h-11 items-center gap-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-chrome"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-xl font-extrabold tracking-tight text-rail shadow-sm">
        10
      </span>
      <span className="hidden leading-tight sm:block">
        <span className="block text-lg font-extrabold tracking-tight text-chrome">
          Platform <span className="text-board">10</span>
        </span>
        <span className="block text-xs font-medium text-chrome-muted">Fair Tatkal. On time.</span>
      </span>
    </Link>
  );
}
