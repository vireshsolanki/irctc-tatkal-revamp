package inventory

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"tatkal/internal/alloc"
)

type Stop struct {
	Code      string `json:"code"`
	Name      string `json:"name"`
	Sequence  int    `json:"sequence"`
	Time      string `json:"time,omitempty"`       // "HH:mm", 24-hour IST
	DayOffset int    `json:"day_offset,omitempty"` // 1-based, departure day = 1
}

type Coach struct {
	ID     string `json:"id"`
	Berths int    `json:"berths"`
}

type Class struct {
	Code    string  `json:"code"`
	Coaches []Coach `json:"coaches"`
	Label   string  `json:"label,omitempty"`
	Fare    int     `json:"fare,omitempty"` // rupees per passenger
}

type TrainProfile struct {
	Number     string  `json:"number"`
	Name       string  `json:"name"`
	Stops      []Stop  `json:"stops"`
	Classes    []Class `json:"classes"`
	Zone       string  `json:"zone,omitempty"`
	DistanceKM int     `json:"distance_km,omitempty"`
	Category   string  `json:"category,omitempty"`

	// RunsOn uses JS-style weekday numbering: 0 = Sunday ... 6 = Saturday.
	RunsOn []int `json:"runs_on,omitempty"`
	// FromCode/ToCode are the journey terminals surfaced to the frontend —
	// they may be interior to the physical schedule (the train can run
	// further in either direction than the ticketed journey).
	FromCode string `json:"from_code,omitempty"`
	ToCode   string `json:"to_code,omitempty"`
}

// classLabelFallback covers the common Indian Railways class codes when a
// seed does not carry an explicit per-class Label.
var classLabelFallback = map[string]string{
	"SL": "Sleeper",
	"3A": "AC 3-Tier",
	"2A": "AC 2-Tier",
	"CC": "AC Chair Car",
	"2S": "Second Sitting",
}

// Enriched reports whether this profile carries every field the frontend
// contract needs: per-stop time/day_offset, per-class fare, a running-days
// mask, and resolvable journey terminals. Older seeds (no new fields) return
// false and are excluded from /api/trains.
func (t TrainProfile) Enriched() bool {
	if len(t.Stops) == 0 || len(t.Classes) == 0 {
		return false
	}
	for _, stop := range t.Stops {
		if strings.TrimSpace(stop.Time) == "" || stop.DayOffset <= 0 {
			return false
		}
	}
	for _, class := range t.Classes {
		if class.Fare <= 0 {
			return false
		}
	}
	if len(t.RunsOn) == 0 {
		return false
	}
	if strings.TrimSpace(t.FromCode) == "" || strings.TrimSpace(t.ToCode) == "" {
		return false
	}
	fromIdx, err := t.StopIndex(t.FromCode)
	if err != nil {
		return false
	}
	toIdx, err := t.StopIndex(t.ToCode)
	if err != nil {
		return false
	}
	return fromIdx < toIdx
}

// CoachFor walks a class's coach list in declared order and resolves a
// 0-based flat berth index to its coach id and 1-based seat number within
// that coach.
func (t TrainProfile) CoachFor(classCode string, berth int) (string, int, error) {
	normalized := normalizeCode(classCode)
	if berth < 0 {
		return "", 0, fmt.Errorf("inventory: berth %d is negative", berth)
	}
	for _, class := range t.Classes {
		if normalizeCode(class.Code) != normalized {
			continue
		}
		offset := berth
		for _, coach := range class.Coaches {
			if offset < coach.Berths {
				return coach.ID, offset + 1, nil
			}
			offset -= coach.Berths
		}
		return "", 0, fmt.Errorf("inventory: berth %d out of range for class %s on train %s", berth, normalized, t.Number)
	}
	return "", 0, fmt.Errorf("inventory: class %s not found on train %s", normalized, t.Number)
}

// ClassLabel resolves a display label for a class code: a per-class Label
// override on this profile wins, otherwise the common fallback table,
// otherwise the normalized code itself.
func (t TrainProfile) ClassLabel(code string) string {
	normalized := normalizeCode(code)
	for _, class := range t.Classes {
		if normalizeCode(class.Code) == normalized && strings.TrimSpace(class.Label) != "" {
			return class.Label
		}
	}
	if label, ok := classLabelFallback[normalized]; ok {
		return label
	}
	return normalized
}

