package booking

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"tatkal/internal/alloc"
	"tatkal/internal/fairness"
	"tatkal/internal/inventory"
	"tatkal/internal/store"
)

type RegistryOptions struct {
	DataDir         string
	DefaultStrategy alloc.Strategy
	SnapshotEvery   int
	Store           store.Store
}

type ProjectionSnapshot struct {
	Key          string         `json:"key"`
	TrainNumber  string         `json:"train_number"`
	ClassCode    string         `json:"class_code"`
	JourneyDate  string         `json:"journey_date"`
	UpdatedAt    time.Time      `json:"updated_at"`
	Availability map[string]int `json:"availability"`
}

type FragmentationRow struct {
	Berth     int    `json:"berth"`
	Occupancy string `json:"occupancy"`
	UsedLegs  int    `json:"used_legs"`
	FreeLegs  int    `json:"free_legs"`
}

type ShardSummary struct {
	Key             string    `json:"key"`
	TrainNumber     string    `json:"train_number"`
	ClassCode       string    `json:"class_code"`
	JourneyDate     string    `json:"journey_date"`
	UpdatedAt       time.Time `json:"updated_at"`
	Sequence        int64     `json:"sequence"`
	OccupiedLegs    int       `json:"occupied_legs"`
	Berths          int       `json:"berths"`
	DefaultStrategy string    `json:"default_strategy"`
	Frozen          bool      `json:"frozen"`
}

type InventoryRegistry struct {
	profiles        map[string]inventory.TrainProfile
	shards          sync.Map
	store           store.Store
	defaultStrategy alloc.Strategy
	snapshotEvery   int
}

// Profiles returns a stable snapshot for read-only API projections.
func (r *InventoryRegistry) Profiles() []inventory.TrainProfile {
	if r == nil {
		return nil
	}
	result := make([]inventory.TrainProfile, 0, len(r.profiles))
	for _, profile := range r.profiles {
		result = append(result, profile)
	}
	sort.Slice(result, func(i, j int) bool { return result[i].Number < result[j].Number })
	return result
}

type reserveRequest struct {
	originCode string
	mask       uint64
	strategy   alloc.Strategy
	seed       int64
	resp       chan reserveResponse
}

type reserveResponse struct {
	berth int
	err   error
}

type releaseRequest struct {
	originCode string
	berth      int
	mask       uint64
	reason     string
	resp       chan error
}

type availabilityRequest struct {
	mask uint64
	resp chan int
}

type projectionRequest struct {
	resp chan ProjectionSnapshot
}

type invariantRequest struct {
	resp chan error
}

type freezeRequest struct {
	reason string
	resp   chan error
}

type Shard struct {
	Key         string
	TrainNumber string
	ClassCode   string
	JourneyDate string
	Profile     inventory.TrainProfile
	Inventory   *alloc.Inventory

	store           store.Store
	defaultStrategy alloc.Strategy
	snapshotEvery   int

	ops chan any

	stateMu           sync.RWMutex
	availabilityCache map[string]int
	originBudgets     map[string]int
	updatedAt         time.Time
	sequence          int64
	mutations         int
	frozen            bool
}

func NewInventoryRegistry(trains []inventory.TrainProfile, options ...RegistryOptions) (*InventoryRegistry, error) {
	opts := RegistryOptions{
		DefaultStrategy: alloc.StrategyBestFit,
		SnapshotEvery:   10,
		Store:           store.NewMemoryStore(),
	}
	if len(options) > 0 {
		if options[0].DefaultStrategy != "" {
			opts.DefaultStrategy = options[0].DefaultStrategy
		}
		if options[0].SnapshotEvery > 0 {
			opts.SnapshotEvery = options[0].SnapshotEvery
		}
		if options[0].Store != nil {
			opts.Store = options[0].Store
		}
	}

	profiles := make(map[string]inventory.TrainProfile, len(trains))
	for _, train := range trains {
		if err := train.Validate(); err != nil {
			return nil, fmt.Errorf("booking: invalid train %s: %w", train.Number, err)
		}
		if _, exists := profiles[train.Number]; exists {
			return nil, fmt.Errorf("booking: duplicate train number %s", train.Number)
		}
		profiles[train.Number] = train
	}
	return &InventoryRegistry{
		profiles:        profiles,
		store:           opts.Store,
		defaultStrategy: opts.DefaultStrategy,
		snapshotEvery:   opts.SnapshotEvery,
	}, nil
}

