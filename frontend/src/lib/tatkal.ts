/** URL-controlled demo gate. It only changes client-side presentation/flow gates;
 * real API calls still run when NEXT_PUBLIC_API_BASE is configured. */
type SearchParamsLike = { get(name: string): string | null };

export function isTatkalDemo(searchParams: SearchParamsLike): boolean {
  return process.env.NEXT_PUBLIC_TATKAL_HACKATHON_MODE === "1" || searchParams.get("demo") === "1" || searchParams.get("mode") === "demo";
}

export function withTatkalDemo(path: string, searchParams: SearchParamsLike): string {
  if (!isTatkalDemo(searchParams)) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}demo=1`;
}

export function isHackathonMode(): boolean { return process.env.NEXT_PUBLIC_TATKAL_HACKATHON_MODE === "1"; }
/** Race screen URL for a plan; adds `?rehearse=1` (the 10:00 rehearsal clock) in hackathon mode unless overridden. */
export function raceHref(planId: string, opts?: { rehearse?: boolean }): string {
  const rehearse = opts?.rehearse ?? isHackathonMode();
  return `/race/${encodeURIComponent(planId)}${rehearse ? "?rehearse=1" : ""}`;
}
