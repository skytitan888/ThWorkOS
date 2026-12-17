/**
 * Accessibility-tree auto-numbering (Freefall/opensky fusion port, roadmap T4).
 *
 * When the agent lists the actionable controls of the target window, each one
 * gets a stable number paired with its control name and center point. The
 * numbers are stamped onto the live view as label badges, so a human sees the
 * same numbering the model uses, and the model can refer to controls by
 * number or exact name instead of guessing pixel coordinates.
 *
 * Pure logic only: no provider or view dependencies, so it is unit-testable
 * and reusable from both the tool layer and instant commands.
 */

export interface NumberableElement {
  /** Accessibility role, e.g. "AXButton", "push button", "menu item". */
  role?: string;
  /** Control name / accessible label. */
  name?: string;
  /** Center point in capture (screenshot pixel) space. */
  x: number;
  y: number;
  /** Action verbs the element supports (press, click, ...). */
  actions?: string[];
}

export interface NumberedElement {
  n: number;
  role?: string;
  name?: string;
  x: number;
  y: number;
}

/** Badge list cap in the live view; keep numbering within it. */
export const MAX_NUMBERED_ELEMENTS = 32;

const INTERACTIVE_ROLE_PATTERN =
  /button|checkbox|radio|tab|link|menu.?item|combo.?box|slider|switch|toggle|text.?(field|input)|entry|popup|push|cell|row|list.?item|search.?field|segmented|dropdown|option|picker|menu.?button/i;

const CLICK_ACTION_PATTERN = /press|click|pick|activate|open|tap/i;

/** True when an element is worth numbering: interactive role or a click-like action. */
export function isNumberableElement(element: NumberableElement): boolean {
  if (element.role && INTERACTIVE_ROLE_PATTERN.test(element.role)) return true;
  const actions = element.actions ?? [];
  return actions.some((action) => CLICK_ACTION_PATTERN.test(action));
}

function dedupeKey(element: NumberableElement): string {
  const name = (element.name ?? "").trim().toLowerCase();
  return `${name}|${Math.round(element.x)}|${Math.round(element.y)}`;
}

/**
 * Filter, dedupe, sort (top-to-bottom, left-to-right) and number the
 * interactive elements. Numbers run 1..max in that order.
 */
export function numberElements(
  elements: NumberableElement[],
  max: number = MAX_NUMBERED_ELEMENTS,
): NumberedElement[] {
  const seen = new Set<string>();
  const kept: NumberableElement[] = [];
  for (const element of elements) {
    if (!isNumberableElement(element)) continue;
    if (!Number.isFinite(element.x) || !Number.isFinite(element.y)) continue;
    const key = dedupeKey(element);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(element);
  }
  kept.sort((a, b) => {
    // Row band of ~24 px so near-horizontal neighbours read left-to-right.
    const band = Math.round(a.y / 24) - Math.round(b.y / 24);
    if (band !== 0) return band;
    return a.x - b.x;
  });
  return kept.slice(0, Math.max(0, max)).map((element, index) => ({
    n: index + 1,
    ...(element.role ? { role: element.role } : {}),
    ...(element.name !== undefined ? { name: element.name } : {}),
    x: element.x,
    y: element.y,
  }));
}

/** Look up a numbered element by its number (1-based). */
export function findByNumber(elements: NumberedElement[], n: number): NumberedElement | undefined {
  return elements.find((element) => element.n === n);
}

/** Exact (trimmed, case-insensitive) control-name lookup for instant dispatch. */
export function findByName(
  elements: NumberedElement[],
  name: string,
): NumberedElement | undefined {
  const target = name.trim().toLowerCase();
  if (!target) return undefined;
  return elements.find(
    (element) => (element.name ?? "").trim().toLowerCase() === target,
  );
}
