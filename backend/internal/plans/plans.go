// Package plans provides data structures and durable storage for saved Tatkal booking plans.
package plans

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Origin tracks the session context in which a plan was formed.
type Origin struct {
	SessionID string `json:"sessionId"`
	Language  string `json:"language"`
}

// Plan represents a saved travel plan prepared for the Tatkal opening window.
type Plan struct {
	ID               string    `json:"id"`
	TrainID          string    `json:"trainId"`
	ClassCode        string    `json:"classCode"`
	Date             string    `json:"date"`
	FromCode         string    `json:"fromCode"`
	ToCode           string    `json:"toCode"`
	PassengerIDs     []string  `json:"passengerIds"`
	PaymentMethodID  string    `json:"paymentMethodId"`
	FarePerPassenger int       `json:"farePerPassenger"`
	FallbackOrder    []string  `json:"fallbackOrder"`
	Origin           Origin    `json:"origin"`
	UserID           string    `json:"userId"`
	Status           string    `json:"status"`
	CreatedAt        time.Time `json:"createdAt"`
}

func (p Plan) MarshalJSON() ([]byte, error) {
	type Alias Plan
	passengerIDs := p.PassengerIDs
	if passengerIDs == nil {
		passengerIDs = []string{}
	}
	fallbackOrder := p.FallbackOrder
	if fallbackOrder == nil {
		fallbackOrder = []string{}
	}
	return json.Marshal(&struct {
		Alias
		PassengerIDs  []string `json:"passengerIds"`
		FallbackOrder []string `json:"fallbackOrder"`
		CreatedAt     int64    `json:"createdAt"`
	}{
		Alias:         Alias(p),
		PassengerIDs:  passengerIDs,
		FallbackOrder: fallbackOrder,
		CreatedAt:     p.CreatedAt.UnixMilli(),
	})
}

func (p *Plan) UnmarshalJSON(data []byte) error {
	type Alias Plan
	aux := &struct {
		*Alias
		CreatedAt int64 `json:"createdAt"`
	}{
		Alias: (*Alias)(p),
	}
	if err := json.Unmarshal(data, aux); err != nil {
		return err
	}
	if aux.CreatedAt > 0 {
		p.CreatedAt = time.UnixMilli(aux.CreatedAt)
	}
	if p.PassengerIDs == nil {
		p.PassengerIDs = []string{}
	}
	if p.FallbackOrder == nil {
		p.FallbackOrder = []string{}
	}
	return nil
}

// Store persists and counts saved plans with idempotency deduplication.
type Store interface {
	Create(ctx context.Context, userID, idempotencyKey string, plan Plan) (Plan, bool, error)
	Get(ctx context.Context, id string) (Plan, bool, error)
	Count(ctx context.Context, trainID, classCode, date string) (int, error)
}

type idempotencyEntry struct {
	PlanID    string    `json:"planId"`
	CreatedAt time.Time `json:"createdAt"`
}

type memoryStore struct {
	mu          sync.RWMutex
	plans       map[string]Plan
	idempotency map[string]idempotencyEntry
}

// NewMemoryStore creates an in-memory Store.
func NewMemoryStore() Store {
	return &memoryStore{
		plans:       make(map[string]Plan),
		idempotency: make(map[string]idempotencyEntry),
	}
}

func newPlanID() (string, error) {
	b := make([]byte, 6)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("plans: crypto/rand: %w", err)
	}
	return "plan_" + hex.EncodeToString(b), nil
}

func (s *memoryStore) Create(ctx context.Context, userID, idempotencyKey string, plan Plan) (Plan, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	cleanUser := strings.TrimSpace(userID)
	if cleanUser == "" {
		cleanUser = "guest"
	}
	key := cleanUser + ":" + strings.TrimSpace(idempotencyKey)

	if entry, ok := s.idempotency[key]; ok {
		if time.Since(entry.CreatedAt) < 24*time.Hour {
			if existing, found := s.plans[entry.PlanID]; found {
				return existing, false, nil
			}
		}
	}

	id, err := newPlanID()
	if err != nil {
		return Plan{}, false, err
	}

	now := time.Now().UTC()
	if plan.CreatedAt.IsZero() {
		plan.CreatedAt = now
	}
	plan.ID = id
	plan.UserID = cleanUser
	if plan.Status == "" {
		plan.Status = "saved"
	}
	if plan.PassengerIDs == nil {
		plan.PassengerIDs = []string{}
	}
	if plan.FallbackOrder == nil {
		plan.FallbackOrder = []string{}
	}

	s.plans[id] = plan
	s.idempotency[key] = idempotencyEntry{
		PlanID:    id,
		CreatedAt: now,
	}

	return plan, true, nil
}

