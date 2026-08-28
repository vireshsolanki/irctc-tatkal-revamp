"use client";

import { useEffect, useReducer } from "react";
import { ArrowRight, CalendarCheck, CircleCheck, CircleDollarSign, Clock3, Github, Hand, Pause, Play, RotateCcw, Ticket, UsersRound, WalletCards } from "lucide-react";
import { journeyFixture } from "@/data/fixtures";
import { isDemoScenario, scenarioDefinitions } from "@/data/scenarios";
import { createDemoState, demoReducer } from "@/simulation/engine";
import type { DemoScenario } from "@/types/showcase";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

function formatTimer(seconds: number) {
  const sign = seconds < 0 ? "−" : "+";
  return `T${sign}${Math.abs(seconds).toString().padStart(2, "0")}.0`;
}

const productScenarios: Array<{ id: DemoScenario; label: string }> = [
  { id: "happy-path", label: "Seat confirmed" },
  { id: "sold-out", label: "Sold out · show another train" },
  { id: "waitlist", label: "Join the waitlist" },
  { id: "payment-delayed", label: "Payment takes longer" },
  { id: "payment-declined", label: "Payment does not go through" },
];

const stageCopy: Record<string, { label: string; detail: string }> = {
  armed: { label: "Plan ready", detail: "Journey, passengers and the signed booking authorization are ready." },
  proof: { label: "Presence confirmed", detail: "Anita checked in for the 10:00 window." },
  hold: { label: "Payment reserved", detail: "The fare is set aside while the seat is decided." },
  allocate: { label: "Berth assigned", detail: "One suitable berth is reserved exactly once." },
  settle: { label: "Payment complete", detail: "The reserved amount is paid after the seat is secured." },
  pnr: { label: "Ticket ready", detail: "A single booking reference is ready to use." },
  scan: { label: "No seat available", detail: "Every suitable seat was already taken for this journey." },
  release: { label: "Payment released", detail: "The full reserved amount is immediately available again." },
  suggest: { label: "Another train found", detail: "A realistic alternative is ready to review." },
  waitlist: { label: "Waitlist joined", detail: "The traveller has a clear position without refreshing." },
  delay: { label: "Payment is taking longer", detail: "The seat is safe and the delay is shown honestly." },
  decline: { label: "Payment declined", detail: "The payment service could not complete this attempt." },
  compensate: { label: "Seat returned", detail: "The seat and reserved money go back through the normal path." },
};

