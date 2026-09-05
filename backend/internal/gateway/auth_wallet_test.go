package gateway

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/prometheus/client_golang/prometheus"

	"tatkal/internal/accounts"
	authsvc "tatkal/internal/auth"
	"tatkal/internal/booking"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

const authTestSecret = "gateway-auth-test-secret"

type gatewayAuthWalletHarness struct {
	t           *testing.T
	server      *httptest.Server
	registry    *booking.InventoryRegistry
	revamp      *booking.RevampService
	walletStore *gatewayWalletStore
	tokens      *token.Service
	admission   *booking.AdmissionWindow
}

func newGatewayAuthWalletHarness(t *testing.T) *gatewayAuthWalletHarness {
	return newGatewayAuthWalletHarnessWithOptions(t, booking.OrderArrival, nil, "")
}

func newGatewayAuthWalletHarnessWithOptions(t *testing.T, orderPolicy booking.OrderPolicy, admission *booking.AdmissionWindow, windowFeedPath string) *gatewayAuthWalletHarness {
	t.Helper()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	bookingStore := store.NewMemoryStore()
	registry, err := booking.NewInventoryRegistry(trains, booking.RegistryOptions{Store: bookingStore, SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	tokenService, err := token.NewService("test-signing-key")
	if err != nil {
		t.Fatalf("token.NewService() error = %v", err)
	}
	walletStore := newGatewayWalletStore()
	walletStore.accounts["user_000001"] = &gatewayWalletAccountState{available: 300000}
	wallet, err := payment.NewWalletService("wallet-secret", walletStore)
	if err != nil {
		t.Fatalf("payment.NewWalletService() error = %v", err)
	}
	metricsRegistry := metrics.NewRegistry()
	revamp, err := booking.NewRevampService(registry, wallet, tokenService, metricsRegistry, 2*time.Second, booking.RevampOptions{
		OrderPolicy:             orderPolicy,
		Admission:               admission,
		SettlementRecoveryEvery: 25 * time.Millisecond,
		SettlementRecoveryBatch: 32,
	})
	if err != nil {
		t.Fatalf("booking.NewRevampService() error = %v", err)
	}
	authService, err := authsvc.New(authsvc.Config{
		Secret:   authTestSecret,
		Mode:     "jwt",
		Now:      func() time.Time { return fixedNow },
		Registry: prometheus.NewRegistry(),
	})
	if err != nil {
		t.Fatalf("auth.New() error = %v", err)
	}
	gw, err := New(Config{
		Registry:       registry,
		Revamp:         revamp,
		Metrics:        metricsRegistry,
		Tokens:         tokenService,
		Trains:         trains,
		AppOrigin:      testAppOrigin,
		Clock:          func() time.Time { return fixedNow },
		Auth:           authService,
		Wallet:         wallet,
		WindowFeedPath: windowFeedPath,
	})
	if err != nil {
		t.Fatalf("gateway.New() error = %v", err)
	}
	server := httptest.NewServer(gw.Handler())
	t.Cleanup(server.Close)
	return &gatewayAuthWalletHarness{
		t:           t,
		server:      server,
		registry:    registry,
		revamp:      revamp,
		walletStore: walletStore,
		tokens:      tokenService,
		admission:   revamp.Admission(),
	}
}

func (h *gatewayAuthWalletHarness) url(path string) string {
	return h.server.URL + path
}

func (h *gatewayAuthWalletHarness) accessToken(userID string, expiresAt time.Time) string {
	h.t.Helper()
	raw, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"sub": userID,
		"iat": fixedNow.Unix(),
		"exp": expiresAt.Unix(),
		"jti": "jwt-" + userID,
	}).SignedString([]byte(authTestSecret))
	if err != nil {
		h.t.Fatalf("sign access token: %v", err)
	}
	return raw
}

func (h *gatewayAuthWalletHarness) registryRevampTicket(idempotencyKey string) (booking.Ticket, error, bool) {
	h.t.Helper()
	return h.revamp.Get(idempotencyKey)
}

