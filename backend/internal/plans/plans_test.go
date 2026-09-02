package plans

import (
	"context"
	"encoding/json"
	"path/filepath"
	"regexp"
	"testing"
	"time"
)

func TestPlanJSON(t *testing.T) {
	now := time.UnixMilli(1725321600000)
	p := Plan{
		ID:               "plan_0123456789ab",
		TrainID:          "12310",
		ClassCode:        "3A",
		Date:             "2026-09-04",
		FromCode:         "NDLS",
		ToCode:           "PNBE",
		PassengerIDs:     []string{"pax_1", "pax_2"},
		PaymentMethodID:  "pm_upi",
		FarePerPassenger: 1850,
		FallbackOrder:    []string{"12394"},
		Origin: Origin{
			SessionID: "sess_xyz",
			Language:  "hi",
		},
		UserID:    "user_123",
		Status:    "saved",
		CreatedAt: now,
	}

	data, err := json.Marshal(p)
	if err != nil {
		t.Fatalf("Marshal error: %v", err)
	}

	var m map[string]any
	if err := json.Unmarshal(data, &m); err != nil {
		t.Fatalf("Unmarshal map error: %v", err)
	}

	if m["id"] != "plan_0123456789ab" {
		t.Errorf("expected id plan_0123456789ab, got %v", m["id"])
	}
	if m["trainId"] != "12310" {
		t.Errorf("expected trainId 12310, got %v", m["trainId"])
	}
	if m["classCode"] != "3A" {
		t.Errorf("expected classCode 3A, got %v", m["classCode"])
	}
	if m["date"] != "2026-09-04" {
		t.Errorf("expected date 2026-09-04, got %v", m["date"])
	}
	if m["createdAt"] != float64(1725321600000) {
		t.Errorf("expected createdAt 1725321600000, got %v", m["createdAt"])
	}

	var decoded Plan
	if err := json.Unmarshal(data, &decoded); err != nil {
		t.Fatalf("Unmarshal struct error: %v", err)
	}
	if decoded.CreatedAt.UnixMilli() != now.UnixMilli() {
		t.Errorf("expected roundtrip createdAt %v, got %v", now.UnixMilli(), decoded.CreatedAt.UnixMilli())
	}
	if len(decoded.PassengerIDs) != 2 {
		t.Errorf("expected 2 passengerIds, got %d", len(decoded.PassengerIDs))
	}
}

