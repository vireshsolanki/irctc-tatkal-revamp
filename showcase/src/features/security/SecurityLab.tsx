"use client";

import { Bot, Check, ShieldAlert, UserRound, X } from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { fairnessFixture } from "@/data/fixtures";
import { scenarioDefinitions } from "@/data/scenarios";
import type { DemoScenario } from "@/types/showcase";

const securityScenarios: DemoScenario[] = ["forged-token", "invalid-proof", "proof-replay", "spent-entitlement"];

export function SecurityLab({ scenario, onScenarioChange }: { scenario?: string | null; onScenarioChange: (scenario: DemoScenario) => void }) {
  const selected = securityScenarios.includes(scenario as DemoScenario) ? scenario as DemoScenario : "proof-replay";
  const result = scenarioDefinitions[selected].result;
  return (
    <div className="system-content-stack" data-testid="security-section">
      <div className="system-intro"><div><span className="eyebrow"><ShieldAlert size={16} aria-hidden="true" /> Bot defence lab</span><h2>Stop abuse before it reaches the booking path</h2><p>Each example is deterministic and repeatable — it illustrates a control boundary, not a live attack detector.</p></div><EvidenceBadge status="simulated" /></div>
      <div className="security-lab">
        <div className="attack-list" role="list" aria-label="Security scenarios">
          {securityScenarios.map((id) => {
            const item = scenarioDefinitions[id];
            return <button key={id} className={selected === id ? "attack-card active" : "attack-card"} onClick={() => onScenarioChange(id)} aria-pressed={selected === id}><Bot size={18} aria-hidden="true" /><span><strong>{item.label}</strong><small>{item.summary}</small></span></button>;
          })}
        </div>
        <article className="security-result">
          <div className="security-result-icon"><X size={24} aria-hidden="true" /></div>
          <span className="result-code">REJECT · 403</span><h3>{result.title}</h3><p>{result.explanation}</p>
          <dl className="unchanged-grid"><div><dt>Inventory writes</dt><dd>0</dd></div><div><dt>Wallet change</dt><dd>₹0</dd></div><div><dt>Verification rejects</dt><dd>+1</dd></div></dl>
          <div className="invariant-strip"><span><Check size={15} aria-hidden="true" /> Inventory unchanged</span><span><Check size={15} aria-hidden="true" /> Wallet unchanged</span></div>
        </article>
      </div>

      <article className="fairness-card">
        <div className="fairness-header"><div><span className="eyebrow"><UserRound size={16} aria-hidden="true" /> Comparing valid clients</span><h3>Speed is not identity</h3><p>{fairnessFixture.note}</p></div><EvidenceBadge status="simulated" /></div>
        <div className="policy-comparison">
          <div className="policy-column"><div className="policy-title"><strong>Arrival order (first-come-first-served)</strong><span>Jain fairness index (a standard 0-to-1 score; 1.0 means perfectly even): {fairnessFixture.fcfs.jain}</span></div><div className="stacked-bar" aria-label="First-come-first-served illustrative result: 21 percent human, 79 percent automated"><i style={{ width: `${fairnessFixture.fcfs.humans}%` }} /><b style={{ width: `${fairnessFixture.fcfs.automated}%` }} /></div><div className="bar-legend"><span>Human · {fairnessFixture.fcfs.humans}%</span><span>Automated · {fairnessFixture.fcfs.automated}%</span></div></div>
          <div className="policy-column policy-better"><div className="policy-title"><strong>Randomized admission</strong><span>Jain fairness index: {fairnessFixture.randomised.jain}</span></div><div className="stacked-bar" aria-label="Randomized illustrative result: 51 percent human, 49 percent automated"><i style={{ width: `${fairnessFixture.randomised.humans}%` }} /><b style={{ width: `${fairnessFixture.randomised.automated}%` }} /></div><div className="bar-legend"><span>Human · {fairnessFixture.randomised.humans}%</span><span>Automated · {fairnessFixture.randomised.automated}%</span></div></div>
        </div>
        <div className="claim-boundary"><div><strong>What this proves</strong><p>This simulation shows that removing the speed advantage changes who wins a seat.</p></div><div><strong>What this does not prove</strong><p>Randomized admission is wired into the booking path via the fairness policy; it does not tell a human apart from legitimate automation, and the numbers above are illustrative.</p></div></div>
      </article>
    </div>
  );
}
