import { randomUUID } from "node:crypto";
import type { LanguageModel, UIMessageStreamWriter } from "ai";
import {
  type ConfirmationRecord,
  type DigestCandidate,
  type Language,
  type PlanProposal,
  type ReliabilityRecord,
  type ResultDigest,
  type Slots,
  type StationHit,
  type TrainResult,
  type WindowRecord,
} from "./schemas";
import { rankPlan } from "./rank-plan";
import { createPlannerTools } from "./tools";
import type { PlannerUIMessage } from "./stream-parts";

export interface SearchChainInput {
  tools: ReturnType<typeof createPlannerTools>;
  slots: Slots;
  stations: { from?: StationHit; to?: StationHit };
  model: LanguageModel;
  language: Language;
  now: number;
  writer: UIMessageStreamWriter<PlannerUIMessage>;
  turnId: string;
}

export interface SearchChainResult {
  proposal: PlanProposal;
  trains: TrainResult[];
  digest: ResultDigest;
}

/** True when a tool's execute resolved to the tool layer's { error: string } failure shape. */
export function hasErrorField(value: unknown): value is { error: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as { error: unknown }).error === "string"
  );
}

/** Minimal ToolExecutionOptions for a direct, code-driven .execute() call. */
export function execOptsFor(toolCallId: string): {
  toolCallId: string;
  messages: [];
  context: Record<string, never>;
} {
  return { toolCallId, messages: [], context: {} };
}

/**
 * Calls one tool directly and writes the tool-input-start -> tool-input-available ->
 * tool-output-available|error sequence to the UI message stream.
 */
export async function callToolAndEmit<T>(
  writer: UIMessageStreamWriter<PlannerUIMessage>,
  toolName: string,
  input: unknown,
  execute: (toolCallId: string) => Promise<T>,
): Promise<T> {
  const toolCallId = randomUUID();
  writer.write({ type: "tool-input-start", toolCallId, toolName });
  writer.write({ type: "tool-input-available", toolCallId, toolName, input });
  const output = await execute(toolCallId);
  if (hasErrorField(output)) {
    writer.write({ type: "tool-output-error", toolCallId, errorText: output.error });
  } else {
    writer.write({ type: "tool-output-available", toolCallId, output });
  }
  return output;
}

const STATE_ORDER: Record<string, number> = {
  AVL: 4,
  RAC: 3,
  WL: 2,
  CLOSED: 1,
};

export function pickBestClass(classes: TrainResult["classes"]): TrainResult["classes"][0] | undefined {
  if (!classes || classes.length === 0) return undefined;
  const sorted = [...classes].sort((a, b) => {
    const stateA = STATE_ORDER[a.availability.state] ?? 0;
    const stateB = STATE_ORDER[b.availability.state] ?? 0;
    if (stateA !== stateB) return stateB - stateA;
    const confA = a.availability.confirmChance ?? -1;
    const confB = b.availability.confirmChance ?? -1;
    if (confA !== confB) return confB - confA;
    return a.fare - b.fare;
  });
  return sorted[0];
}

