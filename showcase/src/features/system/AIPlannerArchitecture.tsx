import {
  ArrowDown,
  Bot,
  BrainCircuit,
  Database,
  LockKeyhole,
  MessageSquareText,
  Mic,
  Route,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { EvidenceBadge } from "@/components/EvidenceBadge";

const guardrails = [
  "Resolve stations against the rail catalogue",
  "Reject model-supplied places the traveller never mentioned",
  "Inject tomorrow in IST; tools accept no model date",
  "Ask one question when a required place is missing",
] as const;

const tools = [
  "search_stations",
  "search_trains",
  "get_train_reliability",
  "get_confirmation_probability",
  "get_tatkal_window",
  "propose_plan",
] as const;

export function AIPlannerArchitecture() {
  return <div className="system-content-stack" data-testid="planner-section" data-tour="ai-planner">
    <div className="system-intro">
      <div>
        <span className="eyebrow"><BrainCircuit size={16} aria-hidden="true" /> Agentic AI planner</span>
        <h2>The model talks. Code decides.</h2>
        <p>A multilingual conversation layer interprets intent, while deterministic guards own every fact, date and tool call. The planner can research and recommend; it cannot book.</p>
      </div>
      <EvidenceBadge status="implemented" />
    </div>

    <div className="ai-architecture" aria-label="Agentic AI planner architecture">
      <div className="ai-plane-label"><span>READ-ONLY PLANNING PLANE</span><strong>One model decision · deterministic execution</strong></div>

      <div className="ai-lane ai-input-lane">
        <span className="ai-lane-title">Traveller + interface</span>
        <div className="ai-node ai-node-pair">
          <div><MessageSquareText size={19} aria-hidden="true" /><strong>Typed chat</strong><small>English · Hindi · Gujarati</small></div>
          <div><Mic size={19} aria-hidden="true" /><strong>Voice</strong><small>Sarvam STT → transcript</small></div>
        </div>
        <ArrowDown className="ai-down" aria-hidden="true" />
        <div className="ai-node"><Route size={19} aria-hidden="true" /><div><strong>Next.js planner UI</strong><small>AI SDK stream · slots · tool progress · train cards</small></div></div>
      </div>

      <div className="ai-lane ai-runtime-lane">
        <span className="ai-lane-title">Planner runtime</span>
        <div className="ai-runtime-stack">
          <div className="ai-node ai-ingress"><ShieldCheck size={19} aria-hidden="true" /><div><strong>Front door</strong><small>Rate limits · personal data removed</small></div></div>
          <div className="ai-connector" aria-hidden="true" />
          <div className="ai-node ai-model"><Sparkles size={19} aria-hidden="true" /><div><strong>Sarvam 105B</strong><small>Streams chat or emits one <code>plan_trains</code> intent</small></div></div>
          <div className="ai-split" aria-label="Model decision branches"><span>TEXT → answer from conversation context</span><span>TOOL → enter safety kernel</span></div>
          <div className="ai-node ai-kernel"><LockKeyhole size={19} aria-hidden="true" /><div><strong>Code checks every fact</strong><ul>{guardrails.map((item) => <li key={item}>{item}</li>)}</ul></div></div>
        </div>
      </div>

      <div className="ai-lane ai-data-lane">
        <span className="ai-lane-title">Trusted data + state</span>
        <div className="ai-node ai-toolchain"><Bot size={19} aria-hidden="true" /><div><strong>Code-driven tool chain</strong><div className="ai-tool-list">{tools.map((tool) => <span key={tool}>{tool}</span>)}</div><small>Retries · timeouts · 30 s cache · circuit breaker</small></div></div>
        <ArrowDown className="ai-down" aria-hidden="true" />
        <div className="ai-node"><Database size={19} aria-hidden="true" /><div><strong>Go read APIs</strong><small>Stations · trains · demand · historical estimates</small></div></div>
        <div className="ai-state-note"><strong>Session store</strong><span>slots + a short summary of the results + turn trace</span></div>
      </div>

      <div className="ai-output-flow">
        <div><span>01</span><strong>Rank in code</strong><small>constraints, availability, fare, delay</small></div>
        <div><span>02</span><strong>Ground every claim</strong><small>unknown results and wrong dates are stripped</small></div>
        <div><span>03</span><strong>Stream the plan</strong><small>one primary + one backup, reasons and warnings</small></div>
      </div>

      <div className="ai-booking-boundary"><LockKeyhole size={20} aria-hidden="true" /><div><strong>The assistant stops before booking</strong><p>No planner tool can save, arm, book, pay or touch the wallet. A user-chosen plan hands off to the existing Quick mode / race path, which stays independent of Sarvam and voice.</p></div><span>ZERO WRITE TOOLS</span></div>
    </div>

    <div className="ai-source-line"><strong>Mapped from the implementation</strong><span>pipeline.ts · conversation.ts · guards.ts · chain.ts · tools.ts · chat/route.ts · stt/transcribe/route.ts</span></div>
  </div>;
}
