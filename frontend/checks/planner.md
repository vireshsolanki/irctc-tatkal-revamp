# Planner Screen Checklist

Checklist for Platform 10 planner screen (v4 rollout).

- [ ] AppHeader with back link, subtitle, language pill, clock, login
- [ ] Page is viewport-height (`h-[100dvh] min-h-0`), only the thread scrolls, composer pinned
- [ ] Auto-follow only when at bottom (96 px threshold)
- [ ] Jump to latest pill appears when scrolled up and works
- [ ] Mobile "Your plan" bar + sheet (Esc, backdrop, focus return, body scroll lock)
- [ ] Suspense fallback shows header + user bubble + thinking card + composer (`PlannerShellFallback`)
- [ ] First real render matches the fallback pixel for pixel
- [ ] Landing prompt box shows the sending state during session POST
- [ ] Messages, cards, and quick replies enter with motion (`messageEnter`, `cardEnter`), nothing re-animates during streaming
- [ ] Reduced motion: no entrance, no smooth scroll, sheet appears instantly
- [ ] TrainCard timetable row with codes and +1 marker, class chips `rounded-control`, primary/backup pills, Book Tatkal pill button
- [ ] PlanPanel swap animates on primary change (`fadeSlideX`)
- [ ] Save & arm is the only saffron action
- [ ] Assistant header row: sparkle icon, bold Platform 10 AI, role subtitle, online dot
- [ ] "Today" pill divider rendered at top of chat thread
- [ ] Kolkata HH:mm timestamps on user (bottom-right) and assistant (bottom-left) messages
- [ ] Thinking card with searching, thinking, found, asking, and not_found phases
- [ ] 7-dot progress track with train glyph on thinking card
- [ ] Collapsible "What I checked" tool checklist inside thinking card
- [ ] Date chip locked to tomorrow in every state
- [ ] Missing chips amber and question visible in needs-slot (class chip optional, card.anyClass)
- [ ] Other-day shows the note and still tomorrow
- [ ] Runs-on letters (M T W T F S S) with active days in ink and inactive muted
- [ ] Class chip row with selection outline and onPickClass callback
- [ ] "View route & stops" expander with intermediate stop schedule and +1 day offsets
- [ ] Compact honesty extras (ReliabilityBadges, DemandBar, seat count notes)
- [ ] Full-width navy "Book Tatkal" primary button and quiet "Backup" button
- [ ] "Show {n} more trains" local expansion for trains beyond primary and backup
- [ ] Partial-failure shows one failed checklist line
- [ ] Not-found shows the honest block
- [ ] 429 and 503 error banners rendered with countdown / quick mode link
- [ ] Saved shows the race screen link
- [ ] Plan panel sticky on desktop, collapsible on phone
- [ ] Keyboard order composer → quick replies → cards
- [ ] Minimum 44 px touch and click targets
- [ ] No emojis used across components
- [ ] No spinners used across components

