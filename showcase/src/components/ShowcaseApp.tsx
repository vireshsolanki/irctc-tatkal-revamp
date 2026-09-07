"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Driver } from "driver.js";
import { Compass, Github, TrainFront } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppTour } from "@/features/app/AppTour";
import { DemoExperience } from "@/features/demo/DemoExperience";
import { EngineeringBlog } from "@/features/engineering/EngineeringBlog";
import { AWSProof } from "@/features/proof/AWSProof";
import { ProductThinking } from "@/features/thinking/ProductThinking";
import { VideoExperience } from "@/features/video/VideoExperience";
import { sections, SystemExplorer } from "@/features/system/SystemExplorer";
import { tourSteps, type TourStep } from "@/features/tour/steps";
import { defaultAppURL, defaultRepositoryURL, defaultVideoPosterURL, defaultVideoURL } from "@/lib/showcase";
import type { DemoScenario, ShowcaseTab, SystemSection, VideoConfig } from "@/types/showcase";

const isSection = (value: string | null): value is SystemSection => sections.some((section) => section.id === value);
const isTab = (value: string | null): value is ShowcaseTab => ["demo", "app", "thinking", "system", "engineering", "proof", "video"].includes(value ?? "");

/** Where the tour is standing, so it only rewrites the URL when the location actually changes. */
type TourPlace = { tab: ShowcaseTab; section: SystemSection; scenario?: string | null };

/**
 * Switching tabs unmounts and remounts content, so a tour anchor is briefly absent after the
 * router call. Watch the document until it appears instead of guessing with a timeout.
 */
const waitForAnchor = (selector: string, timeout = 2500) => new Promise<Element | null>((resolve) => {
  const immediate = document.querySelector(selector);
  if (immediate) {
    resolve(immediate);
    return;
  }
  let done = false;
  const finish = (element: Element | null) => {
    if (done) return;
    done = true;
    observer.disconnect();
    window.clearTimeout(timer);
    resolve(element);
  };
  const observer = new MutationObserver(() => {
    const element = document.querySelector(selector);
    if (element) finish(element);
  });
  const timer = window.setTimeout(() => finish(document.querySelector(selector)), timeout);
  observer.observe(document.documentElement, { childList: true, subtree: true });
});

