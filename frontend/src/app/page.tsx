import { Suspense } from "react";
import { LoginMenu } from "../components/LoginMenu";
import { SearchForm } from "../components/SearchForm";

export default function SearchPage() {
  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <header className="bg-rail text-chrome">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <div>
            <p className="text-sm font-bold tracking-wide">PLATFORM <span className="text-board">10</span></p>
            <p className="mt-1 text-sm text-chrome-muted">Tatkal booking, rebuilt.</p>
          </div>
          <LoginMenu />
        </div>
      </header>
      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
        <div>
          <p className="mb-3 text-sm font-bold text-saffron">Your journey starts here</p>
          <h1 className="max-w-xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">Book the right train before the rush.</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-muted">Save your route now. When Tatkal opens, your choices are already assembled for one calm tap.</p>
          <Suspense fallback={<div className="mt-8 min-h-80 rounded-2xl bg-surface shadow-[var(--shadow-surface)]" />}><SearchForm /></Suspense>
        </div>
        <aside className="hidden rounded-2xl bg-rail p-8 text-chrome shadow-[var(--shadow-surface)] lg:block">
          <p className="text-sm font-bold text-board">The Platform 10 promise</p>
          <p className="mt-6 text-2xl font-extrabold leading-snug">No searching, filtering, or re-login after the bell.</p>
          <div className="mt-8 space-y-4 text-sm text-chrome-muted">
            <p><span className="mr-2 text-board">01</span> Pick your route and quota before 10:00.</p>
            <p><span className="mr-2 text-board">02</span> See live availability in one clear result.</p>
            <p><span className="mr-2 text-board">03</span> Fire the prepared booking with one tap.</p>
          </div>
        </aside>
      </section>
    </main>
  );
}
