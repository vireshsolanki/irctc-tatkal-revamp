"use client";

import { ArrowRight, ArrowUpRight, Github } from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import {
  appHero,
  appScreens,
  drillIntro,
  drillNumbers,
  helperIntro,
  helperSteps,
  realOrSimulated,
  screensIntro,
} from "@/data/appTour";

export interface AppTourProps {
  appUrl: string;
  repositoryUrl?: string;
  onOpenPlanner: () => void;
}

export function AppTour({ appUrl, repositoryUrl, onOpenPlanner }: AppTourProps) {
  return (
    <div className="page-stack" data-testid="app-tour">
      <section className="app-hero" data-tour="app-helper">
        <div>
          <span className="eyebrow">{appHero.eyebrow}</span>
          <h1>{appHero.title}</h1>
          <p>{appHero.subtitle}</p>
        </div>
        <div className="app-chips">
          {appHero.chips.map((chip) => (
            <span key={chip}>{chip}</span>
          ))}
        </div>
        <div className="hero-actions">
          <a className="button button-race" href={appUrl} target="_blank" rel="noreferrer">
            {appHero.openLabel} <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          {repositoryUrl && (
            <a className="button button-secondary" href={repositoryUrl} target="_blank" rel="noreferrer">
              <Github aria-hidden="true" size={16} /> {appHero.repoLabel}
            </a>
          )}
        </div>
      </section>

      <section className="helper-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{helperIntro.eyebrow}</span>
            <h2>{helperIntro.title}</h2>
            <p>{helperIntro.lead}</p>
          </div>
          <EvidenceBadge status="implemented" />
        </div>
        <div className="helper-steps">
          {helperSteps.map((step) => (
            <article key={step.index}>
              <span className="section-number">{step.index}</span>
              <strong>{step.title}</strong>
              <p>{step.body}</p>
            </article>
          ))}
        </div>
        <div>
          <button className="button button-secondary" onClick={onOpenPlanner}>
            {helperIntro.diagramLabel} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="screens-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{screensIntro.eyebrow}</span>
            <h2>{screensIntro.title}</h2>
            <p>{screensIntro.lead}</p>
          </div>
        </div>
        <ol className="screen-steps">
          {appScreens.map((screen) => (
            <li key={screen.id} data-tour={screen.tour || undefined}>
              <div className="screen-head">
                <span className="section-number">{String(screen.step).padStart(2, "0")}</span>
                <h3>{screen.title}</h3>
                <EvidenceBadge status={screen.status} />
              </div>
              <ul>
                {screen.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <div className={screen.images.length === 2 ? "screen-frames screen-pair" : "screen-frames"}>
                {screen.images.map((img) => (
                  <figure className="screen-frame" key={img.src}>
                    <div className="screen-frame-bar">
                      <i /><i /><i /><span>{img.label}</span>
                    </div>
                    <div className="screen-frame-body">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.src} alt={img.alt} loading="lazy" decoding="async" />
                    </div>
                  </figure>
                ))}
              </div>
              <a className="open-live" href={appUrl + screen.livePath} target="_blank" rel="noreferrer" data-testid="open-live">
                {screensIntro.openLabel} <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ol>
      </section>

      <section className="drill-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{drillIntro.eyebrow}</span>
            <h2>{drillIntro.title}</h2>
          </div>
        </div>
        <div className="numbers-grid">
          {drillNumbers.map((num) => (
            <article key={num.label}>
              <span>{num.label}</span>
              <strong>{num.value}</strong>
              <small>{num.note}</small>
            </article>
          ))}
        </div>
        <p className="source-pill">{drillIntro.source}</p>
      </section>

      <section className="real-sim">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{realOrSimulated.eyebrow}</span>
            <h2>{realOrSimulated.title}</h2>
          </div>
        </div>
        <article>
          <div className="real-sim-head">
            <h3>{realOrSimulated.real.title}</h3>
            <EvidenceBadge status="implemented" />
          </div>
          <ul>
            {realOrSimulated.real.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        <article>
          <div className="real-sim-head">
            <h3>{realOrSimulated.simulated.title}</h3>
            <EvidenceBadge status="simulated" />
          </div>
          <ul>
            {realOrSimulated.simulated.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </section>
    </div>
  );
}