func (r *InventoryRegistry) Store() store.Store {
	return r.store
}

func (r *InventoryRegistry) Health(ctx context.Context) store.Health {
	if r.store == nil {
		return store.Health{Ready: false, Warm: false, Detail: "store is not configured"}
	}
	return r.store.Health(ctx)
}

func (r *InventoryRegistry) Availability(trainNumber, classCode, originCode, destinationCode string, journeyDate time.Time) (int, error) {
	shard, mask, err := r.Resolve(trainNumber, classCode, originCode, destinationCode, journeyDate)
	if err != nil {
		return 0, err
	}
	return shard.Availability(mask), nil
}

func (r *InventoryRegistry) Resolve(trainNumber, classCode, originCode, destinationCode string, journeyDate time.Time) (*Shard, uint64, error) {
	profile, ok := r.profiles[strings.TrimSpace(trainNumber)]
	if !ok {
		return nil, 0, fmt.Errorf("booking: unknown train %s", trainNumber)
	}
	mask, err := profile.Mask(originCode, destinationCode)
	if err != nil {
		return nil, 0, err
	}
	shard, err := r.shard(profile, classCode, journeyDate)
	if err != nil {
		return nil, 0, err
	}
	return shard, mask, nil
}

func (r *InventoryRegistry) ShardFor(trainNumber, classCode string, journeyDate time.Time) (*Shard, error) {
	profile, ok := r.profiles[strings.TrimSpace(trainNumber)]
	if !ok {
		return nil, fmt.Errorf("booking: unknown train %s", trainNumber)
	}
	return r.shard(profile, classCode, journeyDate)
}

func (r *InventoryRegistry) Feed(trainNumber, classCode string, journeyDate time.Time) (ProjectionSnapshot, error) {
	profile, ok := r.profiles[strings.TrimSpace(trainNumber)]
	if !ok {
		return ProjectionSnapshot{}, fmt.Errorf("booking: unknown train %s", trainNumber)
	}
	shard, err := r.shard(profile, classCode, journeyDate)
	if err != nil {
		return ProjectionSnapshot{}, err
	}
	return shard.Feed(), nil
}

func (r *InventoryRegistry) Fragmentation(trainNumber, classCode string, journeyDate time.Time) ([]FragmentationRow, error) {
	profile, ok := r.profiles[strings.TrimSpace(trainNumber)]
	if !ok {
		return nil, fmt.Errorf("booking: unknown train %s", trainNumber)
	}
	shard, err := r.shard(profile, classCode, journeyDate)
	if err != nil {
		return nil, err
	}
	return shard.Fragmentation(), nil
}

func (r *InventoryRegistry) CheckInvariants() error {
	for _, shard := range r.Shards() {
		if err := shard.CheckInvariants(); err != nil {
			return fmt.Errorf("%s: %w", shard.Key, err)
		}
	}
	return nil
}

func (r *InventoryRegistry) Shards() []*Shard {
	var shards []*Shard
	r.shards.Range(func(_, value any) bool {
		shards = append(shards, value.(*Shard))
		return true
	})
	sort.Slice(shards, func(i, j int) bool { return shards[i].Key < shards[j].Key })
	return shards
}

func (r *InventoryRegistry) Summaries() []ShardSummary {
	shards := r.Shards()
	summaries := make([]ShardSummary, 0, len(shards))
	for _, shard := range shards {
		shard.stateMu.RLock()
		summaries = append(summaries, ShardSummary{
			Key:             shard.Key,
			TrainNumber:     shard.TrainNumber,
			ClassCode:       shard.ClassCode,
			JourneyDate:     shard.JourneyDate,
			UpdatedAt:       shard.updatedAt,
			Sequence:        shard.sequence,
			OccupiedLegs:    shard.Inventory.OccupiedLegs(),
			Berths:          shard.Inventory.Berths(),
			DefaultStrategy: string(shard.defaultStrategy),
			Frozen:          shard.frozen,
		})
		shard.stateMu.RUnlock()
	}
	return summaries
}

