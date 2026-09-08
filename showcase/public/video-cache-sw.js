const CACHE_NAME = "platform-10-video-v2";
// No build step wires this static file to showcase.ts's defaultVideoURL, so
// a hardcoded path here silently stops matching the moment the video file
// changes (found exactly that bug going from round 1 to round 2: this file
// still pointed at /platform-10-demo.mp4 while the app had already moved
// on). Tracked instead from whatever URL the page actually asks to warm,
// via the same postMessage the boot script already sends on every load.
let videoPath = null;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "warm-video" || typeof event.data.url !== "string") {
    return;
  }
  videoPath = new URL(event.data.url, self.location.origin).pathname;
  event.waitUntil(warmVideo(event.data.url, event.data.cacheName || CACHE_NAME));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname !== videoPath) {
    return;
  }

  const range = event.request.headers.get("range");
  if (range) {
    event.respondWith(serveRange(event.request));
    return;
  }

  event.respondWith(cacheFirst(event.request));
});

async function warmVideo(url, cacheName) {
  const absolute = new URL(url, self.location.origin).toString();
  const cache = await caches.open(cacheName);
  const cached = await cache.match(absolute);
  if (cached) {
    return cached;
  }

  const response = await fetch(absolute, { cache: "force-cache" });
  if (response.ok && response.type !== "opaque") {
    await cache.put(absolute, response.clone());
  }
  return response;
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request.url);
  if (cached) {
    void warmVideo(request.url, CACHE_NAME);
    return cached;
  }

  const response = await fetch(request);
  if (response.ok && response.type !== "opaque") {
    await cache.put(request.url, response.clone());
  }
  return response;
}

async function serveRange(request) {
  let response = await caches.match(request.url);
  if (!response) {
    response = await warmVideo(request.url, CACHE_NAME);
  }

  const buffer = await response.arrayBuffer();
  const size = buffer.byteLength;
  const contentType = response.headers.get("content-type") || "video/mp4";
  const range = request.headers.get("range") || "";
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!match) {
    return new Response(buffer, {
      status: 200,
      headers: {
        "Accept-Ranges": "bytes",
        "Content-Length": String(size),
        "Content-Type": contentType,
      },
    });
  }

  const start = Number.parseInt(match[1], 10);
  const requestedEnd = match[2] ? Number.parseInt(match[2], 10) : size - 1;
  const end = Math.min(requestedEnd, size - 1);
  const chunk = buffer.slice(start, end + 1);
  return new Response(chunk, {
    status: 206,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Type": contentType,
    },
  });
}