func TestMemoryStore(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()

	idRegex := regexp.MustCompile(`^plan_[0-9a-f]{12}$`)

	p1 := Plan{
		TrainID:          "12310",
		ClassCode:        "3A",
		Date:             "2026-09-04",
		FromCode:         "NDLS",
		ToCode:           "PNBE",
		PassengerIDs:     []string{"pax_1"},
		PaymentMethodID:  "pm_upi",
		FarePerPassenger: 1850,
	}

	createdPlan, created, err := store.Create(ctx, "user_1", "key_abc", p1)
	if err != nil {
		t.Fatalf("Create failed: %v", err)
	}
	if !created {
		t.Fatal("expected created=true for new plan")
	}
	if !idRegex.MatchString(createdPlan.ID) {
		t.Fatalf("expected ID matching ^plan_[0-9a-f]{12}$, got %q", createdPlan.ID)
	}
	if createdPlan.UserID != "user_1" {
		t.Errorf("expected UserID user_1, got %q", createdPlan.UserID)
	}
	if createdPlan.Status != "saved" {
		t.Errorf("expected Status saved, got %q", createdPlan.Status)
	}

	// Idempotent replay with same userID and key
	replayedPlan, createdAgain, err := store.Create(ctx, "user_1", "key_abc", p1)
	if err != nil {
		t.Fatalf("Replay Create failed: %v", err)
	}
	if createdAgain {
		t.Fatal("expected created=false on replay")
	}
	if replayedPlan.ID != createdPlan.ID {
		t.Fatalf("expected replayed plan ID %s, got %s", createdPlan.ID, replayedPlan.ID)
	}

	// Different idempotency key creates new plan
	secondPlan, created2, err := store.Create(ctx, "user_1", "key_def", p1)
	if err != nil {
		t.Fatalf("Second Create failed: %v", err)
	}
	if !created2 {
		t.Fatal("expected created=true for different key")
	}
	if secondPlan.ID == createdPlan.ID {
		t.Fatal("expected distinct plan ID for different key")
	}

	// Get plan
	got, found, err := store.Get(ctx, createdPlan.ID)
	if err != nil {
		t.Fatalf("Get failed: %v", err)
	}
	if !found {
		t.Fatal("expected plan to be found")
	}
	if got.ID != createdPlan.ID {
		t.Fatalf("got ID %s, expected %s", got.ID, createdPlan.ID)
	}

	// Get non-existent plan
	_, found2, err := store.Get(ctx, "plan_unknown")
	if err != nil {
		t.Fatalf("Get non-existent failed: %v", err)
	}
	if found2 {
		t.Fatal("expected plan_unknown to not be found")
	}

	// Count
	count, err := store.Count(ctx, "12310", "3A", "2026-09-04")
	if err != nil {
		t.Fatalf("Count failed: %v", err)
	}
	if count != 2 {
		t.Fatalf("expected count 2, got %d", count)
	}

	// Count with case-insensitive classCode
	countCI, err := store.Count(ctx, "12310", "3a", "2026-09-04")
	if err != nil {
		t.Fatalf("Count failed: %v", err)
	}
	if countCI != 2 {
		t.Fatalf("expected count 2 for case-insensitive classCode, got %d", countCI)
	}

	// Count with different class
	countOther, err := store.Count(ctx, "12310", "2A", "2026-09-04")
	if err != nil {
		t.Fatalf("Count failed: %v", err)
	}
	if countOther != 0 {
		t.Fatalf("expected count 0 for 2A, got %d", countOther)
	}

	// Count matching all classes
	countAll, err := store.Count(ctx, "12310", "", "2026-09-04")
	if err != nil {
		t.Fatalf("Count failed: %v", err)
	}
	if countAll != 2 {
		t.Fatalf("expected count 2 for all classes, got %d", countAll)
	}
}

func TestFileStoreRoundTrip(t *testing.T) {
	ctx := context.Background()
	tmpDir := t.TempDir()
	filePath := filepath.Join(tmpDir, "plans.json")

	fs1, err := NewFileStore(filePath)
	if err != nil {
		t.Fatalf("NewFileStore error: %v", err)
	}

	p := Plan{
		TrainID:          "12010",
		ClassCode:        "CC",
		Date:             "2026-09-04",
		FromCode:         "ADI",
		ToCode:           "BCT",
		PassengerIDs:     []string{"pax_1", "pax_2"},
		PaymentMethodID:  "pm_card",
		FarePerPassenger: 950,
	}

	plan1, created, err := fs1.Create(ctx, "user_42", "idem_1", p)
	if err != nil {
		t.Fatalf("Create in file store error: %v", err)
	}
	if !created {
		t.Fatal("expected created=true")
	}

	// Reopen file store from the same file
	fs2, err := NewFileStore(filePath)
	if err != nil {
		t.Fatalf("NewFileStore reload error: %v", err)
	}

	loadedPlan, found, err := fs2.Get(ctx, plan1.ID)
	if err != nil {
		t.Fatalf("Get from reloaded file store error: %v", err)
	}
	if !found {
		t.Fatal("expected plan to be found in reloaded file store")
	}
	if loadedPlan.TrainID != "12010" || loadedPlan.ClassCode != "CC" {
		t.Errorf("loaded plan mismatch: %+v", loadedPlan)
	}

	// Idempotency preserved across restart
	replayed, createdReplay, err := fs2.Create(ctx, "user_42", "idem_1", p)
	if err != nil {
		t.Fatalf("Replay in reloaded store error: %v", err)
	}
	if createdReplay {
		t.Fatal("expected created=false on replay in reloaded store")
	}
	if replayed.ID != plan1.ID {
		t.Fatalf("expected replayed ID %s, got %s", plan1.ID, replayed.ID)
	}

	count, err := fs2.Count(ctx, "12010", "CC", "2026-09-04")
	if err != nil {
		t.Fatalf("Count error: %v", err)
	}
	if count != 1 {
		t.Fatalf("expected count 1, got %d", count)
	}
}
