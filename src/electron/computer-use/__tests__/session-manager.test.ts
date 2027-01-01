import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../shortcut-guard", () => ({
  ShortcutGuard: class {
    enable = vi.fn();
    disable = vi.fn();
  },
}));

import { ComputerUseSessionManager } from "../session-manager";

type Any = any; // oxlint-disable-line typescript-eslint/no-explicit-any

function makeDaemon(): Any {
  return {
    requestApproval: vi.fn().mockResolvedValue(true),
    logEvent: vi.fn(),
  };
}

describe("ComputerUseSessionManager", () => {
  beforeEach(() => {
    ComputerUseSessionManager.resetForTesting();
  });

  afterEach(() => {
    ComputerUseSessionManager.resetForTesting();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not intercept the user's Escape key for background sessions", () => {
    const sm = ComputerUseSessionManager.getInstance();
    sm.acquire("background", makeDaemon(), { background: true });
    expect((sm as Any).shortcutGuard.enable).not.toHaveBeenCalled();
  });

  it("tells listeners how a session ended before another task can start", async () => {
    const sm = ComputerUseSessionManager.getInstance();
    const seen: string[] = [];
    const stop = sm.onSessionEnded((taskId, reason) => {
      seen.push(`${taskId}:${reason}:${sm.getActiveTaskId()}`);
    });
    sm.acquire("task-a", makeDaemon());
    await sm.abortSession("task-a");
    sm.acquire("task-b", makeDaemon());
    sm.endSessionIfOwner("task-b");
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    expect(seen).toEqual(["task-a:aborted:null", "task-b:completed:null"]);
    stop();
    sm.acquire("task-c", makeDaemon());
    await sm.abortSession("task-c");
    expect(seen).toHaveLength(2);
  });

  it("allows the same task to acquire repeatedly", () => {
    const sm = ComputerUseSessionManager.getInstance();
    const d = makeDaemon();
    const pm1 = sm.acquire("task-a", d);
    const pm2 = sm.acquire("task-a", d);
    expect(pm1).toBe(pm2);
  });

  it("rejects a second task while the first session is active", () => {
    const sm = ComputerUseSessionManager.getInstance();
    sm.acquire("task-a", makeDaemon());
    expect(() => sm.acquire("task-b", makeDaemon())).toThrow(/already active/);
  });

  it("releases the lock after awaited session teardown", async () => {
    const sm = ComputerUseSessionManager.getInstance();
    sm.acquire("task-a", makeDaemon());
    await sm.abortSession("task-a");
    sm.acquire("task-b", makeDaemon());
    expect(sm.getActiveTaskId()).toBe("task-b");
  });

  describe("waiting for the computer", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("hands the computer to waiting tasks in order", async () => {
      const sm = ComputerUseSessionManager.getInstance();
      sm.acquire("task-a", makeDaemon());
      const waitingDaemon = makeDaemon();
      const order: string[] = [];
      const b = sm.acquireOrWait("task-b", waitingDaemon).then(() => order.push("b"));
      const c = sm.acquireOrWait("task-c", makeDaemon()).then(() => order.push("c"));
      expect(waitingDaemon.logEvent).toHaveBeenCalledWith(
        "task-b",
        "computer_use_waiting",
        expect.objectContaining({ holderTaskId: "task-a", position: 1 }),
      );
      expect(sm.getWaitingTaskIds()).toEqual(["task-b", "task-c"]);

      sm.endSessionIfOwner("task-a");
      await b;
      expect(sm.getActiveTaskId()).toBe("task-b");
      // A newcomer can't jump the line while task-c waits.
      sm.endSessionIfOwner("task-b");
      await c;
      expect(sm.getActiveTaskId()).toBe("task-c");
      expect(order).toEqual(["b", "c"]);
    });

    it("gives up after the wait runs out", async () => {
      const sm = ComputerUseSessionManager.getInstance();
      sm.acquire("task-a", makeDaemon());
      const waiting = sm.acquireOrWait("task-b", makeDaemon(), { waitMs: 1000 });
      const assertion = expect(waiting).rejects.toThrow(/busy with another task/);
      await vi.advanceTimersByTimeAsync(1001);
      await assertion;
      expect(sm.getWaitingTaskIds()).toEqual([]);
      expect(sm.getActiveTaskId()).toBe("task-a");
    });

    it("stops waiting when the waiting task ends", async () => {
      const sm = ComputerUseSessionManager.getInstance();
      sm.acquire("task-a", makeDaemon());
      const waiting = sm.acquireOrWait("task-b", makeDaemon());
      const assertion = expect(waiting).rejects.toThrow(/ended while waiting/);
      sm.cancelWaiting("task-b");
      await assertion;
      sm.endSessionIfOwner("task-a");
      expect(sm.getActiveTaskId()).toBeNull();
    });

    it("takes a free computer right away", async () => {
      const sm = ComputerUseSessionManager.getInstance();
      await sm.acquireOrWait("task-a", makeDaemon());
      expect(sm.getActiveTaskId()).toBe("task-a");
    });
  });
  describe("Esc emergency stop", () => {
    it("aborts on the first Esc and keeps the action blocked until reacquire", async () => {
      const sm = ComputerUseSessionManager.getInstance();
      sm.acquire("task-a", makeDaemon());

      await (sm as Any).handleEscapePress("task-a");

      expect(sm.getActiveTaskId()).toBeNull();
      expect(() => sm.checkNotAborted()).toThrow(/stopped \(Esc\)/);
      expect((sm as Any).shortcutGuard.disable).toHaveBeenCalledWith({ keepEscape: true });
    });

    it("cancels the active and waiting tasks on a second Esc within the window", async () => {
      vi.useFakeTimers();
      const sm = ComputerUseSessionManager.getInstance();
      const daemon = makeDaemon();
      daemon.cancelTask = vi.fn().mockResolvedValue(undefined);
      sm.acquire("task-a", daemon);
      const waiting = sm.acquireOrWait("task-b", makeDaemon());
      const rejection = expect(waiting).rejects.toThrow(/emergency stop/);

      await (sm as Any).handleEscapePress("task-a");
      expect(sm.getWaitingTaskIds()).toEqual(["task-b"]);

      await (sm as Any).handleEscapePress("task-a");
      await rejection;

      expect(daemon.cancelTask).toHaveBeenCalledWith("task-a");
      expect(daemon.cancelTask).toHaveBeenCalledWith("task-b");
      expect(sm.getWaitingTaskIds()).toEqual([]);
      expect(sm.getActiveTaskId()).toBeNull();
    });

    it("releases the queue after the one-second window without a second press", async () => {
      vi.useFakeTimers();
      const sm = ComputerUseSessionManager.getInstance();
      sm.acquire("task-a", makeDaemon());
      const waiting = sm.acquireOrWait("task-b", makeDaemon());

      await (sm as Any).handleEscapePress("task-a");
      expect(sm.getActiveTaskId()).toBeNull();

      await vi.advanceTimersByTimeAsync(1_000);
      await waiting;

      expect(sm.getActiveTaskId()).toBe("task-b");
      expect((sm as Any).escapeOwner?.taskId).toBe("task-b");
    });
  });
});
