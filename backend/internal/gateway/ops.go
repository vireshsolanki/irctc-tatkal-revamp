package gateway

import (
	"net/http"
	"strings"
	"time"

	"tatkal/internal/metrics"
)

type modeMetricsJSON struct {
	Requests            int64   `json:"requests"`
	ReqPerSecond        float64 `json:"reqPerSecond"`
	Allocations         int64   `json:"allocations"`
	Rejects             int64   `json:"rejects"`
	VerificationRejects int64   `json:"verificationRejects"`
	Oversells           int64   `json:"oversells"`
	TicketsSold         int64   `json:"ticketsSold"`
	PaymentFailures     int64   `json:"paymentFailures"`
	Compensations       int64   `json:"compensations"`
}

func toModeMetricsJSON(m metrics.ModeSnapshot) modeMetricsJSON {
	return modeMetricsJSON{
		Requests:            m.Requests,
		ReqPerSecond:        m.ReqPerSecond,
		Allocations:         m.Allocations,
		Rejects:             m.Rejects,
		VerificationRejects: m.VerificationRejects,
		Oversells:           m.Oversells,
		TicketsSold:         m.TicketsSold,
		PaymentFailures:     m.PaymentFailures,
		Compensations:       m.Compensations,
	}
}

type opsMetricsJSON struct {
	Legacy           modeMetricsJSON `json:"legacy"`
	Revamp           modeMetricsJSON `json:"revamp"`
	Overall          modeMetricsJSON `json:"overall"`
	JainIndex        float64         `json:"jainIndex"`
	StationCounts    map[string]int  `json:"stationCounts,omitempty"`
	InvariantOK      bool            `json:"invariantOk"`
	ReconciliationOK bool            `json:"reconciliationOk"`
	LedgerEntries    int             `json:"ledgerEntries"`
}

type opsShardJSON struct {
	Key             string `json:"key"`
	TrainNumber     string `json:"trainNumber"`
	ClassCode       string `json:"classCode"`
	JourneyDate     string `json:"journeyDate"`
	UpdatedAt       int64  `json:"updatedAt"`
	Sequence        int64  `json:"sequence"`
	OccupiedLegs    int    `json:"occupiedLegs"`
	Berths          int    `json:"berths"`
	DefaultStrategy string `json:"defaultStrategy"`
	Frozen          bool   `json:"frozen"`
}

type opsLedgerEntryJSON struct {
	ID           string `json:"id"`
	PNR          string `json:"pnr,omitempty"`
	Type         string `json:"type"`
	AmountRupees int64  `json:"amountRupees"`
	At           int64  `json:"at"`
}

type opsReconciliationJSON struct {
	OK      bool                 `json:"ok"`
	Entries []opsLedgerEntryJSON `json:"entries"`
	At      int64                `json:"at"`
}

type opsDashboardResponse struct {
	Metrics        opsMetricsJSON        `json:"metrics"`
	Shards         []opsShardJSON        `json:"shards"`
	Reconciliation opsReconciliationJSON `json:"reconciliation"`
	GeneratedAt    int64                 `json:"generatedAt"`
}

func (g *Gateway) handleOpsDashboard(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	snap := g.metrics.Snapshot()
	metricsJSON := opsMetricsJSON{
		Legacy:           toModeMetricsJSON(snap.Legacy),
		Revamp:           toModeMetricsJSON(snap.Revamp),
		Overall:          toModeMetricsJSON(snap.Overall),
		JainIndex:        snap.JainIndex,
		StationCounts:    snap.StationCounts,
		InvariantOK:      snap.InvariantOK,
		ReconciliationOK: snap.ReconciliationOK,
		LedgerEntries:    snap.LedgerEntries,
	}

	summaries := g.registry.Summaries()
	shards := make([]opsShardJSON, 0, len(summaries))
	for _, s := range summaries {
		shards = append(shards, opsShardJSON{
			Key:             s.Key,
			TrainNumber:     s.TrainNumber,
			ClassCode:       s.ClassCode,
			JourneyDate:     s.JourneyDate,
			UpdatedAt:       s.UpdatedAt.UnixMilli(),
			Sequence:        s.Sequence,
			OccupiedLegs:    s.OccupiedLegs,
			Berths:          s.Berths,
			DefaultStrategy: s.DefaultStrategy,
			Frozen:          s.Frozen,
		})
	}

	ledger := g.revamp.LedgerSummary()
	entries := make([]opsLedgerEntryJSON, 0, len(ledger.Entries))
	for _, e := range ledger.Entries {
		entries = append(entries, opsLedgerEntryJSON{
			ID:           e.ID,
			PNR:          e.PNR,
			Type:         e.Type,
			AmountRupees: e.AmountPaise / 100,
			At:           e.At.UnixMilli(),
		})
	}

	now := g.now().UnixMilli()
	writeJSON(w, http.StatusOK, opsDashboardResponse{
		Metrics: metricsJSON,
		Shards:  shards,
		Reconciliation: opsReconciliationJSON{
			OK:      ledger.ReconciliationOK,
			Entries: entries,
			At:      now,
		},
		GeneratedAt: now,
	})
}

