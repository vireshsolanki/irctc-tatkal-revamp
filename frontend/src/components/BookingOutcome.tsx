import Link from "next/link";
import { Button } from "./Button";

/**
 * Terminal outcome card for a booking attempt. Extracted from BookingForm so
 * the race screen can reuse the exact confirmed / waitlisted / error states.
 * Semantic tone is always paired with a text label (never colour alone).
 */
export type BookingOutcomeKind = "success" | "error" | "waitlisted";

export function BookingOutcome({
  kind,
  position,
  message,
  detail,
  onAction,
  onSecondary,
  actionHref,
}: {
  kind: BookingOutcomeKind;
  position?: number;
  message?: string;
  detail?: string;
  onAction?: () => void;
  onSecondary?: () => void;
  actionHref?: string;
}) {
  const tone =
    kind === "success"
      ? "bg-clear/10 text-clear"
      : kind === "waitlisted"
        ? "bg-caution/10 text-caution"
        : "bg-held/10 text-held";
  const glyph = kind === "success" ? "✓" : kind === "waitlisted" ? "WL" : "!";
  const title =
    kind === "success"
      ? "Booking confirmed"
      : kind === "waitlisted"
        ? "You're on the waitlist"
        : "Booking could not be completed";
  const body =
    kind === "success"
      ? "Your berth is locked in. Keep the PNR — it is your reservation reference for the journey."
      : kind === "waitlisted"
        ? "Berths were not free for this Tatkal window. Your request is queued — track it for live position updates."
        : "The payment handoff did not finish. Your passengers and preferences are still saved.";
  const actionLabel = kind === "success" ? "View PNR →" : kind === "waitlisted" ? "Track waitlist →" : "Review booking";

  return (
    <div className="mx-auto flex max-w-2xl items-center py-6">
      <section
        className="w-full rounded-card border border-hairline bg-surface p-7 text-center shadow-level-1 sm:p-10"
        role={kind === "error" ? "alert" : "status"}
      >
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl font-extrabold ${tone}`}
          aria-hidden="true"
        >
          {glyph}
        </div>
        <h2 className="mt-5 text-2xl font-bold tracking-tight text-ink">{title}</h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted">
          {kind === "error" && message ? message : body}
        </p>
        {detail && (
          <p className="mt-4 font-mono text-sm tabular-nums text-ink">{detail}</p>
        )}
        {kind === "waitlisted" && position !== undefined && (
          <p className="mt-4 text-lg font-bold tabular-nums text-ink">Position {position}</p>
        )}
        {actionHref ? (
          <Link
            href={actionHref}
            onClick={onAction}
            className="mt-7 inline-flex min-h-11 items-center justify-center rounded-control bg-rail px-5 py-3 text-sm font-bold text-chrome shadow-level-1 transition-[background-color,box-shadow,transform] duration-150 ease-out-quint hover:bg-rail-control hover:shadow-level-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron"
          >
            {actionLabel}
          </Link>
        ) : (
          <Button type="button" onClick={onAction} className="mt-7">
            {actionLabel}
          </Button>
        )}
        {kind === "waitlisted" && onSecondary && (
          <button
            type="button"
            onClick={onSecondary}
            className="mt-4 block w-full rounded-control py-1 text-sm font-bold text-muted hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron"
          >
            View PNR instead
          </button>
        )}
      </section>
    </div>
  );
}

