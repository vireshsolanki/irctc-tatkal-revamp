package accounts

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

const (
	WalletHoldStatusHeld     = "held"
	WalletHoldStatusCaptured = "captured"
	WalletHoldStatusReleased = "released"
)

var (
	ErrInsufficientFunds = errors.New("accounts: insufficient wallet balance")
	ErrHoldExpired       = errors.New("accounts: wallet hold expired")
	ErrHoldCaptured      = errors.New("accounts: wallet hold already captured")
	ErrHoldReleased      = errors.New("accounts: wallet hold already released")
	ErrWalletNotFound    = errors.New("accounts: wallet not found")
)

type WalletAccount struct {
	UserID         string
	AvailablePaise int64
	HeldPaise      int64
	UpdatedAt      time.Time
}

type WalletTopUp struct {
	ID          string
	UserID      string
	AmountPaise int64
	Reference   string
}

type WalletHold struct {
	ID            string
	UserID        string
	AmountPaise   int64
	Status        string
	Reference     string
	BookingRef    string
	ReleaseReason string
	ExpiresAt     time.Time
	CapturedAt    sql.NullTime
	ReleasedAt    sql.NullTime
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

func (s *Store) WalletBalance(ctx context.Context, userID string) (WalletAccount, error) {
	if s == nil || s.db == nil {
		return WalletAccount{}, fmt.Errorf("accounts: store is not initialised")
	}
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return WalletAccount{}, fmt.Errorf("accounts: wallet user ID is required")
	}

	var account WalletAccount
	err := s.db.QueryRowContext(ctx, `
		SELECT user_id, available_paise, held_paise, updated_at
		FROM wallet_accounts
		WHERE user_id = $1
	`, userID).Scan(&account.UserID, &account.AvailablePaise, &account.HeldPaise, &account.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return WalletAccount{}, ErrWalletNotFound
	}
	if err != nil {
		return WalletAccount{}, fmt.Errorf("accounts: wallet balance %s: %w", userID, err)
	}
	return account, nil
}

