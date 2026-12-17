import { describe, expect, it } from "vitest";
import {
  matchInstantCommand,
  planInstantCommand,
  isInstantPlanSafe,
  runInstantCommand,
  type InstantCommandDeps,
  type InstantCommandProvider,
} from "../instant-commands";

interface Call {
  method: string;
  args: unknown[];
}

function fakeProvider(overrides: Partial<InstantCommandProvider> = {}): {
  provider: InstantCommandProvider;
  calls: Call[];
} {
  const calls: Call[] = [];
  const rec = <T>(method: string) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
      return Promise.resolve(undefined as T);
    };
  const provider: InstantCommandProvider = {
    getFrontmost: () =>
      Promise.resolve({ appName: "Safari", bundleId: "com.apple.Safari", pid: 1234, windowId: 9 }),
    listWindows: () =>
      Promise.resolve([
        {
          windowId: 9,
          title: "Safari",
          framePoints: { x: 0, y: 0, w: 1440, h: 900 },
          scaleFactor: 2,
          isMinimized: false,
          isOnscreen: true,
          isMain: true,
          isFocused: true,
        },
      ]),
    listApps: () =>
      Promise.resolve([
        { appName: "Safari", bundleId: "com.apple.Safari", pid: 1234 },
        { appName: "Mail", bundleId: "com.apple.mail", pid: 5555 },
      ]),
    scrollAtPoint: rec("scrollAtPoint"),
    typeText: rec("typeText"),
    pressKeys: rec("pressKeys"),
    activateApp: rec("activateApp"),
    screenshot: (windowId: number) => {
      calls.push({ method: "screenshot", args: [windowId] });
      return Promise.resolve({ pngBase64: "aGk=", width: 2880, height: 1800, scaleFactor: 2 });
    },
    mouseClick: rec("mouseClick"),
    axListElements: () =>
      Promise.resolve([
        { found: true, role: "AXButton", title: "Save", x: 100, y: 200, actions: ["press"] },
        { found: true, role: "AXButton", title: "Open", x: 300, y: 200, actions: ["press"] },
        { found: true, role: "AXStaticText", title: "Label", x: 500, y: 400 },
      ]),
    ...overrides,
  };
  return { provider, calls };
}

describe("matchInstantCommand", () => {
  it("matches a plain scroll", () => {
    const cmd = matchInstantCommand("scroll down");
    expect(cmd?.kind).toBe("scroll");
    expect(cmd?.direction).toBe(1);
  });
  it("matches a page scroll", () => {
    expect(matchInstantCommand("page down")?.detail).toBe("page");
  });
  it("matches zoom in", () => {
    expect(matchInstantCommand("zoom in")?.kind).toBe("zoom");
    expect(matchInstantCommand("zoom in")?.detail).toBe("in");
  });
  it("matches next tab", () => {
    expect(matchInstantCommand("next tab")?.kind).toBe("tab");
  });
  it("matches a key chord", () => {
    expect(matchInstantCommand("press command t")?.kind).toBe("press");
  });
  it("matches type with the quoted text", () => {
    expect(matchInstantCommand('type "hello world"')?.detail).toBe("hello world");
  });
  it("matches open an app", () => {
    expect(matchInstantCommand("open mail")?.kind).toBe("open");
    expect(matchInstantCommand("open mail")?.detail).toBe("mail");
  });
  it("rejects a task-looking phrase (tasky words)", () => {
    expect(matchInstantCommand("scroll down and click save")).toBeNull();
  });
  it("rejects a bare domain for open (left to the browser/model)", () => {
    expect(matchInstantCommand("open example.com")).toBeNull();
  });
  it("rejects a multi-sentence task", () => {
    expect(matchInstantCommand("open the settings and turn on dark mode")).toBeNull();
  });
  it("matches again only with a prior scroll", () => {
    expect(matchInstantCommand("again")).toBeNull();
    expect(
      matchInstantCommand("again", { lastScroll: { dy: 120, atMs: Date.now() } })?.kind,
    ).toBe("repeat");
  });
  it("matches a screenshot command", () => {
    expect(matchInstantCommand("screenshot")?.kind).toBe("screenshot");
    expect(matchInstantCommand("take a screenshot")?.kind).toBe("screenshot");
  });
  it("matches click by name", () => {
    const cmd = matchInstantCommand("click Save");
    expect(cmd?.kind).toBe("clickNamed");
    expect(cmd?.detail).toBe("Save");
  });
  it("matches click by number only with a numbered context", () => {
    expect(matchInstantCommand("click 2")).toBeNull();
    const cmd = matchInstantCommand("click 2", {
      numberedElements: [{ n: 2, name: "Open", x: 1, y: 1 }],
    });
    expect(cmd?.kind).toBe("clickNumber");
    expect(cmd?.detail).toBe("2");
  });
  it("rejects a click with a tasky phrase", () => {
    expect(matchInstantCommand("click save and close")).toBeNull();
  });
});

