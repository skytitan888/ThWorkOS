import { describe, expect, it } from "vitest";
import type { JevResponse } from "../../decisions";
import { assessComputerActionRisk, offlineActionFloor } from "../computer-action-decision";

function noulResponse(risky: number | undefined, stepDone: number | undefined): JevResponse {
  const answers: JevResponse["answers"] = {};
  if (risky !== undefined) answers.risky = { type: "noul", noul: risky };
  if (stepDone !== undefined) answers.stepDone = { type: "noul", noul: stepDone };
  return {
    model: "test-decider",
    answers,
    usage: { input_tokens: 1, output_tokens: 1 },
  };
}

describe("offlineActionFloor", () => {
  it("forces a confirmation for a risky target label", () => {
    expect(offlineActionFloor({ verb: "click", targetLabel: "Delete account" }).reason).toBe(
      "floor_risky_target",
    );
  });
  it("forces a confirmation for risky typed text", () => {
    expect(offlineActionFloor({ verb: "type", text: "send to everyone" }).confirmRequired).toBe(
      true,
    );
  });
  it("clears a plain navigation scroll", () => {
    expect(offlineActionFloor({ verb: "scroll" })).toMatchObject({
      confirmRequired: false,
      reason: "offline_safe",
    });
  });
});

describe("assessComputerActionRisk", () => {
  it("never calls the provider for a floor-forced action", async () => {
    let called = false;
    const decision = await assessComputerActionRisk(
      { verb: "type", text: "delete everything" },
      {
        provider: {
          decide: async () => {
            called = true;
            return noulResponse(0.1, 0.1);
          },
        },
      },
    );
    expect(decision.confirmRequired).toBe(true);
    expect(decision.reason).toBe("floor_risky_text");
    expect(called).toBe(false);
  });

  it("stays local for a safe navigation verb even with a provider", async () => {
    let calls = 0;
    const decision = await assessComputerActionRisk(
      { verb: "zoom" },
      {
        provider: {
          decide: async () => {
            calls += 1;
            return noulResponse(0.9, 0.9);
          },
        },
      },
    );
    expect(decision).toMatchObject({ confirmRequired: false, reason: "offline_safe" });
    expect(calls).toBe(0);
  });

  it("escalates when the decision layer scores the action risky", async () => {
    const decision = await assessComputerActionRisk(
      { verb: "click", targetLabel: "Share document" },
      { provider: { decide: async () => noulResponse(0.8, 0.1) } },
    );
    expect(decision.confirmRequired).toBe(true);
    expect(decision.reason).toBe("jev_risky");
  });

  it("reports a completed step so the caller can skip re-planning", async () => {
    const decision = await assessComputerActionRisk(
      { verb: "click", targetLabel: "Save" },
      { provider: { decide: async () => noulResponse(0.1, 0.95) } },
    );
    expect(decision.confirmRequired).toBe(false);
    expect(decision.reason).toBe("jev_step_done");
  });

  it("fails closed on a provider error for a mutating action", async () => {
    const decision = await assessComputerActionRisk(
      { verb: "click", targetLabel: "Open document" },
      {
        provider: {
          decide: async () => {
            throw new Error("offline");
          },
        },
      },
    );
    expect(decision.confirmRequired).toBe(true);
    expect(decision.reason).toBe("fail_closed");
  });

  it("keeps the local safe verdict when a navigation action cannot reach the provider", async () => {
    const decision = await assessComputerActionRisk(
      { verb: "scroll" },
      {
        provider: {
          decide: async () => {
            throw new Error("offline");
          },
        },
      },
    );
    expect(decision).toMatchObject({ confirmRequired: false, reason: "offline_safe" });
  });

  it("fails closed on a malformed answer for a mutating action", async () => {
    const decision = await assessComputerActionRisk(
      { verb: "type", text: "ok" },
      { provider: { decide: async () => noulResponse(undefined, undefined) } },
    );
    expect(decision.confirmRequired).toBe(true);
    expect(decision.reason).toBe("fail_closed");
  });
});
