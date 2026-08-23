# Storage Architecture — the decision

**Supersedes** the Postgres + Redis + EFS-WAL shape previously sketched in `PLAN.md` §7.
**Drivers:** spot instances, zero server-held state, horizontal scale, NoSQL WAL.

---

## 1. The answer

> **Amazon DynamoDB, single-table, with conditional writes as the commit primitive. Plus S3 for snapshots. No Postgres. No Redis. No attached volumes.**

Everything the servers hold is a **rebuildable cache**. Kill any node at any moment and lose nothing.

| Concern | Choice | Why |
|---|---|---|
| Berth state / WAL | **DynamoDB** | Conditional writes give distributed compare-and-swap |
| Idempotency records | **DynamoDB** + native TTL | Survives restarts; TTL solves the unbounded-map bug for free |
| Ledger / audit | **DynamoDB** + Streams | Append-only by construction |
| Config, quotas, profiles | **DynamoDB** | Read-mostly, cached in process |
| Change stream → projections | **DynamoDB Streams** | The read model the HLD already wanted |
| Cold-start snapshots | **S3** | Cheap, durable, not a server |
| Availability cache | **In-process** | Per-node, rebuildable, nothing to fail |
| Rate limiting | **In-process token bucket** | Per-node, no shared state |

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

## 7. Why Postgres and Redis are both gone

**Postgres** — RDS is a server with attached storage, failover, and connection limits. It is the opposite of spot-friendly, and everything we wanted it for (idempotency, ledger, config) maps cleanly onto DynamoDB items. Keep it only if offline analytics later justify a read-side sink fed from Streams — never in the request path.

**Redis** — with the two-tier design there is nothing left for it to do:

| Was going to hold | Now |
|---|---|
| Availability cache | In-process, rebuilt from Streams |
| Rate limiting | In-process token bucket per node |
| Queue position | **Signed token claim** — stateless |
| Session / entitlement | **Signed token claim** — stateless |
| Idempotency | DynamoDB with TTL |

> Your instinct was right: *"if redis goes down everything will be in chaos."* **The resolution is not a more available Redis — it is not having one.** Every remaining piece of state is either in a managed multi-AZ service or is a signed token that needs no storage at all.

This also removes ElastiCache from the bill and one whole failure mode from the diagram.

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
- **A hard dependency on one AWS service.** DynamoDB is multi-AZ by default, but it is a single point of dependency. Accepted deliberately: the alternative is running our own replicated state, which is exactly what we are trying to avoid.