func TestSessionGetWarmWithAuthAccessToken(t *testing.T) {
	t.Parallel()
	h := newGatewayAuthWalletHarness(t)

	resp := doRequestWithHeaders(t, http.MethodGet, h.url("/api/session"), nil, map[string]string{
		"Authorization": "Bearer " + h.accessToken("user_000001", fixedNow.Add(10*time.Minute)),
	})
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out sessionResponseJSON
	decodeInto(t, raw, &out)
	if out.State != sessionStateWarm {
		t.Fatalf("state = %q, want %q", out.State, sessionStateWarm)
	}
	if out.ExpiresAt <= 0 {
		t.Fatalf("expiresAt = %d, want > 0", out.ExpiresAt)
	}
}

func TestArmRequiresAuthWhenConfigured(t *testing.T) {
	t.Parallel()
	h := newGatewayAuthWalletHarness(t)

	resp := doRequest(t, http.MethodPost, h.url("/api/arm"), armRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      "2026-08-28",
	})
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401; body = %s", resp.StatusCode, raw)
	}
	var envelope apiError
	decodeInto(t, raw, &envelope)
	if envelope.Message != msgSignInRequired {
		t.Fatalf("message = %q, want %q", envelope.Message, msgSignInRequired)
	}
}

func TestBookWithWalletGatewayAndAuthToken(t *testing.T) {
	t.Parallel()
	journeyDate := "2026-08-28"
	h := newGatewayAuthWalletHarnessWithOptions(t, booking.OrderArrival, nil, writeGatewayWindowFeed(t, windowFeedEntry{
		TrainID:     "20686",
		ClassCode:   "SL",
		Date:        journeyDate,
		BookingDate: "2026-08-27",
		OpensAt:     fixedNow.Add(-time.Minute).Format(time.RFC3339),
		ClosesAt:    fixedNow.Add(time.Hour).Format(time.RFC3339),
		Source:      windowSourceFeed,
		Rule:        "Imported from the upstream railway booking-window feed.",
	}))
	access := h.accessToken("user_000001", fixedNow.Add(10*time.Minute))

	armResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/arm"), armRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      journeyDate,
	}, map[string]string{"Authorization": "Bearer " + access})
	armRaw := readBody(t, armResp)
	if armResp.StatusCode != http.StatusCreated {
		t.Fatalf("arm status = %d, want 201; body = %s", armResp.StatusCode, armRaw)
	}
	var arm armResponse
	if err := json.Unmarshal(armRaw, &arm); err != nil {
		t.Fatalf("decode arm response: %v, body = %s", err, armRaw)
	}

	idemKey := "wallet-book-auth-1"
	bookResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/book"), bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "Demo User", Age: 30, Type: "Adult"}},
		PaymentMethodID:  railWalletMethodPrimary,
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            computeProof(arm.Beacon, arm.Token, idemKey),
		IdempotencyKey:   idemKey,
	}, map[string]string{"Authorization": "Bearer " + access})
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusCreated {
		t.Fatalf("book status = %d, want 201; body = %s", bookResp.StatusCode, bookRaw)
	}
	var result bookingResult
	decodeInto(t, bookRaw, &result)
	if result.Status != "confirmed" {
		t.Fatalf("status = %q, want confirmed", result.Status)
	}

	balance, err := h.walletStore.WalletBalance(context.Background(), "user_000001")
	if err != nil {
		t.Fatalf("WalletBalance() error = %v", err)
	}
	if balance.AvailablePaise != 232000 || balance.HeldPaise != 0 {
		t.Fatalf("WalletBalance() = %+v, want available=232000 held=0", balance)
	}
}

