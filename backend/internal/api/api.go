package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"hash/fnv"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/prometheus/client_golang/prometheus/promhttp"

	"tatkal/internal/accounts"
	"tatkal/internal/auth"
	"tatkal/internal/booking"
	"tatkal/internal/fairness"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/queue"
	"tatkal/internal/token"
	"tatkal/internal/verify"
)

type App struct {
	revamp        *booking.RevampService
	registry      *booking.InventoryRegistry
	metrics       *metrics.Registry
	tokens        *token.Service
	admission     *booking.AdmissionWindow
	orderPolicy   booking.OrderPolicy
	adminKey      string
	allowedOrigin string
	wallet        payment.WalletManager
	feedLimiter   [16]feedShard
	auth          *auth.Service
}

type AppOptions struct {
	AdminKey      string
	Wallet        payment.WalletManager
	Auth          *auth.Service
	AllowedOrigin string
}

type bookingRequest struct {
	TrainNumber     string `json:"train_number"`
	ClassCode       string `json:"class_code"`
	OriginCode      string `json:"origin_code"`
	DestinationCode string `json:"destination_code"`
	JourneyDate     string `json:"journey_date"`
	UserID          string `json:"user_id"`
	AmountPaise     int64  `json:"amount_paise"`
	IdempotencyKey  string `json:"idempotency_key"`
	BookingToken    string `json:"booking_token"`
	PaymentToken    string `json:"payment_token"`
	BeaconProof     string `json:"beacon_proof"`
	Strategy        string `json:"strategy"`
	AutoWaitlist    bool   `json:"auto_waitlist"`
}

type issueTokenRequest struct {
	Subject     string `json:"subject"`
	ClassCode   string `json:"class_code"`
	Entitlement int    `json:"entitlement"`
	TTLSeconds  int    `json:"ttl_seconds"`
}

type walletTopupRequest struct {
	UserID         string `json:"user_id"`
	AmountPaise    int64  `json:"amount_paise"`
	Reference      string `json:"reference"`
	IdempotencyKey string `json:"idempotency_key"`
}

type walletAuthorizeRequest struct {
	UserID         string `json:"user_id"`
	AmountPaise    int64  `json:"amount_paise"`
	TTLSeconds     int    `json:"ttl_seconds"`
	IdempotencyKey string `json:"idempotency_key"`
}

type queueRequest struct {
	IDs  []string `json:"ids"`
	Seed int64    `json:"seed"`
}

type fairnessRequest struct {
	Legs       int               `json:"legs"`
	BerthCount int               `json:"berth_count"`
	Demands    []fairness.Demand `json:"demands"`
}

type drawRequest struct {
	Applicants   []string `json:"applicants"`
	Seed         int64    `json:"seed"`
	ExpectedHash string   `json:"expected_hash"`
}

type chartFreezeRequest struct {
	TrainNumber       string `json:"train_number"`
	ClassCode         string `json:"class_code"`
	JourneyDate       string `json:"journey_date"`
	ReleaseToWaitlist bool   `json:"release_to_waitlist"`
}

type feedBucket struct {
	tokens    float64
	updatedAt time.Time
	lastSeen  time.Time
}

type feedShard struct {
	mu        sync.Mutex
	buckets   map[string]*feedBucket
	lastSweep time.Time
}

func NewApp(revamp *booking.RevampService, registry *booking.InventoryRegistry, metricsRegistry *metrics.Registry, tokens *token.Service, options ...AppOptions) (*App, error) {
	if registry == nil {
		return nil, fmt.Errorf("api: inventory registry is required")
	}
	if metricsRegistry == nil {
		return nil, fmt.Errorf("api: metrics registry is required")
	}
	if tokens == nil {
		return nil, fmt.Errorf("api: token service is required")
	}
	if revamp == nil {
		return nil, fmt.Errorf("api: revamp service is required")
	}

	opts := AppOptions{}
	if len(options) > 0 {
		opts = options[0]
	}
	if strings.TrimSpace(opts.AdminKey) == "" {
		return nil, fmt.Errorf("api: admin key is required")
	}

	app := &App{
		revamp:        revamp,
		registry:      registry,
		metrics:       metricsRegistry,
		tokens:        tokens,
		admission:     revamp.Admission(),
		orderPolicy:   revamp.OrderPolicy(),
		adminKey:      strings.TrimSpace(opts.AdminKey),
		wallet:        opts.Wallet,
		auth:          opts.Auth,
		allowedOrigin: strings.TrimSpace(opts.AllowedOrigin),
	}
	for i := range app.feedLimiter {
		app.feedLimiter[i].buckets = make(map[string]*feedBucket)
	}
	return app, nil
}