export function ShowcaseApp() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requestedTab = params.get("tab");
  const tab: ShowcaseTab = isTab(requestedTab) ? requestedTab : "demo";
  const requestedSection = params.get("section");
  const section: SystemSection = isSection(requestedSection) ? requestedSection : "architecture";
  const scenario = params.get("scenario");
  const tourRequested = params.get("tour") === "1";
  const videoConfig: VideoConfig = {
    url: process.env.NEXT_PUBLIC_DEMO_VIDEO_URL || defaultVideoURL,
    posterUrl: process.env.NEXT_PUBLIC_DEMO_VIDEO_POSTER_URL || defaultVideoPosterURL,
    repositoryUrl: process.env.NEXT_PUBLIC_REPOSITORY_URL || defaultRepositoryURL,
  };
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || defaultAppURL;

  const tourRef = useRef<Driver | null>(null);
  const autoStartedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      tourRef.current?.destroy();
      tourRef.current = null;
    };
  }, []);

  const navigate = (next: { tab?: ShowcaseTab; section?: SystemSection; scenario?: DemoScenario | null }) => {
    const query = new URLSearchParams(params.toString());
    query.delete("tour");
    if (next.tab) query.set("tab", next.tab);
    if (next.section) query.set("section", next.section);
    if (next.scenario === null) query.delete("scenario");
    else if (next.scenario) query.set("scenario", next.scenario);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  /** Deterministic link for a tour location. Deliberately drops `tour` so the deep link is consumed once. */
  const tourHref = useCallback((place: TourPlace) => {
    const query = new URLSearchParams();
    query.set("tab", place.tab);
    if (place.tab === "system") query.set("section", place.section);
    if (place.scenario) query.set("scenario", place.scenario);
    return `${pathname}?${query.toString()}`;
  }, [pathname]);

  const startTour = useCallback(async () => {
    if (tourRef.current?.isActive()) return;

    // Where the evaluator was before the tour took over; we hand it back on finish or dismiss.
    const origin: TourPlace = { tab, section, scenario };
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      tourRef.current = null;
      if (mountedRef.current) router.replace(tourHref(origin), { scroll: false });
    };

    let here: TourPlace = { tab, section };
    const place = (step: TourStep, force = false) => {
      const nextSection = step.section ?? here.section;
      const changed = force || step.tab !== here.tab || (step.tab === "system" && nextSection !== here.section);
      here = { tab: step.tab, section: nextSection };
      if (!changed) return;
      router.replace(tourHref(here), { scroll: false });
    };

    const { driver } = await import("driver.js");
    if (!mountedRef.current) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let instance: Driver | null = null;
    let moving = false;
    // Navigate first, then wait for the anchor to actually exist before handing the step to
    // Driver.js. A step whose anchor never appears is dropped rather than highlighting nothing.
    const move = async (direction: 1 | -1) => {
      const active = instance;
      const activeIndex = active?.getActiveIndex();
      if (moving || !active || activeIndex === undefined) return;
      moving = true;
      try {
        for (let target = activeIndex + direction; target >= 0 && target < tourSteps.length; target += direction) {
          const step = tourSteps[target];
          place(step);
          const anchor = await waitForAnchor(step.selector);
          if (settled || !mountedRef.current) return;
          if (anchor) {
            active.moveTo(target);
            return;
          }
        }
        if (direction === 1) active.destroy();
      } finally {
        moving = false;
      }
    };

    const created = driver({
      animate: !reduceMotion,
      showProgress: true,
      allowClose: true,
      overlayColor: "#071421",
      overlayOpacity: 0.72,
      stagePadding: 10,
      stageRadius: 16,
      // Backstop only; `move` has already waited for the anchor. `skipMissingElement` is left off
      // on purpose: it makes Driver.js treat every not-yet-rendered tab as skippable, which breaks
      // the Next/Back button state at each tab boundary.
      waitForElement: 2500,
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      popoverClass: "platform-tour",
      // Driver.js routes both the footer buttons and the arrow keys through these hooks.
      onNextClick: () => void move(1),
      onPrevClick: () => void move(-1),
      // Fires for the close button, an overlay click and Escape.
      onDestroyStarted: () => {
        instance?.destroy();
        settle();
      },
      onDestroyed: () => settle(),
      steps: tourSteps.map((step) => ({
        element: step.selector,
        popover: { title: step.title, description: step.description, side: step.side, align: step.align },
      })),
    });

    instance = created;
    tourRef.current = created;
    place(tourSteps[0], true);
    await waitForAnchor(tourSteps[0].selector);
    if (settled || !mountedRef.current) return;
    created.drive(0);
  }, [router, scenario, section, tab, tourHref]);

  useEffect(() => {
    if (!tourRequested || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void startTour();
  }, [tourRequested, startTour]);

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <header className="site-header">
      <div className="header-inner">
        <a className="brand" href="?tab=demo" aria-label="Platform 10 showcase home"><span className="brand-icon"><TrainFront aria-hidden="true" size={20} /><b>10</b></span><span><strong>Platform 10</strong><small>Tatkal, rebuilt</small></span></a>
        <nav className="primary-tabs" aria-label="Primary showcase navigation">
          <button className={tab === "demo" ? "active" : ""} aria-current={tab === "demo" ? "page" : undefined} onClick={() => navigate({ tab: "demo", scenario: null })}><span className="tab-wide">Product demo</span><span className="tab-short">Demo</span></button>
          <button className={tab === "app" ? "active" : ""} aria-current={tab === "app" ? "page" : undefined} onClick={() => navigate({ tab: "app", scenario: null })}><span className="tab-wide">The app</span><span className="tab-short">App</span></button>
          <button className={tab === "thinking" ? "active" : ""} aria-current={tab === "thinking" ? "page" : undefined} onClick={() => navigate({ tab: "thinking", scenario: null })}><span className="tab-wide">Product thinking</span><span className="tab-short">Thinking</span></button>
          <button className={tab === "system" ? "active" : ""} aria-current={tab === "system" ? "page" : undefined} onClick={() => navigate({ tab: "system" })}><span className="tab-wide">System explorer</span><span className="tab-short">System</span></button>
          <button className={tab === "engineering" ? "active" : ""} aria-current={tab === "engineering" ? "page" : undefined} onClick={() => navigate({ tab: "engineering", scenario: null })}><span className="tab-wide">Engineering blog</span><span className="tab-short">Eng</span></button>
          <button className={tab === "proof" ? "active" : ""} aria-current={tab === "proof" ? "page" : undefined} onClick={() => navigate({ tab: "proof", scenario: null })}><span className="tab-wide">AWS proof</span><span className="tab-short">Proof</span></button>
          <button className={tab === "video" ? "active" : ""} aria-current={tab === "video" ? "page" : undefined} onClick={() => navigate({ tab: "video", scenario: null })}><span className="tab-wide">Demo film</span><span className="tab-short">Film</span></button>
        </nav>
        <div className="header-actions"><button className="tour-button" onClick={() => void startTour()}><Compass aria-hidden="true" size={16} /> Take the tour</button>{videoConfig.repositoryUrl && <a className="repo-link" href={videoConfig.repositoryUrl} target="_blank" rel="noreferrer" aria-label="Open repository"><Github aria-hidden="true" size={18} /></a>}</div>
      </div>
    </header>
    <main id="main-content" className={tab === "system" ? "main-wrap system-wrap" : "main-wrap"} tabIndex={-1}>
      {tab === "demo" && <DemoExperience initialScenario={scenario} repositoryUrl={videoConfig.repositoryUrl} onScenarioChange={(nextScenario) => navigate({ tab: "demo", scenario: nextScenario })} />}
      {tab === "app" && <AppTour appUrl={appUrl} repositoryUrl={videoConfig.repositoryUrl} onOpenPlanner={() => navigate({ tab: "system", section: "planner", scenario: null })} />}
      {tab === "thinking" && <ProductThinking onOpenDemo={() => navigate({ tab: "demo", scenario: null })} />}
      {tab === "engineering" && <EngineeringBlog onOpenSystem={() => navigate({ tab: "system", section: "architecture", scenario: null })} onOpenProof={() => navigate({ tab: "proof", scenario: null })} />}
      {tab === "proof" && <AWSProof onOpenEngineering={() => navigate({ tab: "engineering", scenario: null })} repositoryUrl={videoConfig.repositoryUrl} />}
      {tab === "video" && <VideoExperience config={videoConfig} onOpenDemo={() => navigate({ tab: "demo", scenario: null })} />}
      {tab === "system" && <SystemExplorer section={section} scenario={scenario} onSectionChange={(nextSection) => navigate({ tab: "system", section: nextSection, scenario: nextSection === "security" ? "proof-replay" : null })} onScenarioChange={(nextScenario) => navigate({ tab: "system", section: "security", scenario: nextScenario })} />}
    </main>
    <footer><div><span className="brand-mark-small">10</span><p>Platform 10 · Tatkal, rebuilt around the moment that matters</p></div><span>Scarcity is real. A typing race is a choice.</span></footer>
  </div>;
}
