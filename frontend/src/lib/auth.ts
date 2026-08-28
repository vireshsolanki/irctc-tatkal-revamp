import type { ApiError, AuthTokens, CaptchaChallenge, LoginRequest, SessionResponse } from "@/lib/contract";
export type { AuthTokens, CaptchaChallenge, LoginRequest } from "@/lib/contract";
export type AuthErrorBody = ApiError;
export type AuthSession = SessionResponse;

const refreshKey = "platform-10-refresh";
let accessToken: string | null = null;
let accessExpiresAt = 0;
let refreshInFlight: Promise<AuthTokens | null> | null = null;

const base = process.env.NEXT_PUBLIC_API_BASE ?? "";
export function authUrl(path: string): string { return `${base}${path}`; }

export function getAccessToken(): string | null { return accessToken; }
// localStorage (not sessionStorage) so a sign-in carries across tabs and reloads —
// the demo flow keeps several app tabs open at once.
export function getStoredRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(refreshKey) ?? window.sessionStorage.getItem(refreshKey);
}
function setTokens(tokens: AuthTokens): void {
  accessToken = tokens.access;
  accessExpiresAt = tokens.expiresAt;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(refreshKey, tokens.refresh);
    window.sessionStorage.removeItem(refreshKey);
  }
}
function clearTokens(): void {
  accessToken = null;
  accessExpiresAt = 0;
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(refreshKey);
    window.sessionStorage.removeItem(refreshKey);
  }
}

async function readError(response: Response): Promise<AuthErrorBody> {
  const body = await response.json().catch(() => null) as Partial<AuthErrorBody> | null;
  return {
    message: body?.message ?? "The account service is unavailable right now.",
    recovery: body?.recovery ?? "Try again in a moment.",
    retryAfter: body?.retryAfter,
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(authUrl(path), { ...init, cache: "no-store", headers: { "content-type": "application/json", ...init?.headers } });
  if (!response.ok) {
    const error = await readError(response);
    throw Object.assign(new Error(error.message), { status: response.status, recovery: error.recovery, retryAfter: error.retryAfter });
  }
  return response.json() as Promise<T>;
}

function resolveMediaUrl(path: string): string {
  if (/^https?:\/\//i.test(path) || path.startsWith("data:")) return path;
  if (!base) return path;
  return new URL(path, base.endsWith("/") ? base : `${base}/`).toString();
}

export async function issueCaptcha(): Promise<CaptchaChallenge> {
  const challenge = await request<CaptchaChallenge>("/auth/captcha", { method: "POST", body: "{}" });
  return { ...challenge, visualUrl: resolveMediaUrl(challenge.visualUrl), audioUrl: resolveMediaUrl(challenge.audioUrl) };
}
export async function login(credentials: LoginRequest): Promise<AuthTokens> {
  const tokens = await request<AuthTokens>("/auth/login", { method: "POST", body: JSON.stringify(credentials) });
  setTokens(tokens);
  return tokens;
}

export async function refresh(): Promise<AuthTokens | null> {
  if (refreshInFlight) return refreshInFlight;
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;
  refreshInFlight = request<AuthTokens>("/auth/refresh", { method: "POST", body: JSON.stringify({ refresh: refreshToken }) })
    .then((tokens) => { setTokens(tokens); return tokens; })
    .catch((error: unknown) => { clearTokens(); throw error; })
    .finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

export async function logout(): Promise<void> {
  const refreshToken = getStoredRefreshToken();
  try {
    if (refreshToken) await request("/auth/logout", { method: "POST", headers: accessToken ? { authorization: `Bearer ${accessToken}` } : undefined, body: JSON.stringify({ refresh: refreshToken }) });
  } finally { clearTokens(); }
}

export async function authenticatedFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("content-type", headers.get("content-type") ?? "application/json");
  if (accessToken) headers.set("authorization", `Bearer ${accessToken}`);
  let response = await fetch(input, { ...init, cache: "no-store", headers });
  if (response.status === 401 && getStoredRefreshToken()) {
    await refresh();
    if (accessToken) headers.set("authorization", `Bearer ${accessToken}`);
    response = await fetch(input, { ...init, cache: "no-store", headers });
  }
  return response;
}

export async function fetchSession(): Promise<AuthSession> {
  const response = await authenticatedFetch(authUrl("/api/session"));
  if (!response.ok) throw Object.assign(new Error("Your session has expired."), { status: response.status });
  return response.json() as Promise<AuthSession>;
}

export function tokenExpiresAt(): number { return accessExpiresAt; }
export function clearAuth(): void { clearTokens(); }
