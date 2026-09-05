package gateway

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"tatkal/internal/booking"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

func TestPnrRoundTripConfirmed(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "pnr-roundtrip-confirmed"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)
	bookReq := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "anita", Name: "Anita Rao", Age: 34, Type: "Adult"}},
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            proof,
		IdempotencyKey:   idemKey,
	}
	bookResp := doRequest(t, http.MethodPost, h.url("/api/book"), bookReq)
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusCreated {
		t.Fatalf("book status = %d, body = %s", bookResp.StatusCode, bookRaw)
	}
	var booked bookingResult
	decodeInto(t, bookRaw, &booked)

	pnrResp := doRequest(t, http.MethodGet, h.url("/api/pnr/"+booked.PNR), nil)
	pnrRaw := readBody(t, pnrResp)
	if pnrResp.StatusCode != http.StatusOK {
		t.Fatalf("pnr status = %d, body = %s", pnrResp.StatusCode, pnrRaw)
	}
	var pnr pnrResponse
	decodeInto(t, pnrRaw, &pnr)

	if pnr.PNR != booked.PNR {
		t.Fatalf("pnr = %q, want %q", pnr.PNR, booked.PNR)
	}
	if pnr.TrainID != "20686" || pnr.TrainNumber != "20686" {
		t.Fatalf("trainId/trainNumber = %q/%q", pnr.TrainID, pnr.TrainNumber)
	}
	if pnr.TrainName != "GANDHIDHAM EXP" {
		t.Fatalf("trainName = %q, want GANDHIDHAM EXP", pnr.TrainName)
	}
	if pnr.ClassCode != "SL" {
		t.Fatalf("classCode = %q, want SL", pnr.ClassCode)
	}
	if pnr.Quota != "Tatkal" {
		t.Fatalf("quota = %q, want Tatkal", pnr.Quota)
	}
	if pnr.From != "YESVANTPUR JN" || pnr.To != "SURAT" {
		t.Fatalf("from/to = %q/%q", pnr.From, pnr.To)
	}
	if pnr.Departure != "00:03" || pnr.Arrival != "01:38" {
		t.Fatalf("departure/arrival = %q/%q", pnr.Departure, pnr.Arrival)
	}
	if pnr.Status != "confirmed" {
		t.Fatalf("status = %q, want confirmed", pnr.Status)
	}
	if pnr.Coach != booked.Coach || pnr.Berth != booked.Berth {
		t.Fatalf("coach/berth = %q/%d, want %q/%d", pnr.Coach, pnr.Berth, booked.Coach, booked.Berth)
	}
	if len(pnr.Passengers) != 1 || pnr.Passengers[0].Name != "Anita Rao" || pnr.Passengers[0].Type != "Adult" || pnr.Passengers[0].Fare != 680 {
		t.Fatalf("passengers = %+v", pnr.Passengers)
	}
	if pnr.Fare != 680 {
		t.Fatalf("fare = %d, want 680", pnr.Fare)
	}
	if pnr.BookedAt != booked.BookedAt {
		t.Fatalf("bookedAt = %d, want %d", pnr.BookedAt, booked.BookedAt)
	}
}

func TestPnrRoundTripWaitlisted(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("22998")

	_, waitlisted := h.fillToWaitlistBoundary("22998", "2A", journeyDate, 2565, "pnr-waitlist-fill", 60)

	pnrResp := doRequest(t, http.MethodGet, h.url("/api/pnr/"+waitlisted.PNR), nil)
	raw := readBody(t, pnrResp)
	if pnrResp.StatusCode != http.StatusOK {
		t.Fatalf("pnr status = %d, body = %s", pnrResp.StatusCode, raw)
	}
	var pnr pnrResponse
	decodeInto(t, raw, &pnr)

	if pnr.Status != "waitlisted" {
		t.Fatalf("status = %q, want waitlisted", pnr.Status)
	}
	if pnr.Coach != "" || pnr.Berth != 0 {
		t.Fatalf("coach/berth = %q/%d, want empty/0", pnr.Coach, pnr.Berth)
	}
	if pnr.WaitlistPosition < 1 {
		t.Fatalf("waitlistPosition = %d, want >= 1", pnr.WaitlistPosition)
	}
}

