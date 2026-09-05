"use client";

import Link from "next/link";
import { useT } from "@/i18n/use-t";

export function LandingFooter() {
  const t = useT();

  return (
    <footer className="relative mt-24 overflow-hidden bg-rail text-chrome">
      <div className="absolute inset-x-0 top-0 h-px bg-saffron" aria-hidden="true" />
      <div className="mx-auto grid max-w-[1280px] gap-8 px-5 py-10 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:px-8 sm:py-12">
        <div className="min-w-0">
          <p className="break-words text-xl font-semibold tracking-tight text-chrome">
            Platform <span className="text-board">10</span>
          </p>
          <p className="mt-3 max-w-xl break-words text-sm leading-relaxed text-chrome-muted">
            {t("landing.footer.tagline")}
          </p>
        </div>
        <nav aria-label="Footer navigation" className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <Link
            href="/plans"
            className="inline-flex min-h-11 max-w-full items-center break-words font-medium text-chrome transition-colors hover:text-board focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome"
          >
            {t("landing.footer.plans")}
          </Link>
          <Link
            href="/ops"
            className="inline-flex min-h-11 max-w-full items-center break-words font-medium text-chrome transition-colors hover:text-board focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome"
          >
            {t("landing.footer.ops")}
          </Link>
          <span className="inline-flex min-h-11 max-w-full items-center break-words text-chrome-muted">
            {t("landing.footer.github")}
          </span>
        </nav>
      </div>
    </footer>
  );
}

export default LandingFooter;
