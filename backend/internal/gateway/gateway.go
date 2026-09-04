// Package gateway implements the camelCase, epoch-millisecond HTTP contract
// the Platform 10 frontend expects (see frontend/src/lib/contract.ts and
// API_CONTRACT.md), on top of the existing snake_case booking engine. It owns
// its own *http.ServeMux under /api/ and is mounted alongside the legacy
// internal/api server by cmd/tatkal/main.go.
package gateway

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	// Windows builds may not ship the IANA tzdata database; embedding it here
	// keeps time.LoadLocation("Asia/Kolkata") reliable everywhere.
	_ "time/tzdata"

	authsvc "tatkal/internal/auth"
	"tatkal/internal/booking"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/plans"
	"tatkal/internal/reliability"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

const defaultAppOrigin = "http://localhost:3000,http://127.0.0.1:3000"

// Config wires the gateway to the shared booking engine singletons. All
// fields except AppOrigin and Clock are required. AppOrigin may hold a
// comma-separated allowlist; the first entry is the fallback when a request
// carries no Origin header.
type Config struct {
	Registry       *booking.InventoryRegistry
	Revamp         *booking.RevampService
	Metrics        *metrics.Registry
	Tokens         *token.Service
	Trains         []inventory.TrainProfile
	AppOrigin      string
	Clock          func() time.Time
	Auth           *authsvc.Service
	Wallet         payment.WalletManager
	WindowFeedPath string
	StationsPath   string
	ReliabilityDir string
	PlansPath      string
	PlansStore     plans.Store
	// DemoMode is intentionally opt-in for local hackathon demos. It leaves
	// production Tatkal timing untouched while allowing the complete booking
	// flow to be shown outside the live window.
	DemoMode  bool
	RateLimit *RateLimitConfig
}

// Gateway serves the frontend-facing /api/* surface.
type Gateway struct {
	registry           *booking.InventoryRegistry
	revamp             *booking.RevampService
	metrics            *metrics.Registry
	tokens             *token.Service
	trains             []inventory.TrainProfile
	byNumber           map[string]inventory.TrainProfile
	appOrigins         []string
	clock              func() time.Time
	location           *time.Location
	sessions           SessionProvider
	auth               *authsvc.Service
	wallet             payment.WalletManager
	store              store.Store
	windows            *windowPlanner
	stations           *stationCatalog
	reliability        map[string]reliabilitySummary
	reliabilityRecords map[string]reliability.Record
	plans              plans.Store
	demoMode           bool
	limiter            *ipLimiter

	guestSeq atomic.Uint64
	pnrIndex sync.Map // pnr (string) -> pnrRecord
}

// New filters Trains down to inventory.TrainProfile.Enriched() entries (the
// only ones the frontend contract can fully render) and returns an error if
// none qualify. It also kicks off a best-effort warm-up goroutine that
// materialises the shards for the next 7 running days of every enriched
// train x class combination.
func New(cfg Config) (*Gateway, error) {
	if cfg.Registry == nil {
		return nil, fmt.Errorf("gateway: registry is required")
	}
	if cfg.Revamp == nil {
		return nil, fmt.Errorf("gateway: revamp service is required")
	}
	if cfg.Metrics == nil {
		return nil, fmt.Errorf("gateway: metrics registry is required")
	}
	if cfg.Tokens == nil {
		return nil, fmt.Errorf("gateway: token service is required")
	}

	enriched := make([]inventory.TrainProfile, 0, len(cfg.Trains))
	byNumber := make(map[string]inventory.TrainProfile, len(cfg.Trains))
	for _, train := range cfg.Trains {
		if !train.Enriched() {
			continue
		}
		enriched = append(enriched, train)
		byNumber[train.Number] = train
	}
	if len(enriched) == 0 {
		return nil, fmt.Errorf("gateway: no enriched trains available")
	}

	clock := cfg.Clock
	if clock == nil {
		clock = time.Now
	}

	location, err := time.LoadLocation("Asia/Kolkata")
	if err != nil {
		location = time.FixedZone("IST", 5*60*60+30*60)
	}

	configured := strings.TrimSpace(cfg.AppOrigin)
	if configured == "" {
		configured = defaultAppOrigin
	}
	var origins []string
	for _, candidate := range strings.Split(configured, ",") {
		if trimmed := strings.TrimSpace(candidate); trimmed != "" {
			origins = append(origins, trimmed)
		}
	}
	if len(origins) == 0 {
		origins = strings.Split(defaultAppOrigin, ",")
	}

	windows, err := loadWindowPlanner(location, cfg.WindowFeedPath)
	if err != nil {
		return nil, err
	}
	stations, err := loadStationCatalog(cfg.StationsPath, enriched)
	if err != nil {
		return nil, err
	}
	relSummary, err := loadReliability(cfg.ReliabilityDir)
	if err != nil {
		return nil, err
	}
	reliabilityRecords, _ := reliability.LoadDir(cfg.ReliabilityDir)
	if reliabilityRecords == nil {
		reliabilityRecords = make(map[string]reliability.Record)
	}

	plansStore := cfg.PlansStore
	if plansStore == nil {
		if strings.TrimSpace(cfg.PlansPath) != "" {
			var err error
			plansStore, err = plans.NewFileStore(cfg.PlansPath)
			if err != nil {
				return nil, err
			}
		} else {
			plansStore = plans.NewMemoryStore()
		}
	}

	gw := &Gateway{
		registry:           cfg.Registry,
		revamp:             cfg.Revamp,
		metrics:            cfg.Metrics,
		tokens:             cfg.Tokens,
		trains:             enriched,
		byNumber:           byNumber,
		appOrigins:         origins,
		clock:              clock,
		location:           location,
		auth:               cfg.Auth,
		wallet:             cfg.Wallet,
		store:              cfg.Registry.Store(),
		windows:            windows,
		stations:           stations,
		reliability:        relSummary,
		reliabilityRecords: reliabilityRecords,
		plans:              plansStore,
		demoMode:           cfg.DemoMode,
		limiter:            newIPLimiter(cfg.RateLimit, clock),
	}
	gw.sessions = &hmacSessions{tokens: cfg.Tokens}

	go gw.warmUp()

	return gw, nil
}

