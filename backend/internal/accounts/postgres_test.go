package accounts

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"
)

func TestStoreAccountPlaneFlow(t *testing.T) {
	store := openTestStore(t)
	defer store.Close()

	ctx := context.Background()
	suffix := fmt.Sprintf("%d", time.Now().UnixNano())
	userID := "test-user-" + suffix
	passengerID := "test-passenger-" + suffix
	bookingID := "test-booking-" + suffix

	user := User{
		ID:           userID,
		Email:        suffix + "@example.com",
		Phone:        "+9199" + suffix[len(suffix)-8:],
		AadhaarHash:  "aadhaar-" + suffix,
		KYCStatus:    "verified",
		ConsentState: "granted",
	}
	if err := store.UpsertUser(ctx, user); err != nil {
		t.Fatalf("UpsertUser() error = %v", err)
	}
	if err := store.UpsertPassenger(ctx, Passenger{
		ID:         passengerID,
		UserID:     userID,
		FullName:   "Test Passenger",
		Age:        31,
		Gender:     "F",
		Preference: "LB",
	}); err != nil {
		t.Fatalf("UpsertPassenger() error = %v", err)
	}
	if err := store.RecordBooking(ctx, BookingHistory{
		ID:              bookingID,
		UserID:          userID,
		PNR:             "PNR" + suffix[len(suffix)-10:],
		TrainNumber:     "12001",
		ClassCode:       "SL",
		JourneyDate:     time.Date(2026, time.August, 25, 0, 0, 0, 0, time.UTC),
		OriginCode:      "NDLS",
		DestinationCode: "ALD",
		Status:          "confirmed",
		AmountPaise:     1000,
	}); err != nil {
		t.Fatalf("RecordBooking() error = %v", err)
	}

	var gotEmail, gotPassenger, gotBookingStatus string
	if err := store.db.QueryRowContext(ctx, `SELECT email FROM users WHERE id = $1`, userID).Scan(&gotEmail); err != nil {
		t.Fatalf("query user error = %v", err)
	}
	if gotEmail != user.Email {
		t.Fatalf("user email = %q, want %q", gotEmail, user.Email)
	}
	if err := store.db.QueryRowContext(ctx, `SELECT full_name FROM passengers WHERE id = $1`, passengerID).Scan(&gotPassenger); err != nil {
		t.Fatalf("query passenger error = %v", err)
	}
	if gotPassenger != "Test Passenger" {
		t.Fatalf("passenger full_name = %q, want %q", gotPassenger, "Test Passenger")
	}
	if err := store.db.QueryRowContext(ctx, `SELECT status FROM booking_history WHERE id = $1`, bookingID).Scan(&gotBookingStatus); err != nil {
		t.Fatalf("query booking error = %v", err)
	}
	if gotBookingStatus != "confirmed" {
		t.Fatalf("booking status = %q, want %q", gotBookingStatus, "confirmed")
	}

	topUpID := "wallet-topup-" + suffix
	account, err := store.TopUpWallet(ctx, WalletTopUp{
		ID:          topUpID,
		UserID:      userID,
		AmountPaise: 5000,
		Reference:   "topup-ref-" + suffix,
	})
	if err != nil {
		t.Fatalf("TopUpWallet() error = %v", err)
	}
	if account.AvailablePaise != 5000 || account.HeldPaise != 0 {
		t.Fatalf("TopUpWallet() = %+v, want available=5000 held=0", account)
	}

	replayTopUp, err := store.TopUpWallet(ctx, WalletTopUp{
		ID:          topUpID,
		UserID:      userID,
		AmountPaise: 5000,
		Reference:   "topup-ref-" + suffix,
	})
	if err != nil {
		t.Fatalf("TopUpWallet() replay error = %v", err)
	}
	if replayTopUp.AvailablePaise != 5000 {
		t.Fatalf("TopUpWallet() replay available = %d, want 5000", replayTopUp.AvailablePaise)
	}
	if _, err := store.TopUpWallet(ctx, WalletTopUp{
		ID:          topUpID,
		UserID:      userID,
		AmountPaise: 6000,
		Reference:   "topup-ref-" + suffix,
	}); !errors.Is(err, ErrIdempotencyConflict) {
		t.Fatalf("TopUpWallet() mismatch error = %v, want %v", err, ErrIdempotencyConflict)
	}

	holdID := "wallet-hold-" + suffix
	hold, err := store.CreateWalletHold(ctx, WalletHold{
		ID:          holdID,
		UserID:      userID,
		AmountPaise: 1200,
		Reference:   "hold-ref-" + suffix,
		ExpiresAt:   time.Now().UTC().Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("CreateWalletHold() error = %v", err)
	}
	if hold.Status != WalletHoldStatusHeld {
		t.Fatalf("CreateWalletHold() status = %q, want %q", hold.Status, WalletHoldStatusHeld)
	}
	balance, err := store.WalletBalance(ctx, userID)
	if err != nil {
		t.Fatalf("WalletBalance() error = %v", err)
	}
	if balance.AvailablePaise != 3800 || balance.HeldPaise != 1200 {
		t.Fatalf("WalletBalance() after hold = %+v, want available=3800 held=1200", balance)
	}

	replayHold, err := store.CreateWalletHold(ctx, WalletHold{
		ID:          holdID,
		UserID:      userID,
		AmountPaise: 1200,
		Reference:   "hold-ref-" + suffix,
		ExpiresAt:   hold.ExpiresAt,
	})
	if err != nil {
		t.Fatalf("CreateWalletHold() replay error = %v", err)
	}
	if replayHold.ID != hold.ID {
		t.Fatalf("CreateWalletHold() replay hold id = %q, want %q", replayHold.ID, hold.ID)
	}
	if _, err := store.CreateWalletHold(ctx, WalletHold{
		ID:          holdID,
		UserID:      userID,
		AmountPaise: 1300,
		Reference:   "hold-ref-" + suffix,
		ExpiresAt:   hold.ExpiresAt,
	}); !errors.Is(err, ErrIdempotencyConflict) {
		t.Fatalf("CreateWalletHold() mismatch error = %v, want %v", err, ErrIdempotencyConflict)
	}

	captured, err := store.CaptureWalletHold(ctx, holdID, "PNR-CAPTURE-"+suffix)
	if err != nil {
		t.Fatalf("CaptureWalletHold() error = %v", err)
	}
	if captured.Status != WalletHoldStatusCaptured {
		t.Fatalf("CaptureWalletHold() status = %q, want %q", captured.Status, WalletHoldStatusCaptured)
	}
	balance, err = store.WalletBalance(ctx, userID)
	if err != nil {
		t.Fatalf("WalletBalance() after capture error = %v", err)
	}
	if balance.AvailablePaise != 3800 || balance.HeldPaise != 0 {
		t.Fatalf("WalletBalance() after capture = %+v, want available=3800 held=0", balance)
	}

	replayCapture, err := store.CaptureWalletHold(ctx, holdID, "PNR-CAPTURE-"+suffix)
	if err != nil {
		t.Fatalf("CaptureWalletHold() replay error = %v", err)
	}
	if replayCapture.BookingRef != "PNR-CAPTURE-"+suffix {
		t.Fatalf("CaptureWalletHold() replay booking ref = %q", replayCapture.BookingRef)
	}
	if _, err := store.CaptureWalletHold(ctx, holdID, "PNR-OTHER-"+suffix); !errors.Is(err, ErrIdempotencyConflict) {
		t.Fatalf("CaptureWalletHold() mismatched booking ref error = %v, want %v", err, ErrIdempotencyConflict)
	}

	releaseHoldID := "wallet-release-" + suffix
	if _, err := store.TopUpWallet(ctx, WalletTopUp{
		ID:          "wallet-topup-release-" + suffix,
		UserID:      userID,
		AmountPaise: 800,
		Reference:   "release-topup-" + suffix,
	}); err != nil {
		t.Fatalf("release TopUpWallet() error = %v", err)
	}
	if _, err := store.CreateWalletHold(ctx, WalletHold{
		ID:          releaseHoldID,
		UserID:      userID,
		AmountPaise: 500,
		Reference:   "release-hold-" + suffix,
		ExpiresAt:   time.Now().UTC().Add(time.Hour),
	}); err != nil {
		t.Fatalf("release CreateWalletHold() error = %v", err)
	}
	released, err := store.ReleaseWalletHold(ctx, releaseHoldID, "cancelled")
	if err != nil {
		t.Fatalf("ReleaseWalletHold() error = %v", err)
	}
	if released.Status != WalletHoldStatusReleased {
		t.Fatalf("ReleaseWalletHold() status = %q, want %q", released.Status, WalletHoldStatusReleased)
	}
	replayRelease, err := store.ReleaseWalletHold(ctx, releaseHoldID, "cancelled")
	if err != nil {
		t.Fatalf("ReleaseWalletHold() replay error = %v", err)
	}
	if replayRelease.Status != WalletHoldStatusReleased {
		t.Fatalf("ReleaseWalletHold() replay status = %q, want %q", replayRelease.Status, WalletHoldStatusReleased)
	}
}

func openTestStore(t *testing.T) *Store {
	t.Helper()

	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		databaseURL = strings.TrimSpace(os.Getenv("DATABASE_URL"))
	}
	if databaseURL == "" {
		databaseURL = "postgres://tatkal:tatkal@127.0.0.1:55432/tatkal?sslmode=disable"
	}
	store, err := Open(Config{
		DatabaseURL:  databaseURL,
		MaxOpenConns: 4,
		MaxIdleConns: 2,
	})
	if err != nil {
		t.Skipf("accounts store unavailable: %v", err)
	}
	if err := store.Ping(context.Background()); err != nil {
		_ = store.Close()
		t.Skipf("accounts database unavailable: %v", err)
	}
	return store
}
