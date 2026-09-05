import crypto from "node:crypto";
import { expect } from "../playwright.mjs";

function absoluteURL(baseURL, maybeRelative) {
  return new URL(maybeRelative, baseURL.endsWith("/") ? baseURL : `${baseURL}/`).toString();
}

let cachedTargets = null;

async function parseJSON(response) {
  return await response.json().catch(() => null);
}

async function failForStatus(response, context) {
  const body = await parseJSON(response);
  throw new Error(`${context} failed with ${response.status()}: ${JSON.stringify(body)}`);
}

async function fetchTrainsResponse(request, config) {
  const response = await request.get(`${config.apiBaseURL}/api/trains`);
  if (!response.ok()) {
    await failForStatus(response, "fetch trains");
  }
  return await response.json();
}

function firstOpenDay(trainClass) {
  return trainClass.availability.find((day) => day.state !== "CLOSED") ?? null;
}

function advertisedAvailability(day) {
  const match = /^AVL\s+(\d+)$/i.exec(day?.value ?? "");
  if (!match) {
    return 0;
  }
  return Number.parseInt(match[1], 10);
}

function buildTarget(train, trainClass, day) {
  return {
    trainId: train.id,
    trainName: train.name,
    classCode: trainClass.code,
    farePerPassenger: trainClass.fare,
    date: day.date,
    advertisedAvailability: advertisedAvailability(day),
    from: train.schedule?.[0]?.code ?? train.from,
    to: train.schedule?.[train.schedule.length - 1]?.code ?? train.to,
  };
}

function targetKey(target) {
  return `${target.trainId}|${target.classCode}|${target.date}`;
}

function pickTarget(trains, classCodes, options = {}) {
  const minimumSeats = options.minimumSeats ?? 1;
  const exclude = options.exclude ?? null;
  for (const classCode of classCodes) {
    for (const train of trains) {
      const trainClass = train.classes.find((candidate) => candidate.code === classCode);
      if (!trainClass) {
        continue;
      }
      for (const day of trainClass.availability) {
        if (day.state !== "AVL") {
          continue;
        }
        const seats = advertisedAvailability(day);
        if (seats < minimumSeats) {
          continue;
        }
        const target = buildTarget(train, trainClass, day);
        if (exclude && targetKey(target) === exclude) {
          continue;
        }
        return target;
      }
    }
  }
  return null;
}

export async function discoverLiveTargets(request, config) {
  if (cachedTargets) {
    return cachedTargets;
  }
  const payload = await fetchTrainsResponse(request, config);
  const trains = Array.isArray(payload?.trains) ? payload.trains : [];
  const primary = pickTarget(trains, ["SL", "2A", "3A"], { minimumSeats: 1 });
  const browser = pickTarget(trains, ["SL", "3A", "2A"], {
    minimumSeats: Math.max(1, Number.parseInt(String(config.seedPassengerCount ?? 2), 10) || 2),
    exclude: primary ? targetKey(primary) : null,
  });
  const waitlist = pickTarget(trains, ["2A", "3A", "SL"], { minimumSeats: 1, exclude: browser ? targetKey(browser) : null }) ?? primary;
  if (!primary || !browser || !waitlist) {
    throw new Error("no live booking target with an open Tatkal day was available from /api/trains");
  }
  cachedTargets = { primary, browser, waitlist };
  return cachedTargets;
}

export function bookingProof(beacon, token, idempotencyKey) {
  const hash = crypto.createHash("sha256");
  hash.update(beacon);
  hash.update("\0");
  hash.update(token);
  hash.update("\0");
  hash.update(idempotencyKey);
  return hash.digest("hex");
}

export async function ensureStackReady(request, config) {
  const health = await request.get(`${config.apiBaseURL}/healthz`);
  if (!health.ok()) {
    await failForStatus(health, "backend health");
  }
  const body = await parseJSON(health);
  expect(body?.ready, "backend should report ready").toBeTruthy();
}

export async function issueCaptcha(request, config) {
  const response = await request.post(`${config.apiBaseURL}/auth/captcha`, {
    data: {},
  });
  if (!response.ok()) {
    await failForStatus(response, "captcha issue");
  }
  return await response.json();
}

export function extractCaptchaAnswer(svg) {
  const match = svg.match(/<text[^>]*>([^<]+)<\/text>/i);
  if (!match) {
    throw new Error("captcha svg did not contain a text node");
  }
  return match[1].trim();
}

export async function loginViaAPI(request, config, overrides = {}) {
  const challenge = await issueCaptcha(request, config);
  const visualURL = absoluteURL(config.apiBaseURL, challenge.visualUrl);
  const visual = await request.get(visualURL);
  if (!visual.ok()) {
    await failForStatus(visual, "captcha visual");
  }
  const answer = extractCaptchaAnswer(await visual.text());
  const response = await request.post(`${config.apiBaseURL}/auth/login`, {
    data: {
      loginId: overrides.userID || config.userID,
      password: overrides.userPassword || config.userPassword,
      captchaId: challenge.challengeId,
      captchaAnswer: answer,
    },
  });
  if (!response.ok()) {
    await failForStatus(response, "login");
  }
  return await response.json();
}

export async function refreshViaAPI(request, config, refreshToken) {
  const response = await request.post(`${config.apiBaseURL}/auth/refresh`, {
    data: {
      refresh: refreshToken,
    },
  });
  return response;
}