// warmUp best-effort materialises shards for every enriched train x class x
// next-7-running-days combination so the first real request after boot does
// not pay shard-creation latency. Errors are ignored: this is a cache warmer,
// not a correctness path.
func (g *Gateway) warmUp() {
	base := startOfDay(g.clock().In(g.location))
	for _, train := range g.trains {
		days := runningDays(base, train.RunsOn, 7)
		for _, class := range train.Classes {
			for _, day := range days {
				_, _ = g.registry.ShardFor(train.Number, class.Code, day)
			}
		}
	}
}

// Handler returns the gateway's own mux (the /api/ subtree), wrapped in CORS
// handling for the configured app origin.
func (g *Gateway) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/trains", g.limited(g.handleTrains))
	mux.HandleFunc("GET /api/stations", g.limited(g.handleStations))
	mux.HandleFunc("GET /api/time", g.handleTime)
	mux.HandleFunc("GET /api/window", g.handleWindow)
	mux.HandleFunc("GET /api/wallet", g.handleWallet)
	mux.HandleFunc("POST /api/book", g.handleBook)
	mux.HandleFunc("GET /api/pnr/{pnr}", g.handlePNR)
	mux.HandleFunc("GET /api/trains/{number}/reliability", g.limited(g.handleTrainReliability))
	mux.HandleFunc("GET /api/trains/{number}/confirmation", g.limited(g.handleTrainConfirmation))
	mux.HandleFunc("GET /api/trains/{number}/demand", g.limited(g.handleTrainDemand))
	mux.HandleFunc("POST /api/plans", g.handlePlansCreate)
	mux.HandleFunc("GET /api/plans/{id}", g.handlePlansGet)
	mux.HandleFunc("GET /api/session", g.handleSessionGet)
	mux.HandleFunc("POST /api/session", g.handleSessionPost)
	mux.HandleFunc("POST /api/arm", g.handleArm)
	mux.HandleFunc("GET /api/ops/dashboard", g.handleOpsDashboard)
	mux.HandleFunc("GET /api/ops/fragmentation", g.handleOpsFragmentation)
	mux.HandleFunc("GET /api/ops/waitlist", g.handleOpsWaitlist)
	mux.HandleFunc("GET /api/openapi.json", g.handleOpenAPI)
	mux.HandleFunc("GET /api/docs", g.handleDocs)
	return g.withCORS(mux)
}

func (g *Gateway) withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		allowed := g.appOrigins[0]
		if origin := r.Header.Get("Origin"); origin != "" {
			for _, candidate := range g.appOrigins {
				if strings.EqualFold(candidate, origin) {
					allowed = origin
					break
				}
			}
		}
		w.Header().Set("Access-Control-Allow-Origin", allowed)
		w.Header().Set("Vary", "Origin")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		allowHeaders := "content-type, authorization, idempotency-key"
		if r.URL.Path == "/api/book" && r.Header.Get("Access-Control-Request-Headers") == "" {
			allowHeaders = "content-type, authorization"
		}
		w.Header().Set("Access-Control-Allow-Headers", allowHeaders)
		w.Header().Set("Access-Control-Expose-Headers", "Retry-After")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// now returns the gateway's clock localized to Asia/Kolkata.
func (g *Gateway) now() time.Time {
	return g.clock().In(g.location)
}

// resolveNow honors an optional ?now=<ISO> demo override, falling back to the
// gateway clock when absent or unparsable.
func (g *Gateway) resolveNow(r *http.Request) time.Time {
	raw := strings.TrimSpace(r.URL.Query().Get("now"))
	if raw == "" {
		return g.now()
	}
	if parsed, err := parseFlexibleTime(raw, g.location); err == nil {
		return parsed
	}
	return g.now()
}

