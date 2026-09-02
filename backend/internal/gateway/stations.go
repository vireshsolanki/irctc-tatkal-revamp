package gateway

import (
	"net/http"
	"strconv"
	"strings"
)

type stationsResponse struct {
	Stations []stationResult `json:"stations"`
}

func (g *Gateway) handleStations(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)
	if wantsFail(r) {
		writeEnvelope(w, http.StatusServiceUnavailable, "Stations could not be loaded.", "Try again when your connection is ready.")
		return
	}
	limit := 5
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 50 {
			writeEnvelope(w, http.StatusBadRequest, "Station limit must be between 1 and 50.", "Use a smaller station search limit and try again.")
			return
		}
		limit = parsed
	}
	writeJSON(w, http.StatusOK, stationsResponse{Stations: g.stations.search(r.URL.Query().Get("q"), limit)})
}
