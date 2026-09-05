package gateway

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"tatkal/internal/booking"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/plans"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

const testAppOrigin = "http://localhost:3000"

// fixedNow is captured once when the test binary starts and shared by every
// test's default harness Clock. It must stay close to the real wall clock:
// booking.RevampService verifies arm tokens against the real time.Now() deep
// inside Book(), not against the gateway's injected Clock (that Clock only
// governs the gateway's OWN date/time resolution — /api/trains's base date,
// /api/time, and the arm/session expiresAt math). A Clock frozen on some
// unrelated calendar date would mint tokens whose ExpiresAt looks valid to
// the gateway's own pre-check but has already passed (or is absurdly far in
// the future) by the time the engine re-checks it against real time.
//
// Tests that need a specific calendar date/weekday (the /api/trains
// running-days window) pass ?date=YYYY-MM-DD explicitly instead of relying
// on this Clock.
var fixedNow = time.Now()

func futureJourneyDate(days int) string {
	return fixedNow.AddDate(0, 0, days).Format("2006-01-02")
}

func runsOnDate(train inventory.TrainProfile, date time.Time) bool {
	weekday := int(date.Weekday())
	for _, day := range train.RunsOn {
		if day == weekday {
			return true
		}
	}
	return false
}

type harness struct {
	t              *testing.T
	gateway        *Gateway
	registry       *booking.InventoryRegistry
	revamp         *booking.RevampService
	tokens         *token.Service
	metrics        *metrics.Registry
	trains         []inventory.TrainProfile
	paymentGateway *payment.MockGateway
	server         *httptest.Server
}

type harnessOptions struct {
	failureRate    float64
	clock          func() time.Time
	seedDir        string
	reliabilityDir string
	plansStore     plans.Store
	rateLimit      *RateLimitConfig
}

func loadEnrichedTrains(t *testing.T, seedDir string) []inventory.TrainProfile {
	t.Helper()
	if seedDir == "" {
		seedDir = "trains"
	}
	all, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", seedDir))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	enriched := make([]inventory.TrainProfile, 0, len(all))
	for _, train := range all {
		if train.Enriched() {
			enriched = append(enriched, train)
		}
	}
	if len(enriched) == 0 {
		t.Fatal("no enriched trains found in testdata/trains")
	}
	return enriched
}

func newHarness(t *testing.T, opts harnessOptions) *harness {
	t.Helper()

	trains := loadEnrichedTrains(t, opts.seedDir)

	st := store.NewMemoryStore()
	registry, err := booking.NewInventoryRegistry(trains, booking.RegistryOptions{Store: st, SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}

	mockGateway, err := payment.NewMockGateway(0, opts.failureRate, 1)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}

	tokens, err := token.NewService("test-signing-key")
	if err != nil {
		t.Fatalf("token.NewService() error = %v", err)
	}

	metricsRegistry := metrics.NewRegistry()

	revamp, err := booking.NewRevampService(registry, mockGateway, tokens, metricsRegistry, 2*time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	clock := opts.clock
	if clock == nil {
		clock = func() time.Time { return fixedNow }
	}

	gw, err := New(Config{
		Registry:       registry,
		Revamp:         revamp,
		Metrics:        metricsRegistry,
		Tokens:         tokens,
		Trains:         trains,
		AppOrigin:      testAppOrigin,
		Clock:          clock,
		WindowFeedPath: defaultGatewayWindowFeed(t, trains),
		StationsPath:   filepath.Join("..", "..", "testdata", "stations", "aliases.json"),
		ReliabilityDir: opts.reliabilityDir,
		PlansStore:     opts.plansStore,
		RateLimit:      opts.rateLimit,
	})
	if err != nil {
		t.Fatalf("gateway.New() error = %v", err)
	}

	server := httptest.NewServer(gw.Handler())
	t.Cleanup(server.Close)

	return &harness{
		t:              t,
		gateway:        gw,
		registry:       registry,
		revamp:         revamp,
		tokens:         tokens,
		metrics:        metricsRegistry,
		trains:         trains,
		paymentGateway: mockGateway,
		server:         server,
	}
}

func defaultGatewayWindowFeed(t *testing.T, trains []inventory.TrainProfile) string {
	t.Helper()

	dates := []string{
		futureJourneyDate(1),
		futureJourneyDate(2),
		futureJourneyDate(3),
		futureJourneyDate(4),
		futureJourneyDate(5),
		futureJourneyDate(8),
		futureJourneyDate(9),
	}
	entries := make([]windowFeedEntry, 0, len(trains)*len(dates))
	opensAt := fixedNow.Add(-time.Minute).Format(time.RFC3339)
	closesAt := fixedNow.Add(time.Hour).Format(time.RFC3339)
	for _, train := range trains {
		for _, class := range train.Classes {
			for _, date := range dates {
				entries = append(entries, windowFeedEntry{
					TrainID:     train.Number,
					ClassCode:   class.Code,
					Date:        date,
					BookingDate: date,
					OpensAt:     opensAt,
					ClosesAt:    closesAt,
					Source:      windowSourceFeed,
					Rule:        "Gateway test override window.",
				})
			}
		}
	}
	return writeGatewayWindowFeed(t, entries...)
}

func (h *harness) url(path string) string {
	return h.server.URL + path
}

func (h *harness) trainProfile(trainID string) inventory.TrainProfile {
	h.t.Helper()
	for _, train := range h.trains {
		if train.Number == trainID {
			return train
		}
	}
	h.t.Fatalf("train %s not found in harness", trainID)
	return inventory.TrainProfile{}
}

func (h *harness) nextJourneyDate(trainID string) string {
	h.t.Helper()
	train := h.trainProfile(trainID)
	for date := fixedNow.AddDate(0, 0, 1); date.Before(fixedNow.AddDate(0, 0, 32)); date = date.AddDate(0, 0, 1) {
		if runsOnDate(train, date) {
			return date.Format("2006-01-02")
		}
	}
	h.t.Fatalf("no future running day found for train %s", trainID)
	return ""
}

func (h *harness) previousJourneyDate(trainID, journeyDate string) string {
	h.t.Helper()
	train := h.trainProfile(trainID)
	date, err := time.Parse("2006-01-02", journeyDate)
	if err != nil {
		h.t.Fatalf("parse journey date %q: %v", journeyDate, err)
	}
	for date = date.AddDate(0, 0, -1); date.After(fixedNow.AddDate(0, 0, -32)); date = date.AddDate(0, 0, -1) {
		if runsOnDate(train, date) {
			return date.Format("2006-01-02")
		}
	}
	h.t.Fatalf("no earlier running day found for train %s before %s", trainID, journeyDate)
	return ""
}

// arm drives the real POST /api/arm handler to obtain a token + beacon,
// exactly like the frontend would before computing a proof.
func (h *harness) arm(trainID, classCode, date string) armResponse {
	h.t.Helper()
	resp := doRequest(h.t, http.MethodPost, h.url("/api/arm"), armRequest{TrainID: trainID, ClassCode: classCode, Date: date})
	raw := readBody(h.t, resp)
	if resp.StatusCode != http.StatusCreated {
		h.t.Fatalf("POST /api/arm status = %d, body = %s", resp.StatusCode, raw)
	}
	var out armResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		h.t.Fatalf("decode arm response: %v, body = %s", err, raw)
	}
	return out
}

