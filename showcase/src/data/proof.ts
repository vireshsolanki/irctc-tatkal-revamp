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
  name: "AWS Distributed Load Testing",
  url: "https://github.com/aws-solutions/distributed-load-testing-on-aws",
  description:
    "The tool behind every number here. It is AWS's own open-source load tester. It starts its own fleet of 20 machines, each with its own public IP, and fires from there. Not from a laptop. The same script ran at 5,000 and at 50,000 users at once.",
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
  title: "50,000 people at once. Zero errors. No seat sold twice.",
  intro:
    "The rest of this site shows code. This page shows a real run. We built the real AWS stack, hit it with 50,000 users at once, switched the databases off on purpose, and then checked every seat by hand.",
  source: "docs/10-production-readiness.md · reports/aws-50k-final-proof-2026-09-06.md",
};

export const proofMetrics: ProofMetric[] = [
  { label: "Users at once", value: "50,000", note: "20 load machines, 2,500 connections each, real AWS" },
  { label: "Errors", value: "0", note: "180,000 requests. No rate-limit errors, no server errors, no timeouts." },
  { label: "Tickets lost", value: "0", note: "9,000 in, 9,000 recorded. Three separate records agree." },
  { label: "Seats sold twice", value: "0", note: "77 confirmed tickets, 77 different berths, checked one by one." },
];

export const chaosHighlight = {
  eyebrow: "The test we are proudest of",
  title: "We switched the databases off. On purpose. Mid-run.",
  lead:
    "Booking never touches the user database or the cache. That is our central design bet. So we tested it the hard way. While 5,000 users were booking, we cut the app off from Postgres. Then from Redis. Then from both.",
  results: [
    { scenario: "Postgres off", tickets: "5,000 / 5,000", detail: "Every ticket issued. 99.87% answered correctly. A short latency tail, written up below." },
    { scenario: "Redis off", tickets: "5,000 / 5,000", detail: "Every ticket issued. 100% correct. No lag." },
    { scenario: "Both off", tickets: "5,000 / 5,000", detail: "Every ticket issued. 100% correct. Zero errors." },
  ],
  howTitle: "How we did it",
  how: "Not a mock. Not a feature flag. We revoked the real firewall rule that lets the app reach Postgres, while real traffic was live. Then we put it back. From the app's side, this looks exactly like a database outage.",
  whyTitle: "Why it held",
  why: [
    "A signed token carries who you are. No user lookup is needed to book.",
    "The seat decision happens in one place, DynamoDB. Postgres and Redis are not on that path.",
    "The booking record for the user database goes to a queue when Postgres is away. It is written when Postgres returns.",
    "Nothing waits on a database that is down.",
  ],
  caveat: "Found and written up: about 1.5% of requests waited up to 30 seconds while Postgres was off. Not fixed yet.",
};

export const proofStack: StackRow[] = [
  { layer: "Load", service: loadTestTool.name, role: "20 machines, 2,500 connections each, each with its own IP", url: loadTestTool.url },
  { layer: "Front door", service: "Application Load Balancer + AWS WAF", role: "Where traffic enters. WAF blocks floods and known attacks." },
  { layer: "App servers", service: "ECS Fargate", role: "2 to 12 servers. Warmed up before the window, then scaled on load." },
  { layer: "Seat decisions", service: "DynamoDB", role: "The one place a seat is given out. Every guarantee traces here." },
  { layer: "Users, wallet, sessions", service: "RDS Postgres + Redis", role: "Never on the booking path. We proved it by switching them off." },
  { layer: "Retry queue", service: "SQS + dead-letter queue", role: "Holds a booking record when Postgres is away, so it is retried, not lost." },
  { layer: "Infrastructure as code", service: "Terraform, 8 layers", role: "network, security, messaging, seats, accounts, edge, compute, observability" },
];

export const proofDefects: ProofDefect[] = [
  {
    id: "token",
    title: "Booking tokens lived in one server's memory",
    severity: "critical",
    symptom: "On two servers, 42% of real bookings failed with a false \"token already used\".",
    rootCause: "The load balancer sends each request to any server. That is required for fairness. A token made on one server was unknown to the other.",
    fix: "Tokens now live in the shared database. One atomic update marks a token used.",
  },
  {
    id: "beacon",
    title: "The anti-bot beacon and the fair queue order were per server",
    severity: "critical",
    symptom: "After the first fix, most bookings were still rejected on two servers.",
    rootCause: "Each server made its own random beacon and queue order at start. Two servers never agreed.",
    fix: "The first server's values win, written once to the shared database. Every other server adopts them.",
  },
  {
    id: "history",
    title: "Bookings never reached the reporting database",
    severity: "moderate",
    symptom: "After the first real test, the user database had 3 seed rows and no real bookings. The API had said yes thousands of times.",
    rootCause: "The write function existed and was correct. Nothing called it.",
    fix: "Wired it in. Then the outage test showed it needed a retry queue for when Postgres is away. Built on a queue that already existed.",
  },
];

