"use client";

import { Activity, ArrowRight, Boxes, CloudCog, Database, ExternalLink, FlaskConical, Github, ShieldAlert, ShieldCheck, TerminalSquare, Wrench } from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import {
  chaosResults,
  faultToleranceMechanism,
  jmxSnippets,
  loadTestTool,
  proofDefects,
  proofHero,
  proofLimits,
  proofMetrics,
  proofScaleNote,
  proofStack,
  rawArtifacts,
} from "@/data/proof";

export function AWSProof({ onOpenEngineering, repositoryUrl }: { onOpenEngineering: () => void; repositoryUrl?: string }) {
  return <div className="engineering-page" data-testid="aws-proof">
    <section className="engineering-hero" aria-labelledby="proof-title">
      <div>
        <span className="eyebrow"><CloudCog size={16} aria-hidden="true" /> {proofHero.eyebrow}</span>
        <h1 id="proof-title">{proofHero.title}</h1>
        <p>{proofHero.intro}</p>
        <div className="engineering-hero-actions">
          <button className="button button-race" onClick={onOpenEngineering}>See the engineering report <ArrowRight aria-hidden="true" size={17} /></button>
          <span className="source-pill">{proofHero.source}</span>
        </div>
      </div>
      <div className="engineering-hero-card" data-tour="aws-proof">
        <div className="engineering-hero-top">
          <EvidenceBadge status="verified" />
          <span>Measured on Saturday, September 6, 2026</span>
        </div>
        <strong>The headline number</strong>
        <p>50,000 concurrent requests. Zero errors. Zero double-bookings. Every booking accounted for, in both the source-of-truth database and the reporting database.</p>
        <div className="engineering-metric-strip">
          {proofMetrics.map((metric) => <article key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.note}</small>
          </article>)}
        </div>
      </div>
    </section>

    <section className="engineering-environment" aria-labelledby="proof-stack-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">01</span>
          <span className="eyebrow">Tech stack</span>
          <h2 id="proof-stack-title">What actually ran, and what each piece was for</h2>
          <p>Real AWS, not a diagram — provisioned as 8 independently-applied Terraform layers, then torn down in full once the proof was collected.</p>
        </div>
      </div>
      <a className="proof-tool-callout" href={loadTestTool.url} target="_blank" rel="noreferrer">
        <ExternalLink size={18} aria-hidden="true" />
        <div>
          <strong>The distributed load-testing tool: {loadTestTool.name}</strong>
          <p>{loadTestTool.description}</p>
        </div>
        <span className="proof-tool-callout-link">{loadTestTool.url.replace("https://", "")}</span>
      </a>
      <div className="engineering-environment-card">
        <div className="engineering-environment-head">
          <div><Boxes size={18} aria-hidden="true" /><strong>The real stack, layer by layer</strong></div>
          <span className="illustrative-chip">Provisioned, tested, torn down</span>
        </div>
        <div className="engineering-environment-table" role="table" aria-label="AWS stack summary">
          {proofStack.map((row) => <div role="row" key={row.layer}>
            <strong role="cell">{row.layer}</strong>
            <span role="cell">{row.url ? <a href={row.url} target="_blank" rel="noreferrer" className="proof-stack-link">{row.service} <ExternalLink size={11} aria-hidden="true" /></a> : row.service}</span>
            <small role="cell">{row.role}</small>
          </div>)}
        </div>
      </div>
    </section>

    <section className="engineering-article" aria-labelledby="proof-defects-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">02</span>
          <span className="eyebrow">Challenges found the hard way</span>
          <h2 id="proof-defects-title">Real bugs that only exist under real concurrency</h2>
          <p>All three found by this exercise share one shape: state that has to be shared across app instances, sitting in a per-process variable instead — invisible on a single-process local setup no matter how much load you throw at it.</p>
        </div>
      </div>
      <div className="engineering-section-grid">
        {proofDefects.map((defect) => <article className="engineering-section-card" key={defect.id}>
          <div className="engineering-section-head">
            <div>
              <span className={`severity-chip severity-${defect.severity}`}>{defect.severity === "critical" ? "Critical" : "Found by chaos-testing"}</span>
              <h3>{defect.title}</h3>
            </div>
          </div>
          <ul>
            <li><strong>Symptom: </strong>{defect.symptom}</li>
            <li><strong>Root cause: </strong>{defect.rootCause}</li>
            <li><strong>Fix: </strong>{defect.fix}</li>
          </ul>
        </article>)}
      </div>
    </section>

    <section className="engineering-docs" aria-labelledby="proof-chaos-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">03</span>
          <span className="eyebrow">Chaos testing</span>
          <h2 id="proof-chaos-title">Killing the database, on purpose, while real traffic hits the API</h2>
          <p>The architecture&rsquo;s central claim — the booking path never touches Postgres or Redis — was tested by actually cutting network access to both, mid-run, and watching what happened to real requests.</p>
        </div>
      </div>
      <div className="engineering-environment-card">
        <div className="engineering-environment-table proof-chaos-table" role="table" aria-label="Chaos test results">
          <div role="row" className="proof-chaos-head">
            <strong role="columnheader">Scenario</strong>
            <strong role="columnheader">Concurrency</strong>
            <strong role="columnheader">Tickets issued</strong>
            <strong role="columnheader">Result</strong>
          </div>
          {chaosResults.map((row) => <div role="row" key={row.scenario}>
            <strong role="cell">{row.scenario}</strong>
            <span role="cell">{row.concurrency}</span>
            <span role="cell">{row.ticketsIssued}</span>
            <small role="cell">{row.httpResult}</small>
          </div>)}
        </div>
      </div>
    </section>

    <section className="engineering-article" aria-labelledby="proof-fault-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">04</span>
          <span className="eyebrow">Fault tolerance, tested not asserted</span>
          <h2 id="proof-fault-title">{faultToleranceMechanism.heading}</h2>
          <p>{faultToleranceMechanism.body}</p>
        </div>
      </div>
    </section>

    <section className="engineering-article" aria-labelledby="proof-raw-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">05</span>
          <span className="eyebrow">Raw evidence</span>
          <h2 id="proof-raw-title">The actual queries, the actual output</h2>
          <p>No screenshots of a dashboard — the exact commands run against the real infrastructure, and exactly what came back.</p>
        </div>
      </div>
      <div className="proof-artifact-grid">
        {rawArtifacts.map((artifact) => <article className="proof-artifact-card" key={artifact.id}>
          <div className="proof-artifact-head">
            {artifact.id === "dynamodb-collision" ? <Database size={18} aria-hidden="true" /> : <TerminalSquare size={18} aria-hidden="true" />}
            <strong>{artifact.title}</strong>
          </div>
          <p>{artifact.description}</p>
          <pre className="proof-code-block"><code>{artifact.snippet}</code></pre>
          <span className="source-pill">{artifact.source}</span>
        </article>)}
      </div>
    </section>

    <section className="engineering-article" aria-labelledby="proof-jmx-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">06</span>
          <span className="eyebrow">The load-test script</span>
          <h2 id="proof-jmx-title">One JMX file, every result on this page</h2>
          <p>{jmxSnippets.intro}</p>
        </div>
      </div>
      <div className="proof-artifact-grid">
        <article className="proof-artifact-card">
          <div className="proof-artifact-head"><ShieldCheck size={18} aria-hidden="true" /><strong>Each row is spent exactly once</strong></div>
          <p>No recycling, no reuse — a thread that runs out of rows simply ends, matching each row&rsquo;s one-time-use token.</p>
          <pre className="proof-code-block"><code>{jmxSnippets.csvDataSet}</code></pre>
        </article>
        <article className="proof-artifact-card">
          <div className="proof-artifact-head"><ShieldCheck size={18} aria-hidden="true" /><strong>What counts as a correct answer</strong></div>
          <p>A confirmed booking, a correctly-rejected duplicate, and an honest &ldquo;try again&rdquo; are all treated as the system working — only a hang or a server error counts as failure.</p>
          <pre className="proof-code-block"><code>{jmxSnippets.successCriteria}</code></pre>
        </article>
      </div>
      <p className="proof-jmx-note">{jmxSnippets.note}</p>
    </section>

    <section className="engineering-environment" aria-labelledby="proof-scale-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">07</span>
          <span className="eyebrow">Reading the number honestly</span>
          <h2 id="proof-scale-title">{proofScaleNote.heading}</h2>
        </div>
      </div>
      <div className="engineering-callouts">
        <article>
          <Activity size={20} aria-hidden="true" />
          <strong>50,000 concurrent connections</strong>
          <p>What actually stresses the load balancer, the compute fleet, and the database — driven by 20 independent load-generator tasks.</p>
        </article>
        <article>
          <FlaskConical size={20} aria-hidden="true" />
          <strong>9,000 distinct identities</strong>
          <p>Capped by a real AWS WAF rate limit on the test-prep tool&rsquo;s shared network path — a testing-tool constraint, not an app limitation.</p>
        </article>
        <article>
          <ShieldAlert size={20} aria-hidden="true" />
          <strong>Why more tickets isn&rsquo;t the goal</strong>
          <p>Idempotency and single-use tokens mean 9,000 identities can never produce more than 9,000 outcomes — more would mean a duplicate booking, the exact bug this system exists to prevent.</p>
        </article>
      </div>
    </section>

    <section className="engineering-limits" aria-labelledby="proof-limits-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">08</span>
          <span className="eyebrow">Open, honestly</span>
          <h2 id="proof-limits-title">What this proof does not claim</h2>
          <p>The same honesty standard as every other tab in this showcase, applied to a real measured run instead of a code claim.</p>
        </div>
      </div>
      <div className="engineering-warning">
        <Wrench size={22} aria-hidden="true" />
        <div>
          <strong>Still open</strong>
          <ul className="proof-limits-list">
            {proofLimits.map((limit) => <li key={limit}>{limit}</li>)}
          </ul>
        </div>
      </div>
    </section>

    <section className="engineering-article" aria-labelledby="proof-repro-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">09</span>
          <span className="eyebrow">Reproduce it</span>
          <h2 id="proof-repro-title">Every claim on this page traces to a file in the repo</h2>
          <p>Full defect writeups, root causes, raw test data, and the exact commands to reproduce every run are in <code>docs/10-production-readiness.md</code> and <code>reports/</code>.</p>
        </div>
        {repositoryUrl && <a className="button button-race" href={repositoryUrl} target="_blank" rel="noreferrer"><Github aria-hidden="true" size={17} /> Open the repo</a>}
      </div>
    </section>
  </div>;
}