func TestArmSignsQueuePositionWhenRandomised(t *testing.T) {
	t.Parallel()

	admission, err := booking.NewAdmissionWindow(booking.OrderRandomised, fixedNow, 128, 250*time.Millisecond, 16384)
	if err != nil {
		t.Fatalf("NewAdmissionWindow() error = %v", err)
	}
	h := newGatewayAuthWalletHarnessWithOptions(t, booking.OrderRandomised, admission, "")
	access := h.accessToken("user_000001", fixedNow.Add(10*time.Minute))

	armResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/arm"), armRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      "2026-08-28",
	}, map[string]string{"Authorization": "Bearer " + access})
	armRaw := readBody(t, armResp)
	if armResp.StatusCode != http.StatusCreated {
		t.Fatalf("arm status = %d, want 201; body = %s", armResp.StatusCode, armRaw)
	}

	var arm armResponse
	decodeInto(t, armRaw, &arm)
	claims, err := h.tokens.Verify(arm.Token, fixedNow.Add(time.Minute))
	if err != nil {
		t.Fatalf("Verify() error = %v", err)
	}
	if claims.QueuePosition < 1 {
		t.Fatalf("queue position = %d, want > 0", claims.QueuePosition)
	}
}

func TestBookAdmissionPendingDoesNotCreateWalletHold(t *testing.T) {
	t.Parallel()

	admission, err := booking.NewAdmissionWindow(booking.OrderRandomised, fixedNow, 1, time.Hour, 8)
	if err != nil {
		t.Fatalf("NewAdmissionWindow() error = %v", err)
	}
	h := newGatewayAuthWalletHarnessWithOptions(t, booking.OrderRandomised, admission, writeGatewayWindowFeed(t, windowFeedEntry{
		TrainID:     "20686",
		ClassCode:   "SL",
		Date:        "2026-08-28",
		BookingDate: "2026-08-27",
		OpensAt:     fixedNow.Add(-time.Minute).Format(time.RFC3339),
		ClosesAt:    fixedNow.Add(time.Hour).Format(time.RFC3339),
		Source:      windowSourceFeed,
		Rule:        "Imported from the upstream railway booking-window feed.",
	}))
	access := h.accessToken("user_000001", fixedNow.Add(10*time.Minute))

	beacon, ok := h.admission.Current()
	if !ok {
		t.Fatal("Admission.Current() = false, want true")
	}
	bookingToken, err := h.tokens.Issue(token.Claims{
		Subject:       "user_000001",
		ClassCode:     "SL",
		Entitlement:   armEntitlement,
		QueuePosition: 2,
		ExpiresAt:     fixedNow.Add(10 * time.Minute),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	idemKey := "wallet-book-admission-pending"
	bookResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/book"), bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             "2026-08-28",
		Passengers:       []passengerJSON{{ID: "p1", Name: "Queue User", Age: 30, Type: "Adult"}},
		PaymentMethodID:  railWalletMethodPrimary,
		FarePerPassenger: 680,
		Token:            bookingToken,
		Proof:            computeProof(beacon, bookingToken, idemKey),
		IdempotencyKey:   idemKey,
	}, map[string]string{"Authorization": "Bearer " + access})
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("book status = %d, want 503; body = %s", bookResp.StatusCode, bookRaw)
	}

	var envelope apiError
	decodeInto(t, bookRaw, &envelope)
	if envelope.Message != msgQueuePending {
		t.Fatalf("message = %q, want %q", envelope.Message, msgQueuePending)
	}

	balance, err := h.walletStore.WalletBalance(context.Background(), "user_000001")
	if err != nil {
		t.Fatalf("WalletBalance() error = %v", err)
	}
	if balance.AvailablePaise != 300000 || balance.HeldPaise != 0 {
		t.Fatalf("WalletBalance() = %+v, want available=300000 held=0", balance)
	}
}

func TestWalletBalanceRequiresAuth(t *testing.T) {
	t.Parallel()
	h := newGatewayAuthWalletHarness(t)

	resp := doRequest(t, http.MethodGet, h.url("/api/wallet"), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401; body = %s", resp.StatusCode, raw)
	}
}

func TestWalletBalanceReturnsCurrentUser(t *testing.T) {
	t.Parallel()
	h := newGatewayAuthWalletHarness(t)
	access := h.accessToken("user_000001", fixedNow.Add(10*time.Minute))

	resp := doRequestWithHeaders(t, http.MethodGet, h.url("/api/wallet"), nil, map[string]string{
		"Authorization": "Bearer " + access,
	})
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out walletResponse
	decodeInto(t, raw, &out)
	if out.UserID != "user_000001" {
		t.Fatalf("userId = %q, want user_000001", out.UserID)
	}
	if out.AvailablePaise != 300000 || out.HeldPaise != 0 {
		t.Fatalf("wallet = %+v, want available=300000 held=0", out)
	}
}

