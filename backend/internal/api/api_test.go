package api

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"tatkal/internal/accounts"
	"tatkal/internal/booking"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/token"
)

const testAdminAuth = "Bearer test-admin-key"

func TestEndToEndRevampFlow(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	tokenValue := issueToken(t, server.URL, map[string]any{
		"subject":     "user-1",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})

	initialAvailability := getAvailability(t, server.URL, "12001", "SL", "NDLS", "ALD", "2026-08-24")
	ticket := postBooking(t, server.URL, map[string]any{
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

	server := newTestServer(t, 1)
	defer server.Close()

	tokenValue := issueToken(t, server.URL, map[string]any{
		"subject":     "user-2",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})

	initialAvailability := getAvailability(t, server.URL, "12001", "SL", "NDLS", "ALD", "2026-08-24")
	_ = postBooking(t, server.URL, map[string]any{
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

func TestFeedDashboardAndVisualizerEndpoints(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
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

	server := newTestServer(t, 0)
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

	server := newTestServer(t, 0)
	defer server.Close()

	tokenValue := issueToken(t, server.URL, map[string]any{
		"subject":     "user-3",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})
	_ = postBooking(t, server.URL, map[string]any{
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

func TestWaitlistFreezeAndChartEndpoints(t *testing.T) {
	t.Parallel()

	server := newCustomTestServer(t, 0, []inventory.TrainProfile{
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

	_ = postJSONWithHeaders(t, server.URL+"/chart/freeze", map[string]any{
		"train_number":        "22222",
		"class_code":          "SL",
		"journey_date":        "2026-08-24",
		"release_to_waitlist": true,
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusOK)
	_ = waitForStatus(t, server.URL, "idem-wait-api", booking.StatusChartFrozen)

	postBooking(t, server.URL, map[string]any{
		"train_number":     "22222",
		"class_code":       "SL",
		"origin_code":      "AAA",
		"destination_code": "BBB",
		"journey_date":     "2026-08-24",
		"user_id":          "frozen-user",
		"amount_paise":     1000,
		"idempotency_key":  "idem-frozen-api",
		"booking_token":    frozenToken,
	}, http.StatusConflict)

}

func TestWindowBeaconEndpoint(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	beacon := getJSON(t, server.URL+"/window/beacon", nil)
	if beacon["beacon"] == "" {
		t.Fatalf("window beacon missing: %v", beacon)
	}
}

func TestAdminEndpointsRequireAuthorization(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	postJSON(t, server.URL+"/tokens/issue", map[string]any{
		"subject":     "user-1",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	}, http.StatusUnauthorized)

	postJSON(t, server.URL+"/chart/freeze", map[string]any{
		"train_number":        "12001",
		"class_code":          "SL",
		"journey_date":        "2026-08-24",
		"release_to_waitlist": false,
	}, http.StatusUnauthorized)
}

func TestWalletEndpointsRequireAuthorization(t *testing.T) {
	t.Parallel()

	server := newWalletTestServer(t)
	defer server.Close()

	postJSON(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"reference":       "unauthorized-topup",
		"idempotency_key": "unauthorized-topup-key",
	}, http.StatusUnauthorized)
	postJSON(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"ttl_seconds":     600,
		"idempotency_key": "unauthorized-auth-key",
	}, http.StatusUnauthorized)

	req, err := http.NewRequest(http.MethodGet, server.URL+"/wallet?user_id=user-1", nil)
	if err != nil {
		t.Fatalf("http.NewRequest() error = %v", err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("GET /wallet error = %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("GET /wallet status = %d, want %d", resp.StatusCode, http.StatusUnauthorized)
	}
}

func TestWalletEndpointErrors(t *testing.T) {
	t.Parallel()

	server := newWalletTestServer(t)
	defer server.Close()

	postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    0,
		"reference":       "zero-topup",
		"idempotency_key": "zero-topup-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusBadRequest)

	postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"reference":       "ok-topup",
		"idempotency_key": "ok-topup-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)

	postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "missing-user",
		"amount_paise":    1000,
		"ttl_seconds":     600,
		"idempotency_key": "missing-user-auth-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusConflict)

	postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    5000,
		"ttl_seconds":     600,
		"idempotency_key": "insufficient-auth-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusConflict)

	req, err := http.NewRequest(http.MethodGet, server.URL+"/wallet?user_id=never-seen-user", nil)
	if err != nil {
		t.Fatalf("http.NewRequest() error = %v", err)
	}
	req.Header.Set("Authorization", testAdminAuth)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("GET /wallet error = %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("GET /wallet missing user status = %d, want %d", resp.StatusCode, http.StatusNotFound)
	}
}

func TestBookingStatusNotFound(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	resp, err := http.Get(server.URL + "/bookings/status?idempotency_key=missing")
	if err != nil {
		t.Fatalf("GET /bookings/status error = %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("GET /bookings/status status = %d, want %d", resp.StatusCode, http.StatusNotFound)
	}
}

func TestAvailabilityRejectsInvalidDate(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	resp, err := http.Get(server.URL + "/availability?train_number=12001&class_code=SL&origin_code=NDLS&destination_code=ALD&journey_date=2026/08/24")
	if err != nil {
		t.Fatalf("GET /availability error = %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("GET /availability invalid date status = %d, want %d", resp.StatusCode, http.StatusBadRequest)
	}
}

func TestAvailabilityRejectsInvalidRoute(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	resp, err := http.Get(server.URL + "/availability?train_number=12001&class_code=SL&origin_code=ALD&destination_code=NDLS&journey_date=2026-08-24")
	if err != nil {
		t.Fatalf("GET /availability error = %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("GET /availability invalid route status = %d, want %d", resp.StatusCode, http.StatusBadRequest)
	}
}

func TestChartFreezeRejectsInvalidInput(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	postJSONWithHeaders(t, server.URL+"/chart/freeze", map[string]any{
		"train_number":        "12001",
		"class_code":          "SL",
		"journey_date":        "2026/08/24",
		"release_to_waitlist": false,
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusBadRequest)

	postJSONWithHeaders(t, server.URL+"/chart/freeze", map[string]any{
		"train_number":        "99999",
		"class_code":          "SL",
		"journey_date":        "2026-08-24",
		"release_to_waitlist": false,
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusBadRequest)
}

func TestBookingRejectsInvalidTokensAndReplay(t *testing.T) {
	t.Parallel()

	server := newWalletTestServer(t)
	defer server.Close()

	postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    3000,
		"reference":       "token-rejection-topup",
		"idempotency_key": "token-rejection-topup-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)

	validPayment := postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"ttl_seconds":     600,
		"idempotency_key": "valid-payment-auth-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)["token"].(string)

	validBooking := issueToken(t, server.URL, map[string]any{
		"subject":     "user-1",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})

	postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-missing-payment-token",
		"booking_token":    validBooking,
	}, http.StatusBadRequest)

	postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-invalid-booking-token",
		"booking_token":    "bad-token",
		"payment_token":    validPayment,
	}, http.StatusUnauthorized)

	postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-invalid-payment-token",
		"booking_token":    validBooking,
		"payment_token":    "bad-token",
	}, http.StatusUnauthorized)

	shortPayment := postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"ttl_seconds":     1,
		"idempotency_key": "short-payment-auth-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)["token"].(string)
	time.Sleep(1100 * time.Millisecond)
	postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-expired-payment-token",
		"booking_token":    validBooking,
		"payment_token":    shortPayment,
	}, http.StatusUnauthorized)

	idempotentPayment := postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"ttl_seconds":     600,
		"idempotency_key": "idempotent-payment-auth-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)["token"].(string)
	idempotentBooking := issueToken(t, server.URL, map[string]any{
		"subject":     "user-1",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})
	first := postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-api-replay",
		"booking_token":    idempotentBooking,
		"payment_token":    idempotentPayment,
	}, http.StatusAccepted, http.StatusCreated)
	second := postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-api-replay",
		"booking_token":    idempotentBooking,
		"payment_token":    idempotentPayment,
	}, http.StatusAccepted, http.StatusCreated)
	if first["pnr"] != second["pnr"] {
		t.Fatalf("idempotent replay pnr mismatch: %v vs %v", first["pnr"], second["pnr"])
	}
}

func TestBookingRejectsBadRequestShapes(t *testing.T) {
	t.Parallel()

	server := newWalletTestServer(t)
	defer server.Close()

	postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    3000,
		"reference":       "shape-topup",
		"idempotency_key": "shape-topup-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)
	paymentToken := postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"ttl_seconds":     600,
		"idempotency_key": "shape-auth-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)["token"].(string)
	bookingToken := issueToken(t, server.URL, map[string]any{
		"subject":     "user-1",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})

	longKey := strings.Repeat("x", 129)
	postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  longKey,
		"booking_token":    bookingToken,
		"payment_token":    paymentToken,
	}, http.StatusBadRequest)

	postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "ALD",
		"destination_code": "NDLS",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-invalid-route",
		"booking_token":    bookingToken,
		"payment_token":    paymentToken,
	}, http.StatusBadRequest)

	postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026/08/24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-invalid-date",
		"booking_token":    bookingToken,
		"payment_token":    paymentToken,
	}, http.StatusBadRequest)
}

