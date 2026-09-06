# Platform 10 showcase

A standalone, deterministic, backend-free product and system walkthrough. It exports to static files in `out/` and intentionally contains no API routes, authentication, cookies, server actions, backend rewrites, or runtime data fetching.

Primary tabs:

- Product demo
- Product thinking
- System explorer
- Engineering blog
- AWS proof
- Demo film

The film tab now ships with the recorded walkthrough bundled at `public/platform-10-demo.mp4`, and the product-demo home screen includes a visible GitHub CTA pointing to the repository.

## Evidence and environment

The showcase remains static. Its evidence copy references measured repository artefacts:

- `reports/jmeter/func-20260828-scale1k-report/statistics.json` and `reports/jmeter/func-20260828-scale1k.jtl` for the corrected live-stack JMeter rerun on **Friday, August 28, 2026**
- `reports/jmeter/func-20260828-scale5k-sustained-report/statistics.json` and `reports/jmeter/func-20260828-scale10k-report/statistics.json` for the local boundary runs on the same day
- `docs/09-engineering.md` for the engineering narrative and exact commands
- `docs/10-production-readiness.md`, `reports/aws-50k-final-proof-2026-09-06.md`, and `reports/aws-loadtest-findings-2026-09-06.md` for the real AWS 50,000-concurrency proof and chaos-test results
- `e2e/README.md` for the live local-stack Playwright suite

The Engineering blog tab is the short-form evaluator briefing for the local-stack artefacts above: the measured allocator numbers, the live local-stack environment, and the failure-handling posture. The **AWS proof** tab is where the questions that page used to leave open get answered with a real, measured run: the tech stack actually provisioned, the three cross-replica bugs found and fixed, the chaos-test results (RDS down, Redis down, both down), the raw query output, and the exact JMeter script used — all sourced from the docs above, not simulated for the page.

Those local-stack measurements were taken against the local AWS-shaped stack:

- `docker-compose.yml` + `docker-compose.loadtest.yml`
- backend on `http://localhost:8080`
- frontend on `http://localhost:3000`
- LocalStack `3.7` for DynamoDB, S3, SQS, ECS, ALB
- Postgres `16` and Redis `7`
- load overlay: `TATKAL_SEED_DIR=/app/testdata/trains-prod`, `TATKAL_ORDER_POLICY=randomised`, `TATKAL_WAVE_SIZE=4`, `TATKAL_WAVE_EVERY_MS=200`, `TATKAL_HACKATHON_MODE=true`

The live functional suite (`npm run e2e:test`) passed **14/14** on **Friday, August 28, 2026**. The corrected JMeter functional batch also passed on the live local stack: smoke stampede `80/80`, nearby `60/60`, mixed `60/60`, and a fresh 1k stampede run with `1000/1000` `202 Accepted`. The same local rig then accepted `4,223 / 5,000` requests with tail failures on the sustained 5k run, and failed hard at 10k — that ceiling is exactly what the local rig was for. **The distributed 50k proof those numbers said was still outstanding has since been run for real on AWS**: 50,000 concurrent connections, zero `429`/`5xx`/timeouts, zero double-bookings — see the AWS proof tab or `docs/10-production-readiness.md`.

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

The three `NEXT_PUBLIC_*` variables in `.env.example` are optional and contain no secrets. If `NEXT_PUBLIC_DEMO_VIDEO_URL` is unset, the showcase falls back to the bundled local MP4.
