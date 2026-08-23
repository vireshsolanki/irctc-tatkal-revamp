package token

import (
	"errors"
	"strings"
	"testing"
	"time"
)

func TestIssueVerifyAndConsume(t *testing.T) {
	t.Parallel()

	service, err := NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}

	now := time.Date(2026, time.August, 23, 10, 0, 0, 0, time.UTC)
	token, err := service.Issue(Claims{
		Subject:     "user-1",
		ClassCode:   "sl",
		Entitlement: 2,
		ExpiresAt:   now.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	claims, err := service.VerifyAndConsume(token, "user-1", "SL", now)
	if err != nil {
		t.Fatalf("VerifyAndConsume() first call error = %v", err)
	}
	if claims.ClassCode != "SL" {
		t.Fatalf("claims.ClassCode = %q, want SL", claims.ClassCode)
	}

	if _, err := service.VerifyAndConsume(token, "user-1", "SL", now); err != nil {
		t.Fatalf("VerifyAndConsume() second call error = %v", err)
	}
	if _, err := service.VerifyAndConsume(token, "user-1", "SL", now); !errors.Is(err, ErrSpentToken) {
		t.Fatalf("VerifyAndConsume() third call error = %v, want %v", err, ErrSpentToken)
	}
}

func TestVerifyRejectsTamperAndExpiry(t *testing.T) {
	t.Parallel()

	service, err := NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}

	now := time.Date(2026, time.August, 23, 10, 0, 0, 0, time.UTC)
	token, err := service.Issue(Claims{
		Subject:     "user-1",
		Entitlement: 1,
		ExpiresAt:   now.Add(time.Minute),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	tampered := token[:len(token)-1] + "A"
	if _, err := service.Verify(tampered, now); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("Verify(tampered) error = %v, want %v", err, ErrInvalidToken)
	}

	if _, err := service.Verify(token, now.Add(2*time.Minute)); !errors.Is(err, ErrExpiredToken) {
		t.Fatalf("Verify(expired) error = %v, want %v", err, ErrExpiredToken)
	}

	if _, err := service.VerifyAndConsume(token, "other-user", "", now); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("VerifyAndConsume(wrong subject) error = %v, want %v", err, ErrInvalidToken)
	}
}

func TestIssueRequiresInputs(t *testing.T) {
	t.Parallel()

	service, err := NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}

	_, err = service.Issue(Claims{Subject: " ", Entitlement: 1, ExpiresAt: time.Now().Add(time.Hour)})
	if err == nil || !strings.Contains(err.Error(), "subject") {
		t.Fatalf("Issue() error = %v, want subject error", err)
	}
}
