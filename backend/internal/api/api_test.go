package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"tatkal/internal/booking"
	"tatkal/internal/cluster"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/token"
)

func TestEndToEndRevampFlow(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, "revamp", 0)
	defer server.Close()

	tokenValue := issueToken(t, server.URL, map[string]any{
		"subject":     "user-1",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})

	initialAvailability := getAvailability(t, server.URL, "12001", "SL", "NDLS", "ALD", "2026-08-24")
	ticket := postBooking(t, server.URL, map[string]any{
		"mode":             "revamp",
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-1",
		"booking_token":    tokenValue,
	}, http.StatusAccepted, http.StatusCreated)

	if ticket["status"] != booking.StatusPending {
		t.Fatalf("initial status = %v, want %q", ticket["status"], booking.StatusPending)
	}

	final := waitForStatus(t, server.URL, "idem-1", booking.StatusConfirmed)
	if final["payment_ref"] == "" {
		t.Fatal("payment_ref is empty, want non-empty")
	}

	afterAvailability := getAvailability(t, server.URL, "12001", "SL", "NDLS", "ALD", "2026-08-24")
	if afterAvailability != initialAvailability-1 {
		t.Fatalf("availability after booking = %d, want %d", afterAvailability, initialAvailability-1)
	}

	metricsSnapshot := getMetrics(t, server.URL)
	if !metricsSnapshot["invariant_ok"].(bool) {
		t.Fatalf("invariant_ok = false: %+v", metricsSnapshot)
	}
	overall := metricsSnapshot["overall"].(map[string]any)
	if int(overall["tickets_sold"].(float64)) < 1 {
		t.Fatalf("overall.tickets_sold = %v, want >= 1", overall["tickets_sold"])
	}
}

func TestEndToEndRevampCompensation(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, "revamp", 1)
	defer server.Close()

	tokenValue := issueToken(t, server.URL, map[string]any{
		"subject":     "user-2",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})

	initialAvailability := getAvailability(t, server.URL, "12001", "SL", "NDLS", "ALD", "2026-08-24")
	_ = postBooking(t, server.URL, map[string]any{
		"mode":             "revamp",
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-2",
		"amount_paise":     1000,
		"idempotency_key":  "idem-fail",
		"booking_token":    tokenValue,
	}, http.StatusAccepted, http.StatusCreated)

	final := waitForStatus(t, server.URL, "idem-fail", booking.StatusCompensated)
	if final["failure_reason"] == "" {
		t.Fatal("failure_reason is empty, want non-empty")
	}

	afterAvailability := getAvailability(t, server.URL, "12001", "SL", "NDLS", "ALD", "2026-08-24")
	if afterAvailability != initialAvailability {
		t.Fatalf("availability after compensation = %d, want %d", afterAvailability, initialAvailability)
	}
}

func TestLegacyBookingEndpoint(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, "legacy", 0)
	defer server.Close()

	ticket := postBooking(t, server.URL, map[string]any{
		"mode":             "legacy",
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "legacy-user",
		"amount_paise":     1000,
		"idempotency_key":  "legacy-idem",
	}, http.StatusCreated)

	if ticket["status"] != booking.StatusConfirmed {
		t.Fatalf("legacy status = %v, want %q", ticket["status"], booking.StatusConfirmed)
	}
}

func TestFeedDashboardAndVisualizerEndpoints(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, "revamp", 0)
	defer server.Close()

	feed := getJSON(t, server.URL+"/feed/availability?train_number=12001&class_code=SL&journey_date=2026-08-24", map[string]string{"X-API-Key": "demo"})
	if feed["train_number"] != "12001" {
		t.Fatalf("feed train_number = %v, want 12001", feed["train_number"])
	}

	fragmentation := getJSON(t, server.URL+"/visualizer/fragmentation?train_number=12001&class_code=SL&journey_date=2026-08-24", nil)
	rows := fragmentation["rows"].([]any)
	if len(rows) == 0 {
		t.Fatal("fragmentation rows empty")
	}

	dashboard := getJSON(t, server.URL+"/dashboard", nil)
	if dashboard["metrics"] == nil || dashboard["shards"] == nil {
		t.Fatalf("dashboard payload missing sections: %v", dashboard)
	}
}

func TestFairnessAndDrawEndpoints(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, "revamp", 0)
	defer server.Close()

	fairnessBody := postJSON(t, server.URL+"/fairness/progressive-fill", map[string]any{
		"legs":        2,
		"berth_count": 2,
		"demands": []map[string]any{
			{"id": "NDLS", "mask": 1, "want": 2},
			{"id": "CNB", "mask": 2, "want": 2},
			{"id": "THRU", "mask": 3, "want": 2},
		},
	}, http.StatusOK)
	if fairnessBody["jain_index"] == nil {
		t.Fatalf("fairness response missing jain_index: %v", fairnessBody)
	}

	commit := postJSON(t, server.URL+"/draw/commit", map[string]any{
		"applicants": []string{"u3", "u1", "u2"},
	}, http.StatusOK)
	verifyBody := postJSON(t, server.URL+"/draw/verify", map[string]any{
		"applicants":    []string{"u3", "u1", "u2"},
		"seed":          42,
		"expected_hash": commit["hash"],
	}, http.StatusOK)
	if !verifyBody["ok"].(bool) {
		t.Fatalf("draw verification failed: %v", verifyBody)
	}
}