func (s *memoryStore) Get(ctx context.Context, id string) (Plan, bool, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	plan, ok := s.plans[strings.TrimSpace(id)]
	if !ok {
		return Plan{}, false, nil
	}
	return plan, true, nil
}

func (s *memoryStore) Count(ctx context.Context, trainID, classCode, date string) (int, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	normTrain := strings.TrimSpace(trainID)
	normClass := strings.ToUpper(strings.TrimSpace(classCode))
	normDate := strings.TrimSpace(date)

	count := 0
	for _, p := range s.plans {
		if normTrain != "" && p.TrainID != normTrain {
			continue
		}
		if normClass != "" && strings.ToUpper(p.ClassCode) != normClass {
			continue
		}
		if normDate != "" && p.Date != normDate {
			continue
		}
		count++
	}
	return count, nil
}

type fileStoreData struct {
	Plans       map[string]Plan             `json:"plans"`
	Idempotency map[string]idempotencyEntry `json:"idempotency"`
}

type fileStore struct {
	*memoryStore
	path string
}

// NewFileStore creates a Store backed by in-memory state and persisted to a JSON file
// on every write using atomic rename. Missing file initializes an empty store.
func NewFileStore(path string) (Store, error) {
	ms := &memoryStore{
		plans:       make(map[string]Plan),
		idempotency: make(map[string]idempotencyEntry),
	}
	fs := &fileStore{
		memoryStore: ms,
		path:        path,
	}

	cleanPath := strings.TrimSpace(path)
	if cleanPath == "" {
		return fs, nil
	}

	raw, err := os.ReadFile(cleanPath)
	if os.IsNotExist(err) {
		return fs, nil
	}
	if err != nil {
		return nil, fmt.Errorf("plans: read file store %q: %w", cleanPath, err)
	}

	var data fileStoreData
	if err := json.Unmarshal(raw, &data); err != nil {
		return nil, fmt.Errorf("plans: decode file store %q: %w", cleanPath, err)
	}

	if data.Plans != nil {
		ms.plans = data.Plans
	}
	if data.Idempotency != nil {
		ms.idempotency = data.Idempotency
	}

	return fs, nil
}

func (fs *fileStore) Create(ctx context.Context, userID, idempotencyKey string, plan Plan) (Plan, bool, error) {
	fs.mu.Lock()
	defer fs.mu.Unlock()

	cleanUser := strings.TrimSpace(userID)
	if cleanUser == "" {
		cleanUser = "guest"
	}
	key := cleanUser + ":" + strings.TrimSpace(idempotencyKey)

	if entry, ok := fs.idempotency[key]; ok {
		if time.Since(entry.CreatedAt) < 24*time.Hour {
			if existing, found := fs.plans[entry.PlanID]; found {
				return existing, false, nil
			}
		}
	}

	id, err := newPlanID()
	if err != nil {
		return Plan{}, false, err
	}

	now := time.Now().UTC()
	if plan.CreatedAt.IsZero() {
		plan.CreatedAt = now
	}
	plan.ID = id
	plan.UserID = cleanUser
	if plan.Status == "" {
		plan.Status = "saved"
	}
	if plan.PassengerIDs == nil {
		plan.PassengerIDs = []string{}
	}
	if plan.FallbackOrder == nil {
		plan.FallbackOrder = []string{}
	}

	fs.plans[id] = plan
	fs.idempotency[key] = idempotencyEntry{
		PlanID:    id,
		CreatedAt: now,
	}

	if strings.TrimSpace(fs.path) != "" {
		if err := fs.saveLocked(); err != nil {
			return Plan{}, false, err
		}
	}

	return plan, true, nil
}

func (fs *fileStore) saveLocked() error {
	data := fileStoreData{
		Plans:       fs.plans,
		Idempotency: fs.idempotency,
	}
	raw, err := json.MarshalIndent(data, "", "  ")
	if err != nil {
		return fmt.Errorf("plans: encode file store: %w", err)
	}

	dir := filepath.Dir(fs.path)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("plans: create directory %q: %w", dir, err)
	}

	tmpFile := fs.path + ".tmp"
	if err := os.WriteFile(tmpFile, raw, 0644); err != nil {
		return fmt.Errorf("plans: write tmp file %q: %w", tmpFile, err)
	}

	if err := os.Rename(tmpFile, fs.path); err != nil {
		_ = os.Remove(fs.path)
		if err2 := os.Rename(tmpFile, fs.path); err2 != nil {
			_ = os.Remove(tmpFile)
			return fmt.Errorf("plans: persist file store %q: %w", fs.path, err2)
		}
	}
	return nil
}
