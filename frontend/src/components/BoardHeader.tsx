export function BoardHeader({ name, number }: { name: string; number: string }) {
  return <span className="inline-flex rounded border-2 border-ink bg-board px-2 py-1 text-[13px] font-extrabold tracking-[.06em] text-ink">{name} · {number}</span>;
}
