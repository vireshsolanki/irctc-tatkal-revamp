"use client";

import { Activity, ArrowDown, ArrowRight, Banknote, Boxes, CircleCheck, Database, FileCheck2, Gauge, Landmark, ListChecks, Network, RefreshCcw, Scale, ShieldCheck, TrainFront, WalletCards } from "lucide-react";
import { ClaimCard } from "@/components/ClaimCard";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { evidenceCatalogue, getEvidence } from "@/data/evidence";
import { architectureNodes, drillFixture, fairnessFixture, heatmapFixture, ledgerFixture, metricsFixture, shardFixture } from "@/data/fixtures";
import { SecurityLab } from "@/features/security/SecurityLab";
import { AIPlannerArchitecture } from "@/features/system/AIPlannerArchitecture";
import type { DemoScenario, EvidenceStatus, SystemSection } from "@/types/showcase";

export const sections: Array<{ id: SystemSection; label: string; short: string }> = [
  { id: "architecture", label: "Architecture", short: "Request path" },
  { id: "planner", label: "AI planner", short: "Agent + guardrails" },
  { id: "payments", label: "Payments", short: "Funds lifecycle" },
  { id: "security", label: "Bot defence", short: "Proof boundary" },
  { id: "inventory", label: "Inventory & fairness", short: "Route legs" },
  { id: "ops", label: "Ops & evidence", short: "Signals and tests" },
  { id: "research", label: "Research & compliance", short: "Context" },
];

const statusOf = (status: string): EvidenceStatus => status as EvidenceStatus;

function Boundary({ proves, not }: { proves: string; not: string }) {
  return <div className="claim-boundary"><div><strong>What this proves</strong><p>{proves}</p></div><div><strong>What this does not prove</strong><p>{not}</p></div></div>;
}

function Architecture() {
  return <div className="system-content-stack" data-testid="architecture-section">
    <div className="system-intro"><div><span className="eyebrow"><Network size={16} aria-hidden="true" /> End-to-end path</span><h2>Prepare quietly. Commit decisively.</h2><p>Account prep — identity and wallet checks — happens before the booking window opens. At T−0, verification, admission, allocation, settlement and the database work together.</p></div><EvidenceBadge status="simulated" /></div>
    <div className="architecture-flow" data-tour="architecture" aria-label="Platform 10 request architecture">
      {architectureNodes.map((node, index) => <div className="architecture-step" key={node.title}><div className="step-index">{(index + 1).toString().padStart(2, "0")}</div><div><span>{node.phase}</span><h3>{node.title}</h3><p>{node.detail}</p><EvidenceBadge status={statusOf(node.status)} /></div>{index < architectureNodes.length - 1 && <ArrowRight className="desktop-arrow" size={18} aria-hidden="true" />}{index < architectureNodes.length - 1 && <ArrowDown className="mobile-arrow" size={18} aria-hidden="true" />}</div>)}
    </div>
    <div className="architecture-principles"><article><Database size={21} aria-hidden="true" /><h3>DynamoDB is truth</h3><p>A per-segment seat occupancy record in memory is a fast cache; the real safeguard is a database write that only succeeds if the seat is free.</p></article><article><ShieldCheck size={21} aria-hidden="true" /><h3>Account services stay isolated</h3><p>Identity and spending checks happen before the window opens. A signed booking authorization carries approval into the window, skipping account services (Postgres, Redis).</p></article><article><Boxes size={21} aria-hidden="true" /><h3>A fixed-size settlement queue</h3><p>Settlement runs through a fixed-size queue; when full, it declines extra work with a clear retry signal.</p></article></div>
    <Boundary proves="The repository contains the seat allocator, the database boundary, wallet authorization, the settlement queue, and the ledger." not="This diagram is not a deployed system, a latency trace, or a load-test result." />
  </div>;
}

const paymentCases = [
  { title: "Successful payment", detail: "available → held → captured", state: "Captured", status: "implemented" as const },
  { title: "Gateway delayed", detail: "the hold stays within its time limit; the PNR is already visible", state: "Queued", status: "simulated" as const },
  { title: "Decline", detail: "capture fails → booking reversed → funds released", state: "Released", status: "simulated" as const },
  { title: "System too busy", detail: "declines extra requests with a clear retry signal", state: "Retry", status: "implemented" as const },
  { title: "Duplicate request", detail: "a repeat request returns the original result", state: "1 capture", status: "implemented" as const },
  { title: "Restart recovery", detail: "the saved claim and ledger survive a restart", state: "Recovered", status: "simulated" as const },
] as const;

