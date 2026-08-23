# Storage Architecture — the decision

**Supersedes** `PLAN.md` §7 as originally sketched.
**Drivers:** spot instances, no state on the app tier, horizontal scale, NoSQL WAL.
**Revised** after review: Postgres and Redis are back for the account plane — see §7. Removing them was an over-correction.

---

## 1. The answer

> **Three planes, three stores. DynamoDB for allocation. Postgres + Redis for user accounts. In-process cache for reads.**
>
> **The rule that makes it safe: at 10:00:00 a booking touches only a signed token and DynamoDB. Postgres and Redis can both be completely down and Tatkal still works.**

### The three planes

| Plane | Store | Workload | Down at 10:00 → |
|---|---|---|---|
| **Allocation** | **DynamoDB** + S3 | 50k/s bursts, conditional writes | 🔴 Booking stops |
| **Account** | **Postgres** + **Redis** | Users, passengers, history, sessions, OTP | 🟢 **Booking continues** |
| **Read** | In-process cache ← Streams | Availability, feed | 🟡 Stale, still serves |

### What lives where

| Data | Store | Why |
|---|---|---|
| Berth state / WAL | **DynamoDB** | Conditional writes give distributed compare-and-swap |
| Idempotency records | **DynamoDB** + native TTL | Survives restarts; TTL solves the unbounded-map bug for free |
| Ledger / audit of bookings | **DynamoDB** + Streams | Append-only by construction |
| Train config, quotas, profiles | **DynamoDB** | Read-mostly, cached in process at boot |
| Change stream → projections | **DynamoDB Streams** | The read model the HLD already wanted |
| Cold-start snapshots | **S3** | Cheap, durable, not a server |
| **User accounts, KYC status** | **Postgres** | Relational, and DPDP erasure needs it — §7 |
| **Passenger master list** | **Postgres** | 1:many per user, queried by user |
| **Booking history (user view)** | **Postgres** | Joins, pagination, "my trips" |
| **Consent + audit trail** | **Postgres** | DPDP obligation, must be queryable |
| **Aadhaar OTP challenges** | **Redis** | Short TTL, shared across nodes, high churn |
| **Session revocation denylist** | **Redis** | A signed token cannot be un-signed |
| **Login / OTP attempt throttling** | **Redis** | Must be shared, or per-node limits are meaningless |
| Availability cache, booking rate limit | **In-process** | Per-node, rebuildable, nothing to fail |

---

## 2. Why this is better than what we had, not just different

The previous shape had a blocker recorded in `CODEX-REVIEW.md` §6:

> `CompareAndSwapUint64` guarantees mutual exclusion **within one address space and nowhere else.** Two ECS tasks each holding train 12951 in memory both hand out berth 25.

That forced a single allocator task, a shard router, and ownership leases — a lot of machinery to make horizontal scale safe.

**DynamoDB conditional writes make that machinery unnecessary**, because a conditional write *is* a compare-and-swap, executed atomically by a service outside our processes:

```
   in-memory        atomic.CompareAndSwapUint64(&berth, old, old|mask)
                    → atomic within ONE process

   DynamoDB         UpdateItem SET occ = :new
                      ConditionExpression: occ = :old
                    → atomic across EVERY process, region-wide
```

Same primitive, same semantics, wider scope. `ConditionalCheckFailedException` is exactly a failed CAS — retry the next berth, precisely as the in-memory loop already does.

**One decision resolves three problems at once:**

| Problem | Resolved how |
|---|---|
| Two tasks double-book (§6 blocker) | The condition is evaluated globally, not per-process |
| Spot instance dies mid-flight | Node held only cache; truth was already committed |
| Horizontal write scale | Add allocator tasks freely — no router, no leases, no ownership guard |

---

## 3. The two-tier design — why this stays fast and cheap

The obvious objection: *"you just put a network round-trip in the hot path."*

Only for the **winners**, and there are almost none.

```
   50,000 requests at 10:00:00.000
        │
        ▼
   ┌─────────────────────────────────────────────┐
   │ TIER 1 — in-memory bitmap (per node)        │
   │ leg counter zero? occupancy clash?          │
   │ → REJECT, no network, ~nanoseconds          │
   └─────────────────────────────────────────────┘
        │  ~99% rejected here
        ▼  a few hundred survive
   ┌─────────────────────────────────────────────┐
   │ TIER 2 — DynamoDB conditional write         │
   │ the authoritative commit, ~5 ms             │
   └─────────────────────────────────────────────┘
        │
        ▼  ~100 succeed (the berths that exist)
```

