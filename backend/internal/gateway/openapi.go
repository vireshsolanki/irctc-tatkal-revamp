package gateway

import (
	_ "embed"
	"net/http"
)

//go:embed openapi.json
var openapiSpec []byte

const docsHTML = `<!doctype html><html><head><meta charset="utf-8"><title>Platform 10 API</title></head><body><script id="api-reference" data-url="/api/openapi.json"></script><script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script></body></html>`

func (g *Gateway) handleOpenAPI(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "public, max-age=60")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(openapiSpec)
}

func (g *Gateway) handleDocs(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(docsHTML))
}

// OpenAPIHandler returns an http.Handler that serves the OpenAPI specification.
func (g *Gateway) OpenAPIHandler() http.Handler {
	return http.HandlerFunc(g.handleOpenAPI)
}

// DocsHandler returns an http.Handler that serves the interactive API docs.
func (g *Gateway) DocsHandler() http.Handler {
	return http.HandlerFunc(g.handleDocs)
}
