package booking

import (
	"context"
	"fmt"
	"sync"
	"time"

	"tatkal/internal/accounts"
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

type walletAccountState struct {
	available int64
	held      int64
}

type walletHoldState struct {
	userID      string
	amountPaise int64
	status      string
	reference   string
	expiresAt   time.Time
	capturedAt  time.Time
	releasedAt  time.Time
	bookingRef  string
}

type walletTestStore struct {
	mu         sync.Mutex
	accounts   map[string]*walletAccountState
	holds      map[string]*walletHoldState
	topups     map[string]accounts.WalletTopUp
	captureErr error
}

func newWalletTestStore() *walletTestStore {
	return &walletTestStore{
		accounts: make(map[string]*walletAccountState),
		holds:    make(map[string]*walletHoldState),
		topups:   make(map[string]accounts.WalletTopUp),
	}
}

func (s *walletTestStore) SetCaptureErr(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.captureErr = err
}

func (s *walletTestStore) TopUpWallet(_ context.Context, topUp accounts.WalletTopUp) (accounts.WalletAccount, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if existing, ok := s.topups[topUp.ID]; ok {
		if existing.UserID != topUp.UserID || existing.AmountPaise != topUp.AmountPaise || existing.Reference != topUp.Reference {
			return accounts.WalletAccount{}, accounts.ErrIdempotencyConflict
		}
		account := s.ensure(topUp.UserID)
		return accounts.WalletAccount{
			UserID:         topUp.UserID,
			AvailablePaise: account.available,
			HeldPaise:      account.held,
			UpdatedAt:      time.Now().UTC(),
		}, nil
	}

	account := s.ensure(topUp.UserID)
	account.available += topUp.AmountPaise
	s.topups[topUp.ID] = topUp
	return accounts.WalletAccount{
		UserID:         topUp.UserID,
		AvailablePaise: account.available,
		HeldPaise:      account.held,
		UpdatedAt:      time.Now().UTC(),
	}, nil
}

func (s *walletTestStore) WalletBalance(_ context.Context, userID string) (accounts.WalletAccount, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	account := s.accounts[userID]
	if account == nil {
		return accounts.WalletAccount{}, accounts.ErrWalletNotFound
	}
	return accounts.WalletAccount{
		UserID:         userID,
		AvailablePaise: account.available,
		HeldPaise:      account.held,
		UpdatedAt:      time.Now().UTC(),
	}, nil
}

func (s *walletTestStore) CreateWalletHold(_ context.Context, hold accounts.WalletHold) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if existing, ok := s.holds[hold.ID]; ok {
		if existing.userID != hold.UserID || existing.amountPaise != hold.AmountPaise || existing.reference != hold.Reference {
			return accounts.WalletHold{}, accounts.ErrIdempotencyConflict
		}
		return s.snapshotHold(hold.ID, existing), nil
	}

	account := s.ensure(hold.UserID)
	if account.available < hold.AmountPaise {
		return accounts.WalletHold{}, accounts.ErrInsufficientFunds
	}
	account.available -= hold.AmountPaise
	account.held += hold.AmountPaise
	s.holds[hold.ID] = &walletHoldState{
		userID:      hold.UserID,
		amountPaise: hold.AmountPaise,
		status:      accounts.WalletHoldStatusHeld,
		reference:   hold.Reference,
		expiresAt:   hold.ExpiresAt,
	}
	hold.Status = accounts.WalletHoldStatusHeld
	hold.CreatedAt = time.Now().UTC()
	hold.UpdatedAt = hold.CreatedAt
	return hold, nil
}

func (s *walletTestStore) CaptureWalletHold(_ context.Context, holdID, bookingRef string) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	hold := s.holds[holdID]
	if hold == nil {
		return accounts.WalletHold{}, accounts.ErrWalletNotFound
	}
	switch hold.status {
	case accounts.WalletHoldStatusCaptured:
		return s.snapshotHold(holdID, hold), nil
	case accounts.WalletHoldStatusReleased:
		return accounts.WalletHold{}, accounts.ErrHoldReleased
	}
	if time.Now().After(hold.expiresAt) {
		return accounts.WalletHold{}, accounts.ErrHoldExpired
	}
	if s.captureErr != nil {
		return accounts.WalletHold{}, s.captureErr
	}
	account := s.ensure(hold.userID)
	account.held -= hold.amountPaise
	hold.status = accounts.WalletHoldStatusCaptured
	hold.bookingRef = bookingRef
	hold.capturedAt = time.Now().UTC()
	return s.snapshotHold(holdID, hold), nil
}

func (s *walletTestStore) ReleaseWalletHold(_ context.Context, holdID, reason string) (accounts.WalletHold, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	hold := s.holds[holdID]
	if hold == nil {
		return accounts.WalletHold{}, accounts.ErrWalletNotFound
	}
	switch hold.status {
	case accounts.WalletHoldStatusReleased:
		return s.snapshotHold(holdID, hold), nil
	case accounts.WalletHoldStatusCaptured:
		return accounts.WalletHold{}, accounts.ErrHoldCaptured
	}
	account := s.ensure(hold.userID)
	account.held -= hold.amountPaise
	account.available += hold.amountPaise
	hold.status = accounts.WalletHoldStatusReleased
	hold.releasedAt = time.Now().UTC()
	return s.snapshotHold(holdID, hold), nil
}

func (s *walletTestStore) ensure(userID string) *walletAccountState {
	account := s.accounts[userID]
	if account == nil {
		account = &walletAccountState{}
		s.accounts[userID] = account
	}
	return account
}

func (s *walletTestStore) snapshotHold(holdID string, hold *walletHoldState) accounts.WalletHold {
	out := accounts.WalletHold{
		ID:          holdID,
		UserID:      hold.userID,
		AmountPaise: hold.amountPaise,
		Status:      hold.status,
		Reference:   hold.reference,
		BookingRef:  hold.bookingRef,
		ExpiresAt:   hold.expiresAt,
		CreatedAt:   time.Now().UTC(),
		UpdatedAt:   time.Now().UTC(),
	}
	if !hold.capturedAt.IsZero() {
		out.CapturedAt.Valid = true
		out.CapturedAt.Time = hold.capturedAt
	}
	if !hold.releasedAt.IsZero() {
		out.ReleasedAt.Valid = true
		out.ReleasedAt.Time = hold.releasedAt
	}
	return out
}
