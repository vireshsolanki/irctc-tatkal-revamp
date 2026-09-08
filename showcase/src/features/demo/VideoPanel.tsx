"use client";

import { Clapperboard, ExternalLink, Play } from "lucide-react";
import type { VideoConfig } from "@/types/showcase";

type Media = { type: "native"; src: string } | { type: "embed"; src: string } | { type: "invalid" } | { type: "none" };

export function resolveVideo(url?: string): Media {
  if (!url) return { type: "none" };
  if (url.startsWith("/")) return /\.(mp4|webm)(?:$|\?)/i.test(url) ? { type: "native", src: url } : { type: "invalid" };
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return { type: "invalid" };
    if (/\.(mp4|webm)(?:$|\?)/i.test(url)) return { type: "native", src: url };

    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id ? { type: "embed", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` } : { type: "invalid" };
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = parsed.searchParams.get("v") ?? parsed.pathname.split("/").filter(Boolean).at(-1);
      return id ? { type: "embed", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` } : { type: "invalid" };
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const id = parsed.pathname.split("/").filter(Boolean).at(-1);
      return id && /^\d+$/.test(id) ? { type: "embed", src: `https://player.vimeo.com/video/${id}` } : { type: "invalid" };
    }
    if (host === "loom.com") {
      const parts = parsed.pathname.split("/").filter(Boolean);
      const id = parts.at(-1);
      return id ? { type: "embed", src: `https://www.loom.com/embed/${encodeURIComponent(id)}` } : { type: "invalid" };
    }
    return { type: "invalid" };
  } catch {
    return { type: "invalid" };
  }
}

export function VideoPanel({ config }: { config: VideoConfig }) {
  const media = resolveVideo(config.url);
  return (
    <section className="video-card" aria-labelledby="video-title">
      <div className="section-heading compact-heading">
        <div>
          <span className="eyebrow"><Clapperboard aria-hidden="true" size={16} /> Backend walkthrough</span>
          <h2 id="video-title">See the real implementation story</h2>
        </div>
        <span className="evidence-badge evidence-implemented">Recorded evidence</span>
      </div>
      <div className="video-frame" data-video-state={media.type}>
        {/* preload="metadata": the element itself stays lazy (duration/first-frame only,
            not the full ~80MB) even though this panel only mounts on the video tab a
            visitor chose to open. The full file is warmed into the Cache API in the
            background by the boot script in layout.tsx (video-warm-worker.js /
            video-cache-sw.js), so by the time someone presses play it is typically
            already local — lazy element, proactive cache, not a contradiction. */}
        {media.type === "native" && <video controls preload="metadata" playsInline poster={config.posterUrl} aria-label="Platform 10 backend walkthrough"><source src={media.src} /></video>}
        {media.type === "embed" && <iframe src={media.src} title="Platform 10 backend walkthrough" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />}
        {(media.type === "none" || media.type === "invalid") && (
          <div className="video-placeholder">
            <div className="video-play" aria-hidden="true"><Play size={24} fill="currentColor" /></div>
            <p className="placeholder-kicker">Video slot ready</p>
            <strong>{media.type === "invalid" ? "This video URL is not on the safe embed list" : "Add the backend demo when it is ready"}</strong>
            <span>{media.type === "invalid" ? "Use an HTTPS MP4/WebM or a YouTube, Vimeo, or Loom link." : "Configure NEXT_PUBLIC_DEMO_VIDEO_URL. The showcase is complete without it."}</span>
          </div>
        )}
      </div>
      <div className="video-footer">
        <p>The recording may show backend behavior. Every interaction below remains a local simulation.</p>
        {config.repositoryUrl && <a href={config.repositoryUrl} target="_blank" rel="noreferrer">View repository <ExternalLink aria-hidden="true" size={14} /></a>}
      </div>
    </section>
  );
}
