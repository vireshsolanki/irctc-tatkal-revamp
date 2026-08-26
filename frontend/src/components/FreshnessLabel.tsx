"use client";
import { useEffect, useState } from "react";
export function FreshnessLabel({ generatedAt }: { generatedAt: number }) {
  const [, setTick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setTick((tick) => tick + 1), 1000); return () => window.clearInterval(timer); }, []);
  const seconds = Math.max(0, Math.floor((Date.now() - generatedAt) / 1000));
  return <span className={`font-mono text-xs ${seconds > 30 ? "text-caution" : "text-muted"}`}>live · {seconds}s ago</span>;
}
