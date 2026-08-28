"use client";
import { useEffect, useState } from "react";
import { formatClock } from "@/lib/window";

export function Clock({ epoch }: { epoch: number }) {
  const [now, setNow] = useState(epoch);
  useEffect(() => { const start = Date.now(); const timer = window.setInterval(() => setNow(epoch + Date.now() - start), 1000); return () => window.clearInterval(timer); }, [epoch]);
  return <time suppressHydrationWarning className="rounded-lg border border-chrome/50 px-3 py-2 font-mono text-sm tabular-nums text-chrome">{formatClock(now)}</time>;
}
