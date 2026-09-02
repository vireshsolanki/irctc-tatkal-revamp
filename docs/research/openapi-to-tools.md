# OpenAPI → Tools → Agent: Research for Platform 10's Planner Agent

**Scope.** Platform 10 has a Go 1.25 stdlib (`net/http`) backend with real endpoints (`/api/trains`, `/api/window`, `/api/arm`, `/api/book`, `/api/pnr/{pnr}`), 50 real trains, Postgres (accounts) + DynamoDB (inventory), and a Next.js 16 App Router frontend (TypeScript, TanStack Query, Zustand). The next phase adds a multilingual LLM "planner agent" (voice via Sarvam AI) that discovers and books trains through tools. This doc researches the fastest path from "Go handlers" to "agent-callable tools" that still reads as engineered, not hacked — spec-first, one source of truth, mockable, judge-legible.

**TL;DR recommendation** (expanded in §6): rewrite handlers with **Huma v2** on `net/http` (stdlib router via `humago`) → OpenAPI 3.1 is generated automatically, no separate step. Feed that spec straight into **`openapi-mcp-generator`** to scaffold a Node/TypeScript MCP server (Streamable HTTP) as a fallback demo path, but for the actual submission **hand-roll 3–6 tools in the Next.js API route using the Vercel AI SDK's `tool()` with Zod schemas**, calling your own REST endpoints internally — this is less code than running a second MCP process for a 3-day hackathon, and it still lets you *say* "OpenAPI-driven" because the Zod schemas are generated from (or checked against) the same Huma spec. Keep a real MCP server (via the generator) as a side artifact for the demo/judging narrative ("here's the same spec also running an MCP Inspector session") without making it the hot path the UI depends on. Mock railway-realism fields (delay, confirmation probability, special-train flag) with **Prism running against the same OpenAPI file**, extended with a tiny seeded-random fault-injection middleware in front of it.

---

## 1. Producing an OpenAPI 3.1 spec from the Go stdlib backend

### 1.1 The four approaches

