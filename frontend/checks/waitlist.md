# Waitlist checks

- Positions are 1-based and dense (1, 2, 3 … no gaps) and render bold sans with tabular figures — never mono.
- Status chips carry a text label, never color alone: Waitlisted uses the held tone (bg-held/10 text-held), Pending payment uses the caution tone (bg-caution/10 text-caution), Chart frozen uses the muted tone (bg-canvas text-muted).
- A WL PNR, where present, renders in font-mono — one of the app's three permitted mono homes.
- The header identifies the train, its class, and the journey date together.
- Freshness reads "live · Ns ago" and is computed from the response's generatedAt.
- The empty state explains that no one is waiting and seats may still be open, with an action back to /trains.
- Loading uses exact-layout skeleton rows inside the same joined list container — never a circular spinner.
- An error state shows the thrown envelope message with a retry action.
- Every terminal branch (loading, error, empty, loaded) renders data-ready="true" on the main element.
- Interactive controls (back button, retry, empty-state action) keep a minimum 44px touch target.
