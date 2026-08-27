package gateway

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"tatkal/internal/inventory"
)

type stationJSON struct {
	Code      string `json:"code"`
	Name      string `json:"name"`
	Time      string `json:"time"`
	DayOffset int    `json:"dayOffset"`
}

type dayJSON struct {
	Date          string `json:"date"`
	State         string `json:"state"`
	Value         string `json:"value"`
	ConfirmChance *int   `json:"confirmChance"`
}

type classJSON struct {
	Code         string    `json:"code"`
	Label        string    `json:"label"`
	Fare         int       `json:"fare"`
	Availability []dayJSON `json:"availability"`
}

type trainJSON struct {
	ID           string        `json:"id"`
	Number       string        `json:"number"`
	Name         string        `json:"name"`
	From         string        `json:"from"`
	To           string        `json:"to"`
	Departure    string        `json:"departure"`
	Arrival      string        `json:"arrival"`
	Duration     string        `json:"duration"`
	RunsOn       []int         `json:"runsOn"`
	Illustrative bool          `json:"illustrative"`
	Classes      []classJSON   `json:"classes"`
	Schedule     []stationJSON `json:"schedule"`
}

type trainsResponse struct {
	Trains      []trainJSON `json:"trains"`
	GeneratedAt int64       `json:"generatedAt"`
}

// pendingDay tracks a not-yet-frozen-checked day slot so a single Summaries()
// call per request can retroactively flip it to CLOSED.
type pendingDay struct {
	result *dayJSON
	key    string
}

func (g *Gateway) handleTrains(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)
	if wantsFail(r) {
		writeEnvelope(w, http.StatusServiceUnavailable, "Availability could not be loaded.", "Try again when your connection is ready.")
		return
	}

	base := g.resolveBaseDate(r)
	query := r.URL.Query()
	fromFilter := strings.ToLower(strings.TrimSpace(query.Get("from")))
	toFilter := strings.ToLower(strings.TrimSpace(query.Get("to")))

	var pending []pendingDay
	trains := make([]trainJSON, 0, len(g.trains))

	for _, profile := range g.trains {
		fromIdx, err := profile.StopIndex(profile.FromCode)
		if err != nil {
			continue
		}
		toIdx, err := profile.StopIndex(profile.ToCode)
		if err != nil {
			continue
		}
		fromStop := profile.Stops[fromIdx]
		toStop := profile.Stops[toIdx]
		fromNameUpper := strings.ToUpper(fromStop.Name)
		toNameUpper := strings.ToUpper(toStop.Name)

		if fromFilter != "" && !matchesStation(fromFilter, fromStop) {
			continue
		}
		if toFilter != "" && !matchesStation(toFilter, toStop) {
			continue
		}

		days := runningDays(base, profile.RunsOn, 7)

		classes := make([]classJSON, 0, len(profile.Classes))
		for _, class := range profile.Classes {
			availability := make([]dayJSON, len(days))
			for i, day := range days {
				dateStr := day.Format("2006-01-02")
				if i == 0 {
					availability[i] = dayJSON{Date: dateStr, State: "CLOSED", Value: "Not open", ConfirmChance: nil}
					continue
				}
				availability[i] = g.provisionalDay(profile, class, day)
				key := fmt.Sprintf("%s|%s|%s", profile.Number, dateStr, strings.ToUpper(class.Code))
				pending = append(pending, pendingDay{result: &availability[i], key: key})
			}
			classes = append(classes, classJSON{
				Code:         class.Code,
				Label:        profile.ClassLabel(class.Code),
				Fare:         class.Fare,
				Availability: availability,
			})
		}

		schedule := make([]stationJSON, 0, len(profile.Stops))
		for _, stop := range profile.Stops {
			schedule = append(schedule, stationJSON{Code: stop.Code, Name: stop.Name, Time: stop.Time, DayOffset: stop.DayOffset})
		}

		trains = append(trains, trainJSON{
			ID:           profile.Number,
			Number:       profile.Number,
			Name:         strings.ToUpper(profile.Name),
			From:         fromNameUpper,
			To:           toNameUpper,
			Departure:    fromStop.Time,
			Arrival:      toStop.Time,
			Duration:     formatDuration(fromStop, toStop),
			RunsOn:       profile.RunsOn,
			Illustrative: true,
			Classes:      classes,
			Schedule:     schedule,
		})
	}

	if len(pending) > 0 {
		frozen := make(map[string]bool)
		for _, summary := range g.registry.Summaries() {
			if summary.Frozen {
				frozen[summary.Key] = true
			}
		}
		for _, p := range pending {
			if frozen[p.key] {
				p.result.State = "CLOSED"
				p.result.Value = "Chart frozen"
				p.result.ConfirmChance = nil
			}
		}
	}

	writeJSON(w, http.StatusOK, trainsResponse{Trains: trains, GeneratedAt: g.now().UnixMilli()})
}

// provisionalDay computes the AVL/WL state for a non-base day before the
// frozen override pass runs.
func (g *Gateway) provisionalDay(profile inventory.TrainProfile, class inventory.Class, day time.Time) dayJSON {
	dateStr := day.Format("2006-01-02")

	free := 0
	if shard, err := g.registry.ShardFor(profile.Number, class.Code, day); err == nil {
		feed := shard.Feed()
		free = feed.Availability[routeKey(profile.FromCode, profile.ToCode)]
		// A displayed AVL count can never promise more seats than this
		// journey's boarding origin can still book: computeOriginBudgets'
		// per-origin fairness split (booking package) can exhaust well
		// before the shard's raw physical availability does. Clamping here
		// keeps /api/trains truthful for the one origin/destination pair it
		// actually renders, without touching the fairness mechanism itself.
		if budget, ok := shard.OriginBudget(profile.FromCode); ok && budget < free {
			free = budget
		}
	}

	if free > 0 {
		chance := 96 + free/8
		if chance > 99 {
			chance = 99
		}
		return dayJSON{Date: dateStr, State: "AVL", Value: fmt.Sprintf("AVL %d", free), ConfirmChance: &chance}
	}

	entries, _ := g.revamp.WaitlistSnapshot(profile.Number, class.Code, day)
	position := len(entries) + 1
	chance := 78 - 2*(position-1)
	if chance < 22 {
		chance = 22
	}
	return dayJSON{Date: dateStr, State: "WL", Value: fmt.Sprintf("WL %d", position), ConfirmChance: &chance}
}

func matchesStation(filter string, stop inventory.Stop) bool {
	name := strings.ToLower(stop.Name)
	code := strings.ToLower(stop.Code)
	return strings.HasPrefix(name, filter) || strings.HasPrefix(code, filter)
}
