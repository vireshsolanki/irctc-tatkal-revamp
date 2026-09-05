package booking

import (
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
}
