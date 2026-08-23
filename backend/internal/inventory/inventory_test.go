package inventory

import (
	"path/filepath"
	"testing"
)

func TestLoadDir(t *testing.T) {
	t.Parallel()

	trains, err := LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	if got, want := len(trains), 3; got != want {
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
