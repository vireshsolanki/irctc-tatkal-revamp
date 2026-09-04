package inventory

import (
	"fmt"
	"path/filepath"
	"testing"
)

func loadSeedTrains(t *testing.T) []TrainProfile {
	t.Helper()
	trains, err := LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	return trains
}

func findSeedTrain(t *testing.T, trains []TrainProfile, number string) TrainProfile {
	t.Helper()
	for _, train := range trains {
		if train.Number == number {
			return train
		}
	}
	t.Fatalf("train %s not found in seed set", number)
	return TrainProfile{}
}

func TestLoadDir(t *testing.T) {
	t.Parallel()

	trains, err := LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	if got, want := len(trains), 6; got != want {
		t.Fatalf("LoadDir() loaded %d trains, want %d", got, want)
	}

	first := trains[0]
	if got, want := first.Legs(), 4; got != want {
		t.Fatalf("Legs() = %d, want %d", got, want)
	}

	mask, err := first.Mask("NDLS", "ALD")
	if err != nil {
		t.Fatalf("Mask() error = %v", err)
	}
	if got, want := mask, uint64(0b0011); got != want {
		t.Fatalf("Mask() = %04b, want %04b", got, want)
	}

	berths, err := first.BerthCount("SL")
	if err != nil {
		t.Fatalf("BerthCount() error = %v", err)
	}
	if got, want := berths, 144; got != want {
		t.Fatalf("BerthCount() = %d, want %d", got, want)
	}
}

func TestLoadPlannerSeed(t *testing.T) {
	t.Parallel()

	trains, err := LoadDir(filepath.Join("..", "..", "testdata", "trains-planner"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	if got, want := len(trains), 10; got != want {
		t.Fatalf("LoadDir() loaded %d trains, want %d", got, want)
	}

	pairs := map[string][2]string{
		"12310": {"NDLS", "RJPB"},
		"12394": {"NDLS", "RJPB"},
		"22406": {"ANVT", "BGP"},
		"04202": {"NDLS", "LKO"}, // documented closest special substitution
		"12902": {"ADI", "BCT"},
		"12010": {"ADI", "BCT"},
		"09562": {"ADI", "BDTS"},
		"12028": {"SBC", "MAS"},
		"12658": {"SBC", "MAS"},
		"12640": {"SBC", "MAS"},
	}
	for _, train := range trains {
		if legs := train.Legs(); !(legs >= 5 && legs <= 63) {
			t.Errorf("train %s Legs() = %d, want between 5 and 63", train.Number, legs)
		}
		if train.Zone == "" || train.DistanceKM <= 0 || train.Category == "" {
			t.Errorf("train %s lost planner metadata: zone=%q distance=%d category=%q", train.Number, train.Zone, train.DistanceKM, train.Category)
		}
		pair, ok := pairs[train.Number]
		if !ok {
			t.Errorf("unexpected planner train %s", train.Number)
			continue
		}
		from, fromErr := train.StopIndex(pair[0])
		to, toErr := train.StopIndex(pair[1])
		if fromErr != nil || toErr != nil || from >= to {
			t.Errorf("train %s demo pair %s:%s is not in order (from=%d, fromErr=%v, to=%d, toErr=%v)", train.Number, pair[0], pair[1], from, fromErr, to, toErr)
		}
	}

	special := findSeedTrain(t, trains, "09562")
	if got, want := len(special.RunsOn), 1; got != want {
		t.Fatalf("09562 runs_on length = %d, want %d (%v)", got, want, special.RunsOn)
	}
	if got, want := special.RunsOn[0], 6; got != want {
		t.Fatalf("09562 runs_on = %d, want %d", got, want)
	}
}

func TestValidate(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		train   TrainProfile
		wantErr bool
	}{
		{
			name: "valid_profile",
			train: TrainProfile{
				Number: "12345",
				Name:   "Test Express",
				Stops: []Stop{
					{Code: "AAA", Sequence: 1},
					{Code: "BBB", Sequence: 2},
				},
				Classes: []Class{
					{Code: "SL", Coaches: []Coach{{ID: "S1", Berths: 72}}},
				},
			},
		},
		{
			name: "duplicate_stop",
			train: TrainProfile{
				Number: "12345",
				Name:   "Test Express",
				Stops: []Stop{
					{Code: "AAA", Sequence: 1},
					{Code: "AAA", Sequence: 2},
				},
				Classes: []Class{
					{Code: "SL", Coaches: []Coach{{ID: "S1", Berths: 72}}},
				},
			},
			wantErr: true,
		},
		{
			name: "duplicate_class",
			train: TrainProfile{
				Number: "12345",
				Name:   "Test Express",
				Stops: []Stop{
					{Code: "AAA", Sequence: 1},
					{Code: "BBB", Sequence: 2},
				},
				Classes: []Class{
					{Code: "SL", Coaches: []Coach{{ID: "S1", Berths: 72}}},
					{Code: "SL", Coaches: []Coach{{ID: "S2", Berths: 72}}},
				},
			},
			wantErr: true,
		},
		{
			name: "too_many_stops",
			train: func() TrainProfile {
				stops := make([]Stop, 66)
				for i := range stops {
					stops[i] = Stop{Code: string(rune('A'+(i%26))) + string(rune('A'+((i/26)%26))) + "X", Sequence: i + 1}
				}
				return TrainProfile{
					Number: "12345",
					Name:   "Test Express",
					Stops:  stops,
					Classes: []Class{
						{Code: "SL", Coaches: []Coach{{ID: "S1", Berths: 72}}},
					},
				}
			}(),
			wantErr: true,
		},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			err := tc.train.Validate()
			if tc.wantErr && err == nil {
				t.Fatal("Validate() error = nil, want error")
			}
			if !tc.wantErr && err != nil {
				t.Fatalf("Validate() error = %v, want nil", err)
			}
		})
	}
}

