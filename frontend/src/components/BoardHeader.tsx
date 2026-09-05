export function BoardHeader({ name, number }: { name: string; number: string }) {
  return (
    <span className="inline-flex items-center rounded-control border-2 border-ink bg-board px-2.5 py-1 text-xs font-bold tracking-[.06em] text-ink uppercase">
      {name} · {number}
    </span>
  );
}

