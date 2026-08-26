import { NextResponse } from "next/server";
import { opsDashboard } from "@/fixtures/ops";
import type { ApiError, OpsDashboard } from "@/lib/contract";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const latency = Math.min(Number(params.get("latency") ?? 0), 5000);
  if (latency > 0) await new Promise((resolve) => setTimeout(resolve, latency));
  if (params.get("fail") === "1") return NextResponse.json<ApiError>({ message: "The ops feed could not be loaded.", recovery: "Try again when your connection is ready." }, { status: 503 });
  return NextResponse.json<OpsDashboard>({ ...opsDashboard, generatedAt: Date.now() });
}
