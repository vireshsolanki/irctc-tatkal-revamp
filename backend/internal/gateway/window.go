package gateway

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"tatkal/internal/inventory"
)

const (
	windowSourceRule = "timetable-rule"
	windowSourceFeed = "railway-feed"
)

type windowResponse struct {
	TrainID     string `json:"trainId"`
	ClassCode   string `json:"classCode"`
	Date        string `json:"date"`
	BookingDate string `json:"bookingDate"`
	OpensAt     int64  `json:"opensAt"`
	ClosesAt    int64  `json:"closesAt"`
	State       string `json:"state"`
	Source      string `json:"source"`
	Rule        string `json:"rule"`
}

type windowPlanner struct {
	location  *time.Location
	overrides map[string]windowResponse
}

type windowOverrideFile struct {
	Windows []windowFeedEntry `json:"windows"`
}

type windowFeedEntry struct {
	TrainID     string `json:"trainId"`
	ClassCode   string `json:"classCode"`
	Date        string `json:"date"`
	BookingDate string `json:"bookingDate"`
	OpensAt     string `json:"opensAt"`
	ClosesAt    string `json:"closesAt"`
	Source      string `json:"source"`
	Rule        string `json:"rule"`
}

func loadWindowPlanner(location *time.Location, path string) (*windowPlanner, error) {
	planner := &windowPlanner{
		location:  location,
		overrides: make(map[string]windowResponse),
	}
	path = strings.TrimSpace(path)
	if path == "" {
		return planner, nil
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return planner, nil
		}
		return nil, fmt.Errorf("gateway: read Tatkal window feed: %w", err)
	}
	var payload windowOverrideFile
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, fmt.Errorf("gateway: decode Tatkal window feed: %w", err)
	}
	for _, item := range payload.Windows {
		item.TrainID = strings.TrimSpace(item.TrainID)
		item.ClassCode = strings.ToUpper(strings.TrimSpace(item.ClassCode))
		item.Date = strings.TrimSpace(item.Date)
		if item.TrainID == "" || item.Date == "" || item.OpensAt == "" || item.ClosesAt == "" {
			continue
		}
		opensAt, err := parseFlexibleTime(item.OpensAt, location)
		if err != nil {
			continue
		}
		closesAt, err := parseFlexibleTime(item.ClosesAt, location)
		if err != nil {
			continue
		}
		if item.Source == "" {
			item.Source = windowSourceFeed
		}
		if item.Rule == "" {
			item.Rule = "Imported from the upstream railway booking-window feed."
		}
		bookingDate := item.BookingDate
		if bookingDate == "" {
			bookingDate = opensAt.In(location).Format("2006-01-02")
		}
		planner.overrides[planner.key(item.TrainID, item.ClassCode, item.Date)] = windowResponse{
			TrainID:     item.TrainID,
			ClassCode:   item.ClassCode,
			Date:        item.Date,
			BookingDate: bookingDate,
			OpensAt:     opensAt.UnixMilli(),
			ClosesAt:    closesAt.UnixMilli(),
			Source:      item.Source,
			Rule:        item.Rule,
		}
	}
	return planner, nil
}

func (p *windowPlanner) key(trainID, classCode, date string) string {
	return strings.ToUpper(strings.TrimSpace(trainID)) + "|" + strings.ToUpper(strings.TrimSpace(classCode)) + "|" + strings.TrimSpace(date)
}

func (g *Gateway) resolveWindow(profile inventory.TrainProfile, classCode string, journeyDate time.Time) windowResponse {
	frozen := false
	if shard, err := g.registry.ShardFor(profile.Number, classCode, journeyDate); err == nil {
		for _, summary := range g.registry.Summaries() {
			if summary.Key == shard.Key {
				frozen = summary.Frozen
				break
			}
		}
	}
	window := g.windows.window(profile, classCode, journeyDate, g.now(), frozen)
	if g.demoMode && !frozen {
		window.State = "open"
		window.Rule = "Hackathon demo mode keeps this booking flow available for testing."
	}
	return window
}

func (p *windowPlanner) window(profile inventory.TrainProfile, classCode string, journeyDate, now time.Time, frozen bool) windowResponse {
	date := journeyDate.In(p.location).Format("2006-01-02")
	classCode = strings.ToUpper(strings.TrimSpace(classCode))
	if override, ok := p.overrides[p.key(profile.Number, classCode, date)]; ok {
		override.State = windowState(now, time.UnixMilli(override.OpensAt).In(p.location), time.UnixMilli(override.ClosesAt).In(p.location), frozen)
		return override
	}
	openAt, closeAt := derivedWindow(profile, journeyDate.In(p.location), p.location)
	return windowResponse{
		TrainID:     profile.Number,
		ClassCode:   classCode,
		Date:        date,
		BookingDate: openAt.Format("2006-01-02"),
		OpensAt:     openAt.UnixMilli(),
		ClosesAt:    closeAt.UnixMilli(),
		State:       windowState(now, openAt, closeAt, frozen),
		Source:      windowSourceRule,
		Rule:        "Tatkal opens at 10:00 IST one calendar day before departure from the boarding origin.",
	}
}

func derivedWindow(profile inventory.TrainProfile, journeyDate time.Time, location *time.Location) (time.Time, time.Time) {
	openAt := time.Date(journeyDate.Year(), journeyDate.Month(), journeyDate.Day()-1, 10, 0, 0, 0, location)
	closeAt := time.Date(journeyDate.Year(), journeyDate.Month(), journeyDate.Day(), 23, 59, 59, 0, location)
	if idx, err := profile.StopIndex(profile.FromCode); err == nil {
		parts := strings.Split(profile.Stops[idx].Time, ":")
		if len(parts) == 2 {
			hour, minute := 23, 59
			fmt.Sscanf(parts[0], "%d", &hour)
			fmt.Sscanf(parts[1], "%d", &minute)
			closeAt = time.Date(journeyDate.Year(), journeyDate.Month(), journeyDate.Day(), hour, minute, 0, 0, location)
		}
	}
	return openAt, closeAt
}

func windowState(now, openAt, closeAt time.Time, frozen bool) string {
	if frozen {
		return "closed"
	}
	if now.Before(openAt) {
		return "upcoming"
	}
	if !now.Before(closeAt) {
		return "closed"
	}
	return "open"
}

func (g *Gateway) handleWindow(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	query := r.URL.Query()
	trainID := strings.TrimSpace(query.Get("trainId"))
	classCode := strings.ToUpper(strings.TrimSpace(query.Get("classCode")))
	date := strings.TrimSpace(query.Get("date"))
	if trainID == "" || classCode == "" || date == "" {
		writeEnvelope(w, http.StatusBadRequest, "Tatkal window details are incomplete.", "Pick a train, class, and date from the results list.")
		return
	}
	profile, ok := g.byNumber[trainID]
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This train could not be found.", "Pick a train from the results list.")
		return
	}
	if _, ok := findClass(profile, classCode); !ok {
		writeEnvelope(w, http.StatusBadRequest, "This class could not be found.", "Pick a class from the results list.")
		return
	}
	journeyDate, err := time.ParseInLocation("2006-01-02", date, g.location)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This date could not be read.", "Pick a date from the results list.")
		return
	}

	writeJSON(w, http.StatusOK, g.resolveWindow(profile, classCode, journeyDate))
}
