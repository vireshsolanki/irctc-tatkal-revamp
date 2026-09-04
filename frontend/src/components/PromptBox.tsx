"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Plus } from "lucide-react";
import { useT } from "@/i18n/use-t";

export interface PromptBoxProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  tag?: string;
  disabled?: boolean;
  children?: React.ReactNode;
}

export function PromptBox({
  value,
  onChange,
  onSubmit,
  placeholder,
  tag,
  disabled = false,
  children,
}: PromptBoxProps) {
  const t = useT();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const reducedMotion = useReducedMotion();
  const [isFocused, setIsFocused] = useState(false);
  // Starts at 1 (not 0) so the box never renders with a blank placeholder on
  // first paint, before the type-on effect below has had a chance to tick.
  const [charIndex, setCharIndex] = useState(1);

  const defaultPlaceholder = t("landing.placeholder");
  const targetPlaceholder = placeholder || defaultPlaceholder;

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.max(72, textareaRef.current.scrollHeight)}px`;
    }
  }, [value]);

  useEffect(() => {
    if (reducedMotion || isFocused || value.length > 0) {
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = (next: number) => {
      if (cancelled) return;
      setCharIndex(next);
      if (next < targetPlaceholder.length) {
        timer = setTimeout(() => tick(next + 1), 65);
      }
    };
    // First character lands immediately; the rest type in at 65ms/char and
    // hold at the full string (no reset-to-blank loop).
    tick(1);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reducedMotion, isFocused, value, targetPlaceholder]);

  const displayedPlaceholder =
    reducedMotion || isFocused || value.length > 0
      ? targetPlaceholder
      : targetPlaceholder.slice(0, Math.min(charIndex, targetPlaceholder.length));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !disabled) {
        onSubmit();
      }
    }
  };

  const hasValue = value.trim().length > 0;

  return (
    <div className="rounded-2xl bg-surface p-4 shadow-[var(--shadow-surface)] sm:p-6">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        disabled={disabled}
        aria-label={targetPlaceholder}
        placeholder={displayedPlaceholder}
        rows={2}
        className="w-full resize-none bg-transparent text-base leading-relaxed text-ink placeholder:text-muted focus:outline-none sm:text-lg"
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline/60 pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled
            aria-label="Saved passengers"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-full border border-hairline bg-canvas text-muted opacity-50 cursor-not-allowed"
          >
            <Plus size={18} />
          </button>
          {children}
        </div>

        <div className="flex items-center gap-3">
          {tag && (
            <span className="inline-flex min-h-11 items-center rounded-full bg-canvas px-3.5 text-xs font-medium text-muted select-none">
              {tag}
            </span>
          )}

          <AnimatePresence>
            {hasValue && (
              <motion.button
                type="button"
                onClick={onSubmit}
                disabled={disabled}
                initial={reducedMotion ? false : { opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reducedMotion ? undefined : { opacity: 0, scale: 0.8 }}
                transition={reducedMotion ? { duration: 0 } : { duration: 0.15 }}
                aria-label={t("landing.submit")}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-rail text-chrome transition-transform hover:opacity-90 active:translate-y-px focus:outline-none focus:ring-2 focus:ring-rail"
              >
                <ArrowUp size={20} />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
