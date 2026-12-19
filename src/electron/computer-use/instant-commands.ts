/**
 * Instant commands: a small, high-precision spoken/typed grammar that the voice-task fast
 * path matches BEFORE any model call. A match becomes ordinary computer-use
 * primitives (scroll / key chord / type / open app / screenshot / numbered
 * clicks) executed straight through the provider. Anything else (a phrase with
 * task words) returns null and is left to the model, as before.
 *
 * The matcher and planner are pure (no I/O) so they are tested without a microphone or a
 * screen. The executor takes the provider and platform by injection, so the flow is tested
 * with a fake provider.
 */
import type {
  ComputerUseHelperApp,
  ComputerUseHelperKeypressSpec,
  ComputerUseHelperWindow,
} from "./helper-runtime";
import { findByNumber, findByName, numberElements, type NumberedElement } from "./a11y-numbering";

export type InstantCommandKind =
  | "scroll"
  | "zoom"
  | "tab"
  | "press"
  | "type"
  | "open"
  | "undo"
  | "reload"
  | "newTab"
  | "find"
  | "repeat"
  | "screenshot"
  | "clickNamed"
  | "clickNumber";

export interface InstantCommand {
  readonly kind: InstantCommandKind;
  /** Direction / amount / chord / text / app name, depending on the kind. */
  readonly detail?: string;
  /** Scroll direction as -1 (up) or 1 (down); set only for scroll/repeat. */
  readonly direction?: 1 | -1;
  /** Number of notches (scroll) — one notch is a fixed line count. */
  readonly notches?: number;
  /** The original text, for logging. */
  readonly raw: string;
}

/** What the caller remembers between calls so "again" / "a little more" can repeat a scroll. */
export interface InstantCommandContext {
  readonly lastScroll?: { readonly dy: number; readonly atMs: number };
  /** Numbered elements from the last list_elements, so "click 2" can resolve. */
  readonly numberedElements?: NumberedElement[];
}

/** One notch of scroll: 3 lines of 40 px in capture space. */
const NOTCH_PX = 120;
const DEFAULT_NOTCHES = 3;
const MAX_NOTCHES = 30;
/** A "page" is most of the frame; 85% so a little context stays visible. */
const PAGE_FRACTION = 0.85;
/** "Again" repeats the last scroll only this close. */
export const REPEAT_WINDOW_MS = 15_000;
/** Type text longer than this is a sentence, not an instant command. */
export const MAX_TYPE_CHARS = 120;
/** A name the model would actually open, not a sentence. */
const MAX_OPEN_CHARS = 60;

// Words that make a phrase a task for the model rather than an instant command.
const TASKY =
  /\b(and|then|in|into|on|onto|to|with|for|from|at|about|after|before|until|so|that|which|if|the|a|an|my|please|can|could|would|should|start|make|write|run|open the)\b|[,;:!?]/i;
const ARTICLE = /^(please|hey|hi|freefall|thwork|work|agent|bot|co\s?work)\b/i;

function trimSpeech(text: string): string {
  return ARTICLE.exec(text.trim()) ? text.trim().replace(ARTICLE, "").trim() : text.trim();
}

