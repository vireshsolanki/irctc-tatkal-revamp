"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Chip } from "../Chip";
import { createStagger, messageEnter } from "@/lib/motion";

export interface QuickRepliesProps {
  items: string[];
  onPick: (text: string) => void;
  disabled?: boolean;
}

const REPLY_STAGGER = createStagger(0.04);

export function QuickReplies({ items, onPick, disabled = false }: QuickRepliesProps) {
  const reduced = useReducedMotion();
  if (!items || items.length === 0) return null;

  return (
    <motion.div
      variants={REPLY_STAGGER}
      initial={reduced ? false : "hidden"}
      animate="visible"
      className="flex flex-wrap gap-2"
    >
      {items.map((text, idx) => (
        <motion.div key={idx} variants={messageEnter}>
          <Chip
            type="button"
            disabled={disabled}
            onClick={() => onPick(text)}
          >
            {text}
          </Chip>
        </motion.div>
      ))}
    </motion.div>
  );
}