func TestWindowUsesFeedWhenPresent(t *testing.T) {
	t.Parallel()

	feedPath := filepath.Join(t.TempDir(), "windows.json")
	if err := os.WriteFile(feedPath, []byte(`{
  "windows": [
    {
      "trainId": "20686",
      "classCode": "SL",
      "date": "2026-09-05",
      "bookingDate": "2026-09-04",
      "opensAt": "2026-09-04T10:00:00+05:30",
      "closesAt": "2026-09-05T00:03:00+05:30",
      "source": "railway-feed",
      "rule": "Imported from the upstream railway booking-window feed."
    }
  ]
}`), 0o600); err != nil {
		t.Fatalf("WriteFile() error = %v", err)
	}
	h := newGatewayAuthWalletHarnessWithOptions(t, booking.OrderArrival, nil, feedPath)

	resp := doRequest(t, http.MethodGet, h.url("/api/window?trainId=20686&classCode=SL&date=2026-09-05"), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out windowResponse
	decodeInto(t, raw, &out)
	if out.Source != windowSourceFeed {
		t.Fatalf("source = %q, want %q", out.Source, windowSourceFeed)
	}
	if out.BookingDate != "2026-09-04" {
		t.Fatalf("bookingDate = %q, want 2026-09-04", out.BookingDate)
	}
}

func TestWindowFallsBackToTatkalRule(t *testing.T) {
	t.Parallel()
	h := newGatewayAuthWalletHarness(t)

	// Travel the day after tomorrow so the rule-derived window (10:00 IST on the
	// booking day, i.e. tomorrow) is always still upcoming on the real clock.
	travelDate := futureJourneyDate(2)
	wantBookingDate := futureJourneyDate(1)
	resp := doRequest(t, http.MethodGet, h.url("/api/window?trainId=20686&classCode=SL&date="+travelDate), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", resp.StatusCode, raw)
	}
	var out windowResponse
	decodeInto(t, raw, &out)
	if out.Source != windowSourceRule {
		t.Fatalf("source = %q, want %q", out.Source, windowSourceRule)
	}
	if out.BookingDate != wantBookingDate {
		t.Fatalf("bookingDate = %q, want %s", out.BookingDate, wantBookingDate)
	}
	if out.State != "upcoming" {
		t.Fatalf("state = %q, want upcoming", out.State)
	}
}

func TestBookRejectsUpcomingTatkalWindow(t *testing.T) {
	t.Parallel()

	journeyDate := "2026-09-06"
	h := newGatewayAuthWalletHarnessWithOptions(t, booking.OrderArrival, nil, writeGatewayWindowFeed(t, windowFeedEntry{
		TrainID:     "20686",
		ClassCode:   "SL",
		Date:        journeyDate,
		BookingDate: "2026-09-05",
		OpensAt:     fixedNow.Add(time.Hour).Format(time.RFC3339),
		ClosesAt:    fixedNow.Add(2 * time.Hour).Format(time.RFC3339),
		Source:      windowSourceFeed,
		Rule:        "Imported from the upstream railway booking-window feed.",
	}))
	access := h.accessToken("user_000001", fixedNow.Add(10*time.Minute))

	armResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/arm"), armRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      journeyDate,
	}, map[string]string{"Authorization": "Bearer " + access})
	armRaw := readBody(t, armResp)
	if armResp.StatusCode != http.StatusCreated {
		t.Fatalf("arm status = %d, want 201; body = %s", armResp.StatusCode, armRaw)
	}
	var arm armResponse
	decodeInto(t, armRaw, &arm)

	idemKey := "wallet-book-upcoming-window"
	bookResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/book"), bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "Timing User", Age: 30, Type: "Adult"}},
		PaymentMethodID:  railWalletMethodPrimary,
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            computeProof(arm.Beacon, arm.Token, idemKey),
		IdempotencyKey:   idemKey,
	}, map[string]string{"Authorization": "Bearer " + access})
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusConflict {
		t.Fatalf("book status = %d, want 409; body = %s", bookResp.StatusCode, bookRaw)
	}

	var envelope apiError
	decodeInto(t, bookRaw, &envelope)
	if envelope.Message != msgWindowNotOpen {
		t.Fatalf("message = %q, want %q", envelope.Message, msgWindowNotOpen)
	}

	balance, err := h.walletStore.WalletBalance(context.Background(), "user_000001")
	if err != nil {
		t.Fatalf("WalletBalance() error = %v", err)
	}
	if balance.AvailablePaise != 300000 || balance.HeldPaise != 0 {
		t.Fatalf("WalletBalance() = %+v, want available=300000 held=0", balance)
	}
}

