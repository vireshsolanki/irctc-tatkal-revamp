"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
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
  sending?: boolean;
}

export function PromptBox({
  variant = "composer", value, onChange, onSubmit, placeholder, tag, disabled = false,
  children, languageHint, examples, passengerCount, onPassengerCountChange,
  sending = false,
}: PromptBoxProps) {
  const t = useT();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const promptLanguageHintId = useId();
  const [localPassengerCount, setLocalPassengerCount] = useState(1);
  const targetPlaceholder = placeholder || t("landing.placeholder");
  const isHero = variant === "hero";
  const busy = disabled || sending;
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
      if (value.trim() && !busy) onSubmit();
    }
  }

  const submitButton = (
    <button
      type="button"
      onClick={onSubmit}
      disabled={busy || !value.trim()}
      aria-label={t("landing.submit")}
      className={
        isHero
          ? "flex size-[52px] items-center justify-center rounded-full bg-rail text-chrome shadow-level-1 transition-[transform,box-shadow,background-color] duration-150 ease-out-quint hover:bg-rail-control hover:shadow-level-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron active:translate-y-px disabled:cursor-not-allowed disabled:bg-disabled-ash disabled:hover:bg-disabled-ash disabled:hover:shadow-level-1 [&_svg]:transition-transform [&_svg]:duration-150 hover:[&_svg]:translate-x-0.5 disabled:hover:[&_svg]:translate-x-0"
          : "flex min-h-11 min-w-11 items-center justify-center rounded-full bg-rail text-chrome shadow-level-1 transition-[background-color,box-shadow,transform] duration-150 ease-out-quint focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron active:translate-y-px disabled:cursor-not-allowed disabled:bg-disabled-ash"
      }
    >
      <ArrowRight
        size={isHero ? 22 : 20}
        strokeWidth={1.75}
        className={isHero && sending ? "translate-x-1 opacity-60" : undefined}
        aria-hidden="true"
      />
    </button>
  );

  return (
    <section
      aria-busy={busy || undefined}
      className={
        isHero
          ? `min-h-64 rounded-hero border border-white/70 bg-surface/95 shadow-level-3 transition-opacity duration-200 ${sending ? "opacity-80" : ""}`
          : "rounded-card border border-hairline bg-surface p-4 shadow-level-1 transition-[border-color,box-shadow] duration-150 ease-out-quint focus-within:border-rail/40 focus-within:shadow-level-2 sm:p-6"
      }
    >
      <div className={isHero ? "flex min-h-44 min-w-0 flex-col p-4" : ""}>
        {isHero && languageHint && <p id={promptLanguageHintId} className="mb-2 break-words text-sm text-muted">{languageHint}</p>}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={busy}
          aria-label={languageHint ? undefined : targetPlaceholder}
          aria-labelledby={languageHint ? promptLanguageHintId : undefined}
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
        <footer tabIndex={0} aria-label={t("landing.tryExample")} className="flex min-w-0 flex-nowrap items-center gap-2 overflow-x-auto border-t border-hairline px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:px-5">
          {examples?.length ? <span className="mr-1 shrink-0 text-sm font-medium text-muted">{t("landing.tryExample")}</span> : null}
          {examples?.map((example) => (
            <button
              key={example.value}
              type="button"
              onClick={() => onChange(example.value)}
              disabled={busy}
              className="relative inline-flex min-h-11 sm:min-h-0 sm:h-9 shrink-0 items-center rounded-full border border-hairline bg-surface px-3.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-rail hover:bg-canvas disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron before:absolute before:-inset-y-1 sm:before:-inset-y-1 before:inset-x-0 before:content-['']"
            >
              {example.label}
            </button>
          ))}
          <div className="shrink-0 sm:ml-auto">
            <PassengerSelector count={count} onCountChange={changePassengers} disabled={busy} />
          </div>
        </footer>
      )}
    </section>
  );
}
