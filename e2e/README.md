# E2E automation

This folder drives the live local stack end to end:

- browser flow: sign in, search, arm, book, open PNR
- browser guard: future Tatkal date stays blocked
- API smoke: idempotent replay, invalid proof rejection, wallet auth

## Prerequisites

Run the local stack first:

```bash
docker compose up -d --build
```

If Playwright browsers are missing on this machine:

```bash
npm --prefix frontend exec playwright install chromium
```

## Run

```bash
npm run e2e:test
```

Headed mode:

```bash
npm run e2e:test:headed
```

Reports are written to `e2e/artifacts/`.