func (a *App) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", a.handleHealthz)
	mux.HandleFunc("GET /availability", a.handleAvailability)
	mux.HandleFunc("GET /feed/availability", a.handleAvailabilityFeed)
	mux.HandleFunc("GET /visualizer/fragmentation", a.handleFragmentation)
	mux.HandleFunc("GET /dashboard", a.handleDashboard)
	mux.Handle("GET /metrics", promhttp.Handler())
	mux.HandleFunc("GET /metrics/summary", a.handleMetrics)
	mux.HandleFunc("GET /reconciliation", a.handleReconciliation)
	mux.HandleFunc("GET /waitlist", a.handleWaitlist)
	mux.HandleFunc("GET /window/beacon", a.handleWindowBeacon)
	mux.HandleFunc("GET /api/time", a.handleFrontendTime)
	mux.HandleFunc("GET /api/trains", a.handleFrontendTrains)
	if a.auth != nil {
		mux.Handle("POST /api/book", a.auth.Auth(http.HandlerFunc(a.handleFrontendBook)))
	} else {
		mux.HandleFunc("POST /api/book", a.handleFrontendBook)
	}
	mux.HandleFunc("GET /api/pnr/{pnr}", a.handleFrontendPNR)
	if a.auth != nil {
		mux.HandleFunc("POST /auth/captcha", a.auth.Captcha)
		mux.HandleFunc("POST /auth/login", a.auth.Login)
		mux.HandleFunc("POST /auth/refresh", a.auth.Refresh)
		mux.HandleFunc("POST /auth/logout", a.auth.Logout)
		mux.Handle("GET /auth/captcha/{id}/visual", http.HandlerFunc(a.auth.Visual))
		mux.Handle("GET /auth/captcha/{id}/audio", http.HandlerFunc(a.auth.Audio))
		mux.Handle("GET /api/session", a.auth.Auth(http.HandlerFunc(a.handleSession)))
	}
	mux.HandleFunc("GET /wallet", a.handleWalletBalance)
	mux.HandleFunc("POST /chart/freeze", a.handleChartFreeze)
	mux.HandleFunc("POST /tokens/issue", a.handleIssueToken)
	mux.HandleFunc("POST /wallet/topups", a.handleWalletTopup)
	mux.HandleFunc("POST /wallet/authorizations", a.handleWalletAuthorize)
	mux.HandleFunc("POST /queue/assign", a.handleQueueAssign)
	mux.HandleFunc("POST /fairness/progressive-fill", a.handleProgressiveFill)
	mux.HandleFunc("POST /draw/commit", a.handleDrawCommit)
	mux.HandleFunc("POST /draw/verify", a.handleDrawVerify)
	if a.auth != nil {
		mux.Handle("POST /bookings", a.auth.Auth(http.HandlerFunc(a.handleBook)))
	} else {
		mux.HandleFunc("POST /bookings", a.handleBook)
	}
	mux.HandleFunc("GET /bookings/status", a.handleBookingStatus)
	return a.withCORS(mux)
}

func (a *App) withCORS(next http.Handler) http.Handler {
	if a.allowedOrigin == "" {
		return next
	}
	allowedOrigins := make(map[string]struct{})
	for _, origin := range strings.Split(a.allowedOrigin, ",") {
		if origin = strings.TrimSpace(origin); origin != "" {
			allowedOrigins[origin] = struct{}{}
		}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if _, allowed := allowedOrigins[origin]; allowed {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (a *App) handleHealthz(w http.ResponseWriter, r *http.Request) {
	health := a.registry.Health(r.Context())
	status := http.StatusOK
	if !health.Ready {
		status = http.StatusServiceUnavailable
	}
	writeJSON(w, status, map[string]any{
		"ok":     health.Ready,
		"ready":  health.Ready,
		"warm":   health.Warm,
		"detail": health.Detail,
	})
}

func (a *App) handleSession(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"state":     "warm",
		"expiresAt": auth.ExpiresAt(r.Context()).UnixMilli(),
	})
}

func (a *App) handleAvailability(w http.ResponseWriter, r *http.Request) {
	journeyDate, err := parseDate(r.URL.Query().Get("journey_date"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	available, err := a.registry.Availability(
		r.URL.Query().Get("train_number"),
		r.URL.Query().Get("class_code"),
		r.URL.Query().Get("origin_code"),
		r.URL.Query().Get("destination_code"),
		journeyDate,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"train_number":     r.URL.Query().Get("train_number"),
		"class_code":       strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("class_code"))),
		"origin_code":      strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("origin_code"))),
		"destination_code": strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("destination_code"))),
		"journey_date":     journeyDate.Format("2006-01-02"),
		"available":        available,
	})
}

