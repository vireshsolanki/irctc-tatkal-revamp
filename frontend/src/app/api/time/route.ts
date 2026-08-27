import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const now = new URL(request.url).searchParams.get("now");
  const epoch = now ? new Date(now).getTime() : Date.now();
  return NextResponse.json({ epoch: Number.isNaN(epoch) ? Date.now() : epoch });
}
