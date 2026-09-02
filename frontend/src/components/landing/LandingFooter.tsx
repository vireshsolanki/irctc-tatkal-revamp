export function LandingFooter() {
  return (
    <footer className="mt-16 border-t border-hairline bg-canvas py-10">
      <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-6 px-5 sm:flex-row sm:px-8">
        <div className="text-center sm:text-left">
          <p className="text-xs font-semibold text-ink">
            Platform 10 · a hackathon prototype
          </p>
          <p className="mt-1 text-xs text-muted">
            Tatkal opens at 10:00 IST one day before travel.
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex items-center gap-6 text-xs text-muted"
        >
          <a
            href="/docs"
            className="flex min-h-11 items-center rounded transition-colors hover:text-ink focus:outline-none focus:ring-2 focus:ring-rail"
          >
            Docs
          </a>
          <a
            href="#"
            className="flex min-h-11 items-center rounded transition-colors hover:text-ink focus:outline-none focus:ring-2 focus:ring-rail"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
