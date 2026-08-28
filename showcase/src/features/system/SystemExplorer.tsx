"use client";

import { Activity, ArrowDown, ArrowRight, Banknote, Boxes, CircleCheck, Database, FileCheck2, Gauge, Landmark, ListChecks, Network, RefreshCcw, Scale, ShieldCheck, TrainFront, WalletCards } from "lucide-react";
import { ClaimCard } from "@/components/ClaimCard";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { evidenceCatalogue, getEvidence } from "@/data/evidence";
import { architectureNodes, fairnessFixture, heatmapFixture, ledgerFixture, metricsFixture, shardFixture } from "@/data/fixtures";
import { SecurityLab } from "@/features/security/SecurityLab";
import type { DemoScenario, EvidenceStatus, SystemSection } from "@/types/showcase";

export const sections: Array<{ id: SystemSection; label: string; short: string }> = [
  { id: "architecture", label: "Architecture", short: "Request path" },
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
    <div className="system-intro"><div><span className="eyebrow"><Network size={16} aria-hidden="true" /> End-to-end path</span><h2>Prepare quietly. Commit decisively.</h2><p>The intended product prepares account work before the window. At T−0, current signature, admission, allocation, settlement, and durable store components protect the scarce path.</p></div><EvidenceBadge status="simulated" /></div>
    <div className="architecture-flow" data-tour="architecture" aria-label="Platform 10 request architecture">
      {architectureNodes.map((node, index) => <div className="architecture-step" key={node.title}><div className="step-index">{(index + 1).toString().padStart(2, "0")}</div><div><span>{node.phase}</span><h3>{node.title}</h3><p>{node.detail}</p><EvidenceBadge status={statusOf(node.status)} /></div>{index < architectureNodes.length - 1 && <ArrowRight className="desktop-arrow" size={18} aria-hidden="true" />}{index < architectureNodes.length - 1 && <ArrowDown className="mobile-arrow" size={18} aria-hidden="true" />}</div>)}
    </div>
    <div className="architecture-principles"><article><Database size={21} aria-hidden="true" /><h3>DynamoDB is truth</h3><p>The in-memory bitmap is a fast, rebuildable filter. The conditional write is the durable collision gate.</p></article><article><ShieldCheck size={21} aria-hidden="true" /><h3>Account plane isolated</h3><p>A signed pre-authorization carries identity and spending authority into the booking window.</p></article><article><Boxes size={21} aria-hidden="true" /><h3>Bounded settlement</h3><p>A finite worker pool makes queue pressure explicit instead of spawning unbounded work.</p></article></div>
    <Boundary proves="The repository contains the allocator, durable store boundary, wallet authorization, bounded settlement and ledger components." not="The diagram is not a deployed topology, latency trace, or load-test result." />
  </div>;
}

const paymentCases = [
  { title: "Happy capture", detail: "available → held → captured", state: "Captured", status: "implemented" as const },
  { title: "Gateway delayed", detail: "hold remains bounded; PNR is visible", state: "Queued", status: "simulated" as const },
  { title: "Decline", detail: "capture fails → compensate → release", state: "Released", status: "simulated" as const },
  { title: "Queue pressure", detail: "fail fast with retry guidance", state: "Retry", status: "implemented" as const },
  { title: "Duplicate", detail: "same key → original result", state: "1 capture", status: "implemented" as const },
  { title: "Restart recovery", detail: "durable claim and ledger survive", state: "Recovered", status: "simulated" as const },
] as const;

function Payments() {
  return <div className="system-content-stack" data-testid="payments-section">
    <div className="system-intro"><div><span className="eyebrow"><WalletCards size={16} aria-hidden="true" /> RailwayCoins lifecycle</span><h2>Funds move through explicit states</h2><p>The current handler authorizes a wallet hold around booking, then signed spend authorization, capture, or release are handled across the booking and settlement flow. Pre-window preparation below is the intended product design.</p></div><EvidenceBadge status="implemented" /></div>
    <div className="money-flow" aria-label="Wallet state transition"><div><span>Available</span><strong>₹3,200</strong><small>Prepared balance</small></div><ArrowRight aria-hidden="true" /><div className="money-held"><span>Held</span><strong>₹1,810</strong><small>Bounded authorization</small></div><ArrowRight aria-hidden="true" /><div className="money-captured"><span>Captured</span><strong>₹1,810</strong><small>After berth commit</small></div><div className="release-branch"><RefreshCcw size={16} aria-hidden="true" /><span>Failure path: release to available</span></div></div>
    <div className="payment-case-grid">{paymentCases.map((item) => <article key={item.title}><div><Banknote size={18} aria-hidden="true" /><EvidenceBadge status={item.status} /></div><h3>{item.title}</h3><p>{item.detail}</p><strong>{item.state}</strong></article>)}</div>
    <ClaimCard item={getEvidence("wallet")} />
  </div>;
}

