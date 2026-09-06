package booking

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"hash/fnv"
	"strings"
	"sync"
	"time"

	"tatkal/internal/alloc"
	"tatkal/internal/ledger"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

const (
	StatusPending     = "pending_payment"
	StatusConfirmed   = "confirmed"
	StatusCompensated = "compensated"
)

var ErrBusy = errors.New("booking: settlement backlog full")

type RevampService struct {
	registry          *InventoryRegistry
	store             store.Store
	gateway           payment.Gateway
	tokens            *token.Service
	metrics           *metrics.Registry
	settlementTimeout time.Duration
	recoveryEvery     time.Duration
	recoveryBatch     int
	ledger            *ledger.Ledger
	orderPolicy       OrderPolicy
	admission         *AdmissionWindow
	history           BookingHistoryRecorder
	historyFallback   BookingHistoryFallback

	settleQueue chan settleJob
	records     sync.Map
	waitlists   sync.Map
}

type settleJob struct {
	record *bookingRecord
	shard  *Shard
	req    Request
}

type bookingRecord struct {
	mu     sync.RWMutex
	ticket Ticket
	err    error
	done   chan struct{}
	once   sync.Once
	key    string
	expiry time.Time
}

type persistedBookingRecord struct {
	Ticket     Ticket                     `json:"ticket"`
	Error      string                     `json:"error,omitempty"`
	Settlement *persistedSettlementRecord `json:"settlement,omitempty"`
}

type persistedSettlementRecord struct {
	TrainNumber     string `json:"train_number"`
	ClassCode       string `json:"class_code"`
	OriginCode      string `json:"origin_code"`
	DestinationCode string `json:"destination_code"`
	JourneyDate     string `json:"journey_date"`
	UserID          string `json:"user_id"`
	AmountPaise     int64  `json:"amount_paise"`
	IdempotencyKey  string `json:"idempotency_key"`
	PaymentToken    string `json:"payment_token"`
	Strategy        string `json:"strategy,omitempty"`
	AutoWaitlist    bool   `json:"auto_waitlist,omitempty"`
}

func NewRevampService(registry *InventoryRegistry, gateway payment.Gateway, tokens *token.Service, metricsRegistry *metrics.Registry, settlementTimeout time.Duration, options ...RevampOptions) (*RevampService, error) {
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
	opts := RevampOptions{
		OrderPolicy: OrderArrival,
	}
	if len(options) > 0 {
		if options[0].OrderPolicy != "" {
			opts.OrderPolicy = options[0].OrderPolicy
		}
		opts.Admission = options[0].Admission
		opts.SettlementRecoveryEvery = options[0].SettlementRecoveryEvery
		opts.SettlementRecoveryBatch = options[0].SettlementRecoveryBatch
		opts.History = options[0].History
		opts.HistoryFallback = options[0].HistoryFallback
	}
	if opts.Admission == nil {
		admission, err := NewAdmissionWindow(opts.OrderPolicy, time.Now(), 128, 0, 16384)
		if err != nil {
			return nil, err
		}
		opts.Admission = admission
	}
	metricsRegistry.SetInvariantChecker(registry)
	service := &RevampService{
		registry:          registry,
		store:             registry.Store(),
		gateway:           gateway,
		tokens:            tokens,
		metrics:           metricsRegistry,
		settlementTimeout: settlementTimeout,
		recoveryEvery:     opts.SettlementRecoveryEvery,
		recoveryBatch:     opts.SettlementRecoveryBatch,
		ledger:            ledger.New(),
		orderPolicy:       opts.OrderPolicy,
		admission:         opts.Admission,
		history:           opts.History,
		historyFallback:   opts.HistoryFallback,
		settleQueue:       make(chan settleJob, 1024),
	}
	service.startSettlers(32)
	service.startSettlementRecovery()
	return service, nil
}

