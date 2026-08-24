package token

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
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

type Service struct {
	key    []byte
	nextID atomic.Uint64
	uses   sync.Map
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
		claims.TokenID = fmt.Sprintf("tok-%08d", s.nextID.Add(1))
	}
	claims.ClassCode = strings.ToUpper(strings.TrimSpace(claims.ClassCode))

	payload, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("token: marshal claims: %w", err)
	}
	sig := s.sign(payload)
	s.uses.Store(claims.TokenID, &allowance{remaining: claims.Entitlement})

	return encode(payload) + "." + encode(sig), nil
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
