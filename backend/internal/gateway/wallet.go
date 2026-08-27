package gateway

import (
	"errors"
	"net/http"

	"tatkal/internal/accounts"
)

type walletResponse struct {
	UserID         string `json:"userId"`
	AvailablePaise int64  `json:"availablePaise"`
	HeldPaise      int64  `json:"heldPaise"`
	Currency       string `json:"currency"`
}

func (g *Gateway) handleWallet(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	if g.wallet == nil {
		writeEnvelope(w, http.StatusServiceUnavailable, "RailWallet is unavailable right now.", "Try again in a moment.")
		return
	}

	claims, ok := g.verifyAccessToken(r)
	if !ok {
		writeEnvelope(w, http.StatusUnauthorized, msgSignInRequired, recoverySignInRequired)
		return
	}

	account, err := g.wallet.Balance(r.Context(), claims.Sub)
	if err != nil {
		switch {
		case errors.Is(err, accounts.ErrWalletNotFound):
			writeEnvelope(w, http.StatusNotFound, "Add RailwayCoins before the Tatkal window opens.", "Top up your RailWallet, then return to confirm.")
		default:
			writeEnvelope(w, http.StatusServiceUnavailable, "RailWallet is unavailable right now.", "Try again in a moment.")
		}
		return
	}

	writeJSON(w, http.StatusOK, walletResponse{
		UserID:         claims.Sub,
		AvailablePaise: account.AvailablePaise,
		HeldPaise:      account.HeldPaise,
		Currency:       "INR",
	})
}
