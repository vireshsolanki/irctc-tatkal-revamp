import { createHash, randomUUID } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest): Promise<Response> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return NextResponse.json({ message: "Authorization required" }, { status: 401 });
  }
  const bearerToken: string = authHeader;

  const backendBase = (process.env.NEXT_PUBLIC_API_BASE ?? "").replace(/\/+$/, "");
  if (!backendBase) {
    return NextResponse.json({ message: "NEXT_PUBLIC_API_BASE is not configured" }, { status: 500 });
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const mode = body?.mode === "drain" ? "drain" : "race";
  let requests = typeof body?.requests === "number" ? body.requests : 1000;
  requests = Math.max(1, Math.min(2000, Math.floor(requests)));
  if (mode === "drain") {
    requests = Math.min(requests, 400);
  }

  let concurrency = typeof body?.concurrency === "number" ? body.concurrency : 64;
  concurrency = Math.max(1, Math.min(128, Math.floor(concurrency)));

  const trainId = typeof body?.trainId === "string" ? body.trainId.trim() : "";
  const classCode = typeof body?.classCode === "string" ? body.classCode.trim() : "";
  const date = typeof body?.date === "string" ? body.date.trim() : "";
  const farePerPassenger = typeof body?.farePerPassenger === "number" ? body.farePerPassenger : -1;

  if (!trainId || !classCode || !date || farePerPassenger < 0 || isNaN(farePerPassenger)) {
    return NextResponse.json({ message: "Invalid trainId, classCode, date, or fare" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const runId = randomUUID();

  const stream = new ReadableStream({
    async start(controller) {
      function send(event: Record<string, unknown>) {
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }

      try {
        // 1. Top-up
        const adminKey = process.env.TATKAL_ADMIN_KEY;
        if (adminKey) {
          try {
            const walletRes = await fetch(`${backendBase}/api/wallet`, {
              headers: { Authorization: bearerToken },
              signal: AbortSignal.timeout(10_000),
            });
            if (walletRes.ok) {
              const walletData = (await walletRes.json().catch(() => null)) as { userId?: string } | null;
              const userId = walletData?.userId;
              if (userId) {
                const amountPaise = (Math.min(requests, 300) + concurrency) * farePerPassenger * 100;
                const topupId = `drill-${randomUUID()}`;
                const topupRes = await fetch(`${backendBase}/wallet/topups`, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${adminKey}`,
                  },
                  body: JSON.stringify({
                    user_id: userId,
                    amount_paise: amountPaise,
                    reference: topupId,
                    idempotency_key: topupId,
                  }),
                  signal: AbortSignal.timeout(10_000),
                });
                if (topupRes.ok) {
                  send({ type: "topup", ok: true, amountPaise });
                } else {
                  send({
                    type: "topup",
                    ok: false,
                    reason: "wallet not topped up — rejects may be wallet holds, not fast rejects",
                  });
                }
              } else {
                send({
                  type: "topup",
                  ok: false,
                  reason: "wallet not topped up — rejects may be wallet holds, not fast rejects",
                });
              }
            } else {
              send({
                type: "topup",
                ok: false,
                reason: "wallet not topped up — rejects may be wallet holds, not fast rejects",
              });
            }
          } catch {
            send({
              type: "topup",
              ok: false,
              reason: "wallet not topped up — rejects may be wallet holds, not fast rejects",
            });
          }
        } else {
          send({
            type: "topup",
            ok: false,
            reason: "wallet not topped up — rejects may be wallet holds, not fast rejects",
          });
        }

        const startedAt = Date.now();
        send({
          type: "start",
          requests,
          concurrency,
          shard: { trainId, classCode, date },
          startedAt,
        });

        const startTime = performance.now();
        const latencies: number[] = [];
        const berthCounts = new Map<string, number>();
        const sample: Array<{ pnr: string; coach: string; berth: number; ms: number }> = [];

        let nextIndex = 0;
        let consecutiveSoldOut = 0;
        let stopped = false;
        let sent = 0;
        let confirmed = 0;
        let soldOut = 0;
        let waitlisted = 0;
        let walletRejected = 0;
        let reArm = 0;
        let failed = 0;

        function computeStats() {
          const elapsedMs = Math.max(1, Math.round(performance.now() - startTime));
          if (latencies.length === 0) {
            return { p50: 0, p95: 0, max: 0, elapsedMs };
          }
          const sorted = [...latencies].sort((a, b) => a - b);
          const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 0;
          const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
          const max = sorted[sorted.length - 1] ?? 0;
          return { p50, p95, max, elapsedMs };
        }

        function emitProgress() {
          const stats = computeStats();
          send({
            type: "progress",
            sent,
            confirmed,
            soldOut,
            waitlisted,
            walletRejected,
            reArm,
            failed,
            ...stats,
          });
        }

        async function worker() {
          while (!stopped) {
            if (nextIndex >= requests) break;
            const i = nextIndex++;
            if (i >= requests) break;

            try {
              const armRes = await fetch(`${backendBase}/api/arm`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: bearerToken,
                },
                body: JSON.stringify({ trainId, classCode, date }),
                signal: AbortSignal.timeout(30_000),
              });

              if (armRes.status !== 201) {
                if (armRes.status === 401) {
                  reArm++;
                } else {
                  failed++;
                }
                continue;
              }

              const armData = (await armRes.json()) as { token: string; beacon: string };
              const idempotencyKey = `drill-${runId}-${i}`;
              const proof = createHash("sha256")
                .update(`${armData.beacon}\0${armData.token}\0${idempotencyKey}`)
                .digest("hex");

              const bookStart = performance.now();
              const bookRes = await fetch(`${backendBase}/api/book`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: bearerToken,
                },
                body: JSON.stringify({
                  trainId,
                  classCode,
                  date,
                  passengers: [{ id: `racer-${i}`, name: `Racer ${i}`, age: 30, type: "Adult" }],
                  paymentMethodId: "railwallet-primary",
                  farePerPassenger,
                  token: armData.token,
                  proof,
                  idempotencyKey,
                  autoWaitlist: false,
                }),
                signal: AbortSignal.timeout(30_000),
              });

              const bookMs = Math.round(performance.now() - bookStart);
              latencies.push(bookMs);

              if (bookRes.status === 201) {
                confirmed++;
                consecutiveSoldOut = 0;
                const bookData = (await bookRes.json().catch(() => null)) as {
                  pnr?: string;
                  coach?: string;
                  berth?: number;
                } | null;
                if (bookData?.coach && typeof bookData.berth === "number") {
                  const key = `${bookData.coach}#${bookData.berth}`;
                  berthCounts.set(key, (berthCounts.get(key) ?? 0) + 1);
                  if (sample.length < 12) {
                    sample.push({
                      pnr: bookData.pnr ?? "",
                      coach: bookData.coach,
                      berth: bookData.berth,
                      ms: bookMs,
                    });
                  }
                }
              } else if (bookRes.status === 202) {
                waitlisted++;
                consecutiveSoldOut = 0;
              } else if (bookRes.status === 409) {
                const errBody = await bookRes.text().catch(() => "");
                const errLower = errBody.toLowerCase();
                if (errLower.includes("taken at confirm time") || errLower.includes("sold")) {
                  soldOut++;
                  consecutiveSoldOut++;
                  if (mode === "drain" && consecutiveSoldOut >= 25) {
                    stopped = true;
                  }
                } else if (
                  errLower.includes("funds") ||
                  errLower.includes("railwaycoins") ||
                  errLower.includes("wallet")
                ) {
                  walletRejected++;
                } else {
                  failed++;
                }
              } else if (bookRes.status === 401) {
                reArm++;
              } else {
                failed++;
              }
            } catch {
              failed++;
            } finally {
              sent++;
              if (sent % 25 === 0) {
                emitProgress();
              }
            }
          }
        }

        const workerCount = Math.min(concurrency, requests);
        const workers = Array.from({ length: workerCount }, () => worker());
        await Promise.all(workers);

        const duplicates: Array<{ key: string; count: number }> = [];
        let duplicateBerths = 0;
        for (const [key, count] of berthCounts.entries()) {
          if (count > 1) {
            duplicates.push({ key, count });
            duplicateBerths += count - 1;
          }
        }

        let serverOversells: number | null = null;
        let invariantOk: boolean | null = null;
        let serverRequests: number | null = null;
        let serverRejects: number | null = null;

        try {
          const dashRes = await fetch(`${backendBase}/api/ops/dashboard`, {
            headers: { Authorization: bearerToken },
            signal: AbortSignal.timeout(10_000),
          });
          if (dashRes.ok) {
            const dashData = (await dashRes.json().catch(() => null)) as {
              metrics?: {
                overall?: {
                  oversells?: number;
                  requests?: number;
                  rejects?: number;
                };
                invariantOk?: boolean;
              };
              invariantOk?: boolean;
            } | null;
            serverOversells = dashData?.metrics?.overall?.oversells ?? null;
            invariantOk = dashData?.metrics?.invariantOk ?? dashData?.invariantOk ?? null;
            serverRequests = dashData?.metrics?.overall?.requests ?? null;
            serverRejects = dashData?.metrics?.overall?.rejects ?? null;
          }
        } catch {
          // null on failure, don't crash
        }

        const stats = computeStats();
        const throughputRps = stats.elapsedMs > 0 ? Number((sent / (stats.elapsedMs / 1000)).toFixed(1)) : 0;

        send({
          type: "done",
          sent,
          confirmed,
          soldOut,
          waitlisted,
          walletRejected,
          reArm,
          failed,
          ...stats,
          throughputRps,
          duplicateBerths,
          duplicates,
          serverOversells,
          invariantOk,
          serverRequests,
          serverRejects,
          sample,
        });
      } catch (err) {
        send({
          type: "error",
          message: err instanceof Error ? err.message : "Fatal error during race drill",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