// computeProof mirrors computeBeaconProof from the frontend contract:
// sha256(beacon + "\x00" + token + "\x00" + idempotencyKey) as lowercase hex.
func computeProof(beacon, tok, idempotencyKey string) string {
	sum := sha256.Sum256([]byte(beacon + "\x00" + tok + "\x00" + idempotencyKey))
	return hex.EncodeToString(sum[:])
}

func doRequest(t *testing.T, method, url string, body any) *http.Response {
	t.Helper()
	return doRequestWithHeaders(t, method, url, body, nil)
}

func doRequestWithHeaders(t *testing.T, method, url string, body any, headers map[string]string) *http.Response {
	t.Helper()
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request body: %v", err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, url, reader)
	if err != nil {
		t.Fatalf("NewRequest(%s %s): %v", method, url, err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, url, err)
	}
	return resp
}

func readBody(t *testing.T, resp *http.Response) []byte {
	t.Helper()
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read response body: %v", err)
	}
	return raw
}

func decodeInto(t *testing.T, raw []byte, dst any) {
	t.Helper()
	if err := json.Unmarshal(raw, dst); err != nil {
		t.Fatalf("decode JSON: %v, body = %s", err, raw)
	}
}

// fillToWaitlistBoundary books single-passenger tickets (default
// autoWaitlist=true) from a fresh arm token each time until one lands
// waitlisted (HTTP 202), which is exactly the point where the shard's
// per-origin fairness budget or physical capacity has been exhausted. It
// returns the number of confirmed bookings that preceded the first waitlist,
// and the waitlisted bookingResult itself.
func (h *harness) fillToWaitlistBoundary(trainID, classCode, date string, farePerPassenger int, keyPrefix string, limit int) (int, bookingResult) {
	h.t.Helper()
	for i := 0; i < limit; i++ {
		arm := h.arm(trainID, classCode, date)
		idemKey := fmt.Sprintf("%s-%d", keyPrefix, i)
		proof := computeProof(arm.Beacon, arm.Token, idemKey)
		req := bookRequest{
			TrainID:          trainID,
			ClassCode:        classCode,
			Date:             date,
			Passengers:       []passengerJSON{{ID: "p1", Name: "Fill Passenger", Age: 30, Type: "Adult"}},
			FarePerPassenger: farePerPassenger,
			Token:            arm.Token,
			Proof:            proof,
			IdempotencyKey:   idemKey,
		}
		resp := doRequest(h.t, http.MethodPost, h.url("/api/book"), req)
		raw := readBody(h.t, resp)
		if resp.StatusCode == http.StatusAccepted {
			var result bookingResult
			decodeInto(h.t, raw, &result)
			return i, result
		}
		if resp.StatusCode != http.StatusCreated {
			h.t.Fatalf("fill booking %d: status = %d, body = %s", i, resp.StatusCode, raw)
		}
	}
	h.t.Fatalf("shard did not reach waitlist capacity within %d bookings", limit)
	return 0, bookingResult{}
}
