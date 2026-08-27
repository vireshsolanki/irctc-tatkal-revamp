import { expect, test } from "../playwright.mjs";
import {
  extractCaptchaAnswer,
  fetchSession,
  fetchWallet,
  issueCaptcha,
  loginViaAPI,
  logoutViaAPI,
  refreshViaAPI,
} from "../support/backend.mjs";
import { runtimeConfig } from "../support/config.mjs";

const config = runtimeConfig();

async function loginWithChallenge(request, credentials) {
  const challenge = await issueCaptcha(request, config);
  const visual = await request.get(new URL(challenge.visualUrl, `${config.apiBaseURL}/`).toString());
  expect(visual.ok()).toBeTruthy();
  const captchaAnswer = extractCaptchaAnswer(await visual.text());
  return await request.post(`${config.apiBaseURL}/auth/login`, {
    data: {
      loginId: credentials.userID,
      password: credentials.userPassword,
      captchaId: challenge.challengeId,
      captchaAnswer,
    },
  });
}

test.describe("auth and session contract", () => {
  test("captcha is one-use and login mints a warm session", async ({ request }) => {
    const credentials = { userID: "user_000001", userPassword: config.userPassword };
    const challenge = await issueCaptcha(request, config);
    const visual = await request.get(new URL(challenge.visualUrl, `${config.apiBaseURL}/`).toString());
    expect(visual.ok()).toBeTruthy();
    const captchaAnswer = extractCaptchaAnswer(await visual.text());

    const first = await request.post(`${config.apiBaseURL}/auth/login`, {
      data: {
        loginId: credentials.userID,
        password: credentials.userPassword,
        captchaId: challenge.challengeId,
        captchaAnswer,
      },
    });
    expect(first.status()).toBe(200);
    const tokens = await first.json();

    const session = await fetchSession(request, config, tokens.access);
    expect(session.status()).toBe(200);
    const sessionBody = await session.json();
    expect(sessionBody.state).toBe("warm");

    const second = await request.post(`${config.apiBaseURL}/auth/login`, {
      data: {
        loginId: credentials.userID,
        password: credentials.userPassword,
        captchaId: challenge.challengeId,
        captchaAnswer,
      },
    });
    expect(second.status()).toBe(401);
    const secondBody = await second.json();
    expect(secondBody.message).toBe("User ID or password is incorrect.");
  });

  test("refresh rotates the refresh token and invalidates the old one", async ({ request }) => {
    const tokens = await loginViaAPI(request, config, { userID: "user_000002", userPassword: config.userPassword });

    const refresh = await refreshViaAPI(request, config, tokens.refresh);
    expect(refresh.status()).toBe(200);
    const rotated = await refresh.json();
    expect(rotated.access).not.toBe(tokens.access);
    expect(rotated.refresh).not.toBe(tokens.refresh);

    const replay = await refreshViaAPI(request, config, tokens.refresh);
    expect(replay.status()).toBe(401);
    const replayBody = await replay.json();
    expect(replayBody.message).toBe("Session refresh failed.");
  });

  test("logout revokes the access token for authenticated wallet reads", async ({ request }) => {
    const tokens = await loginViaAPI(request, config, { userID: "user_000003", userPassword: config.userPassword });

    const before = await fetchWallet(request, config, tokens.access);
    expect(before.status()).toBe(200);

    const logout = await logoutViaAPI(request, config, tokens.access, tokens.refresh);
    expect(logout.status()).toBe(204);

    const after = await fetchWallet(request, config, tokens.access);
    expect(after.status()).toBe(401);
    const afterBody = await after.json();
    expect(afterBody.message).toBe("Sign in to continue.");
  });

  test("login rejects a wrong password", async ({ request }) => {
    const response = await loginWithChallenge(request, { userID: "user_000001", userPassword: "wrong-pass" });
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.message).toBe("User ID or password is incorrect.");
  });
});