describe("planInstantCommand", () => {
  it("plans a mac zoom-in as command + =", () => {
    const cmd = matchInstantCommand("zoom in");
    expect(planInstantCommand(cmd!, "darwin")).toEqual({
      verb: "press",
      keyText: "=",
      modifiers: ["command"],
    });
  });
  it("plans a windows undo as control + z", () => {
    const cmd = matchInstantCommand("undo");
    expect(planInstantCommand(cmd!, "win32")).toEqual({
      verb: "press",
      keyText: "z",
      modifiers: ["control"],
    });
  });
  it("plans a notch scroll as a positive dy", () => {
    const cmd = matchInstantCommand("scroll down");
    expect(planInstantCommand(cmd!, "darwin")).toEqual({ verb: "scroll", dy: 360 });
  });
  it("plans a page scroll from the frame height", () => {
    const cmd = matchInstantCommand("page down");
    expect(planInstantCommand(cmd!, "darwin", 1000)).toEqual({ verb: "scroll", dy: 850 });
  });
  it("plans previous tab with shift", () => {
    const cmd = matchInstantCommand("previous tab");
    expect(planInstantCommand(cmd!, "darwin")).toEqual({
      verb: "press",
      keyText: "tab",
      modifiers: ["control", "shift"],
    });
  });
  it("plans screenshot, clickElement and clickNumber", () => {
    expect(planInstantCommand(matchInstantCommand("screenshot")!, "darwin")).toEqual({
      verb: "screenshot",
    });
    expect(planInstantCommand(matchInstantCommand("click Save")!, "darwin")).toEqual({
      verb: "clickElement",
      name: "Save",
    });
    expect(
      planInstantCommand(
        matchInstantCommand("click 2", { numberedElements: [{ n: 2, x: 0, y: 0 }] })!,
        "darwin",
      ),
    ).toEqual({ verb: "clickNumber", n: 2 });
  });
});

describe("isInstantPlanSafe", () => {
  it("clears a plain type", () => {
    expect(isInstantPlanSafe({ verb: "type", text: "hello" }).safe).toBe(true);
  });
  it("refuses a type that would press a line break", () => {
    expect(isInstantPlanSafe({ verb: "type", text: "line one\nline two" }).safe).toBe(false);
  });
  it("refuses a type carrying a risky stem (send)", () => {
    expect(isInstantPlanSafe({ verb: "type", text: "send this now" }).safe).toBe(false);
  });
  it("clears a press chord", () => {
    expect(isInstantPlanSafe({ verb: "press", keyText: "t", modifiers: ["command"] }).safe).toBe(
      true,
    );
  });
  it("clears screenshot and click plans", () => {
    expect(isInstantPlanSafe({ verb: "screenshot" }).safe).toBe(true);
    expect(isInstantPlanSafe({ verb: "clickElement", name: "Save" }).safe).toBe(true);
    expect(isInstantPlanSafe({ verb: "clickNumber", n: 2 }).safe).toBe(true);
  });
});