func (s *RevampService) Book(ctx context.Context, req Request) (Ticket, error) {
	if ctx == nil {
		return Ticket{}, fmt.Errorf("booking: nil context")
	}
	s.metrics.IncRequests(metrics.ModeRevamp)

	key := strings.TrimSpace(req.IdempotencyKey)
	if key == "" || len(key) > 128 {
		return Ticket{}, fmt.Errorf("booking: idempotency key must be between 1 and 128 characters")
	}

	if value, ok := s.records.Load(key); ok {
		return value.(*bookingRecord).snapshot()
	}
	if ticket, err, ok := s.loadStoredRecord(ctx, key); ok {
		return ticket, err
	}

	if strings.TrimSpace(req.BookingToken) == "" {
		return Ticket{}, fmt.Errorf("booking: booking token is required")
	}
	claims, err := s.tokens.Verify(req.BookingToken, time.Now())
	if err != nil {
		return Ticket{}, err
	}
	if strings.TrimSpace(req.UserID) != "" && strings.TrimSpace(claims.Subject) != strings.TrimSpace(req.UserID) {
		return Ticket{}, token.ErrInvalidToken
	}
	if s.orderPolicy == OrderRandomised && !s.admission.Admit(claims.QueuePosition, time.Now()) {
		return Ticket{}, ErrAdmissionPending
	}
	if verifier, ok := s.gateway.(payment.SpendVerifier); ok {
		if strings.TrimSpace(req.PaymentToken) == "" {
			return Ticket{}, fmt.Errorf("booking: payment token is required")
		}
		if _, err := verifier.VerifySpend(req.PaymentToken, req.UserID, req.AmountPaise, time.Now()); err != nil {
			return Ticket{}, err
		}
	}
	if _, err := s.tokens.VerifyAndConsume(req.BookingToken, req.UserID, req.ClassCode, time.Now()); err != nil {
		return Ticket{}, err
	}

	claimedRecord, claimed, err := s.store.ClaimIdempotency(ctx, key, 15*time.Minute, store.IdempotencyRecord{
		Key:    key,
		Status: StatusPending,
	})
	if err != nil {
		return Ticket{}, err
	}
	if !claimed {
		ticket, loadErr, _ := s.loadStoredRecord(ctx, key)
		return ticket, loadErr
	}

	record := &bookingRecord{
		done:   make(chan struct{}),
		key:    key,
		expiry: claimedRecord.ExpiresAt,
	}
	s.records.Store(key, record)

	shard, mask, err := s.registry.Resolve(req.TrainNumber, req.ClassCode, req.OriginCode, req.DestinationCode, req.JourneyDate)
	if err != nil {
		return s.failBooking(ctx, record, Ticket{}, err)
	}

	berth, err := shard.Reserve(req.OriginCode, mask, parseStrategy(req.Strategy), seedFromString(req.IdempotencyKey))
	if err == ErrChartFrozen {
		return s.failBooking(ctx, record, Ticket{}, err)
	}
	if err == ErrOriginBudgetExhausted && req.AutoWaitlist {
		ticket, err := s.waitlist(ctx, req, shard, mask, record)
		if err != nil {
			return s.failBooking(ctx, record, Ticket{}, err)
		}
		if persistErr := s.persistTicket(ctx, record, ticket, nil, nil); persistErr != nil {
			return Ticket{}, persistErr
		}
		return ticket, nil
	}
	if err != nil {
		return s.failBooking(ctx, record, Ticket{}, err)
	}
	if berth < 0 {
		if req.AutoWaitlist {
			ticket, err := s.waitlist(ctx, req, shard, mask, record)
			if err != nil {
				return s.failBooking(ctx, record, Ticket{}, err)
			}
			if err := s.persistTicket(ctx, record, ticket, nil, nil); err != nil {
				return Ticket{}, err
			}
			return ticket, nil
		}
		s.metrics.IncRejects(metrics.ModeRevamp)
		return s.failBooking(ctx, record, Ticket{}, ErrSoldOut)
	}
	s.metrics.IncAllocations(metrics.ModeRevamp)
	pnr, err := s.nextTicketNumber(ctx, "PNR")
	if err != nil {
		_ = shard.Release(req.OriginCode, berth, mask, "pnr_sequence_failed")
		return s.failBooking(ctx, record, Ticket{}, err)
	}

	ticket := Ticket{
		PNR:            pnr,
		TrainNumber:    shard.TrainNumber,
		ClassCode:      shard.ClassCode,
		JourneyDate:    shard.JourneyDate,
		OriginCode:     strings.ToUpper(strings.TrimSpace(req.OriginCode)),
		DestCode:       strings.ToUpper(strings.TrimSpace(req.DestinationCode)),
		Berth:          berth,
		Mask:           mask,
		Status:         StatusPending,
		UserID:         strings.TrimSpace(req.UserID),
		IdempotencyKey: key,
	}
	record.setTicket(ticket)
	if err := s.persistTicket(ctx, record, ticket, &req, nil); err != nil {
		_ = shard.Release(ticket.OriginCode, ticket.Berth, ticket.Mask, "persist_failed")
		_ = s.store.DeleteIdempotency(ctx, key)
		s.records.Delete(key)
		return Ticket{}, err
	}
	if !s.enqueueSettlement(record, shard, req) {
		_ = shard.Release(ticket.OriginCode, ticket.Berth, ticket.Mask, "settlement_queue_full")
		_ = s.store.DeleteIdempotency(ctx, key)
		s.records.Delete(key)
		return Ticket{}, ErrBusy
	}
	s.ledger.Append(ledger.Entry{
		ID:             fmt.Sprintf("%s-allocation", req.IdempotencyKey),
		IdempotencyKey: req.IdempotencyKey,
		PNR:            ticket.PNR,
		Type:           "allocation",
		AmountPaise:    req.AmountPaise,
		At:             time.Now(),
	})
	_ = s.store.AppendLedger(ctx, store.LedgerEntry{
		ID:             fmt.Sprintf("%s-allocation", req.IdempotencyKey),
		IdempotencyKey: req.IdempotencyKey,
		PNR:            ticket.PNR,
		Type:           "allocation",
		AmountPaise:    req.AmountPaise,
		At:             time.Now(),
	})
	s.syncReconciliation()
	return record.snapshot()
}

