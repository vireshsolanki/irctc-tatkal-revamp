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
  onAction,
  onSecondary,
}: {
  kind: BookingOutcomeKind;
  position?: number;
  message?: string;
  onAction: () => void;
  onSecondary?: () => void;
}) {
  const tone = kind === "success" ? "bg-clear/10 text-clear" : kind === "waitlisted" ? "bg-caution/10 text-caution" : "bg-held/10 text-held";
  const glyph = kind === "success" ? "✓" : kind === "waitlisted" ? "WL" : "!";
  const title = kind === "success" ? "Booking request received" : kind === "waitlisted" ? "You're on the waitlist" : "Booking could not be completed";
  const body = kind === "success"
    ? "Your confirmation is ready. Keep this PNR handy for the journey."
    : kind === "waitlisted"
      ? "Berths were not free for this Tatkal window. Your request is queued — track it for live position updates."
      : "The payment handoff did not finish. Your passengers and preferences are still saved.";
  const actionLabel = kind === "success" ? "View PNR →" : kind === "waitlisted" ? "Track waitlist →" : "Review booking";
  return (
    <div className="mx-auto flex max-w-2xl items-center px-5 py-6">
      <section className="w-full rounded-2xl bg-surface p-7 text-center shadow-[var(--shadow-surface)] sm:p-10" role={kind === "error" ? "alert" : "status"}>
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl font-extrabold ${tone}`} aria-hidden="true">{glyph}</div>
        <h1 className="mt-5 text-2xl font-extrabold">{title}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted">{kind === "error" && message ? message : body}</p>
        {kind === "waitlisted" && position !== undefined && <p className="mt-4 text-lg font-bold tabular-nums">Position {position}</p>}
        <Button type="button" onClick={onAction} className="mt-7">{actionLabel}</Button>
        {kind === "waitlisted" && onSecondary && <button type="button" onClick={onSecondary} className="mt-4 block w-full text-sm font-bold text-muted hover:underline">View PNR instead</button>}
      </section>
    </div>
  );
}
