package gateway

import (
	"math"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// RateLimitConfig configures per-IP rate limiting on public search endpoints.
type RateLimitConfig struct {
	Requests int
	Window   time.Duration
	Enabled  bool
}

type ipBucket struct {
	tokens    float64
	updatedAt time.Time
	lastSeen  time.Time
}

type ipLimiter struct {
	mu         sync.Mutex
	capacity   int
	refillRate float64
	window     time.Duration
	enabled    bool
	now        func() time.Time
	lastSweep  time.Time
	buckets    map[string]*ipBucket
}

func newIPLimiter(cfg *RateLimitConfig, clock func() time.Time) *ipLimiter {
	if clock == nil {
		clock = time.Now
	}
	if cfg == nil {
		return &ipLimiter{
			capacity:   60,
			window:     time.Minute,
			refillRate: 60.0 / 60.0,
			enabled:    true,
			now:        clock,
			buckets:    make(map[string]*ipBucket),
		}
	}

	cap := cfg.Requests
	if cap <= 0 {
		cap = 60
	}
	win := cfg.Window
	if win <= 0 {
		win = time.Minute
	}
	enabled := cfg.Enabled
	if !enabled && (cfg.Requests > 0 || cfg.Window > 0) {
		enabled = true
	}

	return &ipLimiter{
		capacity:   cap,
		window:     win,
		refillRate: float64(cap) / win.Seconds(),
		enabled:    enabled,
		now:        clock,
		buckets:    make(map[string]*ipBucket),
	}
}

func (l *ipLimiter) allow(key string) (ok bool, retryAfter int) {
	if l == nil || !l.enabled {
		return true, 0
	}

	normalized := strings.TrimSpace(key)
	if normalized == "" {
		normalized = "unknown"
	}

	now := l.now()
	l.mu.Lock()
	defer l.mu.Unlock()

	if l.lastSweep.IsZero() || now.Sub(l.lastSweep) >= time.Minute {
		for candidate, b := range l.buckets {
			if now.Sub(b.lastSeen) > 5*time.Minute {
				delete(l.buckets, candidate)
			}
		}
		l.lastSweep = now
	}

	b := l.buckets[normalized]
	if b == nil {
		l.buckets[normalized] = &ipBucket{
			tokens:    float64(l.capacity - 1),
			updatedAt: now,
			lastSeen:  now,
		}
		return true, 0
	}

	elapsed := now.Sub(b.updatedAt).Seconds()
	if elapsed > 0 {
		b.tokens += elapsed * l.refillRate
		if b.tokens > float64(l.capacity) {
			b.tokens = float64(l.capacity)
		}
		b.updatedAt = now
	}
	b.lastSeen = now

	if b.tokens < 1.0 {
		needed := 1.0 - b.tokens
		retrySec := int(math.Ceil(needed / l.refillRate))
		if retrySec < 1 {
			retrySec = 1
		}
		return false, retrySec
	}

	b.tokens -= 1.0
	return true, 0
}

func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		first := strings.TrimSpace(parts[0])
		if first != "" {
			if host, _, err := net.SplitHostPort(first); err == nil {
				return host
			}
			return first
		}
	}
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}

func (g *Gateway) limited(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if g.limiter == nil || !g.limiter.enabled {
			next(w, r)
			return
		}
		key := clientIP(r)
		ok, retryAfter := g.limiter.allow(key)
		if !ok {
			w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
			writeEnvelopeRetry(w, http.StatusTooManyRequests, "Too many requests.", "Wait a minute and try again.", retryAfter)
			return
		}
		next(w, r)
	}
}