func (a *App) handleMetrics(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, a.metrics.Snapshot())
}

func (a *App) handleAvailabilityFeed(w http.ResponseWriter, r *http.Request) {
	if !a.allowFeedRequest(r.Header.Get("X-API-Key")) {
		writeError(w, http.StatusTooManyRequests, fmt.Errorf("api: feed rate limit exceeded"))
		return
	}

	journeyDate, err := parseDate(r.URL.Query().Get("journey_date"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	feed, err := a.registry.Feed(
		r.URL.Query().Get("train_number"),
		r.URL.Query().Get("class_code"),
		journeyDate,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	w.Header().Set("Cache-Control", "public, max-age=2")
	w.Header().Set("X-Feed-Updated-At", feed.UpdatedAt.Format(time.RFC3339))
	writeJSON(w, http.StatusOK, feed)
}

func (a *App) handleFragmentation(w http.ResponseWriter, r *http.Request) {
	journeyDate, err := parseDate(r.URL.Query().Get("journey_date"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	rows, err := a.registry.Fragmentation(
		r.URL.Query().Get("train_number"),
		r.URL.Query().Get("class_code"),
		journeyDate,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"rows": rows})
}

func (a *App) handleDashboard(w http.ResponseWriter, _ *http.Request) {
	payload := map[string]any{
		"metrics":        a.metrics.Snapshot(),
		"shards":         a.registry.Summaries(),
		"reconciliation": a.reconciliationPayload(),
	}
	writeJSON(w, http.StatusOK, payload)
}

func (a *App) handleReconciliation(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, a.reconciliationPayload())
}

func (a *App) handleWindowBeacon(w http.ResponseWriter, _ *http.Request) {
	beacon, ok := a.admission.Current()
	if !ok {
		writeError(w, http.StatusServiceUnavailable, fmt.Errorf("api: booking window is not open"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"beacon":       beacon,
		"opened_at":    a.admission.OpenedAt().Format(time.RFC3339Nano),
		"order_policy": a.orderPolicy,
	})
}

func (a *App) handleWaitlist(w http.ResponseWriter, r *http.Request) {
	if a.revamp == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: revamp mode not configured"))
		return
	}

	journeyDate, err := parseDate(r.URL.Query().Get("journey_date"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	entries, err := a.revamp.WaitlistSnapshot(
		r.URL.Query().Get("train_number"),
		r.URL.Query().Get("class_code"),
		journeyDate,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"entries": entries})
}

func (a *App) handleWalletBalance(w http.ResponseWriter, r *http.Request) {
	if !a.requireAdmin(w, r) {
		return
	}
	if a.wallet == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: wallet is not configured"))
		return
	}
	account, err := a.wallet.Balance(r.Context(), r.URL.Query().Get("user_id"))
	if err != nil {
		writeWalletError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"user_id":         account.UserID,
		"available_paise": account.AvailablePaise,
		"held_paise":      account.HeldPaise,
		"updated_at":      account.UpdatedAt.Format(time.RFC3339Nano),
	})
}

func (a *App) handleChartFreeze(w http.ResponseWriter, r *http.Request) {
	if !a.requireAdmin(w, r) {
		return
	}
	if a.revamp == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: revamp mode not configured"))
		return
	}
	var req chartFreezeRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	journeyDate, err := parseDate(req.JourneyDate)
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if err := a.revamp.FreezeChart(r.Context(), req.TrainNumber, req.ClassCode, journeyDate, req.ReleaseToWaitlist); err != nil {
		writeBookingError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"frozen": true})
}

func (a *App) handleIssueToken(w http.ResponseWriter, r *http.Request) {
	if !a.requireAdmin(w, r) {
		return
	}
	var req issueTokenRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if req.TTLSeconds <= 0 {
		req.TTLSeconds = 600
	}
	if req.Entitlement <= 0 {
		req.Entitlement = 1
	}

	expiresAt := time.Now().Add(time.Duration(req.TTLSeconds) * time.Second)
	queuePosition := 0
	if a.orderPolicy == booking.OrderRandomised {
		queuePosition = a.admission.IssuePosition()
	}
	tok, err := a.tokens.Issue(token.Claims{
		Subject:       req.Subject,
		ClassCode:     req.ClassCode,
		Entitlement:   req.Entitlement,
		QueuePosition: queuePosition,
		ExpiresAt:     expiresAt,
	})
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	claims, err := a.tokens.Verify(tok, time.Now())
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"token":  tok,
		"claims": claims,
	})
}

