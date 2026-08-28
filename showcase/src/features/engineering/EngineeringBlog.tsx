"use client";

import { Activity, ArrowRight, BookOpenText, Database, FileCheck2, ShieldAlert, ShieldCheck, WalletCards } from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { engineeringDocMap, engineeringEnvironment, engineeringHero, engineeringMetrics, engineeringSections } from "@/data/engineering";

export function EngineeringBlog({ onOpenSystem }: { onOpenSystem: () => void }) {
  return <div className="engineering-page" data-testid="engineering-blog">
    <section className="engineering-hero" aria-labelledby="engineering-title">
      <div>
        <span className="eyebrow"><BookOpenText size={16} aria-hidden="true" /> {engineeringHero.eyebrow}</span>
        <h1 id="engineering-title">{engineeringHero.title}</h1>
        <p>{engineeringHero.subtitle}</p>
        <div className="engineering-hero-actions">
          <button className="button button-race" onClick={onOpenSystem}>Open system explorer <ArrowRight aria-hidden="true" size={17} /></button>
          <span className="source-pill">{engineeringHero.source}</span>
        </div>
      </div>
      <div className="engineering-hero-card" data-tour="engineering-proof">
        <div className="engineering-hero-top">
          <EvidenceBadge status="implemented" />
          <span>Measured on Friday, August 28, 2026</span>
        </div>
        <strong>What the repo can already prove</strong>
        <p>{engineeringHero.intro}</p>
        <div className="engineering-metric-strip">
          {engineeringMetrics.map((metric) => <article key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.note}</small>
          </article>)}
        </div>
      </div>
    </section>

    <section className="engineering-article" aria-labelledby="engineering-article-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">01</span>
          <span className="eyebrow">Blog view</span>
          <h2 id="engineering-article-title">Five areas of engineering evidence</h2>
          <p>What is structurally safe, what is measured, and what is still open.</p>
        </div>
      </div>
      <div className="engineering-section-grid">
        {engineeringSections.map((section) => <article className="engineering-section-card" key={section.id}>
          <div className="engineering-section-head">
            <div>
              <EvidenceBadge status={section.status} />
              <h3>{section.title}</h3>
            </div>
            <span className="source-pill">{section.source}</span>
          </div>
          <p>{section.summary}</p>
          <ul>
            {section.points.map((point) => <li key={point}>{point}</li>)}
          </ul>
        </article>)}
      </div>
    </section>

    <section className="engineering-environment" aria-labelledby="engineering-environment-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">02</span>
          <span className="eyebrow">Environment</span>
          <h2 id="engineering-environment-title">The environment behind these numbers</h2>
          <p>This table separates allocator-only proof from live local-stack evidence.</p>
        </div>
      </div>
      <div className="engineering-environment-card">
        <div className="engineering-environment-head">
          <div><Database size={18} aria-hidden="true" /><strong>Measured stack on Friday, August 28, 2026</strong></div>
          <span className="illustrative-chip">Docs-backed</span>
        </div>
        <div className="engineering-environment-table" role="table" aria-label="Engineering environment summary">
          {engineeringEnvironment.map((row) => <div role="row" key={row.component}>
            <strong role="cell">{row.component}</strong>
            <span role="cell">{row.state}</span>
            <small role="cell">{row.note}</small>
          </div>)}
        </div>
      </div>
      <div className="engineering-callouts">
        <article>
          <WalletCards size={20} aria-hidden="true" />
          <strong>RailwayCoins stays explicit</strong>
          <p>The handler holds RailwayCoins with a signed booking authorization at booking time; pre-window preparation is the intended design.</p>
        </article>
        <article>
          <FileCheck2 size={20} aria-hidden="true" />
          <strong>Evidence is tied to artefacts</strong>
          <p>JMeter outputs, Playwright runs, seed generators, and engineering docs live in the repo; these summaries just point back to them.</p>
        </article>
        <article>
          <Activity size={20} aria-hidden="true" />
          <strong>Load claims stay scoped</strong>
          <p>The allocator is proven fast; hosted proof under real traffic is a separate, still-open bar.</p>
        </article>
      </div>
    </section>

    <section className="engineering-docs" data-testid="engineering-doc-map" aria-labelledby="engineering-docs-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">03</span>
          <span className="eyebrow">Docs map</span>
          <h2 id="engineering-docs-title">Every major document has a job</h2>
          <p>Every engineering document, and what it covers, in one reading route.</p>
        </div>
      </div>
      <div className="engineering-doc-grid">
        {engineeringDocMap.map((doc) => <article key={doc.path}>
          <div className="engineering-doc-top">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>{doc.path}</span>
          </div>
          <strong>{doc.title}</strong>
          <p>{doc.summary}</p>
        </article>)}
      </div>
    </section>

    <section className="engineering-limits" aria-labelledby="engineering-limits-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">04</span>
          <span className="eyebrow">Open proof work</span>
          <h2 id="engineering-limits-title">What still needs a real run</h2>
          <p>What is done and what still needs proof are both stated here.</p>
        </div>
      </div>
      <div className="engineering-warning">
        <ShieldAlert size={22} aria-hidden="true" />
        <div>
          <strong>Still open before a production-strength story</strong>
          <p>A distributed 50k full-stack proof, a booking drill with account services (Postgres and Redis) offline, and hosted fairness telemetry are still open.</p>
        </div>
      </div>
    </section>
  </div>;
}
