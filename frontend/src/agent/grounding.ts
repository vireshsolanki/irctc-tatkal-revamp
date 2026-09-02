import { DISCLAIMER, type Candidate, type PlanProposal } from "./schemas";
import { journeyDate } from "./journey-date";

export function validateProposal(
  proposal: PlanProposal,
  results: Map<string, unknown>,
  nowEpoch: number,
): { proposal: PlanProposal; stripped: string[] } {
  const stripped: string[] = [];
  const expectedDate = journeyDate(nowEpoch);

  const survivingCandidates: Candidate[] = [];

  for (const candidate of proposal.candidates) {
    const trainResult = results.get(candidate.resultId);

    // 1. Must exist and be an object
    if (!trainResult || typeof trainResult !== "object") {
      stripped.push(candidate.resultId);
      continue;
    }

    const train = trainResult as Record<string, unknown>;

    // 2. trainNumber must match
    if (train.trainNumber !== candidate.trainNumber) {
      stripped.push(candidate.resultId);
      continue;
    }

    // 3. classes (if present) must include candidate classCode
    if (Array.isArray(train.classes)) {
      const hasClass = train.classes.some((c: unknown) => {
        if (typeof c === "string") return c === candidate.classCode;
        if (c && typeof c === "object" && "code" in c) {
          return (c as { code: string }).code === candidate.classCode;
        }
        return false;
      });
      if (!hasClass) {
        stripped.push(candidate.resultId);
        continue;
      }
    }

    // 4. candidate date must equal journeyDate(nowEpoch)
    if (candidate.date !== expectedDate) {
      stripped.push(candidate.resultId);
      continue;
    }

    // Candidate survives. Filter reasons:
    // reasons citing an unknown resultId are dropped (record reason:<resultId>)
    const survivingReasons: typeof candidate.reasons = [];
    for (const reason of candidate.reasons) {
      if (results.has(reason.resultId)) {
        survivingReasons.push(reason);
      } else {
        stripped.push(`reason:${reason.resultId}`);
      }
    }

    survivingCandidates.push({
      ...candidate,
      reasons: survivingReasons,
    });
  }

  // A "found" proposal with zero survivors becomes status: "not_found"
  let status = proposal.status;
  const suggestions = [...proposal.suggestions];

  if (proposal.status === "found" && survivingCandidates.length === 0) {
    status = "not_found";
    if (suggestions.length === 0) {
      suggestions.push("Try another class");
    }
  }

  const validatedProposal: PlanProposal = {
    ...proposal,
    status,
    candidates: survivingCandidates,
    suggestions,
    disclaimer: DISCLAIMER,
  };

  return {
    proposal: validatedProposal,
    stripped,
  };
}
