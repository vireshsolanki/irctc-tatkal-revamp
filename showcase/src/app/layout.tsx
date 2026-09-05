import Script from "next/script";
import type { Metadata } from "next";
import { defaultVideoCacheName, defaultVideoURL } from "@/lib/showcase";
import "./globals.css";

export const metadata: Metadata = {
  title: "Platform 10 · Tatkal, without the scramble",
  description: "A deterministic Tatkal showcase covering the product story, system model, engineering report, and demo film.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const videoURL = process.env.NEXT_PUBLIC_DEMO_VIDEO_URL || defaultVideoURL;
  const bootScript = `
    (() => {
      const src = ${JSON.stringify(videoURL)};
      const cacheName = ${JSON.stringify(defaultVideoCacheName)};
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const saveData = Boolean(connection && connection.saveData);
      const addLink = (rel, priority) => {
        if (document.head.querySelector('link[data-platform-video="' + rel + '"]')) return;
        const link = document.createElement("link");
        link.rel = rel;
        link.as = "video";
        link.href = src;
        link.setAttribute("data-platform-video", rel);
        if (priority && "fetchPriority" in link) link.fetchPriority = priority;
        document.head.appendChild(link);
      };
      if (tab === "video") addLink("preload", "high");
      else addLink("prefetch", "low");

      if ("Worker" in window && !saveData) {
        try {
          const worker = new Worker("/video-warm-worker.js");
          worker.postMessage({ type: "warm-video", url: src });
          window.setTimeout(() => worker.terminate(), 15000);
        } catch {}
      }

      if ("serviceWorker" in navigator && window.isSecureContext) {
        navigator.serviceWorker.register("/video-cache-sw.js").then((registration) => {
          if (saveData || !navigator.serviceWorker.controller) return;
          const worker = registration.active || navigator.serviceWorker.controller;
          worker && worker.postMessage({ type: "warm-video", url: src, cacheName });
        }).catch(() => {});
      }
    })();
  `;

  return <html lang="en">
    <head>
      <Script id="platform-video-boot" strategy="beforeInteractive">{bootScript}</Script>
    </head>
    <body>{children}</body>
  </html>;
}
