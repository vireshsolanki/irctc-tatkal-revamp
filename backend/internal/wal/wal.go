package wal

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

type Mutation struct {
	Sequence int64     `json:"sequence"`
	At       time.Time `json:"at"`
	Type     string    `json:"type"`
	Berth    int       `json:"berth"`
	Mask     uint64    `json:"mask"`
	Strategy string    `json:"strategy,omitempty"`
	Seed     int64     `json:"seed,omitempty"`
	Reason   string    `json:"reason,omitempty"`
}

type Snapshot struct {
	Sequence  int64     `json:"sequence"`
	CreatedAt time.Time `json:"created_at"`
	Occupancy []uint64  `json:"occupancy"`
	Frozen    bool      `json:"frozen,omitempty"`
}

type Log struct {
	walPath      string
	snapshotPath string
	mu           sync.Mutex
}

func Open(dir, key string) (*Log, error) {
	if strings.TrimSpace(dir) == "" {
		dir = "data"
	}
	if strings.TrimSpace(key) == "" {
		return nil, fmt.Errorf("wal: key is required")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("wal: create dir %q: %w", dir, err)
	}

	safe := strings.NewReplacer("|", "_", "/", "_", "\\", "_", " ", "_").Replace(key)
	return &Log{
		walPath:      filepath.Join(dir, safe+".wal"),
		snapshotPath: filepath.Join(dir, safe+".snapshot.json"),
	}, nil
}

func (l *Log) Append(m Mutation) error {
	l.mu.Lock()
	defer l.mu.Unlock()

	file, err := os.OpenFile(l.walPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return fmt.Errorf("wal: open %q: %w", l.walPath, err)
	}
	defer file.Close()

	raw, err := json.Marshal(m)
	if err != nil {
		return fmt.Errorf("wal: marshal mutation: %w", err)
	}
	if _, err := file.Write(append(raw, '\n')); err != nil {
		return fmt.Errorf("wal: append mutation: %w", err)
	}
	if err := file.Sync(); err != nil {
		return fmt.Errorf("wal: sync %q: %w", l.walPath, err)
	}
	return nil
}

func (l *Log) SaveSnapshot(snapshot Snapshot) error {
	l.mu.Lock()
	defer l.mu.Unlock()

	raw, err := json.MarshalIndent(snapshot, "", "  ")
	if err != nil {
		return fmt.Errorf("wal: marshal snapshot: %w", err)
	}
	tmp := l.snapshotPath + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o644); err != nil {
		return fmt.Errorf("wal: write snapshot temp: %w", err)
	}
	if err := os.Rename(tmp, l.snapshotPath); err != nil {
		return fmt.Errorf("wal: rename snapshot temp: %w", err)
	}
	return nil
}

func (l *Log) Load() (Snapshot, []Mutation, error) {
	l.mu.Lock()
	defer l.mu.Unlock()

	snapshot, err := l.loadSnapshotUnlocked()
	if err != nil {
		return Snapshot{}, nil, err
	}

	file, err := os.Open(l.walPath)
	if os.IsNotExist(err) {
		return snapshot, nil, nil
	}
	if err != nil {
		return Snapshot{}, nil, fmt.Errorf("wal: open %q: %w", l.walPath, err)
	}
	defer file.Close()

	var mutations []Mutation
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		var mutation Mutation
		if err := json.Unmarshal([]byte(line), &mutation); err != nil {
			return Snapshot{}, nil, fmt.Errorf("wal: decode mutation: %w", err)
		}
		if mutation.Sequence <= snapshot.Sequence {
			continue
		}
		mutations = append(mutations, mutation)
	}
	if err := scanner.Err(); err != nil {
		return Snapshot{}, nil, fmt.Errorf("wal: scan %q: %w", l.walPath, err)
	}

	return snapshot, mutations, nil
}

func (l *Log) loadSnapshotUnlocked() (Snapshot, error) {
	raw, err := os.ReadFile(l.snapshotPath)
	if os.IsNotExist(err) {
		return Snapshot{}, nil
	}
	if err != nil {
		return Snapshot{}, fmt.Errorf("wal: read snapshot %q: %w", l.snapshotPath, err)
	}
	var snapshot Snapshot
	if err := json.Unmarshal(raw, &snapshot); err != nil {
		return Snapshot{}, fmt.Errorf("wal: decode snapshot: %w", err)
	}
	return snapshot, nil
}
