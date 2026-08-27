package otp

import (
	"context"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"
)

func TestStoreOTPFlow(t *testing.T) {
	store := openTestStore(t)
	defer store.Close()

	ctx := context.Background()
	suffix := fmt.Sprintf("%d", time.Now().UnixNano())

	if err := store.IssueChallenge(ctx, "user-"+suffix, "otp-"+suffix, 100*time.Millisecond); err != nil {
		t.Fatalf("IssueChallenge() error = %v", err)
	}
	ok, err := store.VerifyChallenge(ctx, "user-"+suffix, "wrong")
	if err != nil {
		t.Fatalf("VerifyChallenge(wrong) error = %v", err)
	}
	if ok {
		t.Fatal("VerifyChallenge(wrong) = true, want false")
	}
	ok, err = store.VerifyChallenge(ctx, "user-"+suffix, "otp-"+suffix)
	if err != nil {
		t.Fatalf("VerifyChallenge() error = %v", err)
	}
	if !ok {
		t.Fatal("VerifyChallenge() = false, want true")
	}
	ok, err = store.VerifyChallenge(ctx, "user-"+suffix, "otp-"+suffix)
	if err != nil {
		t.Fatalf("VerifyChallenge() replay error = %v", err)
	}
	if ok {
		t.Fatal("VerifyChallenge() replay = true, want false")
	}

	if err := store.IssueChallenge(ctx, "exp-"+suffix, "otp-exp-"+suffix, 50*time.Millisecond); err != nil {
		t.Fatalf("IssueChallenge(exp) error = %v", err)
	}
	time.Sleep(80 * time.Millisecond)
	ok, err = store.VerifyChallenge(ctx, "exp-"+suffix, "otp-exp-"+suffix)
	if err != nil {
		t.Fatalf("VerifyChallenge(expired) error = %v", err)
	}
	if ok {
		t.Fatal("VerifyChallenge(expired) = true, want false")
	}

	revoked, err := store.IsRevoked(ctx, "token-"+suffix)
	if err != nil {
		t.Fatalf("IsRevoked(before) error = %v", err)
	}
	if revoked {
		t.Fatal("IsRevoked(before) = true, want false")
	}
	if err := store.RevokeSession(ctx, "token-"+suffix, time.Minute); err != nil {
		t.Fatalf("RevokeSession() error = %v", err)
	}
	revoked, err = store.IsRevoked(ctx, "token-"+suffix)
	if err != nil {
		t.Fatalf("IsRevoked(after) error = %v", err)
	}
	if !revoked {
		t.Fatal("IsRevoked(after) = false, want true")
	}

	for i := int64(1); i <= 3; i++ {
		allowed, count, err := store.AllowAttempt(ctx, "bucket-"+suffix, 3, time.Minute)
		if err != nil {
			t.Fatalf("AllowAttempt(%d) error = %v", i, err)
		}
		if !allowed || count != i {
			t.Fatalf("AllowAttempt(%d) = allowed:%v count:%d, want true and %d", i, allowed, count, i)
		}
	}
	allowed, count, err := store.AllowAttempt(ctx, "bucket-"+suffix, 3, time.Minute)
	if err != nil {
		t.Fatalf("AllowAttempt(limit+1) error = %v", err)
	}
	if allowed || count != 4 {
		t.Fatalf("AllowAttempt(limit+1) = allowed:%v count:%d, want false and 4", allowed, count)
	}
}

func openTestStore(t *testing.T) *Store {
	t.Helper()

	addr := strings.TrimSpace(os.Getenv("TEST_REDIS_ADDR"))
	if addr == "" {
		addr = strings.TrimSpace(os.Getenv("REDIS_ADDR"))
	}
	if addr == "" {
		addr = "127.0.0.1:56379"
	}
	store, err := Open(Config{
		Addr:   addr,
		Prefix: "tatkal-test-" + fmt.Sprintf("%d", time.Now().UnixNano()),
	})
	if err != nil {
		t.Skipf("otp store unavailable: %v", err)
	}
	if err := store.Ping(context.Background()); err != nil {
		_ = store.Close()
		t.Skipf("redis unavailable: %v", err)
	}
	return store
}
