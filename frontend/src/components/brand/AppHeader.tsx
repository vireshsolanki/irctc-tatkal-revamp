"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Clock } from "@/components/Clock";
import { LanguagePill } from "@/components/LanguagePill";
import { LoginMenu } from "@/components/LoginMenu";
import { BrandMark } from "./BrandMark";

interface AppHeaderProps {
  epoch: number;
  backHref?: string;
  backLabel?: string;
  subtitle?: string;
  showLanguage?: boolean;
  rightSlot?: ReactNode;
}

export function AppHeader({ epoch, backHref, backLabel, subtitle, showLanguage, rightSlot }: AppHeaderProps) {
  return (
    <header className="relative z-20 shrink-0 border-b border-chrome/10 bg-rail text-chrome">
      <div className="mx-auto flex min-h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
        <div className="flex min-w-0 items-center gap-4">
          {backHref && (
            <Link
              href={backHref}
              aria-label={backLabel ?? "Back"}
              className="grid min-h-11 min-w-11 place-items-center rounded-control text-chrome-muted transition-colors duration-150 hover:bg-rail-control hover:text-chrome focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome"
            >
              <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          )}
          <BrandMark />
          {subtitle && <p className="hidden min-w-0 truncate border-l border-chrome/15 pl-4 text-xs font-medium text-chrome-muted sm:block">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {rightSlot}
          {showLanguage && <><div className="md:hidden"><LanguagePill compact /></div><div className="hidden md:block"><LanguagePill /></div></>}
          <div className="hidden sm:block"><Clock epoch={epoch} /></div>
          <time suppressHydrationWarning className="rounded-control border border-chrome/50 px-1.5 py-1 font-mono text-[11px] tabular-nums text-chrome whitespace-nowrap sm:hidden">{new Date(epoch).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
          <LoginMenu />
        </div>
      </div>
    </header>
  );
}