| Approach | How it works | OpenAPI version | Router support | Validation | Codegen output | Maturity |
|---|---|---|---|---|---|---|
| **(a) Spec-first + `oapi-codegen`** | You hand-write `openapi.yaml`, run `oapi-codegen` to generate server interfaces (`ServerInterface`), types, and a `net/http`-compatible `oapi-codegen/nethttp-middleware` validator; you implement the interface. | 3.0 and 3.1 input accepted | Echo, Chi, Gin, Gorilla/Mux, Iris, Fiber, **and stdlib `net/http`** natively | Optional `strict-server` + `oapi-codegen/oapi-codegen/pkg/chi-middleware` or `nethttp-middleware` (via `kin-openapi`) validates requests/responses against the spec at runtime | Go types, `ServerInterface`, router registration, optional client | Very mature, CNCF-adjacent ecosystem, requires Go 1.25+ to build |
| **(b) Code-first `huma`** | You write Go handler functions with typed `Input`/`Output` structs (tags like `query:"from" doc:"..."`); `huma.Register` binds them to a router and **derives OpenAPI 3.1 + JSON Schema from the struct tags at runtime**, no separate generation step. | 3.1 natively (it's built around JSON Schema, not 3.0) | Framework-agnostic via adapters — `humago` = stdlib `net/http.ServeMux` (Go 1.22+), plus `humachi`, `humagin`, `humaecho`, etc. | Built-in: request parsing/validation is *how* the framework works — invalid input never reaches your handler | The OpenAPI JSON/YAML is generated in-process, served automatically, with docs UI | Actively maintained (danielgtaylor/huma), smaller community than oapi-codegen but purpose-built for exactly this workflow |
| **(c) `swaggo/swag`** | You annotate existing handlers with special `// @Summary`, `// @Param`, `// @Success` comments; `swag init` parses comments via AST and emits `docs/swagger.json`. | Primarily targets Swagger 2.0 / OpenAPI 3.0 output (not natively 3.1) | Works with any router since it just reads comments — you keep your existing `net/http` code untouched | None — it is docs-generation only, not request validation | `docs.go`, `swagger.json`, `swagger.yaml`; ships `http-swagger` middleware to serve Swagger UI | Very mature, huge adoption, but comment-annotation syntax is verbose and easy to let drift from the real handler signature since nothing enforces it |
| **(d) `ogen`** | Fully spec-first, schema-first code generator: point it at an OpenAPI 3 file, it generates a complete typed server + client + JSON marshal/unmarshal code (no `encoding/json` reflection) plus OpenTelemetry hooks. | 3.0/3.1 input | Generates its own low-level HTTP server bindings; can be mounted into `net/http` but the ergonomics assume you use its generated `Server` type as the handler | Built-in, generated validation matching the schema (min/max/pattern/etc.) | The most code of any option here — full client, server, faker, examples | Newer, smaller community, best when performance/zero-reflection JSON matters more than developer familiarity |

### 1.2 Recommendation for "existing handlers, minimal churn, 2–3 days": **Huma v2**

Why Huma over the others for this specific situation:

- **No separate generation step, no drift.** `oapi-codegen` and `ogen` require you to maintain a YAML file (or regenerate Go types) and re-run codegen every time a field changes — an extra step a 3-day hackathon team will forget under deadline pressure. `swaggo` requires hand-synced comments that nothing checks. Huma's spec *is* the Go code — the struct tags on `Input`/`Output` are the single source of truth, so there's no possibility of the OpenAPI page lying about what `/api/trains` actually returns.
- **It bolts onto the existing stdlib router.** `humago.New(mux, huma.DefaultConfig(...))` wraps a plain `*http.ServeMux` you already have; the team keeps `net/http` idioms and doesn't adopt a new router or framework mid-hackathon.
- **Validation is free.** Query param types, enums (`enum:"1A,2A,3A,SL,GN"` for `quota`), min/max, required fields are all enforced before your handler runs — you don't write a `if quota == "" { 400 }` block by hand, and the agent gets clean 422s with field-level errors instead of panics.
- **Docs UI ships out of the box.** `config.DocsPath` (default `/docs`) serves Stoplight Elements, or set `config.DocsRenderer = huma.DocsRendererScalar` for Scalar, with no extra package. This alone saves the "serve Scalar/Swagger UI from Go" sub-task in §1.3.
- **3.1 is what MCP-adjacent tooling wants anyway.** oapi-codegen and swag default toward 3.0-shaped output; Huma is 3.1-native (full JSON Schema, `type: ["string","null"]` etc.), which downstream OpenAPI→MCP generators (openapi-mcp-generator, FastMCP, Speakeasy) all parse without special-casing.

When to reach for oapi-codegen instead: if the team already has a hand-maintained `openapi.yaml` that's the contractual source of truth (e.g., frontend codegen depends on it, or a partner consumes it) — spec-first makes more sense when the spec must exist independently of the Go code. For Platform 10, the Go handlers *are* the source of truth today, so code-first (Huma) is less total work.

### 1.3 Example: `GET /api/trains?from&to&date&quota` in Huma

```go
package main

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
)

// TrainsInput binds and validates query params from the request.
type TrainsInput struct {
	From  string `query:"from" required:"true" minLength:"3" example:"NDLS" doc:"Origin station code"`
	To    string `query:"to" required:"true" minLength:"3" example:"BCT" doc:"Destination station code"`
	Date  string `query:"date" required:"true" format:"date" example:"2026-09-10" doc:"Journey date (YYYY-MM-DD)"`
	Quota string `query:"quota" enum:"GN,TQ,LD,SS" default:"GN" doc:"Booking quota: GN=General, TQ=Tatkal, LD=Ladies, SS=Senior citizen"`
}

type Train struct {
	Number         string  `json:"number" example:"12951" doc:"5-digit train number"`
	Name           string  `json:"name" example:"Mumbai Rajdhani"`
	DepartsAt      string  `json:"departs_at" example:"16:35"`
	ArrivesAt      string  `json:"arrives_at" example:"08:35"`
	DurationMin    int     `json:"duration_min" example:"960"`
	AvailableSeats int     `json:"available_seats" example:"42"`
	ConfirmProb    float64 `json:"confirm_probability" minimum:"0" maximum:"1" example:"0.78" doc:"Modeled probability this booking confirms, 0-1"`
	DelayMin       int     `json:"typical_delay_min" example:"12" doc:"Median historical delay in minutes"`
	IsSpecial      bool    `json:"is_special_train" example:"false"`
}

type TrainsOutput struct {
	Body struct {
		Trains []Train `json:"trains"`
	}
}

func addTrainRoutes(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "search-trains",
		Method:      http.MethodGet,
		Path:        "/api/trains",
		Summary:     "Search trains between two stations",
		Description: "Returns trains running on the given date between `from` and `to`, with seat " +
			"availability and reliability signals for the requested quota.",
		Tags: []string{"Trains"},
	}, func(ctx context.Context, input *TrainsInput) (*TrainsOutput, error) {
		trains, err := searchTrains(ctx, input.From, input.To, input.Date, input.Quota) // existing logic
		if err != nil {
			return nil, huma.Error502BadGateway("upstream lookup failed", err)
		}
		resp := &TrainsOutput{}
		resp.Body.Trains = trains
		return resp, nil
	})
}

func main() {
	mux := http.NewServeMux()
	api := humago.New(mux, huma.DefaultConfig("Platform 10 API", "1.0.0"))
	// Optional: switch docs renderer from the default Stoplight Elements.
	// api.OpenAPI().Info... // huma.DefaultConfig already wires /openapi.json + /openapi.yaml + /docs
	addTrainRoutes(api)
	http.ListenAndServe(":8080", mux)
}
```

`huma.DefaultConfig` registers `/openapi.json`, `/openapi.yaml`, and a `/docs` HTML page automatically — nothing else to wire up. To use Scalar specifically instead of the default Stoplight Elements renderer:

```go
config := huma.DefaultConfig("Platform 10 API", "1.0.0")
config.DocsRenderer = huma.DocsRendererScalar // or huma.DocsRendererSwaggerUI
api := humago.New(mux, config)
```

If you'd rather hand-roll the docs page (e.g., to theme it), disable the built-in route with `config.DocsPath = ""` and serve a static HTML shell that loads `@scalar/api-reference` from a CDN pointed at `/openapi.json` — Go community packages like `github.com/MarceloPetrucio/go-scalar-api-reference` and `github.com/prongbang/goscalar` wrap this pattern if you want a Go-native helper instead of raw HTML.

### 1.4 Effort estimate for §1

Migrating 5 existing handlers (`/api/trains`, `/api/window`, `/api/arm`, `/api/book`, `/api/pnr/{pnr}`) to Huma-registered operations, with proper `Input`/`Output` structs and doc tags: **0.5–1 day**, mostly mechanical — the business logic bodies move unchanged into the closures. Docs + `/openapi.json` come free.

---

## 2. OpenAPI → agent tools / MCP: least-code paths

### 2.1 Comparison table

| Option | What it is | Maturity | Transport | Auth | Effort (hackathon) | Gotchas |
|---|---|---|---|---|---|---|
| **(a) `openapi-mcp-generator`** (npm, `harsha-iiiv`) | CLI: `npx openapi-mcp-generator --input openapi.json --output ./mcp-server` scaffolds a full Node/TS MCP **proxy** server — every operation becomes a tool with a Zod-validated input schema, forwarding the call to your real REST API. | Active, npm-published, v3.x | stdio, SSE (via Hono), or **Streamable HTTP** — pick at generation time | API key / Bearer / Basic / OAuth2 via env vars, taken from the spec's `securitySchemes` | **Lowest** — one CLI command + `npm install` + `npm run build`; ~30 min including auth wiring | One tool per operation → tool bloat if the spec has many endpoints (fine here, only 5); generated descriptions are only as good as your `summary`/`description` fields, so write those well in Huma; it's a separate Node process to run/deploy alongside the Go binary |
| **(b) FastMCP `FastMCP.from_openapi`** (Python) | `FastMCP.from_openapi(openapi_spec=spec, client=httpx_client, route_maps=[...])` builds an in-process MCP server from the spec + an `httpx.AsyncClient` that actually calls your API. `RouteMap(pattern=..., tags=..., mcp_type=MCPType.TOOL\|RESOURCE\|EXCLUDE)` lets you allow-list/deny-list/rename routes before exposing them. | Very active (FastMCP 3.0 reached GA Feb 2026); the most ergonomic of the auto-generators | stdio, SSE, Streamable HTTP (`mcp.run(transport="http")`) | Pass auth via the `httpx.AsyncClient`'s default headers, or per-request via FastMCP's auth middleware | **Low-medium** — requires standing up a Python process/venv; ~1–2 hrs including route maps | Route-map precedence rules take a read to get right (custom maps apply first, defaults after — a stray catch-all `RouteMap(mcp_type=MCPType.EXCLUDE)` at the end turns this into an allow-list); pulls in a Python runtime the rest of the stack doesn't otherwise have |
| **(c) `mcp-openapi-proxy`** (Python, `matthewhand`) and siblings (`electrocucaracha/mcp-openapi-proxy`, `gujord/openapi-mcp`) | Config-driven proxy: point an env var at your OpenAPI URL, it dynamically exposes operations as tools without a generation/build step — spec is read at *runtime*, not compile time. | Smaller, less active than (a)/(b); several forks with overlapping names cause confusion — verify which repo before depending on it | Mostly stdio-first; HTTP variants vary by fork | API key via env vars | Low, but riskier for a demo (dynamic parsing at runtime is one more thing that can silently misbehave right before judging) | Fragmented ecosystem (multiple same-named forks); worse documentation than (a)/(b); no build step means no compile-time guarantee the spec is even valid |
| **(d) Speakeasy / Stainless generated MCP servers** | Point their SaaS/CLI at your OpenAPI spec; both auto-regenerate a TypeScript MCP server whenever the spec changes ("merge-conflict-free" diffs), deployable to Cloudflare Workers, Docker, or npm. Stainless specifically defaults to a **"code mode"** architecture — 2 tools total (a code-execution tool + a docs-search tool) instead of one tool per endpoint, which they argue is far more token-efficient at scale. | Both are commercial, production-grade platforms (Speakeasy publicly documents lessons from 50+ generated MCP servers) | Streamable HTTP (Cloudflare Workers/Docker deploy targets) | Full — API keys, OAuth passthrough, per-tool scopes | Medium — requires an account/CLI login, spec upload, ~1–2 hrs, but heavier than needed for 5 endpoints | Overkill for a 5-endpoint hackathon API; the "auto-regenerate on spec change" pitch matters at API-surface scale, not here; adds an external SaaS dependency into your demo's critical path |
| **(e) API gateways with API→MCP (Kong, Apigee, Zuplo, Gravitee)** | Enterprise API gateways added "MCP Gateway" products in 2025–2026: Zuplo's is the most purpose-built (OAuth 2.1, virtual MCP servers scoped per team, governance); Kong bolts MCP onto its existing AI-Gateway/plugin framework; Apigee scatters MCP-adjacent features across its policy engine; Gravitee 4.10 added an AI Gateway with AI IAM. | Production-grade, enterprise-focused | Streamable HTTP / SSE at the gateway edge | Full OAuth 2.1, RBAC, per-team scoping — this is the point of a gateway | **High** — provisioning an account, a gateway instance, and policy config is disproportionate to a 3-day hackathon with 5 endpoints | Wrong tool for this job's scale; the value (governance across *many* APIs and *many* teams) doesn't exist yet for Platform 10; do not pursue for the hackathon, worth a one-line mention for judges as "the production-scale answer" |
| **(f) Hand-rolled Go MCP server in the same binary** — official `github.com/modelcontextprotocol/go-sdk` or `mark3labs/mcp-go` | Write 5 `mcp.Tool` registrations by hand in Go, each with a JSON-schema input and a handler that calls your existing service functions directly (no HTTP round-trip to yourself) or calls your own REST endpoints. Mount as a `net/http.Handler` (`NewStreamableHTTPHandler` in the official SDK; `server.NewStreamableHTTPServer(s)` in mark3labs) at e.g. `/mcp` in the *same* `ServeMux` that serves `/api/*` and `/openapi.json`. | Official SDK: new (maintained by Anthropic + Google, active development, Streamable HTTP support landed via `examples/http/main.go`). `mark3labs/mcp-go`: older, larger community, broader transport support (stdio/SSE/Streamable HTTP), widely used in production Go MCP servers today. | **Streamable HTTP** (both), also stdio for local dev/inspector use | Whatever your `net/http` middleware chain already does — same JWT/session middleware you use for `/api/*` wraps `/mcp` too, since it's the same mux | **Low-medium** — no codegen, but ~5 tool structs + handlers to write by hand; ~3–4 hrs for 5 tools if you're deliberate about descriptions | Manual schema-writing means the tool schema *can* drift from the OpenAPI spec if you're not careful — mitigate by generating the Go structs' JSON Schema from the same `Input` types Huma already validates against, so both are derived from one struct; no auto-regeneration when handlers change (you edit both call sites) |
| **(g) Vercel AI SDK: MCP client vs. direct `tool()`** | Two sub-choices for the *frontend/agent side*, not the server side: (g1) `experimental_createMCPClient({ transport })` connects to any MCP server (from a–f) and auto-converts its tools into AI-SDK tools — zero per-tool code, but adds a network hop + a second process to keep alive; (g2) defining tools directly with `tool({ description, inputSchema: z.object(...), execute })` inside the Next.js route handler, calling your REST API (or DB) straight from `execute` — no MCP server at all. | Both stable in AI SDK v5 (g1 is `experimental_` — API may shift in a point release) | g1: whatever the target MCP server speaks (stdio/SSE/Streamable HTTP). g2: no MCP transport at all — it's just a function call | g1: inherits the MCP server's auth. g2: whatever your Next.js route already has (session cookie, etc.) | g1: near-zero if a Streamable-HTTP MCP server already exists (from a/f) — a few lines to instantiate the client and spread its tools into `streamText({ tools })`. g2: **lowest overall for a hackathon** — no separate server, no transport, no extra deploy target | g1 adds latency (extra hop) and a process/liveness dependency that can fail mid-demo; g2 means you are *not* literally serving MCP — you're reusing the OpenAPI-derived Zod schemas for docs-narrative consistency without paying MCP's protocol tax |

### 2.2 Primary path + fallback for Platform 10

**Primary (what the demo actually runs on):** **(f) → (g2)** — hand-roll a small Go MCP server (mark3labs/mcp-go, since its docs/examples for mounting a `StreamableHTTPServer` as a plain `net/http.Handler` are the most turnkey) exposing the 5–7 tools at `/mcp` in the same binary as the REST API, **and** define the same tools again as native Vercel AI SDK `tool()` calls in the Next.js route handler that hit the REST endpoints directly (g2). Both draw their Zod/JSON-Schema shapes from the Huma-generated OpenAPI spec (copy field names/enums/docs across, or generate Zod types from `/openapi.json` with `openapi-typescript` + a light manual wrap — see §4 for the equivalent flow on the mock side). The **UI's hot path uses (g2)** — no extra process, no network hop, fastest and most reliable for a live demo. The **Go `/mcp` endpoint from (f) exists for the judge story**: open MCP Inspector (`npx @modelcontextprotocol/inspector`), point it at `http://localhost:8080/mcp` with Streamable HTTP transport, and show the same 5 tools, generated from the same spec, independently callable outside your own UI. This is the cheapest way to make "one spec drives everything" *demonstrably true* rather than just claimed.

**Fallback (if (f) runs short on time):** **(a) `openapi-mcp-generator`** against `/openapi.json` — one CLI command, ~30 minutes, gets you a real Streamable-HTTP MCP server as a separate Node process. Point MCP Inspector at that instead. Skip the hand-rolled Go MCP server entirely and just keep (g2) as the UI's hot path; mention in the writeup that the generator output *could* replace the hand-written tools 1:1 if the API surface grows.

**Do not build for this hackathon:** (c) mcp-openapi-proxy (too fragmented/undermaintained to trust live), (d) Speakeasy/Stainless (commercial onboarding overhead disproportionate to 5 endpoints, though worth namedropping as "how you'd do this at 50+ endpoints"), (e) API gateways (wrong scale entirely).

---

## 3. Agent runtime for the Next.js app

### 3.1 Framework comparison for "chat UI + tools + streaming + structured plan output + optional MCP client"

| Framework | Chat UI hook | Tool calling | Streaming | Structured output | MCP client | Total code for MVP |
|---|---|---|---|---|---|---|
| **Vercel AI SDK v5** (`ai` + `@ai-sdk/anthropic` + `@ai-sdk/react`) | `useChat()` — batteries-included React hook, SSE-based streaming protocol as of v5 (replacing the old text-stream protocol) | `tool({ inputSchema: zod, execute })` inline in `streamText`; multi-step loops via `stopWhen: stepCountIs(n)` (formerly `maxSteps`); `prepareStep` lets you swap model/tools/system-prompt per step | Native, first-class — `streamText(...).toUIMessageStreamResponse()` streams text **and typed tool-call/tool-result parts** to `useChat`'s `message.parts` array for "generative UI" | `generateObject({ schema: zod })` or `streamText({ ..., experimental_output: Output.object({ schema }) })` for a structured "plan" alongside/after tool calls | `experimental_createMCPClient({ transport })` — auto-discovers remote tools and merges them into the same `tools` object passed to `streamText` | **Least code of all options** — a ~40-line route handler (below) plus `useChat()` in a client component is a complete working chat-with-tools UI |
| **Anthropic SDK direct + tool runner** (`@anthropic-ai/sdk`, `beta.messages.toolRunner` or manual loop) | None — you build the SSE/streaming plumbing to the client yourself, or hand-roll a `useChat`-equivalent | Native `tools` param on `messages.create`; Anthropic's SDK ships a "tool runner" helper that loops tool_use → tool_result automatically | Native `stream: true`, but you own the wire format from Next.js route → browser (no pre-built UI-message protocol) | You define the JSON schema yourself and parse `tool_use` blocks, or use the same tool-runner with a "final answer" tool | Not built in — you'd wire the official MCP TypeScript SDK client yourself | More code than AI SDK for the same UX — you're rebuilding what `useChat` + `toUIMessageStreamResponse` already do, in exchange for being closer to the raw Anthropic API surface (extended thinking blocks, fine-grained cache_control) |
| **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk`) | No React hook — it's the harness that powers Claude Code (file tools, bash, permission system) repurposed as a programmable agent loop, Python/TS | Built-in agent loop with permission gating, subagents, hooks — very different mental model from "define 3 tools for a domain API" | Streams agent turns/events, not a drop-in UI-message stream for `useChat` | Not schema-first in the same way; oriented around freeform multi-turn agentic tasks (coding-assistant shaped) | First-class MCP client support (it's literally what Claude Code uses) | Overkill and the wrong shape here — it's built for "give an agent a sandbox and let it work autonomously," not "constrained domain agent picks from 5 travel-booking tools and renders a UI" |
| **LangGraph.js** | No hook; you'd pair it with your own SSE bridge or the AI SDK's UI layer on top | Explicit graph nodes/edges; tool calling is a node type; very controllable but verbose for a simple linear tool-use loop | Streaming supported via LangGraph's own streaming modes, needs bridging to `useChat`-style UI | You define state schemas (often Zod/Pydantic) per node | Community MCP adapters exist, not first-party polish | Justified when you need explicit branching/checkpointed state/multi-agent topologies — not needed for "search trains → pick one → check window → arm → book," which is naturally a short linear tool loop |
| **Mastra** | Own React primitives, workflow-engine framing, Node-first opinionated deploy story | Tool definitions with Zod, workflow steps | Supported, but it's a different framework to learn end-to-end vs. incrementally adding to Next.js | Native workflow "step output schema" concept | MCP support exists | Good if you were building the whole app around Mastra's workflow engine from day one; adopting it mid-hackathon on top of an existing Next.js app is more migration than the remaining time budget supports |

**Verdict: Vercel AI SDK v5** is the least code for every axis the team needs (chat UI, tool streaming, structured plan output, optional MCP client), because it's the only option here that ships `useChat` (chat UI), `streamText`/`tool()` (tools+streaming in one call), `generateObject`/`Output.object` (structured plan), and `experimental_createMCPClient` (MCP client) **as one coherent, already-integrated package** — every other option requires stitching at least two of those four together yourself.

### 3.2 Current API surface notes (v5, per official docs/changelog as of Sept 2026)

- **Package**: `ai` (core: `streamText`, `generateText`, `generateObject`, `tool`, `stepCountIs`) + `@ai-sdk/react` (`useChat`) + `@ai-sdk/anthropic` (the model provider) + `zod` for schemas.
- **`stopWhen`** replaced the old `maxSteps` option on `streamText`/`generateText` — pass `stopWhen: stepCountIs(5)` (there's also an `isStepCount` helper referenced in some cookbook examples/older builds; `stepCountIs` is the current documented name) to cap the tool-calling loop at N steps.
- **`prepareStep`** is a callback invoked before each step of a multi-step loop, letting you change the active model, active tool subset, or system prompt per step — useful if you want a cheap model (Haiku) to do turn 1 routing and a stronger model for the final natural-language answer.
- **Streaming protocol**: v5 standardized on **Server-Sent Events (SSE)** for the wire format between `streamText`'s route handler and `useChat` in the browser, replacing v4's custom text-stream protocol — this is why `toUIMessageStreamResponse()` / `createUIMessageStreamResponse({ stream: toUIMessageStream({ stream }) })` exist as the bridge.
- **Generative UI / typed tool parts**: `useChat`'s `message.parts` array contains typed entries per tool call (`tool-<name>` parts with `input`/`output`/state), which is what lets the UI render "Searching trains…" → a train-results card → "Booking…" as the agent streams, instead of raw JSON.
- **MCP client**: `experimental_createMCPClient({ transport: { type: 'http', url: 'http://localhost:8080/mcp' } })` — call `.tools()` and spread the result into `streamText({ tools: { ...mcpTools, ...localTools } })`.

### 3.3 Anthropic model IDs and pricing (fetched live, Sept 2026 — verify before committing to a demo budget)

From `platform.claude.com/docs/en/about-claude/pricing` (fetched directly, table reproduced faithfully):

| Model | Input | 5m cache write | 1h cache write | Cache hit | Output | Batch input | Batch output |
|---|---|---|---|---|---|---|---|
| Claude Opus 5 | $5/MTok | $6.25/MTok | $10/MTok | $0.50/MTok | $25/MTok | $2.50/MTok | $12.50/MTok |
| **Claude Sonnet 5** | **$2/MTok** | **$2.50/MTok** | **$4/MTok** | **$0.20/MTok** | **$10/MTok** | **$1/MTok** | **$5/MTok** |
| Claude Sonnet 4.6 | $3/MTok | $3.75/MTok | $6/MTok | $0.30/MTok | $15/MTok | $1.50/MTok | $7.50/MTok |
| Claude Haiku 4.5 | $1/MTok | $1.25/MTok | $2/MTok | $0.10/MTok | $5/MTok | $0.50/MTok | $2.50/MTok |

Notes on reading this table:
- Claude Sonnet 5's $2/$10 pricing was originally "introductory through Aug 31 2026" but Anthropic's own pricing page confirms as of this fetch that **it is now the permanent price** — the scheduled Sept 1 2026 increase to $3/$15 was cancelled.
- **Prompt caching**: a 5-minute cache write costs 1.25× base input; a cache *read* (hit) costs 0.1× base input on Sonnet/Opus/Haiku (0.1× is the standard multiplier — the fetched page also lists a special 0.025× rate for two newer/limited-availability model names it calls "Claude Fable 5.1" / "Claude Mythos 5.1," which are not otherwise documented publicly as of this fetch — treat those two rows as unconfirmed/preview and plan around the Sonnet/Haiku/Opus numbers above, which are the well-established model line).
- **Batch API**: flat 50% off input and output, stackable with caching discounts, but **not available for the interactive booking-agent path** (batch is async, wrong shape for a chat UI) — relevant only if you batch-precompute something offline (e.g., seed data enrichment).
- **Tool-use overhead**: every request with `tools` attached adds a small fixed system-prompt tax — for Sonnet 5, ~354 tokens (`tool_choice: auto/none`) or ~474 tokens (`tool_choice: any/tool`) — negligible at hackathon volumes but worth knowing when estimating a demo budget.
- **Parallel tool use**: Claude can request multiple tool calls in a single turn (e.g., `search_trains` for two date options at once); the AI SDK surfaces these as multiple tool-call parts in the same step and your route handler should execute them concurrently (`Promise.all`) rather than serially, since nothing in `streamText`'s default loop parallelizes `execute()` calls for you across a single step's multiple tool calls.

**Recommendation for the demo**: **Claude Sonnet 5** as the single model for both routing and final response generation — it's the cheapest model with full tool-use quality in the current lineup ($2/$10 vs Sonnet 4.6's $3/$15), and running one model end-to-end is simpler than a two-tier Haiku-routes/Sonnet-answers split for a 3-day build. If judges probe cost-consciousness, `prepareStep` swapping to Haiku 4.5 for simple confirmations is a good "we thought about this" answer even if not implemented.

### 3.4 ~40-line TypeScript route handler sketch (3 tools, streaming, Next.js App Router)

```typescript
// app/api/agent/route.ts
import { anthropic } from '@ai-sdk/anthropic';
import {
  streamText,
  tool,
  stepCountIs,
  convertToModelMessages,
  toUIMessageStreamResponse,
  type UIMessage,
} from 'ai';
import { z } from 'zod';

const API = process.env.PLATFORM10_API_URL ?? 'http://localhost:8080';

const tools = {
  search_trains: tool({
    description:
      'Search trains between two station codes on a given date and quota. ' +
      'Use this first, before any other train tool, to find candidate trains. ' +
      'Returns seat availability, historical delay, and confirmation probability per train.',
    inputSchema: z.object({
      from: z.string().length(3).describe('3-letter origin station code, e.g. NDLS'),
      to: z.string().length(3).describe('3-letter destination station code, e.g. BCT'),
      date: z.string().describe('Journey date, YYYY-MM-DD'),
      quota: z.enum(['GN', 'TQ', 'LD', 'SS']).default('GN'),
    }),
    execute: async ({ from, to, date, quota }) => {
      const res = await fetch(`${API}/api/trains?from=${from}&to=${to}&date=${date}&quota=${quota}`);
      if (!res.ok) return { error: `search failed: ${res.status}` };
      return res.json();
    },
  }),

  get_tatkal_window: tool({
    description:
      'Check whether the Tatkal booking window is currently open for a given quota/class, ' +
      'and how many seconds until it opens or closes. Call before arm_booking for TQ quota.',
    inputSchema: z.object({ trainNumber: z.string() }),
    execute: async ({ trainNumber }) => {
      const res = await fetch(`${API}/api/window?train=${trainNumber}`);
      return res.json();
    },
  }),

  arm_booking: tool({
    description:
      'Arm a booking attempt for the exact moment the Tatkal window opens. ' +
      'Requires the user to be authenticated and to already have a funded wallet. ' +
      'This does not book the ticket yet — it only schedules the attempt.',
    inputSchema: z.object({
      trainNumber: z.string(),
      passengerCount: z.number().int().min(1).max(6),
      quota: z.enum(['GN', 'TQ']),
    }),
    execute: async ({ trainNumber, passengerCount, quota }) => {
      const res = await fetch(`${API}/api/arm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trainNumber, passengerCount, quota }),
      });
      if (!res.ok) return { error: `arm failed: ${res.status} ${await res.text()}` };
      return res.json();
    },
  }),
};

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: anthropic('claude-sonnet-5'),
    system:
      'You are a train-booking assistant for Indian Railways Tatkal bookings. ' +
      'Always search_trains before recommending a specific train. ' +
      'Never call arm_booking without explicit user confirmation of train number and passenger count.',
    messages: convertToModelMessages(messages),
    tools,
    stopWhen: stepCountIs(6),
  });

  return toUIMessageStreamResponse(result);
}
```

This is the exact pattern from §2.2's "primary path" (g2): tools call the REST API directly, no MCP hop, Zod schemas mirror the Huma OpenAPI shapes.

---

## 4. OpenAPI-driven mocks for "real railway API" shapes

### 4.1 Why mock at all

The team has real train identity/schedule data (50 trains) but **no real source** for delay history, confirmation probability, or special-train flags — those need to *look* like they come from a live railway API (RapidAPI's "Indian Railway IRCTC" / "Indian Rail API" products expose train-between-stations, seat availability, live running status/delay, and PNR status shapes) even though they're synthetic. The fastest way to keep this honest and consistent is to describe the shape in the **same OpenAPI file** as the real endpoints (e.g., add `confirm_probability`, `typical_delay_min`, `is_special_train` fields to the `Train` schema, as already done in §1.3's example) and mock *those specific fields* deterministically, while the rest of the response (train number, name, timings) comes from real data.

### 4.2 Tool comparison

| Tool | Spec-driven from OpenAPI? | Can back both mock AND tools from one file? | Deterministic/seeded data | Fault injection (latency/429/5xx) | Fit for this project |
|---|---|---|---|---|---|
| **Prism (Stoplight)** | Yes — `prism mock openapi.json` reads the spec directly, no separate config format | Yes, directly — same `/openapi.json` Huma serves | Uses response `examples` from the spec by default (static, hence deterministic); dynamic mode (`prism mock -d` or `Prefer: dynamic=true` header) generates **random-but-schema-valid** data per request — good for variety, but you'd fix a seed or supply explicit `examples` per train for reproducible demo runs | Not built-in as a first-class feature — Prism validates and can return the request-declared example/status, but you don't get a "return 429 1-in-10 times" knob out of the box; you'd need a thin proxy in front of Prism to inject that | **Best fit for this project**: fastest to stand up (one binary/npx command against the exact spec Huma already serves), matches "one spec drives docs, mocks, tools" narrative directly |
| **`openapi-backend`** (npm) | Yes — Node library, not a standalone server; you write a Koa/Express-style handler map keyed by `operationId` and it validates + routes requests against the spec | Yes, in-process — but it's a library you embed in a Node server, not a drop-in binary; more code than Prism for the same outcome | Fully manual — you write the mock data yourself in each `operationId` handler, so determinism is trivial (you control it completely) but there's no auto-generation | Fully manual — same handler can `Math.random()` a 500/429/latency, since you own the code | Good if you want handler-level control and are already writing Node either way (e.g., in the MCP-generator or FastMCP path), but redundant if you're also writing the real Go handlers — extra surface to keep in sync |
| **MSW + `openapi-msw`** | Partially — `openapi-msw` gives you *type-safe* MSW handlers derived from `openapi-typescript`-generated types (compile-time safety that your mock matches the schema), but you still write each handler's response body by hand — it doesn't generate response data from the spec | Yes for the **frontend test/dev** layer specifically — intercepts fetch/XHR in the browser or Node so component tests and Storybook run against realistic, typed responses without a real network call | Fully manual (you write it), trivially deterministic | Fully manual — write a handler that returns `HttpResponse.json(..., { status: 503 })` conditionally | Right tool for **frontend unit/integration tests and Storybook**, not for the live agent demo — pair it with Prism rather than replacing it: Prism serves the live "railway API," MSW mocks that same shape inside frontend tests so CI doesn't need Prism running |
| **WireMock (+ OpenAPI plugin)** | Partial — WireMock is stub-first (you record/define stubs); an OpenAPI plugin can validate against a spec or scaffold stub skeletons from it, but WireMock's core strength (scenario/state machines, fine-grained request matching) is independent of OpenAPI | Not naturally — WireMock stubs and your OpenAPI spec are two artifacts you'd keep in sync manually | Yes, explicit per-stub, and WireMock's **scenario/stateful mocking** is the best of any tool here for "3rd call after arming returns CONFIRMED" style sequences | Yes, first-class — WireMock has built-in fault injection (fixed delay, random delay, connection reset, empty response) via its fault-injection API, the strongest of any option here | Best if the demo needs *stateful sequences* (e.g., poll PNR status 3 times, see it progress) or heavy fault injection, but it's a JVM tool — adds a runtime the rest of the stack doesn't have, and its OpenAPI story is weaker than Prism's |
| **Microcks** | Yes — ingests OpenAPI/AsyncAPI/GraphQL/gRPC/Postman directly; CNCF incubating project (accepted 2026) | Yes, and notably as of **v1.12.0, Microcks auto-publishes every OpenAPI-backed mock as MCP tools too** (Streamable HTTP + legacy SSE transports) — meaning Microcks alone could in principle satisfy *both* §2 (tools) and §4 (mocks) from one spec upload | Yes — supports explicit examples plus dynamic/templated mocks, with test-suite-driven seed data | Not a first-class per-request fault knob in the same way WireMock has; Microcks focuses more on contract-testing/mocking correctness than chaos injection | **Interesting dark-horse pick**: if the team wants the single strongest "one spec → docs + mock + MCP" story, Microcks' built-in OpenAPI-to-MCP is the most literal implementation of that pitch — but it's a heavier install (typically Docker Compose/Kubernetes-oriented) than Prism, so it costs more setup time than it saves for a 3-day build |

### 4.3 Recommendation

**Use Prism** as the mock server for the synthetic railway-realism fields, run directly against the Huma-generated `/openapi.json`:

```bash
npx @stoplight/prism-http mock http://localhost:8080/openapi.json -p 4010
```

Add per-train `examples` in the OpenAPI schema (or in a companion `x-examples` extension) so `confirm_probability`, `typical_delay_min`, and `is_special_train` are **deterministic per train number** — e.g., train 12951 always shows 0.78/12min/false, a designated "special" train always shows `is_special_train: true` — so the demo is reproducible and the story ("this train usually confirms, that one is a special train with lower reliability") is consistent across takes.

For **fault injection** (latency, 429, 5xx) on top of Prism, don't fight Prism's API — put a **~30-line Node/Go reverse-proxy middleware** in front of it that seeds a PRNG per request (or per train number, for determinism) and, based on a `FAULT_RATE` env var, either passes through to Prism, sleeps N ms, or short-circuits with a 429/500. This gets you WireMock-grade fault control without adding a JVM to the stack, while Prism still does 100% of the schema-driven mocking work. For the frontend layer specifically, layer `openapi-msw` on top of the same OpenAPI-generated types so component tests/Storybook don't need Prism running at all.

---

## 5. Tool design best practices for LLMs

### 5.1 Sources synthesized

- Anthropic, ["Writing effective tools for AI agents"](https://www.anthropic.com/engineering/writing-tools-for-agents) (engineering blog): tools should be **high-leverage**, not thin API wrappers; use **clear, distinct, namespaced names**; **unambiguous parameter names** (`user_id` not `user`); descriptions should be written "as you'd describe the tool to a new hire" — make implicit context (query formats, niche terms, resource relationships) explicit; **return human-readable fields** (`name`, not `uuid`) over raw technical identifiers; implement **pagination/range/truncation with sensible defaults**; give **actionable error messages with corrected examples**, not opaque codes/tracebacks; prefer **`search_x` over `list_x`/`read_x`** so the tool does filtering server-side instead of dumping everything into context; **consolidate multi-step operations** into one tool when they're always done together.
- MCP specification, [Tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools): a tool has `name`, optional `title`, `description`, `inputSchema` (JSON Schema), optional `outputSchema`, and optional `annotations`. **Clients MUST treat annotations as untrusted unless from a trusted server** — they are hints, not guarantees. Errors come in two forms: protocol-level JSON-RPC errors (unknown tool, invalid args) vs. tool-execution errors returned in the result with `isError: true` (so the model can see and reason about *why* a call failed, rather than the call vanishing).
- OpenAI function-calling guidance (per current community/docs consensus): **use enums over free-form strings wherever the value space is enumerable** — this eliminates most hallucinated arguments outright; **make invalid states unrepresentable** via schema structure, not prose instructions; assume the model may emit **zero, one, or multiple** tool calls per turn; **keep tool definitions stable and early in the prompt** since they participate in the prompt-cache prefix (stable schemas = cache hits = 90% cheaper input on repeated turns).

### 5.2 MCP tool annotation fields (readOnlyHint / destructiveHint / idempotentHint / openWorldHint)

These four boolean/enum hints live under a tool's `annotations` object (all optional, all advisory — a client "MUST consider tool annotations untrusted unless they come from a trusted server," per spec):

| Annotation | Meaning | Default if omitted |
|---|---|---|
| `readOnlyHint` | Tool does not modify its environment (pure lookup) | `false` |
| `destructiveHint` | Tool may perform destructive updates (only meaningful if `readOnlyHint` is `false`) | `true` |
| `idempotentHint` | Calling the tool repeatedly with the same arguments has no additional effect beyond the first call | `false` |
| `openWorldHint` | Tool interacts with an open-ended external world (e.g., the internet) vs. a closed system | `true` |

For Platform 10: `search_trains` and `get_tatkal_window` → `readOnlyHint: true`, `idempotentHint: true`, `openWorldHint: false` (closed system — your own DB/DynamoDB). `arm_booking` and `book_ticket` → `readOnlyHint: false`, `destructiveHint: true` (it spends real/simulated money and consumes a seat), `idempotentHint: false` (calling twice books twice, or should be rejected server-side). Setting these correctly is a cheap, visible signal to judges that read/write separation was deliberate, not accidental — it's also exactly the read/write split the prompt asks about, expressed in the protocol's own vocabulary rather than just prose.

### 5.3 Sample tool description blocks

```typescript
search_trains: tool({
  description:
    "Search trains running between two station codes on a specific date. " +
    "ALWAYS call this first before recommending any train or calling other train tools — " +
    "never guess a train number. Returns up to 20 trains sorted by departure time, each with " +
    "seat availability, a modeled confirmation probability (0-1), typical delay in minutes, " +
    "and whether it's a special/festival train (which tends to have lower confirmation odds). " +
    "If no trains are found, the date may be outside the booking horizon or the route may not exist — " +
    "tell the user rather than retrying with the same arguments.",
  inputSchema: z.object({
    from: z.string().length(3).describe("3-letter station code, e.g. 'NDLS' for New Delhi"),
    to: z.string().length(3).describe("3-letter station code, e.g. 'BCT' for Mumbai Central"),
    date: z.string().describe("Journey date in YYYY-MM-DD format, must be today or later"),
    quota: z.enum(["GN", "TQ", "LD", "SS"])
      .default("GN")
      .describe("GN=General (default), TQ=Tatkal, LD=Ladies, SS=Senior citizen"),
  }),
  // annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
})
```

```typescript
get_train_reliability: tool({
  description:
    "Get detailed historical reliability signals for ONE specific train you already found via " +
    "search_trains — typical delay distribution, on-time percentage, and whether it is flagged " +
    "as a special/festival train. Use this only when the user asks 'is this train usually on time?' " +
    "or similar — search_trains already includes a summary delay figure for quick comparisons, so " +
    "don't call this tool just to re-fetch what search_trains already returned.",
  inputSchema: z.object({
    trainNumber: z.string().regex(/^\d{4,5}$/).describe("The train's numeric ID, e.g. '12951'"),
  }),
  // annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
})
```

```typescript
get_confirmation_probability: tool({
  description:
    "Estimate the probability (0-1) that a booking for a specific train, date, and quota will " +
    "confirm rather than stay waitlisted. Use this to help the user choose between two trains, or " +
    "to warn them before they confirm a booking with low odds (below ~0.3). This does not book " +
    "anything and has no side effects — safe to call speculatively for multiple trains.",
  inputSchema: z.object({
    trainNumber: z.string().regex(/^\d{4,5}$/),
    date: z.string().describe("YYYY-MM-DD"),
    quota: z.enum(["GN", "TQ", "LD", "SS"]),
  }),
  // annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
})
```

Each block follows the "search then get" pattern (`search_trains` returns a *summary* `confirm_probability`/`typical_delay_min` inline so the model usually doesn't need the detail tools at all — they exist for explicit follow-up questions), states **when** to use it and when *not* to (reducing redundant calls, which both saves tokens and avoids confusing the model with near-duplicate tools), constrains arguments with enums/regex rather than free text, and is explicit about side effects (or the lack thereof) so the model can reason about safety without guessing.

---

## 6. Recommended architecture and 3-day build order

### 6.1 Architecture

```
┌──────────────────────────────────────────────────────────────────────────┐
│                              Go binary (net/http)                        │
│                                                                            │
│  ┌────────────┐   huma.Register    ┌───────────────────────────────┐    │
│  │  Handlers  │◄──────────────────►│  Huma (humago on *ServeMux)    │    │
│  │ /api/trains│                     │  → /openapi.json /openapi.yaml│    │
│  │ /api/window│                     │  → /docs (Scalar/Stoplight)   │    │
│  │ /api/arm   │                     └───────────────┬───────────────┘    │
│  │ /api/book  │                                      │ served spec       │
│  │ /api/pnr/… │                                      │                    │
│  └─────┬──────┘                                      │                    │
│        │ reads                                       │                    │
│  ┌─────▼──────┐  ┌───────────┐          ┌────────────▼────────────┐      │
│  │ Postgres    │  │ DynamoDB  │          │ mark3labs/mcp-go        │      │
│  │ (accounts)  │  │(inventory)│          │ /mcp  (Streamable HTTP) │      │
│  └─────────────┘  └───────────┘          │ tools mirror /api/*     │      │
│                                            └────────────┬─────────┘      │
└─────────────────────────────────────────────────────────┼────────────────┘
                                                             │
              ┌──────────────────────────────────────────────┼──────────────┐
              │ npx @modelcontextprotocol/inspector            │  (judge demo:
              │  → http://localhost:8080/mcp  Streamable HTTP  │   same spec,
              │  → lists search_trains, arm_booking, ...       │   independent
              └────────────────────────────────────────────────┘   tool)

┌──────────────────────────────────────────────────────────────────────────┐
│                    Prism mock  (openapi.json → :4010)                    │
│   npx @stoplight/prism-http mock http://localhost:8080/openapi.json      │
│   + thin fault-injection proxy (latency / 429 / 5xx, seeded)             │
│   → fills in confirm_probability / typical_delay_min / is_special_train  │
│     fields the Go backend doesn't have a real source for                 │
└──────────────────────────────────────────────────┬───────────────────────┘
                                                     │ (dev/demo only —
                                                     │  swap via env var)
┌────────────────────────────────────────────────────▼───────────────────────┐
│                     Next.js 16 App Router (TypeScript)                     │
│                                                                              │
│  app/api/agent/route.ts                                                    │
│   ┌────────────────────────────────────────────────────────────────────┐  │
│   │ streamText({ model: anthropic('claude-sonnet-5'),                  │  │
│   │   tools: { search_trains, get_tatkal_window, arm_booking, ... },   │  │
│   │   stopWhen: stepCountIs(6) })                                      │  │
│   │  — tools call Go REST API directly (fetch), Zod schemas mirror     │  │
│   │    the Huma OpenAPI shapes (§2.2 primary path)                     │  │
│   └───────────────────────────────┬────────────────────────────────────┘  │
│                                    │ toUIMessageStreamResponse (SSE)       │
│  app/chat/page.tsx  useChat()  ◄──┘  → typed tool parts → generative UI   │
│                                                                              │
│  Sarvam AI: STT (voice→text, multilingual) before the message reaches      │
│  useChat; TTS (text→voice) on the assistant's final text part              │
│                                                                              │
│  TanStack Query: booking status polling (/api/pnr/{pnr}), account data     │
│  Zustand: chat/voice UI state, current trip draft                          │
└──────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Three-day build order

| Day | Block | Tasks | Est. |
|---|---|---|---|
| **Day 1 — Data → REST + OpenAPI** | Morning | Migrate the 5 existing handlers to Huma-registered operations (`humago` on the existing `*http.ServeMux`); add `Input`/`Output` structs with `doc`/`example`/`enum` tags for every field, including the new synthetic-reliability fields (`confirm_probability`, `typical_delay_min`, `is_special_train`) on the `Train` schema | 3–4 hrs |
| | Afternoon | Verify `/openapi.json`, `/openapi.yaml`, `/docs` (switch to Scalar renderer for a nicer look); write per-train deterministic examples for the reliability fields so `/api/trains` responses (and later, Prism's mock) are reproducible run-to-run | 2–3 hrs |
| **Day 2 — Mock + Tools + first agent turn** | Morning | Stand up Prism against `/openapi.json`; wrap it in the ~30-line seeded fault-injection proxy (latency/429/5xx via env-configured rate); wire the frontend/agent to read reliability fields from Prism in dev, from the real endpoint's static examples otherwise (or just bake them into the real handler's response if simpler — see note below) | 3 hrs |
| | Midday | Hand-roll the Go MCP server (mark3labs/mcp-go): 5–7 tools mirroring the REST endpoints, `NewStreamableHTTPServer` mounted at `/mcp` on the same mux; smoke-test with MCP Inspector | 2–3 hrs |
| | Afternoon | Write the Next.js `app/api/agent/route.ts` (§3.4 sketch) — 3–5 tools as native AI SDK `tool()` calls hitting the REST endpoints directly; wire `useChat()` in a basic chat page; confirm streaming + tool-call UI parts render | 3 hrs |
| **Day 3 — Voice, polish, demo hardening** | Morning | Sarvam AI integration: STT on mic input before it reaches `useChat`'s `sendMessage`, TTS on the assistant's final text part; test with 2+ languages | 3 hrs |
| | Midday | Structured "plan" output: after tool calls settle, one `generateObject`/`Output.object` call producing a typed itinerary summary (train, date, quota, confirm probability, next step) rendered as a card, separate from the freeform chat text | 2 hrs |
| | Afternoon | Demo hardening: fix seeds/examples so repeated demo runs are deterministic; rehearse the "one spec drives docs (`/docs`), mock (Prism), MCP Inspector, and the agent" walkthrough; write the 60-second version of that story for judges | 2–3 hrs |

**Note on Day 2 morning**: the simplest version of "mock the synthetic fields" may be to skip standing up Prism as a *separate running service the agent calls*, and instead just compute `confirm_probability`/`typical_delay_min`/`is_special_train` deterministically (seeded by train number) **inside the real Go handler** — Prism then exists purely as a *side demo* ("here's the mock server judges can hit directly, generated from the same spec, for when we don't have live data") rather than something the live agent depends on at runtime. This removes a moving part from the critical demo path while keeping the "OpenAPI drives the mock too" story fully honest — the mock and the real handler both read the same schema, they just don't have to be the *same running process* for the agent's hot path.

### 6.3 The demo story for judges

> "We wrote one OpenAPI 3.1 spec — it's generated automatically from our Go handlers by Huma, so it can never drift from what the API actually does. That single spec does four jobs: it renders our API docs at `/docs`, it powers a Prism mock server that fills in the railway-reliability signals we don't have a real data source for, it drives an MCP server judges can point MCP Inspector at right now and see the exact same tools our agent uses, and — via the same schemas, expressed as Zod in TypeScript — it defines the tools our planner agent calls to search trains, check the Tatkal window, and arm a booking. One contract, four consumers, zero copy-paste."

This framing directly answers "fastest path that still looks like best practice": the *speed* comes from Huma eliminating the separate spec-authoring step, and reusing the mock/tool schemas instead of writing three parallel definitions; the *best-practice look* comes from the fact that MCP Inspector genuinely can be pointed at a real running endpoint mid-demo — it isn't a slide, it's a live artifact.

---

## References

**OpenAPI generation (Go)**
- [Huma — GitHub](https://github.com/danielgtaylor/huma)
- [Huma — Generated API Docs](https://huma.rocks/features/api-docs/)
- [Huma — Features Overview](https://huma.rocks/features/)
- [oapi-codegen — GitHub](https://github.com/oapi-codegen/oapi-codegen)
- [Speakeasy — Go OpenAPI/Swagger comparison guide](https://www.speakeasy.com/docs/sdks/languages/golang/oss-comparison-go/)
- [Applied Go — 4 tools for generating REST APIs](https://appliedgo.net/spotlight/4-tools-for-generating-rest-apis/)
- [go-scalar-api-reference (MarceloPetrucio)](https://pkg.go.dev/github.com/MarceloPetrucio/go-scalar-api-reference)
- [goscalar (prongbang)](https://github.com/prongbang/goscalar)

**OpenAPI → MCP / tools**
- [openapi-mcp-generator — npm](https://www.npmjs.com/package/openapi-mcp-generator)
- [openapi-mcp-generator — GitHub (harsha-iiiv)](https://github.com/harsha-iiiv/openapi-mcp-generator)
- [FastMCP — OpenAPI integration](https://gofastmcp.com/integrations/openapi)
- [mcp-openapi-proxy (matthewhand) — GitHub](https://github.com/matthewhand/mcp-openapi-proxy)
- [Speakeasy — Generate MCP servers from OpenAPI documents](https://www.speakeasy.com/docs/standalone-mcp/build-server)
- [Speakeasy — Generating MCP from OpenAPI: lessons from 50+ production servers](https://www.speakeasy.com/blog/generating-mcp-from-openapi-lessons-from-50-production-servers/)
- [Stainless — Generate MCP Servers from OpenAPI Specs](https://www.stainless.com/blog/generate-mcp-servers-from-openapi-specs/)
- [Stainless — MCP docs](https://www.stainless.com/docs/mcp/)
- [Zuplo — AI Gateway comparison: Zuplo vs Kong vs Gravitee vs Tyk vs Apigee (2026)](https://zuplo.com/learning-center/ai-gateway-comparison-mcp-a2a-agent-governance)
- [modelcontextprotocol/go-sdk — pkg.go.dev](https://pkg.go.dev/github.com/modelcontextprotocol/go-sdk/mcp)
- [modelcontextprotocol/go-sdk — GitHub](https://github.com/modelcontextprotocol/go-sdk)
- [mark3labs/mcp-go — GitHub](https://github.com/mark3labs/mcp-go)
- [mcp-go.dev — StreamableHTTP Transport](https://mcp-go.dev/transports/http/)
- [MCP Inspector — official docs](https://modelcontextprotocol.io/docs/tools/inspector)
- [MCP Inspector — GitHub](https://github.com/modelcontextprotocol/inspector)

**Agent runtime / Next.js**
- [AI SDK 5 — Vercel blog](https://vercel.com/blog/ai-sdk-5)
- [Vercel AI SDK — GitHub](https://github.com/vercel/ai)
- [AI SDK Core — Model Context Protocol (MCP) tools](https://ai-sdk.dev/docs/ai-sdk-core/mcp-tools)
- [AI SDK Core — createMCPClient reference](https://ai-sdk.dev/docs/reference/ai-sdk-core/create-mcp-client)
- [AI SDK cookbook — call tools in multiple steps](https://github.com/vercel/ai/blob/main/content/cookbook/01-next/72-call-tools-multiple-steps.mdx)
- [AI SDK cookbook — RAG chatbot with tools](https://github.com/vercel/ai/blob/main/content/cookbook/00-guides/01-rag-chatbot.mdx)
- [Developers Digest — Claude Agent SDK vs LangGraph](https://www.developersdigest.tech/blog/claude-agent-sdk-vs-langgraph)
- [Anthropic — Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing)

**Mocking**
- [Prism — Stoplight open-source mock/proxy server](https://stoplight.io/open-source/prism)
- [Prism — mocking guide](https://github.com/stoplightio/prism/blob/master/docs/guides/01-mocking.md)
- [openapi-msw — GitHub](https://github.com/christoph-fricke/openapi-msw)
- [openapi-msw — npm](https://www.npmjs.com/package/openapi-msw)
- [Microcks — MCP endpoints support](https://microcks.io/documentation/explanations/mcp-endpoints/)
- [Microcks — becomes CNCF incubating project](https://www.cncf.io/blog/2026/05/07/microcks-becomes-a-cncf-incubating-project/)
- [Microcks — GitHub](https://github.com/microcks/microcks)

**Tool design best practices**
- [Anthropic — Writing effective tools for AI agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
- [MCP specification — Tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)
- [OpenAI Developer Community — best practices for long enum lists in function calls](https://community.openai.com/t/best-practices-for-handling-long-enum-lists-in-function-calls/550322)