func TestDecodeJSONRejectsMalformedUnknownAndOversizedBodies(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	for _, tc := range []struct {
		name string
		url  string
		body string
	}{
		{
			name: "malformed_json",
			url:  server.URL + "/tokens/issue",
			body: `{"subject":"user-1"`,
		},
		{
			name: "unknown_field",
			url:  server.URL + "/tokens/issue",
			body: `{"subject":"user-1","class_code":"SL","entitlement":1,"ttl_seconds":600,"unexpected":true}`,
		},
		{
			name: "oversized_body",
			url:  server.URL + "/tokens/issue",
			body: fmt.Sprintf(`{"subject":"%s","class_code":"SL","entitlement":1,"ttl_seconds":600}`, strings.Repeat("x", 1<<20)),
		},
	} {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			status, _, err := doRawJSONRequest(http.MethodPost, tc.url, tc.body, map[string]string{
				"Authorization": testAdminAuth,
			})
			if err != nil {
				t.Fatalf("doRawJSONRequest() error = %v", err)
			}
			if status != http.StatusBadRequest {
				t.Fatalf("status = %d, want %d", status, http.StatusBadRequest)
			}
		})
	}
}

func TestIssueTokenValidationAndExpiry(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	postJSONWithHeaders(t, server.URL+"/tokens/issue", map[string]any{
		"subject":     "",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusBadRequest)

	shortTokenResp := postJSONWithHeaders(t, server.URL+"/tokens/issue", map[string]any{
		"subject":     "user-1",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 1,
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)
	time.Sleep(1100 * time.Millisecond)

	postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-expired-booking-token",
		"booking_token":    shortTokenResp["token"].(string),
	}, http.StatusUnauthorized)
}