func (a *App) handleWalletTopup(w http.ResponseWriter, r *http.Request) {
	if !a.requireAdmin(w, r) {
		return
	}
	if a.wallet == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: wallet is not configured"))
		return
	}
	var req walletTopupRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	account, err := a.wallet.TopUp(r.Context(), req.UserID, req.AmountPaise, req.Reference, req.IdempotencyKey)
	if err != nil {
		writeWalletError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"user_id":         account.UserID,
		"available_paise": account.AvailablePaise,
		"held_paise":      account.HeldPaise,
	})
}

func (a *App) handleWalletAuthorize(w http.ResponseWriter, r *http.Request) {
	if !a.requireAdmin(w, r) {
		return
	}
	if a.wallet == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: wallet is not configured"))
		return
	}
	var req walletAuthorizeRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if req.TTLSeconds <= 0 {
		req.TTLSeconds = 600
	}
	auth, err := a.wallet.Authorize(r.Context(), req.UserID, req.AmountPaise, time.Duration(req.TTLSeconds)*time.Second, req.IdempotencyKey)
	if err != nil {
		writeWalletError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, auth)
}

func (a *App) handleQueueAssign(w http.ResponseWriter, r *http.Request) {
	var req queueRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"positions": queue.Assign(req.IDs, req.Seed),
	})
}

func (a *App) handleProgressiveFill(w http.ResponseWriter, r *http.Request) {
	var req fairnessRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	allocations := fairness.ProgressiveFill(req.Legs, req.BerthCount, req.Demands)
	values := make([]int, len(allocations))
	for i := range allocations {
		values[i] = allocations[i].Allocated
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"allocations": allocations,
		"jain_index":  fairness.JainIndex(values),
	})
}

func (a *App) handleDrawCommit(w http.ResponseWriter, r *http.Request) {
	var req drawRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	writeJSON(w, http.StatusOK, verify.Commit(req.Applicants))
}

func (a *App) handleDrawVerify(w http.ResponseWriter, r *http.Request) {
	var req drawRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	verification, ok := verify.Verify(req.Applicants, req.Seed, req.ExpectedHash)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":           ok,
		"verification": verification,
	})
}

func (a *App) handleBook(w http.ResponseWriter, r *http.Request) {
	var req bookingRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if a.auth != nil {
		userID := auth.UserID(r.Context())
		if userID == "" || (req.UserID != "" && req.UserID != userID) {
			writeError(w, http.StatusUnauthorized, fmt.Errorf("api: authenticated user does not match request"))
			return
		}
		req.UserID = userID
	}

	journeyDate, err := parseDate(req.JourneyDate)
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	bookingReq := booking.Request{
		TrainNumber:     req.TrainNumber,
		ClassCode:       req.ClassCode,
		OriginCode:      req.OriginCode,
		DestinationCode: req.DestinationCode,
		JourneyDate:     journeyDate,
		UserID:          req.UserID,
		AmountPaise:     req.AmountPaise,
		IdempotencyKey:  req.IdempotencyKey,
		BookingToken:    req.BookingToken,
		PaymentToken:    req.PaymentToken,
		Strategy:        req.Strategy,
		AutoWaitlist:    req.AutoWaitlist,
	}

	if !a.admission.VerifyProof(req.BookingToken, req.IdempotencyKey, req.BeaconProof) {
		writeError(w, http.StatusUnauthorized, fmt.Errorf("api: invalid beacon proof"))
		return
	}

	ticket, err := a.revamp.Book(r.Context(), bookingReq)
	if err != nil {
		if errors.Is(err, booking.ErrBusy) {
			w.Header().Set("Retry-After", "1")
		}
		writeBookingError(w, err)
		return
	}
	status := http.StatusAccepted
	if ticket.Status == booking.StatusConfirmed {
		status = http.StatusCreated
	}
	writeJSON(w, status, ticket)
}

func (a *App) handleBookingStatus(w http.ResponseWriter, r *http.Request) {
	if a.revamp == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: revamp mode not configured"))
		return
	}

	ticket, err, ok := a.revamp.Get(r.URL.Query().Get("idempotency_key"))
	if !ok {
		writeError(w, http.StatusNotFound, fmt.Errorf("api: booking not found"))
		return
	}
	if err != nil {
		writeBookingError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ticket)
}

func parseDate(value string) (time.Time, error) {
	date, err := time.Parse("2006-01-02", value)
	if err != nil {
		return time.Time{}, fmt.Errorf("api: invalid date %q, want YYYY-MM-DD", value)
	}
	return date, nil
}

