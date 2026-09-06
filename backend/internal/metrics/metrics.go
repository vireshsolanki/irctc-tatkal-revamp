package metrics

import (
	"fmt"
	"sort"
	"sync"
	"sync/atomic"
	"time"
)

type InvariantChecker interface {
	CheckInvariants() error
}

type Mode string

const (
	ModeLegacy Mode = "legacy"
	ModeRevamp Mode = "revamp"
)

type ModeSnapshot struct {
	Requests            int64   `json:"requests"`
	ReqPerSecond        float64 `json:"req_per_second"`
	Allocations         int64   `json:"allocations"`
	Rejects             int64   `json:"rejects"`
	VerificationRejects int64   `json:"verification_rejects"`
	Oversells           int64   `json:"oversells"`
	TicketsSold         int64   `json:"tickets_sold"`
	PaymentFailures     int64   `json:"payment_failures"`
	Compensations       int64   `json:"compensations"`
	BookingHistoryFails int64   `json:"booking_history_fails"`
}

type Snapshot struct {
	Legacy           ModeSnapshot   `json:"legacy"`
	Revamp           ModeSnapshot   `json:"revamp"`
	Overall          ModeSnapshot   `json:"overall"`
	JainIndex        float64        `json:"jain_index"`
	StationCounts    map[string]int `json:"station_counts,omitempty"`
	InvariantOK      bool           `json:"invariant_ok"`
	InvariantError   string         `json:"invariant_error,omitempty"`
	ReconciliationOK bool           `json:"reconciliation_ok"`
	LedgerEntries    int            `json:"ledger_entries"`
}

type counters struct {
	requests            atomic.Int64
	allocations         atomic.Int64
	rejects             atomic.Int64
	verificationRejects atomic.Int64
	oversells           atomic.Int64
	ticketsSold         atomic.Int64
	paymentFailures     atomic.Int64
	compensations       atomic.Int64
	bookingHistoryFails atomic.Int64
}

type Registry struct {
	start time.Time

	legacy counters
	revamp counters

	checkerMu sync.RWMutex
	checker   InvariantChecker

	stationMu sync.RWMutex
	stations  map[string]int

	ledgerMu          sync.RWMutex
	reconciliationOK  bool
	ledgerEntries     int
	reconciliationErr string
}

func NewRegistry() *Registry {
	return &Registry{
		start:            time.Now(),
		stations:         make(map[string]int),
		reconciliationOK: true,
	}
}

func (r *Registry) SetInvariantChecker(checker InvariantChecker) {
	r.checkerMu.Lock()
	defer r.checkerMu.Unlock()
	r.checker = checker
}

func (r *Registry) IncRequests(mode Mode)            { r.forMode(mode).requests.Add(1) }
func (r *Registry) IncAllocations(mode Mode)         { r.forMode(mode).allocations.Add(1) }
func (r *Registry) IncRejects(mode Mode)             { r.forMode(mode).rejects.Add(1) }
func (r *Registry) IncVerificationRejects(mode Mode) { r.forMode(mode).verificationRejects.Add(1) }
func (r *Registry) IncTicketsSold(mode Mode)         { r.forMode(mode).ticketsSold.Add(1) }
func (r *Registry) IncPaymentFailures(mode Mode)     { r.forMode(mode).paymentFailures.Add(1) }
func (r *Registry) IncCompensations(mode Mode)       { r.forMode(mode).compensations.Add(1) }
func (r *Registry) IncBookingHistoryFailures(mode Mode) { r.forMode(mode).bookingHistoryFails.Add(1) }
func (r *Registry) IncOversells(mode Mode)           { r.forMode(mode).oversells.Add(1) }

func (r *Registry) ObserveOriginStation(origin string) {
	r.stationMu.Lock()
	defer r.stationMu.Unlock()
	r.stations[origin]++
}

func (r *Registry) SetReconciliation(ok bool, entries int, err error) {
	r.ledgerMu.Lock()
	defer r.ledgerMu.Unlock()
	r.reconciliationOK = ok
	r.ledgerEntries = entries
	if err != nil {
		r.reconciliationErr = err.Error()
	} else {
		r.reconciliationErr = ""
	}
}

