import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  benchSummary,
  formatClocksTable,
  MAX_CLOCK_ENTRIES,
  readActionClocks,
  recordActionClock,
} from "../action-clocks";

vi.mock("electron", () => ({}));

describe("action clocks (Freefall six-clock bench)", () => {
  let dir: string;
  let previous: string | undefined;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "action-clocks-"));
    previous = process.env.COWORK_USER_DATA_DIR;
    process.env.COWORK_USER_DATA_DIR = dir;
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.COWORK_USER_DATA_DIR;
    else process.env.COWORK_USER_DATA_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("records and reads entries back, newest last", () => {
    expect(readActionClocks()).toEqual([]);
    recordActionClock({ at: 1000, tool: "screenshot", observationMs: 40.5 });
    recordActionClock({
      at: 2000,
      tool: "click",
      observationMs: 30,
      dispatchMs: 12,
      feedbackMs: 45,
    });
    const entries = readActionClocks();
    expect(entries).toHaveLength(2);
    expect(entries[0]!.tool).toBe("screenshot");
    expect(entries[1]!.dispatchMs).toBe(12);
    expect(readActionClocks(1)).toHaveLength(1);
    expect(readActionClocks(1)[0]!.tool).toBe("click");
  });

  it("drops entries without a usable timestamp and keeps unknown tools", () => {
    expect(recordActionClock({ at: Number.NaN, tool: "click" })).toBeNull();
    recordActionClock({ at: 5, tool: "", dispatchMs: -3 });
    const entries = readActionClocks();
    expect(entries).toHaveLength(1);
    expect(entries[0]!.tool).toBe("unknown");
    expect(entries[0]!.dispatchMs).toBeUndefined();
  });

  it("rewrites the file at the cap, keeping the newest entries", () => {
    const file = path.join(dir, "action-clocks.jsonl");
    fs.mkdirSync(dir, { recursive: true });
    const seed: string[] = [];
    for (let i = 0; i < MAX_CLOCK_ENTRIES; i += 1) {
      seed.push(JSON.stringify({ at: i, tool: "wait" }));
    }
    fs.writeFileSync(file, `${seed.join("\n")}\n`, "utf8");
    recordActionClock({ at: 999999, tool: "click", feedbackMs: 10 });
    const lines = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => line.length > 0);
    expect(lines).toHaveLength(MAX_CLOCK_ENTRIES);
    expect(JSON.parse(lines[lines.length - 1]!).at).toBe(999999);
    expect(JSON.parse(lines[0]!).at).toBe(1);
  });

  it("summarises median and p95 per clock", () => {
    const entries = [1, 2, 3, 4, 100].map((v, i) => ({
      at: i,
      tool: "click",
      feedbackMs: v,
    }));
    const summary = benchSummary(entries);
    expect(summary.entries).toBe(5);
    const feedback = summary.rows.find((row) => row.clock === "feedbackMs");
    expect(feedback?.count).toBe(5);
    expect(feedback?.medianMs).toBe(3);
    expect(feedback?.p95Ms).toBeGreaterThan(3);
    expect(summary.rows.some((row) => row.clock === "inferenceMs")).toBe(false);
  });

  it("formats the bench table with a header and one row per entry", () => {
    const table = formatClocksTable([
      { at: Date.parse("2024-01-02T03:04:05.000Z"), tool: "click", feedbackMs: 42.4 },
    ]);
    const lines = table.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("at");
    expect(lines[0]).toContain("feedback");
    expect(lines[1]).toContain("2024-01-02T03:04:05.000Z");
    expect(lines[1]).toContain("click");
    expect(lines[1]).toContain("42");
    expect(lines[1]).toContain("-");
  });
});
