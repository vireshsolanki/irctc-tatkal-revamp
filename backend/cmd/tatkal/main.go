package main

import (
	"flag"
	"log"
	"net/http"
	"path/filepath"
	"time"

	"tatkal/internal/api"
	"tatkal/internal/booking"
	"tatkal/internal/cluster"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/token"
)

func main() {
	mode := flag.String("mode", "revamp", "booking mode: legacy or revamp")
	seedDir := flag.String("seed-dir", "testdata/trains", "directory containing train seed data")
	addr := flag.String("addr", ":8080", "HTTP listen address")
	paymentLatency := flag.Duration("payment-latency", 0, "mock payment latency")
	paymentFailureRate := flag.Float64("payment-failure-rate", 0, "mock payment failure rate in [0,1]")
	tokenKey := flag.String("token-key", "dev-secret", "signing key for mocked booking tokens")
	flag.Parse()

	if *mode != "legacy" && *mode != "revamp" {
		log.Fatalf("invalid mode %q: must be legacy or revamp", *mode)
	}

	trains, err := inventory.LoadDir(*seedDir)
	if err != nil {
		log.Fatalf("load trains: %v", err)
	}

	registry, err := booking.NewInventoryRegistry(trains)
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

	log.Printf("tatkal backend bootstrapped in %s mode with %d seeded trains on %s", *mode, len(trains), *addr)
	if err := http.ListenAndServe(*addr, app.Handler()); err != nil {
		log.Fatalf("listen: %v", err)
	}
}