func enrichedTestTrain() TrainProfile {
	return TrainProfile{
		Number:   "99999",
		Name:     "Enriched Express",
		RunsOn:   []int{0, 1, 2, 3, 4, 5, 6},
		FromCode: "BBB",
		ToCode:   "DDD",
		Stops: []Stop{
			{Code: "AAA", Name: "Alpha", Sequence: 1, Time: "08:00", DayOffset: 1},
			{Code: "BBB", Name: "Bravo", Sequence: 2, Time: "09:00", DayOffset: 1},
			{Code: "CCC", Name: "Charlie", Sequence: 3, Time: "10:00", DayOffset: 1},
			{Code: "DDD", Name: "Delta", Sequence: 4, Time: "11:00", DayOffset: 1},
		},
		Classes: []Class{
			{Code: "SL", Label: "Sleeper", Fare: 500, Coaches: []Coach{{ID: "S1", Berths: 10}}},
		},
	}
}

func TestValidateConditionalEnrichment(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		mutate  func(TrainProfile) TrainProfile
		wantErr bool
	}{
		{
			name:   "good_enriched",
			mutate: func(tp TrainProfile) TrainProfile { return tp },
		},
		{
			name: "missing_time_on_one_stop",
			mutate: func(tp TrainProfile) TrainProfile {
				tp.Stops[1].Time = ""
				return tp
			},
			wantErr: true,
		},
		{
			name: "non_monotone_day_offset",
			mutate: func(tp TrainProfile) TrainProfile {
				tp.Stops[1].DayOffset = 2
				tp.Stops[2].DayOffset = 1
				return tp
			},
			wantErr: true,
		},
		{
			name: "bad_runs_on",
			mutate: func(tp TrainProfile) TrainProfile {
				tp.RunsOn = []int{0, 7}
				return tp
			},
			wantErr: true,
		},
		{
			name: "from_after_to",
			mutate: func(tp TrainProfile) TrainProfile {
				tp.FromCode = "DDD"
				tp.ToCode = "BBB"
				return tp
			},
			wantErr: true,
		},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			train := tc.mutate(enrichedTestTrain())
			err := train.Validate()
			if tc.wantErr && err == nil {
				t.Fatal("Validate() error = nil, want error")
			}
			if !tc.wantErr && err != nil {
				t.Fatalf("Validate() error = %v, want nil", err)
			}
			if !tc.wantErr && !train.Enriched() {
				t.Fatal("Enriched() = false, want true for a fully enriched profile")
			}
		})
	}
}

