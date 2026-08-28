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
 * the problem → moving work out of 10:00 → the presence check → the honest draw →
 * fair failure → the evidence → proving it → stated limits → the engineering → the film.
 *
 * Steps are grouped by tab so the tour moves forward through the app once,
 * never bouncing back to a tab it has already left.
 */
export const tourSteps: TourStep[] = [
  {
    tab: "demo",
    selector: "[data-tour='problem']",
    title: "Scarcity is real. A race is a choice.",
    description: "Two lakh seats, twenty lakh people. Software cannot make more seats. It can stop handing them to whoever types fastest.",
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
    description: "One tap before ten to say you are still travelling. It is the only thing we ask for inside the window, and it is what stops twenty saved plans from costing an agent shop nothing.",
    side: "bottom",
    align: "center",
  },
  {
    tab: "demo",
    selector: "[data-tour='simulator']",
    title: "Never an unreadable spinner",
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
    tab: "thinking",
    selector: "[data-tour='emotion']",
    title: "Where today actually breaks",
    description: "This is the feeling line of a real booking. It falls off a cliff at 10:00 — the exact moment a person has the least time, patience and second chances.",
    side: "top",
    align: "center",
  },
  {
    tab: "thinking",
    selector: "[data-tour='people']",
    title: "Fairness has to change who wins",
    description: "Ramesh has never once got a Tatkal ticket himself. Priya wins six times in ten on fibre. A fair draw takes something away from Priya — that is the point, not a side effect.",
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
    title: "How we would know it worked",
    description: "A fairness claim nobody can measure is a slogan. If a ₹9,000 phone still loses to a laptop on fibre, we only redecorated the rule.",
    side: "top",
    align: "center",
  },
  {
    tab: "thinking",
    selector: "[data-tour='limits']",
    title: "What we are not solving",
    description: "A night-shift worker still cannot tap at ten. The draw cannot tell a funeral from a holiday. We would rather name these here than let a demo imply otherwise.",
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
    title: "The repo evidence in one reading pass",
    description: "This tab turns the markdown set into a reviewer briefing: measured allocator numbers, local-stack environment, failure policy, and the proof gaps that are still open.",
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