function Payments() {
  return <div className="system-content-stack" data-testid="payments-section">
    <div className="system-intro"><div><span className="eyebrow"><WalletCards size={16} aria-hidden="true" /> RailwayCoins lifecycle</span><h2>Funds move through explicit states</h2><p>Today&apos;s handler holds funds in the RailwayCoins wallet during booking, then a signed booking authorization drives capture or release. Preparing it before the window opens is the intended design.</p></div><EvidenceBadge status="implemented" /></div>
    <div className="money-flow" aria-label="Wallet state transition"><div><span>Available</span><strong>₹3,200</strong><small>Ready to spend</small></div><ArrowRight aria-hidden="true" /><div className="money-held"><span>Held</span><strong>₹1,810</strong><small>Reserved for this booking</small></div><ArrowRight aria-hidden="true" /><div className="money-captured"><span>Captured</span><strong>₹1,810</strong><small>Confirmed after the berth is booked</small></div><div className="release-branch"><RefreshCcw size={16} aria-hidden="true" /><span>If the booking fails, the hold returns to available</span></div></div>
    <div className="payment-case-grid">{paymentCases.map((item) => <article key={item.title}><div><Banknote size={18} aria-hidden="true" /><EvidenceBadge status={item.status} /></div><h3>{item.title}</h3><p>{item.detail}</p><strong>{item.state}</strong></article>)}</div>
    <ClaimCard item={getEvidence("wallet")} />
  </div>;
}

function Inventory() {
  return <div className="system-content-stack" data-testid="inventory-section">
    <div className="system-intro"><div><span className="eyebrow"><TrainFront size={16} aria-hidden="true" /> Inventory & fairness</span><h2>A berth is a row of journey segments</h2><p>Each berth tracks its per-segment seat occupancy record — which journey segments are taken. Two passengers can share a berth if their segments don&apos;t overlap.</p></div><EvidenceBadge status="simulated" /></div>
    <div className="heatmap-card"><div className="heatmap-header"><div><span className="station-board">GANDHIDHAM EXP · 20686</span><h3>Representative seat occupancy by journey segment</h3></div><span className="illustrative-chip">Illustrative data</span></div><div className="heatmap-scroll"><table><caption>Which journey segments are occupied or free, by berth</caption><thead><tr><th>Berth</th>{heatmapFixture.legs.map((leg) => <th key={leg}>{leg}</th>)}</tr></thead><tbody>{heatmapFixture.rows.map((row) => <tr key={row.berth}><th>{row.berth}</th>{row.occupancy.split("").map((value, index) => <td key={`${row.berth}-${index}`}><span className={value === "1" ? "leg occupied" : "leg free"}>{value === "1" ? "Occupied" : "Free"}</span></td>)}</tr>)}</tbody></table></div><div className="heatmap-legend"><span><i className="leg occupied" /> Occupied</span><span><i className="leg free" /> Free</span></div></div>
    <div className="inventory-grid"><article className="shard-card"><div className="card-title"><Boxes size={19} aria-hidden="true" /><h3>Inventory partitions (shards)</h3></div><p>Each shard is a per-train-and-class inventory partition, tracked independently.</p>{shardFixture.map((shard) => <div className="shard-row" key={shard.key}><div><strong>{shard.key}</strong><span>sequence {shard.sequence} · {shard.strategy}</span></div><div><span>{shard.occupied}/{shard.berths}</span><progress max={shard.berths} value={shard.occupied} aria-label={`${shard.key} occupancy`} /></div></div>)}</article><article className="waitlist-card"><div className="card-title"><ListChecks size={19} aria-hidden="true" /><h3>Waitlist</h3></div><div className="waitlist-number"><span>WL</span><strong>12</strong></div><p>If randomized admission passes but the seat budget is exhausted, the request waitlists or sells out. Final chart preparation (the pre-departure seat chart) can promote from the queue once, then closes it.</p><EvidenceBadge status="implemented" /></article></div>
    <article className="jain-card"><div><span className="eyebrow"><Scale size={16} aria-hidden="true" /> Jain fairness index</span><h3>Randomized admission comparison</h3></div><div className="jain-values"><div><span>Arrival order (first-come-first-served)</span><strong>{fairnessFixture.fcfs.jain}</strong><progress max="1" value={fairnessFixture.fcfs.jain} aria-label="Arrival-order Jain fairness index" /></div><ArrowRight aria-hidden="true" /><div><span>Randomized</span><strong>{fairnessFixture.randomised.jain}</strong><progress max="1" value={fairnessFixture.randomised.jain} aria-label="Randomized Jain fairness index" /></div></div><Boundary proves="This comparison uses the Jain fairness index (a standard 0-to-1 score; 1.0 means perfectly even) to show how removing the speed advantage changes who gets a seat." not="These numbers are illustrative and do not prove real-world bot win rates or fairness under live load." /></article>
  </div>;
}

