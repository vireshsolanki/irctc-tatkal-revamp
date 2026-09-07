package store

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"
)

type MemoryStore struct {
	mu          sync.Mutex
	shards      map[string]*memoryShard
	snapshots   map[string]Snapshot
	idempotency map[string]IdempotencyRecord
	sequences   map[string]int64
	pnrs        map[string]PNRRecord
	ledger      []LedgerEntry
	allowances  map[string]*memoryAllowance
	windows     map[string]*memoryWindow
}

type memoryWindow struct {
	beacon     string
	queueOrder []int
	openedAt   time.Time
}

type memoryAllowance struct {
	remaining int
	expiresAt time.Time
}

type memoryShard struct {
	spec      ShardSpec
	occupancy []uint64
	frozen    bool
	sequence  int64
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{
		shards:      make(map[string]*memoryShard),
		snapshots:   make(map[string]Snapshot),
		idempotency: make(map[string]IdempotencyRecord),
		sequences:   make(map[string]int64),
		pnrs:        make(map[string]PNRRecord),
		allowances:  make(map[string]*memoryAllowance),
		windows:     make(map[string]*memoryWindow),
	}
}

func (s *MemoryStore) EnsureShard(_ context.Context, spec ShardSpec) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.shards[spec.Key]; ok {
		return nil
	}
	s.shards[spec.Key] = &memoryShard{
		spec:      spec,
		occupancy: make([]uint64, spec.Berths),
	}
	return nil
}

func (s *MemoryStore) LoadShard(_ context.Context, spec ShardSpec) (ShardState, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	shard, ok := s.shards[spec.Key]
	if !ok {
		return ShardState{}, fmt.Errorf("store: shard %s not initialised", spec.Key)
	}
	return ShardState{
		Occupancy: slices.Clone(shard.occupancy),
		Frozen:    shard.frozen,
		Sequence:  shard.sequence,
	}, nil
}

func (s *MemoryStore) TryReserve(_ context.Context, req ReserveRequest) (ReserveResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	shard, ok := s.shards[req.ShardKey]
	if !ok {
		return ReserveResult{}, fmt.Errorf("store: shard %s not found", req.ShardKey)
	}
	if req.Berth < 0 || req.Berth >= len(shard.occupancy) {
		return ReserveResult{}, fmt.Errorf("store: berth %d out of range", req.Berth)
	}
	current := shard.occupancy[req.Berth]
	if current != req.ExpectedOccupancy {
		return ReserveResult{Committed: false, Occupancy: current, Sequence: shard.sequence}, nil
	}
	next := current | req.Mask
	if current&req.Mask != 0 {
		return ReserveResult{Committed: false, Occupancy: current, Sequence: shard.sequence}, nil
	}
	shard.occupancy[req.Berth] = next
	shard.sequence++
	return ReserveResult{Committed: true, Occupancy: next, Sequence: shard.sequence}, nil
}

func (s *MemoryStore) Release(_ context.Context, req ReleaseRequest) (ReserveResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	shard, ok := s.shards[req.ShardKey]
	if !ok {
		return ReserveResult{}, fmt.Errorf("store: shard %s not found", req.ShardKey)
	}
	if req.Berth < 0 || req.Berth >= len(shard.occupancy) {
		return ReserveResult{}, fmt.Errorf("store: berth %d out of range", req.Berth)
	}
	current := shard.occupancy[req.Berth]
	if current != req.ExpectedOccupancy {
		return ReserveResult{Committed: false, Occupancy: current, Sequence: shard.sequence}, nil
	}
	if current&req.Mask != req.Mask {
		return ReserveResult{Committed: false, Occupancy: current, Sequence: shard.sequence}, nil
	}
	next := current &^ req.Mask
	shard.occupancy[req.Berth] = next
	shard.sequence++
	return ReserveResult{Committed: true, Occupancy: next, Sequence: shard.sequence}, nil
}

func (s *MemoryStore) Freeze(_ context.Context, shardKey, _ string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	shard, ok := s.shards[shardKey]
	if !ok {
		return fmt.Errorf("store: shard %s not found", shardKey)
	}
	shard.frozen = true
	shard.sequence++
	return nil
}

func (s *MemoryStore) SaveSnapshot(_ context.Context, snapshot Snapshot) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.snapshots[snapshot.ShardKey] = Snapshot{
		ShardKey:  snapshot.ShardKey,
		Sequence:  snapshot.Sequence,
		CreatedAt: snapshot.CreatedAt,
		Occupancy: slices.Clone(snapshot.Occupancy),
		Frozen:    snapshot.Frozen,
	}
	return nil
}

