# Search checks

- The page has a dark Platform 10 chrome header and a light content canvas.
- The header Sign in control opens an accessible Platform 10 dialog with labeled credentials, password visibility control, audio-verification option, and keyboard/backdrop dismissal.
- From, To, journey date, quota, and an All Classes selector are visible as labeled fields.
- The All Classes selector includes the 13 supplied IRCTC classes, and the three travel options are visible and unchecked by default.
- Saved-route chips are visible and selecting one fills From and To.
- Search trains is a prominent navy button with a 44px touch target.
- Submitting a complete form navigates to `/trains` with from, to, date, and quota URL params, retaining selected class and travel options.
- Empty required fields prevent submission and keep the user on the search page.
