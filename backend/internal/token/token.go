package token

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
)

var (
	ErrInvalidToken = errors.New("token: invalid token")
	ErrExpiredToken = errors.New("token: expired token")
	ErrSpentToken   = errors.New("token: token entitlement exhausted")
)

type Claims struct {
	TokenID     string    `json:"token_id"`
	Subject     string    `json:"subject"`
	ClassCode   string    `json:"class_code"`
	Entitlement int       `json:"entitlement"`
	QueuePosition int     `json:"queue_position,omitempty"`
	ExpiresAt   time.Time `json:"expires_at"`
}

// AllowanceStore backs the per-token entitlement counter. store.Store
// (DynamoDB in production, an in-memory map in tests) satisfies this
// structurally. When nil, Service falls back to a private in-process map --
// correct for a single instance (all existing tests use this path via
// NewService), but NOT safe with more than one replica behind a
// non-sticky load balancer: an arm and its book can land on different
// tasks, and a per-process map makes the second task see "not found" for a
// token the first task legitimately issued. See docs/10-production-readiness.md.
type AllowanceStore interface {
	CreateAllowance(ctx context.Context, tokenID string, count int, expiresAt time.Time) error
	ConsumeAllowance(ctx context.Context, tokenID string) (bool, error)
}

type Service struct {
	key   []byte
	store AllowanceStore
	uses  sync.Map
}

type allowance struct {
	mu        sync.Mutex
	remaining int
}

func NewService(signingKey string) (*Service, error) {
	if strings.TrimSpace(signingKey) == "" {
		return nil, fmt.Errorf("token: signing key is required")
	}
	return &Service{key: []byte(signingKey)}, nil
}

// NewServiceWithStore is NewService plus a shared AllowanceStore, so the
// entitlement counter is visible to every replica task instead of living
// only in the process that happened to handle the issue call.
func NewServiceWithStore(signingKey string, store AllowanceStore) (*Service, error) {
	svc, err := NewService(signingKey)
	if err != nil {
		return nil, err
	}
	svc.store = store
	return svc, nil
}

func (s *Service) Issue(claims Claims) (string, error) {
	if strings.TrimSpace(claims.Subject) == "" {
		return "", fmt.Errorf("token: subject is required")
	}
	if claims.Entitlement <= 0 {
		return "", fmt.Errorf("token: entitlement must be positive")
	}
	if claims.ExpiresAt.IsZero() {
		return "", fmt.Errorf("token: expiry is required")
	}
	if claims.TokenID == "" {
		id, err := randomTokenID()
		if err != nil {
			return "", fmt.Errorf("token: generate token id: %w", err)
		}
		claims.TokenID = id
	}
	claims.ClassCode = strings.ToUpper(strings.TrimSpace(claims.ClassCode))

	payload, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("token: marshal claims: %w", err)
	}
	sig := s.sign(payload)

	if s.store != nil {
		if err := s.store.CreateAllowance(context.Background(), claims.TokenID, claims.Entitlement, claims.ExpiresAt); err != nil {
			return "", fmt.Errorf("token: create allowance: %w", err)
		}
	} else {
		s.uses.Store(claims.TokenID, &allowance{remaining: claims.Entitlement})
	}

	return encode(payload) + "." + encode(sig), nil
}

func randomTokenID() (string, error) {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return "tok-" + base64.RawURLEncoding.EncodeToString(b), nil
}

func (s *Service) VerifyAndConsume(token, subject, classCode string, now time.Time) (Claims, error) {
	claims, err := s.Verify(token, now)
	if err != nil {
		return Claims{}, err
	}
	if subject != "" && strings.TrimSpace(claims.Subject) != strings.TrimSpace(subject) {
		return Claims{}, ErrInvalidToken
	}
	expectedClass := strings.ToUpper(strings.TrimSpace(classCode))
	if expectedClass != "" && claims.ClassCode != expectedClass {
		return Claims{}, ErrInvalidToken
	}

	if s.store != nil {
		ok, err := s.store.ConsumeAllowance(context.Background(), claims.TokenID)
		if err != nil {
			return Claims{}, fmt.Errorf("token: consume allowance: %w", err)
		}
		if !ok {
			return Claims{}, ErrSpentToken
		}
		return claims, nil
	}

	value, ok := s.uses.Load(claims.TokenID)
	if !ok {
		return Claims{}, ErrSpentToken
	}
	slot := value.(*allowance)
	slot.mu.Lock()
	defer slot.mu.Unlock()
	if slot.remaining <= 0 {
		return Claims{}, ErrSpentToken
	}
	slot.remaining--
	return claims, nil
}

func (s *Service) Verify(token string, now time.Time) (Claims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return Claims{}, ErrInvalidToken
	}

	payload, err := decode(parts[0])
	if err != nil {
		return Claims{}, ErrInvalidToken
	}
	sig, err := decode(parts[1])
	if err != nil {
		return Claims{}, ErrInvalidToken
	}
	if !hmac.Equal(sig, s.sign(payload)) {
		return Claims{}, ErrInvalidToken
	}

	var claims Claims
	if err := json.Unmarshal(payload, &claims); err != nil {
		return Claims{}, ErrInvalidToken
	}
	if now.After(claims.ExpiresAt) {
		return Claims{}, ErrExpiredToken
	}
	if claims.Subject == "" || claims.TokenID == "" || claims.Entitlement <= 0 {
		return Claims{}, ErrInvalidToken
	}

	return claims, nil
}

func (s *Service) sign(payload []byte) []byte {
	mac := hmac.New(sha256.New, s.key)
	_, _ = mac.Write(payload)
	return mac.Sum(nil)
}

func encode(data []byte) string {
	return base64.RawURLEncoding.EncodeToString(data)
}

func decode(data string) ([]byte, error) {
	return base64.RawURLEncoding.DecodeString(data)
}