export async function runSearchChain(input: SearchChainInput): Promise<SearchChainResult> {
  const { tools, slots, stations, language, now, writer, turnId } = input;

  const classCode = slots.classCode;
  const fromCode = slots.from?.code ?? "";
  const toCode = slots.to?.code ?? "";

  const initialFromName = stations.from?.name || slots.from?.query || fromCode;
  const initialToName = stations.to?.name || slots.to?.query || toCode;

  // Emit searching status before search_trains
  writer.write({
    type: "data-status",
    id: `${turnId}-status-searching`,
    data: {
      phase: "searching",
      from: { code: fromCode, name: initialFromName },
      to: { code: toCode, name: initialToName },
    },
  });

  const searchInput = {
    from: fromCode,
    to: toCode,
    ...(classCode ? { classCode } : {}),
    quota: slots.quota,
    ...(slots.preferences?.departAfter ? { departAfter: slots.preferences.departAfter } : {}),
    ...(slots.preferences?.departBefore ? { departBefore: slots.preferences.departBefore } : {}),
    limit: 8,
  };

  const trainsResult = await callToolAndEmit(writer, "search_trains", searchInput, (toolCallId) =>
    tools.search_trains.execute(searchInput, execOptsFor(toolCallId)) as Promise<TrainResult[] | { error: string }>,
  );
  const trains: TrainResult[] = hasErrorField(trainsResult) ? [] : trainsResult;
  const topTrains = trains.slice(0, 5);

  const reliabilityMap = new Map<string, ReliabilityRecord>();
  const confirmationMap = new Map<string, ConfirmationRecord>();

  const reliabilityTasks = topTrains.map((train) =>
    callToolAndEmit(writer, "get_train_reliability", { trainNumber: train.trainNumber }, (toolCallId) =>
      tools.get_train_reliability.execute({ trainNumber: train.trainNumber }, execOptsFor(toolCallId)) as Promise<
        ReliabilityRecord | { error: string }
      >,
    ).then((output) => {
      if (!hasErrorField(output)) reliabilityMap.set(train.trainNumber, output);
    }),
  );

  const confirmationTasks = topTrains.map((train) => {
    const cls = classCode
      ? train.classes.find((c) => c.code === classCode) ?? pickBestClass(train.classes)
      : pickBestClass(train.classes);
    if (!cls) return Promise.resolve();
    const confirmInput = { trainNumber: train.trainNumber, classCode: cls.code, quota: slots.quota };
    return callToolAndEmit(writer, "get_confirmation_probability", confirmInput, (toolCallId) =>
      tools.get_confirmation_probability.execute(confirmInput, execOptsFor(toolCallId)) as Promise<
        ConfirmationRecord | { error: string }
      >,
    ).then((output) => {
      if (!hasErrorField(output)) confirmationMap.set(`${train.trainNumber}:${cls.code}`, output);
    });
  });

  await Promise.allSettled([...reliabilityTasks, ...confirmationTasks]);

  if (topTrains.length > 0) {
    const top = topTrains[0];
    const cls = classCode
      ? top.classes.find((c) => c.code === classCode) ?? pickBestClass(top.classes)
      : pickBestClass(top.classes);
    const windowClass = cls?.code ?? classCode ?? "SL";
    const windowInput = { trainNumber: top.trainNumber, classCode: windowClass };
    await callToolAndEmit(writer, "get_tatkal_window", windowInput, (toolCallId) =>
      tools.get_tatkal_window.execute(windowInput, execOptsFor(toolCallId)) as Promise<WindowRecord | { error: string }>,
    );
  }

  const proposalDraft = rankPlan({
    trains: topTrains,
    reliability: reliabilityMap,
    confirmations: confirmationMap,
    slots,
    language,
    now,
  });

  const proposal = await callToolAndEmit(writer, "propose_plan", proposalDraft, (toolCallId) =>
    tools.propose_plan.execute(proposalDraft, execOptsFor(toolCallId)) as Promise<PlanProposal>,
  );

  // Emit status after propose_plan
  if (proposal.status === "found" && proposal.candidates.length > 0) {
    writer.write({
      type: "data-status",
      id: `${turnId}-status-found`,
      data: { phase: "found", count: proposal.candidates.length },
    });
  } else {
    writer.write({
      type: "data-status",
      id: `${turnId}-status-not-found`,
      data: { phase: "not_found" },
    });
  }

  // Build ResultDigest
  const resolvedFromName = stations.from?.name || (trains[0]?.from ?? fromCode);
  const resolvedToName = stations.to?.name || (trains[0]?.to ?? toCode);

  const trainsByNumber = new Map(trains.map((t) => [t.trainNumber, t]));

  const digestCandidates: DigestCandidate[] = proposal.candidates.map((cand) => {
    const tr = trainsByNumber.get(cand.trainNumber);
    const cls = tr?.classes.find((c) => c.code === cand.classCode) ?? tr?.classes[0];
    const rel = reliabilityMap.get(cand.trainNumber);
    const conf = confirmationMap.get(`${cand.trainNumber}:${cand.classCode}`);

    return {
      role: cand.role,
      trainNumber: cand.trainNumber,
      name: tr?.name ?? cand.trainNumber,
      departure: tr?.departure ?? "",
      arrival: tr?.arrival ?? "",
      durationMin: tr?.durationMin ?? 0,
      classCode: cand.classCode,
      fare: cls?.fare ?? 0,
      availability: cls?.availability.value ?? "",
      avgDelayMin: (() => {
        const raw = rel?.avgDelayMin ?? tr?.reliability?.avgDelayMin;
        return raw != null ? Math.round(raw) : undefined;
      })(),
      onTimePct: (() => {
        const raw = rel?.onTimePct30d ?? tr?.reliability?.onTimePct;
        return raw != null ? Math.round(raw) : undefined;
      })(),
      confirmProbability: conf?.probability ?? (cls?.availability.confirmChance != null ? cls.availability.confirmChance / 100 : undefined),
      warnings: [...cand.warnings],
    };
  });

  const candidateNumbers = new Set(proposal.candidates.map((c) => c.trainNumber));
  const others = trains
    .filter((t) => !candidateNumbers.has(t.trainNumber))
    .map((t) => {
      const raw = reliabilityMap.get(t.trainNumber)?.avgDelayMin ?? t.reliability?.avgDelayMin;
      return {
        trainNumber: t.trainNumber,
        name: t.name,
        departure: t.departure,
        arrival: t.arrival,
        avgDelayMin: raw != null ? Math.round(raw) : undefined,
      };
    });

  const digest: ResultDigest = {
    journeyDate: slots.date.iso,
    from: { code: fromCode, name: resolvedFromName },
    to: { code: toCode, name: resolvedToName },
    ...(slots.preferences ? { constraints: slots.preferences } : {}),
    candidates: digestCandidates,
    others,
    ...(proposal.constraintUnmet && proposal.constraintUnmet.length > 0
      ? { constraintUnmet: proposal.constraintUnmet }
      : {}),
  };

  return {
    proposal,
    trains,
    digest,
  };
}