function Inventory() {
  return <div className="system-content-stack" data-testid="inventory-section">
    <div className="system-intro"><div><span className="eyebrow"><TrainFront size={16} aria-hidden="true" /> Inventory & fairness</span><h2>A berth is a row of journey legs</h2><p>A passenger can reuse the same physical berth only when journey masks do not overlap.</p></div><EvidenceBadge status="simulated" /></div>
    <div className="heatmap-card"><div className="heatmap-header"><div><span className="station-board">GANDHIDHAM EXP · 20686</span><h3>Representative route-leg occupancy</h3></div><span className="illustrative-chip">Illustrative data</span></div><div className="heatmap-scroll"><table><caption>Occupied and free train journey legs by berth</caption><thead><tr><th>Berth</th>{heatmapFixture.legs.map((leg) => <th key={leg}>{leg}</th>)}</tr></thead><tbody>{heatmapFixture.rows.map((row) => <tr key={row.berth}><th>{row.berth}</th>{row.occupancy.split("").map((value, index) => <td key={`${row.berth}-${index}`}><span className={value === "1" ? "leg occupied" : "leg free"}>{value === "1" ? "Occupied" : "Free"}</span></td>)}</tr>)}</tbody></table></div><div className="heatmap-legend"><span><i className="leg occupied" /> Occupied</span><span><i className="leg free" /> Free</span></div></div>
    <div className="inventory-grid"><article className="shard-card"><div className="card-title"><Boxes size={19} aria-hidden="true" /><h3>Inventory shards</h3></div>{shardFixture.map((shard) => <div className="shard-row" key={shard.key}><div><strong>{shard.key}</strong><span>seq {shard.sequence} · {shard.strategy}</span></div><div><span>{shard.occupied}/{shard.berths}</span><progress max={shard.berths} value={shard.occupied} aria-label={`${shard.key} occupancy`} /></div></div>)}</article><article className="waitlist-card"><div className="card-title"><ListChecks size={19} aria-hidden="true" /><h3>Waitlist branch</h3></div><div className="waitlist-number"><span>WL</span><strong>12</strong></div><p>If randomized admission passes but an origin budget is exhausted, the request fails closed into waitlist or sold-out. Chart freeze can optionally promote that queue once, then closes it.</p><EvidenceBadge status="implemented" /></article></div>
    <article className="jain-card"><div><span className="eyebrow"><Scale size={16} aria-hidden="true" /> Jain index</span><h3>Randomized admission comparison</h3></div><div className="jain-values"><div><span>Arrival order</span><strong>{fairnessFixture.fcfs.jain}</strong><progress max="1" value={fairnessFixture.fcfs.jain} aria-label="Arrival-order Jain index" /></div><ArrowRight aria-hidden="true" /><div><span>Randomized</span><strong>{fairnessFixture.randomised.jain}</strong><progress max="1" value={fairnessFixture.randomised.jain} aria-label="Randomized Jain index" /></div></div><Boundary proves="The deterministic comparison explains how speed-neutral admission can change outcome distribution; admission is wired into current booking code." not="These values remain illustrative and do not prove hosted bot win rates or fairness under load." /></article>
  </div>;
}

