import { BadgeCheck, CircleCheck, FlaskConical, Route } from "lucide-react";
import type { EvidenceStatus } from "@/types/showcase";

const labels: Record<EvidenceStatus, string> = {
  implemented: "Implemented",
  verified: "Verified on AWS",
  simulated: "Simulated",
  planned: "Planned",
};

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  const Icon = status === "verified" ? BadgeCheck : status === "implemented" ? CircleCheck : status === "simulated" ? FlaskConical : Route;
  return (
    <span className={`evidence-badge evidence-${status}`} data-status={status}>
      <Icon aria-hidden="true" size={13} strokeWidth={2.2} />
      {labels[status]}
    </span>
  );
}
