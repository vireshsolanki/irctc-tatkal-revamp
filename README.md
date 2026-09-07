# IRCTC Tatkal Revamp

Production-style Tatkal booking prototype with:

- in-memory berth allocation via leg bitmaps
- DynamoDB conditional writes as the durable booking commit
- Postgres and Redis for the account plane
- RailWallet pre-funding and signed spend tokens
- fair-order admission with arrival and randomised modes
- LocalStack-backed local infrastructure
- API, unit, race, and end-to-end coverage

## Repo layout

- `backend/`: Go services, allocator, booking engine, storage, account plane
- `frontend/`: Next.js UI for search, ready room, booking, PNR, ops views
- `deploy/`: LocalStack init scripts and ECS/Fargate local templates
- `docs/`: HLD, storage decision, bot-defence, compliance, research, production readiness
- `e2e/`: Playwright automation against the live local stack
- `infra/terraform/`: real AWS stack as 8 independently-applied layers (network → observability), see [infra/terraform/README.md](infra/terraform/README.md)
- `jmeter/dlt/`: AWS Distributed Load Testing driver and scenarios used for the real-AWS proof below
- `reports/` / `output/`: dated load-test and chaos-test results, and the human-readable rollup

## Core design

Each berth is one 64-bit occupancy word, one bit per leg. A booking is a mask over journey legs. A seat fits if `occupancy & mask == 0`; commit is a single CAS-shaped update. In-memory state is the fast reject/filter layer. DynamoDB is the source of truth through conditional writes, so multiple replicas can compete safely without double-booking.

The booking path is intentionally split:

- booking commit: signed token + DynamoDB only
- account plane: Postgres + Redis for users, auth, OTP, wallet, revocation
- read/feed plane: rebuildable projections and UI reads

## Local stack

The repo includes:

- root `Dockerfile`
- `docker-compose.yml`
- LocalStack with DynamoDB, S3, SQS, DLQ scaffolding
- Postgres seed SQL in `deploy/init/postgres/01-seed.sql`
- DynamoDB bootstrap/seed scripts in `deploy/init/localstack/`
- frontend container in `frontend/Dockerfile`

The local `.env` is used by `docker-compose.yml`. Do not commit secrets.

## Run

Start the local stack:

```bash
docker-compose up -d --build
```

Backend only:

```bash
cd backend
go run ./cmd/tatkal
```

Frontend only:

```bash
npm --prefix frontend run dev
```

## Test

Backend:

```bash
cd backend
go test ./...
go test -race ./...
```

Store contract:

```bash
cd backend
go test ./internal/store
```

Full E2E:

```bash
npm run e2e:test
```

`npm run e2e:test` resets and rebuilds the local stack before running Playwright so the waitlist, chart-freeze, wallet, and LocalStack-backed flows start from a clean state.

## Current verification status

Verified on the current tree:

- `go test -race ./...` in `backend/`: green
- Playwright E2E: backend-critical suite green
- multi-replica LocalStack booking test: green
- destructive account-plane failure tests: green

One browser spec is intentionally date-sensitive:

- on **Thursday, August 27, 2026**, the Ready Room happy-path booking spec for journey date **Friday, August 28, 2026** is skipped if the Tatkal window is not actually open yet
- the pre-open browser guard for **Saturday, August 29, 2026** remains active and passing

Backend booking correctness is still covered by the API suites regardless of that UI skip.

## Real AWS proof (50,000 concurrent users)

The local stack above proves correctness. A separate exercise proved it at real AWS scale: the
full Terraform stack was provisioned, driven to 50,000 concurrent connections with the official
[AWS Distributed Load Testing solution](https://github.com/aws-solutions/distributed-load-testing-on-aws),
and chaos-tested against real RDS/Redis outages — zero data loss, zero double-booking, zero
`429`/`5xx`/timeouts. Three real cross-replica correctness bugs were found and fixed along the
way (state that needs to be shared across instances, found only under genuine multi-task
concurrency). Full writeup: [docs/10-production-readiness.md](docs/10-production-readiness.md).
All AWS infrastructure provisioned for that proof has since been torn down.

## Key docs

- [AGENTS.md](AGENTS.md)
- [PLAN.md](PLAN.md)
- [API_CONTRACT.md](API_CONTRACT.md)
- [docs/README.md](docs/README.md)
- [docs/10-production-readiness.md](docs/10-production-readiness.md) — real AWS 50k-concurrency proof, chaos testing, defects found and fixed
- [e2e/README.md](e2e/README.md)
- [infra/terraform/README.md](infra/terraform/README.md) — the 8-layer AWS stack

## Notes

- `backend/internal/alloc` remains stdlib-only
- privileged endpoints are admin-key protected
- booking fairness, waitlist promotion, beacon proofing, idempotency, and wallet compensation are wired and tested
- load-tested locally (`make load`, JMeter) and, separately, at real 50,000-concurrent-user AWS scale (see above)
