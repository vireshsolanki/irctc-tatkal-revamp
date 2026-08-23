package verify

import "testing"

func TestCommitAndVerify(t *testing.T) {
	t.Parallel()

	applicants := []string{"u3", "u1", "u2"}
	verification := Draw(applicants, 42)
	if len(verification.Positions) != 3 {
		t.Fatalf("len(verification.Positions) = %d, want 3", len(verification.Positions))
	}

	replayed, ok := Verify(applicants, 42, verification.Commitment.Hash)
	if !ok {
		t.Fatal("Verify() = false, want true")
	}
	if replayed.Commitment.Hash != verification.Commitment.Hash {
		t.Fatalf("hash mismatch: %q vs %q", replayed.Commitment.Hash, verification.Commitment.Hash)
	}
}