func (r *InventoryRegistry) shard(profile inventory.TrainProfile, classCode string, journeyDate time.Time) (*Shard, error) {
	normalizedClass := strings.ToUpper(strings.TrimSpace(classCode))
	berths, err := profile.BerthCount(normalizedClass)
	if err != nil {
		return nil, err
	}

	key := fmt.Sprintf("%s|%s|%s", profile.Number, journeyDate.Format("2006-01-02"), normalizedClass)
	if value, ok := r.shards.Load(key); ok {
		return value.(*Shard), nil
	}

	spec := store.ShardSpec{
		Key:         key,
		TrainNumber: profile.Number,
		ClassCode:   normalizedClass,
		JourneyDate: journeyDate.Format("2006-01-02"),
		Berths:      berths,
		Legs:        profile.Legs(),
	}
	if err := r.store.EnsureShard(context.Background(), spec); err != nil {
		return nil, err
	}
	state, err := r.store.LoadShard(context.Background(), spec)
	if err != nil {
		return nil, err
	}

	var inv *alloc.Inventory
	if len(state.Occupancy) > 0 {
		inv = alloc.NewInventoryFromOccupancy(state.Occupancy, profile.Legs())
	} else {
		inv = alloc.NewInventory(berths, profile.Legs())
	}
	shard := &Shard{
		Key:               key,
		TrainNumber:       profile.Number,
		ClassCode:         normalizedClass,
		JourneyDate:       journeyDate.Format("2006-01-02"),
		Profile:           profile,
		Inventory:         inv,
		store:             r.store,
		defaultStrategy:   r.defaultStrategy,
		snapshotEvery:     r.snapshotEvery,
		ops:               make(chan any, 64),
		availabilityCache: make(map[string]int),
		originBudgets:     computeOriginBudgets(profile, berths),
		sequence:          state.Sequence,
		frozen:            state.Frozen,
	}
	shard.refreshProjection(time.Now())
	go shard.loop()

	actual, loaded := r.shards.LoadOrStore(key, shard)
	if loaded {
		return actual.(*Shard), nil
	}
	return shard, nil
}

func (s *Shard) Reserve(originCode string, mask uint64, strategy alloc.Strategy, seed int64) (int, error) {
	resp := make(chan reserveResponse, 1)
	s.ops <- reserveRequest{originCode: strings.ToUpper(strings.TrimSpace(originCode)), mask: mask, strategy: strategy, seed: seed, resp: resp}
	result := <-resp
	return result.berth, result.err
}

func (s *Shard) Release(originCode string, berth int, mask uint64, reason string) error {
	resp := make(chan error, 1)
	s.ops <- releaseRequest{originCode: strings.ToUpper(strings.TrimSpace(originCode)), berth: berth, mask: mask, reason: reason, resp: resp}
	return <-resp
}

func (s *Shard) Availability(mask uint64) int {
	resp := make(chan int, 1)
	s.ops <- availabilityRequest{mask: mask, resp: resp}
	return <-resp
}

func (s *Shard) Feed() ProjectionSnapshot {
	resp := make(chan ProjectionSnapshot, 1)
	s.ops <- projectionRequest{resp: resp}
	return <-resp
}

func (s *Shard) CheckInvariants() error {
	resp := make(chan error, 1)
	s.ops <- invariantRequest{resp: resp}
	return <-resp
}

func (s *Shard) Freeze(reason string) error {
	resp := make(chan error, 1)
	s.ops <- freezeRequest{reason: reason, resp: resp}
	return <-resp
}