function Ops() {
  const metricCards = [["Requests", metricsFixture.requests.toLocaleString("en-IN")], ["Throughput", `${metricsFixture.requestsPerSecond.toLocaleString("en-IN")}/s`], ["Accepted", metricsFixture.accepted.toLocaleString("en-IN")], ["Errors", metricsFixture.errors.toLocaleString("en-IN")], ["Duplicate PNRs", metricsFixture.duplicatePnrs.toLocaleString("en-IN")], ["Oversells", metricsFixture.oversells.toLocaleString("en-IN")]];
  return <div className="system-content-stack" data-testid="ops-section">
    <div className="system-intro"><div><span className="eyebrow"><Activity size={16} aria-hidden="true" /> Ops & evidence</span><h2>Correctness is a number, not a mood</h2><p>The cards below show the clean local success point from Friday, August 28, 2026: smoke stampede, nearby and mixed all passed clean, and the fresh 1k stampede run returned only `202 Accepted` on the DynamoDB-backed booking path. The same rig then hit its boundary at 5k and failed hard at 10k.</p></div><span className="illustrative-chip">Measured local stack</span></div>
    <div className="metric-grid">{metricCards.map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong><small>{metricsFixture.scenario}</small></article>)}</div>
    <div className="ops-grid"><article className="invariant-card"><div className="card-title"><Gauge size={19} aria-hidden="true" /><h3>Invariant status</h3></div><div className="big-ok"><CircleCheck size={28} aria-hidden="true" /><div><strong>Measured burst stayed inside invariants</strong><span>{metricsFixture.measuredAt} · IST</span></div></div><ul><li><span>Overlap violations</span><strong>{metricsFixture.oversells}</strong></li><li><span>Duplicate PNRs</span><strong>{metricsFixture.duplicatePnrs}</strong></li><li><span>p95 total latency</span><strong>{metricsFixture.p95Ms} ms</strong></li></ul><p>{metricsFixture.boundaryNote}</p></article><article className="ledger-card"><div className="card-title"><FileCheck2 size={19} aria-hidden="true" /><h3>Ledger tail</h3><span>Illustrative</span></div><div className="ledger-table" role="table" aria-label="Illustrative ledger tail">{ledgerFixture.map((row) => <div role="row" key={row.id}><span role="cell">{row.at}</span><strong role="cell">{row.type}</strong><span role="cell">{row.pnr}</span><span role="cell">₹{row.amount}</span></div>)}</div></article></div>
    <div className="test-evidence"><h3>Evidence ladder</h3><div><article><EvidenceBadge status="implemented" /><strong>Unit + race tests</strong><p>Allocator, store, gateway, wallet, ledger and fairness categories exist in the repository.</p></article><article><EvidenceBadge status="implemented" /><strong>Real-stack functional E2E</strong><p>Browser flow, auth, idempotency, invalid proof, waitlist, chart freeze and wallet checks passed against the live local stack on Friday, August 28, 2026.</p></article><article><EvidenceBadge status="implemented" /><strong>JMeter live-stack batch</strong><p>The corrected JMeter plan now records the clean 1k success point honestly and also shows the local rig boundary at 5k and the timeout wall at 10k; the earlier hidden `401` issue was a test-plan bug, not a server win.</p></article></div></div>
    <ClaimCard item={getEvidence("load")} />
  </div>;
}

function Research() {
  const cards = [
    { icon: Network, title: "Architecture research", status: "implemented" as const, copy: "Route-leg bitmaps, durable compare-and-swap, bounded queues and compensating settlement address contention without holding inventory across payment.", source: "docs/01-research-dossier.md · docs/03-hld.md" },
    { icon: Landmark, title: "Indian compliance", status: "planned" as const, copy: "Consent, purpose limitation, auditability and data minimization matter. Never store an Aadhaar number; compliance review remains a real deployment gate.", source: "docs/05-india-compliance.md" },
    { icon: Scale, title: "International comparison", status: "simulated" as const, copy: "China’s candidate mode, Korean lotteries, Ticketmaster waiting rooms and European pricing show that every system chooses a rationing policy.", source: "docs/04-international-comparison.md · docs/06-japan-switzerland.md" },
  ];
  return <div className="system-content-stack" data-testid="research-section">
    <div className="system-intro"><div><span className="eyebrow"><Landmark size={16} aria-hidden="true" /> Research & compliance</span><h2>The system is a policy choice in software</h2><p>Platform 10 combines technical controls with explicit fairness, finance and compliance boundaries.</p></div></div>
    <div className="research-grid">{cards.map(({ icon: Icon, ...card }) => <article key={card.title}><Icon size={22} aria-hidden="true" /><EvidenceBadge status={card.status} /><h3>{card.title}</h3><p>{card.copy}</p><span>{card.source}</span></article>)}</div>
    <div className="research-note"><ShieldCheck size={22} aria-hidden="true" /><div><strong>Compliance is not simulated consent</strong><p>This showcase stores no identity, payment, Aadhaar, cookie, authentication or analytics data. Its summaries are not legal advice or a completed impact assessment.</p></div></div>
    <div className="claim-grid">{evidenceCatalogue.filter((item) => ["allocator", "random-admission", "beacon"].includes(item.id)).map((item) => <ClaimCard item={item} compact key={item.id} />)}</div>
  </div>;
}

export function SystemExplorer({ section, scenario, onSectionChange, onScenarioChange }: { section: SystemSection; scenario?: string | null; onSectionChange: (section: SystemSection) => void; onScenarioChange: (scenario: DemoScenario) => void }) {
  return <div className="system-shell" data-testid="system-explorer"><aside className="system-nav" aria-label="System explorer sections"><div className="system-nav-title"><span>System explorer</span><small>Choose a lens</small></div>{sections.map((item, index) => <button key={item.id} onClick={() => onSectionChange(item.id)} className={section === item.id ? "active" : ""} aria-current={section === item.id ? "page" : undefined}><span>{(index + 1).toString().padStart(2, "0")}</span><div><strong>{item.label}</strong><small>{item.short}</small></div><ArrowRight size={16} aria-hidden="true" /></button>)}</aside><main className="system-main" id="system-content" tabIndex={-1}>{section === "architecture" && <Architecture />}{section === "payments" && <Payments />}{section === "security" && <SecurityLab scenario={scenario} onScenarioChange={onScenarioChange} />}{section === "inventory" && <Inventory />}{section === "ops" && <Ops />}{section === "research" && <Research />}</main></div>;
}