func decodeJSON(r *http.Request, dst any) error {
	defer r.Body.Close()
	decoder := json.NewDecoder(io.LimitReader(r.Body, 1<<20))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		return fmt.Errorf("api: decode request: %w", err)
	}
	return nil
}

func writeBookingError(w http.ResponseWriter, err error) {
	status := http.StatusBadRequest
	switch {
	case errors.Is(err, booking.ErrSoldOut), errors.Is(err, booking.ErrChartFrozen):
		status = http.StatusConflict
	case errors.Is(err, booking.ErrBusy):
		status = http.StatusServiceUnavailable
	case errors.Is(err, booking.ErrAdmissionPending), errors.Is(err, booking.ErrOriginBudgetExhausted):
		status = http.StatusTooManyRequests
	case errors.Is(err, token.ErrInvalidToken), errors.Is(err, token.ErrExpiredToken), errors.Is(err, token.ErrSpentToken):
		status = http.StatusUnauthorized
	case errors.Is(err, payment.ErrInvalidSpendToken), errors.Is(err, payment.ErrExpiredSpendToken):
		status = http.StatusUnauthorized
	}
	writeError(w, status, err)
}

func writeWalletError(w http.ResponseWriter, err error) {
	status := http.StatusBadRequest
	switch {
	case errors.Is(err, accounts.ErrInsufficientFunds):
		status = http.StatusConflict
	case errors.Is(err, accounts.ErrWalletNotFound):
		status = http.StatusNotFound
	case errors.Is(err, accounts.ErrIdempotencyConflict):
		status = http.StatusConflict
	case errors.Is(err, accounts.ErrHoldExpired), errors.Is(err, accounts.ErrHoldCaptured), errors.Is(err, accounts.ErrHoldReleased):
		status = http.StatusConflict
	case errors.Is(err, payment.ErrInvalidSpendToken), errors.Is(err, payment.ErrExpiredSpendToken):
		status = http.StatusUnauthorized
	}
	writeError(w, status, err)
}

func writeError(w http.ResponseWriter, status int, err error) {
	message := "The request could not be completed."
	recovery := "Review the request and try again."
	if status >= http.StatusInternalServerError {
		message = "The service is temporarily unavailable."
		recovery = "Try again when your connection is ready."
	}
	writeJSON(w, status, map[string]any{"message": message, "recovery": recovery})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func ParseFailureRate(value string) (float64, error) {
	if strings.TrimSpace(value) == "" {
		return 0, nil
	}
	return strconv.ParseFloat(value, 64)
}

func (a *App) reconciliationPayload() any {
	if a.revamp == nil {
		return map[string]any{
			"reconciliation_ok": true,
			"entries":           []any{},
		}
	}
	return a.revamp.LedgerSummary()
}

func (a *App) allowFeedRequest(key string) bool {
	return a.allowFeedRequestAt(key, time.Now())
}

func (a *App) requireAdmin(w http.ResponseWriter, r *http.Request) bool {
	if strings.TrimSpace(r.Header.Get("Authorization")) != "Bearer "+a.adminKey {
		writeError(w, http.StatusUnauthorized, fmt.Errorf("api: admin authorization required"))
		return false
	}
	return true
}

func (a *App) allowFeedRequestAt(key string, now time.Time) bool {
	normalized := strings.TrimSpace(key)
	if normalized == "" {
		normalized = "public"
	}

	shard := a.feedShardFor(normalized)
	shard.mu.Lock()
	defer shard.mu.Unlock()

	if shard.lastSweep.IsZero() || now.Sub(shard.lastSweep) >= time.Minute {
		for candidate, bucket := range shard.buckets {
			if now.Sub(bucket.lastSeen) > 5*time.Minute {
				delete(shard.buckets, candidate)
			}
		}
		shard.lastSweep = now
	}

	bucket := shard.buckets[normalized]
	if bucket == nil {
		shard.buckets[normalized] = &feedBucket{
			tokens:    59,
			updatedAt: now,
			lastSeen:  now,
		}
		return true
	}

	elapsed := now.Sub(bucket.updatedAt).Seconds()
	if elapsed > 0 {
		bucket.tokens += elapsed
		if bucket.tokens > 60 {
			bucket.tokens = 60
		}
		bucket.updatedAt = now
	}
	bucket.lastSeen = now
	if bucket.tokens < 1 {
		return false
	}
	bucket.tokens--
	return true
}

func (a *App) feedShardFor(key string) *feedShard {
	hasher := fnv.New32a()
	_, _ = hasher.Write([]byte(key))
	return &a.feedLimiter[hasher.Sum32()%uint32(len(a.feedLimiter))]
}