function Ops() {
  const metricCards = [["Requests", metricsFixture.requests.toLocaleString("en-IN")], ["Throughput", `${metricsFixture.requestsPerSecond.toLocaleString("en-IN")}/s`], ["Accepted", metricsFixture.accepted.toLocaleString("en-IN")], ["Errors", metricsFixture.errors.toLocaleString("en-IN")], ["Duplicate PNRs", metricsFixture.duplicatePnrs.toLocaleString("en-IN")], ["Oversells", metricsFixture.oversells.toLocaleString("en-IN")]];
  const drillCards = [["Requests", drillFixture.requests.toLocaleString("en-IN")], ["Rate", `${drillFixture.meanRps.toLocaleString("en-IN")}/s`], ["Answer time p50", `${drillFixture.p50Ms} ms`], ["Confirmed", drillFixture.confirmed.toLocaleString("en-IN")], ["Clear no", drillFixture.fastRejected.toLocaleString("en-IN")], ["Seats sold twice", drillFixture.duplicateBerths.toLocaleString("en-IN")]];
  return <div className="system-content-stack" data-testid="ops-section">
    <div className="system-intro"><div><span className="eyebrow"><Activity size={16} aria-hidden="true" /> Ops & evidence</span><h2>Correctness is a number, not a mood</h2><p>The cards below show the clean local run from Friday, August 28, 2026: load tests passed, and the 1,000-request run returned only `202 Accepted` on the DynamoDB path. The rig then hit its limit at 5,000 and failed at 10,000.</p></div><span className="illustrative-chip">Measured local stack</span></div>
    <div className="metric-grid">{metricCards.map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong><small>{metricsFixture.scenario}</small></article>)}</div>
    <p className="ops-newer">A newer run on the in-memory store, {drillFixture.measuredAt.slice(0, 10)}:</p>
    <div className="metric-grid">{drillCards.map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong><small>{drillFixture.scenario}</small></article>)}</div>
    <div className="ops-grid"><article className="invariant-card"><div className="card-title"><Gauge size={19} aria-hidden="true" /><h3>Invariant status</h3></div><div className="big-ok"><CircleCheck size={28} aria-hidden="true" /><div><strong>The measured burst held every invariant</strong><span>{metricsFixture.measuredAt} · IST</span></div></div><ul><li><span>Overlap violations</span><strong>{metricsFixture.oversells}</strong></li><li><span>Duplicate PNRs</span><strong>{metricsFixture.duplicatePnrs}</strong></li><li><span>95th-percentile (p95) latency</span><strong>{metricsFixture.p95Ms} ms</strong></li></ul><p>{metricsFixture.boundaryNote}</p></article><article className="ledger-card"><div className="card-title"><FileCheck2 size={19} aria-hidden="true" /><h3>Recent ledger entries</h3><span>Illustrative</span></div><div className="ledger-table" role="table" aria-label="Illustrative recent ledger entries">{ledgerFixture.map((row) => <div role="row" key={row.id}><span role="cell">{row.at}</span><strong role="cell">{row.type}</strong><span role="cell">{row.pnr}</span><span role="cell">₹{row.amount}</span></div>)}</div></article></div>
    <div className="test-evidence"><h3>Evidence ladder</h3><div><article><EvidenceBadge status="implemented" /><strong>Unit + race-condition tests</strong><p>Unit and race-condition tests cover the allocator, database layer, gateway, wallet, ledger, and fairness.</p></article><article><EvidenceBadge status="implemented" /><strong>Real-stack end-to-end tests</strong><p>The full browser flow — login, duplicate-safe requests, invalid-proof handling, waitlisting, final chart preparation, and wallet checks — passed against the live stack on Friday, August 28, 2026.</p></article><article><EvidenceBadge status="implemented" /><strong>JMeter load-test results against the live stack</strong><p>The load-test plan records the clean 1,000-request success, the rig&apos;s limits at 5,000, and the timeout wall at 10,000. An earlier hidden `401` was a test-plan bug, not a server failure.</p></article></div></div>
    <ClaimCard item={getEvidence("load")} />
  </div>;
}

