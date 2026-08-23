package ledger

import (
	"testing"
	"time"
)

func TestReconcile(t *testing.T) {
	t.Parallel()

	l := New()
	now := time.Now()
	l.Append(Entry{ID: "1", IdempotencyKey: "idem-1", Type: "allocation", At: now})
	l.Append(Entry{ID: "2", IdempotencyKey: "idem-1", Type: "settlement", At: now.Add(time.Second)})
	if err := l.Reconcile(); err != nil {
		t.Fatalf("Reconcile() error = %v", err)
	}
}

func TestReconcileDetectsMissingSettlement(t *testing.T) {
	t.Parallel()

	l := New()
	l.Append(Entry{ID: "1", IdempotencyKey: "idem-1", Type: "allocation", At: time.Now()})
	if err := l.Reconcile(); err == nil {
		t.Fatal("Reconcile() error = nil, want error")
	}
}
