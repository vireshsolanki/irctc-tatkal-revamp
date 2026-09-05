import { describe, expect, it } from "vitest";
import { resolveVideo } from "@/features/demo/VideoPanel";

describe("video allowlist", () => {
  it("uses a polished empty state without configuration", () => {
    expect(resolveVideo()).toEqual({ type: "none" });
  });

  it.each([
    ["/platform-10-demo.mp4", "native", "/platform-10-demo.mp4"],
    ["https://cdn.example.com/demo.mp4", "native", "https://cdn.example.com/demo.mp4"],
    ["https://cdn.example.com/demo.webm?version=2", "native", "https://cdn.example.com/demo.webm?version=2"],
    ["https://youtu.be/dQw4w9WgXcQ", "embed", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "embed", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://vimeo.com/123456", "embed", "https://player.vimeo.com/video/123456"],
    ["https://www.loom.com/share/abc123", "embed", "https://www.loom.com/embed/abc123"],
  ])("resolves %s to an allowlisted %s source", (url, type, src) => {
    expect(resolveVideo(url)).toEqual({ type, src });
  });

  it.each(["http://example.com/demo.mp4", "https://example.com/page", "not a url"])("rejects unsupported source %s", (url) => {
    expect(resolveVideo(url)).toEqual({ type: "invalid" });
  });
});
