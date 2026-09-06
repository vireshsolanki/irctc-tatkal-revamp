package booking

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"strconv"
	"sync"
	"time"

	"tatkal/internal/queue"
)

const defaultWaveEvery = 200 * time.Millisecond

type AdmissionWindow struct {
	mu          sync.RWMutex
	beacon      string
	openedAt    time.Time
	waveSize    int
	waveEvery   time.Duration
	queueOrder  []int
	nextSerial  int
	queueSize   int
	orderPolicy OrderPolicy
}

func NewAdmissionWindow(orderPolicy OrderPolicy, now time.Time, waveSize int, waveEvery time.Duration, queueSize int) (*AdmissionWindow, error) {
	if orderPolicy == "" {
		orderPolicy = OrderArrival
	}
	if queueSize <= 0 {
		queueSize = 16384
	}
	if waveSize <= 0 {
		waveSize = queueSize
	}
	if orderPolicy == OrderRandomised && waveEvery <= 0 {
		waveEvery = defaultWaveEvery
	}
	if now.IsZero() {
		now = time.Now()
	}

	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return nil, fmt.Errorf("booking: generate beacon: %w", err)
	}
	seed := int64(binary.LittleEndian.Uint64(raw[:8]))
	ids := make([]string, queueSize)
	for i := range ids {
		ids[i] = strconv.Itoa(i + 1)
	}
	positions := queue.Assign(ids, seed)
	order := make([]int, queueSize)
	for _, item := range positions {
		slot, err := strconv.Atoi(item.ID)
		if err != nil {
			return nil, fmt.Errorf("booking: parse queue slot %q: %w", item.ID, err)
		}
		order[slot-1] = item.Position
	}

	return &AdmissionWindow{
		beacon:      hex.EncodeToString(raw),
		openedAt:    now,
		waveSize:    waveSize,
		waveEvery:   waveEvery,
		queueOrder:  order,
		queueSize:   queueSize,
		orderPolicy: orderPolicy,
	}, nil
}

func (w *AdmissionWindow) IssuePosition() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	position := w.queueOrder[w.nextSerial%len(w.queueOrder)]
	w.nextSerial++
	return position
}

func (w *AdmissionWindow) Current() (string, bool) {
	w.mu.RLock()
	defer w.mu.RUnlock()
	if w.beacon == "" {
		return "", false
	}
	return w.beacon, true
}

func (w *AdmissionWindow) OpenedAt() time.Time {
	w.mu.RLock()
	defer w.mu.RUnlock()
	return w.openedAt
}

func (w *AdmissionWindow) Admit(position int, now time.Time) bool {
	if w == nil || w.orderPolicy != OrderRandomised {
		return true
	}
	w.mu.RLock()
	defer w.mu.RUnlock()
	if position <= 0 {
		return false
	}
	if w.waveEvery <= 0 {
		return position <= len(w.queueOrder)
	}
	waves := int(now.Sub(w.openedAt)/w.waveEvery) + 1
	if waves < 1 {
		waves = 1
	}
	return position <= waves*w.waveSize
}

// WindowStore backs AdmissionWindow's shared state. store.Store satisfies
// this structurally.
type WindowStore interface {
	CreateWindow(ctx context.Context, key, beacon string, queueOrder []int, openedAt time.Time) (bool, error)
	LoadWindow(ctx context.Context, key string) (beacon string, queueOrder []int, openedAt time.Time, ok bool, err error)
}

// NewAdmissionWindowWithStore is NewAdmissionWindow plus a shared WindowStore
// so the beacon, fairness queue shuffle, and window-open time are identical
// on every replica instead of each process randomly generating its own.
//
// An arm and its book landing on different replicas behind a non-sticky
// load balancer otherwise see: a beacon VerifyProof always rejects (each
// process minted its own), and a queue "position" that means a different
// fairness rank on each process (each shuffled queueSize slots with its own
// random seed). Found via the AWS load test, see docs/10-production-readiness.md.
//
// windowKey scopes the shared record -- callers should key it by something
// that naturally changes when a new window should start (e.g. the calendar
// date), so a fresh window still gets a fresh beacon/shuffle rather than
// every future replica inheriting the first one forever.
func NewAdmissionWindowWithStore(orderPolicy OrderPolicy, now time.Time, waveSize int, waveEvery time.Duration, queueSize int, store WindowStore, windowKey string) (*AdmissionWindow, error) {
	w, err := NewAdmissionWindow(orderPolicy, now, waveSize, waveEvery, queueSize)
	if err != nil {
		return nil, err
	}
	if store == nil {
		return w, nil
	}

	ctx := context.Background()
	created, err := store.CreateWindow(ctx, windowKey, w.beacon, w.queueOrder, w.openedAt)
	if err != nil {
		return nil, fmt.Errorf("booking: create shared window %s: %w", windowKey, err)
	}
	if created {
		return w, nil
	}

	// Another replica won the race to create this window first; adopt its
	// values instead of keeping our own locally-generated ones.
	beacon, queueOrder, openedAt, ok, err := store.LoadWindow(ctx, windowKey)
	if err != nil {
		return nil, fmt.Errorf("booking: load shared window %s: %w", windowKey, err)
	}
	if !ok {
		return nil, fmt.Errorf("booking: shared window %s vanished after conflict", windowKey)
	}
	if len(queueOrder) != len(w.queueOrder) {
		// A queueSize disagreement across replicas would silently corrupt
		// fairness math (position N means different things at different
		// shuffle lengths) -- fail loudly instead of adopting a mismatched
		// shuffle.
		return nil, fmt.Errorf("booking: shared window %s queue size %d does not match local queueSize %d", windowKey, len(queueOrder), len(w.queueOrder))
	}
	w.beacon = beacon
	w.openedAt = openedAt
	w.queueOrder = queueOrder
	return w, nil
}

func (w *AdmissionWindow) VerifyProof(tok, key, proof string) bool {
	beacon, ok := w.Current()
	if !ok {
		return false
	}
	sum := sha256.Sum256([]byte(beacon + "\x00" + tok + "\x00" + key))
	return hex.EncodeToString(sum[:]) == proof
}
