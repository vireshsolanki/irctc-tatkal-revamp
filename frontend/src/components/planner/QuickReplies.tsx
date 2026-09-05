"use client";

import { Chip } from "../Chip";

export interface QuickRepliesProps {
  items: string[];
  onPick: (text: string) => void;
  disabled?: boolean;
}

export function QuickReplies({ items, onPick, disabled = false }: QuickRepliesProps) {
  if (!items || items.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((text, idx) => (
        <Chip
          key={idx}
          type="button"
          disabled={disabled}
          onClick={() => onPick(text)}
        >
          {text}
        </Chip>
      ))}
    </div>
  );
}