func (s *MemoryStore) LoadSnapshot(_ context.Context, spec ShardSpec) (Snapshot, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	snapshot, ok := s.snapshots[spec.Key]
	if !ok {
		return Snapshot{}, false, nil
	}
	snapshot.Occupancy = slices.Clone(snapshot.Occupancy)
	return snapshot, true, nil
}

func (s *MemoryStore) ClaimIdempotency(_ context.Context, key string, ttl time.Duration, record IdempotencyRecord) (IdempotencyRecord, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	now := time.Now()
	if existing, ok := s.idempotency[key]; ok && existing.ExpiresAt.After(now) {
		return existing, false, nil
	}
	record.Key = key
	record.ExpiresAt = now.Add(ttl)
	record.UpdatedAt = now
	s.idempotency[key] = record
	return record, true, nil
}

func (s *MemoryStore) GetIdempotency(_ context.Context, key string) (IdempotencyRecord, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	record, ok := s.idempotency[key]
	if !ok {
		return IdempotencyRecord{}, false, nil
	}
	if !record.ExpiresAt.IsZero() && !record.ExpiresAt.After(time.Now()) {
		delete(s.idempotency, key)
		return IdempotencyRecord{}, false, nil
	}
	return record, true, nil
}

func (s *MemoryStore) ListIdempotencyByStatus(_ context.Context, status string, limit int) ([]IdempotencyRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	now := time.Now()
	status = strings.TrimSpace(status)
	if limit <= 0 {
		limit = len(s.idempotency)
	}
	out := make([]IdempotencyRecord, 0, min(limit, len(s.idempotency)))
	for key, record := range s.idempotency {
		if !record.ExpiresAt.IsZero() && !record.ExpiresAt.After(now) {
			delete(s.idempotency, key)
			continue
		}
		if record.Status != status {
			continue
		}
		out = append(out, record)
		if len(out) == limit {
			break
		}
	}
	return out, nil
}

func (s *MemoryStore) SaveIdempotency(_ context.Context, record IdempotencyRecord) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	record.UpdatedAt = time.Now()
	s.idempotency[record.Key] = record
	return nil
}

func (s *MemoryStore) DeleteIdempotency(_ context.Context, key string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.idempotency, key)
	return nil
}

func (s *MemoryStore) NextSequence(_ context.Context, name string) (int64, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	name = strings.TrimSpace(name)
	if name == "" {
		return 0, fmt.Errorf("store: sequence name is required")
	}
	s.sequences[name]++
	return s.sequences[name], nil
}

func (s *MemoryStore) SavePNR(_ context.Context, record PNRRecord) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	record.PNR = strings.TrimSpace(record.PNR)
	if record.PNR == "" {
		return fmt.Errorf("store: pnr is required")
	}
	if record.UpdatedAt.IsZero() {
		record.UpdatedAt = time.Now().UTC()
	}
	copyRecord := record
	copyRecord.Payload = slices.Clone(record.Payload)
	s.pnrs[record.PNR] = copyRecord
	return nil
}

func (s *MemoryStore) GetPNR(_ context.Context, pnr string) (PNRRecord, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	record, ok := s.pnrs[strings.TrimSpace(pnr)]
	if !ok {
		return PNRRecord{}, false, nil
	}
	record.Payload = slices.Clone(record.Payload)
	return record, true, nil
}

func (s *MemoryStore) AppendLedger(_ context.Context, entry LedgerEntry) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.ledger = append(s.ledger, entry)
	return nil
}

func (s *MemoryStore) Health(_ context.Context) Health {
	return Health{Ready: true, Warm: true}
}

func (s *MemoryStore) CreateAllowance(_ context.Context, tokenID string, count int, expiresAt time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.allowances[tokenID] = &memoryAllowance{remaining: count, expiresAt: expiresAt}
	return nil
}

func (s *MemoryStore) ConsumeAllowance(_ context.Context, tokenID string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	allowance, ok := s.allowances[tokenID]
	if !ok {
		return false, nil
	}
	if !allowance.expiresAt.IsZero() && !allowance.expiresAt.After(time.Now().UTC()) {
		delete(s.allowances, tokenID)
		return false, nil
	}
	if allowance.remaining <= 0 {
		return false, nil
	}
	allowance.remaining--
	return true, nil
}

func (s *MemoryStore) CreateWindow(_ context.Context, key, beacon string, queueOrder []int, openedAt time.Time) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.windows[key]; ok {
		return false, nil
	}
	s.windows[key] = &memoryWindow{beacon: beacon, queueOrder: slices.Clone(queueOrder), openedAt: openedAt}
	return true, nil
}

func (s *MemoryStore) LoadWindow(_ context.Context, key string) (string, []int, time.Time, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	w, ok := s.windows[key]
	if !ok {
		return "", nil, time.Time{}, false, nil
	}
	return w.beacon, slices.Clone(w.queueOrder), w.openedAt, true, nil
}