func LoadDir(dir string) ([]TrainProfile, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("read seed dir %q: %w", dir, err)
	}

	var files []string
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != ".json" {
			continue
		}
		files = append(files, filepath.Join(dir, entry.Name()))
	}
	sort.Strings(files)

	trains := make([]TrainProfile, 0, len(files))
	for _, file := range files {
		train, err := LoadFile(file)
		if err != nil {
			return nil, err
		}
		trains = append(trains, train)
	}
	if len(trains) == 0 {
		return nil, fmt.Errorf("no seed train files found in %q", dir)
	}

	return trains, nil
}

func LoadFile(path string) (TrainProfile, error) {
	var train TrainProfile

	raw, err := os.ReadFile(path)
	if err != nil {
		return train, fmt.Errorf("read train profile %q: %w", path, err)
	}
	if err := json.Unmarshal(raw, &train); err != nil {
		return train, fmt.Errorf("decode train profile %q: %w", path, err)
	}
	if err := train.Validate(); err != nil {
		return train, fmt.Errorf("validate train profile %q: %w", path, err)
	}

	return train, nil
}

func (t TrainProfile) Validate() error {
	if strings.TrimSpace(t.Number) == "" {
		return fmt.Errorf("train number is required")
	}
	if strings.TrimSpace(t.Name) == "" {
		return fmt.Errorf("train name is required")
	}
	if len(t.Stops) < 2 {
		return fmt.Errorf("at least two stops are required")
	}
	if len(t.Stops) > 65 {
		return fmt.Errorf("stop count %d exceeds 65, which would overflow the 64-leg bitmap", len(t.Stops))
	}
	if len(t.Classes) == 0 {
		return fmt.Errorf("at least one class is required")
	}

	stopCodes := make(map[string]struct{}, len(t.Stops))
	lastSequence := -1
	for i, stop := range t.Stops {
		code := normalizeCode(stop.Code)
		if code == "" {
			return fmt.Errorf("stop %d has empty code", i)
		}
		if stop.Sequence <= lastSequence {
			return fmt.Errorf("stop %s sequence %d is not strictly increasing", code, stop.Sequence)
		}
		if _, exists := stopCodes[code]; exists {
			return fmt.Errorf("duplicate stop code %s", code)
		}
		stopCodes[code] = struct{}{}
		lastSequence = stop.Sequence
	}

	classCodes := make(map[string]struct{}, len(t.Classes))
	for _, class := range t.Classes {
		classCode := normalizeCode(class.Code)
		if classCode == "" {
			return fmt.Errorf("class code is required")
		}
		if _, exists := classCodes[classCode]; exists {
			return fmt.Errorf("duplicate class code %s", classCode)
		}
		classCodes[classCode] = struct{}{}
		if len(class.Coaches) == 0 {
			return fmt.Errorf("class %s must declare at least one coach", classCode)
		}

		coachIDs := make(map[string]struct{}, len(class.Coaches))
		for _, coach := range class.Coaches {
			coachID := strings.TrimSpace(coach.ID)
			if coachID == "" {
				return fmt.Errorf("class %s has a coach with empty id", classCode)
			}
			if coach.Berths <= 0 {
				return fmt.Errorf("class %s coach %s must have positive berths", classCode, coachID)
			}
			if _, exists := coachIDs[coachID]; exists {
				return fmt.Errorf("class %s has duplicate coach id %s", classCode, coachID)
			}
			coachIDs[coachID] = struct{}{}
		}
		if class.Fare < 0 {
			return fmt.Errorf("class %s fare %d must be positive when present", classCode, class.Fare)
		}
	}

	if err := t.validateSchedule(); err != nil {
		return err
	}
	if err := t.validateRunsOn(); err != nil {
		return err
	}
	if err := t.validateTerminals(); err != nil {
		return err
	}

	return nil
}

