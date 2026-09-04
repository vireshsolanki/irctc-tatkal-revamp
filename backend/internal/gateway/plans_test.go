package gateway

import (
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"tatkal/internal/plans"
)

func TestPlansEndpoints(t *testing.T) {
	h := newHarness(t, harnessOptions{
		seedDir: "trains-planner",
	})

	sat := h.gateway.now().AddDate(0, 0, 1)
	for sat.Weekday() != time.Saturday {
		sat = sat.AddDate(0, 0, 1)
	}
	date := sat.Format("2006-01-02")

	planReq := map[string]any{
		"trainId":          "12902",
		"classCode":        "SL",
		"date":             date,
		"fromCode":         "ADI",
		"toCode":           "BCT",
		"passengerIds":     []string{"a", "b"},
		"paymentMethodId":  "pm_test",
		"farePerPassenger": 254,
		"fallbackOrder":    []string{"3A"},
		"origin": map[string]any{
			"sessionId": "s1",
			"language":  "en",
		},
	}

	// POST /api/plans with Idempotency-Key "k1" -> 201
	resp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/plans"), planReq, map[string]string{"Idempotency-Key": "k1"})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("POST /api/plans status = %d, body = %s", resp.StatusCode, readBody(t, resp))
	}
	var createdPlan plans.Plan
	decodeInto(t, readBody(t, resp), &createdPlan)
	if createdPlan.ID == "" {
		t.Fatal("expected non-empty plan ID")
	}

	// Same key again -> 200 with same id
	respReplay := doRequestWithHeaders(t, http.MethodPost, h.url("/api/plans"), planReq, map[string]string{"Idempotency-Key": "k1"})
	if respReplay.StatusCode != http.StatusOK {
		t.Fatalf("POST replay /api/plans status = %d, body = %s", respReplay.StatusCode, readBody(t, respReplay))
	}
	var replayPlan plans.Plan
	decodeInto(t, readBody(t, respReplay), &replayPlan)
	if replayPlan.ID != createdPlan.ID {
		t.Fatalf("expected same ID %q, got %q", createdPlan.ID, replayPlan.ID)
	}

	// GET /api/plans/{id} -> 200
	respGet := doRequest(t, http.MethodGet, h.url("/api/plans/"+createdPlan.ID), nil)
	if respGet.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/plans/{id} status = %d, body = %s", respGet.StatusCode, readBody(t, respGet))
	}
	var gotPlan plans.Plan
	decodeInto(t, readBody(t, respGet), &gotPlan)
	if gotPlan.ID != createdPlan.ID {
		t.Fatalf("expected got ID %q, got %q", createdPlan.ID, gotPlan.ID)
	}

	// Missing header -> 400
	respMissing := doRequest(t, http.MethodPost, h.url("/api/plans"), planReq)
	if respMissing.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for missing header, got %d", respMissing.StatusCode)
	}

	// 5 passengers -> 400
	req5 := make(map[string]any)
	for k, v := range planReq {
		req5[k] = v
	}
	req5["passengerIds"] = []string{"1", "2", "3", "4", "5"}
	resp5 := doRequestWithHeaders(t, http.MethodPost, h.url("/api/plans"), req5, map[string]string{"Idempotency-Key": "k-five"})
	if resp5.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for 5 passengers, got %d", resp5.StatusCode)
	}

	// GET /api/trains?from=ADI&to=BCT&days=1&date=<that date> shows demand.planned >= 1 for 12902
	trainsURL := fmt.Sprintf("%s?from=ADI&to=BCT&days=1&date=%s", h.url("/api/trains"), date)
	respTrains := doRequest(t, http.MethodGet, trainsURL, nil)
	if respTrains.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/trains status = %d, body = %s", respTrains.StatusCode, readBody(t, respTrains))
	}
	var trResp trainsResponse
	decodeInto(t, readBody(t, respTrains), &trResp)
	found := false
	for _, train := range trResp.Trains {
		if train.Number == "12902" {
			found = true
			if train.Demand.Planned < 1 {
				t.Fatalf("expected demand.planned >= 1, got %d", train.Demand.Planned)
			}
			break
		}
	}
	if !found {
		t.Fatal("train 12902 not found in search results")
	}
}

func TestCORSPreflightAllowsIdempotencyKey(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequestWithHeaders(t, http.MethodOptions, h.url("/api/plans"), nil, map[string]string{
		"Origin":                         "http://localhost:3000",
		"Access-Control-Request-Headers": "idempotency-key, content-type, authorization",
	})
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", resp.StatusCode)
	}
	allowHeaders := strings.ToLower(resp.Header.Get("Access-Control-Allow-Headers"))
	if !strings.Contains(allowHeaders, "idempotency-key") {
		t.Fatalf("Access-Control-Allow-Headers = %q, want containing idempotency-key", resp.Header.Get("Access-Control-Allow-Headers"))
	}
}
