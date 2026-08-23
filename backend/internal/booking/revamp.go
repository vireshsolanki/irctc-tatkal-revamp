package booking

import (
	"context"
	"fmt"
	"hash/fnv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"tatkal/internal/alloc"
	"tatkal/internal/ledger"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/token"
)

const (
	StatusPending     = "pending_payment"
	StatusConfirmed   = "confirmed"
	StatusCompensated = "compensated"
)

type RevampService struct {
	registry          *InventoryRegistry
	gateway           payment.Gateway
	tokens            *token.Service
	metrics           *metrics.Registry
	settlementTimeout time.Duration
	ledger            *ledger.Ledger

	records   sync.Map
	waitlists sync.Map
	nextPNR   atomic.Uint64
}

type bookingRecord struct {
	mu     sync.RWMutex
	ticket Ticket
	err    error
	done   chan struct{}
	once   sync.Once
}

func NewRevampService(registry *InventoryRegistry, gateway payment.Gateway, tokens *token.Service, metricsRegistry *metrics.Registry, settlementTimeout time.Duration) (*RevampService, error) {
	if registry == nil {
		return nil, fmt.Errorf("booking: inventory registry is required")
	}
	if gateway == nil {
		return nil, fmt.Errorf("booking: payment gateway is required")
	}
	if tokens == nil {
		return nil, fmt.Errorf("booking: token service is required")
	}
	if metricsRegistry == nil {
		metricsRegistry = metrics.NewRegistry()
	}
	if settlementTimeout <= 0 {
		settlementTimeout = 30 * time.Second
	}
	metricsRegistry.SetInvariantChecker(registry)

	return &RevampService{
		registry:          registry,
		gateway:           gateway,
		tokens:            tokens,
		metrics:           metricsRegistry,
		settlementTimeout: settlementTimeout,
		ledger:            ledger.New(),
	}, nil
}

func (s *RevampService) Book(ctx context.Context, req Request) (Ticket, error) {
	if ctx == nil {
		return Ticket{}, fmt.Errorf("booking: nil context")
	}
	s.metrics.IncRequests(metrics.ModeRevamp)

	record := &bookingRecord{done: make(chan struct{})}
	actual, loaded := s.records.LoadOrStore(req.IdempotencyKey, record)
	if loaded {
		return actual.(*bookingRecord).snapshot()
	}

	if strings.TrimSpace(req.BookingToken) == "" {
		record.finish(Ticket{}, fmt.Errorf("booking: booking token is required"))
		return record.snapshot()
	}
	if _, err := s.tokens.VerifyAndConsume(req.BookingToken, req.UserID, req.ClassCode, time.Now()); err != nil {
		record.finish(Ticket{}, err)
		return record.snapshot()
	}

	shard, mask, err := s.registry.Resolve(req.TrainNumber, req.ClassCode, req.OriginCode, req.DestinationCode, req.JourneyDate)
	if err != nil {
		record.finish(Ticket{}, err)
		return record.snapshot()
	}

	berth, err := shard.Reserve(mask, parseStrategy(req.Strategy), seedFromString(req.IdempotencyKey))
	if err == ErrChartFrozen {
		record.finish(Ticket{}, err)
		return record.snapshot()
	}
	if err != nil {
		record.finish(Ticket{}, err)
		return record.snapshot()
	}
	if berth < 0 {
		if req.AutoWaitlist {
			return s.waitlist(req, shard, mask, record), nil
		}
		s.metrics.IncRejects(metrics.ModeRevamp)
		record.finish(Ticket{}, ErrSoldOut)
		return record.snapshot()
	}
	s.metrics.IncAllocations(metrics.ModeRevamp)

	ticket := Ticket{
		PNR:            fmt.Sprintf("PNR%010d", s.nextPNR.Add(1)),
		TrainNumber:    shard.TrainNumber,
		ClassCode:      shard.ClassCode,
		JourneyDate:    shard.JourneyDate,
		OriginCode:     strings.ToUpper(strings.TrimSpace(req.OriginCode)),
		DestCode:       strings.ToUpper(strings.TrimSpace(req.DestinationCode)),
		Berth:          berth,
		Mask:           mask,
		Status:         StatusPending,
		UserID:         strings.TrimSpace(req.UserID),
		IdempotencyKey: strings.TrimSpace(req.IdempotencyKey),
	}
	record.setTicket(ticket)
	s.ledger.Append(ledger.Entry{
		ID:             fmt.Sprintf("%s-allocation", req.IdempotencyKey),
		IdempotencyKey: req.IdempotencyKey,
		PNR:            ticket.PNR,
		Type:           "allocation",
		AmountPaise:    req.AmountPaise,
		At:             time.Now(),
	})
	s.syncReconciliation()

	go s.settle(record, shard, req)
	return record.snapshot()
}

