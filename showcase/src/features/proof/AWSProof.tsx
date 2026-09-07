"use client";

import { Activity, ArrowRight, Boxes, CloudCog, Database, ExternalLink, FlaskConical, Github, PlugZap, ShieldAlert, ShieldCheck, TerminalSquare, Wrench } from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import {
  chaosHighlight,
  chaosResults,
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

const chaosCommand = rawArtifacts.find((artifact) => artifact.id === "chaos-command");
const evidence = rawArtifacts.filter((artifact) => artifact.id !== "chaos-command");

export function AWSProof({ onOpenEngineering, repositoryUrl }: { onOpenEngineering: () => void; repositoryUrl?: string }) {
  return <div className="engineering-page" data-testid="aws-proof">
    <section className="engineering-hero" aria-labelledby="proof-title">
      <div>
        <span className="eyebrow"><CloudCog size={16} aria-hidden="true" /> {proofHero.eyebrow}</span>
        <h1 id="proof-title">{proofHero.title}</h1>
        <p>{proofHero.intro}</p>
        <div className="engineering-hero-actions">
          <button className="button button-race" onClick={onOpenEngineering}>See the engineering report <ArrowRight aria-hidden="true" size={17} /></button>
          {repositoryUrl && <a className="button button-secondary" href={`${repositoryUrl}/tree/main/reports`} target="_blank" rel="noreferrer" data-testid="reports-link"><Github aria-hidden="true" size={17} /> Testing reports on GitHub <ExternalLink aria-hidden="true" size={14} /></a>}
          <span className="source-pill">{proofHero.source}</span>
        </div>
      </div>
      <div className="engineering-hero-card" data-tour="aws-proof">
        <div className="engineering-hero-top">
          <EvidenceBadge status="verified" />
          <span>Measured on Saturday, September 6, 2026</span>
        </div>
        <strong>The result in four numbers</strong>
        <p>Real AWS. Real users. Every seat checked after the run.</p>
        <div className="engineering-metric-strip">
          {proofMetrics.map((metric) => <article key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.note}</small>
          </article>)}
        </div>
      </div>
    </section>

    <section className="chaos-hero" aria-labelledby="proof-chaos-title" data-testid="chaos-highlight">
      <div className="chaos-hero-head">
        <div>
          <span className="eyebrow"><PlugZap size={16} aria-hidden="true" /> {chaosHighlight.eyebrow}</span>
          <h2 id="proof-chaos-title">{chaosHighlight.title}</h2>
          <p>{chaosHighlight.lead}</p>
        </div>
        <EvidenceBadge status="verified" />
      </div>
      <div className="chaos-results">
        {chaosHighlight.results.map((result) => <article key={result.scenario}>
          <span>{result.scenario}</span>
          <strong>{result.tickets}</strong>
          <small>tickets issued</small>
          <p>{result.detail}</p>
        </article>)}
      </div>
      <div className="chaos-how">
        <article>
          <h3>{chaosHighlight.howTitle}</h3>
          <p>{chaosHighlight.how}</p>
          {chaosCommand && <pre className="proof-code-block"><code>{chaosCommand.snippet}</code></pre>}
        </article>
        <article>
          <h3>{chaosHighlight.whyTitle}</h3>
          <ul>
            {chaosHighlight.why.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <p className="chaos-caveat"><ShieldAlert size={16} aria-hidden="true" /> {chaosHighlight.caveat}</p>
        </article>
      </div>
    </section>

    <section className="engineering-docs" aria-labelledby="proof-runs-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">01</span>
          <span className="eyebrow">All four runs</span>
          <h2 id="proof-runs-title">Three outage runs, then the big one</h2>
          <p>Same script, same stack. Only the number of users and which database was off changed.</p>
        </div>
      </div>
      <div className="engineering-environment-card">
        <div className="engineering-environment-table proof-chaos-table" role="table" aria-label="Load test results">
          <div role="row" className="proof-chaos-head">
            <strong role="columnheader">Run</strong>
            <strong role="columnheader">Users at once</strong>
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

    <section className="engineering-environment" aria-labelledby="proof-stack-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">02</span>
          <span className="eyebrow">What ran</span>
          <h2 id="proof-stack-title">The real stack, and what each part did</h2>
          <p>Built with Terraform in 8 layers. Torn down in full once the proof was in.</p>
        </div>
      </div>
      <a className="proof-tool-callout" href={loadTestTool.url} target="_blank" rel="noreferrer">
        <ExternalLink size={18} aria-hidden="true" />
        <div>
          <strong>The load tester: {loadTestTool.name}</strong>
          <p>{loadTestTool.description}</p>
        </div>
        <span className="proof-tool-callout-link">{loadTestTool.url.replace("https://", "")}</span>
      </a>
      <div className="engineering-environment-card">
        <div className="engineering-environment-head">
          <div><Boxes size={18} aria-hidden="true" /><strong>Layer by layer</strong></div>
          <span className="illustrative-chip">Built, tested, torn down</span>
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
          <span className="section-number">03</span>
          <span className="eyebrow">Found the hard way</span>
          <h2 id="proof-defects-title">Three bugs that only show up with two servers</h2>
          <p>All three had the same shape. Something every server must agree on was kept in one server's memory. One server on a laptop never shows this, at any load.</p>
        </div>
      </div>
      <div className="engineering-section-grid">
        {proofDefects.map((defect) => <article className="engineering-section-card" key={defect.id}>
          <div className="engineering-section-head">
            <div>
              <span className={`severity-chip severity-${defect.severity}`}>{defect.severity === "critical" ? "Critical" : "Found by the outage test"}</span>
              <h3>{defect.title}</h3>
            </div>
          </div>
          <ul>
            <li><strong>What we saw: </strong>{defect.symptom}</li>
            <li><strong>Why: </strong>{defect.rootCause}</li>
            <li><strong>Fix: </strong>{defect.fix}</li>
          </ul>
        </article>)}
      </div>
    </section>

    <section className="engineering-article" aria-labelledby="proof-raw-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">04</span>
          <span className="eyebrow">Raw evidence</span>
          <h2 id="proof-raw-title">The exact commands, and what came back</h2>
          <p>No dashboards. These were run against the real databases right after the 50,000 run.</p>
        </div>
      </div>
      <div className="proof-artifact-grid">
        {evidence.map((artifact) => <article className="proof-artifact-card" key={artifact.id}>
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
          <span className="section-number">05</span>
          <span className="eyebrow">The script</span>
          <h2 id="proof-jmx-title">One script, every result</h2>
          <p>{jmxSnippets.intro}</p>
        </div>
      </div>
      <div className="proof-artifact-grid">
        <article className="proof-artifact-card">
          <div className="proof-artifact-head"><ShieldCheck size={18} aria-hidden="true" /><strong>Each row is used once</strong></div>
          <p>No replaying. A thread that runs out of rows simply stops. That matches the one-time booking token.</p>
          <pre className="proof-code-block"><code>{jmxSnippets.csvDataSet}</code></pre>
        </article>
        <article className="proof-artifact-card">
          <div className="proof-artifact-head"><ShieldCheck size={18} aria-hidden="true" /><strong>What counts as correct</strong></div>
          <p>A confirmed seat, a waitlist place, a rejected duplicate and an honest "try again" all count as the system working. Only a hang or a server error counts as failure.</p>
          <pre className="proof-code-block"><code>{jmxSnippets.successCriteria}</code></pre>
        </article>
      </div>
      <p className="proof-jmx-note">{jmxSnippets.note}</p>
    </section>

    <section className="engineering-environment" aria-labelledby="proof-scale-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">06</span>
          <span className="eyebrow">Reading 50,000 honestly</span>
          <h2 id="proof-scale-title">{proofScaleNote.heading}</h2>
          <p>{proofScaleNote.body}</p>
        </div>
      </div>
      <div className="engineering-callouts">
        <article>
          <Activity size={20} aria-hidden="true" />
          <strong>50,000 connections at once</strong>
          <p>What stresses the front door, the servers and the database. From 20 separate load machines.</p>
        </article>
        <article>
          <FlaskConical size={20} aria-hidden="true" />
          <strong>9,000 real people</strong>
          <p>Capped by a rate limit on the tool that prepares test users. A test-tool limit, not an app limit.</p>
        </article>
        <article>
          <ShieldAlert size={20} aria-hidden="true" />
          <strong>Why not more tickets</strong>
          <p>Each person books once. 9,000 people can only give 9,000 outcomes. More would be a duplicate.</p>
        </article>
      </div>
    </section>

    <section className="engineering-limits" aria-labelledby="proof-limits-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">07</span>
          <span className="eyebrow">Not claimed</span>
          <h2 id="proof-limits-title">What this proof does not say</h2>
          <p>Same honesty rule as every other page here. Said plainly.</p>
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
          <span className="section-number">08</span>
          <span className="eyebrow">Check it yourself</span>
          <h2 id="proof-repro-title">Every number here traces to a file in the repo</h2>
          <p>Full bug write-ups, raw test data and the exact commands are in <code>docs/10-production-readiness.md</code> and <code>reports/</code>.</p>
        </div>
        {repositoryUrl && <a className="button button-race" href={repositoryUrl} target="_blank" rel="noreferrer"><Github aria-hidden="true" size={17} /> Open the repo</a>}
      </div>
    </section>
  </div>;
}
