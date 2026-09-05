import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Language, SessionContext, Slots } from "./schemas";

export interface TurnRecord {
  turnId: string;
  at: number;
  role: "user" | "assistant" | "system";
  text: string;
  slots?: Slots;
  toolCalls?: {
    name: string;
    ms: number;
    status: "ok" | "error" | "cached";
  }[];
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
  ms?: number;
  counters?: {
    groundingRejections?: number;
    fallbacks?: number;
  };
}

export interface SessionRecord {
  id: string;
  language: Language;
  createdAt: number;
  slots?: Slots;
  context?: SessionContext;
  turns: TurnRecord[];
}

export interface SessionStore {
  create(language: Language): Promise<SessionRecord>;
  get(id: string): Promise<SessionRecord | null>;
  appendTurn(id: string, turn: TurnRecord): Promise<void>;
  updateSlots(id: string, slots: Slots): Promise<void>;
  updateContext(id: string, context: SessionContext): Promise<void>;
  list(): Promise<SessionRecord[]>;
}

function generateSessionId(): string {
  return "sess_" + randomBytes(6).toString("hex");
}

export class MemorySessionStore implements SessionStore {
  private sessions = new Map<string, SessionRecord>();

  async create(language: Language): Promise<SessionRecord> {
    const id = generateSessionId();
    const record: SessionRecord = {
      id,
      language,
      createdAt: Date.now(),
      turns: [],
    };
    this.sessions.set(id, record);
    return { ...record, turns: [...record.turns] };
  }

  async get(id: string): Promise<SessionRecord | null> {
    const s = this.sessions.get(id);
    if (!s) return null;
    return { ...s, turns: [...s.turns] };
  }

  async appendTurn(id: string, turn: TurnRecord): Promise<void> {
    const s = this.sessions.get(id);
    if (!s) throw new Error(`Session ${id} not found`);
    s.turns.push(turn);
  }

  async updateSlots(id: string, slots: Slots): Promise<void> {
    const s = this.sessions.get(id);
    if (!s) throw new Error(`Session ${id} not found`);
    s.slots = slots;
  }

  async updateContext(id: string, context: SessionContext): Promise<void> {
    const s = this.sessions.get(id);
    if (!s) throw new Error(`Session ${id} not found`);
    s.context = context;
  }

  async list(): Promise<SessionRecord[]> {
    return Array.from(this.sessions.values()).map((s) => ({
      ...s,
      turns: [...s.turns],
    }));
  }
}

export class JsonlSessionStore implements SessionStore {
  constructor(private dir: string) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  private getFilePath(id: string): string {
    return path.join(this.dir, `${id}.jsonl`);
  }

  async create(language: Language): Promise<SessionRecord> {
    const id = generateSessionId();
    const createdAt = Date.now();
    const record: SessionRecord = {
      id,
      language,
      createdAt,
      turns: [],
    };

    if (!fs.existsSync(this.dir)) {
      await fs.promises.mkdir(this.dir, { recursive: true });
    }

    const filePath = this.getFilePath(id);
    const line = JSON.stringify({ id, language, createdAt }) + "\n";
    await fs.promises.writeFile(filePath, line, "utf-8");

    return record;
  }

  async get(id: string): Promise<SessionRecord | null> {
    const filePath = this.getFilePath(id);
    if (!fs.existsSync(filePath)) {
      return null;
    }

    const content = await fs.promises.readFile(filePath, "utf-8");
    const lines = content
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return null;
    }

    const first = JSON.parse(lines[0]);
    const session: SessionRecord = {
      id: first.id ?? id,
      language: first.language,
      createdAt: first.createdAt,
      slots: first.slots,
      context: first.context,
      turns: [],
    };

    for (let i = 1; i < lines.length; i++) {
      const parsed = JSON.parse(lines[i]);
      if (parsed.type === "turn" || parsed.turn) {
        session.turns.push(parsed.turn ?? parsed);
      } else if (parsed.type === "slots" || parsed.slots) {
        session.slots = parsed.slots ?? parsed;
      } else if (parsed.type === "context" || parsed.context) {
        session.context = parsed.context ?? parsed;
      }
    }

    return session;
  }

  async appendTurn(id: string, turn: TurnRecord): Promise<void> {
    const filePath = this.getFilePath(id);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Session ${id} not found`);
    }
    const line = JSON.stringify({ type: "turn", turn }) + "\n";
    await fs.promises.appendFile(filePath, line, "utf-8");
  }

  async updateSlots(id: string, slots: Slots): Promise<void> {
    const filePath = this.getFilePath(id);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Session ${id} not found`);
    }
    const line = JSON.stringify({ type: "slots", slots }) + "\n";
    await fs.promises.appendFile(filePath, line, "utf-8");
  }

  async updateContext(id: string, context: SessionContext): Promise<void> {
    const filePath = this.getFilePath(id);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Session ${id} not found`);
    }
    const line = JSON.stringify({ type: "context", context }) + "\n";
    await fs.promises.appendFile(filePath, line, "utf-8");
  }

  async list(): Promise<SessionRecord[]> {
    if (!fs.existsSync(this.dir)) {
      return [];
    }
    const files = await fs.promises.readdir(this.dir);
    const sessions: SessionRecord[] = [];
    for (const file of files) {
      if (!file.endsWith(".jsonl")) continue;
      const id = file.slice(0, -".jsonl".length);
      const session = await this.get(id);
      if (session) {
        sessions.push(session);
      }
    }
    return sessions;
  }
}
