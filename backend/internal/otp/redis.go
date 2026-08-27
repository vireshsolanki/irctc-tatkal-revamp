package otp

import (
	"context"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

type Config struct {
	Addr     string
	Password string
	DB       int
	Prefix   string
}

type Store struct {
	client *redis.Client
	prefix string
}

func Open(cfg Config) (*Store, error) {
	if strings.TrimSpace(cfg.Addr) == "" {
		return nil, fmt.Errorf("otp: redis address is required")
	}
	if cfg.Prefix == "" {
		cfg.Prefix = "tatkal"
	}
	return &Store{
		client: redis.NewClient(&redis.Options{
			Addr:     cfg.Addr,
			Password: cfg.Password,
			DB:       cfg.DB,
		}),
		prefix: cfg.Prefix,
	}, nil
}

func OpenFromEnv() (*Store, error) {
	return Open(Config{
		Addr:     strings.TrimSpace(os.Getenv("REDIS_ADDR")),
		Password: strings.TrimSpace(os.Getenv("REDIS_PASSWORD")),
		DB:       getenvInt("REDIS_DB", 0),
		Prefix:   strings.TrimSpace(os.Getenv("REDIS_PREFIX")),
	})
}

func (s *Store) Close() error {
	if s == nil || s.client == nil {
		return nil
	}
	return s.client.Close()
}

func (s *Store) Ping(ctx context.Context) error {
	if s == nil || s.client == nil {
		return fmt.Errorf("otp: store is not initialised")
	}
	return s.client.Ping(ctx).Err()
}

func (s *Store) IssueChallenge(ctx context.Context, subject, reference string, ttl time.Duration) error {
	return s.client.Set(ctx, s.key("otp", subject), reference, ttl).Err()
}

func (s *Store) VerifyChallenge(ctx context.Context, subject, reference string) (bool, error) {
	value, err := s.client.Get(ctx, s.key("otp", subject)).Result()
	if err == redis.Nil {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if subtleTrim(value) != subtleTrim(reference) {
		return false, nil
	}
	if err := s.client.Del(ctx, s.key("otp", subject)).Err(); err != nil {
		return false, err
	}
	return true, nil
}

func (s *Store) RevokeSession(ctx context.Context, tokenID string, ttl time.Duration) error {
	return s.client.Set(ctx, s.key("revoked", tokenID), "1", ttl).Err()
}

func (s *Store) IsRevoked(ctx context.Context, tokenID string) (bool, error) {
	result, err := s.client.Exists(ctx, s.key("revoked", tokenID)).Result()
	if err != nil {
		return false, err
	}
	return result > 0, nil
}

func (s *Store) AllowAttempt(ctx context.Context, bucket string, limit int64, window time.Duration) (bool, int64, error) {
	key := s.key("throttle", bucket)
	count, err := s.client.Incr(ctx, key).Result()
	if err != nil {
		return false, 0, err
	}
	if count == 1 {
		if err := s.client.Expire(ctx, key, window).Err(); err != nil {
			return false, 0, err
		}
	}
	return count <= limit, count, nil
}

// AuthGet/AuthSet/AuthDel/AuthRotate provide the small atomic surface used by
// authentication. Keys are already namespaced by the caller.
func (s *Store) Get(ctx context.Context, key string) (string, error) {
	return s.client.Get(ctx, s.key("auth", key)).Result()
}
func (s *Store) Set(ctx context.Context, key, value string, ttl time.Duration) error {
	return s.client.Set(ctx, s.key("auth", key), value, ttl).Err()
}
func (s *Store) Del(ctx context.Context, key string) error {
	return s.client.Del(ctx, s.key("auth", key)).Err()
}
func (s *Store) Touch(ctx context.Context, key string, ttl time.Duration) error {
	return s.client.Expire(ctx, s.key("auth", key), ttl).Err()
}
func (s *Store) Consume(ctx context.Context, key string) (string, error) {
	return s.client.GetDel(ctx, s.key("auth", key)).Result()
}
func (s *Store) Rotate(ctx context.Context, oldKey, newKey, value string, ttl time.Duration) (bool, error) {
	script := redis.NewScript(`local v=redis.call('GET',KEYS[1]); if not v then return 0 end; redis.call('DEL',KEYS[1]); redis.call('SET',KEYS[2],ARGV[1],'PX',ARGV[2]); return 1`)
	n, err := script.Run(ctx, s.client, []string{s.key("auth", oldKey), s.key("auth", newKey)}, value, ttl.Milliseconds()).Int()
	return n == 1, err
}

func (s *Store) key(kind, value string) string {
	return s.prefix + ":" + kind + ":" + subtleTrim(value)
}

func subtleTrim(value string) string {
	return strings.TrimSpace(value)
}

func getenvInt(key string, fallback int) int {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
}