describe("runInstantCommand", () => {
  it("executes a scroll through the provider", async () => {
    const { provider, calls } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("scroll down", deps);
    expect(outcome.handled).toBe(true);
    expect(outcome.executed).toBe(true);
    const scroll = calls.find((c) => c.method === "scrollAtPoint");
    expect(scroll).toBeDefined();
    // Center of a 1440x900 @2x window: capture 2880x1800, center (1440, 900).
    expect(scroll!.args[0]).toMatchObject({ pid: 1234, windowId: 9, scrollY: 360 });
  });
  it("executes a key chord through pressKeys", async () => {
    const { provider, calls } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    await runInstantCommand("next tab", deps);
    const press = calls.find((c) => c.method === "pressKeys");
    expect(press!.args[0]).toMatchObject({
      pid: 1234,
      windowId: 9,
      keyText: "tab",
      modifiers: ["control"],
    });
  });
  it("opens an app by name", async () => {
    const { provider, calls } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("open mail", deps);
    expect(outcome.executed).toBe(true);
    const activate = calls.find((c) => c.method === "activateApp");
    expect(activate!.args[0]).toBe(5555);
  });
  it("escalates an unsafe type instead of executing", async () => {
    const { provider, calls } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("type send this now", deps);
    expect(outcome.handled).toBe(false);
    expect(outcome.reason).toBe("unsafe_type");
    expect(calls.find((c) => c.method === "typeText")).toBeUndefined();
  });
  it("returns not_a_command for a task phrase", async () => {
    const { provider } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("open the settings and turn on dark mode", deps);
    expect(outcome.handled).toBe(false);
    expect(outcome.reason).toBe("not_a_command");
  });
  it("repeats the last scroll with again", async () => {
    const { provider, calls } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const first = await runInstantCommand("scroll down", deps);
    const again = await runInstantCommand(
      "again",
      deps,
      { lastScroll: { dy: first.scrollDeltaForRepeat ?? 360, atMs: Date.now() } },
    );
    expect(again.executed).toBe(true);
    expect(calls.filter((c) => c.method === "scrollAtPoint")).toHaveLength(2);
  });
  it("reports a provider error without throwing", async () => {
    const { provider } = fakeProvider({
      pressKeys: () => Promise.reject(new Error("no window")),
    });
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("next tab", deps);
    expect(outcome.handled).toBe(true);
    expect(outcome.executed).toBe(false);
    expect(outcome.reason).toBe("provider_error");
  });
  it("captures a screenshot through the provider", async () => {
    const { provider, calls } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("screenshot", deps);
    expect(outcome.executed).toBe(true);
    expect(outcome.screenshotPngBase64).toBe("aGk=");
    expect(outcome.screenshotWidth).toBe(2880);
    expect(calls.find((c) => c.method === "screenshot")).toBeDefined();
  });
  it("clicks an element by name through the a11y tree", async () => {
    const { provider, calls } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("click Open", deps);
    expect(outcome.executed).toBe(true);
    expect(outcome.label).toContain("Open");
    const click = calls.find((c) => c.method === "mouseClick");
    expect(click!.args[0]).toMatchObject({ pid: 1234, windowId: 9, x: 300, y: 200 });
  });
  it("reports element_not_found for an unknown name", async () => {
    const { provider } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("click Missing", deps);
    expect(outcome.handled).toBe(true);
    expect(outcome.executed).toBe(false);
    expect(outcome.reason).toBe("element_not_found");
  });
  it("clicks a numbered element when the context carries one", async () => {
    const { provider, calls } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("click 1", deps, {
      numberedElements: [{ n: 1, name: "Save", x: 100, y: 200 }],
    });
    expect(outcome.executed).toBe(true);
    const click = calls.find((c) => c.method === "mouseClick");
    expect(click!.args[0]).toMatchObject({ x: 100, y: 200 });
  });
  it("leaves click <number> to the model without a numbered context", async () => {
    const { provider } = fakeProvider();
    const deps: InstantCommandDeps = { provider, platform: "darwin" };
    const outcome = await runInstantCommand("click 2", deps);
    expect(outcome.handled).toBe(false);
    expect(outcome.reason).toBe("not_a_command");
  });
});
