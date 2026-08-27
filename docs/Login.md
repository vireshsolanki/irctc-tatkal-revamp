# AUTH_SPEC.md — Platform 10 Login System (Go backend agent brief)

> Core principle: all auth WORK happens before 10:00:00; at the bell only
> VERIFICATION remains, and verification is pure local math. Zero network calls
> on the booking hot path. If a change adds a Redis/DB call to request
> verification, it is wrong — stop and re-read this file.

## 1. Token model

- **Access token:** JWT, HS256, signed with `JWT_SECRET` (env). TTL **15 min**.
  Claims: `sub` (user id), `exp`, `iat`, `jti` (random id). Nothing else.
- **Refresh token:** opaque random 256-bit string. TTL **7 days**. Stored in
  Redis: key `refresh:{token}` → value `{userID}`, TTL = expiry. Never a JWT.
- Verification of access tokens = signature + `exp` check in memory. No I/O.

## 2. Endpoints

| Method | Path            | Behavior |
|--------|-----------------|----------|
| POST   | `/auth/login`   | Body: `{mobile, password}`. Verify bcrypt hash. On success: return `{access, refresh, expiresAt}`. Rate-limited (see §5). |
| POST   | `/auth/refresh` | Body: `{refresh}`. Look up Redis once. If valid: **rotate** — delete old key, issue new refresh + new access, return both. If unknown: 401. |
| POST   | `/auth/logout`  | Body: `{refresh}`. Delete refresh key. Add current access `jti` to denylist (§4) with TTL = remaining life. 204. |
| *      | everything else | Behind `Auth` middleware (§3). |

Frontend owns the T-6-minute refresh timing; backend just serves `/auth/refresh`
cheaply and correctly. Do not build scheduling server-side.

## 3. Middleware (the hot path)

```go
func Auth(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        raw := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
        claims, err := verifyJWT(raw, secret) // in-memory: parse, verify sig, check exp
        if err != nil { w.WriteHeader(http.StatusUnauthorized); return }
        if denylist.Has(claims.JTI) {         // in-process map, see §4
            w.WriteHeader(http.StatusUnauthorized); return
        }
        ctx := context.WithValue(r.Context(), ctxUser, claims.Sub)
        next.ServeHTTP(w, r.WithContext(ctx))
    })
}
```
Rules: no Redis, no Postgres, no logging of tokens, allocate nothing per request
beyond the parse. Return `401` for bad/expired token; the client knows to refresh.

## 4. Logout denylist

- In-process map `jti → expiry`, janitor goroutine sweeps every minute.
- Populated on logout only. Expected size: tiny (logouts are rare).
- On process restart the map is empty — acceptable for 15-min tokens. Document
  this in LIMITATIONS.md: stateless tokens cannot be revoked instantly at scale;
  mitigation is the short TTL.

## 5. Login cost & rate limits

- Password hashing: **bcrypt cost 10**. Record the cost in LIMITATIONS.md —
  throughput claims depend on it.
- Rate limits (Redis counters, fixed 1-min windows):
  - per account: 5 login attempts/min → then `429 {retryAfter}`
  - per IP: 30 login attempts/min → `429`
- Login and refresh get their OWN rate-limit keys, isolated from booking
  endpoints. A login flood must never consume booking capacity.

## 6. Modes (env flags — both must exist for the demo)

- `AUTH_MODE=jwt` (default): everything above.
- `AUTH_MODE=legacy`: sessions stored in Redis (`session:{id}` → userID,
  30-min idle TTL, refreshed on every request), cookie `sid`, and EVERY request
  does a Redis lookup. This is the mode we kill on camera
  (`docker kill redis` → legacy throws 401s, jwt mode doesn't notice).
- `DEMO_MODE=true`: access-token TTL becomes 8 min so every 15-min demo cycle
  visibly exercises the frontend's warm-refresh. Also enables `?now=` clock
  override on time-dependent endpoints (see main guide, harness section).

## 7. Seeding (100K users)

- `make seed-users`: insert 100,000 rows `user_000001…user_100000`, mobile
  `9…` sequential, all sharing ONE precomputed bcrypt hash of password
  `demo-pass-2026` (hash once, reuse — login still pays full bcrypt per attempt,
  so load tests stay honest). Mark fixture rows `illustrative = true`.

## 8. Metrics (Prometheus, required — the dashboard depends on these)

- `auth_logins_total{result="ok|fail|ratelimited"}` (counter)
- `auth_login_duration_seconds` (histogram)
- `auth_refresh_total{result}` (counter)
- `auth_verifications_total{result}` (counter) — incremented in middleware;
  this is the "hundreds of thousands verified, zero lookups" demo number
- `auth_denylist_size` (gauge)

## 9. Acceptance checks (agent verifies before marking done)

- [ ] `go test -race ./...` clean; concurrent login+refresh+verify test included
- [ ] Booking-path request with valid token performs ZERO Redis/Postgres calls
      (assert via a test hook counting client calls)
- [ ] Refresh rotation: old refresh token is dead immediately after use
- [ ] Logout: access token rejected within same process; refresh token deleted
- [ ] `429` (not `401`) on rate-limit, with `retryAfter`
- [ ] Both AUTH_MODEs pass the same integration test suite
- [ ] k6 smoke: 60s login wave at 50 rps, 0 failures, p99 recorded
- [ ] Tokens never appear in logs

## 10. Dependencies (closed list)

`github.com/golang-jwt/jwt/v5`, `golang.org/x/crypto/bcrypt`,
`github.com/redis/go-redis/v9`, `github.com/prometheus/client_golang`,
stdlib `net/http` (Go 1.22+ router). Nothing else without written reason.