package booking

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"tatkal/internal/inventory"
	"tatkal/internal/payment"
)

func TestLegacyServiceBookSuccess(t *testing.T) {
	t.Parallel()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}

	gateway, err := payment.NewMockGateway(0, 0, 11)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}

	service, err := NewLegacyService(trains, gateway, 50*time.Millisecond)
	if err != nil {
		t.Fatalf("NewLegacyService() error = %v", err)
	}

	date := time.Date(2026, time.August, 24, 0, 0, 0, 0, time.UTC)
	first, err := service.Book(context.Background(), Request{
		TrainNumber:     "12001",
		ClassCode:       "SL",
		OriginCode:      "NDLS",
		DestinationCode: "ALD",
		JourneyDate:     date,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-1",
	})
	if err != nil {
		t.Fatalf("first Book() error = %v", err)
	}
	second, err := service.Book(context.Background(), Request{
		TrainNumber:     "12001",
		ClassCode:       "SL",
		OriginCode:      "ALD",
		DestinationCode: "PNBE",
		JourneyDate:     date,
		UserID:          "user-2",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-2",
	})
	if err != nil {
		t.Fatalf("second Book() error = %v", err)
	}

	if first.Berth != 0 {
		t.Fatalf("first berth = %d, want 0", first.Berth)
	}
	if second.Berth != 0 {
		t.Fatalf("second berth = %d, want 0 for FCFS first-fit reuse", second.Berth)
	}
	if first.PNR == second.PNR || first.PNR == "" || second.PNR == "" {
		t.Fatalf("unexpected PNRs: %q %q", first.PNR, second.PNR)
	}
}

func TestLegacyServiceTimeoutReleasesHold(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	gateway := &sequenceGateway{
		latencies: []time.Duration{30 * time.Millisecond, 0},
	}

	service, err := NewLegacyService([]inventory.TrainProfile{train}, gateway, 10*time.Millisecond)
	if err != nil {
		t.Fatalf("NewLegacyService() error = %v", err)
	}

	date := time.Date(2026, time.August, 24, 0, 0, 0, 0, time.UTC)
	_, err = service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     date,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-1",
	})
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("first Book() error = %v, want %v", err, context.DeadlineExceeded)
	}

	ticket, err := service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     date,
		UserID:          "user-2",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-2",
	})
	if err != nil {
		t.Fatalf("second Book() error = %v", err)
	}
	if ticket.Berth != 0 {
		t.Fatalf("second booking berth = %d, want released berth 0", ticket.Berth)
	}
}

func TestLegacyServiceSerializesAcrossPayment(t *testing.T) {
	t.Parallel()

	train := inventory.TrainProfile{
		Number: "33333",
		Name:   "Serialization Test Express",
		Stops: []inventory.Stop{
			{Code: "AAA", Sequence: 1},
			{Code: "BBB", Sequence: 2},
			{Code: "CCC", Sequence: 3},
		},
		Classes: []inventory.Class{
			{Code: "SL", Coaches: []inventory.Coach{{ID: "S1", Berths: 2}}},
		},
	}

	gateway := &sequenceGateway{
		latencies: []time.Duration{40 * time.Millisecond, 40 * time.Millisecond},
		entered:   make(chan struct{}, 2),
	}

	service, err := NewLegacyService([]inventory.TrainProfile{train}, gateway, 200*time.Millisecond)
	if err != nil {
		t.Fatalf("NewLegacyService() error = %v", err)
	}

	date := time.Date(2026, time.August, 24, 0, 0, 0, 0, time.UTC)
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		_, _ = service.Book(context.Background(), Request{
			TrainNumber:     train.Number,
			ClassCode:       "SL",
			OriginCode:      "AAA",
			DestinationCode: "BBB",
			JourneyDate:     date,
			UserID:          "user-1",
			AmountPaise:     1000,
			IdempotencyKey:  "idem-1",
		})
	}()

	<-gateway.entered

	start := time.Now()
	_, err = service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "BBB",
		DestinationCode: "CCC",
		JourneyDate:     date,
		UserID:          "user-2",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-2",
	})
	elapsed := time.Since(start)
	wg.Wait()

	if err != nil {
		t.Fatalf("second Book() error = %v", err)
	}
	if elapsed < 70*time.Millisecond {
		t.Fatalf("second booking finished in %s, want lock wait across payment", elapsed)
	}
}

func TrainProfileForTest() inventory.TrainProfile {
	return inventory.TrainProfile{
		Number: "22222",
		Name:   "Timeout Test Express",
		Stops: []inventory.Stop{
			{Code: "AAA", Sequence: 1},
			{Code: "BBB", Sequence: 2},
		},
		Classes: []inventory.Class{
			{Code: "SL", Coaches: []inventory.Coach{{ID: "S1", Berths: 1}}},
		},
	}
}

type sequenceGateway struct {
	mu        sync.Mutex
	latencies []time.Duration
	errors    []error
	entered   chan struct{}
	calls     int
}

func (g *sequenceGateway) Charge(ctx context.Context, req payment.Request) (payment.Result, error) {
	g.mu.Lock()
	call := g.calls
	g.calls++
	latency := time.Duration(0)
	if call < len(g.latencies) {
		latency = g.latencies[call]
	}
	var err error
	if call < len(g.errors) {
		err = g.errors[call]
	}
	entered := g.entered
	g.mu.Unlock()

	if entered != nil {
		entered <- struct{}{}
	}

	timer := time.NewTimer(latency)
	defer timer.Stop()

	select {
	case <-ctx.Done():
		return payment.Result{}, ctx.Err()
	case <-timer.C:
	}

	if err != nil {
		return payment.Result{}, err
	}
	return payment.Result{Reference: fmt.Sprintf("seq-%d", call+1)}, nil
}
