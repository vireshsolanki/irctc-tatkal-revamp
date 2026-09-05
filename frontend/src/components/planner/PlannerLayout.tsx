import type { ReactNode } from "react";
import { ThreadViewport } from "./ThreadViewport";

export interface PlannerLayoutProps {
  header?: ReactNode;
  thread: ReactNode;
  composer: ReactNode;
  plan: ReactNode;
  planSummary: ReactNode;
  followKey: string | number;
}

export function PlannerLayout({ header, thread, composer, plan, planSummary, followKey }: PlannerLayoutProps) {
  return (
    <main data-ready="true" className="flex h-[100dvh] min-h-0 flex-col bg-canvas">
      {header}
      <div
        className="mx-auto flex w-full max-w-[1280px] flex-1 min-h-0 flex-col px-5 sm:px-8 lg:grid lg:grid-cols-12 lg:gap-8 motion-safe:animate-fade-rise"
        style={{ animationDuration: "200ms" }}
      >
        <div className="flex min-h-0 flex-1 flex-col lg:col-span-7">
          <ThreadViewport followKey={followKey}>{thread}</ThreadViewport>
          <div className="shrink-0 pt-2 lg:hidden">{planSummary}</div>
          <div className="shrink-0 pt-3 pb-4">{composer}</div>
        </div>
        <aside className="hidden min-h-0 lg:col-span-5 lg:block lg:overflow-y-auto lg:py-6">{plan}</aside>
      </div>
    </main>
  );
}