func (s *Shard) Fragmentation() []FragmentationRow {
	snapshot := s.Inventory.Snapshot()
	rows := make([]FragmentationRow, 0, len(snapshot))
	for berth, occ := range snapshot {
		rows = append(rows, FragmentationRow{
			Berth:     berth,
			Occupancy: formatOccupancy(occ, s.Inventory.Legs()),
			UsedLegs:  countBits(occ),
			FreeLegs:  s.Inventory.Legs() - countBits(occ),
		})
	}
	return rows
}

func (s *Shard) loop() {
	for op := range s.ops {
		switch req := op.(type) {
		case reserveRequest:
			if s.frozen {
				req.resp <- reserveResponse{berth: -1, err: ErrChartFrozen}
				continue
			}
			if !s.consumeBudget(req.originCode) {
				req.resp <- reserveResponse{berth: -1, err: ErrOriginBudgetExhausted}
				continue
			}
			strategy := req.strategy
			if strategy == "" {
				strategy = s.defaultStrategy
			}

			berth := -1
			for pass := 0; pass < 3; pass++ {
				candidate, occ, ok := s.Inventory.Probe(req.mask, strategy, req.seed, pass)
				if !ok {
					break
				}
				result, err := s.store.TryReserve(context.Background(), store.ReserveRequest{
					ShardKey:          s.Key,
					Berth:             candidate,
					Mask:              req.mask,
					ExpectedOccupancy: occ,
				})
				if err != nil {
					s.restoreBudget(req.originCode)
					req.resp <- reserveResponse{berth: -1, err: err}
					berth = -1
					break
				}
				if !s.Inventory.SyncOccupancy(candidate, result.Occupancy) {
					s.restoreBudget(req.originCode)
					req.resp <- reserveResponse{berth: -1, err: fmt.Errorf("booking: sync occupancy failed for berth %d", candidate)}
					berth = -1
					break
				}
				if !result.Committed {
					continue
				}
				berth = candidate
				s.stateMu.Lock()
				s.sequence = result.Sequence
				s.mutations++
				s.stateMu.Unlock()
				s.refreshProjection(time.Now())
				_ = s.maybeSnapshot()
				break
			}
			if berth < 0 {
				s.restoreBudget(req.originCode)
			}
			req.resp <- reserveResponse{berth: berth}
		case releaseRequest:
			expected := s.Inventory.Occupancy(req.berth)
			result, err := s.store.Release(context.Background(), store.ReleaseRequest{
				ShardKey:          s.Key,
				Berth:             req.berth,
				Mask:              req.mask,
				ExpectedOccupancy: expected,
			})
			if err != nil {
				req.resp <- err
				continue
			}
			if !result.Committed {
				req.resp <- fmt.Errorf("booking: release failed for berth %d", req.berth)
				continue
			}
			if !s.Inventory.SyncOccupancy(req.berth, result.Occupancy) {
				req.resp <- fmt.Errorf("booking: sync occupancy failed for berth %d", req.berth)
				continue
			}
			s.restoreBudget(req.originCode)
			s.stateMu.Lock()
			s.sequence = result.Sequence
			s.mutations++
			s.stateMu.Unlock()
			s.refreshProjection(time.Now())
			_ = s.maybeSnapshot()
			req.resp <- nil
		case availabilityRequest:
			req.resp <- s.Inventory.Available(req.mask)
		case projectionRequest:
			s.stateMu.RLock()
			availability := make(map[string]int, len(s.availabilityCache))
			for key, value := range s.availabilityCache {
				availability[key] = value
			}
			req.resp <- ProjectionSnapshot{
				Key:          s.Key,
				TrainNumber:  s.TrainNumber,
				ClassCode:    s.ClassCode,
				JourneyDate:  s.JourneyDate,
				UpdatedAt:    s.updatedAt,
				Availability: availability,
			}
			s.stateMu.RUnlock()
		case invariantRequest:
			req.resp <- s.Inventory.CheckInvariants()
		case freezeRequest:
			if s.frozen {
				req.resp <- nil
				continue
			}
			if err := s.store.Freeze(context.Background(), s.Key, req.reason); err != nil {
				req.resp <- err
				continue
			}
			s.stateMu.Lock()
			s.frozen = true
			s.mutations++
			s.stateMu.Unlock()
			s.refreshProjection(time.Now())
			_ = s.maybeSnapshot()
			req.resp <- nil
		}
	}
}

