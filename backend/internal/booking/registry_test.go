package booking

import (
	"path/filepath"
	"testing"
	"time"

	"tatkal/internal/alloc"
	"tatkal/internal/inventory"
	"tatkal/internal/store"
)

func TestRegistryFeedAndRecovery(t *testing.T) {
	t.Parallel()

	dataDir := t.TempDir()
	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}
	memStore := store.NewMemoryStore()

	registry, err := NewInventoryRegistry(trains, RegistryOptions{
		DataDir:         dataDir,
		DefaultStrategy: alloc.StrategyBestFit,
		SnapshotEvery:   1,
		Store:           memStore,
	})
	if err != nil {
		t.Fatalf("NewInventoryRegistry() error = %v", err)
	}

	date := time.Date(2026, time.August, 24, 0, 0, 0, 0, time.UTC)
	shard, mask, err := registry.Resolve("12001", "SL", "NDLS", "ALD", date)
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	berth, err := shard.Reserve("NDLS", mask, alloc.StrategyBestFit, 1)
	if err != nil {
		t.Fatalf("Reserve() error = %v", err)
	}
	if berth < 0 {
		t.Fatal("Reserve() returned -1, want berth")
	}

	feed, err := registry.Feed("12001", "SL", date)
	if err != nil {
		t.Fatalf("Feed() error = %v", err)
	}
	if feed.Availability["NDLS:ALD"] <= 0 {
		t.Fatalf("Feed availability missing or invalid: %+v", feed.Availability)
	}

	reloaded, err := NewInventoryRegistry(trains, RegistryOptions{
		DataDir:         dataDir,
		DefaultStrategy: alloc.StrategyBestFit,
		SnapshotEvery:   1,
		Store:           memStore,
	})
	if err != nil {
		t.Fatalf("NewInventoryRegistry(reloaded) error = %v", err)
	}
	reloadedShard, _, err := reloaded.Resolve("12001", "SL", "NDLS", "ALD", date)
	if err != nil {
		t.Fatalf("Resolve(reloaded) error = %v", err)
	}

	if got, want := reloadedShard.Inventory.OccupiedLegs(), shard.Inventory.OccupiedLegs(); got != want {
		t.Fatalf("recovered occupied legs = %d, want %d", got, want)
	}
}