func (r *Registry) Snapshot() Snapshot {
	snap := Snapshot{
		Legacy:           r.snapshotMode(&r.legacy),
		Revamp:           r.snapshotMode(&r.revamp),
		InvariantOK:      true,
		ReconciliationOK: true,
	}
	snap.Overall = ModeSnapshot{
		Requests:            snap.Legacy.Requests + snap.Revamp.Requests,
		ReqPerSecond:        snap.Legacy.ReqPerSecond + snap.Revamp.ReqPerSecond,
		Allocations:         snap.Legacy.Allocations + snap.Revamp.Allocations,
		Rejects:             snap.Legacy.Rejects + snap.Revamp.Rejects,
		VerificationRejects: snap.Legacy.VerificationRejects + snap.Revamp.VerificationRejects,
		Oversells:           snap.Legacy.Oversells + snap.Revamp.Oversells,
		TicketsSold:         snap.Legacy.TicketsSold + snap.Revamp.TicketsSold,
		PaymentFailures:     snap.Legacy.PaymentFailures + snap.Revamp.PaymentFailures,
		Compensations:       snap.Legacy.Compensations + snap.Revamp.Compensations,
	}

	r.checkerMu.RLock()
	checker := r.checker
	r.checkerMu.RUnlock()
	if checker != nil {
		if err := checker.CheckInvariants(); err != nil {
			r.IncOversells(ModeRevamp)
			snap.Revamp.Oversells = r.revamp.oversells.Load()
			snap.Overall.Oversells = snap.Legacy.Oversells + snap.Revamp.Oversells
			snap.InvariantOK = false
			snap.InvariantError = err.Error()
		}
	}

	r.stationMu.RLock()
	if len(r.stations) > 0 {
		snap.StationCounts = make(map[string]int, len(r.stations))
		for station, count := range r.stations {
			snap.StationCounts[station] = count
		}
		snap.JainIndex = JainIndexFromMap(snap.StationCounts)
	}
	r.stationMu.RUnlock()

	r.ledgerMu.RLock()
	snap.ReconciliationOK = r.reconciliationOK
	snap.LedgerEntries = r.ledgerEntries
	if !r.reconciliationOK && r.reconciliationErr != "" && snap.InvariantError == "" {
		snap.InvariantError = r.reconciliationErr
	}
	r.ledgerMu.RUnlock()

	return snap
}

func (s Snapshot) String() string {
	return fmt.Sprintf("legacy_requests=%d revamp_requests=%d overall_tickets_sold=%d jain_index=%.4f invariant_ok=%t reconciliation_ok=%t",
		s.Legacy.Requests, s.Revamp.Requests, s.Overall.TicketsSold, s.JainIndex, s.InvariantOK, s.ReconciliationOK)
}

func JainIndexFromMap(values map[string]int) float64 {
	if len(values) == 0 {
		return 0
	}
	sum := 0.0
	sumSquares := 0.0
	keys := make([]string, 0, len(values))
	for key := range values {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, key := range keys {
		value := float64(values[key])
		sum += value
		sumSquares += value * value
	}
	if sumSquares == 0 {
		return 0
	}
	n := float64(len(values))
	return (sum * sum) / (n * sumSquares)
}

func (r *Registry) snapshotMode(c *counters) ModeSnapshot {
	elapsed := time.Since(r.start).Seconds()
	snap := ModeSnapshot{
		Requests:            c.requests.Load(),
		Allocations:         c.allocations.Load(),
		Rejects:             c.rejects.Load(),
		VerificationRejects: c.verificationRejects.Load(),
		Oversells:           c.oversells.Load(),
		TicketsSold:         c.ticketsSold.Load(),
		PaymentFailures:     c.paymentFailures.Load(),
		Compensations:       c.compensations.Load(),
		BookingHistoryFails: c.bookingHistoryFails.Load(),
	}
	if elapsed > 0 {
		snap.ReqPerSecond = float64(snap.Requests) / elapsed
	}
	return snap
}

func (r *Registry) forMode(mode Mode) *counters {
	switch mode {
	case ModeLegacy:
		return &r.legacy
	default:
		return &r.revamp
	}
}