func TestBookRejectsUnknownRailWalletMethod(t *testing.T) {
	t.Parallel()

	journeyDate := "2026-08-28"
	h := newGatewayAuthWalletHarnessWithOptions(t, booking.OrderArrival, nil, writeGatewayWindowFeed(t, windowFeedEntry{
		TrainID:     "20686",
		ClassCode:   "SL",
		Date:        journeyDate,
		BookingDate: "2026-08-27",
		OpensAt:     fixedNow.Add(-time.Minute).Format(time.RFC3339),
		ClosesAt:    fixedNow.Add(time.Hour).Format(time.RFC3339),
		Source:      windowSourceFeed,
		Rule:        "Imported from the upstream railway booking-window feed.",
	}))
	access := h.accessToken("user_000001", fixedNow.Add(10*time.Minute))

	armResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/arm"), armRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      journeyDate,
	}, map[string]string{"Authorization": "Bearer " + access})
	armRaw := readBody(t, armResp)
	if armResp.StatusCode != http.StatusCreated {
		t.Fatalf("arm status = %d, want 201; body = %s", armResp.StatusCode, armRaw)
	}
	var arm armResponse
	decodeInto(t, armRaw, &arm)

	idemKey := "wallet-book-invalid-method"
	bookResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/book"), bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "Method User", Age: 30, Type: "Adult"}},
		PaymentMethodID:  "upi-primary",
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            computeProof(arm.Beacon, arm.Token, idemKey),
		IdempotencyKey:   idemKey,
	}, map[string]string{"Authorization": "Bearer " + access})
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusBadRequest {
		t.Fatalf("book status = %d, want 400; body = %s", bookResp.StatusCode, bookRaw)
	}

	var envelope apiError
	decodeInto(t, bookRaw, &envelope)
	if envelope.Message != msgPaymentMethodRequired {
		t.Fatalf("message = %q, want %q", envelope.Message, msgPaymentMethodRequired)
	}
}

