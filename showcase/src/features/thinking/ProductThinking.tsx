"use client";

import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import { Activity, ArrowDown, ArrowRight, Bot, Building2, CalendarCheck, Check, CircleDollarSign, CircleSlash, Clock3, Fingerprint, Gauge, Hand, HeartHandshake, IndianRupee, MoonStar, MousePointerClick, Scale, ShieldCheck, Shuffle, Signal, Smartphone, Sparkles, TicketCheck, TriangleAlert, UserRound, UsersRound, WifiOff } from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import type { EvidenceStatus } from "@/types/showcase";

const oldJourney = [
  { short: "Open", label: "Open the site", value: 1 },
  { short: "Route", label: "Type route and date", value: -1 },
  { short: "Search", label: "Search results", value: -1 },
  { short: "Class", label: "Pick class and quota", value: -2 },
  { short: "Check", label: "Check availability", value: -2 },
  { short: "Login", label: "Log in again", value: -3 },
  { short: "10:00", label: "The window opens", value: -5 },
  { short: "People", label: "Type passenger details", value: -4 },
  { short: "Captcha", label: "Solve captcha", value: -4 },
  { short: "Pay", label: "Wait for payment", value: -4 },
  { short: "Result", label: "No seats available", value: -5 },
];

// Product hypothesis from the one-pager: the two outcome points deliberately
// branch, because a confirmed ticket and a clear miss are not the same feeling.
type NewJourneyPoint = { short: string; label: string; value: number; position: number; outcome?: "success" | "miss" };

const newJourney: NewJourneyPoint[] = [
  { short: "Plan", label: "Make a plan", value: 2, position: 0 },
  { short: "Ready", label: "9:50 · ready room", value: 3, position: 25 },
  { short: "10:00", label: "The window opens", value: 2, position: 50 },
  { short: "Pay", label: "Review and pay", value: 4, position: 75 },
  { short: "Ticket", label: "Ticket confirmed", value: 3, position: 96, outcome: "success" },
  { short: "Miss", label: "Clear miss + options", value: 0, position: 96, outcome: "miss" },
];

const movedWork = ["Route and date", "Train preference", "Passenger details", "Identity check", "Class and quota", "Payment readiness"];

type AgentEffect = "helps" | "hurts" | "hurts-most";

const agentTest: { icon: LucideIcon; decision: string; effect: AgentEffect; verdict: string; detail: string }[] = [
  { icon: CalendarCheck, decision: "Plans made in advance", effect: "helps", verdict: "Helps him slightly", detail: "He stages twenty plans as easily as Ramesh stages one. We are not pretending otherwise." },
  { icon: Shuffle, decision: "Randomized admission, not first-come", effect: "hurts-most", verdict: "Hurts him most", detail: "His scripts exist to shave milliseconds. When the gateway admits verified requests in randomized waves, milliseconds buy nothing—this deletes the reason his setup is worth ₹400." },
  { icon: Hand, decision: "Presence check in a ten-minute window", effect: "hurts", verdict: "Hurts him", detail: "Twenty identities now need twenty humans tapping. Cost per identity stops being zero." },
  { icon: CircleSlash, decision: "One plan per person, per train, per day", effect: "hurts", verdict: "Hurts him", detail: "Caps the multiplier. His only remaining lever is identities, not plans." },
  { icon: Fingerprint, decision: "Ticket bound to the verified passenger", effect: "hurts", verdict: "Hurts him structurally", detail: "A ticket he cannot transfer is a ticket he cannot resell." },
];

const measures: { icon: LucideIcon; title: string; status: EvidenceStatus; body: string; primary?: boolean }[] = [
  { icon: Gauge, title: "Win rate by connection speed", status: "planned", primary: true, body: "Today success correlates with bandwidth and hardware. Once speed stops deciding, this line should be flat. If a ₹9,000 phone still loses to a laptop on fibre, we only redecorated the rule.", },
  { icon: Scale, title: "Spread across boarding stations", status: "implemented", body: "The Jain fairness index (a standard 0-to-1 score; 1.0 means perfectly even) applied to per-station allocation counts. Closer to 1.0 means intermediate stations are not starved by the origin." },
  { icon: UserRound, title: "Share of first-time winners", status: "planned", body: "Ramesh has never once won a Tatkal ticket. If that population does not move, nothing real happened." },
  { icon: ShieldCheck, title: "Admission verifiability", status: "implemented", body: "Admission order under load is randomized at the gateway and recorded, so anyone can audit that speed did not decide. Trust should not require taking our word for it." },
  { icon: Activity, title: "Time to a clear outcome", status: "simulated", body: "Measured from the moment a person pays to the moment they know their result. Nobody should be left reading an ambiguous spinner." },
  { icon: HeartHandshake, title: "Do people who lose understand why?", status: "planned", body: "Qualitative, from user testing. The failure screen is the actual product, and this is the only measure that tells us whether it works." },
];

