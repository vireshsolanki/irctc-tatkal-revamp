import type { ReactNode } from "react";

export interface PlannerLayoutProps {
  header?: ReactNode;
  thread: ReactNode;
  composer: ReactNode;
  plan: ReactNode;
}

export function PlannerLayout({ header, thread, composer, plan }: PlannerLayoutProps) {
  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas flex flex-col">
      {header}
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col gap-6 lg:col-span-7">
            {thread}
            <div className="lg:hidden">
              <details className="rounded-xl border border-hairline bg-surface p-4 text-ink">
                <summary className="cursor-pointer font-medium text-ink">Your plan</summary>
                <div className="mt-4">{plan}</div>
              </details>
            </div>
            {composer}
          </div>
          <aside className="hidden lg:col-span-5 lg:block">
            <div className="sticky top-24">{plan}</div>
          </aside>
        </div>
      </div>
    </main>
  );
}
