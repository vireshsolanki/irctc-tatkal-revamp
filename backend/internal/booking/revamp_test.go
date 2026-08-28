package booking

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"tatkal/internal/accounts"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

func TestRevampServiceSuccessfulSettlement(t *testing.T) {
	t.Parallel()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	registry, err := NewInventoryRegistry(trains, RegistryOptions{DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	gateway, err := payment.NewMockGateway(0, 0, 1)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	metrics := metrics.NewRegistry()
	service, err := NewRevampService(registry, gateway, tokens, metrics, time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	bookingToken, err := tokens.Issue(token.Claims{
		Subject:     "user-1",
		ClassCode:   "SL",
		Entitlement: 1,
		ExpiresAt:   now.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	initialAvailability, err := registry.Availability("12001", "SL", "NDLS", "ALD", now)
	if err != nil {
		t.Fatalf("Availability() error = %v", err)
	}

	ticket, err := service.Book(context.Background(), Request{
		TrainNumber:     "12001",
		ClassCode:       "SL",
		OriginCode:      "NDLS",
		DestinationCode: "ALD",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-1",
		BookingToken:    bookingToken,
	})
	if err != nil {
		t.Fatalf("Book() error = %v", err)
	}
	if ticket.Status != StatusPending {
		t.Fatalf("initial ticket status = %q, want %q", ticket.Status, StatusPending)
	}

	confirmed, err := service.Wait(context.Background(), "idem-1")
	if err != nil {
		t.Fatalf("Wait() error = %v", err)
	}
	if confirmed.Status != StatusConfirmed {
		t.Fatalf("confirmed.Status = %q, want %q", confirmed.Status, StatusConfirmed)
	}
	if confirmed.PaymentRef == "" {
		t.Fatal("confirmed.PaymentRef = empty, want reference")
	}

	availability, err := registry.Availability("12001", "SL", "NDLS", "ALD", now)
	if err != nil {
		t.Fatalf("Availability() error = %v", err)
	}
	if availability != initialAvailability-1 {
		t.Fatalf("availability = %d, want %d", availability, initialAvailability-1)
	}
}

func TestRevampServiceCompensatesOnPaymentFailure(t *testing.T) {
	t.Parallel()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	registry, err := NewInventoryRegistry(trains, RegistryOptions{DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	gateway, err := payment.NewMockGateway(0, 1, 1)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	bookingToken, err := tokens.Issue(token.Claims{
		Subject:     "user-1",
		ClassCode:   "SL",
		Entitlement: 1,
		ExpiresAt:   now.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	initialAvailability, err := registry.Availability("12001", "SL", "NDLS", "ALD", now)
	if err != nil {
		t.Fatalf("Availability() error = %v", err)
	}

	_, err = service.Book(context.Background(), Request{
		TrainNumber:     "12001",
		ClassCode:       "SL",
		OriginCode:      "NDLS",
		DestinationCode: "ALD",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-fail",
		BookingToken:    bookingToken,
	})
	if err != nil {
		t.Fatalf("Book() error = %v", err)
	}

	compensated, err := service.Wait(context.Background(), "idem-fail")
	if err != nil {
		t.Fatalf("Wait() error = %v", err)
	}
	if compensated.Status != StatusCompensated {
		t.Fatalf("compensated.Status = %q, want %q", compensated.Status, StatusCompensated)
	}
	if compensated.FailureReason == "" {
		t.Fatal("compensated.FailureReason = empty, want reason")
	}

	availability, err := registry.Availability("12001", "SL", "NDLS", "ALD", now)
	if err != nil {
		t.Fatalf("Availability() error = %v", err)
	}
	if availability != initialAvailability {
		t.Fatalf("availability after compensation = %d, want %d", availability, initialAvailability)
	}
}

func TestRevampServiceIdempotentReplay(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	gateway, err := payment.NewMockGateway(10*time.Millisecond, 0, 1)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	bookingToken, err := tokens.Issue(token.Claims{
		Subject:     "user-1",
		ClassCode:   "SL",
		Entitlement: 1,
		ExpiresAt:   now.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	req := Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-1",
		BookingToken:    bookingToken,
	}
	first, err := service.Book(context.Background(), req)
	if err != nil {
		t.Fatalf("Book() first error = %v", err)
	}
	second, err := service.Book(context.Background(), req)
	if err != nil {
		t.Fatalf("Book() second error = %v", err)
	}
	if first.PNR != second.PNR {
		t.Fatalf("idempotent replay PNR mismatch: %q vs %q", first.PNR, second.PNR)
	}

	finalTicket, err := service.Wait(context.Background(), req.IdempotencyKey)
	if err != nil {
		t.Fatalf("Wait() error = %v", err)
	}
	if finalTicket.Status != StatusConfirmed {
		t.Fatalf("finalTicket.Status = %q, want %q", finalTicket.Status, StatusConfirmed)
	}
}

func TestRevampServiceRejectsInvalidToken(t *testing.T) {
	t.Parallel()

	registry, err := NewInventoryRegistry([]inventory.TrainProfile{TrainProfileForTest()}, RegistryOptions{DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	gateway, err := payment.NewMockGateway(0, 0, 1)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	_, err = service.Book(context.Background(), Request{
		TrainNumber:     "22222",
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     time.Now(),
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-invalid",
		BookingToken:    "invalid",
	})
	if !errors.Is(err, token.ErrInvalidToken) {
		t.Fatalf("Book() error = %v, want %v", err, token.ErrInvalidToken)
	}
}

func TestRevampServiceWaitlistAutoFulfill(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{DataDir: t.TempDir(), SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	gateway := &sequenceGateway{
		latencies: []time.Duration{40 * time.Millisecond, 0},
		errors:    []error{payment.ErrDeclined, nil},
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	firstToken, _ := tokens.Issue(token.Claims{Subject: "user-1", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})
	secondToken, _ := tokens.Issue(token.Claims{Subject: "user-2", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})

	first, err := service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-first",
		BookingToken:    firstToken,
	})
	if err != nil {
		t.Fatalf("first Book() error = %v", err)
	}
	if first.Status != StatusPending {
		t.Fatalf("first.Status = %q, want %q", first.Status, StatusPending)
	}

	second, err := service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-2",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-second",
		BookingToken:    secondToken,
		AutoWaitlist:    true,
	})
	if err != nil {
		t.Fatalf("second Book() error = %v", err)
	}
	if second.Status != StatusWaitlisted {
		t.Fatalf("second.Status = %q, want %q", second.Status, StatusWaitlisted)
	}

	firstFinal, err := service.Wait(context.Background(), "idem-first")
	if err != nil {
		t.Fatalf("Wait(first) error = %v", err)
	}
	if firstFinal.Status != StatusCompensated {
		t.Fatalf("firstFinal.Status = %q, want %q", firstFinal.Status, StatusCompensated)
	}

	secondFinal, err := service.Wait(context.Background(), "idem-second")
	if err != nil {
		t.Fatalf("Wait(second) error = %v", err)
	}
	if secondFinal.Status != StatusConfirmed {
		t.Fatalf("secondFinal.Status = %q, want %q", secondFinal.Status, StatusConfirmed)
	}
}

func TestRevampServiceChartFreezeCancelsWaitlist(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{DataDir: t.TempDir(), SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	gateway, err := payment.NewMockGateway(0, 0, 1)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	firstToken, _ := tokens.Issue(token.Claims{Subject: "user-1", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})
	secondToken, _ := tokens.Issue(token.Claims{Subject: "user-2", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})
	thirdToken, _ := tokens.Issue(token.Claims{Subject: "user-3", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})

	if _, err := service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-seat",
		BookingToken:    firstToken,
	}); err != nil {
		t.Fatalf("seat Book() error = %v", err)
	}
	if _, err := service.Wait(context.Background(), "idem-seat"); err != nil {
		t.Fatalf("Wait(seat) error = %v", err)
	}

	waitlisted, err := service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-2",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-wait",
		BookingToken:    secondToken,
		AutoWaitlist:    true,
	})
	if err != nil {
		t.Fatalf("waitlisted Book() error = %v", err)
	}
	if waitlisted.Status != StatusWaitlisted {
		t.Fatalf("waitlisted.Status = %q, want %q", waitlisted.Status, StatusWaitlisted)
	}

	if err := service.FreezeChart(context.Background(), train.Number, "SL", now, true); err != nil {
		t.Fatalf("FreezeChart() error = %v", err)
	}

	waitFinal, err := service.Wait(context.Background(), "idem-wait")
	if err != nil {
		t.Fatalf("Wait(waitlisted) error = %v", err)
	}
	if waitFinal.Status != StatusChartFrozen {
		t.Fatalf("waitFinal.Status = %q, want %q", waitFinal.Status, StatusChartFrozen)
	}

	_, err = service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-3",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-frozen",
		BookingToken:    thirdToken,
	})
	if !errors.Is(err, ErrChartFrozen) {
		t.Fatalf("Book() after freeze error = %v, want %v", err, ErrChartFrozen)
	}
}

func TestRevampServiceChartFreezeReleaseToWaitlistPromotesAvailableSeat(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{DataDir: t.TempDir(), SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	gateway, err := payment.NewMockGateway(0, 0, 1)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	seatToken, _ := tokens.Issue(token.Claims{Subject: "user-1", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})
	waitToken, _ := tokens.Issue(token.Claims{Subject: "user-2", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})

	_, err = service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-seat-release",
		BookingToken:    seatToken,
	})
	if err != nil {
		t.Fatalf("seat Book() error = %v", err)
	}
	seatFinal, err := service.Wait(context.Background(), "idem-seat-release")
	if err != nil {
		t.Fatalf("Wait(seat) error = %v", err)
	}
	if seatFinal.Status != StatusConfirmed {
		t.Fatalf("seatFinal.Status = %q, want %q", seatFinal.Status, StatusConfirmed)
	}

	waitlisted, err := service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-2",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-wait-release",
		BookingToken:    waitToken,
		AutoWaitlist:    true,
	})
	if err != nil {
		t.Fatalf("waitlisted Book() error = %v", err)
	}
	if waitlisted.Status != StatusWaitlisted {
		t.Fatalf("waitlisted.Status = %q, want %q", waitlisted.Status, StatusWaitlisted)
	}

	shard, err := registry.ShardFor(train.Number, "SL", now)
	if err != nil {
		t.Fatalf("ShardFor() error = %v", err)
	}
	if err := shard.Release(seatFinal.OriginCode, seatFinal.Berth, seatFinal.Mask, "test_pre_freeze_release"); err != nil {
		t.Fatalf("Release() error = %v", err)
	}

	if err := service.FreezeChart(context.Background(), train.Number, "SL", now, true); err != nil {
		t.Fatalf("FreezeChart() error = %v", err)
	}

	waitFinal, err := service.Wait(context.Background(), "idem-wait-release")
	if err != nil {
		t.Fatalf("Wait(waitlisted) error = %v", err)
	}
	if waitFinal.Status != StatusConfirmed {
		t.Fatalf("waitFinal.Status = %q, want %q", waitFinal.Status, StatusConfirmed)
	}
	if waitFinal.WaitlistPosition != 0 {
		t.Fatalf("waitFinal.WaitlistPosition = %d, want 0", waitFinal.WaitlistPosition)
	}
}

func TestRevampServiceRandomisedAdmissionPending(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	gateway, err := payment.NewMockGateway(0, 0, 1)
	if err != nil {
		t.Fatalf("NewMockGateway() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	admission, err := NewAdmissionWindow(OrderRandomised, time.Now().UTC(), 1, time.Hour, 8)
	if err != nil {
		t.Fatalf("NewAdmissionWindow() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second, RevampOptions{
		OrderPolicy: OrderRandomised,
		Admission:   admission,
	})
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	bookingToken, err := tokens.Issue(token.Claims{
		Subject:       "user-1",
		ClassCode:     "SL",
		Entitlement:   1,
		QueuePosition: 2,
		ExpiresAt:     now.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	_, err = service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-randomised",
		BookingToken:    bookingToken,
	})
	if !errors.Is(err, ErrAdmissionPending) {
		t.Fatalf("Book() error = %v, want %v", err, ErrAdmissionPending)
	}
}

func TestRevampServiceRequiresPaymentTokenForWalletGateway(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	walletStore := newWalletTestStore()
	if _, err := walletStore.TopUpWallet(context.Background(), accounts.WalletTopUp{
		ID:          "topup-1",
		UserID:      "user-1",
		AmountPaise: 2000,
		Reference:   "seed",
	}); err != nil {
		t.Fatalf("TopUpWallet() error = %v", err)
	}
	gateway, err := payment.NewWalletService("wallet-secret", walletStore)
	if err != nil {
		t.Fatalf("NewWalletService() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	bookingToken, err := tokens.Issue(token.Claims{
		Subject:     "user-1",
		ClassCode:   "SL",
		Entitlement: 1,
		ExpiresAt:   now.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	_, err = service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-wallet-missing",
		BookingToken:    bookingToken,
	})
	if err == nil || err.Error() != "booking: payment token is required" {
		t.Fatalf("Book() error = %v, want payment token required", err)
	}
}

func TestRevampServiceWalletSettlementCapturesHold(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	walletStore := newWalletTestStore()
	if _, err := walletStore.TopUpWallet(context.Background(), accounts.WalletTopUp{
		ID:          "topup-2",
		UserID:      "user-1",
		AmountPaise: 2500,
		Reference:   "seed",
	}); err != nil {
		t.Fatalf("TopUpWallet() error = %v", err)
	}
	gateway, err := payment.NewWalletService("wallet-secret", walletStore)
	if err != nil {
		t.Fatalf("NewWalletService() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	bookingToken, _ := tokens.Issue(token.Claims{Subject: "user-1", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})
	paymentAuth, err := gateway.Authorize(context.Background(), "user-1", 1000, time.Hour, "wallet-capture-auth")
	if err != nil {
		t.Fatalf("Authorize() error = %v", err)
	}

	_, err = service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-wallet-capture",
		BookingToken:    bookingToken,
		PaymentToken:    paymentAuth.Token,
	})
	if err != nil {
		t.Fatalf("Book() error = %v", err)
	}
	final, err := service.Wait(context.Background(), "idem-wallet-capture")
	if err != nil {
		t.Fatalf("Wait() error = %v", err)
	}
	if final.Status != StatusConfirmed {
		t.Fatalf("final.Status = %q, want %q", final.Status, StatusConfirmed)
	}
	balance, err := walletStore.WalletBalance(context.Background(), "user-1")
	if err != nil {
		t.Fatalf("WalletBalance() error = %v", err)
	}
	if balance.AvailablePaise != 1500 || balance.HeldPaise != 0 {
		t.Fatalf("wallet balance = %+v, want available=1500 held=0", balance)
	}
}

func TestRevampServiceWalletSettlementReleaseOnFailure(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{DataDir: t.TempDir()})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	walletStore := newWalletTestStore()
	walletStore.SetCaptureErr(accounts.ErrHoldExpired)
	if _, err := walletStore.TopUpWallet(context.Background(), accounts.WalletTopUp{
		ID:          "topup-3",
		UserID:      "user-1",
		AmountPaise: 1800,
		Reference:   "seed",
	}); err != nil {
		t.Fatalf("TopUpWallet() error = %v", err)
	}
	gateway, err := payment.NewWalletService("wallet-secret", walletStore)
	if err != nil {
		t.Fatalf("NewWalletService() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	bookingToken, _ := tokens.Issue(token.Claims{Subject: "user-1", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})
	paymentAuth, err := gateway.Authorize(context.Background(), "user-1", 1000, time.Hour, "wallet-release-auth")
	if err != nil {
		t.Fatalf("Authorize() error = %v", err)
	}

	_, err = service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-wallet-release",
		BookingToken:    bookingToken,
		PaymentToken:    paymentAuth.Token,
	})
	if err != nil {
		t.Fatalf("Book() error = %v", err)
	}

	final, err := service.Wait(context.Background(), "idem-wallet-release")
	if err != nil {
		t.Fatalf("Wait() error = %v", err)
	}
	if final.Status != StatusCompensated {
		t.Fatalf("final.Status = %q, want %q", final.Status, StatusCompensated)
	}
	balance, err := walletStore.WalletBalance(context.Background(), "user-1")
	if err != nil {
		t.Fatalf("WalletBalance() error = %v", err)
	}
	if balance.AvailablePaise != 1800 || balance.HeldPaise != 0 {
		t.Fatalf("wallet balance = %+v, want available=1800 held=0", balance)
	}
}

func TestRevampServiceRecoversPendingWalletSettlement(t *testing.T) {
	t.Parallel()

	train := TrainProfileForTest()
	bookingStore := store.NewMemoryStore()
	registry, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{
		DataDir: t.TempDir(),
		Store:   bookingStore,
	})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}
	walletStore := newWalletTestStore()
	walletStore.SetCaptureErr(context.DeadlineExceeded)
	if _, err := walletStore.TopUpWallet(context.Background(), accounts.WalletTopUp{
		ID:          "topup-4",
		UserID:      "user-1",
		AmountPaise: 1800,
		Reference:   "seed",
	}); err != nil {
		t.Fatalf("TopUpWallet() error = %v", err)
	}
	gateway, err := payment.NewWalletService("wallet-secret", walletStore)
	if err != nil {
		t.Fatalf("NewWalletService() error = %v", err)
	}
	tokens, err := token.NewService("secret")
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	service, err := NewRevampService(registry, gateway, tokens, metrics.NewRegistry(), time.Second, RevampOptions{
		SettlementRecoveryEvery: 20 * time.Millisecond,
		SettlementRecoveryBatch: 8,
	})
	if err != nil {
		t.Fatalf("NewRevampService() error = %v", err)
	}

	now := time.Now().UTC()
	bookingToken, _ := tokens.Issue(token.Claims{Subject: "user-1", ClassCode: "SL", Entitlement: 1, ExpiresAt: now.Add(time.Hour)})
	paymentAuth, err := gateway.Authorize(context.Background(), "user-1", 1000, time.Hour, "wallet-recovery-auth")
	if err != nil {
		t.Fatalf("Authorize() error = %v", err)
	}

	ticket, err := service.Book(context.Background(), Request{
		TrainNumber:     train.Number,
		ClassCode:       "SL",
		OriginCode:      "AAA",
		DestinationCode: "BBB",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-wallet-recovery",
		BookingToken:    bookingToken,
		PaymentToken:    paymentAuth.Token,
	})
	if err != nil {
		t.Fatalf("Book() error = %v", err)
	}
	if ticket.Status != StatusPending {
		t.Fatalf("Book() status = %q, want %q", ticket.Status, StatusPending)
	}

	waitCtx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	if _, err := service.Wait(waitCtx, "idem-wallet-recovery"); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Wait() initial error = %v, want %v", err, context.DeadlineExceeded)
	}

	pending, pendingErr, ok := service.Get("idem-wallet-recovery")
	if !ok {
		t.Fatal("Get() ok = false, want true")
	}
	if pendingErr != nil {
		t.Fatalf("Get() error = %v, want nil", pendingErr)
	}
	if pending.Status != StatusPending {
		t.Fatalf("Get() status = %q, want %q", pending.Status, StatusPending)
	}

	walletStore.SetCaptureErr(nil)

	finalDeadline := time.Now().Add(2 * time.Second)
	for {
		final, err := service.Wait(context.Background(), "idem-wallet-recovery")
		if err == nil && final.Status == StatusConfirmed {
			break
		}
		if time.Now().After(finalDeadline) {
			t.Fatalf("pending booking did not recover: ticket=%+v err=%v", final, err)
		}
		time.Sleep(20 * time.Millisecond)
	}

	balance, err := walletStore.WalletBalance(context.Background(), "user-1")
	if err != nil {
		t.Fatalf("WalletBalance() error = %v", err)
	}
	if balance.AvailablePaise != 800 || balance.HeldPaise != 0 {
		t.Fatalf("wallet balance = %+v, want available=800 held=0", balance)
	}
}
