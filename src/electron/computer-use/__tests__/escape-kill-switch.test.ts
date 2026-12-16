import { describe, expect, it } from "vitest";
import { EscapeKillSwitch } from "../escape-kill-switch";

describe("EscapeKillSwitch", () => {
  it("arms on the first press and triggers on the second within one second", () => {
    const kill = new EscapeKillSwitch();
    expect(kill.press(1_000)).toBe(false);
    expect(kill.isArmed).toBe(true);
    expect(kill.press(1_500)).toBe(true);
    expect(kill.isStopped).toBe(true);
  });

  it("triggers at the exact window boundary", () => {
    const kill = new EscapeKillSwitch(1_000);
    kill.press(100);
    expect(kill.press(1_100)).toBe(true);
  });

  it("starts a new window when the second press is too late", () => {
    const kill = new EscapeKillSwitch(1_000);
    kill.press(100);
    expect(kill.press(1_101)).toBe(false);
    expect(kill.isArmed).toBe(true);
    expect(kill.press(1_500)).toBe(true);
  });

  it("ignores a non-monotonic timestamp instead of triggering", () => {
    const kill = new EscapeKillSwitch();
    kill.press(5_000);
    expect(kill.press(4_900)).toBe(false);
    expect(kill.isArmed).toBe(true);
  });

  it("does not retrigger after stopping until reset", () => {
    const kill = new EscapeKillSwitch();
    kill.press(0);
    expect(kill.press(1)).toBe(true);
    expect(kill.press(2)).toBe(false);
    kill.reset();
    expect(kill.isArmed).toBe(false);
    expect(kill.isStopped).toBe(false);
  });
});
