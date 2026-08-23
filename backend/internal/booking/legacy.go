package booking

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
)

var ErrSoldOut = errors.New("booking: no berth available")
var ErrChartFrozen = errors.New("booking: chart is frozen")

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

type LegacyService struct {
	gateway     payment.Gateway
	holdTimeout time.Duration
	metrics     *metrics.Registry

	profiles map[string]inventory.TrainProfile
	shards   sync.Map
	nextPNR  atomic.Uint64
}

type legacyShard struct {
	mu     sync.Mutex
	berths []uint64
}

func NewLegacyService(trains []inventory.TrainProfile, gateway payment.Gateway, holdTimeout time.Duration) (*LegacyService, error) {
	if gateway == nil {
		return nil, fmt.Errorf("booking: payment gateway is required")
	}
	if holdTimeout <= 0 {
		holdTimeout = 3 * time.Minute
	}

	profiles := make(map[string]inventory.TrainProfile, len(trains))
	for _, train := range trains {
		if err := train.Validate(); err != nil {
			return nil, fmt.Errorf("booking: invalid train %s: %w", train.Number, err)
		}
		if _, exists := profiles[train.Number]; exists {
			return nil, fmt.Errorf("booking: duplicate train number %s", train.Number)
		}
		profiles[train.Number] = train
	}

	return &LegacyService{
		gateway:     gateway,
		holdTimeout: holdTimeout,
		profiles:    profiles,
	}, nil
}

func (s *LegacyService) SetMetrics(registry *metrics.Registry) {
	s.metrics = registry
}

// Book intentionally holds the shard lock across the payment call to model the
// legacy IRCTC failure mode described in the spec.
func (s *LegacyService) Book(ctx context.Context, req Request) (Ticket, error) {
	if ctx == nil {
		return Ticket{}, fmt.Errorf("booking: nil context")
	}
	if s.metrics != nil {
		s.metrics.IncRequests(metrics.ModeLegacy)
	}
	if strings.TrimSpace(req.IdempotencyKey) == "" {
		return Ticket{}, fmt.Errorf("booking: idempotency key is required")
	}
	if strings.TrimSpace(req.UserID) == "" {
		return Ticket{}, fmt.Errorf("booking: user id is required")
	}

	profile, ok := s.profiles[strings.TrimSpace(req.TrainNumber)]
	if !ok {
		return Ticket{}, fmt.Errorf("booking: unknown train %s", req.TrainNumber)
	}

	berthCount, err := profile.BerthCount(req.ClassCode)
	if err != nil {
		return Ticket{}, err
	}
	mask, err := profile.Mask(req.OriginCode, req.DestinationCode)
	if err != nil {
		return Ticket{}, err
	}

	shard := s.getOrCreateShard(profile.Number, req.JourneyDate, req.ClassCode, berthCount)
	holdCtx, cancel := context.WithTimeout(ctx, s.holdTimeout)
	defer cancel()

	shard.mu.Lock()
	defer shard.mu.Unlock()

	berth := firstFit(shard.berths, mask)
	if berth < 0 {
		if s.metrics != nil {
			s.metrics.IncRejects(metrics.ModeLegacy)
		}
		return Ticket{}, ErrSoldOut
	}

	shard.berths[berth] |= mask
	if s.metrics != nil {
		s.metrics.IncAllocations(metrics.ModeLegacy)
	}
	result, err := s.gateway.Charge(holdCtx, payment.Request{
		IdempotencyKey: req.IdempotencyKey,
		AmountPaise:    req.AmountPaise,
	})
	if err != nil {
		shard.berths[berth] &^= mask
		if s.metrics != nil {
			s.metrics.IncPaymentFailures(metrics.ModeLegacy)
		}
		return Ticket{}, err
	}
	if s.metrics != nil {
		s.metrics.IncTicketsSold(metrics.ModeLegacy)
	}

	return Ticket{
		PNR:            fmt.Sprintf("PNR%010d", s.nextPNR.Add(1)),
		TrainNumber:    profile.Number,
		ClassCode:      strings.ToUpper(strings.TrimSpace(req.ClassCode)),
		JourneyDate:    req.JourneyDate.Format("2006-01-02"),
		OriginCode:     strings.ToUpper(strings.TrimSpace(req.OriginCode)),
		DestCode:       strings.ToUpper(strings.TrimSpace(req.DestinationCode)),
		Berth:          berth,
		Mask:           mask,
		PaymentRef:     result.Reference,
		Status:         StatusConfirmed,
		UserID:         strings.TrimSpace(req.UserID),
		IdempotencyKey: strings.TrimSpace(req.IdempotencyKey),
	}, nil
}

func (s *LegacyService) getOrCreateShard(trainNumber string, journeyDate time.Time, classCode string, berthCount int) *legacyShard {
	key := fmt.Sprintf("%s|%s|%s", strings.TrimSpace(trainNumber), journeyDate.Format("2006-01-02"), strings.ToUpper(strings.TrimSpace(classCode)))
	if existing, ok := s.shards.Load(key); ok {
		return existing.(*legacyShard)
	}

	shard := &legacyShard{berths: make([]uint64, berthCount)}
	actual, _ := s.shards.LoadOrStore(key, shard)
	return actual.(*legacyShard)
}

func firstFit(berths []uint64, mask uint64) int {
	for i, occ := range berths {
		if occ&mask == 0 {
			return i
		}
	}
	return -1
}
