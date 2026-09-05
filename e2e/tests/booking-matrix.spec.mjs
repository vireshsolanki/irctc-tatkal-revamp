import { expect, test } from "../playwright.mjs";
import {
  discoverLiveTargets,
  fetchOpsWaitlist,
  fetchPNR,
  fetchWallet,
  fetchWindow,
  freezeChart,
  issueLocalAccessToken,
  submitBooking,
  topUpWallet,
  waitForBookingStatus,
} from "../support/backend.mjs";
import { runtimeConfig } from "../support/config.mjs";

const config = runtimeConfig();

async function jsonBody(response) {
  return await response.json();
}

async function fillToWaitlist(request, accessToken, options) {
  for (let index = 0; index < 60; index += 1) {
    const attempt = await submitBooking(request, config, accessToken, {
      trainId: options.trainId,
      classCode: options.classCode,
      date: options.date,
      farePerPassenger: options.farePerPassenger,
      idempotencyKey: `${options.prefix}-${index}`,
    });
    const body = await attempt.response.json();
    if (attempt.response.status() === 202 && body.status === "waitlisted") {
      return { body, idempotencyKey: attempt.idempotencyKey };
    }
  }
  throw new Error(`waitlist boundary not reached for ${options.trainId}/${options.classCode}/${options.date}`);
}

