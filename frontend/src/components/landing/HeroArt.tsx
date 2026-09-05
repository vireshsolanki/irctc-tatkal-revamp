import Image from "next/image";

/** Original, decorative campaign art. Text remains readable without the image. */
export function HeroArt() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <Image
        alt=""
        src="/brand/platform-night-train-mobile.webp"
        fill
        priority
        sizes="100vw"
        unoptimized
        className="object-cover object-center opacity-25 sm:hidden"
      />
      <Image
        alt=""
        src="/brand/platform-night-train.webp"
        fill
        priority
        sizes="100vw"
        unoptimized
        className="hidden object-cover object-center opacity-25 sm:block"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-[image:var(--gradient-hero-glow)]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-saffron/15 blur-3xl will-change-transform motion-safe:animate-glow-drift"
      />
      <div
        aria-hidden="true"
        style={{ animationDelay: "-11s" }}
        className="pointer-events-none absolute left-[8%] top-[38%] hidden h-[420px] w-[620px] rounded-full bg-signal/25 blur-3xl will-change-transform motion-safe:animate-glow-drift sm:block"
      />
      <div className="absolute inset-0 bg-rail/55" />
      <div className="absolute inset-x-0 bottom-0 h-px bg-saffron/60" />
    </div>
  );
}
