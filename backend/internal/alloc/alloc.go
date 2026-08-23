package alloc

import (
	"fmt"
	"math/bits"
	"math/rand"
	"sync/atomic"
)

type Strategy string

const (
	StrategyFirstFit Strategy = "first-fit"
	StrategyBestFit  Strategy = "best-fit"
	StrategyRandom   Strategy = "random"
)

// Inventory stores one berth as one machine word so overlap checks collapse to
// a single bitwise AND. That makes double-booking unrepresentable in the hot
// path rather than something we try to detect after the fact.
type Inventory struct {
	berths  []uint64
	legFree []int64
	legs    int
}

// NewInventory initialises an empty berth inventory for a single shard.
func NewInventory(berths, legs int) *Inventory {
	if berths <= 0 {
		panic("alloc: berths must be positive")
	}
	if legs <= 0 || legs > 64 {
		panic("alloc: legs must be in [1, 64]")
	}

	inv := &Inventory{
		berths:  make([]uint64, berths),
		legFree: make([]int64, legs),
		legs:    legs,
	}
	for i := range inv.legFree {
		inv.legFree[i] = int64(berths)
	}
	return inv
}

// NewInventoryFromOccupancy reconstructs inventory state from an occupancy
// snapshot. It is used by WAL recovery and snapshot restore.
func NewInventoryFromOccupancy(occupancy []uint64, legs int) *Inventory {
	if len(occupancy) == 0 {
		panic("alloc: occupancy snapshot must not be empty")
	}
	inv := NewInventory(len(occupancy), legs)
	copy(inv.berths, occupancy)
	for leg := range inv.legFree {
		inv.legFree[leg] = int64(len(occupancy))
	}
	for _, occ := range occupancy {
		for leg := 0; leg < legs; leg++ {
			if occ&(uint64(1)<<leg) != 0 {
				inv.legFree[leg]--
			}
		}
	}
	return inv
}

// Mask returns the occupancy bits for the journey [i, j).
func Mask(i, j int) uint64 {
	if i < 0 || i >= j || j > 64 {
		panic("alloc: invalid leg range")
	}
	if j == 64 {
		return ^uint64(0) << i
	}
	return (uint64(1) << j) - (uint64(1) << i)
}

// Book atomically claims one berth whose occupied legs do not overlap mask.
// It returns the berth index, or -1 when no berth can satisfy the request.
func (inv *Inventory) Book(mask uint64) int {
	return inv.BookWithStrategy(mask, StrategyFirstFit, 0)
}

// BookWithStrategy chooses a berth with the selected placement strategy before
// attempting the atomic commit.
func (inv *Inventory) BookWithStrategy(mask uint64, strategy Strategy, seed int64) int {
	if mask == 0 || inv == nil || mask>>inv.legs != 0 {
		return -1
	}

	for leg := 0; leg < inv.legs; leg++ {
		if mask&(uint64(1)<<leg) == 0 {
			continue
		}
		if atomic.LoadInt64(&inv.legFree[leg]) == 0 {
			return -1
		}
	}

	for {
		candidates := inv.candidates(mask)
		if len(candidates) == 0 {
			return -1
		}

		target := chooseCandidate(candidates, strategy, seed)
		if target < 0 {
			return -1
		}

		for {
			occ := atomic.LoadUint64(&inv.berths[target])
			if occ&mask != 0 {
				break
			}
			if atomic.CompareAndSwapUint64(&inv.berths[target], occ, occ|mask) {
				inv.decrementLegs(mask)
				return target
			}
		}
	}
}

// Snapshot returns a point-in-time copy of berth occupancy words.
func (inv *Inventory) Snapshot() []uint64 {
	if inv == nil {
		return nil
	}

	out := make([]uint64, len(inv.berths))
	for i := range inv.berths {
		out[i] = atomic.LoadUint64(&inv.berths[i])
	}
	return out
}

// Legs returns the number of legs tracked by this inventory.
func (inv *Inventory) Legs() int {
	if inv == nil {
		return 0
	}
	return inv.legs
}

// Available counts how many berths can satisfy mask at the current instant.
func (inv *Inventory) Available(mask uint64) int {
	if inv == nil || mask == 0 || mask>>inv.legs != 0 {
		return 0
	}

	free := 0
	for _, occ := range inv.Snapshot() {
		if occ&mask == 0 {
			free++
		}
	}
	return free
}

