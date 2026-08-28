package gateway

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"tatkal/internal/booking"
)

func TestBookConfirmedMapsCoach(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "book-confirmed-1"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)

	req := bookRequest{
		TrainID:   "20686",
		ClassCode: "SL",
		Date:      journeyDate,
		Passengers: []passengerJSON{
			{ID: "anita", Name: "Anita Rao", Age: 34, Type: "Adult"},
		},
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            proof,
		IdempotencyKey:   idemKey,
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("status = %d, want 201; body = %s", resp.StatusCode, raw)
	}

	var result bookingResult
	decodeInto(t, raw, &result)
	if result.Status != "confirmed" {
		t.Fatalf("status = %q, want confirmed", result.Status)
	}
	if result.Coach != "S1" && result.Coach != "S2" {
		t.Fatalf("coach = %q, want S1 or S2", result.Coach)
	}
	if result.Berth < 1 || result.Berth > 72 {
		t.Fatalf("berth = %d, want 1..72", result.Berth)
	}
	if result.Fare != 680 {
		t.Fatalf("fare = %d, want 680", result.Fare)
	}
	if result.Quota != "Tatkal" {
		t.Fatalf("quota = %q, want Tatkal", result.Quota)
	}
	if result.BookedAt <= 0 {
		t.Fatalf("bookedAt = %d, want > 0", result.BookedAt)
	}
	if result.PNR == "" {
		t.Fatal("pnr is empty")
	}
}

func TestBookIdempotentReplayKeepsBookedAt(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "book-replay-stable"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)
	req := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "Replay Rider", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            proof,
		IdempotencyKey:   idemKey,
	}

	resp1 := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw1 := readBody(t, resp1)
	if resp1.StatusCode != http.StatusCreated {
		t.Fatalf("first status = %d, want 201; body = %s", resp1.StatusCode, raw1)
	}
	var first bookingResult
	decodeInto(t, raw1, &first)

	resp2 := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw2 := readBody(t, resp2)
	if resp2.StatusCode != http.StatusCreated {
		t.Fatalf("replay status = %d, want 201; body = %s", resp2.StatusCode, raw2)
	}
	var replay bookingResult
	decodeInto(t, raw2, &replay)

	if replay.PNR != first.PNR {
		t.Fatalf("replay pnr = %q, want %q", replay.PNR, first.PNR)
	}
	if replay.BookedAt != first.BookedAt {
		t.Fatalf("replay bookedAt = %d, want %d", replay.BookedAt, first.BookedAt)
	}
}

func TestBookBadProofRejected(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "book-bad-proof-1"

	req := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            "not-the-right-proof",
		IdempotencyKey:   idemKey,
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401; body = %s", resp.StatusCode, raw)
	}
	var envelope apiError
	decodeInto(t, raw, &envelope)
	if envelope.Message != "This booking could not be verified." {
		t.Fatalf("message = %q", envelope.Message)
	}
	if envelope.Recovery != "Re-open the Ready Room to re-arm, then try again." {
		t.Fatalf("recovery = %q", envelope.Recovery)
	}

	dashResp := doRequest(t, http.MethodGet, h.url("/api/ops/dashboard"), nil)
	dashRaw := readBody(t, dashResp)
	var dashboard opsDashboardResponse
	decodeInto(t, dashRaw, &dashboard)
	if dashboard.Metrics.Revamp.VerificationRejects < 1 {
		t.Fatalf("revamp.verificationRejects = %d, want >= 1 after forged-proof POST", dashboard.Metrics.Revamp.VerificationRejects)
	}
}

func TestBookInvalidTokenRejected(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	idemKey := "book-bad-token-1"
	req := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680,
		Token:            "not-a-real-token",
		Proof:            "irrelevant",
		IdempotencyKey:   idemKey,
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401; body = %s", resp.StatusCode, raw)
	}
}

func TestBookFailQueryParamShortCircuits(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodPost, h.url("/api/book?fail=1"), bookRequest{})
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body = %s", resp.StatusCode, raw)
	}
	assertPaymentFailEnvelope(t, raw)
}

func TestBookFailBodyFieldShortCircuits(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	req := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680,
		Fail:             true,
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body = %s", resp.StatusCode, raw)
	}
	assertPaymentFailEnvelope(t, raw)
}

func assertPaymentFailEnvelope(t *testing.T, raw []byte) {
	t.Helper()
	var envelope apiError
	decodeInto(t, raw, &envelope)
	if envelope.Message != "The payment handoff did not finish." {
		t.Fatalf("message = %q", envelope.Message)
	}
	if envelope.Recovery != "Your passengers and preferences are still saved." {
		t.Fatalf("recovery = %q", envelope.Recovery)
	}
}

func TestWriteBookErrorAdmissionPendingIsRetryable(t *testing.T) {
	t.Parallel()

	recorder := httptest.NewRecorder()
	(&Gateway{}).writeBookError(recorder, booking.ErrAdmissionPending)

	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", recorder.Code)
	}
	if retryAfter := recorder.Header().Get("Retry-After"); retryAfter != "1" {
		t.Fatalf("Retry-After = %q, want 1", retryAfter)
	}

	var envelope apiError
	decodeInto(t, recorder.Body.Bytes(), &envelope)
	if envelope.Message != msgQueuePending {
		t.Fatalf("message = %q, want %q", envelope.Message, msgQueuePending)
	}
	if envelope.Recovery != recoveryQueuePending {
		t.Fatalf("recovery = %q, want %q", envelope.Recovery, recoveryQueuePending)
	}
}

