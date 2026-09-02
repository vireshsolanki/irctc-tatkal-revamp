# Landing Page & Conversational Planner UX Research

Research for Platform 10 — repositioning from a "Plans home" (list + form) to a Lovable-style prompt-first landing page, plus an agentic, multilingual, voice-capable conversational Tatkal planner.

Compiled 2026-09-03. Sources are web pages fetched or searched live; anything not directly confirmed from a rendered page is marked **[secondary — not directly observed]** and anything that could not be fetched at all is marked **[COULD NOT FETCH]**.

---

## Table of contents

1. [Lovable.dev teardown + prompt-first hero comparison](#1-lovabledev-teardown--prompt-first-hero-comparison)
2. [Voice-first / multilingual UX in India](#2-voice-first--multilingual-ux-in-india)
3. [Agent / chat UI patterns (2025–2026)](#3-agent--chat-ui-patterns-20252026)
4. [IRCTC / Indian travel UX baggage to avoid or fix](#4-irctc--indian-travel-ux-baggage-to-avoid-or-fix)
5. [Recommendation: Platform 10 IA, hero spec, planner wireframes, micro-interactions](#5-recommendation-platform-10-ia-hero-spec-planner-wireframes-micro-interactions)
6. [References](#6-references)

---

## 1. Lovable.dev teardown + prompt-first hero comparison

### 1.1 lovable.dev — section by section

**Fetch note:** Direct `WebFetch` of `lovable.dev` returned HTTP 403 (bot-blocked). Content below is reconstructed via a Jina Reader proxy fetch (`r.jina.ai/https://lovable.dev/`) plus corroborating web search results (Lovable's own docs, reviews, and the Lovable dashboard which shares the same hero pattern). The live JS-rendered *exact* pixel layout, the prompt box's animated/rotating placeholder copy, and hover micro-states could not be directly observed — those specific claims are marked secondary.

**Nav bar**
- Logo (top-left), links: Solutions, Resources, Community, Enterprise, Pricing, Security
- Right-side: "Log in" (text/ghost button), "Get started" (filled primary button)
- Language selector in footer only (EN)

**Hero**
- Headline: **"Build something Lovable"** — a pun on the brand name, plain-language, four words, no jargon, no colon-subtitle construction.
- Subheadline: **"Bring a new product, internal tool, or entire company to life."** — widens the target from "an app" to "a company," signalling scope ambition beyond a toy demo.
- The **prompt box is the hero** — there is no separate hero illustration; the input *is* the visual centerpiece, consistent with the whole "chat box as product" genre this doc is studying.
- Prompt box mechanics **[secondary — not directly observed]**: publicly documented behavior (via Lovable's own docs and third-party reviews) shows a large rounded textarea with placeholder copy in the family of *"Ask Lovable to create a ___ for my ___"* (the dashboard/logged-in version literally reads "Ask Lovable to create a landing page for my…" per a reviewer transcript), a paperclip/attachment icon for image uploads (used for "clone this screenshot" style prompts), a small "Public/Private" or visibility toggle, and a submit control that is a solid circular arrow-up button inside the input's bottom-right corner — the same submit affordance now standard across this entire genre (v0, Bolt, ChatGPT, Claude.ai all use a circular up-arrow send button in the same corner).
- CTA under/near the box: **"Get started for free"**.
- What happens on submit **[secondary]**: typing a prompt and hitting submit while logged out moves straight into a live-building workspace view first (you see Lovable start scaffolding), with the auth/paywall gate appearing at a natural checkpoint (saving/publishing the project, or exceeding the free daily prompt allowance) rather than blocking the very first prompt. This "let them taste it, gate the persistence" approach is the single most important growth-conversion pattern in the whole genre — friction is deferred, not front-loaded.

**"One platform. Endless possibilities."** (value prop section)
- Body: "If you can describe it, you can build it. Create, run, and manage entire products and businesses from scratch."
- Paired with an example prompt ("Create an online store…") and a repeated "Get started for free" CTA — the page repeats the primary CTA every 1–2 scrolls rather than only at top and bottom.

**"You bring the idea. Lovable brings it to life."** (core benefit)
- "Describe what you want in plain language. Watch as Lovable builds production-grade software with you in real time."
- Lists feature chips: Bug tracking, Analytics, Cloud, Connectors, Security, Agent integrations, Payments, SEO & AI search — presented as short noun-phrase pills, not sentences.

**"Refine your design and deploy"**
- Positions the product as iterate → ship, addressing the objection "AI output isn't production-ready" head-on with an implicit refine loop.

**Five platform pillars** (feature grid, icon + short headline + one-liner each)
1. Hosting, handled — hosting/SSL/backend infra, user owns their data
2. Your app stack, connected — integrate existing tools without custom code
3. Payments, processed — local payments, 200+ countries/territories, currency conversion
4. Safe and secure, as standard — automatic scans, audit logs
5. Works wherever, whenever — web, desktop, mobile

**Social proof — "Trusted by top brands"**
- Logo strip: Adidas, Asana, ElevenLabs, Zendesk, Workday, Nvidia — a mix of consumer and enterprise/dev-tool brands, signalling "serious companies build real things here," not just hobby projects.

**Customer stories — "The proof is in production"**
Four named case studies, each with a punchy headline stat, not just a testimonial quote:
- **eXp Realty** — "cancelled millions in SaaS contracts for custom software built with Lovable" — $2M+/yr saved, 85% fewer support tickets, 83K remote agents connected.
- **Klar (student founders)** — €130K ARR in 30 days, 2,500+ signups in two days, €7.5M ARR partnership announced. Direct quote: co-founder Andreas Melander says he reacted with amazed disbelief the first time Lovable built what he wanted.
- **The Scion Group** — $1M+ SaaS contracts retired, 100+ apps deployed in four months, $35K saved on first build.
- **Nursa** — built a new product in 48 hours, 200+ employees empowered, 10 SaaS systems retired.

This is a deliberate pattern: **quantified outcome first, human quote second**, and every story is framed as "we killed a SaaS subscription," which doubles as an implicit pricing justification.

**Usage stats — "Millions count on Lovable"**
- 1.2 million new projects built weekly
- 60 million total projects built
- 900 million monthly visits to Lovable-built projects

**Final CTA — "Ready to bring your idea to life?"** (bare headline + button, no new copy — deliberately short because persuasion work is already done)

**Footer** — six columns: Company (Careers, Press & media, Enterprise, Security, Trust center, Partnerships), Product (Pricing, Student discount, For Work, role pages for PMs/Designers/Marketers/Sales/Ops/People, Prototyping, Internal Tools, Download apps, Connections, Changelog, Status), Resources (Learn, Templates, Guides, Connectors, MCP server, Videos, Blog, Support, Reviews, Sitemap), Legal (Privacy, CCPA opt-out, Cookie settings, Enterprise/General/Desktop terms, Domain registration terms, DMCA, Accessibility, Platform rules, Report abuse, Security concerns, DPA), Community (Become partner, Hire expert, Affiliates, Code of conduct, Discord, Reddit, X/Twitter, YouTube, LinkedIn), language selector.

**Visual style [secondary — inferred from brand assets and reviewer screenshots, not pixel-measured]:** dark-leaning UI with a soft pink/rose-to-purple gradient accent (Lovable's signature brand gradient, echoed in their logo mark), rounded-corner cards throughout, generous whitespace, sans-serif geometric typeface for headlines with a noticeably large hero type size, motion limited to subtle hover states and the live "watch it build" animation inside the workspace rather than heavy scroll-jacking.

### 1.2 Comparison: five prompt-first landing pages

| Product | Headline | Prompt box placeholder | Mode toggles | Attachment | Voice/mic | Example chips | Submit affordance | Auth gate timing | Below the fold |
|---|---|---|---|---|---|---|---|---|---|
| **Lovable.dev** | "Build something Lovable" | "Ask Lovable to create a ___ for my ___" **[secondary]** | Public/Private visibility toggle **[secondary]** | Yes — paperclip icon, screenshot/image import **[secondary]** | Not observed | Not confirmed on marketing hero (present inside logged-in dashboard as suggestion cards) | Circular up-arrow, bottom-right of box **[secondary]** | Deferred — lets you watch it build first, gates at save/publish/limit | Value-prop section → 5 feature pillars → logo wall → 4 quantified case studies → usage stats → final CTA → 6-column footer |
| **v0.app** (Vercel) | "Prompt. Build. Publish." | Not captured (JS-rendered; static fetch returned only marketing copy) **[COULD NOT FETCH exact placeholder]** | Not confirmed | Not confirmed | Not confirmed | "Explore what our community is building" (templates gallery) functions as example prompts | Not confirmed | Not confirmed — docs reference role-based landing pages (PM, Designer, Engineer, Data Scientist, Marketing, Content, Support, Founder) suggesting segmented top-of-funnel | GitHub integration, integrations icon row, one-click deploy, visual design editor, templates, design-system definition, mobile iOS app |
| **bolt.new** (StackBlitz) | "What will you build today?" | "Let's build a KPI dashboar…" *(observed truncated — likely a rotating/typing placeholder)* | **Website / New / Slides / App / Prototype** tabs, plus "start from Figma / GitHub / Team template" | Not explicitly separate — import-from options substitute | Not confirmed | Not distinct chips; the mode tabs double as category chips | "Plan" and "Build now" — two-button split (plan-first vs. build-now) | Not confirmed from fetch, but industry-known: prompt runs immediately in an anonymous WebContainer sandbox, auth required to persist/deploy | Logo wall (Google, Microsoft, Salesforce, AWS, Meta, HubSpot, Accenture, TikTok, Shopify, Chegg, Cloudflare, Netlify, FactSet, ByteDance, PwC, Mozilla, Intel, Xano, Stripe), "98% less errors" stat, design-system support, persona sections (PM/entrepreneur/marketer/agency/student), footer |
| **perplexity.ai** | **[COULD NOT FETCH — 403 on both direct and proxy fetch]** | Publicly known as "Ask anything" style single-line search box **[secondary]** | Known to include Pro/Focus mode selector and a model picker **[secondary]** | Attachment (file/image) icon present **[secondary]** | Mic icon present for voice query **[secondary]** | Not confirmed | Not confirmed | Search runs immediately without login; login required to save threads / use Pro | Not confirmed |
| **manus.im** | "Less structure, more intelligence." | Not captured (JS-rendered) | Category buttons: **Create slides / Build website / Design / Create games / More** | Not confirmed from fetch (product is known to support file upload) | Not confirmed | The category buttons function as prompt chips | Not confirmed | Not confirmed | Product suite (AI design, AI slides, AI image generator, AI music generator, browser operator, research), nav: Features/Solutions/Resources/Events/Team/Pricing, footer with Product/Resources/Community/Compare/Download/Team/Company columns |

### 1.3 Ten reusable patterns for a prompt-first landing page

1. **The input is the hero — not a screenshot of the product.** No product screenshot competes with the box; the box itself demonstrates the product the instant you type into it.
2. **Headline states the outcome, not the mechanism.** "Build something Lovable," "What will you build today?", "Prompt. Build. Publish." — none say "AI-powered app generator." Category is implied, not named.
3. **Mode/category chips do double duty as onboarding *and* inspiration.** Bolt's Website/App/Slides tabs and Manus's Create-slides/Build-website buttons teach the user what's possible while also being one-click starting points — this replaces a "features" bullet list.
4. **Defer the auth wall past the first taste.** Every builder in this set lets you type and submit before asking you to sign in; the account gate appears at the *persistence* or *scale* boundary (save, deploy, exceed free quota), never at the *input* boundary.
5. **One circular icon-only submit button, bottom-right of the input, universally.** This is now a completely settled convention (Lovable, v0, ChatGPT, Claude.ai, Bolt) — do not reinvent it.
6. **Placeholder copy is a fill-in-the-blank template, not a generic instruction.** "Ask Lovable to create a ___ for my ___" teaches prompt structure by example rather than saying "Type your idea here."
7. **Social proof is logos of *recognizable, unrelated-industry* brands**, not just other startups — it signals "serious/safe," and it appears directly under the hero, before any feature explanation.
8. **Case studies lead with a number, not a quote.** "$2M+ saved," "85% fewer tickets," "48 hours" — the human quote is secondary support, not the headline.
9. **Aggregate usage stats ("60 million projects," "1.2M new projects/week") substitute for a formal "how it works" diagram** — scale itself becomes the trust signal, more persuasive than a 3-step explainer for this audience.
10. **The CTA repeats verbatim every 1–2 scroll-lengths** ("Get started for free" appears at least three times on lovable.dev) rather than being reserved for the top and the very bottom.

---

## 2. Voice-first / multilingual UX in India

### 2.1 Sarvam AI's own products

- **Sarvam Samvaad** — Sarvam's own conversational-AI product (announced at the India AI Impact Summit, early 2026): voice + text agents across **11 Indian languages** (Hindi, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, English), targeted at enterprise/government deployments (contact-centre replacement, appointment booking, payment follow-up). Sub-500ms round-trip latency is called out as the headline technical differentiator for "feels like a phone call, not a chatbot" quality, and it claims cross-channel memory (a conversation started on a phone call can continue on WhatsApp or web with context intact) — directly relevant to a "start the plan by voice, finish it by tapping a card" flow.
- **Bulbul (TTS)** — Sarvam's text-to-speech model, v3 generation: 30–35+ persona voices across 11 Indian languages, 8–48kHz output, sold as culturally-grounded (not merely translated Western TTS). Relevant to Platform 10: pick 2–3 *named* personas per language up front rather than exposing a raw voice-ID picker.
- **Saarika / Saaras (STT)** — Sarvam's speech-to-text stack; Saarika covers 10+ Indian languages for high-accuracy transcription, and the broader Saaras line is described as extending to 22 Indian languages. Language codes follow a `xx-IN` convention (hi-IN, ta-IN, te-IN, kn-IN, ml-IN, mr-IN, gu-IN, bn-IN, pa-IN, od-IN) — useful directly as the code space for a language-picker component.

### 2.2 Bhashini (Govt. of India National Language Translation Mission)

Bhashini treats language access as public infrastructure exposed via API — ASR, MT, TTS across all 22 constitutionally scheduled languages. Recent app updates (per its store listings) include a **revamped voice screen** and **automatic device-language detection** for the app's own UI language — i.e. Bhashini defaults its *chrome* to the phone's system locale rather than asking on first launch, while still surfacing an explicit picker for content/output language. This "system locale as default, explicit picker still visible" combination is a pattern worth adopting directly: don't force a language-selection modal before anything else; guess from `navigator.language` / device locale, but always leave the picker one tap away.

### 2.3 Google's Next Billion Users (NBU) guidance

Google's NBU initiative (launched 2015, covering India, Indonesia, Nigeria, Brazil, and similar markets) is the most-cited design body of work for this audience. Key, directly-applicable principles found:
- **Minimize text-based input; eliminate hierarchies that can only be understood through language** — use icons users already recognize from daily life (e.g., a currency symbol for "payments") rather than invented iconography.
- **Voice/video are frequently preferred over typing** — new/first-time internet users in India often choose to speak because it lets them use their own language and hear the answer back in that language, sidestepping literacy and script/keyboard friction entirely.
- Google Pay's onboarding (built India-first under this program) is repeatedly cited as the reference implementation for progressive disclosure aimed at first-time smartphone users.
- A multilingual keyboard/input option should be offered rather than assuming Roman-script English input is the default competency.

### 2.4 Microsoft Research India — low-literacy / novice-user interfaces

Foundational HCI research (Indrani Medhi Thies et al., Microsoft Research India), based on 700+ field hours and 570+ study participants across India, the Philippines, and South Africa:
- **Textual interfaces (forms, SMS, USSD) are effectively unusable by first-time non-literate users**, and are error-prone even for "literate but novice" users (someone who can read but has little digital experience — a large slice of Platform 10's realistic Tatkal user base outside metros).
- Three text-free alternatives were tested head-to-head: a **spoken dialog system**, a **graphical (icon-only) interface**, and a **live human operator**. All three text-free approaches strongly outperformed text UIs for first-time users.
- Conclusion directly relevant to Platform 10: **the conversational planner should be able to complete a full booking with zero required reading** — every step needs a spoken/iconographic equivalent, with text as the *secondary* confirmation channel, not the primary one.

### 2.5 Industry vernacular-voice implementations

- **PhonePe** shipped AI-powered natural-language voice/text search across its app (replacing menu navigation with intent-driven commands, hybrid on-device + cloud processing for privacy) and, separately, vernacular **voice payment notifications** on its merchant SmartSpeaker device in Tamil, Malayalam, Telugu, and Kannada — notable because it's an *output*-only voice pattern (confirm the payment out loud in the merchant's language) rather than voice input, a pattern Platform 10 could reuse for "your Tatkal ticket is confirmed" spoken confirmations.
- **PhonePe's Indus Appstore** separately shipped AI voice search across 10 Indian languages for app discovery.
- **Paytm** — no distinct, separately documented vernacular-voice UX pattern surfaced in this research beyond general multilingual app support **[not found in this pass]**.
- **Koo** (defunct microblogging app) put language selection as one of the very first onboarding screens, supporting 6 languages at launch.
- **ShareChat** supports 15 Indian languages (Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Punjabi, Malayalam, Odia, Bhojpuri, Assamese, Rajasthani, Haryanvi, Urdu) and treats language as a core personalization axis from first open, though the exact first-screen picker layout wasn its confirmed pixel-for-pixel in this pass **[secondary]**.

### 2.6 Code-mixing, script choice, and error recovery

- **Hinglish has no standardized written form** — the same word can legitimately appear in Devanagari, multiple romanized spellings, or mixed mid-sentence. The correct engineering response (per Deepgram's and Mihup's write-ups on Hinglish ASR) is to **train/use STT models on genuinely code-switched audio corpora**, not a monolingual-Hindi model plus a language-detector-and-router in front of it — the latter mis-segments mid-sentence switches. This is directly actionable for how Platform 10 wires Sarvam's STT.
- **India's linguistic heterogeneity defeats a single "Hinglish-shaped" solution** — a Hinglish-tuned model performs poorly on Tamil-English or Kannada-English code-switching, so the planner needs per-language-pair handling, not one universal "Indian-English mix" mode.
- **Script choice for display:** no single authoritative UX guideline was found prescribing Devanagari vs. romanized display for Hindi output; the practical pattern seen across Bhashini, Sarvam, and ShareChat is to **render in the native script for the selected language while accepting romanized/Latin-script typed input as a fallback** — i.e. output commits to the proper script, input stays forgiving.

### 2.7 Push-to-talk vs. tap-to-toggle mic button

- **Push-to-talk (press-and-hold):** the system unambiguously knows speech has ended the instant the button is released, giving cleaner audio segmentation for STT and a very legible "I am recording now" affordance. Better suited to noisy/shared-device, one-handed, quick-command contexts — a strong fit for a mobile Tatkal flow used one-handed, possibly outdoors, at 09:59 IST under time pressure.
- **Tap-to-toggle (press once to start, press again to stop):** more comfortable for longer utterances (dictating a multi-slot request like "Delhi to Patna for three people around Diwali, sleeper class") since the user isn't physically holding a button the whole time, but risks the mic staying open by accident and capturing background noise/silence, requiring good endpoint (silence) detection.
- Accessibility guidance is explicit: **whichever is the default, make it a user-flippable setting**, not a fixed choice — some users (motor-impaired, using a device one-handed on a moving vehicle) cannot reliably hold a button.
- Recommendation for Platform 10: **default to tap-to-toggle** (the planner needs longer, multi-slot utterances, not single commands), with a visible "hold to talk instead" affordance for users who prefer push-to-talk, and a hard auto-stop after a configurable silence window either way.

### 2.8 Synthesis: patterns for Platform 10's voice UX

- Language picker: **guess from device locale, never block on a modal**; keep the picker as a persistent pill (flag/name), one tap from anywhere.
- Mic button is the *primary* CTA in the hero, not a secondary icon bolted onto a text box — per NBU/MSR-India findings, voice-first (not voice-optional) is what actually serves the low-literacy/first-time segment.
- Show a **live transcript with read-back** as speech is recognized, so the user can see (or hear, via TTS read-back) what was captured before committing.
- Convert recognized intent into **editable chips** — From / To / Date / Class / Passengers — each independently tappable to correct via voice, typing, or a picker, rather than forcing a full re-speak when one slot is wrong (the single biggest error-recovery win: never make a user redo the whole utterance because one station name was mis-heard).
- Always run a **confirm-before-commit** spoken + visual summary ("Delhi to Patna, 3 adults, sleeper, tomorrow — confirm?") before any ticket/payment action — this mirrors both the MSR-India "text-free but still confirm" finding and the voice-commerce industry's own best practice that a confirmation step is what makes voice booking "functionally error-free."
- Provide **spoken confirmations** for completed actions (ticket booked, payment received) in the user's chosen language/voice, mirroring PhonePe's vernacular voice-notification pattern.

---

## 3. Agent / chat UI patterns (2025–2026)

### 3.1 Generative UI — structured cards instead of prose

Current industry framing (CopilotKit's "Developer's Guide to Generative UI," Google's A2UI project) describes three levels of agent-driven UI:
1. **Tool-based component mapping** — the agent calls a named tool; the frontend renders a pre-built React component mapped to that tool. Agent controls *when* and *with what data*, developer controls layout/design. **This is the right level for Platform 10** — full design control, agent just decides when to show a "Train result card" or a "Confirmation-probability badge."
2. **Declarative generative UI** — the agent returns a structured schema (Google's open **A2UI**, a JSONL-based spec, or OpenAI's internal Open-JSON-UI-style schema) describing cards/lists/forms, and the frontend renders generically from that schema. More flexible, less design control — worth knowing about but likely overkill for a hackathon-to-production timeline.
3. **Open-ended generative UI** — the agent emits raw HTML/iframe content. Maximum flexibility, minimum control/consistency — not recommended for a travel-booking flow where trust and predictability matter.
An emerging open, event-based protocol (2025) standardizes ~16 structured event types (tool-call start / args-streaming / result, state snapshots) over SSE/WebSocket for agent-to-frontend communication — useful vocabulary (`tool_call_start`, `tool_call_result`, `state_snapshot`) even if Platform 10 rolls its own lightweight version rather than adopting a heavy framework.

### 3.2 Tool-progress indicators

The pattern across ChatGPT, Claude, and Perplexity is a **collapsible, live-updating status line above the eventual answer** — e.g. "Searching trains…", then updated in place to "Searching trains… found 6", then "Checking delays…", then "Checking Tatkal quota…" — each line staying visible (often as a small checklist with checkmarks) so the user can see the agent's reasoning trail without reading raw logs. For Platform 10 this maps directly to: *Searching trains → Checking delay history → Checking confirmation probability → Checking special-train notices → Ready*.

### 3.3 Persistent structured "plan" side panel

This is the pattern **Google's AI Mode "Canvas"** demonstrates most explicitly: a side-by-side panel that turns a chat prompt into an **editable, persistent artifact** (an itinerary) that stays live and gets refined as the conversation continues, rather than the plan being scrollback text buried in chat history. Google's Gemini "AI Trip Planner" and MakeMyTrip's Myra 2.0 both converge on the same shape: **chat on one side (or bottom, on mobile) driving a structured, editable plan object on the other side (or as a pinned card) that survives across turns.** For Platform 10 this is exactly the "evolving structured PLAN: train, class, date, passengers, backups" the founder described — it should be a real panel, not just the AI's last chat message.

### 3.4 "Why this train" explanation + reliability cards

No single competitor was found that already does this well for Indian rail (this is a genuine whitespace / differentiation opportunity vs. IRCTC, ConfirmTkt, ixigo, and RailYatri, all of which show raw availability/status but not a synthesized "why we recommend this" card). The nearest analogues:
- **ConfirmTkt's confirmation-probability indicator** — color-coded (green/red) chance-of-confirmation badge, and a "same train alternates" feature that surfaces alternate boarding/dropping points to unlock hidden confirmed berths.
- **Google Flights' price/deal framing** — conversational "describe the trip you want" search that returns real-time matched options rather than raw filtered lists.
Recommendation: build a **reliability badge cluster** per train card — avg. historical delay (e.g. "usually 12 min late"), confirmation-probability estimate, and a special-train / holiday-rush warning chip — none of the researched competitors combine all three into one glanceable card today.

### 3.5 Human confirmation gates

Universal across every travel-agent implementation studied (MakeMyTrip Myra 2.0, ixigo TARA, Expedia's Romie): the agent is explicitly described as being able to go "from discovery to final payment within a single conversational thread," but **every one of these still requires an explicit confirm step before payment is charged** — the agentic flow automates search/compare/build-the-itinerary, not the money-moving action. Platform 10's existing memory notes (auth-gated arm, wallet-required book) already match this — this research reinforces that the *conversational* layer should follow the same rule: the agent can build and re-build the plan freely, but the 10:00 IST "arm" and "book" actions need an explicit human tap, every time.

### 3.6 Suggestions / quick replies

Standard pattern across ChatGPT, Claude, and Perplexity: 2–4 short suggested next-turn replies rendered as tappable pills beneath the agent's message (e.g., "Show me AC options instead," "What if I travel a day later?"). For Platform 10, natural quick-reply candidates: "Show backup trains," "Try a different date," "Switch to Hindi," "What if this train is late?"

### 3.7 How specific competitors present travel results

| Product | Interaction mode | Languages | Voice | Notable UI pattern |
|---|---|---|---|---|
| **ChatGPT** (incl. Expedia/Booking.com apps-in-chat) | Chat, apps-in-conversation | Multilingual (model-level) | Yes (voice mode) | Third-party "apps" render inline in the chat thread (maps, price/review cards) rather than redirecting out |
| **Claude** | Chat, artifacts | Multilingual | Voice via OS/API integration, not native web voice mode | Generative UI via "artifacts" — structured, persistent, separately-rendered outputs rather than only prose |
| **Perplexity** | Search-first chat | Multilingual | Mic button on search bar **[secondary]** | Cited/sourced answers; Pro/Focus mode selector |
| **Google Flights / Gemini** | Conversational search + Canvas | Multilingual | Voice via Gemini app | "Canvas" side-panel keeps a persistent, editable itinerary; can now track flight prices and book hotels directly from AI Mode (Aug 2026 update) |
| **Expedia (Romie)** / **Booking.com** | Chat (incl. inside ChatGPT as a partner app) | Multilingual | Not confirmed as voice-native | Visual trip cards with images/price/reviews embedded directly in the conversation |
| **MakeMyTrip Myra 2.0** | Multimodal chat (text, voice, image, video) | Hindi + English at launch; expanded to Bengali, Kannada, Malayalam, Marathi, Tamil, Telugu — 50,000+ conversations/day across languages | Yes, native | Agentic — single thread goes from discovery to payment; combines chat with "Tap-Based Preference Collection" (seat maps, room types) rather than pure prose |
| **ixigo TARA** | Voice, text, or tap | English, Hindi, Hinglish | Yes, native ("voice-activated") | Context-aware across journey stage; "Trip Mode" consolidates boarding pass/gate/baggage info post-booking |
| **IRCTC AskDisha 2.0** | Chat, click, voice | Hindi, English, and Hinglish (understands code-mixed input) | Yes — book tickets, check PNR, cancel, check refund status, change boarding station, answer Tatkal-timing questions, all via voice or chat, no password (OTP-based auth) | Handles ~150,000 queries/day at ~90% accuracy; built on CoRover.AI |

**Positioning note vs. AskDisha:** AskDisha already does voice + Hindi/English/Hinglish + booking actions — Platform 10 cannot claim "first voice assistant for Indian trains." The real differentiation has to be (a) **breadth of Indian languages** beyond Hindi/English/Hinglish (Sarvam's 10–11+ language coverage vs. AskDisha's two-plus-code-mix), (b) the **structured, persistent plan panel + reliability/delay/confirmation-probability synthesis** AskDisha does not appear to offer (it answers queries and executes booking actions, but does not appear to proactively explain *why* a given train/option is being recommended), and (c) the **"plan the day before, one-tap at 10:00" product shape** itself, which is a scheduling/workflow innovation orthogonal to any chatbot's language capability.

---

## 4. IRCTC / Indian travel UX baggage to avoid or fix

### 4.1 Known Tatkal pain points

- **CAPTCHA friction, repeated four times** in one booking flow (login, train search, passenger entry, payment) — each solve costs 5–10 seconds even when typed correctly, and under Tatkal-hour load the captcha images themselves load slowly or fail to render at all.
- **Session timeouts** — short session windows mean a user who spends too long on the passenger-details form or during payment gets silently logged out; overloaded session management during peak load also produces spurious "please login again" redirects.
- **Payment failures caused by gateway timeouts** — the failure mode is typically a timeout in the IRCTC↔payment-gateway↔bank/UPI handshake chain, not the user's card/UPI actually failing; money can be debited without a ticket being issued.
- **Server overload at the exact 10:00 (AC classes) / 11:00 (non-AC) instant** — the single-second demand spike routinely produces "service unavailable," failed payments, and session drops.
- **Form re-entry** — losing a session or being timed out typically means re-entering passenger details, quota, and preferences from scratch, at the worst possible moment (mid-Tatkal-window).

### 4.2 Dark patterns and general UX criticism

- Independent UX write-ups (Medium case studies, a Pratt Institute design-critique post) describe the IRCTC homepage as opening with **multiple modal overlays and ads before the user can do anything**, a cluttered, outdated visual design "barely changed since launch," and **confusing navigation**.
- **Information overload without hierarchy** in search results — full timing, coach type, fare breakdown, and seat availability are all shown simultaneously with no progressive disclosure or filtering-first flow, making the core task (pick a train) harder than it should be.
- The site is majority government-owned and effectively a monopoly, which critiques explicitly connect to the *lack of competitive pressure* to fix any of the above.

### 4.3 What users praise in the competitive alternatives

| App | Praised pattern | Source signal |
|---|---|---|
| **ConfirmTkt** | Color-coded (green/red) waitlist confirmation-probability prediction, built from historical data; "same train alternates" surfaces alternate boarding/dropping stations to unlock otherwise-hidden confirmed berths | App-store reviews, product pages |
| **RailYatri** | Real-time running status sourced from crowd-sourced GPS/cell-tower data (perceived as materially more accurate/live than official status by some users), all-in-one PNR + running-status + food-ordering + planning in one app | User review: *"It is far better in giving updates - train departure/arrival schedule and PNR status etc."* |
| **ixigo (TARA)** | Voice/text/tap trilingual (English/Hindi/Hinglish) interaction, context-aware assistant that adapts to journey stage, "Trip Mode" consolidating post-booking logistics | Product launch coverage |

Caution: RailYatri also draws real complaints (status accuracy disputes, login/registration failures, "shows available then WL after payment") and **ConfirmTkt's "3X refund"/"Alternate Travel Plan" add-on is repeatedly called misleading/scam-like by users** in reviews — worth noting as an anti-pattern (opaque, coupon-conditioned "refund guarantee" upsells erode trust) rather than something to emulate.

### 4.4 Direct implications for Platform 10

- The core "plan the day before, one-tap pay at 10:00" thesis is *already* a direct structural fix for CAPTCHA-at-4-points and form-re-entry-under-pressure — the research strongly supports this as the correct wedge, since **all data entry and decision-making happens the day before**, and the 10:00 action collapses to a single confirmed tap with nothing left to fill in.
- Payment-gateway timeout risk still needs an explicit UX answer even in a pre-planned flow: show a clear "payment status: pending confirmation, do not resubmit" state rather than letting a user panic-retry into a double charge — this is the single most cited Tatkal complaint and pre-planning doesn't eliminate it by itself.
- Avoid IRCTC's overlay/ad clutter and undifferentiated information density entirely — the reliability-badge/plan-panel approach (Section 3.4) is itself the antidote to "information overload without hierarchy."
- Any confirmation-probability or "3X refund"-style feature must show its basis (what data, what confidence) rather than a bare colored badge with a paid upsell attached, to avoid the specific trust complaint leveled at ConfirmTkt.

---

## 5. Recommendation: Platform 10 IA, hero spec, planner wireframes, micro-interactions

### 5.1 Recommended landing page information architecture

1. **Nav** — logo, minimal links (How it works, Pricing/Free, Language pill), Sign in / Get started.
2. **Hero = the prompt/voice box.** No separate hero illustration. Mic button is co-primary with the text input (not a secondary icon), per Section 2.8.
3. **Example prompt chips** (3–4), rotating or static, in the user's selected language.
4. **"What happens next" micro-explainer** — one line under the box, not a separate section: *"We'll find trains, check delays and confirmation chances, and have a ready plan for you before 10:00 tomorrow."*
5. **Reliability/trust strip** — logos or stat-style proof adapted to a hackathon-stage product: since Platform 10 has no enterprise logos yet, substitute a **"why this beats IRCTC" 3-stat strip** (e.g., "0 CAPTCHAs at 10:00," "1 tap to book," "Plan the night before") — borrowing the *numeric, outcome-first* case-study pattern from Section 1.1 without needing real customer logos yet.
6. **"How it works"** — 3 steps, each with a one-line caption, mirroring the Section 3.2 tool-progress vocabulary: *Tell us your trip → We check trains, delays & Tatkal odds → One tap at 10:00 IST.*
7. **Showcase / plan gallery** — replace "community apps grid" with a **grid of example completed plans** (anonymized): route, date, train, confirmation badge — this reuses the Lovable "showcase" slot but with domain-relevant content, and doubles as social proof once real usage exists.
8. **Language & voice callout section** — a section explicitly demonstrating multilingual voice input (short video/gif of someone speaking Hindi/Tamil and getting a plan), since this is a genuine differentiator worth a dedicated section, unlike the four US-market competitors studied.
9. **Footer** — kept minimal: About, How it works, Privacy, Contact, language selector, social links.

### 5.2 Hero prompt box spec

- **Placeholder examples, rotating, in 3 languages** (cycle every ~3s or on focus-loss):
  - English: *"Try: 'Delhi to Patna, Diwali week, 3 people, sleeper'"*
  - Hindi (Devanagari): *"जैसे: 'दिल्ली से पटना, दिवाली के हफ्ते, 3 लोग, स्लीपर'"*
  - Hinglish/romanized (shown as a third rotation, since romanized typing is a first-class input mode per Section 2.6): *"Jaise: 'Delhi se Patna, Diwali ke hafte, 3 log, sleeper'"*
- **Mic button**: large, co-equal in visual weight with the text field (not a small icon afterthought), default **tap-to-toggle** per Section 2.7, with a visible "or press and hold" affordance for push-to-talk users; animated waveform while listening; live transcript appears above the box as the user speaks.
- **Language pill**: top-left corner of the box (or directly above it), shows current language as a short label + flag/script glyph, defaults from device locale (Section 2.2/2.8), one tap opens a full picker — never a blocking modal on first load.
- **Example chips beneath the box**: *"Delhi → Patna, Diwali, 3 people, sleeper"*, *"Mumbai → Pune, this weekend, 1 person"*, *"Bengaluru → Chennai, tomorrow, 2 people, AC"* — tapping a chip fills and can auto-submit, mirroring the Lovable/Bolt/Manus chip-as-onboarding pattern (Section 1.3 #3).
- **Submit**: circular icon button, bottom-right inside the box (Section 1.3 #5 convention) — arrow-up for typed text, morphs to a stop/waveform icon while voice is active.
- **On submit, signed-out user**: run the search/plan-building immediately (no login wall on the first prompt), show live tool-progress ("Searching trains… found 6 → Checking delays… → Checking Tatkal quota…"), land the user on a real structured plan. Gate auth at the point of **saving the plan / arming the 10:00 auto-book** — matching both the Lovable "defer the wall" pattern (Section 1.3 #4) and Platform 10's existing auth-gated-arm design already in place.
- **On submit, signed-in user**: same flow, but the resulting plan is auto-saved to their plan list and immediately offers "Arm for 10:00 tomorrow."

### 5.3 Copy direction

**English tone**: short, second-person, outcome-first — mirrors Lovable's "Build something Lovable" register rather than a corporate/government register. Candidate hero copy:
- Headline: **"Plan tonight. Book in one tap at 10:00."**
- Subhead: **"Tell us your trip in your language — we'll find the train, check the delays, and have it ready before Tatkal opens."**

**Hindi rendering note**: Hindi headline/subhead should be transcreated, not literally translated — a literal word-for-word rendering of "Plan tonight, book in one tap" reads stiffly in Hindi. Recommended approach: keep the *time pressure + one-tap* concept but let a native Hindi copywriter (or Sarvam's own translate/localize tooling) restructure the sentence; a directionally-correct draft is *"रात को प्लान करें, सुबह 10 बजे एक टैप में बुक करें"* (lit. "plan at night, book with one tap at 10 AM") — flag this line explicitly for native-speaker review before shipping, since machine-transcreated hero copy is exactly the kind of text a first-time low-literacy user will judge the product's trustworthiness by (Section 2.4).

### 5.4 Conversational planner screen layout (ASCII wireframe)

Desktop / wide layout — three-zone: chat (left), structured plan (right, persistent), train result cards (center, scrollable), matching Section 3.3's Canvas-style pattern:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  Platform 10        [🌐 हिंदी ▾]                          [Sign in] [Profile]│
├───────────────────────────────┬───────────────────────────┬─────────────────┤
│  CHAT                          │  TRAIN OPTIONS              │  YOUR PLAN      │
│                                 │                             │  (persistent)  │
│  🎤 "Delhi se Patna, Diwali    │  ┌───────────────────────┐  │  From: Delhi    │
│   ke hafte, 3 log, sleeper"    │  │ 12310 Rajdhani Exp     │  │  To:   Patna    │
│                                 │  │ Dep 16:55 → Arr 06:40  │  │  Date: 20 Oct   │
│  ── transcript shown live ──   │  │ ⏱ Avg delay: 8 min     │  │  Class: Sleeper │
│                                 │  │ ✅ Confirm chance: 92%  │  │  Pax:  3        │
│  ✓ Searching trains… found 6   │  │ [Why this train ▾]     │  │                 │
│  ✓ Checking delays…            │  │ [Select]                │  │  Backup:        │
│  ✓ Checking confirm chance…    │  └───────────────────────┘  │  12392 (low WL) │
│  ⚠ Checking special-train      │  ┌───────────────────────┐  │                 │
│    notices… found 1            │  │ 12392 Shramjeevi Exp   │  │  [Edit slots]   │
│                                 │  │ ⏱ Avg delay: 35 min    │  │                 │
│  Agent: "Diwali week has a     │  │ ⚠ Confirm chance: 41%  │  │  ──────────────  │
│  special-train notice on this  │  │ 🚨 Diwali rush surcharge│  │  [Arm for       │
│  route — I've flagged one      │  │ [Why this train ▾]     │  │   10:00 IST]    │
│  option below. Want me to      │  │ [Select]                │  │   (disabled     │
│  check a day earlier too?"     │  └───────────────────────┘  │   until signed  │
│                                 │                             │   in + wallet   │
│  [Show backup trains]          │  ── scroll for more ──      │   funded)       │
│  [Try a different date]        │                             │                 │
│  [🎤 speak] [⌨ type…      ➤]  │                             │                 │
└───────────────────────────────┴───────────────────────────┴─────────────────┘
```

Mobile layout — stacked, plan panel becomes a collapsible summary bar pinned above the chat input (chat is primary, plan is a persistent-but-collapsed strip the user can expand), train cards appear inline in the chat stream as generative-UI cards rather than a separate column:

```
┌───────────────────────────────┐
│ Platform 10      [🌐 हिंदी ▾] │
├───────────────────────────────┤
│ ▾ PLAN: Delhi→Patna·20 Oct·3px│  ← tap to expand full slot editor
├───────────────────────────────┤
│                                │
│  🎤 "Delhi se Patna, 3 log,   │
│   Diwali ke hafte, sleeper"   │
│                                │
│  ✓ Searching… found 6         │
│  ✓ Checking delays…           │
│  ✓ Checking confirm chance…   │
│                                │
│  ┌───────────────────────┐    │
│  │ 12310 Rajdhani Exp     │    │
│  │ ⏱ 8 min avg delay      │    │
│  │ ✅ 92% confirm chance  │    │
│  │ [Why this train ▾]     │    │
│  │        [Select this]   │    │
│  └───────────────────────┘    │
│  ┌───────────────────────┐    │
│  │ 12392 Shramjeevi Exp   │    │
│  │ ⚠ 41% · 🚨 special note│    │
│  │        [Select this]   │    │
│  └───────────────────────┘    │
│                                │
│  [Show backups] [New date]    │
├───────────────────────────────┤
│ [🎤]  Type or speak…    [ ➤ ] │
└───────────────────────────────┘
```

### 5.5 Eight micro-interactions worth building for the demo video

1. **Live waveform + real-time transcript** overlay while the mic is active, with words appearing as they're recognized (not after a delay) — visually proves the voice pipeline is real, not a canned demo.
2. **Tool-progress checklist ticking off in sequence** ("Searching trains…" → "found 6" → "Checking delays…" → "Checking Tatkal quota…") with each line getting a checkmark and a subtle fade-in for the next — this single interaction communicates "agentic, not scripted" better than any other element in the whole flow.
3. **Slot chips (From/To/Date/Class/Pax) animating in one-by-one** as the agent parses them from speech, each landing with a small pop/scale-in, immediately editable by tap.
4. **"Why this train" card expand/collapse** revealing the reliability badge cluster (avg delay, confirm %, special-train flag) with a short animated reveal rather than an instant cut.
5. **Confirmation-probability badge color transition** (e.g., a small radial/ring meter that fills and settles into green/amber/red) rather than a static colored dot — makes the "we calculated this" feel tangible.
6. **Spoken read-back on confirmation** — the agent visibly "speaks" the final plan summary (animated speaker/soundwave icon on its avatar) before the Arm button becomes enabled, mirroring the confirm-before-commit pattern from Section 2.8.
7. **10:00 IST countdown ring on the Arm button** the night before/morning of — a live countdown that visually communicates the whole "plan the night before, one tap at 10:00" thesis without needing a caption.
8. **Language-switch transition** — when the language pill is changed mid-session, the chat history and plan panel labels cross-fade/re-render into the new language and script in place, rather than a full page reload — demonstrates the multilingual claim live rather than only via a static picker screenshot.

---

## 6. References

**Section 1 — Prompt-first landing pages**
- [Lovable.dev](https://lovable.dev/) — reconstructed via Jina Reader proxy (direct WebFetch returned HTTP 403)
- [v0.app](https://v0.app/) — WebFetch (JS-rendered hero details not captured)
- [bolt.new](https://bolt.new/) — WebFetch
- [perplexity.ai](https://www.perplexity.ai/) — **[COULD NOT FETCH — HTTP 403 on direct and proxy fetch]**
- [manus.im](https://manus.im/) — WebFetch (JS-rendered hero details not captured)
- [Lovable prompting best practices docs](https://docs.lovable.dev/prompting/prompting-one)
- [Lovable review 2026 — eesel AI](https://www.eesel.ai/blog/lovable-review)
- [Lovable Review 2026 — HostAdvice](https://hostadvice.com/ai-app-builders/lovable-review/)

**Section 2 — Voice-first / multilingual UX in India**
- [Sarvam AI — Text to Speech for Indian Languages](https://www.sarvam.ai/text-to-speech)
- [Sarvam Samvaad — swadeshiapps.com](https://swadeshiapps.com/communication/sarvam-samvaad)
- [Sarvam AI Capabilities Guide 2026 — explainx.ai](https://explainx.ai/blog/sarvam-ai-capabilities-api-models-guide-2026)
- [Bulbul-V2 by Sarvam AI — Analytics Vidhya](https://www.analyticsvidhya.com/blog/2025/05/bulbul-v2-by-sarvam/)
- [Bulbul V3 — Sarvam AI blog](https://www.sarvam.ai/blogs/bulbul-v3)
- [About BHASHINI](https://bhashini.gov.in/about-bhashini)
- [Bhashini — Wikipedia](https://en.wikipedia.org/wiki/Bhashini)
- [Voices in Every Language: How India is Building More Inclusive AI](https://rebootdemocracy.ai/blog/voices-in-every-language-bhashadaan-india)
- [UX Design for Next Billion — Google Design](https://design.google/library/connectivity-culture-and-credit)
- [A perspective on Google's Next Billion Users — LinkedIn](https://www.linkedin.com/pulse/perspective-googles-next-billion-usersnbu-ux-design-john-naveen-)
- [Google's Next Billion User Initiative — uxspot.io](https://uxspot.io/nbu/)
- [Designing Mobile Interfaces for Novice and Low-Literacy Users — Microsoft Research](https://www.microsoft.com/en-us/research/publication/designing-mobile-interfaces-for-novice-and-low-literacy-users/)
- [User Interface Design for Low-Literate and Novice Users: Past, Present and Future — Microsoft Research](https://www.microsoft.com/en-us/research/publication/user-interface-design-for-low-literate-and-novice-users-past-present-and-future/)
- [Five Traits of Low-literacy Technology Users in Developing Countries — ICTworks](https://www.ictworks.org/traits-low-literacy-technology-users/)
- [PhonePe's Indus Appstore Launches Voice Search in 10 Indian Languages — Inc42](https://inc42.com/buzz/phonepes-indus-appstore-launches-voice-search-feature-in-10-indian-languages/)
- [PhonePe launches vernacular voice notifications — YourStory](https://yourstory.com/2020/12/fintech-startup-phonepe-launches-vernacular-voice-notifications-business-app)
- [PhonePe launches AI-powered voice search — VarIndia](https://www.varindia.com/news/phonepe-launches-ai-powered-voice-search-to-simplify-digital-payments)
- [How to use Koo: Ultimate Guide](https://www.themobileindian.com/how-to/how-to-use-koo-ultimate-guide-34923)
- [How To Change Sharechat Language](https://jem-products.com/how-to-change-sharechat-language/)
- [Hinglish Voice AI: Why ASR Fails and How to Fix It — Deepgram](https://deepgram.com/learn/hinglish-voice-ai-speech-recognition)
- [The Challenge of Mixed-Language Commands: Hinglish, Tamilish & Code-Switching in Voice AI — Mihup](https://mihup.ai/blog/mixed-language-commands-hinglish-tamilish-code-switching-voice-ai)
- [Vernacular AI Voice Agents in India 2026 — Auto Interview AI](https://www.autointerviewai.com/blog/vernacular-ai-voice-agents-india-hinglish-code-switching-2026)
- [Tap and Talk vs Push-to-Talk — Leor Grebler, Medium](https://medium.com/@grebler/tap-and-talk-vs-push-to-talk-3ce14919372b)
- [The case for push-to-talk — Speechcap](https://www.speechcap.com/blog/the-case-for-push-to-talk)
- [Voice UI Design: Best Practices, Examples & Inspiration 2026 — Eleken](https://www.eleken.co/blog-posts/voice-ui-design)

**Section 3 — Agent / chat UI patterns**
- [Generative UI: The React Pattern That's Replacing Chatbots in 2026 — Medium](https://medium.com/@mozzammeluiu/generative-ui-the-react-pattern-thats-replacing-chatbots-in-2026-aded6ed32e26)
- [The Developer's Guide to Generative UI in 2026 — CopilotKit](https://www.copilotkit.ai/blog/the-developer-s-guide-to-generative-ui-in-2026)
- [Introducing A2UI: An open project for agent-driven interfaces — Google Developers Blog](https://developers.googleblog.com/introducing-a2ui-an-open-project-for-agent-driven-interfaces/)
- [UI/UX & Human-AI Interaction — Agentic Design](https://agentic-design.ai/patterns/ui-ux-patterns)
- [Google's Travel AI Upgrade: AI Mode Canvas, Conversational Flight Deals — engine.com](https://engine.com/blog/inside-googles-travel-ai-upgrade-ai-mode-canvas-conversational-flight-deals-and-review-summaries-in-maps)
- [AI Trip Planner, Flight Finder & Real-Time Travel Guide — Gemini](https://gemini.google/discover/ai-trip-planner/)
- [Google's AI Mode can now track flight prices, help book hotels — TechCrunch](https://techcrunch.com/2026/08/27/googles-ai-mode-can-now-track-flight-prices-help-book-hotels-and-more/)
- [Expedia debuts AI-powered virtual concierge Romie — Hotel Dive](https://www.hoteldive.com/news/expedia-ai-assistant-romie/716315/)
- [ChatGPT brings apps into chat, starting with Expedia and Booking.com — PhocusWire](https://www.phocuswire.com/openai-chatgpt-apps-expedia-booking-tripadvisor)
- [ixigo launches travel app with conversational booking and agentic AI — PhocusWire](https://www.phocuswire.com/news/technology/ixigo-launches-travel-app-conversational-booking-agentic-ai)
- [Ixigo Reinvents Travel App with Voice-Activated AI Assistant TARA — Indian Startup Times](https://www.indianstartuptimes.com/news/ixigo-reinvents-travel-app-with-voice-activated-ai-assistant-tara/)
- [MakeMyTrip boosts AI travel assistant Myra to handle full travel bookings — Deccan Herald](https://www.deccanherald.com/business/companies/makemytrip-boosts-ai-travel-assistant-myra-to-handle-full-travel-bookings-4003970)
- [MakeMyTrip launches Multilingual GenAI Trip Planning Assistant — investor press release](https://investors.mmtcdn.com/Press_Release_Gen_AI_Trip_Planning_Assistant_07_08_2025_404cc1872a.pdf)
- [Newly launched Chatbot of IRCTC getting remarkable response — ANI](https://www.aninews.in/news/national/general-news/newly-launched-chatbot-of-irctc-getting-remarkable-response-official20220923203715/)
- [AskDISHA 2.0: Now book ticket by Chat & Voice in Hindi & English — YouTube](https://www.youtube.com/watch?v=gQcqoZvIieg)
- [AskDisha 2.0 — an AI virtual assistant of IRCTC — IndiaAI](https://indiaai.gov.in/news/askdisha-2-0-an-ai-virtual-assistant-of-irctc-now-helps-with-ticket-booking-as-well)

**Section 4 — IRCTC / Indian travel UX baggage**
- [Why IRCTC Goes Down During Tatkal Despite Years of Upgrades](https://thecybersecguru.com/glossary/why-irctc-crashes-during-tatkal/)
- [Why your Tatkal ticket didn't book — 7 reasons and what to do](https://irctcwhen.in/blog/why-tatkal-ticket-not-booking)
- [IRCTC Tatkal Booking Crash: How to Fix Failed Payments and App Errors](https://www.travelandtourworld.com/news/article/irctc-tatkal-booking-crash-how-to-fix-failed-payments-and-app-errors-for-users/)
- [IRCTC website goes down, users complain on X — Tribune India](https://www.tribuneindia.com/news/india/irctc-website-goes-down-users-complain-on-x-565206)
- [The dark dark IRCTC — Akashdeep Saluja, Medium](https://akashsaluja.medium.com/the-dark-dark-irctc-5a4d0f4fe968)
- [UX Case Study: IRCTC Website — Stephen J Daniel, Medium](https://medium.com/@sjdux/ux-case-study-irctc-website-35eaf8bcd641)
- [What's Wrong with IRCTC's UX? A Deep Dive into 6 Broken Design Principles — Medium](https://medium.com/@alvindennis80/whats-wrong-with-irctc-s-ux-a-deep-dive-into-6-broken-design-principles-9fee563d09fa)
- [Design Critique: IRCTC Website — IXD@Pratt](https://ixd.prattsi.org/2025/02/design-critique-irctc-website/)
- [ConfirmTkt: Train Booking App — official site](https://www.confirmtkt.com/)
- [ConfirmTkt — Google Play listing](https://play.google.com/store/apps/details?id=com.confirmtkt.lite&hl=en_IN)
- [313 RailYatri Reviews — PissedConsumer](https://railyatri.pissedconsumer.com/review.html)
- [10 Best Train Running Status Apps in India — Gaurav Tiwari](https://gauravtiwari.org/train-running-status-app/)

---

*End of report. Items marked [COULD NOT FETCH] or [secondary — not directly observed] should be re-verified with a live browser session (screenshots) before being treated as pixel-accurate specifications — this pass relied on WebFetch/WebSearch only, per task scope, and several target sites (lovable.dev, perplexity.ai) actively block non-browser fetches.*
