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

/** Walkthrough in header order: demo → app → thinking → system → engineering → proof → video. */
export const tourSteps: TourStep[] = [
  {
    tab: "demo",
    selector: "[data-tour='problem']",
    title: "Twenty lakh people. Two lakh seats.",
    description: "At 10:00 the fastest typer wins, usually a bot. We remove the race, not the scarcity.",
    side: "bottom",
    align: "start",
  },
  {
    tab: "demo",
    selector: "[data-tour='journey']",
    title: "Plan the night before. Tap once at ten.",
    description: "Route, people and payment are settled while you are calm. Inside the window there is one tap.",
    side: "bottom",
    align: "center",
  },
  {
    tab: "app",
    selector: "[data-tour='app-helper']",
    title: "Say it. In three languages.",
    description: "Speak or type in English, Hindi or Gujarati. One AI model listens. Code does every search and check. The helper cannot book.",
    side: "bottom",
    align: "start",
  },
  {
    tab: "app",
    selector: "[data-tour='app-race']",
    title: "Armed at 09:59:55. Paid at 10:00:00.",
    description: "A plan can be for up to four people. Everyone books at once, one PNR each. If a seat is short, the screen says so.",
    side: "top",
    align: "center",
  },
  {
    tab: "thinking",
    selector: "[data-tour='people']",
    title: "Fairness must change who wins.",
    description: "Ramesh has never won a Tatkal ticket. Priya wins six in ten on fibre. A speed-neutral rule takes from Priya on purpose.",
    side: "top",
    align: "center",
  },
  {
    tab: "system",
    section: "planner",
    selector: "[data-tour='ai-planner']",
    title: "The model talks. Code decides.",
    description: "Every station, date and fact is checked in code. The model has zero write tools.",
    side: "top",
    align: "center",
  },
  {
    tab: "system",
    section: "architecture",
    selector: "[data-tour='architecture']",
    title: "One seat, given out once.",
    description: "The seat decision happens in one place. Accounts and wallet stay off that path, so they can fail without stopping a booking.",
    side: "top",
    align: "center",
  },
  {
    tab: "engineering",
    selector: "[data-tour='engineering-proof']",
    title: "Measured, not claimed.",
    description: "A thousand bookings a second on a laptop, answered in two milliseconds. Zero double bookings.",
    side: "bottom",
    align: "center",
  },
  {
    tab: "proof",
    selector: "[data-tour='aws-proof']",
    title: "50,000 people at once, on real AWS.",
    description: "Zero errors. Every seat checked. We switched the databases off mid-run and every ticket was still issued.",
    side: "top",
    align: "center",
  },
  {
    tab: "video",
    selector: "[data-tour='film']",
    title: "That is the tour.",
    description: "Every tab keeps its own link. Close this whenever you like.",
    side: "top",
    align: "center",
  },
];
