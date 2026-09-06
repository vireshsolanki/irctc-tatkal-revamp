package booking

import (
	"context"
	"errors"
	"time"
)

var ErrSoldOut = errors.New("booking: no berth available")
var ErrChartFrozen = errors.New("booking: chart is frozen")
var ErrAdmissionPending = errors.New("booking: token queue position is not admitted yet")
var ErrOriginBudgetExhausted = errors.New("booking: station budget exhausted")

type OrderPolicy string

const (
	OrderArrival    OrderPolicy = "arrival"
	OrderRandomised OrderPolicy = "randomised"
)

type Request struct {
	TrainNumber     string
	ClassCode       string
	OriginCode      string
	DestinationCode string
	JourneyDate     time.Time
	UserID          string
	AmountPaise     int64
	IdempotencyKey  string
	BookingToken    string
	PaymentToken    string
	Strategy        string
	AutoWaitlist    bool
}

type Ticket struct {
	PNR              string `json:"pnr"`
	TrainNumber      string `json:"train_number"`
	ClassCode        string `json:"class_code"`
	JourneyDate      string `json:"journey_date"`
	OriginCode       string `json:"origin_code"`
	DestCode         string `json:"destination_code"`
	Berth            int    `json:"berth"`
	Mask             uint64 `json:"mask"`
	PaymentRef       string `json:"payment_ref,omitempty"`
	Status           string `json:"status,omitempty"`
	FailureReason    string `json:"failure_reason,omitempty"`
	UserID           string `json:"user_id,omitempty"`
	IdempotencyKey   string `json:"idempotency_key,omitempty"`
	WaitlistPosition int    `json:"waitlist_position,omitempty"`
}

type RevampOptions struct {
	OrderPolicy             OrderPolicy
	Admission               *AdmissionWindow
	SettlementRecoveryEvery time.Duration
	SettlementRecoveryBatch int
	History                 BookingHistoryRecorder
	HistoryFallback         BookingHistoryFallback
}

// BookingHistoryRecord is a durable, human-queryable record of one booking
// outcome, written to the Postgres account plane. It is deliberately a
// plain struct (not accounts.BookingHistory directly) so this package never
// imports the accounts/Postgres driver -- cmd/tatkal adapts between the two.
type BookingHistoryRecord struct {
	IdempotencyKey  string
	UserID          string
	PNR             string
	TrainNumber     string
	ClassCode       string
	JourneyDate     string
	OriginCode      string
	DestinationCode string
	Status          string
	AmountPaise     int64
}

// BookingHistoryRecorder writes BookingHistoryRecord to a durable store
// (Postgres in production). It is optional: RevampService works exactly as
// before if unset. See docs/10-production-readiness.md -- /bookings had no
// durable, human-queryable record at all (booking_history was dead code,
// only wired to the separate /api/book gateway path); this closes that gap
// for the hot path every load test in this session actually exercises.
// Implementations MUST be best-effort: a failure here (e.g. Postgres down)
// must never fail or delay the booking itself, since the allocation hot
// path (DynamoDB) is the source of truth and must keep working regardless.
type BookingHistoryRecorder interface {
	RecordBooking(ctx context.Context, record BookingHistoryRecord) error
}

// BookingHistoryFallback catches a BookingHistoryRecorder failure so it is
// never simply lost. Found necessary by a real AWS chaos test in this
// session: with only BookingHistoryRecorder wired, an RDS outage during the
// window a request happened to run in permanently dropped that request's
// history row (15 out of 5,000 in that run) -- confirmed by direct
// DynamoDB-vs-Postgres count comparison after the outage ended. Enqueues to
// the existing tatkal-prod-settlement SQS queue (already provisioned,
// already IAM-wired, previously unused) for a background consumer to retry;
// SQS's own redrive policy moves a message that keeps failing to the
// existing settlement DLQ automatically. Optional and best-effort, same
// contract as BookingHistoryRecorder: a publish failure must never affect
// the booking itself.
type BookingHistoryFallback interface {
	Publish(ctx context.Context, record BookingHistoryRecord) error
}