export async function logoutViaAPI(request, config, accessToken, refreshToken) {
  return await request.post(`${config.apiBaseURL}/auth/logout`, {
    headers: authHeaders(accessToken),
    data: {
      refresh: refreshToken,
    },
  });
}

export function authHeaders(accessToken) {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

function base64urlJSON(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function issueLocalAccessToken(config, userID, ttlSeconds = 900) {
  if (!config.jwtSecret) {
    throw new Error("JWT_SECRET is required to mint local access tokens for E2E");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = base64urlJSON({ alg: "HS256", typ: "JWT" });
  const payload = base64urlJSON({
    sub: userID,
    iat: now,
    exp: now + ttlSeconds,
    jti: `e2e-${userID}-${crypto.randomUUID()}`,
  });
  const mac = crypto.createHmac("sha256", config.jwtSecret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${mac}`;
}

export async function fetchWallet(request, config, accessToken) {
  const response = await request.get(`${config.apiBaseURL}/api/wallet`, {
    headers: authHeaders(accessToken),
  });
  return response;
}

export async function fetchSession(request, config, accessToken) {
  return await request.get(`${config.apiBaseURL}/api/session`, {
    headers: authHeaders(accessToken),
  });
}

export async function topUpWallet(request, config, userID, amountPaise) {
  if (!config.adminKey) {
    throw new Error("TATKAL_ADMIN_KEY is required for wallet top-up E2E setup");
  }
  const id = crypto.randomUUID();
  const response = await request.post(`${config.apiBaseURL}/wallet/topups`, {
    headers: {
      Authorization: `Bearer ${config.adminKey}`,
    },
    data: {
      user_id: userID,
      amount_paise: amountPaise,
      reference: `e2e-topup-${id}`,
      idempotency_key: `e2e-topup-${id}`,
    },
  });
  if (!response.ok()) {
    await failForStatus(response, "wallet top-up");
  }
  return await response.json();
}

export async function freezeChart(request, config, fields) {
  if (!config.adminKey) {
    throw new Error("TATKAL_ADMIN_KEY is required for chart freeze E2E setup");
  }
  const response = await request.post(`${config.apiBaseURL}/chart/freeze`, {
    headers: {
      Authorization: `Bearer ${config.adminKey}`,
    },
    data: {
      train_number: fields.trainNumber,
      class_code: fields.classCode,
      journey_date: fields.date,
      release_to_waitlist: Boolean(fields.releaseToWaitlist),
    },
  });
  return response;
}

export async function armBooking(request, config, accessToken, fields = {}) {
  const response = await request.post(`${config.apiBaseURL}/api/arm`, {
    headers: authHeaders(accessToken),
    data: {
      trainId: fields.trainId || config.openTrainID,
      classCode: fields.classCode || config.openClassCode,
      date: fields.date || config.openJourneyDate,
    },
  });
  if (!response.ok()) {
    await failForStatus(response, "arm booking");
  }
  return await response.json();
}

export async function submitBooking(request, config, accessToken, fields = {}) {
  const arm = fields.arm || await armBooking(request, config, accessToken, fields);
  const idempotencyKey = fields.idempotencyKey || `e2e-book-${crypto.randomUUID()}`;
  const proof = fields.proof || bookingProof(arm.beacon, arm.token, idempotencyKey);
  const response = await request.post(`${config.apiBaseURL}/api/book`, {
    headers: authHeaders(accessToken),
    data: {
      trainId: fields.trainId || config.openTrainID,
      classCode: fields.classCode || config.openClassCode,
      date: fields.date || config.openJourneyDate,
      passengers: fields.passengers || [
        {
          id: "anita",
          name: "Anita Rao",
          age: 34,
          type: "Adult",
        },
      ],
      paymentMethodId: fields.paymentMethodId || config.paymentMethodID,
      farePerPassenger: fields.farePerPassenger || 680,
      token: fields.token || arm.token,
      proof,
      idempotencyKey,
      autoWaitlist: fields.autoWaitlist,
    },
  });
  return { response, idempotencyKey, arm, proof };
}

export async function fetchPNR(request, config, pnr) {
  return await request.get(`${config.apiBaseURL}/api/pnr/${encodeURIComponent(pnr)}`);
}

export async function fetchOpsWaitlist(request, config, trainID, classCode, date) {
  return await request.get(`${config.apiBaseURL}/api/ops/waitlist?train=${encodeURIComponent(trainID)}&class=${encodeURIComponent(classCode)}&date=${encodeURIComponent(date)}`);
}

export async function fetchWindow(request, config, trainID, classCode, date) {
  return await request.get(`${config.apiBaseURL}/api/window?trainId=${encodeURIComponent(trainID)}&classCode=${encodeURIComponent(classCode)}&date=${encodeURIComponent(date)}`);
}

export async function fetchBookingStatus(request, config, idempotencyKey) {
  return await request.get(`${config.apiBaseURL}/bookings/status?idempotency_key=${encodeURIComponent(idempotencyKey)}`);
}

export async function waitForBookingStatus(request, config, idempotencyKey, wantStatus, timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs;
  let lastBody = null;
  while (Date.now() < deadline) {
    const response = await fetchBookingStatus(request, config, idempotencyKey);
    if (response.ok()) {
      const body = await response.json();
      lastBody = body;
      if (body?.status === wantStatus) {
        return body;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`booking ${idempotencyKey} did not reach ${wantStatus}; last body: ${JSON.stringify(lastBody)}`);
}
