package gateway

import "net/http"

type timeResponse struct {
	Epoch int64 `json:"epoch"`
}

func (g *Gateway) handleTime(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)
	writeJSON(w, http.StatusOK, timeResponse{Epoch: g.resolveNow(r).UnixMilli()})
}
