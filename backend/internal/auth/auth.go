package auth

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/prometheus/client_golang/prometheus"
	"golang.org/x/crypto/bcrypt"
)

var ErrNotFound = errors.New("auth: credential not found")

type Credential struct{ ID, LoginID, PasswordHash string }
type Credentials interface {
	LookupCredential(context.Context, string) (Credential, error)
}
type Redis interface {
	Get(context.Context, string) (string, error)
	Set(context.Context, string, string, time.Duration) error
	Del(context.Context, string) error
	Touch(context.Context, string, time.Duration) error
	Consume(context.Context, string) (string, error)
	Rotate(context.Context, string, string, string, time.Duration) (bool, error)
	AllowAttempt(context.Context, string, int64, time.Duration) (bool, int64, error)
}

type Config struct {
	Secret      string
	Mode        string
	Demo        bool
	Credentials Credentials
	Lookup      func(context.Context, string) (Credential, error)
	Redis       Redis
	Now         func() time.Time
	Registry    prometheus.Registerer
}

type Claims struct {
	Sub, JTI  string
	ExpiresAt time.Time
}
type Service struct {
	secret    []byte
	mode      string
	demo      bool
	creds     Credentials
	lookup    func(context.Context, string) (Credential, error)
	redis     Redis
	now       func() time.Time
	denyMu    sync.RWMutex
	deny      map[string]time.Time
	metrics   *Metrics
	captchaMu sync.RWMutex
}
type Metrics struct {
	Logins        *prometheus.CounterVec
	LoginDuration prometheus.Observer
	Refresh       *prometheus.CounterVec
	Verifications *prometheus.CounterVec
	DenySize      prometheus.Gauge
}

