package gateway

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestOpenAPISpec(t *testing.T) {
	var spec struct {
		OpenAPI string                     `json:"openapi"`
		Paths   map[string]map[string]any `json:"paths"`
		Components struct {
			Schemas map[string]any `json:"schemas"`
		} `json:"components"`
	}

	if err := json.Unmarshal(openapiSpec, &spec); err != nil {
		t.Fatalf("failed to unmarshal openapiSpec: %v", err)
	}

	if spec.OpenAPI != "3.1.0" {
		t.Errorf("expected openapi version 3.1.0, got %q", spec.OpenAPI)
	}

	handlerRoutes := []string{
		"GET /api/trains",
		"GET /api/stations",
		"GET /api/time",
		"GET /api/window",
		"GET /api/wallet",
		"POST /api/book",
		"GET /api/pnr/{pnr}",
		"GET /api/trains/{number}/reliability",
		"GET /api/trains/{number}/confirmation",
		"GET /api/trains/{number}/demand",
		"POST /api/plans",
		"GET /api/plans/{id}",
		"GET /api/session",
		"POST /api/session",
		"POST /api/arm",
		"GET /api/ops/dashboard",
		"GET /api/ops/fragmentation",
		"GET /api/ops/waitlist",
		"GET /api/openapi.json",
		"GET /api/docs",
	}

	for _, route := range handlerRoutes {
		parts := strings.SplitN(route, " ", 2)
		method := strings.ToLower(parts[0])
		path := parts[1]

		methods, ok := spec.Paths[path]
		if !ok {
			t.Errorf("path %q missing in openapi spec", path)
			continue
		}
		if _, ok := methods[method]; !ok {
			t.Errorf("method %q missing for path %q in openapi spec", method, path)
		}
	}

	for _, schemaName := range []string{"TrainResult", "Plan", "Error"} {
		if _, ok := spec.Components.Schemas[schemaName]; !ok {
			t.Errorf("components.schemas missing %q", schemaName)
		}
	}
}

func TestOpenAPIHandlers(t *testing.T) {
	h := newHarness(t, harnessOptions{})

	// Test GET /api/openapi.json
	resOpenAPI, err := h.server.Client().Get(h.server.URL + "/api/openapi.json")
	if err != nil {
		t.Fatalf("GET /api/openapi.json failed: %v", err)
	}
	defer resOpenAPI.Body.Close()

	if resOpenAPI.StatusCode != http.StatusOK {
		t.Errorf("GET /api/openapi.json status = %d, want 200", resOpenAPI.StatusCode)
	}
	if ct := resOpenAPI.Header.Get("Content-Type"); !strings.Contains(ct, "application/json") {
		t.Errorf("GET /api/openapi.json Content-Type = %q, want application/json", ct)
	}

	// Test GET /api/docs
	resDocs, err := h.server.Client().Get(h.server.URL + "/api/docs")
	if err != nil {
		t.Fatalf("GET /api/docs failed: %v", err)
	}
	defer resDocs.Body.Close()

	if resDocs.StatusCode != http.StatusOK {
		t.Errorf("GET /api/docs status = %d, want 200", resDocs.StatusCode)
	}
	if ct := resDocs.Header.Get("Content-Type"); !strings.Contains(ct, "text/html") {
		t.Errorf("GET /api/docs Content-Type = %q, want text/html", ct)
	}
	body, err := io.ReadAll(resDocs.Body)
	if err != nil {
		t.Fatalf("read /api/docs body: %v", err)
	}
	if !strings.Contains(string(body), "api-reference") {
		t.Errorf("GET /api/docs body does not contain 'api-reference': %s", string(body))
	}
}