func (s *Store) TopUpWallet(ctx context.Context, topUp WalletTopUp) (WalletAccount, error) {
	if s == nil || s.db == nil {
		return WalletAccount{}, fmt.Errorf("accounts: store is not initialised")
	}
	if strings.TrimSpace(topUp.ID) == "" {
		return WalletAccount{}, fmt.Errorf("accounts: wallet top-up ID is required")
	}
	if strings.TrimSpace(topUp.UserID) == "" {
		return WalletAccount{}, fmt.Errorf("accounts: wallet user ID is required")
	}
	if topUp.AmountPaise <= 0 {
		return WalletAccount{}, fmt.Errorf("accounts: wallet top-up amount must be positive")
	}
	if strings.TrimSpace(topUp.Reference) == "" {
		return WalletAccount{}, fmt.Errorf("accounts: wallet top-up reference is required")
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return WalletAccount{}, fmt.Errorf("accounts: begin wallet top-up: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	account, err := ensureWalletAccountTx(ctx, tx, topUp.UserID)
	if err != nil {
		return WalletAccount{}, err
	}
	account.AvailablePaise += topUp.AmountPaise
	account.UpdatedAt = time.Now().UTC()

	if _, err := tx.ExecContext(ctx, `
		UPDATE wallet_accounts
		SET available_paise = $2, updated_at = $3
		WHERE user_id = $1
	`, topUp.UserID, account.AvailablePaise, account.UpdatedAt); err != nil {
		return WalletAccount{}, fmt.Errorf("accounts: top up wallet %s: %w", topUp.UserID, err)
	}
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO wallet_ledger (id, user_id, entry_type, amount_paise, reference, status)
		VALUES ($1, $2, 'topup', $3, $4, 'completed')
		ON CONFLICT (id) DO NOTHING
	`, topUp.ID, topUp.UserID, topUp.AmountPaise, topUp.Reference); err != nil {
		return WalletAccount{}, fmt.Errorf("accounts: record wallet top-up %s: %w", topUp.ID, err)
	}
	if err := tx.Commit(); err != nil {
		return WalletAccount{}, fmt.Errorf("accounts: commit wallet top-up %s: %w", topUp.ID, err)
	}
	return account, nil
}

func (s *Store) CreateWalletHold(ctx context.Context, hold WalletHold) (WalletHold, error) {
	if s == nil || s.db == nil {
		return WalletHold{}, fmt.Errorf("accounts: store is not initialised")
	}
	if strings.TrimSpace(hold.ID) == "" {
		return WalletHold{}, fmt.Errorf("accounts: wallet hold ID is required")
	}
	if strings.TrimSpace(hold.UserID) == "" {
		return WalletHold{}, fmt.Errorf("accounts: wallet hold user ID is required")
	}
	if hold.AmountPaise <= 0 {
		return WalletHold{}, fmt.Errorf("accounts: wallet hold amount must be positive")
	}
	if hold.ExpiresAt.IsZero() {
		return WalletHold{}, fmt.Errorf("accounts: wallet hold expiry is required")
	}
	if strings.TrimSpace(hold.Reference) == "" {
		return WalletHold{}, fmt.Errorf("accounts: wallet hold reference is required")
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return WalletHold{}, fmt.Errorf("accounts: begin wallet hold: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	account, err := ensureWalletAccountTx(ctx, tx, hold.UserID)
	if err != nil {
		return WalletHold{}, err
	}
	if account.AvailablePaise < hold.AmountPaise {
		return WalletHold{}, ErrInsufficientFunds
	}
	account.AvailablePaise -= hold.AmountPaise
	account.HeldPaise += hold.AmountPaise
	account.UpdatedAt = time.Now().UTC()

	if _, err := tx.ExecContext(ctx, `
		UPDATE wallet_accounts
		SET available_paise = $2, held_paise = $3, updated_at = $4
		WHERE user_id = $1
	`, hold.UserID, account.AvailablePaise, account.HeldPaise, account.UpdatedAt); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: reserve wallet funds %s: %w", hold.UserID, err)
	}

	now := time.Now().UTC()
	hold.Status = WalletHoldStatusHeld
	hold.CreatedAt = now
	hold.UpdatedAt = now
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO wallet_holds (
			id, user_id, amount_paise, status, reference, expires_at, created_at, updated_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
	`, hold.ID, hold.UserID, hold.AmountPaise, hold.Status, hold.Reference, hold.ExpiresAt, hold.CreatedAt, hold.UpdatedAt); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: create wallet hold %s: %w", hold.ID, err)
	}
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO wallet_ledger (id, user_id, hold_id, entry_type, amount_paise, reference, status)
		VALUES ($1, $2, $3, 'hold', $4, $5, 'held')
		ON CONFLICT (id) DO NOTHING
	`, hold.ID+"-hold", hold.UserID, hold.ID, hold.AmountPaise, hold.Reference); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: record wallet hold %s: %w", hold.ID, err)
	}
	if err := tx.Commit(); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: commit wallet hold %s: %w", hold.ID, err)
	}
	return hold, nil
}

func (s *Store) CaptureWalletHold(ctx context.Context, holdID, bookingRef string) (WalletHold, error) {
	if s == nil || s.db == nil {
		return WalletHold{}, fmt.Errorf("accounts: store is not initialised")
	}
	holdID = strings.TrimSpace(holdID)
	if holdID == "" {
		return WalletHold{}, fmt.Errorf("accounts: wallet hold ID is required")
	}
	if strings.TrimSpace(bookingRef) == "" {
		return WalletHold{}, fmt.Errorf("accounts: wallet booking reference is required")
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return WalletHold{}, fmt.Errorf("accounts: begin wallet capture: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	hold, err := walletHoldForUpdate(ctx, tx, holdID)
	if err != nil {
		return WalletHold{}, err
	}
	switch hold.Status {
	case WalletHoldStatusCaptured:
		return hold, tx.Commit()
	case WalletHoldStatusReleased:
		return WalletHold{}, ErrHoldReleased
	}
	if time.Now().After(hold.ExpiresAt) {
		return WalletHold{}, ErrHoldExpired
	}

	account, err := ensureWalletAccountTx(ctx, tx, hold.UserID)
	if err != nil {
		return WalletHold{}, err
	}
	account.HeldPaise -= hold.AmountPaise
	if account.HeldPaise < 0 {
		account.HeldPaise = 0
	}
	account.UpdatedAt = time.Now().UTC()

	now := time.Now().UTC()
	if _, err := tx.ExecContext(ctx, `
		UPDATE wallet_holds
		SET status = $2, booking_ref = $3, captured_at = $4, updated_at = $4
		WHERE id = $1
	`, hold.ID, WalletHoldStatusCaptured, bookingRef, now); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: capture wallet hold %s: %w", hold.ID, err)
	}
	if _, err := tx.ExecContext(ctx, `
		UPDATE wallet_accounts
		SET held_paise = $2, updated_at = $3
		WHERE user_id = $1
	`, hold.UserID, account.HeldPaise, account.UpdatedAt); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: settle wallet account %s: %w", hold.UserID, err)
	}
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO wallet_ledger (id, user_id, hold_id, booking_ref, entry_type, amount_paise, reference, status)
		VALUES ($1, $2, $3, $4, 'debit', $5, $6, 'captured')
		ON CONFLICT (id) DO NOTHING
	`, hold.ID+"-capture", hold.UserID, hold.ID, bookingRef, hold.AmountPaise, hold.Reference); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: record wallet capture %s: %w", hold.ID, err)
	}
	hold.Status = WalletHoldStatusCaptured
	hold.BookingRef = bookingRef
	hold.CapturedAt = sql.NullTime{Time: now, Valid: true}
	hold.UpdatedAt = now
	if err := tx.Commit(); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: commit wallet capture %s: %w", hold.ID, err)
	}
	return hold, nil
}

