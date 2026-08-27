# Platform 10 showcase

A standalone, deterministic, backend-free product and system walkthrough. It exports to static files in `out/` and intentionally contains no API routes, authentication, cookies, server actions, backend rewrites, or runtime data fetching.

## Local verification

```bash
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
```

## Vercel

- Root directory: `showcase`
- Framework: Next.js
- Install command: `npm ci`
- Build command: `npm run build`
- Output directory: `out`

The three `NEXT_PUBLIC_*` variables in `.env.example` are optional and contain no secrets.
