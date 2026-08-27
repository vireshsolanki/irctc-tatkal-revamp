import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const supportDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(supportDir, "..", "..");

function parseDotEnv(raw) {
  const values = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function loadFileEnv() {
  const envPath = path.join(repoRoot, ".env");
  if (!fs.existsSync(envPath)) {
    return {};
  }
  return parseDotEnv(fs.readFileSync(envPath, "utf8"));
}

function readInt(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

let cachedConfig;

export function runtimeConfig() {
  if (cachedConfig) {
    return cachedConfig;
  }

  const env = { ...loadFileEnv(), ...process.env };
  cachedConfig = {
    repoRoot,
    webBaseURL: env.E2E_WEB_BASE_URL || env.P10_APP_ORIGIN || "http://localhost:3000",
    apiBaseURL: env.E2E_API_BASE_URL || env.NEXT_PUBLIC_API_BASE || "http://localhost:8080",
    adminKey: env.E2E_ADMIN_KEY || env.TATKAL_ADMIN_KEY || "",
    jwtSecret: env.E2E_JWT_SECRET || env.JWT_SECRET || "",
    userID: env.E2E_USER_ID || "user_000001",
    userPassword: env.E2E_USER_PASSWORD || "demo-pass-2026",
    openTrainID: env.E2E_OPEN_TRAIN_ID || "20686",
    openClassCode: env.E2E_OPEN_CLASS_CODE || "SL",
    openJourneyDate: env.E2E_OPEN_JOURNEY_DATE || "2026-08-28",
    futureJourneyDate: env.E2E_FUTURE_JOURNEY_DATE || "2026-08-29",
    routeFrom: env.E2E_ROUTE_FROM || "YPR",
    routeTo: env.E2E_ROUTE_TO || "ST",
    paymentMethodID: env.E2E_PAYMENT_METHOD_ID || "railwallet-primary",
    topUpPaise: readInt(env.E2E_TOPUP_PAISE, 500_000),
    // v2 revamp: the auto-hydrated demo plan on Plans home (`SEED_PLAN` in
    // frontend/src/lib/plans.ts) that the browser journey drives through
    // `/race/[planId]`. Keep these in sync with that fixture.
    seedPlanId: env.E2E_SEED_PLAN_ID || "seed-22998-2a",
    seedTrainID: env.E2E_SEED_TRAIN_ID || "22998",
    seedTrainName: env.E2E_SEED_TRAIN_NAME || "SURAT SUPERFAST",
    seedClassCode: env.E2E_SEED_CLASS_CODE || "2A",
    seedJourneyDate: env.E2E_SEED_JOURNEY_DATE || "2026-08-29",
    seedPassengerCount: readInt(env.E2E_SEED_PASSENGER_COUNT, 2),
    seedFarePerPassenger: readInt(env.E2E_SEED_FARE_PER_PASSENGER, 2565),
  };
  return cachedConfig;
}
