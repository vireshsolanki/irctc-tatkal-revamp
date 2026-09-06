# Tatkal — AWS infrastructure

Terraform for the allocation engine described in [`docs/07-storage-architecture.md`](../../docs/07-storage-architecture.md)
and [`docs/09-engineering.md`](../../docs/09-engineering.md).

Sized for **50,000 requests/second at a fixed instant**, with no downtime, no
duplicate allocation, and continued booking when the account plane is down.

---

## Layout

```
bootstrap/                 S3 state bucket + lock table (LOCAL state, run once)
modules/
  network/                 VPC, 3 AZs, NAT per AZ, gateway + interface endpoints
  security/                Shared SGs — owned here to avoid a dependency cycle
  data-allocation/         DynamoDB (warm throughput, Streams, PITR) + S3 snapshots
  data-account/            RDS Postgres Multi-AZ + ElastiCache Redis with failover
  messaging/               SQS settlement queue + DLQ
  edge/                    ALB, TLS, WAF
  compute/                 ECS Fargate, IAM, autoscaling incl. scheduled windows
  observability/           SNS, correctness alarms, window dashboard
envs/prod/
  00-network/  10-security/  20-messaging/  30-data-allocation/
  40-data-account/  50-edge/  60-compute/  70-observability/
```

**One state file per layer.** Each `backend.tf` sets its own `key`, so a
mistake in compute cannot corrupt the network state, and layers can be applied
by different people at different times. Layers read each other through
`terraform_remote_state`, never by hardcoded ARNs.

---

## Deploy order

Numbered so the order is unambiguous. Dependencies flow strictly upward.

```bash
# 0. once per account — creates the state bucket this all depends on
cd bootstrap
terraform init && terraform apply -var account_alias=prod01

# 1. copy the bucket name into envs/prod/backend.hcl and common.tfvars
cp envs/prod/common.tfvars.example envs/prod/common.tfvars

# 2. then, in order:
for layer in 00-network 10-security 20-messaging 30-data-allocation \
             40-data-account 50-edge 60-compute 70-observability; do
  cd envs/prod/$layer
  terraform init -backend-config=../backend.hcl
  terraform plan  -var-file=../common.tfvars -out=tfplan
  terraform apply tfplan
  cd -
done
```

---

## Prerequisites — the three inputs with no default

Create these before `50-edge` and `60-compute`, or those layers will not plan.

**1. ACM certificate** (`50-edge` → `certificate_arn`)

```bash
aws acm request-certificate --domain-name tatkal.example.in \
  --validation-method DNS --region ap-south-1
```

**2. Container image** (`60-compute` → `image`)

Pin by **digest**, not tag — a mutable tag means a task replacement during a
window could silently pull different code.

```bash
aws ecr create-repository --repository-name tatkal --region ap-south-1 \
  --image-scanning-configuration scanOnPush=true

docker build -t tatkal . && docker push <acct>.dkr.ecr.ap-south-1.amazonaws.com/tatkal:v1
aws ecr describe-images --repository-name tatkal \
  --image-ids imageTag=v1 --query 'imageDetails[0].imageDigest' --output text
# image = "<acct>.dkr.ecr.ap-south-1.amazonaws.com/tatkal@sha256:..."
```

**3. Application secret** (`60-compute` → `app_secret_arn`)

One Secrets Manager secret holding four keys. The task pulls each by JSON key,
so nothing sensitive enters the task definition or Terraform state.

```bash
aws secretsmanager create-secret --name tatkal/prod/app --region ap-south-1 \
  --secret-string "$(jq -n \
    --arg a "$(openssl rand -hex 32)" --arg t "$(openssl rand -hex 32)" \
    --arg p "$(openssl rand -hex 32)" --arg j "$(openssl rand -hex 32)" \
    '{admin_key:$a, token_signing_key:$t, payment_signing_key:$p, jwt_secret:$j}')"
```

Postgres and Redis credentials are **not** in this list — Terraform generates
those and writes them to their own secrets automatically.

Everything else has a working default.

---

## The decisions that carry the 50k requirement

### DynamoDB warm throughput — the one that would bite on the day

A new on-demand table starts around **4,000 write units/sec**, and AWS throttles
when traffic exceeds **double the previous peak within 30 minutes**. Tatkal goes
from idle at 09:59:59 to a national stampede at 10:00:00 — the exact case that
rule punishes. `warm_throughput` is set explicitly in `30-data-allocation`.

