package queue

import "testing"

func TestAssignDeterministicAndUnique(t *testing.T) {
	t.Parallel()

	ids := []string{"u1", "u2", "u3", "u4", "u5"}
	first := Assign(ids, 42)
	second := Assign(ids, 42)
	if len(first) != len(ids) || len(second) != len(ids) {
		t.Fatalf("Assign() length mismatch: got %d and %d, want %d", len(first), len(second), len(ids))
	}

	seen := make(map[string]struct{}, len(ids))
	for i := range first {
		if first[i] != second[i] {
			t.Fatalf("Assign() not deterministic at %d: %+v vs %+v", i, first[i], second[i])
		}
		if _, exists := seen[first[i].ID]; exists {
			t.Fatalf("Assign() duplicate id %q", first[i].ID)
		}
		seen[first[i].ID] = struct{}{}
		if first[i].Position != i+1 {
			t.Fatalf("Assign() position = %d, want %d", first[i].Position, i+1)
		}
	}
}
