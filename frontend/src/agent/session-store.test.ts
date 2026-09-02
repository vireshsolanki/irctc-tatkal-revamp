import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { JsonlSessionStore, MemorySessionStore, type TurnRecord } from "./session-store";
import type { Slots } from "./schemas";

describe("session-store - MemorySessionStore and JsonlSessionStore", () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "session-store-test-"));
  });

  afterAll(async () => {
    if (tempDir && fs.existsSync(tempDir)) {
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    }
  });

  const dummyTurn: TurnRecord = {
    turnId: "turn_1",
    at: Date.now(),
    role: "user",
    text: "Delhi to Mumbai kal sleeper",
  };

  const dummySlots: Slots = {
    date: {
      iso: "2026-09-04",
      label: "Tomorrow · Fri 4 Sep",
      locked: true,
    },
    passengers: 1,
    quota: "TQ",
    missing: [],
  };

  it("MemorySessionStore creates, appends turns, and updates slots", async () => {
    const store = new MemorySessionStore();
    const session = await store.create("hi");

    expect(session.id).toMatch(/^sess_[0-9a-f]{12}$/);
    expect(session.language).toBe("hi");
    expect(session.turns).toEqual([]);

    await store.appendTurn(session.id, dummyTurn);
    await store.updateSlots(session.id, dummySlots);

    const fetched = await store.get(session.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.id).toBe(session.id);
    expect(fetched?.turns).toHaveLength(1);
    expect(fetched?.turns[0].text).toBe(dummyTurn.text);
    expect(fetched?.slots?.quota).toBe("TQ");

    const nonExistent = await store.get("sess_nonexistent");
    expect(nonExistent).toBeNull();
  });

  it("JsonlSessionStore persists to disk, replays lines, and generates crypto ids", async () => {
    const store = new JsonlSessionStore(tempDir);
    const session = await store.create("en");

    expect(session.id).toMatch(/^sess_[0-9a-f]{12}$/);
    expect(session.language).toBe("en");

    // File exists on disk
    const filePath = path.join(tempDir, `${session.id}.jsonl`);
    expect(fs.existsSync(filePath)).toBe(true);

    // Append turn
    await store.appendTurn(session.id, dummyTurn);
    // Update slots
    await store.updateSlots(session.id, dummySlots);

    // Read back via new store instance pointing to same directory
    const storeReplay = new JsonlSessionStore(tempDir);
    const replayed = await storeReplay.get(session.id);

    expect(replayed).not.toBeNull();
    expect(replayed?.id).toBe(session.id);
    expect(replayed?.language).toBe("en");
    expect(replayed?.turns).toHaveLength(1);
    expect(replayed?.turns[0].turnId).toBe("turn_1");
    expect(replayed?.slots?.date.iso).toBe("2026-09-04");

    const nonExistent = await store.get("sess_notfound00");
    expect(nonExistent).toBeNull();
  });
});