func TestBookReturnsPaymentFailureWhenWalletAuthorizeLosesAccountPlane(t *testing.T) {
	t.Parallel()

	journeyDate := "2026-08-28"
	h := newGatewayAuthWalletHarnessWithOptions(t, booking.OrderArrival, nil, writeGatewayWindowFeed(t, windowFeedEntry{
		TrainID:     "20686",
		ClassCode:   "SL",
		Date:        journeyDate,
		BookingDate: "2026-08-27",
		OpensAt:     fixedNow.Add(-time.Minute).Format(time.RFC3339),
		ClosesAt:    fixedNow.Add(time.Hour).Format(time.RFC3339),
		Source:      windowSourceFeed,
		Rule:        "Imported from the upstream railway booking-window feed.",
	}))
	access := h.accessToken("user_000001", fixedNow.Add(10*time.Minute))
	h.walletStore.SetCreateErr(context.DeadlineExceeded)

	before, err := h.registry.Availability("20686", "SL", "YPR", "ST", mustJourneyDate(t, journeyDate))
	if err != nil {
		t.Fatalf("Availability(before) error = %v", err)
	}

	armResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/arm"), armRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      journeyDate,
	}, map[string]string{"Authorization": "Bearer " + access})
	armRaw := readBody(t, armResp)
	if armResp.StatusCode != http.StatusCreated {
		t.Fatalf("arm status = %d, want 201; body = %s", armResp.StatusCode, armRaw)
	}
	var arm armResponse
	decodeInto(t, armRaw, &arm)

	idemKey := "wallet-book-authorize-down"
	bookResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/book"), bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "Authorize Down", Age: 30, Type: "Adult"}},
		PaymentMethodID:  railWalletMethodPrimary,
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            computeProof(arm.Beacon, arm.Token, idemKey),
		IdempotencyKey:   idemKey,
	}, map[string]string{"Authorization": "Bearer " + access})
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("book status = %d, want 503; body = %s", bookResp.StatusCode, bookRaw)
	}
	var envelope apiError
	decodeInto(t, bookRaw, &envelope)
	if envelope.Message != msgPaymentFail {
		t.Fatalf("message = %q, want %q", envelope.Message, msgPaymentFail)
	}

	after, err := h.registry.Availability("20686", "SL", "YPR", "ST", mustJourneyDate(t, journeyDate))
	if err != nil {
		t.Fatalf("Availability(after) error = %v", err)
	}
	if after != before {
		t.Fatalf("availability after authorize failure = %d, want %d", after, before)
	}
}

func TestBookKeepsPendingSeatWhenWalletCaptureTemporarilyLosesAccountPlane(t *testing.T) {
	t.Parallel()

	journeyDate := "2026-08-28"
	h := newGatewayAuthWalletHarnessWithOptions(t, booking.OrderArrival, nil, writeGatewayWindowFeed(t, windowFeedEntry{
		TrainID:     "20686",
		ClassCode:   "SL",
		Date:        journeyDate,
		BookingDate: "2026-08-27",
		OpensAt:     fixedNow.Add(-time.Minute).Format(time.RFC3339),
		ClosesAt:    fixedNow.Add(time.Hour).Format(time.RFC3339),
		Source:      windowSourceFeed,
		Rule:        "Imported from the upstream railway booking-window feed.",
	}))
	access := h.accessToken("user_000001", fixedNow.Add(10*time.Minute))
	h.walletStore.SetCaptureErr(context.DeadlineExceeded)

	before, err := h.registry.Availability("20686", "SL", "YPR", "ST", mustJourneyDate(t, journeyDate))
	if err != nil {
		t.Fatalf("Availability(before) error = %v", err)
	}

	armResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/arm"), armRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      journeyDate,
	}, map[string]string{"Authorization": "Bearer " + access})
	armRaw := readBody(t, armResp)
	if armResp.StatusCode != http.StatusCreated {
		t.Fatalf("arm status = %d, want 201; body = %s", armResp.StatusCode, armRaw)
	}
	var arm armResponse
	decodeInto(t, armRaw, &arm)

	idemKey := "wallet-book-capture-down"
	bookResp := doRequestWithHeaders(t, http.MethodPost, h.url("/api/book"), bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "Capture Down", Age: 30, Type: "Adult"}},
		PaymentMethodID:  railWalletMethodPrimary,
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            computeProof(arm.Beacon, arm.Token, idemKey),
		IdempotencyKey:   idemKey,
	}, map[string]string{"Authorization": "Bearer " + access})
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("book status = %d, want 503; body = %s", bookResp.StatusCode, bookRaw)
	}
	var envelope apiError
	decodeInto(t, bookRaw, &envelope)
	if envelope.Message != msgPaymentFail {
		t.Fatalf("message = %q, want %q", envelope.Message, msgPaymentFail)
	}

	balance, err := h.walletStore.WalletBalance(context.Background(), "user_000001")
	if err != nil {
		t.Fatalf("WalletBalance() error = %v", err)
	}
	if balance.AvailablePaise != 232000 || balance.HeldPaise != 68000 {
		t.Fatalf("WalletBalance() = %+v, want available=232000 held=68000", balance)
	}

	after, err := h.registry.Availability("20686", "SL", "YPR", "ST", mustJourneyDate(t, journeyDate))
	if err != nil {
		t.Fatalf("Availability(after) error = %v", err)
	}
	if after != before-1 {
		t.Fatalf("availability after pending capture = %d, want %d", after, before-1)
	}

	h.walletStore.SetCaptureErr(nil)
	deadline := time.Now().Add(2 * time.Second)
	for {
		ticket, bookErr, ok := h.registryRevampTicket(idemKey)
		if ok && bookErr == nil && ticket.Status == booking.StatusConfirmed {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("pending booking %q did not recover before deadline; last ticket=%+v err=%v", idemKey, ticket, bookErr)
		}
		time.Sleep(25 * time.Millisecond)
	}

	recoveredBalance, err := h.walletStore.WalletBalance(context.Background(), "user_000001")
	if err != nil {
		t.Fatalf("WalletBalance(recovered) error = %v", err)
	}
	if recoveredBalance.AvailablePaise != 232000 || recoveredBalance.HeldPaise != 0 {
		t.Fatalf("WalletBalance(recovered) = %+v, want available=232000 held=0", recoveredBalance)
	}
}