func New(cfg Config) (*Service, error) {
	if strings.TrimSpace(cfg.Secret) == "" {
		return nil, errors.New("auth: JWT_SECRET is required")
	}
	mode := strings.ToLower(strings.TrimSpace(cfg.Mode))
	if mode == "" {
		mode = "jwt"
	}
	if mode != "jwt" && mode != "legacy" {
		return nil, fmt.Errorf("auth: unsupported mode %q", mode)
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	r := cfg.Registry
	if r == nil {
		r = prometheus.DefaultRegisterer
	}
	m := &Metrics{
		Logins:        prometheus.NewCounterVec(prometheus.CounterOpts{Name: "auth_logins_total", Help: "Authentication login outcomes"}, []string{"result"}),
		LoginDuration: prometheus.NewHistogram(prometheus.HistogramOpts{Name: "auth_login_duration_seconds", Help: "Login duration"}),
		Refresh:       prometheus.NewCounterVec(prometheus.CounterOpts{Name: "auth_refresh_total", Help: "Refresh outcomes"}, []string{"result"}),
		Verifications: prometheus.NewCounterVec(prometheus.CounterOpts{Name: "auth_verifications_total", Help: "JWT verification outcomes"}, []string{"result"}),
		DenySize:      prometheus.NewGauge(prometheus.GaugeOpts{Name: "auth_denylist_size", Help: "Revoked access tokens"}),
	}
	for _, c := range []prometheus.Collector{m.Logins, m.LoginDuration.(prometheus.Collector), m.Refresh, m.Verifications, m.DenySize} {
		if err := r.Register(c); err != nil {
			if !strings.Contains(err.Error(), "already registered") {
				return nil, err
			}
		}
	}
	s := &Service{secret: []byte(cfg.Secret), mode: mode, demo: cfg.Demo, creds: cfg.Credentials, redis: cfg.Redis, now: cfg.Now, deny: make(map[string]time.Time), metrics: m}
	if cfg.Lookup != nil {
		s.lookup = cfg.Lookup
	}
	if s.lookup == nil && cfg.Credentials != nil {
		s.lookup = cfg.Credentials.LookupCredential
	}
	go s.sweep()
	return s, nil
}

func (s *Service) sweep() {
	ticker := time.NewTicker(time.Minute)
	for now := range ticker.C {
		s.denyMu.Lock()
		for k, v := range s.deny {
			if !now.Before(v) {
				delete(s.deny, k)
			}
		}
		s.metrics.DenySize.Set(float64(len(s.deny)))
		s.denyMu.Unlock()
	}
}
func (s *Service) AccessTTL() time.Duration {
	if s.demo {
		return 8 * time.Minute
	}
	return 15 * time.Minute
}
func randomString(n int) (string, error) {
	b := make([]byte, n)
	if _, e := io.ReadFull(rand.Reader, b); e != nil {
		return "", e
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}
func (s *Service) issue(user string) (string, string, time.Time, error) {
	access, exp, e := s.issueAccess(user)
	if e != nil {
		return "", "", time.Time{}, e
	}
	refresh, e := randomString(32)
	if e != nil {
		return "", "", time.Time{}, e
	}
	if s.redis != nil {
		if e = s.redis.Set(context.Background(), "auth:refresh:"+hash(refresh), user, 7*24*time.Hour); e != nil {
			return "", "", time.Time{}, e
		}
	}
	return access, refresh, exp, nil
}
func (s *Service) issueAccess(user string) (string, time.Time, error) {
	now := s.now()
	exp := now.Add(s.AccessTTL())
	jti, e := randomString(18)
	if e != nil {
		return "", time.Time{}, e
	}
	t := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{"sub": user, "iat": now.Unix(), "exp": exp.Unix(), "jti": jti})
	access, e := t.SignedString(s.secret)
	if e != nil {
		return "", time.Time{}, e
	}
	return access, exp, nil
}
func hash(v string) string { x := sha256.Sum256([]byte(v)); return hex.EncodeToString(x[:]) }
func (s *Service) Verify(raw string) (Claims, error) {
	raw = strings.TrimSpace(strings.TrimPrefix(raw, "Bearer "))
	if raw == "" {
		return Claims{}, errors.New("missing token")
	}
	t, err := jwt.Parse(raw, func(t *jwt.Token) (any, error) {
		if t.Method != jwt.SigningMethodHS256 {
			return nil, errors.New("unexpected signing method")
		}
		return s.secret, nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))
	if err != nil {
		s.metrics.Verifications.WithLabelValues("fail").Inc()
		return Claims{}, err
	}
	m, ok := t.Claims.(jwt.MapClaims)
	if !ok || !t.Valid {
		s.metrics.Verifications.WithLabelValues("fail").Inc()
		return Claims{}, errors.New("invalid token")
	}
	sub, _ := m["sub"].(string)
	jti, _ := m["jti"].(string)
	exp, ok := m["exp"].(float64)
	if !ok || sub == "" || jti == "" {
		s.metrics.Verifications.WithLabelValues("fail").Inc()
		return Claims{}, errors.New("invalid claims")
	}
	c := Claims{Sub: sub, JTI: jti, ExpiresAt: time.Unix(int64(exp), 0)}
	if !s.now().Before(c.ExpiresAt) {
		s.metrics.Verifications.WithLabelValues("fail").Inc()
		return Claims{}, errors.New("expired token")
	}
	s.denyMu.RLock()
	_, revoked := s.deny[jti]
	s.denyMu.RUnlock()
	if revoked {
		s.metrics.Verifications.WithLabelValues("fail").Inc()
		return Claims{}, errors.New("revoked token")
	}
	s.metrics.Verifications.WithLabelValues("ok").Inc()
	return c, nil
}
func (s *Service) Revoke(c Claims) {
	ttl := time.Until(c.ExpiresAt)
	if ttl <= 0 {
		return
	}
	s.denyMu.Lock()
	s.deny[c.JTI] = c.ExpiresAt
	s.metrics.DenySize.Set(float64(len(s.deny)))
	s.denyMu.Unlock()
}

type loginRequest struct {
	LoginID       string `json:"loginId"`
	Password      string `json:"password"`
	CaptchaID     string `json:"captchaId"`
	CaptchaAnswer string `json:"captchaAnswer"`
}
type tokenResponse struct {
	Access    string `json:"access"`
	Refresh   string `json:"refresh"`
	ExpiresAt int64  `json:"expiresAt"`
}

func writeAuthError(w http.ResponseWriter, status int, message, recovery string) {
	writeAuthErrorRetry(w, status, message, recovery, 0)
}
func writeAuthErrorRetry(w http.ResponseWriter, status int, message, recovery string, retryAfter int) {
	w.Header().Set("Cache-Control", "no-store")
	if retryAfter > 0 {
		w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	body := map[string]any{"message": message, "recovery": recovery}
	if retryAfter > 0 {
		body["retryAfter"] = retryAfter
	}
	_ = json.NewEncoder(w).Encode(body)
}
func (s *Service) Login(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	defer func() { s.metrics.LoginDuration.Observe(time.Since(start).Seconds()) }()
	w.Header().Set("Cache-Control", "no-store")
	var in loginRequest
	if json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&in) != nil {
		writeAuthError(w, 400, "Login details are invalid.", "Enter your User ID and password again.")
		return
	}
	id := strings.ToLower(strings.TrimSpace(in.LoginID))
	ip := r.RemoteAddr
	if host, _, e := net.SplitHostPort(r.RemoteAddr); e == nil {
		ip = host
	}
	if ip == "" {
		ip = "unknown"
	}
	if s.redis != nil {
		a, _, e := s.redis.AllowAttempt(r.Context(), "login:account:"+id, 5, time.Minute)
		b, _, e2 := s.redis.AllowAttempt(r.Context(), "login:ip:"+ip, 30, time.Minute)
		if e != nil || e2 != nil {
			writeAuthError(w, 503, "Login is temporarily unavailable.", "Try again when the account service is ready.")
			return
		}
		if !a || !b {
			s.metrics.Logins.WithLabelValues("ratelimited").Inc()
			w.Header().Set("Retry-After", "60")
			writeAuthErrorRetry(w, 429, "Too many login attempts.", "Try again in about a minute.", 60)
			return
		}
	}
	valid := false
	if s.redis != nil && in.CaptchaID != "" {
		stored, e := s.redis.Consume(r.Context(), "auth:captcha:"+strings.TrimSpace(in.CaptchaID))
		mac := hmac.New(sha256.New, s.secret)
		mac.Write([]byte(strings.TrimSpace(in.CaptchaAnswer)))
		valid = e == nil && hmac.Equal([]byte(stored), []byte(hex.EncodeToString(mac.Sum(nil))))
	}
	var cred Credential
	if valid && s.lookup != nil {
		var e error
		cred, e = s.lookup(r.Context(), id)
		if e == nil {
			valid = bcrypt.CompareHashAndPassword([]byte(cred.PasswordHash), []byte(in.Password)) == nil
		}
	}
	if !valid {
		s.metrics.Logins.WithLabelValues("fail").Inc()
		writeAuthError(w, 401, "User ID or password is incorrect.", "Check your details and try again.")
		return
	}
	if s.mode == "legacy" {
		access, exp, e := s.issueAccess(cred.ID)
		if e != nil {
			writeAuthError(w, 503, "Login is temporarily unavailable.", "Try again when the account service is ready.")
			return
		}
		sid, e := randomString(32)
		if e != nil || s.redis == nil {
			writeAuthError(w, 503, "Login is temporarily unavailable.", "Try again when the account service is ready.")
			return
		}
		if e = s.redis.Set(r.Context(), "auth:session:"+sid, cred.ID, 30*time.Minute); e != nil {
			writeAuthError(w, 503, "Login is temporarily unavailable.", "Try again when the account service is ready.")
			return
		}
		refresh, e := randomString(32)
		if e != nil {
			writeAuthError(w, 503, "Login is temporarily unavailable.", "Try again shortly.")
			return
		}
		_ = s.redis.Set(r.Context(), "auth:refresh:"+hash(refresh), cred.ID, 7*24*time.Hour)
		http.SetCookie(w, &http.Cookie{Name: "sid", Value: sid, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: 1800})
		s.metrics.Logins.WithLabelValues("ok").Inc()
		writeJSON(w, 200, tokenResponse{access, refresh, exp.UnixMilli()})
		return
	}
	access, refresh, exp, e := s.issue(cred.ID)
	if e != nil {
		writeAuthError(w, 503, "Login is temporarily unavailable.", "Try again when the account service is ready.")
		return
	}
	s.metrics.Logins.WithLabelValues("ok").Inc()
	writeJSON(w, 200, tokenResponse{access, refresh, exp.UnixMilli()})
}
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func (s *Service) Refresh(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Refresh string `json:"refresh"`
	}
	if json.NewDecoder(r.Body).Decode(&in) != nil || in.Refresh == "" {
		writeAuthError(w, 401, "Session refresh failed.", "Sign in again to continue.")
		return
	}
	if s.redis == nil {
		writeAuthError(w, 503, "Session refresh is unavailable.", "Try again when the account service is ready.")
		return
	}
	old := "auth:refresh:" + hash(in.Refresh)
	user, e := s.redis.Get(r.Context(), old)
	if e != nil || user == "" {
		s.metrics.Refresh.WithLabelValues("fail").Inc()
		writeAuthError(w, 401, "Session refresh failed.", "Sign in again to continue.")
		return
	}
	access, exp, e := s.issueAccess(user)
	if e != nil {
		writeAuthError(w, 503, "Session refresh is unavailable.", "Try again shortly.")
		return
	}
	refresh, e := randomString(32)
	if e != nil {
		writeAuthError(w, 503, "Session refresh is unavailable.", "Try again shortly.")
		return
	}
	ok, e := s.redis.Rotate(r.Context(), old, "auth:refresh:"+hash(refresh), user, 7*24*time.Hour)
	if e != nil || !ok {
		writeAuthError(w, 401, "Session refresh failed.", "Sign in again to continue.")
		return
	}
	s.metrics.Refresh.WithLabelValues("ok").Inc()
	writeJSON(w, 200, tokenResponse{access, refresh, exp.UnixMilli()})
}
func (s *Service) Logout(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Refresh string `json:"refresh"`
	}
	_ = json.NewDecoder(r.Body).Decode(&in)
	if s.redis != nil && in.Refresh != "" {
		_ = s.redis.Del(r.Context(), "auth:refresh:"+hash(in.Refresh))
	}
	if c, e := s.Verify(r.Header.Get("Authorization")); e == nil {
		s.Revoke(c)
	}
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusNoContent)
}

