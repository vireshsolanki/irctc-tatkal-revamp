package gateway

import (
	"net/http"
	"testing"
	"time"
)

func TestBookFastRejectsSoldOutBeforeWallet(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("22998")

	// Drive the shard to its waitlist boundary (exhausting the origin fairness budget).
	h.fillToWaitlistBoundary("22998", "2A", journeyDate, 2565, "fastreject-fill", 60)

	parsedDate, err := time.Parse("2006-01-02", journeyDate)
	if err != nil {
		t.Fatalf("parse journey date: %v", err)
	}
	shard, err := h.registry.ShardFor("22998", "2A", parsedDate)
	if err != nil {
		t.Fatalf("ShardFor() error = %v", err)
	}
	budget, ok := shard.OriginBudget("YPR")
	if !ok || budget != 0 {
		t.Fatalf("OriginBudget(YPR) = %d, ok = %v, want 0, true", budget, ok)
	}

	// autoWaitlist: false -> fast-rejects from memory before wallet hold with 409 Conflict.
	armReject := h.arm("22998", "2A", journeyDate)
	idemKeyReject := "fastreject-soldout-attempt"
	proofReject := computeProof(armReject.Beacon, armReject.Token, idemKeyReject)
	autoWaitlistFalse := false
	reqReject := bookRequest{
		TrainID:          "22998",
		ClassCode:        "2A",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p1", Name: "Reject Passenger", Age: 30, Type: "Adult"}},
		FarePerPassenger: 2565,
		Token:            armReject.Token,
		Proof:            proofReject,
		IdempotencyKey:   idemKeyReject,
		AutoWaitlist:     &autoWaitlistFalse,
	}
	respReject := doRequest(t, http.MethodPost, h.url("/api/book"), reqReject)
	rawReject := readBody(t, respReject)
	if respReject.StatusCode != http.StatusConflict {
		t.Fatalf("status = %d, want 409; body = %s", respReject.StatusCode, rawReject)
	}
	var envelope apiError
	decodeInto(t, rawReject, &envelope)
	if envelope.Message != "Seats for this train were taken at confirm time." {
		t.Fatalf("message = %q, want %q", envelope.Message, "Seats for this train were taken at confirm time.")
	}

	// autoWaitlist: true -> proceeds to waitlist with 202 Accepted.
	armWL := h.arm("22998", "2A", journeyDate)
	idemKeyWL := "fastreject-waitlist-attempt"
	proofWL := computeProof(armWL.Beacon, armWL.Token, idemKeyWL)
	autoWaitlistTrue := true
	reqWL := bookRequest{
		TrainID:          "22998",
		ClassCode:        "2A",
		Date:             journeyDate,
		Passengers:       []passengerJSON{{ID: "p2", Name: "Waitlist Passenger", Age: 30, Type: "Adult"}},
		FarePerPassenger: 2565,
		Token:            armWL.Token,
		Proof:            proofWL,
		IdempotencyKey:   idemKeyWL,
		AutoWaitlist:     &autoWaitlistTrue,
	}
	respWL := doRequest(t, http.MethodPost, h.url("/api/book"), reqWL)
	rawWL := readBody(t, respWL)
	if respWL.StatusCode != http.StatusAccepted {
		t.Fatalf("status = %d, want 202; body = %s", respWL.StatusCode, rawWL)
	}
	var result bookingResult
	decodeInto(t, rawWL, &result)
	if result.Status != "waitlisted" {
		t.Fatalf("status = %q, want waitlisted", result.Status)
	}
}
