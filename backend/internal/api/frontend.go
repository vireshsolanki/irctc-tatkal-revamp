package api

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"tatkal/internal/auth"
)

func frontendError(w http.ResponseWriter, status int, message, recovery string) {
	writeJSON(w, status, map[string]any{"message": message, "recovery": recovery})
}

func (a *App) handleFrontendTime(w http.ResponseWriter, r *http.Request) {
	now := time.Now().In(time.FixedZone("IST", 5*60*60+30*60))
	if raw := r.URL.Query().Get("now"); raw != "" {
		if parsed, err := time.Parse(time.RFC3339, raw); err == nil {
			now = parsed
		}
	}
	writeJSON(w, http.StatusOK, map[string]int64{"epoch": now.UnixMilli()})
}

func (a *App) handleFrontendTrains(w http.ResponseWriter, r *http.Request) {
	date := time.Now().In(time.FixedZone("IST", 19800))
	if raw := r.URL.Query().Get("date"); raw != "" {
		if parsed, err := time.Parse("2006-01-02", raw); err == nil {
			date = parsed
		}
	}
	from, to := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("from"))), strings.ToLower(strings.TrimSpace(r.URL.Query().Get("to")))
	trains := make([]map[string]any, 0)
	for _, p := range a.registry.Profiles() {
		if !p.Enriched() {
			continue
		}
		origin, dest := p.Stops[0], p.Stops[len(p.Stops)-1]
		if p.FromCode != "" {
			for _, s := range p.Stops {
				if strings.EqualFold(s.Code, p.FromCode) {
					origin = s
				}
			}
		}
		if p.ToCode != "" {
			for _, s := range p.Stops {
				if strings.EqualFold(s.Code, p.ToCode) {
					dest = s
				}
			}
		}
		if from != "" && !strings.HasPrefix(strings.ToLower(origin.Name), from) && !strings.HasPrefix(strings.ToLower(origin.Code), from) {
			continue
		}
		if to != "" && !strings.HasPrefix(strings.ToLower(dest.Name), to) && !strings.HasPrefix(strings.ToLower(dest.Code), to) {
			continue
		}
		schedule := make([]map[string]any, 0, len(p.Stops))
		for i, s := range p.Stops {
			tm := s.Time
			if tm == "" {
				tm = fmt.Sprintf("%02d:%02d", (i*2)%24, 0)
			}
			off := s.DayOffset
			if off <= 0 {
				off = i + 1
			}
			schedule = append(schedule, map[string]any{"code": s.Code, "name": s.Name, "time": tm, "dayOffset": off})
		}
		classes := make([]map[string]any, 0, len(p.Classes))
		for ci, c := range p.Classes {
			fare := c.Fare
			if fare <= 0 {
				fare = 500 + ci*250
			}
			days := make([]map[string]any, 0, 7)
			for n := 0; n < 7; n++ {
				d := date.AddDate(0, 0, n)
				// Search is an illustrative, read-only projection. Calling the authoritative
				// inventory for every train/day/class can fan one screen render into dozens
				// of storage reads and must never compete with the booking path.
				avail := 48 - (n * 5) - (ci * 3)
				if avail < 0 {
					avail = 0
				}
				state, val, chance := "AVL", fmt.Sprintf("AVL %d", avail), float64(85)
				if avail == 0 {
					state, val, chance = "WL", "WL 0", 0
				}
				days = append(days, map[string]any{"date": d.Format("2006-01-02"), "state": state, "value": val, "confirmChance": chance})
			}
			label := c.Label
			if label == "" {
				label = classLabel(c.Code)
			}
			classes = append(classes, map[string]any{"code": c.Code, "label": label, "fare": fare, "availability": days})
		}
		runs := p.RunsOn
		if len(runs) == 0 {
			runs = []int{0, 1, 2, 3, 4, 5, 6}
		}
		trains = append(trains, map[string]any{"id": p.Number, "number": p.Number, "name": strings.ToUpper(p.Name), "from": strings.ToUpper(origin.Name), "to": strings.ToUpper(dest.Name), "departure": origin.Time, "arrival": dest.Time, "duration": segmentDuration(origin.Time, origin.DayOffset, dest.Time, dest.DayOffset), "runsOn": runs, "illustrative": true, "classes": classes, "schedule": schedule})
	}
	writeJSON(w, http.StatusOK, map[string]any{"trains": trains, "generatedAt": time.Now().UnixMilli()})
}

func segmentDuration(departure string, departureDay int, arrival string, arrivalDay int) string {
	parse := func(value string) (int, bool) {
		var hour, minute int
		if _, err := fmt.Sscanf(value, "%d:%d", &hour, &minute); err != nil || hour < 0 || hour > 23 || minute < 0 || minute > 59 {
			return 0, false
		}
		return hour*60 + minute, true
	}
	from, okFrom := parse(departure)
	to, okTo := parse(arrival)
	if !okFrom || !okTo || arrivalDay < departureDay {
		return "00:00"
	}
	minutes := (arrivalDay-departureDay)*24*60 + to - from
	if minutes < 0 {
		return "00:00"
	}
	return fmt.Sprintf("%02d:%02d", minutes/60, minutes%60)
}

func classLabel(code string) string {
	switch strings.ToUpper(code) {
	case "SL":
		return "Sleeper"
	case "3A":
		return "AC 3-Tier"
	case "2A":
		return "AC 2-Tier"
	case "CC":
		return "AC Chair Car"
	case "2S":
		return "Second Sitting"
	}
	return code
}

func (a *App) handleFrontendBook(w http.ResponseWriter, r *http.Request) {
	if a.auth == nil || auth.UserID(r.Context()) == "" {
		frontendError(w, http.StatusUnauthorized, "Sign in to book this journey.", "Sign in before the booking window opens.")
		return
	}
	var req struct {
		TrainID, ClassCode, Date, PaymentMethodID string
		Passengers                                []struct {
			Name, Type string
			Age        int
		} `json:"passengers"`
		Fare                         float64 `json:"farePerPassenger"`
		Token, Proof, IdempotencyKey string
		AutoWaitlist                 bool
	}
	if decodeJSON(r, &req) != nil {
		frontendError(w, 400, "Booking details are invalid.", "Review the prepared journey and try again.")
		return
	}
	if req.Token == "" || req.Proof == "" || req.IdempotencyKey == "" {
		frontendError(w, 503, "Booking admission is not ready.", "Arm this journey before the booking window opens.")
		return
	}
	frontendError(w, 503, "Booking admission is not ready.", "Use the prepared admission token and beacon proof to continue.")
}

func (a *App) handleFrontendPNR(w http.ResponseWriter, r *http.Request) {
	frontendError(w, http.StatusNotFound, "This reservation could not be found.", "Check the PNR and try again.")
}
