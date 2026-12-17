/**
 * The numbering shared between the agent's `list_elements` tool and anything
 * that resolves targets by number afterwards (voice instant commands, the
 * guide overlay). `list_elements` remembers its numbering here; callers read
 * it back while it is still fresh, so "click 2" can resolve without a model.
 *
 * The cache holds one entry — the most recent numbering — because both the
 * person and the agent look at the same live view: a newer list_elements run
 * replaces what came before. Coordinates are in that window's capture space,
 * so the entry also records the window it was numbered against.
 */
import type { NumberedElement } from "./a11y-numbering";

/** Numbering older than this is stale: the window has probably changed. */
export const NUMBERING_MAX_AGE_MS = 120_000;

export interface NumberingEntry {
  readonly pid: number;
  readonly windowId?: number;
  readonly elements: readonly NumberedElement[];
  readonly atMs: number;
}

let latest: NumberingEntry | null = null;

export function rememberNumbering(
  entry: Omit<NumberingEntry, "atMs"> & { atMs?: number },
): void {
  latest = { ...entry, atMs: entry.atMs ?? Date.now() };
}

/** The fresh numbering for a window, or undefined when absent or stale. */
export function currentNumbering(
  pid: number,
  windowId?: number,
  now: number = Date.now(),
): NumberedElement[] | undefined {
  if (!latest) return undefined;
  if (now - latest.atMs > NUMBERING_MAX_AGE_MS) return undefined;
  if (latest.pid !== pid) return undefined;
  if (windowId !== undefined && latest.windowId !== windowId) return undefined;
  return latest.elements as NumberedElement[];
}

export function clearNumbering(): void {
  latest = null;
}