function Research() {
  const cards = [
    { icon: Network, title: "Architecture research", status: "implemented" as const, copy: "Per-segment seat occupancy records, database writes that only succeed if the seat is free, fixed-size queues, and automatic reversal on failure handle contention without locking a seat during payment.", source: "docs/01-research-dossier.md · docs/03-hld.md" },
    { icon: Landmark, title: "Indian compliance", status: "planned" as const, copy: "Consent, purpose limitation, auditability, and data minimization all matter. The design never stores an Aadhaar number; compliance review remains a real gate.", source: "docs/05-india-compliance.md" },
    { icon: Scale, title: "International comparison", status: "simulated" as const, copy: "China’s candidate-queue mode, Korea’s lottery, Ticketmaster’s waiting rooms, and EU dynamic pricing all land on the same answer: every high-demand system rations.", source: "docs/04-international-comparison.md · docs/06-japan-switzerland.md" },
  ];
  return <div className="system-content-stack" data-testid="research-section">
    <div className="system-intro"><div><span className="eyebrow"><Landmark size={16} aria-hidden="true" /> Research & compliance</span><h2>The system is a policy choice in software</h2><p>Platform 10 pairs technical controls with explicit boundaries around fairness, finance, and compliance.</p></div></div>
    <div className="research-grid">{cards.map(({ icon: Icon, ...card }) => <article key={card.title}><Icon size={22} aria-hidden="true" /><EvidenceBadge status={card.status} /><h3>{card.title}</h3><p>{card.copy}</p><span>{card.source}</span></article>)}</div>
    <div className="research-note"><ShieldCheck size={22} aria-hidden="true" /><div><strong>Compliance is not simulated consent</strong><p>This showcase stores no identity, payment, Aadhaar, cookie, authentication, or analytics data. Its summaries are not legal advice or a completed impact assessment.</p></div></div>
    <div className="claim-grid">{evidenceCatalogue.filter((item) => ["allocator", "random-admission", "beacon"].includes(item.id)).map((item) => <ClaimCard item={item} compact key={item.id} />)}</div>
  </div>;
}

export function SystemExplorer({ section, scenario, onSectionChange, onScenarioChange }: { section: SystemSection; scenario?: string | null; onSectionChange: (section: SystemSection) => void; onScenarioChange: (scenario: DemoScenario) => void }) {
  return <div className="system-shell" data-testid="system-explorer"><aside className="system-nav" aria-label="System explorer sections"><div className="system-nav-title"><span>System explorer</span><small>Choose a lens</small></div>{sections.map((item, index) => <button key={item.id} onClick={() => onSectionChange(item.id)} className={section === item.id ? "active" : ""} aria-current={section === item.id ? "page" : undefined}><span>{(index + 1).toString().padStart(2, "0")}</span><div><strong>{item.label}</strong><small>{item.short}</small></div><ArrowRight size={16} aria-hidden="true" /></button>)}</aside><main className="system-main" id="system-content" tabIndex={-1}>{section === "architecture" && <Architecture />}{section === "planner" && <AIPlannerArchitecture />}{section === "payments" && <Payments />}{section === "security" && <SecurityLab scenario={scenario} onScenarioChange={onScenarioChange} />}{section === "inventory" && <Inventory />}{section === "ops" && <Ops />}{section === "research" && <Research />}</main></div>;
}