**A train's Tatkal quota is ~100 berths. Only ~100 writes can possibly succeed.** Allowing for cache staleness causing retries, call it a few hundred conditional writes for the entire burst — against 50,000 inbound requests.

> **The expensive path is rare by construction.** Rejection is 99% of peak traffic, and rejection never leaves the process. This is the same insight as `PLAN.md` §4 — *at T+0 the system's main job is to say no, quickly* — now with the added benefit that saying no is also free.

**The memory tier is a hint; DynamoDB is truth.** A stale cache can cause a wasted attempt (condition fails, try the next berth) but can never cause a double-booking, because the condition is the gate.

---

## 4. Table design

Single table, `tatkal`.

### 4.1 Berth items — the WAL and the state

```
PK   T#12951#2026-08-24#SL#B#0025      ← berth is IN the partition key
SK   STATE
occ  6                                  ← the leg bitmask, as a Number
ver  3                                  ← monotonically increasing
```

**Berth in the partition key is the critical choice.** DynamoDB's documented per-partition ceiling is **1,000 write units/sec and 3,000 read units/sec**. Keying by train alone would put an entire popular train on one partition and throttle instantly. Keying by berth spreads a train's ~100 berths across ~100 partition keys, so there is no hot partition even at peak.

The commit:

```go
_, err := ddb.UpdateItem(ctx, &dynamodb.UpdateItemInput{
    TableName:           aws.String("tatkal"),
    Key:                 berthKey(train, date, class, berth),
    UpdateExpression:    aws.String("SET occ = :new, ver = ver + :one"),
    ConditionExpression: aws.String("occ = :old"), // ← the CAS
    ExpressionAttributeValues: map[string]types.AttributeValue{
        ":new": num(old | mask),
        ":old": num(old),
        ":one": num(1),
    },
})
var failed *types.ConditionalCheckFailedException
if errors.As(err, &failed) {
    // Lost the race. Identical handling to a failed in-memory CAS:
    // continue the scan to the next berth. Never retry the same berth blindly.
}
```

**We do not need a separate WAL.** The conditional write *is* the durable commit, and DynamoDB Streams *is* the append-only log.

### 4.2 Idempotency items — with TTL

```
PK        IDEM#<key>
SK        RECORD
status    pending_payment | confirmed | compensated
pnr, berth, mask, user
expiresAt 1756060800        ← DynamoDB TTL attribute
```

Claim the key with `ConditionExpression: attribute_not_exists(PK)`. That is **atomic idempotency across every node**, replacing the in-process `sync.Map` — which fixes three findings at once:

- `CODEX-REVIEW.md` §3.1 — unbounded map growth. **TTL handles eviction natively; no reaper needed.**
- §5.1 / §5.2 — key poisoning and pre-token registration. A conditional claim is exact.
- Retries after a spot interruption now resolve correctly instead of re-booking and double-charging.

### 4.3 Ledger, config, tokens

```
PK  LEDGER#<idempotency-key>   SK  allocation | settlement | compensation
PK  TRAIN#12951                SK  PROFILE          ← cached in process at boot
PK  TOKEN#<jti>                SK  SPENT            ← conditional write = single-use
```

Token single-use enforcement becomes a conditional write too — which is what makes entitlement limits real rather than advisory across nodes.

---

## 5. 🔴 The trap that would have bitten us on demo day

**DynamoDB on-demand tables do not start at unlimited throughput.**

Verified from AWS documentation:

- A new on-demand table has default **warm throughput of 12,000 read units/sec and 4,000 write units/sec**
- **"Throttling can occur if you exceed double your previous peak within 30 minutes"**

Now look at our traffic shape:

```
   09:59:59   ~0 requests/sec        ← previous peak ≈ nothing
   10:00:00   50,000 requests/sec    ← infinitely more than double
```

**Tatkal is the exact pathological case for on-demand auto-scaling.** A table idle all night then hit with a national stampede is precisely what the doubling rule punishes.

Three mitigations, and we should use all three:

1. **Set `WarmThroughput` explicitly** on the table so it is pre-provisioned for the spike rather than discovering it.
2. **The two-tier design already saves us** — only a few hundred writes reach DynamoDB, far under any warm-throughput floor. This is the strongest protection and it is architectural.
3. **Pre-warm before each window** with synthetic load, and keep read traffic flowing so the previous peak is never zero.