func mustJourneyDate(t *testing.T, value string) time.Time {
	t.Helper()
	parsed, err := time.Parse("2006-01-02", value)
	if err != nil {
		t.Fatalf("time.Parse(%q) error = %v", value, err)
	}
	return parsed
}

func writeGatewayWindowFeed(t *testing.T, entries ...windowFeedEntry) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "windows.json")
	payload := windowOverrideFile{Windows: entries}
	raw, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		t.Fatalf("MarshalIndent() error = %v", err)
	}
	if err := os.WriteFile(path, raw, 0o600); err != nil {
		t.Fatalf("WriteFile() error = %v", err)
	}
	return path
}

type gatewayWalletAccountState struct {
	available int64
	held      int64
}

type gatewayWalletHoldState struct {
	userID      string
	amountPaise int64
	status      string
	reference   string
	expiresAt   time.Time
	bookingRef  string
}

type gatewayWalletStore struct {
	mu         sync.Mutex
	accounts   map[string]*gatewayWalletAccountState
	holds      map[string]*gatewayWalletHoldState
	topups     map[string]accounts.WalletTopUp
	createErr  error
	captureErr error
	releaseErr error
}

func newGatewayWalletStore() *gatewayWalletStore {
	return &gatewayWalletStore{
		accounts: make(map[string]*gatewayWalletAccountState),
		holds:    make(map[string]*gatewayWalletHoldState),
		topups:   make(map[string]accounts.WalletTopUp),
	}
}

func (s *gatewayWalletStore) SetCreateErr(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.createErr = err
}

func (s *gatewayWalletStore) SetCaptureErr(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.captureErr = err
}

func (s *gatewayWalletStore) SetReleaseErr(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.releaseErr = err
}

func (s *gatewayWalletStore) TopUpWallet(_ context.Context, topUp accounts.WalletTopUp) (accounts.WalletAccount, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	account := s.ensure(topUp.UserID)
	if existing, ok := s.topups[topUp.ID]; ok {
		if existing.UserID != topUp.UserID || existing.AmountPaise != topUp.AmountPaise || existing.Reference != topUp.Reference {
			return accounts.WalletAccount{}, accounts.ErrIdempotencyConflict
		}
		return accounts.WalletAccount{UserID: topUp.UserID, AvailablePaise: account.available, HeldPaise: account.held, UpdatedAt: time.Now().UTC()}, nil
	}

	account.available += topUp.AmountPaise
	s.topups[topUp.ID] = topUp
	return accounts.WalletAccount{UserID: topUp.UserID, AvailablePaise: account.available, HeldPaise: account.held, UpdatedAt: time.Now().UTC()}, nil
}

func (s *gatewayWalletStore) WalletBalance(_ context.Context, userID string) (accounts.WalletAccount, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	account, ok := s.accounts[userID]
	if !ok {
		return accounts.WalletAccount{}, accounts.ErrWalletNotFound
	}
	return accounts.WalletAccount{UserID: userID, AvailablePaise: account.available, HeldPaise: account.held, UpdatedAt: time.Now().UTC()}, nil
}