export function DemoExperience({ initialScenario, repositoryUrl, onScenarioChange }: { initialScenario?: string | null; repositoryUrl?: string; onScenarioChange: (scenario: DemoScenario) => void }) {
  const requestedScenario = initialScenario ?? null;
  const seededScenario: DemoScenario = isDemoScenario(requestedScenario) && productScenarios.some((item) => item.id === requestedScenario) ? requestedScenario : "happy-path";
  const [state, dispatch] = useReducer(demoReducer, seededScenario, createDemoState);
  const definition = scenarioDefinitions[state.scenario];

  useEffect(() => {
    if (isDemoScenario(requestedScenario) && productScenarios.some((item) => item.id === requestedScenario) && requestedScenario !== state.scenario) dispatch({ type: "select", scenario: requestedScenario });
  }, [requestedScenario, state.scenario]);

  useEffect(() => {
    if (!state.playing) return;
    const timer = window.setInterval(() => dispatch({ type: "step" }), 720);
    return () => window.clearInterval(timer);
  }, [state.playing]);

  const selectScenario = (scenario: DemoScenario) => {
    dispatch({ type: "select", scenario });
    onScenarioChange(scenario);
  };

  return (
    <div className="page-stack" data-testid="product-demo">
      <section className="demo-hero" aria-labelledby="demo-title" data-tour="problem">
        <div className="demo-hero-copy">
          <span className="eyebrow">The idea in one line</span>
          <h1 id="demo-title">Stop rewarding the fastest typer.<br /><span>Prepare once. Review and pay.</span></h1>
          <p>People prepare their journey when they are calm, show they are present before 10:00, and when the window opens they simply review and pay. Verified requests are admitted in randomized waves, so the outcome depends on the rule—not the phone.</p>
          {repositoryUrl && <div className="hero-actions"><a className="button button-secondary" href={repositoryUrl} target="_blank" rel="noreferrer"><Github aria-hidden="true" size={17} /> View GitHub repo</a></div>}
          <div className="hero-proof"><div><strong>20 lakh</strong><span>people trying</span></div><i>for</i><div><strong>2 lakh</strong><span>scarce seats</span></div><b>10:1</b></div>
        </div>
        <div className="hero-ticket" aria-label="Prepared booking plan">
          <div className="ticket-topline"><span className="station-board">{journeyFixture.train.board}</span><span>{journeyFixture.date}</span></div>
          <div className="route-line"><div><strong>{journeyFixture.from.time}</strong><span>{journeyFixture.from.code}</span></div><div className="rail-line"><i /><span>22h 30m</span><i /></div><div><strong>{journeyFixture.to.time}</strong><span>{journeyFixture.to.code}</span></div></div>
          <div className="ticket-meta"><span>Air-conditioned sleeper</span><span>Last-minute quota</span><span>{journeyFixture.passenger}</span></div>
          <div className="armed-line"><span><Hand size={17} aria-hidden="true" /> Anita is here · plan checked</span><strong>09:58</strong></div>
        </div>
      </section>

      <section className="journey-ribbon" aria-labelledby="journey-title" data-tour="journey">
        <div className="journey-ribbon-head"><span className="eyebrow">The new journey</span><h2 id="journey-title">Move the work. Keep the human.</h2></div>
        <ol><li><span>Before</span><CalendarCheck aria-hidden="true" size={21} /><div><strong>Make a plan</strong><small>Route, people, preferences</small></div></li><li data-tour="presence"><span>9:50</span><Hand aria-hidden="true" size={21} /><div><strong>Show you’re here</strong><small>One presence check</small></div></li><li><span>10:00</span><UsersRound aria-hidden="true" size={21} /><div><strong>The window opens</strong><small>Speed does not decide</small></div></li><li><span>Your turn</span><CircleDollarSign aria-hidden="true" size={21} /><div><strong>Review and pay</strong><small>Everything already filled</small></div></li></ol>
      </section>

      <section className="simulator-section" aria-labelledby="simulator-title" data-tour="simulator">
        <div className="section-heading">
          <div><span className="eyebrow"><Clock3 aria-hidden="true" size={16} /> Follow one booking</span><h2 id="simulator-title">Always know what is happening</h2><p>Choose an outcome and watch the same prepared plan move through it. There is never an ambiguous spinner.</p></div>
        </div>
        <div className="simulator-layout">
          <aside className="scenario-panel" aria-label="Scenario selection">
            <label htmlFor="scenario">Scenario</label>
            <select id="scenario" value={state.scenario} onChange={(event) => selectScenario(event.target.value as DemoScenario)}>
              {productScenarios.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.label}</option>)}
            </select>
            <p>{definition.summary}</p>
            <div className="scenario-controls">
              <button className="button button-race" onClick={() => dispatch({ type: state.playing ? "pause" : "play" })} aria-label={state.playing ? "Pause scenario" : "Play scenario"}>{state.playing ? <Pause aria-hidden="true" size={17} /> : <Play aria-hidden="true" size={17} />} {state.playing ? "Pause" : state.result ? "Replay" : "Play"}</button>
              <button className="button button-secondary" onClick={() => dispatch({ type: "step" })} disabled={state.playing || Boolean(state.result)}>Step <ArrowRight aria-hidden="true" size={17} /></button>
              <button className="icon-button" onClick={() => dispatch({ type: "reset" })} aria-label="Reset demo"><RotateCcw aria-hidden="true" size={18} /></button>
            </div>
            <div className="timer-card"><span>Simulated time</span><strong>{formatTimer(state.elapsedSeconds)}</strong><small>{state.playing ? "advancing" : state.result ? "complete" : "paused"}</small></div>
            <div className="wallet-mini">
              <div><WalletCards size={18} aria-hidden="true" /><span>Payment set aside</span></div>
              <dl><div><dt>Available</dt><dd>{currency.format(state.result?.walletTransition.to.available ?? journeyFixture.wallet)}</dd></div><div><dt>Held</dt><dd>{currency.format(state.result?.walletTransition.to.held ?? 0)}</dd></div><div><dt>Captured</dt><dd>{currency.format(state.result?.walletTransition.to.captured ?? 0)}</dd></div></dl>
            </div>
          </aside>

          <div className="event-panel" aria-live="polite">
            <ol className="event-stream" aria-label={`${definition.label} event stream`}>
              {state.stages.map((stage, index) => (
                <li key={stage.id} className={`event-row event-${stage.state}`}>
                  <span className="event-marker" aria-hidden="true">{stage.state === "done" ? <CircleCheck size={18} /> : index + 1}</span>
                  <div><div className="event-title"><strong>{stageCopy[stage.id]?.label ?? stage.label}</strong><time>{stage.at}</time></div><p>{stageCopy[stage.id]?.detail ?? stage.detail}</p></div>
                  <span className="state-word">{stage.state}</span>
                </li>
              ))}
            </ol>
            {!state.result && <div className="result-placeholder"><Ticket aria-hidden="true" size={22} /><div><strong>Outcome appears here</strong><span>Play or step through the local event stream.</span></div></div>}
            {state.result && (
              <article className={`scenario-result result-${state.result.terminalStatus}`} data-testid="scenario-result">
                <div className="result-heading"><div><span>{state.result.terminalStatus}</span><h3>{state.result.title}</h3></div>{state.result.pnr && <div className="pnr"><span>Booking reference</span><strong>{state.result.pnr}</strong></div>}</div>
                <p>{state.result.explanation}</p>
                {state.result.berth && <div className="berth-ticket"><Ticket aria-hidden="true" size={20} /><span>Coach / berth</span><strong>{state.result.berth}</strong></div>}
                {state.result.nextAction && <div className="next-action"><ArrowRight aria-hidden="true" size={17} /><span>{state.result.nextAction}</span></div>}
                <div className="invariant-strip"><span><CircleCheck size={15} aria-hidden="true" /> No seat sold twice</span><span><CircleCheck size={15} aria-hidden="true" /> Payment protected</span>{state.result.invariants.inventoryUnchanged && <span><CircleCheck size={15} aria-hidden="true" /> No seat changed</span>}</div>
              </article>
            )}
          </div>
        </div>
      </section>

      <section className="outcome-philosophy" aria-labelledby="scope-title" data-tour="outcome">
        <div><span className="eyebrow">The trust test</span><h2 id="scope-title">Most people will still miss out.</h2><p>A fair product does not hide that. It explains the result, returns the money cleanly, and gives a realistic next step.</p></div>
        <div className="outcome-compare"><article><span>Today</span><strong>“No seats available.”</strong><p>No reason. No place. No useful next move.</p><b>Feeling −5</b></article><ArrowRight aria-hidden="true" size={24} /><article><span>Platform 10</span><strong>“Not this time. Here are your options.”</strong><p>The outcome is clear, payment is safe, and alternatives are ready.</p><b>Feeling ≈ 0</b></article></div>
      </section>
    </div>
  );
}