func (s *RevampService) Wait(ctx context.Context, idempotencyKey string) (Ticket, error) {
	key := strings.TrimSpace(idempotencyKey)
	if value, ok := s.records.Load(key); ok {
		record := value.(*bookingRecord)
		select {
		case <-ctx.Done():
			return Ticket{}, ctx.Err()
		case <-record.done:
			return record.snapshot()
		}
	}

	ticker := time.NewTicker(20 * time.Millisecond)
	defer ticker.Stop()
	for {
		ticket, err, ok := s.loadStoredRecord(ctx, key)
		if ok && isTerminalStatus(ticket.Status, err) {
			return ticket, err
		}
		select {
		case <-ctx.Done():
			return Ticket{}, ctx.Err()
		case <-ticker.C:
		}
	}
}

func (s *RevampService) Get(idempotencyKey string) (Ticket, error, bool) {
	key := strings.TrimSpace(idempotencyKey)
	if value, ok := s.records.Load(key); ok {
		ticket, err := value.(*bookingRecord).snapshot()
		return ticket, err, true
	}
	return s.loadStoredRecord(context.Background(), key)
}

// recordHistory writes a durable, human-queryable copy of ticket to Postgres
// (when a recorder is configured). Best-effort by design: DynamoDB remains
// the source of truth for the booking decision itself, so a failure here
// (e.g. Postgres unreachable) is logged and swallowed, never surfaced to the
// caller and never allowed to block or fail the booking.
func (s *RevampService) recordHistory(ctx context.Context, ticket Ticket, amountPaise int64) {
	if s.history == nil {
		return
	}
	record := BookingHistoryRecord{
		IdempotencyKey:  ticket.IdempotencyKey,
		UserID:          ticket.UserID,
		PNR:             ticket.PNR,
		TrainNumber:     ticket.TrainNumber,
		ClassCode:       ticket.ClassCode,
		JourneyDate:     ticket.JourneyDate,
		OriginCode:      ticket.OriginCode,
		DestinationCode: ticket.DestCode,
		Status:          ticket.Status,
		AmountPaise:     amountPaise,
	}
	if err := s.history.RecordBooking(ctx, record); err != nil {
		s.metrics.IncBookingHistoryFailures(metrics.ModeRevamp)
		// Direct write failed (e.g. Postgres unreachable) -- hand it to the
		// retry queue rather than lose it. Also best-effort: if the
		// fallback itself fails (or isn't configured), the row is lost,
		// same as before this existed, but never silently -- the metric
		// above always increments first.
		if s.historyFallback != nil {
			_ = s.historyFallback.Publish(ctx, record)
		}
	}
}

