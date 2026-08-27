import { NextResponse } from "next/server";
import { opsFragmentation } from "@/fixtures/ops";
import type { ApiError, FragmentationResponse } from "@/lib/contract";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const latency = Math.min(Number(params.get("latency") ?? 0), 5000);
  if (latency > 0) await new Promise((resolve) => setTimeout(resolve, latency));
  if (params.get("fail") === "1") return NextResponse.json<ApiError>({ message: "The ops feed could not be loaded.", recovery: "Try again when your connection is ready." }, { status: 503 });
  // train/class/date are accepted (see fetchFragmentation) but unknown/mismatched values are ignored —
  // this route always serves the one illustrative fragmentation map.
  return NextResponse.json<FragmentationResponse>({ ...opsFragmentation, generatedAt: Date.now() });
}