func (s *gatewayWalletStore) CreateWalletHold(_ context.Context, hold accounts.WalletHold) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.createErr != nil {
		return accounts.WalletHold{}, s.createErr
	}
	account, ok := s.accounts[hold.UserID]
	if !ok {
		return accounts.WalletHold{}, accounts.ErrWalletNotFound
	}
	if existing, ok := s.holds[hold.ID]; ok {
		if existing.userID != hold.UserID || existing.amountPaise != hold.AmountPaise || existing.reference != hold.Reference || !existing.expiresAt.Equal(hold.ExpiresAt) {
			return accounts.WalletHold{}, accounts.ErrIdempotencyConflict
		}
		return s.snapshotHold(hold.ID, existing), nil
	}
	if account.available < hold.AmountPaise {
		return accounts.WalletHold{}, accounts.ErrInsufficientFunds
	}

	account.available -= hold.AmountPaise
	account.held += hold.AmountPaise
	s.holds[hold.ID] = &gatewayWalletHoldState{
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

func (s *gatewayWalletStore) CaptureWalletHold(_ context.Context, holdID, bookingRef string) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.captureErr != nil {
		return accounts.WalletHold{}, s.captureErr
	}
	hold, ok := s.holds[holdID]
	if !ok {
		return accounts.WalletHold{}, accounts.ErrWalletNotFound
	}
	switch hold.status {
	case accounts.WalletHoldStatusCaptured:
		if hold.bookingRef != bookingRef {
			return accounts.WalletHold{}, accounts.ErrIdempotencyConflict
		}
		return s.snapshotHold(holdID, hold), nil
	case accounts.WalletHoldStatusReleased:
		return accounts.WalletHold{}, accounts.ErrHoldReleased
	}
	if time.Now().UTC().After(hold.expiresAt) {
		return accounts.WalletHold{}, accounts.ErrHoldExpired
	}

	account := s.ensure(hold.userID)
	account.held -= hold.amountPaise
	hold.status = accounts.WalletHoldStatusCaptured
	hold.bookingRef = bookingRef
	out := s.snapshotHold(holdID, hold)
	out.CapturedAt = sql.NullTime{Time: time.Now().UTC(), Valid: true}
	return out, nil
}

func (s *gatewayWalletStore) ReleaseWalletHold(_ context.Context, holdID, reason string) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.releaseErr != nil {
		return accounts.WalletHold{}, s.releaseErr
	}
	hold, ok := s.holds[holdID]
	if !ok {
		return accounts.WalletHold{}, accounts.ErrWalletNotFound
	}
	switch hold.status {
	case accounts.WalletHoldStatusReleased:
		return s.snapshotHold(holdID, hold), nil
	case accounts.WalletHoldStatusCaptured:
		return accounts.WalletHold{}, accounts.ErrHoldCaptured
	}

	account := s.ensure(hold.userID)
	account.available += hold.amountPaise
	account.held -= hold.amountPaise
	hold.status = accounts.WalletHoldStatusReleased
	out := s.snapshotHold(holdID, hold)
	out.ReleaseReason = reason
	out.ReleasedAt = sql.NullTime{Time: time.Now().UTC(), Valid: true}
	return out, nil
}

func (s *gatewayWalletStore) ensure(userID string) *gatewayWalletAccountState {
	account := s.accounts[userID]
	if account == nil {
		account = &gatewayWalletAccountState{}
		s.accounts[userID] = account
	}
	return account
}

func (s *gatewayWalletStore) snapshotHold(holdID string, hold *gatewayWalletHoldState) accounts.WalletHold {
	return accounts.WalletHold{
		ID:          holdID,
		UserID:      hold.userID,
		AmountPaise: hold.amountPaise,
		Status:      hold.status,
		Reference:   hold.reference,
		BookingRef:  hold.bookingRef,
		ExpiresAt:   hold.expiresAt,
		CreatedAt:   time.Now().UTC(),
		UpdatedAt:   time.Now().UTC(),
	}
}
