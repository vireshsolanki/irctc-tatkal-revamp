# File map

- `app/`: App Router pages and mock route handlers — now centers on `/` (Plans
  home) and `/race/[planId]` (v2).
- `components/`: small visual primitives only.
- `fixtures/trains.ts`: deterministic illustrative rail data.
- `lib/contract.ts`: frontend API contract.
- `lib/window.ts`: shared Tatkal-window + countdown helpers.
- `lib/plans.ts`: scheduled-plans store.
- `lib/rank.ts`: pure next-best-option ranker.
- `NOTES.md`: bounded-loop build notes and blocked checks.
