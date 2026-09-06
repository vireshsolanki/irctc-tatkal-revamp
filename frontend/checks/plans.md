# Checks — `/` Plans home (v4)

The home screen is now the scheduled-plans hub. Two states: with plans (pre-seeded demo
plan present) and empty (setup card only). Observable statements — each verifiable from a
screenshot.

## v4 Rollout Checklist

- [x] AppHeader (clock, login, "Plan a journey" button)
- [x] Shared `max-w-[1280px]` left edge (content column `max-w-2xl`)
- [x] `SectionHeader` eyebrow + `text-h2` title
- [x] Surfaces on `rounded-card` / `shadow-level-1`
- [x] Motion via `lib/motion.ts` only
- [x] Suspense fallback is the skeleton shell with `data-ready="true"`
- [x] Cards stagger in

## Observable

1. Page root carries `data-ready="true"` in every branch (with-plans, empty, loading, error).
2. Navy (`bg-rail text-chrome`) header band with the "Platform **10**" wordmark (the "10" in
   board-yellow) and a server-synced clock (mono, tabular-nums — the Clock is one of the three
   mono homes).
3. With plans: at least one `PlanCard` shows the train name + number, class label, journey
   date, passenger count, and total fare (bold sans, `tabular-nums`, never mono).
4. Each PlanCard shows a **window countdown** ("opens in 20:00" / "opens Fri, 28 Aug 10:00
   IST") derived through `useServerClock` — never `Date.now()` directly — so it freezes under
   `?now=`.
5. Each PlanCard shows a **health badge** from the trains matrix: `AVL 39 · 99% likely`
   (clear tone) / `WL 4 · 78% likely` (caution tone). Semantic colour is always paired with
   the text label. Percentage is text-labelled, not colour-only.
6. When a plan's target day is `WL` or `confirmChance < 70`, the card shows a degraded hint
   line (e.g. "Filling — compare alternatives") in caution tone. When healthy, no alarm.
7. The primary action per card ("Open race" / tapping the card) navigates to
   `/race/[planId]`. Routine navigation is `bg-rail` — **saffron appears nowhere on this
   screen** (the race moment is on `/race`, not here).
8. A "New plan" affordance opens the `PlanSetup` card. Empty state renders the setup card
   directly with a "Create your Tatkal plan" heading and no plan list.
9. `PlanSetup`: pick train (rows show dep/arr/duration inline), class (chips show availability
   + confirmChance), date (7-day strip from the availability array — cells are the date
   navigation, none preselected as a filter), passengers (saved chips, pre-added), wallet
   readiness line. One primary "Schedule this plan" button (bg-rail).
10. No spinner anywhere — loading uses exact-layout skeletons. No dead controls. Touch targets
    ≥44px (`min-h-11`). Tokens only (no raw hex / px font sizes).
11. Reduced-motion: card entrance/stagger collapses to no motion; content identical.

## Component contracts (Wave-1 agents build against these exact signatures)

`PlanCard` (owner: Wave-1 A) — `src/components/PlanCard.tsx`
```ts
import type { BookingPlan } from "@/lib/plans";
interface PlanCardProps {
  plan: BookingPlan;
  train?: import("@/lib/contract").Train; // resolved from ["trains"]; undefined while loading
  nowEpoch: number;                       // from useServerClock (frozen-safe)
  onOpen: (planId: string) => void;       // navigate to /race/[planId]
}
```

`PlanSetup` (owner: Wave-1 A) — `src/components/PlanSetup.tsx` (+ `PlanSetupPickers.tsx` to
stay ≤150 lines)
```ts
interface PlanSetupProps {
  trains: import("@/lib/contract").Train[];
  nowEpoch: number;
  onCreate: (planId: string) => void;     // calls usePlansStore().createPlan then navigates
  onCancel?: () => void;                   // only shown when plans already exist
}
```

`PlanHealth` (owner: Wave-1 C, imported by PlanCard and RaceScreen) —
`src/components/PlanHealth.tsx`
```ts
interface PlanHealthProps {
  train?: import("@/lib/contract").Train;
  classCode: string;
  date: string;
  variant?: "badge" | "strip";  // badge = compact (PlanCard); strip = wide (race "before")
}
```
Renders the availability badge for (class, date): "AVL n · 99% likely" / "WL n · 78% likely".
`badge` is one pill; `strip` is a full-width row with an added degraded hint when
`state === "WL"` or `confirmChance < 70`. Text-labelled tones only. Renders a neutral
"Checking availability" skeleton pill when `train` is undefined.
