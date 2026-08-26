import { NextResponse } from "next/server";
import type { ApiError, WaitlistEntry, WaitlistResponse, WaitlistStatus } from "@/lib/contract";

const DEFAULT_TRAIN = "20686";
const DEFAULT_CLASS = "SL";
const DEFAULT_DATE = "2026-08-27";

// Fixed epoch ms — the Tatkal booking window on the morning of 2026-08-26 (IST = UTC+5:30),
// the day before the default 2026-08-27 journey. Deterministic: never Date.now().
const REQUESTED_AT = [
  Date.UTC(2026, 7, 26, 3, 32, 0), // 09:02 IST
  Date.UTC(2026, 7, 26, 3, 37, 0), // 09:07 IST
  Date.UTC(2026, 7, 26, 3, 45, 0), // 09:15 IST
  Date.UTC(2026, 7, 26, 3, 52, 0), // 09:22 IST
  Date.UTC(2026, 7, 26, 4, 1, 0), // 09:31 IST
  Date.UTC(2026, 7, 26, 4, 10, 0), // 09:40 IST
];

const LAST_UPDATED_AT = [
  Date.UTC(2026, 7, 26, 3, 34, 0),
  Date.UTC(2026, 7, 26, 3, 40, 0),
  Date.UTC(2026, 7, 26, 3, 50, 0),
  Date.UTC(2026, 7, 26, 3, 58, 0),
  Date.UTC(2026, 7, 26, 4, 6, 0),
  Date.UTC(2026, 7, 26, 4, 16, 0),
];

const STATUSES: WaitlistStatus[] = ["waitlisted", "waitlisted", "waitlisted", "waitlisted", "pending_payment", "chart_frozen"];
const PNR_BY_POSITION: Record<number, string> = { 5: "WL0000000007", 6: "WL0000000001" };

function mockEntries(): WaitlistEntry[] {
  return STATUSES.map((status, index) => {
    const position = index + 1;
    return {
      pnr: PNR_BY_POSITION[position],
      position,
      status,
      from: "YPR",
      to: "ST",
      amountRupees: 680,
      requestedAt: REQUESTED_AT[index],
      lastUpdatedAt: LAST_UPDATED_AT[index],
    };
  });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const latency = Math.min(Number(params.get("latency") ?? 0), 5000);
  if (latency > 0) await new Promise((resolve) => setTimeout(resolve, latency));
  if (params.get("fail") === "1") {
    return NextResponse.json<ApiError>({ message: "The waitlist could not be loaded.", recovery: "Try again when your connection is ready." }, { status: 503 });
  }
  const trainId = params.get("train") ?? DEFAULT_TRAIN;
  const classCode = params.get("class") ?? DEFAULT_CLASS;
  const date = params.get("date") ?? DEFAULT_DATE;
  const entries = params.get("state") === "empty" ? [] : mockEntries();
  return NextResponse.json<WaitlistResponse>({ trainId, classCode, date, entries, generatedAt: Date.now() });
}
