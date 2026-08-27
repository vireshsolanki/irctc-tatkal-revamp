import { scenarioDefinitions } from "@/data/scenarios";
import type { DemoAction, DemoScenario, DemoStage, DemoState } from "@/types/showcase";

export const createDemoState = (scenario: DemoScenario = "happy-path"): DemoState => ({
  scenario,
  stages: scenarioDefinitions[scenario].stages.map((stage) => ({ ...stage, state: "pending" as const })),
  stageIndex: -1,
  playing: false,
  elapsedSeconds: -2,
  result: null,
});

const advance = (state: DemoState): DemoState => {
  if (state.result) return { ...state, playing: false };

  const nextIndex = state.stageIndex + 1;
  const definition = scenarioDefinitions[state.scenario];
  if (nextIndex >= state.stages.length) {
    return { ...state, playing: false, result: definition.result };
  }

  const nextStages: DemoStage[] = state.stages.map((stage, index) => ({
    ...stage,
    state: index < nextIndex ? "done" : index === nextIndex ? "active" : "pending",
  }));

  const finished = nextIndex === nextStages.length - 1;
  if (finished) {
    nextStages[nextIndex] = {
      ...nextStages[nextIndex],
      state: definition.result.terminalStatus === "rejected" && nextStages[nextIndex].id === "reject" ? "failed" : "done",
    };
  }

  return {
    ...state,
    stageIndex: nextIndex,
    stages: nextStages,
    elapsedSeconds: Math.min(9, state.elapsedSeconds + 1),
    playing: finished ? false : state.playing,
    result: finished ? structuredClone(definition.result) : null,
  };
};

export const demoReducer = (state: DemoState, action: DemoAction): DemoState => {
  switch (action.type) {
    case "select": return createDemoState(action.scenario);
    case "play": return state.result ? createDemoState(state.scenario) : { ...state, playing: true };
    case "pause": return { ...state, playing: false };
    case "step": return advance(state);
    case "reset": return createDemoState(state.scenario);
  }
};

export const runToCompletion = (scenario: DemoScenario): DemoState => {
  let state = createDemoState(scenario);
  for (let index = 0; index < state.stages.length; index += 1) state = demoReducer(state, { type: "step" });
  return state;
};
