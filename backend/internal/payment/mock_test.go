package payment

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestMockGateway(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name        string
		latency     time.Duration
		failureRate float64
		timeout     time.Duration
		wantErr     error
	}{
		{
			name:        "successful_charge",
			latency:     0,
			failureRate: 0,
			timeout:     time.Second,
		},
		{
			name:        "declined_charge",
			latency:     0,
			failureRate: 1,
			timeout:     time.Second,
			wantErr:     ErrDeclined,
		},
		{
			name:        "timeout",
			latency:     50 * time.Millisecond,
			failureRate: 0,
			timeout:     10 * time.Millisecond,
			wantErr:     context.DeadlineExceeded,
		},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			gateway, err := NewMockGateway(tc.latency, tc.failureRate, 7)
			if err != nil {
				t.Fatalf("NewMockGateway() error = %v", err)
			}

			ctx, cancel := context.WithTimeout(context.Background(), tc.timeout)
			defer cancel()

			_, err = gateway.Charge(ctx, Request{
				IdempotencyKey: "key-1",
				AmountPaise:    1000,
			})
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("Charge() error = %v, want %v", err, tc.wantErr)
			}
		})
	}
}
