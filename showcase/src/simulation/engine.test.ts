import { describe, expect, it } from "vitest";
import { scenarioList } from "@/data/scenarios";
import { createDemoState, demoReducer, runToCompletion } from "@/simulation/engine";

describe("deterministic showcase scenarios", () => {
  it.each(scenarioList.map((scenario) => [scenario.id, scenario]))("completes %s with its declared result", (id, definition) => {
    const state = runToCompletion(id);
    expect(state.result).toEqual(definition.result);
    expect(state.playing).toBe(false);
    expect(state.stages.every((stage) => stage.state === "done" || stage.state === "failed")).toBe(true);
  });

  it.each(scenarioList.map((scenario) => [scenario.id, scenario]))("preserves wallet accounting in %s", (id, definition) => {
    const result = runToCompletion(id).result!;
    const fromTotal = result.walletTransition.from.available + result.walletTransition.from.held + result.walletTransition.from.captured;
    const toTotal = result.walletTransition.to.available + result.walletTransition.to.held + result.walletTransition.to.captured;
    expect(toTotal).toBe(fromTotal);
    expect(Object.values(result.walletTransition.from).every((value) => value >= 0)).toBe(true);
    expect(Object.values(result.walletTransition.to).every((value) => value >= 0)).toBe(true);
    expect(result.invariants.fundsSafe).toBe(true);
    expect(result.metricDelta.oversells).toBe(0);
    expect(definition.result.invariants.noOversell).toBe(true);
  });

  it("makes duplicate submission exactly-once", () => {
    const result = runToCompletion("duplicate").result!;
    expect(result.metricDelta).toMatchObject({ allocations: 1, captures: 1, pnrCount: 1, oversells: 0 });
    expect(result.invariants.idempotent).toBe(true);
  });

  it.each(["happy-path", "payment-delayed", "queue-busy", "re-arm", "duplicate", "restart"] as const)("captures exactly one fare for confirmed scenario %s", (id) => {
    const result = runToCompletion(id).result!;
    expect(result.metricDelta).toMatchObject({ allocations: 1, captures: 1, pnrCount: 1 });
    expect(result.walletTransition.to.captured - result.walletTransition.from.captured).toBe(1810);
  });

  it("releases funds after every failed allocation or payment", () => {
    for (const id of ["sold-out", "waitlist", "payment-declined"] as const) {
      const result = runToCompletion(id).result!;
      expect(result.walletTransition.to).toEqual(result.walletTransition.from);
      expect(result.metricDelta.captures).toBe(0);
    }
  });

  it("leaves state untouched for security rejects", () => {
    for (const id of ["forged-token", "invalid-proof", "proof-replay", "spent-entitlement"] as const) {
      const result = runToCompletion(id).result!;
      expect(result.invariants.inventoryUnchanged).toBe(true);
      expect(result.walletTransition.to).toEqual(result.walletTransition.from);
      expect(result.metricDelta).toMatchObject({ allocations: 0, captures: 0, releases: 0, pnrCount: 0, oversells: 0, verificationRejects: 1 });
    }
  });

  it("reset returns the exact seeded baseline", () => {
    const advanced = demoReducer(demoReducer(createDemoState("happy-path"), { type: "play" }), { type: "step" });
    expect(demoReducer(advanced, { type: "reset" })).toEqual(createDemoState("happy-path"));
  });

  it("pause freezes deterministic progress", () => {
    const playing = demoReducer(createDemoState("happy-path"), { type: "play" });
    expect(demoReducer(playing, { type: "pause" }).playing).toBe(false);
  });

  it("ignores extra steps after terminal completion", () => {
    const completed = runToCompletion("happy-path");
    expect(demoReducer(completed, { type: "step" })).toEqual(completed);
  });

  it("replay after completion starts from the same baseline", () => {
    const replaying = demoReducer(runToCompletion("happy-path"), { type: "play" });
    expect(replaying).toEqual(createDemoState("happy-path"));
  });

  it("payment decline restores inventory and leaves no active PNR", () => {
    const result = runToCompletion("payment-declined").result!;
    expect(result.invariants.inventoryRestored).toBe(true);
    expect(result.metricDelta.pnrCount).toBe(0);
  });
});
