package gateway

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOpsDashboardCamelCaseKeys(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodGet, h.url("/api/ops/dashboard"), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, body = %s", resp.StatusCode, raw)
	}

	var generic map[string]any
	decodeInto(t, raw, &generic)
	for _, key := range []string{"metrics", "shards", "reconciliation", "generatedAt"} {
		if _, ok := generic[key]; !ok {
			t.Fatalf("top-level key %q missing from dashboard response: %v", key, generic)
		}
	}

	metricsMap, ok := generic["metrics"].(map[string]any)
	if !ok {
		t.Fatalf("metrics is not an object: %v", generic["metrics"])
	}
	for _, key := range []string{"legacy", "revamp", "overall", "jainIndex", "invariantOk", "reconciliationOk", "ledgerEntries"} {
		if _, ok := metricsMap[key]; !ok {
			t.Fatalf("metrics key %q missing: %v", key, metricsMap)
		}
	}
	overall, ok := metricsMap["overall"].(map[string]any)
	if !ok {
		t.Fatalf("overall is not an object: %v", metricsMap["overall"])
	}
	for _, key := range []string{"requests", "reqPerSecond", "allocations", "rejects", "verificationRejects", "oversells", "ticketsSold", "paymentFailures", "compensations"} {
		if _, ok := overall[key]; !ok {
			t.Fatalf("overall metrics key %q missing: %v", key, overall)
		}
	}

	reconciliation, ok := generic["reconciliation"].(map[string]any)
	if !ok {
		t.Fatalf("reconciliation is not an object: %v", generic["reconciliation"])
	}
	for _, key := range []string{"ok", "entries", "at"} {
		if _, ok := reconciliation[key]; !ok {
			t.Fatalf("reconciliation key %q missing: %v", key, reconciliation)
		}
	}
}

func TestOpsDashboardReflectsBooking(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "ops-dashboard-booking"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)
	req := bookRequest{
		TrainID: "20686", ClassCode: "SL", Date: journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680, Token: arm.Token, Proof: proof, IdempotencyKey: idemKey,
	}
	bookResp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusCreated {
		t.Fatalf("book status = %d, want 201", bookResp.StatusCode)
	}

	resp := doRequest(t, http.MethodGet, h.url("/api/ops/dashboard"), nil)
	raw := readBody(t, resp)
	var dashboard opsDashboardResponse
	decodeInto(t, raw, &dashboard)
	if dashboard.Metrics.Revamp.TicketsSold < 1 {
		t.Fatalf("revamp.ticketsSold = %d, want >= 1", dashboard.Metrics.Revamp.TicketsSold)
	}
	foundShard := false
	for _, shard := range dashboard.Shards {
		if shard.TrainNumber == "20686" && shard.ClassCode == "SL" && shard.JourneyDate == journeyDate {
			foundShard = true
			if shard.OccupiedLegs <= 0 {
				t.Fatalf("shard occupiedLegs = %d, want > 0", shard.OccupiedLegs)
			}
		}
	}
	if !foundShard {
		t.Fatal("expected the booked shard to appear in dashboard.shards")
	}
}

func TestOpsFragmentationCoachAndLegLabels(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "ops-fragmentation-booking"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)
	req := bookRequest{
		TrainID: "20686", ClassCode: "SL", Date: journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680, Token: arm.Token, Proof: proof, IdempotencyKey: idemKey,
	}
	bookResp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusCreated {
		t.Fatalf("book status = %d, body = %s", bookResp.StatusCode, bookRaw)
	}
	var booked bookingResult
	decodeInto(t, bookRaw, &booked)

	resp := doRequest(t, http.MethodGet, h.url("/api/ops/fragmentation?train=20686&class=SL&date="+journeyDate), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, body = %s", resp.StatusCode, raw)
	}
	var fragmentation fragmentationResponse
	decodeInto(t, raw, &fragmentation)

	if fragmentation.TrainID != "20686" || fragmentation.TrainName != "GANDHIDHAM EXP" {
		t.Fatalf("trainId/trainName = %q/%q", fragmentation.TrainID, fragmentation.TrainName)
	}
	if len(fragmentation.Legs) == 0 || fragmentation.Legs[0] != "SBC→YPR" {
		t.Fatalf("legs[0] = %v, want SBC→YPR", fragmentation.Legs)
	}

	found := false
	for _, row := range fragmentation.Rows {
		if row.Coach == booked.Coach && row.Seat == booked.Berth {
			found = true
			if row.UsedLegs <= 0 {
				t.Fatalf("row usedLegs = %d, want > 0 for the booked berth", row.UsedLegs)
			}
		}
	}
	if !found {
		t.Fatalf("no fragmentation row matched the booked coach/seat %q/%d", booked.Coach, booked.Berth)
	}
}