export const chaosResults: ChaosResult[] = [
  { scenario: "Postgres off", concurrency: "5,000", ticketsIssued: "5,000 / 5,000", httpResult: "99.87% correct. A short latency tail, written up.", verdict: "verified" },
  { scenario: "Redis off", concurrency: "5,000", ticketsIssued: "5,000 / 5,000", httpResult: "100% correct. No errors, no lag.", verdict: "verified" },
  { scenario: "Both off", concurrency: "5,000", ticketsIssued: "5,000 / 5,000", httpResult: "100% correct. No errors.", verdict: "verified" },
  { scenario: "Final run, everything on", concurrency: "50,000", ticketsIssued: "9,000 / 9,000", httpResult: "180,000 requests. Zero errors. Zero seats sold twice.", verdict: "verified" },
];

export const proofScaleNote = {
  heading: "Two numbers, kept apart",
  body:
    "50,000 is how many connections hit the system at once. That is what stresses the front door, the servers and the database. 9,000 is how many real people could book in one batch. Each person books once, so 9,000 people give 9,000 outcomes, never more. More would mean a duplicate, which is the bug this system exists to stop.",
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
    title: "The database, asked directly",
    description:
      "Run against the real Postgres right after the 50,000 run. This is what the database returned. 9,000 bookings in. 77 confirmed, 8,923 waitlisted. That is scarcity working, not failure.",
    source: "reports/aws-50k-final-proof-2026-09-06.md",
    snippet:
      "$ psql \"$DATABASE_URL\" -c \"select count(*) from booking_history where id like 'finalproof-%';\" \\\n         -c \"select status, count(*) from booking_history where id like 'finalproof-%' group by status;\"\n\n count\n-------\n  9000\n(1 row)\n\n   status   | count\n------------+-------\n confirmed  |    77\n waitlisted |  8923\n(2 rows)",
  },
  {
    id: "dynamodb-collision",
    title: "Every confirmed seat, checked one by one",
    description:
      "Each booking record names the exact seat it got. We grouped all 77 confirmed tickets by train, class, date and berth, and looked for any group bigger than one. There were none.",
    source: "DynamoDB scan, tatkal-prod-tatkal table, inside the 15-minute record window",
    snippet:
      "total IDEM records found: 9000\nstatus breakdown: {'waitlisted': 8923, 'confirmed': 77}\n\ndistinct confirmed (train,class,date,berth) combos: 77\nCOLLISIONS (same berth, different bookings): 0",
  },
  {
    id: "chaos-command",
    title: "How \"Postgres off\" was done",
    description:
      "The real firewall rule, revoked live, then restored. Fully reversible. Same thing a real outage looks like from the app.",
    source: "reports/aws-loadtest-findings-2026-09-06.md",
    snippet:
      "# Cut it: Postgres becomes unreachable from the app\n$ aws ec2 revoke-security-group-ingress \\\n    --group-id sg-07e8a17cbed8174da --protocol tcp --port 5432 \\\n    --source-group sg-05d1b113d5f511e44\n\n# ... 5,000-user test runs against the live API here ...\n\n# Restore it\n$ aws ec2 authorize-security-group-ingress \\\n    --group-id sg-07e8a17cbed8174da --protocol tcp --port 5432 \\\n    --source-group sg-05d1b113d5f511e44",
  },
];

export const jmxSnippets = {
  intro:
    "One script, jmeter/dlt/tatkal-bookings.jmx, produced every result on this page. It behaves like a real person's one shot at booking, not a loop. Each row is one real user, already signed in, already armed, with a one-time booking token. Rows are made against the live app before the test starts.",
  csvDataSet:
    "<CSVDataSet testname=\"Booking CSV\">\n  <stringProp name=\"filename\">bookings.csv</stringProp>\n  <stringProp name=\"variableNames\">scenario,user_id,login_id,access_token,train_number,\n    class_code,origin_code,destination_code,journey_date,amount_paise,\n    idempotency_key,booking_token,payment_token,beacon_proof</stringProp>\n  <boolProp name=\"recycle\">false</boolProp>      <!-- one-shot: no replaying a row -->\n  <boolProp name=\"stopThread\">true</boolProp>    <!-- exhausted thread just ends -->\n</CSVDataSet>",
  successCriteria:
    "<JSR223PostProcessor testname=\"Normalize Expected Statuses\">\n  <stringProp name=\"script\">\n    def allowed = ['201', '202', '409', '429', '503']\n    if (allowed.contains(prev.getResponseCode())) {\n      prev.setSuccessful(true)\n    }\n  </stringProp>\n</JSR223PostProcessor>",
  note:
    "How many users, how fast to ramp up, and how long to hold are not in the script. The load tester sets them when a run is created. That is how one script ran at 5,000 and then at 50,000 without a change.",
};

export const faultToleranceMechanism = {
  heading: "Tested, not claimed",
  body:
    "Our central bet is that booking and accounts are separate. A signed token carries identity, so a booking can complete with Postgres and Redis both unreachable. That is a strong claim. So we cut the real network path to the real databases, mid-run, with real traffic, and watched.",
};

export const proofLimits = [
  "About 1.5% of requests waited up to 30 seconds while Postgres was off. Written up, not fixed.",
  "The reporting database does not yet record every later change to a ticket, such as a waitlist promotion. The seat database is unaffected.",
  "We went from 5,000 straight to 50,000. No 10,000 or 25,000 runs.",
  "The AWS stack was torn down after the run. This page is the record.",
];
