import type { EvidenceStatus } from "@/types/showcase";

export interface ProofMetric {
  label: string;
  value: string;
  note: string;
}

export interface ProofDefect {
  id: string;
  title: string;
  severity: "critical" | "moderate";
  symptom: string;
  rootCause: string;
  fix: string;
}

export interface StackRow {
  layer: string;
  service: string;
  role: string;
  url?: string;
}

export const loadTestTool = {
  name: "AWS Distributed Load Testing (official solution)",
  url: "https://github.com/aws-solutions/distributed-load-testing-on-aws",
  description:
    "The specific tool behind every number on this page: an open-source, AWS-maintained solution that provisions its own Fargate task fleet to generate load from real, independent AWS infrastructure — not a laptop, not a single machine. It drove the same JMeter script (jmeter/dlt/tatkal-bookings.jmx) at both 5,000 and 50,000 concurrent connections by scaling its own task count and per-task concurrency, with no change to the script itself.",
};

export interface ChaosResult {
  scenario: string;
  concurrency: string;
  ticketsIssued: string;
  httpResult: string;
  verdict: EvidenceStatus;
}

export const proofHero = {
  eyebrow: "Real AWS proof",
  title: "50,000 concurrent users. Not simulated — measured.",
  intro:
    "Every other tab in this showcase is honest about the line between code that exists and code that's been run for real. This tab is what's on the other side of that line: the real AWS stack, provisioned, driven to 50,000 concurrent connections with AWS's own load-testing solution, chaos-tested against real database outages, and checked at the physical-seat level for correctness.",
  source: "docs/10-production-readiness.md · reports/aws-50k-final-proof-2026-09-06.md",
};

export const proofMetrics: ProofMetric[] = [
  { label: "Peak concurrency", value: "50,000", note: "20 load-generator tasks × 2,500 connections each, real AWS" },
  { label: "Errors under load", value: "0", note: "Zero 429, zero 5xx, zero timeouts across 180,000 real requests" },
  { label: "Data loss", value: "0", note: "9,000/9,000 tickets — exact match across DynamoDB, RDS, and a live record scan" },
  { label: "Double-bookings", value: "0", note: "77 confirmed tickets → 77 distinct physical seats, checked directly" },
];

export const proofStack: StackRow[] = [
  { layer: "Load generation", service: loadTestTool.name, role: "Drove 50,000 concurrent connections from independently-provisioned Fargate tasks, each with its own public IP", url: loadTestTool.url },
  { layer: "Edge", service: "Application Load Balancer + AWS WAF", role: "Internet-facing entry point; WAF adds volumetric + managed-rule protection in front of the app" },
  { layer: "Compute", service: "ECS Fargate (on-demand + spot mix)", role: "2↔12 tasks, a scheduled pre-warm ahead of the window plus CPU/request-based autoscaling underneath" },
  { layer: "Allocation plane", service: "DynamoDB", role: "The actual source of truth for seat state, tokens, and fairness — every correctness guarantee traces here" },
  { layer: "Account plane", service: "RDS Postgres + ElastiCache Redis", role: "Users, wallet, OTP/session — deliberately never on the booking hot path, proven by killing both mid-test" },
  { layer: "Resilience", service: "SQS + DLQ", role: "Catches a booking-record write that fails when Postgres is down, so it's retried instead of lost" },
  { layer: "Infrastructure as code", service: "Terraform, 8 independently-applied layers", role: "network → security → messaging → allocation → account → edge → compute → observability" },
];

