package gateway

import (
	"net/http"
	"testing"
	"time"

	"tatkal/internal/token"
)

func TestSessionGetNoBearerIsExpired(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodGet, h.url("/api/session"), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out sessionResponseJSON
	decodeInto(t, raw, &out)
	if out.State != "expired" {
		t.Fatalf("state = %q, want expired", out.State)
	}
	if out.ExpiresAt != 0 {
		t.Fatalf("expiresAt = %d, want 0", out.ExpiresAt)
	}
}

func TestSessionGetWarmWithValidBearer(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	expiresAt := fixedNow.Add(20 * time.Minute)
	tok, err := h.tokens.Issue(token.Claims{
		Subject:     "guest-session-1",
		ClassCode:   "SL",
		Entitlement: 4,
		ExpiresAt:   expiresAt,
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	req, _ := http.NewRequest(http.MethodGet, h.url("/api/session"), nil)
	req.Header.Set("Authorization", "Bearer "+tok)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("GET /api/session: %v", err)
	}
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out sessionResponseJSON
	decodeInto(t, raw, &out)
	if out.State != "warm" {
		t.Fatalf("state = %q, want warm", out.State)
	}
	if out.ExpiresAt != expiresAt.UnixMilli() {
		t.Fatalf("expiresAt = %d, want %d", out.ExpiresAt, expiresAt.UnixMilli())
	}
}

func TestSessionGetExpiredBearer(t *testing.T) {
	t.Parallel()
	// This harness's clock is already an hour past fixedNow, so a token
	// minted to expire one minute after fixedNow is expired relative to it.
	h := newHarnessWithClock(t, func() time.Time { return fixedNow.Add(time.Hour) })

	tok, err := h.tokens.Issue(token.Claims{
		Subject:     "guest-session-2",
		ClassCode:   "SL",
		Entitlement: 4,
		ExpiresAt:   fixedNow.Add(time.Minute),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	req, _ := http.NewRequest(http.MethodGet, h.url("/api/session"), nil)
	req.Header.Set("Authorization", "Bearer "+tok)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("GET /api/session: %v", err)
	}
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out sessionResponseJSON
	decodeInto(t, raw, &out)
	if out.State != "expired" {
		t.Fatalf("state = %q, want expired", out.State)
	}
}

func TestSessionPostRotatesToken(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	original, err := h.tokens.Issue(token.Claims{
		Subject:     "guest-session-3",
		ClassCode:   "3A",
		Entitlement: 4,
		ExpiresAt:   fixedNow.Add(10 * time.Minute),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	req, _ := http.NewRequest(http.MethodPost, h.url("/api/session"), nil)
	req.Header.Set("Authorization", "Bearer "+original)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("POST /api/session: %v", err)
	}
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out sessionResponseJSON
	decodeInto(t, raw, &out)
	if out.State != "warm" {
		t.Fatalf("state = %q, want warm", out.State)
	}
	if out.Token == "" {
		t.Fatal("rotated token is empty")
	}
	if out.Token == original {
		t.Fatal("rotated token must differ from the original")
	}
	wantExpiry := fixedNow.Add(30 * time.Minute).UnixMilli()
	if out.ExpiresAt != wantExpiry {
		t.Fatalf("expiresAt = %d, want %d", out.ExpiresAt, wantExpiry)
	}

	// The rotated token must itself verify as warm.
	req2, _ := http.NewRequest(http.MethodGet, h.url("/api/session"), nil)
	req2.Header.Set("Authorization", "Bearer "+out.Token)
	resp2, err := http.DefaultClient.Do(req2)
	if err != nil {
		t.Fatalf("GET /api/session with rotated token: %v", err)
	}
	raw2 := readBody(t, resp2)
	var out2 sessionResponseJSON
	decodeInto(t, raw2, &out2)
	if out2.State != "warm" {
		t.Fatalf("rotated token state = %q, want warm; body = %s", out2.State, raw2)
	}
}

func TestSessionPostWithoutBearerStaysExpired(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodPost, h.url("/api/session"), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out sessionResponseJSON
	decodeInto(t, raw, &out)
	if out.State != "expired" {
		t.Fatalf("state = %q, want expired", out.State)
	}
	if out.Token != "" {
		t.Fatalf("token = %q, want empty", out.Token)
	}
}

func TestArmIssuesTokenAndBeacon(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	arm := h.arm("20686", "SL", "2026-08-24")
	if arm.Token == "" {
		t.Fatal("arm token is empty")
	}
	if arm.Beacon == "" {
		t.Fatal("arm beacon is empty")
	}
	wantExpiry := fixedNow.Add(30 * time.Minute).UnixMilli()
	if arm.ExpiresAt != wantExpiry {
		t.Fatalf("expiresAt = %d, want %d", arm.ExpiresAt, wantExpiry)
	}

	claims, err := h.tokens.Verify(arm.Token, fixedNow)
	if err != nil {
		t.Fatalf("Verify(armed token) error = %v", err)
	}
	if claims.ClassCode != "SL" {
		t.Fatalf("claims.ClassCode = %q, want SL", claims.ClassCode)
	}
	if claims.Entitlement != 4 {
		t.Fatalf("claims.Entitlement = %d, want 4", claims.Entitlement)
	}
}

func TestArmUnknownTrainRejected(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodPost, h.url("/api/arm"), armRequest{TrainID: "99999999", ClassCode: "SL", Date: "2026-08-24"})
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body = %s", resp.StatusCode, raw)
	}
}

func TestArmUnknownClassRejected(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodPost, h.url("/api/arm"), armRequest{TrainID: "20686", ClassCode: "ZZ", Date: "2026-08-24"})
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body = %s", resp.StatusCode, raw)
	}
}

// newHarnessWithClock is a thin wrapper for tests that need a distinct clock
// from the shared fixedNow default.
func newHarnessWithClock(t *testing.T, clock func() time.Time) *harness {
	t.Helper()
	return newHarness(t, harnessOptions{clock: clock})
}
