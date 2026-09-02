package gateway

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"tatkal/internal/inventory"
	"tatkal/internal/reliability"
)

type confirmationResponse struct {
	State            string         `json:"state"`
	WaitlistPosition *int           `json:"waitlistPosition,omitempty"`
	Probability      float64        `json:"probability"`
	Confidence       string         `json:"confidence"`
	Basis            map[string]any `json:"basis"`
}

type demandResponse struct {
	Planned int     `json:"planned"`
	Seats   int     `json:"seats"`
	Ratio   float64 `json:"ratio"`
}

func (g *Gateway) handleTrainReliability(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	number := strings.TrimSpace(r.PathValue("number"))
	if _, ok := g.byNumber[number]; !ok {
		writeEnvelope(w, http.StatusNotFound, "This train could not be found.", "Check the train number and try again.")
		return
	}

	record, ok := g.reliabilityRecords[number]
	if !ok {
		writeEnvelope(w, http.StatusNotFound, "No reliability record for this train.", "Estimates are available for the demo trains only.")
		return
	}

	writeJSON(w, http.StatusOK, record)
}

func (g *Gateway) handleTrainConfirmation(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	number := strings.TrimSpace(r.PathValue("number"))
	profile, ok := g.byNumber[number]
	if !ok {
		writeEnvelope(w, http.StatusNotFound, "This train could not be found.", "Check the train number and try again.")
		return
	}

	dateStr := strings.TrimSpace(r.URL.Query().Get("date"))
	day, err := time.ParseInLocation("2006-01-02", dateStr, g.location)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "Confirmation parameters are invalid.", "Check the date and class, then try again.")
		return
	}

	classCode := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("classCode")))
	if classCode == "" {
		classCode = strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("class")))
	}
	class, ok := findClass(profile, classCode)
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "Confirmation parameters are invalid.", "Check the date and class, then try again.")
		return
	}

	quota := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("quota")))
	if quota == "" || quota == "TATKAL" {
		quota = "TQ"
	}
	if quota != "TQ" && quota != "PT" && quota != "GN" {
		writeEnvelope(w, http.StatusBadRequest, "Confirmation parameters are invalid.", "Check the date and class, then try again.")
		return
	}

	dayJSON := g.provisionalDay(profile, class, day, profile.FromCode, profile.ToCode)
	state := dayJSON.State
	var waitlistPos int
	if strings.HasPrefix(dayJSON.Value, "WL ") {
		_, _ = fmt.Sscanf(dayJSON.Value, "WL %d", &waitlistPos)
	}

	planned := 0
	if g.plans != nil {
		if p, err := g.plans.Count(r.Context(), profile.Number, class.Code, dateStr); err == nil {
			planned = p
		}
	}

	seats := 0
	for _, coach := range class.Coaches {
		seats += coach.Berths
	}

	isSpecial, _ := specialStatus(profile)
	var onTimePct float64
	if rec, ok := g.reliabilityRecords[profile.Number]; ok {
		onTimePct = rec.OnTimePct30Day
		if rec.IsSpecial {
			isSpecial = true
		}
	}

	res := reliability.Confirmation(reliability.ConfirmationInput{
		State:            state,
		WaitlistPosition: waitlistPos,
		Quota:            quota,
		Planned:          planned,
		Seats:            seats,
		IsSpecial:        isSpecial,
		OnTimePct:        onTimePct,
	})

	resp := confirmationResponse{
		State:       state,
		Probability: res.Probability,
		Confidence:  res.Confidence,
		Basis:       res.Basis,
	}
	if waitlistPos > 0 {
		resp.WaitlistPosition = &waitlistPos
	}
	writeJSON(w, http.StatusOK, resp)
}

func (g *Gateway) handleTrainDemand(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	number := strings.TrimSpace(r.PathValue("number"))
	profile, ok := g.byNumber[number]
	if !ok {
		writeEnvelope(w, http.StatusNotFound, "This train could not be found.", "Check the train number and try again.")
		return
	}

	classCode := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("classCode")))
	if classCode == "" {
		classCode = strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("class")))
	}
	dateStr := strings.TrimSpace(r.URL.Query().Get("date"))
	if dateStr != "" {
		if _, err := time.ParseInLocation("2006-01-02", dateStr, g.location); err != nil {
			writeEnvelope(w, http.StatusBadRequest, "Confirmation parameters are invalid.", "Check the date and class, then try again.")
			return
		}
	}

	var selectedClasses []inventory.Class
	if classCode != "" {
		class, ok := findClass(profile, classCode)
		if !ok {
			writeEnvelope(w, http.StatusBadRequest, "Confirmation parameters are invalid.", "Check the date and class, then try again.")
			return
		}
		selectedClasses = append(selectedClasses, class)
	} else {
		selectedClasses = profile.Classes
	}

	seats := 0
	for _, class := range selectedClasses {
		for _, coach := range class.Coaches {
			seats += coach.Berths
		}
	}

	planned := 0
	if g.plans != nil {
		if classCode != "" {
			if p, err := g.plans.Count(r.Context(), profile.Number, classCode, dateStr); err == nil {
				planned = p
			}
		} else {
			for _, class := range selectedClasses {
				if p, err := g.plans.Count(r.Context(), profile.Number, class.Code, dateStr); err == nil {
					planned += p
				}
			}
		}
	}

	ratio := 0.0
	if seats > 0 {
		ratio = float64(planned) / float64(seats)
	}

	writeJSON(w, http.StatusOK, demandResponse{
		Planned: planned,
		Seats:   seats,
		Ratio:   ratio,
	})
}
