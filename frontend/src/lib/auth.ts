import type { ApiError, AuthTokens, CaptchaChallenge, LoginRequest, SessionResponse } from "@/lib/contract";
export type { AuthTokens, CaptchaChallenge, LoginRequest } from "@/lib/contract";
export type AuthErrorBody = ApiError;
export type AuthSession = SessionResponse;

const refreshKey = "platform-10-refresh";
const accessKey = "platform-10-access";
let accessToken: string | null = null;
let accessExpiresAt = 0;
let refreshInFlight: Promise<AuthTokens | null> | null = null;
let accessHydrated = false;
const authLostListeners = new Set<() => void>();

const base = process.env.NEXT_PUBLIC_API_BASE ?? "";
export function authUrl(path: string): string { return `${base}${path}`; }

function hydrateAccessToken(): void {
  if (accessHydrated || typeof window === "undefined") return;
  accessHydrated = true;
  const persisted = window.sessionStorage.getItem(accessKey);
  if (!persisted) return;
  try {
    const parsed = JSON.parse(persisted) as { access?: unknown; expiresAt?: unknown };
    if (typeof parsed.access === "string" && typeof parsed.expiresAt === "number" && parsed.expiresAt > Date.now()) {
      accessToken = parsed.access;
      accessExpiresAt = parsed.expiresAt;
      return;
    }
  } catch {
    // Discard malformed session state.
  }
  window.sessionStorage.removeItem(accessKey);
}

export function getAccessToken(): string | null {
  hydrateAccessToken();
  return accessToken;
}

export function onAuthLost(listener: () => void): () => void {
  authLostListeners.add(listener);
  return () => authLostListeners.delete(listener);
}

function notifyAuthLost(): void {
  for (const listener of authLostListeners) listener();
}
// localStorage (not sessionStorage) so a sign-in carries across tabs and reloads —
// the demo flow keeps several app tabs open at once.
export function getStoredRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(refreshKey) ?? window.sessionStorage.getItem(refreshKey);
}
function setTokens(tokens: AuthTokens): void {
  accessToken = tokens.access;
  accessExpiresAt = tokens.expiresAt;
  accessHydrated = true;
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem(accessKey, JSON.stringify({ access: tokens.access, expiresAt: tokens.expiresAt }));
    window.localStorage.setItem(refreshKey, tokens.refresh);
    window.sessionStorage.removeItem(refreshKey);
  }
}
function clearTokens(failedRefreshToken?: string, notify = false): void {
  accessToken = null;
  accessExpiresAt = 0;
  accessHydrated = true;
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem(accessKey);
    const storedRefreshToken = getStoredRefreshToken();
    if (failedRefreshToken === undefined || storedRefreshToken === failedRefreshToken) {
      window.localStorage.removeItem(refreshKey);
      window.sessionStorage.removeItem(refreshKey);
    }
  }
  if (notify) notifyAuthLost();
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
    .catch((error: unknown) => { clearTokens(refreshToken, true); throw error; })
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
  getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("content-type", headers.get("content-type") ?? "application/json");
  if (accessToken) headers.set("authorization", `Bearer ${accessToken}`);
  let response = await fetch(input, { ...init, cache: "no-store", headers });
  const refreshToken = response.status === 401 ? getStoredRefreshToken() : null;
  if (refreshToken) {
    try {
      await refresh();
    } catch {
      return response;
    }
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

export function tokenExpiresAt(): number {
  hydrateAccessToken();
  return accessExpiresAt;
}
export function clearAuth(): void { clearTokens(); }