export function matchInstantCommand(
  text: string,
  context?: InstantCommandContext,
): InstantCommand | null {
  const raw = text.trim();
  if (!raw) return null;
  const t = trimSpeech(raw).toLowerCase();
  if (!t) return null;

  const scroll = matchScroll(t);
  if (scroll) return scroll;

  if (t === "zoom in" || t === "zoom in a bit" || t === "bigger" || t === "make it bigger") {
    return { kind: "zoom", detail: "in", raw };
  }
  if (t === "zoom out" || t === "zoom out a bit" || t === "smaller" || t === "make it smaller") {
    return { kind: "zoom", detail: "out", raw };
  }
  if (t === "next tab") return { kind: "tab", detail: "next", raw };
  if (t === "previous tab" || t === "last tab" || t === "prev tab") {
    return { kind: "tab", detail: "prev", raw };
  }
  if (t === "undo" || t === "undo that") return { kind: "undo", raw };
  if (t === "reload" || t === "refresh") return { kind: "reload", raw };
  if (t === "new tab") return { kind: "newTab", raw };
  if (t === "find" || t === "open the find bar" || t === "search in this page") {
    return { kind: "find", raw };
  }

  if (
    t === "screenshot" ||
    t === "take a screenshot" ||
    t === "capture the screen" ||
    t === "capture screen"
  ) {
    return { kind: "screenshot", raw };
  }

  const click = matchClick(raw, context);
  if (click) return click;

  const type = matchType(t, raw);
  if (type) return type;

  const open = matchOpen(raw);
  if (open) return open;

  const press = matchPress(t, raw);
  if (press) return press;

  if (t === "again") {
    if (!context?.lastScroll) return null;
    return { kind: "repeat", detail: "same", raw };
  }
  if (t === "a little more" || t === "a bit more" || t === "bit more") {
    if (!context?.lastScroll) return null;
    return { kind: "repeat", detail: "half", raw };
  }

  return null;
}

function matchScroll(t: string): InstantCommand | null {
  const down =
    t === "scroll down" ||
    t === "scroll down a bit" ||
    t === "scroll down a little" ||
    t === "page down" ||
    t === "down a bit";
  const up =
    t === "scroll up" ||
    t === "scroll up a bit" ||
    t === "scroll up a little" ||
    t === "page up" ||
    t === "up a bit";
  if (down || up) {
    const page = t.includes("page") && !t.includes("a bit") && !t.includes("a little");
    return {
      kind: "scroll",
      detail: page ? "page" : "notch",
      direction: down ? 1 : -1,
      notches: page ? undefined : DEFAULT_NOTCHES,
      raw: t,
    };
  }
  // "scroll down 2" / "scroll up 5"
  const nums = /^(scroll (up|down)) (\d{1,2})$/.exec(t);
  if (nums) {
    const notches = Math.max(1, Math.min(MAX_NOTCHES, Number(nums[3])));
    return {
      kind: "scroll",
      detail: "notch",
      direction: nums[2] === "down" ? 1 : -1,
      notches,
      raw: t,
    };
  }
  return null;
}

