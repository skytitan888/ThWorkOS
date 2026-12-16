import { describe, expect, it } from "vitest";
import {
  ChangeGate,
  diffScore,
  thumbnailFromPng,
  CHANGE_GATE_HEARTBEAT_MS,
} from "../change-gate";

const thumb = (...values: number[]): Uint8Array => Uint8Array.from(values);

describe("diffScore", () => {
  it("scores a missing or mismatched thumbnail as fully changed", () => {
    expect(diffScore(null, thumb(10, 20))).toBe(255);
    expect(diffScore(thumb(10), thumb(10, 20))).toBe(255);
  });

  it("scores identical thumbnails as zero and different ones by mean absolute gray", () => {
    expect(diffScore(thumb(10, 20), thumb(10, 20))).toBe(0);
    expect(diffScore(thumb(0, 0), thumb(10, 30))).toBe(20);
  });
});

describe("ChangeGate", () => {
  it("keeps the first frame and skips identical ones", () => {
    const gate = new ChangeGate();
    expect(gate.check(thumb(100), 0)).toMatchObject({ keep: true, changed: true });
    expect(gate.check(thumb(100), 500)).toMatchObject({ keep: false, changed: false });
    expect(gate.check(thumb(100), 999)).toMatchObject({ keep: false, changed: false });
  });

  it("keeps a frame once it differs by at least the threshold", () => {
    const gate = new ChangeGate();
    gate.check(thumb(100), 0);
    const changed = gate.check(thumb(102), 100);
    expect(changed).toMatchObject({ keep: true, changed: true });
  });

  it("keeps a frame on the heartbeat even when nothing changed", () => {
    const gate = new ChangeGate();
    gate.check(thumb(100), 0);
    expect(gate.check(thumb(100), CHANGE_GATE_HEARTBEAT_MS - 1).keep).toBe(false);
    expect(gate.check(thumb(100), CHANGE_GATE_HEARTBEAT_MS).keep).toBe(true);
  });

  it("restarts the heartbeat from the last kept frame", () => {
    const gate = new ChangeGate();
    gate.check(thumb(100), 0);
    gate.check(thumb(120), 1_500); // changed -> kept, heartbeat restarts here
    expect(gate.check(thumb(120), 3_000).keep).toBe(false); // 3000 - 1500 < 2000
    expect(gate.check(thumb(120), 3_500).keep).toBe(true); // 3500 - 1500 >= 2000
  });

  it("forgets the last frame on reset", () => {
    const gate = new ChangeGate();
    gate.check(thumb(100), 0);
    expect(gate.check(thumb(100), 500).keep).toBe(false);
    gate.reset();
    expect(gate.check(thumb(100), 600)).toMatchObject({ keep: true, changed: true });
  });
});

describe("thumbnailFromPng", () => {
  it("returns null without Electron instead of throwing", () => {
    // In the vitest node environment `require("electron")` is a path string, so
    // the thumbnailer must degrade to null and callers publish ungated.
    expect(thumbnailFromPng(Buffer.from("not a png"))).toBeNull();
  });
});