import type { Transition, Variants } from "framer-motion";

export const HOUSE_SPRING: Transition = {
  type: "spring",
  stiffness: 100,
  damping: 20,
};

export const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

export const DURATIONS = {
  instant: 0.15,
  state: 0.2,
  entrance: 0.5,
} as const;

export const fade: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DURATIONS.instant } },
  exit: { opacity: 0, transition: { duration: DURATIONS.instant } },
};

/** Fade-and-rise entrance. Pass a per-item delay (seconds) through the `custom` prop. */
export const fadeRise: Variants = {
  hidden: {
    opacity: 0,
    y: 16,
  },
  visible: (delay: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: DURATIONS.entrance,
      ease: EASE_OUT_QUINT,
      delay,
    },
  }),
};

export const fadeSlideX: Variants = {
  enter: {
    opacity: 0,
    x: 12,
  },
  center: {
    opacity: 1,
    x: 0,
    transition: {
      duration: DURATIONS.state,
      ease: EASE_OUT_QUINT,
    },
  },
  exit: {
    opacity: 0,
    x: -12,
    transition: {
      duration: DURATIONS.state,
      ease: EASE_OUT_QUINT,
    },
  },
};

export const messageEnter: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.98 },
  visible: (delay: number = 0) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: DURATIONS.state, ease: EASE_OUT_QUINT, delay },
  }),
};

export const cardEnter: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: (delay: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: EASE_OUT_QUINT, delay },
  }),
};

export const sheet: Variants = {
  hidden: { opacity: 0, y: "100%" },
  visible: { opacity: 1, y: 0, transition: HOUSE_SPRING },
  exit: {
    opacity: 0,
    y: "100%",
    transition: { duration: DURATIONS.state, ease: EASE_OUT_QUINT },
  },
};

export const pill: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: DURATIONS.instant, ease: EASE_OUT_QUINT },
  },
  exit: {
    opacity: 0,
    scale: 0.9,
    transition: { duration: DURATIONS.instant },
  },
};

export const createStagger = (stagger = 0.07, delay = 0): Variants => ({
  hidden: {},
  visible: {
    transition: {
      staggerChildren: stagger,
      delayChildren: delay,
    },
  },
});
