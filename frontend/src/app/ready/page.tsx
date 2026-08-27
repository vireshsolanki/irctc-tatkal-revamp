import { ReadyRoom } from "../../components/ReadyRoom";

type ReadySearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

export default async function ReadyPage({ searchParams }: { searchParams: ReadySearchParams }) {
  const params = await searchParams;
  const parsed = first(params.now) ? new Date(first(params.now)!) : new Date();
  const epoch = parsed.getTime();
  return <ReadyRoom initialEpoch={epoch} state={first(params.state) ?? "armed"} frozenNow={first(params.now)} trainId={first(params.train)} classCode={first(params.class)} date={first(params.date)} />;
}
