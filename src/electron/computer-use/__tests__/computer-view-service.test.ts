import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ComputerViewService } from "../computer-view-service";
import { COMPUTER_VIEW_LIVE_POLL_MS, COMPUTER_VIEW_POLL_MS } from "../../../shared/computer-view";

const makeService = (overrides: Record<string, unknown> = {}) => {
  const deps = {
    encodeFrame: vi.fn((png: Buffer) => ({
      dataUrl: `data:image/jpeg;base64,${png.toString("base64")}`,
      width: 960,
      height: 600,
    })),
    captureBrowser: vi.fn(async () => ({ png: Buffer.from("page"), label: "Example" })),
    setBrowserPaused: vi.fn(),
    logEvent: vi.fn(),
    notify: vi.fn(),
    ...overrides,
  };
  return { service: new ComputerViewService(deps as Any), deps };
};

describe("ComputerViewService", () => {
  it("revokes the viewer before resuming agent actions on every hand-back path", () => {
    const { service, deps } = makeService();
    service.bindEnvironment("owner", "shared-computer");
    service.bindEnvironment("peer", "shared-computer");
    const revokeViewer = vi.fn(() => {
      expect(() => service.assertNotHeld("peer")).toThrow(/taken over/);
    });
    service.configure({ revokeViewer });
    service.takeOver("owner");
    expect(() => service.handBack("peer")).toThrow(/task that took control/);
    expect(revokeViewer).not.toHaveBeenCalled();
    service.handBack("owner");
    expect(revokeViewer).toHaveBeenCalledWith("owner");
    expect(revokeViewer.mock.invocationCallOrder[0]).toBeLessThan(
      deps.setBrowserPaused.mock.invocationCallOrder.at(-1)!,
    );
    expect(() => service.assertNotHeld("peer")).not.toThrow();
  });

  it("keeps agent input blocked if viewer revocation fails", () => {
    const { service } = makeService({
      revokeViewer: () => {
        throw new Error("viewer busy");
      },
    });
    service.takeOver("owner");
    expect(() => service.handBack("owner")).toThrow("viewer busy");
    expect(() => service.assertNotHeld("owner")).toThrow(/taken over/);
  });

  it("revokes a viewer before forgetting a task", () => {
    const revokeViewer = vi.fn();
    const { service } = makeService({ revokeViewer });
    service.takeOver("owner");
    service.clearTask("owner");
    expect(revokeViewer).toHaveBeenCalledWith("owner");
    expect(service.isHeldByPerson("owner")).toBe(false);
  });

  it("retains takeover ownership when the physical computer is bound after takeover", () => {
    const { service } = makeService();
    service.takeOver("t1");
    service.bindEnvironment("t1", "new-computer");
    service.bindEnvironment("peer", "new-computer");
    expect(service.ownsControl("t1")).toBe(true);
    expect(service.ownsControl("peer")).toBe(false);
    expect(() => service.assertNotHeld("peer")).toThrow(/taken over/);
    service.handBack("t1");
    expect(service.isHeldByPerson("peer")).toBe(false);
  });
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the latest frame a tool captured and reports it", () => {
    const { service, deps } = makeService();
    service.publishFrame(
      "t1",
      "this_computer",
      Buffer.from("shot").toString("base64"),
      "Safari — Cart",
    );
    const state = service.getState("t1");
    expect(state.status).toBe("working");
    expect(state.surface).toBe("this_computer");
    expect(state.frame?.label).toBe("Safari — Cart");
    expect(state.frame?.dataUrl).toContain("data:image/jpeg");
    expect(deps.notify).toHaveBeenLastCalledWith(expect.objectContaining({ taskId: "t1" }));
  });

  it("refuses the bot's actions and captures nothing while the person has control", () => {
    const { service, deps } = makeService();
    service.takeOver("t1");
    expect(service.isHeldByPerson("t1")).toBe(true);
    expect(deps.setBrowserPaused).toHaveBeenCalledWith("t1", true);
    expect(deps.logEvent).toHaveBeenCalledWith("t1", "computer_taken_over", {});
    expect(() => service.assertNotHeld("t1")).toThrow(/taken over/);
    service.publishFrame("t1", "browser", Buffer.from("x"));
    expect(service.getState("t1").frame).toBeUndefined();

    service.handBack("t1");
    expect(service.isHeldByPerson("t1")).toBe(false);
    expect(deps.setBrowserPaused).toHaveBeenLastCalledWith("t1", false);
    expect(() => service.assertNotHeld("t1")).not.toThrow();
  });

  it("records a bot's request to take over, trimmed, until the person takes over", () => {
    const { service, deps } = makeService();
    service.requestTakeover("t1", `  Approve the  2FA prompt ${"x".repeat(400)}`);
    const request = service.getState("t1").takeoverRequest;
    expect(request?.reason.startsWith("Approve the 2FA prompt")).toBe(true);
    expect(request?.reason.length).toBeLessThanOrEqual(300);
    expect(deps.logEvent).toHaveBeenCalledWith(
      "t1",
      "computer_takeover_requested",
      expect.objectContaining({ reason: expect.any(String) }),
    );
    service.takeOver("t1");
    expect(service.getState("t1").takeoverRequest).toBeUndefined();
  });

  it("keeps a take-over and the last frame when the bot's run ends", () => {
    const { service } = makeService();
    service.publishFrame("t1", "browser", Buffer.from("x"));
    service.noteTaskEnded("t1");
    expect(service.getState("t1").status).toBe("idle");
    expect(service.getState("t1").frame).toBeDefined();
    service.takeOver("t1");
    service.noteTaskEnded("t1");
    expect(service.isHeldByPerson("t1")).toBe(true);
  });

  it("captures the browser on a timer only while someone watches it working", async () => {
    const { service, deps } = makeService();
    service.noteWorking("t1", "browser");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_POLL_MS * 2);
    expect(deps.captureBrowser).not.toHaveBeenCalled();

    service.watch("t1");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_POLL_MS);
    expect(deps.captureBrowser).toHaveBeenCalledTimes(1);
    expect(service.getState("t1").frame?.label).toBe("Example");

    service.unwatch("t1");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_POLL_MS * 2);
    expect(deps.captureBrowser).toHaveBeenCalledTimes(1);
  });

  it("captures the controlled window every second only while someone watches it working", async () => {
    const { service } = makeService();
    const capture = vi.fn(async () => Buffer.from("window"));
    service.noteWorking("t1", "this_computer");
    service.setLiveWindow("t1", { label: "Calculator", capture });
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS * 3);
    expect(capture).not.toHaveBeenCalled();

    service.watch("t1");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(service.getState("t1").frame?.label).toBe("Calculator");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS * 2);
    expect(capture).toHaveBeenCalledTimes(3);

    service.unwatch("t1");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS * 3);
    expect(capture).toHaveBeenCalledTimes(3);
  });

  it("skips a timed capture right after an action captured the window", async () => {
    const { service } = makeService();
    const capture = vi.fn(async () => Buffer.from("window"));
    service.noteWorking("t1", "this_computer");
    service.setLiveWindow("t1", { label: "Calculator", capture });
    service.watch("t1");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS - 100);
    service.publishFrame("t1", "this_computer", Buffer.from("action"), "Calculator");
    await vi.advanceTimersByTimeAsync(100);
    expect(capture).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS);
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it("stops capturing the window when the person takes over or the session ends", async () => {
    const { service } = makeService();
    const capture = vi.fn(async () => Buffer.from("window"));
    service.watch("t1");
    service.publishFrame("t1", "this_computer", Buffer.from("action"), "Calculator");
    service.setLiveWindow("t1", { label: "Calculator", capture });
    service.takeOver("t1");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS * 3);
    expect(capture).not.toHaveBeenCalled();

    service.handBack("t1");
    service.noteWorking("t1", "this_computer");
    service.noteReleased("t1", "this_computer");
    service.noteWorking("t1", "this_computer");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS * 3);
    expect(capture).not.toHaveBeenCalled();
  });

  it("drops a window capture that finishes after the run ended", async () => {
    const { service } = makeService();
    let finish!: (png: Buffer) => void;
    service.watch("t1");
    service.noteWorking("t1", "this_computer");
    service.setLiveWindow("t1", {
      capture: () => new Promise<Buffer>((resolve) => (finish = resolve)),
    });
    const capture = service.captureNow("t1");
    service.noteTaskEnded("t1");
    finish(Buffer.from("late"));
    await capture;
    expect(service.getState("t1").status).toBe("idle");
    expect(service.getState("t1").frame).toBeUndefined();
  });

  it("skips a window capture that fails", async () => {
    const { service } = makeService();
    service.watch("t1");
    service.noteWorking("t1", "this_computer");
    service.setLiveWindow("t1", {
      capture: vi.fn(async () => {
        throw new Error("window closed");
      }),
    });
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS);
    expect(service.getState("t1")).toMatchObject({ status: "working" });
    expect(service.getState("t1").frame).toBeUndefined();
  });

  it("shows waiting until the task gets the computer", () => {
    const { service } = makeService();
    service.noteWaiting("t1");
    expect(service.getState("t1").status).toBe("waiting");
    service.noteWorking("t1", "this_computer");
    expect(service.getState("t1").status).toBe("working");
    service.noteReleased("t1", "this_computer");
    expect(service.getState("t1").status).toBe("idle");
  });

  it("skips a frame it cannot decode", () => {
    const { service } = makeService({ encodeFrame: vi.fn(() => null) });
    service.publishFrame("t1", "browser", Buffer.from("broken"));
    expect(service.getState("t1").frame).toBeUndefined();
  });
  it("gates the timed poll stream: skips unchanged frames and heartbeats them", async () => {
    const t0 = Date.now();
    let png = Buffer.from("aaaa");
    const { service } = makeService({
      thumbnail: (buf: Buffer) => Uint8Array.from([...buf].slice(0, 8)),
    });
    service.noteWorking("t1", "this_computer");
    service.setLiveWindow("t1", { label: "Calculator", capture: async () => png });
    service.watch("t1");

    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS);
    expect(service.getState("t1").frame?.capturedAt).toBe(t0 + COMPUTER_VIEW_LIVE_POLL_MS);

    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS); // unchanged -> skip
    expect(service.getState("t1").frame?.capturedAt).toBe(t0 + COMPUTER_VIEW_LIVE_POLL_MS);

    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS); // heartbeat -> keep
    expect(service.getState("t1").frame?.capturedAt).toBe(t0 + 3 * COMPUTER_VIEW_LIVE_POLL_MS);

    png = Buffer.from("cccc");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS); // changed -> keep
    expect(service.getState("t1").frame?.capturedAt).toBe(t0 + 4 * COMPUTER_VIEW_LIVE_POLL_MS);
  });

  it("publishes action-driven captures even when the gate would skip them", async () => {
    const t0 = Date.now();
    const png = Buffer.from("same");
    const { service } = makeService({
      thumbnail: (buf: Buffer) => Uint8Array.from([...buf].slice(0, 8)),
    });
    service.noteWorking("t1", "this_computer");
    service.setLiveWindow("t1", { capture: async () => png });
    service.watch("t1");
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS); // first frame kept
    await vi.advanceTimersByTimeAsync(COMPUTER_VIEW_LIVE_POLL_MS); // gated skip
    expect(service.getState("t1").frame?.capturedAt).toBe(t0 + COMPUTER_VIEW_LIVE_POLL_MS);

    await service.captureNow("t1"); // ungated publish
    expect(service.getState("t1").frame?.capturedAt).toBe(t0 + 2 * COMPUTER_VIEW_LIVE_POLL_MS);
  });

  it("stamps the last commanded point as a ghost cursor on published frames", () => {
    const { service } = makeService();
    service.noteCursorPoint("t1", 480, 300, 960, 600);
    service.publishFrame("t1", "this_computer", Buffer.from("x"));
    expect(service.getState("t1").frame?.cursor).toEqual({ x: 0.5, y: 0.5 });
    // The point persists and is redrawn on every later frame, then overwritten.
    service.publishFrame("t1", "this_computer", Buffer.from("y"));
    expect(service.getState("t1").frame?.cursor).toEqual({ x: 0.5, y: 0.5 });
    service.noteCursorPoint("t1", 96, 60, 960, 600);
    service.publishFrame("t1", "this_computer", Buffer.from("z"));
    expect(service.getState("t1").frame?.cursor).toEqual({ x: 0.1, y: 0.1 });
  });

  it("ignores invalid cursor points and clamps to the capture", () => {
    const { service } = makeService();
    service.noteCursorPoint("t1", Number.NaN, 10, 960, 600);
    service.noteCursorPoint("t1", 10, 10, 0, 600);
    service.publishFrame("t1", "this_computer", Buffer.from("x"));
    expect(service.getState("t1").frame?.cursor).toBeUndefined();
    service.noteCursorPoint("t1", 1920, 1200, 960, 600); // beyond the capture
    service.publishFrame("t1", "this_computer", Buffer.from("y"));
    expect(service.getState("t1").frame?.cursor).toEqual({ x: 1, y: 1 });
  });

  it("forgets the ghost cursor when the task ends or is cleared", () => {
    const { service } = makeService();
    service.noteCursorPoint("t1", 480, 300, 960, 600);
    service.noteTaskEnded("t1");
    service.publishFrame("t1", "this_computer", Buffer.from("x"));
    expect(service.getState("t1").frame?.cursor).toBeUndefined();

    service.noteCursorPoint("t2", 480, 300, 960, 600);
    service.clearTask("t2");
    service.publishFrame("t2", "this_computer", Buffer.from("y"));
    expect(service.getState("t2").frame?.cursor).toBeUndefined();
  });

  it("stamps numbered labels on published frames, replaces by number and clears", () => {
    const { service } = makeService();
    service.publishFrame("t1", "this_computer", Buffer.from("x"));
    service.noteLabelPoint("t1", 1, 480, 300, 960, 600, "Save");
    service.noteLabelPoint("t1", 2, 96, 60, 960, 600);
    service.publishFrame("t1", "this_computer", Buffer.from("y"));
    expect(service.getState("t1").frame?.labels).toEqual([
      { n: 1, x: 0.5, y: 0.5, text: "Save" },
      { n: 2, x: 0.1, y: 0.1 },
    ]);
    // Reusing a number replaces that badge; the list stays sorted by n.
    service.noteLabelPoint("t1", 1, 240, 150, 960, 600);
    service.publishFrame("t1", "this_computer", Buffer.from("z"));
    expect(service.getState("t1").frame?.labels).toEqual([
      { n: 1, x: 0.25, y: 0.25 },
      { n: 2, x: 0.1, y: 0.1 },
    ]);
    // A fresh capture supersedes the badges; task end forgets them.
    service.clearLabels("t1");
    service.publishFrame("t1", "this_computer", Buffer.from("w"));
    expect(service.getState("t1").frame?.labels).toBeUndefined();
    service.noteLabelPoint("t2", 1, 10, 10, 960, 600);
    service.noteTaskEnded("t2");
    service.publishFrame("t2", "this_computer", Buffer.from("v"));
    expect(service.getState("t2").frame?.labels).toBeUndefined();
  });

  it("ignores invalid label points", () => {
    const { service } = makeService();
    service.noteLabelPoint("t1", 1, Number.NaN, 10, 960, 600);
    service.noteLabelPoint("t1", 1, 10, 10, 0, 600);
    service.publishFrame("t1", "this_computer", Buffer.from("x"));
    expect(service.getState("t1").frame?.labels).toBeUndefined();
  });
});