func (s *Service) Auth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.mode == "legacy" {
			sid, _ := r.Cookie("sid")
			if sid == nil || s.redis == nil {
				writeAuthError(w, 401, "Sign in to continue.", "Your session is not available.")
				return
			}
			u, e := s.redis.Get(r.Context(), "auth:session:"+sid.Value)
			if e != nil || u == "" {
				writeAuthError(w, 401, "Sign in to continue.", "Your session has expired.")
				return
			}
			_ = s.redis.Touch(r.Context(), "auth:session:"+sid.Value, 30*time.Minute)
			ctx := context.WithValue(r.Context(), userKey{}, u)
			ctx = context.WithValue(ctx, expiryKey{}, s.now().Add(30*time.Minute))
			next.ServeHTTP(w, r.WithContext(ctx))
			return
		}
		c, e := s.Verify(r.Header.Get("Authorization"))
		if e != nil {
			writeAuthError(w, 401, "Sign in to continue.", "Your session has expired.")
			return
		}
		ctx := context.WithValue(r.Context(), userKey{}, c.Sub)
		ctx = context.WithValue(ctx, expiryKey{}, c.ExpiresAt)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

type userKey struct{}

type expiryKey struct{}

func UserID(ctx context.Context) string { v, _ := ctx.Value(userKey{}).(string); return v }

