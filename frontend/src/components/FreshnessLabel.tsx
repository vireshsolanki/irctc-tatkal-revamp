"use client";
import { useEffect, useState } from "react";
export function FreshnessLabel({ generatedAt }: { generatedAt: number }) {
  const [now, setNow] = useState(() => generatedAt);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [generatedAt]);
  const seconds = Math.max(0, Math.floor((now - generatedAt) / 1000));
  return <span className={`font-mono text-xs tabular-nums ${seconds > 30 ? "text-caution" : "text-muted"}`}>live · {seconds}s ago</span>;
}
