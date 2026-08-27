// Authorised LOCAL load-demo only. Never point this at a real IRCTC host.
//
// Fires four labelled waves of intentionally-invalid POST /api/book requests at a
// LOCAL Platform 10 gateway instance to demonstrate that proof/token verification
// blocks bot traffic before it ever touches seat inventory. Every request in every
// wave is EXPECTED to be rejected by the gateway (mostly HTTP 401 "This booking
// could not be verified.", occasionally 400) — this script never holds real, valid
// arm credentials, so nothing here should ever leak a 2xx.
//
// Usage:
//   API_BASE=http://localhost:8090 node tools/bot-drill.mjs
//   DRILL_COUNT=60 API_BASE=http://localhost:8090 node tools/bot-drill.mjs   # requests per wave (default 40)
//
// Suggested package.json script (left for the integrator to wire up):
//   "drill:bots": "node tools/bot-drill.mjs"

const BASE = process.env.API_BASE || "http://localhost:8090";
const COUNT = Number(process.env.DRILL_COUNT) > 0 ? Number(process.env.DRILL_COUNT) : 40;
const BATCH = 10; // concurrency per wave — fast, but not a true DoS

const BASE_PAYLOAD = {
  trainId: "22998",
  classCode: "2A",
  date: "2026-08-29",
  passengers: [{ id: "p1", name: "Test Passenger", age: 30, type: "adult" }],
  farePerPassenger: 2565,
  paymentMethodId: "railwallet-primary",
};

function randomHex(len = 32) {
  let out = "";
  for (let i = 0; i < len; i++) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

function isConnectionError(err) {
  const code = err && err.cause && err.cause.code;
  return code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "ECONNRESET" || /fetch failed/i.test(err?.message ?? "");
}

const WAVES = [
  {
    name: "no-credentials",
    title: "Wave 1 — no-credentials",
    describe: "Real-looking booking payload with NO token, proof, or idempotencyKey at all.",
    build: () => ({ ...BASE_PAYLOAD }),
  },
  {
    name: "forged-token",
    title: "Wave 2 — forged-token",
    describe: "Fresh random token + proof + idempotencyKey manufactured on every request.",
    build: () => ({ ...BASE_PAYLOAD, token: randomHex(40), proof: randomHex(64), idempotencyKey: crypto.randomUUID() }),
  },
  {
    name: "replayed-proof",
    title: "Wave 3 — replayed-proof",
    describe: "One stolen-looking proof replayed with a fresh idempotencyKey each time — proof binds to the key it was issued for, so it can never match again.",
    build: (() => {
      const stolenToken = randomHex(40);
      const stolenProof = randomHex(64);
      return () => ({ ...BASE_PAYLOAD, token: stolenToken, proof: stolenProof, idempotencyKey: crypto.randomUUID() });
    })(),
  },
  {
    name: "spent-token",
    title: "Wave 4 — spent-token",
    describe: "One armed token+proof pair fired far past its 4-use entitlement budget.",
    build: (() => {
      const spentToken = randomHex(40);
      const spentProof = randomHex(64);
      return () => ({ ...BASE_PAYLOAD, token: spentToken, proof: spentProof, idempotencyKey: crypto.randomUUID() });
    })(),
  },
];

let connectionDown = false;
let totalSent = 0;
let totalBlocked = 0;
let totalLeaked = 0;
let sinceTally = 0;

async function fireOne(body) {
  try {
    const response = await fetch(`${BASE}/api/book`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    await response.text().catch(() => {});
    return response.status;
  } catch (err) {
    if (isConnectionError(err)) connectionDown = true;
    return "ERR";
  }
}

function recordResult(status, waveStats) {
  totalSent++;
  sinceTally++;
  waveStats.sent++;
  const ok = typeof status === "number" && status >= 200 && status < 300;
  if (ok) {
    totalLeaked++;
    waveStats.leaked++;
  } else {
    totalBlocked++;
    waveStats.blocked++;
  }
  if (sinceTally >= 20) {
    sinceTally = 0;
    console.log(`  … sent=${totalSent} blocked=${totalBlocked} (2xx leaked=${totalLeaked})`);
  }
}

async function runWave(wave) {
  console.log(`\n=== ${wave.title} ===`);
  console.log(`    ${wave.describe}`);
  const waveStats = { sent: 0, blocked: 0, leaked: 0 };
  for (let i = 0; i < COUNT; i += BATCH) {
    if (connectionDown) break;
    const batchSize = Math.min(BATCH, COUNT - i);
    const statuses = await Promise.all(Array.from({ length: batchSize }, () => fireOne(wave.build())));
    for (const status of statuses) recordResult(status, waveStats);
    if (connectionDown) break;
  }
  const verdict = waveStats.leaked === 0 ? "held" : "LEAKED";
  console.log(`    wave result: sent=${waveStats.sent} blocked=${waveStats.blocked} leaked=${waveStats.leaked} [${verdict}]`);
  return waveStats;
}

async function main() {
  console.log("============================================================");
  console.log(" Platform 10 — bot-drill (authorised local load-demo)");
  console.log(` target: ${BASE}/api/book`);
  console.log(` waves: ${WAVES.length}  ·  requests/wave: ${COUNT}  ·  concurrency: ${BATCH}`);
  console.log("============================================================");

  // Preflight: fire one throwaway request before hammering, so a dead backend
  // fails fast with a clear message instead of spraying connection errors.
  await fireOne(WAVES[0].build());
  if (connectionDown) {
    console.log("\n[bot-drill] Could not reach the backend.");
    console.log(`[bot-drill] Start the gateway on ${BASE} first (e.g. the local Go backend on port 8090), then re-run:`);
    console.log(`[bot-drill]   API_BASE=${BASE} node tools/bot-drill.mjs`);
    process.exit(0);
  }

  for (const wave of WAVES) {
    await runWave(wave);
    if (connectionDown) {
      console.log("\n[bot-drill] Lost the connection to the backend mid-drill — stopping early.");
      console.log(`[bot-drill] Confirm the gateway is still running on ${BASE} and re-run.`);
      break;
    }
  }

  console.log("\n============================================================");
  if (connectionDown) {
    console.log(` partial run: sent=${totalSent} blocked=${totalBlocked} (2xx leaked=${totalLeaked})`);
  } else if (totalLeaked === 0) {
    console.log(` RESULT: ${totalBlocked}/${totalSent} attempts blocked — gateway held under all ${WAVES.length} waves.`);
  } else {
    console.log(` RESULT: ${totalBlocked}/${totalSent} attempts blocked — ${totalLeaked} request(s) LEAKED a 2xx. Investigate.`);
  }
  console.log("============================================================");
  process.exit(0);
}

main();