const limits: { icon: LucideIcon; tag: string; title: string; body: string }[] = [
  { icon: TicketCheck, tag: "Scarcity", title: "We do not create seats", body: "Roughly 18 of every 20 people still do not travel on the train they wanted. This is about how we choose, not how many we serve." },
  { icon: MoonStar, tag: "Access", title: "Presence excludes some people", body: "A night-shift worker or someone in hospital cannot tap at 10:00. They lose today too, but our design makes that an explicit rule—which raises the obligation to offer an alternative we do not yet have." },
  { icon: Fingerprint, tag: "Dependency", title: "Identity is load-bearing", body: "If one person can cheaply hold twenty verified identities, the fairness degrades back toward the agent shop. It is only as strong as the verification underneath it." },
  { icon: Building2, tag: "Channel", title: "The offline counter is untouched", body: "PRS counters and the physical shop near the bus stand still exist and still run on their own rules." },
  { icon: Scale, tag: "By design", title: "The rule is blind to need", body: "A funeral and a holiday get identical treatment. Any field a person can self-declare to improve their chances will be declared by everyone within a week, and we cannot verify grief. We chose one honest, uniform rule over a promise we cannot keep." },
  { icon: Clock3, tag: "Load", title: "We move the spike, not remove it", body: "10:00 is still a peak—presence taps instead of full form submissions, so smaller and far more predictable, but it has not gone away." },
];

const plotStyle = (value: number, position: number): CSSProperties => ({
  left: `${position}%`,
  bottom: `${((value + 5) / 10) * 100}%`,
});

