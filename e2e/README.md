# E2E automation

This folder drives the live local stack end to end:

- browser flow: open the pre-seeded demo plan on Plans home (`/`), pay on its
  race screen (`/race/[planId]`), open the confirmed PNR
- browser guard: a plan whose Tatkal window hasn't opened yet keeps the pay
  button hidden
- API smoke: idempotent replay, invalid proof rejection, wallet auth

The suite now discovers live train/class/date targets from `/api/trains` instead of depending on the older `20686/22998` fixture train numbers. That matters when the stack runs with `docker-compose.loadtest.yml`, which swaps in the real `testdata/trains-prod` seed set.

## Prerequisites

Run the local stack first:

```bash
docker compose -f docker-compose.yml -f docker-compose.loadtest.yml up -d --build
```

If Playwright browsers are missing on this machine:

```bash
npm --prefix frontend exec playwright install chromium
```

## Run

```bash
npm run e2e:test
```

On the current tree this passed **14/14** on **2026-08-28** against:

- frontend `:3000`
- backend `:8080`
- LocalStack `3.7`
- Postgres `16`
- Redis `7`

Headed mode:

```bash
npm run e2e:test:headed
```

Reports are written to `e2e/artifacts/`.