func ExpiresAt(ctx context.Context) time.Time {
	value, _ := ctx.Value(expiryKey{}).(time.Time)
	return value
}

func (s *Service) Captcha(w http.ResponseWriter, r *http.Request) {
	id, e := randomString(18)
	if e != nil {
		writeAuthError(w, 503, "Verification is unavailable.", "Try again shortly.")
		return
	}
	answer := s.captchaAnswer(id)
	if s.redis == nil {
		writeAuthError(w, 503, "Verification is unavailable.", "Try again shortly.")
		return
	}
	mac := hmac.New(sha256.New, s.secret)
	mac.Write([]byte(answer))
	if e = s.redis.Set(r.Context(), "auth:captcha:"+id, hex.EncodeToString(mac.Sum(nil)), 2*time.Minute); e != nil {
		writeAuthError(w, 503, "Verification is unavailable.", "Try again shortly.")
		return
	}
	expires := s.now().Add(2 * time.Minute).UnixMilli()
	writeJSON(w, 200, map[string]any{"challengeId": id, "expiresAt": expires, "visualUrl": "/auth/captcha/" + id + "/visual", "audioUrl": "/auth/captcha/" + id + "/audio"})
}
func (s *Service) Visual(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	answer := s.captchaAnswer(id)
	svg := `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="52"><rect width="100%" height="100%" fill="#fff7ed"/><text x="18" y="34" font-family="monospace" font-size="24">` + html.EscapeString(answer) + `</text></svg>`
	w.Header().Set("Content-Type", "image/svg+xml")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = io.WriteString(w, svg)
}
func (s *Service) Audio(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "audio/wav")
	w.Header().Set("Cache-Control", "no-store")
	id := r.PathValue("id")
	_, _ = w.Write(wavTone(s.captchaAnswer(id)))
}
func (s *Service) captchaAnswer(id string) string {
	mac := hmac.New(sha256.New, s.secret)
	mac.Write([]byte(id))
	sum := mac.Sum(nil)
	out := ""
	for i := 0; i < 4; i++ {
		out += strconv.Itoa(int(sum[i] % 10))
	}
	return out
}
func wavTone(answer string) []byte {
	const rate = 8000
	if answer == "" {
		answer = "0"
	}
	data := make([]byte, rate/5*len(answer)*2)
	for i := 0; i < len(data)/2; i++ {
		digit := int(answer[(i/(rate/5))/2%len(answer)] - '0')
		v := int16(5000 + digit*500)
		if (i/(rate/20))%2 == 1 {
			v = -v
		}
		binary.LittleEndian.PutUint16(data[i*2:], uint16(v))
	}
	b := make([]byte, 44+len(data))
	copy(b, []byte("RIFF"))
	binary.LittleEndian.PutUint32(b[4:], uint32(len(b)-8))
	copy(b[8:], []byte("WAVEfmt "))
	binary.LittleEndian.PutUint32(b[16:], 16)
	binary.LittleEndian.PutUint16(b[20:], 1)
	binary.LittleEndian.PutUint16(b[22:], 1)
	binary.LittleEndian.PutUint32(b[24:], rate)
	binary.LittleEndian.PutUint32(b[28:], rate*2)
	binary.LittleEndian.PutUint16(b[32:], 2)
	binary.LittleEndian.PutUint16(b[34:], 16)
	copy(b[36:], []byte("data"))
	binary.LittleEndian.PutUint32(b[40:], uint32(len(data)))
	copy(b[44:], data)
	return b
}
func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