export function ProductThinking({ onOpenDemo }: { onOpenDemo: () => void }) {
  return <div className="thinking-page" data-testid="product-thinking">
    <section className="thinking-hero" aria-labelledby="thinking-title">
      <div>
        <span className="eyebrow">The product thesis</span>
        <h1 id="thinking-title">Tatkal is a typing race.<br /><span>We remove the race, not the scarcity.</span></h1>
        <p>There will never be enough scarce seats for everyone. The product decision is how we choose who gets them—and whether that choice quietly excludes the people Tatkal exists to serve.</p>
        <button className="button button-race thinking-cta" onClick={onOpenDemo}>See the new journey <ArrowRight aria-hidden="true" size={17} /></button>
      </div>
      <div className="scarcity-visual" aria-label="Illustrative demand is ten times available Tatkal seats">
        <div className="ratio-label"><span>Demand</span><strong>20 lakh</strong><small>people trying</small></div>
        <div className="ratio-track"><div className="ratio-seats"><span>Seats</span><strong>2 lakh</strong></div>{Array.from({ length: 10 }, (_, index) => <i key={index} className={index === 0 ? "filled" : ""} />)}</div>
        <div className="ratio-callout"><strong>10 people</strong><ArrowRight aria-hidden="true" size={16} /><strong>1 seat</strong></div>
        <p>Software cannot remove scarcity. It can stop using typing speed as the selection rule.</p>
      </div>
    </section>

    <section className="emotion-section" data-tour="emotion" aria-labelledby="emotion-title">
      <div className="thinking-section-head"><div><span className="section-number">01</span><span className="eyebrow">The current journey</span><h2 id="emotion-title">Hope falls off a cliff at 10:00</h2><p>This traces how the journey feels today, from calm planning to the moment booking opens. The shape matters more than statistical precision.</p></div><span className="source-pill">From the product one-pager</span></div>
      <div className="emotion-card">
        <div className="emotion-axis" aria-hidden="true"><span>+5 calm</span><span>0</span><span>−5 broken</span></div>
        <div className="emotion-plot" role="img" aria-label="Emotion starts at plus one, declines through preparation, and falls to minus five when Tatkal opens">
          <div className="plot-grid" />
          <div className="ten-cliff"><span>10:00</span></div>
          <div className="emotion-fill" />
          {oldJourney.map((point, index) => <div className={`emotion-point ${point.value <= -4 ? "critical" : ""}`} style={plotStyle(point.value, (index / (oldJourney.length - 1)) * 100)} key={point.short}><i /><span>{point.short}</span><b>{point.value > 0 ? `+${point.value}` : point.value}</b></div>)}
        </div>
        <details className="chart-data"><summary>Read the chart as a table</summary><ol>{oldJourney.map((point) => <li key={point.label}><span>{point.label}</span><strong>{point.value > 0 ? `+${point.value}` : point.value}</strong></li>)}</ol></details>
      </div>
      <div className="emotion-after-head"><div><span className="eyebrow">After Platform 10</span><h3>The same scarcity, without the panic cliff</h3><p>Preparation happens before the rush. At 10:00, the person only needs to be present, make a clear choice and receive a clear outcome.</p></div><span className="source-pill">Design hypothesis · not user research</span></div>
      <div className="emotion-card emotion-after">
        <div className="emotion-axis" aria-hidden="true"><span>+5 calm</span><span>0</span><span>−5 broken</span></div>
        <div className="emotion-plot" role="img" aria-label="After Platform 10, emotion stays between plus two and plus four until a ticket confirmation at plus three or a clear miss at zero">
          <div className="plot-grid" />
          <div className="ten-window"><span>10:00</span></div>
          <div className="emotion-fill" />
          {newJourney.map((point) => <div className={`emotion-point positive ${point.outcome ?? ""}`} style={plotStyle(point.value, point.position)} key={point.short}><i /><span>{point.short}</span><b>{point.value > 0 ? `+${point.value}` : "0"}</b></div>)}
        </div>
        <details className="chart-data"><summary>Read the after-journey as a table</summary><ol>{newJourney.map((point) => <li key={point.label}><span>{point.label}</span><strong>{point.value > 0 ? `+${point.value}` : "≈0"}</strong></li>)}</ol></details>
      </div>
      <div className="emotion-caveat"><HeartHandshake aria-hidden="true" size={22} /><div><strong>The goal is dignity, not a guaranteed win.</strong><p>These values describe the intended experience, not measured sentiment. A confirmed ticket reaches +3; an honest miss sits near 0, because scarcity remains but the system explains what happened and offers alternatives.</p></div></div>
      <div className="cliff-insight"><Clock3 aria-hidden="true" size={22} /><div><strong>Seven pressured steps did not need to happen at 10:00.</strong><p>Route, preferences, passengers, identity and readiness could all have been handled yesterday.</p></div></div>
    </section>

    <section className="selection-section" aria-labelledby="selection-title">
      <div className="thinking-section-head"><div><span className="section-number">02</span><span className="eyebrow">The hidden selection rule</span><h2 id="selection-title">Today, speed is treated like merit</h2></div></div>
      <div className="selection-grid">
        <article className="selection-card current"><div className="selection-icon"><Signal aria-hidden="true" size={24} /></div><span>Current rule</span><h3>Fastest request wins</h3><ul><li><Check aria-hidden="true" size={15} /> Fast connection</li><li><Check aria-hidden="true" size={15} /> Fast typing</li><li><Check aria-hidden="true" size={15} /> Form practice</li></ul><p>The system rewards advantages unrelated to who needs the journey.</p></article>
        <div className="selection-switch" aria-hidden="true"><span>Change the rule</span><ArrowRight size={24} /></div>
        <article className="selection-card proposed"><div className="selection-icon"><UsersRound aria-hidden="true" size={24} /></div><span>Proposed rule</span><h3>Verified people, speed-neutral admission</h3><ul><li><Check aria-hidden="true" size={15} /> Same train</li><li><Check aria-hidden="true" size={15} /> Same presence window</li><li><Check aria-hidden="true" size={15} /> Speed-neutral chance</li></ul><p>Being slower with a form no longer makes a person less deserving.</p></article>
      </div>
    </section>

    <section className="moved-section" aria-labelledby="moved-title">
      <div className="thinking-section-head"><div><span className="section-number">03</span><span className="eyebrow">One product move</span><h2 id="moved-title">Separate the deciding from the doing</h2><p>Do every calm decision ahead of time. Keep only presence and payment in the moment.</p></div></div>
      <div className="moved-work-visual">
        <div className="calm-zone"><div className="zone-title"><CalendarCheck aria-hidden="true" size={21} /><span><strong>Any day before</strong><small>Unhurried · reusable · help is welcome</small></span></div><div className="prep-chips">{movedWork.map((item) => <span key={item}><Check aria-hidden="true" size={13} /> {item}</span>)}</div></div>
        <div className="move-arrow"><ArrowRight aria-hidden="true" size={25} /><ArrowDown aria-hidden="true" size={25} /></div>
        <div className="moment-zone"><div><span>9:50</span><Hand aria-hidden="true" size={22} /><strong>I’m here</strong><small>Presence</small></div><div><span>10:00</span><CircleDollarSign aria-hidden="true" size={22} /><strong>Review & pay</strong><small>Commitment</small></div></div>
      </div>
    </section>

    <section className="people-section" data-tour="people" aria-labelledby="people-title">
      <div className="thinking-section-head"><div><span className="section-number">04</span><span className="eyebrow">Who the rule affects</span><h2 id="people-title">Fairness must change who wins</h2></div></div>
      <div className="persona-grid">
        <article><div className="persona-top"><span className="persona-avatar ramesh"><UserRound aria-hidden="true" size={24} /></span><div><strong>Ramesh Yadav</strong><small>41 · mason · ₹9,000 Android phone</small></div></div><blockquote>“I have never got a Tatkal ticket myself.”</blockquote><p>He types with one finger on ordinary 4G and pays a shop ₹400 extra because the race is otherwise unwinnable.</p><div className="need-line"><Smartphone aria-hidden="true" size={17} /><span>Needs the hard work moved to a calm moment.</span></div></article>
        <article><div className="persona-top"><span className="persona-avatar priya"><WifiOff aria-hidden="true" size={24} /></span><div><strong>Priya Nair</strong><small>29 · engineer · fibre and fast laptop</small></div></div><blockquote>“I win maybe six times out of ten.”</blockquote><p>Speed-neutral admission removes an advantage she bought with broadband. That loss is intentional, not an edge case.</p><div className="need-line"><HeartHandshake aria-hidden="true" size={17} /><span>A fair system must be willing to change current winners.</span></div></article>
        <article className="anti-persona"><div className="persona-top"><span className="persona-avatar agent"><Bot aria-hidden="true" size={24} /></span><div><strong>The agent shop</strong><small>20 tabs · 20 profiles · 200 ms scripts</small></div></div><blockquote>Today’s most successful “user.”</blockquote><p>Every decision is tested against one question: does it make this setup less valuable?</p><div className="need-line"><MousePointerClick aria-hidden="true" size={17} /><span>Presence plus randomized order makes raw speed less useful.</span></div></article>
      </div>
    </section>

    <section className="new-journey-section" aria-labelledby="new-journey-title">
      <div className="thinking-section-head"><div><span className="section-number">05</span><span className="eyebrow">The new journey</span><h2 id="new-journey-title">Calm before, honest during, useful after</h2></div></div>
      <ol className="north-star-journey">
        <li><span>01</span><CalendarCheck aria-hidden="true" size={21} /><div><strong>Make a plan</strong><p>Save the journey and passengers when there is time.</p></div><b>Feeling +2</b></li>
        <li><span>02</span><Hand aria-hidden="true" size={21} /><div><strong>Show you’re here</strong><p>One presence check. Nothing to type or remember.</p></div><b>Feeling +3</b></li>
        <li><span>03</span><UsersRound aria-hidden="true" size={21} /><div><strong>The window opens</strong><p>See exactly what is happening. Never guess whether to refresh.</p></div><b>Feeling +2</b></li>
        <li><span>04</span><CircleDollarSign aria-hidden="true" size={21} /><div><strong>Review and pay</strong><p>Everything is filled. The payment window is visible.</p></div><b>Feeling +4</b></li>
        <li><span>05</span><TicketCheck aria-hidden="true" size={21} /><div><strong>Get a clear outcome</strong><p>A ticket, or an honest miss with realistic alternatives.</p></div><b>Success +3 · miss ≈ 0</b></li>
      </ol>
    </section>

    <section className="automation-section" aria-labelledby="automation-title">
      <div className="thinking-section-head"><div><span className="section-number">06</span><span className="eyebrow">A deliberate constraint</span><h2 id="automation-title">Why we did not automate everything</h2></div></div>
      <div className="automation-grid"><article><Sparkles aria-hidden="true" size={21} /><strong>Automation moves the unfairness</strong><p>Unlimited automatic plans would reward whoever can create the most profiles or run the best server.</p></article><article><Hand aria-hidden="true" size={21} /><strong>Presence adds honest cost</strong><p>Showing up and tapping once is imperfect, but makes twenty fake identities harder and more expensive.</p></article><article><CircleDollarSign aria-hidden="true" size={21} /><strong>A ticket is a commitment</strong><p>Money should move because a person chose, in that moment, to spend it.</p></article></div>
      <div className="tradeoff-callout"><strong>The trade-off we accept</strong><p>You still have to be there. That is slightly more work than full automation—and the right price for a fairer scarce-seat decision.</p></div>
    </section>

    <section className="agent-test-section" data-testid="agent-test" data-tour="agent-test" aria-labelledby="agent-test-title">
      <div className="thinking-section-head"><div><span className="section-number">07</span><span className="eyebrow">The anti-persona test</span><h2 id="agent-test-title">Does this actually hurt the agent shop?</h2><p>We promised to check every decision against one question: does it make his setup less valuable? Here is the honest scorecard.</p></div><span className="source-pill">From the product one-pager</span></div>
      <div className="agent-test-grid">
        {agentTest.map(({ icon: Icon, decision, effect, verdict, detail }) => <article className={`agent-test-row ${effect}`} key={decision}>
          <span className="agent-test-icon"><Icon aria-hidden="true" size={21} /></span>
          <div><strong>{decision}</strong><p>{detail}</p></div>
          <span className="agent-test-verdict">{verdict}</span>
        </article>)}
      </div>
      <div className="tradeoff-callout"><strong>What we are not claiming</strong><p>We do not eliminate him. A shop with twenty real identities still holds twenty plans. But today he wins because he is <em>faster</em>; afterwards twenty identities get twenty equal chances—exactly what twenty ordinary people get. His advantage stops being structural and becomes merely arithmetic. The remaining gap is an <strong>identity</strong> problem, not a <strong>scheduling</strong> one, and it belongs to whoever owns verification.</p></div>
    </section>

    <section className="measures-section" data-testid="fairness-measures" data-tour="measures" aria-labelledby="measures-title">
      <div className="thinking-section-head"><div><span className="section-number">08</span><span className="eyebrow">Proving it</span><h2 id="measures-title">How we would know this worked</h2><p>A fairness claim that cannot be measured is a slogan. These are the numbers we would hold ourselves to.</p></div></div>
      <div className="measure-grid">
        {measures.map(({ icon: Icon, title, status, body, primary }) => <article className={primary ? "measure-card primary" : "measure-card"} key={title}>
          <div className="measure-head"><span className="measure-icon"><Icon aria-hidden="true" size={20} /></span><EvidenceBadge status={status} /></div>
          <strong>{title}</strong>
          <p>{body}</p>
          {primary && <span className="measure-value">The one that decides everything</span>}
        </article>)}
      </div>
      <div className="measure-caveat"><IndianRupee aria-hidden="true" size={20} /><div><strong>The counter-metric that keeps us honest: the resale premium.</strong><p>Ramesh pays a shop ₹400 over the fare. If that premium does not fall, our fairness is cosmetic—the market is telling us the shop still has an edge we failed to remove. It is the number most likely to embarrass us, which is exactly why it belongs here.</p></div></div>
    </section>

    <section className="limits-section" data-testid="known-limits" data-tour="limits" aria-labelledby="limits-title">
      <div className="thinking-section-head"><div><span className="section-number">09</span><span className="eyebrow">Stated limits</span><h2 id="limits-title">What we are deliberately not solving</h2><p>Naming the gaps is cheaper than being caught in them.</p></div></div>
      <div className="limits-grid">
        {limits.map(({ icon: Icon, tag, title, body }) => <article className="limit-card" key={title}>
          <div className="limit-head"><span className="limit-icon"><Icon aria-hidden="true" size={19} /></span><span className="limit-tag">{tag}</span></div>
          <strong>{title}</strong>
          <p>{body}</p>
        </article>)}
      </div>
      <div className="tradeoff-callout limits-close"><TriangleAlert aria-hidden="true" size={20} /><div><strong>Scarcity is real. A typing race is a choice.</strong><p>Everything above changes the second sentence. None of it changes the first, and we would rather say so here than let a demo imply otherwise.</p></div></div>
    </section>
  </div>;
}
