package payment

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync/atomic"
	"time"

	"tatkal/internal/accounts"
)

var (
	ErrInvalidSpendToken = errors.New("payment: invalid spend token")
	ErrExpiredSpendToken = errors.New("payment: expired spend token")
)

type SpendClaims struct {
	HoldID      string    `json:"hold_id"`
	Subject     string    `json:"subject"`
	AmountPaise int64     `json:"amount_paise"`
	ExpiresAt   time.Time `json:"expires_at"`
}

type Authorization struct {
	Token  string      `json:"token"`
	Claims SpendClaims `json:"claims"`
}

type SpendVerifier interface {
	VerifySpend(token, userID string, amountPaise int64, now time.Time) (SpendClaims, error)
}

type Releaser interface {
	Release(ctx context.Context, req Request, reason string) error
}

type WalletManager interface {
	TopUp(ctx context.Context, userID string, amountPaise int64, reference, idempotencyKey string) (accounts.WalletAccount, error)
	Balance(ctx context.Context, userID string) (accounts.WalletAccount, error)
	Authorize(ctx context.Context, userID string, amountPaise int64, ttl time.Duration, idempotencyKey string) (Authorization, error)
}

type WalletStore interface {
	TopUpWallet(ctx context.Context, topUp accounts.WalletTopUp) (accounts.WalletAccount, error)
	WalletBalance(ctx context.Context, userID string) (accounts.WalletAccount, error)
	CreateWalletHold(ctx context.Context, hold accounts.WalletHold) (accounts.WalletHold, error)
	CaptureWalletHold(ctx context.Context, holdID, bookingRef string) (accounts.WalletHold, error)
	ReleaseWalletHold(ctx context.Context, holdID, reason string) (accounts.WalletHold, error)
}

type WalletService struct {
	key    []byte
	store  WalletStore
	nextID atomic.Uint64
}

func NewWalletService(signingKey string, store WalletStore) (*WalletService, error) {
	if strings.TrimSpace(signingKey) == "" {
		return nil, fmt.Errorf("payment: wallet signing key is required")
	}
	if store == nil {
		return nil, fmt.Errorf("payment: wallet store is required")
	}
	return &WalletService{
		key:   []byte(signingKey),
		store: store,
	}, nil
}

func (s *WalletService) TopUp(ctx context.Context, userID string, amountPaise int64, reference, idempotencyKey string) (accounts.WalletAccount, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return accounts.WalletAccount{}, fmt.Errorf("payment: wallet user ID is required")
	}
	if amountPaise <= 0 {
		return accounts.WalletAccount{}, fmt.Errorf("payment: wallet top-up amount must be positive")
	}
	idempotencyKey = strings.TrimSpace(idempotencyKey)
	if idempotencyKey == "" {
		return accounts.WalletAccount{}, fmt.Errorf("payment: wallet top-up idempotency key is required")
	}
	if strings.TrimSpace(reference) == "" {
		reference = idempotencyKey
	}
	return s.store.TopUpWallet(ctx, accounts.WalletTopUp{
		ID:          operationID("wallet-topup", userID, idempotencyKey),
		UserID:      userID,
		AmountPaise: amountPaise,
		Reference:   reference,
	})
}

func (s *WalletService) Balance(ctx context.Context, userID string) (accounts.WalletAccount, error) {
	return s.store.WalletBalance(ctx, strings.TrimSpace(userID))
}

func (s *WalletService) Authorize(ctx context.Context, userID string, amountPaise int64, ttl time.Duration, idempotencyKey string) (Authorization, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return Authorization{}, fmt.Errorf("payment: wallet user ID is required")
	}
	if amountPaise <= 0 {
		return Authorization{}, fmt.Errorf("payment: wallet authorisation amount must be positive")
	}
	if ttl <= 0 {
		return Authorization{}, fmt.Errorf("payment: wallet authorisation TTL must be positive")
	}
	idempotencyKey = strings.TrimSpace(idempotencyKey)
	if idempotencyKey == "" {
		return Authorization{}, fmt.Errorf("payment: wallet authorisation idempotency key is required")
	}

	holdID := operationID("wallet-hold", userID, idempotencyKey)
	expiresAt := canonicalSpendExpiry(time.Now().UTC().Add(ttl))
	hold, err := s.store.CreateWalletHold(ctx, accounts.WalletHold{
		ID:          holdID,
		UserID:      userID,
		AmountPaise: amountPaise,
		Reference:   idempotencyKey,
		ExpiresAt:   expiresAt,
	})
	if err != nil {
		return Authorization{}, err
	}

	claims := SpendClaims{
		HoldID:      hold.ID,
		Subject:     hold.UserID,
		AmountPaise: hold.AmountPaise,
		ExpiresAt:   canonicalSpendExpiry(hold.ExpiresAt),
	}
	tokenValue, err := s.issueSpendToken(claims)
	if err != nil {
		return Authorization{}, err
	}
	return Authorization{
		Token:  tokenValue,
		Claims: claims,
	}, nil
}

