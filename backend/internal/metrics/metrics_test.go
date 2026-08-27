package metrics

import (
	"errors"
	"math"
	"testing"
)

type checkerFunc func() error

func (f checkerFunc) CheckInvariants() error { return f() }

func TestSnapshot(t *testing.T) {
	t.Parallel()

	reg := NewRegistry()
	reg.IncRequests(ModeLegacy)
	reg.IncAllocations(ModeLegacy)
	reg.IncTicketsSold(ModeLegacy)
	reg.IncRequests(ModeRevamp)
	reg.IncRejects(ModeRevamp)
	reg.IncPaymentFailures(ModeRevamp)
	reg.IncCompensations(ModeRevamp)
	reg.ObserveOriginStation("NDLS")
	reg.ObserveOriginStation("NDLS")
	reg.ObserveOriginStation("CNB")
	reg.SetReconciliation(true, 3, nil)

	snap := reg.Snapshot()
	if snap.Legacy.Requests != 1 || snap.Legacy.Allocations != 1 || snap.Legacy.TicketsSold != 1 {
		t.Fatalf("unexpected legacy snapshot: %+v", snap.Legacy)
	}
	if snap.Revamp.Requests != 1 || snap.Revamp.Rejects != 1 || snap.Revamp.PaymentFailures != 1 || snap.Revamp.Compensations != 1 {
		t.Fatalf("unexpected revamp snapshot: %+v", snap.Revamp)
	}
	if snap.JainIndex <= 0 || snap.LedgerEntries != 3 || !snap.ReconciliationOK {
		t.Fatalf("unexpected overall snapshot: %+v", snap)
	}
}

func TestSnapshotTracksVerificationRejects(t *testing.T) {
	t.Parallel()

	reg := NewRegistry()
	reg.IncVerificationRejects(ModeRevamp)
	reg.IncVerificationRejects(ModeRevamp)
	reg.IncVerificationRejects(ModeLegacy)

	snap := reg.Snapshot()
	if snap.Revamp.VerificationRejects != 2 {
		t.Fatalf("Revamp.VerificationRejects = %d, want 2", snap.Revamp.VerificationRejects)
	}
	if snap.Legacy.VerificationRejects != 1 {
		t.Fatalf("Legacy.VerificationRejects = %d, want 1", snap.Legacy.VerificationRejects)
	}
	if snap.Overall.VerificationRejects != 3 {
		t.Fatalf("Overall.VerificationRejects = %d, want 3", snap.Overall.VerificationRejects)
	}
}

func TestSnapshotTracksInvariantFailure(t *testing.T) {
	t.Parallel()

	reg := NewRegistry()
	reg.SetInvariantChecker(checkerFunc(func() error { return errors.New("boom") }))
	snap := reg.Snapshot()
	if snap.InvariantOK {
		t.Fatal("InvariantOK = true, want false")
	}
	if snap.Revamp.Oversells != 1 {
		t.Fatalf("Revamp.Oversells = %d, want 1", snap.Revamp.Oversells)
	}
}

func TestJainIndexFromMap(t *testing.T) {
	t.Parallel()

	got := JainIndexFromMap(map[string]int{"A": 10, "B": 10, "C": 10})
	if math.Abs(got-1) > 1e-9 {
		t.Fatalf("JainIndexFromMap(equal) = %.10f, want 1", got)
	}
}
