package booking

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"tatkal/internal/ledger"
	"tatkal/internal/metrics"
)

const (
	StatusWaitlisted  = "waitlisted"
	StatusChartFrozen = "chart_frozen"
)

type WaitlistEntry struct {
	PNR             string    `json:"pnr,omitempty"`
	IdempotencyKey  string    `json:"idempotency_key"`
	UserID          string    `json:"user_id"`
	TrainNumber     string    `json:"train_number"`
	ClassCode       string    `json:"class_code"`
	JourneyDate     string    `json:"journey_date"`
	OriginCode      string    `json:"origin_code"`
	DestinationCode string    `json:"destination_code"`
	Mask            uint64    `json:"mask"`
	AmountPaise     int64     `json:"amount_paise"`
	Strategy        string    `json:"strategy,omitempty"`
	Status          string    `json:"status"`
	Position        int       `json:"position"`
	RequestedAt     time.Time `json:"requested_at"`
	LastUpdatedAt   time.Time `json:"last_updated_at"`
}

type waitlistQueue struct {
	mu      sync.Mutex
	entries []*waitlistState
}

type waitlistState struct {
	req    Request
	mask   uint64
	record *bookingRecord
	entry  WaitlistEntry
}

func (s *RevampService) waitlist(ctx context.Context, req Request, shard *Shard, mask uint64, record *bookingRecord) (Ticket, error) {
	queue := s.waitlistQueue(shard.Key)
	queue.mu.Lock()
	defer queue.mu.Unlock()

	position := len(queue.entries) + 1
	pnr, err := s.nextTicketNumber(ctx, "WL")
	if err != nil {
		return Ticket{}, err
	}
	entry := WaitlistEntry{
		IdempotencyKey:  strings.TrimSpace(req.IdempotencyKey),
		UserID:          strings.TrimSpace(req.UserID),
		TrainNumber:     shard.TrainNumber,
		ClassCode:       shard.ClassCode,
		JourneyDate:     shard.JourneyDate,
		OriginCode:      strings.ToUpper(strings.TrimSpace(req.OriginCode)),
		DestinationCode: strings.ToUpper(strings.TrimSpace(req.DestinationCode)),
		Mask:            mask,
		AmountPaise:     req.AmountPaise,
		Strategy:        req.Strategy,
		Status:          StatusWaitlisted,
		Position:        position,
		RequestedAt:     time.Now(),
		LastUpdatedAt:   time.Now(),
	}
	queue.entries = append(queue.entries, &waitlistState{
		req:    req,
		mask:   mask,
		record: record,
		entry:  entry,
	})

	ticket := Ticket{
		PNR:              pnr,
		TrainNumber:      shard.TrainNumber,
		ClassCode:        shard.ClassCode,
		JourneyDate:      shard.JourneyDate,
		OriginCode:       entry.OriginCode,
		DestCode:         entry.DestinationCode,
		Mask:             mask,
		Status:           StatusWaitlisted,
		UserID:           entry.UserID,
		IdempotencyKey:   entry.IdempotencyKey,
		WaitlistPosition: position,
	}
	record.setTicket(ticket)
	s.recordHistory(ctx, ticket, req.AmountPaise)
	return ticket, nil
}

func (s *RevampService) waitlistQueue(shardKey string) *waitlistQueue {
	value, _ := s.waitlists.LoadOrStore(shardKey, &waitlistQueue{})
	return value.(*waitlistQueue)
}

func (s *RevampService) WaitlistSnapshot(trainNumber, classCode string, journeyDate time.Time) ([]WaitlistEntry, error) {
	shard, err := s.registry.ShardFor(trainNumber, classCode, journeyDate)
	if err != nil {
		return nil, err
	}
	queue := s.waitlistQueue(shard.Key)
	queue.mu.Lock()
	defer queue.mu.Unlock()

	out := make([]WaitlistEntry, 0, len(queue.entries))
	for i, state := range queue.entries {
		state.entry.Position = i + 1
		out = append(out, state.entry)
	}
	return out, nil
}

func (s *RevampService) fulfillWaitlist(shard *Shard) {
	queue := s.waitlistQueue(shard.Key)
	var promoted []*waitlistState

	queue.mu.Lock()
	remaining := make([]*waitlistState, 0, len(queue.entries))
	for _, state := range queue.entries {
		berth, err := shard.Reserve(state.req.OriginCode, state.mask, parseStrategy(state.req.Strategy), seedFromString(state.req.IdempotencyKey))
		if err == ErrChartFrozen {
			remaining = append(remaining, state)
			continue
		}
		if err != nil || berth < 0 {
			remaining = append(remaining, state)
			continue
		}

		ticket, _ := state.record.snapshot()
		ticket.Berth = berth
		ticket.Mask = state.mask
		ticket.Status = StatusPending
		ticket.WaitlistPosition = 0
		state.record.setTicket(ticket)
		_ = s.persistTicket(context.Background(), state.record, ticket, &state.req, nil)

		state.entry.Status = StatusPending
		state.entry.Position = 0
		state.entry.PNR = ticket.PNR
		state.entry.LastUpdatedAt = time.Now()
		promoted = append(promoted, state)

		s.metrics.IncAllocations(metrics.ModeRevamp)
		s.ledger.Append(ledger.Entry{
			ID:             fmt.Sprintf("%s-waitlist-allocation", state.req.IdempotencyKey),
			IdempotencyKey: state.req.IdempotencyKey,
			PNR:            ticket.PNR,
			Type:           "allocation",
			AmountPaise:    state.req.AmountPaise,
			At:             time.Now(),
		})
		s.syncReconciliation()
	}
	for i, state := range remaining {
		state.entry.Position = i + 1
		state.record.setTicket(updateWaitlistPosition(state.record, i+1))
	}
	queue.entries = remaining
	queue.mu.Unlock()

	for _, state := range promoted {
		if !s.enqueueSettlement(state.record, shard, state.req) {
			ticket, _ := state.record.snapshot()
			_ = shard.Release(ticket.OriginCode, ticket.Berth, ticket.Mask, "settlement_queue_full")
			state.entry.Status = StatusWaitlisted
		}
	}
}

func (s *RevampService) FreezeChart(ctx context.Context, trainNumber, classCode string, journeyDate time.Time, releaseToWaitlist bool) error {
	if ctx == nil {
		ctx = context.Background()
	}
	shard, err := s.registry.ShardFor(trainNumber, classCode, journeyDate)
	if err != nil {
		return err
	}

	if releaseToWaitlist {
		s.fulfillWaitlist(shard)
	}
	if err := shard.Freeze("chart_freeze"); err != nil {
		return err
	}
	s.cancelWaitlist(shard.Key, StatusChartFrozen, "chart freeze closed the waitlist")
	return nil
}

func (s *RevampService) cancelWaitlist(shardKey, status, reason string) {
	queue := s.waitlistQueue(shardKey)
	queue.mu.Lock()
	entries := queue.entries
	queue.entries = nil
	queue.mu.Unlock()

	for _, state := range entries {
		ticket, _ := state.record.snapshot()
		ticket.Status = status
		ticket.FailureReason = reason
		ticket.WaitlistPosition = 0
		_ = s.persistTicket(context.Background(), state.record, ticket, nil, nil)
		state.record.finish(ticket, nil)
		s.records.Delete(state.record.key)
	}
}

func updateWaitlistPosition(record *bookingRecord, position int) Ticket {
	ticket, _ := record.snapshot()
	ticket.WaitlistPosition = position
	ticket.Status = StatusWaitlisted
	return ticket
}