> Worth saying in the demo: *"we identified that DynamoDB's on-demand scaling rule — no more than double your previous peak — is hostile to a system whose entire traffic profile is a cliff at 10:00:00. Our two-tier design means the spike never reaches the database at all."* That is precisely the kind of specific, verifiable insight that separates a real design from a diagram.

---

## 6. Cold start — the one genuine cost

A fresh spot node has an empty cache. Naively it would either serve wrong availability or hammer DynamoDB.

```
   boot → load latest snapshot from S3        (~3 GB, seconds, parallel ranges)
        → replay DynamoDB Streams since the snapshot's sequence number
        → mark node READY only now
        → /healthz reports NOT ready until then, so the ALB holds traffic back
```

Snapshots are written to S3 periodically by any node (idempotent, timestamped). This is where `CODEX-REVIEW.md` §9's point about `/healthz` matters: **a node that has not warmed must fail its health check**, or ECS will route traffic to a node that thinks everything is free.

Two-minute spot interruption notice is ample for graceful drain — SIGTERM, stop accepting, finish in-flight settlements, exit. Nothing needs flushing, because nothing was only in memory.

---

## 7. Postgres and Redis — for the account plane, not the booking path

**An earlier draft of this document said "no Postgres, no Redis". That was wrong, and this section corrects it.**

Two mistakes in that reasoning:

1. **I over-generalised from the allocation path to the whole system.** The argument against a relational database was about the 10:00:00 booking commit. User management is a completely different workload and the argument does not carry.
2. **I claimed "RDS is the opposite of spot-friendly". That is simply incorrect.** Spot applies to *compute* — EC2 and Fargate tasks. RDS and ElastiCache are managed, multi-AZ services. Using them does not put state on our servers, which is the actual requirement. The app tier stays stateless either way.

### Why user management genuinely belongs in Postgres

| Need | Why DynamoDB is the wrong tool |
|---|---|
| **DPDP erasure requests** | "Delete everything about user X" is a cascading delete in SQL. Across a denormalised single table it is a scan-and-hope, and getting it wrong is a **regulatory breach**, not a bug |
| **DPDP access requests** | "Give me all my data" is a join. Same problem |
| Relational shape | users → passengers → bookings, all 1:many |
| Lookup by email / phone / Aadhaar hash | Needs several secondary indexes; GSIs are limited, cost extra, and are eventually consistent |
| "My trips", paginated and sorted | Trivial in SQL, awkward in DynamoDB |
| Admin, support, reporting | Ad-hoc SQL. There is no substitute |
| Referential integrity | Foreign keys actually enforce it |

> **`docs/05-india-compliance.md` §6.2 is the strongest argument here.** IRCTC would be a Significant Data Fiduciary under the DPDP Act — data-principal rights, consent records, an auditable trail, and children's data with verifiable parental consent. That is a relational problem with a legal deadline attached, and it should not be modelled as denormalised items.

### Why Redis genuinely earns its place

I previously argued sessions could be pure signed tokens. That is true right up until you need to **revoke** one — and a signed token cannot be un-signed. Three real jobs:

| Job | Why Redis |
|---|---|
| **Aadhaar OTP challenges** | Short TTL, must be shared across nodes, high churn, worthless once expired. This is Redis's ideal workload |
| **Session revocation denylist** | Short-TTL tokens + a denylist for the remaining validity window. Logout and "sign out everywhere" need this |
| **Login / OTP attempt throttling** | Brute-force protection is meaningless if each node counts separately |

### The rule that keeps this safe

> **Neither Postgres nor Redis may be reachable from the booking commit path.**

This is enforced by the pre-issued booking token, which was already the design:

```
   BEFORE the window          user logs in, verifies Aadhaar (OTP via Redis),
                              profile read from Postgres
                                        │
                                        ▼
                              signed BOOKING TOKEN issued — carries identity,
                              class and entitlement as signed claims
                                        │
   AT 10:00:00.000            verify signature (local, no network)
                                        │
                                        ▼
                              in-memory filter → DynamoDB conditional write
                              ← Postgres and Redis are NOT consulted
```

**Booking never needs to query the user table, because the token already asserts everything booking needs to know.** That is what makes it safe to depend on Postgres and Redis for the account plane.

### Failure matrix — the honest version

