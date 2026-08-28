"use client";

import { ArrowRight, Film, Layers3, TimerReset } from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { VideoPanel } from "@/features/demo/VideoPanel";
import type { VideoConfig } from "@/types/showcase";

export function VideoExperience({ config, onOpenDemo }: { config: VideoConfig; onOpenDemo: () => void }) {
  return <div className="video-page" data-testid="video-page">
    <section className="video-page-hero">
      <div><span className="eyebrow"><Film aria-hidden="true" size={16} /> Demo film</span><h1>See the implementation story in motion.</h1><p>The film has its own space so the product journey stays focused. Use it for the engineering walkthrough, then explore every branch interactively.</p></div>
      <button className="button button-secondary" onClick={onOpenDemo}>Open interactive demo <ArrowRight aria-hidden="true" size={17} /></button>
    </section>
    <VideoPanel config={config} />
    <section className="watch-for" data-tour="film" aria-labelledby="watch-title"><div className="thinking-section-head"><div><span className="eyebrow">Evaluator guide</span><h2 id="watch-title">Three things to watch for</h2></div></div><div><article><TimerReset aria-hidden="true" size={20} /><span>01</span><h3>Work leaves the 10:00 window</h3><p>Preparation happens before the window opens, not while the clock is running.</p></article><article><Layers3 aria-hidden="true" size={20} /><span>02</span><h3>Allocation and settlement separate</h3><p>The seat decision is protected from slow payment behavior.</p></article><article><Film aria-hidden="true" size={20} /><span>03</span><h3>Failure remains legible</h3><p>Queue pressure, declines and misses have explicit recovery paths.</p></article></div></section>
    <div className="film-boundary"><EvidenceBadge status="implemented" /><div><strong>The recording can demonstrate repository behavior.</strong><p>The interactive showcase remains a deterministic presentation of the product and system states.</p></div></div>
  </div>;
}
