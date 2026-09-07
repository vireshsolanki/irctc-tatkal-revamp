# Planner Screen Checklist

Checklist for Platform 10 planner screen (v4 rollout).

- [x] AppHeader with back link, subtitle, language pill, clock, login
- [x] Page is viewport-height (`h-[100dvh] min-h-0`), only the thread scrolls, composer pinned
- [x] Auto-follow only when at bottom (96 px threshold)
- [ ] Jump to latest pill appears when scrolled up and works
- [ ] Mobile "Your plan" bar + sheet (Esc, backdrop, focus return, body scroll lock)
- [x] Suspense fallback shows header + user bubble + thinking card + composer (`PlannerShellFallback`)
- [ ] First real render matches the fallback pixel for pixel
- [ ] Landing prompt box shows the sending state during session POST
- [x] Messages, cards, and quick replies enter with motion (`messageEnter`, `cardEnter`), nothing re-animates during streaming
- [ ] Reduced motion: no entrance, no smooth scroll, sheet appears instantly
- [x] TrainCard timetable row with codes and +1 marker, class chips `rounded-control`, primary/backup pills, Book Tatkal pill button
- [x] PlanPanel swap animates on primary change (`fadeSlideX`)
- [x] Save & arm is the only saffron action
- [x] Assistant header row: sparkle icon, bold Platform 10 AI, role subtitle, online dot
- [x] "Today" pill divider rendered at top of chat thread
- [x] Kolkata HH:mm timestamps on user (bottom-right) and assistant (bottom-left) messages
- [x] Thinking card with searching, thinking, found, asking, and not_found phases
- [x] 7-dot progress track with train glyph on thinking card
- [x] Collapsible "What I checked" tool checklist inside thinking card
- [x] Date chip locked to tomorrow in every state
- [x] Missing chips amber and question visible in needs-slot (class chip optional, card.anyClass)
- [x] Other-day shows the note and still tomorrow
- [x] Runs-on letters (M T W T F S S) with active days in ink and inactive muted
- [x] Class chip row with selection outline and onPickClass callback
- [x] "View route & stops" expander with intermediate stop schedule and +1 day offsets
- [x] Compact honesty extras (ReliabilityBadges, DemandBar, seat count notes)
- [x] Full-width navy "Book Tatkal" primary button and quiet "Backup" button
- [x] "Show {n} more trains" local expansion for trains beyond primary and backup
- [x] Partial-failure shows one failed checklist line
- [x] Not-found shows the honest block
- [x] 429 and 503 error banners rendered with countdown / quick mode link
- [x] Saved shows the race screen link
- [x] Plan panel sticky on desktop, collapsible on phone
- [ ] Keyboard order composer → quick replies → cards
- [x] Minimum 44 px touch and click targets
- [x] No emojis used across components
- [x] No spinners used across components
- [ ] 2+ passengers: every train card shows "N seats needed" first in its pill row