func TestReconciliationEndpoint(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, "revamp", 0)
	defer server.Close()

	tokenValue := issueToken(t, server.URL, map[string]any{
		"subject":     "user-3",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})
	_ = postBooking(t, server.URL, map[string]any{
		"mode":             "revamp",
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-3",
		"amount_paise":     1000,
		"idempotency_key":  "idem-ledger",
		"booking_token":    tokenValue,
	}, http.StatusAccepted, http.StatusCreated)
	_ = waitForStatus(t, server.URL, "idem-ledger", booking.StatusConfirmed)

	reconciliation := getJSON(t, server.URL+"/reconciliation", nil)
	if !reconciliation["reconciliation_ok"].(bool) {
		t.Fatalf("reconciliation not ok: %v", reconciliation)
	}
}

func TestWaitlistFreezeAndClusterEndpoints(t *testing.T) {
	t.Parallel()

	server := newCustomTestServer(t, "revamp", 0, []inventory.TrainProfile{
		{
			Number: "22222",
			Name:   "Single Berth Test Express",
			Stops: []inventory.Stop{
				{Code: "AAA", Sequence: 1},
				{Code: "BBB", Sequence: 2},
			},
			Classes: []inventory.Class{
				{Code: "SL", Coaches: []inventory.Coach{{ID: "S1", Berths: 1}}},
			},
		},
	})
	defer server.Close()

	seatToken := issueToken(t, server.URL, map[string]any{
		"subject":     "seat-user",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})
	waitToken := issueToken(t, server.URL, map[string]any{
		"subject":     "wait-user",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})
	frozenToken := issueToken(t, server.URL, map[string]any{
		"subject":     "frozen-user",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})

	_ = postBooking(t, server.URL, map[string]any{
		"mode":             "revamp",
		"train_number":     "22222",
		"class_code":       "SL",
		"origin_code":      "AAA",
		"destination_code": "BBB",
		"journey_date":     "2026-08-24",
		"user_id":          "seat-user",
		"amount_paise":     1000,
		"idempotency_key":  "idem-seat-api",
		"booking_token":    seatToken,
	}, http.StatusAccepted, http.StatusCreated)
	_ = waitForStatus(t, server.URL, "idem-seat-api", booking.StatusConfirmed)

	waitlisted := postBooking(t, server.URL, map[string]any{
		"mode":             "revamp",
		"train_number":     "22222",
		"class_code":       "SL",
		"origin_code":      "AAA",
		"destination_code": "BBB",
		"journey_date":     "2026-08-24",
		"user_id":          "wait-user",
		"amount_paise":     1000,
		"idempotency_key":  "idem-wait-api",
		"booking_token":    waitToken,
		"auto_waitlist":    true,
	}, http.StatusAccepted, http.StatusCreated)
	if waitlisted["status"] != booking.StatusWaitlisted {
		t.Fatalf("waitlisted status = %v, want %q", waitlisted["status"], booking.StatusWaitlisted)
	}

	waitlist := getJSON(t, server.URL+"/waitlist?train_number=22222&class_code=SL&journey_date=2026-08-24", nil)
	entries := waitlist["entries"].([]any)
	if len(entries) == 0 {
		t.Fatal("waitlist entries empty")
	}

	_ = postJSON(t, server.URL+"/chart/freeze", map[string]any{
		"train_number":        "22222",
		"class_code":          "SL",
		"journey_date":        "2026-08-24",
		"release_to_waitlist": true,
	}, http.StatusOK)
	_ = waitForStatus(t, server.URL, "idem-wait-api", booking.StatusChartFrozen)

	postJSON(t, server.URL+"/bookings", map[string]any{
		"mode":             "revamp",
		"train_number":     "22222",
		"class_code":       "SL",
		"origin_code":      "AAA",
		"destination_code": "BBB",
		"journey_date":     "2026-08-24",
		"user_id":          "frozen-user",
		"amount_paise":     1000,
		"idempotency_key":  "idem-frozen-api",
		"booking_token":    frozenToken,
	}, http.StatusBadRequest)

	clusterStatus := getJSON(t, server.URL+"/cluster/status", nil)
	if clusterStatus["leader"] == nil {
		t.Fatalf("cluster status missing leader: %v", clusterStatus)
	}

	replicated := postJSON(t, server.URL+"/cluster/replicate", map[string]any{}, http.StatusOK)
	if replicated["leader"] == nil {
		t.Fatalf("cluster replicate missing leader: %v", replicated)
	}

	nodes := clusterStatus["nodes"].([]any)
	if len(nodes) < 2 {
		t.Fatalf("cluster has %d nodes, want >= 2", len(nodes))
	}
	nextLeader := nodes[1].(map[string]any)["name"]
	failover := postJSON(t, server.URL+"/cluster/failover", map[string]any{"leader": nextLeader}, http.StatusOK)
	if failover["leader"] != nextLeader {
		t.Fatalf("failover leader = %v, want %v", failover["leader"], nextLeader)
	}
}

