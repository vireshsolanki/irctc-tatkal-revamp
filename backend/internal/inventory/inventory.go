package inventory

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"tatkal/internal/alloc"
)

type Stop struct {
	Code     string `json:"code"`
	Name     string `json:"name"`
	Sequence int    `json:"sequence"`
}

type Coach struct {
	ID     string `json:"id"`
	Berths int    `json:"berths"`
}

type Class struct {
	Code    string  `json:"code"`
	Coaches []Coach `json:"coaches"`
}

type TrainProfile struct {
	Number  string  `json:"number"`
	Name    string  `json:"name"`
	Stops   []Stop  `json:"stops"`
	Classes []Class `json:"classes"`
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
	}

	return nil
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
