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
	"tatkal/internal/auth"
	"tatkal/internal/booking"
	gatewaypkg "tatkal/internal/gateway"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/otp"
	"tatkal/internal/payment"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

func main() {
	seedDir := flag.String("seed-dir", getenv("TATKAL_SEED_DIR", "testdata/trains"), "directory containing train seed data")
	addr := flag.String("addr", getenv("TATKAL_ADDR", ":8080"), "HTTP listen address")
	paymentLatency := flag.Duration("payment-latency", envDurationMillis("PAYMENT_LATENCY_MS"), "mock payment latency")
	paymentFailureRate := flag.Float64("payment-failure-rate", envFloat64("PAYMENT_FAILURE_RATE"), "mock payment failure rate in [0,1]")
	tokenKey := flag.String("token-key", getenv("TOKEN_SIGNING_KEY", "dev-secret"), "signing key for mocked booking tokens")
	orderPolicy := flag.String("order-policy", getenv("TATKAL_ORDER_POLICY", string(booking.OrderArrival)), "booking order policy: arrival or randomised")
	flag.Parse()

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
	admission, err := booking.NewAdmissionWindow(booking.OrderPolicy(*orderPolicy), time.Now(), envInt("TATKAL_WAVE_SIZE", 128), envDurationMillis("TATKAL_WAVE_EVERY_MS"), envInt("TATKAL_QUEUE_SIZE", 16384))
	if err != nil {
		log.Fatalf("create admission window: %v", err)
	}
	var (
		accountStore *accounts.Store
		otpStore     *otp.Store
		wallet       *payment.WalletService
		gateway      payment.Gateway
	)
	if strings.TrimSpace(os.Getenv("DATABASE_URL")) != "" {
		var accountErr error
		accountStore, accountErr = accounts.OpenFromEnv()
		if accountErr != nil {
			log.Printf("accounts plane unavailable: %v", accountErr)
		} else if pingErr := accountStore.Ping(context.Background()); pingErr != nil {
			log.Printf("accounts plane ping failed: %v", pingErr)
			_ = accountStore.Close()
			accountStore = nil
		} else {
			defer accountStore.Close()
			wallet, err = payment.NewWalletService(getenv("PAYMENT_SIGNING_KEY", *tokenKey), accountStore)
			if err != nil {
				log.Fatalf("create wallet service: %v", err)
			}
		}
	}
	if strings.TrimSpace(os.Getenv("REDIS_ADDR")) != "" {
		var otpErr error
		otpStore, otpErr = otp.OpenFromEnv()
		if otpErr != nil {
			log.Printf("otp plane unavailable: %v", otpErr)
		} else if pingErr := otpStore.Ping(context.Background()); pingErr != nil {
			log.Printf("otp plane ping failed: %v", pingErr)
		} else {
			defer otpStore.Close()
		}
	}
	var authService *auth.Service
	if secret := strings.TrimSpace(os.Getenv("JWT_SECRET")); secret != "" && accountStore != nil && otpStore != nil {
		var authErr error
		lookup := func(ctx context.Context, loginID string) (auth.Credential, error) {
			c, e := accountStore.LookupCredential(ctx, loginID)
			return auth.Credential{ID: c.ID, LoginID: c.LoginID, PasswordHash: c.PasswordHash}, e
		}
		authService, authErr = auth.New(auth.Config{Secret: secret, Mode: getenv("AUTH_MODE", "jwt"), Demo: strings.EqualFold(getenv("DEMO_MODE", "false"), "true"), Lookup: lookup, Redis: otpStore})
		if authErr != nil {
			log.Fatalf("create auth service: %v", authErr)
		}
	} else if strings.TrimSpace(os.Getenv("JWT_SECRET")) != "" {
		log.Printf("auth disabled: account and Redis stores are both required")
	}
	if wallet != nil {
		gateway = wallet
	} else {
		gateway, err = payment.NewMockGateway(*paymentLatency, *paymentFailureRate, time.Now().UnixNano())
		if err != nil {
			log.Fatalf("create payment gateway: %v", err)
		}
	}
	revamp, err := booking.NewRevampService(registry, gateway, tokenService, metricsRegistry, 30*time.Second, booking.RevampOptions{
		OrderPolicy:             booking.OrderPolicy(*orderPolicy),
		Admission:               admission,
		SettlementRecoveryEvery: envDurationMillisWithDefault("TATKAL_SETTLEMENT_RECOVERY_EVERY_MS", 5*time.Second),
		SettlementRecoveryBatch: envInt("TATKAL_SETTLEMENT_RECOVERY_BATCH", 128),
	})
	if err != nil {
		log.Fatalf("create revamp service: %v", err)
	}
	apiOptions := api.AppOptions{
		AdminKey:      getenv("TATKAL_ADMIN_KEY", ""),
		Auth:          authService,
		AllowedOrigin: getenv("CORS_ALLOWED_ORIGIN", ""),
	}
	// Assign only when non-nil. Wallet is an interface field, so writing a nil
	// *WalletService into it yields a non-nil interface holding a nil pointer —
	// every `if wallet != nil` guard downstream then passes and the first method
	// call panics. This crashed every booking when DATABASE_URL was unset.
	if wallet != nil {
		apiOptions.Wallet = wallet
	}
	app, err := api.NewApp(revamp, registry, metricsRegistry, tokenService, apiOptions)
	if err != nil {
		log.Fatalf("create API app: %v", err)
	}

	// Frontend-facing /api/* gateway (contract.ts surface). The auth agent's
	// SessionProvider slots in via gatewaypkg.Config when the auth plane lands.
	gatewayConfig := gatewaypkg.Config{
		Registry:       registry,
		Revamp:         revamp,
		Metrics:        metricsRegistry,
		Tokens:         tokenService,
		Trains:         trains,
		AppOrigin:      getenv("P10_APP_ORIGIN", ""),
		Auth:           authService,
		WindowFeedPath: getenv("TATKAL_WINDOW_FEED_FILE", filepath.Join(filepath.Dir(*seedDir), "windows", "tatkal-window-feed.json")),
		StationsPath:   getenv("TATKAL_STATIONS_FILE", filepath.Join(filepath.Dir(*seedDir), "stations", "aliases.json")),
		ReliabilityDir: getenv("TATKAL_RELIABILITY_DIR", filepath.Join(filepath.Dir(*seedDir), "reliability")),
		PlansPath:      getenv("TATKAL_PLANS_FILE", ""),
		DemoMode:       strings.EqualFold(getenv("TATKAL_HACKATHON_MODE", "false"), "true"),
	}
	if wallet != nil { // see the typed-nil note above
		gatewayConfig.Wallet = wallet
	}
	frontendGateway, err := gatewaypkg.New(gatewayConfig)
	if err != nil {
		log.Fatalf("create frontend gateway: %v", err)
	}
	root := http.NewServeMux()
	root.Handle("/", app.Handler())
	root.Handle("/api/", frontendGateway.Handler())
	root.Handle("/openapi.json", frontendGateway.OpenAPIHandler())
	root.Handle("/docs", frontendGateway.DocsHandler())

	server := &http.Server{
		Addr:              *addr,
		Handler:           root,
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

	log.Printf("tatkal backend bootstrapped with order policy %s, %d seeded trains on %s", *orderPolicy, len(trains), *addr)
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

func envDurationMillisWithDefault(key string, fallback time.Duration) time.Duration {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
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

func envInt(key string, fallback int) int {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
}