The berth is also **in the partition key**, so a train's berths spread across
many partitions. Keying by train alone would hit the 1,000 WCU/s per-partition
ceiling on the first popular train.

### On-demand during the window, Spot outside it

AWS documents that *"Fargate and Amazon EC2 don't replace Spot capacity with
on-demand capacity."* If Spot is short at 09:55 we simply run
under-provisioned, at an event we cannot reschedule. `on_demand_base`
guarantees a floor before any Spot weighting applies.

### Scheduled scaling, because reactive cannot work

Traffic goes 0 → peak in one second. CloudWatch is minute-granularity and an
ECS scale-out takes 30s–2min, so the burst is over before any policy reacts.
The windows are fixed and known, so we pre-scale at **04:00 UTC = 09:30 IST**,
thirty minutes ahead so tasks warm from the S3 snapshot first. Target tracking
is retained only as a safety net.

> Schedules are UTC. Getting this wrong pre-scales five and a half hours late.

### Capacity sizing for 50k req/s

| Layer | How it gets there |
|---|---|
| **ALB** | Scales itself — but see the pre-warm note below |
| **ECS** | `scheduled_actions` lifts `min_capacity` to 60 at 04:00 UTC, ceiling 120. At the measured per-task rate that is comfortable headroom over 50k/s |
| **DynamoDB** | `warm_throughput` pre-provisioned; only requests that pass the in-memory tier-1 filter reach it at all |
| **Postgres / Redis** | Not on the booking path, so they do not scale with the burst |

> ⚠️ **ALB pre-warming.** An ALB scales on observed traffic, and a cold-to-peak
> jump in one second is exactly what it is slowest at. For a real launch window,
> raise an AWS Support case ahead of time describing the expected surge — this
> is a documented request type and it is free. Terraform cannot do it for you.

### No duplicate allocation

The invariant is enforced by **DynamoDB conditional writes** — a compare-and-swap
evaluated globally rather than per-process. Infrastructure supports it with
point-in-time recovery, deletion protection, and alarms on `ThrottledRequests`
and `SystemErrors`, because a failed conditional write is a correctness event,
not a performance one.

### Surviving a datastore failure

| Component down | Effect |
|---|---|
| **Redis** | Logins degrade. **Bookings unaffected** — the signed token carries identity |
| **Postgres** | Account features down. **Bookings unaffected** |
| **One AZ** | NAT per AZ, Multi-AZ RDS, Redis automatic failover, tasks in 3 AZs |
| **DynamoDB** | Booking stops. This is the one hard dependency, accepted deliberately |

The application enforces the boundary — `boundary_test.go` fails the build if
the booking path imports the account plane. Infrastructure gives both stores
Multi-AZ anyway, because losing logins during a window is its own outage.

### Zero-downtime deploys

`deployment_minimum_healthy_percent = 100` with `maximum_percent = 200`: new
tasks start and pass `/healthz` before any old task drains. The circuit breaker
rolls back automatically, so a bad image cannot take a window down.

`/healthz` reports **warm**, not a constant 200 — a task still replaying the
stream fails the check and the ALB holds traffic back.

---

## Production practices in use

- **Per-layer state**, S3 backend, versioned and KMS-encrypted, DynamoDB locking
- **`prevent_destroy`** on state, the allocation table, RDS, and Redis
- **Secrets Manager** for every credential; nothing sensitive in a task
  definition, a plan, or state consumers
- **Least-privilege IAM** — no wildcard resources, no `Scan` on the allocation
  table, no `DeleteTable`
- **KMS CMKs** per plane with rotation enabled
- **Encryption in transit and at rest** everywhere, TLS-only bucket policies
- **Variable validation** that rejects configurations we know break: fewer than
  3 AZs, `wave_every_ms = 0` (silently disables fairness), warm throughput below
  the on-demand default
- **`default_tags`** on every provider
- **Version pinning** on Terraform and providers

---

## Cost note

The steady-state footprint is modest; the window is not. `on_demand_base = 20`
and a `max_capacity` of 120 exist to survive a burst that lasts ten minutes a
day. Scheduled scale-down at 06:15 UTC returns the fleet to `min_capacity`.
Review `warm_throughput` against real traffic after the first live window —
it is deliberately generous and is the largest single line item.