func TestDrawVerifyRejectsWrongHash(t *testing.T) {
	t.Parallel()

	server := newTestServer(t, 0)
	defer server.Close()

	body := postJSON(t, server.URL+"/draw/verify", map[string]any{
		"applicants":    []string{"u1", "u2", "u3"},
		"seed":          42,
		"expected_hash": "not-the-right-hash",
	}, http.StatusOK)
	if body["ok"].(bool) {
		t.Fatalf("draw verify ok = true, want false")
	}
}

func TestWalletTopupAuthorizeAndBookFlow(t *testing.T) {
	t.Parallel()

	server := newWalletTestServer(t)
	defer server.Close()

	_ = postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    2500,
		"reference":       "test-topup",
		"idempotency_key": "wallet-api-topup-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)

	balance := getJSONWithHeaders(t, server.URL+"/wallet?user_id=user-1", map[string]string{"Authorization": testAdminAuth})
	if int(balance["available_paise"].(float64)) != 2500 {
		t.Fatalf("available_paise = %v, want 2500", balance["available_paise"])
	}

	paymentAuth := postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"ttl_seconds":     600,
		"idempotency_key": "wallet-api-auth-key",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)
	paymentToken := paymentAuth["token"].(string)

	bookingToken := issueToken(t, server.URL, map[string]any{
		"subject":     "user-1",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})
	_ = postBooking(t, server.URL, map[string]any{
		"train_number":     "12001",
		"class_code":       "SL",
		"origin_code":      "NDLS",
		"destination_code": "ALD",
		"journey_date":     "2026-08-24",
		"user_id":          "user-1",
		"amount_paise":     1000,
		"idempotency_key":  "idem-wallet-api",
		"booking_token":    bookingToken,
		"payment_token":    paymentToken,
	}, http.StatusAccepted, http.StatusCreated)
	_ = waitForStatus(t, server.URL, "idem-wallet-api", booking.StatusConfirmed)

	finalBalance := getJSONWithHeaders(t, server.URL+"/wallet?user_id=user-1", map[string]string{"Authorization": testAdminAuth})
	if int(finalBalance["available_paise"].(float64)) != 1500 {
		t.Fatalf("available_paise after booking = %v, want 1500", finalBalance["available_paise"])
	}
	if int(finalBalance["held_paise"].(float64)) != 0 {
		t.Fatalf("held_paise after booking = %v, want 0", finalBalance["held_paise"])
	}
}

