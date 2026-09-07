export interface HelperStep { index: string; title: string; body: string }
export interface AppScreen { id: string; step: number; title: string; lines: string[]; livePath: string; images: { src: string; alt: string; label: string }[]; status: "implemented" | "simulated"; tour?: string }
export interface DrillNumber { label: string; value: string; note: string }

export const appHero = {
  eyebrow: "The app today",
  title: "Say it. We plan it. You tap once at 10:00.",
  subtitle: "These are real screens from the running app. Nothing here is a mock-up.",
  chips: ["3 languages", "Voice in", "One AI model", "Zero write tools"],
  openLabel: "Open the app",
  repoLabel: "View GitHub repo",
};

export const helperIntro = {
  eyebrow: "How the helper works",
  title: "The model talks. Code decides.",
  lead: "One AI model reads what you say. Code does every search and check. The helper cannot book.",
  diagramLabel: "See the full diagram",
};

export const helperSteps: HelperStep[] = [
  { index: "01", title: "You speak or type", body: "English, Hindi or Gujarati. Speech is turned into text. Recording stops when you stop." },
  { index: "02", title: "One model, one decision", body: "Sarvam 105B either answers, or asks for a search. It cannot book." },
  { index: "03", title: "Code does the search", body: "Stations, trains, delay, odds, the 10:00 window. The date is always tomorrow." },
  { index: "04", title: "You choose", body: "One best train. One backup. Save it and arm for 10:00." },
];

export const screensIntro = {
  eyebrow: "Screen by screen",
  title: "From a sentence to a seat",
  lead: "Each picture is a real capture. Scroll inside a frame to see the full page. Open live runs the same screen on your machine.",
  openLabel: "Open live",
};

export const appScreens: AppScreen[] = [
  { id: "landing", step: 1, title: "Say where you are going", status: "implemented", livePath: "/",
    lines: ["Type one sentence. Or tap the mic.", "Three languages. Examples rotate on the page.", "The plan is for tomorrow. Tatkal opens one day before travel."],
    images: [{ src: "/screens/landing-default.png", alt: "Platform 10 landing page with the prompt box and microphone", label: "/" }] },
  { id: "voice", step: 2, title: "Or just speak", status: "implemented", livePath: "/?state=listening",
    lines: ["Tap the mic and talk.", "Recording stops when you stop.", "Your words appear in the box as text."],
    images: [{ src: "/screens/landing-listening.png", alt: "Landing page while the microphone is listening", label: "/ · listening" }] },
  { id: "results", step: 3, title: "The helper searches, then shows real trains", status: "implemented", livePath: "/planner/sess_fixture?state=results",
    lines: ["A card shows the search as it runs.", "Each train shows delay, odds and Tatkal seats.", "For three people, the card says 3 seats needed."],
    images: [{ src: "/screens/planner-results.png", alt: "Planner chat with a thinking card and two train cards", label: "/planner" }] },
  { id: "ask", step: 4, title: "Missing a detail? One question. No search.", status: "implemented", livePath: "/planner/sess_fixture?state=needs-slot",
    lines: ["You say Mumbai jaana hai.", "The helper asks where from.", "Nothing is searched until you answer."],
    images: [{ src: "/screens/planner-needs-slot.png", alt: "Planner asking one question because the origin is missing", label: "/planner · ask" }] },
  { id: "race", step: 5, title: "Armed before 10:00. Pay at 10:00:00.", status: "implemented", livePath: "/race/seed-22998-2a?rehearse=1&lead=5", tour: "app-race",
    lines: ["The rehearsal clock starts at 09:59:55.", "You are armed before the window opens.", "Pay unlocks at 10:00:00. The booking is timed in milliseconds."],
    images: [{ src: "/screens/race-rehearsal.png", alt: "Race screen counting down to the 10:00 opening", label: "/race · rehearsal" }] },
  { id: "group", step: 6, title: "Two people. Both confirmed, or one waitlisted.", status: "implemented", livePath: "/race/seed-22998-2a?state=partial",
    lines: ["One booking per passenger. One PNR each.", "Both seats found: both confirmed.", "Only one seat left: one confirmed, one waitlisted. You see both."],
    images: [
      { src: "/screens/race-confirmed-group.png", alt: "Race outcome with both passengers confirmed", label: "/race · both confirmed" },
      { src: "/screens/race-partial.png", alt: "Race outcome with one passenger confirmed and one waitlisted", label: "/race · one waitlisted" },
    ] },
  { id: "pnr", step: 7, title: "Your ticket", status: "implemented", livePath: "/pnr/demo",
    lines: ["One page per PNR.", "Every passenger, coach and berth on one chart.", "The confirmation time is shown to the second."],
    images: [{ src: "/screens/pnr-confirmed.png", alt: "PNR confirmation page with the passenger chart", label: "/pnr" }] },
  { id: "ops", step: 8, title: "10,000 people, one coach, no seat sold twice", status: "implemented", livePath: "/ops",
    lines: ["Ten thousand real booking attempts at one thousand per second.", "Ten confirmed. That is this station's fair share of the coach.", "Everyone else gets a clear no in about two milliseconds."],
    images: [{ src: "/screens/ops-race-done.png", alt: "Race console after a 10,000 request drill with charts and the zero double booking verdict", label: "/ops · after the drill" }] },
];

export const drillIntro = {
  eyebrow: "Numbers from the race console",
  title: "Measured on one laptop",
  source: "Race console, in-memory booking store, 7 September 2026. The older cloud-database numbers are on the Engineering tab.",
};

export const drillNumbers: DrillNumber[] = [
  { label: "Requests", value: "10,000", note: "real booking attempts, everyone armed first" },
  { label: "Rate", value: "1,000/s", note: "per second. target 1,000. peak 1,124" },
  { label: "Answer time", value: "2 ms", note: "median. a no is answered before any database" },
  { label: "Confirmed", value: "10", note: "fair share for one boarding station on a 70 berth coach" },
  { label: "Clear no", value: "9,990", note: "sold out, said at once. money never held" },
  { label: "Seats sold twice", value: "0", note: "checked against the server after the run" },
];

export const realOrSimulated = {
  eyebrow: "Real or simulated",
  title: "What you are looking at",
  real: { title: "Real", items: ["Ten real trains with real Tatkal quotas", "The booking engine, wallet and PNR", "The 10:00 clock and the fairness rule"] },
  simulated: { title: "Simulated", items: ["Delay and on-time figures", "Confirmation odds", "Demand counts on cards", "No link to IRCTC. No real Aadhaar. The card only says linked."] },
};