func TestPnrNotFound(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodGet, h.url("/api/pnr/PNR9999999999"), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("status = %d, want 404; body = %s", resp.StatusCode, raw)
	}
	var envelope apiError
	decodeInto(t, raw, &envelope)
	if envelope.Message != "This PNR could not be found." {
		t.Fatalf("message = %q", envelope.Message)
	}
	if envelope.Recovery != "Check the number or make a new booking." {
		t.Fatalf("recovery = %q", envelope.Recovery)
	}
}

func TestPnrRoundTripAcrossGatewayInstances(t *testing.T) {
	t.Parallel()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	sharedStore := store.NewMemoryStore()
	registryA, err := booking.NewInventoryRegistry(trains, booking.RegistryOptions{Store: sharedStore, SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry(registryA) error = %v", err)
	}
	registryB, err := booking.NewInventoryRegistry(trains, booking.RegistryOptions{Store: sharedStore, SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry(registryB) error = %v", err)
	}
	tokens, err := token.NewService("test-signing-key")
	if err != nil {
		t.Fatalf("token.NewService() error = %v", err)
	}
	payments, err := payment.NewMockGateway(0, 0, 1)
	if err != nil {
		t.Fatalf("payment.NewMockGateway() error = %v", err)
	}
	revampA, err := booking.NewRevampService(registryA, payments, tokens, metrics.NewRegistry(), 2*time.Second)
	if err != nil {
		t.Fatalf("NewRevampService(revampA) error = %v", err)
	}
	revampB, err := booking.NewRevampService(registryB, payments, tokens, metrics.NewRegistry(), 2*time.Second)
	if err != nil {
		t.Fatalf("NewRevampService(revampB) error = %v", err)
	}

	makeGateway := func(t *testing.T, registry *booking.InventoryRegistry, revamp *booking.RevampService) *httptest.Server {
		t.Helper()
		gw, err := New(Config{
			Registry:  registry,
			Revamp:    revamp,
			Metrics:   metrics.NewRegistry(),
			Tokens:    tokens,
			Trains:    trains,
			AppOrigin: testAppOrigin,
			Clock:     func() time.Time { return fixedNow },
			DemoMode:  true,
		})
		if err != nil {
			t.Fatalf("gateway.New() error = %v", err)
		}
		server := httptest.NewServer(gw.Handler())
		t.Cleanup(server.Close)
		return server
	}

	serverA := makeGateway(t, registryA, revampA)
	serverB := makeGateway(t, registryB, revampB)
	journeyDate := futureJourneyDate(1)

	armResp := doRequest(t, http.MethodPost, serverA.URL+"/api/arm", armRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      journeyDate,
	})
	armRaw := readBody(t, armResp)
	if armResp.StatusCode != http.StatusCreated {
		t.Fatalf("arm status = %d, want 201; body = %s", armResp.StatusCode, armRaw)
	}
	var arm armResponse
	decodeInto(t, armRaw, &arm)

	idemKey := "pnr-cross-gateway"
	bookResp := doRequest(t, http.MethodPost, serverA.URL+"/api/book", bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "cross", Name: "Cross Gateway", Age: 33, Type: "Adult"}},
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            computeProof(arm.Beacon, arm.Token, idemKey),
		IdempotencyKey:   idemKey,
	})
	bookRaw := readBody(t, bookResp)
	if bookResp.StatusCode != http.StatusCreated {
		t.Fatalf("book status = %d, want 201; body = %s", bookResp.StatusCode, bookRaw)
	}
	var booked bookingResult
	decodeInto(t, bookRaw, &booked)

	pnrResp := doRequest(t, http.MethodGet, serverB.URL+"/api/pnr/"+booked.PNR, nil)
	pnrRaw := readBody(t, pnrResp)
	if pnrResp.StatusCode != http.StatusOK {
		t.Fatalf("pnr status = %d, want 200; body = %s", pnrResp.StatusCode, pnrRaw)
	}
	var pnr pnrResponse
	decodeInto(t, pnrRaw, &pnr)
	if pnr.PNR != booked.PNR || pnr.Status != "confirmed" || len(pnr.Passengers) != 1 || pnr.Passengers[0].Name != "Cross Gateway" {
		t.Fatalf("pnr response = %+v", pnr)
	}
}