func TestWalletTopupIsIdempotentAndRejectsMismatches(t *testing.T) {
	t.Parallel()

	server := newWalletTestServer(t)
	defer server.Close()

	first := postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    2500,
		"reference":       "idem-topup",
		"idempotency_key": "wallet-topup-idem",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)
	if int(first["available_paise"].(float64)) != 2500 {
		t.Fatalf("first available_paise = %v, want 2500", first["available_paise"])
	}

	second := postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    2500,
		"reference":       "idem-topup",
		"idempotency_key": "wallet-topup-idem",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)
	if int(second["available_paise"].(float64)) != 2500 {
		t.Fatalf("replay available_paise = %v, want 2500", second["available_paise"])
	}

	postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    2600,
		"reference":       "idem-topup",
		"idempotency_key": "wallet-topup-idem",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusConflict)
}

func TestWalletAuthorizationIsIdempotentAndRejectsMismatches(t *testing.T) {
	t.Parallel()

	server := newWalletTestServer(t)
	defer server.Close()

	_ = postJSONWithHeaders(t, server.URL+"/wallet/topups", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    3000,
		"reference":       "auth-topup",
		"idempotency_key": "auth-topup-idem",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)

	first := postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"ttl_seconds":     600,
		"idempotency_key": "wallet-auth-idem",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)
	second := postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1000,
		"ttl_seconds":     600,
		"idempotency_key": "wallet-auth-idem",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusCreated)
	if first["token"] != second["token"] {
		t.Fatalf("authorization replay token mismatch: %v vs %v", first["token"], second["token"])
	}

	balance := getJSONWithHeaders(t, server.URL+"/wallet?user_id=user-1", map[string]string{"Authorization": testAdminAuth})
	if int(balance["available_paise"].(float64)) != 2000 || int(balance["held_paise"].(float64)) != 1000 {
		t.Fatalf("balance after auth replay = %v, want available=2000 held=1000", balance)
	}

	postJSONWithHeaders(t, server.URL+"/wallet/authorizations", map[string]any{
		"user_id":         "user-1",
		"amount_paise":    1200,
		"ttl_seconds":     600,
		"idempotency_key": "wallet-auth-idem",
	}, map[string]string{"Authorization": testAdminAuth}, http.StatusConflict)
}

func TestFeedLimiterUsesTokenBucket(t *testing.T) {
	t.Parallel()

	app := &App{}
	for i := range app.feedLimiter {
		app.feedLimiter[i].buckets = make(map[string]*feedBucket)
	}

	start := time.Date(2026, time.August, 24, 10, 0, 0, 0, time.UTC)
	for i := 0; i < 60; i++ {
		if !app.allowFeedRequestAt("demo", start) {
			t.Fatalf("allowFeedRequestAt() rejected request %d before capacity", i+1)
		}
	}
	if app.allowFeedRequestAt("demo", start) {
		t.Fatal("allowFeedRequestAt() allowed request beyond capacity")
	}
	if !app.allowFeedRequestAt("demo", start.Add(time.Second)) {
		t.Fatal("allowFeedRequestAt() did not refill after one second")
	}
}

