import { NextResponse } from "next/server";
import { trains } from "@/fixtures/trains";
import { stationCode } from "@/lib/contract";
import type { ApiError, Train, TrainsResponse } from "@/lib/contract";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const latency = Math.min(Number(params.get("latency") ?? 0), 5000);
  if (latency > 0) await new Promise((resolve) => setTimeout(resolve, latency));
  if (params.get("fail") === "1") return NextResponse.json<ApiError>({ message: "Availability could not be loaded.", recovery: "Try again when your connection is ready." }, { status: 503 });
  const matches = (train: Train, which: "from" | "to", query: string | null) => {
    if (!query) return true;
    const term = query.toUpperCase();
    const name = which === "from" ? train.from : train.to;
    return name.startsWith(term) || stationCode(train, which).startsWith(term);
  };
  const from = params.get("from");
  const to = params.get("to");
  const filtered = from || to ? trains.filter((train) => matches(train, "from", from) && matches(train, "to", to)) : trains;
  return NextResponse.json<TrainsResponse>({ trains: filtered, generatedAt: Date.now() });
}
