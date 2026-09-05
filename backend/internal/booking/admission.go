package booking

import (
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

func (w *AdmissionWindow) VerifyProof(tok, key, proof string) bool {
	beacon, ok := w.Current()
	if !ok {
		return false
	}
	sum := sha256.Sum256([]byte(beacon + "\x00" + tok + "\x00" + key))
	return hex.EncodeToString(sum[:]) == proof
}