func TestFeedLimiterEvictsIdleBuckets(t *testing.T) {
	t.Parallel()

	app := &App{}
	for i := range app.feedLimiter {
		app.feedLimiter[i].buckets = make(map[string]*feedBucket)
	}

	start := time.Date(2026, time.August, 24, 10, 0, 0, 0, time.UTC)
	if !app.allowFeedRequestAt("demo", start) {
		t.Fatal("allowFeedRequestAt() = false, want true")
	}
	shard := app.feedShardFor("demo")
	if len(shard.buckets) != 1 {
		t.Fatalf("len(shard.buckets) = %d, want 1", len(shard.buckets))
	}

	triggerKey := ""
	for i := 0; i < 1024; i++ {
		candidate := "demo-trigger-" + strconv.Itoa(i)
		if app.feedShardFor(candidate) == shard {
			triggerKey = candidate
			break
		}
	}
	if triggerKey == "" {
		t.Fatal("failed to find same-shard trigger key")
	}
	if !app.allowFeedRequestAt(triggerKey, start.Add(6*time.Minute)) {
		t.Fatal("allowFeedRequestAt() = false for eviction trigger, want true")
	}
	if _, ok := shard.buckets["demo"]; ok {
		t.Fatal("demo bucket still present after eviction")
	}
}

func TestBookingRejectsInvalidBeaconProof(t *testing.T) {
	t.Parallel()

	server := newCustomTestServer(t, 0, []inventory.TrainProfile{{
		Number: "22222",
		Name:   "Booking Test Express",
		Stops: []inventory.Stop{
			{Code: "AAA", Name: "Alpha", Sequence: 1},
			{Code: "BBB", Name: "Bravo", Sequence: 2},
		},
		Classes: []inventory.Class{{
			Code: "SL",
			Coaches: []inventory.Coach{
				{ID: "S1", Berths: 1},
			},
		}},
	}})
	defer server.Close()

	bookingToken := issueToken(t, server.URL, map[string]any{
		"subject":     "beacon-user",
		"class_code":  "SL",
		"entitlement": 1,
		"ttl_seconds": 600,
	})

	postJSON(t, server.URL+"/bookings", map[string]any{
		"train_number":     "22222",
		"class_code":       "SL",
		"origin_code":      "AAA",
		"destination_code": "BBB",
		"journey_date":     "2026-08-24",
		"user_id":          "beacon-user",
		"amount_paise":     1000,
		"idempotency_key":  "idem-invalid-proof",
		"booking_token":    bookingToken,
		"beacon_proof":     "deadbeef",
	}, http.StatusUnauthorized)
}

func newTestServer(t *testing.T, failureRate float64) *httptest.Server {
	t.Helper()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	return newCustomTestServer(t, failureRate, trains)
}

func newWalletTestServer(t *testing.T) *httptest.Server {
	t.Helper()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	registry, err := booking.NewInventoryRegistry(trains, booking.RegistryOptions{DataDir: t.TempDir(), SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	metricsRegistry := metrics.NewRegistry()
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	wallet, err := payment.NewWalletService("wallet-secret", newAPIWalletStore())
	if err != nil {
		t.Fatalf("NewWalletService() error = %v", err)
	}
	admission, err := booking.NewAdmissionWindow(booking.OrderArrival, time.Now(), 128, 0, 2048)
	if err != nil {
		t.Fatalf("NewAdmissionWindow() error = %v", err)
	}
	revamp, err := booking.NewRevampService(registry, wallet, tokens, metricsRegistry, time.Second, booking.RevampOptions{
		OrderPolicy: booking.OrderArrival,
		Admission:   admission,
	})
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}
	app, err := NewApp(revamp, registry, metricsRegistry, tokens, AppOptions{
		AdminKey: "test-admin-key",
		Wallet:   wallet,
	})
	if err != nil {
		t.Fatalf("NewApp() error = %v", err)
	}
	return httptest.NewServer(app.Handler())
}

func newCustomTestServer(t *testing.T, failureRate float64, trains []inventory.TrainProfile) *httptest.Server {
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
	admission, err := booking.NewAdmissionWindow(booking.OrderArrival, time.Now(), 128, 0, 2048)
	if err != nil {
		t.Fatalf("NewAdmissionWindow() error = %v", err)
	}
	revamp, err := booking.NewRevampService(registry, gateway, tokens, metricsRegistry, time.Second, booking.RevampOptions{
		OrderPolicy: booking.OrderArrival,
		Admission:   admission,
	})
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}
	app, err := NewApp(revamp, registry, metricsRegistry, tokens, AppOptions{
		AdminKey: "test-admin-key",
	})
	if err != nil {
		t.Fatalf("NewApp() error = %v", err)
	}

	return httptest.NewServer(app.Handler())
}

