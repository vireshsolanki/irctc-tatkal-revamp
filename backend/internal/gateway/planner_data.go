package gateway

import (
	"encoding/json"
	"fmt"
	"os"
	"sort"
	"strings"

	"tatkal/internal/inventory"
)

type stationResult struct {
	Code    string   `json:"code"`
	Name    string   `json:"name"`
	NameHi  string   `json:"nameHi,omitempty"`
	NameGu  string   `json:"nameGu,omitempty"`
	City    string   `json:"city,omitempty"`
	Aliases []string `json:"aliases"`
}

type stationFile struct {
	Stations []stationResult     `json:"stations"`
	Cities   map[string][]string `json:"cities"`
}

type stationCatalog struct {
	byCode map[string]stationResult
	cities map[string][]string
}

func loadStationCatalog(path string, trains []inventory.TrainProfile) (*stationCatalog, error) {
	catalog := &stationCatalog{byCode: make(map[string]stationResult), cities: make(map[string][]string)}
	for _, train := range trains {
		for _, stop := range train.Stops {
			catalog.add(stationResult{Code: stop.Code, Name: stop.Name, Aliases: []string{stop.Code, stop.Name}})
		}
	}
	if strings.TrimSpace(path) == "" {
		return catalog, nil
	}
	raw, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return catalog, nil // keeps legacy seeds and callers bootable.
	}
	if err != nil {
		return nil, fmt.Errorf("gateway: read station aliases: %w", err)
	}
	var file stationFile
	if err := json.Unmarshal(raw, &file); err != nil {
		return nil, fmt.Errorf("gateway: decode station aliases: %w", err)
	}
	for _, station := range file.Stations {
		catalog.add(station)
	}
	for city, codes := range file.Cities {
		catalog.cities[normalizeSearch(city)] = uniqueCodes(codes)
	}
	for _, station := range catalog.byCode {
		if station.City == "" {
			continue
		}
		city := normalizeSearch(station.City)
		catalog.cities[city] = appendUnique(catalog.cities[city], station.Code)
	}
	return catalog, nil
}

func (c *stationCatalog) add(station stationResult) {
	station.Code = strings.ToUpper(strings.TrimSpace(station.Code))
	station.Name = strings.TrimSpace(station.Name)
	if station.Code == "" || station.Name == "" {
		return
	}
	previous, exists := c.byCode[station.Code]
	if exists {
		if station.NameHi == "" {
			station.NameHi = previous.NameHi
		}
		if station.NameGu == "" {
			station.NameGu = previous.NameGu
		}
		if station.City == "" {
			station.City = previous.City
		}
		station.Aliases = append(previous.Aliases, station.Aliases...)
	}
	station.Aliases = uniqueStrings(append(station.Aliases, station.Code, station.Name, station.NameHi, station.NameGu))
	c.byCode[station.Code] = station
}

func (c *stationCatalog) search(query string, limit int) []stationResult {
	if limit <= 0 {
		limit = 5
	}
	matched := c.resolve(query)
	stations := make([]stationResult, 0, len(matched))
	for code := range matched {
		if station, ok := c.byCode[code]; ok {
			stations = append(stations, station)
		}
	}
	sort.Slice(stations, func(i, j int) bool { return stations[i].Code < stations[j].Code })
	if len(stations) > limit {
		stations = stations[:limit]
	}
	return stations
}

func (c *stationCatalog) resolve(query string) map[string]struct{} {
	needle := normalizeSearch(query)
	matched := make(map[string]struct{})
	if needle == "" {
		return matched
	}
	for city, codes := range c.cities {
		if strings.HasPrefix(city, needle) {
			for _, code := range codes {
				matched[strings.ToUpper(code)] = struct{}{}
			}
		}
	}
	for code, station := range c.byCode {
		for _, candidate := range append(station.Aliases, station.Code, station.Name, station.NameHi, station.NameGu) {
			if strings.HasPrefix(normalizeSearch(candidate), needle) {
				matched[code] = struct{}{}
				break
			}
		}
	}
	return matched
}

func normalizeSearch(value string) string { return strings.ToLower(strings.TrimSpace(value)) }

func uniqueStrings(values []string) []string {
	seen, out := make(map[string]struct{}, len(values)), make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		key := normalizeSearch(value)
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, value)
	}
	return out
}

func uniqueCodes(values []string) []string {
	for i := range values {
		values[i] = strings.ToUpper(strings.TrimSpace(values[i]))
	}
	return uniqueStrings(values)
}

func appendUnique(values []string, value string) []string {
	for _, current := range values {
		if strings.EqualFold(current, value) {
			return values
		}
	}
	return append(values, strings.ToUpper(strings.TrimSpace(value)))
}

type reliabilitySummary struct {
	AvgDelayMin int     `json:"avgDelayMin"`
	OnTimePct   float64 `json:"onTimePct"`
}

type reliabilityFile struct {
	TrainNumber    string  `json:"trainNumber"`
	AvgDelayMin    int     `json:"avgDelayMin"`
	OnTimePct30Day float64 `json:"onTimePct30d"`
}

func loadReliability(dir string) (map[string]reliabilitySummary, error) {
	records := make(map[string]reliabilitySummary)
	if strings.TrimSpace(dir) == "" {
		return records, nil
	}
	entries, err := os.ReadDir(dir)
	if os.IsNotExist(err) {
		return records, nil
	}
	if err != nil {
		return nil, fmt.Errorf("gateway: read reliability directory: %w", err)
	}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		raw, err := os.ReadFile(dir + string(os.PathSeparator) + entry.Name())
		if err != nil {
			return nil, fmt.Errorf("gateway: read reliability %s: %w", entry.Name(), err)
		}
		var file reliabilityFile
		if err := json.Unmarshal(raw, &file); err != nil {
			return nil, fmt.Errorf("gateway: decode reliability %s: %w", entry.Name(), err)
		}
		if strings.TrimSpace(file.TrainNumber) != "" {
			records[file.TrainNumber] = reliabilitySummary{AvgDelayMin: file.AvgDelayMin, OnTimePct: file.OnTimePct30Day}
		}
	}
	return records, nil
}
