package gateway

import (
	"net/http"

	authsvc "tatkal/internal/auth"
)

const (
	msgSignInRequired      = "Sign in to continue."
	recoverySignInRequired = "Your session has expired."
)

func (g *Gateway) verifyAccessToken(r *http.Request) (authsvc.Claims, bool) {
	if g == nil || g.auth == nil {
		return authsvc.Claims{}, false
	}
	claims, err := g.auth.Verify(bearerToken(r))
	if err != nil {
		return authsvc.Claims{}, false
	}
	return claims, true
}
