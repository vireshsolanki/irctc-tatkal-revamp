package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"tatkal/internal/booking"
	"tatkal/internal/cluster"
	"tatkal/internal/fairness"
	"tatkal/internal/metrics"
	"tatkal/internal/queue"
	"tatkal/internal/token"
	"tatkal/internal/verify"
)

type App struct {
	defaultMode string
	legacy      *booking.LegacyService
	revamp      *booking.RevampService
	registry    *booking.InventoryRegistry
	metrics     *metrics.Registry
	tokens      *token.Service
	cluster     *cluster.Cluster
	feedMu      sync.Mutex
	feedLimiter map[string]*feedBucket
}

type bookingRequest struct {
	Mode            string `json:"mode"`
	TrainNumber     string `json:"train_number"`
	ClassCode       string `json:"class_code"`
	OriginCode      string `json:"origin_code"`
	DestinationCode string `json:"destination_code"`
	JourneyDate     string `json:"journey_date"`
	UserID          string `json:"user_id"`
	AmountPaise     int64  `json:"amount_paise"`
	IdempotencyKey  string `json:"idempotency_key"`
	BookingToken    string `json:"booking_token"`
	Strategy        string `json:"strategy"`
	AutoWaitlist    bool   `json:"auto_waitlist"`
}

type issueTokenRequest struct {
	Subject     string `json:"subject"`
	ClassCode   string `json:"class_code"`
	Entitlement int    `json:"entitlement"`
	TTLSeconds  int    `json:"ttl_seconds"`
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

type failoverRequest struct {
	Leader string `json:"leader"`
}

type feedBucket struct {
	windowStart time.Time
	requests    int
}

func NewApp(defaultMode string, legacy *booking.LegacyService, revamp *booking.RevampService, registry *booking.InventoryRegistry, metricsRegistry *metrics.Registry, tokens *token.Service) (*App, error) {
	mode := strings.ToLower(strings.TrimSpace(defaultMode))
	if mode == "" {
		mode = "revamp"
	}
	if mode != "legacy" && mode != "revamp" {
		return nil, fmt.Errorf("api: invalid default mode %q", defaultMode)
	}
	if registry == nil {
		return nil, fmt.Errorf("api: inventory registry is required")
	}
	if metricsRegistry == nil {
		return nil, fmt.Errorf("api: metrics registry is required")
	}
	if tokens == nil {
		return nil, fmt.Errorf("api: token service is required")
	}
	if legacy != nil {
		legacy.SetMetrics(metricsRegistry)
	}

	return &App{
		defaultMode: mode,
		legacy:      legacy,
		revamp:      revamp,
		registry:    registry,
		metrics:     metricsRegistry,
		tokens:      tokens,
		feedLimiter: make(map[string]*feedBucket),
	}, nil
}

func (a *App) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", a.handleHealthz)
	mux.HandleFunc("GET /availability", a.handleAvailability)
	mux.HandleFunc("GET /feed/availability", a.handleAvailabilityFeed)
	mux.HandleFunc("GET /visualizer/fragmentation", a.handleFragmentation)
	mux.HandleFunc("GET /dashboard", a.handleDashboard)
	mux.HandleFunc("GET /metrics", a.handleMetrics)
	mux.HandleFunc("GET /reconciliation", a.handleReconciliation)
	mux.HandleFunc("GET /waitlist", a.handleWaitlist)
	mux.HandleFunc("POST /chart/freeze", a.handleChartFreeze)
	mux.HandleFunc("POST /tokens/issue", a.handleIssueToken)
	mux.HandleFunc("POST /queue/assign", a.handleQueueAssign)
	mux.HandleFunc("POST /fairness/progressive-fill", a.handleProgressiveFill)
	mux.HandleFunc("POST /draw/commit", a.handleDrawCommit)
	mux.HandleFunc("POST /draw/verify", a.handleDrawVerify)
	mux.HandleFunc("POST /bookings", a.handleBook)
	mux.HandleFunc("GET /bookings/status", a.handleBookingStatus)
	mux.HandleFunc("GET /cluster/status", a.handleClusterStatus)
	mux.HandleFunc("POST /cluster/replicate", a.handleClusterReplicate)
	mux.HandleFunc("POST /cluster/failover", a.handleClusterFailover)
	return mux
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

func (a *App) handleChartFreeze(w http.ResponseWriter, r *http.Request) {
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
	tok, err := a.tokens.Issue(token.Claims{
		Subject:     req.Subject,
		ClassCode:   req.ClassCode,
		Entitlement: req.Entitlement,
		ExpiresAt:   expiresAt,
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
		Strategy:        req.Strategy,
		AutoWaitlist:    req.AutoWaitlist,
	}

	mode := a.resolveMode(req.Mode)
	switch mode {
	case "legacy":
		if a.legacy == nil {
			writeError(w, http.StatusNotImplemented, fmt.Errorf("api: legacy mode not configured"))
			return
		}
		ticket, err := a.legacy.Book(r.Context(), bookingReq)
		if err != nil {
			writeBookingError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, ticket)
	case "revamp":
		if a.revamp == nil {
			writeError(w, http.StatusNotImplemented, fmt.Errorf("api: revamp mode not configured"))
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
	default:
		writeError(w, http.StatusBadRequest, fmt.Errorf("api: invalid mode %q", req.Mode))
	}
}

func (a *App) handleBookingStatus(w http.ResponseWriter, r *http.Request) {
	mode := a.resolveMode(r.URL.Query().Get("mode"))
	if mode != "revamp" {
		writeError(w, http.StatusBadRequest, fmt.Errorf("api: booking status is only available for revamp mode"))
		return
	}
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

func (a *App) resolveMode(mode string) string {
	if strings.TrimSpace(mode) == "" {
		return a.defaultMode
	}
	return strings.ToLower(strings.TrimSpace(mode))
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
	case errors.Is(err, booking.ErrSoldOut):
		status = http.StatusConflict
	case errors.Is(err, booking.ErrBusy):
		status = http.StatusServiceUnavailable
	case errors.Is(err, token.ErrInvalidToken), errors.Is(err, token.ErrExpiredToken), errors.Is(err, token.ErrSpentToken):
		status = http.StatusUnauthorized
	}
	writeError(w, status, err)
}

func writeError(w http.ResponseWriter, status int, err error) {
	writeJSON(w, status, map[string]any{"error": err.Error()})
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

func (a *App) SetCluster(cluster *cluster.Cluster) {
	a.cluster = cluster
}

func (a *App) allowFeedRequest(key string) bool {
	normalized := strings.TrimSpace(key)
	if normalized == "" {
		normalized = "public"
	}
	now := time.Now()

	a.feedMu.Lock()
	defer a.feedMu.Unlock()

	bucket := a.feedLimiter[normalized]
	if bucket == nil || now.Sub(bucket.windowStart) >= time.Minute {
		a.feedLimiter[normalized] = &feedBucket{windowStart: now, requests: 1}
		return true
	}
	if bucket.requests >= 60 {
		return false
	}
	bucket.requests++
	return true
}

func (a *App) handleClusterStatus(w http.ResponseWriter, _ *http.Request) {
	if a.cluster == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: cluster not configured"))
		return
	}
	writeJSON(w, http.StatusOK, a.cluster.Status())
}

func (a *App) handleClusterReplicate(w http.ResponseWriter, _ *http.Request) {
	if a.cluster == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: cluster not configured"))
		return
	}
	if err := a.cluster.ReplicateAll(); err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, a.cluster.Status())
}

func (a *App) handleClusterFailover(w http.ResponseWriter, r *http.Request) {
	if a.cluster == nil {
		writeError(w, http.StatusNotImplemented, fmt.Errorf("api: cluster not configured"))
		return
	}
	var req failoverRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if err := a.cluster.Failover(req.Leader); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	writeJSON(w, http.StatusOK, a.cluster.Status())
}