func TestCoachFor(t *testing.T) {
	t.Parallel()

	train := TrainProfile{
		Number: "88888",
		Name:   "Coach Test Express",
		Stops: []Stop{
			{Code: "AAA", Sequence: 1},
			{Code: "BBB", Sequence: 2},
		},
		Classes: []Class{
			{Code: "SL", Coaches: []Coach{{ID: "S1", Berths: 72}, {ID: "S2", Berths: 72}}},
		},
	}

	tests := []struct {
		name      string
		classCode string
		berth     int
		wantCoach string
		wantSeat  int
		wantErr   bool
	}{
		{name: "first_berth_first_coach", classCode: "SL", berth: 0, wantCoach: "S1", wantSeat: 1},
		{name: "last_berth_first_coach", classCode: "SL", berth: 71, wantCoach: "S1", wantSeat: 72},
		{name: "first_berth_second_coach", classCode: "SL", berth: 72, wantCoach: "S2", wantSeat: 1},
		{name: "last_berth_second_coach", classCode: "SL", berth: 143, wantCoach: "S2", wantSeat: 72},
		{name: "out_of_range", classCode: "SL", berth: 144, wantErr: true},
		{name: "negative_berth", classCode: "SL", berth: -1, wantErr: true},
		{name: "unknown_class", classCode: "3A", berth: 0, wantErr: true},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			coach, seat, err := train.CoachFor(tc.classCode, tc.berth)
			if tc.wantErr {
				if err == nil {
					t.Fatal("CoachFor() error = nil, want error")
				}
				return
			}
			if err != nil {
				t.Fatalf("CoachFor() error = %v", err)
			}
			if coach != tc.wantCoach || seat != tc.wantSeat {
				t.Fatalf("CoachFor(%d) = (%s, %d), want (%s, %d)", tc.berth, coach, seat, tc.wantCoach, tc.wantSeat)
			}
		})
	}
}

func TestScheduleDerivedDuration(t *testing.T) {
	t.Parallel()

	trains := loadSeedTrains(t)
	train := findSeedTrain(t, trains, "20686")

	fromIdx, err := train.StopIndex(train.FromCode)
	if err != nil {
		t.Fatalf("StopIndex(from) error = %v", err)
	}
	toIdx, err := train.StopIndex(train.ToCode)
	if err != nil {
		t.Fatalf("StopIndex(to) error = %v", err)
	}
	from := train.Stops[fromIdx]
	to := train.Stops[toIdx]

	if from.Time != "00:03" || from.DayOffset != 2 {
		t.Fatalf("departure = %s day %d, want 00:03 day 2", from.Time, from.DayOffset)
	}
	if to.Time != "01:38" || to.DayOffset != 3 {
		t.Fatalf("arrival = %s day %d, want 01:38 day 3", to.Time, to.DayOffset)
	}

	fromMinutes, err := parseHHMM(from.Time)
	if err != nil {
		t.Fatalf("parseHHMM(from) error = %v", err)
	}
	toMinutes, err := parseHHMM(to.Time)
	if err != nil {
		t.Fatalf("parseHHMM(to) error = %v", err)
	}
	totalMinutes := (to.DayOffset-from.DayOffset)*24*60 + (toMinutes - fromMinutes)
	duration := fmt.Sprintf("%d:%02d", totalMinutes/60, totalMinutes%60)
	if duration != "25:35" {
		t.Fatalf("duration = %s, want 25:35", duration)
	}
}
