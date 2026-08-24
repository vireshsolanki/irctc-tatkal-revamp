package booking

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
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
