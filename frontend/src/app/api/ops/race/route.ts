import http from "node:http";
import https from "node:https";
import { createHash, randomUUID } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 1024, maxFreeSockets: 256 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 1024, maxFreeSockets: 256 });

const EDGES = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, null] as const;

function makeRequest(
  urlStr: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  } = {},
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    try {
      const parsed = new URL(urlStr);
      const isHttps = parsed.protocol === "https:";
      const transport = isHttps ? https : http;
      const agent = isHttps ? httpsAgent : httpAgent;

      const headers: Record<string, string> = { ...(options.headers ?? {}) };
      if (options.body) {
        headers["Content-Length"] = Buffer.byteLength(options.body).toString();
      }

      const req = transport.request(
        {
          protocol: parsed.protocol,
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: options.method ?? "GET",
          headers,
          agent,
          timeout: options.timeoutMs ?? 30000,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          });
          res.on("end", () => {
            resolve({
              status: res.statusCode ?? 0,
              body: Buffer.concat(chunks).toString("utf-8"),
            });
          });
        },
      );

      req.on("timeout", () => {
        req.destroy(new Error("Request timed out"));
      });

      req.on("error", (err) => {
        reject(err);
      });

      if (options.body) {
        req.write(options.body);
      }
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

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
  requests = Math.max(1, Math.min(20000, Math.floor(requests)));
  if (mode === "drain") {
    requests = Math.min(requests, 400);
  }

  let targetRps = typeof body?.targetRps === "number" ? body.targetRps : 1000;
  targetRps = Math.max(10, Math.min(2000, Math.floor(targetRps)));

  let maxInFlight = typeof body?.maxInFlight === "number" ? body.maxInFlight : 512;
  maxInFlight = Math.max(1, Math.min(1024, Math.floor(maxInFlight)));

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
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          // stream might be closed by client abort
        }
      }

      let stopped = false;
      if (req.signal) {
        req.signal.addEventListener("abort", () => {
          stopped = true;
        });
      }

      try {
        // 1. Top-up phase
        const adminKey = process.env.TATKAL_ADMIN_KEY;
        if (adminKey) {
          try {
            const walletRes = await makeRequest(`${backendBase}/api/wallet`, {
              headers: { Authorization: bearerToken },
              timeoutMs: 10000,
            });
            if (walletRes.status === 200) {
              const walletData = JSON.parse(walletRes.body) as { userId?: string };
              const userId = walletData?.userId;
              if (userId) {
                const amountPaise = (requests + maxInFlight) * farePerPassenger * 100;
                const topupId = `drill-${randomUUID()}`;
                const topupRes = await makeRequest(`${backendBase}/wallet/topups`, {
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
                  timeoutMs: 10000,
                });
                if (topupRes.status >= 200 && topupRes.status < 300) {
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

        // 2. Pre-arm phase
        const neededTokens = Math.ceil(requests / 4);
        const armedTokens: Array<{ token: string; beacon: string }> = [];
        const armStart = performance.now();

        let armIndex = 0;
        async function armWorker() {
          while (!stopped && armedTokens.length < neededTokens && armIndex < neededTokens * 2) {
            armIndex++;
            try {
              const armRes = await makeRequest(`${backendBase}/api/arm`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: bearerToken,
                },
                body: JSON.stringify({ trainId, classCode, date }),
                timeoutMs: 30000,
              });
              if (armRes.status === 201) {
                const armData = JSON.parse(armRes.body) as { token: string; beacon: string };
                if (armData.token && armData.beacon) {
                  armedTokens.push({ token: armData.token, beacon: armData.beacon });
                }
              }
            } catch {
              // retry on error
            }
          }
        }

        const armWorkerCount = Math.min(64, neededTokens);
        await Promise.all(Array.from({ length: armWorkerCount }, () => armWorker()));

        const armMs = Math.max(1, Math.round(performance.now() - armStart));
        send({ type: "arm", tokens: armedTokens.length, armMs });

        if (armedTokens.length === 0) {
          send({ type: "error", message: "Failed to pre-arm any tokens for drill" });
          return;
        }

        // 3. Start phase
        const startedAt = Date.now();
        send({
          type: "start",
          requests,
          targetRps,
          maxInFlight,
          shard: { trainId, classCode, date },
          startedAt,
        });

        // 4. Burst phase
        const burstStart = performance.now();
        let sent = 0;
        let done = 0;
        let inFlight = 0;
        let confirmed = 0;
        let soldOut = 0;
        let waitlisted = 0;
        let walletRejected = 0;
        let reArm = 0;
        let failed = 0;
        let throttledTicks = 0;
        let consecutiveSoldOut = 0;

        const latencies: number[] = [];
        const berthCounts = new Map<string, number>();
        const sample: Array<{ pnr: string; coach: string; berth: number; ms: number }> = [];
        let newBerths: Array<{ coach: string; berth: number; pnr: string; ms: number }> = [];

        // Cumulative histogram counters
        const confirmedCountsByEdge = new Array(EDGES.length).fill(0);
        const rejectedCountsByEdge = new Array(EDGES.length).fill(0);

        // Progress bucket tracking
        let lastSent = 0;
        let lastDone = 0;
        let lastConfirmed = 0;
        const trailingBucketDone: number[] = [];
        let peakRps = 0;

        function computePercentiles() {
          if (latencies.length === 0) {
            return { p50: 0, p95: 0, p99: 0, max: 0 };
          }
          const sorted = [...latencies].sort((a, b) => a - b);
          const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 0;
          const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
          const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] ?? 0;
          const max = sorted[sorted.length - 1] ?? 0;
          return { p50, p95, p99, max };
        }

        function emitProgress() {
          const elapsedMs = Math.max(1, Math.round(performance.now() - burstStart));
          const bucketSent = sent - lastSent;
          const bucketDone = done - lastDone;
          const bucketConfirmed = confirmed - lastConfirmed;
          const bucketRejected = Math.max(0, bucketDone - bucketConfirmed);

          lastSent = sent;
          lastDone = done;
          lastConfirmed = confirmed;

          trailingBucketDone.push(bucketDone);
          if (trailingBucketDone.length > 10) {
            trailingBucketDone.shift();
          }
          const trailingCompletions = trailingBucketDone.reduce((sum, count) => sum + count, 0);
          const trailingWindowSec = trailingBucketDone.length * 0.1;
          const achievedRps = trailingWindowSec > 0 ? Math.round(trailingCompletions / trailingWindowSec) : 0;
          peakRps = Math.max(peakRps, achievedRps);

          const histogram = EDGES.map((le, idx) => ({
            le,
            confirmed: confirmedCountsByEdge[idx],
            rejected: rejectedCountsByEdge[idx],
          }));

          const emittedBerths = newBerths;
          newBerths = [];

          const percentiles = computePercentiles();

          send({
            type: "progress",
            elapsedMs,
            sent,
            done,
            inFlight,
            confirmed,
            soldOut,
            waitlisted,
            walletRejected,
            reArm,
            failed,
            ...percentiles,
            achievedRps,
            peakRps,
            bucket: {
              t: elapsedMs,
              sent: bucketSent,
              done: bucketDone,
              confirmed: bucketConfirmed,
              rejected: bucketRejected,
            },
            histogram,
            newBerths: emittedBerths,
          });
        }

        let resolveBurst: () => void;
        const burstPromise = new Promise<void>((resolve) => {
          resolveBurst = resolve;
        });

        function checkFinish() {
          if ((sent >= requests || stopped) && inFlight === 0) {
            resolveBurst();
          }
        }

        async function launchAttempt(index: number): Promise<void> {
          const armData = armedTokens[Math.floor(index / 4) % armedTokens.length];
          const idempotencyKey = `drill-${runId}-${index}`;
          const proof = createHash("sha256")
            .update(`${armData.beacon}\0${armData.token}\0${idempotencyKey}`)
            .digest("hex");

          const bookStart = performance.now();
          try {
            const res = await makeRequest(`${backendBase}/api/book`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: bearerToken,
              },
              body: JSON.stringify({
                trainId,
                classCode,
                date,
                passengers: [{ id: `racer-${index}`, name: `Racer ${index}`, age: 30, type: "Adult" }],
                paymentMethodId: "railwallet-primary",
                farePerPassenger,
                token: armData.token,
                proof,
                idempotencyKey,
                autoWaitlist: false,
              }),
              timeoutMs: 30000,
            });

            const bookMs = Math.max(1, Math.round(performance.now() - bookStart));
            latencies.push(bookMs);

            const isConfirmed = res.status === 201;
            for (let k = 0; k < EDGES.length; k++) {
              const edge = EDGES[k];
              if (edge === null || bookMs <= edge) {
                if (isConfirmed) confirmedCountsByEdge[k]++;
                else rejectedCountsByEdge[k]++;
              }
            }

            if (res.status === 201) {
              confirmed++;
              consecutiveSoldOut = 0;
              try {
                const bookData = JSON.parse(res.body) as {
                  pnr?: string;
                  coach?: string;
                  berth?: number;
                };
                if (bookData?.coach && typeof bookData.berth === "number") {
                  const key = `${bookData.coach}#${bookData.berth}`;
                  berthCounts.set(key, (berthCounts.get(key) ?? 0) + 1);
                  const berthItem = {
                    coach: bookData.coach,
                    berth: bookData.berth,
                    pnr: bookData.pnr ?? "",
                    ms: bookMs,
                  };
                  newBerths.push(berthItem);
                  if (sample.length < 12) {
                    sample.push(berthItem);
                  }
                }
              } catch {
                // malformed json body
              }
            } else if (res.status === 202) {
              waitlisted++;
              consecutiveSoldOut = 0;
            } else if (res.status === 409) {
              const errLower = res.body.toLowerCase();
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
            } else if (res.status === 401) {
              reArm++;
            } else {
              failed++;
            }
          } catch {
            failed++;
            const bookMs = Math.max(1, Math.round(performance.now() - bookStart));
            latencies.push(bookMs);
            for (let k = 0; k < EDGES.length; k++) {
              const edge = EDGES[k];
              if (edge === null || bookMs <= edge) {
                rejectedCountsByEdge[k]++;
              }
            }
          } finally {
            inFlight--;
            done++;
            checkFinish();
          }
        }

        // 100ms progress emission interval
        const progressInterval = setInterval(() => {
          emitProgress();
        }, 100);

        let schedulerInterval: NodeJS.Timeout | null = null;

        if (mode === "drain") {
          // Closed loop with concurrency 32 for drain mode
          const concurrency = 32;
          async function drainWorker() {
            while (!stopped && sent < requests && consecutiveSoldOut < 25) {
              const index = sent++;
              inFlight++;
              await launchAttempt(index);
            }
          }
          const drainWorkers = Array.from({ length: Math.min(concurrency, requests) }, () => drainWorker());
          void Promise.all(drainWorkers).then(() => {
            checkFinish();
          });
        } else {
          // Open loop scheduler: a 10 ms interval that accrues attempts by the
          // time that actually elapsed (Windows timers coarsen to ~15.6 ms, so a
          // fixed per-tick quota would silently cap the rate at ~640 req/s).
          let carry = 0;
          let lastTick = performance.now();
          schedulerInterval = setInterval(() => {
            if (stopped || sent >= requests) {
              if (schedulerInterval) {
                clearInterval(schedulerInterval);
                schedulerInterval = null;
              }
              checkFinish();
              return;
            }

            if (inFlight >= maxInFlight) {
              throttledTicks++;
              return;
            }

            const nowTick = performance.now();
            carry += (targetRps * (nowTick - lastTick)) / 1000;
            lastTick = nowTick;
            const toRelease = Math.floor(carry);
            const remainingRequests = requests - sent;
            const availableSlots = Math.max(0, maxInFlight - inFlight);
            const count = Math.min(toRelease, remainingRequests, availableSlots);

            carry -= count;

            for (let r = 0; r < count; r++) {
              const index = sent++;
              inFlight++;
              void launchAttempt(index);
            }
          }, 10);
        }

        await burstPromise;

        if (schedulerInterval) {
          clearInterval(schedulerInterval);
        }
        clearInterval(progressInterval);

        // Final progress emit
        emitProgress();

        const burstMs = Math.max(1, Math.round(performance.now() - burstStart));
        const elapsedMs = burstMs;
        const meanRps = burstMs > 0 ? Number((done / (burstMs / 1000)).toFixed(1)) : 0;
        const totalHttpCalls = armedTokens.length + done;
        const httpCallsPerSec = burstMs > 0 ? Number((totalHttpCalls / (burstMs / 1000)).toFixed(1)) : 0;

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
          const dashRes = await makeRequest(`${backendBase}/api/ops/dashboard`, {
            headers: { Authorization: bearerToken },
            timeoutMs: 10000,
          });
          if (dashRes.status === 200) {
            const dashData = JSON.parse(dashRes.body) as {
              metrics?: {
                overall?: {
                  oversells?: number;
                  requests?: number;
                  rejects?: number;
                };
                invariantOk?: boolean;
              };
              invariantOk?: boolean;
            };
            serverOversells = dashData?.metrics?.overall?.oversells ?? null;
            invariantOk = dashData?.metrics?.invariantOk ?? dashData?.invariantOk ?? null;
            serverRequests = dashData?.metrics?.overall?.requests ?? null;
            serverRejects = dashData?.metrics?.overall?.rejects ?? null;
          }
        } catch {
          // null on failure
        }

        const finalPercentiles = computePercentiles();

        send({
          type: "done",
          elapsedMs,
          sent,
          done,
          inFlight,
          confirmed,
          soldOut,
          waitlisted,
          walletRejected,
          reArm,
          failed,
          ...finalPercentiles,
          achievedRps: trailingBucketDone.length > 0 ? Math.round(trailingBucketDone.reduce((a, b) => a + b, 0) / (trailingBucketDone.length * 0.1)) : 0,
          burstMs,
          meanRps,
          peakRps,
          httpCallsPerSec,
          throttledTicks,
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
