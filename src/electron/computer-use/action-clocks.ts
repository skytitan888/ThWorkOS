import fs from "fs";
import path from "path";
import { getUserDataDir } from "../utils/user-data-dir";

/**
 * Six clocks per computer-use action (Freefall port). Every action records
 * how long its phases took, so a bench run can say where the time goes:
 *
 * - observation: capturing the screenshot the agent acted on.
 * - transport: sending the request (model/agent side; unset inside the tool).
 * - inference: the model deciding (model/agent side; unset inside the tool).
 * - dispatch: commanding the target app (helper round trip).
 * - appResponse: the app reacting before the follow-up capture (unset in v1;
 *   folded into dispatch when no separate signal exists).
 * - feedback: the whole action turn, dispatch through the post-action capture.
 *
 * Entries are appended as JSON lines to `action-clocks.jsonl` under the user
 * data directory, capped at MAX_CLOCK_ENTRIES lines (the oldest are dropped by
 * rewriting the file once the cap is exceeded).
 */

export interface ActionClocks {
  observationMs?: number;
  transportMs?: number;
  inferenceMs?: number;
  dispatchMs?: number;
  appResponseMs?: number;
  feedbackMs?: number;
}

export interface ActionClockEntry extends ActionClocks {
  at: number;
  tool: string;
}

export const CLOCK_KEYS: readonly (keyof ActionClocks)[] = [
  "observationMs",
  "transportMs",
  "inferenceMs",
  "dispatchMs",
  "appResponseMs",
  "feedbackMs",
];

export const MAX_CLOCK_ENTRIES = 5000;

const CLOCK_FILE = "action-clocks.jsonl";

function clocksFilePath(): string {
  return path.join(getUserDataDir(), CLOCK_FILE);
}

function round(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value * 100) / 100
    : undefined;
}

function normalizeEntry(value: unknown): ActionClockEntry | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const at = typeof record.at === "number" && Number.isFinite(record.at) ? record.at : undefined;
  if (at === undefined) return null;
  const tool = typeof record.tool === "string" && record.tool ? record.tool : "unknown";
  const clocks: ActionClocks = {};
  for (const key of CLOCK_KEYS) {
    const rounded = round(record[key]);
    if (rounded !== undefined) clocks[key] = rounded;
  }
  return { at, tool, ...clocks };
}

/** Append one action's clocks; rewrites the file when the cap is exceeded. */
export function recordActionClock(entry: ActionClockEntry): ActionClockEntry | null {
  const normalized = normalizeEntry(entry);
  if (!normalized) return null;
  const file = clocksFilePath();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    let lines: string[] = [];
    if (fs.existsSync(file)) {
      lines = fs
        .readFileSync(file, "utf8")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
    }
    lines.push(JSON.stringify(normalized));
    if (lines.length > MAX_CLOCK_ENTRIES) {
      lines = lines.slice(lines.length - MAX_CLOCK_ENTRIES);
      fs.writeFileSync(file, `${lines.join("\n")}\n`, "utf8");
    } else {
      fs.appendFileSync(file, `${JSON.stringify(normalized)}\n`, "utf8");
    }
    return normalized;
  } catch {
    // Clocks are diagnostics; never fail an action over them.
    return null;
  }
}

/** Read recorded entries, newest last. `limit` keeps only the last N. */
export function readActionClocks(limit?: number): ActionClockEntry[] {
  const file = clocksFilePath();
  if (!fs.existsSync(file)) return [];
  let lines: string[];
  try {
    lines = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch {
    return [];
  }
  const entries: ActionClockEntry[] = [];
  for (const line of lines) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const entry = normalizeEntry(parsed);
    if (entry) entries.push(entry);
  }
  return typeof limit === "number" && limit >= 0 ? entries.slice(-limit) : entries;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = (p / 100) * (sorted.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  return sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
}

export interface ClockSummaryRow {
  clock: keyof ActionClocks;
  count: number;
  medianMs: number;
  p95Ms: number;
}

export interface BenchSummary {
  entries: number;
  rows: ClockSummaryRow[];
}

/** Median and p95 per clock across entries (clocks with no samples are skipped). */
export function benchSummary(entries: ActionClockEntry[] = readActionClocks()): BenchSummary {
  const rows: ClockSummaryRow[] = [];
  for (const key of CLOCK_KEYS) {
    const values = entries
      .map((entry) => entry[key])
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    if (values.length === 0) continue;
    rows.push({
      clock: key,
      count: values.length,
      medianMs: Math.round(median(values) * 100) / 100,
      p95Ms: Math.round(percentile(values, 95) * 100) / 100,
    });
  }
  return { entries: entries.length, rows };
}

function pad(value: string, width: number): string {
  return value.length >= width ? value : value + " ".repeat(width - value.length);
}

/** The replay/bench table, one row per entry (newest last). */
export function formatClocksTable(entries: ActionClockEntry[] = readActionClocks()): string {
  const header = [
    pad("at", 20),
    pad("tool", 12),
    pad("obs", 8),
    pad("transport", 10),
    pad("infer", 8),
    pad("dispatch", 9),
    pad("appResp", 8),
    pad("feedback", 9),
  ].join(" ");
  const lines = [header];
  for (const entry of entries) {
    const fmt = (value: number | undefined): string =>
      value === undefined ? "-" : `${Math.round(value)}`;
    lines.push(
      [
        pad(new Date(entry.at).toISOString(), 20),
        pad(entry.tool, 12),
        pad(fmt(entry.observationMs), 8),
        pad(fmt(entry.transportMs), 10),
        pad(fmt(entry.inferenceMs), 8),
        pad(fmt(entry.dispatchMs), 9),
        pad(fmt(entry.appResponseMs), 8),
        pad(fmt(entry.feedbackMs), 9),
      ].join(" "),
    );
  }
  return lines.join("\n");
}
