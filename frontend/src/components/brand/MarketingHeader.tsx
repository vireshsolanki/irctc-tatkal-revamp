"use client";

import Link from "next/link";
import { Clock } from "@/components/Clock";
import { LanguagePill } from "@/components/LanguagePill";
import { LoginMenu } from "@/components/LoginMenu";
import { useT } from "@/i18n/use-t";
import { BrandMark } from "./BrandMark";

export function MarketingHeader({ epoch }: { epoch: number }) {
  const t = useT();

  return (
    <header className="relative z-20 border-b border-chrome/10 bg-rail/90 text-chrome">
      <div className="mx-auto flex min-h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8 lg:h-20">
        <BrandMark />
        <nav aria-label="Primary navigation" className="hidden items-center gap-7 lg:flex">
          <a className="rounded text-[15px] font-medium text-chrome-muted transition-colors duration-150 hover:text-chrome focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome" href="#how">
            {t("landing.nav.how")}
          </a>
          <Link className="rounded text-[15px] font-medium text-chrome-muted transition-colors duration-150 hover:text-chrome focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome" href="/plans">
            {t("landing.nav.plans")}
          </Link>
          <Link className="rounded text-[15px] font-medium text-chrome-muted transition-colors duration-150 hover:text-chrome focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome" href="/ops">
            {t("landing.nav.ops")}
          </Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="md:hidden"><LanguagePill compact /></div>
          <div className="hidden md:block"><LanguagePill /></div>
          <div className="hidden lg:block"><Clock epoch={epoch} /></div>
          <a href="#plan" className="hidden min-h-11 items-center rounded-control bg-saffron px-4 text-sm font-bold text-rail transition-colors hover:bg-saffron-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome sm:inline-flex">
            {t("landing.nav.cta")}
          </a>
          <LoginMenu />
        </div>
      </div>
    </header>
  );
}