func newTestServer(t *testing.T, mode string, failureRate float64) *httptest.Server {
	t.Helper()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	return newCustomTestServer(t, mode, failureRate, trains)
}

func newCustomTestServer(t *testing.T, mode string, failureRate float64, trains []inventory.TrainProfile) *httptest.Server {
	t.Helper()

	registry, err := booking.NewInventoryRegistry(trains, booking.RegistryOptions{DataDir: t.TempDir(), SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	metricsRegistry := metrics.NewRegistry()
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	gateway, err := payment.NewMockGateway(0, failureRate, 7)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}
	legacy, err := booking.NewLegacyService(trains, gateway, 3*time.Minute)
	if err != nil {
		t.Fatalf("NewLegacyService() error = %v", err)
	}
	revamp, err := booking.NewRevampService(registry, gateway, tokens, metricsRegistry, time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}
	app, err := NewApp(mode, legacy, revamp, registry, metricsRegistry, tokens)
	if err != nil {
		t.Fatalf("NewApp() error = %v", err)
	}
	clusterRuntime, err := cluster.New(trains, cluster.Options{
		BaseDir:   t.TempDir(),
		NodeNames: []string{"D", "B"},
		TokenKey:  "secret",
	})
	if err != nil {
		t.Fatalf("cluster.New() error = %v", err)
	}
	app.SetCluster(clusterRuntime)

	return httptest.NewServer(app.Handler())
}

func issueToken(t *testing.T, baseURL string, payload map[string]any) string {
	t.Helper()
	body := postJSON(t, baseURL+"/tokens/issue", payload, http.StatusCreated)
	return body["token"].(string)
}

func getAvailability(t *testing.T, baseURL, train, classCode, origin, destination, date string) int {
	t.Helper()
	resp, err := http.Get(baseURL + "/availability?train_number=" + train + "&class_code=" + classCode + "&origin_code=" + origin + "&destination_code=" + destination + "&journey_date=" + date)
	if err != nil {
		t.Fatalf("GET availability error = %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET availability status = %d, want %d", resp.StatusCode, http.StatusOK)
	}
	var body map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode availability response: %v", err)
	}
	return int(body["available"].(float64))
}

func postBooking(t *testing.T, baseURL string, payload map[string]any, wantStatus ...int) map[string]any {
	t.Helper()
	return postJSON(t, baseURL+"/bookings", payload, wantStatus...)
}

func waitForStatus(t *testing.T, baseURL, idempotencyKey, wantStatus string) map[string]any {
	t.Helper()

	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		resp, err := http.Get(baseURL + "/bookings/status?mode=revamp&idempotency_key=" + idempotencyKey)
		if err != nil {
			t.Fatalf("GET status error = %v", err)
		}
		if resp.StatusCode == http.StatusOK {
			var body map[string]any
			if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
				resp.Body.Close()
				t.Fatalf("decode status response: %v", err)
			}
			resp.Body.Close()
			if body["status"] == wantStatus {
				return body
			}
		} else {
			resp.Body.Close()
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("booking %s did not reach status %q before deadline", idempotencyKey, wantStatus)
	return nil
}

func getMetrics(t *testing.T, baseURL string) map[string]any {
	t.Helper()
	resp, err := http.Get(baseURL + "/metrics")
	if err != nil {
		t.Fatalf("GET metrics error = %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET metrics status = %d, want %d", resp.StatusCode, http.StatusOK)
	}
	var body map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode metrics response: %v", err)
	}
	return body
}

func postJSON(t *testing.T, url string, payload map[string]any, wantStatus ...int) map[string]any {
	t.Helper()

	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("json.Marshal() error = %v", err)
	}
	resp, err := http.Post(url, "application/json", bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("POST %s error = %v", url, err)
	}
	defer resp.Body.Close()
	if !containsStatus(resp.StatusCode, wantStatus) {
		var body map[string]any
		_ = json.NewDecoder(resp.Body).Decode(&body)
		t.Fatalf("POST %s status = %d, want %v, body=%v", url, resp.StatusCode, wantStatus, body)
	}
	var body map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode %s response: %v", url, err)
	}
	return body
}

func containsStatus(got int, want []int) bool {
	for _, status := range want {
		if got == status {
			return true
		}
	}
	return false
}

func getJSON(t *testing.T, url string, headers map[string]string) map[string]any {
	t.Helper()

	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		t.Fatalf("http.NewRequest() error = %v", err)
	}
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("GET %s error = %v", url, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		var body map[string]any
		_ = json.NewDecoder(resp.Body).Decode(&body)
		t.Fatalf("GET %s status = %d, want %d, body=%v", url, resp.StatusCode, http.StatusOK, body)
	}
	var body map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode %s response: %v", url, err)
	}
	return body
}
