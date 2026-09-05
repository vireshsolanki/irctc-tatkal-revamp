"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { fadeRise } from "@/lib/motion";

export interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: "div" | "li" | "article";
}

export function Reveal({
  children,
  className,
  delay,
  as = "div",
}: RevealProps) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    const Component = as;
    return <Component className={className}>{children}</Component>;
  }

  const MotionComponent =
    as === "li" ? motion.li : as === "article" ? motion.article : motion.div;

  return (
    <MotionComponent
      className={className}
      variants={fadeRise}
      custom={delay ?? 0}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-10% 0px" }}
    >
      {children}
    </MotionComponent>
  );
}

export default Reveal;
