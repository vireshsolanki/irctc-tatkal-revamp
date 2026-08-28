package store

import (
	"context"
	"time"
)

type Health struct {
	Ready  bool   `json:"ready"`
	Warm   bool   `json:"warm"`
	Detail string `json:"detail,omitempty"`
}

type ShardSpec struct {
	Key         string
	TrainNumber string
	ClassCode   string
	JourneyDate string
	Berths      int
	Legs        int
}

type ShardState struct {
	Occupancy []uint64
	Frozen    bool
	Sequence  int64
}

type ReserveRequest struct {
	ShardKey          string
	Berth             int
	Mask              uint64
	ExpectedOccupancy uint64
}

type ReserveResult struct {
	Committed bool
	Occupancy uint64
	Sequence  int64
}

type ReleaseRequest struct {
	ShardKey          string
	Berth             int
	Mask              uint64
	ExpectedOccupancy uint64
}

type Snapshot struct {
	ShardKey  string    `json:"shard_key"`
	Sequence  int64     `json:"sequence"`
	CreatedAt time.Time `json:"created_at"`
	Occupancy []uint64  `json:"occupancy"`
	Frozen    bool      `json:"frozen,omitempty"`
}

type IdempotencyRecord struct {
	Key       string    `json:"key"`
	Status    string    `json:"status"`
	Payload   []byte    `json:"payload,omitempty"`
	Error     string    `json:"error,omitempty"`
	ExpiresAt time.Time `json:"expires_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type LedgerEntry struct {
	ID             string            `json:"id"`
	IdempotencyKey string            `json:"idempotency_key"`
	PNR            string            `json:"pnr"`
	Type           string            `json:"type"`
	AmountPaise    int64             `json:"amount_paise"`
	At             time.Time         `json:"at"`
	Metadata       map[string]string `json:"metadata,omitempty"`
}

type PNRRecord struct {
	PNR            string    `json:"pnr"`
	IdempotencyKey string    `json:"idempotency_key"`
	Payload        []byte    `json:"payload,omitempty"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type Store interface {
	EnsureShard(ctx context.Context, spec ShardSpec) error
	LoadShard(ctx context.Context, spec ShardSpec) (ShardState, error)
	TryReserve(ctx context.Context, req ReserveRequest) (ReserveResult, error)
	Release(ctx context.Context, req ReleaseRequest) (ReserveResult, error)
	Freeze(ctx context.Context, shardKey, reason string) error
	SaveSnapshot(ctx context.Context, snapshot Snapshot) error
	LoadSnapshot(ctx context.Context, spec ShardSpec) (Snapshot, bool, error)
	ClaimIdempotency(ctx context.Context, key string, ttl time.Duration, record IdempotencyRecord) (IdempotencyRecord, bool, error)
	GetIdempotency(ctx context.Context, key string) (IdempotencyRecord, bool, error)
	ListIdempotencyByStatus(ctx context.Context, status string, limit int) ([]IdempotencyRecord, error)
	SaveIdempotency(ctx context.Context, record IdempotencyRecord) error
	DeleteIdempotency(ctx context.Context, key string) error
	NextSequence(ctx context.Context, name string) (int64, error)
	SavePNR(ctx context.Context, record PNRRecord) error
	GetPNR(ctx context.Context, pnr string) (PNRRecord, bool, error)
	AppendLedger(ctx context.Context, entry LedgerEntry) error
	Health(ctx context.Context) Health
}
