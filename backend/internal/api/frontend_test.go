package api

import (
	"net/http"
	"testing"
)

func TestFrontendAdaptersTimeAndTrains(t *testing.T) {
	server := newTestServer(t, 0)
	defer server.Close()
	resp, err := http.Get(server.URL + "/api/time?now=2026-08-24T10:00:00+05:30")
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("time status = %d", resp.StatusCode)
	}
	resp.Body.Close()
	resp, err = http.Get(server.URL + "/api/trains?from=New")
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("trains status = %d", resp.StatusCode)
	}
	resp.Body.Close()
}

func TestFrontendBookRequiresAuthentication(t *testing.T) {
	server := newTestServer(t, 0)
	defer server.Close()
	req, err := http.NewRequest(http.MethodPost, server.URL+"/api/book", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("book status = %d, want 401", resp.StatusCode)
	}
}

func TestFrontendPNRUnknownUsesContractError(t *testing.T) {
	server := newTestServer(t, 0)
	defer server.Close()
	resp, err := http.Get(server.URL + "/api/pnr/PNR-UNKNOWN")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("pnr status = %d, want 404", resp.StatusCode)
	}
}
