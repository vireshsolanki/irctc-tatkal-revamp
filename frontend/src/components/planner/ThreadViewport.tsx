"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "@/i18n/use-t";
import { pill } from "@/lib/motion";
import { useEnter } from "@/lib/use-enter";

export interface ThreadViewportProps {
  children: ReactNode;
  followKey: string | number;
}

function JumpPill({ onClick }: { onClick: () => void }) {
  const t = useT();
  const enter = useEnter(pill);

  return (
    <motion.button
      {...enter}
      exit="exit"
      type="button"
      onClick={onClick}
      className="pointer-events-auto z-10 inline-flex min-h-11 items-center gap-2 rounded-full border border-hairline bg-surface px-4 text-sm font-medium text-ink shadow-level-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron"
    >
      <ArrowDown size={16} strokeWidth={1.75} aria-hidden="true" />
      {t("planner.jumpToLatest")}
    </motion.button>
  );
}

export function ThreadViewport({ children, followKey }: ThreadViewportProps) {
  const t = useT();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stuckRef = useRef(true);
  const mountedRef = useRef(false);
  const [showJump, setShowJump] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    const element = scrollerRef.current;
    if (!element) return;

    if (!mountedRef.current) {
      element.scrollTo({ top: element.scrollHeight, behavior: "auto" });
      mountedRef.current = true;
      return;
    }

    if (stuckRef.current) {
      element.scrollTo({ top: element.scrollHeight, behavior: reduced ? "auto" : "smooth" });
    } else {
      setShowJump(true);
    }
  }, [followKey, reduced]);

  function handleScroll() {
    const element = scrollerRef.current;
    if (!element) return;
    const stuck = element.scrollHeight - element.scrollTop - element.clientHeight < 96;
    stuckRef.current = stuck;
    if (stuck) setShowJump(false);
  }

  function jump() {
    const element = scrollerRef.current;
    if (!element) return;
    stuckRef.current = true;
    setShowJump(false);
    element.scrollTo({ top: element.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  }

  return (
    <div
      ref={scrollerRef}
      role="log"
      aria-label={t("planner.threadLabel")}
      onScroll={handleScroll}
      className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain pt-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div className="mx-auto w-full">{children}</div>
      <AnimatePresence>
        {showJump && (
          <div className="sticky bottom-3 flex justify-center pointer-events-none">
            <JumpPill onClick={jump} />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
