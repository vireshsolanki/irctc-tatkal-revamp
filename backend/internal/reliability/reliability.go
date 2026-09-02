// Package reliability provides train reliability records, directory loading,
// and confirmation probability calculations based on historical priors and declared demand.
package reliability

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
)

// SeasonalRisk models weather and holiday operational impact multipliers.
type SeasonalRisk struct {
	FogDecJan      float64 `json:"fogDecJan"`
	MonsoonJunSep  float64 `json:"monsoonJunSep"`
	FestivalOctNov float64 `json:"festivalOctNov"`
}

// WorstSegment identifies a delay-prone leg along the train route.
type WorstSegment struct {
	From   string `json:"from"`
	To     string `json:"to"`
	Reason string `json:"reason"`
}

// Record holds the synthetic 30-day reliability metrics for a single train service.
type Record struct {
	TrainNumber    string        `json:"trainNumber"`
	Category       string        `json:"category"`
	IsSpecial      bool          `json:"isSpecial"`
	SpecialReason  string        `json:"specialReason,omitempty"`
	AvgDelayMin    int           `json:"avgDelayMin"`
	P90DelayMin    int           `json:"p90DelayMin"`
	OnTimePct30Day float64       `json:"onTimePct30d"`
	SeasonalRisk   SeasonalRisk  `json:"seasonalRisk"`
	WorstSegment   *WorstSegment `json:"worstSegment,omitempty"`
	SampleDays     int           `json:"sampleDays"`
	AsOf           string        `json:"asOf"`
	Source         string        `json:"source"`
	Illustrative   bool          `json:"illustrative"`
}

// LoadDir reads all <number>.json reliability records from the given directory.
// If dir is empty or does not exist, it returns an empty map and nil error.
func LoadDir(dir string) (map[string]Record, error) {
	records := make(map[string]Record)
	clean := strings.TrimSpace(dir)
	if clean == "" {
		return records, nil
	}

	entries, err := os.ReadDir(clean)
	if os.IsNotExist(err) {
		return records, nil
	}
	if err != nil {
		return nil, fmt.Errorf("reliability: read directory %q: %w", clean, err)
	}

	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		filePath := filepath.Join(clean, entry.Name())
		raw, err := os.ReadFile(filePath)
		if err != nil {
			return nil, fmt.Errorf("reliability: read file %q: %w", filePath, err)
		}
		var record Record
		if err := json.Unmarshal(raw, &record); err != nil {
			return nil, fmt.Errorf("reliability: decode file %q: %w", filePath, err)
		}
		if record.TrainNumber != "" {
			records[record.TrainNumber] = record
		}
	}
	return records, nil
}

// ConfirmationInput parameterises the confirmation odds model.
type ConfirmationInput struct {
	State            string  // "AVL" | "WL" | "CLOSED"
	WaitlistPosition int
	Quota            string  // "TQ" | "PT" | "GN"
	Planned          int
	Seats            int
	IsSpecial        bool
	OnTimePct        float64
}

// ConfirmationResult represents estimated confirmation probability and its explanation.
type ConfirmationResult struct {
	Probability float64        `json:"probability"`
	Confidence  string         `json:"confidence"`
	Basis       map[string]any `json:"basis"`
}

// Constants chosen to reproduce folk anchors:
// TQWL-1 ≈ 0.55, TQWL-5 ≈ 0.18, AVL >= 0.96, CLOSED = 0.
const (
	baseTQ  = 0.725
	decayTQ = 0.279

	basePT  = 0.750
	decayPT = 0.220

	baseGN  = 0.920
	decayGN = 0.020
)

// Confirmation computes estimated clearing odds for a given booking state.
func Confirmation(in ConfirmationInput) ConfirmationResult {
	state := strings.ToUpper(strings.TrimSpace(in.State))

	if state == "CLOSED" {
		return ConfirmationResult{
			Probability: 0.0,
			Confidence:  "high",
			Basis: map[string]any{
				"state": "CLOSED",
			},
		}
	}

	if state == "AVL" {
		prob := 0.97
		if in.IsSpecial {
			prob = 0.96
		}
		return ConfirmationResult{
			Probability: prob,
			Confidence:  "high",
			Basis: map[string]any{
				"state": "AVL",
				"base":  prob,
			},
		}
	}

	// WL state
	quota := strings.ToUpper(strings.TrimSpace(in.Quota))
	if quota == "" {
		quota = "TQ"
	}

	base := baseTQ
	decay := decayTQ
	switch quota {
	case "PT":
		base = basePT
		decay = decayPT
	case "GN":
		base = baseGN
		decay = decayGN
	}

	pos := in.WaitlistPosition
	if pos <= 0 {
		pos = 1
	}

	specialFactor := 1.0
	if in.IsSpecial {
		specialFactor = 0.85
	}

	// demandFactor = planned / seats lowers WL probability when planned > 0
	demandFactor := 1.0
	if in.Planned > 0 {
		if in.Seats > 0 {
			ratio := float64(in.Planned) / float64(in.Seats)
			demandFactor = 1.0 / (1.0 + 0.35*ratio)
		} else {
			demandFactor = 0.85
		}
	}

	onTimeFactor := 1.0
	if in.OnTimePct > 0 {
		// Centered around 75% punctuality baseline
		onTimeFactor = 0.90 + 0.133*(math.Min(100.0, in.OnTimePct)/100.0)
	}

	prob := base * math.Exp(-decay*float64(pos)) * specialFactor * demandFactor * onTimeFactor
	if prob < 0.01 {
		prob = 0.01
	}
	if prob > 0.98 {
		prob = 0.98
	}
	prob = math.Round(prob*100.0) / 100.0

	confidence := "medium"
	if prob >= 0.70 || prob <= 0.10 {
		confidence = "high"
	} else if prob < 0.30 {
		confidence = "low"
	}

	basis := map[string]any{
		"state":            state,
		"quota":            quota,
		"waitlistPosition": pos,
		"base":             base,
		"decay":            decay,
		"specialFactor":    specialFactor,
		"demandFactor":     math.Round(demandFactor*1000.0) / 1000.0,
		"planned":          in.Planned,
		"seats":            in.Seats,
	}
	if in.OnTimePct > 0 {
		basis["onTimePct"] = in.OnTimePct
		basis["onTimeFactor"] = math.Round(onTimeFactor*1000.0) / 1000.0
	}

	return ConfirmationResult{
		Probability: prob,
		Confidence:  confidence,
		Basis:       basis,
	}
}
