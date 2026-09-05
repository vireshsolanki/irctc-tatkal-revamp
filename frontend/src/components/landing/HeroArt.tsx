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
        className="object-cover object-center opacity-40 sm:hidden"
      />
      <Image
        alt=""
        src="/brand/platform-night-train.webp"
        fill
        priority
        sizes="100vw"
        unoptimized
        className="hidden object-cover object-center opacity-40 sm:block"
      />
      <div className="absolute inset-0 bg-rail/55" />
      <div className="absolute inset-x-0 bottom-0 h-px bg-saffron/60" />
    </div>
  );
}
