package gateway

import (
	"fmt"
	"net/http"
	"sort"
	"strconv"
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
	TatkalCharge int       `json:"tatkalCharge,omitempty"`
	Availability []dayJSON `json:"availability"`
}

type trainJSON struct {
	ID               string              `json:"id"`
	Number           string              `json:"number"`
	Name             string              `json:"name"`
	From             string              `json:"from"`
	To               string              `json:"to"`
	Departure        string              `json:"departure"`
	Arrival          string              `json:"arrival"`
	Duration         string              `json:"duration"`
	RunsOn           []int               `json:"runsOn"`
	Zone             string              `json:"zone,omitempty"`
	DistanceKM       int                 `json:"distanceKm,omitempty"`
	Category         string              `json:"category,omitempty"`
	FromCode         string              `json:"fromCode,omitempty"`
	ToCode           string              `json:"toCode,omitempty"`
	BoardingStation  string              `json:"boardingStation,omitempty"`
	AlightingStation string              `json:"alightingStation,omitempty"`
	DurationMin      int                 `json:"durationMin,omitempty"`
	IsSpecial        bool                `json:"isSpecial"`
	SpecialReason    string              `json:"specialReason,omitempty"`
	Reliability      *reliabilitySummary `json:"reliability,omitempty"`
	Demand           demandJSON          `json:"demand"`
	Illustrative     bool                `json:"illustrative"`
	Classes          []classJSON         `json:"classes"`
	Schedule         []stationJSON       `json:"schedule"`
}

