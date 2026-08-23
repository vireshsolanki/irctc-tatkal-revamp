package fairness

import (
	"math"
	"testing"
)

func TestProgressiveFill(t *testing.T) {
	t.Parallel()

	alloc := ProgressiveFill(2, 2, []Demand{
		{ID: "NDLS", Mask: 0b01, Want: 3},
		{ID: "CNB", Mask: 0b10, Want: 3},
		{ID: "THRU", Mask: 0b11, Want: 3},
	})
	if len(alloc) != 3 {
		t.Fatalf("len(alloc) = %d, want 3", len(alloc))
	}
	if alloc[0].Allocated == 0 || alloc[1].Allocated == 0 {
		t.Fatalf("short-hop allocations too low: %+v", alloc)
	}
}

func TestJainIndex(t *testing.T) {
	t.Parallel()

	if got := JainIndex([]int{10, 10, 10}); math.Abs(got-1) > 1e-9 {
		t.Fatalf("JainIndex(equal) = %.10f, want 1", got)
	}
	if got := JainIndex([]int{10, 0, 0}); got >= 1 {
		t.Fatalf("JainIndex(skewed) = %.10f, want < 1", got)
	}
}