func TestOpsWaitlistEntriesAfterSoldOut(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("22998")

	h.fillToWaitlistBoundary("22998", "2A", journeyDate, 2565, "ops-waitlist-fill", 60)

	resp := doRequest(t, http.MethodGet, h.url("/api/ops/waitlist?train=22998&class=2A&date="+journeyDate), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, body = %s", resp.StatusCode, raw)
	}
	var wl waitlistResponse
	decodeInto(t, raw, &wl)
	if len(wl.Entries) < 1 {
		t.Fatal("expected at least one waitlist entry after sold-out fill")
	}
	first := wl.Entries[0]
	if first.Position != 1 {
		t.Fatalf("first entry position = %d, want 1", first.Position)
	}
	if first.Status != "waitlisted" {
		t.Fatalf("first entry status = %q, want waitlisted", first.Status)
	}
	if first.From != "YPR" || first.To != "ST" {
		t.Fatalf("from/to = %q/%q, want station codes YPR/ST", first.From, first.To)
	}
	if first.AmountRupees <= 0 {
		t.Fatalf("amountRupees = %d, want > 0", first.AmountRupees)
	}
	if first.RequestedAt <= 0 || first.LastUpdatedAt <= 0 {
		t.Fatalf("requestedAt/lastUpdatedAt = %d/%d, want > 0", first.RequestedAt, first.LastUpdatedAt)
	}
	raw2 := string(raw)
	if strings.Contains(raw2, "\"userId\"") || strings.Contains(raw2, "\"user_id\"") {
		t.Fatal("waitlist response must not leak user ids")
	}
}

func TestCORSOptionsPreflight(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	req, _ := http.NewRequest(http.MethodOptions, h.url("/api/book"), nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("OPTIONS /api/book: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", resp.StatusCode)
	}
	if got := resp.Header.Get("Access-Control-Allow-Origin"); got != testAppOrigin {
		t.Fatalf("Access-Control-Allow-Origin = %q, want %q", got, testAppOrigin)
	}
	if got := resp.Header.Get("Access-Control-Allow-Methods"); got != "GET, POST, OPTIONS" {
		t.Fatalf("Access-Control-Allow-Methods = %q", got)
	}
	if got := resp.Header.Get("Access-Control-Allow-Headers"); got != "content-type, authorization" {
		t.Fatalf("Access-Control-Allow-Headers = %q", got)
	}
}

func TestCORSHeadersOnGet(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodGet, h.url("/api/time"), nil)
	readBody(t, resp)
	if got := resp.Header.Get("Access-Control-Allow-Origin"); got != testAppOrigin {
		t.Fatalf("Access-Control-Allow-Origin = %q, want %q", got, testAppOrigin)
	}
}

func TestCORSEchoesAllowlistedOrigin(t *testing.T) {
	t.Parallel()
	gw := &Gateway{appOrigins: []string{"http://localhost:3000", "http://127.0.0.1:3000"}}
	handler := gw.withCORS(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	cases := []struct {
		name   string
		origin string
		want   string
	}{
		{name: "no origin falls back to first entry", origin: "", want: "http://localhost:3000"},
		{name: "first entry echoed", origin: "http://localhost:3000", want: "http://localhost:3000"},
		{name: "second entry echoed", origin: "http://127.0.0.1:3000", want: "http://127.0.0.1:3000"},
		{name: "unknown origin gets fallback, browser blocks", origin: "https://evil.example", want: "http://localhost:3000"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/api/time", nil)
			if tc.origin != "" {
				req.Header.Set("Origin", tc.origin)
			}
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if got := rec.Header().Get("Access-Control-Allow-Origin"); got != tc.want {
				t.Fatalf("Access-Control-Allow-Origin = %q, want %q", got, tc.want)
			}
		})
	}
}