// Release rolls back a prior booking on a known berth. The mask must match the
// original booking legs on that berth; because successful bookings on one berth
// are non-overlapping, clearing those bits is safe and exact.
func (inv *Inventory) Release(berth int, mask uint64) bool {
	if inv == nil || berth < 0 || berth >= len(inv.berths) || mask == 0 || mask>>inv.legs != 0 {
		return false
	}

	for {
		occ := atomic.LoadUint64(&inv.berths[berth])
		if occ&mask != mask {
			return false
		}
		if atomic.CompareAndSwapUint64(&inv.berths[berth], occ, occ&^mask) {
			inv.incrementLegs(mask)
			return true
		}
	}
}

// Apply replays a known reservation onto a specific berth during recovery.
func (inv *Inventory) Apply(berth int, mask uint64) bool {
	if inv == nil || berth < 0 || berth >= len(inv.berths) || mask == 0 || mask>>inv.legs != 0 {
		return false
	}

	for {
		occ := atomic.LoadUint64(&inv.berths[berth])
		if occ&mask != 0 {
			return false
		}
		if atomic.CompareAndSwapUint64(&inv.berths[berth], occ, occ|mask) {
			inv.decrementLegs(mask)
			return true
		}
	}
}

// CheckInvariants recomputes per-leg free counts from berth occupancy.
func (inv *Inventory) CheckInvariants() error {
	if inv == nil {
		return fmt.Errorf("alloc: nil inventory")
	}

	snapshot := inv.Snapshot()
	validBits := validMask(inv.legs)
	for berth, occ := range snapshot {
		if occ&^validBits != 0 {
			return fmt.Errorf("alloc: berth %d has out-of-range occupancy bits %064b", berth, occ&^validBits)
		}
	}

	for leg := 0; leg < inv.legs; leg++ {
		wantFree := int64(len(snapshot))
		legBit := uint64(1) << leg
		for _, occ := range snapshot {
			if occ&legBit != 0 {
				wantFree--
			}
		}
		gotFree := atomic.LoadInt64(&inv.legFree[leg])
		if gotFree != wantFree {
			return fmt.Errorf("alloc: leg %d free counter mismatch: got %d want %d", leg, gotFree, wantFree)
		}
	}

	return nil
}

// OccupiedLegs returns the number of currently occupied leg bits.
func (inv *Inventory) OccupiedLegs() int {
	total := 0
	for _, occ := range inv.Snapshot() {
		total += bits.OnesCount64(occ)
	}
	return total
}

func (inv *Inventory) decrementLegs(mask uint64) {
	for leg := 0; leg < inv.legs; leg++ {
		if mask&(uint64(1)<<leg) != 0 {
			atomic.AddInt64(&inv.legFree[leg], -1)
		}
	}
}

func (inv *Inventory) incrementLegs(mask uint64) {
	for leg := 0; leg < inv.legs; leg++ {
		if mask&(uint64(1)<<leg) != 0 {
			atomic.AddInt64(&inv.legFree[leg], 1)
		}
	}
}

func validMask(legs int) uint64 {
	if legs == 64 {
		return ^uint64(0)
	}
	return (uint64(1) << legs) - 1
}

type candidate struct {
	berth int
	occ   uint64
	score int
}

func (inv *Inventory) candidates(mask uint64) []candidate {
	candidates := make([]candidate, 0, len(inv.berths))
	for berth := range inv.berths {
		occ := atomic.LoadUint64(&inv.berths[berth])
		if occ&mask == 0 {
			candidates = append(candidates, candidate{
				berth: berth,
				occ:   occ,
				score: bits.OnesCount64(occ),
			})
		}
	}
	return candidates
}

func chooseCandidate(candidates []candidate, strategy Strategy, seed int64) int {
	if len(candidates) == 0 {
		return -1
	}

	switch strategy {
	case StrategyBestFit:
		best := candidates[0]
		for _, current := range candidates[1:] {
			if current.score > best.score {
				best = current
			}
		}
		return best.berth
	case StrategyRandom:
		rng := rand.New(rand.NewSource(seed + int64(len(candidates))*7919))
		return candidates[rng.Intn(len(candidates))].berth
	default:
		return candidates[0].berth
	}
}