func (s *Store) ReleaseWalletHold(ctx context.Context, holdID, reason string) (WalletHold, error) {
	if s == nil || s.db == nil {
		return WalletHold{}, fmt.Errorf("accounts: store is not initialised")
	}
	holdID = strings.TrimSpace(holdID)
	if holdID == "" {
		return WalletHold{}, fmt.Errorf("accounts: wallet hold ID is required")
	}
	reason = strings.TrimSpace(reason)
	if reason == "" {
		reason = "booking compensation"
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return WalletHold{}, fmt.Errorf("accounts: begin wallet release: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	hold, err := walletHoldForUpdate(ctx, tx, holdID)
	if err != nil {
		return WalletHold{}, err
	}
	switch hold.Status {
	case WalletHoldStatusReleased:
		return hold, tx.Commit()
	case WalletHoldStatusCaptured:
		return WalletHold{}, ErrHoldCaptured
	}

	account, err := ensureWalletAccountTx(ctx, tx, hold.UserID)
	if err != nil {
		return WalletHold{}, err
	}
	account.HeldPaise -= hold.AmountPaise
	if account.HeldPaise < 0 {
		account.HeldPaise = 0
	}
	account.AvailablePaise += hold.AmountPaise
	account.UpdatedAt = time.Now().UTC()

	now := time.Now().UTC()
	if _, err := tx.ExecContext(ctx, `
		UPDATE wallet_holds
		SET status = $2, release_reason = $3, released_at = $4, updated_at = $4
		WHERE id = $1
	`, hold.ID, WalletHoldStatusReleased, reason, now); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: release wallet hold %s: %w", hold.ID, err)
	}
	if _, err := tx.ExecContext(ctx, `
		UPDATE wallet_accounts
		SET available_paise = $2, held_paise = $3, updated_at = $4
		WHERE user_id = $1
	`, hold.UserID, account.AvailablePaise, account.HeldPaise, account.UpdatedAt); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: restore wallet balance %s: %w", hold.UserID, err)
	}
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO wallet_ledger (id, user_id, hold_id, entry_type, amount_paise, reference, status)
		VALUES ($1, $2, $3, 'release', $4, $5, 'released')
		ON CONFLICT (id) DO NOTHING
	`, hold.ID+"-release", hold.UserID, hold.ID, hold.AmountPaise, hold.Reference); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: record wallet release %s: %w", hold.ID, err)
	}
	hold.Status = WalletHoldStatusReleased
	hold.ReleaseReason = reason
	hold.ReleasedAt = sql.NullTime{Time: now, Valid: true}
	hold.UpdatedAt = now
	if err := tx.Commit(); err != nil {
		return WalletHold{}, fmt.Errorf("accounts: commit wallet release %s: %w", hold.ID, err)
	}
	return hold, nil
}

func ensureWalletAccountTx(ctx context.Context, tx *sql.Tx, userID string) (WalletAccount, error) {
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO wallet_accounts (user_id, available_paise, held_paise)
		VALUES ($1, 0, 0)
		ON CONFLICT (user_id) DO NOTHING
	`, userID); err != nil {
		return WalletAccount{}, fmt.Errorf("accounts: ensure wallet account %s: %w", userID, err)
	}

	var account WalletAccount
	err := tx.QueryRowContext(ctx, `
		SELECT user_id, available_paise, held_paise, updated_at
		FROM wallet_accounts
		WHERE user_id = $1
		FOR UPDATE
	`, userID).Scan(&account.UserID, &account.AvailablePaise, &account.HeldPaise, &account.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return WalletAccount{}, ErrWalletNotFound
	}
	if err != nil {
		return WalletAccount{}, fmt.Errorf("accounts: lock wallet account %s: %w", userID, err)
	}
	return account, nil
}

func walletHoldForUpdate(ctx context.Context, tx *sql.Tx, holdID string) (WalletHold, error) {
	var hold WalletHold
	err := tx.QueryRowContext(ctx, `
		SELECT
			id, user_id, amount_paise, status, reference, COALESCE(booking_ref, ''),
			COALESCE(release_reason, ''), expires_at, captured_at, released_at, created_at, updated_at
		FROM wallet_holds
		WHERE id = $1
		FOR UPDATE
	`, holdID).Scan(
		&hold.ID,
		&hold.UserID,
		&hold.AmountPaise,
		&hold.Status,
		&hold.Reference,
		&hold.BookingRef,
		&hold.ReleaseReason,
		&hold.ExpiresAt,
		&hold.CapturedAt,
		&hold.ReleasedAt,
		&hold.CreatedAt,
		&hold.UpdatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return WalletHold{}, ErrWalletNotFound
	}
	if err != nil {
		return WalletHold{}, fmt.Errorf("accounts: load wallet hold %s: %w", holdID, err)
	}
	return hold, nil
}
