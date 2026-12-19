/**
 * Guide mode (Freefall port): a session in which computer use never operates
 * the computer. The agent screenshots the screen, points at targets and
 * explains; the user does the clicking and typing.
 *
 * Freefall enforces this with a verb whitelist in code (GUIDE_VERBS): anything
 * not listed is refused on both the brain and the client side, so a verb added
 * later stays refused until it is listed here. The same fail-closed rule applies:
 * only GUIDE_MODE_ALLOWED_TOOLS pass; every other computer-use tool is refused
 * with a message that teaches the model what guide mode means.
 */

/** The only computer-use tools guide mode lets through (Freefall's SHOW_VERBS + say/wait, plus label_point and the read-only list_elements for numbered overlays). */
export const GUIDE_MODE_ALLOWED_TOOLS: readonly string[] = [
  "screenshot",
  "wait",
  "label_point",
  "list_elements",
];

const GUIDE_MODE_ALLOWED = new Set<string>(GUIDE_MODE_ALLOWED_TOOLS);

export function isGuideModeToolAllowed(toolName: string): boolean {
  return GUIDE_MODE_ALLOWED.has(String(toolName || "").trim());
}

/** Every computer-use tool guide mode refuses (for annotations and docs). */
export function guideModeRefusedTools(allowed: readonly string[]): readonly string[] {
  const allowedSet = new Set(allowed);
  return ["click", "double_click", "move_mouse", "drag", "scroll", "type_text", "keypress"].filter(
    (name) => !allowedSet.has(name),
  );
}

/**
 * The refusal the model sees when it calls an acting tool in guide mode. It
 * carries the whole lesson (Freefall repeats its guide note every turn): what
 * guide mode is, what to do instead, and how to turn it off.
 */
export function guideModeRefusal(toolName: string): string {
  return (
    `guide_mode_refused: ${toolName} did not run. Computer use is in Guide mode, where the agent ` +
    `never operates the computer: take a screenshot, point at the target in your reply and explain ` +
    `the steps, and the user does the clicking and typing. Do not retry this action. The user can ` +
    `turn Guide mode off under Settings > Built-in Tools > Computer use to let the agent act.`
  );
}

/**
 * The per-turn note appended to acting tool descriptions while guide mode is
 * on, so the model learns the mode before its first refusal (Freefall states
 * "Mode: guide. Nothing you write is executed" every turn).
 */
export const GUIDE_MODE_PROMPT_NOTE =
  "Mode: guide. Computer-use actions are refused while Guide mode is on: screenshot the screen, " +
  "point at the target and explain; the user does the clicking and typing.";
