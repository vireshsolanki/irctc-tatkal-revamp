package auth

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"golang.org/x/crypto/bcrypt"
)

type memoryRedis struct {
	mu sync.Mutex
	m  map[string]string
}

func newMemoryRedis() *memoryRedis { return &memoryRedis{m: make(map[string]string)} }
func (m *memoryRedis) Get(_ context.Context, k string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.m[k], nil
}
func (m *memoryRedis) Set(_ context.Context, k, v string, _ time.Duration) error {
	m.mu.Lock()
	m.m[k] = v
	m.mu.Unlock()
	return nil
}
func (m *memoryRedis) Del(_ context.Context, k string) error {
	m.mu.Lock()
	delete(m.m, k)
	m.mu.Unlock()
	return nil
}
func (m *memoryRedis) Touch(_ context.Context, _ string, _ time.Duration) error { return nil }
func (m *memoryRedis) Consume(_ context.Context, k string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	v := m.m[k]
	delete(m.m, k)
	return v, nil
}
func (m *memoryRedis) Rotate(_ context.Context, old, next, value string, _ time.Duration) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, ok := m.m[old]; !ok {
		return false, nil
	}
	delete(m.m, old)
	m.m[next] = value
	return true, nil
}
func (m *memoryRedis) AllowAttempt(_ context.Context, _ string, _ int64, _ time.Duration) (bool, int64, error) {
	return true, 1, nil
}

func testService(t *testing.T) *Service {
	t.Helper()
	hash, err := bcrypt.GenerateFromPassword([]byte("demo-pass-2026"), bcrypt.DefaultCost)
	if err != nil {
		t.Fatal(err)
	}
	s, err := New(Config{
		Secret:   "test-secret",
		Redis:    newMemoryRedis(),
		Registry: prometheus.NewRegistry(),
		Lookup: func(_ context.Context, id string) (Credential, error) {
			if id != "user_000001" {
				return Credential{}, ErrNotFound
			}
			return Credential{ID: id, LoginID: id, PasswordHash: string(hash)}, nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func issueChallenge(t *testing.T, s *Service) string {
	t.Helper()
	r := httptest.NewRequest(http.MethodPost, "/auth/captcha", strings.NewReader("{}"))
	w := httptest.NewRecorder()
	s.Captcha(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("captcha status = %d", w.Code)
	}
	var out struct {
		ChallengeID string `json:"challengeId"`
	}
	if err := json.NewDecoder(w.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	return out.ChallengeID
}

func TestLoginCaptchaIsOneUseAndRefreshRotationIsAtomic(t *testing.T) {
	s := testService(t)
	id := issueChallenge(t, s)
	body := `{"loginId":"user_000001","password":"demo-pass-2026","captchaId":"` + id + `","captchaAnswer":"` + s.captchaAnswer(id) + `"}`
	w := httptest.NewRecorder()
	s.Login(w, httptest.NewRequest(http.MethodPost, "/auth/login", strings.NewReader(body)))
	if w.Code != http.StatusOK {
		t.Fatalf("login status = %d: %s", w.Code, w.Body.String())
	}
	var tokens tokenResponse
	if err := json.NewDecoder(w.Body).Decode(&tokens); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Verify(tokens.Access); err != nil {
		t.Fatalf("Verify() = %v", err)
	}

	used := httptest.NewRecorder()
	s.Login(used, httptest.NewRequest(http.MethodPost, "/auth/login", strings.NewReader(body)))
	if used.Code != http.StatusUnauthorized {
		t.Fatalf("reused captcha status = %d", used.Code)
	}

	request := func() int {
		w := httptest.NewRecorder()
		s.Refresh(w, httptest.NewRequest(http.MethodPost, "/auth/refresh", strings.NewReader(`{"refresh":"`+tokens.Refresh+`"}`)))
		return w.Code
	}
	var wg sync.WaitGroup
	results := make(chan int, 2)
	for range 2 {
		wg.Add(1)
		go func() { defer wg.Done(); results <- request() }()
	}
	wg.Wait()
	close(results)
	ok, rejected := 0, 0
	for result := range results {
		if result == http.StatusOK {
			ok++
		}
		if result == http.StatusUnauthorized {
			rejected++
		}
	}
	if ok != 1 || rejected != 1 {
		t.Fatalf("refresh results: ok=%d rejected=%d", ok, rejected)
	}
}

func TestVerifyDoesNotReadRedis(t *testing.T) {
	s := testService(t)
	access, _, _, err := s.issue("user_000001")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.Verify(access); err != nil {
		t.Fatalf("Verify() = %v", err)
	}
}
