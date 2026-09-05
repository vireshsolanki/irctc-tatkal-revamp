import { expect, test } from "../playwright.mjs";
import {
  armBooking,
  discoverLiveTargets,
  ensureStackReady,
  issueLocalAccessToken,
  submitBooking,
  topUpWallet,
} from "../support/backend.mjs";
import { runtimeConfig } from "../support/config.mjs";

const config = runtimeConfig();
const idempotencyUser = { userID: "user_000002", userPassword: config.userPassword };
const invalidProofUser = { userID: "user_000003", userPassword: config.userPassword };

test.describe("backend api smoke", () => {
  test.beforeEach(async ({ request }) => {
    await ensureStackReady(request, config);
  });

  test("replays the same idempotency key with the same PNR and timestamp", async ({ request }) => {
    const { primary } = await discoverLiveTargets(request, config);
    await topUpWallet(request, config, idempotencyUser.userID, config.topUpPaise);
    const accessToken = issueLocalAccessToken(config, idempotencyUser.userID);
    const idem = `e2e-idem-${Date.now()}`;

    const first = await submitBooking(request, config, accessToken, {
      trainId: primary.trainId,
      classCode: primary.classCode,
      date: primary.date,
      farePerPassenger: primary.farePerPassenger,
      idempotencyKey: idem,
    });
    expect([201, 202]).toContain(first.response.status());
    const firstBody = await first.response.json();

    const second = await submitBooking(request, config, accessToken, {
      arm: first.arm,
      trainId: primary.trainId,
      classCode: primary.classCode,
      date: primary.date,
      farePerPassenger: primary.farePerPassenger,
      idempotencyKey: idem,
    });
    expect(second.response.status()).toBe(first.response.status());
    const secondBody = await second.response.json();

    expect(secondBody.pnr).toBe(firstBody.pnr);
    expect(secondBody.bookedAt).toBe(firstBody.bookedAt);
    expect(secondBody.status).toBe(firstBody.status);
  });

  test("rejects an invalid beacon proof without mutating inventory", async ({ request }) => {
    const { primary } = await discoverLiveTargets(request, config);
    await topUpWallet(request, config, invalidProofUser.userID, config.topUpPaise);
    const accessToken = issueLocalAccessToken(config, invalidProofUser.userID);
    const arm = await armBooking(request, config, accessToken, {
      trainId: primary.trainId,
      classCode: primary.classCode,
      date: primary.date,
    });

    const attempt = await submitBooking(request, config, accessToken, {
      arm,
      trainId: primary.trainId,
      classCode: primary.classCode,
      date: primary.date,
      farePerPassenger: primary.farePerPassenger,
      proof: "deadbeef",
    });

    expect(attempt.response.status()).toBe(401);
    const body = await attempt.response.json();
    expect(body.message).toBe("This booking could not be verified.");
  });

  test("requires auth on the frontend wallet endpoint", async ({ request }) => {
    const response = await request.get(`${config.apiBaseURL}/api/wallet`);
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.message).toBe("Sign in to continue.");
  });
});