type fragmentationRowJSON struct {
	Berth     int    `json:"berth"`
	Coach     string `json:"coach"`
	Seat      int    `json:"seat"`
	Occupancy string `json:"occupancy"`
	UsedLegs  int    `json:"usedLegs"`
	FreeLegs  int    `json:"freeLegs"`
}

type fragmentationResponse struct {
	TrainID     string                 `json:"trainId"`
	TrainName   string                 `json:"trainName"`
	ClassCode   string                 `json:"classCode"`
	Date        string                 `json:"date"`
	Legs        []string               `json:"legs"`
	Rows        []fragmentationRowJSON `json:"rows"`
	GeneratedAt int64                  `json:"generatedAt"`
}

func (g *Gateway) handleOpsFragmentation(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	query := r.URL.Query()
	trainNumber := strings.TrimSpace(query.Get("train"))
	classCode := strings.TrimSpace(query.Get("class"))
	dateParam := strings.TrimSpace(query.Get("date"))

	profile, ok := g.byNumber[trainNumber]
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This train could not be found.", "Pick a train from the results list.")
		return
	}
	class, ok := findClass(profile, classCode)
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This class could not be found.", "Pick a class from the results list.")
		return
	}
	journeyDate, err := time.ParseInLocation("2006-01-02", dateParam, g.location)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This date could not be read.", "Pick a date from the results list.")
		return
	}

	rows, err := g.registry.Fragmentation(profile.Number, class.Code, journeyDate)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "Fragmentation could not be loaded.", "Try again.")
		return
	}

	legs := make([]string, 0, len(profile.Stops)-1)
	for i := 0; i+1 < len(profile.Stops); i++ {
		legs = append(legs, profile.Stops[i].Code+"→"+profile.Stops[i+1].Code)
	}

	rowsJSON := make([]fragmentationRowJSON, 0, len(rows))
	for _, row := range rows {
		coach, seat, coachErr := profile.CoachFor(class.Code, row.Berth)
		if coachErr != nil {
			coach, seat = "", 0
		}
		rowsJSON = append(rowsJSON, fragmentationRowJSON{
			Berth:     row.Berth,
			Coach:     coach,
			Seat:      seat,
			Occupancy: row.Occupancy,
			UsedLegs:  row.UsedLegs,
			FreeLegs:  row.FreeLegs,
		})
	}

	writeJSON(w, http.StatusOK, fragmentationResponse{
		TrainID:     profile.Number,
		TrainName:   strings.ToUpper(profile.Name),
		ClassCode:   class.Code,
		Date:        dateParam,
		Legs:        legs,
		Rows:        rowsJSON,
		GeneratedAt: g.now().UnixMilli(),
	})
}

type waitlistEntryJSON struct {
	PNR           string `json:"pnr,omitempty"`
	Position      int    `json:"position"`
	Status        string `json:"status"`
	From          string `json:"from"`
	To            string `json:"to"`
	AmountRupees  int64  `json:"amountRupees"`
	RequestedAt   int64  `json:"requestedAt"`
	LastUpdatedAt int64  `json:"lastUpdatedAt"`
}

type waitlistResponse struct {
	TrainID     string              `json:"trainId"`
	ClassCode   string              `json:"classCode"`
	Date        string              `json:"date"`
	Entries     []waitlistEntryJSON `json:"entries"`
	GeneratedAt int64               `json:"generatedAt"`
}

func (g *Gateway) handleOpsWaitlist(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	query := r.URL.Query()
	trainNumber := strings.TrimSpace(query.Get("train"))
	classCode := strings.TrimSpace(query.Get("class"))
	dateParam := strings.TrimSpace(query.Get("date"))

	profile, ok := g.byNumber[trainNumber]
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This train could not be found.", "Pick a train from the results list.")
		return
	}
	class, ok := findClass(profile, classCode)
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This class could not be found.", "Pick a class from the results list.")
		return
	}
	journeyDate, err := time.ParseInLocation("2006-01-02", dateParam, g.location)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This date could not be read.", "Pick a date from the results list.")
		return
	}

	entries, err := g.revamp.WaitlistSnapshot(profile.Number, class.Code, journeyDate)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "Waitlist could not be loaded.", "Try again.")
		return
	}

	entriesJSON := make([]waitlistEntryJSON, 0, len(entries))
	for _, e := range entries {
		entriesJSON = append(entriesJSON, waitlistEntryJSON{
			PNR:           e.PNR,
			Position:      e.Position,
			Status:        e.Status,
			From:          e.OriginCode,
			To:            e.DestinationCode,
			AmountRupees:  e.AmountPaise / 100,
			RequestedAt:   e.RequestedAt.UnixMilli(),
			LastUpdatedAt: e.LastUpdatedAt.UnixMilli(),
		})
	}

	writeJSON(w, http.StatusOK, waitlistResponse{
		TrainID:     profile.Number,
		ClassCode:   class.Code,
		Date:        dateParam,
		Entries:     entriesJSON,
		GeneratedAt: g.now().UnixMilli(),
	})
}
