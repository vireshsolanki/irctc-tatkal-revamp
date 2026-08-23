package wal

import (
	"path/filepath"
	"testing"
	"time"
)

func TestAppendLoadAndSnapshot(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	log, err := Open(dir, "12001|2026-08-24|SL")
	if err != nil {
		t.Fatalf("Open() error = %v", err)
	}

	if err := log.Append(Mutation{Sequence: 1, At: time.Now(), Type: "reserve", Berth: 0, Mask: 3}); err != nil {
		t.Fatalf("Append() error = %v", err)
	}
	if err := log.SaveSnapshot(Snapshot{
		Sequence:  1,
		CreatedAt: time.Now(),
		Occupancy: []uint64{3, 0},
	}); err != nil {
		t.Fatalf("SaveSnapshot() error = %v", err)
	}
	if err := log.Append(Mutation{Sequence: 2, At: time.Now(), Type: "reserve", Berth: 1, Mask: 12}); err != nil {
		t.Fatalf("Append() error = %v", err)
	}

	snapshot, mutations, err := log.Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if snapshot.Sequence != 1 {
		t.Fatalf("snapshot.Sequence = %d, want 1", snapshot.Sequence)
	}
	if len(snapshot.Occupancy) != 2 || snapshot.Occupancy[0] != 3 {
		t.Fatalf("snapshot.Occupancy = %v, want [3 0]", snapshot.Occupancy)
	}
	if len(mutations) != 1 || mutations[0].Sequence != 2 {
		t.Fatalf("mutations = %+v, want only seq 2", mutations)
	}

	if _, err := filepath.Abs(dir); err != nil {
		t.Fatalf("filepath.Abs() error = %v", err)
	}
}
