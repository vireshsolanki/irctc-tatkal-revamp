import { describe, expect, it } from "vitest";
import { readUIMessageStream, type UIMessageChunk } from "ai";
import { handleChat } from "./route";
import { RateLimiter } from "@/agent/rate-limit";
import { MemorySessionStore } from "@/agent/session-store";
import type { PlannerUIMessage } from "@/agent/stream-parts";

function chatRequest(body: unknown): Request {
  return new Request("http://localhost/api/agent/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function userMessage(text: string): PlannerUIMessage {
  return { id: "u1", role: "user", parts: [{ type: "text", text, state: "done" }] };
}

async function finalMessageFromResponse(res: Response): Promise<PlannerUIMessage | undefined> {
  const stream = res.body as unknown as ReadableStream<Uint8Array>;
  const decoder = new TextDecoder();
  const reader = stream.getReader();
  const events: Array<{ type: string; [key: string]: unknown }> = [];
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      const payload = line.slice("data: ".length);
      if (payload === "[DONE]") continue;
      events.push(JSON.parse(payload));
    }
  }

  const chunkStream = new ReadableStream<UIMessageChunk>({
    start(controller) {
      for (const event of events) controller.enqueue(event as unknown as UIMessageChunk);
      controller.close();
    },
  });

  let final: PlannerUIMessage | undefined;
  for await (const message of readUIMessageStream<PlannerUIMessage>({ stream: chunkStream })) {
    final = message;
  }
  return final;
}

describe("POST /api/agent/chat", () => {
  it("returns 404 when the session does not exist", async () => {
    const sessionStore = new MemorySessionStore();
    const res = await handleChat(
      chatRequest({ sessionId: "missing", language: "en", messages: [userMessage("hi")] }),
      { sessionStore, env: { SARVAM_API_KEY: "test-key" } },
    );
    expect(res.status).toBe(404);
  });

  it("returns 503 when disabled and 503 when no key outside mock mode", async () => {
    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("en");

    const disabledRes = await handleChat(
      chatRequest({ sessionId: session.id, language: "en", messages: [userMessage("hi")] }),
      { sessionStore, env: { AGENT_DISABLED: "1", SARVAM_API_KEY: "test-key" } },
    );
    expect(disabledRes.status).toBe(503);

    const noKeyRes = await handleChat(
      chatRequest({ sessionId: session.id, language: "en", messages: [userMessage("hi")] }),
      { sessionStore, env: {} },
    );
    expect(noKeyRes.status).toBe(503);
  });

  it("streams fixture parts in mock mode without a key", async () => {
    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("hi");

    const res = await handleChat(
      chatRequest({ sessionId: session.id, language: "hi", messages: [userMessage("Mumbai jaana hai")] }),
      { sessionStore, env: { AGENT_MOCK: "1" } },
    );

    expect(res.status).toBe(200);
    const message = await finalMessageFromResponse(res);
    const slotsPart = message?.parts.find((p) => p.type === "data-slots");
    expect(slotsPart).toBeDefined();
    expect((slotsPart as { data: { missing: string[] } }).data.missing).toEqual(["from", "classCode"]);
    const toolParts = message?.parts.filter((p) => p.type.startsWith("tool-")) ?? [];
    expect(toolParts).toHaveLength(0);
  });

  it("returns 429 with Retry-After once the session's rate limit is exhausted", async () => {
    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("en");
    const sessionLimiter = new RateLimiter({ capacity: 1, windowMs: 10 * 60 * 1000 });
    sessionLimiter.allow(session.id); // consume the only token

    const res = await handleChat(
      chatRequest({ sessionId: session.id, language: "en", messages: [userMessage("hi")] }),
      { sessionStore, sessionLimiter, env: { SARVAM_API_KEY: "test-key" } },
    );

    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    const body = await res.json();
    expect(body.retryAfter).toBeGreaterThan(0);
  });
});
