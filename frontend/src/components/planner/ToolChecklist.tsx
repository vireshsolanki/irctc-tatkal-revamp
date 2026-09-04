import { Check, X } from "lucide-react";
import { useT } from "@/i18n/use-t";

export interface ToolChecklistItem {
  name: string;
  state: "input-streaming" | "input-available" | "output-available" | "output-error";
  count?: number;
  errorText?: string;
}

export interface ToolChecklistProps {
  items: ToolChecklistItem[];
}

export function ToolChecklist({ items }: ToolChecklistProps) {
  const t = useT();

  return (
    <ol aria-live="polite" className="space-y-2 text-xs text-ink">
      {items.map((item, idx) => {
        const isInProgress = item.state === "input-streaming" || item.state === "input-available";
        return (
          <li key={idx} className="flex items-center gap-2">
            {isInProgress && (
              <span className="size-2 rounded-full bg-rail animate-pulse" aria-hidden="true" />
            )}
            {item.state === "output-available" && (
              <Check className="size-4 shrink-0 text-clear" aria-hidden="true" />
            )}
            {item.state === "output-error" && (
              <X className="size-4 shrink-0 text-held" aria-hidden="true" />
            )}
            <span>{t(`tools.${item.name}`)}</span>
            {isInProgress && <span>…</span>}
            {item.state === "output-available" && typeof item.count === "number" && (
              <span className="text-muted">· found {item.count}</span>
            )}
            {item.state === "output-error" && (
              <span className="text-held">{t("tools.failed")}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
