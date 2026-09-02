"use client";

import { Chip } from "../Chip";
import { useT } from "@/i18n/use-t";

export interface QuickRepliesProps {
  onPick: (text: string) => void;
  disabled?: boolean;
}

const QUICK_KEYS = [
  "quick.backups",
  "quick.ac",
  "quick.later",
  "quick.why",
] as const;

export function QuickReplies({ onPick, disabled }: QuickRepliesProps) {
  const t = useT();

  return (
    <div className="flex flex-wrap gap-2">
      {QUICK_KEYS.map((key) => {
        const text = t(key);
        return (
          <Chip
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => onPick(text)}
          >
            {text}
          </Chip>
        );
      })}
    </div>
  );
}