test.describe("booking matrix", () => {
  test("different idempotency keys create different PNRs", async ({ request }) => {
    const { primary } = await discoverLiveTargets(request, config);
    const user = { userID: "user_000001", userPassword: config.userPassword };
    await topUpWallet(request, config, user.userID, 500_000);
    const accessToken = issueLocalAccessToken(config, user.userID);

    const first = await submitBooking(request, config, accessToken, {
      trainId: primary.trainId,
      classCode: primary.classCode,
      date: primary.date,
      farePerPassenger: primary.farePerPassenger,
      idempotencyKey: `pnr-a-${Date.now()}`,
    });
    expect([201, 202]).toContain(first.response.status());
    const firstBody = await jsonBody(first.response);

    const second = await submitBooking(request, config, accessToken, {
      trainId: primary.trainId,
      classCode: primary.classCode,
      date: primary.date,
      farePerPassenger: primary.farePerPassenger,
      idempotencyKey: `pnr-b-${Date.now()}`,
    });
    expect([201, 202]).toContain(second.response.status());
    const secondBody = await jsonBody(second.response);

    expect(secondBody.pnr).not.toBe(firstBody.pnr);
    if (firstBody.status === "confirmed" && secondBody.status === "confirmed") {
      expect(secondBody.berth).not.toBe(firstBody.berth);
    }
  });

  test("rejects an invalid booking token", async ({ request }) => {
    const { primary } = await discoverLiveTargets(request, config);
    const user = { userID: "user_000002", userPassword: config.userPassword };
    await topUpWallet(request, config, user.userID, 300_000);
    const accessToken = issueLocalAccessToken(config, user.userID);

    const response = await request.post(`${config.apiBaseURL}/api/book`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        trainId: primary.trainId,
        classCode: primary.classCode,
        date: primary.date,
        passengers: [{ id: "p1", name: "Token User", age: 30, type: "Adult" }],
        paymentMethodId: "railwallet-primary",
        farePerPassenger: primary.farePerPassenger,
        token: "not-a-real-token",
        proof: "irrelevant",
        idempotencyKey: `bad-token-${Date.now()}`,
      },
    });
    expect(response.status()).toBe(401);
    const body = await jsonBody(response);
    expect(body.message).toBe("This booking could not be verified.");
  });

  test("rejects an unknown payment method", async ({ request }) => {
    const { primary } = await discoverLiveTargets(request, config);
    const user = { userID: "user_000003", userPassword: config.userPassword };
    await topUpWallet(request, config, user.userID, 300_000);
    const accessToken = issueLocalAccessToken(config, user.userID);

    const attempt = await submitBooking(request, config, accessToken, {
      trainId: primary.trainId,
      classCode: primary.classCode,
      date: primary.date,
      farePerPassenger: primary.farePerPassenger,
      paymentMethodId: "upi-primary",
      idempotencyKey: `bad-method-${Date.now()}`,
    });
    expect(attempt.response.status()).toBe(400);
    const body = await jsonBody(attempt.response);
    expect(body.message).toBe("Choose a payment method before the booking window opens.");
  });

  test("rejects insufficient RailWallet balance", async ({ request }) => {
    const { primary } = await discoverLiveTargets(request, config);
    const user = { userID: "user_000003", userPassword: config.userPassword };
    const accessToken = issueLocalAccessToken(config, user.userID);
    const wallet = await fetchWallet(request, config, accessToken);
    expect(wallet.status()).toBe(200);
    const walletBody = await jsonBody(wallet);
    const hugeFare = Math.floor(walletBody.availablePaise / 100) + 1000;

    const attempt = await submitBooking(request, config, accessToken, {
      trainId: primary.trainId,
      classCode: primary.classCode,
      date: primary.date,
      farePerPassenger: hugeFare,
      idempotencyKey: `insufficient-${Date.now()}`,
    });
    expect(attempt.response.status()).toBe(409);
    const body = await jsonBody(attempt.response);
    expect(body.message).toBe("This payment method could not cover the fare.");
  });

  test("waitlist, PNR, ops view, sold-out reject, and chart freeze all behave consistently", async ({ request }) => {
    const { waitlist: openWaitlistTrain } = await discoverLiveTargets(request, config);
    const user = { userID: "user_000002", userPassword: config.userPassword };
    await topUpWallet(request, config, user.userID, 20_000_000);
    const accessToken = issueLocalAccessToken(config, user.userID);

    const waitlisted = await fillToWaitlist(request, accessToken, {
      ...openWaitlistTrain,
      prefix: `waitlist-${Date.now()}`,
    });
    expect(waitlisted.body.status).toBe("waitlisted");
    expect(waitlisted.body.waitlistPosition).toBeGreaterThan(0);

    const pnr = await fetchPNR(request, config, waitlisted.body.pnr);
    expect(pnr.status()).toBe(200);
    const pnrBody = await jsonBody(pnr);
    expect(pnrBody.status).toBe("waitlisted");
    expect(pnrBody.waitlistPosition).toBeGreaterThan(0);

    const ops = await fetchOpsWaitlist(request, config, openWaitlistTrain.trainId, openWaitlistTrain.classCode, openWaitlistTrain.date);
    expect(ops.status()).toBe(200);
    const opsBody = await jsonBody(ops);
    expect(Array.isArray(opsBody.entries)).toBeTruthy();
    expect(opsBody.entries.some((entry) => entry.status === "waitlisted" && entry.position === waitlisted.body.waitlistPosition)).toBeTruthy();
    expect(JSON.stringify(opsBody)).not.toContain(user.userID);

    const soldOut = await submitBooking(request, config, accessToken, {
      ...openWaitlistTrain,
      idempotencyKey: `soldout-${Date.now()}`,
      autoWaitlist: false,
    });
    expect(soldOut.response.status()).toBe(409);
    const soldOutBody = await jsonBody(soldOut.response);
    expect(soldOutBody.message).toBe("Seats for this train were taken at confirm time.");

    const freeze = await freezeChart(request, config, {
      trainNumber: openWaitlistTrain.trainId,
      classCode: openWaitlistTrain.classCode,
      date: openWaitlistTrain.date,
      releaseToWaitlist: false,
    });
    expect(freeze.status()).toBe(200);

    const statusBody = await waitForBookingStatus(request, config, waitlisted.idempotencyKey, "chart_frozen");
    expect(statusBody.failure_reason).toContain("chart freeze closed the waitlist");

    const window = await fetchWindow(request, config, openWaitlistTrain.trainId, openWaitlistTrain.classCode, openWaitlistTrain.date);
    expect(window.status()).toBe(200);
    const windowBody = await jsonBody(window);
    expect(windowBody.state).toBe("closed");
  });
});