func (s *RevampService) settle(record *bookingRecord, shard *Shard, req Request) {
	ctx, cancel := context.WithTimeout(context.Background(), s.settlementTimeout)
	defer cancel()

	ticket, snapshotErr := record.snapshot()
	if snapshotErr != nil {
		return
	}

	result, err := s.gateway.Charge(ctx, payment.Request{
		IdempotencyKey: req.IdempotencyKey,
		UserID:         req.UserID,
		AmountPaise:    req.AmountPaise,
		PaymentToken:   req.PaymentToken,
		PNR:            ticket.PNR,
	})

	if err != nil {
		if payment.IsRetryableSettlementError(err) {
			ticket.FailureReason = err.Error()
			record.setTicket(ticket)
			_ = s.persistTicket(context.Background(), record, ticket, &req, nil)
			return
		}
		s.metrics.IncPaymentFailures(metrics.ModeRevamp)
		s.metrics.IncCompensations(metrics.ModeRevamp)
		if releaser, ok := s.gateway.(payment.Releaser); ok {
			_ = releaser.Release(ctx, payment.Request{
				IdempotencyKey: req.IdempotencyKey,
				UserID:         req.UserID,
				AmountPaise:    req.AmountPaise,
				PaymentToken:   req.PaymentToken,
				PNR:            ticket.PNR,
			}, "booking compensation")
		}
		_ = shard.Release(ticket.OriginCode, ticket.Berth, ticket.Mask, "payment_failed")
		s.ledger.Append(ledger.Entry{
			ID:             fmt.Sprintf("%s-compensation", req.IdempotencyKey),
			IdempotencyKey: req.IdempotencyKey,
			PNR:            ticket.PNR,
			Type:           "compensation",
			AmountPaise:    req.AmountPaise,
			At:             time.Now(),
		})
		_ = s.store.AppendLedger(ctx, store.LedgerEntry{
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
		_ = s.persistTicket(ctx, record, ticket, nil, nil)
		s.recordHistory(ctx, ticket, req.AmountPaise)
		record.finish(ticket, nil)
		s.records.Delete(record.key)
		s.fulfillWaitlist(shard)
		return
	}

	ticket.Status = StatusConfirmed
	ticket.PaymentRef = result.Reference
	ticket.FailureReason = ""
	s.metrics.IncTicketsSold(metrics.ModeRevamp)
	s.metrics.ObserveOriginStation(ticket.OriginCode)
	settledAt := result.SettledAt.UTC()
	if settledAt.IsZero() {
		settledAt = time.Now().UTC()
	}
	s.ledger.Append(ledger.Entry{
		ID:             fmt.Sprintf("%s-settlement", req.IdempotencyKey),
		IdempotencyKey: req.IdempotencyKey,
		PNR:            ticket.PNR,
		Type:           "settlement",
		AmountPaise:    req.AmountPaise,
		At:             settledAt,
	})
	_ = s.store.AppendLedger(ctx, store.LedgerEntry{
		ID:             fmt.Sprintf("%s-settlement", req.IdempotencyKey),
		IdempotencyKey: req.IdempotencyKey,
		PNR:            ticket.PNR,
		Type:           "settlement",
		AmountPaise:    req.AmountPaise,
		At:             settledAt,
	})
	s.syncReconciliation()
	_ = s.persistTicket(ctx, record, ticket, nil, nil)
	s.recordHistory(ctx, ticket, req.AmountPaise)
	record.finish(ticket, nil)
	s.records.Delete(record.key)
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

func (s *RevampService) nextTicketNumber(ctx context.Context, prefix string) (string, error) {
	if s.store == nil {
		return "", fmt.Errorf("booking: store is not configured")
	}
	sequence, err := s.store.NextSequence(ctx, prefix)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%s%010d", prefix, sequence), nil
}

func (s *RevampService) OrderPolicy() OrderPolicy {
	return s.orderPolicy
}

func (s *RevampService) Admission() *AdmissionWindow {
	return s.admission
}

func (s *RevampService) startSettlers(workers int) {
	if workers <= 0 {
		workers = 1
	}
	for i := 0; i < workers; i++ {
		go func() {
			for job := range s.settleQueue {
				s.settle(job.record, job.shard, job.req)
			}
		}()
	}
}

func (s *RevampService) startSettlementRecovery() {
	if s.recoveryEvery <= 0 {
		return
	}
	if s.recoveryBatch <= 0 {
		s.recoveryBatch = 128
	}
	go func() {
		s.recoverPendingSettlements()
		ticker := time.NewTicker(s.recoveryEvery)
		defer ticker.Stop()
		for range ticker.C {
			s.recoverPendingSettlements()
		}
	}()
}

func (s *RevampService) enqueueSettlement(record *bookingRecord, shard *Shard, req Request) bool {
	select {
	case s.settleQueue <- settleJob{record: record, shard: shard, req: req}:
		return true
	default:
		return false
	}
}

func (s *RevampService) persistTicket(ctx context.Context, record *bookingRecord, ticket Ticket, req *Request, err error) error {
	var settlement *persistedSettlementRecord
	if ticket.Status == StatusPending && req != nil {
		settlement = persistSettlementRequest(*req)
	}
	payload, marshalErr := json.Marshal(persistedBookingRecord{
		Ticket:     ticket,
		Error:      errorString(err),
		Settlement: settlement,
	})
	if marshalErr != nil {
		return fmt.Errorf("booking: marshal idempotency payload: %w", marshalErr)
	}
	status := ticket.Status
	if status == "" && err != nil {
		status = "error"
	}
	return s.store.SaveIdempotency(ctx, store.IdempotencyRecord{
		Key:       record.key,
		Status:    status,
		Payload:   payload,
		Error:     errorString(err),
		ExpiresAt: record.expiry,
		UpdatedAt: time.Now(),
	})
}

func (s *RevampService) failBooking(ctx context.Context, record *bookingRecord, ticket Ticket, err error) (Ticket, error) {
	record.finish(ticket, err)
	defer s.records.Delete(record.key)
	if persistErr := s.persistTicket(ctx, record, ticket, nil, err); persistErr != nil {
		return Ticket{}, persistErr
	}
	return record.snapshot()
}

func (s *RevampService) loadStoredRecord(ctx context.Context, key string) (Ticket, error, bool) {
	persisted, _, ok, err := s.loadPersistedRecord(ctx, key)
	if err != nil || !ok {
		return Ticket{}, err, ok
	}
	if persisted.Error != "" {
		return persisted.Ticket, errors.New(persisted.Error), true
	}
	return persisted.Ticket, nil, true
}

func (s *RevampService) loadPersistedRecord(ctx context.Context, key string) (persistedBookingRecord, store.IdempotencyRecord, bool, error) {
	record, ok, err := s.store.GetIdempotency(ctx, key)
	if err != nil || !ok {
		return persistedBookingRecord{}, record, ok, err
	}
	var persisted persistedBookingRecord
	if len(record.Payload) > 0 {
		if err := json.Unmarshal(record.Payload, &persisted); err != nil {
			return persistedBookingRecord{}, store.IdempotencyRecord{}, false, err
		}
	}
	return persisted, record, true, nil
}

func (s *RevampService) recoverPendingSettlements() {
	records, err := s.store.ListIdempotencyByStatus(context.Background(), StatusPending, s.recoveryBatch)
	if err != nil {
		return
	}
	for _, item := range records {
		persisted, req, ok := loadRecoverableSettlement(item)
		if !ok {
			continue
		}
		shard, _, err := s.registry.Resolve(req.TrainNumber, req.ClassCode, req.OriginCode, req.DestinationCode, req.JourneyDate)
		if err != nil {
			continue
		}
		record := &bookingRecord{}
		if value, loaded := s.records.Load(item.Key); loaded {
			record = value.(*bookingRecord)
		} else {
			record = &bookingRecord{
				done:   make(chan struct{}),
				key:    item.Key,
				expiry: item.ExpiresAt,
			}
			record.setTicket(persisted.Ticket)
		}
		s.settle(record, shard, req)
	}
}

func persistSettlementRequest(req Request) *persistedSettlementRecord {
	return &persistedSettlementRecord{
		TrainNumber:     req.TrainNumber,
		ClassCode:       req.ClassCode,
		OriginCode:      req.OriginCode,
		DestinationCode: req.DestinationCode,
		JourneyDate:     req.JourneyDate.Format("2006-01-02"),
		UserID:          req.UserID,
		AmountPaise:     req.AmountPaise,
		IdempotencyKey:  req.IdempotencyKey,
		PaymentToken:    req.PaymentToken,
		Strategy:        req.Strategy,
		AutoWaitlist:    req.AutoWaitlist,
	}
}

func loadRecoverableSettlement(item store.IdempotencyRecord) (persistedBookingRecord, Request, bool) {
	var persisted persistedBookingRecord
	if len(item.Payload) == 0 {
		return persisted, Request{}, false
	}
	if err := json.Unmarshal(item.Payload, &persisted); err != nil {
		return persisted, Request{}, false
	}
	if persisted.Ticket.Status != StatusPending || persisted.Settlement == nil {
		return persisted, Request{}, false
	}
	journeyDate, err := time.Parse("2006-01-02", persisted.Settlement.JourneyDate)
	if err != nil {
		return persisted, Request{}, false
	}
	return persisted, Request{
		TrainNumber:     persisted.Settlement.TrainNumber,
		ClassCode:       persisted.Settlement.ClassCode,
		OriginCode:      persisted.Settlement.OriginCode,
		DestinationCode: persisted.Settlement.DestinationCode,
		JourneyDate:     journeyDate,
		UserID:          persisted.Settlement.UserID,
		AmountPaise:     persisted.Settlement.AmountPaise,
		IdempotencyKey:  persisted.Settlement.IdempotencyKey,
		PaymentToken:    persisted.Settlement.PaymentToken,
		Strategy:        persisted.Settlement.Strategy,
		AutoWaitlist:    persisted.Settlement.AutoWaitlist,
	}, true
}

func errorString(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}

func isTerminalStatus(status string, err error) bool {
	if err != nil {
		return true
	}
	switch status {
	case StatusConfirmed, StatusCompensated, StatusChartFrozen:
		return true
	default:
		return false
	}
}
