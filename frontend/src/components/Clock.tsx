"use client";
import { useEffect, useState } from "react";
export function Clock({ epoch }: { epoch: number }) {
  const [now, setNow] = useState(epoch);
  useEffect(() => { const start = Date.now(); const timer = window.setInterval(() => setNow(epoch + Date.now() - start), 1000); return () => window.clearInterval(timer); }, [epoch]);
  return <time className="rounded-lg border border-chrome/50 px-3 py-2 font-mono text-sm tabular-nums text-chrome">{new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>;
}
