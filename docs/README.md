# IRCTC Tatkal Revamp — Documentation

Read in order.

| Doc | What it is |
|---|---|
| [01-research-dossier.md](01-research-dossier.md) | Evidence base. ~45 annotated sources, confidence-tagged. Answers: how the infra handles concurrency, how multi-station booking works, how quota is allocated. |
| [02-how-it-works.md](02-how-it-works.md) | Mechanical walkthrough of the current system — static config → inventory model → the 10:00 stampede → charting. Where it breaks and why. |
| [03-hld.md](03-hld.md) | Proposed target architecture. Two blocking decisions flagged. |
| [04-international-comparison.md](04-international-comparison.md) | How China, Korea, Japan, Taiwan, Indonesia, Bangladesh, Europe and Ticketmaster solve the same problem — and what to steal. |
| [05-india-compliance.md](05-india-compliance.md) | Whether each foreign technique survives Indian regulation — Aadhaar, DPDP, RBI, CERT-In, MeitY, procurement. Verdict table. |
| [06-japan-switzerland.md](06-japan-switzerland.md) | The two highest-satisfaction rail systems. Why their advantage is capacity design, not booking tech — and the three things that do transfer. |

| [07-storage-architecture.md](07-storage-architecture.md) | **The storage decision.** DynamoDB conditional writes as distributed CAS; why Postgres and Redis are gone; spot-instance design. |

| [08-bot-defence.md](08-bot-defence.md) | Application-level bot defence beyond the WAF. Why blocking loses and removing the incentive wins. |

| **[09-engineering.md](09-engineering.md)** | **Engineering report — algorithms, concurrency model, failure handling, and measured load-test results.** Start here for a technical review. |

| **[10-production-readiness.md](10-production-readiness.md)** | **Real AWS proof.** The stack above, actually provisioned and driven to 50,000 concurrent connections, chaos-tested against real RDS/Redis outages, then torn down. Three cross-replica bugs found and fixed, full root causes, reproduction commands. |

**Sources:** [sources/](sources/) holds offline extracts of the primary documents — the CAG 2007 audit of the PRS, IRCTC official Tatkal FAQ, and the USENIX Security 2024 paper on ticket-grabbing apps.

## Confidence tags used throughout

| Tag | Meaning |
|---|---|
| `[A]` | Primary source — official Railways/CRIS/IRCTC/CAG document. Fact. |
| `[B]` | Corroborated secondary — consistent across credible independent sources. Safe working assumption. |
| `[C]` | Community/inferred — plausible, unverified. Validate before relying on it. |

Indian Railways has never published the reservation engine's design. Most online "IRCTC system design" material describes what a sensible engineer *would* build and presents it as what was built. Tag accordingly, and say plainly when something is unknown.

## The three things worth remembering

1. **Berth inventory is interval-shaped, not a counter.** A berth is a hotel room; legs are nights. The same berth is deliberately sold to several passengers whose journeys don't overlap. `[A]`
2. **Inventory is partitioned per train, one authoritative writer each.** The partition *is* the concurrency control. Preserve it. `[B]`
3. **The failures are boundary problems, not capacity problems.** More throughput fixes none of them. `[A]`
