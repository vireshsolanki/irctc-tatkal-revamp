import type { ShowcaseTab, SystemSection } from "@/types/showcase";

export type TourSide = "top" | "right" | "bottom" | "left";
export type TourAlign = "start" | "center" | "end";

export interface TourStep {
  /** Tab this step lives on. The tour navigates there before highlighting. */
  tab: ShowcaseTab;
  /** Only meaningful on the system tab, where content also depends on `?section=`. */
  section?: SystemSection;
  /** Must resolve to exactly one element once the tab has rendered. */
  selector: string;
  title: string;
  description: string;
  side: TourSide;
  align: TourAlign;
}

/**
 * The evaluator walkthrough, in narrative order:
 * the problem → moving work out of 10:00 → the presence check → review and pay →
 * fair failure → the evidence → proving it → stated limits → the engineering → the film.
 *
 * Steps are grouped by tab so the tour moves forward through the app once,
 * never bouncing back to a tab it has already left.
 */
export const tourSteps: TourStep[] = [
  {
    tab: "demo",
    selector: "[data-tour='problem']",
    title: "Scarcity is real. A typing race is a choice.",
    description: "2 lakh seats, 20 lakh people trying to book them. Software cannot make more seats. It can stop handing them to whoever types fastest.",
    side: "bottom",
    align: "start",
  },
  {
    tab: "demo",
    selector: "[data-tour='journey']",
    title: "Move the work out of 10:00",
    description: "Route, passengers and payment can all be settled the day before — calmly, with help if you need it. Almost nothing here has to happen while the clock is running.",
    side: "bottom",
    align: "center",
  },
  {
    tab: "demo",
    selector: "[data-tour='presence']",
    title: "Keep one human moment",
    description: "One tap before 10:00 to say you are still travelling. It is the only thing we ask for inside the window, and it is what stops twenty saved plans from costing an agent shop nothing.",
    side: "bottom",
    align: "center",
  },
  {
    tab: "demo",
    selector: "[data-tour='simulator']",
    title: "Always know what happens next",
    description: "Pick any outcome and watch the same prepared plan move through it. At every step the person is told what is happening and what happens next.",
    side: "top",
    align: "center",
  },
  {
    tab: "demo",
    selector: "[data-tour='outcome']",
    title: "Losing well is the product",
    description: "Most people still will not travel on this train. They deserve a clear reason, their money back straight away, and a real alternative — not “no seats available”.",
    side: "top",
    align: "center",
  },
  {
    tab: "app",
    selector: "[data-tour='app-helper']",
    title: "This is the app as it runs today",
    description: "Every picture on this tab is a real screen. Speak or type in three languages, get honest options, arm before 10:00.",
    side: "bottom",
    align: "start",
  },
  {
    tab: "app",
    selector: "[data-tour='app-race']",
    title: "Armed before 10:00. Paid at 10:00:00.",
    description: "The clock starts at 09:59:55. You are already armed. At 10:00:00 you tap Pay once, and the booking is timed in milliseconds.",
    side: "top",
    align: "center",
  },
  {
    tab: "thinking",
    selector: "[data-tour='emotion']",
    title: "Where today breaks",
    description: "This is the feeling line of a real booking. It falls off a cliff at 10:00 — the exact moment a person has the least time, patience and second chances.",
    side: "top",
    align: "center",
  },
  {
    tab: "thinking",
    selector: "[data-tour='people']",
    title: "Fairness must change who wins",
    description: "Ramesh has never once won a Tatkal ticket himself. Priya wins six times in ten on fibre. A speed-neutral rule takes something away from Priya — that is the point, not a side effect.",
    side: "top",
    align: "center",
  },
  {
    tab: "thinking",
    selector: "[data-tour='agent-test']",
    title: "The honest scorecard",
    description: "Every decision is tested against the agent shop, today’s most successful user. We do not remove him. We remove the reason his speed is worth ₹400 to Ramesh.",
    side: "top",
    align: "center",
  },
  {
    tab: "thinking",
    selector: "[data-tour='measures']",
    title: "How we would know this worked",
    description: "A fairness claim nobody can measure is a slogan. If a ₹9,000 phone still loses to a laptop on fibre, we only redecorated the rule.",
    side: "top",
    align: "center",
  },
  {
    tab: "thinking",
    selector: "[data-tour='limits']",
    title: "What we are deliberately not solving",
    description: "A night-shift worker still cannot tap at 10:00. The rule cannot tell a funeral from a holiday. We would rather name these here than let a demo imply otherwise.",
    side: "top",
    align: "center",
  },
  {
    tab: "system",
    section: "architecture",
    selector: "[data-tour='architecture']",
    title: "Where the engineering has to hold",
    description: "None of this is worth trusting unless one seat is never sold twice and nobody’s money is left stranded. This is the path that has to be true underneath the promise.",
    side: "top",
    align: "center",
  },
  {
    tab: "engineering",
    selector: "[data-tour='engineering-proof']",
    title: "One pass through the evidence",
    description: "This tab turns the repository's engineering docs into a clear summary: measured allocator numbers, the environment it runs on, what happens when something fails, and the gaps still open.",
    side: "bottom",
    align: "center",
  },
  {
    tab: "video",
    selector: "[data-tour='film']",
    title: "That is the tour",
    description: "The film walks the same story through the running system. Close this whenever you like — every tab and section keeps its own link.",
    side: "top",
    align: "center",
  },
];
