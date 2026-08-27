# Race Ops Dashboard checks

- The berth calendar renders one row per berth, grouped under a coach label row, and one column per leg using the station-pair labels from `legs`.
- Occupied leg cells are filled with the rail token (`bg-rail`) on a canvas background (`bg-canvas`) — no second accent color appears anywhere on the screen.
- Big numbers (requests, tickets sold, Jain index) are bold warm sans with `tabular-nums`, never monospace.
- The invariant and reconciliation states render as chips with a text label, never color alone: an ok state uses the clear tone, a violation uses the held tone.
- The freshness label reads "live · Ns ago", derived from the dashboard payload's `generatedAt`.
- The loading state renders exact-layout skeleton blocks in place of the header, shard row, metrics board, and berth calendar — no circular spinner.
- The error state surfaces the envelope's message with a retry button that refetches the failed query.
- Both terminal branches (loaded, error) render `data-ready="true"`.
- Interactive controls — shard chips and the retry button — keep a minimum 44px touch target.
- Shard selector chips write `?train=&class=&date=` to the URL via `router.replace`, and the active shard's chip shows the selected (navy) state.
- The ledger list shows PNRs in `font-mono` (one of the three permitted mono homes) and amounts formatted with `toLocaleString("en-IN")`.
- The berth calendar shows a caption reading "N berths · M legs · illustrative" and a text legend ("filled = booked leg") so color is never the only signal.
