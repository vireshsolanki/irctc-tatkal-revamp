"use client";

import { useReducedMotion, type Variants } from "framer-motion";

/** Props to spread on a motion.* element for an on-mount entrance. `delay` in seconds flows through `custom`. */
export function useEnter(variants: Variants, delay = 0) {
  const reduced = useReducedMotion();
  return { variants, initial: reduced ? (false as const) : ("hidden" as const), animate: "visible" as const, custom: delay };
}