func issueToken(t *testing.T, baseURL string, payload map[string]any) string {
	t.Helper()
	body := postJSONWithHeaders(t, baseURL+"/tokens/issue", payload, map[string]string{
		"Authorization": testAdminAuth,
	}, http.StatusCreated)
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
	tokenValue, ok := payload["booking_token"].(string)
	if ok {
		idempotencyKey, _ := payload["idempotency_key"].(string)
		beacon := getJSON(t, baseURL+"/window/beacon", nil)
		payload["beacon_proof"] = beaconProof(beacon["beacon"].(string), tokenValue, idempotencyKey)
	}
	return postJSON(t, baseURL+"/bookings", payload, wantStatus...)
}

func waitForStatus(t *testing.T, baseURL, idempotencyKey, wantStatus string) map[string]any {
	t.Helper()

	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		resp, err := http.Get(baseURL + "/bookings/status?idempotency_key=" + idempotencyKey)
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
	resp, err := http.Get(baseURL + "/metrics/summary")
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
	return postJSONWithHeaders(t, url, payload, nil, wantStatus...)
}

func postJSONWithHeaders(t *testing.T, url string, payload map[string]any, headers map[string]string, wantStatus ...int) map[string]any {
	t.Helper()

	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("json.Marshal() error = %v", err)
	}
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("http.NewRequest() error = %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	resp, err := http.DefaultClient.Do(req)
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

func getJSONWithHeaders(t *testing.T, url string, headers map[string]string) map[string]any {
	t.Helper()
	return getJSON(t, url, headers)
}

func doRawJSONRequest(method, url, body string, headers map[string]string) (int, string, error) {
	req, err := http.NewRequest(method, url, bytes.NewBufferString(body))
	if err != nil {
		return 0, "", err
	}
	req.Header.Set("Content-Type", "application/json")
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return 0, "", err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return 0, "", err
	}
	return resp.StatusCode, string(raw), nil
}

type apiWalletAccountState struct {
	available int64
	held      int64
}

type apiWalletHoldState struct {
	userID      string
	amountPaise int64
	status      string
	reference   string
	expiresAt   time.Time
	capturedAt  time.Time
	releasedAt  time.Time
	bookingRef  string
}

type apiWalletStore struct {
	mu       sync.Mutex
	accounts map[string]*apiWalletAccountState
	holds    map[string]*apiWalletHoldState
	topups   map[string]accounts.WalletTopUp
}

func newAPIWalletStore() *apiWalletStore {
	return &apiWalletStore{
		accounts: make(map[string]*apiWalletAccountState),
		holds:    make(map[string]*apiWalletHoldState),
		topups:   make(map[string]accounts.WalletTopUp),
	}
}

func (s *apiWalletStore) TopUpWallet(_ context.Context, topUp accounts.WalletTopUp) (accounts.WalletAccount, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if existing, ok := s.topups[topUp.ID]; ok {
		if existing.UserID != topUp.UserID || existing.AmountPaise != topUp.AmountPaise || existing.Reference != topUp.Reference {
			return accounts.WalletAccount{}, accounts.ErrIdempotencyConflict
		}
		account := s.ensure(topUp.UserID)
		return accounts.WalletAccount{UserID: topUp.UserID, AvailablePaise: account.available, HeldPaise: account.held, UpdatedAt: time.Now().UTC()}, nil
	}

	account := s.ensure(topUp.UserID)
	account.available += topUp.AmountPaise
	s.topups[topUp.ID] = topUp
	return accounts.WalletAccount{UserID: topUp.UserID, AvailablePaise: account.available, HeldPaise: account.held, UpdatedAt: time.Now().UTC()}, nil
}

func (s *apiWalletStore) WalletBalance(_ context.Context, userID string) (accounts.WalletAccount, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	account := s.accounts[userID]
	if account == nil {
		return accounts.WalletAccount{}, accounts.ErrWalletNotFound
	}
	return accounts.WalletAccount{UserID: userID, AvailablePaise: account.available, HeldPaise: account.held, UpdatedAt: time.Now().UTC()}, nil
}