func TestBookDefaultWaitlistedHasPosition(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("22998")

	// 22998/2A has 46 physical berths but a much smaller per-origin fairness
	// budget from YPR; filling it drives the shard into waitlist territory
	// quickly regardless of the exact budget number.
	_, waitlisted := h.fillToWaitlistBoundary("22998", "2A", journeyDate, 2565, "default-waitlist", 60)
	if waitlisted.Status != "waitlisted" {
		t.Fatalf("status = %q, want waitlisted", waitlisted.Status)
	}
	if waitlisted.WaitlistPosition < 1 {
		t.Fatalf("waitlistPosition = %d, want >= 1", waitlisted.WaitlistPosition)
	}
	if waitlisted.Coach != "" || waitlisted.Berth != 0 {
		t.Fatalf("waitlisted coach/berth = %q/%d, want empty/0", waitlisted.Coach, waitlisted.Berth)
	}
	if waitlisted.PNR == "" {
		t.Fatal("waitlisted pnr is empty")
	}
}

func TestBookAutoWaitlistFalseSoldOut(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("22998")

	// Drive the shard to its waitlist boundary first (default autoWaitlist).
	h.fillToWaitlistBoundary("22998", "2A", journeyDate, 2565, "soldout-fill", 60)

	// A fresh request with autoWaitlist:false must now be rejected outright
	// instead of being queued.
	arm := h.arm("22998", "2A", journeyDate)
	idemKey := "soldout-final"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)
	autoWaitlist := false
	req := bookRequest{
		TrainID:          "22998",
		ClassCode:        "2A",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 2565,
		Token:            arm.Token,
		Proof:            proof,
		IdempotencyKey:   idemKey,
		AutoWaitlist:     &autoWaitlist,
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("status = %d, want 409; body = %s", resp.StatusCode, raw)
	}
	var envelope apiError
	decodeInto(t, raw, &envelope)
	if envelope.Message != "Seats for this train were taken at confirm time." {
		t.Fatalf("message = %q", envelope.Message)
	}
}

func TestBookPaymentFailureRateGatewayReturns503(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{failureRate: 1})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "payment-fail-1"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)
	req := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            proof,
		IdempotencyKey:   idemKey,
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body = %s", resp.StatusCode, raw)
	}
	assertPaymentFailEnvelope(t, raw)
}

func TestBookFreshIdempotencyKeyRetrySucceeds(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{failureRate: 1})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "retry-first-attempt"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)
	req := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            proof,
		IdempotencyKey:   idemKey,
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("first attempt status = %d, want 503; body = %s", resp.StatusCode, raw)
	}

	// The payment gateway recovers; a fresh idempotency key (reusing the
	// failed key would replay the stored failure) must now succeed.
	h.paymentGateway.FailureRate = 0

	arm2 := h.arm("20686", "SL", journeyDate)
	idemKey2 := "retry-second-attempt"
	proof2 := computeProof(arm2.Beacon, arm2.Token, idemKey2)
	req2 := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "P One", Age: 30, Type: "Adult"}},
		FarePerPassenger: 680,
		Token:            arm2.Token,
		Proof:            proof2,
		IdempotencyKey:   idemKey2,
	}
	resp2 := doRequest(t, http.MethodPost, h.url("/api/book"), req2)
	raw2 := readBody(t, resp2)
	if resp2.StatusCode != http.StatusCreated {
		t.Fatalf("retry status = %d, want 201; body = %s", resp2.StatusCode, raw2)
	}
	var result bookingResult
	decodeInto(t, raw2, &result)
	if result.Status != "confirmed" {
		t.Fatalf("retry status field = %q, want confirmed", result.Status)
	}
}

func TestBookPassengerCountValidation(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "too-many-passengers"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)

	passengers := make([]passengerJSON, 7)
	for i := range passengers {
		passengers[i] = passengerJSON{ID: "p", Name: "P", Age: 30, Type: "Adult"}
	}
	req := bookRequest{
		TrainID:          "20686",
		ClassCode:        "SL",
		Date:             journeyDate,
		Passengers:       passengers,
		FarePerPassenger: 680,
		Token:            arm.Token,
		Proof:            proof,
		IdempotencyKey:   idemKey,
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), req)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body = %s", resp.StatusCode, raw)
	}
}

func TestBookTolerantDecoderIgnoresUnknownFields(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("20686")

	arm := h.arm("20686", "SL", journeyDate)
	idemKey := "book-unknown-fields"
	proof := computeProof(arm.Beacon, arm.Token, idemKey)

	payload := map[string]any{
		"trainId":          "20686",
		"classCode":        "SL",
		"date":             journeyDate,
		"passengers":       []map[string]any{{"id": "p1", "name": "P One", "age": 30, "type": "Adult"}},
		"farePerPassenger": 680,
		"token":            arm.Token,
		"proof":            proof,
		"idempotencyKey":   idemKey,
		"paymentMethodId":  "upi-anita",
		"somethingUnknown": "should be ignored, not rejected",
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("marshal payload: %v", err)
	}
	resp := doRequest(t, http.MethodPost, h.url("/api/book"), json.RawMessage(raw))
	body := readBody(t, resp)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("status = %d, want 201; body = %s", resp.StatusCode, body)
	}
}