| Component down | Login | Token issuance | **Booking at 10:00** | Availability |
|---|---|---|---|---|
| **Redis** | Degraded (no OTP) | Degraded | 🟢 **Unaffected** | 🟢 Unaffected |
| **Postgres** | Down | Down | 🟢 **Unaffected** | 🟢 Unaffected |
| **DynamoDB** | 🟢 Fine | 🟢 Fine | 🔴 Stops | 🟡 Stale |
| One app node | 🟢 Fine | 🟢 Fine | 🟢 Fine | 🟢 Fine |

> Your original concern — *"if redis goes down everything will be in chaos"* — is answered by the **third column**, not by removing Redis. Redis going down at 10:00:00 stops new logins. It does not stop a single booking, because every user in the window already holds a signed token.

**Proof obligation:** a load test with Postgres and Redis stopped must still pass T1–T8. If any booking test fails, something crept into the hot path.

### Sizing

Both sit on the **account plane**, which is a fundamentally gentler workload than the allocation plane. Logins spread across the day; the 10:00:00 cliff does not hit them, because tokens were issued in advance. Start with a single-AZ RDS instance and a small ElastiCache node for the prototype, multi-AZ for anything real.

---

## 8. Local development — LocalStack

Everything above is in LocalStack Community: DynamoDB, DynamoDB Streams, S3.

```yaml
# docker-compose.yml
services:
  localstack:
    image: localstack/localstack:latest
    ports: ["4566:4566"]
    environment:
      SERVICES: dynamodb,s3
      DEBUG: "1"
    volumes: ["./deploy/init:/etc/localstack/init/ready.d"]

  tatkal:
    build: ./backend
    environment:
      AWS_ENDPOINT_URL: http://localstack:4566
      AWS_REGION: ap-south-1
      AWS_ACCESS_KEY_ID: test
      AWS_SECRET_ACCESS_KEY: test
      TATKAL_ROLE: allocator
    depends_on: [localstack]
```

Point the SDK at `AWS_ENDPOINT_URL` and the same binary runs locally and on AWS with no code difference. `deploy/init/` seeds the table and trains.

**Keep a `store.Store` interface with two implementations** — DynamoDB and in-memory. Unit tests keep using the in-memory one so `go test` stays fast and dependency-free; integration tests run against LocalStack. Do not let the AWS SDK leak into `internal/alloc`.

---

## 9. What this changes in the code

| Component | Change |
|---|---|
| `internal/alloc` | **Unchanged.** Still the in-memory tier-1 filter. Do not put the SDK in here |
| `internal/wal` | **Replaced** by `internal/store` with a `Store` interface; DynamoDB + memory implementations |
| `internal/cluster` | **Delete.** Its whole purpose was simulating ownership; conditional writes make ownership unnecessary |
| `internal/booking` | `records` sync.Map → DynamoDB idempotency items with TTL |
| `internal/ledger` | In-memory slice → DynamoDB items |
| Startup guard (§6 of review) | **No longer needed** — multiple allocators are now safe |
| Availability projection | Fed by DynamoDB Streams instead of local state |
| `/healthz` | Must report warm/ready, not a constant `true` |

**Net effect: fewer moving parts than the Postgres + Redis + EFS design, and it scales horizontally on spot instances rather than fighting them.**

---

## 10. Honest trade-offs

Nothing is free. What this costs:

- **Commit latency** goes from nanoseconds to ~5 ms. Irrelevant for throughput at this concurrency — 50k/s at 5 ms needs only ~250 in-flight requests — but it is a real change.
- **Cost at scale.** DynamoDB on-demand write units are not free. The two-tier design keeps writes to hundreds per burst rather than tens of thousands, which is what makes the economics work. **If tier 1 ever stops filtering aggressively, the bill explodes.** Treat the reject ratio as a monitored metric.
- **Eventual consistency on reads.** Availability from Streams lags by milliseconds. Already accepted — `PLAN.md` §7 requires that staleness be displayed, not hidden.
- **A hard dependency on one AWS service for booking.** DynamoDB is multi-AZ by default, but it is a single point of dependency for the allocation plane. Accepted deliberately: the alternative is running our own replicated state, which is exactly what we are avoiding.
- **Three stores instead of one.** More operational surface than a single-store design. Justified because the three planes have genuinely different workloads, different SLAs and different failure tolerances — and the boundary between them is enforced by the token, not by convention.
