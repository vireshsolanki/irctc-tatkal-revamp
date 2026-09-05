"use client";

import Link from "next/link";
import { useT } from "@/i18n/use-t";
import { t as serverT } from "@/i18n";
import type { Language } from "@/lib/language";

export function LandingFooter({ lang }: { lang?: Language } = {}) {
  const clientT = useT();
  const t = lang ? (key: string) => serverT(lang, key) : clientT;

  return (
    <footer className="relative mt-24 overflow-hidden bg-rail text-chrome">
      <div className="absolute inset-x-0 top-0 h-px bg-saffron" aria-hidden="true" />
      <div className="mx-auto grid max-w-[1280px] gap-8 px-5 py-10 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:px-8 sm:py-12">
        <div>
          <p className="text-xl font-semibold tracking-tight text-chrome">
            Platform <span className="text-board">10</span>
          </p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-chrome-muted">
            {t("landing.footer.tagline")}
          </p>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <Link
            href="/plans"
            className="inline-flex min-h-11 items-center font-medium text-chrome transition-colors hover:text-board focus:outline-none focus:ring-2 focus:ring-saffron"
          >
            {t("landing.footer.plans")}
          </Link>
          <Link
            href="/ops"
            className="inline-flex min-h-11 items-center font-medium text-chrome transition-colors hover:text-board focus:outline-none focus:ring-2 focus:ring-saffron"
          >
            {t("landing.footer.ops")}
          </Link>
          <span className="inline-flex min-h-11 items-center text-chrome-muted">
            {t("landing.footer.github")}
          </span>
        </nav>
      </div>
    </footer>
  );
}

export default LandingFooter;
