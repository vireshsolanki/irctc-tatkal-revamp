import { EvidenceBadge } from "@/components/EvidenceBadge";
import type { EvidenceItem } from "@/types/showcase";

export function ClaimCard({ item, compact = false }: { item: EvidenceItem; compact?: boolean }) {
  return (
    <article className={`claim-card ${compact ? "claim-card-compact" : ""}`}>
      <div className="claim-card-head">
        <EvidenceBadge status={item.status} />
        <span className="source-label">{item.sourceDocument}</span>
      </div>
      <h3>{item.title}</h3>
      {!compact && <p>{item.claim}</p>}
      <dl className="proof-grid">
        <div>
          <dt>What this proves</dt>
          <dd>{item.proves}</dd>
        </div>
        <div>
          <dt>What this does not prove</dt>
          <dd>{item.doesNotProve}</dd>
        </div>
      </dl>
    </article>
  );
}
