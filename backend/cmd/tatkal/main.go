package main

import (
	"context"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"tatkal/internal/accounts"
	"tatkal/internal/api"
	"tatkal/internal/booking"
	"tatkal/internal/cluster"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/otp"
	"tatkal/internal/payment"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

func main() {
	mode := flag.String("mode", getenv("TATKAL_MODE", "revamp"), "booking mode: legacy or revamp")
	seedDir := flag.String("seed-dir", getenv("TATKAL_SEED_DIR", "testdata/trains"), "directory containing train seed data")
	addr := flag.String("addr", getenv("TATKAL_ADDR", ":8080"), "HTTP listen address")
	paymentLatency := flag.Duration("payment-latency", envDurationMillis("PAYMENT_LATENCY_MS"), "mock payment latency")
	paymentFailureRate := flag.Float64("payment-failure-rate", envFloat64("PAYMENT_FAILURE_RATE"), "mock payment failure rate in [0,1]")
	tokenKey := flag.String("token-key", getenv("TOKEN_SIGNING_KEY", "dev-secret"), "signing key for mocked booking tokens")
	flag.Parse()

	if *mode != "legacy" && *mode != "revamp" {
		log.Fatalf("invalid mode %q: must be legacy or revamp", *mode)
	}

	trains, err := inventory.LoadDir(*seedDir)
	if err != nil {
		log.Fatalf("load trains: %v", err)
	}

	bookingStore, err := store.OpenFromEnv(context.Background())
	if err != nil {
		log.Fatalf("open store: %v", err)
	}
	registry, err := booking.NewInventoryRegistry(trains, booking.RegistryOptions{Store: bookingStore, SnapshotEvery: 1})
	if err != nil {
		log.Fatalf("create inventory registry: %v", err)
	}
	metricsRegistry := metrics.NewRegistry()
	tokenService, err := token.NewService(*tokenKey)
	if err != nil {
		log.Fatalf("create token service: %v", err)
	}
	gateway, err := payment.NewMockGateway(*paymentLatency, *paymentFailureRate, time.Now().UnixNano())
	if err != nil {
		log.Fatalf("create payment gateway: %v", err)
	}
	legacy, err := booking.NewLegacyService(trains, gateway, 3*time.Minute)
	if err != nil {
		log.Fatalf("create legacy service: %v", err)
	}
	revamp, err := booking.NewRevampService(registry, gateway, tokenService, metricsRegistry, 30*time.Second)
	if err != nil {
		log.Fatalf("create revamp service: %v", err)
	}
	app, err := api.NewApp(*mode, legacy, revamp, registry, metricsRegistry, tokenService)
	if err != nil {
		log.Fatalf("create API app: %v", err)
	}
	if strings.TrimSpace(os.Getenv("DATABASE_URL")) != "" {
		accountStore, accountErr := accounts.OpenFromEnv()
		if accountErr != nil {
			log.Printf("accounts plane unavailable: %v", accountErr)
		} else if pingErr := accountStore.Ping(context.Background()); pingErr != nil {
			log.Printf("accounts plane ping failed: %v", pingErr)
		} else {
			defer accountStore.Close()
		}
	}
	if strings.TrimSpace(os.Getenv("REDIS_ADDR")) != "" {
		otpStore, otpErr := otp.OpenFromEnv()
		if otpErr != nil {
			log.Printf("otp plane unavailable: %v", otpErr)
		} else if pingErr := otpStore.Ping(context.Background()); pingErr != nil {
			log.Printf("otp plane ping failed: %v", pingErr)
		} else {
			defer otpStore.Close()
		}
	}
	clusterRuntime, err := cluster.New(trains, cluster.Options{
		BaseDir:            filepath.Join("data", "cluster"),
		NodeNames:          []string{"D", "B", "C"},
		PaymentLatency:     *paymentLatency,
		PaymentFailureRate: *paymentFailureRate,
		TokenKey:           *tokenKey,
	})
	if err != nil {
		log.Fatalf("create cluster runtime: %v", err)
	}
	app.SetCluster(clusterRuntime)

	server := &http.Server{
		Addr:              *addr,
		Handler:           app.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	shutdownCtx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	go func() {
		<-shutdownCtx.Done()
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = server.Shutdown(ctx)
	}()

	log.Printf("tatkal backend bootstrapped in %s mode with %d seeded trains on %s", *mode, len(trains), *addr)
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("listen: %v", err)
	}
}

func getenv(key, fallback string) string {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	return value
}

func envDurationMillis(key string) time.Duration {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return 0
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return 0
	}
	return time.Duration(parsed) * time.Millisecond
}

func envFloat64(key string) float64 {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return 0
	}
	parsed, err := strconv.ParseFloat(value, 64)
	if err != nil {
		return 0
	}
	return parsed
}
