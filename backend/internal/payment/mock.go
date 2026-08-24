package payment

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"sync"
	"time"
)

var ErrDeclined = errors.New("payment declined")

type Request struct {
	IdempotencyKey string
	UserID         string
	AmountPaise    int64
	PaymentToken   string
	PNR            string
}

type Result struct {
	Reference string
	SettledAt time.Time
}

type Gateway interface {
	Charge(ctx context.Context, req Request) (Result, error)
}

// MockGateway lets tests and demos dial payment latency and failure without
// touching any real processor.
type MockGateway struct {
	Latency     time.Duration
	FailureRate float64

	mu    sync.Mutex
	rng   *rand.Rand
	calls uint64
}

func NewMockGateway(latency time.Duration, failureRate float64, seed int64) (*MockGateway, error) {
	if failureRate < 0 || failureRate > 1 {
		return nil, fmt.Errorf("payment: failure rate must be in [0,1], got %f", failureRate)
	}

	return &MockGateway{
		Latency:     latency,
		FailureRate: failureRate,
		rng:         rand.New(rand.NewSource(seed)),
	}, nil
}

func (g *MockGateway) Charge(ctx context.Context, req Request) (Result, error) {
	if ctx == nil {
		return Result{}, fmt.Errorf("payment: nil context")
	}
	if req.IdempotencyKey == "" {
		return Result{}, fmt.Errorf("payment: idempotency key is required")
	}
	if req.AmountPaise <= 0 {
		return Result{}, fmt.Errorf("payment: amount must be positive")
	}

	timer := time.NewTimer(g.Latency)
	defer timer.Stop()

	select {
	case <-ctx.Done():
		return Result{}, ctx.Err()
	case <-timer.C:
	}

	g.mu.Lock()
	defer g.mu.Unlock()

	g.calls++
	if g.rng.Float64() < g.FailureRate {
		return Result{}, ErrDeclined
	}

	return Result{
		Reference: fmt.Sprintf("mock-%06d", g.calls),
		SettledAt: time.Now(),
	}, nil
}

func (g *MockGateway) Release(_ context.Context, _ Request, _ string) error {
	return nil
}

func (g *MockGateway) Calls() uint64 {
	g.mu.Lock()
	defer g.mu.Unlock()
	return g.calls
}