func (s *RevampService) Wait(ctx context.Context, idempotencyKey string) (Ticket, error) {
	value, ok := s.records.Load(strings.TrimSpace(idempotencyKey))
	if !ok {
		return Ticket{}, fmt.Errorf("booking: idempotency key %s not found", idempotencyKey)
	}
	record := value.(*bookingRecord)

	select {
	case <-ctx.Done():
		return Ticket{}, ctx.Err()
	case <-record.done:
		return record.snapshot()
	}
}

func (s *RevampService) Get(idempotencyKey string) (Ticket, error, bool) {
	value, ok := s.records.Load(strings.TrimSpace(idempotencyKey))
	if !ok {
		return Ticket{}, nil, false
	}
	ticket, err := value.(*bookingRecord).snapshot()
	return ticket, err, true
}

func (s *RevampService) settle(record *bookingRecord, shard *Shard, req Request) {
	ctx, cancel := context.WithTimeout(context.Background(), s.settlementTimeout)
	defer cancel()

	result, err := s.gateway.Charge(ctx, payment.Request{
		IdempotencyKey: req.IdempotencyKey,
		AmountPaise:    req.AmountPaise,
	})

	ticket, snapshotErr := record.snapshot()
	if snapshotErr != nil {
		return
	}

	if err != nil {
		s.metrics.IncPaymentFailures(metrics.ModeRevamp)
		s.metrics.IncCompensations(metrics.ModeRevamp)
		_ = shard.Release(ticket.Berth, ticket.Mask, "payment_failed")
		s.ledger.Append(ledger.Entry{
			ID:             fmt.Sprintf("%s-compensation", req.IdempotencyKey),
			IdempotencyKey: req.IdempotencyKey,
			PNR:            ticket.PNR,
			Type:           "compensation",
			AmountPaise:    req.AmountPaise,
			At:             time.Now(),
		})
		s.syncReconciliation()
		ticket.Status = StatusCompensated
		ticket.FailureReason = err.Error()
		record.finish(ticket, nil)
		s.fulfillWaitlist(shard)
		return
	}

	ticket.Status = StatusConfirmed
	ticket.PaymentRef = result.Reference
	s.metrics.IncTicketsSold(metrics.ModeRevamp)
	s.metrics.ObserveOriginStation(ticket.OriginCode)
	s.ledger.Append(ledger.Entry{
		ID:             fmt.Sprintf("%s-settlement", req.IdempotencyKey),
		IdempotencyKey: req.IdempotencyKey,
		PNR:            ticket.PNR,
		Type:           "settlement",
		AmountPaise:    req.AmountPaise,
		At:             time.Now(),
	})
	s.syncReconciliation()
	record.finish(ticket, nil)
}

func (s *RevampService) LedgerSummary() ledger.Summary {
	return s.ledger.Summary()
}

func (r *bookingRecord) setTicket(ticket Ticket) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.ticket = ticket
}

func (r *bookingRecord) finish(ticket Ticket, err error) {
	r.once.Do(func() {
		r.mu.Lock()
		r.ticket = ticket
		r.err = err
		r.mu.Unlock()
		close(r.done)
	})
}

func (r *bookingRecord) snapshot() (Ticket, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.ticket, r.err
}

func (s *RevampService) syncReconciliation() {
	err := s.ledger.Reconcile()
	summary := s.ledger.Summary()
	s.metrics.SetReconciliation(err == nil, len(summary.Entries), err)
}

func parseStrategy(value string) alloc.Strategy {
	normalized := alloc.Strategy(strings.ToLower(strings.TrimSpace(value)))
	switch normalized {
	case "":
		return ""
	case alloc.StrategyRandom:
		return alloc.StrategyRandom
	case alloc.StrategyBestFit:
		return alloc.StrategyBestFit
	case alloc.StrategyFirstFit:
		return alloc.StrategyFirstFit
	default:
		return ""
	}
}

func seedFromString(value string) int64 {
	hasher := fnv.New64a()
	_, _ = hasher.Write([]byte(value))
	return int64(hasher.Sum64())
}
