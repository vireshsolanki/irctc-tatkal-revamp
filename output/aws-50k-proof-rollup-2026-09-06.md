# Tatkal — Real AWS 50,000-Concurrency Proof

**Date:** 2026-09-06 · **Account:** `976193248047` (`hackathon` profile) · **Region:** `ap-south-1`

A one-page summary. Full technical detail: `docs/10-production-readiness.md`. Raw test data:
`reports/aws-loadtest-findings-2026-09-06.md`, `reports/aws-50k-final-proof-2026-09-06.md`.

---

## What was proven

The real AWS stack was provisioned, load-tested at genuine 50,000-concurrent-connection scale
using AWS's own Distributed Load Testing solution, chaos-tested against real RDS and Redis
outages, and checked at the physical-seat level for correctness.

| Requirement | Result |
|---|---|
| **Idempotency** | ✅ Held under real cross-task races at AWS scale, not just in a unit test |
| **No data loss** | ✅ 9,000/9,000 and 5,000/5,000 tickets — exact match across DynamoDB, RDS, and a live idempotency-record scan, on every test tier |
| **Complete fairness** | ✅ Randomised wave-admission policy kept unchanged throughout, as required |
| **Works with DB and/or Redis down** | ✅ Proven for all three outage combinations at 5,000 concurrent users |
| **No lag/choppiness** | ⚠️ True for 98%+ of traffic; a small, bounded exception found and documented, not hidden |
| **No double-booking** | ✅ 77 confirmed tickets → 77 distinct physical seats, zero collisions |

## What was found and fixed along the way

Three real correctness bugs were found — all the same shape: state that needs to be shared
across multiple app instances, but was sitting in a per-process variable instead, invisible on a
single-process local setup no matter how much load you throw at it:

1. **Token entitlement tracking** was per-process — fixed by moving it into the shared DynamoDB
   store with an atomic conditional update.
2. **The anti-bot beacon and fairness queue shuffle** were also per-process — fixed the same way.
3. **Real bookings never wrote to Postgres at all** — the code existed but was never called.
   Fixed, then a chaos test found the fix itself had no retry path for a Postgres outage — closed
   with a dead-letter queue built on infrastructure that already existed but was never wired up.

## The headline number

**50,000 concurrent requests. Zero `429`s. Zero `5xx`s. Zero timeouts. 9,000/9,000 real
bookings recorded correctly in both the source-of-truth database and the reporting database.
Zero double-bookings.**

## What's left, honestly

- A small (~1.5% of traffic) bounded latency spike (up to ~30s) was found when RDS is down —
  quantified and documented, not fixed in this session.
- 10,000 and 25,000-user intermediate test tiers were skipped by direct instruction, going
  straight from 5,000 to 50,000 concurrent users.
- All AWS infrastructure provisioned for this proof has since been torn down in full.

---

*Full defect list, root causes, and reproduction commands: `docs/10-production-readiness.md`.*
