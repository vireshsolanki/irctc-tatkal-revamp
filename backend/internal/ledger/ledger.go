package ledger

import (
	"fmt"
	"sort"
	"sync"
	"time"
)

type Entry struct {
	ID             string    `json:"id"`
	IdempotencyKey string    `json:"idempotency_key"`
	PNR            string    `json:"pnr,omitempty"`
	Type           string    `json:"type"`
	AmountPaise    int64     `json:"amount_paise"`
	At             time.Time `json:"at"`
}

type Summary struct {
	Entries             []Entry `json:"entries"`
	ReconciliationOK    bool    `json:"reconciliation_ok"`
	ReconciliationError string  `json:"reconciliation_error,omitempty"`
}

type Ledger struct {
	mu      sync.RWMutex
	entries []Entry
}

func New() *Ledger {
	return &Ledger{}
}

func (l *Ledger) Append(entry Entry) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.entries = append(l.entries, entry)
}

func (l *Ledger) Entries() []Entry {
	l.mu.RLock()
	defer l.mu.RUnlock()
	out := append([]Entry(nil), l.entries...)
	sort.Slice(out, func(i, j int) bool {
		if out[i].At.Equal(out[j].At) {
			return out[i].ID < out[j].ID
		}
		return out[i].At.Before(out[j].At)
	})
	return out
}

func (l *Ledger) Reconcile() error {
	l.mu.RLock()
	defer l.mu.RUnlock()

	type state struct {
		allocation  bool
		settled     bool
		compensated bool
	}
	byKey := make(map[string]*state)
	for _, entry := range l.entries {
		current := byKey[entry.IdempotencyKey]
		if current == nil {
			current = &state{}
			byKey[entry.IdempotencyKey] = current
		}
		switch entry.Type {
		case "allocation":
			current.allocation = true
		case "settlement":
			current.settled = true
		case "compensation":
			current.compensated = true
		}
	}

	for key, current := range byKey {
		if current.allocation && !current.settled && !current.compensated {
			return fmt.Errorf("ledger: allocation %s has no settlement or compensation", key)
		}
	}
	return nil
}

func (l *Ledger) Summary() Summary {
	entries := l.Entries()
	err := l.Reconcile()
	summary := Summary{
		Entries:          entries,
		ReconciliationOK: err == nil,
	}
	if err != nil {
		summary.ReconciliationError = err.Error()
	}
	return summary
}
