package reliability

import (
	"math"
	"path/filepath"
	"testing"
)

func TestConfirmationAnchorPoints(t *testing.T) {
	tests := []struct {
		name     string
		input    ConfirmationInput
		assertFn func(t *testing.T, res ConfirmationResult)
	}{
		{
			name: "CLOSED state gives 0 probability",
			input: ConfirmationInput{
				State: "CLOSED",
			},
			assertFn: func(t *testing.T, res ConfirmationResult) {
				if res.Probability != 0.0 {
					t.Fatalf("expected probability 0 for CLOSED, got %v", res.Probability)
				}
				if res.Confidence != "high" {
					t.Fatalf("expected high confidence for CLOSED, got %s", res.Confidence)
				}
			},
		},
		{
			name: "AVL state gives >= 0.96",
			input: ConfirmationInput{
				State: "AVL",
			},
			assertFn: func(t *testing.T, res ConfirmationResult) {
				if res.Probability < 0.96 {
					t.Fatalf("expected probability >= 0.96 for AVL, got %v", res.Probability)
				}
			},
		},
		{
			name: "TQWL-1 ≈ 0.55",
			input: ConfirmationInput{
				State:            "WL",
				WaitlistPosition: 1,
				Quota:            "TQ",
			},
			assertFn: func(t *testing.T, res ConfirmationResult) {
				if math.Abs(res.Probability-0.55) > 0.03 {
					t.Fatalf("expected TQWL-1 ≈ 0.55, got %v", res.Probability)
				}
			},
		},
		{
			name: "TQWL-5 ≈ 0.18",
			input: ConfirmationInput{
				State:            "WL",
				WaitlistPosition: 5,
				Quota:            "TQ",
			},
			assertFn: func(t *testing.T, res ConfirmationResult) {
				if math.Abs(res.Probability-0.18) > 0.03 {
					t.Fatalf("expected TQWL-5 ≈ 0.18, got %v", res.Probability)
				}
			},
		},
		{
			name: "demandFactor lowers WL probability",
			input: ConfirmationInput{
				State:            "WL",
				WaitlistPosition: 1,
				Quota:            "TQ",
				Planned:          100,
				Seats:            50,
			},
			assertFn: func(t *testing.T, res ConfirmationResult) {
				baseline := Confirmation(ConfirmationInput{
					State:            "WL",
					WaitlistPosition: 1,
					Quota:            "TQ",
				})
				if res.Probability >= baseline.Probability {
					t.Fatalf("expected demand to lower probability: got %v vs baseline %v", res.Probability, baseline.Probability)
				}
				df, ok := res.Basis["demandFactor"].(float64)
				if !ok || df >= 1.0 {
					t.Fatalf("expected demandFactor < 1.0 in basis, got %v", res.Basis["demandFactor"])
				}
			},
		},
		{
			name: "special train lowers WL probability",
			input: ConfirmationInput{
				State:            "WL",
				WaitlistPosition: 1,
				Quota:            "TQ",
				IsSpecial:        true,
			},
			assertFn: func(t *testing.T, res ConfirmationResult) {
				baseline := Confirmation(ConfirmationInput{
					State:            "WL",
					WaitlistPosition: 1,
					Quota:            "TQ",
					IsSpecial:        false,
				})
				if res.Probability >= baseline.Probability {
					t.Fatalf("expected isSpecial to lower probability: got %v vs baseline %v", res.Probability, baseline.Probability)
				}
			},
		},
		{
			name: "GNWL-1 has high clearing odds (85-95%)",
			input: ConfirmationInput{
				State:            "WL",
				WaitlistPosition: 1,
				Quota:            "GN",
			},
			assertFn: func(t *testing.T, res ConfirmationResult) {
				if res.Probability < 0.85 || res.Probability > 0.95 {
					t.Fatalf("expected GNWL-1 to be between 0.85 and 0.95, got %v", res.Probability)
				}
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := Confirmation(tt.input)
			tt.assertFn(t, res)
		})
	}
}

func TestLoadDir(t *testing.T) {
	// Missing dir returns empty map and nil error
	empty, err := LoadDir("non-existent-dir-12345")
	if err != nil {
		t.Fatalf("expected nil error for missing dir, got %v", err)
	}
	if len(empty) != 0 {
		t.Fatalf("expected empty map, got %d entries", len(empty))
	}

	// Empty string returns empty map and nil error
	empty2, err := LoadDir("")
	if err != nil {
		t.Fatalf("expected nil error for empty string, got %v", err)
	}
	if len(empty2) != 0 {
		t.Fatalf("expected empty map, got %d entries", len(empty2))
	}

	// Load generated testdata
	records, err := LoadDir(filepath.Join("..", "..", "testdata", "reliability"))
	if err != nil {
		t.Fatalf("failed to load testdata/reliability: %v", err)
	}
	if len(records) != 10 {
		t.Fatalf("expected 10 records, got %d", len(records))
	}

	r12310, ok := records["12310"]
	if !ok {
		t.Fatal("expected record for 12310")
	}
	if r12310.Category != "rajdhani-shatabdi" {
		t.Errorf("expected rajdhani-shatabdi for 12310, got %s", r12310.Category)
	}
	if r12310.IsSpecial {
		t.Errorf("12310 should not be special")
	}
	if r12310.AvgDelayMin <= 0 {
		t.Errorf("expected positive avg delay, got %d", r12310.AvgDelayMin)
	}

	r04202, ok := records["04202"]
	if !ok {
		t.Fatal("expected record for 04202")
	}
	if !r04202.IsSpecial {
		t.Errorf("04202 should be special")
	}
	if r04202.SpecialReason == "" {
		t.Errorf("04202 should have a specialReason")
	}
}
