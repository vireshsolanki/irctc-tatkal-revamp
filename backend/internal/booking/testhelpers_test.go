package booking

import (
	"context"
	"fmt"
	"sync"
	"time"

	"tatkal/internal/inventory"
	"tatkal/internal/payment"
)

func TrainProfileForTest() inventory.TrainProfile {
	return inventory.TrainProfile{
		Number: "22222",
		Name:   "Booking Test Express",
		Stops: []inventory.Stop{
			{Code: "AAA", Name: "Alpha", Sequence: 1},
			{Code: "BBB", Name: "Bravo", Sequence: 2},
		},
		Classes: []inventory.Class{
			{
				Code: "SL",
				Coaches: []inventory.Coach{
					{ID: "S1", Berths: 1},
				},
			},
		},
	}
}

type sequenceGateway struct {
	mu        sync.Mutex
	latencies []time.Duration
	errors    []error
	calls     int
}

func (g *sequenceGateway) Charge(ctx context.Context, req payment.Request) (payment.Result, error) {
	if ctx == nil {
		return payment.Result{}, fmt.Errorf("payment: nil context")
	}
	if req.IdempotencyKey == "" {
		return payment.Result{}, fmt.Errorf("payment: idempotency key is required")
	}
	if req.AmountPaise <= 0 {
		return payment.Result{}, fmt.Errorf("payment: amount must be positive")
	}

	g.mu.Lock()
	call := g.calls
	g.calls++

	latency := time.Duration(0)
	if call < len(g.latencies) {
		latency = g.latencies[call]
	}
	var chargeErr error
	if call < len(g.errors) {
		chargeErr = g.errors[call]
	}
	g.mu.Unlock()

	if latency > 0 {
		timer := time.NewTimer(latency)
		defer timer.Stop()

		select {
		case <-ctx.Done():
			return payment.Result{}, ctx.Err()
		case <-timer.C:
		}
	}

	if chargeErr != nil {
		return payment.Result{}, chargeErr
	}

	return payment.Result{
		Reference: fmt.Sprintf("seq-%06d", call+1),
		SettledAt: time.Now(),
	}, nil
}