type demandJSON struct {
	Planned int `json:"planned"`
	Seats   int `json:"seats"`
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

type trainSearch struct {
	from, to                  string
	date                      time.Time
	classCode, sort           string
	days, limit               int
	departAfter, departBefore int
}

func (g *Gateway) handleTrains(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)
	if wantsFail(r) {
		writeEnvelope(w, http.StatusServiceUnavailable, "Availability could not be loaded.", "Try again when your connection is ready.")
		return
	}

	search, err := g.parseTrainSearch(r)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "Train search parameters are invalid.", "Check the date, time, class, and result limit, then try again.")
		return
	}

	var pending []pendingDay
	results := make([]trainJSON, 0, len(g.trains))

	for _, profile := range g.trains {
		fromIdx, toIdx, ok := g.resolveJourney(profile, search.from, search.to)
		if !ok {
			continue
		}
		fromStop := profile.Stops[fromIdx]
		toStop := profile.Stops[toIdx]
		departure, err := parseClockMinutes(fromStop.Time)
		if err != nil || (search.departAfter >= 0 && departure < search.departAfter) || (search.departBefore >= 0 && departure > search.departBefore) {
			continue
		}

		var days []time.Time
		if search.days == 1 {
			if !runsOn(profile.RunsOn, search.date) {
				continue
			}
			days = []time.Time{search.date}
		} else {
			days = runningDays(search.date, profile.RunsOn, 7)
		}

		classes := make([]classJSON, 0, len(profile.Classes))
		for _, class := range profile.Classes {
			if search.classCode != "" && !strings.EqualFold(search.classCode, class.Code) {
				continue
			}
			availability := make([]dayJSON, len(days))
			for i, day := range days {
				dateStr := day.Format("2006-01-02")
				if search.days == 7 && i == 0 {
					availability[i] = dayJSON{Date: dateStr, State: "CLOSED", Value: "Not open", ConfirmChance: nil}
					continue
				}
				availability[i] = g.provisionalDay(profile, class, day, fromStop.Code, toStop.Code)
				key := fmt.Sprintf("%s|%s|%s", profile.Number, dateStr, strings.ToUpper(class.Code))
				pending = append(pending, pendingDay{result: &availability[i], key: key})
			}
			classes = append(classes, classJSON{
				Code:         class.Code,
				Label:        profile.ClassLabel(class.Code),
				Fare:         class.Fare,
				TatkalCharge: tatkalCharge(class.Code, class.Fare),
				Availability: availability,
			})
		}
		if len(classes) == 0 {
			continue
		}

		schedule := make([]stationJSON, 0, len(profile.Stops))
		for _, stop := range profile.Stops {
			schedule = append(schedule, stationJSON{Code: stop.Code, Name: stop.Name, Time: stop.Time, DayOffset: stop.DayOffset})
		}

		isSpecial, specialReason := specialStatus(profile)
		var reliability *reliabilitySummary
		if record, exists := g.reliability[profile.Number]; exists {
			record := record
			reliability = &record
		}
		seats := 0
		for _, class := range classes {
			for _, sourceClass := range profile.Classes {
				if strings.EqualFold(class.Code, sourceClass.Code) {
					for _, coach := range sourceClass.Coaches {
						seats += coach.Berths
					}
				}
			}
		}
		planned := 0
		if g.plans != nil {
			dateStr := search.date.Format("2006-01-02")
			for _, class := range classes {
				if count, err := g.plans.Count(r.Context(), profile.Number, class.Code, dateStr); err == nil {
					planned += count
				}
			}
		}
		results = append(results, trainJSON{
			ID:               profile.Number,
			Number:           profile.Number,
			Name:             strings.ToUpper(profile.Name),
			From:             strings.ToUpper(fromStop.Name),
			To:               strings.ToUpper(toStop.Name),
			Departure:        fromStop.Time,
			Arrival:          toStop.Time,
			Duration:         formatDuration(fromStop, toStop),
			RunsOn:           profile.RunsOn,
			Zone:             profile.Zone,
			DistanceKM:       profile.DistanceKM,
			Category:         profile.Category,
			FromCode:         fromStop.Code,
			ToCode:           toStop.Code,
			BoardingStation:  fromStop.Name,
			AlightingStation: toStop.Name,
			DurationMin:      durationMinutes(fromStop, toStop),
			IsSpecial:        isSpecial,
			SpecialReason:    specialReason,
			Reliability:      reliability,
			Demand:           demandJSON{Planned: planned, Seats: seats},
			Illustrative:     true,
			Classes:          classes,
			Schedule:         schedule,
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

	sortTrainResults(results, search.sort)
	if len(results) > search.limit {
		results = results[:search.limit]
	}
	writeJSON(w, http.StatusOK, trainsResponse{Trains: results, GeneratedAt: g.now().UnixMilli()})
}

// provisionalDay computes the AVL/WL state for a non-base day before the
// frozen override pass runs.
func (g *Gateway) provisionalDay(profile inventory.TrainProfile, class inventory.Class, day time.Time, fromCode, toCode string) dayJSON {
	dateStr := day.Format("2006-01-02")

	free := 0
	if shard, err := g.registry.ShardFor(profile.Number, class.Code, day); err == nil {
		feed := shard.Feed()
		free = feed.Availability[routeKey(fromCode, toCode)]
		// A displayed AVL count can never promise more seats than this
		// journey's boarding origin can still book: computeOriginBudgets'
		// per-origin fairness split (booking package) can exhaust well
		// before the shard's raw physical availability does. Clamping here
		// keeps /api/trains truthful for the one origin/destination pair it
		// actually renders, without touching the fairness mechanism itself.
		if budget, ok := shard.OriginBudget(fromCode); ok && budget < free {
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

func (g *Gateway) parseTrainSearch(r *http.Request) (trainSearch, error) {
	query := r.URL.Query()
	search := trainSearch{from: strings.TrimSpace(query.Get("from")), to: strings.TrimSpace(query.Get("to")), date: g.resolveBaseDate(r), days: 7, limit: 8, sort: strings.ToLower(strings.TrimSpace(query.Get("sort"))), departAfter: -1, departBefore: -1}
	if raw := strings.TrimSpace(query.Get("days")); raw != "" {
		value, err := strconv.Atoi(raw)
		if err != nil || (value != 1 && value != 7) {
			return trainSearch{}, fmt.Errorf("days")
		}
		search.days = value
	}
	if raw := strings.TrimSpace(query.Get("limit")); raw != "" {
		value, err := strconv.Atoi(raw)
		if err != nil || value < 1 || value > 50 {
			return trainSearch{}, fmt.Errorf("limit")
		}
		search.limit = value
	}
	if raw := strings.TrimSpace(query.Get("date")); raw != "" {
		value, err := time.ParseInLocation("2006-01-02", raw, g.location)
		if err != nil {
			return trainSearch{}, err
		}
		search.date = value
	}
	for key, destination := range map[string]*int{"departAfter": &search.departAfter, "departBefore": &search.departBefore} {
		if raw := strings.TrimSpace(query.Get(key)); raw != "" {
			value, err := parseClockMinutes(raw)
			if err != nil {
				return trainSearch{}, err
			}
			*destination = value
		}
	}
	if search.departAfter >= 0 && search.departBefore >= 0 && search.departAfter > search.departBefore {
		return trainSearch{}, fmt.Errorf("time range")
	}
	search.classCode = strings.ToUpper(strings.TrimSpace(query.Get("classCode")))
	if quota := strings.ToUpper(strings.TrimSpace(query.Get("quota"))); quota != "" && quota != "TQ" && quota != "TATKAL" {
		return trainSearch{}, fmt.Errorf("quota")
	}
	if search.sort != "" && search.sort != "best" && search.sort != "earliest" && search.sort != "cheapest" && search.sort != "price" {
		return trainSearch{}, fmt.Errorf("sort")
	}
	return search, nil
}

func (g *Gateway) resolveJourney(profile inventory.TrainProfile, fromQuery, toQuery string) (int, int, bool) {
	from, err := profile.StopIndex(profile.FromCode)
	if err != nil {
		return 0, 0, false
	}
	to, err := profile.StopIndex(profile.ToCode)
	if err != nil {
		return 0, 0, false
	}
	fromMatches := g.matchStops(profile, fromQuery)
	toMatches := g.matchStops(profile, toQuery)
	if fromQuery != "" && len(fromMatches) == 0 || toQuery != "" && len(toMatches) == 0 {
		return 0, 0, false
	}
	if fromQuery == "" {
		fromMatches = []int{from}
	}
	if toQuery == "" {
		toMatches = []int{to}
	}
	for _, from = range fromMatches {
		for _, to = range toMatches {
			if from < to {
				return from, to, true
			}
		}
	}
	return 0, 0, false
}

func (g *Gateway) matchStops(profile inventory.TrainProfile, query string) []int {
	codes := g.stations.resolve(query)
	matched := make([]int, 0)
	for i, stop := range profile.Stops {
		_, known := codes[strings.ToUpper(stop.Code)]
		if known || matchesStation(normalizeSearch(query), stop) {
			matched = append(matched, i)
		}
	}
	return matched
}

func runsOn(days []int, date time.Time) bool {
	for _, day := range days {
		if day == int(date.Weekday()) {
			return true
		}
	}
	return false
}

func durationMinutes(from, to inventory.Stop) int {
	a, ae := parseClockMinutes(from.Time)
	b, be := parseClockMinutes(to.Time)
	if ae != nil || be != nil {
		return 0
	}
	return (to.DayOffset-from.DayOffset)*1440 + b - a
}

func tatkalCharge(code string, fare int) int {
	code = strings.ToUpper(strings.TrimSpace(code))
	min, max, rate := 100, 200, 0.30
	switch code {
	case "2S":
		min, max, rate = 10, 15, .10
	case "CC":
		min, max = 125, 225
	case "3A", "3E":
		min, max = 300, 400
	case "2A", "1A", "EC":
		min, max = 400, 500
	}
	charge := int(float64(fare)*rate + .5)
	if charge < min {
		return min
	}
	if charge > max {
		return max
	}
	return charge
}

func specialStatus(profile inventory.TrainProfile) (bool, string) {
	if profile.Category == "special" || strings.HasPrefix(profile.Number, "0") {
		return true, "number_prefix_0"
	}
	upper := strings.ToUpper(profile.Name)
	for _, token := range []string{"SPL", "SPECIAL", "FESTIVAL", "PUJA"} {
		if strings.Contains(upper, token) {
			return true, "name_token:" + token
		}
	}
	return false, ""
}

func sortTrainResults(results []trainJSON, order string) {
	sort.SliceStable(results, func(i, j int) bool {
		switch order {
		case "earliest":
			a, _ := parseClockMinutes(results[i].Departure)
			b, _ := parseClockMinutes(results[j].Departure)
			return a < b
		case "cheapest", "price":
			return lowestFare(results[i]) < lowestFare(results[j])
		case "best":
			if results[i].Reliability != nil && results[j].Reliability != nil {
				return results[i].Reliability.OnTimePct > results[j].Reliability.OnTimePct
			}
			return results[i].IsSpecial == false && results[j].IsSpecial
		default:
			return false
		}
	})
}
func lowestFare(train trainJSON) int {
	lowest := int(^uint(0) >> 1)
	for _, class := range train.Classes {
		if class.Fare+class.TatkalCharge < lowest {
			lowest = class.Fare + class.TatkalCharge
		}
	}
	return lowest
}

func matchesStation(filter string, stop inventory.Stop) bool {
	name := strings.ToLower(stop.Name)
	code := strings.ToLower(stop.Code)
	return strings.HasPrefix(name, filter) || strings.HasPrefix(code, filter)
}