function matchType(t: string, raw: string): InstantCommand | null {
  if (TASKY.test(raw)) return null;
  const m = /^type (.+)$/.exec(t);
  if (!m) return null;
  const target = m[1].trim();
  // Drop a leading quoted word and trailing period; keep the inner text.
  const unquoted = target.replace(/^["']|["'.]$/g, "").trim();
  const text = (unquoted || target).slice(0, MAX_TYPE_CHARS);
  if (!text) return null;
  if (/\n/.test(text)) return null; // a line break would press Return and can send a message
  return { kind: "type", detail: text, raw: t };
}

function matchOpen(raw: string): InstantCommand | null {
  if (TASKY.test(raw)) return null;
  const m = /^open (?:the )?(.+)$/.exec(raw.trim());
  if (!m) return null;
  const name = m[1].trim().replace(/\.+$/, "");
  if (!name || name.length > MAX_OPEN_CHARS) return null;
  // A bare domain or URL is not an app; leave it to the model/browser.
  if (/^https?|^www\.|^\S+\.\S+$/.test(name) && name.includes(".")) return null;
  if (/[{};]/.test(name)) return null;
  return { kind: "open", detail: name, raw };
}

/** "press <modifier(s)> <key>" / "press <key>". Modifiers: cmd/command, ctrl/control, option/alt, shift. */
function matchPress(t: string, raw: string): InstantCommand | null {
  if (TASKY.test(raw)) return null;
  const m = /^press (.+)$/.exec(t);
  if (!m) return null;
  const parts = m[1].split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  const key = parts[parts.length - 1];
  const mods = parts.slice(0, -1);
  if (!/^[\w-]+$/.test(key)) return null;
  for (const mod of mods) {
    if (!/^(cmd|command|ctrl|control|option|alt|shift)$/.test(mod)) return null;
  }
  return { kind: "press", detail: `${mods.join("+")}${mods.length ? "+" : ""}${key}`, raw: t };
}

/**
 * "click/tap <name>" targets a control by its accessibility name (opensky style,
 * resolved against the live a11y tree), and "click/tap <number>" targets a control
 * by its number when the caller already holds a numbered element list.
 */
const CLICK_TARGET = /^(?:click|tap)\s+(.+)$/i;
function matchClick(raw: string, context?: InstantCommandContext): InstantCommand | null {
  if (TASKY.test(raw)) return null;
  const m = CLICK_TARGET.exec(raw.trim());
  if (!m) return null;
  const target = m[1].trim();
  if (/^\d{1,2}$/.test(target)) {
    if (!context?.numberedElements?.length) return null;
    return { kind: "clickNumber", detail: target, raw };
  }
  const name = target.replace(/\.+$/, "").trim();
  if (!name || name.length > MAX_OPEN_CHARS) return null;
  if (!/^[\w .&'-]+$/.test(name)) return null;
  return { kind: "clickNamed", detail: name, raw };
}

/** Concrete provider operations for a matched command on a platform. */
export type InstantPlan =
  | { readonly verb: "scroll"; readonly dy: number }
  | { readonly verb: "press"; readonly keyText: string; readonly modifiers: string[] }
  | { readonly verb: "type"; readonly text: string }
  | { readonly verb: "openApp"; readonly name: string }
  | { readonly verb: "screenshot" }
  | { readonly verb: "clickElement"; readonly name: string }
  | { readonly verb: "clickNumber"; readonly n: number };

function modifierFor(token: string, platform: NodeJS.Platform): string | null {
  switch (token) {
    case "cmd":
    case "command":
      return platform === "darwin" ? "command" : "control";
    case "ctrl":
    case "control":
      return "control";
    case "option":
    case "alt":
      return platform === "darwin" ? "option" : "alt";
    case "shift":
      return "shift";
    default:
      return null;
  }
}

/** The primary chord modifier for editing shortcuts: command on macOS, control elsewhere. */
function primary(platform: NodeJS.Platform): string {
  return platform === "darwin" ? "command" : "control";
}

function pressChord(
  kind: InstantCommandKind,
  platform: NodeJS.Platform,
): {
  keyText: string;
  modifiers: string[];
} {
  switch (kind) {
    case "tab":
      return { keyText: "tab", modifiers: ["control"] };
    case "undo":
      return { keyText: "z", modifiers: [primary(platform)] };
    case "reload":
      return { keyText: "r", modifiers: [primary(platform)] };
    case "newTab":
      return { keyText: "t", modifiers: [primary(platform)] };
    case "find":
      return { keyText: "f", modifiers: [primary(platform)] };
    default:
      throw new Error(`No key chord for instant kind ${kind}`);
  }
}

export function planInstantCommand(
  cmd: InstantCommand,
  platform: NodeJS.Platform,
  frameHeightPx?: number,
): InstantPlan {
  switch (cmd.kind) {
    case "scroll": {
      let dy: number;
      if (cmd.detail === "page") {
        const h = frameHeightPx ?? 1080;
        dy = Math.round(h * PAGE_FRACTION) * (cmd.direction ?? 1);
      } else {
        dy = NOTCH_PX * (cmd.notches ?? DEFAULT_NOTCHES) * (cmd.direction ?? 1);
      }
      return { verb: "scroll", dy };
    }
    case "repeat": {
      const base = NOTCH_PX * (cmd.detail === "half" ? DEFAULT_NOTCHES / 2 : DEFAULT_NOTCHES);
      return { verb: "scroll", dy: Math.round(base) };
    }
    case "zoom": {
      const inZoom = cmd.detail === "in";
      return { verb: "press", keyText: inZoom ? "=" : "-", modifiers: [primary(platform)] };
    }
    case "tab": {
      const mods = ["control"];
      if (cmd.detail === "prev") mods.push("shift");
      return { verb: "press", keyText: "tab", modifiers: mods };
    }
    case "undo":
    case "reload":
    case "newTab":
    case "find":
      return { verb: "press", ...pressChord(cmd.kind, platform) };
    case "press": {
      const chord = cmd.detail ?? "";
      const tokens = chord.split("+").filter(Boolean);
      const key = tokens[tokens.length - 1];
      const mods = tokens
        .slice(0, -1)
        .map((tok) => modifierFor(tok.toLowerCase(), platform))
        .filter((v): v is string => v !== null);
      return { verb: "press", keyText: key, modifiers: mods };
    }
    case "type":
      return { verb: "type", text: cmd.detail ?? "" };
    case "open":
      return { verb: "openApp", name: cmd.detail ?? "" };
    case "screenshot":
      return { verb: "screenshot" };
    case "clickNamed":
      return { verb: "clickElement", name: cmd.detail ?? "" };
    case "clickNumber":
      return { verb: "clickNumber", n: Number(cmd.detail ?? "0") };
    default:
      throw new Error(`Cannot plan instant command ${JSON.stringify(cmd)}`);
  }
}

/**
 * Offline risk floor (mirrors Freefall's "floor"): a plain one-line type into a focused field
 * is safe; a type that would press a line break, or carry credential/payment/identity stems,
 * is not, and must not be executed on the fast path.
 */
const RISKY_TYPE_STEMS =
  /(delete|send|submit|pay(ment)?|purchase|buy|password|credential|login|sign in|sign in to|confirm|erase|permanently)/i;

export function isInstantPlanSafe(plan: InstantPlan): { safe: boolean; reason?: "unsafe_type" } {
  if (plan.verb === "type") {
    if (/\n/.test(plan.text)) return { safe: false, reason: "unsafe_type" };
    if (plan.text.length > MAX_TYPE_CHARS) return { safe: false, reason: "unsafe_type" };
    if (RISKY_TYPE_STEMS.test(plan.text)) return { safe: false, reason: "unsafe_type" };
  }
  return { safe: true };
}

/** The provider surface the executor needs, so callers can inject a fake. */
export interface InstantCommandProvider extends Pick<
  import("./provider").ComputerUseProvider,
  | "getFrontmost"
  | "listWindows"
  | "listApps"
  | "scrollAtPoint"
  | "typeText"
  | "pressKeys"
  | "activateApp"
  | "screenshot"
  | "mouseClick"
  | "axListElements"
> {}

export interface InstantCommandDeps {
  readonly provider: InstantCommandProvider;
  readonly platform?: NodeJS.Platform;
  /** Optional permission/privacy gate the caller owns (computer-use must be ready). */
  readonly ensureReady?: () => Promise<void> | void;
  readonly now?: () => number;
}

export interface InstantCommandOutcome {
  readonly handled: boolean;
  readonly executed: boolean;
  readonly label?: string;
  readonly reason?:
    | "not_a_command"
    | "unsafe_type"
    | "no_target"
    | "unknown_app"
    | "no_element_list"
    | "element_not_found"
    | "provider_error";
  /** For the caller to remember as lastScroll so "again" works. */
  readonly scrollDeltaForRepeat?: number;
  /** PNG payload of the current frame, present on screenshot outcomes. */
  readonly screenshotPngBase64?: string;
  readonly screenshotWidth?: number;
  readonly screenshotHeight?: number;
}

function resolvedPlatform(deps: InstantCommandDeps): NodeJS.Platform {
  return deps.platform ?? process.platform;
}

async function resolveTarget(deps: InstantCommandDeps): Promise<{
  pid: number;
  windowId?: number;
} | null> {
  const frontmost = await deps.provider.getFrontmost();
  if (!frontmost || typeof frontmost.pid !== "number") return null;
  if (typeof frontmost.windowId === "number")
    return { pid: frontmost.pid, windowId: frontmost.windowId };
  const windows = await deps.provider.listWindows(frontmost.pid);
  const focused =
    windows.find((w) => w.isFocused && !w.isMinimized) ??
    windows.find((w) => w.isMain && !w.isMinimized) ??
    windows.find((w) => !w.isMinimized);
  if (!focused) return { pid: frontmost.pid };
  return { pid: frontmost.pid, windowId: focused.windowId };
}

async function scrollFrame(
  deps: InstantCommandDeps,
  pid: number,
  windowId: number | undefined,
): Promise<{ x: number; y: number; width: number; height: number } | null> {
  const windows = await deps.provider.listWindows(pid);
  const win: ComputerUseHelperWindow | undefined =
    windows.find((w) => w.windowId === windowId && !w.isMinimized) ??
    windows.find((w) => w.isFocused && !w.isMinimized) ??
    windows.find((w) => w.isMain && !w.isMinimized);
  if (!win) return null;
  const sf = win.scaleFactor || 1;
  const width = Math.round(win.framePoints.w * sf);
  const height = Math.round(win.framePoints.h * sf);
  return { x: Math.round(width / 2), y: Math.round(height / 2), width, height };
}

async function windowIdFor(
  deps: InstantCommandDeps,
  pid: number,
  windowId: number | undefined,
): Promise<number | undefined> {
  if (windowId !== undefined) return windowId;
  const windows = await deps.provider.listWindows(pid);
  const focused =
    windows.find((w) => w.isFocused && !w.isMinimized) ??
    windows.find((w) => w.isMain && !w.isMinimized) ??
    windows.find((w) => !w.isMinimized);
  return focused?.windowId;
}

/** One click at a capture-space point inside the target window's frame. */
async function clickAt(
  deps: InstantCommandDeps,
  target: { pid: number; windowId?: number },
  x: number,
  y: number,
): Promise<InstantCommandOutcome> {
  const windowId = await windowIdFor(deps, target.pid, target.windowId);
  if (windowId === undefined) return { handled: false, executed: false, reason: "no_target" };
  const frame = await scrollFrame(deps, target.pid, windowId);
  if (!frame) return { handled: false, executed: false, reason: "no_target" };
  await deps.provider.mouseClick({
    windowId,
    pid: target.pid,
    x,
    y,
    captureWidth: frame.width,
    captureHeight: frame.height,
  });
  return { handled: false, executed: true };
}

export async function runInstantCommand(
  text: string,
  deps: InstantCommandDeps,
  context?: InstantCommandContext,
): Promise<InstantCommandOutcome> {
  const command = matchInstantCommand(text, context);
  if (!command) return { handled: false, executed: false, reason: "not_a_command" };

  const platform = resolvedPlatform(deps);
  let plan: InstantPlan;
  if (command.kind === "repeat") {
    const last = context?.lastScroll;
    if (!last) return { handled: false, executed: false, reason: "not_a_command" };
    plan = {
      verb: "scroll",
      dy: Math.round(last.dy * (command.detail === "half" ? 0.5 : 1)),
    };
  } else {
    plan = planInstantCommand(command, platform);
  }

  const safety = isInstantPlanSafe(plan);
  if (!safety.safe) {
    return { handled: false, executed: false, reason: safety.reason ?? "unsafe_type" };
  }

  await deps.ensureReady?.();

  try {
    switch (plan.verb) {
      case "type": {
        const target = await resolveTarget(deps);
        if (!target) return { handled: true, executed: false, reason: "no_target" };
        await deps.provider.typeText(plan.text, target.pid, target.windowId);
        return { handled: true, executed: true, label: `Typed “${truncate(plan.text)}”` };
      }
      case "press": {
        const target = await resolveTarget(deps);
        if (!target) return { handled: true, executed: false, reason: "no_target" };
        const spec: ComputerUseHelperKeypressSpec & { windowId?: number } = {
          pid: target.pid,
          keyText: plan.keyText,
          ...(plan.modifiers.length ? { modifiers: plan.modifiers } : {}),
          ...(target.windowId !== undefined ? { windowId: target.windowId } : {}),
        };
        await deps.provider.pressKeys(spec);
        return { handled: true, executed: true, label: `Pressed ${describeChord(plan)}` };
      }
      case "scroll": {
        const target = await resolveTarget(deps);
        if (!target || target.windowId === undefined) {
          return { handled: true, executed: false, reason: "no_target" };
        }
        const frame = await scrollFrame(deps, target.pid, target.windowId);
        if (!frame) return { handled: true, executed: false, reason: "no_target" };
        await deps.provider.scrollAtPoint({
          windowId: target.windowId,
          pid: target.pid,
          x: frame.x,
          y: frame.y,
          captureWidth: frame.width,
          captureHeight: frame.height,
          scrollX: 0,
          scrollY: plan.dy,
        });
        return {
          handled: true,
          executed: true,
          label: plan.dy < 0 ? "Scrolled up" : "Scrolled down",
          scrollDeltaForRepeat: plan.dy,
        };
      }
      case "openApp": {
        const apps: ComputerUseHelperApp[] = await deps.provider.listApps();
        const q = plan.name.toLowerCase();
        const match = apps.find(
          (a) =>
            a.bundleId?.toLowerCase() === q ||
            a.appName.toLowerCase() === q ||
            a.appName.toLowerCase().includes(q),
        );
        if (!match) return { handled: true, executed: false, reason: "unknown_app" };
        await deps.provider.activateApp(match.pid);
        return { handled: true, executed: true, label: `Opened ${match.appName}` };
      }
      case "screenshot": {
        const target = await resolveTarget(deps);
        if (!target) return { handled: true, executed: false, reason: "no_target" };
        const windowId = await windowIdFor(deps, target.pid, target.windowId);
        if (windowId === undefined) return { handled: true, executed: false, reason: "no_target" };
        const payload = await deps.provider.screenshot(windowId);
        return {
          handled: true,
          executed: true,
          label: "Screenshot captured",
          screenshotPngBase64: payload.pngBase64,
          screenshotWidth: payload.width,
          screenshotHeight: payload.height,
        };
      }
      case "clickElement": {
        const target = await resolveTarget(deps);
        if (!target) return { handled: true, executed: false, reason: "no_target" };
        if (!deps.provider.axListElements) {
          return { handled: true, executed: false, reason: "no_element_list" };
        }
        const described = await deps.provider.axListElements({
          pid: target.pid,
          windowId: target.windowId,
        });
        const mapped = described
          .filter(
            (element) =>
              element.found !== false &&
              typeof element.x === "number" &&
              typeof element.y === "number",
          )
          .map((element) => ({
            ...(element.role ? { role: element.role } : {}),
            ...(element.title ? { name: element.title } : {}),
            ...(element.actions ? { actions: element.actions } : {}),
            x: element.x,
            y: element.y,
          }));
        const numbered = numberElements(
          mapped.filter(
            (element): element is (typeof mapped)[number] & { x: number; y: number } =>
              typeof element.x === "number" && typeof element.y === "number",
          ),
        );
        const hit = findByName(numbered, plan.name);
        if (!hit) return { handled: true, executed: false, reason: "element_not_found" };
        const outcome = await clickAt(deps, target, hit.x, hit.y);
        return outcome.executed
          ? { ...outcome, label: `Clicked ${truncate(hit.name ?? plan.name)}` }
          : outcome;
      }
      case "clickNumber": {
        const hit = context?.numberedElements
          ? findByNumber(context.numberedElements, plan.n)
          : undefined;
        // Without a numbering context this is just a phrase; leave it to the model.
        if (!hit) return { handled: false, executed: false, reason: "not_a_command" };
        const target = await resolveTarget(deps);
        if (!target) return { handled: true, executed: false, reason: "no_target" };
        const outcome = await clickAt(deps, target, hit.x, hit.y);
        return outcome.executed
          ? { ...outcome, label: `Clicked ${hit.name ?? `number ${hit.n}`}` }
          : outcome;
      }
      default:
        return { handled: false, executed: false, reason: "not_a_command" };
    }
  } catch {
    return { handled: true, executed: false, reason: "provider_error" };
  }
}

function describeChord(plan: Extract<InstantPlan, { verb: "press" }>): string {
  return [
    ...plan.modifiers.map((m) => m.slice(0, 4).toUpperCase()),
    plan.keyText.toUpperCase(),
  ].join("+");
}

function truncate(text: string): string {
  return text.length > 40 ? `${text.slice(0, 39).trimEnd()}…` : text;
}
