package alloc

import (
	"math/bits"
	"math/rand"
	"sync"
	"sync/atomic"
	"testing"
)

func TestMask(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		i    int
		j    int
		want uint64
	}{
		{name: "single_leg", i: 0, j: 1, want: 0b1},
		{name: "middle_range", i: 2, j: 5, want: 0b11100},
		{name: "full_word_tail", i: 62, j: 64, want: 0b11 << 62},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if got := Mask(tc.i, tc.j); got != tc.want {
				t.Fatalf("Mask(%d, %d) = %064b, want %064b", tc.i, tc.j, got, tc.want)
			}
		})
	}
}

func TestBookSequential(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name  string
		mask  uint64
		want  int
		check func(t *testing.T, inv *Inventory)
	}{
		{
			name: "first_booking_takes_first_berth",
			mask: Mask(0, 2),
			want: 0,
		},
		{
			name: "non_overlapping_segment_reuses_same_berth",
			mask: Mask(2, 4),
			want: 0,
		},
		{
			name: "overlapping_segment_moves_to_next_berth",
			mask: Mask(1, 3),
			want: 1,
			check: func(t *testing.T, inv *Inventory) {
				t.Helper()
				if err := inv.CheckInvariants(); err != nil {
					t.Fatal(err)
				}
			},
		},
	}

	inv := NewInventory(2, 4)
	for _, tc := range tests {
		if got := inv.Book(tc.mask); got != tc.want {
			t.Fatalf("%s: Book(%04b) = %d, want %d", tc.name, tc.mask, got, tc.want)
		}
		if tc.check != nil {
			tc.check(t, inv)
		}
	}

	full := NewInventory(1, 2)
	if berth := full.Book(Mask(0, 2)); berth != 0 {
		t.Fatalf("initial full-span booking = %d, want 0", berth)
	}
	if berth := full.Book(Mask(0, 1)); berth != -1 {
		t.Fatalf("fast reject booking = %d, want -1", berth)
	}
	if err := full.CheckInvariants(); err != nil {
		t.Fatal(err)
	}
}

func TestReleaseAndAvailable(t *testing.T) {
	t.Parallel()

	inv := NewInventory(2, 4)
	maskA := Mask(0, 2)
	maskB := Mask(2, 4)

	if got := inv.Available(maskA); got != 2 {
		t.Fatalf("Available(maskA) = %d, want 2", got)
	}

	berth := inv.Book(maskA)
	if berth != 0 {
		t.Fatalf("Book(maskA) = %d, want 0", berth)
	}
	if got := inv.Available(maskA); got != 1 {
		t.Fatalf("Available(maskA) after booking = %d, want 1", got)
	}
	if !inv.Release(berth, maskA) {
		t.Fatal("Release() = false, want true")
	}
	if got := inv.Available(maskA); got != 2 {
		t.Fatalf("Available(maskA) after release = %d, want 2", got)
	}

	berth = inv.Book(maskB)
	if berth != 0 {
		t.Fatalf("Book(maskB) = %d, want 0", berth)
	}
	if inv.Release(berth, maskA) {
		t.Fatal("Release() with mismatched mask = true, want false")
	}
	if err := inv.CheckInvariants(); err != nil {
		t.Fatal(err)
	}
}

func TestBookConcurrentNoOverlap(t *testing.T) {
	const (
		berthCount     = 512
		legs           = 16
		legsPerBooking = 3
		goroutines     = 10000
	)

	inv := NewInventory(berthCount, legs)
	bookingsByBerth := make([][]uint64, berthCount)
	locks := make([]sync.Mutex, berthCount)

	var wg sync.WaitGroup
	var successes atomic.Int64

	wg.Add(goroutines)
	for i := 0; i < goroutines; i++ {
		i := i
		go func() {
			defer wg.Done()

			rng := rand.New(rand.NewSource(int64(97 + i*7919)))
			start := rng.Intn(legs - legsPerBooking + 1)
			mask := Mask(start, start+legsPerBooking)

			berth := inv.Book(mask)
			if berth < 0 {
				return
			}

			successes.Add(1)
			locks[berth].Lock()
			bookingsByBerth[berth] = append(bookingsByBerth[berth], mask)
			locks[berth].Unlock()
		}()
	}
	wg.Wait()

	for berth, masks := range bookingsByBerth {
		for i := 0; i < len(masks); i++ {
			for j := i + 1; j < len(masks); j++ {
				if masks[i]&masks[j] != 0 {
					t.Fatalf("berth %d has overlap: mask[%d]=%016b mask[%d]=%016b", berth, i, masks[i], j, masks[j])
				}
			}
		}
	}

	if err := inv.CheckInvariants(); err != nil {
		t.Fatal(err)
	}

	totalOccupiedLegs := 0
	for berth, occ := range inv.Snapshot() {
		used := bits.OnesCount64(occ)
		totalOccupiedLegs += used
		if used > legs {
			t.Fatalf("berth %d occupancy uses %d legs, exceeds %d", berth, used, legs)
		}
	}

	if got, want := int(successes.Load()), totalOccupiedLegs/legsPerBooking; got != want {
		t.Fatalf("successful bookings = %d, want %d from occupied legs %d", got, want, totalOccupiedLegs)
	}
}

func TestBookWithStrategy(t *testing.T) {
	t.Parallel()

	t.Run("best_fit_prefers_busy_berth", func(t *testing.T) {
		t.Parallel()

		inv := NewInventory(2, 4)
		if berth := inv.Book(Mask(0, 2)); berth != 0 {
			t.Fatalf("Book() = %d, want 0", berth)
		}
		if berth := inv.BookWithStrategy(Mask(2, 3), StrategyBestFit, 0); berth != 0 {
			t.Fatalf("BookWithStrategy(best-fit) = %d, want 0", berth)
		}
	})

	t.Run("random_strategy_returns_candidate", func(t *testing.T) {
		t.Parallel()

		inv := NewInventory(3, 3)
		berth := inv.BookWithStrategy(Mask(0, 1), StrategyRandom, 42)
		if berth < 0 || berth > 2 {
			t.Fatalf("BookWithStrategy(random) = %d, want berth in [0,2]", berth)
		}
	})
}

func BenchmarkBookParallel(b *testing.B) {
	inv := NewInventory(1200, 16)
	masks := []uint64{
		Mask(0, 2),
		Mask(1, 4),
		Mask(4, 6),
		Mask(6, 9),
		Mask(9, 12),
		Mask(12, 15),
	}

	b.ReportAllocs()
	b.ResetTimer()
	b.RunParallel(func(pb *testing.PB) {
		var i uint64
		for pb.Next() {
			mask := masks[i%uint64(len(masks))]
			_ = inv.BookWithStrategy(mask, StrategyFirstFit, int64(i))
			i++
		}
	})
}