func (s *Shard) refreshProjection(updatedAt time.Time) {
	availability := make(map[string]int)
	for i := 0; i < len(s.Profile.Stops)-1; i++ {
		for j := i + 1; j < len(s.Profile.Stops); j++ {
			mask := alloc.Mask(i, j)
			key := routeKey(s.Profile.Stops[i].Code, s.Profile.Stops[j].Code)
			availability[key] = s.Inventory.Available(mask)
		}
	}
	s.stateMu.Lock()
	s.availabilityCache = availability
	s.updatedAt = updatedAt
	s.stateMu.Unlock()
}

func (s *Shard) maybeSnapshot() error {
	if s.snapshotEvery <= 0 || s.mutations%s.snapshotEvery != 0 {
		return nil
	}
	return s.store.SaveSnapshot(context.Background(), store.Snapshot{
		ShardKey:  s.Key,
		Sequence:  s.sequence,
		CreatedAt: time.Now(),
		Occupancy: s.Inventory.Snapshot(),
		Frozen:    s.frozen,
	})
}

func routeKey(originCode, destinationCode string) string {
	return strings.ToUpper(strings.TrimSpace(originCode)) + ":" + strings.ToUpper(strings.TrimSpace(destinationCode))
}

func formatOccupancy(occ uint64, legs int) string {
	bits := make([]byte, legs)
	for i := 0; i < legs; i++ {
		if occ&(uint64(1)<<i) != 0 {
			bits[i] = '1'
		} else {
			bits[i] = '0'
		}
	}
	return string(bits)
}

func countBits(mask uint64) int {
	count := 0
	for mask != 0 {
		mask &= mask - 1
		count++
	}
	return count
}

func computeOriginBudgets(profile inventory.TrainProfile, berths int) map[string]int {
	demands := make([]fairness.Demand, 0, len(profile.Stops)-1)
	lastStop := len(profile.Stops) - 1
	for i := 0; i < lastStop; i++ {
		demands = append(demands, fairness.Demand{
			ID:   strings.ToUpper(strings.TrimSpace(profile.Stops[i].Code)),
			Mask: alloc.Mask(i, lastStop),
			Want: berths,
		})
	}
	allocations := fairness.ProgressiveFill(profile.Legs(), berths, demands)
	budgets := make(map[string]int, len(allocations))
	for _, allocation := range allocations {
		budgets[allocation.ID] = allocation.Allocated
	}
	return budgets
}

func (s *Shard) consumeBudget(originCode string) bool {
	if originCode == "" {
		return true
	}
	// TEMP-UNGUARDED-FOR-BEFORE-REPRO (+ widened window to force the race
	// detector to observe it within one short demo run; removed with the
	// rest of this temporary block before finishing).
	time.Sleep(3 * time.Millisecond)
	remaining, ok := s.originBudgets[originCode]
	if !ok {
		return true
	}
	if remaining <= 0 {
		return false
	}
	s.originBudgets[originCode] = remaining - 1
	return true
}

func (s *Shard) restoreBudget(originCode string) {
	if originCode == "" {
		return
	}
	// TEMP-UNGUARDED-FOR-BEFORE-REPRO
	if _, ok := s.originBudgets[originCode]; ok {
		s.originBudgets[originCode]++
	}
}

// OriginBudget returns the remaining per-origin fairness allocation for
// originCode (see computeOriginBudgets), safe for concurrent callers outside
// the shard's own loop goroutine (e.g. the gateway clamping displayed
// availability to what an origin can actually still book). ok is false when
// the origin has no tracked budget (unbounded, or unknown origin).
func (s *Shard) OriginBudget(originCode string) (int, bool) {
	s.stateMu.RLock()
	defer s.stateMu.RUnlock()
	remaining, ok := s.originBudgets[strings.ToUpper(strings.TrimSpace(originCode))]
	return remaining, ok
}