export const proofDefects: ProofDefect[] = [
  {
    id: "token",
    title: "Token entitlement lived in a per-process map",
    severity: "critical",
    symptom: "~42% of real bookings failed with a false 'token already used' error on the real 2-task deployment.",
    rootCause: "The load balancer correctly has no session stickiness (required for fairness at scale), so a token issued on one task was invisible to another.",
    fix: "Moved entitlement into the shared DynamoDB store behind a single atomic conditional update.",
  },
  {
    id: "beacon",
    title: "The anti-bot beacon and fairness queue shuffle were also per-process",
    severity: "critical",
    symptom: "After fixing the token bug, still mostly rejected bookings on the same 2-task setup.",
    rootCause: "Each app instance generated its own random beacon and queue order at boot — two instances never agreed on either.",
    fix: "One instance's proposal wins via a conditional DynamoDB create; every other instance adopts it.",
  },
  {
    id: "history",
    title: "Real bookings never reached the reporting database",
    severity: "moderate",
    symptom: "Direct inspection of RDS after the first real load test found only 3 seed rows — zero real bookings recorded, despite thousands of successful API calls.",
    rootCause: "The write function existed, correctly written, but had no caller anywhere in the codebase.",
    fix: "Wired it into the real booking path, then found (by chaos-testing it) that the fix itself needed a dead-letter queue for when Postgres is unreachable — built on infrastructure that already existed but had never been used.",
  },
];

export const chaosResults: ChaosResult[] = [
  { scenario: "RDS (Postgres) down", concurrency: "5,000", ticketsIssued: "5,000 / 5,000", httpResult: "99.87% correct · a small, bounded latency tail found and documented", verdict: "verified" },
  { scenario: "Redis down", concurrency: "5,000", ticketsIssued: "5,000 / 5,000", httpResult: "100% correct · zero errors, zero lag", verdict: "verified" },
  { scenario: "Both RDS and Redis down", concurrency: "5,000", ticketsIssued: "5,000 / 5,000", httpResult: "100% correct · zero errors", verdict: "verified" },
  { scenario: "Final 50,000-concurrency proof", concurrency: "50,000", ticketsIssued: "9,000 / 9,000", httpResult: "Zero 429/5xx/timeouts across 180,000 samples · zero seat collisions", verdict: "verified" },
];

export const proofScaleNote = {
  heading: "What \"50,000\" means here, precisely",
  body:
    "Two different numbers, kept honest rather than conflated. 50,000 is the number of concurrent connections hammering the system at once — that's what actually stresses the load balancer, the compute fleet, and the database. 9,000 is the number of distinct real bookable identities available in one test batch, capped by a real AWS WAF rate limit on the test-prep tooling's shared network path, not by the app. Since idempotency and single-use tokens are exactly the properties under test, no number of concurrent replays of the same 9,000 identities can create more than 9,000 real outcomes — creating more would mean the same person got booked twice, which is the one thing this system exists to prevent.",
};

export interface RawArtifact {
  id: string;
  title: string;
  description: string;
  source: string;
  snippet: string;
}

export const rawArtifacts: RawArtifact[] = [
  {
    id: "rds-query",
    title: "The actual RDS query, the actual output",
    description:
      "A direct psql query against the real RDS instance, run immediately after the final 50,000-concurrency test. Not a screenshot of a dashboard — this is what the database itself returned.",
    source: "reports/aws-50k-final-proof-2026-09-06.md",
    snippet:
      "$ psql \"$DATABASE_URL\" -c \"select count(*) from booking_history where id like 'finalproof-%';\" \\\n         -c \"select status, count(*) from booking_history where id like 'finalproof-%' group by status;\"\n\n count\n-------\n  9000\n(1 row)\n\n   status   | count\n------------+-------\n confirmed  |    77\n waitlisted |  8923\n(2 rows)",
  },
  {
    id: "dynamodb-collision",
    title: "The seat-collision check, against the live source of truth",
    description:
      "Every idempotency record from the run embeds the exact seat the booking allocated. Grouping all 77 confirmed tickets by (train, class, date, berth) and looking for a group bigger than 1 is a direct physical-seat check, not an inference from HTTP status codes.",
    source: "DynamoDB scan, tatkal-prod-tatkal table, run inside the 15-minute idempotency TTL window",
    snippet:
      "total IDEM records found: 9000\nstatus breakdown: {'waitlisted': 8923, 'confirmed': 77}\n\ndistinct confirmed (train,class,date,berth) combos: 77\nCOLLISIONS (same berth, different bookings): 0",
  },
  {
    id: "chaos-command",
    title: "How \"RDS is down\" was actually simulated",
    description:
      "Not a mock, not a feature flag — the real security-group rule that lets the app reach Postgres was revoked, live, while real traffic was hitting the API, then restored. Fully reversible, and it's the same mechanism a real AZ or maintenance event would look like from the app's side.",
    source: "reports/aws-loadtest-findings-2026-09-06.md",
    snippet:
      "# Cut it — Postgres becomes completely unreachable from the app\n$ aws ec2 revoke-security-group-ingress \\\n    --group-id sg-07e8a17cbed8174da --protocol tcp --port 5432 \\\n    --source-group sg-05d1b113d5f511e44\n\n# ... 5,000-concurrent-user test runs against the live API here ...\n\n# Restore it\n$ aws ec2 authorize-security-group-ingress \\\n    --group-id sg-07e8a17cbed8174da --protocol tcp --port 5432 \\\n    --source-group sg-05d1b113d5f511e44",
  },
];

