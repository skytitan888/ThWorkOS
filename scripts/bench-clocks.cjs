#!/usr/bin/env node
/**
 * Six-clock bench report for computer-use actions (Freefall port).
 *
 * Reads the `action-clocks.jsonl` file the runtime records under the user data
 * directory and prints either a per-clock summary (median/p95) or the raw
 * per-entry table. The parsing/statistics here mirror
 * `src/electron/computer-use/action-clocks.ts` so this script stays
 * dependency-free (no TS build step).
 *
 * Usage:
 *   node scripts/bench-clocks.cjs [--summary] [--table] [--limit N] [--json]
 *                                [--user-data-dir PATH] [--profile ID]
 *
 * Flags:
 *   --summary        per-clock median/p95 table (default)
 *   --table          one row per recorded entry, newest last
 *   --limit N        only consider the last N entries
 *   --json           machine-readable summary instead of text
 *   --user-data-dir  override the user data directory (also COWORK_USER_DATA_DIR)
 *   --profile ID     profile whose data directory to read (also COWORK_PROFILE)
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const CLOCK_KEYS = [
  "observationMs",
  "transportMs",
  "inferenceMs",
  "dispatchMs",
  "appResponseMs",
  "feedbackMs",
];

const CLOCK_LABELS = {
  observationMs: "observation",
  transportMs: "transport",
  inferenceMs: "inference",
  dispatchMs: "dispatch",
  appResponseMs: "appResponse",
  feedbackMs: "feedback",
};

function getFlagValue(name) {
  const argv = process.argv;
  const idx = argv.indexOf(name);
  if (idx !== -1 && typeof argv[idx + 1] === "string") return argv[idx + 1];
  const prefixed = argv.find((a) => typeof a === "string" && a.startsWith(name + "="));
  return prefixed ? prefixed.slice(name.length + 1) : undefined;
}

function expandPath(input) {
  const trimmed = String(input).trim();
  const expanded =
    trimmed === "~" ? os.homedir() : trimmed.startsWith("~/") ? path.join(os.homedir(), trimmed.slice(2)) : trimmed;
  return path.resolve(expanded);
}

function normalizeProfileId(input) {
  const normalized = String(input || "default")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-");
  const compact = normalized.replace(/^[-_.]+|[-_.]+$/g, "").slice(0, 64);
  return compact || "default";
}

function resolveUserDataDir() {
  const override = process.env.COWORK_USER_DATA_DIR || getFlagValue("--user-data-dir");
  if (typeof override === "string" && override.trim().length > 0) return expandPath(override);
  const profileId = normalizeProfileId(
    process.env.COWORK_PROFILE || process.env.COWORK_PROFILE_ID || getFlagValue("--profile"),
  );
  let root;
  if (process.env.APPDATA) {
    root = path.join(process.env.APPDATA, "cowork-os");
  } else if (process.platform === "darwin") {
    root = path.join(os.homedir(), "Library", "Application Support", "cowork-os");
  } else {
    root = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "cowork-os");
  }
  if (profileId !== "default") root = path.join(root, "profiles", profileId);
  return root;
}

function round(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value * 100) / 100
    : undefined;
}

function normalizeEntry(value) {
  if (!value || typeof value !== "object") return null;
  const at = typeof value.at === "number" && Number.isFinite(value.at) ? value.at : undefined;
  if (at === undefined) return null;
  const tool = typeof value.tool === "string" && value.tool ? value.tool : "unknown";
  const entry = { at, tool };
  for (const key of CLOCK_KEYS) {
    const rounded = round(value[key]);
    if (rounded !== undefined) entry[key] = rounded;
  }
  return entry;
}

function readEntries(file, limit) {
  if (!fs.existsSync(file)) return null;
  const lines = fs
    .readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const entries = [];
  for (const line of lines) {
    let parsed;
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

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = (p / 100) * (sorted.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  return sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
}

function benchSummary(entries) {
  const rows = [];
  for (const key of CLOCK_KEYS) {
    const values = entries.map((e) => e[key]).filter((v) => typeof v === "number" && Number.isFinite(v));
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

function pad(value, width) {
  const text = String(value);
  return text.length >= width ? text : text + " ".repeat(width - text.length);
}

function formatSummaryTable(summary) {
  const header = [pad("clock", 14), pad("count", 8), pad("median (ms)", 12), pad("p95 (ms)", 10)].join(" ");
  const lines = [header];
  for (const row of summary.rows) {
    lines.push(
      [
        pad(CLOCK_LABELS[row.clock] || row.clock, 14),
        pad(row.count, 8),
        pad(row.medianMs, 12),
        pad(row.p95Ms, 10),
      ].join(" "),
    );
  }
  return lines.join("\n");
}

function formatClocksTable(entries) {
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
  const fmt = (value) => (value === undefined ? "-" : `${Math.round(value)}`);
  for (const entry of entries) {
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

function main() {
  const flags = process.argv.slice(2);
  const limitRaw = getFlagValue("--limit");
  const limit = limitRaw !== undefined && Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : undefined;
  const wantTable = flags.includes("--table");
  const wantJson = flags.includes("--json");

  const file = path.join(resolveUserDataDir(), "action-clocks.jsonl");
  const entries = readEntries(file, limit);
  if (entries === null) {
    console.error(`No clock file found at ${file}`);
    console.error("Run a computer-use task first, or point --user-data-dir at the right directory.");
    process.exitCode = 1;
    return;
  }

  if (wantTable) {
    console.log(formatClocksTable(entries));
    return;
  }

  const summary = benchSummary(entries);
  if (wantJson) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }
  console.log(`action clocks: ${file}`);
  console.log(`entries: ${summary.entries}`);
  if (summary.rows.length === 0) {
    console.log("(no clock samples recorded yet)");
    return;
  }
  console.log(formatSummaryTable(summary));
}

main();
