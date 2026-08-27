package gateway

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"tatkal/internal/booking"
	"tatkal/internal/token"
)

const (
	sessionStateWarm    = "warm"
	sessionStateExpired = "expired"

	armEntitlement = 4
	armTTL         = 30 * time.Minute
)

// SessionState is the SessionProvider's uniform result shape. Token is only
// populated by Refresh, when a fresh token was issued.
type SessionState struct {
	State     string
	ExpiresAt time.Time
	Token     string
}

// SessionProvider is the seam the auth agent swaps in a later phase: today it
// is backed by hmacSessions (internal/token HMAC bearer verification); later
// it can be backed by real account sessions without touching handlers.
type SessionProvider interface {
	State(ctx context.Context, bearer string, now time.Time) (SessionState, error)
	Refresh(ctx context.Context, bearer string, now time.Time) (SessionState, error)
}

// hmacSessions is the phase-1 SessionProvider: a session is "warm" exactly
// when the bearer token verifies against internal/token's HMAC signature and
// has not expired.
type hmacSessions struct {
	tokens *token.Service
}

func (h *hmacSessions) State(_ context.Context, bearer string, now time.Time) (SessionState, error) {
	bearer = strings.TrimSpace(bearer)
	if bearer == "" {
		return SessionState{State: sessionStateExpired}, nil
	}
	claims, err := h.tokens.Verify(bearer, now)
	if err != nil {
		return SessionState{State: sessionStateExpired}, nil
	}
	return SessionState{State: sessionStateWarm, ExpiresAt: claims.ExpiresAt}, nil
}

// Refresh rotates a still-valid bearer into a fresh 30-minute token with the
// same subject/class. A token that fails verification — expired or
// otherwise invalid — cannot be safely re-issued (internal/token does not
// expose claims without a passing signature+expiry check), so it falls back
// to reporting the session as expired.
func (h *hmacSessions) Refresh(_ context.Context, bearer string, now time.Time) (SessionState, error) {
	bearer = strings.TrimSpace(bearer)
	if bearer == "" {
		return SessionState{State: sessionStateExpired}, nil
	}
	claims, err := h.tokens.Verify(bearer, now)
	if err != nil {
		return SessionState{State: sessionStateExpired}, nil
	}

	expiresAt := now.Add(armTTL)
	fresh, err := h.tokens.Issue(token.Claims{
		Subject:     claims.Subject,
		ClassCode:   claims.ClassCode,
		Entitlement: armEntitlement,
		ExpiresAt:   expiresAt,
	})
	if err != nil {
		return SessionState{State: sessionStateExpired}, nil
	}
	return SessionState{State: sessionStateWarm, ExpiresAt: expiresAt, Token: fresh}, nil
}

type sessionResponseJSON struct {
	State     string `json:"state"`
	ExpiresAt int64  `json:"expiresAt"`
	Token     string `json:"token,omitempty"`
}

func toSessionResponseJSON(result SessionState) sessionResponseJSON {
	resp := sessionResponseJSON{State: result.State, Token: result.Token}
	if result.State == sessionStateWarm {
		resp.ExpiresAt = result.ExpiresAt.UnixMilli()
	}
	return resp
}

func bearerToken(r *http.Request) string {
	const prefix = "Bearer "
	header := strings.TrimSpace(r.Header.Get("Authorization"))
	if strings.HasPrefix(header, prefix) {
		return strings.TrimSpace(strings.TrimPrefix(header, prefix))
	}
	return ""
}

func (g *Gateway) handleSessionGet(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)
	if claims, ok := g.verifyAccessToken(r); ok {
		writeJSON(w, http.StatusOK, toSessionResponseJSON(SessionState{
			State:     sessionStateWarm,
			ExpiresAt: claims.ExpiresAt,
		}))
		return
	}
	result, _ := g.sessions.State(r.Context(), bearerToken(r), g.now())
	writeJSON(w, http.StatusOK, toSessionResponseJSON(result))
}

func (g *Gateway) handleSessionPost(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)
	result, _ := g.sessions.Refresh(r.Context(), bearerToken(r), g.now())
	writeJSON(w, http.StatusOK, toSessionResponseJSON(result))
}

type armRequest struct {
	TrainID   string `json:"trainId"`
	ClassCode string `json:"classCode"`
	Date      string `json:"date"`
}

type armResponse struct {
	Token         string `json:"token"`
	Beacon        string `json:"beacon"`
	ExpiresAt     int64  `json:"expiresAt"`
	Entitlement   int    `json:"entitlement"`
	QueuePosition int    `json:"queuePosition,omitempty"`
}

func (g *Gateway) handleArm(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	if wantsFail(r) {
		writeEnvelope(w, http.StatusServiceUnavailable, "The Ready Room could not be armed.", "Try again in a moment.")
		return
	}

	var req armRequest
	if err := decodeTolerant(r, &req); err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This arm request could not be read.", "Try again.")
		return
	}

	profile, ok := g.byNumber[strings.TrimSpace(req.TrainID)]
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This train could not be found.", "Pick a train from the results list.")
		return
	}
	if _, ok := findClass(profile, req.ClassCode); !ok {
		writeEnvelope(w, http.StatusBadRequest, "This class could not be found.", "Pick a class from the results list.")
		return
	}

	now := g.now()
	expiresAt := now.Add(armTTL)
	subject := fmt.Sprintf("guest-%d", g.guestSeq.Add(1))
	if g.auth != nil {
		claims, ok := g.verifyAccessToken(r)
		if !ok {
			writeEnvelope(w, http.StatusUnauthorized, msgSignInRequired, recoverySignInRequired)
			return
		}
		subject = claims.Sub
	}
	queuePosition := 0
	admission := g.revamp.Admission()
	if g.revamp.OrderPolicy() == booking.OrderRandomised && admission != nil {
		queuePosition = admission.IssuePosition()
	}
	tok, err := g.tokens.Issue(token.Claims{
		Subject:       subject,
		ClassCode:     req.ClassCode,
		Entitlement:   armEntitlement,
		QueuePosition: queuePosition,
		ExpiresAt:     expiresAt,
	})
	if err != nil {
		writeEnvelope(w, http.StatusServiceUnavailable, "The Ready Room could not be armed.", "Try again in a moment.")
		return
	}

	beacon, ok := "", false
	if admission != nil {
		beacon, ok = admission.Current()
	}
	if !ok {
		writeEnvelope(w, http.StatusServiceUnavailable, "The Ready Room could not be armed.", "Try again in a moment.")
		return
	}

	writeJSON(w, http.StatusCreated, armResponse{
		Token:         tok,
		Beacon:        beacon,
		ExpiresAt:     expiresAt.UnixMilli(),
		Entitlement:   armEntitlement,
		QueuePosition: queuePosition,
	})
}