export const jmxSnippets = {
  intro:
    "jmeter/dlt/tatkal-bookings.jmx is the one script behind every result on this page — the 5k, 50k, and all three chaos scenarios. It's built to be a real user's one shot at booking, not a synthetic loop: each CSV row is a fully pre-armed, single-use booking request (real Postgres user, server-signed JWT, pre-fetched booking/payment tokens, pre-computed anti-bot proof) generated by backend/cmd/jmeterprep against the live app before the test starts.",
  csvDataSet:
    "<CSVDataSet testname=\"Booking CSV\">\n  <stringProp name=\"filename\">bookings.csv</stringProp>\n  <stringProp name=\"variableNames\">scenario,user_id,login_id,access_token,train_number,\n    class_code,origin_code,destination_code,journey_date,amount_paise,\n    idempotency_key,booking_token,payment_token,beacon_proof</stringProp>\n  <boolProp name=\"recycle\">false</boolProp>      <!-- one-shot: no replaying a row -->\n  <boolProp name=\"stopThread\">true</boolProp>    <!-- exhausted thread just ends -->\n</CSVDataSet>",
  successCriteria:
    "<JSR223PostProcessor testname=\"Normalize Expected Statuses\">\n  <stringProp name=\"script\">\n    def allowed = ['201', '202', '409', '429', '503']\n    if (allowed.contains(prev.getResponseCode())) {\n      prev.setSuccessful(true)\n    }\n  </stringProp>\n</JSR223PostProcessor>",
  note:
    "Concurrency, task count, ramp-up, and hold-for aren't set inside this file — AWS Distributed Load Testing's own Traffic Shape overrides the Thread Group at test-creation time, which is what let the identical script run at 5,000 and then 50,000 concurrent connections without touching the script itself.",
};

export const faultToleranceMechanism = {
  heading: "How \"fault tolerant\" was actually tested, not just claimed",
  body:
    "The architecture's central bet is that the booking path (DynamoDB only) and the account plane (Postgres, Redis) are fully decoupled — a signed token carries identity, so a booking can commit with both of those systems completely unreachable. That's a strong claim, so it was tested the strongest honest way available: revoke the real network path to the real database, mid-test, with real concurrent traffic already hitting the API, then measure what happens before restoring it. Three runs, same method, same 5,000-concurrent-user load: RDS cut, Redis cut, then both cut together. All three came back with every ticket accounted for — the fault tolerance claim is something that was watched happen, not something inferred from a design doc.",
};

export const proofLimits = [
  "A small, bounded latency spike (up to ~30 seconds, affecting ~1.5% of traffic) was found when the database is down — quantified and documented, not silently hidden, and not yet fixed.",
  "The reporting-database write doesn't yet cover every ticket state transition (e.g. a waitlisted ticket later getting promoted) — the source-of-truth database is unaffected either way.",
  "The 10,000 and 25,000-concurrent-user intermediate tiers were skipped by direct instruction, going straight from 5,000 to 50,000.",
  "All AWS infrastructure provisioned for this proof has since been torn down — this page is the durable record.",
];
