package gateway

import (
	"fmt"
	"net/http"
	"path/filepath"
	"testing"
)

func TestReliabilityEndpoints(t *testing.T) {
	h := newHarness(t, harnessOptions{
		seedDir:        "trains-planner",
		reliabilityDir: filepath.Join("..", "..", "testdata", "reliability"),
	})

	// GET reliability for 12902 -> 200 with trainNumber "12902"
	resp := doRequest(t, http.MethodGet, h.url("/api/trains/12902/reliability"), nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET reliability status = %d, body = %s", resp.StatusCode, readBody(t, resp))
	}
	var rec struct {
		TrainNumber string `json:"trainNumber"`
	}
	decodeInto(t, readBody(t, resp), &rec)
	if rec.TrainNumber != "12902" {
		t.Fatalf("expected trainNumber 12902, got %q", rec.TrainNumber)
	}

	// unknown train -> 404
	resp404 := doRequest(t, http.MethodGet, h.url("/api/trains/99999/reliability"), nil)
	if resp404.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown train, got %d", resp404.StatusCode)
	}

	// confirmation for 12902 SL on a running date -> 200 with probability in [0,1]
	confURL := fmt.Sprintf("%s?date=2026-09-05&classCode=SL&quota=TQ", h.url("/api/trains/12902/confirmation"))
	respConf := doRequest(t, http.MethodGet, confURL, nil)
	if respConf.StatusCode != http.StatusOK {
		t.Fatalf("GET confirmation status = %d, body = %s", respConf.StatusCode, readBody(t, respConf))
	}
	var conf confirmationResponse
	decodeInto(t, readBody(t, respConf), &conf)
	if conf.Probability < 0 || conf.Probability > 1 {
		t.Fatalf("expected probability in [0, 1], got %v", conf.Probability)
	}

	// demand -> seats == 70 for SL
	demandURL := fmt.Sprintf("%s?classCode=SL&date=2026-09-05", h.url("/api/trains/12902/demand"))
	respDemand := doRequest(t, http.MethodGet, demandURL, nil)
	if respDemand.StatusCode != http.StatusOK {
		t.Fatalf("GET demand status = %d, body = %s", respDemand.StatusCode, readBody(t, respDemand))
	}
	var dem demandResponse
	decodeInto(t, readBody(t, respDemand), &dem)
	if dem.Seats != 70 {
		t.Fatalf("expected seats == 70 for SL, got %d", dem.Seats)
	}
}
