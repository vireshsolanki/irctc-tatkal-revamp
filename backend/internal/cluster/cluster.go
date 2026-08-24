package cluster

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"

	"tatkal/internal/booking"
	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

type Options struct {
	BaseDir            string
	NodeNames          []string
	PaymentLatency     time.Duration
	PaymentFailureRate float64
	TokenKey           string
}

type Node struct {
	Name    string `json:"name"`
	DataDir string `json:"data_dir"`

	Registry *booking.InventoryRegistry `json:"-"`
	Metrics  *metrics.Registry          `json:"-"`
	Tokens   *token.Service             `json:"-"`
	Gateway  payment.Gateway            `json:"-"`
	Legacy   *booking.LegacyService     `json:"-"`
	Revamp   *booking.RevampService     `json:"-"`
}

type NodeStatus struct {
	Name    string                 `json:"name"`
	Leader  bool                   `json:"leader"`
	Shards  []booking.ShardSummary `json:"shards"`
	DataDir string                 `json:"data_dir"`
}

type Status struct {
	Leader string       `json:"leader"`
	Nodes  []NodeStatus `json:"nodes"`
}

type Cluster struct {
	trains []inventory.TrainProfile
	opts   Options

	mu     sync.RWMutex
	nodes  map[string]*Node
	leader string
	store  store.Store
}

func New(trains []inventory.TrainProfile, opts Options) (*Cluster, error) {
	if len(opts.NodeNames) == 0 {
		opts.NodeNames = []string{"D", "B", "C"}
	}
	if opts.BaseDir == "" {
		opts.BaseDir = filepath.Join("data", "cluster")
	}
	if opts.TokenKey == "" {
		opts.TokenKey = "dev-secret"
	}

	if err := os.MkdirAll(opts.BaseDir, 0o755); err != nil {
		return nil, fmt.Errorf("cluster: create base dir: %w", err)
	}

	c := &Cluster{
		trains: trains,
		opts:   opts,
		nodes:  make(map[string]*Node, len(opts.NodeNames)),
		leader: opts.NodeNames[0],
		store:  store.NewMemoryStore(),
	}
	for _, name := range opts.NodeNames {
		node, err := c.buildNode(name)
		if err != nil {
			return nil, err
		}
		c.nodes[name] = node
	}
	return c, nil
}

func (c *Cluster) Leader() *Node {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.nodes[c.leader]
}

func (c *Cluster) Failover(name string) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	if _, ok := c.nodes[name]; !ok {
		return fmt.Errorf("cluster: node %s not found", name)
	}
	c.leader = name
	return nil
}

func (c *Cluster) ReplicateAll() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	leader := c.nodes[c.leader]
	for name, node := range c.nodes {
		if name == c.leader {
			continue
		}
		if err := copyDir(leader.DataDir, node.DataDir); err != nil {
			return err
		}
		reloaded, err := c.buildNode(name)
		if err != nil {
			return err
		}
		c.nodes[name] = reloaded
	}
	return nil
}

func (c *Cluster) Status() Status {
	c.mu.RLock()
	defer c.mu.RUnlock()

	names := make([]string, 0, len(c.nodes))
	for name := range c.nodes {
		names = append(names, name)
	}
	sort.Strings(names)

	status := Status{Leader: c.leader}
	for _, name := range names {
		node := c.nodes[name]
		status.Nodes = append(status.Nodes, NodeStatus{
			Name:    name,
			Leader:  name == c.leader,
			Shards:  node.Registry.Summaries(),
			DataDir: node.DataDir,
		})
	}
	return status
}

func (c *Cluster) buildNode(name string) (*Node, error) {
	dataDir := filepath.Join(c.opts.BaseDir, name)
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return nil, fmt.Errorf("cluster: create node dir for %s: %w", name, err)
	}
	registry, err := booking.NewInventoryRegistry(c.trains, booking.RegistryOptions{
		DataDir:       dataDir,
		SnapshotEvery: 1,
		Store:         c.store,
	})
	if err != nil {
		return nil, fmt.Errorf("cluster: build registry for %s: %w", name, err)
	}
	metricsRegistry := metrics.NewRegistry()
	tokens, err := token.NewService(c.opts.TokenKey)
	if err != nil {
		return nil, fmt.Errorf("cluster: build token service for %s: %w", name, err)
	}
	gateway, err := payment.NewMockGateway(c.opts.PaymentLatency, c.opts.PaymentFailureRate, int64(len(name))*7919)
	if err != nil {
		return nil, fmt.Errorf("cluster: build gateway for %s: %w", name, err)
	}
	legacy, err := booking.NewLegacyService(c.trains, gateway, 3*time.Minute)
	if err != nil {
		return nil, fmt.Errorf("cluster: build legacy service for %s: %w", name, err)
	}
	legacy.SetMetrics(metricsRegistry)
	revamp, err := booking.NewRevampService(registry, gateway, tokens, metricsRegistry, 30*time.Second)
	if err != nil {
		return nil, fmt.Errorf("cluster: build revamp service for %s: %w", name, err)
	}

	return &Node{
		Name:     name,
		DataDir:  dataDir,
		Registry: registry,
		Metrics:  metricsRegistry,
		Tokens:   tokens,
		Gateway:  gateway,
		Legacy:   legacy,
		Revamp:   revamp,
	}, nil
}

func copyDir(src, dst string) error {
	if err := os.MkdirAll(dst, 0o755); err != nil {
		return fmt.Errorf("cluster: create dst dir %q: %w", dst, err)
	}

	return filepath.Walk(src, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(src, path)
		if err != nil {
			return err
		}
		target := filepath.Join(dst, rel)
		if info.IsDir() {
			return os.MkdirAll(target, info.Mode())
		}
		return copyFile(path, target, info.Mode())
	})
}

func copyFile(src, dst string, mode os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return fmt.Errorf("cluster: open src %q: %w", src, err)
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return fmt.Errorf("cluster: create dst %q: %w", dst, err)
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return fmt.Errorf("cluster: copy %q to %q: %w", src, dst, err)
	}
	if err := out.Close(); err != nil {
		return fmt.Errorf("cluster: close dst %q: %w", dst, err)
	}
	return os.Chmod(dst, mode)
}