func (s *WalletService) VerifySpend(tokenValue, userID string, amountPaise int64, now time.Time) (SpendClaims, error) {
	claims, err := s.parseSpendToken(tokenValue)
	if err != nil {
		return SpendClaims{}, err
	}
	if now.After(claims.ExpiresAt) {
		return SpendClaims{}, ErrExpiredSpendToken
	}
	if strings.TrimSpace(userID) != "" && strings.TrimSpace(userID) != claims.Subject {
		return SpendClaims{}, ErrInvalidSpendToken
	}
	if amountPaise > 0 && amountPaise != claims.AmountPaise {
		return SpendClaims{}, ErrInvalidSpendToken
	}
	return claims, nil
}

func (s *WalletService) Charge(ctx context.Context, req Request) (Result, error) {
	if ctx == nil {
		return Result{}, fmt.Errorf("payment: nil context")
	}
	if strings.TrimSpace(req.IdempotencyKey) == "" {
		return Result{}, fmt.Errorf("payment: idempotency key is required")
	}
	claims, err := s.parseSpendToken(req.PaymentToken)
	if err != nil {
		return Result{}, err
	}
	if strings.TrimSpace(req.UserID) != "" && strings.TrimSpace(req.UserID) != claims.Subject {
		return Result{}, ErrInvalidSpendToken
	}
	if req.AmountPaise <= 0 || req.AmountPaise != claims.AmountPaise {
		return Result{}, ErrInvalidSpendToken
	}
	hold, err := s.store.CaptureWalletHold(ctx, claims.HoldID, req.PNR)
	if err != nil {
		return Result{}, err
	}
	settledAt := time.Now().UTC()
	if hold.CapturedAt.Valid {
		settledAt = hold.CapturedAt.Time
	}
	return Result{
		Reference: "wallet-" + hold.ID,
		SettledAt: settledAt,
	}, nil
}

func (s *WalletService) Release(ctx context.Context, req Request, reason string) error {
	if ctx == nil {
		return fmt.Errorf("payment: nil context")
	}
	claims, err := s.parseSpendToken(req.PaymentToken)
	if err != nil {
		return err
	}
	if strings.TrimSpace(req.UserID) != "" && strings.TrimSpace(req.UserID) != claims.Subject {
		return ErrInvalidSpendToken
	}
	if req.AmountPaise > 0 && req.AmountPaise != claims.AmountPaise {
		return ErrInvalidSpendToken
	}
	_, err = s.store.ReleaseWalletHold(ctx, claims.HoldID, reason)
	return err
}

func (s *WalletService) issueSpendToken(claims SpendClaims) (string, error) {
	if strings.TrimSpace(claims.HoldID) == "" || strings.TrimSpace(claims.Subject) == "" || claims.AmountPaise <= 0 || claims.ExpiresAt.IsZero() {
		return "", fmt.Errorf("payment: incomplete spend claims")
	}
	payload, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("payment: marshal spend claims: %w", err)
	}
	sig := s.sign(payload)
	return base64.RawURLEncoding.EncodeToString(payload) + "." + base64.RawURLEncoding.EncodeToString(sig), nil
}

func (s *WalletService) parseSpendToken(tokenValue string) (SpendClaims, error) {
	parts := strings.Split(tokenValue, ".")
	if len(parts) != 2 {
		return SpendClaims{}, ErrInvalidSpendToken
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return SpendClaims{}, ErrInvalidSpendToken
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return SpendClaims{}, ErrInvalidSpendToken
	}
	if !hmac.Equal(sig, s.sign(payload)) {
		return SpendClaims{}, ErrInvalidSpendToken
	}
	var claims SpendClaims
	if err := json.Unmarshal(payload, &claims); err != nil {
		return SpendClaims{}, ErrInvalidSpendToken
	}
	if strings.TrimSpace(claims.HoldID) == "" || strings.TrimSpace(claims.Subject) == "" || claims.AmountPaise <= 0 || claims.ExpiresAt.IsZero() {
		return SpendClaims{}, ErrInvalidSpendToken
	}
	return claims, nil
}

func (s *WalletService) sign(payload []byte) []byte {
	mac := hmac.New(sha256.New, s.key)
	_, _ = mac.Write(payload)
	return mac.Sum(nil)
}

func operationID(prefix, subject, idempotencyKey string) string {
	sum := sha256.Sum256([]byte(prefix + "\x00" + subject + "\x00" + idempotencyKey))
	return prefix + "-" + hex.EncodeToString(sum[:12])
}

func canonicalSpendExpiry(value time.Time) time.Time {
	return value.UTC().Truncate(time.Microsecond)
}

func IsRetryableSettlementError(err error) bool {
	if err == nil {
		return false
	}
	switch {
	case errors.Is(err, ErrInvalidSpendToken):
		return false
	case errors.Is(err, ErrExpiredSpendToken):
		return false
	case errors.Is(err, ErrDeclined):
		return false
	case errors.Is(err, accounts.ErrHoldExpired):
		return false
	case errors.Is(err, accounts.ErrHoldCaptured):
		return false
	case errors.Is(err, accounts.ErrHoldReleased):
		return false
	case errors.Is(err, accounts.ErrIdempotencyConflict):
		return false
	default:
		return true
	}
}