// validateSchedule is conditional: seeds with no time/day_offset data at all
// (the original three) stay green. Once any stop carries either field, every
// stop must, day_offset must be >=1 and non-decreasing, and the (day_offset,
// time) pair must be strictly increasing stop-to-stop.
func (t TrainProfile) validateSchedule() error {
	enriched := false
	for _, stop := range t.Stops {
		if strings.TrimSpace(stop.Time) != "" || stop.DayOffset != 0 {
			enriched = true
			break
		}
	}
	if !enriched {
		return nil
	}

	lastDayOffset := 0
	lastKey := -1
	for _, stop := range t.Stops {
		code := normalizeCode(stop.Code)
		if strings.TrimSpace(stop.Time) == "" || stop.DayOffset == 0 {
			return fmt.Errorf("stop %s must have both time and day_offset set once any stop does", code)
		}
		if stop.DayOffset < 1 {
			return fmt.Errorf("stop %s day_offset %d must be >= 1", code, stop.DayOffset)
		}
		if stop.DayOffset < lastDayOffset {
			return fmt.Errorf("stop %s day_offset %d is not non-decreasing", code, stop.DayOffset)
		}
		minutes, err := parseHHMM(stop.Time)
		if err != nil {
			return fmt.Errorf("stop %s has invalid time %q: %w", code, stop.Time, err)
		}
		key := stop.DayOffset*24*60 + minutes
		if key <= lastKey {
			return fmt.Errorf("stop %s (day %d, %s) is not strictly after the previous stop", code, stop.DayOffset, stop.Time)
		}
		lastDayOffset = stop.DayOffset
		lastKey = key
	}
	return nil
}

func (t TrainProfile) validateRunsOn() error {
	if len(t.RunsOn) == 0 {
		return nil
	}
	seen := make(map[int]struct{}, len(t.RunsOn))
	for _, day := range t.RunsOn {
		if day < 0 || day > 6 {
			return fmt.Errorf("runs_on value %d is out of range [0,6]", day)
		}
		if _, exists := seen[day]; exists {
			return fmt.Errorf("runs_on has duplicate day %d", day)
		}
		seen[day] = struct{}{}
	}
	return nil
}

func (t TrainProfile) validateTerminals() error {
	if t.FromCode == "" && t.ToCode == "" {
		return nil
	}
	if t.FromCode == "" || t.ToCode == "" {
		return fmt.Errorf("from_code and to_code must both be present together")
	}
	fromIdx, err := t.StopIndex(t.FromCode)
	if err != nil {
		return fmt.Errorf("from_code %s: %w", t.FromCode, err)
	}
	toIdx, err := t.StopIndex(t.ToCode)
	if err != nil {
		return fmt.Errorf("to_code %s: %w", t.ToCode, err)
	}
	if fromIdx >= toIdx {
		return fmt.Errorf("from_code %s must resolve strictly before to_code %s", t.FromCode, t.ToCode)
	}
	return nil
}

func parseHHMM(value string) (int, error) {
	parsed, err := time.Parse("15:04", value)
	if err != nil {
		return 0, err
	}
	return parsed.Hour()*60 + parsed.Minute(), nil
}

func (t TrainProfile) Legs() int {
	return len(t.Stops) - 1
}

func (t TrainProfile) StopIndex(code string) (int, error) {
	normalized := normalizeCode(code)
	for idx, stop := range t.Stops {
		if normalizeCode(stop.Code) == normalized {
			return idx, nil
		}
	}
	return -1, fmt.Errorf("stop %s not found on train %s", normalized, t.Number)
}

func (t TrainProfile) Mask(originCode, destinationCode string) (uint64, error) {
	origin, err := t.StopIndex(originCode)
	if err != nil {
		return 0, err
	}
	destination, err := t.StopIndex(destinationCode)
	if err != nil {
		return 0, err
	}
	if origin >= destination {
		return 0, fmt.Errorf("invalid journey %s -> %s on train %s", originCode, destinationCode, t.Number)
	}

	return alloc.Mask(origin, destination), nil
}

func (t TrainProfile) BerthCount(classCode string) (int, error) {
	normalized := normalizeCode(classCode)
	for _, class := range t.Classes {
		if normalizeCode(class.Code) != normalized {
			continue
		}

		total := 0
		for _, coach := range class.Coaches {
			total += coach.Berths
		}
		return total, nil
	}
	return 0, fmt.Errorf("class %s not found on train %s", normalized, t.Number)
}

func (t TrainProfile) Inventory(classCode string) (*alloc.Inventory, error) {
	berths, err := t.BerthCount(classCode)
	if err != nil {
		return nil, err
	}
	return alloc.NewInventory(berths, t.Legs()), nil
}

func normalizeCode(code string) string {
	return strings.ToUpper(strings.TrimSpace(code))
}
