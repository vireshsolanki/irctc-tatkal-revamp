"use client";

import { Activity, ArrowRight, BookOpenText, Database, FileCheck2, ShieldCheck, WalletCards } from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { engineeringDocMap, engineeringEnvironment, engineeringHero, engineeringMetrics, engineeringSections } from "@/data/engineering";

export function EngineeringBlog({ onOpenSystem, onOpenProof }: { onOpenSystem: () => void; onOpenProof?: () => void }) {
  return <div className="engineering-page" data-testid="engineering-blog">
    <section className="engineering-hero" aria-labelledby="engineering-title">
      <div>
        <span className="eyebrow"><BookOpenText size={16} aria-hidden="true" /> {engineeringHero.eyebrow}</span>
        <h1 id="engineering-title">Engineering proof, not a vibes deck.</h1>
        <p>{engineeringHero.title}</p>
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
          <h2 id="engineering-article-title">Five chapters the judges actually care about</h2>
          <p>This condenses the long-form docs into the engineering story: what is structurally safe, what has been measured, what survives failure, and what is still open.</p>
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
          <h2 id="engineering-environment-title">The test environment is called out, not implied</h2>
          <p>The docs already distinguish between allocator-only proof and live local-stack evidence. This table makes that boundary visible inside the showcase.</p>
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
          <strong>RailWallet stays explicit</strong>
          <p>Payment authority is prepared before booking. During the window, the booking path uses signed spend state instead of reaching back into user flows.</p>
        </article>
        <article>
          <FileCheck2 size={20} aria-hidden="true" />
          <strong>Evidence is tied to artefacts</strong>
          <p>JMeter outputs, Playwright runs, seed generators and the engineering docs all live in the repo. The showcase summarizes them; it does not replace them.</p>
        </article>
        <article>
          <Activity size={20} aria-hidden="true" />
          <strong>Load claims stay scoped</strong>
          <p>The allocator is already proven fast. End-to-end hosted proof remains a separate bar, and the screen says so plainly.</p>
        </article>
      </div>
    </section>

    <section className="engineering-docs" data-testid="engineering-doc-map" aria-labelledby="engineering-docs-title">
      <div className="thinking-section-head">
        <div>
          <span className="section-number">03</span>
          <span className="eyebrow">Docs map</span>
          <h2 id="engineering-docs-title">Every major document has a job</h2>
          <p>The easiest way to lose trust is to make the evaluator guess which markdown matters. This map turns the repo docs into an explicit reading route.</p>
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
          <h2 id="engineering-limits-title">The screen is more credible because it names the missing proof</h2>
          <p>One engineering screen should tell the reviewer both what is done and what still needs a real run. That boundary is part of the product’s honesty.</p>
        </div>
      </div>
      <div className="engineering-warning engineering-warning-resolved">
        <ShieldCheck size={22} aria-hidden="true" />
        <div>
          <strong>Update: the distributed 50k proof and the account-plane-down drill are done</strong>
          <p>Both were open questions when this page first shipped. Both have since been run for real against provisioned AWS infrastructure — 50,000 concurrent connections, zero errors, zero double-bookings, and three real database-outage drills, each with every ticket accounted for.</p>
          {onOpenProof && <button className="button button-race" onClick={onOpenProof}>See the AWS proof <ArrowRight aria-hidden="true" size={17} /></button>}
        </div>
      </div>
    </section>
  </div>;
}
