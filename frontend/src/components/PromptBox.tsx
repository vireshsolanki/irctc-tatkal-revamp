"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { PassengerSelector } from "./PassengerSelector";
import { useT } from "@/i18n/use-t";

type PromptExample = { label: string; value: string };

export interface PromptBoxProps {
  variant?: "hero" | "composer";
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  tag?: string;
  disabled?: boolean;
  children?: ReactNode;
  languageHint?: ReactNode;
  examples?: PromptExample[];
  passengerCount?: number;
  onPassengerCountChange?: (count: number) => void;
}

export function PromptBox({
  variant = "composer", value, onChange, onSubmit, placeholder, tag, disabled = false,
  children, languageHint, examples, passengerCount, onPassengerCountChange,
}: PromptBoxProps) {
  const t = useT();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [localPassengerCount, setLocalPassengerCount] = useState(1);
  const targetPlaceholder = placeholder || t("landing.placeholder");
  const isHero = variant === "hero";
  const count = passengerCount ?? localPassengerCount;

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.max(isHero ? 96 : 72, textarea.scrollHeight)}px`;
  }, [isHero, value]);

  function changePassengers(nextCount: number) {
    setLocalPassengerCount(nextCount);
    onPassengerCountChange?.(nextCount);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (value.trim() && !disabled) onSubmit();
    }
  }

  const submitButton = (
    <button
        type="button"
        onClick={onSubmit}
        disabled={disabled || !value.trim()}
        aria-label={t("landing.submit")}
        className={`flex items-center justify-center rounded-full bg-rail text-chrome shadow-sm transition-transform hover:opacity-90 active:translate-y-px disabled:cursor-not-allowed disabled:bg-disabled-ash ${
          isHero ? "min-h-[52px] min-w-[52px]" : "min-h-11 min-w-11"
        }`}
      >
        <ArrowRight size={isHero ? 24 : 20} aria-hidden="true" />
    </button>
  );

  return (
    <section
      aria-busy={disabled || undefined}
      className={`bg-surface ${isHero ? "min-h-64 rounded-3xl shadow-[var(--shadow-hero)]" : "rounded-2xl p-4 shadow-[var(--shadow-surface)] sm:p-6"}`}
    >
      <div className={isHero ? "flex min-h-44 flex-col p-4" : ""}>
        {isHero && languageHint && <p id="prompt-language-hint" className="mb-2 text-sm text-muted">{languageHint}</p>}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          aria-label={targetPlaceholder}
          aria-describedby={languageHint ? "prompt-language-hint" : undefined}
          placeholder={targetPlaceholder}
          rows={2}
          className={`w-full resize-none bg-transparent leading-relaxed text-ink placeholder:text-muted focus:outline-none disabled:cursor-not-allowed ${
            isHero ? "min-h-16 text-xl sm:text-[22px]" : "text-base sm:text-lg"
          }`}
        />
        <div className={`flex flex-wrap items-center justify-between gap-3 ${isHero ? "mt-auto pt-2" : "mt-4 border-t border-hairline/60 pt-3"}`}>
          <div>{isHero ? tag && <span className="inline-flex min-h-11 items-center rounded-full bg-canvas px-3.5 text-xs font-medium text-muted">{tag}</span> : children}</div>
          {isHero ? <div className="flex items-center gap-2">{children && <div className="flex min-h-11 min-w-11 items-center justify-center">{children}</div>}{submitButton}</div> : (
            <div className="flex items-center gap-3">{tag && <span className="inline-flex min-h-11 items-center rounded-full bg-canvas px-3.5 text-xs font-medium text-muted">{tag}</span>}{value.trim() ? submitButton : null}</div>
          )}
        </div>
      </div>
      {isHero && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-hairline px-4 py-3 sm:px-5">
          {examples?.length ? <span className="mr-1 text-sm font-medium text-muted">{t("landing.tryExample")}</span> : null}
          {examples?.map((example) => (
            <button key={example.value} type="button" onClick={() => onChange(example.value)} disabled={disabled}
              className="min-h-11 rounded-full bg-canvas px-3 text-sm font-medium text-ink transition-colors hover:bg-hairline disabled:cursor-not-allowed">
              {example.label}
            </button>
          ))}
          <PassengerSelector count={count} onCountChange={changePassengers} disabled={disabled} />
        </footer>
      )}
    </section>
  );
}