// resolveBaseDate implements the /api/trains base-date precedence:
// ?date > ?now > today (Asia/Kolkata).
func (g *Gateway) resolveBaseDate(r *http.Request) time.Time {
	query := r.URL.Query()
	if raw := strings.TrimSpace(query.Get("date")); raw != "" {
		if parsed, err := time.ParseInLocation("2006-01-02", raw, g.location); err == nil {
			return parsed
		}
	}
	if raw := strings.TrimSpace(query.Get("now")); raw != "" {
		if parsed, err := parseFlexibleTime(raw, g.location); err == nil {
			return startOfDay(parsed.In(g.location))
		}
	}
	return startOfDay(g.now())
}

func startOfDay(t time.Time) time.Time {
	year, month, day := t.Date()
	return time.Date(year, month, day, 0, 0, 0, 0, t.Location())
}

func parseFlexibleTime(value string, loc *time.Location) (time.Time, error) {
	layouts := []string{time.RFC3339Nano, time.RFC3339, "2006-01-02T15:04:05", "2006-01-02"}
	for _, layout := range layouts {
		if parsed, err := time.ParseInLocation(layout, value, loc); err == nil {
			return parsed, nil
		}
	}
	return time.Time{}, fmt.Errorf("gateway: invalid time %q", value)
}

// runningDays returns the first `count` calendar dates starting at base
// (inclusive) whose weekday — using JS numbering, which happens to match
// Go's time.Weekday (0=Sunday...6=Saturday) exactly — appears in runsOn.
func runningDays(base time.Time, runsOn []int, count int) []time.Time {
	if len(runsOn) == 0 || count <= 0 {
		return nil
	}
	allowed := make(map[int]struct{}, len(runsOn))
	for _, day := range runsOn {
		allowed[day] = struct{}{}
	}
	days := make([]time.Time, 0, count)
	for cursor := base; len(days) < count; cursor = cursor.AddDate(0, 0, 1) {
		if _, ok := allowed[int(cursor.Weekday())]; ok {
			days = append(days, cursor)
		}
	}
	return days
}

func routeKey(originCode, destinationCode string) string {
	return strings.ToUpper(strings.TrimSpace(originCode)) + ":" + strings.ToUpper(strings.TrimSpace(destinationCode))
}

func findClass(profile inventory.TrainProfile, code string) (inventory.Class, bool) {
	normalized := strings.ToUpper(strings.TrimSpace(code))
	for _, class := range profile.Classes {
		if strings.ToUpper(strings.TrimSpace(class.Code)) == normalized {
			return class, true
		}
	}
	return inventory.Class{}, false
}

func parseClockMinutes(value string) (int, error) {
	parsed, err := time.Parse("15:04", value)
	if err != nil {
		return 0, err
	}
	return parsed.Hour()*60 + parsed.Minute(), nil
}

func formatDuration(from, to inventory.Stop) string {
	fromMinutes, errFrom := parseClockMinutes(from.Time)
	toMinutes, errTo := parseClockMinutes(to.Time)
	if errFrom != nil || errTo != nil {
		return ""
	}
	total := (to.DayOffset-from.DayOffset)*24*60 + (toMinutes - fromMinutes)
	if total < 0 {
		total = 0
	}
	return fmt.Sprintf("%d:%02d", total/60, total%60)
}

// --- demo params -----------------------------------------------------------

// applyLatency sleeps for the requested ?latency= milliseconds, capped at
// 5000ms, honoring request cancellation. Unknown/invalid values are ignored.
func applyLatency(r *http.Request) {
	raw := strings.TrimSpace(r.URL.Query().Get("latency"))
	if raw == "" {
		return
	}
	ms, err := strconv.Atoi(raw)
	if err != nil || ms <= 0 {
		return
	}
	if ms > 5000 {
		ms = 5000
	}
	timer := time.NewTimer(time.Duration(ms) * time.Millisecond)
	defer timer.Stop()
	select {
	case <-timer.C:
	case <-r.Context().Done():
	}
}

func wantsFail(r *http.Request) bool {
	return r.URL.Query().Get("fail") == "1"
}

// decodeTolerant decodes a JSON body without rejecting unknown fields — the
// gateway ↔ frontend contract is additive and forward-tolerant by design.
func decodeTolerant(r *http.Request, dst any) error {
	defer r.Body.Close()
	decoder := json.NewDecoder(io.LimitReader(r.Body, 1<<20))
	return decoder.Decode(dst)
}

// --- envelope + JSON helpers ------------------------------------------------

type apiError struct {
	Message    string `json:"message"`
	Recovery   string `json:"recovery"`
	RetryAfter int    `json:"retryAfter,omitempty"`
}

func writeEnvelope(w http.ResponseWriter, status int, message, recovery string) {
	writeJSON(w, status, apiError{Message: message, Recovery: recovery})
}

func writeEnvelopeRetry(w http.ResponseWriter, status int, message, recovery string, retryAfter int) {
	writeJSON(w, status, apiError{Message: message, Recovery: recovery, RetryAfter: retryAfter})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
