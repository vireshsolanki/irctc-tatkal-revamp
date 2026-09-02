import { Check, TriangleAlert } from "lucide-react";

export interface WhyThisTrainProps {
  reasons: Array<{ text: string; resultId: string }>;
  warnings?: string[];
}

export function WhyThisTrain({ reasons, warnings = [] }: WhyThisTrainProps) {
  return (
    <ul className="space-y-1.5 text-xs">
      {reasons.map((reason) => (
        <li key={reason.resultId || reason.text} className="flex items-start gap-2 text-ink">
          <Check className="mt-0.5 size-3.5 shrink-0 text-ink" aria-hidden="true" />
          <span>{reason.text}</span>
        </li>
      ))}
      {warnings.map((warn, idx) => (
        <li key={idx} className="flex items-start gap-2 text-caution">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-caution" aria-hidden="true" />
          <span>{warn}</span>
        </li>
      ))}
    </ul>
  );
}