func (s *apiWalletStore) CreateWalletHold(_ context.Context, hold accounts.WalletHold) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if existing, ok := s.holds[hold.ID]; ok {
		if existing.userID != hold.UserID || existing.amountPaise != hold.AmountPaise || existing.reference != hold.Reference {
			return accounts.WalletHold{}, accounts.ErrIdempotencyConflict
		}
		return accounts.WalletHold{
			ID:          hold.ID,
			UserID:      existing.userID,
			AmountPaise: existing.amountPaise,
			Status:      existing.status,
			Reference:   existing.reference,
			ExpiresAt:   existing.expiresAt,
			UpdatedAt:   time.Now().UTC(),
		}, nil
	}

	account := s.ensure(hold.UserID)
	if account.available < hold.AmountPaise {
		return accounts.WalletHold{}, accounts.ErrInsufficientFunds
	}
	account.available -= hold.AmountPaise
	account.held += hold.AmountPaise
	s.holds[hold.ID] = &apiWalletHoldState{
		userID:      hold.UserID,
		amountPaise: hold.AmountPaise,
		status:      accounts.WalletHoldStatusHeld,
		reference:   hold.Reference,
		expiresAt:   hold.ExpiresAt,
	}
	hold.Status = accounts.WalletHoldStatusHeld
	hold.CreatedAt = time.Now().UTC()
	hold.UpdatedAt = hold.CreatedAt
	return hold, nil
}

func (s *apiWalletStore) CaptureWalletHold(_ context.Context, holdID, bookingRef string) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	hold := s.holds[holdID]
	if hold == nil {
		return accounts.WalletHold{}, accounts.ErrWalletNotFound
	}
	if hold.status == accounts.WalletHoldStatusReleased {
		return accounts.WalletHold{}, accounts.ErrHoldReleased
	}
	account := s.ensure(hold.userID)
	account.held -= hold.amountPaise
	hold.status = accounts.WalletHoldStatusCaptured
	hold.bookingRef = bookingRef
	hold.capturedAt = time.Now().UTC()
	return accounts.WalletHold{
		ID:          holdID,
		UserID:      hold.userID,
		AmountPaise: hold.amountPaise,
		Status:      hold.status,
		Reference:   hold.reference,
		BookingRef:  bookingRef,
		ExpiresAt:   hold.expiresAt,
		CapturedAt:  sqlNullTime(hold.capturedAt),
		UpdatedAt:   time.Now().UTC(),
	}, nil
}

func (s *apiWalletStore) ReleaseWalletHold(_ context.Context, holdID, reason string) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	hold := s.holds[holdID]
	if hold == nil {
		return accounts.WalletHold{}, accounts.ErrWalletNotFound
	}
	if hold.status == accounts.WalletHoldStatusCaptured {
		return accounts.WalletHold{}, accounts.ErrHoldCaptured
	}
	account := s.ensure(hold.userID)
	account.held -= hold.amountPaise
	account.available += hold.amountPaise
	hold.status = accounts.WalletHoldStatusReleased
	hold.releasedAt = time.Now().UTC()
	return accounts.WalletHold{
		ID:            holdID,
		UserID:        hold.userID,
		AmountPaise:   hold.amountPaise,
		Status:        hold.status,
		Reference:     hold.reference,
		ReleaseReason: reason,
		ExpiresAt:     hold.expiresAt,
		ReleasedAt:    sqlNullTime(hold.releasedAt),
		UpdatedAt:     time.Now().UTC(),
	}, nil
}

func (s *apiWalletStore) ensure(userID string) *apiWalletAccountState {
	account := s.accounts[userID]
	if account == nil {
		account = &apiWalletAccountState{}
		s.accounts[userID] = account
	}
	return account
}

func sqlNullTime(value time.Time) sql.NullTime {
	return sql.NullTime{Time: value, Valid: !value.IsZero()}
}

func beaconProof(beacon, tok, key string) string {
	sum := sha256.Sum256([]byte(beacon + "\x00" + tok + "\x00" + key))
	return hex.EncodeToString(sum[:])
}
